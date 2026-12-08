import { Schema } from "mongoose";
import { defineModel, ObjectId } from "./_define";
import { tenantPlugin } from "../plugins/tenant";

export const SCHOOL_ROLES = ["school_admin", "teacher"] as const;
export type SchoolRole = (typeof SCHOOL_ROLES)[number];

const SchoolUserSchema = new Schema(
  {
    schoolId: { type: ObjectId, ref: "School", required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    /** Login identifier. Globally unique so login needs no school code. */
    email: { type: String, required: true, lowercase: true, trim: true, unique: true },
    phone: { type: String, trim: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: SCHOOL_ROLES, required: true },
    isActive: { type: Boolean, default: true },
    /** Set when someone else chose the password (temp password, admin reset); cleared on change. */
    mustChangePassword: { type: Boolean, default: false },
    /** Embedded in session tokens; bumping it signs out every existing session. */
    sessionVersion: { type: Number, default: 0 },
    lastLoginAt: Date,
  },
  { timestamps: true },
);
SchoolUserSchema.index({ schoolId: 1, role: 1 });
SchoolUserSchema.plugin(tenantPlugin);

export const SchoolUser = defineModel("SchoolUser", SchoolUserSchema);
