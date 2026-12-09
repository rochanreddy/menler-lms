// The MCP report's rules that need no database: which 7 days a week is, when a
// student reads as at risk, and who may call it.
//
//   node --test tests/mcp.test.js

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  weekWindow, assessStudent, tokenAllowed, secretAllowed, ist, weekLabel, batchPhase, programmeKeyOf, redactPath, reportHtml, handInState,
} from '../mcp.js';

const NOW = Date.parse('2026-12-09T12:00:00Z');
const DAY = 24 * 60 * 60 * 1000;

test('weeks_back=0 is the 7 days ending now, and each step back is the 7 before', () => {
  const w0 = weekWindow(0, NOW);
  assert.equal(w0.to.getTime(), NOW);
  assert.equal(w0.from.getTime(), NOW - 7 * DAY);
  const w1 = weekWindow(1, NOW);
  assert.equal(w1.to.getTime(), w0.from.getTime(), 'consecutive weeks meet without a gap or overlap');
});

test('times read in IST', () => {
  assert.equal(ist('2026-12-09T12:00:00Z'), '2026-12-09 17:30 IST');
  assert.equal(ist(null), null);
});

const base = { lastActiveAt: NOW, daysQuietAtWindowEnd: 0, classesHeld: 2, classesAttended: 2, overdue: 0, completionPct: 50, expectedPct: 50 };

test('a student doing everything is on track, with no reasons', () => {
  assert.deepEqual(assessStudent(base), { status: 'on_track', reasons: [] });
});

test('never opening the LMS is at risk on its own', () => {
  const r = assessStudent({ ...base, lastActiveAt: null, daysQuietAtWindowEnd: null });
  assert.equal(r.status, 'at_risk');
  assert.deepEqual(r.reasons, ['has never opened the LMS']);
});

test('one signal is "watch", two strong ones are "at risk"', () => {
  assert.equal(assessStudent({ ...base, daysQuietAtWindowEnd: 9 }).status, 'watch');
  const r = assessStudent({ ...base, daysQuietAtWindowEnd: 9, classesAttended: 0 });
  assert.equal(r.status, 'at_risk');
  assert.deepEqual(r.reasons, ['no LMS visit for 9 days', 'missed all 2 classes this week']);
});

test('a week with no classes cannot count against attendance', () => {
  assert.equal(assessStudent({ ...base, classesHeld: 0, classesAttended: 0 }).status, 'on_track');
});

test('a single missed class reads as one class', () => {
  assert.deepEqual(assessStudent({ ...base, classesHeld: 1, classesAttended: 0 }).reasons, ["missed this week's class"]);
});

test('lessons behind the calendar only count once the course is under way', () => {
  assert.equal(assessStudent({ ...base, completionPct: 0, expectedPct: 10 }).status, 'on_track', 'first week of the course');
  assert.equal(assessStudent({ ...base, completionPct: 10, expectedPct: 60 }).status, 'watch');
  assert.equal(assessStudent({ ...base, completionPct: 40, expectedPct: 60 }).status, 'on_track', 'within 30 points');
});

test('only a configured Bearer token gets in', () => {
  const tok = 'a'.repeat(32);
  assert.equal(tokenAllowed(`Bearer ${tok}`, [tok]), true);
  assert.equal(tokenAllowed(`bearer  ${tok} `, [tok]), true, 'scheme is case-insensitive');
  assert.equal(tokenAllowed(`Bearer ${tok}x`, [tok]), false);
  assert.equal(tokenAllowed(tok, [tok]), false, 'no scheme');
  assert.equal(tokenAllowed('', [tok]), false);
  assert.equal(tokenAllowed(`Bearer ${tok}`, []), false, 'unset means closed');
  assert.equal(tokenAllowed('Bearer second-token-0123456789abcdef', [tok, 'second-token-0123456789abcdef']), true, 'several tokens');
});

test('a quiet LMS weighs less for a student who was in class', () => {
  assert.equal(assessStudent({ ...base, classesHeld: 0, classesAttended: 0, daysQuietAtWindowEnd: 9, overdue: 1 }).status, 'at_risk', 'quiet and behind on work, no class to show up to');
  assert.equal(assessStudent({ ...base, daysQuietAtWindowEnd: 9, overdue: 1, classesAttended: 2 }).status, 'watch', 'joins class from Zoom');
});

test('the week reads as a short IST label', () => {
  assert.equal(weekLabel(new Date('2026-12-02T12:00:00Z'), new Date('2026-12-09T12:00:00Z')), '2–9 Dec 2026');
  assert.equal(weekLabel(new Date('2026-11-25T12:00:00Z'), new Date('2026-12-02T12:00:00Z')), '25 Nov – 2 Dec 2026');
  assert.equal(weekLabel(new Date('2026-12-29T12:00:00Z'), new Date('2027-01-05T12:00:00Z')), '29 Dec 2026 – 5 Jan 2027');
  // 20:00Z is already the next day in IST.
  assert.equal(weekLabel(new Date('2026-12-02T20:00:00Z'), new Date('2026-12-09T20:00:00Z')), '3–10 Dec 2026');
});

test('each programme title maps to its key, under either spelling', () => {
  assert.equal(programmeKeyOf('AI Kickstarter'), 'kickstarter');
  assert.equal(programmeKeyOf('Kickstarter'), 'kickstarter');
  assert.equal(programmeKeyOf('AI Generalist'), 'generalist');
  assert.equal(programmeKeyOf('AI Engineering Fellowship - FDE'), 'fde');
  assert.equal(programmeKeyOf('Something else'), null);
});

test('a batch is in the report while it runs, a fortnight after it ends, and two months before it starts', () => {
  const win = weekWindow(0, NOW);
  const at = (days) => new Date(NOW + days * DAY);
  const b = (start, end, created = at(-400)) => ({ startDate: start, endDate: end, createdAt: created });
  assert.equal(batchPhase(b(at(-30), at(60)), win, NOW), 'running');
  assert.equal(batchPhase(b(at(-30), null), win, NOW), 'running', 'no end date');
  assert.equal(batchPhase(b(at(-100), at(-10)), win, NOW), 'ended', 'ended last week');
  assert.equal(batchPhase(b(at(-100), at(-30)), win, NOW), null, 'long over');
  assert.equal(batchPhase(b(at(20), at(110)), win, NOW), 'not_started');
  assert.equal(batchPhase(b(at(90), at(180)), win, NOW), null, 'too far ahead');
  // Created on the admin page after the course had begun: dated by its start.
  assert.equal(batchPhase(b(at(-30), at(60), at(-2)), weekWindow(2, NOW), NOW), 'running');
  // A future intake did not exist in a week before it was created.
  assert.equal(batchPhase(b(at(20), at(110), at(-2)), weekWindow(2, NOW), NOW), null);
});

test('a key in the path is checked like a Bearer token and never logged', () => {
  const tok = 'k'.repeat(40);
  assert.equal(secretAllowed(tok, [tok]), true);
  assert.equal(secretAllowed(`${tok}x`, [tok]), false);
  assert.equal(secretAllowed('', [tok]), false);
  assert.equal(redactPath(`/mcp/${tok}`), '/mcp/[key]');
  assert.equal(redactPath('/mcp'), '/mcp');
  assert.equal(redactPath('/api/lms/batches/123'), '/api/lms/batches/123');
});

test('a batch that has ended has nobody at risk, only who did not finish', () => {
  const quiet = { ...base, ended: true, daysQuietAtWindowEnd: 30, classesHeld: 0, classesAttended: 0 };
  assert.deepEqual(assessStudent({ ...quiet, completionPct: 100 }), { status: 'on_track', reasons: [] }, 'finished: no visit since is fine');
  const r = assessStudent({ ...quiet, lastActiveAt: null, overdue: 2, completionPct: 40 });
  assert.equal(r.status, 'watch');
  assert.deepEqual(r.reasons, ['never opened the LMS', '2 pieces of work never handed in', 'finished with lessons 40% done']);
});

test('the report page carries the report, and no name in it can end the script tag', () => {
  const html = reportHtml({ meta: { week: { label: '2–9 Dec 2026' } }, programmes: [], name: '</script><script>alert(1)</script>' });
  assert.ok(html.includes('window.__REPORT__='), 'report injected');
  assert.ok(!html.includes('</script><script>alert(1)'), 'every < escaped');
  assert.ok(html.indexOf('window.__REPORT__') < html.indexOf("'use strict'"), 'before the renderer runs');
  assert.equal(redactPath('/mcp/secret-key-0123456789abcdef/report'), '/mcp/[key]/report', 'the key never reaches a log');
});

test('with a nonce, every script on the report page carries it', () => {
  const html = reportHtml({ meta: {}, programmes: [] }, undefined, 'abc123');
  const tags = html.match(/<script[^>]*>/g);
  assert.equal(tags.length, 2, 'the report and the renderer');
  assert.ok(tags.every((t) => t === '<script nonce="abc123">'));
  assert.ok(!/ on[a-z]+="/.test(html), 'no inline handlers: the policy would block them');
});

test('a hand-in reads as graded, waiting, sent back, being checked or failed the check', () => {
  assert.equal(handInState({ status: 'graded', checkStatus: 'READY' }), 'graded');
  assert.equal(handInState({ status: 'submitted', checkStatus: 'READY' }), 'waiting');
  assert.equal(handInState({ status: 'submitted' }), 'waiting', 'from before the Drive check');
  assert.equal(handInState({ status: 'submitted', checkStatus: 'NEEDS_FIXES' }), 'sent_back');
  assert.equal(handInState({ status: 'submitted', checkStatus: 'PENDING_CHECK' }), 'checking');
  assert.equal(handInState({ status: 'submitted', checkStatus: 'CHECK_FAILED' }), 'check_failed');
});
