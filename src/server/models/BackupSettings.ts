import { Schema } from "mongoose";
import { defineModel, ObjectId } from "./_define";
import { tenantPlugin } from "../plugins/tenant";

/**
 * Per-school backup configuration. Secrets (backup key, Gmail app password,
 * Google refresh token) are sealed with the server master key and never
 * returned by the API. Kept apart from School so profile reads never touch them.
 */
const BackupSettingsSchema = new Schema(
  {
    schoolId: { type: ObjectId, ref: "School", required: true, unique: true },

    /** AES-256 key that encrypts this school's backup files (sealed). */
    keySealed: String,
    keyId: String,
    keyCreatedAt: Date,
    /** Set when the key had to be replaced (master key changed); older backups need the old recovery key file. */
    keyReplacedAt: Date,
    recoveryKeyDownloadedAt: Date,

    auto: {
      enabled: { type: Boolean, default: true },
      /** How many automatic backups to keep (oldest are deleted). */
      keep: { type: Number, default: 7, min: 1, max: 60 },
      lastRunAt: Date,
      lastOkAt: Date,
      lastError: String,
    },

    drive: {
      refreshTokenSealed: String,
      accountEmail: String,
      folderId: String,
      connectedAt: Date,
      autoUpload: { type: Boolean, default: true },
      lastUploadAt: Date,
      lastError: String,
    },

    email: {
      sender: { type: String, trim: true, lowercase: true },
      passwordSealed: String,
      recipients: { type: [String], default: [] },
      host: { type: String, trim: true, default: "smtp.gmail.com" },
      port: { type: Number, default: 587 },
      autoDaily: { type: Boolean, default: false },
      lastSentAt: Date,
      lastError: String,
    },
  },
  { timestamps: true },
);
BackupSettingsSchema.plugin(tenantPlugin);

export const BackupSettings = defineModel("BackupSettings", BackupSettingsSchema);
