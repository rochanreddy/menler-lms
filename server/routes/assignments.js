import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { Assignment } from '../models/Assignment.js';
import { Submission } from '../models/Submission.js';
import { Batch } from '../models/Batch.js';
import { canAccessBatch, isMentorOfBatch, myBatchIds, isBlockedFromAssignment, activeBatchId } from '../utils/access.js';
import { workSetFor } from '../utils/workSets.js';
import { notifyMany } from '../utils/notify.js';
import { attachWorkMaterials } from '../utils/workMaterials.js';
import { onePerWork, setWorkInView } from '../utils/studentBatches.js';

const router = Router();

// GET /api/lms/assignments?batchId=..  OR  ?scope=mine
// With scope=mine, each assignment carries the requesting student's submission
// (so the UI can show "due" vs "submitted" vs "graded").
router.get('/', requireAuth, async (req, res) => {
  const { batchId, scope } = req.query;
  let filter;
  if (batchId) {
    if (!(await canAccessBatch(req.user, batchId))) return res.status(403).json({ error: 'Forbidden.' });
    filter = { batchId };
  } else {
    filter = { batchId: { $in: await myBatchIds(req.user) } };
  }
  let assignments = await Assignment.find(filter).populate('batchId', 'name').sort({ createdAt: -1 });
  // Admin-blocked assignments/projects simply don't exist for this user.
  assignments = assignments.filter((a) => !isBlockedFromAssignment(req.user, a._id));

  // The brief and the solution book live on the curriculum node, not on the
  // Assignment row — see utils/workMaterials.js. Hung on here so the
  // Assignments & Projects tab can open them without sending a student back
  // into Learning → Content to hunt for the lesson they came from.
  if (scope === 'mine') {
    const subs = await Submission.find({ studentId: req.user._id, isDeleted: false, assignmentId: { $in: assignments.map((a) => a._id) } });
    const byId = new Map(subs.map((s) => [s.assignmentId.toString(), s]));
    // In two batches of a programme, every title has two rows. Narrowed to the
    // batch in view only where the two set different work (a work set on one
    // of them): see setWorkInView. Handed-in work shows from either.
    if (req.user.role === 'student' && !batchId) {
      const batches = await Batch.find({ _id: { $in: filter.batchId.$in } }).select('programId startDate createdAt workSet').lean();
      const mine = (id) => byId.get(id);
      assignments = setWorkInView(assignments, batches, await activeBatchId(req), mine, workSetFor);
      assignments = onePerWork(assignments, mine, batches);
    }
    const withMedia = await attachWorkMaterials(assignments.map((a) => a.toObject()));
    return res.json({ assignments: withMedia.map((a) => ({ ...a, mySubmission: byId.get(a._id.toString()) || null })) });
  }
  // One batch, for its staff screens: only the work the batch sets. A work set
  // retires the rows a batch kept only because someone handed in against them
  // (Generalist Nov keeps the old "Weekly Assignment: …" rows); students never
  // see those, and listing them beside A1–A6 made the Nov page read like Sept.
  // ?retired=1 brings them back, marked, for the grades that hang off them.
  let retiredIds = new Set();
  if (batchId) {
    const batch = await Batch.findById(batchId).select('workSet').lean();
    const isRetired = (a) => !!workSetFor(batch?.workSet)?.retired?.(a);
    retiredIds = new Set(assignments.filter(isRetired).map((a) => String(a._id)));
    if (req.query.retired !== '1') assignments = assignments.filter((a) => !retiredIds.has(String(a._id)));
  }
  const rows = await attachWorkMaterials(assignments.map((a) => ({ ...a.toObject(), ...(retiredIds.has(String(a._id)) ? { retired: true } : {}) })));
  res.json({ assignments: rows, retired: retiredIds.size });
});

// POST /api/lms/assignments — mentor of the batch (or admin) sets an assignment/project.
router.post('/', requireAuth, async (req, res) => {
  const { batchId, type, title, description, startDate, dueDate, requiredDriveTypes } = req.body || {};
  if (!batchId || !title) return res.status(400).json({ error: 'batchId and title are required.' });
  if (!(await isMentorOfBatch(req.user, batchId))) return res.status(403).json({ error: 'Forbidden.' });
  if (startDate && dueDate && new Date(startDate) > new Date(dueDate)) {
    return res.status(400).json({ error: 'The start date must be before the last date for submission.' });
  }

  const ALLOWED_TYPES = ['video', 'image', 'doc', 'slides', 'html'];
  const required = Array.isArray(requiredDriveTypes)
    ? [...new Set(requiredDriveTypes.filter((t) => ALLOWED_TYPES.includes(t)))]
    : undefined; // undefined → fall back to the schema default

  const assignment = await Assignment.create({
    batchId,
    type: type === 'project' ? 'project' : 'assignment',
    title,
    description: description || '',
    startDate: startDate || null,
    dueDate: dueDate || null,
    ...(required ? { requiredDriveTypes: required } : {}),
  });
  const batch = await Batch.findById(batchId).select('studentIds');
  notifyMany(batch?.studentIds || [], { type: 'assignment', text: `New ${assignment.type}: ${title}`, link: '/app/learning' });
  res.status(201).json({ assignment });
});

// PATCH /api/lms/assignments/:id/files — admin puts up or removes (url '') the
// brief or the solution of one batch's row. The PDF goes up through /uploads.
router.patch('/:id/files', requireAuth, async (req, res) => {
  if (req.user.role !== 'admin') return res.status(403).json({ error: 'Forbidden.' });
  const { slot, url = '' } = req.body || {};
  if (!['brief', 'solution'].includes(slot)) return res.status(400).json({ error: 'slot must be brief or solution.' });
  if (typeof url !== 'string' || (url && !/^\/uploads\/[a-f0-9]{24}$/i.test(url))) {
    return res.status(400).json({ error: 'Upload the PDF first.' });
  }
  const a = await Assignment.findByIdAndUpdate(
    req.params.id,
    { $set: { [`${slot}Url`]: url }, $addToSet: { adminFiles: slot } },
    { new: true },
  );
  if (!a) return res.status(404).json({ error: 'Assignment not found.' });
  const [assignment] = await attachWorkMaterials([a.toObject()]);
  res.json({ assignment });
});

// GET /api/lms/assignments/:id
router.get('/:id', requireAuth, async (req, res) => {
  const a = await Assignment.findById(req.params.id).populate('batchId', 'name');
  if (!a) return res.status(404).json({ error: 'Assignment not found.' });
  if (isBlockedFromAssignment(req.user, a._id)) return res.status(403).json({ error: 'This item has been blocked for your account.' });
  if (!(await canAccessBatch(req.user, a.batchId._id || a.batchId))) return res.status(403).json({ error: 'Forbidden.' });
  const [assignment] = await attachWorkMaterials([a.toObject()]);
  res.json({ assignment });
});

export default router;
