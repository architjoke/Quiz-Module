import type { Prisma } from "@prisma/client";
import { ROLES } from "../config/constants.js";

/** Highest privilege first; used to pick the single role carried in the access token. */
const ROLE_PRIORITY: readonly string[] = [
  ROLES.PLATFORM_OWNER,
  ROLES.ADMIN,
  ROLES.STUDENT,
];

export const resolvePrimaryRole = (roleNames: string[]): string | null => {
  for (const role of ROLE_PRIORITY) {
    if (roleNames.includes(role)) return role;
  }
  return roleNames[0] ?? null;
};

/** Fields safe to expose to the owner of the account. Never includes passwordHash. */
export const publicUserSelect = {
  id: true,
  email: true,
  fullName: true,
  status: true,
  emailVerifiedAt: true,
  targetExamDate: true,
  selectedCmaPartId: true,
  weeklyStudyHours: true,
  notificationPreferences: true,
  createdAt: true,
  updatedAt: true,
  selectedCmaPart: { select: { id: true, title: true, slug: true } },
  userRoles: { select: { role: { select: { name: true } } } },
} satisfies Prisma.UserSelect;

export type PublicUserRecord = Prisma.UserGetPayload<{
  select: typeof publicUserSelect;
}>;

export const toPublicUser = (user: PublicUserRecord) => {
  const roles = user.userRoles.map((entry) => entry.role.name);
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: resolvePrimaryRole(roles),
    roles,
    status: user.status,
    emailVerifiedAt: user.emailVerifiedAt,
    targetExamDate: user.targetExamDate,
    selectedCmaPartId: user.selectedCmaPartId,
    selectedCmaPart: user.selectedCmaPart,
    weeklyStudyHours: user.weeklyStudyHours,
    notificationPreferences: user.notificationPreferences,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
};

export type PublicUser = ReturnType<typeof toPublicUser>;
