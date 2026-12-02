// Put a curriculum's assignments and projects into the Assignments & Projects
// tab.
//
//   node scripts/syncCurriculumAssignments.js                  # dry run, all programmes
//   node scripts/syncCurriculumAssignments.js Kickstarter      # dry run, one programme
//   CONFIRM_DB=<db> node scripts/syncCurriculumAssignments.js --apply
//
// The curriculum describes the work a student has to hand in, but only as
// reading. A student sees it in Learning and then finds nothing to submit,
// because the tab is built from Assignment documents, which are per BATCH and
// nobody had created.
//
// So this reads the authored tree and upserts one Assignment per batch per
// piece of work. It is matched on (batchId, title), so running it twice
// changes nothing and running it after a curriculum edit refreshes the brief.
//
// ── The two programmes keep their work in different places ──────────────────
// Generalist has a chapter per piece: "Weekly Assignment: …" and "Milestone
// Project 1 · …", each with its brief as the chapter's page. Kickstarter has
// an "Assignment: …" LESSON inside every session topic, and its four portfolio
// projects in a module of their own at the end. Hence one extractor each,
// rather than one clever rule that fits neither. The AI Engineering Fellowship
// files its work the Generalist's way, so it uses the Generalist's extractor.
//
// ── On grading ──────────────────────────────────────────────────────────
// It also sets the rubric class, the deliverables checklist and which file
// types the folder must hold, all read off the brief by
// utils/curriculumRubric.js and all printed in the dry run so a human confirms
// twenty-seven rows before anything is written. Video is required only where a
// brief asks for one, and is never graded: a mentor watches it.
//
// ── On dates ────────────────────────────────────────────────────────────────
// It sets none. The curriculum says an assignment belongs to week 3; it does
// not say when week 3 falls for a batch that started in July, and guessing
// would mark work overdue the moment this ran. Null start means "open now",
// null due means "no cutoff", so everything lands as open work and a mentor
// sets real deadlines in the UI. Once set, this script leaves them alone — it
// only ever rewrites the brief and the grouping.
import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { connectDb } from '../db.js';
import { assertSeedTarget } from './seedGuard.js';
import { Program } from '../models/Program.js';
import { Batch } from '../models/Batch.js';
import { Assignment } from '../models/Assignment.js';
import { PROGRAMME_TITLES, titleQuery } from '../utils/programmes.js';
import { classifyWork } from '../utils/curriculumRubric.js';

const APPLY = process.argv.includes('--apply');
const ONLY = process.argv.slice(2).find((x) => !x.startsWith('--')) || '';

// Join a chapter's or a lesson's parts into the one description the tab shows.
const headed = (pairs) => pairs
  .filter(([, body]) => body && String(body).trim())
  .map(([h, body]) => `## ${h}\n\n${String(body).trim()}`)
  .join('\n\n');

// ── Generalist ──────────────────────────────────────────────────────────────
// A chapter is a piece of work if its title says so. The brief is the
// chapter's page and how to hand it in is the lesson under it; the tab shows
// one description, so it gets both, in that order.
function generalistItems(program) {
  const out = [];
  for (const m of program.modules || []) {
    const week = Number((m.title.match(/^WEEK\s+(\d+)/i) || [])[1]) || null;
    for (const c of m.chapters || []) {
      const isWeekly = /^Weekly Assignment:/i.test(c.title);
      const isMilestone = /^Milestone Project\s*\d+\s*·/i.test(c.title);
      if (!isWeekly && !isMilestone) continue;
      const description = [c.description?.trim(), headed((c.topics || []).map((t) => [t.title, t.body]))]
        .filter(Boolean).join('\n\n');
      out.push({
        type: isMilestone ? 'project' : 'assignment',
        title: c.title,
        description,
        week,
        groupLabel: week ? `Week ${week}` : '',
        // How it is graded and what the folder must hold, read off the brief.
        // Every row is printed in the dry run so a human confirms it.
        ...classifyWork({ title: c.title, description, moduleTitle: m.title, chapterTitle: c.title }),
      });
    }
  }
  return out;
}

// ── Kickstarter ─────────────────────────────────────────────────────────────
// Both live as LESSONS inside a session topic: "Assignment: …" for the work
// set that hour, and "P01 · …" for the portfolio project that hour introduces.
// The projects used to sit in a module of their own as well, which is why the
// same four appeared twice; they are now only here, carrying the full brief.
function kickstarterItems(program) {
  const out = [];
  for (const m of program.modules || []) {
    const session = Number((m.title.match(/^S(\d+)/i) || [])[1]) || null;
    if (!session) continue;
    for (const c of m.chapters || []) {
      for (const t of c.topics || []) {
        const isProject = /^P\d+\s*·/.test(t.title);
        if (!isProject && !/^Assignment:/i.test(t.title)) continue;
        const description = t.body || '';
        out.push({
          type: isProject ? 'project' : 'assignment',
          title: t.title,
          description,
          // Projects group after every session, which is how a portfolio
          // reads: the four things you finish the course holding.
          week: isProject ? 99 : session,
          groupLabel: isProject ? 'Portfolio projects' : `Session ${String(session).padStart(2, '0')}`,
          ...classifyWork({ title: t.title, description, moduleTitle: m.title, chapterTitle: c.title }),
        });
      }
    }
  }
  return out;
}

export const PROGRAMS = [
  { title: PROGRAMME_TITLES.generalist, build: generalistItems },
  { title: PROGRAMME_TITLES.kickstarter, build: kickstarterItems },
  { title: PROGRAMME_TITLES.engineering, build: generalistItems, courseWeeks: 12 },
];

// Exported so scripts/createBatches.js can fill a batch it has just made:
// `batchIds` limits the sync to those batches, `apply` says whether to write,
// `verbose` prints the per-item rubric dump (off when the caller already did).
export async function syncProgram({ title, build }, { apply = APPLY, batchIds = null, verbose = true } = {}) {
  const tally = { created: 0, updated: 0, unchanged: 0 };
  const program = await Program.findOne(titleQuery(title));
  if (!program) { console.log(`\n${title}: no such programme, skipped.`); return tally; }
  const items = build(program);
  const batches = await Batch.find(batchIds ? { programId: program._id, _id: { $in: batchIds } } : { programId: program._id });
  console.log(`\n═══ ${title}: ${items.length} pieces of work · ${batches.length} batch(es)`);
  for (const it of verbose ? items : []) {
    console.log(`  ${it.type.padEnd(10)} ${it.groupLabel.padEnd(19)} ${it.title.slice(0, 62)}`);
    // The classifier reads all of this off the brief, so all of it is shown.
    // "?" marks a title the rubric class table did not know, which is the row
    // most worth a second look before --apply.
    console.log(`${' '.repeat(14)}rubric ${it.rubricClass}${it.matchedByTitle ? ' ' : '?'} · needs ${it.requiredDriveTypes.join(', ')}${it.allowHtml ? ' · html allowed' : ''}`);
    if (it.deliverables.length) it.deliverables.forEach((d, i) => console.log(`${' '.repeat(16)}${i + 1}. ${d}`));
    else console.log(`${' '.repeat(16)}(no checklist found in the brief, so C1 will say so)`);
  }
  const unmatched = items.filter((i) => !i.matchedByTitle);
  if (verbose && unmatched.length) console.log(`\n  ! ${unmatched.length} title(s) are not in the rubric class table and were guessed from the brief: ${unmatched.map((i) => i.title).join(' · ')}`);
  if (!items.length || !batches.length) return tally;

  for (const b of batches) {
    // A batch on a work set (utils/workSets.js) hands in against that set's
    // rows, not the curriculum's. Syncing it would put the old work back.
    if (b.workSet) { console.log(`\n─ ${b.name}: on work set "${b.workSet}", skipped`); tally.skipped = (tally.skipped || 0) + 1; continue; }
    console.log(`\n─ ${b.name} (${b.studentIds?.length || 0} students)`);
    for (const it of items) {
      const existing = await Assignment.findOne({ batchId: b._id, title: it.title });
      if (!existing) {
        console.log(`   + ${it.type.padEnd(10)} ${it.title.slice(0, 62)}`);
        tally.created++;
        if (apply) {
          await Assignment.create({
            batchId: b._id,
            type: it.type,
            title: it.title,
            description: it.description,
            week: it.week,
            groupLabel: it.groupLabel,
            startDate: null,
            dueDate: null,
            rubricClass: it.rubricClass,
            deliverables: it.deliverables,
            taught: it.taught,
            requiredDriveTypes: it.requiredDriveTypes,
            allowHtml: it.allowHtml,
          });
        }
        continue;
      }
      // Never touch a date, or the type a mentor may have corrected — only the
      // brief and the grouping, which are the things the curriculum owns.
      const sameList = (a, b) => (a || []).length === (b || []).length && (a || []).every((x, i) => x === b[i]);
      const same = (existing.description || '') === it.description
        && (existing.week ?? null) === it.week
        && (existing.groupLabel || '') === it.groupLabel
        && (existing.rubricClass || '') === it.rubricClass
        && (existing.taught || '') === it.taught
        && !!existing.allowHtml === !!it.allowHtml
        && sameList(existing.deliverables, it.deliverables)
        && sameList(existing.requiredDriveTypes, it.requiredDriveTypes);
      if (same) { tally.unchanged++; continue; }
      console.log(`   ~ ${it.type.padEnd(10)} ${it.title.slice(0, 62)}`);
      tally.updated++;
      if (apply) {
        existing.description = it.description;
        existing.week = it.week;
        existing.groupLabel = it.groupLabel;
        // How a piece of work is graded, and what has to be in the folder, are
        // facts about the curriculum, so this owns them the way it owns the
        // brief. Dates and the type a mentor may have corrected stay theirs.
        existing.rubricClass = it.rubricClass;
        existing.deliverables = it.deliverables;
        existing.taught = it.taught;
        existing.requiredDriveTypes = it.requiredDriveTypes;
        existing.allowHtml = it.allowHtml;
        await existing.save();
      }
    }
  }
  return tally;
}

async function run() {
  await connectDb();
  if (APPLY) {
    assertSeedTarget(
      'syncCurriculumAssignments --apply',
      'It creates or updates Assignment documents for every batch of the programmes it touches.',
    );
  }
  // "Kickstarter" still names "AI Kickstarter": the bare word is what everyone types.
  const wanted = PROGRAMS.filter((p) => !ONLY || p.title.toLowerCase().includes(ONLY.toLowerCase()));
  if (!wanted.length) throw new Error(`No programme called "${ONLY}". Try: ${PROGRAMS.map((p) => p.title).join(', ')}`);

  const total = { created: 0, updated: 0, unchanged: 0 };
  for (const p of wanted) {
    const t = await syncProgram(p);
    for (const k of Object.keys(total)) total[k] += t[k];
  }

  console.log(`\n${total.created} to create · ${total.updated} to update · ${total.unchanged} already current`);
  if (!APPLY) console.log('\nDry run. Nothing was written. Re-run with --apply (and CONFIRM_DB) to write.');
  else console.log('\n✅ Written. Everything opens immediately and has no deadline — set those per batch in the UI.');
  process.exit(0);
}

// Only run as a command; createBatches.js imports syncProgram() without this.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run().catch((err) => { console.error('Sync failed:', err); process.exit(1); });
}
