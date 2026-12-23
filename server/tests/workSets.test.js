// Work sets: the v3 Kickstarter assignments a batch can be put on without
// touching the batches already running. Needs no database.
//
//   node --test tests/workSets.test.js
//
// What would go wrong silently: a September student losing the brief for work
// they owe, a November student reading the old brief for work they are not
// set, or a row's own brief being shadowed by the curriculum's.

import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import { KICKSTARTER_V3, KICKSTARTER_V3_WORK } from '../utils/kickstarterV3.js';
import { scopeWork, pointerBody, workSetFor, defaultWorkSetFor } from '../utils/workSets.js';
import { withOwnFiles, curriculumFilesFor } from '../utils/workMaterials.js';
import { GENERALIST_V2, GENERALIST_V2_WORK } from '../utils/generalistV2.js';
import { sniffAttachment } from '../utils/doubtAttachments.js';
import { CLASS_KEYS } from '../utils/rubric.js';

const ASSETS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../assets/curriculum-pdfs');

const tree = () => ({
  title: 'AI Kickstarter',
  modules: [
    { title: 'S01 · AI Foundations + Claude OS', chapters: [{ title: 'Topic', topics: [
      { _id: 'l1', title: 'What is an LLM', body: 'lesson', readingUrl: '/uploads/ebook' },
      { _id: 'l2', title: 'Assignment: My AI Workflow Map', body: 'old brief', readingUrl: '/uploads/old', notesUrl: '/uploads/oldsol', materials: [{ url: '/uploads/n' }] },
    ] }] },
    { title: 'S02 · Skills', chapters: [{ title: 'Topic', topics: [
      { _id: 'l3', title: 'P01 · Personal AI Operating System', body: 'old project', readingUrl: '/uploads/p1' },
    ] }] },
  ],
});
const sept = { _id: 's', workSet: '' };
const nov = { _id: 'n', workSet: KICKSTARTER_V3 };

test('the set is the v3 curriculum: 8 assignments and 4 projects across 4 sessions', () => {
  const w = KICKSTARTER_V3_WORK;
  assert.equal(w.filter((x) => x.type === 'assignment').length, 8);
  assert.equal(w.filter((x) => x.type === 'project').length, 4);
  assert.deepEqual([...new Set(w.map((x) => x.session))], [1, 2, 3, 4]);
  assert.equal(new Set(w.map((x) => x.title)).size, w.length, 'titles are the upsert key, so they must be unique');
});

test('every row is gradable and every file it names ships in the repo', () => {
  for (const w of KICKSTARTER_V3_WORK) {
    assert.ok(CLASS_KEYS.includes(w.rubricClass), `${w.title}: rubric class ${w.rubricClass}`);
    assert.ok(w.deliverables.length >= 3, `${w.title}: a C1 checklist`);
    assert.ok(w.requiredDriveTypes.includes('doc'), `${w.title}: a document is the floor`);
    assert.ok(w.description.includes(w.outcome), `${w.title}: the card says the outcome`);
    for (const f of [w.brief, w.solution, ...w.starters.map((s) => s.file)]) {
      assert.ok(existsSync(path.join(ASSETS, f)), `${w.title}: missing ${f} — run node scripts/kickstarterV3Docs.mjs`);
    }
  }
});

test('video is required only where the brief asks for a recording', () => {
  const needVideo = KICKSTARTER_V3_WORK.filter((w) => w.requiredDriveTypes.includes('video')).map((w) => w.code);
  assert.deepEqual(needVideo, ['P03'], 'only the Capstone asks for its 90-second demo');
});

test('a batch on no set sees the Learning tree exactly as before', () => {
  const t = tree();
  assert.equal(scopeWork(t, [sept]), t);
  assert.equal(scopeWork(t, []), t);
});

test('a v3 batch sees the old work lessons as a pointer, with no old brief behind them', () => {
  const out = scopeWork(tree(), [nov]);
  const [lesson, work] = out.modules[0].chapters[0].topics;
  assert.equal(lesson.body, 'lesson', 'ordinary lessons are untouched');
  assert.equal(lesson.readingUrl, '/uploads/ebook');
  assert.equal(work._id, 'l2', 'the lesson keeps its id, so progress is untouched');
  assert.equal(work.readingUrl, '');
  assert.equal(work.notesUrl, '');
  assert.deepEqual(work.materials, []);
  assert.match(work.body, /A1\.1 · Trust Audit/);
  assert.match(work.body, /A1\.2 · Prompt Spec Sheet/);
  assert.doesNotMatch(work.body, /A2\.1/, 'only that session\'s work is listed');
  const project = out.modules[1].chapters[0].topics[0];
  assert.match(project.body, /project/);
  assert.match(project.body, /Project 01 · Research Desk/);
});

test('a student in a September AND a November batch keeps the September view', () => {
  const t = tree();
  assert.equal(scopeWork(t, [sept, nov]), t, 'they still owe September work and need its brief');
});

test('a Kickstarter set never touches another programme', () => {
  const t = { ...tree(), title: 'AI Generalist' };
  assert.equal(scopeWork(t, [nov]), t);
});

test('the row\'s own files win over the curriculum\'s, and starter files lead the list', () => {
  const row = { title: 'A3.1 · Data Interrogation', briefUrl: '/uploads/b', solutionUrl: '/uploads/s', materials: [{ url: '/uploads/csv', name: 'Sample dataset', kind: 'resource' }] };
  const out = withOwnFiles(row, { briefUrl: '/uploads/old', solutionUrl: '/uploads/oldsol', materials: [{ url: '/uploads/note', name: 'Deck', kind: 'notes' }, { url: '/uploads/csv', name: 'dup', kind: 'notes' }] });
  assert.equal(out.briefUrl, '/uploads/b');
  assert.equal(out.solutionUrl, '/uploads/s');
  assert.deepEqual(out.materials.map((m) => m.url), ['/uploads/csv', '/uploads/note'], 'deduped on url, own first');
});

test('a curriculum row with no files of its own resolves exactly as before', () => {
  const out = withOwnFiles({ title: 'Assignment: X' }, { briefUrl: '/uploads/b', solutionUrl: '/uploads/s', materials: [{ url: '/uploads/n', name: 'n', kind: 'notes' }] });
  assert.equal(out.briefUrl, '/uploads/b');
  assert.equal(out.solutionUrl, '/uploads/s');
  assert.deepEqual(out.materials, [{ url: '/uploads/n', name: 'n', kind: 'notes' }]);
  assert.deepEqual(withOwnFiles({ title: 'Y' }), { title: 'Y', briefUrl: '', solutionUrl: '', materials: [] });
});

test('the Generalist data packs ship, keep their folders and are files the LMS stores', () => {
  const has = GENERALIST_V2_WORK.filter((w) => w.starters.length).map((w) => w.code);
  assert.deepEqual(has, ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'P2']);
  for (const w of GENERALIST_V2_WORK) {
    for (const s of w.starters) {
      const buffer = readFileSync(path.join(ASSETS, s.file));
      assert.ok(sniffAttachment({ buffer, originalname: s.name }), `${s.file} would be refused`);
    }
  }
  const a4 = GENERALIST_V2_WORK.find((w) => w.code === 'A4');
  assert.deepEqual(a4.starters.map((s) => [s.folder, s.name]), [['', '00_START_HERE.md'], ['A4-Enquiries', 'enquiries_60.csv']]);
});

test('a resource keeps its folder on the way to the card', () => {
  const m = { url: '/uploads/e', name: 'enquiries_60.csv', kind: 'resource', folder: 'A4-Enquiries' };
  assert.deepEqual(withOwnFiles({ title: 'X', materials: [m] }).materials, [m]);
});

test('new Kickstarter intakes default to v3; other programmes to their curriculum', () => {
  assert.equal(defaultWorkSetFor('AI Kickstarter'), KICKSTARTER_V3);
  assert.equal(defaultWorkSetFor('Kickstarter'), KICKSTARTER_V3, 'a database seeded before the rename');
  assert.equal(defaultWorkSetFor('AI Generalist'), GENERALIST_V2);
  assert.equal(defaultWorkSetFor('AI Engineering Fellowship - FDE'), '');
  assert.equal(workSetFor('nope'), null);
});

test('the pointer falls back to the whole set when a module has no session number', () => {
  const body = pointerBody(workSetFor(KICKSTARTER_V3), null);
  assert.match(body, /Project 04 · Red Team/);
});

// ── AI Generalist v2: A1–A6 replace the weekly assignments, projects stay ───
const gTree = () => ({
  title: 'AI Generalist',
  modules: [
    { title: 'WEEK 1 · UNDERSTAND AI · See the Landscape Clearly', chapters: [
      { _id: 'c1', title: 'S1 · Week 1: How AI Actually Works', topics: [{ _id: 'k1', title: 'Key topics covered', body: 'topics', readingUrl: '/uploads/ebook' }] },
      { _id: 'c2', title: 'Weekly Assignment: My AI Landscape Report', description: 'old brief', readingUrl: '/uploads/old', notesUrl: '/uploads/oldsol', materials: [{ url: '/uploads/n' }],
        topics: [{ _id: 's1', title: 'Submission', body: 'Submit as: PDF', readingUrl: '/uploads/old2' }] },
    ] },
    { title: 'WEEK 2 · TALK WITH AI', chapters: [
      { _id: 'c3', title: 'Milestone Project 1 · My Claude OS', description: 'project brief', readingUrl: '/uploads/p1', topics: [{ _id: 's2', title: 'Submission', body: 'criteria' }] },
    ] },
  ],
});
const gNov = { _id: 'gn', workSet: GENERALIST_V2 };

test('Generalist v2 is six assignments and four projects, each with a checklist', () => {
  assert.deepEqual(GENERALIST_V2_WORK.map((w) => w.code), ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'P1', 'P2', 'P3', 'P4']);
  assert.deepEqual(GENERALIST_V2_WORK.map((w) => w.week), [1, 2, 3, 4, 5, 6, 2, 3, 5, 6]);
  for (const w of GENERALIST_V2_WORK) {
    assert.equal(w.type, w.code.startsWith('P') ? 'project' : 'assignment');
    assert.ok(CLASS_KEYS.includes(w.rubricClass), w.title);
    assert.ok(w.deliverables.length >= 4, w.title);
    assert.ok(w.brief && w.solution, `${w.title} ships its brief and solution`);
    for (const f of [w.brief, w.solution]) assert.ok(existsSync(path.join(ASSETS, f)), f);
  }
  assert.deepEqual(GENERALIST_V2_WORK.filter((w) => w.type === 'project').map((w) => w.title),
    ['Project 1 · Receipts', 'Project 2 · The Monday Morning Test', 'Project 3 · Opportunity Radar', 'Project 4 · Ship to One']);
});

test('a v2 batch sees the new work in the old work chapters: no old name, brief or PDF', () => {
  const out = scopeWork(gTree(), [gNov]);
  const [session, work] = out.modules[0].chapters;
  assert.equal(session.topics[0].body, 'topics');
  assert.equal(session.topics[0].readingUrl, '/uploads/ebook');
  assert.equal(work._id, 'c2');
  assert.equal(work.readingUrl, '');
  assert.equal(work.notesUrl, '');
  assert.deepEqual(work.materials, []);
  assert.equal(work.title, 'Weekly Assignment 1 · AI Decision Memo');
  assert.match(work.description, /Weekly Assignment 1 · AI Decision Memo/);
  assert.doesNotMatch(work.description, /Weekly Assignment 2 ·/, 'only that week\'s work');
  assert.equal(work.topics[0]._id, 's1', 'ids kept');
  assert.equal(work.topics[0].readingUrl, '');
  assert.match(work.topics[0].body, /## Hand in[\s\S]*Teachable Machine classifier link/);
  const project = out.modules[1].chapters[0];
  assert.equal(project._id, 'c3');
  assert.equal(project.readingUrl, '');
  assert.equal(project.title, 'Project 1 · Receipts');
  assert.match(project.description, /Project 1 · Receipts/);
  assert.equal(project.topics[0]._id, 's2', 'ids kept');
  assert.doesNotMatch(JSON.stringify(out), /AI Landscape Report|My Claude OS|old brief/, 'nothing of the September set is left');
});

test('a September Generalist batch is untouched, and so is a student in both', () => {
  const t = gTree();
  assert.equal(scopeWork(t, [sept]), t);
  assert.equal(scopeWork(t, [sept, gNov]), t);
});

test('on a v2 batch no row resolves the curriculum\'s PDFs', () => {
  assert.equal(curriculumFilesFor({ type: 'assignment', title: 'Weekly Assignment: X' }, gNov), false);
  assert.equal(curriculumFilesFor({ type: 'project', title: 'Milestone Project 1 · My Claude OS' }, gNov), false);
  assert.equal(curriculumFilesFor({ type: 'assignment' }, sept), true);
  assert.equal(curriculumFilesFor({ type: 'assignment' }, nov), true, 'Kickstarter v3 resolves as before');
});
