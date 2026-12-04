// The brief and the solution book that belong to a piece of work, resolved
// out of the curriculum and hung on the Assignment row the student submits
// against.
//
// The two PDFs are attached to the curriculum node — Kickstarter's
// "Assignment: …" lesson, Generalist's "Weekly Assignment: …" chapter — so
// until now they were reachable only from Learning → Content, several clicks
// away from the tab a student is actually on when they go looking for the
// brief. Assignment documents are per BATCH and carry no media of their own.
//
// Resolved at READ time rather than copied onto the row by
// scripts/syncCurriculumAssignments.js: the media belongs to the admin, who
// attaches and replaces it in the curriculum editor whenever they like, and a
// snapshot would go stale the moment they did without anyone re-running a
// script. The link is the title — which is exactly what the sync script
// matches on, so the two cannot disagree.
import { Batch } from '../models/Batch.js';
import { Program } from '../models/Program.js';
import { materialInBatch } from './materialScope.js';
import { workSetFor, curriculumTitleOf } from './workSets.js';

/**
 * Whether a row on this batch takes its PDFs from the curriculum. Not when
 * the batch is on a set that drops the old files (Generalist v2): its old
 * weekly rows stay only because a student handed in against them, and the
 * old brief must not come back through them. What the set keeps (the
 * Milestone Projects) still resolves.
 */
export function curriculumFilesFor(row, batch) {
  const set = workSetFor(batch?.workSet);
  if (!set?.dropOldFiles) return true;
  return Boolean(set.keepCurriculum && set.keepCurriculum(row));
}

const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();

const firstOf = (nodes, field) => nodes.map((n) => n[field]).find(Boolean) || '';

// Only what the chip needs. A material carries an uploader and a timestamp
// that are nobody's business on this screen.
const plain = (m) => ({ url: m.url, name: m.name || '', kind: m.kind === 'resource' ? 'resource' : 'notes' });

/**
 * title → { briefUrl, solutionUrl, materials } for every chapter and lesson in
 * a programme.
 *
 * A chapter resolves to its own files and then to its lessons' — that is where
 * the assignment rules actually put them (Generalist's brief lands on the
 * "Submission" lesson inside the chapter) — and never upwards to the week,
 * whose ebook is the week's, not this assignment's.
 *
 * First title wins. Assignment and project titles are unique across a
 * curriculum, and the duplicates that do exist ("Submission", "What's
 * covered") are never an assignment's title, so a collision is unreachable.
 */
function indexProgram(program) {
  const byTitle = new Map();
  const put = (title, entry) => {
    const k = norm(title);
    if (k && !byTitle.has(k)) byTitle.set(k, entry);
  };
  for (const mod of program.modules || []) {
    for (const chap of mod.chapters || []) {
      const lessons = chap.topics || [];
      put(chap.title, {
        briefUrl: chap.readingUrl || firstOf(lessons, 'readingUrl'),
        solutionUrl: chap.notesUrl || firstOf(lessons, 'notesUrl'),
        materials: [...(chap.materials || []), ...lessons.flatMap((t) => t.materials || [])],
      });
      for (const t of lessons) {
        put(t.title, {
          briefUrl: t.readingUrl || '',
          solutionUrl: t.notesUrl || '',
          materials: t.materials || [],
        });
      }
    }
  }
  return byTitle;
}

const NONE = { briefUrl: '', solutionUrl: '', materials: [] };

const batchIdOf = (a) => String(a.batchId?._id || a.batchId || '');

/**
 * Hang `briefUrl`, `solutionUrl` and `materials` on every assignment in the
 * list. Takes and returns PLAIN objects — call `.toObject()` first.
 *
 * Two queries whatever the list's length: the batches it spans, then their
 * programmes, with lesson bodies and overviews projected away so this never
 * drags a whole curriculum's prose through for two PDF links.
 */
export async function attachWorkMaterials(assignments) {
  if (!assignments.length) return assignments;

  const batchIds = [...new Set(assignments.map(batchIdOf).filter(Boolean))];
  const batches = await Batch.find({ _id: { $in: batchIds } }).select('programId createdAt workSet').lean();
  const programIds = [...new Set(batches.map((b) => String(b.programId || '')).filter(Boolean))];
  if (!programIds.length) return assignments.map((a) => withOwnFiles(a));

  const programs = await Program.find({ _id: { $in: programIds } })
    .select({
      'modules.description': 0,
      'modules.chapters.description': 0,
      'modules.chapters.topics.body': 0,
      description: 0,
    })
    .lean();

  const byProgram = new Map(programs.map((p) => [String(p._id), indexProgram(p)]));
  const batchById = new Map(batches.map((b) => [String(b._id), b]));

  // The brief and the solution book are the curriculum's and go to every
  // batch; the materials are a mentor's teacher notes and go only to the
  // batch they were pushed to (utils/materialScope.js). A row that carries
  // its own files (a work set's, see utils/workSets.js) keeps them.
  return assignments.map((a) => {
    const batch = batchById.get(batchIdOf(a));
    const hit = batch && curriculumFilesFor(a, batch) && byProgram.get(String(batch.programId))?.get(norm(workSetFor(batch.workSet)?.renameKept ? curriculumTitleOf(a.title) : a.title));
    const fromCurriculum = hit
      ? { ...hit, materials: hit.materials.filter((m) => materialInBatch(m, batch)).map(plain) }
      : NONE;
    return withOwnFiles(a, fromCurriculum);
  });
}

/**
 * The row's own files over the curriculum's: its brief and solution where it
 * has them, and its starter files ahead of any teacher notes. Pure, so the
 * rule is testable without a database.
 */
export function withOwnFiles(a, fromCurriculum = NONE) {
  const own = (a.materials || []).filter((m) => m && m.url).map(plain);
  const seen = new Set(own.map((m) => m.url));
  // A slot the admin set or removed stands as it is, empty included.
  const slot = (name, field) => ((a.adminFiles || []).includes(name) ? a[field] || '' : a[field] || fromCurriculum[field] || '');
  return {
    ...a,
    briefUrl: slot('brief', 'briefUrl'),
    solutionUrl: slot('solution', 'solutionUrl'),
    materials: [...own, ...(fromCurriculum.materials || []).filter((m) => !seen.has(m.url))],
  };
}
