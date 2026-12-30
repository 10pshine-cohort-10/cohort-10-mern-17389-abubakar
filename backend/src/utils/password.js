import bcrypt from 'bcryptjs';

export const PASSWORD_POLICY_MESSAGE = 'Password must be at least 8 characters and no more than 72 UTF-8 bytes';
const passwordRounds = 12;

export function isValidPassword(password) {
  return typeof password === 'string'
    && password.length >= 8
    && Buffer.byteLength(password, 'utf8') <= 72;
}

export function hashPassword(password) {
  return bcrypt.hash(password, passwordRounds);
}

export function verifyPassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash);
}
