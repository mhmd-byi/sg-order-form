import type { StaffRole } from "./constants";

// A user can hold several roles at once (say staff and handler), and can do
// whatever any of them allows.

// Users saved before multiple roles have a single `role`; since then, `roles`.
export function rolesOf(doc: { roles?: readonly StaffRole[] | null; role?: StaffRole | null }): StaffRole[] {
  if (doc.roles && doc.roles.length > 0) return [...doc.roles];
  return [doc.role ?? "staff"];
}

type WithRoles = { roles: readonly StaffRole[] } | null | undefined;

export function hasRole(user: WithRoles, role: StaffRole) {
  return !!user?.roles.includes(role);
}

// Admin and staff run the shop: every order and repair, with customer details.
export function canManage(user: WithRoles) {
  return hasRole(user, "admin") || hasRole(user, "staff");
}

// Orders are for everyone except someone who is only a handler.
export function canSeeOrders(user: WithRoles) {
  return canManage(user) || hasRole(user, "artisan");
}

// The role shown next to a comment's author: their most senior one.
const ROLE_RANK: StaffRole[] = ["admin", "staff", "handler", "artisan"];
export function primaryRole(roles: readonly StaffRole[]): StaffRole {
  return ROLE_RANK.find((role) => roles.includes(role)) ?? "staff";
}

// Database filter for the users who have `role`, in either the old or new shape.
// Saving a user writes `roles` and removes `role`, so the two never disagree.
export function staffWithRole(role: StaffRole) {
  return { $or: [{ roles: role }, { role }] };
}
