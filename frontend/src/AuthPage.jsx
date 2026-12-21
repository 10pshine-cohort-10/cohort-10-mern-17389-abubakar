import React, { useState } from 'react';
import { Check, LoaderCircle } from 'lucide-react';
import { useAuth } from './AuthContext.jsx';
import { validateAuthForm } from './authValidation.js';
import ErrorMessage from './ErrorMessage.jsx';

export default function AuthPage() {
  const { login, signup } = useAuth();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const isSignup = mode === 'signup';

  function chooseMode(nextMode) {
    setMode(nextMode);
    setPassword('');
    setConfirmPassword('');
    setError('');
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const formError = validateAuthForm({ email, password, confirmPassword }, mode);
    if (formError) {
      setError(formError);
      return;
    }

    setSubmitting(true);
    try {
      const credentials = { email: email.trim().toLowerCase(), password };
      if (isSignup) {
        await signup(credentials);
      } else {
        await login(credentials);
      }
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-screen">
      <section className="auth-panel" aria-labelledby="auth-title">
        <a className="brand auth-brand" href="#" aria-label="Memo home">
          <span className="brand-mark"><span /></span>
          <span>Memo<span className="brand-period">.</span></span>
        </a>
        <div className="auth-eyebrow">YOUR PRIVATE WORKSPACE</div>
        <h1 id="auth-title">{isSignup ? 'Create your account' : 'Welcome back'}</h1>
        <p className="auth-copy">
          {isSignup ? 'Sign up to keep your notes safe and in sync.' : 'Sign in to pick up where your ideas left off.'}
        </p>

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <label htmlFor="auth-email">Email address</label>
          <input
            id="auth-email"
            type="email"
            autoComplete="email"
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
          <label htmlFor="auth-password">Password</label>
          <input
            id="auth-password"
            type="password"
            autoComplete={isSignup ? 'new-password' : 'current-password'}
            maxLength={72}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
          {isSignup && (
            <>
              <label htmlFor="auth-confirm-password">Confirm password</label>
              <input
                id="auth-confirm-password"
                type="password"
                autoComplete="new-password"
                maxLength={128}
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
              />
            </>
          )}
          <ErrorMessage message={error} className="auth-error" />
          <button className="button button-primary auth-submit" type="submit" disabled={submitting}>
            {submitting ? <LoaderCircle className="spin" size={16} /> : <Check size={16} />}
            {submitting ? 'Please wait…' : isSignup ? 'Create account' : 'Sign in'}
          </button>
        </form>

        <p className="auth-switch">
          {isSignup ? 'Already have an account?' : 'New to Memo?'}
          {' '}
          <button type="button" onClick={() => chooseMode(isSignup ? 'login' : 'signup')}>
            {isSignup ? 'Sign in' : 'Create an account'}
          </button>
        </p>
      </section>
    </main>
  );
}
