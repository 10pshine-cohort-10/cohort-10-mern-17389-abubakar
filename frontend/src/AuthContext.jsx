import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadCurrentUser = useCallback(async () => {
    setStatus('loading');
    setError('');
    try {
      const data = await authApi.me();
      setUser(data.user);
      setStatus('authenticated');
    } catch (requestError) {
      setUser(null);
      if (requestError.status === 401) {
        setStatus('unauthenticated');
      } else {
        setStatus('error');
        setError(requestError.message);
      }
    }
  }, []);

  useEffect(() => {
    function handleExpiredSession() {
      setUser(null);
      setStatus('unauthenticated');
      setError('');
      setNotice('');
    }

    window.addEventListener('auth:expired', handleExpiredSession);
    loadCurrentUser();
    return () => window.removeEventListener('auth:expired', handleExpiredSession);
  }, [loadCurrentUser]);

  async function login(credentials) {
    const data = await authApi.login(credentials);
    setUser(data.user);
    setStatus('authenticated');
    setError('');
    setNotice('');
  }

  async function signup(credentials) {
    const data = await authApi.signup(credentials);
    setUser(data.user);
    setStatus('authenticated');
    setError('');
    setNotice('Account created successfully.');
  }

  async function logout() {
    await authApi.logout();
    setUser(null);
    setStatus('unauthenticated');
    setNotice('');
  }

  function updateAuthenticatedUser(profile) {
    setUser((currentUser) => currentUser && ({
      ...currentUser,
      id: profile.id,
      name: profile.name,
      email: profile.email,
    }));
  }

  const value = {
    user,
    status,
    error,
    notice,
    login,
    signup,
    logout,
    updateAuthenticatedUser,
    retry: loadCurrentUser,
    clearNotice: () => setNotice(''),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
}
