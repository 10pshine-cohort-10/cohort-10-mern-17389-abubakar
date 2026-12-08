import mongoose from 'mongoose';

const noteSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: [true, 'A title is required'],
      trim: true,
      maxlength: [120, 'Title must be 120 characters or fewer'],
    },
    content: {
      type: String,
      trim: true,
      maxlength: [100000, 'Content must be 100,000 characters or fewer'],
      default: '',
    },
    contentFormat: {
      type: String,
      enum: ['plain', 'html'],
      default: 'plain',
    },
    tags: {
      type: [String],
      default: [],
      validate: {
        validator: (tags) => tags.length <= 8 && tags.every((tag) => tag.length <= 24),
        message: 'Use up to 8 tags, each 24 characters or fewer',
      },
    },
    isPinned: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

noteSchema.index({ isPinned: -1, updatedAt: -1 });
noteSchema.index({ owner: 1, isPinned: -1, updatedAt: -1 });

export default mongoose.model('Note', noteSchema);
