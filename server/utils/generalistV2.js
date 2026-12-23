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
//   · its Assignments & Projects tab holds A1–A6 and the four projects P1–P4
//     (Menler-Fellowship-Projects.pdf). A project row takes over the Nov
//     batch's earlier "Project n · …" row in place (`formerTitles`), so a
//     hand-in keeps its row;
//   · the old "Weekly Assignment: …" and "Milestone Project n · …" chapters in
//     Learning turn into a pointer to this tab for its students, with the old
//     brief and solution PDFs off them (scopeWork in utils/workSets.js);
//   · the projects ship their own brief and solution PDF in
//     assets/curriculum-pdfs/generalist-v2, and so do A1–A6.
//
// `deliverables` is each brief's "What to submit" box, line for line: the card
// shows it as "Hand in" and the rubric marks against it. It once came from the
// summary sheet's "What can be uploaded to showcase" column, which asked for
// things no brief mentions and left out things every brief does.

import path from 'node:path';
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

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
    deliverables: ['Decision memo, 2 pages (PDF)', 'Model scorecard', 'Teachable Machine classifier link', 'Review meaning map'],
    rubricClass: 'B', requiredDriveTypes: ['doc', 'image'], slug: 'A1-AI-Decision-Memo',
  },
  {
    code: 'A2', name: 'New Property Launch: Prompt System + Creative Pack', week: 2, sessions: 'S03–S04', effort: '~90 min',
    build: 'A cited research brief, a 3-step prompt chain, a brand-voice Claude Skill and a 5-case eval sheet, plus ONE launch asset: 4 visuals, a 20-sec video, a voiceover with music, or a 6-slide deck.',
    outcome: 'Builds a tested, reusable prompt system and produces on-brand work from it.',
    topics: 'Prompt anatomy, core and structured prompting, prompt chaining, failure diagnosis, Claude Skills, research and RAG basics, one creative medium (image, deck, video or voice), Claude as creative director.',
    deliverables: ['Cited research brief (PDF)', 'The 3-step prompt chain', 'Brand-voice Skill', 'Eval sheet with one failure and its fix', 'Your ONE creative', 'Disclosure checklist'],
    rubricClass: 'B', requiredDriveTypes: ['doc'], slug: 'A2-New-Property-Launch',
  },
  {
    code: 'A3', name: 'My Claude OS', week: 3, sessions: 'S05–S06', effort: '~90 min',
    build: '3 Projects with system prompts, 2 Skills from the A2 prompt chain, a scheduled daily occupancy brief to Notion, an SOP Q&A assistant, a bookings memo and a Claude Design one-pager.',
    outcome: 'Runs real daily work in Claude without re-prompting.',
    topics: 'Ways of working in Claude, Projects and system prompts, Skills, Plugins and Connectors, scheduled tasks, Claude in Office, Projects as knowledge bases, Claude Design, data analysis, evals.',
    deliverables: ['3–5 min walkthrough video', '3 Project system prompts', '2 Skills', 'Screenshots of the scheduled task and the Notion page', '10-question eval sheet', 'Bookings memo and one-pager (PDF)'],
    rubricClass: 'C', requiredDriveTypes: ['video', 'image', 'doc'], slug: 'A3-My-Claude-OS',
  },
  {
    code: 'A4', name: 'Booking Enquiry Follow-up Automation', week: 4, sessions: 'S07–S08', effort: '~120 min',
    build: 'An n8n workflow: a form sends each enquiry to Gemini, which returns structured JSON (Groq as the fallback); it routes by intent, logs to Sheets, emails a draft reply and alerts the team on Slack or Telegram for complaints. Test it with 10 enquiries, including Hinglish and a spam one.',
    outcome: 'Turns a manual business process into a reliable automation with a fallback.',
    topics: 'APIs and free models, how automation works, Zapier and Make, n8n, AI inside n8n, automation patterns, bots.',
    deliverables: ['n8n workflow export (JSON, keys removed)', 'Screenshots of a successful run and the fallback run', 'The Sheet log', '10-row test sheet', '2-min screen recording'],
    rubricClass: 'C', requiredDriveTypes: ['video', 'image'], slug: 'A4-Booking-Enquiry-Follow-up',
  },
  {
    code: 'A5', name: 'AI Front Desk', week: 5, sessions: 'S09–S10', effort: '~120 min',
    build: 'An n8n agent with 3 tools (SOP lookup, check and hold a room, your A4 workflow), a harness (max steps, a stop rule, never confirm or take payment) and a router; 10 golden cases, including a prompt-injection case, scored by a Claude judge; a voice agent on Sarvam or ElevenLabs that logs calls and emails a summary; and a 1-page capstone scope.',
    outcome: 'Builds an agent and a voice agent that act safely and pass evals.',
    topics: 'What an agent is, agent patterns and harness, optimisation, evals and agent security, anatomy of a voice call, designing and building voice agents, voice in production.',
    deliverables: ['Workflow export (keys removed)', 'Agent system prompt', '10-case eval sheet with judge results', 'Screenshots of the agent using each tool', 'Voice-call log', 'One-page capstone scope', '3-min walkthrough video'],
    rubricClass: 'C', requiredDriveTypes: ['video', 'image', 'doc'], slug: 'A5-AI-Front-Desk',
  },
  {
    code: 'A6', name: 'Ship “Property Pulse”', week: 6, sessions: 'S11–S12', effort: '~120 min',
    build: 'An internal review-insights app: a Claude Design prototype, built in an app builder or Claude Code, with an “ask your reviews” AI and a fallback model, deployed live.',
    outcome: 'Takes an AI app from design to a live URL with evals and user feedback.',
    topics: 'How AI builds software, design to build, app builders and agentic IDEs, AI inside your app, shipping, Demo Day prep, portfolio.',
    deliverables: ['Live URL', 'GitHub repo link with README and CLAUDE.md (no keys)', 'Eval sheet with time and cost', '90-sec demo video', 'Portfolio entry', 'What your 3 users said (add when they reply)'],
    rubricClass: 'E', requiredDriveTypes: ['video'], slug: 'A6-Property-Pulse',
  },
];

const DIR = 'generalist-v2';
const ASSETS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../assets/curriculum-pdfs');

/**
 * The data pack behind the card's Resources folder: whatever sits in
 * assets/curriculum-pdfs/generalist-v2/resources/<code>, subfolders included.
 * Files at the top (START_HERE) come first. No folder, no resources.
 */
function resourcesOf(code) {
  const root = `${DIR}/resources/${code}`;
  if (!existsSync(path.join(ASSETS, root))) return [];
  const walk = (folder) => {
    const entries = readdirSync(path.join(ASSETS, root, folder), { withFileTypes: true })
      .filter((e) => !e.name.startsWith('.'))
      .sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
    const at = (name) => (folder ? `${folder}/${name}` : name);
    return [
      ...entries.filter((e) => e.isFile()).map((e) => ({ file: `${root}/${at(e.name)}`, name: e.name, folder })),
      ...entries.filter((e) => e.isDirectory()).flatMap((e) => walk(at(e.name))),
    ];
  };
  return walk('');
}

// The four projects (Menler-Fellowship-Projects.pdf): one per assignment it
// builds on, each with its own brief and solution book.
const PROJECTS = [
  {
    code: 'P1', name: 'Receipts', tagline: 'a 60-second documentary where every claim has a source',
    week: 2, after: 'S04', effort: '~6–7 h', buildsOn: 'Weekly Assignment 2',
    build: 'Research a real topic and make a 60-second documentary with AI visuals, voiceover and captions: a 4-step prompt chain, a claim ledger with a source for every fact, and a reusable Skill. The reviewer checks 3 claims live, then gives you a new topic.',
    outcome: 'Makes AI content that can be trusted: every claim sourced, failures diagnosed, and the method reusable on a new topic.',
    topics: 'Prompt chaining, failure diagnosis, research and RAG basics, Claude Skills, one creative medium, verification, AI disclosure.',
    deliverables: ['Video (55–65 sec)', 'Script', 'Claim ledger', '4-step prompt chain', 'SKILL.md file', 'Failure log', 'Skill test on 5 topics'],
    rubricClass: 'D', requiredDriveTypes: ['video', 'doc'], slug: 'P1-Receipts',
  },
  {
    code: 'P2', name: 'The Monday Morning Test', tagline: 'a Claude chief of staff graded on a mystery week',
    week: 3, after: 'S06', effort: '~7 h', buildsOn: 'Weekly Assignment 3',
    build: 'A Claude chief-of-staff system for a fictional founder: 3 Projects, 3 Skills, a Notion tracker, a Monday Schedule, a plugin, a Friday Routine and Office outputs. Practise on one data pack, then get graded on a hidden pack with 10 planted traps.',
    outcome: 'Builds an AI workflow that holds up on data it has never seen: 7 of 10 traps caught and nothing sent without a human.',
    topics: 'Projects and system prompts, Skills, Connectors and Plugins, scheduled tasks, Claude in Office, evals on held-out data.',
    deliverables: ['1-page playbook (PDF)', '3 system prompts', '3 SKILL.md files', 'Practice scorecard, before and after', 'Word brief and Excel file', 'Screenshots of the connector and 3 scheduled runs'],
    rubricClass: 'C', requiredDriveTypes: ['doc', 'image'], slug: 'P2-Monday-Morning-Test',
  },
  {
    code: 'P3', name: 'Opportunity Radar', tagline: 'an agent that watches the world and talks to you',
    week: 5, after: 'S10', effort: '~8 h + 7 days running', buildsOn: 'Weekly Assignments 4 and 5',
    build: 'An n8n agent that scans public listings (hackathons, scholarships, internships) each morning, scores them with Gemini against your profile, logs to Notion or Airtable and sends a Telegram voice note. Reply by voice for a drafted note; nothing is sent without approval.',
    outcome: 'Runs a voice-enabled automation unattended: top-5 picks match your own in 3 of 5, and prompt injection is ignored.',
    topics: 'Automation patterns, n8n, AI inside n8n, agent harness, evals and agent security, voice agents.',
    deliverables: ['Workflow export (no keys)', 'Profile card', '20-listing test set and overlap result', '10-case eval table', '7-day log', '1-page runbook', 'Screenshot of a voice note and a draft'],
    rubricClass: 'C', requiredDriveTypes: ['doc', 'image'], slug: 'P3-Opportunity-Radar',
  },
  {
    code: 'P4', name: 'Ship to One', tagline: 'a tool for one real person',
    week: 6, after: 'S12', effort: '~12 h + day-7 check', buildsOn: 'Weekly Assignment 6',
    build: 'Interview one real person with a repeated problem, write a 1-page PRD they have read, prototype, build a live AI app with a fallback model and trust states, hand it over and check use after 7 days. A 2-min pitch and a 3-min live demo.',
    outcome: 'Ships a product someone actually uses: live URL, 12 of 15 evals, used on 3 of 7 days. An honest postmortem earns the same marks.',
    topics: 'Design to build, app builders and agentic IDEs, AI inside your app, shipping, Demo Day prep, portfolio.',
    deliverables: ['One-page PRD', 'Interview themes', 'Prototype link', 'Live app link', 'Handover guide', '15-case eval sheet', 'Cost per 1,000 uses', 'Day-7 note', '2-minute pitch (Gamma)', '300-word postmortem', 'Portfolio write-up (within 24 hours)'],
    rubricClass: 'E', requiredDriveTypes: ['doc'], slug: 'P4-Ship-to-One',
  },
];

// The Nov rows were "Project n · <curriculum name>" first: renamed in place.
const OLD_PROJECT_NAMES = ['My Claude OS', 'AI Media Kit, Real Brand, Real Assets', 'My Automated AI System', 'Ship It, The AI Generalist Capstone'];
const projectNo = (p) => Number(p.code.slice(1));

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

const WEEKLY = ITEMS.map((it) => ({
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
  brief: `${DIR}/Menler-Fellowship-${it.slug}-Assignment.pdf`,
  solution: `${DIR}/Menler-Fellowship-${it.slug}-Solution-Book.pdf`,
  starters: resourcesOf(it.code),
  effort: it.effort,
}));

const describeProject = (p) => [
  `**Project ${projectNo(p)} · ${p.name}** · ${p.tagline} · after ${p.after} · ${p.effort} · builds on ${p.buildsOn}`,
  '',
  `**Outcome:** ${p.outcome}`,
  '',
  '## What to build',
  '',
  p.build,
  '',
  '## Hand in',
  '',
  ...p.deliverables.map((d) => `- ${d}`),
  '',
  '## Topics this uses',
  '',
  p.topics,
  '',
  'Graded on the 100-point rubric plus three gates: it runs live, it holds no secrets, and every reported number was measured. Never upload real personal data, passwords, API keys or client data.',
].join('\n');

const PROJECT_ROWS = PROJECTS.map((p) => ({
  code: p.code,
  name: p.name,
  type: 'project',
  title: `Project ${projectNo(p)} · ${p.name}`,
  formerTitles: [`Project ${projectNo(p)} · ${OLD_PROJECT_NAMES[projectNo(p) - 1]}`, `Milestone Project ${projectNo(p)} · ${OLD_PROJECT_NAMES[projectNo(p) - 1]}`],
  description: describeProject(p),
  week: p.week,
  session: p.week,
  groupLabel: `Week ${p.week}`,
  rubricClass: p.rubricClass,
  deliverables: p.deliverables,
  taught: `Week ${p.week} (after ${p.after}): ${p.topics}`,
  requiredDriveTypes: p.requiredDriveTypes,
  allowHtml: false,
  brief: `${DIR}/Menler-Fellowship-${p.slug}-Project-Brief.pdf`,
  solution: `${DIR}/Menler-Fellowship-${p.slug}-Solution-Book.pdf`,
  starters: resourcesOf(p.code),
  effort: p.effort,
}));

export const GENERALIST_V2_WORK = [...WEEKLY, ...PROJECT_ROWS];
