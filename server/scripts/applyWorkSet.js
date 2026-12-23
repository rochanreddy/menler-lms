// Put a work set on a batch: its Assignments & Projects tab becomes the set's
// rows, each with its own brief, solution and starter files.
//
//   node scripts/applyWorkSet.js "AI Kickstarter · Nov 2026"                     # dry run
//   node scripts/applyWorkSet.js "AI Kickstarter · Nov 2026" kickstarter-v3      # name the set
//   CONFIRM_DB=<db> node scripts/applyWorkSet.js "AI Kickstarter · Nov 2026" --apply
//
// The set defaults to the programme's DEFAULT_WORK_SET (utils/workSets.js):
// AI Kickstarter → kickstarter-v3, the revised-for-Claude-Free curriculum.
//
// What it does to the ONE batch named, and nothing else:
//   · stamps Batch.workSet, so syncCurriculumAssignments.js leaves it alone
//     and its students see the old work lessons in Learning as a pointer;
//   · upserts the set's rows on (batchId, title): brief, grouping, grading
//     fields and the files, never a date a mentor set;
//   · removes the curriculum's old rows from the batch — but only rows whose
//     title IS one of the curriculum's work titles and that NOBODY has
//     submitted against. A row with a submission is kept and reported: a
//     hand-in must never lose the row it hangs off. Rows a mentor made by
//     hand are not the curriculum's and are left alone.
//
// Files are stored the way course PDFs are — keyed on the content hash, oldest
// row reused — so a re-run never duplicates a blob or moves a URL. Idempotent.
import 'dotenv/config';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { connectDb } from '../db.js';
import { assertSeedTarget } from './seedGuard.js';
import { Batch } from '../models/Batch.js';
import { Program } from '../models/Program.js';
import { Assignment } from '../models/Assignment.js';
import { Submission } from '../models/Submission.js';
import { FileAsset } from '../models/FileAsset.js';
import { User } from '../models/User.js';
import { sha256 } from '../utils/curriculumPdfAssets.js';
import { storeCurriculumFile } from '../utils/curriculumFiles.js';
import { workSetFor, defaultWorkSetFor } from '../utils/workSets.js';
import { PROGRAMS } from './syncCurriculumAssignments.js';
import { bareTitle } from '../utils/programmes.js';

const ASSETS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../assets/curriculum-pdfs');

/** url of a repo file in the store; stored on apply, looked up on a dry run. */
export async function storedUrl(rel, ownerId, apply) {
  const data = readFileSync(path.join(ASSETS, rel));
  const hash = sha256(data);
  const name = path.basename(rel);
  const isPdf = name.toLowerCase().endsWith('.pdf');
  const kind = isPdf ? 'curriculum-pdf' : 'curriculum-file';
  const seen = await FileAsset.findOne({ kind, hash }).sort({ createdAt: 1 }).select('_id');
  if (seen) return { url: `/uploads/${seen._id}`, isNew: false };
  if (!apply) return { url: `(new upload ${name})`, isNew: true };
  if (isPdf) {
    const asset = await FileAsset.create({ data, name, mimeType: 'application/pdf', size: data.length, hash, ownerId, kind });
    return { url: `/uploads/${asset._id}`, isNew: true };
  }
  const { url } = await storeCurriculumFile({ buffer: data, originalname: name, size: data.length }, ownerId);
  return { url, isNew: true };
}

export const sameList = (a, b) => JSON.stringify(a || []) === JSON.stringify(b || []);

/** A row's materials as compared and stored: key order fixed, no blanks. */
export const plainMaterial = (m) => ({ url: m.url, name: m.name || '', kind: m.kind, folder: m.folder || '' });

// The extension is how the page knows a CSV from a PDF, so a label like
// "Template · evaluation log" is stored with its file's.
const withExt = (s) => (/\.[a-z0-9]+$/i.test(s.name) ? s.name : s.name + path.extname(s.file));

/** The set's starter files for one row, as the row stores them. */
export const materialsOf = (w, urlOf) =>
  Promise.all((w.starters || []).map(async (s) => plainMaterial({ url: await urlOf(s.file), name: withExt(s), kind: 'resource', folder: s.folder })));

/**
 * Apply `key` to `batch`. Exported for scripts/createBatches.js. Returns a
 * tally; prints every decision.
 */
export async function applyWorkSet(batch, key, { apply = false, log = console.log } = {}) {
  const set = workSetFor(key);
  if (!set) throw new Error(`No work set "${key}".`);
  const program = await Program.findById(batch.programId);
  if (!program) throw new Error(`Batch ${batch.name} has no programme.`);
  if (!bareTitle(program.title).toLowerCase().includes(set.programme)) {
    throw new Error(`Work set "${key}" is for ${set.programme}; ${batch.name} is ${program.title}.`);
  }
  const admin = await User.findOne({ role: 'admin' }).sort({ createdAt: 1 }).select('_id');
  const tally = { created: 0, updated: 0, unchanged: 0, removed: 0, kept: 0, files: 0 };

  log(`\n═══ ${batch.name} → ${set.label} (${set.work.length} pieces of work)`);
  if (batch.workSet && batch.workSet !== key) log(`   ! batch was on "${batch.workSet}" — switching`);

  // The files, once each.
  const urls = new Map();
  const urlOf = async (rel) => {
    if (!urls.has(rel)) {
      const u = await storedUrl(rel, admin?._id, apply);
      if (u.isNew) tally.files++;
      urls.set(rel, u.url);
    }
    return urls.get(rel);
  };

  const keepTitles = new Set(set.work.flatMap((w) => [w.title, ...(w.formerTitles || [])]));
  for (const w of set.work) {
    const want = {
      title: w.title,
      type: w.type,
      description: w.description,
      week: w.week,
      groupLabel: w.groupLabel,
      rubricClass: w.rubricClass,
      deliverables: w.deliverables,
      taught: w.taught,
      requiredDriveTypes: w.requiredDriveTypes,
      allowHtml: w.allowHtml,
      // A set with no PDF for a row (Generalist v2) leaves the slot empty,
      // which the card shows as "No brief yet" rather than the curriculum's.
      briefUrl: w.brief ? await urlOf(w.brief) : '',
      solutionUrl: w.solution ? await urlOf(w.solution) : '',
      materials: await materialsOf(w, urlOf),
    };
    const existing = await Assignment.findOne({ batchId: batch._id, title: w.title })
      || await Assignment.findOne({ batchId: batch._id, title: { $in: w.formerTitles || [] } });
    if (!existing) {
      log(`   + ${w.type.padEnd(10)} ${w.groupLabel}  ${w.title}`);
      log(`       rubric ${w.rubricClass} · needs ${w.requiredDriveTypes.join(', ')}${w.allowHtml ? ' · html allowed' : ''} · ${w.deliverables.length} deliverables · ${(w.starters || []).length} starter file(s)${w.brief ? '' : ' · no PDF'}`);
      tally.created++;
      if (apply) await Assignment.create({ batchId: batch._id, startDate: null, dueDate: null, ...want });
      continue;
    }
    // What the admin uploaded or removed by hand is not the set's to overwrite.
    for (const slot of existing.adminFiles || []) delete want[`${slot}Url`];
    const changed = Object.entries(want).filter(([k, v]) => {
      const cur = existing[k]?.toObject ? existing[k].toObject() : existing[k];
      return Array.isArray(v) ? !sameList(Array.isArray(cur) ? cur.map((x) => (x && typeof x === 'object' ? plainMaterial(x) : x)) : cur, v) : (cur ?? null) !== (v ?? null);
    }).map(([k]) => k);
    if (!changed.length) { tally.unchanged++; continue; }
    log(`   ~ ${w.type.padEnd(10)} ${w.title}  (${changed.join(', ')})`);
    tally.updated++;
    if (apply) { Object.assign(existing, want); await existing.save(); }
  }

  // The curriculum's own work on this batch, which the set replaces — except
  // what the set keeps (Generalist v2 keeps the Milestone Projects): those
  // rows are left exactly as they are, and created as the sync would if the
  // batch is new and has none.
  const kick = PROGRAMS.find((p) => bareTitle(p.title).toLowerCase().includes(set.programme));
  const curriculumItems = kick ? kick.build(program) : [];
  const curriculumTitles = new Set(curriculumItems.map((it) => it.title));
  for (const it of set.keepCurriculum ? curriculumItems.filter(set.keepCurriculum) : []) {
    const title = set.renameKept ? set.renameKept(it.title) : it.title;
    keepTitles.add(title).add(it.title);
    if (await Assignment.exists({ batchId: batch._id, title })) { log(`   = kept (curriculum ${it.type}): ${title}`); tally.kept++; continue; }
    const former = await Assignment.findOne({ batchId: batch._id, title: it.title }).select('_id');
    if (former) {
      log(`   ~ ${it.type.padEnd(10)} ${it.title} → ${title}`);
      tally.updated++;
      if (apply) await Assignment.updateOne({ _id: former._id }, { $set: { title } });
      continue;
    }
    log(`   + ${it.type.padEnd(10)} ${it.groupLabel}  ${title}  (from the curriculum)`);
    tally.created++;
    if (apply) {
      await Assignment.create({
        batchId: batch._id, title, type: it.type, description: it.description, week: it.week, groupLabel: it.groupLabel,
        rubricClass: it.rubricClass, deliverables: it.deliverables, taught: it.taught, requiredDriveTypes: it.requiredDriveTypes, allowHtml: it.allowHtml,
        startDate: null, dueDate: null,
      });
    }
  }
  const others = await Assignment.find({ batchId: batch._id, title: { $nin: [...keepTitles] } }).select('title type startDate dueDate');
  for (const a of others) {
    if (!curriculumTitles.has(a.title)) { log(`   = kept (not the curriculum's, made by hand): ${a.title}`); tally.kept++; continue; }
    const subs = await Submission.countDocuments({ assignmentId: a._id });
    if (subs) { log(`   = kept (${subs} submission${subs > 1 ? 's' : ''} hang off it): ${a.title}`); tally.kept++; continue; }
    const dated = a.startDate || a.dueDate ? `  [had dates: ${a.startDate?.toISOString().slice(0, 10) || '—'} → ${a.dueDate?.toISOString().slice(0, 10) || '—'}]` : '';
    log(`   - ${a.type.padEnd(10)} ${a.title}${dated}`);
    tally.removed++;
    if (apply) await Assignment.deleteOne({ _id: a._id });
  }

  if (batch.workSet !== key) {
    log(`   · Batch.workSet: "${batch.workSet || ''}" → "${key}"`);
    if (apply) await Batch.updateOne({ _id: batch._id }, { $set: { workSet: key } });
  }
  log(`   = ${tally.created} to create · ${tally.updated} to update · ${tally.unchanged} current · ${tally.removed} old rows to remove · ${tally.kept} kept · ${tally.files} new file(s) to store`);
  return tally;
}

async function run() {
  const args = process.argv.slice(2).filter((x) => !x.startsWith('--'));
  const APPLY = process.argv.includes('--apply');
  const [name, keyArg] = args;
  if (!name) { console.error('Name the batch, e.g. node scripts/applyWorkSet.js "AI Kickstarter · Nov 2026"'); process.exit(1); }

  await connectDb();
  console.log(`${APPLY ? 'APPLY' : 'DRY RUN'} on ${mongoose.connection.name}`);
  if (APPLY) assertSeedTarget('applyWorkSet --apply', 'It replaces one batch\'s assignments and projects with a work set.');

  const batch = await Batch.findOne({ name });
  if (!batch) {
    const near = await Batch.find({ name: new RegExp(name.split(/\W+/).filter(Boolean)[0] || '.', 'i') }).select('name').limit(10);
    console.error(`No batch named "${name}".${near.length ? ` Did you mean: ${near.map((b) => `"${b.name}"`).join(', ')}` : ''}`);
    process.exit(1);
  }
  const program = await Program.findById(batch.programId).select('title');
  const key = keyArg || defaultWorkSetFor(program?.title);
  if (!key) { console.error(`No default work set for ${program?.title}; name one.`); process.exit(1); }

  await applyWorkSet(batch, key, { apply: APPLY });
  console.log(APPLY ? '\n✅ Written.' : '\nDry run. Nothing was written. Re-run with --apply (and CONFIRM_DB) to write.');
  await mongoose.disconnect();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run().catch((err) => { console.error('applyWorkSet failed:', err); process.exit(1); });
}
