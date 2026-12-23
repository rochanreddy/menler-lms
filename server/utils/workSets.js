// Work sets: a batch's assignments and projects defined in code instead of
// derived from the Learning tree.
//
// A programme's curriculum is shared by every batch, so a revised set of
// assignments cannot go on the tree without changing it for the cohorts
// already half-way through. A work set is the per-batch alternative: a batch
// carries `workSet: '<key>'`, its Assignment rows are the set's rows (each
// with its own brief, solution and starter files — see Assignment.briefUrl),
// and nothing about the other batches changes. scripts/applyWorkSet.js puts a
// set on a batch; scripts/createBatches.js gives a new intake its programme's
// DEFAULT_WORK_SET.
//
// The one place the shared tree still shows through is Learning: the old
// set's "Assignment: …" and "P01 · …" lessons are lessons, and a student of a
// work-set batch would read a brief for work they are not set. scopeWork()
// turns those lessons into a pointer to the batch's own work for that
// session, for STUDENTS of such a batch only. The lesson keeps its id, so
// progress, ticks and the certificate's lesson count are untouched.
import { bareTitle } from './programmes.js';
import { KICKSTARTER_V3, KICKSTARTER_V3_WORK } from './kickstarterV3.js';
import { GENERALIST_V2, GENERALIST_V2_WORK } from './generalistV2.js';

// A set may show the curriculum's Milestone Projects under a shorter name.
// The curriculum keeps the long one, which is what files and the same work in
// another batch are matched on.
export const shortProjectTitle = (title) => String(title || '').replace(/^Milestone Project (\d+) ·/, 'Project $1 ·');
export const curriculumTitleOf = (title) => String(title || '').replace(/^Project (\d+) ·/, 'Milestone Project $1 ·');

export const WORK_SETS = {
  [KICKSTARTER_V3]: {
    programme: 'kickstarter',
    label: 'the revised AI Kickstarter assignments (v3.0, built for Claude Free)',
    work: KICKSTARTER_V3_WORK,
    unit: 'Session',
    cardNote: 'each card carries its brief, its solution book and any starter files',
  },
  // A Generalist set replaces the six weekly assignments AND the four
  // Milestone Projects with its own rows (A1–A6, P1–P4).
  [GENERALIST_V2]: {
    programme: 'generalist',
    label: 'the updated AI Generalist assignments and projects (the Nivaas Stays case)',
    work: GENERALIST_V2_WORK,
    unit: 'Week',
    cardNote: 'the card carries its brief, its solution book and any resources',
    // The old weekly rows a student handed in against stay (their grade hangs
    // off them) but lose the old brief and solution PDFs: utils/workMaterials.js.
    dropOldFiles: true,
    // The earlier weekly rows: off the student's screen even where handed in
    // (utils/studentBatches.js). Their grades stay on the Grades page.
    retired: (item) => /^Weekly Assignment:/i.test(item.title),
  },
};

/** The set a NEW batch of a programme starts on, by bare programme title. */
export const DEFAULT_WORK_SET = { kickstarter: KICKSTARTER_V3, generalist: GENERALIST_V2 };

export const workSetFor = (key) => (key && WORK_SETS[key]) || null;

export const defaultWorkSetFor = (programTitle) =>
  DEFAULT_WORK_SET[bareTitle(programTitle).toLowerCase()] || '';

const isOldWorkLesson = (title) => {
  const t = String(title || '').trim();
  return /^assignment\b/i.test(t) || /^P\d+\s*[·.:-]/.test(t);
};

// Kickstarter's old work is a LESSON; the Generalist's weekly assignment is a
// CHAPTER (its brief the chapter's page and PDFs, "Submission" the lesson
// under it), and so is its Milestone Project. A Generalist set replaces both.
const isOldWorkChapter = (title) => /^(Weekly Assignment:|Milestone Project \d)/i.test(String(title || '').trim());

// A Kickstarter module is "S01 · …", a Generalist one "WEEK 1 · …".
const sessionOf = (moduleTitle) => Number((String(moduleTitle || '').match(/^(?:S|WEEK\s+)(\d+)/i) || [])[1]) || null;

/** The body that replaces an old work lesson for a work-set batch. */
export function pointerBody(set, session, kind = 'assignment') {
  // An old Milestone Project sits in another week than the new project that
  // replaces it, so its pointer lists all of the set's projects.
  const mine = kind === 'milestone' ? set.work.filter((w) => w.type === 'project') : set.work.filter((w) => w.session === session);
  const list = (mine.length ? mine : set.work)
    .map((w) => `- **${w.title}** · ${w.type} · ${w.effort}`)
    .join('\n');
  const unit = set.unit || 'Session';
  const label = unit === 'Week' ? `Week ${session}` : `${unit} ${String(session).padStart(2, '0')}`;
  return [
    `**Your batch is on ${set.label}.** This lesson describes the earlier course's ${kind === 'milestone' ? 'project' : kind}, which your batch is not set.`,
    '',
    kind === 'milestone' ? 'Your batch\'s projects:' : (mine.length ? `${label}'s work for your batch:` : 'Your batch\'s work:'),
    '',
    list,
    '',
    `Open them on **Learning → Assignments & Projects**: ${set.cardNote || 'each card carries its brief'}, and that is where you submit.`,
  ].join('\n');
}

/**
 * The set's own work in an old work chapter's place: Week n's assignment for
 * "Weekly Assignment: …", project n for "Milestone Project n · …". Null when
 * the set has none, and the chapter falls back to the pointer.
 */
function replacementFor(set, chapterTitle, session) {
  const n = Number((String(chapterTitle || '').match(/^Milestone Project (\d+)/i) || [])[1]);
  if (n) return set.work.filter((w) => w.type === 'project')[n - 1] || null;
  return set.work.find((w) => w.type === 'assignment' && w.session === session) || null;
}

/** An old work chapter as a work-set student sees it: the new work's name and
 *  brief, the old one's PDFs gone. Ids stay, so progress is untouched. */
function replaceChapter(set, ch, session) {
  const w = replacementFor(set, ch.title, session);
  const milestone = /^Milestone/i.test(ch.title);
  const open = `Open it on **Learning → Assignments & Projects**: ${set.cardNote}, and that is where you submit.`;
  const pointer = pointerBody(set, session, milestone ? 'milestone' : 'assignment');
  // Project 3 sits a week later than the chapter it takes over.
  const when = w && w.session !== session ? `Set in **${w.groupLabel}**. ` : '';
  return {
    ...ch,
    ...clearMedia,
    ...(w ? { title: w.title } : {}),
    description: w ? `${when}${open}\n\n${w.description}` : pointer,
    topics: (ch.topics || []).map((t) => ({
      ...t,
      ...clearMedia,
      body: w ? `## Hand in\n\n${w.deliverables.map((d) => `- ${d}`).join('\n')}\n\n${when}${open}` : pointer,
    })),
  };
}

const clearMedia = { readingUrl: '', notesUrl: '', materials: [], replacedByWorkSet: true };

/**
 * A copy of a plain programme tree for students of these batches (of this
 * programme). Unchanged unless every batch in view is on the same work set
 * of this programme — a student in a September and a November batch at once
 * keeps the September view, rather than losing the brief for work they owe.
 */
export function scopeWork(program, batches) {
  const keys = [...new Set((batches || []).map((b) => b?.workSet || ''))];
  if (keys.length !== 1) return program;
  const set = workSetFor(keys[0]);
  if (!set || !bareTitle(program.title).toLowerCase().includes(set.programme)) return program;
  return {
    ...program,
    modules: (program.modules || []).map((mod) => {
      const session = sessionOf(mod.title);
      return {
        ...mod,
        chapters: (mod.chapters || []).map((ch) => (isOldWorkChapter(ch.title)
          ? replaceChapter(set, ch, session)
          : {
            ...ch,
            topics: (ch.topics || []).map((t) => (isOldWorkLesson(t.title)
              ? { ...t, ...clearMedia, body: pointerBody(set, session, /^P\d/.test(String(t.title).trim()) ? 'project' : 'assignment') }
              : t)),
          })),
      };
    }),
  };
}
