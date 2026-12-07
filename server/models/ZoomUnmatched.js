import mongoose from 'mongoose';

// A Zoom participant the webhook could not tie to a student.
//
// Before this, such a join was a console line on Render and nothing else, so a
// student who joined Zoom under a device name was simply absent. Now the join
// is kept, with its time in the room, until someone on the attendance sheet
// says who it was (`resolvedUserId`) or that it was nobody to count
// (`ignored`: the instructor, a guest). Either answer is remembered by
// `nameKey`, so the same display name is handled on its own next class.
//
// One row per display name per class slot. `sessionIds` holds every session on
// that meeting at the time: a cohort whose Generalist and Kickstarter batches
// share one room has two, and which one counts is decided by the batch of the
// student it is matched to.
const zoomUnmatchedSchema = new mongoose.Schema(
  {
    meetingId: { type: String, required: true },
    slotKey: { type: String, required: true },
    sessionIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Session', index: true }],
    name: { type: String, default: '' },
    nameKey: { type: String, required: true, index: true },
    email: { type: String, default: '' },
    firstJoinAt: { type: Date, default: null },
    openedAt: { type: Date, default: null },
    attendedMs: { type: Number, default: 0 },
    resolvedUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    resolvedAt: { type: Date, default: null },
    ignored: { type: Boolean, default: false },
  },
  { timestamps: true },
);
zoomUnmatchedSchema.index({ slotKey: 1, nameKey: 1, email: 1 }, { unique: true });

export const ZoomUnmatched = mongoose.model('ZoomUnmatched', zoomUnmatchedSchema, 'lms_zoom_unmatched');

// When Zoom last reached the webhook, signed correctly or not. "Never" on the
// attendance sheet is the difference between "students joined under other
// names" and "the Zoom app is not sending events at all", which look identical
// from the register.
const zoomStatusSchema = new mongoose.Schema(
  {
    _id: { type: String, default: 'zoom' },
    lastEventAt: { type: Date, default: null },
    lastEvent: { type: String, default: '' },
    lastBadSignatureAt: { type: Date, default: null },
  },
  { versionKey: false },
);
export const ZoomStatus = mongoose.model('ZoomStatus', zoomStatusSchema, 'lms_zoom_status');
