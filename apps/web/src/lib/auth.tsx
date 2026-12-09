import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { apiClient, configureApiAuth } from './api-client';

export type UserRole = 'customer' | 'agent' | 'admin';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
}

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface LoginResponseData {
  accessToken: string;
  user: AuthUser;
}

interface StoredSession {
  accessToken: string;
  user: AuthUser;
}

interface AuthContextValue {
  user: AuthUser | null;
  accessToken: string | null;
  isAuthenticated: boolean;
  login: (credentials: LoginCredentials) => Promise<AuthUser>;
  logout: () => void;
  updateSessionUser?: (user: AuthUser) => void;
}

const STORAGE_KEY = 'supportdesk_auth_session';

function readStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (
      typeof parsed?.accessToken === 'string' &&
      parsed.accessToken.length > 0 &&
      parsed.user &&
      typeof parsed.user.id === 'number' &&
      typeof parsed.user.email === 'string'
    ) {
      return parsed as StoredSession;
    }
    localStorage.removeItem(STORAGE_KEY);
    return null;
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<StoredSession | null>(() => readStoredSession());

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    queryClient.clear();
    setSession(null);
  }, [queryClient]);

  const sessionRef = useRef(session);
  const logoutRef = useRef(logout);
  sessionRef.current = session;
  logoutRef.current = logout;

  // Register synchronously so child mount effects/queries immediately have the token on hard reload
  configureApiAuth(
    () => sessionRef.current?.accessToken ?? null,
    () => {
      logoutRef.current();
    }
  );

  const login = useCallback(async (credentials: LoginCredentials): Promise<AuthUser> => {
    const response = await apiClient.post<LoginResponseData>(
      '/auth/login',
      {
        email: credentials.email.trim().toLowerCase(),
        password: credentials.password,
      },
      { skipAuth: true }
    );

    const nextSession: StoredSession = {
      accessToken: response.data.accessToken,
      user: response.data.user,
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(nextSession));
    sessionRef.current = nextSession;
    setSession(nextSession);
    return response.data.user;
  }, []);

  const updateSessionUser = useCallback((nextUser: AuthUser) => {
    setSession((prev) => {
      if (!prev) return prev;
      const nextSession: StoredSession = { ...prev, user: nextUser };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextSession));
      return nextSession;
    });
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      accessToken: session?.accessToken ?? null,
      isAuthenticated: Boolean(session?.accessToken && session?.user),
      login,
      logout,
      updateSessionUser,
    }),
    [session, login, logout, updateSessionUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}

export function useOptionalAuth(): AuthContextValue | null {
  return useContext(AuthContext) ?? null;
}

