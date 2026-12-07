import { Router } from 'express';
import crypto from 'crypto';
import { requireAuth } from '../middleware/auth.js';
import { Session } from '../models/Session.js';
import { Batch } from '../models/Batch.js';
import { User } from '../models/User.js';
import { Attendance } from '../models/Attendance.js';
import { ZoomUnmatched, ZoomStatus } from '../models/ZoomUnmatched.js';
import { isWithinWindow, sessionStart, sessionEnd, normMeetingId } from '../utils/sessionTime.js';
import { overlapMs, meetsBar } from '../utils/attendanceRule.js';
import { recordJoin, recordLeave } from '../utils/presence.js';
import { isMentorOfBatch } from '../utils/access.js';
import { nameKey, matchParticipant } from '../utils/zoomMatch.js';

// Zoom webhook — records how long a student was ACTUALLY in the meeting.
//
// A join opens an interval and a leave closes it; the time between the two,
// clipped to the class itself, is what the 45% rule in utils/attendanceRule.js
// measures. Zoom pushes `meeting.participant_joined` and
// `meeting.participant_left`; we match each to a session by meeting id and to a
// student (utils/zoomMatch.js): by email, else by a Zoom name an admin has
// mapped before, else by name against the students in that class. Verified
// with the app's Webhook Secret Token (Zoom Marketplace → your app → Feature →
// Webhook).
//
// A join that matches nobody is KEPT (lms_zoom_unmatched) with its time in the
// room, and listed on that class's attendance sheet for a mentor or admin to
// say who it was. Mapping it marks the class and remembers the name, so the
// same person is matched on their own from then on. Email alone matched nobody
// for a whole cohort: Zoom sends no email for a participant who is not signed
// in, and students join as "Ankita's Macbook".
//
// Joining still marks present the moment it happens, exactly as it did before
// this rule existed. The rule only ever DEMOTES, and only in the sweep once the
// class is over — so a class in progress reads the same as it always has, and a
// cohort whose leave events never arrive is never wrongly marked absent.
const router = Router();
const SECRET = () => process.env.ZOOM_WEBHOOK_SECRET_TOKEN || '';

function verify(req) {
  const ts = req.headers['x-zm-request-timestamp'];
  const sig = req.headers['x-zm-signature'];
  if (!ts || !sig || !SECRET() || !req.rawBody) return false;

  // Reject stale requests — otherwise a captured signature stays valid
  // forever and can be replayed to re-mark attendance. The header is Unix
  // seconds; 5 minutes is Zoom's own documented tolerance window.
  const tsMs = Number(ts) * 1000;
  if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > 5 * 60 * 1000) return false;

  const message = `v0:${ts}:${req.rawBody.toString('utf8')}`;
  const expected = Buffer.from(`v0=${crypto.createHmac('sha256', SECRET()).update(message).digest('hex')}`);
  const actual = Buffer.from(String(sig));
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

const stamp = (set) => ZoomStatus.updateOne({ _id: 'zoom' }, { $set: set }, { upsert: true }).catch(() => {});

// Which class does this event belong to?
//
// A cohort usually runs every class on ONE recurring Zoom meeting, so the
// meeting id alone names a dozen sessions. The one that counts is the one on at
// the moment they joined, and in a batch they are in — matching by id alone
// used to credit every join to the first class.
function sessionIn(onNow, batchIds, at) {
  const mine = new Set(batchIds.map(String));
  return onNow
    .filter((s) => mine.has(String(s.batchId)))
    .sort((a, b) => Math.abs(sessionStart(a) - at) - Math.abs(sessionStart(b) - at))[0] || null;
}
async function batchIdsOf(studentId, sessionList) {
  return (await Batch.find({ _id: { $in: sessionList.map((s) => s.batchId) }, studentIds: studentId }).select('_id'))
    .map((b) => b._id);
}

// POST /api/lms/zoom/webhook  (public — Zoom calls this; secured by signature)
router.post('/webhook', async (req, res) => {
  const body = req.body || {};

  // 1) One-time URL validation handshake when you save the webhook in Zoom.
  if (body.event === 'endpoint.url_validation') {
    const plainToken = body.payload?.plainToken || '';
    const encryptedToken = crypto.createHmac('sha256', SECRET()).update(plainToken).digest('hex');
    return res.json({ plainToken, encryptedToken });
  }

  // 2) Verify every real event. A bad signature is stamped too: Zoom calling
  //    with the wrong secret looks, from the register, exactly like silence.
  if (!verify(req)) {
    if (req.headers['x-zm-signature']) await stamp({ lastBadSignatureAt: new Date() });
    return res.status(401).json({ error: 'Invalid signature' });
  }
  await stamp({ lastEventAt: new Date(), lastEvent: String(body.event || '') });

  // 3) Presence: a join opens an interval, a leave closes it.
  const joined = body.event === 'meeting.participant_joined';
  const left = body.event === 'meeting.participant_left';

  if (joined || left) {
    try {
      const meetingId = normMeetingId(body.payload?.object?.id);
      const p = body.payload?.object?.participant || {};
      const email = String(p.email || '').toLowerCase().trim();
      const name = String(p.user_name || '').trim();

      // Zoom's own clock, not when the event reached us — that can lag, or be
      // a retry of something that happened minutes ago.
      const joinMs = Date.parse(p.join_time) || null;
      const leaveMs = Date.parse(p.leave_time) || Number(body.event_ts) || Date.now();
      // Match on when they JOINED, even for a leave: a class that ended moments
      // ago should still claim its own departures.
      const at = joinMs || leaveMs;

      const onNow = meetingId
        ? (await Session.find({ zoomMeetingId: meetingId })).filter((s) => isWithinWindow(s, at))
        : [];
      if (!onNow.length) {
        console.warn(`[zoom] ${body.event}: no class on meeting ${meetingId || '(none)'} at ${new Date(at).toISOString()}`);
        return res.json({ ok: true });
      }

      // Who: email first; a staff address is the instructor, not a no-show.
      let studentId = null;
      if (email) {
        const u = await User.findOne({ email }).select('_id role');
        if (u && u.role !== 'student') return res.json({ ok: true });
        if (u) studentId = u._id;
      }
      if (!studentId && name) {
        const batches = await Batch.find({ _id: { $in: onNow.map((s) => s.batchId) } }).select('studentIds');
        const candidates = await User.find({ _id: { $in: batches.flatMap((b) => b.studentIds) }, role: 'student' })
          .select('fullName email zoomNames');
        const hit = matchParticipant(name, candidates);
        if (hit) studentId = hit.id;
      }
      const session = studentId ? sessionIn(onNow, await batchIdsOf(studentId, onNow), at) : null;

      if (session) {
        if (joined) {
          await recordJoin(session, studentId, at);
          console.log(`[zoom] joined  ${session.title} — 1 student`);
        } else {
          const add = await recordLeave(session, studentId, leaveMs, joinMs);
          console.log(`[zoom] left    ${session.title} — +${Math.round(add / 60000)} min counted`);
        }
        return res.json({ ok: true });
      }

      // Nobody: keep it for the attendance sheet, unless this name was
      // already waved off as not a student.
      const key = nameKey(name) || (email ? nameKey(email) : '');
      if (!key) return res.json({ ok: true });
      if (await ZoomUnmatched.exists({ nameKey: key, ignored: true })) return res.json({ ok: true });
      const ids = onNow.map((s) => s._id).sort((a, b) => String(a).localeCompare(String(b)));
      const filter = { slotKey: ids.join(','), nameKey: key, email };
      const base = { meetingId, sessionIds: ids, name: name || email };
      if (joined) {
        await ZoomUnmatched.updateOne(filter, { $set: { ...base, openedAt: new Date(at) }, $min: { firstJoinAt: new Date(at) } }, { upsert: true });
      } else {
        const row = await ZoomUnmatched.findOne(filter).select('openedAt');
        const from = row?.openedAt ? row.openedAt.getTime() : joinMs;
        const add = from ? overlapMs(onNow[0], from, leaveMs) : 0;
        await ZoomUnmatched.updateOne(filter, { $set: { ...base, openedAt: null }, $inc: { attendedMs: add }, $min: { firstJoinAt: new Date(from || at) } }, { upsert: true });
      }
      console.warn(`[zoom] ${body.event}: kept unmatched "${name}" ${email ? `<${email}>` : ''} on meeting ${meetingId}`);
    } catch (err) {
      console.error(`zoom ${body.event} error:`, err.message);
    }
  }

  res.json({ ok: true }); // ack fast so Zoom doesn't retry
});

// ── The attendance sheet's side ─────────────────────────────────────────────

/**
 * Put an unmatched row's time in the room onto a student's register for one
 * session. A class still on hands its open interval over, so the sweep closes
 * it like any other; a finished one is judged by the 45% rule here. A row a
 * mentor saved is left as it is.
 */
async function applyRow(row, session, studentId, now = Date.now()) {
  const key = { sessionId: session._id, studentId };
  const cur = await Attendance.findOne(key).select('status markedBy attendedMs');
  if (cur?.markedBy === 'mentor') return cur.status;
  const end = sessionEnd(session);
  let ms = row.attendedMs || 0;
  const stillOpen = row.openedAt && now < end;
  if (row.openedAt && !stillOpen) ms += overlapMs(session, row.openedAt.getTime(), end);
  ms = Math.max(ms, cur?.attendedMs || 0);
  // The 45% rule judges a finished class only, as the sweep does; before the
  // end, and with no time measured at all, a join is present as it always was.
  const status = now < end || ms === 0 || meetsBar(session, ms) !== false ? 'present' : 'absent';
  await Attendance.updateOne(
    key,
    { $set: { status, batchId: session.batchId, markedBy: 'zoom', attendedMs: ms, openedAt: stillOpen ? row.openedAt : null } },
    { upsert: true },
  );
  return status;
}

// GET /api/lms/zoom/unmatched/session/:sessionId — joins nobody could be tied
// to during this class, and whether Zoom is reaching us at all.
router.get('/unmatched/session/:sessionId', requireAuth, async (req, res) => {
  const session = await Session.findById(req.params.sessionId).select('batchId');
  if (!session) return res.status(404).json({ error: 'Session not found.' });
  if (!(await isMentorOfBatch(req.user, session.batchId))) return res.status(403).json({ error: 'Forbidden.' });
  const rows = await ZoomUnmatched.find({ sessionIds: session._id, resolvedUserId: null, ignored: false })
    .sort({ firstJoinAt: 1 }).lean();
  const status = await ZoomStatus.findById('zoom').lean();
  res.json({
    rows: rows.map((r) => ({
      _id: r._id, name: r.name, email: r.email, firstJoinAt: r.firstJoinAt,
      minutes: Math.round((r.attendedMs || 0) / 60000), inRoom: !!r.openedAt,
    })),
    zoom: { lastEventAt: status?.lastEventAt || null, lastBadSignatureAt: status?.lastBadSignatureAt || null },
  });
});

async function rowForStaff(req, res) {
  const row = await ZoomUnmatched.findById(req.params.id);
  if (!row) { res.status(404).json({ error: 'Not found.' }); return null; }
  const sessions = await Session.find({ _id: { $in: row.sessionIds } });
  const allowed = [];
  for (const s of sessions) if (await isMentorOfBatch(req.user, s.batchId)) allowed.push(s);
  if (!allowed.length) { res.status(403).json({ error: 'Forbidden.' }); return null; }
  return { row, sessions: allowed };
}

// POST /api/lms/zoom/unmatched/:id/resolve  { studentId }
// "That was Rakesh": marks his class, remembers the name for every later one,
// and settles any other open row under the same name for him too.
router.post('/unmatched/:id/resolve', requireAuth, async (req, res) => {
  const found = await rowForStaff(req, res);
  if (!found) return;
  const { row, sessions } = found;
  const student = await User.findOne({ _id: req.body?.studentId, role: 'student' }).select('_id');
  if (!student) return res.status(400).json({ error: 'Pick a student.' });
  const session = sessionIn(sessions, await batchIdsOf(student._id, sessions), row.firstJoinAt?.getTime() || Date.now());
  if (!session) return res.status(400).json({ error: 'That student is not in this class.' });

  const status = await applyRow(row, session, student._id);
  await ZoomUnmatched.updateOne({ _id: row._id }, { $set: { resolvedUserId: student._id, resolvedAt: new Date() } });
  await User.updateOne({ _id: student._id }, { $addToSet: { zoomNames: row.nameKey } });

  // The same name in other classes still waiting: theirs too.
  let alsoSettled = 0;
  const others = await ZoomUnmatched.find({ nameKey: row.nameKey, resolvedUserId: null, ignored: false, _id: { $ne: row._id } });
  for (const o of others) {
    const ss = await Session.find({ _id: { $in: o.sessionIds } });
    const s = sessionIn(ss, await batchIdsOf(student._id, ss), o.firstJoinAt?.getTime() || Date.now());
    if (!s) continue;
    await applyRow(o, s, student._id);
    await ZoomUnmatched.updateOne({ _id: o._id }, { $set: { resolvedUserId: student._id, resolvedAt: new Date() } });
    alsoSettled += 1;
  }
  res.json({ ok: true, status, studentId: String(student._id), alsoSettled });
});

// POST /api/lms/zoom/unmatched/:id/ignore — the instructor, a guest, a test
// device. Remembered by name, so it is not asked about again.
router.post('/unmatched/:id/ignore', requireAuth, async (req, res) => {
  const found = await rowForStaff(req, res);
  if (!found) return;
  await ZoomUnmatched.updateMany({ nameKey: found.row.nameKey, resolvedUserId: null }, { $set: { ignored: true } });
  res.json({ ok: true });
});

export default router;
