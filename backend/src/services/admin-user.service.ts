import type { Prisma } from "@prisma/client";
import { ROLES, USER_STATUS } from "../config/constants.js";
import { ApiError } from "../lib/ApiError.js";
import { prisma } from "../lib/prisma.js";
import {
  buildPaginationMeta,
  getPagination,
  type Paginated,
} from "../utils/pagination.utils.js";
import type {
  AdminListUsersQuery,
  AssignUserRoleInput,
  UpdateUserStatusInput,
} from "../validators/admin.users.validators.js";
import { resolvePrimaryRole } from "./user.service.js";

export interface AdminActor {
  id: string;
  role: string;
}

const adminUserSelect = {
  id: true,
  email: true,
  fullName: true,
  status: true,
  emailVerifiedAt: true,
  createdAt: true,
  updatedAt: true,
  selectedCmaPart: { select: { id: true, title: true, slug: true } },
  userRoles: { select: { role: { select: { name: true } } } },
} satisfies Prisma.UserSelect;

type AdminUserRecord = Prisma.UserGetPayload<{
  select: typeof adminUserSelect;
}>;

/** Never includes passwordHash, tokens or personal preferences. */
const toAdminUser = (user: AdminUserRecord) => {
  const roles = user.userRoles.map((entry) => entry.role.name);
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    status: user.status,
    role: resolvePrimaryRole(roles),
    roles,
    emailVerifiedAt: user.emailVerifiedAt,
    selectedCmaPart: user.selectedCmaPart,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
};

export type AdminUserView = ReturnType<typeof toAdminUser>;

const isPrivilegedRole = (role: string | null): boolean =>
  role === ROLES.ADMIN || role === ROLES.PLATFORM_OWNER;

const findUserOrThrow = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: adminUserSelect,
  });
  if (!user) throw ApiError.notFound("User not found", "USER_NOT_FOUND");
  return toAdminUser(user);
};

export const listUsers = async (
  query: AdminListUsersQuery
): Promise<Paginated<AdminUserView>> => {
  const pagination = getPagination(query);
  const where: Prisma.UserWhereInput = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.role
      ? { userRoles: { some: { role: { name: query.role } } } }
      : {}),
    ...(query.search
      ? {
          OR: [
            { email: { contains: query.search, mode: "insensitive" } },
            { fullName: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [rows, total] = await prisma.$transaction([
    prisma.user.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: pagination.skip,
      take: pagination.take,
      select: adminUserSelect,
    }),
    prisma.user.count({ where }),
  ]);

  return {
    items: rows.map(toAdminUser),
    meta: buildPaginationMeta(pagination, total),
  };
};

export const getUser = (userId: string) => findUserOrThrow(userId);

/**
 * Suspend / activate. Admins may only act on students; changing another
 * admin or owner needs PLATFORM_OWNER. Nobody can change their own status.
 */
export const updateUserStatus = async (
  actor: AdminActor,
  userId: string,
  input: UpdateUserStatusInput
) => {
  if (actor.id === userId) {
    throw ApiError.forbidden(
      "You cannot change your own account status",
      "CANNOT_MODIFY_SELF"
    );
  }

  const before = await findUserOrThrow(userId);

  if (before.status === USER_STATUS.DELETED) {
    throw ApiError.conflict(
      "Deleted accounts cannot be modified",
      "USER_DELETED"
    );
  }
  if (isPrivilegedRole(before.role) && actor.role !== ROLES.PLATFORM_OWNER) {
    throw ApiError.forbidden(
      "Only a platform owner can change the status of admin accounts",
      "OWNER_REQUIRED"
    );
  }

  if (before.status === input.status) return { before, after: before };

  await prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: userId },
      data: { status: input.status },
    });
    if (input.status === USER_STATUS.SUSPENDED) {
      // Cut off existing sessions immediately.
      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
  });

  return { before, after: await findUserOrThrow(userId) };
};

/**
 * Sets the user's single role. Only PLATFORM_OWNER may assign roles at all.
 * Elevation (ADMIN / PLATFORM_OWNER) additionally requires an ACTIVE account
 * with a verified email. Owners cannot change their own role and the last
 * active owner can never be demoted.
 */
export const assignUserRole = async (
  actor: AdminActor,
  userId: string,
  input: AssignUserRoleInput
) => {
  if (actor.role !== ROLES.PLATFORM_OWNER) {
    throw ApiError.forbidden(
      "Only a platform owner can assign roles",
      "OWNER_REQUIRED"
    );
  }
  if (actor.id === userId) {
    throw ApiError.forbidden(
      "You cannot change your own role",
      "CANNOT_MODIFY_SELF"
    );
  }

  const before = await findUserOrThrow(userId);

  if (before.status === USER_STATUS.DELETED) {
    throw ApiError.conflict(
      "Deleted accounts cannot be modified",
      "USER_DELETED"
    );
  }

  const elevating = isPrivilegedRole(input.role);
  if (elevating) {
    if (before.status !== USER_STATUS.ACTIVE) {
      throw ApiError.conflict(
        "Only active accounts can be granted elevated roles",
        "USER_NOT_ACTIVE"
      );
    }
    if (!before.emailVerifiedAt) {
      throw ApiError.conflict(
        "The account's email must be verified before it can be granted an elevated role",
        "EMAIL_NOT_VERIFIED"
      );
    }
  }

  const role = await prisma.role.findUnique({
    where: { name: input.role },
    select: { id: true },
  });
  if (!role) {
    throw new ApiError(
      500,
      `Role ${input.role} is not configured`,
      "ROLE_NOT_CONFIGURED"
    );
  }

  await prisma.$transaction(async (tx) => {
    // Serialise role changes so the last-owner check cannot race.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('admin-role-assign', 0))`;

    const wasOwner = before.roles.includes(ROLES.PLATFORM_OWNER);
    if (wasOwner && input.role !== ROLES.PLATFORM_OWNER) {
      const activeOwners = await tx.userRole.count({
        where: {
          role: { name: ROLES.PLATFORM_OWNER },
          user: { status: USER_STATUS.ACTIVE },
        },
      });
      if (activeOwners <= 1) {
        throw ApiError.conflict(
          "The last platform owner cannot be demoted",
          "LAST_PLATFORM_OWNER"
        );
      }
    }

    await tx.userRole.deleteMany({
      where: { userId, roleId: { not: role.id } },
    });
    await tx.userRole.createMany({
      data: [{ userId, roleId: role.id }],
      skipDuplicates: true,
    });
  });

  return { before, after: await findUserOrThrow(userId) };
};
