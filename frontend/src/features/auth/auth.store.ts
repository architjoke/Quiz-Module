import { create } from 'zustand';
import { ApiConfigurationError, ApiRequestError, refreshAccessToken } from '../../lib/api';
import { getAccessToken, setAccessToken } from '../../lib/session';
import * as authApi from './auth.api';
import type { AuthUser } from './auth.types';

type AuthStatus = 'idle' | 'loading' | 'authenticated' | 'anonymous';

type AuthState = {
  user: AuthUser | null;
  status: AuthStatus;
  error: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (fullName: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  bootstrap: () => Promise<void>;
  clearError: () => void;
  setUser: (user: AuthUser) => void;
};

function toErrorMessage(error: unknown): string {
  if (error instanceof ApiConfigurationError) {
    return 'API is not configured. Set VITE_API_BASE_URL in frontend/.env.';
  }
  if (error instanceof ApiRequestError) return error.message;
  if (error instanceof Error) return error.message;
  return 'Something went wrong. Please try again.';
}

async function applySession(
  set: (partial: Partial<AuthState>) => void,
  session: { user: AuthUser; accessToken: string } | undefined
) {
  if (!session?.accessToken || !session.user) {
    throw new Error('Authentication response was incomplete.');
  }
  setAccessToken(session.accessToken);
  set({ user: session.user, status: 'authenticated', error: null });
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  status: 'idle',
  error: null,

  clearError: () => set({ error: null }),

  setUser: (user) => set({ user }),

  login: async (email, password) => {
    set({ status: 'loading', error: null });
    try {
      const session = await authApi.loginRequest(email, password);
      await applySession(set, session);
    } catch (error) {
      setAccessToken(null);
      set({ user: null, status: 'anonymous', error: toErrorMessage(error) });
      throw error;
    }
  },

  register: async (fullName, email, password) => {
    set({ status: 'loading', error: null });
    try {
      const session = await authApi.registerRequest(fullName, email, password);
      await applySession(set, session);
    } catch (error) {
      setAccessToken(null);
      set({ user: null, status: 'anonymous', error: toErrorMessage(error) });
      throw error;
    }
  },

  logout: async () => {
    try {
      await authApi.logoutRequest();
    } catch {
      // Always clear local session even if the network call fails.
    } finally {
      setAccessToken(null);
      set({ user: null, status: 'anonymous', error: null });
    }
  },

  bootstrap: async () => {
    if (get().status === 'loading') return;
    set({ status: 'loading', error: null });

    try {
      if (!getAccessToken()) {
        const refreshed = await refreshAccessToken();
        if (!refreshed) {
          set({ user: null, status: 'anonymous' });
          return;
        }
      }

      const me = await authApi.meRequest();
      if (!me?.user) {
        setAccessToken(null);
        set({ user: null, status: 'anonymous' });
        return;
      }
      set({ user: me.user, status: 'authenticated' });
    } catch {
      setAccessToken(null);
      set({ user: null, status: 'anonymous' });
    }
  },
}));
