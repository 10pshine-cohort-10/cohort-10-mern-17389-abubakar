import { Router } from 'express';
import asyncHandler from '../middleware/asyncHandler.js';
import Activity from '../models/Activity.js';

const router = Router();
const categoryTypes = {
  auth: ['auth.signup', 'auth.login', 'auth.logout'],
  notes: ['note.created', 'note.updated', 'note.deleted', 'note.pinned', 'note.unpinned', 'note.tagged'],
};
const allowedQueryFields = new Set(['page', 'limit', 'category']);
const maximumPage = 10000;
const maximumPageSize = 50;

function parseInteger(value, name, maximum) {
  if (value === undefined) return null;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value)) {
    const error = new Error(`${name} must be a positive integer`);
    error.status = 400;
    throw error;
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed > maximum) {
    const error = new Error(`${name} must not exceed ${maximum}`);
    error.status = 400;
    throw error;
  }
  return parsed;
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    for (const field of Object.keys(req.query)) {
      if (!allowedQueryFields.has(field)) {
        return res.status(400).json({ message: 'Unsupported activity filter' });
      }
    }

    const page = parseInteger(req.query.page, 'page', maximumPage) || 1;
    const limit = parseInteger(req.query.limit, 'limit', maximumPageSize) || 20;
    const category = req.query.category ?? 'all';
    if (typeof category !== 'string' || !['all', ...Object.keys(categoryTypes)].includes(category)) {
      return res.status(400).json({ message: 'Category must be all, auth, or notes' });
    }

    const filter = { userId: req.user._id };
    if (category !== 'all') filter.type = { $in: categoryTypes[category] };

    const [total, activities] = await Promise.all([
      Activity.countDocuments(filter),
      Activity.find(filter)
        .select('-userId -__v')
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);

    const totalPages = Math.ceil(total / limit);
    return res.json({
      activities,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasMore: page < totalPages,
      },
    });
  }),
);

router.use((error, _req, res, next) => {
  if (error.status === 400) {
    return res.status(400).json({ message: error.message });
  }
  return next(error);
});

export default router;
