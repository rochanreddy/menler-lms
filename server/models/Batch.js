import mongoose from 'mongoose';

// A cohort of one program (e.g. "Kickstarter — July 2026"). Mentors teach it,
// students are enrolled. Sessions/attendance/assignments will reference batchId.
const batchSchema = new mongoose.Schema(
  {
    programId: { type: mongoose.Schema.Types.ObjectId, ref: 'Program', required: true, index: true },
    name: { type: String, required: true, trim: true },

    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },

    mentorIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }],
    studentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true }],

    status: { type: String, enum: ['ongoing', 'past', 'upcoming'], default: 'upcoming', index: true },

    // This cohort's own class recordings, which its "Watch class video" opens.
    // null keeps the curriculum's link, '' means none posted yet; a new batch
    // is created with ''. See utils/classLinks.js.
    classDriveUrl: { type: String, default: null, trim: true },

    // Which set of assignments and projects this cohort hands in against.
    // '' is the curriculum's own (what syncCurriculumAssignments.js derives
    // from the Learning tree); a key such as 'kickstarter-v3' is a set defined
    // in code (utils/workSets.js) whose rows carry their own brief and
    // solution. Set by scripts/applyWorkSet.js; the sync script leaves any
    // batch with a set alone, or it would put the curriculum's work back.
    workSet: { type: String, default: '', trim: true },
  },
  { timestamps: true },
);

export const Batch = mongoose.model('Batch', batchSchema, 'lms_batches');
