import { Schema } from "mongoose";
import { defineModel, ObjectId } from "./_define";
import { tenantPlugin } from "../plugins/tenant";

export const BACKUP_KINDS = ["full", "data"] as const;
export type BackupKind = (typeof BACKUP_KINDS)[number];
/** auto = daily scheduler, manual = admin clicked, pre-restore = safety copy taken before a restore. */
export const BACKUP_TRIGGERS = ["auto", "manual", "pre-restore"] as const;
export type BackupTrigger = (typeof BACKUP_TRIGGERS)[number];

/**
 * One encrypted backup file (<fileName>.zip.enc) kept in storage under
 * "backups/<schoolId>/…" — outside the "<schoolId>/" prefix that the
 * attachment download route serves, so it is never reachable through it.
 */
const BackupSchema = new Schema(
  {
    schoolId: { type: ObjectId, ref: "School", required: true },
    fileName: { type: String, required: true },
    storageKey: { type: String, required: true },
    kind: { type: String, enum: BACKUP_KINDS, required: true },
    trigger: { type: String, enum: BACKUP_TRIGGERS, required: true },
    size: { type: Number, required: true },
    /** SHA-256 of the encrypted file, re-checked by "Verify". */
    sha256: { type: String, required: true },
    /** Which school backup key encrypted it (hex). */
    keyId: { type: String, required: true },
    stats: {
      tables: Number,
      records: Number,
      files: Number,
      missingFiles: Number,
      students: Number,
      feeAccounts: Number,
      feePayments: Number,
      dailyWork: Number,
      users: Number,
      notifications: Number,
    },
    createdById: ObjectId,
    createdByName: String,
    verifiedAt: Date,
    verifyOk: Boolean,
    verifyMessage: String,
    drive: {
      fileId: String,
      uploadedAt: Date,
    },
    emailedAt: Date,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
BackupSchema.index({ schoolId: 1, createdAt: -1 });
BackupSchema.index({ schoolId: 1, trigger: 1, createdAt: -1 });
BackupSchema.plugin(tenantPlugin);

export const Backup = defineModel("Backup", BackupSchema);
