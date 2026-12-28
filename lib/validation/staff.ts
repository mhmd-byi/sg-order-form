import { z } from "zod";
import { STAFF_ROLES, CITIES } from "../constants";

const rolesSchema = z
  .array(z.enum(STAFF_ROLES))
  .min(1, "Select at least one role")
  .transform((roles) => [...new Set(roles)]);

export const staffCreateSchema = z.object({
  username: z.string().min(1, "Username is required"),
  email: z.email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  name: z.string().min(1, "Name is required"),
  roles: rolesSchema,
  city: z.enum(CITIES),
});

export type StaffCreateInput = z.infer<typeof staffCreateSchema>;

export const staffUpdateSchema = z.object({
  username: z.string().min(1, "Username is required"),
  email: z.email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters").optional(),
  name: z.string().min(1, "Name is required"),
  roles: rolesSchema,
  city: z.enum(CITIES),
});

export type StaffUpdateInput = z.infer<typeof staffUpdateSchema>;
