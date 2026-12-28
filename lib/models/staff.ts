import { Schema, model, models, type InferSchemaType } from "mongoose";
import { STAFF_ROLES, CITIES } from "../constants";

const staffSchema = new Schema(
  {
    username: { type: String, required: true, unique: true, lowercase: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    // Users saved before multiple roles have this one `role`; saving a user now
    // writes `roles` and removes it. Read with rolesOf (lib/roles.ts).
    role: { type: String, enum: STAFF_ROLES },
    roles: { type: [String], enum: STAFF_ROLES, default: undefined },
    city: { type: String, enum: CITIES, required: true },
  },
  { timestamps: true },
);

export type StaffDoc = InferSchemaType<typeof staffSchema>;

export const StaffModel = models.Staff ?? model("Staff", staffSchema);
