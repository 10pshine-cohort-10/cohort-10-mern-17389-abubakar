import mongoose from 'mongoose';

export const activityTypes = [
  'auth.signup',
  'auth.login',
  'auth.logout',
  'note.created',
  'note.updated',
  'note.deleted',
  'note.pinned',
  'note.unpinned',
  'note.tagged',
];

const activitySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      enum: activityTypes,
      required: true,
    },
    description: {
      type: String,
      required: true,
      maxlength: 120,
    },
    resourceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

activitySchema.index({ userId: 1, createdAt: -1, _id: -1 });

export default mongoose.model('Activity', activitySchema);
