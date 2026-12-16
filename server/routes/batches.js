import { Router } from 'express';
import { requireAuth, requireRole, invalidateUser } from '../middleware/auth.js';
import { Batch } from '../models/Batch.js';
import { User } from '../models/User.js';
import { activeBatchId, canAccessBatch, myBatchIds } from '../utils/access.js';
import { hashPassword, DEFAULT_TEMP_PASSWORD } from '../utils/password.js';
import { trySendMail } from '../utils/email.js';
import { accountCreatedEmail, loginUrl } from '../utils/emailTemplates.js';
import { nameForNewAccount } from '../utils/names.js';
import { stampBatchJoin, clearBatchJoin } from '../utils/enrollment.js';
import { cleanClassDrive } from '../utils/classLinks.js';
import { Program } from '../models/Program.js';
import { defaultWorkSetFor } from '../utils/workSets.js';
import { applyWorkSet } from '../scripts/applyWorkSet.js';

const router = Router();

// GET /api/lms/batches — role-scoped: admin=all, mentor/student=their batches.
router.get('/', requireAuth, async (req, res) => {
  const ids = await myBatchIds(req.user);
  const batches = await Batch.find({ _id: { $in: ids } })
    .populate('programId', 'title')
    .sort({ createdAt: -1 });
  res.json({
    activeBatchId: await activeBatchId(req),
    batches: batches.map((b) => ({
      id: b._id, name: b.name, status: b.status,
      program: b.programId?.title || '', programId: b.programId?._id,
      startDate: b.startDate, endDate: b.endDate, createdAt: b.createdAt,
      mentorIds: b.mentorIds.map(String),
      mentorCount: b.mentorIds.length, studentCount: b.studentIds.length,
      // null = on the curriculum's class link, '' = its own with none yet.
      // The curriculum editor opened from a batch edits this, not the lesson's.
      classDriveUrl: b.classDriveUrl ?? null,
    })),
  });
});

// GET /api/lms/batches/:id — full batch with roster (members + admin only).
router.get('/:id', requireAuth, async (req, res) => {
  if (!(await canAccessBatch(req.user, req.params.id))) return res.status(403).json({ error: 'Forbidden.' });
  // Block state (and its reason) is admin-only information.
  const memberFields = req.user.role === 'admin' ? 'fullName email phone blocked' : 'fullName email';
  const b = await Batch.findById(req.params.id)
    .populate('programId', 'title')
    .populate('mentorIds', memberFields)
    .populate('studentIds', memberFields);
  if (!b) return res.status(404).json({ error: 'Batch not found.' });
  res.json({ batch: b });
});

// POST /api/lms/batches — admin creates a batch under a program.
router.post('/', requireAuth, requireRole('admin'), async (req, res) => {
  const { programId, name, startDate, endDate, status } = req.body || {};
  if (!programId || !name) return res.status(400).json({ error: 'programId and name are required.' });
  const batch = await Batch.create({ programId, name, startDate: startDate || null, endDate: endDate || null, status: status || 'upcoming', classDriveUrl: '' });
  // A new intake starts on its programme's current work set, as createBatches.js
  // does. Without this a batch made on this page had no assignments at all, and
  // the next curriculum sync would have given it the retired ones. The batch
  // stands even if the set does not go on: applyWorkSet.js can be run on it.
  const program = await Program.findById(programId).select('title');
  const key = defaultWorkSetFor(program?.title);
  if (key) {
    try { await applyWorkSet(batch, key, { apply: true, log: () => {} }); }
    catch (err) { console.error(`Work set "${key}" did not go on ${batch.name}:`, err.message); }
  }
  res.status(201).json({ batch });
});

// PATCH /api/lms/batches/:id — admin edits name/dates/status/class Drive.
router.patch('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  const allowed = (({ name, startDate, endDate, status, classDriveUrl }) => ({ name, startDate, endDate, status, classDriveUrl }))(req.body || {});
  if (allowed.classDriveUrl !== undefined) {
    allowed.classDriveUrl = cleanClassDrive(allowed.classDriveUrl);
    if (allowed.classDriveUrl === undefined) return res.status(400).json({ error: 'The Drive link must start with https://.' });
  }
  Object.keys(allowed).forEach((k) => allowed[k] === undefined && delete allowed[k]);
  const batch = await Batch.findByIdAndUpdate(req.params.id, allowed, { new: true });
  if (!batch) return res.status(404).json({ error: 'Batch not found.' });
  res.json({ batch });
});

// DELETE /api/lms/batches/:id — admin.
router.delete('/:id', requireAuth, requireRole('admin'), async (req, res) => {
  await Batch.findByIdAndDelete(req.params.id);
  res.json({ ok: true });
});

// Helper: add a member (mentor or student) by email, keeping both the batch's
// list and the user's batchIds in sync.
async function addMember(res, batchId, email, field) {
  const user = await User.findOne({ email: String(email || '').toLowerCase().trim() });
  if (!user) return res.status(404).json({ error: 'No user with that email.' });
  await Batch.findByIdAndUpdate(batchId, { $addToSet: { [field]: user._id } });
  await User.findByIdAndUpdate(user._id, { $addToSet: { batchIds: batchId } });
  if (field === 'studentIds') await stampBatchJoin(user._id, batchId);
  invalidateUser(user._id);
  return res.json({ ok: true, user: user.toPublic() });
}

// POST /api/lms/batches/:id/mentors { email } — admin assigns a mentor
// (mentors are provisioned separately, so the account must already exist).
router.post('/:id/mentors', requireAuth, requireRole('admin'), (req, res) =>
  addMember(res, req.params.id, req.body?.email, 'mentorIds'),
);

// POST /api/lms/batches/:id/students { email, fullName } — admin enrols a student.
// If no account exists for that email (e.g. someone who paid on the website),
// one is created automatically with a temp password + forced first-login change.
router.post('/:id/students', requireAuth, requireRole('admin'), async (req, res) => {
  const { fullName } = req.body || {};
  const email = String(req.body?.email || '').toLowerCase().trim();
  if (!email) return res.status(400).json({ error: 'Email is required.' });
  let user = await User.findOne({ email });
  let tempPassword;
  if (!user) {
    tempPassword = DEFAULT_TEMP_PASSWORD;
    user = await User.create({ email, fullName: nameForNewAccount(fullName, email), role: 'student', passwordHash: await hashPassword(tempPassword), mustChangePassword: true });
  } else if (user.role !== 'student') {
    return res.status(400).json({ error: 'That email belongs to a non-student account.' });
  } else if (!user.fullName && String(fullName || '').trim()) {
    // Enrolling someone already on the system never renames them, but an
    // account made from an email alone takes the name it is enrolled under.
    user.fullName = String(fullName).trim();
    await user.save();
  }
  const batch = await Batch.findByIdAndUpdate(req.params.id, { $addToSet: { studentIds: user._id } }, { new: true }).populate('programId', 'title');
  await User.findByIdAndUpdate(user._id, { $addToSet: { batchIds: req.params.id } });
  // The account may be weeks old; the class review gate counts from today.
  await stampBatchJoin(user._id, req.params.id);
  invalidateUser(user._id);
  // A brand-new account gets its credentials by email, named for the
  // programme it was just enrolled in. An existing account gets nothing —
  // they already have a password, and enrolment shows on their next load.
  const mail = tempPassword
    ? await trySendMail({ to: email, ...accountCreatedEmail({ fullName: user.fullName, email, password: tempPassword, role: 'student', loginUrl: loginUrl(), programme: batch?.programId?.title || batch?.name }) })
    : {};
  res.json({ ok: true, user: user.toPublic(), created: !!tempPassword, tempPassword, ...mail });
});

// DELETE /api/lms/batches/:id/members/:userId — admin removes a member from either list.
router.delete('/:id/members/:userId', requireAuth, requireRole('admin'), async (req, res) => {
  const { id, userId } = req.params;
  await Batch.findByIdAndUpdate(id, { $pull: { mentorIds: userId, studentIds: userId } });
  await User.findByIdAndUpdate(userId, { $pull: { batchIds: id } });
  await clearBatchJoin(userId, id);
  invalidateUser(userId);
  res.json({ ok: true });
});

export default router;
