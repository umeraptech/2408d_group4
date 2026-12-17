import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { authApi } from '../api/auth.api';
import { setUnauthorizedHandler } from '../api/axios';
import { tokenStorage, userStorage, clearAuthStorage } from '../utils/storage';
import { homeRouteForUser } from '../utils/constants';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState(() => userStorage.get());
  const [token, setToken] = useState(() => tokenStorage.get());
  const [loading, setLoading] = useState(Boolean(tokenStorage.get()));

  const persistSession = useCallback((accessToken, nextUser) => {
    tokenStorage.set(accessToken);
    userStorage.set(nextUser);
    setToken(accessToken);
    setUser(nextUser);
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Session is already invalid/local-only; clear local state regardless.
    }
    clearAuthStorage();
    setToken(null);
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearAuthStorage();
      setToken(null);
      setUser(null);
      queryClient.clear();
    });
  }, [queryClient]);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    (async () => {
      try {
        const data = await authApi.me();
        const freshUser = data.user || null;
        if (!cancelled && freshUser) {
          userStorage.set(freshUser);
          setUser(freshUser);
        }
      } catch {
        if (!cancelled && !userStorage.get()) {
          clearAuthStorage();
          setToken(null);
          setUser(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = useCallback(
    async (email, password) => {
      const data = await authApi.login(email, password);
      persistSession(data.accessToken, data.user);
      return data;
    },
    [persistSession]
  );

  const setSessionFromToken = useCallback(
    async (accessToken) => {
      tokenStorage.set(accessToken);
      setToken(accessToken);
      const data = await authApi.me();
      const freshUser = data.user || null;
      userStorage.set(freshUser);
      setUser(freshUser);
      return freshUser;
    },
    []
  );

  const refreshUser = useCallback(async () => {
    const data = await authApi.me();
    const freshUser = data.user || null;
    if (freshUser) {
      userStorage.set(freshUser);
      setUser(freshUser);
    }
    return freshUser;
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      isAuthenticated: Boolean(token && user),
      login,
      logout,
      setSessionFromToken,
      refreshUser,
      homeRoute: homeRouteForUser(user),
      hasRole: (...roles) =>
        Boolean(user && (roles.includes(user.role) || (user.staffRole && roles.includes(user.staffRole)))),
      isAdmin: user?.role === 'admin',
      isStaff: user?.role === 'staff' || user?.role === 'admin',
      isGuest: user?.role === 'guest',
    }),
    [user, token, loading, login, logout, setSessionFromToken, refreshUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuthContext() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuthContext must be used within AuthProvider');
  return ctx;
}
