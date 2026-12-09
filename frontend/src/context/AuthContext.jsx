'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, tokenStore } from '../services/api';

const AuthContext = createContext(null);
export const HOME = { employee: '/employee/', reviewer: '/reviewer/', admin: '/admin/' };

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [ai, setAi] = useState(null);

  const refresh = useCallback(async () => {
    if (!tokenStore.get()) { setUser(null); setLoading(false); return; }
    try {
      const { user: u } = await api.me();
      setUser(u);
    } catch {
      tokenStore.clear();
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    api.health().then((h) => setAi({ ...h.ai, db: h.db })).catch(() => {});
    const onUnauth = () => setUser(null);
    window.addEventListener('idealog:unauthorized', onUnauth);
    return () => window.removeEventListener('idealog:unauthorized', onUnauth);
  }, [refresh]);

  const login = async (identifier, password) => {
    const res = await api.login(identifier, password);
    tokenStore.set(res.token);
    setUser(res.user);
    return res.user;
  };
  const logout = async () => {
    try { await api.logout(); } catch { /* token may already be invalid */ }
    tokenStore.clear();
    setUser(null);
  };

  const value = useMemo(() => ({ user, loading, login, logout, refresh, ai }), [user, loading, refresh, ai]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
