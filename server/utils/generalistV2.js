// AI Generalist v2 — the six updated weekly assignments
// (Menler_AI_Generalist_Assignments.pdf, "Assignments at a glance"): one per
// week, all on one fictional case company, Nivaas Stays, each reusing the
// previous one's output.
//
// A WORK SET (utils/workSets.js), like Kickstarter v3: the Learning tree is
// shared with AI Generalist · Sept 2026, which finishes on the old six, so the
// new six live here and a batch opts in with Batch.workSet = 'generalist-v2'.
// For such a batch:
//
//   · its Assignments & Projects tab holds A1–A6 plus the curriculum's four
//     Milestone Projects, which are NOT replaced (`keepCurriculum`): they keep
//     their row, their submissions and their curriculum PDFs;
//   · the old "Weekly Assignment: …" chapters in Learning turn into a pointer
//     to this tab for its students, with the old brief and solution PDFs off
//     them (scopeWork in utils/workSets.js);
//   · A1–A6 carry no PDF yet. There is none: the source is a one-page summary,
//     so the brief is the card's text, and "No brief yet" is the honest chip
//     until a PDF is added to the row.

export const GENERALIST_V2 = 'generalist-v2';

export const V2_WEEKS = {
  1: 'Understand AI · Claude Free',
  2: 'Think + Create · Claude Free',
  3: 'Claude Mastery · Claude Pro',
  4: 'Automate · Claude Pro',
  5: 'Agents & Voice · Claude Pro',
  6: 'Build & Ship · Claude Pro',
};

const ITEMS = [
  {
    code: 'A1', name: 'AI Decision Memo', week: 1, sessions: 'S01–S02', effort: '~90 min',
    build: 'A 2-page memo for the Nivaas COO: a 4-model blind test, a room-photo classifier, a meaning map of 20 reviews, token cost in 3 languages, the top 3 tasks each with a prompt / RAG / fine-tune choice, and 5 usage rules.',
    outcome: 'Knows where AI fits a task, which model to trust and what it costs.',
    topics: 'What AI is, predictive vs generative AI, how LLMs generate text, tokens and context windows, embeddings, prompt vs RAG vs fine-tune, model comparison, token economics, Claude foundations, AI use cases, AI safety.',
    deliverables: ['Decision memo (PDF)', 'Model scorecard (screenshot)', 'Teachable Machine classifier link', 'Review meaning map (image)'],
    rubricClass: 'B', requiredDriveTypes: ['doc', 'image'],
  },
  {
    code: 'A2', name: 'New Property Launch: Prompt System + Creative Pack', week: 2, sessions: 'S03–S04', effort: '~90 min',
    build: 'A cited research brief, a 3-step prompt chain, a brand-voice Claude Skill and a 5-case eval sheet, plus ONE launch asset: 4 visuals, a 20-sec video, a voiceover with music, or a 6-slide deck.',
    outcome: 'Builds a tested, reusable prompt system and produces on-brand work from it.',
    topics: 'Prompt anatomy, core and structured prompting, prompt chaining, failure diagnosis, Claude Skills, research and RAG basics, one creative medium (image, deck, video or voice), Claude as creative director.',
    deliverables: ['Research brief (PDF)', 'SKILL.md file', 'Prompt before/after with eval scores', 'The creative asset'],
    rubricClass: 'B', requiredDriveTypes: ['doc'],
  },
  {
    code: 'A3', name: 'My Claude OS', week: 3, sessions: 'S05–S06', effort: '~90 min',
    build: '3 Projects with system prompts, 2 Skills from the A2 prompt chain, a scheduled daily occupancy brief to Notion, an SOP Q&A assistant, a bookings memo and a Claude Design one-pager.',
    outcome: 'Runs real daily work in Claude without re-prompting.',
    topics: 'Ways of working in Claude, Projects and system prompts, Skills, Plugins and Connectors, scheduled tasks, Claude in Office, Projects as knowledge bases, Claude Design, data analysis, evals.',
    deliverables: ['3–5 min walkthrough video (Drive link)', 'Screenshot of the daily brief in Notion', '10-question eval sheet', 'Memo and one-pager (PDF)'],
    rubricClass: 'C', requiredDriveTypes: ['video', 'image', 'doc'],
  },
  {
    code: 'A4', name: 'Booking Enquiry Follow-up Automation', week: 4, sessions: 'S07–S08', effort: '~90 min',
    build: 'An n8n workflow: enquiry → Gemini qualification as JSON (Groq fallback) → Sheets log → brand-voice email + Slack alert; plus a Telegram FAQ bot on the A3 SOPs.',
    outcome: 'Turns a manual business process into a reliable automation with a fallback.',
    topics: 'APIs and free models, how automation works, Zapier and Make, n8n, AI inside n8n, automation patterns, bots.',
    deliverables: ['n8n workflow export (JSON) + screenshot', '2-min demo video', 'Telegram bot screenshot', 'Test log of 10 enquiries'],
    rubricClass: 'C', requiredDriveTypes: ['video', 'image'],
  },
  {
    code: 'A5', name: 'AI Front Desk', week: 5, sessions: 'S09–S10', effort: '~90 min',
    build: 'An n8n agent with 3 tools (SOP lookup, book a room, log lead via A4), a Hinglish voice agent on Sarvam or ElevenLabs with a post-call follow-up, and a 1-page capstone scope.',
    outcome: 'Builds an agent and a voice agent that act safely and pass evals.',
    topics: 'What an agent is, agent patterns and harness, optimisation, evals and agent security, anatomy of a voice call, designing and building voice agents, voice in production.',
    deliverables: ['Voice call recording', 'Agent chat screenshot', 'Eval sheet incl. prompt-injection test', 'Capstone scope (PDF)', '2-min demo video'],
    rubricClass: 'C', requiredDriveTypes: ['video', 'image', 'doc'],
  },
  {
    code: 'A6', name: 'Ship “Property Pulse”', week: 6, sessions: 'S11–S12', effort: '~120 min',
    build: 'An internal review-insights app: a Claude Design prototype, built in an app builder or Claude Code, with an “ask your reviews” AI and a fallback model, deployed live.',
    outcome: 'Takes an AI app from design to a live URL with evals and user feedback.',
    topics: 'How AI builds software, design to build, app builders and agentic IDEs, AI inside your app, shipping, Demo Day prep, portfolio.',
    deliverables: ['Live URL', 'GitHub repo with README and CLAUDE.md', '90-sec demo video', 'Portfolio entry'],
    rubricClass: 'E', requiredDriveTypes: ['video'],
  },
];

const titleOf = (it) => `Weekly Assignment ${it.week} · ${it.name}`;
// What the row was called before: applyWorkSet renames it in place.
const formerTitlesOf = (it) => [`${it.code} · ${it.name}`];

const describe = (it) => [
  `**${titleOf(it)}** · ${it.sessions} · ${it.effort}`,
  '',
  `**Outcome:** ${it.outcome}`,
  '',
  '## What to build',
  '',
  it.build,
  '',
  '## Hand in',
  '',
  ...it.deliverables.map((d) => `- ${d}`),
  '',
  '## Topics this uses',
  '',
  it.topics,
  '',
  '## Case',
  '',
  'Every assignment runs on Nivaas Stays, a fictional company with 40 homestays across India, using the synthetic case pack; you may swap in your own organisation with the same deliverables. Each assignment reuses the previous one\'s output. Never upload real personal data, passwords, API keys or client data.',
].join('\n');

export const GENERALIST_V2_WORK = ITEMS.map((it) => ({
  code: it.code,
  name: it.name,
  type: 'assignment',
  title: titleOf(it),
  formerTitles: formerTitlesOf(it),
  description: describe(it),
  week: it.week,
  session: it.week, // what the Learning pointer groups on: a Generalist module is a week
  groupLabel: `Week ${it.week}`,
  rubricClass: it.rubricClass,
  deliverables: it.deliverables,
  taught: `Week ${it.week} — ${V2_WEEKS[it.week]} (${it.sessions}): ${it.topics}`,
  requiredDriveTypes: it.requiredDriveTypes,
  allowHtml: false,
  brief: '',
  solution: '',
  starters: [],
  effort: it.effort,
}));
