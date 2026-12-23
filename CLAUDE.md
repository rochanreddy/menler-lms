# Menler LMS

Standalone LMS: `server/` (Express 5 + Mongoose 8, `/api/lms`, port 4100) and
`client/` (Vite 7 + React 19 + React Router 7, port 5174). Two independent npm
projects — no workspace root, no shared lockfile. Install and run each separately.

Three roles: `student` · `mentor` · `admin`. A user has exactly one.

```
server/  index.js · db.js · routes/ · models/ · middleware/auth.js · utils/ · scripts/
client/  src/App.jsx · nav.jsx · api.js · styles.css · components/ · pages/{,admin/,mentor/}
```

## Commands

```bash
cd client && npm run build     # vite build — THE build gate for UI work (~13s)
cd client && npm run dev       # :5174
cd server && npm run dev       # :4100 (node --watch)
cd server && npm run seed      # admin@menler.in; needs LMS_SEED_PASSWORD in server/.env
cd server && npm run seed:full # the whole LMS, mid-cohort (see below)
cd server && node scripts/dedupeCurriculumPdfs.js          # dry run; --apply to collapse
                               # duplicate curriculum PDF blobs (needs CONFIRM_DB to apply)
cd server && node scripts/liftCurriculumEbooks.js          # dry run; --apply to move ebooks
                               # copied onto every lesson up to the week/session
                               # they cover (needs CONFIRM_DB to apply)
cd server && node scripts/pushWeek56Files.mjs             # dry run; --apply to write
                               # brings Generalist Weeks 2-6 on a live database into
                               # the Week 1-2 shape: reading on the week, brief and
                               # solution on the Weekly Assignment and Milestone
                               # chapters. Only writes empty slots or slots holding
                               # one of the repo's own PDFs (needs CONFIRM_DB to apply).
cd server && node scripts/welcomeMailStatus.js 14          # read-only: did students added
                               # in the last N days (default 7) get their login mail?
                               # Joins lms_users and lms_batches to Resend's log.
cd server && node scripts/syncCurriculumAssignments.js     # dry run; --apply to write
                               # puts a curriculum's work into every one of its batches'
                               # Assignments & Projects tab: Generalist 6 weekly
                               # assignments + 4 milestone projects, Kickstarter 17
                               # session assignments + 4 portfolio projects, the AI
                               # Engineering Fellowship 12 + 6. Name one programme to
                               # limit it. Idempotent; sets no dates.
cd server && node scripts/createBatches.js "Nov 2026"      # dry run; --apply to write
                               # opens a month's intake, one batch per programme
                               # ("AI Kickstarter · Nov 2026"; name one to limit it,
                               # e.g. Engineering), start the 1st, end 14 weeks on
                               # (12 for the Fellowship; --start/--end override),
                               # mentors copied
                               # from the newest batch (--mentors=none skips), and the
                               # curriculum's assignments synced on. No students, no
                               # sessions. Idempotent on the name (needs CONFIRM_DB).
cd server && node scripts/addMasterclassRecordings.js       # dry run; --apply to write
                               # the four recorded masterclasses onto the Webinars
                               # tab as past rows with their Drive recording, and
                               # notifies students (only students). Idempotent on
                               # the title (needs CONFIRM_DB to apply).
cd server && node scripts/fillMissingNames.js              # dry run; --apply to write
                               # names every account that has none from its email
                               # (vanshika.madan26m@… → Vanshika Madan) and lists the
                               # addresses that spell no name, for the admin to type
                               # on the Students page. Never overwrites a name. New
                               # accounts get the same rule (utils/names.js) when
                               # created without one (needs CONFIRM_DB to apply).
cd server && node scripts/resendCertificates.js a@x.com b@y.com   # dry run; --apply
                               # re-sends the certificate email to the addresses named
                               # (the admin page's Email button only shows on an unsent
                               # one). Writes nothing. Refuses to send while
                               # LMS_APP_URL is localhost — set it to
                               # https://lms.menler.in (needs CONFIRM_DB to apply).
cd server && node scripts/applyWorkSet.js "AI Kickstarter · Nov 2026"   # dry run; --apply
                               # puts a work set (default: the programme's, Kickstarter
                               # → kickstarter-v3) on ONE batch: its 12 rows with their
                               # own brief/solution/starter files, the curriculum's old
                               # rows removed unless someone submitted against them.
                               # Idempotent (needs CONFIRM_DB to apply).
cd server && node scripts/addWorkResources.js             # dry run; --apply to write
                               # puts the work sets' resources (data packs,
                               # templates) on the batches already on a set.
                               # Touches Assignment.materials only, never a card's
                               # text or dates; name a batch to limit it.
                               # Idempotent (needs CONFIRM_DB to apply).
cd server && node scripts/kickstarterV3Docs.mjs           # rebuilds the 24 v3 PDFs and
                               # 6 starter files into assets/curriculum-pdfs/kickstarter-v3
                               # with local Edge/Chrome; fails on any page that overflows.
cd server && node scripts/backfillBatchJoins.js           # dry run; --apply to write
                               # a join date onto every student membership that has
                               # none, from their first attendance row in that batch
                               # (else today), so the class review gate stops asking
                               # about classes held before they were enrolled.
                               # Idempotent (needs CONFIRM_DB to apply).
cd server && node scripts/gradeBacklog.js                  # dry run lists every ungraded
                               # submission; --apply puts the ones that passed the
                               # Drive check through the AI grader (submissions
                               # from before auto-grading have no submittedAt and
                               # are otherwise never picked up). Notifies students
                               # and admins (needs CONFIRM_DB to apply).
cd server && npm run test:flows # drives all three roles against a RUNNING server
cd server && npm run test:rubric # the grading rubric's arithmetic, the curriculum
                               # classifier, the link checker's refusals and the
                               # duplicate detector. No network, no DB, no API key.
cd server && node scripts/addGeneralistTopics.js           # dry run; --apply appends the
                               # Generalist "Key topics covered" bullets live is missing
                               # from curricula.js. Never rewrites a body or an id, so
                               # admin edits and progress survive (needs CONFIRM_DB).
cd server && node scripts/retireGeneralistTopics.js        # dry run; --apply removes or
                               # rewords the bullets the revised syllabus retired (VAPI,
                               # Cursor, Bolt.new, Routines → Scheduled Tasks) and the
                               # same tools in the week and session pages, in
                               # curricula.js and live alike. Titles and briefs are left
                               # alone (needs CONFIRM_DB).
cd server && node scripts/seedContent.js Engineering       # seed:content for one programme,
                               # leaving the other trees untouched (needs CONFIRM_DB)
cd server && npm run calibrate  # does the rubric agree with the mentors? Compares
                               # every submission that has BOTH an AI review and a
                               # mentor grade. Read-only.
cd server && npm run test:quality # does the model separate strong work from
                               # fluent filler? Needs GEMINI_API_KEY. Pass model
                               # ids to compare two.
cd server && CONFIRM_DB=<db> LMS_LAUNCH_STUDENT_PASSWORD=… node scripts/resetForLaunch.js
                               # wipe to launch state: admin + one student, two named
                               # batches, lesson trees + real library kept. Backs up
                               # every lms_* collection to server/backups/ first and
                               # refuses to run unless CONFIRM_DB names the connected DB.
```

### Curriculum

[server/scripts/curricula.js](server/scripts/curricula.js) is the **single source
of truth for lesson copy**, transcribed from the official PDFs — AI Kickstarter
(4 sessions · 19 topics · 4 portfolio projects), the AI Generalist fellowship
(6 weeks · 12 sessions · 4 milestone projects) and the AI Engineering Fellowship
(see below). `npm run seed:content` authors them into the Learning tree; `seed:full` builds its cohort on top of the
same trees and adds the per-lesson PDFs and class links. Neither seed carries
lesson text of its own — if a PDF changes, it changes in `curricula.js` and both
seeds follow. `seed:full` will not overwrite a curriculum that already has
lessons; pass `FORCE_CURRICULUM=1` to reset a programme back to the PDF.

**A fixture seed refuses to run on live.** `seed:full`, `seed:demo` and
`seed:content` call `assertSeedTarget()`
([scripts/seedGuard.js](server/scripts/seedGuard.js)) straight after connecting:
they run freely against a database whose name ends in `_test`, and against
anything else only when `CONFIRM_DB` names that database. This exists because
`seed:full` was once run with the default `MONGODB_URI` and replaced the live
launch cohorts with sixteen invented students mid-course.

**Media belongs to the admin, not to the seed.** `curricula.js` carries lesson
copy only, so a lesson rebuilt from it has every media field empty. `seed:content`
therefore carries `readingUrl`, `notesUrl`, `classLink` and `contentUrl` across
with the lesson id — otherwise a re-author silently detaches every PDF uploaded
through the curriculum editor. The exception is the placeholders `seed:full`
stamps on (the marketing brochure, the joke recording): those count as an empty
slot, or the real curriculum would be pinned to them forever.

**Ebooks attach to the week or the session, not to each lesson.** Reading
material and teacher notes have a slot on the module, on the chapter and on
the lesson ([models/Program.js](server/models/Program.js)), and a lesson
resolves **lesson → chapter → module**. The books are organised that way — one
per week, or one per week+session — so the admin attaches a book once, on the
week or session row (the book icon in the curriculum editor), and every lesson
under it opens it. A lesson's own slot is for the rare lesson that needs a
different file; the editor says when a lesson is already covered from above.
Before this the ebook was copied onto every lesson, which put nothing against
the week or session in the admin panel and, worse, would have hidden a
per-session book behind the week-wide copy on each lesson.
`node scripts/liftCurriculumEbooks.js` (dry run; `--apply` with `CONFIRM_DB`)
moves those copies up on a live database; `seed:content` does the same on every
run (`liftSharedMedia`).

**Mentors push notes, they do not edit the tree.** Next to the single
`notesUrl` slot, every week, session and lesson carries a `materials`
list (`{url, name, kind, addedBy, addedAt}`, `kind` = `notes` | `resource`:
the deck versus a notice or template — the mentor says which at upload, and
the student's list is split on it). A mentor reaches it from Programs →
**Add teacher notes** ([MaterialsManager](client/src/components/MaterialsManager.jsx)):
the course as one row per class — a module, which is a Kickstarter session
(`S01 · …`) or a Generalist week (one four-hour class a week, so no row per
S1/S2 chapter) — because a mentor teaches a class in one sitting and a row
per lesson made forty drop targets of a four-session course. Drop several PDFs
on a row, each drop saved at once
through `POST /programs/:id/materials` (multipart `files[]` + `moduleId` /
`chapterId` / `topicId`, or `url`+`name` for a link) and taken down with
`DELETE /programs/:id/materials/:mid`. Both need `canEditProgram`, both go
through the same hash-deduped store as the editor's single drop. **Materials
are not PDF-only**: a deck, a spreadsheet, a Markdown handout go up as they
are (`storeCurriculumFile` in
[utils/curriculumFiles.js](server/utils/curriculumFiles.js)), on the doubt
attachments' rule — the bytes decide the type, Office files with macros are
refused, text must be real UTF-8 — and a non-PDF is its own `FileAsset` kind
(`curriculum-file`), saved under the extension its bytes deserve. That name
is what `opensInReader(url, name)` reads on the client: a PDF goes to the
reader, text and images open in a tab, Office files download. The ebook and
the single notes slot stay PDF, because they open straight into the reader. The
full curriculum editor is still there for the admin, with the same list on
each node as **More teacher notes**, saved with the tree. `seed:content`
carries `materials` across a re-author the way it carries the ebook.
`tierNames()` in [features.js](client/src/features.js) decides what the two
levels are called on screen: a Kickstarter module (`S01 · …`) is a *session*
of *parts*, a Generalist module is a *week* of *sessions*.

**Extra resources are the third `kind`** (`extra`, beside `notes` and
`resource`): optional depth on a topic, a walkthrough video or a worked demo.
They are left out of the Teacher notes chip and get an **Extra resources** chip
of their own after the class video, resolved lesson → session → week like
notes and never on a piece of work. Unlike the other chips it does not show
greyed: most lessons are meant to have none. One item opens straight away; more
open the list. **Add extra** on a Teacher notes row pushes one, per batch like
any other note.

**Teacher notes are per batch.** They live on the curriculum, which every
batch of a programme shares, so a new intake used to open Week 1 and find
the last cohort's mentor's decks. A material now carries `batchIds`: the
mentor picks the batch at the top of the Teacher notes page, the push
goes to that batch alone (a mentor with one batch of the programme is never
asked), and a student is served only their own batches' notes — on Learning
(`GET /programs`, `/programs/:id`) and on the Assignments & Projects tab
(`attachWorkMaterials`). A note from before this carries no `batchIds` and
belongs to the batches that existed when it was added, so the September
cohorts kept everything and a November batch starts empty, with no
migration. The rule is `materialInBatch()` in
[utils/materialScope.js](server/utils/materialScope.js), proved in
`tests/materialScope.test.js`. Mentors and admins still get the whole
tree, because they save it back whole and a filtered tree would go back up
missing every other batch's notes. Removing a note from one batch's view
takes only that batch off it. What is NOT per batch: the ebook, the
`notesUrl` slots (an assignment's solution book is the curriculum's), and
notes an admin adds in the curriculum editor, which go to the batches that
exist at the time.

The student's **Teacher notes** chip lists everything at once — the
resolved `notesUrl`, then the lesson's, the session's and the week's
materials, deduped on url ([ReadingPicker](client/src/components/ReadingPicker.jsx)).
**Reading material** stays the admin's ebook alone: the ebook is the course,
the notes are what the mentor put up after class, and the two chips must not
blur into one list. An **assignment** — Kickstarter's `Assignment: …` lesson
(`isAssignmentLesson()`) or Generalist's `Weekly assignment: …` chapter
(`isAssignmentChapter()`) — lists only its own notes: its reading is the
brief and its notes the solution book, not the session's deck. The mentor's
page shows no row for an assignment chapter for the same reason.
One item opens straight into the reader; more than one opens the list; a
link that is not a PDF opens in a new tab rather than as a blank box in
the PDF reader. That list is the promise the mentor's page makes ("a file
for the whole week goes on the week"), so it must not be narrowed to the
lesson's own files.

**On a piece of work the two chips are called something else.** A
student opening an assignment is not looking for reading material and
teacher notes; they are looking for the brief they are marked against and
the solution book. So `materialLabels()` in [features.js](client/src/features.js)
renames the pair — **Assignment brief** / **Solution brief**, or **Project
brief** / **Project solution** — off `workKind()`, which reads the node
title (Kickstarter's `Assignment: …` and `P01 · …` lessons, Generalist's
`Weekly Assignment: …` and `Milestone Project N · …` chapters). Only the
words change: the same two slots, the same store, the same reader.

Renaming forces the resolution to be right, and it was not. A lesson
resolves lesson → chapter → module, so an assignment with an empty slot
showed the WEEK's ebook — harmless while it said "Reading material",
a lie the moment it says "Assignment brief". **A piece of work therefore
never resolves upwards**: its own file, plus the chapter's where the
chapter IS the work, and otherwise nothing. `No brief yet` is the honest
answer where a node has nothing, which is where the Generalist weeks past
the last authored ebook still sit. The same reasoning already kept the
session's materials off an assignment; projects are now in that exception
too.

**The same two chips are on the Assignments & Projects tab.** The brief
and the solution book are attached to the *curriculum* node while the
thing a student submits against is an `Assignment` row, which is per batch
and carries no media — so the brief was three clicks away in Learning →
Content from the tab where the work is handed in.
[utils/workMaterials.js](server/utils/workMaterials.js) closes that: it
matches an Assignment to its curriculum node **by title** — which is what
`syncCurriculumAssignments.js` matches on, so the two cannot disagree —
and hangs `briefUrl`, `solutionUrl` and `materials` on the row as it goes
out. Resolved at read time, never copied onto the row: the media is the
admin's and changes in the curriculum editor whenever they like, and a
snapshot would go stale without anyone re-running a script.

**Both chips show even with nothing behind them**, greyed, exactly as the
reader's do. The card used to drop the row when a piece of work had no PDF,
on the reasoning that a dead chip teaches people to ignore chips. That was
wrong: the four Kickstarter portfolio projects carried no file on the
lesson, none on the chapter, and a project never climbs to the session
ebook — so their cards showed no row at all, and the absence read as a
feature that had not been built rather than as a file nobody had uploaded.
`No project brief yet` is a fact a student can act on and an admin can act
on. The fix is always a PDF on the node, never a fallback.

[server/assets/curriculum-pdfs/](server/assets/curriculum-pdfs/) holds the
ebooks that ship with the repo, committed so a seed is reproducible off one
laptop. `CURRICULUM_PDF_RULES` in
[curriculumPdfAssets.js](server/utils/curriculumPdfAssets.js) maps a module
title prefix — optionally a session or a lesson prefix inside it — to its PDF;
the seed loads each into Mongo once (keyed on the content hash, so re-seeding
never duplicates a blob or moves a URL) and attaches it there if the slot is
empty. A lesson rule carries two files — the brief as reading material and
the solution book as teacher notes. Kickstarter has one assignment pair per
session, landing on every `Assignment:` lesson in it, and one pair per
portfolio project, landing on its `Pnn · …` lesson. **The project rules match
on the number alone**, because each PDF's own header declares it
("PROJECT 01 INSTRUCTIONS") while the words after the number no longer agree
with the tree: P01 is "Personal Research Agent" on the PDF against "Personal
AI Operating System" in `curricula.js`, and the four date themselves Day 5 /
7 / 9 / 10 against a four-session course. The files are attached and the copy
is left alone on purpose — renaming a lesson retires it and its progress (see
**Lesson ids are load-bearing**), so reconciling the two is a decision for
whoever owns the curriculum. A rule-mapped file lives
only where its rule puts it — a copy anywhere else is cleared — while files no
rule knows about are never touched. Nodes with no rule keep an empty slot,
which the lesson UI renders honestly as "No reading yet".

**Lesson ids are load-bearing.** Modules/chapters/topics are embedded
sub-documents, so a naive `p.modules = …` re-mints every `_id` and orphans the
three things keyed on them: `Progress.completedTopics`, `BatchLessonVideo`
(`batchId`+`topicId`) and `User.blocked.moduleIds`. That fails silently rather
than loudly — [progress.js](server/routes/progress.js) counts
`completedTopics.length` capped at the lesson total, so a student keeps a
plausible percentage (which gates the certificate) while no lesson renders as
ticked. `seed:content` therefore carries ids over for any lesson whose module +
chapter + title are unchanged, and prunes whatever is left dangling. Editing a
lesson **body** costs nothing; renaming a lesson, its chapter or its module
retires that lesson and its progress, which is the honest outcome. Any other
code path that rewrites `Program.modules` owes the same two steps.

### The AI Engineering Fellowship

**AI Engineering Fellowship - FDE** is the third programme: 12 weeks, 24 sessions
(Saturday and Sunday, 2 hours each), 6 cases, 12 assignments, 6 milestone
projects, transcribed from [docs/fde-fellowship/](docs/fde-fellowship/). The title
is the certificate sample's, and with the fallback in `segmentFor()` it gives the
sample's `MNLR-AIFEL-` code, so `certificates.js` needed no row for it.

It deliberately has the Generalist's shape (`WEEK n · …` → `S1 · Week n: …` →
`Weekly Assignment: …` → `Milestone Project n · …`), so the Learning page, the
class outline and the assignment sync read it unchanged: `generalistItems` builds
its work, and `seed:content` and the sync list it beside the other two. What it
adds is a `Case n · …` chapter opening each two-week block and a `Lab: …` chapter
in Weeks 1, 4 and 5. Neither is a hand-in, and neither is matched by the sync.

Rules a change here has to keep (`tests/fdeCurriculum.test.js`):

- **A project is one row, in its block's second week.** The syllabus counts six,
  so the Week A foundation checkpoint is a section of the project's Brief page,
  not a chapter or a seventh hand-in. Same reasoning removed the Start Here
  chapter: the handbook pages stay in the PDFs and Week 1 opens on Case 1.
- **Every row in the rail folds.** A chapter with no `description` renders as a
  permanently open label, so every chapter here carries a page.
- **Topic lessons carry the competency code** (`C001`–`C100`, `K01`–`K20`), and
  each topic is `[code, name, what it teaches, hands-on task]`; the last two come
  from the Index PDF, which is why there are two lessons per session.
- **The rubric rows sit first in `BY_TITLE`**, because `Milestone Project 2` and
  `4` mean a media kit and a capstone in the Generalist rows below them.
- **`Submit as:` is the last line of a project's Submission lesson.** The folder
  check reads from that line on, so the brief above it (Case 2's context says
  "images") cannot make a screenshot compulsory. Video is required only for the
  Week 10 assignment and Project 5, which ask for a recorded training.

Twelve weeks is also what showed the syllabus rail's old flaw: the open week was
a scroller of its own, and twelve headers crushed it to a sliver. The rail now
scrolls as one list, on every programme.

The syllabus says assignments are reviewed by a mentor and defended, while
auto-grading runs on every submission here too. That was a decision, not an
oversight: the AI grade stands until a mentor regrades. When ebooks arrive, a
PDF rule's prefix must be `WEEK 1 ·` and not `WEEK 1`, which `startsWith` would
also match on Weeks 10 to 12.

### Kickstarter v3: a work set per batch

The revised Kickstarter assignments ([docs/kickstarter-v3/](docs/kickstarter-v3/),
"v3.0, revised for Claude Free": 8 assignments + 4 projects) could not go on the
Learning tree, because the tree is shared and the September cohort was half-way
through the old 17 + 4. So they are a **work set**: rows defined in code
([utils/kickstarterV3.js](server/utils/kickstarterV3.js)) that a batch opts into
with `Batch.workSet = 'kickstarter-v3'` ([utils/workSets.js](server/utils/workSets.js)).
AI Kickstarter · Nov 2026 is the first; Sept 2026 stays on the curriculum's set.

- **A set's rows carry their own files.** `Assignment.briefUrl`, `solutionUrl`
  and `materials` (starter files, `kind: resource`) win over the by-title
  curriculum lookup in `attachWorkMaterials` (`withOwnFiles`); a curriculum row
  has none and resolves exactly as before.
- **The sync leaves a work-set batch alone**, or it would put the old 21 back.
  `createBatches.js` gives a new Kickstarter intake the set (`DEFAULT_WORK_SET`).
- **Learning still shows the old "Assignment: …" and "P01 · …" lessons**, so for
  a STUDENT whose batch in view is on the set, `scopeWork()` turns those lessons
  into a pointer to that session's v3 work, with no brief behind them. Ids are
  kept, so progress and the certificate's lesson count are untouched. A student
  in Sept and Nov at once keeps the Sept view: they still owe Sept work.
- **The documents are generated**, not hand-made: `node scripts/kickstarterV3Docs.mjs`
  renders every brief, solution book and starter file from the same rows the
  LMS gets ([scripts/kickstarterV3/](server/scripts/kickstarterV3/) holds the
  long-form copy), so a PDF and its card cannot disagree. The A3.1 worked
  example quotes numbers computed from the generated dataset.
- `applyWorkSet.js` removes only rows whose title is one of the curriculum's
  work titles AND that have no submission. Rules in `tests/workSets.test.js`.

### Generalist v2: A1–A6 on the Nivaas Stays case

The same mechanism carries the updated AI Generalist assignments
([utils/generalistV2.js](server/utils/generalistV2.js), key `generalist-v2`):
six weekly assignments, one fictional case company. AI Generalist · Nov 2026 is
on it and new Generalist intakes default to it; Sept 2026 is untouched.

- **Names.** The set's rows read `Weekly Assignment n · …` (once `A1 · …`,
  kept as `formerTitles`) and its projects `Project n · …`. The curriculum still
  says `Milestone Project n · …`; `curriculumTitleOf()` maps back for the PDFs
  and for showing one piece of work once across two batches.
- **The four projects are the set's own** (Receipts, The Monday Morning Test,
  Opportunity Radar, Ship to One: `genralist/new projects`). Each carries its
  brief and solution PDF from `assets/curriculum-pdfs/generalist-v2`, and takes
  over the batch's earlier `Project n · …` row in place (`formerTitles`), so a
  hand-in keeps its row. The old `Milestone Project n · …` chapters in Learning
  point at them, like the weekly ones.
- **The old work is gone for the batch.** In Learning each `Weekly Assignment: …`
  and `Milestone Project n · …` chapter takes the new work's name and brief, with
  the old files cleared and its id kept (`scopeWork`, students only). An old weekly row kept because someone handed in
  against it no longer resolves the old PDFs either (`dropOldFiles`,
  `curriculumFilesFor()` in workMaterials.js).
- **A1–A6 ship their PDFs too**, in the same folder. `deliverables` is each
  brief's "What to submit" box, and has to stay so: the rubric marks against it.
- **Resources are a folder.** The data packs (A1–A6, P2) live in
  `assets/curriculum-pdfs/generalist-v2/resources/<code>`, read off disk with
  their subfolders (`Assignment.materials[].folder`), so adding a file there is
  the whole change. The card shows a **Resources** chip beside the solution,
  only where there is something in it
  ([ResourceFolder](client/src/components/ResourceFolder.jsx)), with one button
  that zips the folder in the browser. Every `kind: resource` material goes
  there, on Kickstarter cards too; the solution chip keeps notes only.
- **Every new batch gets its programme's set.** `POST /batches` (the admin page)
  applies `DEFAULT_WORK_SET` as `createBatches.js` does. Jan 2027 was made on that
  page before this and opened with no work at all.

### Briefs & solutions, per batch

Admin → Programs → **Briefs & solutions**
([BriefsManager](client/src/components/BriefsManager.jsx)): pick a batch, then
upload, replace or remove the brief and the solution of each assignment and
project (`PATCH /assignments/:id/files`). It writes that batch's row only. A
slot touched here is listed in `Assignment.adminFiles` and is final: the
curriculum's file no longer shows through it and `applyWorkSet.js` leaves it
alone. Learning → Content still shows the curriculum's own files.

### Programme names

The programmes read **AI Kickstarter**, **AI Generalist** and **AI Engineering
Fellowship - FDE** on every screen,
and that text is data: `Program.title`, and the batch names built from it
("AI Kickstarter · Sept 2026"). A rename is therefore
`node scripts/renameProgrammes.js` (dry run; `--apply` with `CONFIRM_DB`),
not a UI change. Every lookup by title in the seeds goes through
`titleQuery()` in [utils/programmes.js](server/utils/programmes.js), which
matches the bare "Kickstarter" a database seeded before the rename still
carries — otherwise a seed on such a database would create a second
programme beside the first. Issued certificates keep the title they were
issued with.

### Test fixtures

`npm run seed:full` builds a complete mid-cohort world and is the fixture every
role flow is tested against. It **never deletes a User** — accounts are upserted
by email so logins survive reruns — and its randomness is seeded, so two runs
produce the same data.

- **Programmes** AI Kickstarter (38 lessons) · AI Generalist (22 lessons) — the real
  curricula, not placeholders (see below) — every lesson carrying a reading PDF,
  teacher-notes PDF and a class link.
- **Batches** one per programme, started 8 weeks ago, ending in 6 — so progress,
  overdue work and upcoming sessions all exist at once.
- **Mentors** 4. Three teach both programmes, one is Generalist-only, which is
  what makes the cross-batch RBAC refusals testable.
- **Students** 16 — 6 Kickstarter-only, 6 Generalist-only, 4 in **both** batches.
  Each batch therefore has 10.
- **Per batch** 13 sessions (9 past with attendance + recordings, 1 today,
  3 upcoming), 4 assignments + 2 projects spanning closed/overdue/open/not-yet-open,
  3 announcements.
- **Support** 3 tickets across the desk — one waiting on the team, one answered,
  one resolved — so each state is on screen without a wall of invented
  complaints burying what the screen is meant to show.
- Every student has graded work with feedback, attendance and partial
  progress. Deliberate edge cases are pinned, not random: one student per
  batch is at 100% (certificate path), one is failing (at-risk panel), and
  some submissions sit in `NEEDS_FIXES` / `PENDING_CHECK`.

**There are no quizzes.** The LMS had them (a builder, a Quizzes tab, a quiz signal in the at-risk score and the gradebook) and they were removed outright: the courses are graded on assignments and projects alone. The old `lms_quizzes` / `lms_quiz_attempts` collections are left in the database untouched, `resetForLaunch.js` and account deletion still clear them by name, and the bell hides any old "New quiz" notification.

**There is no forum.** Batch chat replaced it: a question several people share
is upvoted in the room rather than filed on a second board. The Forum tab, its
page, its routes, its `Doubt` model and the `Message` model of the group chat
that came before Ably are all deleted, and nothing reads their data: not the
admin Home, the weekly report or the cohort-health mail. The `lms_doubts` and
`lms_messages` collections are left in the database untouched; account
deletion, `resetForLaunch.js` and the demo scripts still clear them by name, the
way they clear the quiz collections. The bell hides old forum notifications by
their `/app/forum` link, since they share the `doubt` type with doubt sessions.

`npm run test:flows` then drives the real HTTP API as admin, mentor and student —
about 150 assertions covering both the happy paths and the RBAC refusals. It needs the
server running, and the API rate-limits login to 10/min/IP while the script uses
9, so leave ~60s between consecutive runs.

All seeded accounts share the password `Test@1234`; the admin keeps its own.

**[docs/TEST-ACCOUNTS.md](docs/TEST-ACCOUNTS.md) is the credentials sheet** — every
login, which batches they are in, and what state each student is in. It is
*generated* (`cd server && node scripts/dumpAccounts.mjs`) from the live database
rather than hand-written, so it cannot drift from the seed; regenerate it after
any seed change. [docs/screenshots/](docs/screenshots/) holds a verified UI pass
across all three roles.

## Architecture, briefly

- **All styling lives in one file**: [client/src/styles.css](client/src/styles.css)
  (~1900 lines). No CSS modules, no Tailwind, no styled-components, no second
  stylesheet. Components are classnames against this file.
- **Routing** is table-driven from [client/src/nav.jsx](client/src/nav.jsx):
  `navFor(role)` returns the dock tabs, `extraRoutesFor(role)` the drill-down
  routes. [App.jsx](client/src/App.jsx) maps both into `<Route>`s. Nav and
  routing cannot drift because they come from the same table.
- **RBAC is enforced twice**: server-side at the chokepoint (`requireAuth` +
  `requireRole` in [server/middleware/auth.js](server/middleware/auth.js)) and
  client-side by only mounting a role's own routes. Pages read the viewer with
  `useOutletContext()` and branch on `user.role`.
- **Every page is `lazy()`-loaded** behind the Suspense boundary in
  [AppShell.jsx](client/src/components/AppShell.jsx).
- **`api()` in [client/src/api.js](client/src/api.js) is the entire frontend↔backend
  link.** It retries network failures (not HTTP errors) and broadcasts
  `lms:blocked` so an admin block takes effect on the next request.
- **Data isolation rule**: this service touches only `lms_*` collections. The
  Atlas cluster is shared with the marketing site; never read or write `leads`,
  `orders`, or the marketing `users`.
- **Email** goes through `sendMail()` in [server/utils/email.js](server/utils/email.js)
  only — Resend (`RESEND_API_KEY`, free tier 100/day) first, SMTP second, the
  server console when neither is set. The automatic class and assignment
  reminders are the one exception: they ask for ZeptoMail by name (`via:
  'zeptomail'`), because they mail a whole cohort per class. Creating an account or resetting its
  password (users and batches routes) emails the credentials on the template in
  [server/utils/emailTemplates.js](server/utils/emailTemplates.js), which is the
  [docs/email-reference-enrollment-confirmation.html](docs/email-reference-enrollment-confirmation.html) layout with LMS copy; the response carries
  `emailed` so the admin UI can say whether it went out. The mail carries no
  images and no links to the marketing site — the LMS is a separate deployment
  and its mail must not depend on menler.in being up.

### The class review

After a class ends, the next time a student opens the LMS they meet
[ClassReviewGate](client/src/components/ClassReviewGate.jsx) — a full-screen
form (rating 1–5, pace, optional comment) over the whole app, cleared only by
answering. Every student in the batch is asked, not only those marked present:
the point is a complete picture, and the row records `attended` at the moment
of writing so an opinion from someone who watched the recording reads as one.

`GET /reviews/pending` picks the oldest class whose join window has closed and
which started *after* the student joined that batch, so a student enrolled
mid-course is not met by a wall of forms for classes they never saw. That is
the **enrolment** date, not the account's: an account made on the Students page
and put into a batch a week later, or a student added to a second cohort, owed
every class in between while the gate counted from account creation. Adding a
student to a batch stamps `User.batchJoins` once ([utils/enrollment.js](server/utils/enrollment.js));
removing them clears it, so a re-enrolment starts again. A membership with no
stamp predates the field and falls back to account creation —
`node scripts/backfillBatchJoins.js` stamps those from the first class the
attendance sweep wrote them a row for, since the sweep only rows students
enrolled when a class closes. Rules in `tests/enrollment.test.js`.

**A mentor sees their own classes' reviews, never a name.** The admin's
**Feedback** tab and the mentor's are the same page
([pages/admin/Feedback.jsx](client/src/pages/admin/Feedback.jsx), branching on
the viewer's role); `GET /reviews` serves an admin everything and a mentor only
the batches they are assigned to, with the student's name and email stripped.
Session carries no mentor, so the batch is the link — two mentors on one batch
share its feedback. The anonymity is what is left of the older rule that
mentors saw none of this: a mentor cannot improve without reading their own
scores, and a student who thinks their mentor can see their name writes the
review they think is safe. A batch id typed into the query string is
intersected with the mentor's own batches, so it widens nothing.

### The admin Home

One filter over the whole page: all batches, or one
([pages/admin/Home.jsx](client/src/pages/admin/Home.jsx)). `GET
/stats/admin-dashboard` sends **a block per batch** — who was marked in each
finished class, who handed in each piece of work, each class's rating — and
the page adds up whichever blocks are in scope. Nothing is pre-totalled on the
server, so the headline figures (students, attendance, hand-ins, class rating)
and the grid under them are the same rows counted twice and cannot disagree. A
student in two batches is one person in the "All batches" count.

Under the figures: **Today** (next class, hand-ins awaiting review, open
tickets, scheduled mail, each a link to where it is dealt
with), **attendance by class**, the **engagement grid** (students down the
side, classes and handed-in work across the top) and **hand-ins by
assignment**. A class appears once it is over, and a piece of work becomes a
grid column once anyone has handed it in: the curriculum's set carries no due
dates, so a column per assignment would read as "missing" about work nobody
has been asked for. Last on the page is **last seen on the LMS**: active
this week, gone quiet for seven days or more, and never opened it, the last
two by name (`lastActiveAt`, stamped on any request a student makes).

The at-risk panel is off this page on purpose (the mentor Home keeps it). It
scores on due dates this course does not use; the grid shows who
has gone quiet as plain facts instead.

### One account, one device

A seat is one person's, and that is enforced in two independent places.

**Sessions.** Every sign-in writes a row to `lms_device_sessions` and both
tokens carry its `sid`; `requireAuth` refuses a token whose row has been
revoked, which is what makes a stateless JWT revocable at all. Signing in on a
new device closes the others, so the old one stops on its *next request* rather
than when its 8h token expires. `LMS_SINGLE_SESSION` picks the manner —
`warn` (default: 409 + "used on another device", the client offers the
takeover), `strict` (newest wins silently) or `off` (rows kept, nothing
revoked). The client sends `X-Device-Id`, a random per-browser id, so re-signing
in on the *same* browser renews its own row instead of prompting you about
yourself. A refresh whose session was revoked is refused too, or the takeover
would quietly undo itself within eight hours. Tokens minted before this existed
carry no `sid`: they are honoured and adopted into a session on their next
refresh, so shipping it was not a mass logout.

**The watch lock is dormant.** It is claimed where the VdoCipher OTP is minted,
and VdoCipher is currently switched off (see below), so nothing claims a lease
today. All of it still works and comes back with the flag.

**The watch lock.** `lms_playback_leases` holds one row per user with the user
id AS the `_id`, so "only one watcher" rests on primary-key uniqueness rather
than a read-then-decide race. It is claimed where the VdoCipher OTP is minted —
the OTP is what actually unlocks the video, so a client-side check would be
advisory — and held by a 20s heartbeat against a 70s lease, so a closed lid
frees it without a student losing their place to one bad connection. Separate
from sessions on purpose: two tabs share one session, and relaxing the takeover
rule must not unlock the video.

Anything that invalidates an account (password reset or change, an admin block)
closes its sessions and drops its lease.

### Lesson video: Drive links, not VdoCipher

`VDOCIPHER_ENABLED` in [client/src/features.js](client/src/features.js) is
**false**. Nothing is deleted — the player, the library picker, the per-batch
`BatchLessonVideo` mapping, the OTP endpoint and the watch lock are all still
there and all still tested — because "we're on Drive for now" is a commercial
decision that can reverse, and deleting a working integration to get it off the
screen means rebuilding it from git history later. `VITE_VDOCIPHER_ENABLED=true`
brings it back.

While it is off, a lesson's video is a link a mentor pastes: the lesson's own
**Lesson video** field, or the **Class link** (the recording of the live
session). The student's video chip lights for either, because nobody cares
which box it was typed into, and opens it in a new tab.

A Drive share link is an HTML page, not a media file, so it must never reach a
`<video src>` — that renders a black box and a decode error.
`isDirectVideoFile()` is what decides: real media files (`.mp4`, `.webm`, …)
play inline, everything on Drive/YouTube/Loom/Dropbox gets a hand-off card that
says where it is about to send you. Drive is deliberately not iframed either;
that breaks the moment the folder's sharing changes.

The failure mode to know about: a Drive link works for the admin who uploaded
it and silently shows everyone else a request-access screen. The sharing has to
be **Anyone with the link → Viewer**, which the editor says next to the field.

**A class Drive belongs to a batch.** `classLink` sits on the curriculum, which
every batch shares, so a November student opened September's recordings, and a
link posted for November would have replaced September's.
`Batch.classDriveUrl` settles it ([utils/classLinks.js](server/utils/classLinks.js),
`tests/classLinks.test.js`): `null` keeps the curriculum's link (the cohorts from
before this), `''` is its own with nothing posted yet, a URL is its own and opens
on every class lesson. The admin sets it under **Class recordings** on the batch
page, or from the curriculum editor opened through a batch's **Lesson videos →**
(`BatchDriveField`, the same value). That second door matters: it is where an
admin goes to set one cohort's recordings, and it used to offer only the lesson's
shared class link, so a November folder typed there did nothing for November
(its `''` wins) and replaced September's recording on that lesson. A batch created from now on starts at `''`, so a new intake inherits
nothing. The curriculum's link still marks WHICH lessons had a class, so a
programme whose lessons carry none (the Fellowship, today) shows a batch's Drive
nowhere until they do. Only students are filtered, for the same reason as teacher
notes. The two Generalist cohorts were split by
`node scripts/separateGeneralistDrives.js` (dry run; `--apply` with `CONFIRM_DB`).

### A student in two batches

A September student can be given November too: enrol them on the batch page
and keep them in September. **Never remove them from September**, because their
submissions hang off September's rows and would look unsubmitted.

**The dropdown beside the programme's name in Learning**
([BatchSwitcher](client/src/components/BatchSwitcher.jsx)) appears for a student
in two or more batches, and is how a student in two programmes moves between
them too. The same dropdown sits at the top of Home, labelled **Your batch**,
above the class card it changes; both write the one choice, and every other
page reads it. The choice lives in the browser
and travels as `X-Active-Batch`, a preference and not a permission: it is only
matched against the student's own batches, so a stale id falls back to the
newest intake rather than refusing or widening anything. Nothing is passed
page to page; switching remounts the page and the next requests carry it.
`activeBatchId()` and `viewBatchIds()` in [utils/access.js](server/utils/access.js)
apply it, and `GET /batches` returns the server's answer so a page never has
to work out the default for itself.

Follows the dropdown: classes, the Home class card, notices, attendance,
teacher notes and the class Drive. **Does not**, on purpose: assignments
and projects, grades, class reviews owed, doubt sessions, notifications, chat
(already one room per batch) and search. A new thing that a batch owns uses
`viewBatchIds(req)`; anything a student owes or has handed in stays on
`myBatchIds`, or switching would hide it.

**Except where the two batches set different work.** Sept Generalist is on the
curriculum's set and Nov on `generalist-v2`, so a student in both saw the union
(the old six and A1–A6 together). `setWorkInView()` narrows the Assignments tab
to the work set of the batch in view, for that programme only; anything they
handed in shows from either side, except what a set `retired`s: the old weekly
rows are off the Nov Assignments tab even for who handed them in (grades stay
on the Grades page). Batches on
the same set behave exactly as before. The staff side follows: `GET
/assignments?batchId=` (the batch page, Briefs & solutions) leaves a batch's
retired rows out and says how many; `&retired=1` lists them marked `retired`,
behind the batch page's "Show N old assignments", for the grades on them. The
weekly report leaves them out too.

**Each piece of work shows once.** Every batch has its own row per title, so
`onePerWork()` ([utils/studentBatches.js](server/utils/studentBatches.js)) keeps
one per title per programme: the row holding their work, else the newest
batch's. Nothing is copied, so a grade stays in the batch it was given in, and
a new hand-in lands on the newest batch for that batch's mentors. Rules in
`tests/studentBatches.test.js`. In the mentor's and admin's views of the other
batch that student still reads as not having handed in, because there it is true.

### Forgotten passwords

Three steps on the login page itself: `POST /auth/forgot` mails a six-digit
code, `POST /auth/verify-otp` trades a correct code for a one-time ticket, and
`POST /auth/reset` spends the ticket. **The code is emailed; the ticket never
is** — six digits is only safe while it is short-lived and guess-limited, so
all it buys is a proper 256-bit token, which is what authorises the change.

Codes are stored as salted hashes and compared in constant time; five wrong
guesses burn the code, counted on the **account** so spreading the guessing
around buys no more of them; `/forgot` is limited per recipient as well as per
IP, or one IP limit still allows mail-bombing one person. A wrong code and an
address with no account get the identical reply, so this never becomes the
enumeration oracle `/forgot` deliberately isn't. Asking for a new code voids
any ticket already issued, and a reset clears `mustChangePassword` — they just
chose their own password.

**The mail carries no link and no button**, which is why `shell()` treats `cta`
as optional. A password-reset email is the most impersonated message there is,
and one that never asks you to click anything cannot train its readers to click.

### Webinars

Masterclasses, scheduled by an admin and open to **everyone** — they carry no
batch, because a guest session is worth the same to either cohort. All three
roles share [pages/mentor/Webinar.jsx](client/src/pages/mentor/Webinar.jsx);
only the scheduling form is gated on `role === 'admin'`. The page splits
upcoming from past, since a learner arrives asking "what's next and how do I
get in", not "what happened in July".

**The whole row is the link.** A masterclass card has one obvious purpose —
join it while it is ahead of you, watch it once it is behind you — so the card
opens that one thing wherever you click it, rather than making you hit a word
on the far right. It is a real `<a href>` stretched across the panel by an
overlay (`.row-link` / `.list-row.is-linked` in
[styles.css](client/src/styles.css)), not a div with a click handler, so
middle-click, ⌘-click, "copy link address" and the focus ring all still work.
A second action (Slides next to a recording) is raised above the overlay and
keeps its own click.

Scheduling one notifies **every student and nobody else**, and so does the
**recording** appearing — the one edit worth interrupting people for, and only
on the transition from absent to present, so re-saving a link stays silent.
Nothing else about an edit notifies. Before this the webinar existed only for
whoever thought to open the tab, and students had no tab at all. Mentors and
admins read the same list on the same tab; what they do not get is the bell. A
mentor hears about a masterclass from the admin who booked it, and a push they
did not need is what teaches them to stop reading the ones they did — so
`audience()` in [routes/webinars.js](server/routes/webinars.js) is students
alone, with no batch filter, because a masterclass has no batch.

**A masterclass carries a list of resources, not one more slot.** The deck,
a cheat sheet, a prompt pack: `Webinar.resources` is `{url, name, addedBy,
addedAt}`, the same two shapes a curriculum node's `materials` takes — a PDF
in our store, or a pasted link. A list rather than a second field beside
`pptUrl`, because a session hands out more than one file and an admin should
not have to pick which one the tab is allowed to show. An admin adds them from
the row itself (**Add resources** → `POST /webinars/:id/resources`, multipart
`files[]` or `url`+`name`; `DELETE …/resources/:rid` takes one off), and the
uploads go through the **same hash-deduped store as course PDFs**
(`storeCurriculumPdf`), so a deck that is both a lesson's reading and a
masterclass resource is stored once — which is also why deleting one here
never deletes the bytes. Every upload is checked for the `%PDF-` header, not
the type the browser declared.

Everyone sees the list; only an admin sees the button on a masterclass with
nothing on it yet, because a chip that opens an empty drawer teaches people to
stop pressing it. Resources are never the card's `row-link`: a card that opens
a cheat sheet when you meant the recording is worse than no shortcut. And
adding one **notifies nobody** — the recording is the single edit worth
interrupting people for, and a bell per file is how the bell stops being read.

**A file that belongs to no one masterclass goes on the shelf.** Under the
two lists is a **Resources** section — `lms_webinar_resources`, served by
`GET /webinars/shelf` with `POST`/`DELETE /webinars/shelf/:rid` for the admin
— for the playbook or template pack that came from everywhere or nowhere.
Filing such a file under a session it was never part of is a guess a student
then has to reverse, and there is no session to guess at. The shelf routes are
declared BEFORE `/:id/resources`, so "shelf" is never read as a webinar id,
and both paths share `uploadError()` and `validateResources()` so they cannot
drift apart on what they accept. The section is hidden when the shelf is empty,
except for the admin, who is the one who puts the first file up.

**Both open in Menler's own reader.** A stored PDF is a button that opens
[FileViewer](client/src/components/FileViewer.jsx), the same reader course
PDFs use, so a student stays on the page they were on; `opensInReader()` from
[ReadingPicker](client/src/components/ReadingPicker.jsx) is the rule, reused,
so a link that is not a PDF opens in a new tab rather than as a blank box. The
reader keeps its "Open in new tab" escape here (`allowNewTab`) — a masterclass
hand-out is not course material to be withheld. `ResourceList` in
[Webinar.jsx](client/src/pages/mentor/Webinar.jsx) is one component for the
card drawer and the shelf, so the two cannot disagree about what a resource
looks like or how you attach one.

**The four recorded masterclasses are an archive, not a schedule.** They ran
before the LMS existed, so there is nothing to book — only past rows carrying
their Drive recording, which is what "Past masterclasses" is for.
`node scripts/addMasterclassRecordings.js` (dry run; `--apply` with
`CONFIRM_DB`) puts them in, matched on title so a re-run adds nothing and
notifies nobody, and sends students **one** notification for the batch rather
than one per recording. The recordings live in the team Drive folder shared
*Anyone with the link → Viewer*; a Drive link shared any other way works for
the admin who uploaded it and silently shows every student a request-access
screen. Their dates are the day the recordings were filed, an hour apart so the
archive has a stable order — change them in the script and re-run if the real
session dates turn up.

### Doubt sessions

An admin announces one from the **Doubts** tab: a programme, which of its
cohorts, a date, a window (7–10 pm in 30-minute slots by default) and the
write-up. That pushes an in-app notification to every invited student pointing
at `/app/doubt-session`, where they give a name, pick a slot and say what they
want cleared. The booked sheet — every slot, the free ones included — is on the
same admin tab, with the question each student wrote.

**The push is never automatic.** There is no recurring rule that fires every
Wednesday by itself: a notification nobody chose to send is one that goes out
the week the session was cancelled, and students stop reading the bell after
the second of those. **Push again** sends a reminder, and every push is counted.

**One student per slot rests on a unique index**, not on a check
([models/DoubtBooking.js](server/models/DoubtBooking.js): unique
`{sessionId, slotAt}` and `{sessionId, studentId}`). Two students tapping 7:30
in the same second both read it as free — only the index can settle it. The
loser gets a 409 carrying the *refreshed* grid, so they pick again from what is
actually free rather than from what was free when the page loaded. The second
index makes a booking MOVE in place instead of accumulating, so nobody quietly
holds three slots of a six-slot evening. Same reasoning as the playback lease.

**The meeting link is per booking, not per session.** A slot is one student
in the room, so the admin makes the Meet *after* they can see who booked it
and sends it on that student's row of the booked sheet
(`PATCH /doubt-sessions/:id/bookings/:bookingId`, admin only). It notifies
that student and nobody else, it can be re-sent, and `notify: false` fixes a
typo quietly. The create form's `joinUrl` is still there for an evening that
runs on one shared room — it is announced to the whole cohort before anyone
has booked, which is exactly why it cannot be the one-to-one link. The link
lives on the booking, so a student who moves from 7:30 to 8:00 keeps it, and
the student's page prefers their own over the session's.

**Closing the booking is not cancelling the session.** Once the admin has
the sheet they are going to make the Meets from, **Close booking** on the
session card freezes it (`bookingsClosedAt`, set through `PATCH
/doubt-sessions/:id` with `bookingsClosed`): no new slot is claimed and no
booking moves, while the evening stays on and everyone who booked keeps
their slot, their question and their link. Cancelling, by contrast, pulls
the whole thing from every student's view. It is a flag rather than an
emptying of `slotsAt`, because a closed session must still show a booked
student their own slot, and **Reopen booking** answers "fit one more in"
without re-announcing anything. Giving a slot back outlives the close — a
freed slot is something the mentor can act on, where holding someone to a
slot they cannot attend only buys an empty chair nobody was warned about —
and the student's page says before they press it that it is one-way.

**What they attach lasts one evening.** A doubt is usually easier to show
than to write, so a booking carries up to three files (5 MB each: screenshots
— PNG/JPG/GIF/WebP — a PDF, Word/Excel/PowerPoint old or new, or a text or
code file such as `.py`, `.ipynb`, `.csv`), and the admin opens them from the
booked sheet before the call. The box is on the booking form itself: picks
made before there is a booking are held in the browser and uploaded the
moment "Book this slot" succeeds. Office files are recognised from their bytes
(zip part names / OLE stream names) and refused if they carry a VBA project,
since the admin opens them in Office; text is the one type taken by extension,
and only if the bytes are NUL-free UTF-8, and is served as `text/plain`. The
stored name is given the extension its bytes deserve (`attachmentName()`), and
a file the browser cannot show downloads under that name rather than as a
nameless blob. Students only: the files travel one way, which is what
makes deleting them at the end coherent.

They are deleted, and that is the feature rather than housekeeping.
`utils/doubtAttachmentSweep.js` runs at boot and every 15 minutes and clears
every booking whose session finished more than **two hours** ago; cancelling a
session and giving a slot back drop theirs on the spot. The grace exists
because the grid says a 9:30 slot ends at 10:00 while a session running twenty
minutes over is a normal evening — sweeping on the dot would take the
screenshot off the mentor's screen mid-call. Not `bookingsClosedAt`: closing
booking freezes the sheet while the evening is still *ahead*, which is exactly
when the mentor is reading these files to prepare. The rule is exported as
`attachmentsExpired()` and proved in `tests/doubtAttachments.test.js`, because
both ways of getting it wrong are silent.

They deliberately do **not** go through `storeCurriculumPdf`. That helper
deduplicates on the content hash so one ebook on twenty lessons is one row —
right for course material, and fatal here: a shared row cannot be deleted when
one session ends without emptying whatever else points at it. So a doubt
attachment is always its own `FileAsset` (`kind: 'doubt-attachment'`, `hash`
left empty on purpose) and is deleted outright. The bytes are sniffed rather
than trusted — the sniffed type is what `GET /uploads/:id` later serves it back
as — and that route lets only the owner and an admin fetch one, never the rest
of the cohort.

A taken slot shows the student only the word "Taken". Who booked 7:30 is the
admin's business; a public register of who has doubts is how you stop people
admitting they have any. The client resolves the slot instants, because
"Wednesday, 7 to 10" is a fact about the admin's calendar, not the server's UTC
clock. Cancelling a session pulls it from every student's view but keeps the
bookings as a record of what had been asked.

### Chat

One room per batch ([pages/Chat.jsx](client/src/pages/Chat.jsx)), a dock tab
for all three roles. **Everyone in a room posts**: students in their batches
(finished ones too), mentors in the batches they teach, admins in all of them,
with a "Mentor" / "Menler team" tag. Text and links only (attachments are
version 2, planned on Cloudflare R2, never on M0). Reply (the quote travels in
the message's `metadata.replyTo`; the name shown is looked up by id, never
taken from it), edit your own message for 15 minutes, delete your own, copy,
emoji in the composer and as reactions. A reaction chip names one or two
people and counts past that. **Upvote** is a reaction too (Ably `distinct`, name
`upvote`), drawn apart as an arrow and a count, first in the row; it is what
the Forum's like was for. Nobody upvotes their own message, and upvotes count
against a student's 100 reactions a day.

**Ably Chat carries all of it** (`@ably/chat` on the client): messages, history,
typing, who is online, reactions, edits and deletes travel between the browser
and Ably and never touch this server or its database. The database is an Atlas
M0 (100 ops/sec, shared with the marketing site) and chat is the one feature
that would otherwise poll it all day.
[routes/chat.js](server/routes/chat.js): `GET /chat` lists the viewer's rooms
with the names behind each member id (Ably only sees ids); `POST /chat/token`
signs a 30-minute Ably token for exactly those rooms, offline, with
`ABLY_API_KEY`, carrying only the `-own` update/delete rights; `GET /chat/stats`
(admin) is the **Chat usage** panel on the admin Home, Ably's own figures
against the free package, cached five minutes. A block, a second-device sign-in
or a removal from a batch takes the room away when the token next renews. The
key needs Publish, Subscribe, Presence, History, Channel metadata, Annotation
publish/subscribe, Update own, Delete own and Statistics: Ably cuts every token
down to the key's rights, and a missing one shows as a room that will not open.

**The unread dot** on the Chat tab ([chatUnread.js](client/src/chatUnread.js))
holds no connection: while the tab is visible it asks Ably's REST API for the
newest message of each room every two minutes, and the Chat page stamps what it
has shown as seen (localStorage, per room). A live connection on every page
would spend the free package's 200 connections on people reading a lesson.

The rate limit (one message a second, five per ten seconds, 1000 characters) is
in the page: typing is a publish, so the token has to carry publish and the
server cannot sit in the path.

**Retention.** Ably Chat keeps a room 30 days and has no early purge, and a
deleted message is hidden, not wiped. The page asks for the last 21 days only,
so students see three weeks. One Ably connection exists while the Chat page is
open and none otherwise.

**Testing it locally.** `npm run dev:test` runs the dev server on `menler_test`
(`server/.env` is the live database, and a test message on live lands in a room
real students read).

### Support

A student reports something broken — a dead link, a login that won't hold, a
wrong receipt — and an admin answers it. A **thread**, not a form: the answer
to "I can't open the recording" is usually a question, and a ticket that cannot
hold the second message pushes the conversation onto WhatsApp where nobody else
can see it.

Deliberately not the Forum. A doubt about the course belongs to the cohort; a
problem with your own account, your payment or your access belongs to you and
the admin, and a public board is where people stop reporting them. Mentors see
none of it — [routes/support.js](server/routes/support.js) is `requireRole('admin')`
on the desk, and a mentor cannot read, reply or close.

**Where it lives is the whole design question.** The student dock is six tabs
and they are all used weekly; support is used the day something breaks. So it
is *not* a tab — it sits in the account menu next to "Change password" (where
people look for help), in ⌘K, and on the notification that a reply has landed.
The admin's side *is* a tab, next to Doubts, because for an admin the queue is
the job. See `extraRoutesFor('student')` in [client/src/nav.jsx](client/src/nav.jsx).

`status` is derived from who spoke last, never set by hand: admin last →
`answered`, student last → `open`, and `resolved` only when an admin closes it.
A student reply reopens a resolved ticket, because "that didn't work" must not
land in a closed folder. The admin's queue therefore cannot disagree with the
thread, and it defaults to *everything* rather than to the open ones — a ticket
answered last week and never followed up is the one most likely to have been
dropped, and a queue that hides it is how it stays dropped.

Both sides are told: raising a ticket notifies every admin, a reply notifies
the other party, and resolving notifies the student — from their side a ticket
that was settled and one that went quiet look identical. New tickets are capped
at ten an hour per student: not a security control (support is the one place a
person in trouble is *meant* to be able to shout) but a jammed submit button
fires forty in a second.

### Mail

An admin writes a mail once, picks the batches it goes to, and says when —
one time, or several in the same day. The **Mail** tab
([pages/admin/Mail.jsx](client/src/pages/admin/Mail.jsx)) is two panes:
compose, and what is scheduled or sent. Admin only, end to end —
[routes/mail.js](server/routes/mail.js) is `requireRole('admin')` on
everything; a mentor reaches students through the classroom, not a mailer.

**The admin owns the subject and the body. Nothing else.** The body includes
the greeting: there is no automatic "Dear <first name>," on these mails,
because a cohort mail opens "Hi all," and the shell's greeting stacked on top
read as two (and the preview, rendered for the admin, said "Dear Menler,").
`{{first_name}}` is there for a mail that wants one. The banner, the help
line, the signature and the footer are the same shell every account mail is on (`shell()` in
[emailTemplates.js](server/utils/emailTemplates.js), via `broadcastEmail()`),
so a reminder typed on a hurried Friday still reads as the company that sent
the welcome mail. The body is plain text: blank lines split paragraphs, a bare
URL becomes a link, and markup is escaped rather than honoured, because an
admin pasting from a doc is how a mail ships with half a table in it.
`{{first_name}}`, `{{name}}`, `{{email}}`, `{{batch}}` and
`{{programme}}` (`PLACEHOLDERS` in
[utils/mailCampaigns.js](server/utils/mailCampaigns.js)) are filled per
recipient; `{{batch}}` is the batch the mail was *sent through*, so a student
in both cohorts picked via Kickstarter reads "Kickstarter". There are no
saved templates on purpose: **Reuse** on any past mail refills the form,
which is the whole of what a template did without a second list to tend.
Three worked examples (`EXAMPLES` in Mail.jsx) fill the form so a first test
needs no writing; they live in the client, not the database.

**One row per send time.** A compose with three times is three
`MailCampaign` rows with the same copy (`POST /mail/campaigns` takes
`sendAts[]`, up to twelve, deduped and sorted). Each has its own status and
counts, so "the 9 am one went, the 6 pm one is waiting" is a fact the list
shows, and each can be reworded, sent early or cancelled on its own.

**The row is the schedule.** There is no timer object: `startMailScheduler()`
wakes every minute (and at boot, so a Render instance that slept through a
send time sends the moment it wakes) and claims any `scheduled` row whose
`sendAt` has passed with one atomic status flip to `sending`. Two instances,
or a restart mid-run, cannot send a campaign twice. A row still `sending`
thirty minutes on was interrupted and is closed as `failed` with a note
rather than re-run — whoever was reached was reached, and running it again
would double them up. "Send now" and anything due inside thirty seconds run
in the request itself, so *now* means now. `sendAt` is resolved on the
admin's own clock and sent as an instant, like classes and doubt sessions.

The audience is resolved **at send time**, not at scheduling: a student
enrolled tonight gets Friday's mail. It skips accounts blocked from the LMS
and students blocked from that batch, and a student in two picked batches is
one person and gets one mail. The compose form shows the same count through
`GET /mail/audience`. Sends are paced at 600 ms apart on Resend, whose free
tier refuses more than two requests a second and caps at 100 mails a day —
the form says so past ninety recipients, and it counts every time picked,
since three sends to thirty students is ninety mails. A **test** goes to any
address the admin types, remembered in the browser (ten an hour), and the **preview** renders the real shell
in a sandboxed iframe, so the placeholders are checked before, not after.

**Attachments** upload the moment they are picked (`POST /mail/attachments`,
multipart `files[]`) and the campaign keeps only `{fileId, name, size}`, so a
mail scheduled for Friday carries its files without anyone's browser staying
open. The bytes are `FileAsset` rows of kind `mail-attachment`, hash-deduped
like course PDFs and readable by an admin only. Up to five files and **10 MB
together**, because every recipient gets every byte and Resend refuses a
message over 40 MB after base64. PDFs, Office files, images, CSV, text, Markdown and zip
only, and a `.pdf` must carry the `%PDF-` header. Every file is loaded once per
run and sent to everyone; one that has gone missing **fails the run** rather
than sending a mail that says "attached" and isn't. Removing a campaign, or
dropping a file on edit, deletes the stored file unless another campaign (a
Reuse) still points at it, and the scheduler clears unsent uploads older than
a day once an hour.

A scheduled mail can be edited, sent early or cancelled; a sent, failed or
cancelled one is history and can only be reused (which refills the form) or
removed. The per-address failures are kept on the row and listed on the card.

### Showcase (Kickstarter)

A Kickstarter student can put something they built in front of their cohort:
Learning → Assignments & Projects → the **Showcase** pill
([components/Showcase.jsx](client/src/components/Showcase.jsx)). An entry
must say three things: a **title**, **what they built** and **why they built
it**. Live links (up to 5), a Google Drive link and files (up to 5, 10 MB each)
are optional, because what a piece of work needs depends on the work. The form
does not ask which assignment or project an entry grew out of; the API still
takes an optional `assignmentId`, and an edit keeps one already set.

**It is not a Submission** ([models/Showcase.js](server/models/Showcase.js),
`lms_showcases`). Nothing here is graded, Drive-checked or AI-reviewed, and
most of what a student wants to show was never set as homework.

**Kickstarter only, decided on the server.** `GET /showcases` answers
`eligible: false` for anyone outside a Kickstarter batch (by programme title),
and the client hides the pill on that answer. A Generalist batch's page
shows no panel either.

**The cohort sees every entry, and only the author edits it.** That is the
point of a showcase. The batch's mentors and the admin see the same list
read-only on the batch page (`ShowcasePanel` in BatchWorkspace) and can
**Remove** an entry. Files are their own `FileAsset` rows (`kind:
'showcase-file'`, the bytes sniffed with the doubt attachments' rules, `hash`
left empty), so deleting an entry, or dropping a file from it on edit,
deletes the bytes. `GET /uploads/:id` serves one to anyone who can see the
batch the entry was posted to, and to nobody else. Links are http(s) only,
since every one is rendered as an href in a classmate's browser.

### Jobs

A **Jobs** tab for students and admins ([pages/Jobs.jsx](client/src/pages/Jobs.jsx));
mentors get none. It reads the feed skeo-job-pipeline scrapes every morning,
on the pipeline's **own** Atlas cluster through a second, read-only
connection ([jobsDb.js](server/jobsDb.js), `JOBS_MONGODB_URI`). The LMS still
only touches `lms_*` on its own cluster: the feed is not ours, and hand-posted
openings live in `lms_job_postings` instead, so a bug here cannot damage data
Skeo also reads. Unset, the tab shows hand-posted openings and says the feed
is not connected; nothing else is affected.

**It is 2,000 jobs, not the feed.** The feed holds ~35,000 live listings; Skeo
shows all of them. Menler shows the 2,000 that best fit what it teaches, fifty
a page, and every filter narrows *within* the 2,000 rather than reaching back
into the rest. [utils/jobShortlist.js](server/utils/jobShortlist.js) picks them:

- **Split by level first.** `LEVELS`: internship 23%, entry 24%, mid 26%,
  senior 27% — 460 / 480 / 520 / 540, exact. A job whose level is
  `unspecified` is never on the board, so the level menu adds up to 2,000.
  Each level is filled lane by lane on its own (below). A lane short of jobs
  gives its places to the rest of the same level; only a level short of jobs
  altogether gives places to other levels. Hand-posted openings take the place
  of the last feed job at their own level (`makeRoom`), so the split holds.
- **Syllabus first.** The pipeline stores four scores per job. Skeo sorts on
  its rankScore, which weights relevance last (0.12) and so ranks an
  entry-level customer-service walk-in above an AI automation role. Menler
  recombines the same four with relevance at 0.45. Nothing is recomputed from
  text, so it can never disagree with the pipeline about a posting.
- **Lanes, so it is not all AI.** It was once 300 on one relevance gate, and
  came out nearly all AI and ML: the syllabus vocabulary is AI vocabulary, so
  a product manager or a founder's office intern scores low however good a
  first job it is (4 and 18 cleared the gate, against 539 AI roles). Now each
  kind of job has a lane (`LANES`) with a share of each level and its own
  relevance bar: AI 30% at relevance 30 plus a matched term, freelance 15%,
  product and founder's office 8% each with no bar (their titles decide),
  then full stack, data, design, marketing, content at 15 and sales and
  operations at 10. Inside a lane the Menler score still orders, so the
  AI-flavoured marketing role beats the plain one; an explicit lane title
  ("Founder's Office Intern", "Associate Product Manager") gets +15. A lane
  short of its share is topped up from the best of the rest, and the lanes
  are interleaved so page one is a cross-section, not the top of one lane.
- **Gates, then exclusions.** indiaFit ≥ 40 for every job; achievability ≥ 30
  for internship and entry only (mid and senior score low on it by definition,
  and their quota does the work). Then out go titles needing a foreign language ("Spanish Search
  Quality Rater"), senior titles the score missed ("AVP", "Director", "Head
  of"), adult, betting and deepfake gigs, titles that are only a
  topic ("generative AI"), and non-Indian roles whose location names a place
  (`isTiedAbroad`). That last one mattered most: 61 of the first 300 were
  "remote" with a location of "Portland, OR, US" or "Hong Kong, Singapore,
  Taiwan", which the pipeline scores as remote-unstated. An abroad role now
  counts as open only when its location says "Remote", "Anywhere" or
  "Worldwide" and nothing else; "Remote, US" does not pass.
- **De-duplicated and capped.** The same title at the same employer is one
  job, kept at its best score. At most five per employer, with all unnamed
  employers sharing one cap, because the raw top 300 gave 45 slots to listings
  naming no employer. Those also lose eight points: a student cannot check who
  they would work for, so one should not open the board. The exception is a
  marketplace (`MARKETPLACES`): a Freelancer.com gig never names its client,
  so each gig is its own employer, carries no penalty, and its card says
  "Client on Freelancer.com". Without that, 3,000 gigs shared five slots.

Measured after all of it (20 Dec 2026, from 22,685 candidates): 2,000 exactly at
460 / 480 / 520 / 540, 1,925 in India, 1,556 employers, AI 437, 741
early-applicant jobs leading the board. Freelance fell to 77 (from 151 on the
old 1,000): most gigs carry no level, and unspecified is off the board. `npm run test:jobs` covers every
rule without a network or database.

The shortlist is cached for ten minutes: the feed changes once a day, and a
student paging through forty pages should see one consistent list. The admin's
hand-posted openings lead page one and **count toward the 2,000**. Each card
says why it made the list (`rankReasons`), and its Apply button is the
card's `row-link`, so the whole card opens the posting. Only http(s) is ever
rendered as an href or an `<img src>`, and `POST /jobs` refuses any other
apply link: these strings come from eleven third-party sources and a form.

### Specialisations

After the six weeks of the AI Generalist a student may take up one of six
tracks — Analyst, Finance Operations, Founder's Office, Human Resource,
Marketing, Product Management (`SPECIALISATIONS` in
[utils/specialisations.js](server/utils/specialisations.js); a seventh is
one more line) — or none. The admin runs all of it from the
**Specialisations** tab ([pages/admin/Specialisations.jsx](client/src/pages/admin/Specialisations.jsx)),
and **none of it is wired into batches, sessions, assignments, grading or
Learning**: a specialisation is not a `Program`, it is its own
`lms_specialisations` row, so it cannot leak into a batch dropdown, the
certificate rule or the gradebook. The six are created on first read
(`ensureSpecialisations`, upsert on `key`), and the title is the admin's to
reword without minting a seventh.

**Allotting.** The board lists every student in an AI Generalist batch
with their Generalist progress and certificate, and one drop-down per row:
not decided, a track, or not opting. `lms_specialisation_allotments` holds
one row per student on a unique index, so a second allotment *moves* them.
"Not opting" is a row (`status: 'opted_out'`), because "said no" and
"nobody has asked yet" are different facts; no row is "not decided". Landing
in a track — new or moved — notifies the student with a link to their tab;
opting out and clearing tell nobody. Deleting an account and
`resetForLaunch.js` clear allotments; the tracks and their syllabi stay.

**The syllabus** is modules → lessons, and every module and lesson carries
one reading PDF (`readingUrl`, the ebook, opened in the reader; a lesson
with none opens its module's) and a teacher-notes list (`materials`, any
format the curriculum store takes, `notes` | `resource`). Plus track-wide
`resources` and a Markdown `description`. Files go through `/uploads` with
`kind: curriculum-pdf | curriculum-file`, the same hash-deduped store as
course PDFs. The editor ([SpecialisationEditor](client/src/components/SpecialisationEditor.jsx))
has no Save button: it PATCHes the whole tree after each change (typing
waits 900 ms), with the `updatedAt` it last saw as `version` — a stale
version gets a 409 carrying the stored copy instead of overwriting it. New
nodes get an ObjectId-shaped id on the client, which `cleanModules()` keeps,
so keys and saves agree. `cleanModules()` is the only gate between the
browser and the stored tree (links must be https or `/uploads/<id>`, a
reading slot must be a PDF) and is proved in `tests/specialisations.test.js`.

**Students** see their track on a **Specialisation** dock tab
([pages/Specialisation.jsx](client/src/pages/Specialisation.jsx)) that
exists only once they are placed — AppShell asks `GET /specialisations/mine`
— while the route is always registered, so the notification opens before
the dock has caught up. The admin's **Student view** tab renders the same
`SpecialisationView`. Mentors see none of it; every route but `/mine` is
`requireRole('admin')`.

### The weekly report over MCP

`POST /mcp` ([server/mcp.js](server/mcp.js)) is a read-only MCP server with one
tool, `get_weekly_stats({ weeks_back })`, made for a Claude scheduled task that
writes the weekly update for whoever runs the programmes rather than teaches
them. Streamable HTTP, **stateless**: a fresh `McpServer` and transport per
request, JSON replies, no session id, so it lives on the API's own port on
Render and a restart between calls is invisible. GET and DELETE are 405.

**Closed unless `MCP_TOKEN` is set.** The report names students and carries
their emails. A caller sends the token as `Authorization: Bearer <token>`
(Claude Code, scripts) or as the path, `POST /mcp/<token>`, because a scheduled
task reaches MCP through a claude.ai connector, which takes a URL and no
header. `redactPath()` blanks that segment in the access and error logs.
Comma-separate several tokens so each person can be revoked alone.

**One report, no views** (`meta.schema_version` 4; 4 dropped the forum block). The CEO and the
programme managers read the same thing in full; it was once split into a
`ceo_view` and a `programme_manager_view`, and the split only decided who was
not told what. Top to bottom: `meta` (the week, `how_to_read`), `summary`
(ready-made sentences), `headline` (figures as `{this_week, last_week,
change}`), `needs_attention` (every issue ranked high, medium, low, each with a
suggested action), `programmes` (each with its status, figures and top issues,
then every batch in full: course position, mentors, the week's classes and
feedback, work and the grading queue, forum, course to date and every student
with status and reasons; then doubt sessions, and specialisations for the
Generalist), then `mail`, `support`, `certificates`, `masterclasses` and
`definitions`.

**The report is also a page.** `GET /mcp/<token>/report` (`?weeks_back=n` for an
earlier week) serves [server/assets/weekly-report.html](server/assets/weekly-report.html)
with the live report injected as `window.__REPORT__`, every `<` escaped so no
name can end the script tag; no-store, noindex, no referrer. It lives under
`server/` because Render deploys only that folder. A caller connected by URL gets
the link back as `meta.report_page`, which is how the Monday scheduled task hands
over the page rather than a chat summary. Opened as a file, the same page shows
invented sample data. **The page tracks attendance and hand-ins, not marks**: each
class names who was absent and who was present, each piece of work who is
missing and who handed in (when, late or not, graded / waiting / sent back),
and no score is shown anywhere. `avg_score` stays in the JSON only. **All three
programmes always appear, in the order Kickstarter, Generalist, FDE**, with
status `no_batch` where none runs, because a report that drops a programme
reads as one with nothing wrong. A batch is in scope by its dates (`batchPhase`):
running in the week, ended up to 14 days before, or starting within 60 days.

Every figure is only as precise as the data under it, and `definitions` says
so rather than guessing. **Engaged** means did something (attended, handed in,
reviewed, showcased); a visit is not counted, because
`lastActiveAt` holds only the latest one, so last week's visits are unknowable
and the week-on-week trend would lie. "Time spent" is Zoom minutes in class,
since the LMS records no reading time. "Graded this week" is a graded row last
touched that week; there is no grading date. Reminder mails are estimated from
batch size; welcome and reset mails are not in the database. The grading
queue is always today's. A student joining class straight from Zoom stamps no
visit, so a quiet LMS weighs less for someone who was in class, and "high" on
at-risk needs three students as well as a quarter of the batch. A batch that has ended has no one at risk: visits and classes stop counting, and "watch" means finished with work or lessons undone. Rules in
`tests/mcp.test.js`.

### Grading a submission

**Assignments are graded by the AI, end to end**
([utils/autoGrade.js](server/utils/autoGrade.js)). Fifteen minutes after a
hand-in passes the Drive check (`Submission.submittedAt`; an edit restarts the
clock, because the first minutes are when a student notices the missing file),
a one-minute sweep runs the rubric review and its result IS the grade: score
out of 10 (the rubric's /100 ÷ 10), the student feedback, `gradedBy: 'ai'`,
locked — what a mentor pressing Grade does. The student is notified, and so is
every admin, with the student's name, the batch and the score. Each submission
is claimed with one atomic update before the model is called, and the grade is
applied only if the hand-in did not change and no mentor graded it meanwhile.
A mentor can still regrade by hand; that wins. **Nothing is locked by a grade**:
a student can edit or resubmit graded work until the due date, and the edit
puts it back in the queue to be graded afresh (it once locked until a mentor
pressed Unlock, and students were stuck behind a lock nobody lifted). **Run AI review** on the mentor's
panel refreshes the breakdown only, and the sweep reuses it rather than paying
twice.

**Average for real work, high for strong work.** The prompt calibrates an honest
attempt at 3s and tells the model to give strong work 4s and 5s, and the grade
is floored at 5/10 (`AUTO_GRADE_FLOOR`) unless the review found no real work
(`insufficient content`, `copied brief`). **The student's feedback is about
the assignment only**: the prompt forbids remarks on documentation style,
formatting, grammar and the like, and `assignmentOnly()` strips any sentence
that still carries one, unless the brief itself asks for that thing.

A folder with nothing readable goes to the admins at once; any other failure is
retried three times before the admins are told to grade it by hand. Google's
429 costs no attempt and pauses the sweep fifteen minutes. Hand-ins from before
this shipped carry no `submittedAt` and are left for a mentor. No
`GEMINI_API_KEY`, or `AUTO_GRADE=off`, and nothing is auto-graded. Rules in
`tests/autoGrade.test.js`. Full rubric reasoning in
[docs/AI-GRADING-RUBRIC.md](docs/AI-GRADING-RUBRIC.md).

**A link to one file is a hand-in.** The Drive check takes a folder or a single
file (a Google Doc, a PDF, a video): a file only has to be public and of a type
we open, then goes to the grader as a one-file folder. The one-of-each
`requiredDriveTypes` rule is a folder rule and does not apply to it; the
rubric's brief compliance judges what is missing. It used to be sent back with
"put it in a folder". Rules in `tests/driveVerify.test.js`.

**Text and photos are evaluated; nothing else.** Documents, Claude Artifacts,
HTML, PDFs and photos are read. Audio and slide decks are listed in the manifest
for the mentor and never assessed. There are no late penalties: a due date is an
admin fact, not a quality judgement.

**Video is never graded.** Documents, Claude Artifacts, HTML, PDFs and photos
are read; a video is listed in the manifest for the mentor to watch and verify,
and its absence is never held against a student. It is still *required* where a
brief actually asks for one (Week 4, Kickstarter 4.2, P04) — required to submit,
not read by a model. Before this the schema default demanded a video of every
assignment, so a perfect Artifact-and-screenshot folder was rejected as
incomplete.

**One rubric, six criteria, five weightings.** Twenty-seven pieces of work
across the two curricula cannot share one distribution: "AI Audit" is a
hundred-word Discord post and the Generalist capstone is a shipped product.
So [utils/rubric.js](server/utils/rubric.js) fixes six criteria that never
change — brief compliance, evidence of real work, AI craft, reasoning,
artefact quality, outcome and transfer — and an assignment's `rubricClass`
(A Drill · B Artefact · C System · D Creative · E Capstone) says how they are
weighted. A mentor reads the same six rows all term. Weights are asserted to
sum to 100 at import, because a weighting that does not silently rescales every
grade in its class.

**C1 is scored against a list, not against prose.** Every curriculum brief ends
in a `Submit:` line; `scripts/syncCurriculumAssignments.js` splits it into
`Assignment.deliverables` and the rubric checks against that. "Is the Prompt
Cheat Sheet here" is checkable; "is it complete" is an opinion. This is the
largest accuracy gain in the review and it needs no better model. Where a brief
gives prose rather than a list (the four Generalist milestones), **nothing is
derived** — splitting prose produced checklist rows like "or product idea", and
a wrong checklist marks a student down for a deliverable that was never asked
for.

**Arithmetic lives in JS, never in the prompt.** The model returns six 1-5
judgements and nothing else; totals, weights, the band and the letter grade are
derived in `scoreSubmission()`. A criterion whose evidence could not be read
leaves **both sides** of the weighted average rather than scoring zero, and the
mentor is told which and why.

**A failure on our side never costs a student marks.** If the image model
cannot be reached, the criteria that rested on those images are **credited** at
4/5 and labelled "credited, not assessed"
([`CREDITED_SCORE`](server/utils/rubric.js)) rather than scored low or dropped.
Not 5: a silent 5 is indistinguishable from one that was earned, and the mentor
would have no way to know the work was never looked at. Where images were the
*whole* submission (4.4 is "Submit: screenshot of your headline and About
section"), all six are credited.

**Links are checked, and "unreachable" is not "dead".**
[utils/urlCheck.js](server/utils/urlCheck.js) tries every web address in a
submission, which matters because four Class E assignments turn on a working
public URL and nothing used to open them. Only a hard 404, a 410 or a
non-existent domain counts as dead; a 401, 403, 429 or timeout is reported as
"could not be checked, please open it yourself", and the prompt says outright
never to mark a student down for it. Getting that backwards fails students for
our own user agent. Private, loopback and cloud-metadata addresses are refused
before any fetch, because a write-up is untrusted text running on our server.

**Duplicates are measured, never scored.**
[utils/similarity.js](server/utils/similarity.js) keeps a MinHash sketch on
each submission and compares it against the others on the same assignment. A
match raises a red flag naming the other student and the overlap, and moves no
number, because collusion is something a mentor establishes. The assignment
brief's own wording is subtracted from every sketch first, or a cohort all
quoting the same four sentences would read as a cohort all copying each other.

**The weights are a guess until `npm run calibrate` says otherwise.** They came
from reading the two curricula, not from data. Every submission already carries
the mentor's score and the rubric's side by side; the script compares them and
breaks the bias down by rubric class, because a class *is* a weighting and a
class out of line with the rest is a one-line fix.

**One model, one call, no fallback.** Gemini Flash-Lite through Google's
OpenAI-compatible endpoint (`GEMINI_API_KEY`, free key at
aistudio.google.com/apikey), in [utils/aiProvider.js](server/utils/aiProvider.js).
There is no provider abstraction and that is deliberate: it existed for Sarvam,
whose text model `sarvam-105b` is blind and whose only seeing model was a
whitelisted beta the account never got, on a different endpoint. That forced
three calls, two clients and two base URLs. Flash-Lite reads a write-up and its
screenshots in the SAME request, so all of it collapsed. Switching vendors again
is a base URL, a key and a model id, which is cheaper to do when needed than to
carry a second code path nobody exercises.

**Flash-Lite, not Flash**, and it is not only about cost. Google's free tier
rations by REQUESTS per day, roughly 500 for Flash-Lite against roughly 20 for
Flash, and one review is one request; quotas reset at midnight Pacific, which is
12:30 pm IST, and are per *project*, so extra keys in the same project add
nothing. But `npm run test:quality` also found Flash-Lite **grades better here**:
a 64-point gap between real work and fluent filler against full Flash's 45, in
3.6s against 25s. The smaller model was not a compromise.

**The model id is `gemini-3.5-flash-lite`** and the 2.5 ids are already retired
for new keys: Google answers `gemini-2.5-flash-lite` with a 404 naming its
replacement. Expect to move again; that is what `AI_MODEL` is for.

**A Gemini key beginning `AQ.` is not interchangeable with an `AIza` one.**
It authenticates as `Authorization: Bearer` on the OpenAI-compatible endpoint
this code uses, but the NATIVE endpoint refuses it as Bearer and takes it only
as a `?key=` query parameter. Nothing here is affected; anything written against
the native Gemini SDK would be.

**Why the pipeline is one call.** It was three. A separate VISION call, because
the old provider's text model could not see. A separate NARRATIVE call, so the
prose would be written against settled numbers, which re-sent the whole rubric
result as input to produce four sentences, for about a third of the cost of
every review. The prose must not quote a score anyway (totals are computed after
the model replies, and the prompt forbids naming one), so there was nothing to
settle first. One call is three times cheaper, three times faster, triples what
the free tier covers, and has two outcomes instead of eight. `temperature: 0`,
because a grader that varies run to run is one a mentor cannot calibrate
against.

**Before trusting a model, check it can TELL GOOD WORK FROM BAD.**
`npm run test:quality` runs three fixture submissions for one assignment through
the real prompt and the real arithmetic: STRONG (real numbers, quoted prompts, a
reversal), THIN (fluent, complete, and empty of anything only one student could
have written) and COPIED (the brief pasted back). The number that matters is
STRONG minus THIN; anyone catches a pasted brief. Under about 10 points means
the model is pattern-matching "assignment" and returning the average, which
looks like it works and tells a mentor nothing. Every other check in this repo
only proves a model REPLIES.

Two traps that script fell into itself, both fixed, both worth knowing if it is
ever extended. **20/100 is the floor**, six criteria at 1 out of 5, so when both
weak fixtures land there a zero gap between them is the grader agreeing they are
both failing, not a grader that cannot tell them apart; requiring a numeric gap
there reported a good model as marginal. And **"insufficient content" was firing
on work that was merely empty**: the flag now means genuinely too short, roughly
under 75 words, because telling a student who wrote three paragraphs that there
was too little to assess is obviously untrue to them and discredits the rest of
the feedback.

**`allowHtml` is not `requiredDriveTypes: ['html']`.** Six Kickstarter
assignments name a Claude Artifact as the deliverable, and it arrives as an
`.html` file about as often as a PDF export. The two used to be one flag, so
accepting an artifact made the `.html` mandatory and rejected the PDF.

### Classes and attendance

Admins schedule classes per batch — one at a time, or a whole cohort through
**Schedule the whole course** (`POST /sessions/bulk`), which titles them from
the curriculum (`GET /sessions/outline`: a Kickstarter module is a session, a
Generalist week's `S1 · Week N` chapters are its two). `weeks` in the same
response is one title per module, for the Generalist's single four-hour class
per week (6 classes, not 12). The client computes the dates because "Saturdays
7 pm" is a local-timezone fact.

The Home live-class card (`GET /sessions/live`, which the mentor Home now calls
too rather than keeping a second copy of the rule) shows the class that is **on
now** with its Zoom link, else the next class with no link until its window
opens, else the last class with its **recording** only — never a past class's
Zoom link, which on a recurring meeting is the next class's room.

"Live" is a window, not a calendar day. It used to mean "starts today", so a
7 pm class put a green Join button on Home from midnight and left it there
until midnight again — a button that is live all day teaches students it means
nothing in particular. The response carries `opensAt`/`closesAt` so the page
flips at the boundary without a reload, and the localStorage cache is discarded
once its window has passed.

[utils/sessionTime.js](server/utils/sessionTime.js) defines when a class is
"on" — **5 min before start to 5 min after end**, 4 h assumed when there is no
end — and all three sources of **present** use it: the LMS Join button, the Zoom
webhook, the mentor's register. Each class usually has its own Zoom link (set
per row in the bulk form, or later with **Edit** on the session), but a course
can also run on one recurring meeting — so the webhook matches a join to the
session on at `join_time` in a batch the student is in, never to the meeting
id alone. Changing a session's link re-derives its meeting id, even if the
form echoes the old one back.

**A Zoom join is matched by name too, and never dropped.** Zoom sends an email
only for a signed-in participant, so matching on email alone put not one C2
join on the register: students join as "Ankita's Macbook", and every present
came from the LMS Join button. [utils/zoomMatch.js](server/utils/zoomMatch.js)
tries, among the students of the class on now: a name an admin mapped before
(`User.zoomNames`), the full name, the email's local part, then a first name
that fits exactly one student; it refuses when two fit
(`tests/zoomMatch.test.js`). A staff email is skipped. Anything still unplaced
is kept in `lms_zoom_unmatched` with its minutes and listed on that class's
**Mark attendance** sheet: **Match** marks it (45% rule once the class is
over), remembers the name for every later class and settles the same name in
other classes; **Not a student** hides the name for good. `lms_zoom_status`
records Zoom's last event and last bad signature, so the sheet can say "Zoom
has never called" apart from "students used other names".

Attendance % is present ÷ records, so a no-show with no record would not count
against anyone. [utils/attendanceSweep.js](server/utils/attendanceSweep.js)
runs at boot and every 5 min: once a class's window closes it writes `absent`
(`$setOnInsert`, never overwriting) for every enrolled student without a
record, then stamps `absenceSweptAt`. It skips students whose account postdates
the class, and a class **entered after it ended** marks nobody — nobody could
have joined it through the LMS. Removing a session removes its attendance.

[utils/sessionReminders.js](server/utils/sessionReminders.js) mails the cohort
twice per class — about an hour ahead, and as it starts — on a **1-minute**
tick with **no boot run**. Mail is not idempotent like the absence sweep's
upserts, so each reminder is *claimed* with `findOneAndUpdate` on a still-null
`remindedHourAt`/`remindedStartAt` **before** it sends: a crash costs a missed
reminder, never a duplicate blast, and two instances produce one winner. Both
windows are bounded on the late side (45–60 min ahead; 0–10 min after the
start), which is what makes the first tick after a deploy a catch-up rather
than a mailshot about classes that already ran. The arithmetic is exported as
`reminderWindows(now)` and proved in `tests/sessionReminders.test.js`, which
needs no database. Sends go out over **ZeptoMail** — `ZEPTOMAIL_TOKEN`, asked
for by name with `sendMail({ via: 'zeptomail' })` — because Resend's free
100/day is one evening class; leave the token unset and the sweep declines to
run. **Only the reminders use it.** Everything a person sends or triggers (the
Mail tab, credentials, resets) goes on Resend: see `transportFor()`. ZeptoMail
was once first for every mail, and an unverified ZeptoMail sender took the
whole Mail tab down with it while Resend sat configured behind it.

[utils/assignmentReminders.js](server/utils/assignmentReminders.js) does the same for
assignments, to every student in the batch: one mail as it **opens** (its
`startDate`, else `createdAt` — but only if it has a start or due date, because
`syncCurriculumAssignments.js` creates a programme's undated set in one go),
and one **24 h before `dueDate`**. `dueReminderFor` stores the date reminded
about, so an extended deadline is reminded again. Rules are pure functions
(`openMailDue`, `dueReminderDue`) proved in `tests/assignmentReminders.test.js`. `npm run test:flows` covers the
takeover, the revoked refresh, and the lease; it signs in with `force: true`
because an automated client taking the account over should say so.

---

