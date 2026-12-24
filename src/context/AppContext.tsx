import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { translate, type LanguageCode } from '../translations/index.ts';
import { apiRequest, setAdminToken, setUserToken } from '../services/api.ts';

export interface UserProfile {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  avatarUrl?: string;
  authProviders?: string[];
  savedPassengers?: Array<{ _id: string; name: string; age: number; gender: string }>;
  favouriteRoutes?: Array<{ _id: string; from: string; to: string }>;
  isBlocked?: boolean;
}

export interface AdminProfile {
  _id: string;
  name: string;
  email: string;
  role: string;
}

export interface ToastItem {
  id: string;
  message: string;
  type: 'info' | 'success' | 'error' | 'warning';
}

export interface NotificationItem {
  _id: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
}

interface AppContextValue {
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  lang: LanguageCode;
  setLang: (code: LanguageCode) => void;
  t: (key: string) => string;
  user: UserProfile | null;
  authLoading: boolean;
  setUserSession: (user: UserProfile | null, token?: string) => void;
  logoutUser: () => Promise<void>;
  refreshUser: () => Promise<void>;
  admin: AdminProfile | null;
  setAdminSession: (admin: AdminProfile | null, token?: string) => void;
  logoutAdmin: () => Promise<void>;
  notifications: NotificationItem[];
  unreadCount: number;
  refreshNotifications: () => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  toasts: ToastItem[];
  addToast: (message: string, type?: ToastItem['type']) => void;
  dismissToast: (id: string) => void;
  authModalOpen: boolean;
  openAuthModal: (onSuccess?: () => void) => void;
  closeAuthModal: () => void;
  consumeAuthCallback: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('busgo_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore storage errors
    }
    return 'light';
  });

  const [lang, setLangState] = useState<LanguageCode>(() => {
    try {
      const saved = localStorage.getItem('busgo_lang') as LanguageCode | null;
      if (saved && ['en', 'te', 'hi', 'ta', 'kn', 'ml'].includes(saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return 'en';
  });

  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [pendingAuthCallback, setPendingAuthCallback] = useState<(() => void) | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('busgo_theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem('busgo_lang', lang);
    } catch {
      // ignore
    }
  }, [lang]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const setLang = useCallback((code: LanguageCode) => {
    setLangState(code);
  }, []);

  const t = useCallback((key: string) => translate(lang, key), [lang]);

  const addToast = useCallback((message: string, type: ToastItem['type'] = 'info') => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const refreshNotifications = useCallback(async () => {
    try {
      const res = await apiRequest<{ notifications: NotificationItem[] }>('/api/bookings/user/notifications');
      setNotifications(res.notifications || []);
    } catch {
      // silent if unauthenticated
    }
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    try {
      await apiRequest('/api/bookings/user/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    } catch {
      // ignore
    }
  }, []);

  const setUserSession = useCallback(
    (profile: UserProfile | null, token?: string) => {
      setUser(profile);
      if (token !== undefined) setUserToken(token);
      if (profile) {
        refreshNotifications();
      } else {
        setNotifications([]);
      }
    },
    [refreshNotifications]
  );

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiRequest<{ user: UserProfile }>('/api/auth/me');
      setUser(res.user);
      refreshNotifications();
    } catch {
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, [refreshNotifications]);

  const logoutUser = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setUserToken('');
    setUser(null);
    setNotifications([]);
    addToast('Signed out of BusGo.', 'info');
  }, [addToast]);

  const setAdminSession = useCallback((profile: AdminProfile | null, token?: string) => {
    setAdmin(profile);
    if (token !== undefined) setAdminToken(token);
  }, []);

  const logoutAdmin = useCallback(async () => {
    try {
      await apiRequest('/api/admin/auth/logout', { method: 'POST', isAdmin: true });
    } catch {
      // ignore
    }
    setAdminToken('');
    setAdmin(null);
  }, []);

  const openAuthModal = useCallback((onSuccess?: () => void) => {
    setPendingAuthCallback(() => onSuccess || null);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setPendingAuthCallback(null);
  }, []);

  const consumeAuthCallback = useCallback(() => {
    setAuthModalOpen(false);
    if (pendingAuthCallback) {
      const cb = pendingAuthCallback;
      setPendingAuthCallback(null);
      cb();
    }
  }, [pendingAuthCallback]);

  // Initial session hydration from HttpOnly cookie
  useEffect(() => {
    refreshUser();
    apiRequest<{ admin: AdminProfile }>('/api/admin/auth/me', { isAdmin: true })
      .then((res) => setAdmin(res.admin))
      .catch(() => setAdmin(null));
  }, [refreshUser]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  return (
    <AppContext.Provider
      value={{
        theme,
        toggleTheme,
        lang,
        setLang,
        t,
        user,
        authLoading,
        setUserSession,
        logoutUser,
        refreshUser,
        admin,
        setAdminSession,
        logoutAdmin,
        notifications,
        unreadCount,
        refreshNotifications,
        markAllNotificationsRead,
        toasts,
        addToast,
        dismissToast,
        authModalOpen,
        openAuthModal,
        closeAuthModal,
        consumeAuthCallback,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
