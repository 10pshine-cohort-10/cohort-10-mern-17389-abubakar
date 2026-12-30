import React, { useEffect, useState } from 'react';
import { Check, KeyRound, LoaderCircle, Pencil, UserRound } from 'lucide-react';
import { profileApi } from './api.js';
import ErrorMessage from './ErrorMessage.jsx';
import { validatePasswordChange, validateProfileName } from './profileValidation.js';

const createdAtFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'long',
});

function createdAtLabel(value) {
  if (!value) return 'Unavailable';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Unavailable' : createdAtFormatter.format(date);
}

export default function ProfilePage({ user, onProfileUpdated }) {
  const [profile, setProfile] = useState(null);
  const [name, setName] = useState(user.name || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(true);
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [loadError, setLoadError] = useState('');
  const [notice, setNotice] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');

    profileApi.get()
      .then((data) => {
        if (!active) return;
        setProfile(data.profile);
        setName(data.profile.name || '');
      })
      .catch((error) => {
        if (active) setLoadError(error.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [retryCount]);

  async function saveProfile(event) {
    event.preventDefault();
    const validationError = validateProfileName(name);
    if (validationError) {
      setProfileError(validationError);
      return;
    }

    setSavingProfile(true);
    setProfileError('');
    setNotice('');
    try {
      const data = await profileApi.update({ name: name.trim() });
      setProfile(data.profile);
      setName(data.profile.name);
      onProfileUpdated(data.profile);
      setEditingProfile(false);
      setNotice('Your profile was updated.');
    } catch (error) {
      setProfileError(error.message);
    } finally {
      setSavingProfile(false);
    }
  }

  function cancelProfileEdit() {
    setName(profile.name || '');
    setProfileError('');
    setEditingProfile(false);
  }

  async function changePassword(event) {
    event.preventDefault();
    const validationError = validatePasswordChange({
      currentPassword,
      newPassword,
      confirmPassword,
    });
    if (validationError) {
      setPasswordError(validationError);
      return;
    }

    setChangingPassword(true);
    setPasswordError('');
    setNotice('');
    try {
      await profileApi.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setNotice('Your password was changed.');
    } catch (error) {
      setPasswordError(error.message);
    } finally {
      setChangingPassword(false);
    }
  }

  return (
    <section className="profile-page" aria-labelledby="profile-title">
      <div className="welcome-row">
        <div>
          <div className="eyebrow"><UserRound size={13} /> ACCOUNT SETTINGS</div>
          <h1 id="profile-title">Your profile</h1>
          <p className="welcome-copy">Manage your personal information and sign-in security.</p>
        </div>
      </div>

      {notice && <div className="success-banner profile-success" role="status">{notice}</div>}

      {loading ? (
        <div className="profile-loading" role="status">
          <LoaderCircle className="spin" size={18} />
          <span>Loading your profile…</span>
        </div>
      ) : loadError ? (
        <ErrorMessage
          message={loadError}
          className="error-banner"
          onRetry={() => setRetryCount((count) => count + 1)}
        />
      ) : profile ? (
        <div className="profile-grid">
          <section className="profile-card" aria-labelledby="profile-details-title">
            <div className="profile-card-heading">
              <div className="profile-card-icon"><UserRound size={17} /></div>
              <div>
                <h2 id="profile-details-title">Personal information</h2>
                <p>Your profile is private to your account.</p>
              </div>
            </div>

            {editingProfile ? (
              <form className="profile-form" onSubmit={saveProfile} noValidate>
                <label htmlFor="profile-name">Display name</label>
                <input
                  id="profile-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  maxLength={80}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  disabled={savingProfile}
                  required
                />
                <label htmlFor="profile-email-edit">Email address</label>
                <input id="profile-email-edit" type="email" value={profile.email} readOnly />
                <p className="profile-hint">Email address changes are not available here.</p>
                <ErrorMessage message={profileError} className="form-error" />
                <div className="profile-form-actions">
                  <button
                    className="button button-quiet"
                    type="button"
                    onClick={cancelProfileEdit}
                    disabled={savingProfile}
                  >
                    Cancel
                  </button>
                  <button className="button button-primary" type="submit" disabled={savingProfile}>
                    {savingProfile ? <LoaderCircle className="spin" size={15} /> : <Check size={15} />}
                    {savingProfile ? 'Saving…' : 'Save profile'}
                  </button>
                </div>
              </form>
            ) : (
              <div className="profile-details">
                <div className="profile-detail">
                  <span>Display name</span>
                  <strong>{profile.name || 'Not set'}</strong>
                </div>
                <div className="profile-detail">
                  <span>Email address</span>
                  <strong>{profile.email}</strong>
                </div>
                <div className="profile-detail">
                  <span>Account created</span>
                  <time dateTime={profile.createdAt || undefined}>{createdAtLabel(profile.createdAt)}</time>
                </div>
                <button
                  className="button button-quiet profile-edit-button"
                  type="button"
                  onClick={() => {
                    setProfileError('');
                    setEditingProfile(true);
                  }}
                >
                  <Pencil size={14} /> Edit profile
                </button>
              </div>
            )}
          </section>

          <section className="profile-card" aria-labelledby="password-title">
            <div className="profile-card-heading">
              <div className="profile-card-icon"><KeyRound size={17} /></div>
              <div>
                <h2 id="password-title">Change password</h2>
                <p>Verify your current password before choosing a new one.</p>
              </div>
            </div>

            <form className="profile-form" onSubmit={changePassword} noValidate>
              <label htmlFor="current-password">Current password</label>
              <input
                id="current-password"
                name="currentPassword"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(event) => setCurrentPassword(event.target.value)}
                disabled={changingPassword}
                required
              />
              <label htmlFor="new-password">New password</label>
              <input
                id="new-password"
                name="newPassword"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                disabled={changingPassword}
                required
              />
              <label htmlFor="confirm-new-password">Confirm new password</label>
              <input
                id="confirm-new-password"
                name="confirmPassword"
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                disabled={changingPassword}
                required
              />
              <p className="profile-hint">Use at least 8 characters and no more than 72 UTF-8 bytes.</p>
              <ErrorMessage message={passwordError} className="form-error" />
              <div className="profile-form-actions">
                <button
                  className="button button-quiet"
                  type="button"
                  onClick={() => {
                    setCurrentPassword('');
                    setNewPassword('');
                    setConfirmPassword('');
                    setPasswordError('');
                  }}
                  disabled={changingPassword}
                >
                  Clear
                </button>
                <button className="button button-primary" type="submit" disabled={changingPassword}>
                  {changingPassword ? <LoaderCircle className="spin" size={15} /> : <Check size={15} />}
                  {changingPassword ? 'Updating…' : 'Update password'}
                </button>
              </div>
            </form>
          </section>
        </div>
      ) : null}
    </section>
  );
}
