import { apiRequest } from '../../lib/api';
import type { AuthSessionData, AuthUser } from './auth.types';

export const loginRequest = (email: string, password: string) =>
  apiRequest<AuthSessionData>('auth/login', {
    method: 'POST',
    body: { email, password },
    skipAuth: true,
  });

export const registerRequest = (fullName: string, email: string, password: string) =>
  apiRequest<AuthSessionData>('auth/register', {
    method: 'POST',
    body: { fullName, email, password },
    skipAuth: true,
  });

export const meRequest = () => apiRequest<{ user: AuthUser }>('auth/me', { method: 'GET' });

export const logoutRequest = () =>
  apiRequest<null>('auth/logout', {
    method: 'POST',
    body: {},
  });
