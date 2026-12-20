import { Router } from 'express';
import mongoose from 'mongoose';
import asyncHandler from '../middleware/asyncHandler.js';
import { recordActivity } from '../services/activityService.js';
import Note from '../models/Note.js';
import { MAX_NOTE_CONTENT_LENGTH, sanitizeNoteContent } from '../utils/noteContent.js';

const router = Router();

function isValidId(id) {
  return mongoose.isValidObjectId(id);
}

function publicNote(note) {
  const result = note.toObject();
  delete result.owner;
  return result;
}

function parseTags(tags) {
  if (tags === undefined) {
    return [];
  }

  if (!Array.isArray(tags) || tags.some((tag) => typeof tag !== 'string')) {
    const error = new Error('Tags must be an array of strings');
    error.status = 400;
    throw error;
  }

  return [...new Set(tags.map((tag) => tag.trim()).filter(Boolean))];
}

function noteInput(body, { partial = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    const error = new Error('Request body must be a JSON object');
    error.status = 400;
    throw error;
  }

  const input = {};
  const allowedFields = ['title', 'content', 'contentFormat', 'tags', 'isPinned'];

  for (const field of Object.keys(body)) {
    if (!allowedFields.includes(field)) {
      const error = new Error(`Unknown note field: ${field}`);
      error.status = 400;
      throw error;
    }
  }

  if (!partial || Object.hasOwn(body, 'title')) {
    if (typeof body.title !== 'string' || !body.title.trim()) {
      const error = new Error('A title is required');
      error.status = 400;
      throw error;
    }
    input.title = body.title.trim();
  }

  if (Object.hasOwn(body, 'contentFormat') && !Object.hasOwn(body, 'content')) {
    const error = new Error('Content format can only be set with content');
    error.status = 400;
    throw error;
  }

  if (Object.hasOwn(body, 'content')) {
    if (typeof body.content !== 'string') {
      const error = new Error('Content must be a string');
      error.status = 400;
      throw error;
    }
    const contentFormat = Object.hasOwn(body, 'contentFormat') ? body.contentFormat : 'plain';
    if (!['plain', 'html'].includes(contentFormat)) {
      const error = new Error('Content format must be plain or html');
      error.status = 400;
      throw error;
    }

    if (body.content.length > MAX_NOTE_CONTENT_LENGTH) {
      const error = new Error(`Content must be ${MAX_NOTE_CONTENT_LENGTH.toLocaleString('en-US')} characters or fewer`);
      error.status = 400;
      throw error;
    }

    input.content = contentFormat === 'html'
      ? sanitizeNoteContent(body.content)
      : body.content.trim();
    input.contentFormat = contentFormat;
  } else if (!partial) {
    input.content = '';
    input.contentFormat = 'plain';
  }

  if (Object.hasOwn(body, 'tags')) {
    input.tags = parseTags(body.tags);
  } else if (!partial) {
    input.tags = [];
  }

  if (Object.hasOwn(body, 'isPinned')) {
    if (typeof body.isPinned !== 'boolean') {
      const error = new Error('isPinned must be a boolean');
      error.status = 400;
      throw error;
    }
    input.isPinned = body.isPinned;
  } else if (!partial) {
    input.isPinned = false;
  }

  return input;
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const notes = await Note.find({ owner: req.user._id })
      .select('-owner')
      .sort({ isPinned: -1, updatedAt: -1 })
      .lean();
    res.json({ notes });
  }),
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const note = await Note.create({ ...noteInput(req.body), owner: req.user._id });
    const activities = [
      recordActivity({
        userId: req.user._id,
        type: 'note.created',
        resourceId: note._id,
        log: req.log,
      }),
    ];
    if (note.tags.length) {
      activities.push(recordActivity({
        userId: req.user._id,
        type: 'note.tagged',
        resourceId: note._id,
        log: req.log,
      }));
    }
    if (note.isPinned) {
      activities.push(recordActivity({
        userId: req.user._id,
        type: 'note.pinned',
        resourceId: note._id,
        log: req.log,
      }));
    }
    await Promise.all(activities);
    res.status(201).json({ note: publicNote(note) });
  }),
);

router.patch(
  '/:id',
  asyncHandler(async (req, res) => {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ message: 'Note ID is invalid' });
    }

    const input = noteInput(req.body, { partial: true });
    const filter = { _id: req.params.id, owner: req.user._id };
    const previous = await Note.findOne(filter).select('title content contentFormat tags isPinned');
    if (!previous) {
      return res.status(404).json({ message: 'Note not found' });
    }

    const note = await Note.findOneAndUpdate(
      filter,
      input,
      { new: true, runValidators: true },
    );

    if (!note) {
      return res.status(404).json({ message: 'Note not found' });
    }

    const activities = [];
    if (
      (Object.hasOwn(input, 'title') && input.title !== previous.title)
      || (Object.hasOwn(input, 'content') && input.content !== previous.content)
      || (Object.hasOwn(input, 'contentFormat') && input.contentFormat !== previous.contentFormat)
    ) {
      activities.push(recordActivity({
        userId: req.user._id,
        type: 'note.updated',
        resourceId: note._id,
        log: req.log,
      }));
    }

    if (Object.hasOwn(input, 'tags') && JSON.stringify(input.tags) !== JSON.stringify(previous.tags || [])) {
      activities.push(recordActivity({
        userId: req.user._id,
        type: 'note.tagged',
        resourceId: note._id,
        log: req.log,
      }));
    }

    if (Object.hasOwn(input, 'isPinned') && input.isPinned !== previous.isPinned) {
      activities.push(recordActivity({
        userId: req.user._id,
        type: input.isPinned ? 'note.pinned' : 'note.unpinned',
        resourceId: note._id,
        log: req.log,
      }));
    }

    await Promise.all(activities);
    return res.json({ note: publicNote(note) });
  }),
);

router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ message: 'Note ID is invalid' });
    }

    const note = await Note.findOneAndDelete({ _id: req.params.id, owner: req.user._id });
    if (!note) {
      return res.status(404).json({ message: 'Note not found' });
    }

    await recordActivity({
      userId: req.user._id,
      type: 'note.deleted',
      resourceId: note._id,
      log: req.log,
    });
    return res.json({ message: 'Note deleted' });
  }),
);

router.use((error, _req, res, next) => {
  if (error.status) {
    return res.status(error.status).json({ message: error.message });
  }
  return next(error);
});

export default router;
