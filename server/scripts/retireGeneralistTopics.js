// Take the AI Generalist's outdated topic bullets off, or reword them, in
// curricula.js AND in the live "Key topics covered" lessons.
//
//   node scripts/retireGeneralistTopics.js                   # dry run
//   CONFIRM_DB=<db> node scripts/retireGeneralistTopics.js --apply
//
// The revised syllabus replaces VAPI with ElevenLabs + Sarvam, drops Cursor
// and Bolt.new for Antigravity, and renames Claude Routines to Scheduled
// Tasks. Only the bullets below change; every other line of a lesson body, its
// title and its id are left alone, so admin edits and progress survive.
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
]);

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
if (APPLY && srcChanged) fs.writeFileSync(file, src);
console.log(`curricula.js: ${srcChanged} bullet(s) ${APPLY ? 'changed' : 'to change'}\n`);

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
if (APPLY && n) { program.markModified('modules'); await program.save(); }
console.log(`\n${mongoose.connection.name}: ${n} bullet(s) ${APPLY ? 'changed' : 'to change'}`);
await mongoose.disconnect();
