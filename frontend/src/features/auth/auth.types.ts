export type AuthUser = {
  id: string;
  email: string;
  fullName: string;
  role: string | null;
  roles: string[];
  status: string;
  emailVerifiedAt: string | null;
  targetExamDate: string | null;
  selectedCmaPartId: string | null;
  selectedCmaPart: { id: string; title: string; slug: string } | null;
  weeklyStudyHours: number | null;
  notificationPreferences: unknown;
  createdAt: string;
  updatedAt: string;
};

export type AuthSessionData = {
  user: AuthUser;
  accessToken: string;
  refreshToken?: string;
};
