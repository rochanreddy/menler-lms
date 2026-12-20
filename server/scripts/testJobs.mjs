// The job board's shortlist, checked without a network or a database:
//
//   npm run test:jobs
//
// Everything that decides WHICH 1,000 jobs a Menler student sees lives in
// utils/jobShortlist.js as pure functions, so it can be proved here: the
// weighting, the gates, the lanes, the exclusions, the de-duplication and the
// per-employer cap. If the board ever starts showing a senior role, a Spanish-speaker
// rater, the same opening three times or forty postings from one company,
// this says so in a second.

import {
  MENLER_WEIGHTS,
  GATES,
  SHORTLIST_SIZE,
  PER_COMPANY,
  candidateFilter,
  menlerScore,
  isExcludedTitle,
  isTiedAbroad,
  isTopicOnlyTitle,
  UNNAMED_EMPLOYER_PENALTY,
  sameJobKey,
  curate,
  applyFilters,
  domainCounts,
  facetCounts,
  LANES,
  laneOf,
  passesLane,
  laneCounts,
  TITLE_BOOST,
  displayCompany,
  laneTargets,
  LEVELS,
  LEVEL_KEYS,
  passesLevel,
  makeRoom,
  recencyPoints,
  daysOld,
  isEarly,
  EARLY_DAYS,
  RECENCY_MAX,
} from '../utils/jobShortlist.js';
import { parseFilters, isHttpUrl, PAGE_SIZE } from '../routes/jobs.js';

let bad = 0;
const ok = (c, m) => { console.log(`${c ? '  ok  ' : ' FAIL '}${m}`); if (!c) bad++; };

const job = (over = {}) => ({
  title: 'AI Automation Intern',
  company: 'Acme',
  domain: 'ai-generalist',
  country: 'India',
  isRemote: false,
  workType: 'internship',
  experienceLevel: 'internship',
  relevance: 60,
  achievability: 88,
  indiaFit: 92,
  easeOfApply: 60,
  matchedSkills: ['claude'],
  postedAt: new Date('2026-09-24'),
  ...over,
});

const NO_FILTERS = { domains: [], workTypes: [], levels: [], places: [], search: '' };

// ── the weighting ───────────────────────────────────────────────────────────
const sum = Object.values(MENLER_WEIGHTS).reduce((a, b) => a + b, 0);
ok(Math.abs(sum - 1) < 1e-9, `Menler weights sum to 1 (${sum})`);
ok(MENLER_WEIGHTS.relevance > MENLER_WEIGHTS.achievability, 'the syllabus outweighs reachability, unlike Skeo');
ok(menlerScore({ company: 'Acme', relevance: 100, achievability: 100, indiaFit: 100, easeOfApply: 100 }) === 100, 'a perfect job scores 100');
ok(menlerScore({}) === 0, 'a job with no scores scores 0, not NaN');

// The reason this board exists: an on-topic AI role must beat an off-topic
// one that is merely easy to get. Skeo's weights rank these the other way.
const aiRole = job({ relevance: 70, achievability: 55, indiaFit: 92, easeOfApply: 54 });
const walkIn = job({ title: 'Customer Service Executive', relevance: 12, achievability: 88, indiaFit: 92, easeOfApply: 54 });
ok(menlerScore(aiRole) > menlerScore(walkIn), `on-topic AI role ${menlerScore(aiRole)} beats an easy off-topic one ${menlerScore(walkIn)}`);

// ── the gates ───────────────────────────────────────────────────────────────
const since = new Date('2026-09-15');
const f = candidateFilter(since);
ok(f.indiaFit.$gte === GATES.minIndiaFit, `indiaFit gate at ${GATES.minIndiaFit} (drops onsite-abroad 12 and visa-gated 8, keeps remote-unstated 48)`);
ok(GATES.minIndiaFit > 12 && GATES.minIndiaFit <= 48, 'the indiaFit gate sits between onsite-abroad and remote-unstated');
ok(f.experienceLevel.$in.join() === 'internship,entry,mid,senior', 'only the four levels are read; "unspecified" never is');
ok(f.$and[2].$or[0].achievability.$gte === GATES.minAchievability && f.$and[2].$or[1].experienceLevel.$in.join() === 'mid,senior',
  `achievability gate at ${GATES.minAchievability}, for internship and entry only`);
ok(f.$and[0].$or[0].postedAt.$gte === since && f.$and[0].$or[1].postedAt === null, 'the ten-day window, with the first-seen fallback');
ok(f.isActive === true, 'withdrawn listings are excluded, by an equality the index can serve');
ok(f.$and[1].$or[0].relevance.$gte === 10, 'the read is narrowed to relevance 10, the lowest bar a domain lane sets');
ok(f.$and[1].$or.some((c) => c.title instanceof RegExp && c.title.test("Founder's Office Intern")),
  "but a founder's office title is read whatever its relevance");
ok(f.$and[1].$or.some((c) => c.domain === 'product'), 'and so is a product role');

// ── title exclusions ────────────────────────────────────────────────────────
for (const t of [
  'Spanish Search Quality Rater - (USA)',
  'AI tester with Arabic language',
  'Generative AI Analyst | German (Germany)',
  'Machine Learning Engineer Graduate (E-Commerce) - TikTok USDS',
  'Solutions Engineer, LATAM',
  'AI Trainer (US only)',
]) ok(isExcludedTitle(t), `excluded: "${t}"`);

for (const t of [
  'AI Automation Intern',
  'Prompt Engineer - Hindi & English',
  'Shape the Future of AI - Sanskrit Talent Hub',
  'Tamil Content Writer (AI)',
  'Generative AI Developer - Bengaluru',
]) ok(!isExcludedTitle(t), `kept: "${t}" (Indian languages and places are not a barrier)`);

// ── a remote role tied to a place abroad is not open ────────────────────────
// Found on the live board: 61 of the first 300 were "remote" with a location
// field naming the US, Canada or East Asia.
for (const location of [
  'Portland, OR, US',
  'Toronto, ON, CA',
  'United States',
  'Hong Kong, Singapore, Taiwan',
  'Remote, US',
  'Remote - United Kingdom',
  'EMEA',
]) ok(isTiedAbroad(job({ country: 'International', isRemote: true, location })), `tied abroad: "${location}"`);

for (const location of ['Remote', 'Anywhere in the World', 'Worldwide', 'Fully Remote', '', null, 'Remote - India']) {
  ok(!isTiedAbroad(job({ country: 'International', isRemote: true, location })), `open: ${JSON.stringify(location)}`);
}
ok(!isTiedAbroad(job({ country: 'India', location: 'Bengaluru, Karnataka' })), 'a job in India is never "tied abroad"');
ok(curate([job({ country: 'International', isRemote: true, location: 'Portland, OR, US' })]).length === 0,
  'a tied-abroad role never reaches the list');

// ── a title that is only a topic ────────────────────────────────────────────
for (const t of ['generative AI', 'Machine Learning', 'Artificial Intelligence']) {
  ok(isTopicOnlyTitle(t), `topic, not a job: "${t}"`);
}
for (const t of [
  'AI Generalist',
  'Data Science Professional',
  'Woman Returnship - Gen AI',
  'AI Architecture Fellowship',
  'Shape the Future of AI - Sanskrit Talent Hub',
  'Prompt Engineer',
]) ok(!isTopicOnlyTitle(t), `a real opening: "${t}"`);

// ── an unnamed employer moves down, not off ─────────────────────────────────
{
  const named = job({ company: 'Acme' });
  const unnamed = job({ company: null });
  ok(menlerScore(named) - menlerScore(unnamed) === UNNAMED_EMPLOYER_PENALTY,
    `no employer named costs ${UNNAMED_EMPLOYER_PENALTY} points`);
  ok(menlerScore(job({ company: 'null' })) === menlerScore(unnamed), 'the string "null" is not an employer');
  const list = curate([unnamed, job({ title: 'Other AI Engineer', company: 'Beta', relevance: 50 })]);
  ok(list.length === 2 && list[0].company === 'Beta', 'it stays on the list, below a named employer of similar standing');
}

// ── de-duplication ──────────────────────────────────────────────────────────
ok(sameJobKey(job({ title: 'AI Intern', company: 'Acme Ltd.' })) === sameJobKey(job({ title: 'ai  intern', company: 'ACME LTD' })),
  'the same opening from two sources is one job, whatever the spacing and case');

{
  const list = curate([
    job({ title: 'AI Intern', company: 'Acme', relevance: 50, source: 'linkedin' }),
    job({ title: 'AI Intern', company: 'Acme', relevance: 70, source: 'indeed' }),
  ]);
  ok(list.length === 1, 'a duplicate is kept once');
  ok(list[0].relevance === 70, 'and the version kept is the best-scoring one');
}

// ── the per-employer cap ────────────────────────────────────────────────────
{
  const many = Array.from({ length: 12 }, (_, i) => job({ title: `AI Engineer ${i}`, company: 'BigCo' }));
  const list = curate([...many, job({ title: 'AI Engineer', company: 'SmallCo', relevance: 31 })]);
  ok(list.filter((j) => j.company === 'BigCo').length === PER_COMPANY, `one employer is capped at ${PER_COMPANY}`);
  ok(list.some((j) => j.company === 'SmallCo'), 'which leaves room for a lower-scoring employer');
}
{
  // Unnamed employers are one bucket, not twelve free passes.
  const unnamed = Array.from({ length: 12 }, (_, i) => job({ title: `AI Developer ${i}`, company: null }));
  ok(curate(unnamed).length === PER_COMPANY, 'listings with no employer share a single cap');
}

// ── order and size ──────────────────────────────────────────────────────────
{
  const list = curate([
    job({ title: 'Low AI Engineer', relevance: 31 }),
    job({ title: 'High AI Engineer', company: 'B', relevance: 90 }),
    job({ title: 'Mid AI Engineer', company: 'C', relevance: 60 }),
  ]);
  ok(list.map((j) => j.title.split(' ')[0]).join(',') === 'High,Mid,Low', 'best Menler score first');
  ok(list.every((j, i) => i === 0 || list[i - 1].menlerScore >= j.menlerScore), 'and never out of order');
}
{
  const tie = curate([
    job({ title: 'Older AI Engineer', company: 'A', postedAt: new Date('2026-09-20') }),
    job({ title: 'Newer AI Engineer', company: 'B', postedAt: new Date('2026-09-24') }),
  ]);
  ok(tie[0]?.title === 'Newer AI Engineer', 'on a tie, the newer posting leads');
}
{
  const flood = Array.from({ length: 2500 }, (_, i) => job({ title: `AI Engineer ${i}`, company: `Co ${i}` }));
  ok(curate(flood).length === SHORTLIST_SIZE, `never more than ${SHORTLIST_SIZE}, however many qualify`);
  ok(SHORTLIST_SIZE === 2000 && SHORTLIST_SIZE / PAGE_SIZE === 40, `${SHORTLIST_SIZE} at ${PAGE_SIZE} a page is forty pages`);
}
ok(curate([job({ title: 'Spanish Search Quality Rater' })]).length === 0, 'an excluded title never reaches the list');

for (const t of [
  'AI Video Content For Lingerie Brand',
  'AI Video: Celebrity Dictator Parody',
  'Casino Games Associate Product Manager',
  'AVP - LoanIQ Business Analyst',
  'Director of AI Strategy',
  'Head of Growth',
  'Strategic Leadership Training course - Must be in Canada or US',
]) ok(isExcludedTitle(t), `excluded: "${t}"`);
for (const t of ["Kids' Stories & Grammar Worksheets", 'Updating AI Data Pipelines', 'Lead Generation Executive']) {
  ok(!isExcludedTitle(t), `kept: "${t}"`);
}

// ── lanes ───────────────────────────────────────────────────────────────────
// The first board was nearly all AI: 4 product roles and 18 founder's office
// roles cleared the single relevance gate, against 539 AI ones, and freelance
// was capped at five. These are what the lanes exist to fix.
{
  const shares = LANES.reduce((a, l) => a + l.share, 0);
  ok(Math.abs(shares - 1) < 1e-9, `lane shares sum to 1 (${shares})`);
  ok(new Set(LANES.map((l) => l.key)).size === LANES.length, 'no lane is listed twice');

  const lane = (over) => laneOf(job(over))?.key ?? null;
  ok(lane({ title: 'Associate Product Manager', domain: 'product' }) === 'product', 'a PM is product');
  ok(lane({ title: 'AI Product Engineer Intern', domain: 'ai-ml' }) === 'product', 'a product engineer joins product from any domain');
  ok(lane({ title: 'Product Engineer - Development Engineering', domain: 'software', company: 'Husky Injection Molding' }) !== 'product',
    'a factory product engineer is not a product role, even when only the employer says so');
  ok(lane({ title: "Founder's Office Intern", domain: 'data' }) === 'founders-office', "a founder's office title joins the lane from any domain");
  ok(lane({ title: 'Tour Consultant', domain: 'founders-office', relevance: 12 }) === null,
    "a generic consultant filed under founder's office needs syllabus evidence to join it");
  ok(lane({ title: 'AI Strategy Consultant', domain: 'founders-office', relevance: 40 }) === 'founders-office', 'and joins with it');
  ok(lane({ title: 'n8n Automation Developer Needed', domain: 'ai-generalist', workType: 'freelance' }) === 'freelance',
    'a freelance AI gig counts as freelance');
  ok(lane({ title: 'AI-Driven Keyword Strategy', domain: 'founders-office', workType: 'freelance', relevance: 50 }) === 'freelance',
    "a gig the pipeline filed under founder's office is still a gig");
  ok(lane({ domain: 'ai-ml' }) === 'ai' && lane({ domain: 'ai-generalist' }) === 'ai', 'both AI domains share the AI lane');
  ok(lane({ title: 'Graphic Designer', domain: 'design' }) === 'design', 'everything else by its domain');
  ok(lane({ domain: null, title: 'Mystery Role' }) === null, 'a job with no domain and no lane title is not placed');

  const ai = LANES.find((l) => l.key === 'ai');
  const product = LANES.find((l) => l.key === 'product');
  const design = LANES.find((l) => l.key === 'design');
  ok(!passesLane(job({ relevance: 29 }), ai) && passesLane(job({ relevance: 30 }), ai), 'the AI lane keeps the old bar of 30');
  ok(!passesLane(job({ relevance: 80, matchedSkills: [] }), ai), 'and still needs a matched syllabus term');
  ok(passesLane(job({ title: 'Associate Product Manager', relevance: 0, matchedSkills: [] }), product),
    'a product role needs no AI keyword - "Associate Product Manager" names none');
  ok(!passesLane(job({ domain: 'design', relevance: 14 }), design) && passesLane(job({ domain: 'design', relevance: 15 }), design),
    'design needs 15, so it is the AI-flavoured design work');
}

{
  // A flood of strong AI jobs cannot crowd out the rest.
  const aiFlood = Array.from({ length: 2500 }, (_, i) => job({ title: `AI Engineer ${i}`, company: `AI Co ${i}`, relevance: 90 }));
  const pms = Array.from({ length: 10 }, (_, i) =>
    job({ title: `Associate Product Manager ${i}`, company: `PM Co ${i}`, domain: 'product', relevance: 0, matchedSkills: [] }));
  const list = curate([...aiFlood, ...pms]);
  ok(list.length === SHORTLIST_SIZE, 'the board is still full');
  ok(list.filter((j) => j.lane === 'product').length === 10, 'and every product role is on it, despite scoring far lower');

  // A lane short of its share does not leave the board short.
  const counts = laneCounts(list);
  ok(counts.ai === SHORTLIST_SIZE - 10, 'the unused shares go to the best of the rest');
}

{
  // Each lane stops at its share when every lane has plenty.
  const pool = [];
  for (const l of LANES) {
    for (let i = 0; i < 1200; i++) {
      const base = { title: `${l.label} Associate ${i}`, company: `${l.key} ${i}`, relevance: 40, experienceLevel: LEVEL_KEYS[i % 4] };
      if (l.key === 'product') pool.push(job({ ...base, title: `Product Manager ${i}`, domain: 'product' }));
      else if (l.key === 'founders-office') pool.push(job({ ...base, title: `Founder's Office Intern ${i}`, domain: 'founders-office' }));
      else if (l.key === 'freelance') pool.push(job({ ...base, title: `Freelance Designer ${i}`, workType: 'freelance', domain: 'design' }));
      else if (l.key === 'ai') pool.push(job({ ...base, domain: 'ai-ml' }));
      else pool.push(job({ ...base, domain: l.key }));
    }
  }
  const list = curate(pool);
  const levelTargets = laneTargets(SHORTLIST_SIZE, LEVELS);
  ok(LEVEL_KEYS.map((k) => levelTargets.get(k)).join() === '460,480,520,540', 'levels split 23/24/26/27 of 2,000: 460, 480, 520, 540');
  ok(LEVEL_KEYS.every((k) => list.filter((j) => j.experienceLevel === k).length === levelTargets.get(k)),
    'every level gets exactly its share');
  for (const k of LEVEL_KEYS) {
    const want = levelTargets.get(k);
    const targets = laneTargets(want);
    const counts = laneCounts(list.filter((j) => j.experienceLevel === k));
    ok([...targets.values()].reduce((a, b) => a + b, 0) === want && LANES.every((l) => counts[l.key] === targets.get(l.key)),
      `inside ${k}, every lane gets exactly its share (${LANES.map((l) => `${l.key} ${counts[l.key]}`).join(', ')})`);
  }

  // Interleaved: the first page is a cross-section, not the top of one lane.
  const firstPage = new Set(list.slice(0, PAGE_SIZE).map((j) => j.lane));
  ok(firstPage.size === LANES.length, `page one holds every lane (${firstPage.size} of ${LANES.length})`);
  const aiOnPageOne = list.slice(0, PAGE_SIZE).filter((j) => j.lane === 'ai').length;
  ok(aiOnPageOne >= 13 && aiOnPageOne <= 17, `and the AI lane in proportion to its share (${aiOnPageOne} of ${PAGE_SIZE})`);
}

{
  // Inside a lane, the explicit title leads.
  const list = curate([
    job({ title: 'Security Advisor', company: 'A', domain: 'founders-office', relevance: 30 }),
    job({ title: "Founder's Office Intern", company: 'B', domain: 'founders-office', relevance: 20 }),
  ]);
  ok(list[0]?.title === "Founder's Office Intern", `a founder's office title outranks a vaguer role with more AI words (+${TITLE_BOOST})`);
}

// ── marketplace gigs ────────────────────────────────────────────────────────
{
  const gigs = Array.from({ length: 12 }, (_, i) =>
    job({ title: `AI Chatbot Build ${i}`, company: null, source: 'freelancer', workType: 'freelance', url: `https://f.test/${i}` }));
  ok(curate(gigs).length === 12, 'twelve gigs from twelve unnamed clients are twelve employers, not one capped bucket');
  ok(menlerScore(gigs[0]) === menlerScore({ ...gigs[0], company: 'Acme' }), 'a marketplace gig carries no unnamed-employer penalty');
  ok(displayCompany(gigs[0]) === 'Client on Freelancer.com', 'and its card names the marketplace');
  ok(displayCompany(job({ company: 'null', source: 'indeed' })) === null, 'an unnamed job elsewhere still shows no employer');
  ok(displayCompany(job({ company: ' Acme ' })) === 'Acme', 'a named employer is shown as named');
}

// ── freshness: a boost, not a sort ──────────────────────────────────────────
{
  const now = new Date('2026-10-26T06:00:00Z').getTime();
  const daysAgo = (d) => new Date(now - d * 86400000);

  ok(recencyPoints(job({ postedAt: daysAgo(0) }), now) === RECENCY_MAX, `posted today is worth ${RECENCY_MAX}`);
  ok(recencyPoints(job({ postedAt: daysAgo(1) }), now) === 11, 'yesterday is worth 11');
  ok(recencyPoints(job({ postedAt: daysAgo(9) }), now) === 1, 'nine days old is worth 1');
  ok(recencyPoints(job({ postedAt: daysAgo(12) }), now) === 0, 'past the window is worth nothing, not less');
  ok(recencyPoints(job({ postedAt: null, fetchedAt: daysAgo(1) }), now) === 11, 'no posting date falls back to first seen');
  ok(recencyPoints(job({ postedAt: null, fetchedAt: null }), now) === 0, 'no date at all is worth nothing');

  // The complaint: 8- and 9-day-old postings leading over yesterday's.
  const list = curate([
    job({ title: 'Old AI Engineer', company: 'A', relevance: 66, postedAt: daysAgo(9) }),
    job({ title: 'Fresh AI Engineer', company: 'B', relevance: 60, postedAt: daysAgo(1) }),
  ], { now });
  ok(list[0]?.title === 'Fresh AI Engineer', "yesterday's job leads a 9-day-old one of about the same fit");

  // Past the early-applicant days the boost is not newest-first: a far
  // better older job still beats a weak, slightly newer one.
  const strong = curate([
    job({ title: 'Strong AI Engineer', company: 'A', relevance: 95, postedAt: daysAgo(8) }),
    job({ title: 'Weak AI Engineer', company: 'B', relevance: 31, postedAt: daysAgo(5) }),
  ], { now });
  ok(strong[0]?.title === 'Strong AI Engineer', 'a much better 8-day-old job still beats a weak 5-day-old one');

  // And it decides who makes the cut, not only the order.
  const pool = Array.from({ length: 20 }, (_, i) =>
    job({ title: `AI Engineer ${i}`, company: `Co ${i}`, relevance: 60, postedAt: daysAgo(i % 2 ? 9 : 1) }));
  const cut = curate(pool, { now, size: 10 });
  ok(cut.every((j) => j.title.match(/\d+$/)[0] % 2 === 0), 'with equal fit, a short board keeps the fresh ones');
}

// ── levels ──────────────────────────────────────────────────────────────────
{
  ok(LEVELS.reduce((a, l) => a + l.share, 0) > 0.9999 && LEVELS.reduce((a, l) => a + l.share, 0) < 1.0001, 'level shares sum to 1');
  ok(!passesLevel(job({ experienceLevel: 'unspecified' })) && !passesLevel(job({ experienceLevel: undefined })),
    'a job with no level is never on the board');
  ok(!passesLevel(job({ experienceLevel: 'entry', achievability: 20 })), 'entry still needs achievability 30');
  ok(passesLevel(job({ experienceLevel: 'senior', achievability: 5 })) && passesLevel(job({ experienceLevel: 'mid', achievability: 0 })),
    'mid and senior do not: the level quota does that work');
  ok(curate([job({ title: 'AI Engineer', experienceLevel: 'unspecified' })]).length === 0, 'curate drops an unspecified job');

  // A level short of jobs gives its places to the others, so the board is full.
  const pool = Array.from({ length: 2600 }, (_, i) =>
    job({ title: `AI Engineer ${i}`, company: `Co ${i}`, experienceLevel: ['internship', 'entry', 'mid'][i % 3] }));
  const list = curate([...pool, job({ title: 'Senior AI Engineer', company: 'S', experienceLevel: 'senior' })]);
  ok(list.length === SHORTLIST_SIZE && list.filter((j) => j.experienceLevel === 'senior').length === 1,
    'one senior job leaves 539 places, and the other levels fill them');

  // Hand-posted openings take a place at their own level.
  const feed = ['internship', 'entry', 'mid', 'senior', 'internship', 'senior'].map((lv, i) =>
    ({ title: `F${i}`, experienceLevel: lv }));
  const room = makeRoom(feed, [{ experienceLevel: 'senior' }, { experienceLevel: 'internship' }], 6);
  ok(room.map((j) => j.title).join() === 'F0,F1,F2,F3', "each opening replaces the last feed job at its own level");
  const room2 = makeRoom(feed, [{ experienceLevel: 'unspecified' }], 6);
  ok(room2.map((j) => j.title).join() === 'F0,F1,F2,F3,F4', 'one with no level takes the last place');
}

// ── early applicants first ──────────────────────────────────────────────────
// Asked for directly: jobs posted yesterday and the day before lead the
// board, because a student is likelier to apply when they can be early.
{
  // 26 Oct, 10:00 in India.
  const now = new Date('2026-10-26T04:30:00Z').getTime();
  const at = (iso) => new Date(iso);

  ok(EARLY_DAYS === 2, 'early means today, yesterday and the day before');
  ok(daysOld(job({ postedAt: at('2026-10-26T01:00:00Z') }), now) === 0, 'this morning is today');
  ok(daysOld(job({ postedAt: at('2026-10-25T00:00:00Z') }), now) === 1, 'a date-only posting for the 25th is yesterday');
  // 23:00 on the 24th in India is still the 24th, two days back - not three.
  ok(daysOld(job({ postedAt: at('2026-10-24T17:30:00Z') }), now) === 2, 'calendar days in India time, not 24-hour spans');
  ok(!isEarly(job({ postedAt: at('2026-10-23T12:00:00Z') }), now), 'three days back is no longer early');
  ok(!isEarly(job({ postedAt: null, fetchedAt: null }), now), 'no date is never early');

  const list = curate([
    job({ title: 'Best Old AI Engineer', company: 'A', relevance: 95, postedAt: at('2026-10-19T00:00:00Z') }),
    job({ title: 'Good Old AI Engineer', company: 'B', relevance: 80, postedAt: at('2026-10-20T00:00:00Z') }),
    job({ title: 'Fresh AI Engineer', company: 'C', relevance: 40, postedAt: at('2026-10-25T00:00:00Z') }),
    job({ title: 'Two Day AI Engineer', company: 'D', relevance: 50, postedAt: at('2026-10-24T00:00:00Z') }),
    job({ title: 'Three Day AI Engineer', company: 'E', relevance: 99, postedAt: at('2026-10-23T00:00:00Z') }),
  ], { now });
  const order = list.map((j) => j.title.split(' AI')[0]);
  ok(order.slice(0, 2).every((t) => ['Fresh', 'Two Day'].includes(t)),
    `yesterday's and two-day-old jobs lead, however much better the older ones score (${order.join(', ')})`);
  ok(order[0] === 'Fresh', "yesterday's comes before the day before's, even at a lower fit");
  ok(order.slice(2).join() === 'Three Day,Best Old,Good Old', 'the rest keep their usual order behind them');
  ok(list.filter((j) => j.early).length === 2, 'each job carries whether it is early');
}

// ── filters narrow within the 2,000 ───────────────────────────────────────────
{
  const list = [
    job({ title: 'A', domain: 'ai-ml', country: 'India', isRemote: false }),
    job({ title: 'B', domain: 'product', country: null, isRemote: true, experienceLevel: 'entry' }),
    job({ title: 'C', domain: 'ai-ml', country: 'International', isRemote: false, workType: 'full-time' }),
  ];
  const run = (over) => applyFilters(list, { ...NO_FILTERS, ...over }).map((j) => j.title).join('');

  ok(run({}) === 'ABC', 'no filter shows everything');
  ok(run({ domains: ['ai-ml'] }) === 'AC', 'domain');
  ok(run({ places: ['india'] }) === 'A', 'India');
  ok(run({ places: ['remote'] }) === 'B', 'remote');
  ok(run({ places: ['india', 'remote'] }) === 'AB', 'India or remote');
  ok(run({ places: ['international'] }) === 'BC', 'international is everything not based in India, remote abroad included');
  ok(parseFilters({ place: 'international' }).places.join() === 'international', 'international is a known place');
  ok(run({ levels: ['entry'] }) === 'B', 'level');
  ok(run({ workTypes: ['full-time'] }) === 'C', 'type');
  ok(run({ search: 'b' }) === 'B', 'search is case-insensitive');
  ok(run({ domains: ['ai-ml'], places: ['india'] }) === 'A', 'filters combine');

  const counts = domainCounts(list);
  ok(counts['ai-ml'] === 2 && counts.product === 1, 'domain counts for the menu');
}

// ── chip counts respect the other filters ──────────────────────────────────
{
  const list = [
    job({ title: 'Design Intern', domain: 'design', experienceLevel: 'internship', workType: 'internship', isRemote: true }),
    job({ title: 'Design Lead', domain: 'design', experienceLevel: 'mid', workType: 'full-time' }),
    job({ title: 'ML Intern', domain: 'ai-ml', experienceLevel: 'internship', workType: 'internship' }),
    job({ title: 'ML Engineer', domain: 'ai-ml', experienceLevel: 'mid', workType: 'full-time', isRemote: true }),
    job({ title: 'ML Researcher', domain: 'ai-ml', experienceLevel: 'entry', workType: 'full-time' }),
  ];

  const none = facetCounts(list, NO_FILTERS);
  ok(none.domainTotal === 5 && none.domains.design === 2 && none.domains['ai-ml'] === 3, 'with nothing picked, counts cover the whole list');
  ok(none.levels.internship === 2 && none.remote === 2, 'level and remote counts');
  ok(none.india === 5 && none.placeTotal === 5, 'India count for the Place menu');
  ok(none.international === 0, 'and an International count beside it');

  const design = facetCounts(list, { ...NO_FILTERS, domains: ['design'] });
  ok(design.levels.internship === 1, 'with Design picked, "Internship" counts design internships only (1, not 2)');
  ok(design.remote === 1, 'and "Remote" counts remote design roles only');
  ok(design.domains['ai-ml'] === 3 && design.domainTotal === 5,
    "a chip's own group ignores its own pick, so switching domain shows what each would give");

  const both = facetCounts(list, { ...NO_FILTERS, domains: ['ai-ml'], levels: ['mid'] });
  ok(both.remote === 1 && both.workTypes['full-time'] === 1, 'counts combine every other active filter');
}

// ── the query string is untrusted ───────────────────────────────────────────
{
  const p = parseFilters({ domain: 'product,nonsense', place: ['india', 'mars'] });
  ok(p.domains.join() === 'product' && p.places.join() === 'india', 'unknown values are dropped, not passed through');

  const hostile = parseFilters({ domain: { $ne: 'x' }, place: { $gt: '' }, search: { $regex: '.*' } });
  ok(hostile.domains.length === 0 && hostile.places.length === 0 && hostile.search === '', 'an operator in the query string is ignored');

  ok(parseFilters({ page: '0' }).page === 1 && parseFilters({ page: 'abc' }).page === 1, 'nonsense pages fall back to 1');
  ok(parseFilters({ search: 'x'.repeat(500) }).search.length === 120, 'search is length-capped');
}

// ── only http(s) is ever a link ─────────────────────────────────────────────
ok(isHttpUrl('https://jobs.example/1') && isHttpUrl('http://x.test'), 'http(s) links pass');
for (const u of ['javascript:alert(1)', 'data:text/html,x', '//evil.test', '/relative', '', null, 42]) {
  ok(!isHttpUrl(u), `refused as a link: ${JSON.stringify(u)}`);
}

console.log(bad ? `\n${bad} failed` : '\nall passed');
process.exit(bad ? 1 : 0);
