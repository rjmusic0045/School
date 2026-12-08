import { Schema } from "mongoose";
import { defineModel } from "./_define";

const PlatformAdminSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, lowercase: true, trim: true, unique: true },
    passwordHash: { type: String, required: true, select: false },
    isActive: { type: Boolean, default: true },
    /** Embedded in session tokens; bumping it signs out every existing session. */
    sessionVersion: { type: Number, default: 0 },
    lastLoginAt: Date,
  },
  { timestamps: true },
);

export const PlatformAdmin = defineModel("PlatformAdmin", PlatformAdminSchema);
