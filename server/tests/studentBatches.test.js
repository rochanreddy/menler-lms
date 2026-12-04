// A student in two batches. Needs no database.
//
//   node --test tests/studentBatches.test.js
//
// Getting these wrong is silent: a student's graded work quietly looking
// unsubmitted, or the dropdown quietly showing another cohort's classes.

import test from 'node:test';
import assert from 'node:assert/strict';

import { inView, onePerWork, pickActiveBatch, setWorkInView } from '../utils/studentBatches.js';
import { workSetFor } from '../utils/workSets.js';
import { GENERALIST_V2 } from '../utils/generalistV2.js';

const GEN = 'gen';
const KICK = 'kick';
const sept = { _id: 'sept', programId: GEN, startDate: '2026-09-01T00:00:00Z', createdAt: '2026-09-05T00:00:00Z' };
const nov = { _id: 'nov', programId: GEN, startDate: '2026-11-14T00:00:00Z', createdAt: '2026-10-22T00:00:00Z' };
const kick = { _id: 'k', programId: KICK, startDate: '2026-09-01T00:00:00Z', createdAt: '2026-09-05T00:00:00Z' };

const row = (id, batch, title) => ({ _id: id, batchId: batch._id, title });
const ids = (list) => list.map((a) => a._id);
const subs = (byId) => (id) => byId[id] || null;

test('the batch asked for is the batch in view', () => {
  assert.equal(pickActiveBatch([sept, nov], 'sept'), sept);
  assert.equal(pickActiveBatch([sept, nov], 'nov'), nov);
});

test('with nothing chosen, the newest intake opens', () => {
  assert.equal(pickActiveBatch([sept, nov], undefined), nov);
  assert.equal(pickActiveBatch([nov, sept], ''), nov, 'the order they come back in does not matter');
});

test('a batch with no start date ranks by when it was made', () => {
  const noDate = { _id: 'x', programId: GEN, createdAt: '2026-12-01T00:00:00Z' };
  assert.equal(pickActiveBatch([sept, noDate], ''), noDate);
});

test('an id the student is not in widens nothing and refuses nothing', () => {
  assert.equal(pickActiveBatch([sept, nov], 'someone-elses-batch'), nov);
  assert.equal(pickActiveBatch([], 'anything'), null);
});

test('in view: the other batch of the same programme goes', () => {
  assert.deepEqual(inView([sept, nov], 'sept'), [sept]);
  assert.deepEqual(inView([sept, nov], 'nov'), [nov]);
});

test('in view: another programme\'s batch stays, or its notes would empty', () => {
  assert.deepEqual(ids(inView([sept, kick], 'sept')), ['sept', 'k']);
  assert.deepEqual(ids(inView([sept, nov, kick], 'k')), ['sept', 'nov', 'k'], 'a programme not in view keeps all of its batches');
});

test('in view: one batch is left alone', () => {
  assert.deepEqual(inView([sept], 'nov'), [sept]);
  assert.deepEqual(inView([], 'nov'), []);
});

test('a piece of work shows once, on the row holding the student\'s work', () => {
  const rows = [row('a-sept', sept, 'Report'), row('a-nov', nov, 'Report')];
  assert.deepEqual(ids(onePerWork(rows, subs({ 'a-sept': { status: 'graded', score: 8 } }), [sept, nov])), ['a-sept']);
});

test('nothing handed in yet goes to the newest batch', () => {
  const rows = [row('a-sept', sept, 'Report'), row('a-nov', nov, 'Report')];
  assert.deepEqual(ids(onePerWork(rows, subs({}), [sept, nov])), ['a-nov']);
});

test('work handed in on the newer row stays there', () => {
  const rows = [row('a-sept', sept, 'Report'), row('a-nov', nov, 'Report')];
  assert.deepEqual(ids(onePerWork(rows, subs({ 'a-nov': { status: 'submitted' } }), [sept, nov])), ['a-nov']);
});

test('if both rows hold work, the graded one is what shows', () => {
  const rows = [row('a-sept', sept, 'Report'), row('a-nov', nov, 'Report')];
  const both = subs({ 'a-sept': { status: 'graded', score: 7 }, 'a-nov': { status: 'submitted' } });
  assert.deepEqual(ids(onePerWork(rows, both, [sept, nov])), ['a-sept']);
});

test('the same title in two programmes is two pieces of work', () => {
  const rows = [row('a-gen', sept, 'Report'), row('a-kick', kick, 'Report')];
  assert.deepEqual(ids(onePerWork(rows, subs({}), [sept, kick])), ['a-gen', 'a-kick']);
});

test('a populated batch reads the same as an id', () => {
  const rows = [{ _id: 'a-sept', batchId: sept, title: 'Report' }, { _id: 'a-nov', batchId: nov, title: 'Report' }];
  assert.deepEqual(ids(onePerWork(rows, subs({}), [sept, nov])), ['a-nov']);
});

test('work set for one batch alone stays, and the order holds', () => {
  const rows = [row('extra', sept, 'Extra'), row('a-sept', sept, 'Report'), row('a-nov', nov, 'Report'), row('last', nov, 'Last')];
  assert.deepEqual(ids(onePerWork(rows, subs({ 'a-sept': { status: 'submitted' } }), [sept, nov])), ['extra', 'a-sept', 'last']);
});

// ── Two batches on different work sets ──────────────────────────────────────
const gSept = { _id: 'gs', programId: 'gen', startDate: '2026-09-01', workSet: '' };
const gNov = { _id: 'gn', programId: 'gen', startDate: '2026-11-01', workSet: GENERALIST_V2 };
const kSept = { _id: 'ks', programId: 'kick', startDate: '2026-09-01', workSet: '' };
const rows = [
  { _id: 'old1', batchId: 'gs', type: 'assignment', title: 'Weekly Assignment: My AI Landscape Report' },
  { _id: 'mp1s', batchId: 'gs', type: 'project', title: 'Milestone Project 1 · My Claude OS' },
  { _id: 'a1', batchId: 'gn', type: 'assignment', title: 'A1 · AI Decision Memo' },
  { _id: 'old2n', batchId: 'gn', type: 'assignment', title: 'Weekly Assignment: My Claude OS, First Build' },
  { _id: 'mp1n', batchId: 'gn', type: 'project', title: 'Milestone Project 1 · My Claude OS' },
  { _id: 'k1', batchId: 'ks', type: 'assignment', title: 'Assignment: AI Audit' },
];
const none = () => null;
const idsOf = (xs) => xs.map((x) => x._id).sort();

test('viewing Sept, a student in Sept and Nov sees Sept\'s set, not Nov\'s A1–A6', () => {
  const out = setWorkInView(rows, [gSept, gNov, kSept], 'gs', none, workSetFor);
  assert.deepEqual(idsOf(out), ['k1', 'mp1s', 'old1'], 'another programme is never narrowed');
});

test('viewing Nov they see A1–A6 and the projects, never the old weekly rows', () => {
  const out = setWorkInView(rows, [gSept, gNov, kSept], 'gn', none, workSetFor);
  assert.deepEqual(idsOf(out), ['a1', 'k1', 'mp1n']);
});

test('handed-in work shows from either batch, except what the new set retires', () => {
  const mine = (id) => (['old1', 'old2n', 'mp1s'].includes(id) ? { status: 'graded' } : null);
  const inNov = idsOf(setWorkInView(rows, [gSept, gNov], 'gn', mine, workSetFor));
  assert.ok(inNov.includes('mp1s'), 'a handed-in project still shows');
  assert.ok(!inNov.includes('old1') && !inNov.includes('old2n'), 'old weekly rows are gone from Nov');
  const inSept = idsOf(setWorkInView(rows, [gSept, gNov], 'gs', mine, workSetFor));
  assert.ok(inSept.includes('old1'), 'Sept keeps its own');
  assert.ok(!inSept.includes('old2n'));
});

test('a Nov-only student never sees an old weekly row they did not hand in', () => {
  const out = setWorkInView(rows.filter((r) => r.batchId === 'gn'), [gNov], null, none, workSetFor);
  assert.deepEqual(idsOf(out), ['a1', 'mp1n']);
});

test('two batches on the same set behave exactly as before', () => {
  const s2 = { ...gSept, _id: 'gs2', startDate: '2026-10-01' };
  const r = [...rows.filter((x) => x.batchId === 'gs'), { _id: 'old1b', batchId: 'gs2', type: 'assignment', title: 'Weekly Assignment: My AI Landscape Report' }];
  assert.equal(setWorkInView(r, [gSept, s2], 'gs', none, workSetFor).length, r.length);
});
