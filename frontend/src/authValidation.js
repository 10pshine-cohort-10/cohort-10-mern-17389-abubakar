const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateAuthForm({ email, password, confirmPassword }, mode) {
  const normalizedEmail = email.trim().toLowerCase();
  if (!emailPattern.test(normalizedEmail)) {
    return 'Enter a valid email address.';
  }
  if (!password) {
    return 'Enter your password.';
  }
  if (mode === 'signup' && (password.length < 8 || new TextEncoder().encode(password).length > 72)) {
    return 'Password must be at least 8 characters and no more than 72 UTF-8 bytes.';
  }
  if (mode === 'signup' && password !== confirmPassword) {
    return 'Passwords do not match.';
  }
  return '';
}
