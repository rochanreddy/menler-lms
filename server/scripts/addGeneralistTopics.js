// Bring the AI Generalist's "Key topics covered" lessons on a live database up
// to curricula.js, by APPENDING the bullets it is missing.
//
//   node scripts/addGeneralistTopics.js                    # dry run
//   CONFIRM_DB=<db> node scripts/addGeneralistTopics.js --apply
//
// Why not seed:content: that rewrites every lesson body from curricula.js,
// which would undo any wording an admin changed in the curriculum editor. This
// only adds lines that are not already there, edits no title and moves no id,
// so progress, lesson videos and module blocks are untouched. Idempotent: a
// second run finds nothing to add.
import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDb } from '../db.js';
import { assertSeedTarget } from './seedGuard.js';
import { Program } from '../models/Program.js';
import { PROGRAMME_TITLES, titleQuery } from '../utils/programmes.js';
import { generalistModules } from './curricula.js';

const APPLY = process.argv.includes('--apply');
const LESSON = 'Key topics covered';
const lines = (body) => String(body || '').split('\n').map((l) => l.trim()).filter(Boolean);

await connectDb();
if (APPLY) assertSeedTarget('addGeneralistTopics.js', 'It appends new topic bullets to the AI Generalist lessons.');
console.log(`${APPLY ? 'APPLY' : 'DRY RUN'} on "${mongoose.connection.name}"\n`);

const program = await Program.findOne(titleQuery(PROGRAMME_TITLES.generalist));
if (!program) throw new Error('No AI Generalist programme on this database.');

let added = 0;
for (const fm of generalistModules()) {
  const m = program.modules.find((x) => x.title === fm.title);
  if (!m) { console.log(`! no module "${fm.title}", skipped`); continue; }
  for (const fc of fm.chapters) {
    const fresh = fc.topics.find((t) => t.title === LESSON);
    if (!fresh) continue;
    const c = m.chapters.find((x) => x.title === fc.title);
    const t = c && c.topics.find((x) => x.title === LESSON);
    if (!t) { console.log(`! no "${LESSON}" under "${fc.title}", skipped`); continue; }
    const have = new Set(lines(t.body));
    const missing = lines(fresh.body).filter((l) => !have.has(l));
    if (!missing.length) continue;
    console.log(`${fc.title}\n${missing.map((l) => `  + ${l}`).join('\n')}\n`);
    t.body = `${String(t.body || '').replace(/\s+$/, '')}\n${missing.join('\n')}`;
    added += missing.length;
  }
}

if (APPLY && added) {
  program.markModified('modules');
  await program.save();
}
console.log(`${added} bullet(s) ${APPLY ? 'added' : 'would be added'}.`);
await mongoose.disconnect();
