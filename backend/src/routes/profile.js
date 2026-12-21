import { Router } from 'express';
import asyncHandler from '../middleware/asyncHandler.js';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import {
  hashPassword,
  isValidPassword,
  PASSWORD_POLICY_MESSAGE,
  verifyPassword,
} from '../utils/password.js';

const router = Router();
const profileProjection = '_id name email createdAt updatedAt';

function invalidInput(message) {
  return new AppError(message, { statusCode: 400, code: 'INVALID_INPUT' });
}

function publicProfile(user) {
  return {
    id: user._id.toString(),
    name: user.name || '',
    email: user.email,
    createdAt: user.createdAt || null,
    updatedAt: user.updatedAt || null,
  };
}

function parseProfileInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw invalidInput('Request body must be a JSON object');
  }
  if (Object.keys(body).some((field) => field !== 'name')) {
    throw invalidInput('Only the display name can be updated');
  }
  if (typeof body.name !== 'string') {
    throw invalidInput('Enter a display name');
  }

  const name = body.name.trim();
  if (!name || name.length > 80 || /[\u0000-\u001f\u007f]/.test(name)) {
    throw invalidInput('Display name must be 1 to 80 characters');
  }
  return name;
}

function parsePasswordInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw invalidInput('Request body must be a JSON object');
  }
  if (Object.keys(body).some((field) => !['currentPassword', 'newPassword'].includes(field))) {
    throw invalidInput('Only currentPassword and newPassword are accepted');
  }
  if (
    typeof body.currentPassword !== 'string'
    || !body.currentPassword
    || Buffer.byteLength(body.currentPassword, 'utf8') > 72
  ) {
    throw invalidInput('Enter your current password');
  }
  if (!isValidPassword(body.newPassword)) {
    throw invalidInput(PASSWORD_POLICY_MESSAGE);
  }
  return {
    currentPassword: body.currentPassword,
    newPassword: body.newPassword,
  };
}

function currentUserMissing() {
  return new AppError('Authentication required', {
    statusCode: 401,
    code: 'AUTHENTICATION_REQUIRED',
  });
}

router.get('/', (req, res) => {
  res.json({ profile: publicProfile(req.user) });
});

router.patch(
  '/',
  asyncHandler(async (req, res) => {
    const name = parseProfileInput(req.body);
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { name } },
      { new: true, runValidators: true },
    ).select(profileProjection);

    if (!user) throw currentUserMissing();

    req.log.info({
      event: 'profile.updated',
      userId: req.user._id.toString(),
    }, 'Updated user profile');
    return res.json({ profile: publicProfile(user) });
  }),
);

router.patch(
  '/password',
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = parsePasswordInput(req.body);
    const user = await User.findById(req.user._id).select('+passwordHash');
    if (!user) throw currentUserMissing();

    if (!await verifyPassword(currentPassword, user.passwordHash)) {
      throw new AppError('Current password is incorrect', {
        statusCode: 400,
        code: 'INVALID_CURRENT_PASSWORD',
      });
    }

    if (await verifyPassword(newPassword, user.passwordHash)) {
      throw invalidInput('New password must be different from your current password');
    }

    const passwordHash = await hashPassword(newPassword);
    const updatedUser = await User.findOneAndUpdate(
      { _id: req.user._id, passwordHash: user.passwordHash },
      { $set: { passwordHash } },
      { new: false },
    );

    if (!updatedUser) {
      throw new AppError('Password changed before this update completed. Please try again', {
        statusCode: 409,
        code: 'PASSWORD_CHANGED',
      });
    }

    req.log.info({
      event: 'profile.password_changed',
      userId: req.user._id.toString(),
    }, 'Changed account password');
    return res.json({ message: 'Password updated successfully' });
  }),
);

export default router;
