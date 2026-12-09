// The Drive check, with Google Drive faked: a link to one file is a one-file
// hand-in and goes to the grader, while a folder is still checked as a folder.
// node --test tests/driveVerify.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyDriveFolder, parseDriveLink } from '../utils/driveVerify.js';

process.env.GOOGLE_DRIVE_API_KEY = 'test-key';

/** Answers Drive API calls from a table of file id -> metadata (or a status). */
function fakeDrive(files, children = {}) {
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    if (u.pathname === '/drive/v3/files') {
      const parent = /'([^']+)' in parents/.exec(u.searchParams.get('q'))[1];
      return Response.json({ files: children[parent] || [] });
    }
    const id = u.pathname.split('/').pop();
    const f = files[id];
    if (typeof f === 'number') return new Response('', { status: f });
    if (!f) return new Response('', { status: 404 });
    return Response.json({ id, ...f });
  };
}

test('a Google Doc link is a one-file hand-in, ready to grade', async () => {
  fakeDrive({ doc1: { name: 'AI Decision Memo', mimeType: 'application/vnd.google-apps.document', webViewLink: 'https://docs.google.com/document/d/doc1/edit' } });
  const r = await verifyDriveFolder('https://docs.google.com/document/d/doc1/edit?usp=sharing', { requiredTypes: ['image', 'doc'] });
  assert.equal(r.status, 'READY', 'the folder rule of one of each type does not apply to one file');
  assert.deepEqual(r.files, [{ name: 'AI Decision Memo', type: 'doc', webViewLink: 'https://docs.google.com/document/d/doc1/edit', mimeType: 'application/vnd.google-apps.document' }]);
});

test('a single PDF or video file passes too', async () => {
  fakeDrive({ f2: { name: 'memo.pdf', mimeType: 'application/pdf' }, v1: { name: 'demo.mp4', mimeType: 'video/mp4' } });
  assert.equal((await verifyDriveFolder('https://drive.google.com/file/d/f2/view')).status, 'READY');
  const v = await verifyDriveFolder('https://drive.google.com/file/d/v1/view?usp=drive_link');
  assert.equal(v.files[0].type, 'video');
  assert.equal(v.files[0].webViewLink, 'https://drive.google.com/file/d/v1/view', 'a link the grader can resolve');
});

test('a private file is sent back with how to share it', async () => {
  fakeDrive({ p1: 403 });
  const r = await verifyDriveFolder('https://docs.google.com/document/d/p1/edit');
  assert.equal(r.status, 'NEEDS_FIXES');
  assert.match(r.errorDetail, /not public/);
});

test('a disallowed or unopted HTML file is still refused', async () => {
  fakeDrive({ z1: { name: 'work.zip', mimeType: 'application/zip' }, h1: { name: 'page.html', mimeType: 'text/html' } });
  assert.equal((await verifyDriveFolder('https://drive.google.com/file/d/z1/view')).status, 'NEEDS_FIXES');
  assert.equal((await verifyDriveFolder('https://drive.google.com/file/d/h1/view')).status, 'NEEDS_FIXES');
  assert.equal((await verifyDriveFolder('https://drive.google.com/file/d/h1/view', { allowHtml: true })).status, 'READY');
});

test('a legacy ?id= link to a file is graded like any other file', async () => {
  fakeDrive({ q1: { name: 'notes.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' } });
  assert.equal((await verifyDriveFolder('https://drive.google.com/open?id=q1')).status, 'READY');
});

test('a folder is still checked as a folder: one of each required type', async () => {
  const folder = { name: 'Week 1', mimeType: 'application/vnd.google-apps.folder' };
  fakeDrive({ d1: folder, a: { name: 'memo.pdf' } }, { d1: [{ id: 'a', name: 'memo.pdf', mimeType: 'application/pdf' }] });
  const r = await verifyDriveFolder('https://drive.google.com/drive/folders/d1', { requiredTypes: ['image', 'doc'] });
  assert.equal(r.status, 'NEEDS_FIXES');
  assert.match(r.errorDetail, /missing a photo/);
});

test('a link that is not Drive at all is still turned away', async () => {
  assert.equal((await verifyDriveFolder('https://example.com/x')).status, 'NEEDS_FIXES');
  assert.deepEqual(parseDriveLink('drive.google.com/file/d/abc/view.'), { kind: 'file', id: 'abc' });
});
