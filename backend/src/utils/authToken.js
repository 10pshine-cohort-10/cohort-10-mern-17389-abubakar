import jwt from 'jsonwebtoken';

export const AUTH_COOKIE_NAME = 'notes_auth';
export const AUTH_TOKEN_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    const error = new Error('JWT_SECRET must contain at least 32 characters');
    error.status = 500;
    throw error;
  }
  return secret;
}

export function assertJwtSecret() {
  getJwtSecret();
}

export function createAuthToken(userId) {
  return jwt.sign({ sub: userId.toString() }, getJwtSecret(), {
    algorithm: 'HS256',
    expiresIn: '7d',
  });
}

export function verifyAuthToken(token) {
  return jwt.verify(token, getJwtSecret(), { algorithms: ['HS256'] });
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  };
}

export function setAuthCookie(res, token) {
  res.cookie(AUTH_COOKIE_NAME, token, {
    ...cookieOptions(),
    maxAge: AUTH_TOKEN_MAX_AGE,
  });
}

export function clearAuthCookie(res) {
  res.clearCookie(AUTH_COOKIE_NAME, cookieOptions());
}
