import bcrypt from 'bcryptjs';
import { Router } from 'express';
import asyncHandler from '../middleware/asyncHandler.js';
import requireAuth, { optionalAuth } from '../middleware/requireAuth.js';
import User from '../models/User.js';
import { recordActivity } from '../services/activityService.js';
import {
  clearAuthCookie,
  createAuthToken,
  setAuthCookie,
  assertJwtSecret,
} from '../utils/authToken.js';

const router = Router();
const passwordRounds = 12;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function invalidInput(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function parseCredentials(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw invalidInput('Request body must be a JSON object');
  }

  if (Object.keys(body).some((field) => !['email', 'password'].includes(field))) {
    throw invalidInput('Only email and password are accepted');
  }

  if (typeof body.email !== 'string' || body.email.length > 254) {
    throw invalidInput('Enter a valid email address');
  }

  const email = body.email.trim().toLowerCase();
  if (!emailPattern.test(email)) {
    throw invalidInput('Enter a valid email address');
  }

  if (
    typeof body.password !== 'string'
    || body.password.length < 8
    || Buffer.byteLength(body.password, 'utf8') > 72
  ) {
    throw invalidInput('Password must be at least 8 characters and no more than 72 UTF-8 bytes');
  }

  return { email, password: body.password };
}

function publicUser(user) {
  return {
    id: user._id.toString(),
    email: user.email,
  };
}

function issueSession(res, user) {
  const token = createAuthToken(user._id);
  setAuthCookie(res, token);
}

router.post(
  '/signup',
  asyncHandler(async (req, res) => {
    assertJwtSecret();
    const { email, password } = parseCredentials(req.body);
    const passwordHash = await bcrypt.hash(password, passwordRounds);

    let user;
    try {
      user = await User.create({ email, passwordHash });
    } catch (error) {
      if (error.code === 11000) {
        req.log.warn({ event: 'auth.signup.rejected' }, 'Signup rejected for an existing account');
        return res.status(409).json({ message: 'An account with this email already exists' });
      }
      throw error;
    }

    issueSession(res, user);
    await recordActivity({ userId: user._id, type: 'auth.signup', log: req.log });
    return res.status(201).json({ user: publicUser(user) });
  }),
);

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    assertJwtSecret();
    const { email, password } = parseCredentials(req.body);
    const user = await User.findOne({ email }).select('+passwordHash');
    const passwordMatches = user && await bcrypt.compare(password, user.passwordHash);

    if (!passwordMatches) {
      req.log.warn({ event: 'auth.login.failed' }, 'Login rejected');
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    issueSession(res, user);
    await recordActivity({ userId: user._id, type: 'auth.login', log: req.log });
    return res.json({ user: publicUser(user) });
  }),
);

router.post(
  '/logout',
  optionalAuth,
  asyncHandler(async (req, res) => {
    if (req.user) {
      await recordActivity({ userId: req.user._id, type: 'auth.logout', log: req.log });
    }
    clearAuthCookie(res);
    return res.json({ message: 'Logged out' });
  }),
);

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

router.use((error, _req, res, next) => {
  if (error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ message: error.message });
  }
  return next(error);
});

export default router;
