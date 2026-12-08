import { Batch } from '../models/Batch.js';
import { Session } from '../models/Session.js';
import { Attendance } from '../models/Attendance.js';
import { Assignment } from '../models/Assignment.js';
import { Submission } from '../models/Submission.js';
import { User } from '../models/User.js';
import { Counter } from '../models/Counter.js';
import { sendMail } from './email.js';
import { studentWeeklyEmail } from './emailTemplates.js';
import { canSendReminders } from './sessionReminders.js';
import { onePerWork } from './studentBatches.js';
import { workSetFor } from './workSets.js';

/**
 * The weekly mail to every student: what is due this week, what they have not
 * handed in, the classes coming up, and how last week went — classes attended,
 * the ones missed, and their attendance %. The team lead has the cohort view
 * in cohortHealth.js; this is the same week seen by one student, so the quiet
 * ones hear about a slipping week before a mentor has to chase them.
 *
 * Monday 10:00 IST, an hour after the team lead's report. Same claim-before-
 * send rule as the class reminders, but per student: a restart halfway down
 * the list carries on from the next student instead of mailing the first half
 * twice. A student with nothing to say about — nothing due, nothing missed,
 * no classes either side — gets no mail.
 */

const DAY = 24 * 60 * 60 * 1000;
export const WEEK = 7 * DAY;

const SEND_DAY = 1; // Monday
const SEND_HOUR = 10;

// How many overdue items the mail names before it says "and N more".
export const OVERDUE_SHOWN = 5;

function istParts(now) {
  const ist = new Date(now + 5.5 * 60 * 60 * 1000); // IST has no DST
  return { key: ist.toISOString().slice(0, 10), day: ist.getUTCDay(), hour: ist.getUTCHours() };
}

/**
 * This week's key, e.g. "student-weekly:2026-12-07", or null outside the send
 * window. A server down all Monday skips the week rather than sending
 * "this week" on a Wednesday.
 */
export function weeklyKeyFor(now = Date.now()) {
  const { key, day, hour } = istParts(now);
  if (day !== SEND_DAY || hour < SEND_HOUR) return null;
  return `student-weekly:${key}`;
}

const t = (d) => (d ? new Date(d).getTime() : null);

/**
 * One student's week, from plain data — no database, so the rules can be
 * tested on their own.
 *
 *   batches      the student's ongoing, unblocked batches: [{ _id, name, joinedAt }]
 *   assignments  every assignment in those batches (blocked ones already removed)
 *   submittedIds Set of assignment ids the student has a live submission for
 *   sessions     classes in those batches from a week ago to a week ahead
 *   attendance   ALL the student's attendance rows: [{ sessionId, status }]
 */
export function summarizeStudent({ batches, assignments, submittedIds, sessions, attendance, now = Date.now() }) {
  const weekAhead = now + WEEK;
  const weekAgo = now - WEEK;
  const batchById = new Map(batches.map((b) => [String(b._id), b]));
  const many = batches.length > 1;
  const label = (title, batchId) => (many ? `${title} (${batchById.get(String(batchId))?.name || ''})` : title);
  const joinedAt = (batchId) => t(batchById.get(String(batchId))?.joinedAt) || 0;

  const open = assignments.filter((a) => a.dueDate && !submittedIds.has(String(a._id)));
  const dueThisWeek = open
    .filter((a) => t(a.dueDate) >= now && t(a.dueDate) < weekAhead)
    .sort((x, y) => t(x.dueDate) - t(y.dueDate))
    .map((a) => ({ title: label(a.title, a.batchId), type: a.type, dueDate: a.dueDate }));
  // Overdue only counts work that fell due after they joined: a student added
  // in week four is not behind on week one.
  const overdue = open
    .filter((a) => t(a.dueDate) < now && t(a.dueDate) >= joinedAt(a.batchId))
    .sort((x, y) => t(y.dueDate) - t(x.dueDate))
    .map((a) => ({ title: label(a.title, a.batchId), type: a.type, dueDate: a.dueDate }));

  const upcoming = sessions
    .filter((s) => t(s.startsAt) >= now && t(s.startsAt) < weekAhead)
    .sort((x, y) => t(x.startsAt) - t(y.startsAt))
    .map((s) => ({ title: label(s.title, s.batchId), startsAt: s.startsAt }));

  // Last week's classes are the ones with a register for this student — the
  // same rows the app's attendance % is counted from, so the two never differ.
  const rowBySession = new Map(attendance.map((r) => [String(r.sessionId), r]));
  const held = sessions
    .filter((s) => t(s.startsAt) >= weekAgo && t(s.startsAt) < now && rowBySession.has(String(s._id)))
    .sort((x, y) => t(x.startsAt) - t(y.startsAt));
  const attended = held.filter((s) => rowBySession.get(String(s._id)).status === 'present').length;
  const missed = held
    .filter((s) => rowBySession.get(String(s._id)).status !== 'present')
    .map((s) => ({ title: label(s.title, s.batchId), startsAt: s.startsAt }));

  // Overall, exactly as GET /attendance/me computes it.
  const present = attendance.filter((r) => r.status === 'present').length;
  const total = attendance.length;

  return {
    batchNames: batches.map((b) => b.name),
    dueThisWeek,
    overdue,
    upcoming,
    lastWeek: { held: held.length, attended, missed },
    attendance: { present, total, pct: total ? Math.round((present / total) * 100) : null },
    // Whether any of their work has a due date at all. Without one, "due this
    // week" can only ever say nothing, so the mail leaves those boxes out.
    datedWork: assignments.some((a) => a.dueDate),
    hasNews: Boolean(dueThisWeek.length || overdue.length || upcoming.length || held.length),
  };
}

/**
 * Every enrolled student's week, as of `now`. `onlyStudentId` limits it to
 * one student, for the admin preview.
 */
export async function buildStudentWeekly(now = Date.now(), { onlyStudentId = null } = {}) {
  // Every batch not marked past, not only 'ongoing': the status is set by hand
  // and lags — a cohort two weeks into its classes can still read 'upcoming'.
  // A batch with nothing happening simply produces no mail.
  const batches = await Batch.find({ status: { $ne: 'past' } }).select('name studentIds programId startDate createdAt workSet').lean();
  if (!batches.length) return [];
  const batchIds = batches.map((b) => b._id);

  const enrolledIds = [...new Set(batches.flatMap((b) => (b.studentIds || []).map(String)))];
  const wanted = onlyStudentId ? enrolledIds.filter((id) => id === String(onlyStudentId)) : enrolledIds;
  if (!wanted.length) return [];

  const [students, assignments, sessions] = await Promise.all([
    User.find({ _id: { $in: wanted }, role: 'student', 'blocked.lms': { $ne: true } })
      .select('fullName email batchJoins blocked').lean(),
    Assignment.find({ batchId: { $in: batchIds }, dueDate: { $ne: null } }).select('batchId title type dueDate week groupLabel').lean(),
    Session.find({ batchId: { $in: batchIds }, startsAt: { $gte: new Date(now - WEEK), $lt: new Date(now + WEEK) } })
      .select('batchId title startsAt').lean(),
  ]);
  const studentIds = students.map((s) => s._id);
  const [submissions, attendance] = await Promise.all([
    Submission.find({ studentId: { $in: studentIds }, assignmentId: { $in: assignments.map((a) => a._id) }, isDeleted: false })
      .select('studentId assignmentId').lean(),
    Attendance.find({ studentId: { $in: studentIds } }).select('studentId sessionId status').lean(),
  ]);

  const group = (rows, key) => {
    const m = new Map();
    for (const r of rows) {
      const k = String(r[key]);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(r);
    }
    return m;
  };
  const subsBy = group(submissions, 'studentId');
  const attBy = group(attendance, 'studentId');

  return students.map((s) => {
    const sid = String(s._id);
    const blockedBatches = new Set((s.blocked?.batchIds || []).map(String));
    const blockedWork = new Set((s.blocked?.assignmentIds || []).map(String));
    const joins = new Map((s.batchJoins || []).map((j) => [String(j.batchId), j.at]));
    const mine = batches
      .filter((b) => (b.studentIds || []).some((id) => String(id) === sid) && !blockedBatches.has(String(b._id)))
      .map((b) => ({ _id: b._id, name: b.name, joinedAt: joins.get(String(b._id)) || null }));
    const mineIds = new Set(mine.map((b) => String(b._id)));
    const submittedIds = new Set((subsBy.get(sid) || []).map((x) => String(x.assignmentId)));

    // The same work the student's Assignments & Projects tab lists: no rows a
    // batch's work set has retired, and a piece of work set in two batches of
    // one programme counted once (handed in on either counts).
    const myBatchRows = batches.filter((b) => mineIds.has(String(b._id)));
    const batchOf = new Map(myBatchRows.map((b) => [String(b._id), b]));
    const visible = onePerWork(
      assignments.filter((a) => mineIds.has(String(a.batchId))
        && !blockedWork.has(String(a._id))
        && !workSetFor(batchOf.get(String(a.batchId))?.workSet)?.retired?.(a)),
      (id) => (submittedIds.has(String(id)) ? { status: 'submitted' } : null),
      myBatchRows,
    );

    const summary = summarizeStudent({
      batches: mine,
      assignments: visible,
      submittedIds,
      sessions: sessions.filter((x) => mineIds.has(String(x.batchId))),
      attendance: attBy.get(sid) || [],
      now,
    });
    return { student: { id: sid, fullName: s.fullName, email: s.email }, summary };
  }).filter((d) => d.student.email && d.summary.batchNames.length);
}

// Between sends, as in the class reminders.
const GAP_MS = 400;
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

function mailFor({ student, summary }, now) {
  return studentWeeklyEmail({ fullName: student.fullName, email: student.email, now, ...summary });
}

/**
 * One tick: inside Monday's window, mail every student who has not had this
 * week's mail. Each student is claimed before their send; once the whole list
 * has been through, the week is marked done so later ticks skip the queries.
 */
export async function sweepStudentWeekly(now = Date.now()) {
  if (!canSendReminders()) return null;
  const key = weeklyKeyFor(now);
  if (!key) return null;
  if (await Counter.exists({ _id: `${key}:done` })) return null;

  let sent = 0;
  let failed = 0;
  let skipped = 0;
  for (const d of await buildStudentWeekly(now)) {
    if (!d.summary.hasNews) { skipped += 1; continue; }
    const claim = await Counter.findOneAndUpdate(
      { _id: `${key}:${d.student.id}` },
      { $setOnInsert: { seq: 1 } },
      { upsert: true, new: false },
    );
    if (claim) continue; // already mailed (or being mailed) this week
    const msg = mailFor(d, now);
    try {
      await sendMail({ to: d.student.email, subject: msg.subject, text: msg.text, html: msg.html, via: 'zeptomail' });
      sent += 1;
    } catch (err) {
      // The claim stays: a retry every tick all Monday is worse than one
      // student missing one week's summary.
      failed += 1;
      console.error(`[student-weekly] to ${d.student.email} failed:`, err?.message || err);
    }
    if (GAP_MS) await sleep(GAP_MS);
  }
  await Counter.updateOne({ _id: `${key}:done` }, { $setOnInsert: { seq: 1 } }, { upsert: true });
  return { sent, failed, skipped };
}

/** One student's mail as it would go out now, for the admin preview. */
export async function previewStudentWeekly(studentId, now = Date.now()) {
  const [d] = await buildStudentWeekly(now, { onlyStudentId: studentId });
  if (!d) return null;
  return { ...d, ...mailFor(d, now) };
}

/** Every 15 minutes, no boot run. STUDENT_WEEKLY_MAIL=off turns it off. */
export function startStudentWeekly(everyMs = 15 * 60 * 1000) {
  if (String(process.env.STUDENT_WEEKLY_MAIL || '').toLowerCase() === 'off') return null;
  if (!canSendReminders()) return null;
  const run = () => sweepStudentWeekly()
    .then((r) => {
      if (r) console.log(`[student-weekly] ${r.sent} sent${r.failed ? `, ${r.failed} failed` : ''}, ${r.skipped} with nothing to report`);
    })
    .catch((err) => console.error('[student-weekly] sweep failed:', err.message));
  const timer = setInterval(run, everyMs);
  timer.unref?.();
  return timer;
}
