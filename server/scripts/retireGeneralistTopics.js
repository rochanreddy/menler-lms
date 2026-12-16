// Take the AI Generalist's outdated topic bullets off, or reword them, in
// curricula.js AND in the live "Key topics covered" lessons.
//
//   node scripts/retireGeneralistTopics.js                   # dry run
//   CONFIRM_DB=<db> node scripts/retireGeneralistTopics.js --apply
//
// The revised syllabus replaces VAPI with ElevenLabs + Sarvam, drops Cursor
// and Bolt.new for Antigravity, and renames Claude Routines to Scheduled
// Tasks. Only the bullets below change, and the PHRASES below in the week and
// session pages around them; every other line, every title and every id is left
// alone, so admin edits and progress survive. Assignment and project briefs are
// not touched: they are what a batch is graded against.
// Idempotent: a second run finds nothing.
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { connectDb } from '../db.js';
import { assertSeedTarget } from './seedGuard.js';
import { Program } from '../models/Program.js';
import { PROGRAMME_TITLES, titleQuery } from '../utils/programmes.js';

const APPLY = process.argv.includes('--apply');
const LESSON = 'Key topics covered';

// old bullet → new bullet, or null to remove it.
const CHANGES = new Map([
  ['Tool landscape overview: NotebookLM, Perplexity, HuggingFace, Runway, ElevenLabs, Cursor, where each fits',
    'Tool landscape overview: NotebookLM, Perplexity, HuggingFace, Runway, ElevenLabs, Claude Code, where each fits'],
  ['Claude Routines: designing multi-step prompt sequences that execute automatically as a chain', null],
  ['PROMPT DESIGN FOR AUTOMATION, writing prompts optimised for Routines, Schedules, N8N, consistent JSON output, no ambiguity',
    'PROMPT DESIGN FOR AUTOMATION, writing prompts optimised for Scheduled Tasks, N8N, consistent JSON output, no ambiguity'],
  ['VAPI: the leading voice agent infrastructure platform, phone numbers, webhooks, Claude integration, call analytics', null],
  ['CLAUDE ROUTINES, designing multi-step prompt chains that execute as a single automated sequence',
    'CLAUDE SCHEDULED TASKS, designing multi-step prompt chains that execute as a single automated sequence'],
  ['Building your first Routine: research → summarise → format → store → notify, 5 steps, no code, live',
    'Building your first Scheduled Task: research → summarise → format → store → notify, 5 steps, no code, live'],
  ['MCPs as agent tools: giving Claude real-time access to Notion, Slack, Gmail, Calendar inside a Routine',
    'MCPs as agent tools: giving Claude real-time access to Notion, Slack, Gmail, Calendar inside a Scheduled Task'],
  ['Claude Routines + N8N working together: some steps in Claude native, complex branching in N8N, hybrid architecture',
    'Claude Scheduled Tasks + N8N working together: some steps in Claude native, complex branching in N8N, hybrid architecture'],
  ['Voice-to-automation integration: VAPI call ends → transcript → Claude API analysis → N8N routing → Notion + Slack',
    'Voice-to-automation integration: voice agent call ends → transcript → Claude API analysis → N8N routing → Notion + Slack'],
  ['Cursor IDE: tab-complete, Cmd-K inline edit, chat sidebar, composer mode, the four interaction patterns and when to use each', null],
  ['Bolt.new: instant web app scaffolding from a single prompt, when to start here vs Claude Code', null],
  ['Show Claude working live: MCP tool calls, Routines running, API reasoning visible, the AI is not hidden, it is the point',
    'Show Claude working live: MCP tool calls, Scheduled Tasks running, API reasoning visible, the AI is not hidden, it is the point'],
]);

// The same retirements inside a week's or a session's own page (objective,
// Claude features, Build, Tool stack). Each phrase occurs once in curricula.js.
const PHRASES = [
  // Week 2
  ['Projects, Skills, Connectors, Schedules, Plugins, Routines, Notion integration', 'Projects, Skills, Connectors, Scheduled Tasks, Plugins, Notion integration'],
  ['one Schedule running, one Plugin installed, one PowerPoint deck generated, one Routine designed', 'one Scheduled Task running, one Plugin installed, one PowerPoint deck generated, one multi-step Scheduled Task designed'],
  ['Claude (Schedules, Plugins, Routines, Connectors)', 'Claude (Scheduled Tasks, Plugins, Connectors)'],
  // Week 3
  ['Routines (chained prompt sequences) · Schedules (automated workflows)', 'Scheduled Tasks (chained prompt sequences, automated workflows)'],
  ['Routines chain multiple framework outputs', 'Scheduled Tasks chain multiple framework outputs'],
  ['Claude (Projects, Skills, Connectors, Routines) · Notion · Perplexity', 'Claude (Projects, Skills, Connectors, Scheduled Tasks) · Notion · Perplexity'],
  // Week 4
  ['voice agents, Claude Routines, agentic loops', 'voice agents, Claude Scheduled Tasks, agentic loops'],
  ['Routines (multi-step automated sequences) · Schedules (time-triggered automation)', 'Scheduled Tasks (multi-step, time-triggered automation)'],
  ['ElevenLabs voice, deployed via VAPI with a real phone number or web widget. Make a live call to your own agent in session.', 'ElevenLabs + Sarvam voice, tested in the browser. Talk to your own agent live in session.'],
  ['Claude (Projects, Routines, Skills, MCPs, APIs) · ElevenLabs ·', 'Claude (Projects, Scheduled Tasks, Skills, MCPs, APIs) · ElevenLabs · Sarvam ·'],
  ['AssemblyAI · VAPI · Bland AI', 'AssemblyAI · Bland AI'],
  ['Building a live Claude Routine that chains', 'Building a live Claude Scheduled Task that chains'],
  ['A fully autonomous Claude Routine: triggered on Schedule, performs', 'A fully autonomous Claude Scheduled Task: runs on its own schedule, performs'],
  ['Claude (Projects, Routines, Schedules, MCPs, Connectors, API)', 'Claude (Projects, Scheduled Tasks, MCPs, Connectors, API)'],
  ['VAPI (voice trigger integration)', 'ElevenLabs + Sarvam (voice trigger integration)'],
  // Week 5
  ['inside Claude Code and Cursor', 'inside Claude Code and Antigravity'],
  ['Cursor · Lovable · Bolt.new · Replit', 'Antigravity · Lovable · Replit'],
  ['Hugging Face Spaces · Cursor · GitHub', 'Hugging Face Spaces · Antigravity · GitHub'],
  // Week 6
  ['Routines + Schedules (autonomous product behaviour)', 'Scheduled Tasks (autonomous product behaviour)'],
  ['Routines for automated product features', 'Scheduled Tasks for automated product features'],
  ['live MCP connections, Routines, and API reasoning', 'live MCP connections, Scheduled Tasks, and API reasoning'],
];

// ── curricula.js ─────────────────────────────────────────────────────────────
const file = path.join(path.dirname(fileURLToPath(import.meta.url)), 'curricula.js');
let src = fs.readFileSync(file, 'utf8');
let srcChanged = 0;
for (const [from, to] of CHANGES) {
  const eol = src.includes('\r\n') ? '\r\n' : '\n';
  const line = `          '${from}',${eol}`;
  if (!src.includes(line)) continue;
  src = src.replace(line, to === null ? '' : `          '${to}',${eol}`);
  srcChanged++;
}
for (const [from, to] of PHRASES) {
  const hits = src.split(from).length - 1;
  if (!hits) continue;
  if (hits > 1) throw new Error(`"${from}" occurs ${hits} times in curricula.js; make it unique.`);
  src = src.replace(from, to);
  srcChanged++;
}
if (APPLY && srcChanged) fs.writeFileSync(file, src);
console.log(`curricula.js: ${srcChanged} line(s) ${APPLY ? 'changed' : 'to change'}\n`);

// ── live tree ────────────────────────────────────────────────────────────────
await connectDb();
if (APPLY) assertSeedTarget('retireGeneralistTopics.js', 'It removes or rewords AI Generalist topic bullets.');
const program = await Program.findOne(titleQuery(PROGRAMME_TITLES.generalist));
if (!program) throw new Error('No AI Generalist programme on this database.');

let n = 0;
for (const m of program.modules) for (const c of m.chapters) for (const t of c.topics) {
  if (t.title !== LESSON) continue;
  const out = [];
  let touched = false;
  for (const raw of String(t.body || '').split('\n')) {
    const key = raw.trim().replace(/^•\s*/, '');
    if (!CHANGES.has(key)) { out.push(raw); continue; }
    const to = CHANGES.get(key);
    console.log(`${c.title}\n  - ${key}${to ? `\n  + ${to}` : ''}`);
    if (to !== null) out.push(`• ${to}`);
    touched = true; n++;
  }
  if (touched) t.body = out.join('\n');
}
// The pages: a week's own, and its S1/S2 sessions'. Never a work chapter's.
const pages = program.modules.flatMap((m) => [m, ...m.chapters.filter((c) => /^S\d+ ·/.test(c.title))]);
for (const page of pages) for (const [from, to] of PHRASES) {
  if (!String(page.description || '').includes(from)) continue;
  console.log(`${page.title}\n  - ${from}\n  + ${to}`);
  page.description = page.description.replace(from, to);
  n++;
}
if (APPLY && n) { program.markModified('modules'); await program.save(); }
console.log(`\n${mongoose.connection.name}: ${n} line(s) ${APPLY ? 'changed' : 'to change'}`);
await mongoose.disconnect();
