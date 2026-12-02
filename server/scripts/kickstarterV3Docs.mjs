// Makes the AI Kickstarter v3 documents: for each of the eight assignments a
// one-page Brief and a Solution Book, for each of the four projects an
// Instructions and a Solution — in the two visual languages the original
// Kickstarter PDFs use — plus the starter files the briefs promise.
//
//   node scripts/kickstarterV3Docs.mjs            # writes everything
//   node scripts/kickstarterV3Docs.mjs --html     # HTML only (for a look in a browser)
//
// Output: server/assets/curriculum-pdfs/kickstarter-v3/. The facts on every page
// (steps, deliverables, notes) come from utils/kickstarterV3.js, the same rows
// the LMS gets, so a document and its Assignments tab card cannot disagree.
//
// Prints with a local Edge or Chrome (--headless, print-to-pdf). Fonts come from
// Google Fonts, so it needs the network. Each page is a fixed A4 block; the
// script counts the pages of every PDF and fails if one overflowed onto an
// extra page, because a clipped or spilled page is the bug nobody notices.
import { existsSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { KICKSTARTER_V3_WORK, V3_DIR, V3_SESSIONS, V3_STARTERS } from '../utils/kickstarterV3.js';
import { ASSIGNMENTS, TOOLS } from './kickstarterV3/assignments.mjs';
import { PROJECTS } from './kickstarterV3/projects.mjs';
import * as S from './kickstarterV3/starters.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, '../assets/curriculum-pdfs', V3_DIR);
const HTML_DIR = resolve(HERE, '../.tmp/kickstarter-v3-html');
const HTML_ONLY = process.argv.includes('--html');

const pad = (n) => String(n).padStart(2, '0');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// ── Starter files ───────────────────────────────────────────────────────────
mkdirSync(OUT, { recursive: true });
mkdirSync(HTML_DIR, { recursive: true });
const rows = S.buildDataset();
const facts = S.datasetFacts(rows);
const starters = {
  [V3_STARTERS.skill.file]: S.SKILL_TEMPLATE,
  [V3_STARTERS.evalLog.file]: S.EVAL_LOG,
  [V3_STARTERS.sources.file]: S.SOURCE_REGISTER,
  [V3_STARTERS.dataset.file]: S.datasetCsv(rows),
  [V3_STARTERS.inbox.file]: S.INBOX,
  [V3_STARTERS.consent.file]: S.CONSENT,
};
for (const [f, body] of Object.entries(starters)) writeFileSync(join(OUT, f), body);
console.log(`starter files: ${Object.keys(starters).length} · dataset facts:`, facts);

const fill = (s) => String(s).replace(/\{\{(\w+)\}\}/g, (_, k) => facts[k] ?? `{{${k}}}`);

// ── Shared bits ─────────────────────────────────────────────────────────────
const FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
  + '<link href="https://fonts.googleapis.com/css2?family=Anton&family=Archivo:wght@400;500;600;700;800&family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600;9..40,700;9..40,900&family=DM+Serif+Display:ital@0;1&family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@500;700&display=block" rel="stylesheet">';

const wordmark = (cls = '') => `<span class="wm ${cls}"><span class="wm-r">menle</span>r<span class="wm-dot"></span></span>`;

const BASE_CSS = `
@page { size: A4; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.page { width: 210mm; height: 296.6mm; overflow: hidden; position: relative; break-after: page; display: flex; flex-direction: column; }
.page:last-child { break-after: auto; }
.wm { font-family: 'DM Sans', sans-serif; font-weight: 900; letter-spacing: -0.02em; position: relative; display: inline-block; line-height: 1; align-self: flex-start; width: max-content; }
.wm-r { border-bottom: 0.11em solid #534AB7; padding-bottom: 0.02em; }
.wm-dot { position: absolute; width: 0.17em; height: 0.17em; border-radius: 50%; background: #1D9E75; right: -0.2em; top: 0.1em; }
b { font-weight: 700; }
`;

// ── Assignment documents (light, orange + navy, Anton headings) ─────────────
const A_CSS = BASE_CSS + `
:root { --ink:#131B33; --navy:#14254F; --org:#E8601C; --blue:#2754D6; --mut:#5B6478; --line:#D9DEEA; --bg:#F3F4F9; --teal:#14907F; }
body { font-family: 'Archivo', sans-serif; color: var(--ink); font-size: 9.4pt; line-height: 1.42; }
.page { background: var(--bg); padding: 13mm 15mm 10mm; }
.top { display:flex; justify-content:space-between; align-items:flex-start; border-bottom: 1.5px solid var(--blue); padding-bottom: 3mm; margin-bottom: 4mm; }
.top .wm { font-size: 15pt; color: #26215C; }
.top .meta { text-align:right; font-size: 7.4pt; letter-spacing: .14em; font-weight: 700; color: var(--mut); line-height: 1.7; text-transform: uppercase; }
.top .meta .o { color: var(--org); }
.pill { background: var(--org); color:#fff; border-radius: 99px; font-size: 7.6pt; letter-spacing: .16em; font-weight: 800; padding: 1.6mm 5mm; text-transform: uppercase; }
h1.big { font-family:'Anton', sans-serif; font-weight:400; font-size: 33pt; line-height: .98; margin: 2.5mm 0 1.5mm; color: var(--navy); text-transform: uppercase; letter-spacing: .005em; }
h1.big .o { color: var(--org); }
.lede { color: var(--mut); font-size: 10pt; margin: 0 0 3mm; }
.task { background: #E4E9F7; border-left: 4px solid var(--blue); border-radius: 0 3mm 3mm 0; padding: 3mm 5mm; margin-bottom: 4mm; }
.task .k { font-size: 7.2pt; letter-spacing: .16em; font-weight: 800; color: var(--blue); margin-bottom: 1mm; }
.task p { margin: 0; font-size: 9.9pt; line-height: 1.45; }
.two { display:grid; grid-template-columns: 1fr 1fr; gap: 7mm; }
h2.sec { font-family:'Anton', sans-serif; font-weight: 400; font-size: 14pt; color: var(--navy); margin: 0 0 2.2mm; text-transform: uppercase; display:flex; align-items:center; gap: 3mm; }
h2.sec::before { content:''; width: 7mm; height: 2.2px; background: var(--org); display:inline-block; }
ol.steps { list-style:none; margin:0; padding:0; counter-reset: s; }
ol.steps li { counter-increment: s; position: relative; padding: 0 0 1.5mm 8mm; margin-bottom: 1.5mm; border-bottom: 1px solid var(--line); }
ol.steps li::before { content: counter(s); position:absolute; left:0; top: .1mm; width: 5.2mm; height: 5.2mm; border-radius: 50%; background: var(--blue); color:#fff; font-size: 7.4pt; font-weight: 800; display:flex; align-items:center; justify-content:center; }
ul.hints { list-style:none; margin:0; padding:0; }
ul.hints li { padding: 0 0 1.4mm 5mm; margin-bottom: 1.4mm; border-bottom: 1px dashed var(--line); position:relative; }
ul.hints li::before { content:'→'; color: var(--org); position:absolute; left:0; }
table.start { width:100%; border-collapse: collapse; margin: 0 0 4mm; }
table.start th { text-align:left; font-size: 7pt; letter-spacing:.1em; color: var(--blue); font-weight: 800; text-transform: uppercase; border-bottom: 1.5px solid var(--blue); padding: 1.6mm 1.6mm; }
table.start td { border-bottom: 1px solid var(--line); padding: 1.6mm 1.6mm; color: #9AA1B2; font-style: italic; font-size: 8.2pt; height: 7mm; }
table.start td.n { color: var(--org); font-weight: 800; font-style: normal; font-size: 11pt; width: 7mm; }
.submit { background: #FBE3D3; border-radius: 3mm; padding: 3.5mm 5mm; }
.submit .k, .done .k { font-size: 7.2pt; letter-spacing: .16em; font-weight: 800; color: var(--org); margin-bottom: 1.2mm; }
.done .k { color: var(--teal); }
.check { display:flex; gap: 2.5mm; margin-bottom: 1.6mm; align-items:flex-start; }
.check i { flex: 0 0 4mm; height: 4mm; border: 1.4px solid var(--teal); border-radius: 1mm; margin-top: .4mm; }
.note { margin-top: 2.5mm; font-size: 8pt; color: var(--mut); border-top: 1px solid var(--line); padding-top: 2mm; }
.foot { margin-top: auto; border-top: 1px solid var(--line); padding-top: 2.5mm; display:flex; justify-content:space-between; font-size: 7.2pt; letter-spacing: .12em; font-weight: 800; color: var(--mut); text-transform: uppercase; }
.foot .o { color: var(--org); }
.foot .pg { color: var(--org); font-family: 'JetBrains Mono', monospace; }
/* solution book */
.cover h1.big { font-size: 56pt; margin-top: 6mm; }
.serif { font-family: 'Instrument Serif', serif; font-style: italic; color: var(--blue); font-size: 21pt; margin: 2mm 0 5mm; }
.intro { font-size: 11pt; max-width: 150mm; margin-bottom: 7mm; }
.chips .k { font-size: 7.2pt; letter-spacing: .16em; font-weight: 800; color: var(--mut); margin-bottom: 2mm; }
.chip { display:inline-block; background:#E4E9F7; border: 1px solid #C9D3F0; border-radius: 99px; padding: 2mm 5mm; font-family:'DM Sans'; font-weight: 700; font-size: 9pt; margin: 0 2mm 2mm 0; }
h2.title { font-family:'Anton', sans-serif; font-weight: 400; font-size: 27pt; line-height: 1; margin: 0 0 1.5mm; color: var(--navy); text-transform: uppercase; }
h2.title .o { color: var(--org); }
.sub { color: var(--mut); margin: 0 0 5mm; font-size: 10pt; }
.five { background:#fff; border:1px solid var(--line); border-left: 4px solid var(--blue); border-radius: 0 3mm 3mm 0; padding: 4.5mm 5mm; display:grid; grid-template-columns: 34mm 1fr; gap: 4mm; margin-bottom: 3.5mm; align-items:center; }
.five.how { border-left-color: var(--org); }
.five .w { font-family:'Anton'; font-size: 18pt; color: var(--blue); }
.five.how .w { color: var(--org); }
.card { background:#fff; border:1px solid var(--line); border-radius: 3mm; padding: 4.5mm 5mm; margin-bottom: 4mm; }
.card .hd { display:flex; justify-content:space-between; align-items:center; margin-bottom: 1.5mm; }
.card .nm { font-family:'DM Sans'; font-weight: 700; font-size: 13pt; }
.badge { background: var(--blue); color:#fff; border-radius: 99px; padding: 1.2mm 3.5mm; font-size: 7.2pt; font-weight: 700; font-family:'DM Sans'; }
.card .ds { margin: 0 0 2.5mm; }
.card ol { margin:0 0 2.5mm; padding-left: 0; list-style: none; counter-reset: c; }
.card ol li { counter-increment: c; position: relative; padding-left: 7mm; margin-bottom: 1.6mm; }
.card ol li::before { content: counter(c); position:absolute; left:0; top:0; width:4.6mm; height:4.6mm; border-radius:50%; background: var(--blue); color:#fff; font-size: 6.8pt; font-weight: 800; display:flex; align-items:center; justify-content:center; }
.like { background:#DDF0EC; color: var(--teal); border-radius: 2mm; padding: 2.4mm 3.5mm; font-size: 8.6pt; }
.like b { color: #0E6E61; }
.build { list-style:none; margin:0; padding:0; counter-reset: b; }
.build li { counter-increment: b; display:grid; grid-template-columns: 10mm 1fr; gap: 3mm; padding: 3mm 0; border-bottom: 1px solid var(--line); }
.build li::before { content: counter(b); width: 8mm; height: 8mm; border-radius: 50%; background: var(--org); color: #fff; font-weight: 800; display:flex; align-items:center; justify-content:center; font-size: 10pt; }
.build .h { font-family: 'DM Sans'; font-weight: 700; font-size: 11pt; margin-bottom: .6mm; }
.star4 { display:grid; grid-template-columns: 1fr 1fr; gap: 3mm; margin-bottom: 4mm; }
.star4 div { background:#fff; border:1px solid var(--line); border-radius: 2.5mm; padding: 2.5mm 4mm; display:flex; gap: 3mm; align-items:center; }
.star4 .L { font-family:'Anton'; font-size: 18pt; color: var(--org); width: 6mm; }
.star4 .t { font-weight: 700; font-family:'DM Sans'; }
.star4 .d { font-size: 8.2pt; color: var(--mut); }
.pcard { background:#fff; border:1px solid var(--line); border-left: 4px solid var(--blue); border-radius: 0 3mm 3mm 0; padding: 3.5mm 5mm; margin-bottom: 3.5mm; }
.pcard .h { font-family:'DM Sans'; font-weight:700; font-size: 10.6pt; margin-bottom: 1.5mm; }
.pcard .r { display:grid; grid-template-columns: 6mm 1fr; margin-bottom: 1mm; }
.pcard .r span:first-child { color: var(--org); font-weight: 800; }
table.worked { width:100%; border-collapse: collapse; margin-bottom: 4mm; background:#fff; }
table.worked th { text-align:left; font-size: 7pt; letter-spacing:.08em; color: var(--blue); font-weight: 800; text-transform: uppercase; border-bottom: 1.5px solid var(--blue); padding: 2mm 2mm; }
table.worked td { border-bottom: 1px solid var(--line); padding: 2.2mm 2mm; vertical-align: top; font-size: 8.8pt; }
.band { background: #E4E9F7; border-radius: 3mm; padding: 3.5mm 5mm; margin-bottom: 3.5mm; }
.band .k { font-size: 7.2pt; letter-spacing: .16em; font-weight: 800; color: var(--blue); margin-bottom: 1mm; }
.warn { background:#fff; border:1px solid var(--line); border-top: 3px solid var(--org); border-radius: 0 0 3mm 3mm; padding: 3.5mm 5mm; margin-bottom: 3mm; }
.warn .h { font-family:'DM Sans'; font-weight:700; margin-bottom: .8mm; }
.free { background:#FBF0D3; border-left: 4px solid #E0A21B; border-radius: 0 3mm 3mm 0; padding: 3mm 5mm; margin: 2mm 0 4mm; font-size: 8.8pt; }
.closing { background: #14254F; color: #fff; border-radius: 3mm; padding: 6mm 7mm; margin-top: 5mm; }
.closing p { font-family: 'Instrument Serif'; font-style: italic; font-size: 17pt; margin: 0 0 3mm; }
.closing .wm { color: #F1EFE8; font-size: 15pt; }
`;

const aTop = (it, right) => `<div class="top">${wordmark()}<div class="meta"><span class="o">AI Kickstarter v3</span> · Session ${it.session}<br>${esc(V3_SESSIONS[it.session])}<br>${right}</div></div>`;
const aFoot = (left, pg) => `<div class="foot"><span>Menler AI Kickstarter · <span class="o">${left}</span></span><span class="pg">${pg}</span></div>`;

function assignmentBrief(it, c) {
  const table = c.table;
  // A "#" column is numbered 1-3 and the hint fills the columns after it;
  // any other table takes the hint from its first column on, in row one only.
  const numbered = table.cols[0] === '#';
  const cell = (row, col) => {
    if (numbered) return col === 0 ? String(row + 1) : row === 0 ? (table.hint[col - 1] || '') : '';
    return row === 0 ? (table.hint[col] || '') : '';
  };
  const bodyRows = [0, 1, 2].map((r) => `<tr>${table.cols.map((_, j) => `<td class="${j === 0 && numbered ? 'n' : ''}">${esc(cell(r, j))}</td>`).join('')}</tr>`).join('');
  return `<section class="page">
  ${aTop(it, `Assignment ${it.code} · ${esc(it.effort)}`)}
  <div><span class="pill">Assignment ${it.code} · Session ${it.session}</span></div>
  <h1 class="big">${c.titleA} <span class="o">${c.titleB}</span></h1>
  <p class="lede">${c.lede}</p>
  <div class="task"><div class="k">THE TASK</div><p>${c.task}</p></div>
  <div class="two">
    <div><h2 class="sec">How to do it</h2><ol class="steps">${c.howTo.map((s) => `<li>${s}</li>`).join('')}</ol></div>
    <div><h2 class="sec">Hints</h2><ul class="hints">${c.hints.map((s) => `<li>${s}</li>`).join('')}</ul></div>
  </div>
  <h2 class="sec" style="margin-top:2mm">Start here — fill this in</h2>
  <table class="start"><tr>${table.cols.map((h) => `<th>${h}</th>`).join('')}</tr>${bodyRows}</table>
  <div class="two">
    <div class="submit"><div class="k">WHAT TO SUBMIT</div>${c.submit}</div>
    <div class="done"><div class="k">YOU’RE DONE WHEN</div>${c.done.map((d) => `<div class="check"><i></i><span>${d}</span></div>`).join('')}</div>
  </div>
  <div class="note"><b>Free-plan note.</b> ${esc(it.note)} Runs entirely on Claude Free. The step-by-step build is in the Solution Book.</div>
  ${aFoot('Do your own work — there is no answer key to copy', 'MENLER.IN')}
</section>`;
}

function assignmentSolution(it, c) {
  const s = c.solution;
  const P = [];
  let n = 0;
  const pg = () => pad(++n);
  const head = (label) => `<div class="top">${wordmark()}<div class="meta">Solution book · ${label}<br><span class="o">${it.code} · ${esc(it.name)}</span></div></div>`;
  // 1 · cover
  P.push(`<section class="page cover">
  ${aTop(it, `Assignment ${it.code} · Solution book`)}
  <div><span class="pill">The solution book</span></div>
  <h1 class="big">${c.titleA}<br><span class="o">${c.titleB}</span></h1>
  <div class="serif">Build it with me — step by step.</div>
  <p class="intro">A build-along guide for a beginner — we go slowly, explain every button, and finish the assignment together. Everything here works on <b>Claude Free</b>.</p>
  <div class="chips"><div class="k">YOU’LL USE THESE</div>${s.chips.map((x) => `<span class="chip">${x}</span>`).join('')}</div>
  <div class="band" style="margin-top:8mm"><div class="k">THE OUTCOME</div>${esc(it.outcome)}</div>
  ${aFoot('Solution book', pg())}
</section>`);
  // 2 · five lines
  const five = ['what', 'why', 'where', 'when', 'how'];
  P.push(`<section class="page">${head('The assignment')}
  <h2 class="title">What, why, where,<br>when &amp; <span class="o">how</span></h2>
  <p class="sub">Before we build, here’s the whole assignment in five plain-English lines.</p>
  ${five.map((k) => `<div class="five ${k === 'how' ? 'how' : ''}"><div class="w">${k.toUpperCase()}</div><div>${s.five[k]}</div></div>`).join('')}
  <div class="free"><b>Free-plan note —</b> ${esc(it.note)}</div>
  ${aFoot('The assignment, in five lines', pg())}
</section>`);
  // 3 · toolbox
  P.push(`<section class="page">${head('Your toolbox')}
  <h2 class="title">Your <span class="o">toolbox</span></h2>
  <p class="sub">The ${s.tools.length} things you’ll use for this one — where they live and how to switch them on.</p>
  ${s.tools.map((k) => TOOLS[k]).map((t) => `<div class="card"><div class="hd"><span class="nm">${t.icon} ${t.name}</span><span class="badge">${t.where}</span></div><p class="ds">${t.what}</p><ol>${t.steps.map((x) => `<li>${x}</li>`).join('')}</ol><div class="like"><b>Like this —</b> ${t.like}</div></div>`).join('')}
  ${aFoot('Your toolbox', pg())}
</section>`);
  // 4 · build
  P.push(`<section class="page">${head('Build it')}
  <h2 class="title">Build it, <span class="o">step by step</span></h2>
  <p class="sub">Follow these in order. Each step says exactly what to do and why it matters.</p>
  <ol class="build">${s.build.map(([h, b]) => `<li><div><div class="h">${h}</div><div>${fill(b)}</div></div></li>`).join('')}</ol>
  ${aFoot('Build it, step by step', pg())}
</section>`);
  // 5 · STAR
  P.push(`<section class="page">${head('Better prompts')}
  <h2 class="title">Write prompts the <span class="o">STAR</span> way</h2>
  <p class="sub">Four short lines — Situation, Task, Action, Result. Copy these, then change the parts in [brackets] to your own.</p>
  <div class="star4">${[['S', 'Situation', 'What’s going on.'], ['T', 'Task', 'The one job.'], ['A', 'Action', 'How — the rules.'], ['R', 'Result', 'The shape of the answer.']].map(([L, t, d]) => `<div><span class="L">${L}</span><span><span class="t">${t}</span><br><span class="d">${d}</span></span></div>`).join('')}</div>
  ${s.prompts.map((p) => `<div class="pcard"><div class="h">${p.label}</div>${['s', 't', 'a', 'r'].map((k) => `<div class="r"><span>${k.toUpperCase()}</span><span>${esc(p[k])}</span></div>`).join('')}</div>`).join('')}
  ${aFoot('Situation · Task · Action · Result', pg())}
</section>`);
  // 6 · worked example
  const w = s.worked;
  P.push(`<section class="page">${head('Worked example')}
  <h2 class="title">A worked <span class="o">example</span></h2>
  <p class="sub">${esc(fill(w.title))}. Yours will be different — this shows what “finished” looks like.</p>
  <table class="worked"><tr>${w.cols.map((h) => `<th>${h}</th>`).join('')}</tr>${w.rows.map((r) => `<tr>${r.map((x) => `<td>${fill(x)}</td>`).join('')}</tr>`).join('')}</table>
  <div class="band"><div class="k">WHAT HAPPENED NEXT</div>${fill(w.after)}</div>
  <div class="band" style="background:#FBE3D3"><div class="k" style="color:var(--org)">AND THE FINISHING PIECE</div>${fill(w.policy)}</div>
  ${aFoot('One way it can look', pg())}
</section>`);
  // 7 · mistakes + do it
  P.push(`<section class="page">${head('Your turn')}
  <h2 class="title">Watch <span class="o">out</span></h2>
  <p class="sub">The four mistakes that cost the most marks on this one.</p>
  <div class="two">${s.mistakes.map(([h, b]) => `<div class="warn"><div class="h">${h}</div>${b}</div>`).join('')}</div>
  <h2 class="title" style="margin-top:4mm">Now <span class="o">do it</span></h2>
  <div class="two"><ol class="steps">${s.doIt.map((x) => `<li>${x}</li>`).join('')}</ol>
  <div class="card"><div class="k" style="font-size:7.2pt;letter-spacing:.16em;font-weight:800;color:var(--teal);margin-bottom:2mm">HAND IN</div>${it.deliverables.map((d) => `<div class="check"><i></i><span>${esc(d)}</span></div>`).join('')}<div style="font-size:8.4pt;color:var(--mut)">Submit as ${esc(it.submitAs)}.</div></div></div>
  <div class="closing"><p>That’s it — real, checked work you can show someone.</p>${wordmark()}</div>
  ${aFoot('menler.in', pg())}
</section>`);
  return P.join('\n');
}

// ── Project documents (dark cover, purple, DM Sans) ─────────────────────────
const P_CSS = BASE_CSS + `
:root { --ink:#1E1B3A; --pur:#5048B5; --pur2:#7C74E0; --mut:#6A6788; --line:#E3E1F2; --soft:#F3F2FC; --green:#1D9E75; --amber:#C27C12; }
body { font-family: 'DM Sans', sans-serif; color: var(--ink); font-size: 10pt; line-height: 1.5; }
.page { background:#fff; padding: 13mm 16mm 10mm; }
.cover { background: #1E1A40; color: #fff; padding: 22mm 18mm 18mm; }
.cover .wm { font-size: 46pt; color: #F1EFE8; }
.cover .eyebrow { margin-top: 26mm; font-size: 8.6pt; letter-spacing: .3em; font-weight: 700; color: #AFA9EC; text-transform: uppercase; }
.cover .bar { margin-top: 12mm; background: var(--pur); border-radius: 99px; padding: 3mm 7mm; font-size: 8.6pt; letter-spacing: .22em; font-weight: 700; text-transform: uppercase; }
.cover h1 { font-size: 46pt; line-height: 1.05; margin: 9mm 0 6mm; font-weight: 700; letter-spacing: -0.01em; }
.cover .tag { font-size: 13pt; color: #DCD9F5; max-width: 160mm; }
.cover .m { margin-top: 5mm; font-weight: 700; color: #AFA9EC; font-size: 10.5pt; }
.cover .end { margin-top: auto; font-family: 'DM Serif Display', serif; font-style: italic; color: #AFA9EC; font-size: 12pt; }
.ptop { display:flex; justify-content:space-between; align-items:center; margin-bottom: 8mm; }
.ptop .wm { font-size: 15pt; color: #26215C; }
.ptop .meta { font-size: 7.6pt; letter-spacing: .2em; font-weight: 700; color: var(--mut); text-transform: uppercase; }
.num { display:flex; gap: 6mm; align-items:center; margin-bottom: 6mm; }
.num .sq { width: 20mm; height: 20mm; border-radius: 4mm; background: var(--pur); color:#fff; font-family:'DM Serif Display', serif; font-size: 22pt; display:flex; align-items:center; justify-content:center; }
.num h2 { margin: 0; font-size: 21pt; }
.num .s { color: var(--pur); font-weight: 700; font-size: 9.6pt; }
.k { font-size: 7.6pt; letter-spacing: .2em; font-weight: 700; color: var(--pur); text-transform: uppercase; margin: 5mm 0 2mm; }
.lead { font-size: 11pt; line-height: 1.6; margin: 0 0 3mm; }
.tick { display:flex; gap: 3mm; margin: 0 0 2.4mm; align-items:flex-start; }
.tick i { flex: 0 0 4.6mm; height: 4.6mm; border-radius: 50%; background: var(--green); position: relative; margin-top: .5mm; }
.tick i::after { content:''; position:absolute; left: 1.55mm; top: .9mm; width: 1.2mm; height: 2.2mm; border: solid #fff; border-width: 0 .45mm .45mm 0; transform: rotate(45deg); }
.boxes { display:grid; grid-template-columns: 1fr 1fr; gap: 5mm; margin-top: 5mm; }
.box { border: 1px solid var(--line); border-radius: 3.5mm; padding: 4.5mm 5mm; }
.box.soft { background: var(--soft); border-color: var(--soft); }
.box .k { margin-top: 0; color: var(--mut); }
h2.ph { font-size: 22pt; margin: 0 0 2mm; letter-spacing: -0.01em; }
h2.ph em { font-family: 'DM Serif Display', serif; color: var(--pur); font-weight: 400; }
.steps { list-style: none; margin: 4mm 0 0; padding: 0; counter-reset: s; }
.steps li { counter-increment: s; display: grid; grid-template-columns: 11mm 1fr; padding: 3mm 0; border-bottom: 1px solid var(--line); align-items: start; }
.steps li::before { content: counter(s); width: 6.4mm; height: 6.4mm; border-radius: 50%; background: var(--pur); color: #fff; font-size: 8pt; font-weight: 700; display:flex; align-items:center; justify-content:center; }
.hint { background: #FBF1E3; border-left: 4px solid var(--amber); border-radius: 0 3mm 3mm 0; padding: 4mm 5mm; margin-top: 5mm; }
.hint .k { color: var(--amber); margin: 0 0 1mm; }
table.t { width:100%; border-collapse: collapse; margin: 2mm 0 4mm; }
table.t td, table.t th { border-bottom: 1px solid var(--line); padding: 2.6mm 2.5mm; vertical-align: top; text-align: left; font-size: 9.2pt; }
table.t th { font-size: 7.4pt; letter-spacing: .1em; text-transform: uppercase; color: var(--pur); border-bottom: 1.5px solid var(--pur); }
table.t td:first-child { font-weight: 700; color: var(--pur); width: 46mm; }
table.ref td:first-child { width: auto; }
.grp { font-weight: 700; font-size: 12pt; margin: 4mm 0 1mm; }
.lvl { border: 1px solid var(--line); border-left: 4px solid var(--pur); border-radius: 0 3.5mm 3.5mm 0; padding: 3.5mm 5mm; margin-bottom: 3.2mm; }
.lvl .p { display:inline-block; background: var(--pur); color:#fff; border-radius: 99px; padding: .8mm 3.5mm; font-size: 7.2pt; letter-spacing: .14em; font-weight: 700; margin-bottom: 2mm; text-transform: uppercase; }
.lvl .r { display: grid; grid-template-columns: 7mm 1fr; margin-bottom: 1mm; font-size: 9.2pt; }
.lvl .r span:first-child { width: 4.6mm; height: 4.6mm; border-radius: 1.2mm; color:#fff; font-size: 7pt; font-weight: 700; display:flex; align-items:center; justify-content:center; }
.cS { background:#7D7A93; } .cT { background: var(--pur); } .cA { background: var(--green); } .cR { background: var(--amber); }
.pfoot { margin-top: auto; border-top: 1px solid var(--line); padding-top: 2.6mm; display:flex; justify-content:space-between; font-size: 7.8pt; color: var(--mut); }
.pfoot em { font-family: 'DM Serif Display', serif; color: #8D88B5; }
.note { font-size: 8.6pt; color: var(--mut); margin-top: 3mm; }
`;

const pNum = (it) => it.code.slice(1);
const pTop = (it, kind) => `<div class="ptop">${wordmark()}<span class="meta">Project ${pNum(it)} · ${kind}</span></div>`;
const pFoot = (it, kind) => `<div class="pfoot"><span>menler.in · ${esc(it.name)}${kind ? ` — ${kind}` : ''}</span><em>Your turning point in the AI era.</em></div>`;
const pCover = (it, c, kind, end) => `<section class="page cover">${wordmark()}
  <div class="eyebrow">AI Kickstarter v3 · Project ${pNum(it)}</div>
  <div class="bar">${kind}</div>
  <h1>${esc(it.name)}</h1>
  <div class="tag">${c.tagline}</div>
  <div class="m">${esc(c.meta)} · ${esc(it.effort)}</div>
  <div class="end">${end}</div>
</section>`;

function projectInstructions(it, c) {
  return [pCover(it, c, 'Instructions', 'Your turning point in the AI era.'),
    `<section class="page">${pTop(it, 'Instructions')}
    <div class="num"><div class="sq">${pNum(it)}</div><div><h2>${esc(it.name)}</h2><div class="s">The brief — what you’re building and why</div></div></div>
    <div class="k">What you’ll build</div><p class="lead">${c.build}</p>
    ${c.checks.map((x) => `<div class="tick"><i></i><span>${x}</span></div>`).join('')}
    <div class="k">Why it matters</div><p class="lead">${c.why}</p>
    <div class="boxes"><div class="box"><div class="k">Where it runs</div>${c.where}</div><div class="box"><div class="k">When to build it</div>${c.when}</div></div>
    <div class="k">The outcome</div><p class="lead">${esc(it.outcome)}</p>
    ${pFoot(it, '')}</section>`,
    `<section class="page">${pTop(it, 'Instructions')}
    <div class="k" style="margin-top:0">How to approach it</div>
    <h2 class="ph">The method <em>— step by step</em></h2>
    <p>These are the moves, not the answers. Work through them in order; a worked reference build is in the separate Solution guide.</p>
    <ol class="steps">${c.method.map((m) => `<li><span>${m}</span></li>`).join('')}</ol>
    <div class="boxes"><div class="box"><div class="k">Requirements</div>${c.requirements.map((x) => `<div class="tick"><i></i><span>${x}</span></div>`).join('')}</div>
    <div class="box soft"><div class="k">Hand in</div>${c.handIn}</div></div>
    <div class="hint"><div class="k">A little hint</div>${c.hint}</div>
    <p class="note"><b>Free-plan note.</b> ${esc(it.note)} Use fictional or redacted data; never share passwords or OTPs.</p>
    ${pFoot(it, 'Instructions')}</section>`].join('\n');
}

function projectSolution(it, c) {
  const s = c.solution;
  const star = (lvl, [S1, T, A, R]) => `<div class="lvl"><span class="p">${lvl}</span>${[['S', 'Situation', S1], ['T', 'Task', T], ['A', 'Action', A], ['R', 'Result', R]].map(([L, w, v]) => `<div class="r"><span class="c${L}">${L}</span><span><b>${w}.</b> ${esc(v)}</span></div>`).join('')}</div>`;
  return [pCover(it, c, 'Solution', 'Reference build — yours can differ.'),
    `<section class="page">${pTop(it, 'Solution')}
    <div class="num"><div class="sq">${pNum(it)}</div><div><h2>${esc(it.name)}</h2><div class="s">How it’s executed</div></div></div>
    <div class="k">The execution — how, where &amp; when</div><p class="lead">${s.execution}</p>
    <div class="k">What tools — and their role</div>
    <table class="t">${s.tools.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>
    <div class="hint" style="background:var(--soft);border-left-color:var(--pur)"><div class="k" style="color:var(--pur)">Keep in mind</div>${esc(it.note)}</div>
    ${pFoot(it, 'Solution')}</section>`,
    `<section class="page">${pTop(it, 'Solution')}
    <div class="k" style="margin-top:0">Tool overview</div>
    <h2 class="ph">What you’ll find <em>where</em></h2>
    ${s.overview.map(([g, rows]) => `<div class="grp">${g}</div><table class="t">${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>`).join('')}
    ${pFoot(it, 'Solution')}</section>`,
    `<section class="page">${pTop(it, 'Solution')}
    <div class="k" style="margin-top:0">Reference build</div>
    <h2 class="ph">One way it <em>comes together</em></h2>
    <p>${esc(s.reference.title)}</p>
    <table class="t ref"><tr>${s.reference.cols.map((h) => `<th>${h}</th>`).join('')}</tr>${s.reference.rows.map((r) => `<tr>${r.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</table>
    ${s.reference.notes.map((x) => `<div class="tick"><i></i><span>${x}</span></div>`).join('')}
    ${pFoot(it, 'Solution')}</section>`,
    `<section class="page">${pTop(it, 'Solution')}
    <div class="k" style="margin-top:0">Prompt library · STAR</div>
    <h2 class="ph">Write it in <em>STAR</em></h2>
    <p><b>STAR = Situation · Task · Action · Result.</b> Same four parts every time — start at your level and add detail as you climb.</p>
    ${star('Basic', s.star.basic)}${star('Intermediate', s.star.intermediate)}${star('Advanced', s.star.advanced)}${star('Pro', s.star.pro)}
    ${pFoot(it, 'Solution')}</section>`,
    `<section class="page">${pTop(it, 'Solution')}
    <div class="k" style="margin-top:0">Why it matters</div>
    <h2 class="ph">Where this pays off <em>in real life</em></h2>
    <p>This isn’t a toy exercise. The same build, pointed at real work, does this:</p>
    ${s.realLife.map((x) => `<div class="tick"><i></i><span>${x}</span></div>`).join('')}
    <div class="box soft" style="margin-top:6mm"><div class="k">What great looks like</div>${s.great.map((x) => `<div class="tick"><i></i><span>${x}</span></div>`).join('')}</div>
    <div class="box" style="margin-top:5mm"><div class="k">Hand in — checklist</div>${it.deliverables.map((x) => `<div class="tick"><i></i><span>${esc(x)}</span></div>`).join('')}<p class="note">Submit as ${esc(it.submitAs)}.</p></div>
    ${pFoot(it, 'Solution')}</section>`].join('\n');
}

// ── Render ──────────────────────────────────────────────────────────────────
// The overflow probe: once the fonts are in, every page whose content is
// taller than the page is listed on <body data-overflow>, which --dump-dom
// prints and the run below reads.
const PROBE = `<script>document.fonts.ready.then(()=>setTimeout(()=>{const bad=[...document.querySelectorAll('.page')].map((p,i)=>p.scrollHeight>p.clientHeight+2?(i+1)+':'+(p.scrollHeight-p.clientHeight):'').filter(Boolean);document.body.setAttribute('data-overflow',bad.join(',')||'none');},300));</script>`;
const doc = (title, css, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>${FONTS}<style>${css}</style></head><body>${body}${PROBE}</body></html>`;

function browser() {
  const candidates = [process.env.CHROME_PATH,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean);
  const hit = candidates.find((p) => existsSync(p));
  if (!hit) throw new Error('No Edge/Chrome found; set CHROME_PATH.');
  return hit;
}

const pdfPages = (file) => (readFileSync(file).toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;

const jobs = [];
for (const it of KICKSTARTER_V3_WORK) {
  if (it.type === 'assignment') {
    const c = ASSIGNMENTS[it.code];
    jobs.push({ pdf: it.brief, html: doc(`${it.title} — Brief`, A_CSS, assignmentBrief(it, c)), pages: 1 });
    jobs.push({ pdf: it.solution, html: doc(`${it.title} — Solution Book`, A_CSS, assignmentSolution(it, c)), pages: 7 });
  } else {
    const c = PROJECTS[it.code];
    jobs.push({ pdf: it.brief, html: doc(`${it.title} — Instructions`, P_CSS, projectInstructions(it, c)), pages: 3 });
    jobs.push({ pdf: it.solution, html: doc(`${it.title} — Solution`, P_CSS, projectSolution(it, c)), pages: 6 });
  }
}

const exe = HTML_ONLY ? null : browser();
const failures = [];
for (const j of jobs) {
  const name = j.pdf.split('/').pop().replace(/\.pdf$/, '');
  const htmlPath = join(HTML_DIR, `${name}.html`);
  writeFileSync(htmlPath, j.html);
  if (HTML_ONLY) { console.log(`html  ${htmlPath}`); continue; }
  const pdfPath = resolve(HERE, '../assets/curriculum-pdfs', j.pdf);
  rmSync(pdfPath, { force: true });
  execFileSync(exe, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', '--run-all-compositor-stages-before-draw',
    '--virtual-time-budget=15000', `--print-to-pdf=${pdfPath}`, pathToFileURL(htmlPath).href], { stdio: 'ignore' });
  const got = pdfPages(pdfPath);
  // A page is a fixed A4 block with overflow hidden, so overflow cannot spill
  // onto a new page — it gets CUT. The page count catches a stray blank page;
  // the probe catches the cut.
  const dom = execFileSync(exe, ['--headless=new', '--disable-gpu', '--virtual-time-budget=15000', '--window-size=900,1200',
    '--dump-dom', pathToFileURL(htmlPath).href], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const over = (dom.match(/data-overflow="([^"]*)"/) || [])[1] ?? 'unknown';
  const ok = got === j.pages && over === 'none';
  console.log(`${ok ? 'ok  ' : 'BAD '} ${got}/${j.pages} pp  overflow ${over.padEnd(8)} ${j.pdf}`);
  if (!ok) failures.push(`${j.pdf}: ${got}/${j.pages} pages, overflow ${over}`);
}

if (failures.length) { console.error(`\n${failures.length} document(s) with the wrong page count:\n  ${failures.join('\n  ')}`); process.exit(1); }
console.log(`\n${jobs.length} documents → ${OUT}`);
