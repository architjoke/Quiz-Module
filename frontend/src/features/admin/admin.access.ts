const ADMIN_ROLES = ['ADMIN', 'PLATFORM_OWNER'];

export function isAdminUser(user: { role: string | null; roles?: string[] } | null): boolean {
  if (!user) return false;
  return (
    (user.role !== null && ADMIN_ROLES.includes(user.role)) ||
    (user.roles ?? []).some((role) => ADMIN_ROLES.includes(role))
  );
}
