const passwordPolicyMessage = 'Password must be at least 8 characters and no more than 72 UTF-8 bytes.';
const encoder = new TextEncoder();

export function validateProfileName(name) {
  if (typeof name !== 'string' || !name.trim()) return 'Enter your name.';
  if (name.trim().length > 80) return 'Your name must be 80 characters or fewer.';
  if (/[\u0000-\u001f\u007f]/.test(name)) return 'Your name contains unsupported characters.';
  return '';
}

export function validatePasswordChange({ currentPassword, newPassword, confirmPassword }) {
  if (!currentPassword) return 'Enter your current password.';
  if (encoder.encode(currentPassword).length > 72) {
    return 'Your current password is not valid.';
  }
  if (
    typeof newPassword !== 'string'
    || newPassword.length < 8
    || encoder.encode(newPassword).length > 72
  ) {
    return passwordPolicyMessage;
  }
  if (!confirmPassword) return 'Confirm your new password.';
  if (newPassword !== confirmPassword) return 'Your new passwords do not match.';
  return '';
}
