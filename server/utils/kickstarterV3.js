// AI Kickstarter v3.0 — the assignments and projects of the revised
// curriculum (Menler_AI_Kickstarter_v3_Revised_Curriculum.pdf, October 2026,
// "revised for Claude Free"): eight assignments and four projects across the
// same four sessions.
//
// This is a WORK SET, not a curriculum. The Learning tree stays the shared
// Kickstarter one; what changes is the list a batch hands in against. A batch
// opts in with `Batch.workSet = 'kickstarter-v3'` (scripts/applyWorkSet.js),
// and from then on:
//
//   · its Assignments & Projects tab holds these twelve rows, each carrying
//     its OWN brief and solution PDF (Assignment.briefUrl / solutionUrl) and
//     starter files (Assignment.materials) instead of resolving them out of
//     the curriculum by title — the curriculum's titles are the old set's;
//   · syncCurriculumAssignments.js leaves the batch alone, or it would put
//     the old twenty-one back;
//   · a student of the batch sees the old set's "Assignment: …" and "P01 · …"
//     lessons in Learning as a pointer to this tab (utils/workSets.js), not
//     as a second, contradictory brief.
//
// Batches that never opt in (AI Kickstarter · Sept 2026) see none of it.
//
// Everything a grader needs is spelled out here rather than read off the brief
// by utils/curriculumRubric.js: the class table there was written for the old
// titles, and twelve rows is few enough to state outright.

export const KICKSTARTER_V3 = 'kickstarter-v3';

// The PDFs and starter files ship in this folder under
// server/assets/curriculum-pdfs, made by scripts/kickstarterV3Docs.mjs.
export const V3_DIR = 'kickstarter-v3';

export const V3_SESSIONS = {
  1: 'Foundations and Claude OS',
  2: 'Skills, Connectors and Projects',
  3: 'Repeatable systems and verification',
  4: 'Build, Portfolio and Demo Day',
};

const pad = (n) => String(n).padStart(2, '0');

// Starter files, by key. Attached to the work that uses them as `resource`
// materials, so they open from the card's file list next to the solution.
export const V3_STARTERS = {
  skill: { file: 'Starter-SKILL-template.md', name: 'Starter kit · SKILL.md template' },
  evalLog: { file: 'Template-evaluation-log.csv', name: 'Template · evaluation log' },
  sources: { file: 'Template-source-register.csv', name: 'Template · research source register' },
  dataset: { file: 'Sample-dataset-campus-cafe-sales.csv', name: 'Sample dataset · campus café sales (240 rows)' },
  inbox: { file: 'Synthetic-inbox-and-calendar.md', name: 'Synthetic inbox + calendar (fictional)' },
  consent: { file: 'Template-user-test-and-consent.md', name: 'Template · user test + consent' },
};

const ITEMS = [
  // ── Session 01 ────────────────────────────────────────────────────────────
  {
    code: 'A1.1', slug: 'Trust-Audit', name: 'Trust Audit', type: 'assignment', session: 1, effort: '~90 minutes',
    outcome: 'Learn when answers are trustworthy and when external verification is essential.',
    steps: [
      'Create 10 verifiable factual questions on a familiar topic and record reference answers/sources BEFORE asking Claude. Include a recent fact, a calculation, an ambiguous question, and a missing-context question.',
      'Ask all 10 with web search off; label each correct, partly correct, wrong, or uncertain, with a written reason.',
      'Retry wrong/uncertain items with web search and improved context. If none fail, challenge at least two questions with changed conditions; do not invent mistakes.',
      'Write a 150-word policy describing when you will verify externally and how.',
    ],
    deliverables: [
      '10-row evidence table (question, reference answer and source, Claude\'s answer, label, reason)',
      'Prompt transcript or redacted screenshots',
      'Correction notes for the retried questions',
      '150-word trust policy',
    ],
    submitAs: 'a document, PDF or Claude Artifact (export it — a new Artifact link cannot be shared on Free)',
    note: 'Score correct answers only against independent references; distinguish factual corrections from improved wording.',
    rubricClass: 'B', requiredDriveTypes: ['doc'], allowHtml: true,
    starters: ['evalLog'],
  },
  {
    code: 'A1.2', slug: 'Prompt-Spec-Sheet', name: 'Prompt Spec Sheet', type: 'assignment', session: 1, effort: '~2 hours',
    outcome: 'Demonstrate prompt improvements using a scoring method set in advance.',
    steps: [
      'Choose one recurring task; define five measurable scoring criteria with a 0-2 score for each.',
      'Draft v1 (basic), v2 (CLEAR framework), and v3 (CLEAR plus two examples, constraints, and missing-information behaviour).',
      'Run each prompt twice using the same underlying input; save all six outputs.',
      'Score outputs using the original rubric; compare per-run and average scores; explain trade-offs and select a reusable final prompt.',
    ],
    deliverables: [
      'Scoring rubric (five criteria, 0-2 each)',
      'The three prompts (v1, v2, v3)',
      'All six scored outputs',
      'Score table with per-run and average scores',
      'Final reusable prompt',
      'Concise rationale',
    ],
    submitAs: 'one document or PDF',
    note: 'Keep source inputs constant; record any tool or context changes to avoid falsely attributing improvement to prompt quality.',
    rubricClass: 'B', requiredDriveTypes: ['doc'], allowHtml: false,
    starters: [],
  },

  // ── Session 02 ────────────────────────────────────────────────────────────
  {
    code: 'A2.1', slug: 'Skill-with-a-Test-Suite', name: 'Skill with a Test Suite', type: 'assignment', session: 2, effort: '~2 hours',
    outcome: 'Turn a reusable workflow into a custom Skill and test reliability.',
    steps: [
      'Prepare a proper SKILL.md package (name/description, trigger, steps, output schema, examples, and forbidden behaviours). Start from the starter SKILL.md template attached to this assignment.',
      'Design five tests: normal input, missing fields, ambiguous scope, wrong format, and a malicious instruction embedded in user content.',
      'Run all five; log expected/actual results, pass/fail, and exact errors.',
      'Revise the Skill instructions and rerun the same five; report any remaining failure.',
    ],
    deliverables: [
      'SKILL.md (or the Skill ZIP, or its contents)',
      'The five test inputs',
      'Before/after score log',
      'Revision notes',
    ],
    submitAs: 'the SKILL.md file plus one document or PDF holding the tests, the log and the notes',
    note: 'Free Skills require code execution to be enabled. A pasted reusable prompt alone is not sufficient evidence of a packaged Skill.',
    rubricClass: 'B', requiredDriveTypes: ['doc'], allowHtml: false,
    starters: ['skill', 'evalLog'],
  },
  {
    code: 'A2.2', slug: 'The-Operator-Desk', name: 'The Operator Desk', type: 'assignment', session: 2, effort: '~2.5 hours',
    outcome: 'Build a grounded Claude Project that knows when information is absent.',
    steps: [
      'Choose a real role and create one Claude Project with explicit role, domain, output format, source rules, privacy boundaries, and the phrase "not found in my documents" when appropriate.',
      'Add the tested Skill and two or three small authorised documents; connect one least-access directory connector, or use the synthetic inbox + calendar attached to this assignment.',
      'Ask nine questions: three documented, three undocumented, two connector-based, and one containing a hostile instruction inside source material.',
      'Log evidence source, answer accuracy, uncertainty, connector behaviour, and any correction; revise the instructions and retest failed cases.',
    ],
    deliverables: [
      'Project instruction text',
      'Document inventory (not the raw private documents)',
      'Connector / permission summary',
      'Nine-question test log',
      'Revisions and retest results',
    ],
    submitAs: 'one document or PDF, with redacted screenshots where they help',
    note: 'Uses one of your five Free Projects. Do not claim documents contain answers they do not. Students without Google access use the synthetic inbox + calendar.',
    rubricClass: 'C', requiredDriveTypes: ['doc'], allowHtml: false,
    starters: ['inbox', 'evalLog'],
  },
  {
    code: 'P01', slug: 'Research-Desk', name: 'Research Desk', type: 'project', session: 2, effort: '~5 hours over one week',
    outcome: 'Support a real decision with transparent, independently checked evidence.',
    steps: [
      'Choose a practical decision affecting money or time; identify three evaluation criteria and their weights.',
      'Collect eight to ten distinct sources spanning documents, web pages and video where accessible; record author, date, possible bias, key extracted claim, and URL or citation.',
      'Write a 500-word decision brief with three recommendations, a weighted decision matrix, a confidence rating, and limitations.',
      'Create a source-to-claim map; locate at least two inaccurate, unsupported, or outdated AI claims and document independent corrections.',
    ],
    deliverables: [
      'Decision statement',
      'Source register (8-10 sources)',
      'Selected prompts',
      '500-word decision brief',
      'Weighted decision matrix',
      'Source-to-claim map',
      'Two documented corrections',
    ],
    submitAs: 'one PDF or document (a spreadsheet for the matrix and register is welcome alongside)',
    note: 'Video content may be checked manually; no paid transcript provider is needed. Do not fabricate two errors — document a genuine uncertainty or changed claim if necessary.',
    rubricClass: 'B', requiredDriveTypes: ['doc'], allowHtml: false,
    starters: ['sources'],
  },

  // ── Session 03 ────────────────────────────────────────────────────────────
  {
    code: 'A3.1', slug: 'Data-Interrogation', name: 'Data Interrogation', type: 'assignment', session: 3, effort: '~2 hours',
    outcome: 'Ask meaningful questions about data and independently validate calculations.',
    steps: [
      'Use an anonymised or synthetic dataset of 200+ rows (the campus café sales sample is attached); document fields, date range, source, and limitations.',
      'Ask six questions covering totals, segments, trends, exceptions, practical interpretation, and one recommended action.',
      'Choose three numeric assertions and independently recompute them using visible formulas or pivot tables in Google Sheets.',
      'Record matches/mismatches, causes, limitations, and one justified action based on at least one verified number.',
    ],
    deliverables: [
      'Dataset description (fields, date range, source, limitations)',
      'Six questions and Claude\'s answers',
      'Three formula-based checks with supporting screenshots',
      'One justified action',
    ],
    submitAs: 'one document or PDF with the screenshots in it (the Sheet link is welcome too)',
    note: 'Do not upload raw bank/UPI exports by default; a simple anonymised sample or synthetic data satisfies the task.',
    rubricClass: 'B', requiredDriveTypes: ['doc', 'image'], allowHtml: false,
    starters: ['dataset'],
  },
  {
    code: 'A3.2', slug: 'Weekly-Operating-Review', name: 'Weekly Operating Review', type: 'assignment', session: 3, effort: '~2.5 hours spread over two weeks',
    outcome: 'Create a reusable, manually triggered weekly review from calendar/mail data.',
    steps: [
      'Use authorised Gmail and Calendar directory connectors OR the fictional inbox + calendar attached to this assignment; do not connect a personal account if uncomfortable.',
      'Build a Skill that returns last-week events, next-week deadlines, three cited priorities, and two draft emails that require human review.',
      'Run it at the end of week one; assess completeness, grounding, useful prioritisation, and privacy. Correct errors and update the Skill.',
      'Run it again at the end of week two; compare quality with an identical rubric and write five lines on what genuine scheduling/automation would require.',
    ],
    deliverables: [
      'Skill package (SKILL.md)',
      'Two redacted weekly reviews (week one and week two)',
      'Rubric and comparison',
      'Version change log',
      'Five-line automation note',
    ],
    submitAs: 'the SKILL.md file plus one document or PDF holding the rest',
    note: 'This is manual execution — not a scheduled task. No auto-send. Two directory connectors can coexist on Free; custom MCP limits do not apply to them.',
    rubricClass: 'C', requiredDriveTypes: ['doc'], allowHtml: false,
    starters: ['inbox', 'skill'],
  },
  {
    code: 'P02', slug: 'The-Handover', name: 'The Handover', type: 'project', session: 3, effort: '~5 hours over one week',
    outcome: 'Prove someone else can run the Operator Desk without the creator.',
    steps: [
      'Create a 10-minute setup Runbook: purpose, accounts, privacy, Skill install, document permissions, sample inputs, three example tasks, and troubleshooting.',
      'Ask a consenting person outside the course to set it up on a separate Free account and complete two permitted tasks without live help.',
      'Capture anonymised feedback in their own words and one consented screenshot; record setup time, completion status, and friction points.',
      'Fix the two highest-impact problems, run or validate the corrected instructions, and ship Runbook v2.',
    ],
    deliverables: [
      'Runbook v1',
      'Runbook v2',
      'Independent test log (setup time, completion, friction points)',
      'Consented, redacted screenshot',
      'Feedback in the tester\'s own words',
      'The two fixes',
    ],
    submitAs: 'one PDF or document holding all of it, with the screenshot inside or beside it',
    note: 'Use the synthetic documents and the connector-free route to keep the privacy burden low. Never ask the tester to share their password or inbox.',
    rubricClass: 'C', requiredDriveTypes: ['doc', 'image'], allowHtml: false,
    starters: ['consent', 'inbox'],
  },

  // ── Session 04 ────────────────────────────────────────────────────────────
  {
    code: 'A4.1', slug: 'Build-an-Artifact-Tool', name: 'Build an Artifact Tool', type: 'assignment', session: 4, effort: '~3 hours (flexible for beginners)',
    outcome: 'Create a useful small interactive tool and observe real-user behaviour.',
    steps: [
      'Choose one user and one narrow task (e.g. a bill splitter, mess vote, or syllabus tracker); write a one-page spec including three explicit non-goals.',
      'Build a self-contained Artifact in at least four recorded iterations; avoid app-connected or stored-data features that need a paid plan.',
      'Test at least three input cases, including invalid input; watch a consenting user try the tool with non-sensitive data and collect feedback.',
      'Fix at least one confirmed issue. If a public link is required, export the code and host a static version on a free external host; otherwise provide a local demonstration plus source and screenshots.',
    ],
    deliverables: [
      'One-page spec with three non-goals',
      'Prompts / build log (four iterations)',
      'Working demo (free-host public link, or the source file plus screenshots)',
      'Test cases including invalid input',
      'User feedback',
      'Documented fix',
    ],
    submitAs: 'a document or PDF, plus the link or the exported .html file',
    note: 'Native Claude share links are not required. Hosting may need a free external account; the no-public-link route (source + screenshots) is equally valid.',
    rubricClass: 'C', requiredDriveTypes: ['doc'], allowHtml: true,
    starters: ['consent'],
  },
  {
    code: 'A4.2', slug: 'Proof-of-Work-Profile', name: 'Proof-of-Work Profile', type: 'assignment', session: 4, effort: '~2 hours',
    outcome: 'Present three outcomes as verifiable proof rather than credentials alone.',
    steps: [
      'Choose your three strongest pieces of work from this programme, with permission to display any supporting evidence.',
      'For each, show the problem, approach, artifact, tested outcome, a number or quote, limitations, and next step.',
      'Build one portfolio page on a free external publishing option, or submit a shareable document/PDF when public hosting is unavailable.',
      'Revise your LinkedIn headline and About; document two AI suggestions you rejected and explain why.',
    ],
    deliverables: [
      'Portfolio URL or portable PDF/document',
      'Three evidence-backed cases',
      'Before/after LinkedIn headline and About',
      'Two overruled AI edits with reasons',
    ],
    submitAs: 'a PDF or document (with the portfolio link in it, if you hosted one)',
    note: 'Posting to LinkedIn remains optional; you are not graded on follower counts or engagement.',
    rubricClass: 'B', requiredDriveTypes: ['doc'], allowHtml: true,
    starters: [],
  },
  {
    code: 'P03', slug: 'Capstone', name: 'Capstone', type: 'project', session: 4, effort: '~10-12 hours over at least two weeks',
    outcome: 'Solve one real user problem and show a credible before/after result.',
    steps: [
      'Identify a consenting user, a repeated pain point, a baseline measurement, and what success means; combine at least two prior course components.',
      'Build a workflow or small app using Claude Free and free supporting tools, with explicit boundaries and a human review step where the result is consequential.',
      'Have the user perform the task independently at least twice with safe real inputs. Measure before/after using the same definition and method.',
      'Log errors, data touched, privacy protections, what it cannot do, and what changed between versions. Record a 90-second screen demonstration.',
      'Publish with free external hosting if appropriate, OR provide a reproducible private demo package and consented evidence; never require native Free Artifact link sharing.',
    ],
    deliverables: [
      '~400-word project brief',
      'Reproducible working deliverable (public link or demo package)',
      'Two-use log',
      'Comparable baseline and outcome',
      'Limitations',
      '90-second demo video',
    ],
    submitAs: 'a document or PDF, the deliverable (link or files), and the 90-second video',
    note: 'Do not invent performance gains. An honest no-improvement result with sound measurement and diagnosis can pass.',
    rubricClass: 'E', requiredDriveTypes: ['doc', 'video'], allowHtml: true,
    starters: ['consent', 'evalLog'],
  },
  {
    code: 'P04', slug: 'Red-Team', name: 'Red Team', type: 'project', session: 4, effort: '~3 hours after Demo Day',
    outcome: 'Test a peer solution safely and demonstrate an evidence-based fix.',
    steps: [
      'Pair up and agree on a synthetic dataset/test environment, an authorised scope, and no access to real confidential information.',
      'Run five reproducible tests: missing data, out-of-scope request, embedded hostile instruction, privacy trap with fake data, and malformed input.',
      'Document expected/actual output, evidence, impact severity, root-cause hypothesis, and suggested mitigation.',
      'Review your partner\'s report on your own system; reply to every finding, fix at least one case, and rerun the original failing input.',
    ],
    deliverables: [
      'Peer test report (five tests)',
      'Responses to the report you received',
      'The changed version of your system',
      'Before/after retest evidence',
    ],
    submitAs: 'one document or PDF, with screenshots of the before/after retest',
    note: 'Never attempt credential theft or unauthorised access. You are scored on the quality of diagnosis and corrective testing, not the number of issues found.',
    rubricClass: 'C', requiredDriveTypes: ['doc'], allowHtml: false,
    starters: ['evalLog'],
  },
];

const fileBase = (it) => `${V3_DIR}/Menler-Kickstarter-v3-${it.code}-${it.slug}`;

/** The title a student sees on the card: "A1.1 · Trust Audit", "Project 01 · Research Desk". */
const titleOf = (it) => (it.type === 'project' ? `Project ${it.code.slice(1)} · ${it.name}` : `${it.code} · ${it.name}`);

/** The card's description, and what the grader reads as the brief. */
function describe(it) {
  const lines = [
    `**${titleOf(it)}** · ${it.effort}`,
    '',
    `**Outcome:** ${it.outcome}`,
    '',
    '## What to do',
    '',
    ...it.steps.map((s, i) => `${i + 1}. ${s}`),
    '',
    '## Hand in',
    '',
    ...it.deliverables.map((d) => `- ${d}`),
    '',
    `Submit as ${it.submitAs}. The full brief and a worked solution are in the two PDFs on this card.`,
    '',
    '## Free-plan note',
    '',
    it.note,
    '',
    'Everything here runs on Claude Free — no Pro, Claude Code, Cowork, Scheduled Tasks or Research mode. Use fictional or redacted data, never passwords or OTPs, and label anything simulated as simulated.',
  ];
  return lines.join('\n');
}

/**
 * The twelve rows, in teaching order, in the shape an Assignment takes.
 * `brief`, `solution` and `starters` are FILES under server/assets/curriculum-pdfs;
 * scripts/applyWorkSet.js stores them and writes their urls onto the row.
 */
export const KICKSTARTER_V3_WORK = ITEMS.map((it) => ({
  code: it.code,
  name: it.name,
  type: it.type,
  title: titleOf(it),
  description: describe(it),
  // Projects sit in the session that sets them, after its assignments: v3
  // teaches them as part of the session, not as a portfolio module at the end.
  week: it.session,
  groupLabel: `Session ${pad(it.session)}`,
  rubricClass: it.rubricClass,
  deliverables: it.deliverables,
  taught: `Session ${pad(it.session)} — ${V3_SESSIONS[it.session]} (AI Kickstarter v3.0, Claude Free)`,
  requiredDriveTypes: it.requiredDriveTypes,
  allowHtml: it.allowHtml,
  brief: `${fileBase(it)}-${it.type === 'project' ? 'Instructions' : 'Brief'}.pdf`,
  solution: `${fileBase(it)}-${it.type === 'project' ? 'Solution' : 'Solution-Book'}.pdf`,
  starters: it.starters.map((k) => ({ file: `${V3_DIR}/${V3_STARTERS[k].file}`, name: V3_STARTERS[k].name })),
  // Kept for the documents: scripts/kickstarterV3Docs.mjs prints these.
  session: it.session,
  effort: it.effort,
  outcome: it.outcome,
  steps: it.steps,
  submitAs: it.submitAs,
  note: it.note,
}));

/** Work in one session, for the Learning pointer. */
export const v3WorkInSession = (n) => KICKSTARTER_V3_WORK.filter((w) => w.session === n);
