// Who a Zoom participant is, when Zoom sends no email.
//
//   node --test tests/zoomMatch.test.js
//
// No database. The cases are the real C2 display names that the email-only
// webhook could not place (Nov 2026), plus the ambiguous ones it must refuse.

import test from 'node:test';
import assert from 'node:assert/strict';
import { nameKey, matchParticipant } from '../utils/zoomMatch.js';

const S = (id, fullName, email, zoomNames = []) => ({ _id: id, fullName, email, zoomNames });
const cohort = [
  S('rakesh', 'rakeshpandey', 'rakeshpandey108@gmail.com'),
  S('ankita', 'Ankita', 'ankitadutta288@gmail.com'),
  S('vidhya', 'Vidhya Karthik', 'vidhya.k031@gmail.com'),
  S('deepak', 'Deepak pai', 'deepakp15872@gmail.com'),
  S('merin', 'Merin Ron', 'merinvilayil@gmail.com', [nameKey('merin mathew')]),
  S('varun', 'varun', 'varungoel.in@gmail.com'),
  S('samrath', 'Samrath Singh', 'hsamrathsingh@gmail.com'),
  S('jaskirat', 'Jaskirat Singh', 'jaskiratsinghr@gmail.com'),
];
const who = (name, list = cohort) => matchParticipant(name, list)?.id ?? null;

test('nameKey folds case, accents, curly quotes and punctuation', () => {
  assert.equal(nameKey('Rakesh’s iPhone '), 'rakesh s iphone');
  assert.equal(nameKey('  Mandrita Deb '), 'mandrita deb');
  assert.equal(nameKey('José'), 'jose');
});

test('device names resolve to the one student with that first name', () => {
  assert.equal(who('Rakesh’s iPhone'), 'rakesh');
  assert.equal(who("Ankita's Macbook"), 'ankita');
  assert.equal(who('Vidhya'), 'vidhya');
});

test('full names and email local parts', () => {
  assert.equal(who('deepak PAI'), 'deepak');
  assert.equal(who('Rakesh Pandey'), 'rakesh');
  assert.equal(who('Varun Goel'), 'varun');
});

test('a remembered name wins, even when the name itself would not match', () => {
  assert.equal(who('merin mathew'), 'merin');
});

test('refuses rather than guesses', () => {
  assert.equal(who('Pixel 9'), null, 'a bare device name is nobody');
  assert.equal(who('Singh'), null, 'a surname shared by two');
  const twoRahuls = [S('a', 'Rahul Mehta', 'a@x.in'), S('b', 'Rahul Shah', 'b@x.in')];
  assert.equal(who('Rahul', twoRahuls), null, 'two students called Rahul');
  assert.equal(who('Rahul Shah', twoRahuls), 'b');
  assert.equal(who('TEAM MENLER'), null);
  assert.equal(who('Divya Bhandari'), null, 'the instructor is not a student');
});

test('a remembered name shared by two students is ambiguous, not first-come', () => {
  const k = nameKey('Family iPad');
  const list = [S('a', 'A One', 'a@x.in', [k]), S('b', 'B Two', 'b@x.in', [k])];
  assert.equal(who('Family iPad', list), null);
});
