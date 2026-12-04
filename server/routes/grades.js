import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { Assignment } from '../models/Assignment.js';
import { Submission } from '../models/Submission.js';
import { Batch } from '../models/Batch.js';
import { isMentorOfBatch, myBatchIds, activeBatchId } from '../utils/access.js';
import { onePerWork, setWorkInView } from '../utils/studentBatches.js';
import { workSetFor } from '../utils/workSets.js';

const router = Router();

// GET /api/lms/grades/me — the student's consolidated gradebook: every
// assignment and project across their batches, with their own score/status.
router.get('/me', requireAuth, async (req, res) => {
  const batchIds = await myBatchIds(req.user);
  const [allAssignments, batches] = await Promise.all([
    Assignment.find({ batchId: { $in: batchIds } }),
    Batch.find({ _id: { $in: batchIds } }).select('name startDate createdAt programId workSet'),
  ]);
  const subs = await Submission.find({ studentId: req.user._id, assignmentId: { $in: allAssignments.map((a) => a._id) }, isDeleted: false });
  const subBy = new Map(subs.map((s) => [s.assignmentId.toString(), s]));
  // The same work as the Assignments tab: each piece once, with its grade.
  let assignments = allAssignments;
  if (req.user.role === 'student') {
    // Only the work this batch sets, so an old row and its replacement are not
    // both listed. Anything handed in stays: this page is where its grade lives.
    const mine = (id) => subBy.get(id);
    const set = new Set(setWorkInView(allAssignments, batches, await activeBatchId(req), mine, workSetFor));
    assignments = onePerWork(allAssignments.filter((a) => set.has(a) || mine(String(a._id))), mine, batches);
  }

  // In the order the course runs, not the order the rows were written. This
  // used to be newest-first, which read as reverse once the curriculum's work
  // was created in one pass in syllabus order: the last project came first and
  // week 1's assignment came last. So: one batch at a time (earliest start
  // first — a student in two programmes shouldn't see them interleaved, since
  // both have a "week 1"), then by the week or session the work belongs to,
  // then assignment before project the way each week is taught. Anything
  // outside the curriculum has no week and follows the rest.
  const batchRank = new Map(
    [...batches]
      .sort((x, y) => (new Date(x.startDate || 0) - new Date(y.startDate || 0)) || x.name.localeCompare(y.name))
      .map((b, i) => [String(b._id), i]),
  );
  const KIND_RANK = { Assignment: 0, Project: 1 };

  const rows = [
    ...assignments.map((a) => {
      const s = subBy.get(a._id.toString());
      return {
        // The Type column said "Assignment" for a project too, which is how
        // P04 and every milestone ended up labelled as assignments.
        id: a._id, kind: a.type === 'project' ? 'Project' : 'Assignment', title: a.title,
        status: s ? s.status : 'pending',
        score: s && s.score != null ? s.score : null,
        max: 10, // assignments graded out of 10
        feedback: s?.feedback || '',
        at: a.createdAt,
        batch: String(a.batchId),
        week: Number.isFinite(a.week) ? a.week : null,
      };
    }),
  ].sort((x, y) =>
    ((batchRank.get(x.batch) ?? 0) - (batchRank.get(y.batch) ?? 0))
    || ((x.week ?? Infinity) - (y.week ?? Infinity) || 0)
    || (KIND_RANK[x.kind] - KIND_RANK[y.kind])
    || (new Date(x.at) - new Date(y.at)));

  // Average of the graded work, each as a percentage of its max (10).
  const pcts = rows.filter((r) => r.max && r.score != null).map((r) => (r.score / r.max) * 100);
  const avgPct = pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null;
  const graded = rows.filter((r) => r.status === 'graded').length;

  res.json({ rows, summary: { total: rows.length, graded, avgPct } });
});

// GET /api/lms/grades/batch/:batchId — mentor gradebook grid: a matrix of
// every student in the batch against every assessment.
router.get('/batch/:batchId', requireAuth, async (req, res) => {
  const { batchId } = req.params;
  if (!(await isMentorOfBatch(req.user, batchId))) return res.status(403).json({ error: 'Forbidden.' });
  const batch = await Batch.findById(batchId).populate('studentIds', 'fullName email');
  if (!batch) return res.status(404).json({ error: 'Batch not found.' });

  const assignments = await Assignment.find({ batchId }).sort({ createdAt: 1 });
  const subs = await Submission.find({ assignmentId: { $in: assignments.map((a) => a._id) }, isDeleted: false });

  const columns = [
    ...assignments.map((a) => ({ id: a._id.toString(), kind: 'assignment', title: a.title, max: 10 })),
  ];

  // index: `${kind}:${assessmentId}:${studentId}` → cell
  const cell = new Map();
  subs.forEach((s) => cell.set(`assignment:${s.assignmentId}:${s.studentId}`, { status: s.status, score: s.score }));

  const rows = (batch.studentIds || []).map((st) => {
    const cells = columns.map((c) => cell.get(`${c.kind}:${c.id}:${st._id}`) || { status: 'pending', score: null });
    const pcts = cells
      .map((cv, i) => (columns[i].max && cv.score != null ? (cv.score / columns[i].max) * 100 : null))
      .filter((v) => v != null);
    return {
      studentId: st._id, name: st.fullName || st.email, email: st.email,
      cells,
      avgPct: pcts.length ? Math.round(pcts.reduce((a, b) => a + b, 0) / pcts.length) : null,
    };
  });

  res.json({ batch: { id: batch._id, name: batch.name }, columns, rows });
});

export default router;
