import { Router } from 'express';
import asyncHandler from '../middleware/asyncHandler.js';
import AppError from '../utils/AppError.js';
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
    throw new AppError(`${name} must be a positive integer`, { statusCode: 400, code: 'INVALID_INPUT' });
  }

  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed > maximum) {
    throw new AppError(`${name} must not exceed ${maximum}`, { statusCode: 400, code: 'INVALID_INPUT' });
  }
  return parsed;
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    for (const field of Object.keys(req.query)) {
      if (!allowedQueryFields.has(field)) {
        throw new AppError('Unsupported activity filter', { statusCode: 400, code: 'INVALID_INPUT' });
      }
    }

    const page = parseInteger(req.query.page, 'page', maximumPage) || 1;
    const limit = parseInteger(req.query.limit, 'limit', maximumPageSize) || 20;
    const category = req.query.category ?? 'all';
    if (typeof category !== 'string' || !['all', ...Object.keys(categoryTypes)].includes(category)) {
      throw new AppError('Category must be all, auth, or notes', { statusCode: 400, code: 'INVALID_INPUT' });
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

export default router;
