// The Monday mail to each student: when it may go, what counts as due,
// overdue and missed, and what the mail says. No database.
//
//   node --test tests/studentWeekly.test.js

import test from 'node:test';
import assert from 'node:assert/strict';

import { weeklyKeyFor, summarizeStudent } from '../utils/studentWeekly.js';
import { studentWeeklyEmail } from '../utils/emailTemplates.js';

const ist = (s) => Date.parse(`${s}+05:30`);
const NOW = ist('2026-12-07T10:00:00'); // a Monday
const at = (s) => new Date(ist(s));

test('the window is Monday from 10am IST, keyed on that Monday', () => {
  assert.equal(weeklyKeyFor(ist('2026-12-07T10:00:00')), 'student-weekly:2026-12-07');
  assert.equal(weeklyKeyFor(ist('2026-12-07T22:00:00')), 'student-weekly:2026-12-07', 'late Monday still sends');
  assert.equal(weeklyKeyFor(ist('2026-12-07T09:59:00')), null, 'not before ten');
  assert.equal(weeklyKeyFor(ist('2026-12-08T10:00:00')), null, 'a missed Monday is skipped');
});

const batch = { _id: 'b1', name: 'AI Generalist · Nov 2026', joinedAt: at('2026-11-10T00:00:00') };
const base = (over = {}) => ({
  batches: [batch],
  assignments: [],
  submittedIds: new Set(),
  sessions: [],
  attendance: [],
  now: NOW,
  ...over,
});

test('due this week: unsubmitted work due in the next 7 days, soonest first', () => {
  const s = summarizeStudent(base({
    assignments: [
      { _id: 'a1', batchId: 'b1', title: 'Week 5', dueDate: at('2026-12-12T23:59:00') },
      { _id: 'a2', batchId: 'b1', title: 'Week 4b', dueDate: at('2026-12-09T23:59:00') },
      { _id: 'a3', batchId: 'b1', title: 'Handed in', dueDate: at('2026-12-10T23:59:00') },
      { _id: 'a4', batchId: 'b1', title: 'Next month', dueDate: at('2027-01-10T23:59:00') },
    ],
    submittedIds: new Set(['a3']),
  }));
  assert.deepEqual(s.dueThisWeek.map((a) => a.title), ['Week 4b', 'Week 5']);
});

test('overdue: past due and not handed in, but only work due after they joined', () => {
  const s = summarizeStudent(base({
    assignments: [
      { _id: 'a1', batchId: 'b1', title: 'Before they joined', dueDate: at('2026-11-05T23:59:00') },
      { _id: 'a2', batchId: 'b1', title: 'Missed', dueDate: at('2026-12-01T23:59:00') },
      { _id: 'a3', batchId: 'b1', title: 'Done', dueDate: at('2026-12-02T23:59:00') },
    ],
    submittedIds: new Set(['a3']),
  }));
  assert.deepEqual(s.overdue.map((a) => a.title), ['Missed']);
});

test('last week counts only classes with a register, like the app does', () => {
  const s = summarizeStudent(base({
    sessions: [
      { _id: 's1', batchId: 'b1', title: 'Class 9', startsAt: at('2026-12-02T19:00:00') },
      { _id: 's2', batchId: 'b1', title: 'Class 10', startsAt: at('2026-12-04T19:00:00') },
      { _id: 's3', batchId: 'b1', title: 'Not marked yet', startsAt: at('2026-12-06T19:00:00') },
      { _id: 's4', batchId: 'b1', title: 'Class 11', startsAt: at('2026-12-09T19:00:00') },
    ],
    attendance: [
      { sessionId: 's1', status: 'present' },
      { sessionId: 's2', status: 'absent' },
      { sessionId: 'old1', status: 'present' },
      { sessionId: 'old2', status: 'present' },
    ],
  }));
  assert.equal(s.lastWeek.held, 2);
  assert.equal(s.lastWeek.attended, 1);
  assert.deepEqual(s.lastWeek.missed.map((x) => x.title), ['Class 10']);
  assert.deepEqual(s.upcoming.map((x) => x.title), ['Class 11']);
  assert.deepEqual(s.attendance, { present: 3, total: 4, pct: 75 });
  assert.equal(s.hasNews, true);
});

test('a week with nothing in it is not worth a mail', () => {
  const s = summarizeStudent(base());
  assert.equal(s.hasNews, false);
  assert.equal(s.attendance.pct, null);
});

test('in two batches, each item says which batch it is from', () => {
  const s = summarizeStudent(base({
    batches: [batch, { _id: 'b2', name: 'AI Kickstarter · Nov 2026', joinedAt: null }],
    assignments: [{ _id: 'a1', batchId: 'b2', title: 'Session 3', dueDate: at('2026-12-08T23:59:00') }],
  }));
  assert.equal(s.dueThisWeek[0].title, 'Session 3 (AI Kickstarter · Nov 2026)');
});

test('the mail names what is due, what was missed and the attendance %', () => {
  const s = summarizeStudent(base({
    assignments: [
      { _id: 'a1', batchId: 'b1', title: 'Week 5 <brief>', dueDate: at('2026-12-12T23:59:00') },
      { _id: 'a2', batchId: 'b1', title: 'Week 3', dueDate: at('2026-12-01T23:59:00') },
    ],
    sessions: [
      { _id: 's1', batchId: 'b1', title: 'Class 10', startsAt: at('2026-12-04T19:00:00') },
      { _id: 's2', batchId: 'b1', title: 'Class 11', startsAt: at('2026-12-09T19:00:00') },
    ],
    attendance: [{ sessionId: 's1', status: 'absent' }, { sessionId: 'x', status: 'present' }],
  }));
  const m = studentWeeklyEmail({ fullName: 'Priya Sharma', email: 'priya@example.com', now: NOW, ...s });
  assert.equal(m.subject, 'Your week ahead · 7 Dec – 13 Dec');
  assert.match(m.text, /Dear Priya,/);
  assert.match(m.text, /DUE THIS WEEK\nWeek 5 <brief>: Due/);
  assert.match(m.text, /STILL TO SUBMIT\nWeek 3: Was due 1 Dec/);
  assert.match(m.text, /Classes attended: 0 of 1/);
  assert.match(m.text, /Missed: Class 10 \(4 Dec\)/);
  assert.match(m.text, /Overall attendance: 50% \(1 of 2 classes\)/);
  assert.match(m.text, /A little behind\?/);
  assert.match(m.html, /Week 5 &lt;brief&gt;/, 'titles are escaped in the HTML');
  assert.doesNotMatch(m.html, /<brief>/);
});

test('a student on track is told so', () => {
  const s = summarizeStudent(base({
    assignments: [{ _id: 'a1', batchId: 'b1', title: 'Later', dueDate: at('2027-01-20T23:59:00') }],
    sessions: [{ _id: 's1', batchId: 'b1', title: 'Class 10', startsAt: at('2026-12-04T19:00:00') }],
    attendance: [{ sessionId: 's1', status: 'present' }],
  }));
  const m = studentWeeklyEmail({ fullName: '', email: 'ravi.k@example.com', now: NOW, ...s });
  assert.match(m.text, /You are on track/);
  assert.match(m.text, /Overall attendance: 100% \(1 of 1 class\)/);
  assert.match(m.text, /Nothing due: No submissions due this week/);
});

test('when none of their work has a due date, the due boxes are left out', () => {
  const s = summarizeStudent(base({
    sessions: [{ _id: 's1', batchId: 'b1', title: 'Class 10', startsAt: at('2026-12-09T19:00:00') }],
  }));
  assert.equal(s.datedWork, false);
  const m = studentWeeklyEmail({ fullName: 'Asha', email: 'asha@example.com', now: NOW, ...s });
  assert.doesNotMatch(m.text, /DUE THIS WEEK|Nothing due/);
  assert.match(m.text, /CLASSES THIS WEEK\nClass 10:/);
});
