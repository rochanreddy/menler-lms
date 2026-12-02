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

export const WORK_SETS = {
  [KICKSTARTER_V3]: {
    programme: 'kickstarter',
    label: 'the revised AI Kickstarter assignments (v3.0, built for Claude Free)',
    work: KICKSTARTER_V3_WORK,
  },
};

/** The set a NEW batch of a programme starts on, by bare programme title. */
export const DEFAULT_WORK_SET = { kickstarter: KICKSTARTER_V3 };

export const workSetFor = (key) => (key && WORK_SETS[key]) || null;

export const defaultWorkSetFor = (programTitle) =>
  DEFAULT_WORK_SET[bareTitle(programTitle).toLowerCase()] || '';

const isOldWorkLesson = (title) => {
  const t = String(title || '').trim();
  return /^assignment\b/i.test(t) || /^P\d+\s*[·.:-]/.test(t);
};

const sessionOf = (moduleTitle) => Number((String(moduleTitle || '').match(/^S(\d+)/i) || [])[1]) || null;

/** The body that replaces an old work lesson for a work-set batch. */
export function pointerBody(set, session, kind = 'assignment') {
  const mine = set.work.filter((w) => w.session === session);
  const list = (mine.length ? mine : set.work)
    .map((w) => `- **${w.title}** · ${w.type} · ${w.effort}`)
    .join('\n');
  return [
    `**Your batch is on ${set.label}.** This lesson describes the earlier course's ${kind}, which your batch is not set.`,
    '',
    mine.length ? `Session ${String(session).padStart(2, '0')}'s work for your batch:` : 'Your batch\'s work:',
    '',
    list,
    '',
    'Open them on **Learning → Assignments & Projects**: each card carries its brief, its solution book and any starter files, and that is where you submit.',
  ].join('\n');
}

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
        chapters: (mod.chapters || []).map((ch) => ({
          ...ch,
          topics: (ch.topics || []).map((t) => (isOldWorkLesson(t.title)
            ? { ...t, body: pointerBody(set, session, /^P\d/.test(String(t.title).trim()) ? 'project' : 'assignment'), readingUrl: '', notesUrl: '', materials: [], replacedByWorkSet: true }
            : t)),
        })),
      };
    }),
  };
}
