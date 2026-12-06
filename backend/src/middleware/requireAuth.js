import mongoose from 'mongoose';
import User from '../models/User.js';
import { AUTH_COOKIE_NAME, verifyAuthToken } from '../utils/authToken.js';

export default async function requireAuth(req, res, next) {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (!token) {
    return res.status(401).json({ message: 'Authentication required' });
  }

  try {
    const payload = verifyAuthToken(token);
    if (typeof payload.sub !== 'string' || !mongoose.isValidObjectId(payload.sub)) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    const user = await User.findById(payload.sub).select('_id email');
    if (!user) {
      return res.status(401).json({ message: 'Authentication required' });
    }

    req.user = user;
    return next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError' || error.name === 'NotBeforeError') {
      return res.status(401).json({ message: 'Authentication required' });
    }
    return next(error);
  }
}
