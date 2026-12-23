// Put each work set's resources (data packs, templates) on the assignment and
// project rows of the batches already on that set.
//
//   node scripts/addWorkResources.js                                    # dry run, every work-set batch
//   node scripts/addWorkResources.js "AI Generalist · Nov 2026"         # one batch
//   CONFIRM_DB=<db> node scripts/addWorkResources.js --apply
//
// It writes Assignment.materials and nothing else: titles, briefs, hand-in
// lists, dates and PDFs stay as they are, which is why this is not
// applyWorkSet.js (that one brings a whole row up to date). A new batch gets
// its resources from applyWorkSet when it is created and never needs this.
// Files are stored once by content hash, and the run is idempotent.
import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDb } from '../db.js';
import { assertSeedTarget } from './seedGuard.js';
import { storedUrl, sameList, plainMaterial, materialsOf } from './applyWorkSet.js';
import { Batch } from '../models/Batch.js';
import { Assignment } from '../models/Assignment.js';
import { User } from '../models/User.js';
import { workSetFor, WORK_SETS } from '../utils/workSets.js';

async function run() {
  const [name] = process.argv.slice(2).filter((x) => !x.startsWith('--'));
  const APPLY = process.argv.includes('--apply');
  await connectDb();
  console.log(`${APPLY ? 'APPLY' : 'DRY RUN'} on ${mongoose.connection.name}`);
  if (APPLY) assertSeedTarget('addWorkResources --apply', 'It sets the resources on assignments and projects.');

  const batches = await Batch.find({ workSet: { $in: Object.keys(WORK_SETS) }, ...(name ? { name } : {}) }).select('name workSet').sort({ name: 1 });
  if (!batches.length) { console.error(name ? `No batch on a work set is named "${name}".` : 'No batch is on a work set.'); process.exit(1); }

  const admin = await User.findOne({ role: 'admin' }).sort({ createdAt: 1 }).select('_id');
  const urls = new Map();
  let uploads = 0;
  const urlOf = async (rel) => {
    if (!urls.has(rel)) {
      const u = await storedUrl(rel, admin?._id, APPLY);
      if (u.isNew) uploads++;
      urls.set(rel, u.url);
    }
    return urls.get(rel);
  };

  let changed = 0;
  for (const batch of batches) {
    console.log(`\n═══ ${batch.name}`);
    for (const w of workSetFor(batch.workSet).work.filter((x) => x.starters?.length)) {
      const row = await Assignment.findOne({ batchId: batch._id, title: w.title }).select('title materials')
        || await Assignment.findOne({ batchId: batch._id, title: { $in: w.formerTitles || [] } }).select('title materials');
      if (!row) { console.log(`   ! no row for ${w.title}`); continue; }
      const materials = await materialsOf(w, urlOf);
      if (sameList(row.materials.map(plainMaterial), materials)) { console.log(`   = ${row.title}`); continue; }
      console.log(`   ~ ${row.title}: ${row.materials.length} → ${materials.length} file(s)`);
      changed++;
      if (APPLY) await Assignment.updateOne({ _id: row._id }, { $set: { materials } });
    }
  }
  console.log(`\n${changed} row(s) ${APPLY ? 'updated' : 'to update'} · ${uploads} new file(s) ${APPLY ? 'stored' : 'to store'}`);
  if (!APPLY) console.log('Dry run. Nothing was written. Re-run with --apply (and CONFIRM_DB) to write.');
  await mongoose.disconnect();
}

run().catch((err) => { console.error('addWorkResources failed:', err); process.exit(1); });
