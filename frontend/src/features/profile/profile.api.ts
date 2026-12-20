import { request } from '../../lib/http';
import type { AuthUser } from '../auth/auth.types';

export type UpdateProfileInput = {
  fullName?: string;
  targetExamDate?: string | null;
  selectedCmaPartId?: string | null;
  weeklyStudyHours?: number | null;
  notificationPreferences?: Record<string, unknown> | null;
};

export const getProfile = () => request<AuthUser>('profile');

export const updateProfile = (input: UpdateProfileInput) =>
  request<AuthUser>('profile', { method: 'PATCH', body: input });
