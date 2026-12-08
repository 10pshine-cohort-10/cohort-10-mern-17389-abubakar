import assert from 'node:assert/strict';
import test from 'node:test';
import { validateAuthForm } from '../src/authValidation.js';

test('validates email and required passwords before submission', () => {
  assert.equal(validateAuthForm({ email: 'not-an-email', password: 'password123' }, 'login'), 'Enter a valid email address.');
  assert.equal(validateAuthForm({ email: 'user@example.com', password: '' }, 'login'), 'Enter your password.');
});

test('enforces signup password length and confirmation', () => {
  assert.equal(validateAuthForm({ email: 'user@example.com', password: 'short', confirmPassword: 'short' }, 'signup'), 'Password must be at least 8 characters and no more than 72 UTF-8 bytes.');
  assert.equal(validateAuthForm({ email: 'user@example.com', password: 'a'.repeat(73), confirmPassword: 'a'.repeat(73) }, 'signup'), 'Password must be at least 8 characters and no more than 72 UTF-8 bytes.');
  assert.equal(validateAuthForm({ email: 'user@example.com', password: 'password123', confirmPassword: 'different' }, 'signup'), 'Passwords do not match.');
});

test('accepts valid login and signup form values', () => {
  assert.equal(validateAuthForm({ email: 'user@example.com', password: 'password123' }, 'login'), '');
  assert.equal(validateAuthForm({ email: 'user@example.com', password: 'password123', confirmPassword: 'password123' }, 'signup'), '');
});
