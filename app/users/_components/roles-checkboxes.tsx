"use client";

import { STAFF_ROLES, type StaffRole } from "@/lib/constants";

// Picks one or more roles for a user.
export function RolesCheckboxes({
  value,
  onChange,
}: {
  value: StaffRole[];
  onChange: (roles: StaffRole[]) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-1 block text-sm font-medium">Roles</legend>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {STAFF_ROLES.map((role) => (
          <label key={role} className="flex items-center gap-2 text-sm capitalize">
            <input
              type="checkbox"
              checked={value.includes(role)}
              onChange={(e) =>
                // Kept in STAFF_ROLES order, whatever order they're ticked in.
                onChange(STAFF_ROLES.filter((r) => (r === role ? e.target.checked : value.includes(r))))
              }
              className="h-4 w-4 accent-brand"
            />
            {role}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
