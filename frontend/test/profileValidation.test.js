import assert from 'node:assert/strict';
import test from 'node:test';
import { validatePasswordChange, validateProfileName } from '../src/profileValidation.js';

test('profile name validation trims, bounds, and rejects control characters', () => {
  assert.equal(validateProfileName('  '), 'Enter your name.');
  assert.equal(validateProfileName('x'.repeat(81)), 'Your name must be 80 characters or fewer.');
  assert.equal(validateProfileName('Name\nOther'), 'Your name contains unsupported characters.');
  assert.equal(validateProfileName('  Amina Example  '), '');
});

test('password change validation checks required fields, policy, and confirmation', () => {
  assert.equal(
    validatePasswordChange({ currentPassword: '', newPassword: 'NewPassword123', confirmPassword: 'NewPassword123' }),
    'Enter your current password.',
  );
  assert.match(
    validatePasswordChange({ currentPassword: 'OldPassword123', newPassword: 'short', confirmPassword: 'short' }),
    /at least 8 characters/,
  );
  assert.match(
    validatePasswordChange({
      currentPassword: 'OldPassword123',
      newPassword: 'é'.repeat(37),
      confirmPassword: 'é'.repeat(37),
    }),
    /72 UTF-8 bytes/,
  );
  assert.equal(
    validatePasswordChange({ currentPassword: 'OldPassword123', newPassword: 'NewPassword123', confirmPassword: '' }),
    'Confirm your new password.',
  );
  assert.equal(
    validatePasswordChange({
      currentPassword: 'OldPassword123',
      newPassword: 'NewPassword123',
      confirmPassword: 'DifferentPassword123',
    }),
    'Your new passwords do not match.',
  );
  assert.equal(
    validatePasswordChange({
      currentPassword: 'OldPassword123',
      newPassword: 'NewPassword123',
      confirmPassword: 'NewPassword123',
    }),
    '',
  );
});
