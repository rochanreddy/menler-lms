// A read-only MCP server: the week at Menler in one tool call.
//
// POST /mcp (or /mcp/<key>), Streamable HTTP, stateless: a fresh McpServer and
// transport per request, JSON replies, no session id, nothing kept between
// calls. It runs on the API's own port on Render, and a restart between two
// calls of a scheduled task is invisible to it.
//
// One tool, get_weekly_stats({ weeks_back }), built to be read by a Claude
// scheduled task that writes the weekly update for the people who run the
// programmes rather than teach them. One report, which the CEO and the
// programme managers read alike:
//
//   summary, headline   the week in sentences and in figures against last week.
//   needs_attention     every issue, ranked, each with a suggested action.
//   programmes          AI Kickstarter, AI Generalist, AI Engineering Fellowship
//                       - FDE, always all three, in that order: each with its
//                       own figures and every batch in full (the week's classes,
//                       feedback, work and grading, the course to date, every
//                       student's status with the reasons).
//   mail, support, certificates, masterclasses: the company-wide desk.
//
// Every figure is read from the lms_* collections at call time. Nothing here
// writes, except the shared rate-limit counter, and nothing is cached.
//
// It hands out student names and emails, so it is closed unless MCP_TOKEN is
// set. A caller proves it holds a token in one of two ways: an
// `Authorization: Bearer <token>` header (Claude Code, scripts), or the token
// as the last path segment, POST /mcp/<token>, for a claude.ai connector, which
// is how a scheduled task reaches an MCP server and which cannot send a header.
// The access log blanks that segment. Several tokens may be configured,
// comma-separated, so each one can be revoked alone.

import { Router } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';

import { User } from './models/User.js';
import { Batch } from './models/Batch.js';
import { Program } from './models/Program.js';
import { Session } from './models/Session.js';
import { Attendance } from './models/Attendance.js';
import { ClassReview } from './models/ClassReview.js';
import { Assignment } from './models/Assignment.js';
import { Submission } from './models/Submission.js';
import { Progress } from './models/Progress.js';
import { Doubt } from './models/Doubt.js';
import { MailCampaign } from './models/MailCampaign.js';
import { Certificate } from './models/Certificate.js';
import { SupportTicket } from './models/SupportTicket.js';
import { Showcase } from './models/Showcase.js';
import { Announcement } from './models/Announcement.js';
import { ZoomUnmatched } from './models/ZoomUnmatched.js';
import { DoubtSession } from './models/DoubtSession.js';
import { DoubtBooking } from './models/DoubtBooking.js';
import { Webinar } from './models/Webinar.js';
import { Specialisation, SpecialisationAllotment } from './models/Specialisation.js';
import { PROGRAMME_TITLES, bareTitle } from './utils/programmes.js';
import { curriculumTitleOf, workSetFor } from './utils/workSets.js';
import { sessionEnd } from './utils/sessionTime.js';
import { rateLimit } from './utils/rateLimit.js';

const DAY = 24 * 60 * 60 * 1000;
const WEEK = 7 * DAY;
const HOUR = 60 * 60 * 1000;
const IST_OFFSET = 5.5 * HOUR; // IST has no DST
export const MAX_WEEKS_BACK = 52;
export const SCHEMA_VERSION = 3;

// A batch that ended this long before the week still shows: grading and
// certificates carry on after the last class.
const ENDED_GRACE = 14 * DAY;
// An intake starting this soon after the week shows as "not started", so the
// next cohort is on the report before its first class.
const UPCOMING_AHEAD = 60 * DAY;

/** The three programmes, always reported, always in this order. */
export const PROGRAMMES = [
  { key: 'kickstarter', name: PROGRAMME_TITLES.kickstarter },
  { key: 'generalist', name: PROGRAMME_TITLES.generalist },
  { key: 'fde', name: PROGRAMME_TITLES.engineering },
];

/** Which of the three a Program.title is, under either spelling ("Kickstarter" or "AI Kickstarter"). */
export function programmeKeyOf(title) {
  const t = bareTitle(title).toLowerCase();
  if (t.startsWith('kickstarter')) return 'kickstarter';
  if (t.startsWith('generalist')) return 'generalist';
  if (t.startsWith('engineering') || /\bfde\b/.test(t)) return 'fde';
  return null;
}

// ── small pure helpers ──────────────────────────────────────────────────────

/** The 7 days ending `weeksBack` weeks before `now`: [from, to). */
export function weekWindow(weeksBack = 0, now = Date.now()) {
  const to = new Date(now - weeksBack * WEEK);
  return { from: new Date(to.getTime() - WEEK), to };
}

/** "2026-12-09 14:30 IST": the team reads Indian time, the data is UTC. */
export const ist = (d) => (d ? `${new Date(new Date(d).getTime() + IST_OFFSET).toISOString().slice(0, 16).replace('T', ' ')} IST` : null);

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const istDay = (d) => {
  const x = new Date(new Date(d).getTime() + IST_OFFSET);
  return { d: x.getUTCDate(), m: MON[x.getUTCMonth()], y: x.getUTCFullYear() };
};

/** "2–9 Dec 2026", "25 Nov – 2 Dec 2026", "29 Dec 2026 – 5 Jan 2027". */
export function weekLabel(from, to) {
  const a = istDay(from);
  const b = istDay(to);
  if (a.y !== b.y) return `${a.d} ${a.m} ${a.y} – ${b.d} ${b.m} ${b.y}`;
  if (a.m !== b.m) return `${a.d} ${a.m} – ${b.d} ${b.m} ${b.y}`;
  return `${a.d}–${b.d} ${b.m} ${b.y}`;
}

const pct = (part, total) => (total ? Math.round((part / total) * 100) : null);
const round1 = (x) => (x == null ? null : Math.round(x * 10) / 10);
const avg = (xs) => (xs.length ? round1(xs.reduce((n, x) => n + x, 0) / xs.length) : null);
const sum = (xs) => xs.reduce((n, x) => n + x, 0);
const change = (now, before) => (now == null || before == null ? null : round1(now - before));
const trend = (now, before) => ({ this_week: now, last_week: before, change: change(now, before) });
const idOf = (x) => String(x?._id || x || '');
const cleanName = (name) => String(name || '').replace(/^Demo[^A-Za-z0-9]+/, '');
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const group = (rows, keyOf) => {
  const map = new Map();
  for (const r of rows) {
    const k = String(keyOf(r));
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(r);
  }
  return map;
};

/** A window with its edges as numbers and a membership test. */
function mkWin({ from, to }, now) {
  const fromMs = from.getTime();
  const toMs = to.getTime();
  return {
    from, to, fromMs, toMs,
    // The edge of "already happened": the week's end, or now if sooner.
    cutoff: Math.min(toMs, now),
    has: (d) => { if (!d) return false; const t = new Date(d).getTime(); return t >= fromMs && t < toMs; },
  };
}

/** When a hand-in happened: submittedAt once it passed the Drive check, else when the row was made. */
const handedInAt = (s) => new Date(s.submittedAt || s.createdAt).getTime();
/** Where a hand-in stands, in the words the report uses. */
export const handInState = (s) => (s.status === 'graded' ? 'graded'
  : s.checkStatus === 'NEEDS_FIXES' ? 'sent_back'
    : s.checkStatus === 'CHECK_FAILED' ? 'check_failed'
      : s.checkStatus === 'PENDING_CHECK' ? 'checking' : 'waiting');

/**
 * Where a batch stands against the week, or null when it does not belong in
 * the report. Dates first: a batch is often created after its course began,
 * and its stored `status` is today's, not the week's.
 */
export function batchPhase(b, win, now = Date.now()) {
  const w = win.cutoff != null ? win : mkWin(win, now);
  const start = new Date(b.startDate || b.createdAt).getTime();
  const end = b.endDate ? new Date(b.endDate).getTime() : null;
  if (start >= w.toMs) {
    if (new Date(b.createdAt || 0).getTime() >= w.toMs) return null; // did not exist yet
    return start < w.toMs + UPCOMING_AHEAD ? 'not_started' : null;
  }
  if (end != null && end < w.cutoff) return end >= w.fromMs - ENDED_GRACE ? 'ended' : null;
  return 'running';
}

/**
 * A student's standing, with the reasons, so the reader knows what to act on
 * and not just that something is wrong. Each signal is raised only when the
 * data proves it: lastActiveAt holds the LATEST visit, so a visit inside a past
 * week cannot be ruled out, only ruled in.
 */
export function assessStudent(m) {
  const reasons = [];
  let score = 0;
  const flag = (points, text) => { score += points; reasons.push(text); };

  // A batch that has ended has nobody left to rescue: no classes to miss and no
  // reason to visit. What is left to know is who did not finish, so the only
  // signals are unfinished work and lessons, and the most it says is "watch".
  if (m.ended) {
    if (!m.lastActiveAt) reasons.push('never opened the LMS');
    if (m.overdue > 0) reasons.push(`${plural(m.overdue, 'piece')} of work never handed in`);
    if (m.completionPct != null && m.completionPct < 70) reasons.push(`finished with lessons ${m.completionPct}% done`);
    return { status: reasons.length ? 'watch' : 'on_track', reasons };
  }

  if (!m.lastActiveAt) flag(3, 'has never opened the LMS');
  // Someone who joins class straight from Zoom never stamps a visit, so a
  // quiet LMS weighs less for a student who was in class.
  else if (m.daysQuietAtWindowEnd >= 7) flag(m.classesAttended > 0 ? 1 : 2, `no LMS visit for ${m.daysQuietAtWindowEnd} days`);

  if (m.classesHeld > 0 && m.classesAttended === 0) flag(2, m.classesHeld === 1 ? "missed this week's class" : `missed all ${m.classesHeld} classes this week`);
  else if (m.classesHeld > 1 && m.classesAttended / m.classesHeld < 0.5) flag(1, `attended ${m.classesAttended} of ${m.classesHeld} classes this week`);

  if (m.overdue > 0) flag(Math.min(m.overdue, 2), `${plural(m.overdue, 'piece')} of work overdue`);

  if (m.expectedPct != null && m.completionPct != null && m.expectedPct >= 20 && m.completionPct < m.expectedPct - 30) {
    flag(1, `lessons ${m.completionPct}% done against ~${m.expectedPct}% of the course elapsed`);
  }

  const status = !m.lastActiveAt || score >= 3 ? 'at_risk' : score >= 1 ? 'watch' : 'on_track';
  return { status, reasons };
}

// ── loading ─────────────────────────────────────────────────────────────────

/** Everything the report reads, in three waves of parallel queries. */
async function load(W, P, now, weeksBack) {
  const programs = (await Program.find().select('title modules._id modules.chapters._id modules.chapters.topics._id').lean())
    .map((p) => ({ ...p, key: programmeKeyOf(p.title) }))
    .filter((p) => p.key);
  const programIds = programs.map((p) => p._id);

  const allBatches = await Batch.find({ programId: { $in: programIds } })
    .select('name programId studentIds mentorIds startDate endDate createdAt workSet').sort({ startDate: 1, name: 1 }).lean();
  const batches = allBatches.map((b) => ({ ...b, phase: batchPhase(b, W, now) })).filter((b) => b.phase);
  const batchIds = batches.map((b) => b._id);
  const studentIds = [...new Set(batches.flatMap((b) => (b.studentIds || []).map(String)))];
  const weekRange = { $gte: W.from, $lt: W.to };
  const twoWeeks = { $gte: P.from, $lt: W.to };

  const [users, staff, sessions, reviews, assignments, progress, doubts, showcases, announcements, certificates] = await Promise.all([
    User.find({ _id: { $in: studentIds }, role: 'student' }).select('fullName email lastActiveAt createdAt batchJoins blocked.lms').lean(),
    User.find({ role: { $in: ['mentor', 'admin'] } }).select('fullName email role').lean(),
    Session.find({ batchId: { $in: batchIds } }).select('batchId title startsAt endsAt').sort({ startsAt: 1 }).lean(),
    ClassReview.find({ batchId: { $in: batchIds }, createdAt: { $lt: W.to } })
      .select('sessionId batchId studentId overall useful understanding instructor comment attended createdAt').sort({ createdAt: -1 }).lean(),
    // Every batch of the three, not only those in the report: a student in two
    // batches may have handed a piece of work in on the other batch's row.
    Assignment.find({ batchId: { $in: allBatches.map((b) => b._id) } }).select('batchId type title dueDate').sort({ createdAt: 1, _id: 1 }).lean(),
    Progress.find({ studentId: { $in: studentIds }, programId: { $in: programIds } }).select('studentId programId completedTopics updatedAt').lean(),
    Doubt.find({ batchId: { $in: batchIds }, kind: 'doubt', createdAt: { $lt: W.to } }).select('batchId authorId createdAt comments.authorId').lean(),
    Showcase.find({ batchId: { $in: batchIds }, createdAt: twoWeeks }).select('batchId studentId title createdAt').lean(),
    Announcement.find({ batchId: { $in: batchIds }, createdAt: weekRange }).select('batchId title createdAt').sort({ createdAt: 1 }).lean(),
    Certificate.find({ programId: { $in: programIds } }).select('programId batchId studentName programTitle batchName issuedAt sentAt revokedAt').lean(),
  ]);

  const held = sessions.filter((s) => sessionEnd(s) <= W.cutoff);
  const weekSessionIds = sessions.filter((s) => W.has(s.startsAt)).map((s) => s._id);

  const [attendance, submissions, zoomUnmatched] = await Promise.all([
    Attendance.find({ sessionId: { $in: held.map((s) => s._id) } }).select('sessionId studentId status attendedMs').lean(),
    Submission.find({ assignmentId: { $in: assignments.map((a) => a._id) }, studentId: { $in: studentIds }, isDeleted: false })
      .select('assignmentId studentId status score gradedBy submittedAt createdAt updatedAt checkStatus').lean(),
    ZoomUnmatched.find({ sessionIds: { $in: weekSessionIds }, resolvedUserId: null, ignored: false }).select('sessionIds name').lean(),
  ]);

  const desk = await loadDesk(W, now, weeksBack, programIds);
  return { programs, allBatches, batches, users, staff, sessions, reviews, assignments, progress, doubts, showcases, announcements, certificates, attendance, submissions, zoomUnmatched, desk };
}

/** Mail, support, masterclasses, doubt sessions, specialisations: not per batch. */
async function loadDesk(W, now, weeksBack, programIds) {
  const weekRange = { $gte: W.from, $lt: W.to };
  const current = weeksBack === 0;
  const ahead = (days) => ({ $gte: new Date(now), $lt: new Date(now + days * DAY) });

  const [campaigns, scheduled, reminded, opened, dueReminded, tickets, openTickets, newAccounts, webinars, doubtSessions, specialisations, allotments] = await Promise.all([
    MailCampaign.find({ $or: [{ finishedAt: weekRange }, { status: 'sending', startedAt: weekRange }] })
      .select('subject batchIds includeMentors sendAt finishedAt status recipients delivered failed error').sort({ finishedAt: 1 }).lean(),
    current ? MailCampaign.find({ status: 'scheduled', sendAt: ahead(7) }).select('subject batchIds sendAt').sort({ sendAt: 1 }).lean() : [],
    Session.find({ $or: [{ remindedHourAt: weekRange }, { remindedStartAt: weekRange }] }).select('batchId remindedHourAt remindedStartAt').lean(),
    Assignment.find({ openMailedAt: weekRange }).select('batchId title').lean(),
    // The due reminder goes 24h before the deadline and records the deadline,
    // not the send, so the send time is that deadline less a day.
    Assignment.find({ dueReminderFor: { $gte: new Date(W.fromMs + DAY), $lt: new Date(W.toMs + DAY) } }).select('batchId title').lean(),
    SupportTicket.find({ $or: [{ createdAt: weekRange }, { resolvedAt: weekRange }] }).select('category status subject createdAt resolvedAt').lean(),
    current ? SupportTicket.find({ status: 'open' }).select('subject category createdAt lastMessageAt').lean() : [],
    User.countDocuments({ role: 'student', createdAt: weekRange }),
    Webinar.find({ startsAt: { $gte: W.from, $lt: new Date(W.toMs + 14 * DAY) } }).select('title startsAt recordingUrl resources').sort({ startsAt: 1 }).lean(),
    DoubtSession.find({ programId: { $in: programIds }, slotsAt: { $elemMatch: { $gte: W.from, $lt: new Date(W.toMs + 7 * DAY) } } })
      .select('programId batchIds title slotsAt slotMinutes bookingsClosedAt cancelledAt').lean(),
    Specialisation.find().select('title order').sort({ order: 1 }).lean(),
    SpecialisationAllotment.find().select('studentId specialisationId status allottedAt').lean(),
  ]);
  const bookings = doubtSessions.length
    ? await DoubtBooking.find({ sessionId: { $in: doubtSessions.map((s) => s._id) } }).select('sessionId joinUrl').lean()
    : [];
  return { campaigns, scheduled, reminded, opened, dueReminded, tickets, openTickets, newAccounts, webinars, doubtSessions, bookings, specialisations, allotments };
}

// ── the report ──────────────────────────────────────────────────────────────

/** The whole report for one week. Exported for scripts and tests. */
export async function buildWeeklyStats({ weeksBack = 0, now = Date.now() } = {}) {
  const W = mkWin(weekWindow(weeksBack, now), now);
  const P = mkWin(weekWindow(weeksBack + 1, now), now);
  const current = weeksBack === 0;
  const d = await load(W, P, now, weeksBack);

  // ── lookups ──
  const userById = new Map(d.users.map((u) => [String(u._id), u]));
  const staffById = new Map(d.staff.map((u) => [String(u._id), u]));
  const programById = new Map(d.programs.map((p) => [String(p._id), p]));
  const anyBatchById = new Map(d.allBatches.map((b) => [String(b._id), b]));
  const sessionsByBatch = group(d.sessions, (s) => s.batchId);
  const sessionById = new Map(d.sessions.map((s) => [String(s._id), s]));
  const markOf = new Map(d.attendance.map((a) => [`${a.sessionId}:${a.studentId}`, a]));
  const reviewsByBatch = group(d.reviews, (r) => r.batchId);
  const doubtsByBatch = group(d.doubts, (x) => x.batchId);
  const showByBatch = group(d.showcases, (x) => x.batchId);
  const annByBatch = group(d.announcements, (x) => x.batchId);
  const rowsByBatch = group(d.assignments, (a) => a.batchId);
  // The work a batch actually sets. A work set retires rows a batch kept only
  // because someone handed in against them (Generalist Nov keeps the old
  // weekly rows): the LMS hides them from that batch, and so does the report.
  const workOf = (b) => (rowsByBatch.get(String(b._id)) || []).filter((a) => !workSetFor(b.workSet)?.retired?.(a));
  const subsByAssignment = group(d.submissions, (s) => s.assignmentId);
  const unmatchedBySession = new Map();
  for (const z of d.zoomUnmatched) for (const sid of z.sessionIds || []) unmatchedBySession.set(String(sid), (unmatchedBySession.get(String(sid)) || 0) + 1);

  // A piece of work is the same work in two batches of one programme, so a
  // student in both is credited wherever they handed it in.
  const workKey = (a) => `${idOf(anyBatchById.get(String(a.batchId))?.programId)}|${curriculumTitleOf(a.title)}`;
  const assignmentById = new Map(d.assignments.map((a) => [String(a._id), a]));
  const subOfWork = new Map();
  const rank = (s) => (s.status === 'graded' ? 2 : 1);
  for (const s of d.submissions) {
    const a = assignmentById.get(String(s.assignmentId));
    if (!a) continue;
    const k = `${s.studentId}|${workKey(a)}`;
    const have = subOfWork.get(k);
    if (!have || rank(s) > rank(have) || (rank(s) === rank(have) && handedInAt(s) > handedInAt(have))) subOfWork.set(k, s);
  }

  const topicIds = new Map(d.programs.map((p) => [String(p._id), new Set(
    (p.modules || []).flatMap((m) => (m.chapters || []).flatMap((c) => (c.topics || []).map((t) => String(t._id)))),
  )]));
  const progressOf = new Map(d.progress.map((p) => [`${p.studentId}:${p.programId}`, p]));
  // Only real lesson ids count: a renamed lesson leaves a dead id behind.
  const completionOf = (sid, pid) => {
    const ids = topicIds.get(String(pid));
    if (!ids?.size) return null;
    const done = (progressOf.get(`${sid}:${pid}`)?.completedTopics || []).filter((t) => ids.has(String(t))).length;
    return { done, total: ids.size, pct: pct(done, ids.size) };
  };
  const enrolledAt = (u, batchId) => {
    const row = (u.batchJoins || []).find((j) => String(j.batchId) === String(batchId));
    return new Date(row?.at || u.createdAt).getTime();
  };
  const isStaff = (id) => staffById.has(String(id));
  const answered = (x) => (x.comments || []).some((c) => isStaff(c.authorId));
  const nameOf = (id) => { const u = userById.get(String(id)); return u ? u.fullName || u.email : ''; };

  const courseOf = (b) => {
    const start = b.startDate ? new Date(b.startDate).getTime() : null;
    const end = b.endDate ? new Date(b.endDate).getTime() : null;
    const all = sessionsByBatch.get(String(b._id)) || [];
    const elapsed = start && end && end > start ? Math.max(0, Math.min(100, Math.round(((W.cutoff - start) / (end - start)) * 100))) : null;
    const week = start && W.cutoff > start ? Math.min(Math.ceil((W.cutoff - start) / WEEK), end ? Math.ceil((end - start) / WEEK) : Infinity) : null;
    const ofWeeks = start && end ? Math.ceil((end - start) / WEEK) : null;
    const held = all.filter((s) => sessionEnd(s) <= W.cutoff).length;
    return {
      summary: week
        ? `week ${week}${ofWeeks ? ` of ${ofWeeks}` : ''}, ${all.length ? `${held} of ${all.length} classes held` : 'no classes scheduled yet'}`
        : 'not started',
      week,
      of_weeks: ofWeeks,
      elapsed_pct: elapsed,
      classes_held: held,
      classes_scheduled: all.length,
    };
  };

  /** One batch's figures for one week; used for this week and the last. */
  const weekOf = (b, X) => {
    const bid = String(b._id);
    const enrolled = new Set((b.studentIds || []).map(String).filter((sid) => userById.has(sid)));
    const classes = (sessionsByBatch.get(bid) || []).filter((s) => X.has(s.startsAt));
    const heldC = classes.filter((s) => sessionEnd(s) <= X.cutoff);
    const marksOf = (s) => [...enrolled].map((sid) => markOf.get(`${s._id}:${sid}`)).filter(Boolean);
    const marks = heldC.flatMap(marksOf);
    const present = marks.filter((a) => a.status === 'present');
    const rows = workOf(b);
    const subs = rows.flatMap((a) => (subsByAssignment.get(String(a._id)) || []).filter((s) => enrolled.has(String(s.studentId))));
    const handIns = subs.filter((s) => X.has(handedInAt(s)));
    // Submission keeps no grading date: a graded row last touched in the week.
    const graded = subs.filter((s) => s.status === 'graded' && X.has(s.updatedAt));
    const reviews = (reviewsByBatch.get(bid) || []).filter((r) => X.has(r.createdAt));
    const doubts = (doubtsByBatch.get(bid) || []).filter((x) => X.has(x.createdAt));
    const shows = (showByBatch.get(bid) || []).filter((x) => X.has(x.createdAt));
    // Engaged = did something. A visit is not counted: the LMS keeps only the
    // latest one, so last week's visits are unknowable and the trend would lie.
    const engaged = new Set([
      ...present.map((a) => String(a.studentId)),
      ...handIns.map((s) => String(s.studentId)),
      ...reviews.map((r) => String(r.studentId)),
      ...doubts.map((x) => String(x.authorId)),
      ...shows.map((x) => String(x.studentId)),
    ].filter((sid) => enrolled.has(sid)));
    const scored = graded.filter((s) => s.score != null);
    return {
      enrolled, classes, heldC, marksOf, handIns, graded, reviews, doubts, shows, engaged,
      figures: {
        classes_held: heldC.length,
        attendance_pct: pct(present.length, marks.length),
        live_hours: round1(sum(present.map((a) => a.attendedMs || 0)) / HOUR),
        engaged_students: engaged.size,
        engaged_pct: pct(engaged.size, enrolled.size),
        hand_ins: handIns.length,
        graded: graded.length,
        graded_by_ai: graded.filter((s) => s.gradedBy === 'ai').length,
        graded_by_mentor: graded.filter((s) => s.gradedBy === 'mentor').length,
        avg_score: avg(scored.map((s) => s.score)),
        class_rating: avg(reviews.map((r) => r.overall)),
        reviews: reviews.length,
        doubts_asked: doubts.length,
      },
    };
  };

  // ── per batch ──
  const batchReports = d.batches.map((b) => {
    const bid = String(b._id);
    const program = programById.get(idOf(b.programId));
    const pid = idOf(b.programId);
    const now7 = weekOf(b, W);
    const last7 = weekOf(b, P);
    const { enrolled } = now7;
    const course = courseOf(b);
    const heldAll = (sessionsByBatch.get(bid) || []).filter((s) => sessionEnd(s) <= W.cutoff);
    const rows = workOf(b);
    const subFor = (sid, a) => {
      const s = subOfWork.get(`${sid}|${workKey(a)}`);
      return s && handedInAt(s) < W.cutoff ? s : null;
    };
    // Work the batch has reached: its deadline has passed, or someone handed it in.
    const reached = rows.filter((a) => (a.dueDate && new Date(a.dueDate).getTime() < W.cutoff) || [...enrolled].some((sid) => subFor(sid, a)));

    // ── students ──
    const students = [...enrolled].map((sid) => {
      const u = userById.get(sid);
      const joined = enrolledAt(u, bid);
      const theirHeld = heldAll.filter((s) => new Date(s.startsAt).getTime() >= joined);
      const theirMarks = theirHeld.map((s) => markOf.get(`${s._id}:${sid}`)).filter(Boolean);
      const weekHeld = theirHeld.filter((s) => W.has(s.startsAt));
      const weekMarks = weekHeld.map((s) => markOf.get(`${s._id}:${sid}`)).filter(Boolean);
      const weekAttended = weekMarks.filter((a) => a.status === 'present').length;
      const subs = rows.map((a) => subFor(sid, a)).filter(Boolean);
      const graded = subs.filter((s) => s.status === 'graded' && s.score != null);
      const overdue = rows.filter((a) => a.dueDate && new Date(a.dueDate).getTime() < W.cutoff && !subFor(sid, a)).length;
      const c = completionOf(sid, pid);
      const lastActive = u.lastActiveAt ? new Date(u.lastActiveAt).getTime() : null;
      const { status, reasons } = assessStudent({
        lastActiveAt: lastActive,
        daysQuietAtWindowEnd: lastActive ? Math.floor((W.cutoff - lastActive) / DAY) : null,
        classesHeld: weekHeld.length,
        classesAttended: weekAttended,
        overdue,
        completionPct: c?.pct ?? null,
        expectedPct: course.elapsed_pct,
        ended: b.phase === 'ended',
      });
      const alsoIn = d.batches.filter((x) => String(x._id) !== bid && (x.studentIds || []).some((y) => String(y) === sid)).map((x) => cleanName(x.name));
      return {
        name: u.fullName || u.email,
        email: u.email,
        status,
        reasons,
        ...(u.blocked?.lms ? { blocked: true } : {}),
        ...(alsoIn.length ? { also_in: alsoIn } : {}),
        last_active: ist(u.lastActiveAt),
        // true/false where provable; null when their latest visit is after the week.
        opened_lms_this_week: lastActive == null ? false : lastActive >= W.toMs ? null : lastActive >= W.fromMs,
        this_week: {
          classes_attended: weekAttended,
          classes_held: weekHeld.length,
          live_minutes: Math.round(sum(weekMarks.map((a) => a.attendedMs || 0)) / 60000),
          hand_ins: subs.filter((s) => W.has(handedInAt(s))).length,
          reviews: now7.reviews.filter((r) => String(r.studentId) === sid).length,
          doubts: now7.doubts.filter((x) => String(x.authorId) === sid).length,
        },
        to_date: {
          attendance_pct: pct(theirMarks.filter((a) => a.status === 'present').length, theirMarks.length),
          classes_attended: theirMarks.filter((a) => a.status === 'present').length,
          classes_held: theirHeld.length,
          work_handed_in: subs.length,
          work_reached: reached.length,
          work_graded: graded.length,
          avg_score: avg(graded.map((s) => s.score)),
          overdue,
          lessons_pct: c?.pct ?? null,
          lessons_done: c?.done ?? null,
        },
      };
    });
    const order = { at_risk: 0, watch: 1, on_track: 2 };
    students.sort((x, y) => order[x.status] - order[y.status] || x.name.localeCompare(y.name));

    // ── this week's classes ──
    const classes = now7.classes.map((s) => {
      const held = sessionEnd(s) <= W.cutoff;
      const marks = held ? now7.marksOf(s) : [];
      const present = marks.filter((a) => a.status === 'present');
      const rs = now7.reviews.filter((r) => String(r.sessionId) === String(s._id));
      const unmatched = unmatchedBySession.get(String(s._id)) || 0;
      return {
        title: s.title,
        when: ist(s.startsAt),
        held,
        present: present.length,
        absent: marks.length - present.length,
        absent_students: marks.filter((a) => a.status !== 'present').map((a) => nameOf(a.studentId)).filter(Boolean).sort(),
        present_students: present.map((a) => nameOf(a.studentId)).filter(Boolean).sort(),
        attendance_pct: pct(present.length, marks.length),
        avg_live_minutes: present.length ? Math.round(sum(present.map((a) => a.attendedMs || 0)) / present.length / 60000) : null,
        rating: avg(rs.map((r) => r.overall)),
        reviews: rs.length,
        ...(unmatched ? { zoom_joins_unmatched: unmatched } : {}),
      };
    });

    // ── work ──
    const ownSubs = rows.flatMap((a) => (subsByAssignment.get(String(a._id)) || []).filter((s) => enrolled.has(String(s.studentId))));
    const awaiting = ownSubs.filter((s) => s.status === 'submitted' && (s.checkStatus === 'READY' || s.checkStatus == null));
    const oldestAwaiting = awaiting.length ? Math.min(...awaiting.map(handedInAt)) : null;
    const assignments = rows.map((a) => {
      const subs = [...enrolled].map((sid) => subFor(sid, a)).filter(Boolean);
      const g = subs.filter((s) => s.status === 'graded' && s.score != null);
      return {
        title: a.title,
        type: a.type,
        due: ist(a.dueDate),
        handed_in: subs.length,
        of: enrolled.size,
        handed_in_this_week: subs.filter((s) => W.has(handedInAt(s))).length,
        due_passed: !!a.dueDate && new Date(a.dueDate).getTime() < W.cutoff,
        not_handed_in: [...enrolled].filter((sid) => !subFor(sid, a)).map(nameOf).filter(Boolean).sort(),
        handed_in_students: subs.map((s) => ({
          name: nameOf(s.studentId),
          at: ist(handedInAt(s)),
          state: handInState(s),
          ...(a.dueDate && handedInAt(s) > new Date(a.dueDate).getTime() ? { late: true } : {}),
        })).filter((x) => x.name).sort((x, y) => x.name.localeCompare(y.name)),
        graded: g.length,
        avg_score: avg(g.map((s) => s.score)),
      };
    });
    const shown = assignments.filter((a, i) => a.handed_in > 0 || (rows[i].dueDate && new Date(rows[i].dueDate).getTime() < W.toMs + WEEK));

    // ── feedback and course to date ──
    const rv = now7.reviews;
    const sessionTitle = (id) => sessionById.get(String(id))?.title || '';
    const allReviews = reviewsByBatch.get(bid) || [];
    const certs = d.certificates.filter((c) => String(c.batchId) === bid && !c.revokedAt && new Date(c.issuedAt).getTime() < W.toMs);
    const allMarks = heldAll.flatMap(now7.marksOf);
    const handedReached = sum([...enrolled].map((sid) => reached.filter((a) => subFor(sid, a)).length));
    const scoredAll = [...enrolled].flatMap((sid) => rows.map((a) => subFor(sid, a)).filter((s) => s && s.status === 'graded' && s.score != null));
    const completions = [...enrolled].map((sid) => completionOf(sid, pid)?.pct).filter((v) => v != null);
    const next = (sessionsByBatch.get(bid) || []).find((s) => new Date(s.startsAt).getTime() >= W.toMs);

    const report = {
      name: cleanName(b.name),
      programme: program?.title || '',
      phase: b.phase,
      dates: { start: ist(b.startDate), end: ist(b.endDate) },
      course,
      mentors: (b.mentorIds || []).map((id) => staffById.get(String(id))?.fullName || staffById.get(String(id))?.email).filter(Boolean),
      enrolled: enrolled.size,
      this_week: {
        ...now7.figures,
        opened_lms: students.filter((s) => s.opened_lms_this_week === true).length,
        showcase_entries: now7.shows.length,
        notices_posted: (annByBatch.get(bid) || []).map((a) => a.title),
      },
      vs_last_week: {
        attendance_pct: trend(now7.figures.attendance_pct, last7.figures.attendance_pct),
        engaged_pct: trend(now7.figures.engaged_pct, last7.figures.engaged_pct),
        hand_ins: trend(now7.figures.hand_ins, last7.figures.hand_ins),
        avg_score: trend(now7.figures.avg_score, last7.figures.avg_score),
        class_rating: trend(now7.figures.class_rating, last7.figures.class_rating),
      },
      to_date: {
        attendance_pct: pct(allMarks.filter((a) => a.status === 'present').length, allMarks.length),
        work_reached: reached.length,
        work_set: rows.length,
        hand_in_rate_pct: pct(handedReached, enrolled.size * reached.length),
        avg_score: avg(scoredAll.map((s) => s.score)),
        class_rating: avg(allReviews.map((r) => r.overall)),
        reviews: allReviews.length,
        avg_lessons_pct: completions.length ? Math.round(sum(completions) / completions.length) : null,
        certificates_issued: certs.length,
      },
      classes,
      next_class: next ? { title: next.title, when: ist(next.startsAt) } : null,
      feedback: {
        reviews: rv.length,
        overall: avg(rv.map((r) => r.overall)),
        useful: avg(rv.map((r) => r.useful)),
        understanding: avg(rv.map((r) => r.understanding)),
        instructor: avg(rv.map((r) => r.instructor)),
        low_ratings: rv.filter((r) => r.overall <= 2).length,
        comments: rv.filter((r) => r.comment).slice(0, 12).map((r) => ({
          class: sessionTitle(r.sessionId),
          student: nameOf(r.studentId),
          overall: r.overall,
          attended: r.attended,
          comment: r.comment.length > 400 ? `${r.comment.slice(0, 400)}…` : r.comment,
        })),
      },
      work: {
        assignments: shown,
        not_yet_reached: assignments.length - shown.length,
        // The grading queue as it stands now, not as it stood that week.
        grading_queue_now: {
          awaiting: awaiting.length,
          oldest_hours: oldestAwaiting ? Math.floor((now - oldestAwaiting) / HOUR) : null,
          needs_fixes: ownSubs.filter((s) => s.checkStatus === 'NEEDS_FIXES').length,
          check_failed: ownSubs.filter((s) => s.checkStatus === 'CHECK_FAILED').length,
        },
        showcase: now7.shows.map((x) => ({ student: nameOf(x.studentId), title: x.title })),
      },
      forum: {
        doubts_this_week: now7.doubts.length,
        answered_by_staff: now7.doubts.filter(answered).length,
        unanswered_now: (doubtsByBatch.get(bid) || []).filter((x) => !answered(x)).length,
      },
      student_status: {
        at_risk: students.filter((s) => s.status === 'at_risk').length,
        watch: students.filter((s) => s.status === 'watch').length,
        on_track: students.filter((s) => s.status === 'on_track').length,
      },
      students,
    };
    return { b, key: program?.key, now7, last7, report };
  });

  // ── attention list: one ranked list ──
  const attention = [];
  const add = (severity, programme, batch, issue, action) => attention.push({ severity, programme, batch, issue, action });
  for (const { key, report: r } of batchReports) {
    const prog = PROGRAMMES.find((p) => p.key === key)?.name || r.programme;
    if (r.phase === 'not_started') continue;
    const t = r.this_week;
    if (t.classes_held && t.attendance_pct != null && t.attendance_pct < 50) add('high', prog, r.name, `Attendance ${t.attendance_pct}% this week.`, 'Ask the mentor why, and nudge the absent students before the next class.');
    else if (r.vs_last_week.attendance_pct.change != null && r.vs_last_week.attendance_pct.change <= -15) add('medium', prog, r.name, `Attendance fell ${Math.abs(r.vs_last_week.attendance_pct.change)} points to ${t.attendance_pct}%.`, 'Check whether the class time or a clash is the cause.');
    if (t.reviews >= 3 && t.class_rating != null && t.class_rating < 3.5) add('high', prog, r.name, `Classes rated ${t.class_rating}/5 from ${t.reviews} reviews.`, 'Read the comments with the mentor this week.');
    if (r.feedback.low_ratings >= 2) add('medium', prog, r.name, `${plural(r.feedback.low_ratings, 'review')} rated the class 2/5 or lower.`, 'Read those comments.');
    const atRisk = r.student_status.at_risk;
    // A share alone would call one student in a batch of one a crisis.
    if (atRisk >= 3 && atRisk / r.enrolled >= 0.25) add('high', prog, r.name, `${atRisk} of ${r.enrolled} students at risk.`, "Contact them this week: names and reasons are in the batch's students list.");
    else if (atRisk) add('medium', prog, r.name, `${plural(atRisk, 'student')} at risk.`, "Contact them this week: names and reasons are in the batch's students list.");
    if (current) {
      const q = r.work.grading_queue_now;
      if (q.oldest_hours != null && q.oldest_hours > 24) add(q.oldest_hours > 72 ? 'high' : 'medium', prog, r.name, `${plural(q.awaiting, 'hand-in')} waiting for a grade, oldest ${Math.max(1, Math.round(q.oldest_hours / 24))} day(s).`, 'The AI grader normally clears these in minutes: grade by hand or check the grader.');
      if (q.check_failed) add('medium', prog, r.name, `${plural(q.check_failed, 'hand-in')} failed the Drive check.`, 'Open them; the student may not know.');
      if (r.forum.unanswered_now) add('medium', prog, r.name, `${plural(r.forum.unanswered_now, 'forum doubt')} without a mentor answer.`, 'Ask the mentor to answer them.');
    }
    const unmatched = sum(r.classes.map((c) => c.zoom_joins_unmatched || 0));
    if (unmatched) add('low', prog, r.name, `${plural(unmatched, 'Zoom join')} matched to no student, so attendance is understated.`, "Match them on the class's Mark attendance sheet.");
    if (r.phase === 'ended' && r.to_date.certificates_issued < r.enrolled) add('low', prog, r.name, `Batch has ended; ${r.to_date.certificates_issued} of ${r.enrolled} certificates issued.`, 'Issue the remaining certificates or note who is not eligible.');
  }

  // ── desk ──
  const desk = buildDesk(d, W, now, current, anyBatchById, programById);
  if (desk.mail.totals.campaign_mails_failed) add('medium', null, null, `${plural(desk.mail.totals.campaign_mails_failed, 'campaign mail')} failed to send.`, 'Open the failures on the Mail tab.');
  if (current && desk.support.waiting_over_48h_now) add('high', null, null, `${plural(desk.support.waiting_over_48h_now, 'support ticket')} waiting over 48h for the team.`, 'Answer them on the Support tab.');
  const sevRank = { high: 0, medium: 1, low: 2 };
  attention.sort((x, y) => sevRank[x.severity] - sevRank[y.severity]);

  // ── per programme ──
  const programmes = PROGRAMMES.map((p) => {
    const mine = batchReports.filter((x) => x.key === p.key);
    const running = mine.filter((x) => x.report.phase !== 'not_started');
    const studentsN = new Set(running.flatMap((x) => [...x.now7.enrolled])).size;
    const fig = (which) => {
      const ws = running.map((x) => x[which]);
      const marks = ws.flatMap((w) => w.heldC.flatMap(w.marksOf));
      const engaged = new Set(ws.flatMap((w) => [...w.engaged]));
      const graded = ws.flatMap((w) => w.graded).filter((s) => s.score != null);
      const reviews = ws.flatMap((w) => w.reviews);
      return {
        classes_held: sum(ws.map((w) => w.heldC.length)),
        attendance_pct: pct(marks.filter((a) => a.status === 'present').length, marks.length),
        engaged_pct: pct(engaged.size, studentsN),
        hand_ins: sum(ws.map((w) => w.handIns.length)),
        graded: sum(ws.map((w) => w.graded.length)),
        avg_score: avg(graded.map((s) => s.score)),
        class_rating: avg(reviews.map((r) => r.overall)),
        reviews: reviews.length,
      };
    };
    const tw = fig('now7');
    const lw = fig('last7');
    const atRisk = sum(running.map((x) => x.report.student_status.at_risk));
    const issues = attention.filter((a) => a.programme === p.name);
    const status = !mine.length ? 'no_batch' : !running.length ? 'not_started'
      : issues.some((a) => a.severity === 'high') ? 'needs_attention' : issues.some((a) => a.severity === 'medium') ? 'watch' : 'on_track';
    const certs = d.certificates.filter((c) => programById.get(String(c.programId))?.key === p.key && !c.revokedAt);
    const marksToDate = running.flatMap((x) => (sessionsByBatch.get(String(x.b._id)) || []).filter((s) => sessionEnd(s) <= W.cutoff).flatMap(x.now7.marksOf));
    return {
      key: p.key,
      name: p.name,
      status,
      batches_running: running.filter((x) => x.report.phase === 'running').length,
      students: studentsN,
      this_week: { ...tw, students_at_risk: atRisk },
      vs_last_week: {
        attendance_pct: trend(tw.attendance_pct, lw.attendance_pct),
        engaged_pct: trend(tw.engaged_pct, lw.engaged_pct),
        hand_ins: trend(tw.hand_ins, lw.hand_ins),
        avg_score: trend(tw.avg_score, lw.avg_score),
        class_rating: trend(tw.class_rating, lw.class_rating),
      },
      to_date: {
        attendance_pct: pct(marksToDate.filter((a) => a.status === 'present').length, marksToDate.length),
        avg_score: avg(running.map((x) => x.report.to_date.avg_score).filter((v) => v != null)),
        class_rating: avg(running.flatMap((x) => (reviewsByBatch.get(String(x.b._id)) || []).map((r) => r.overall))),
        avg_lessons_pct: avg(running.map((x) => x.report.to_date.avg_lessons_pct).filter((v) => v != null)),
        certificates_issued: certs.filter((c) => new Date(c.issuedAt).getTime() < W.toMs).length,
        certificates_this_week: certs.filter((c) => W.has(c.issuedAt)).length,
      },
      top_issues: issues.slice(0, 3).map((a) => (a.batch ? `${a.batch}: ${a.issue}` : a.issue)),
      ...(!mine.length ? { note: 'No batch of this programme is running, ending or about to start in this week.' } : {}),
    };
  });

  // ── headline ──
  const live = batchReports.filter((x) => x.report.phase !== 'not_started');
  const allFig = (which) => {
    const ws = live.map((x) => x[which]);
    const students = new Set(ws.flatMap((w) => [...w.enrolled]));
    const marks = ws.flatMap((w) => w.heldC.flatMap(w.marksOf));
    const present = marks.filter((a) => a.status === 'present');
    const graded = ws.flatMap((w) => w.graded);
    const reviews = ws.flatMap((w) => w.reviews);
    return {
      students: students.size,
      engaged_pct: pct(new Set(ws.flatMap((w) => [...w.engaged])).size, students.size),
      classes_held: sum(ws.map((w) => w.heldC.length)),
      attendance_pct: pct(present.length, marks.length),
      live_hours: round1(sum(present.map((a) => a.attendedMs || 0)) / HOUR),
      hand_ins: sum(ws.map((w) => w.handIns.length)),
      graded: graded.length,
      avg_score: avg(graded.filter((s) => s.score != null).map((s) => s.score)),
      class_rating: avg(reviews.map((r) => r.overall)),
      reviews: reviews.length,
    };
  };
  const hNow = allFig('now7');
  const hLast = allFig('last7');
  const headline = Object.fromEntries(Object.keys(hNow).map((k) => [k, trend(hNow[k], hLast[k])]));
  // A student in two batches is one person: their worst status counts once.
  const worst = new Map();
  const sRank = { at_risk: 0, watch: 1, on_track: 2 };
  for (const x of live) for (const s of x.report.students) {
    if (!worst.has(s.email) || sRank[s.status] < sRank[worst.get(s.email)]) worst.set(s.email, s.status);
  }
  const atRiskTotal = [...worst.values()].filter((s) => s === 'at_risk').length;
  const inReport = new Set(d.batches.map((b) => String(b._id)));
  const newEnrolments = d.users.flatMap((u) => (u.batchJoins || []).filter((j) => inReport.has(String(j.batchId)) && W.has(j.at))).length;

  // ── summary lines for the CEO ──
  const arrow = (c, unit = ' pts') => (c == null || c === 0 ? '' : ` (${c > 0 ? '▲' : '▼'} ${Math.abs(c)}${unit} on last week)`);
  const runningProgs = programmes.filter((p) => !['no_batch', 'not_started'].includes(p.status));
  const summary = [
    `${hNow.students} students across ${plural(live.filter((x) => x.report.phase === 'running').length, 'running batch', 'running batches')}${live.some((x) => x.report.phase === 'ended') ? ` and ${plural(live.filter((x) => x.report.phase === 'ended').length, 'batch', 'batches')} that ended recently` : ''} in ${plural(runningProgs.length, 'programme')}${newEnrolments ? `; ${newEnrolments} new enrolments this week` : ''}.`,
    hNow.classes_held
      ? `${plural(hNow.classes_held, 'class', 'classes')} held, attendance ${hNow.attendance_pct}%${arrow(headline.attendance_pct.change)}; ${hNow.engaged_pct}% of students did something this week${arrow(headline.engaged_pct.change)}.`
      : `No classes were held this week; ${hNow.engaged_pct ?? 0}% of students did something on the LMS.`,
    `${plural(hNow.hand_ins, 'hand-in')} this week, ${hNow.graded} graded.`,
    hNow.reviews ? `Classes rated ${hNow.class_rating}/5 from ${plural(hNow.reviews, 'review')}${arrow(headline.class_rating.change, '')}.` : 'No class reviews this week.',
    `${plural(atRiskTotal, 'student')} at risk; ${plural(attention.filter((a) => a.severity === 'high').length, 'high-priority issue')}.`,
    ...programmes.filter((p) => p.status === 'no_batch').map((p) => `${p.name}: no batch in this period.`),
    ...programmes.filter((p) => p.status === 'not_started').map((p) => `${p.name}: next batch has not started yet.`),
  ];

  // ── specialisations (Generalist) ──
  const genStudents = new Set(batchReports.filter((x) => x.key === 'generalist').flatMap((x) => [...x.now7.enrolled]));
  const specTitle = new Map(d.desk.specialisations.map((s) => [String(s._id), s.title]));
  const allotOf = new Map(d.desk.allotments.map((a) => [String(a.studentId), a]));
  const genAllot = [...genStudents].map((sid) => allotOf.get(sid)).filter(Boolean);
  const specialisations = genStudents.size ? {
    students: genStudents.size,
    allotted: genAllot.filter((a) => a.status === 'allotted').length,
    opted_out: genAllot.filter((a) => a.status === 'opted_out').length,
    undecided: genStudents.size - genAllot.length,
    allotted_this_week: genAllot.filter((a) => a.status === 'allotted' && W.has(a.allottedAt)).length,
    by_track: Object.fromEntries([...group(genAllot.filter((a) => a.status === 'allotted'), (a) => specTitle.get(String(a.specialisationId)) || 'unknown')].map(([t, v]) => [t, v.length])),
  } : null;

  // ── doubt sessions per programme ──
  const bookingsBy = group(d.desk.bookings, (x) => x.sessionId);
  const doubtSessionsOf = (key) => d.desk.doubtSessions
    .filter((s) => programById.get(String(s.programId))?.key === key && !s.cancelledAt)
    .map((s) => {
      const first = (s.slotsAt || [])[0];
      const bk = bookingsBy.get(String(s._id)) || [];
      return {
        title: s.title,
        when: ist(first),
        held: !!first && new Date(first).getTime() < W.cutoff,
        slots: (s.slotsAt || []).length,
        booked: bk.length,
        meet_links_sent: bk.filter((x) => x.joinUrl).length,
        batches: (s.batchIds || []).map((id) => cleanName(anyBatchById.get(String(id))?.name)).filter(Boolean),
      };
    });

  return {
    meta: {
      report: 'Menler LMS weekly report',
      schema_version: SCHEMA_VERSION,
      week: {
        label: weekLabel(W.from, W.to),
        weeks_back: weeksBack,
        from: ist(W.from),
        to: ist(W.to),
        from_utc: W.from.toISOString(),
        to_utc: W.to.toISOString(),
      },
      generated_at: ist(now),
      programmes: PROGRAMMES.map((p) => p.name),
      how_to_read: 'One report for everyone, read top to bottom: summary and headline for the week at a glance, needs_attention for what to act on, then programmes (always all three, in the order Kickstarter, Generalist, FDE), each with its own figures and every batch in full down to each student. Then mail, support, certificates and masterclasses. Each trend is {this_week, last_week, change}. Scores are out of 10, ratings out of 5, times IST. definitions explains every figure.',
    },
    summary,
    headline: {
      ...headline,
      students_at_risk: atRiskTotal,
      new_enrolments: newEnrolments,
      certificates_issued: d.certificates.filter((c) => !c.revokedAt && W.has(c.issuedAt)).length,
      mails_sent: desk.mail.totals.campaign_mails_delivered + desk.mail.totals.automatic_mails_estimated + desk.mail.totals.certificate_mails,
      support_tickets_opened: desk.support.opened,
    },
    needs_attention: attention,
    programmes: programmes.map((p) => ({
      ...p,
      batches: batchReports.filter((x) => x.key === p.key).map((x) => x.report),
      doubt_sessions: doubtSessionsOf(p.key),
      ...(p.key === 'generalist' && specialisations ? { specialisations } : {}),
    })),
    mail: desk.mail,
    support: desk.support,
    certificates: desk.certificates,
    masterclasses: desk.masterclasses,
    new_student_accounts: desk.new_student_accounts,
    definitions: {
      week: 'The 7 days ending at meta.week.to. weeks_back=0 ends at the moment of the call, so a task run at the same time each week covers every hour once.',
      batches: 'A batch is in the report if it ran during the week, ended up to 14 days before it, or starts within 60 days after it (phase not_started).',
      engaged: "Did something in the week: attended a class, handed in work, wrote a class review, asked a forum doubt or posted a showcase entry. LMS visits are reported separately (opened_lms) because past weeks' visits are not stored.",
      status: 'at_risk: never opened the LMS, or several signals at once. watch: one signal. on_track: none. reasons lists the signals. In a batch that has ended nobody is at_risk: watch means they finished with work or lessons undone. A student in two batches is assessed in each and counted once, at their worst, in the headline.',
      attendance: 'Present ÷ marked, for classes that ended inside the week, among students enrolled now. to_date counts every class held so far.',
      live_minutes: 'Time in live classes as measured by Zoom. The LMS records no reading or video time, so this is the only "time spent" there is; it is 0 where attendance was marked by hand or by the Join button alone.',
      work: "hand_ins: submissions handed in during the week. graded: graded rows last changed during the week (no grading date is stored). work_reached: pieces whose deadline has passed or that someone has handed in. hand_in_rate_pct: hand-ins on reached work ÷ (students × reached work). A hand-in on another batch's row of the same work counts.",
      grading_queue_now: 'Hand-ins waiting for a grade at the moment of the call, whatever week is reported.',
      lessons_pct: 'Lessons ticked done ÷ lessons in the programme. course.elapsed_pct is how far the batch is through its dates.',
      mail: 'Campaign counts are exact. Automatic reminders (class, assignment opened, due in 24h) are estimated from batch size. Welcome and password-reset mails are not stored in the LMS.',
      severity: 'high: act this week. medium: worth a look. low: housekeeping. needs_attention is ranked high, medium, low, and each item carries a suggested action.',
    },
  };
}

/** Mail, support, certificates, masterclasses, as report sections. */
function buildDesk(d, W, now, current, anyBatchById, programById) {
  const k = d.desk;
  const sizeOf = (id) => (anyBatchById.get(String(id))?.studentIds || []).length;
  const nameOf = (id) => cleanName(anyBatchById.get(String(id))?.name) || 'a batch no longer listed';
  const classSends = (s) => (W.has(s.remindedHourAt) ? 1 : 0) + (W.has(s.remindedStartAt) ? 1 : 0);
  const classMails = sum(k.reminded.map((s) => sizeOf(s.batchId) * classSends(s)));
  const openMails = sum(k.opened.map((a) => sizeOf(a.batchId)));
  const dueMails = sum(k.dueReminded.map((a) => sizeOf(a.batchId)));
  const certs = d.certificates.filter((c) => W.has(c.issuedAt) || W.has(c.sentAt));

  return {
    mail: {
      totals: {
        campaign_mails_delivered: sum(k.campaigns.map((c) => c.delivered || 0)),
        campaign_mails_failed: sum(k.campaigns.map((c) => c.failed || 0)),
        automatic_mails_estimated: classMails + openMails + dueMails,
        certificate_mails: certs.filter((c) => W.has(c.sentAt)).length,
      },
      campaigns: k.campaigns.map((c) => ({
        subject: c.subject,
        sent_at: ist(c.finishedAt || c.sendAt),
        to: (c.batchIds || []).map(nameOf).concat(c.includeMentors ? ['mentors'] : []),
        status: c.status,
        recipients: c.recipients,
        delivered: c.delivered,
        failed: c.failed,
        ...(c.error ? { error: c.error } : {}),
      })),
      automatic: {
        class_reminders: { sends: sum(k.reminded.map(classSends)), mails_estimated: classMails },
        assignment_opened: { mails_estimated: openMails, titles: k.opened.map((a) => `${a.title} (${nameOf(a.batchId)})`) },
        assignment_due_in_24h: { mails_estimated: dueMails, titles: k.dueReminded.map((a) => `${a.title} (${nameOf(a.batchId)})`) },
      },
      ...(current ? { scheduled_next_7_days: k.scheduled.map((c) => ({ subject: c.subject, send_at: ist(c.sendAt), to: (c.batchIds || []).map(nameOf) })) } : {}),
    },
    support: {
      opened: k.tickets.filter((t) => W.has(t.createdAt)).length,
      resolved: k.tickets.filter((t) => W.has(t.resolvedAt)).length,
      by_category: Object.fromEntries([...group(k.tickets.filter((t) => W.has(t.createdAt)), (t) => t.category)].map(([c, v]) => [c, v.length])),
      ...(current ? {
        waiting_on_team_now: k.openTickets.length,
        waiting_over_48h_now: k.openTickets.filter((t) => now - new Date(t.lastMessageAt || t.createdAt).getTime() > 2 * DAY).length,
        waiting: k.openTickets.slice(0, 10).map((t) => ({ subject: t.subject, category: t.category, since: ist(t.lastMessageAt || t.createdAt) })),
      } : {}),
    },
    certificates: {
      issued: certs.filter((c) => W.has(c.issuedAt) && !c.revokedAt).length,
      mailed: certs.filter((c) => W.has(c.sentAt)).length,
      list: certs.filter((c) => W.has(c.issuedAt)).map((c) => ({
        student: c.studentName,
        programme: programById.get(String(c.programId))?.title || c.programTitle,
        batch: c.batchName,
        mailed: !!c.sentAt,
        ...(c.revokedAt ? { revoked: true } : {}),
      })),
    },
    masterclasses: {
      held: k.webinars.filter((x) => W.has(x.startsAt)).map((x) => ({
        title: x.title, when: ist(x.startsAt), recording_posted: !!x.recordingUrl, resources: (x.resources || []).length,
      })),
      upcoming: k.webinars.filter((x) => new Date(x.startsAt).getTime() >= W.toMs).map((x) => ({ title: x.title, when: ist(x.startsAt) })),
    },
    new_student_accounts: k.newAccounts,
  };
}

// ── the MCP server ──────────────────────────────────────────────────────────

function buildServer({ pageUrl } = {}) {
  const server = new McpServer(
    { name: 'menler-lms-reports', version: '3.0.0' },
    {
      instructions: 'Read-only weekly reports for the Menler LMS (AI Kickstarter, AI Generalist, AI Engineering Fellowship - FDE). Call get_weekly_stats once; it returns the whole week as one JSON report that the CEO and the programme managers both read in full. Lead with summary, headline and needs_attention, then cover every programme and batch. Quote the figures as given; do not recompute them.',
    },
  );

  server.registerTool(
    'get_weekly_stats',
    {
      title: 'Weekly LMS report',
      description: [
        'The week at Menler LMS in one call, read live from the database, for all three programmes (AI Kickstarter, AI Generalist, AI Engineering Fellowship - FDE). Returns one JSON object:',
        '- meta: the week (label, IST and UTC bounds) and how to read the rest.',
        '- summary: ready-made sentences for the week. headline: company-wide figures, each as {this_week, last_week, change}.',
        '- needs_attention: every issue ranked high, medium, low, each with the programme, batch and a suggested action.',
        "- programmes: always all three. Each has status, this week, vs last week, course to date and top issues, then every batch in full: course position, mentors, this week's classes (attendance, Zoom minutes, rating), feedback with comments, work and the grading queue, forum, and every student (status with reasons, this week, to date). Then doubt sessions, and specialisations for the Generalist.",
        '- mail, support, certificates, masterclasses, new_student_accounts: the company-wide desk.',
        '- definitions: what each figure means and where the data cannot say.',
        '- meta.report_page (when connected by URL): the same report as a web page to open or share with the team; it reads the LMS live whenever it is opened.',
        'weeks_back=0 is the 7 days ending now (use this in a weekly scheduled task), 1 the 7 days before that, up to 52.',
      ].join('\n'),
      inputSchema: {
        weeks_back: z.number().int().min(0).max(MAX_WEEKS_BACK).default(0)
          .describe('0 = the 7 days ending now, 1 = the 7 days before that, up to 52.'),
      },
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ weeks_back: weeksBack = 0 }) => {
      try {
        const report = await buildWeeklyStats({ weeksBack });
        if (pageUrl) report.meta.report_page = weeksBack ? `${pageUrl}?weeks_back=${weeksBack}` : pageUrl;
        return { content: [{ type: 'text', text: JSON.stringify(report) }] };
      } catch (err) {
        console.error('[mcp] get_weekly_stats failed:', err?.stack || err);
        return { isError: true, content: [{ type: 'text', text: 'The report could not be built. The server log has the detail.' }] };
      }
    },
  );

  return server;
}

// ── auth and the route ──────────────────────────────────────────────────────

const digest = (s) => crypto.createHash('sha256').update(String(s)).digest();
const tokens = () => String(process.env.MCP_TOKEN || '').split(',').map((t) => t.trim()).filter((t) => t.length >= 24);

/** Constant-time against every configured token, comparing hashes so length leaks nothing. */
export function secretAllowed(secret, configured = tokens()) {
  if (!secret || !configured.length) return false;
  const given = digest(String(secret).trim());
  return configured.reduce((ok, t) => crypto.timingSafeEqual(given, digest(t)) || ok, false);
}

/** An `Authorization: Bearer <token>` header. */
export function tokenAllowed(header, configured = tokens()) {
  const m = /^Bearer\s+(.+)$/i.exec(String(header || '').trim());
  return !!m && secretAllowed(m[1], configured);
}

/** The access log's view of a path: the key in /mcp/<key> never reaches a log line. */
export const redactPath = (path) => String(path).replace(/^\/mcp\/[^/?#]+/, '/mcp/[key]');

const rpcError = (res, status, message) => res.status(status).json({ jsonrpc: '2.0', error: { code: -32000, message }, id: null });

async function handle(req, res) {
  // Counted before the token check, so guessing costs the same as asking.
  if (!(await rateLimit(`mcp:${req.ip}`, 30, 60 * 1000))) return rpcError(res, 429, 'Too many requests. Try again in a minute.');
  if (!tokens().length) return rpcError(res, 503, 'The MCP server is not configured (MCP_TOKEN is unset).');
  const ok = req.params.key ? secretAllowed(req.params.key) : tokenAllowed(req.get('authorization'));
  if (!ok) {
    res.setHeader('WWW-Authenticate', 'Bearer realm="menler-lms-mcp"');
    return rpcError(res, 401, 'Unauthorized.');
  }

  // Only a caller who put the key in the URL is handed a page URL carrying it.
  const server = buildServer({ pageUrl: req.params.key ? `${req.protocol}://${req.get('host')}/mcp/${encodeURIComponent(req.params.key)}/report` : null });
  // Stateless: no session id, and a plain JSON reply rather than an SSE
  // stream, since one tool call is one answer.
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on('close', () => {
    transport.close().catch(() => {});
    server.close().catch(() => {});
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
}

// No server-initiated stream and no sessions to end.
const notAllowed = (_req, res) => {
  res.setHeader('Allow', 'POST');
  rpcError(res, 405, 'Method not allowed. This MCP server is stateless: POST only.');
};

// ── the report as a page ────────────────────────────────────────────────────

const PAGE = new URL('./assets/weekly-report.html', import.meta.url);

/**
 * The report page with this report in it. The JSON goes into a script tag, so
 * every "<" is escaped: a student who names themself "</script>" must not be
 * able to end the tag and run something in the reader's browser.
 */
export function reportHtml(report, html = fs.readFileSync(PAGE, 'utf8'), nonce = '') {
  const data = JSON.stringify(report).replace(/</g, '\\u003c');
  const page = html.replace(/\r\n/g, '\n');
  const at = page.indexOf('<script>\n');
  if (at < 0) throw new Error('weekly-report.html has no <script> to put the report before');
  const open = nonce ? `<script nonce="${nonce}">` : '<script>';
  return `${page.slice(0, at)}${open}window.__REPORT__=${data};</script>\n${open}${page.slice(at + '<script>'.length)}`;
}

const pageError = (res, status, message) => res.status(status).type('text/plain').send(message);

async function page(req, res) {
  if (!(await rateLimit(`mcp:${req.ip}`, 30, 60 * 1000))) return pageError(res, 429, 'Too many requests. Try again in a minute.');
  if (!tokens().length) return pageError(res, 503, 'The report is not configured (MCP_TOKEN is unset).');
  if (!secretAllowed(req.params.key)) return pageError(res, 401, 'Unauthorized.');
  const weeksBack = Math.min(MAX_WEEKS_BACK, Math.max(0, Number.parseInt(req.query.weeks_back, 10) || 0));
  try {
    // The API sends default-src 'none' on everything; this page is the one
    // response that runs code, so it gets its own policy: inline styles, and
    // only the two scripts carrying this request's nonce.
    const nonce = crypto.randomBytes(16).toString('base64');
    const html = reportHtml(await buildWeeklyStats({ weeksBack }), undefined, nonce);
    // Names and emails: never cached or indexed, and the URL (which carries
    // the key) is never sent on as a referrer.
    res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY',
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    });
    res.type('html').send(html);
  } catch (err) {
    console.error('[mcp] report page failed:', err?.stack || err);
    pageError(res, 500, 'The report could not be built. The server log has the detail.');
  }
}

const router = Router();
router.get('/:key/report', page);
router.post('/', handle);
router.post('/:key', handle);
router.all('/', notAllowed);
router.all('/:key', notAllowed);

export default router;
