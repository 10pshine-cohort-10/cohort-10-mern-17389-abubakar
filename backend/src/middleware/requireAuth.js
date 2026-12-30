import mongoose from 'mongoose';
import User from '../models/User.js';
import AppError from '../utils/AppError.js';
import { AUTH_COOKIE_NAME, verifyAuthToken } from '../utils/authToken.js';

async function findAuthenticatedUser(req) {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (!token) return null;

  try {
    const payload = verifyAuthToken(token);
    if (typeof payload.sub !== 'string' || !mongoose.isValidObjectId(payload.sub)) {
      return null;
    }

    return await User.findById(payload.sub).select('_id email name createdAt updatedAt');
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError' || error.name === 'NotBeforeError') {
      return null;
    }
    throw error;
  }
}

export async function optionalAuth(req, _res, next) {
  try {
    req.user = await findAuthenticatedUser(req);
    return next();
  } catch (error) {
    return next(error);
  }
}

export default async function requireAuth(req, _res, next) {
  try {
    req.user = await findAuthenticatedUser(req);
    if (!req.user) {
      return next(new AppError('Authentication required', {
        statusCode: 401,
        code: 'AUTHENTICATION_REQUIRED',
      }));
    }
    return next();
  } catch (error) {
    return next(error);
  }
}
