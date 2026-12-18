import { randomUUID } from "node:crypto";
import mongoose, { Types, type Model } from "mongoose";
import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";
import { env } from "../config/env";
import { ApiError, badRequest, notFound } from "../http/errors";
import type { SchoolAuthContext } from "../http/handler";
import {
  AcademicYear,
  AuditLog,
  Backup,
  BackupSettings,
  DailyAssignment,
  Guardian,
  Notification,
  NotificationPreference,
  NotificationTemplate,
  School,
  SchoolClass,
  SchoolUser,
  Section,
  Student,
  StudentFee,
  Subject,
  Teacher,
  TeacherAssignment,
  type BackupKind,
  type BackupTrigger,
} from "../models";
import { storage } from "../storage";
import { ArchiveError, buildArchive, parseArchive, type Doc, type ParsedArchive } from "../backup/archive";
import {
  BackupCryptoError,
  buildRecoveryKeyFile,
  decryptBackup,
  encryptBackup,
  generateBackupKey,
  keyIdOf,
  parseRecoveryKeyFile,
  readBackupKeyId,
  seal,
  sha256Hex,
  unseal,
  unsealBuffer,
} from "../backup/crypto";
import * as drive from "../backup/googleDrive";
import { ALLOWED_SMTP_PORTS, EmailError, assertSafeSmtpHost, sendMail } from "../backup/email";
import { audit } from "./audit.service";

/* ======================================================================== */
/* What a backup contains                                                    */
/* ======================================================================== */

/**
 * Every school-scoped collection, by archive name. Backup and BackupSettings
 * are deliberately excluded: restoring must never roll back the backup list
 * itself or the keys needed to open newer backups.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const COLLECTIONS: Record<string, Model<any>> = {
  SchoolUser,
  AcademicYear,
  Class: SchoolClass,
  Section,
  Subject,
  Teacher,
  TeacherAssignment,
  Student,
  StudentFee,
  Guardian,
  NotificationPreference,
  DailyAssignment,
  Notification,
  NotificationTemplate,
  AuditLog,
};
/** School profile fields a restore writes back. Status, code and approval stay as the platform set them. */
const SCHOOL_RESTORE_FIELDS = ["name", "email", "phone", "contactPerson", "contactEmail", "contactPhone", "address", "logoKey", "settings", "currentAcademicYearId"];
const PRE_RESTORE_KEEP = 3;

type Actor = { userId?: string; name?: string };
type SchoolRef = { schoolOid: Types.ObjectId; schoolId: string };
const ref = (schoolOid: Types.ObjectId): SchoolRef => ({ schoolOid, schoolId: String(schoolOid) });

const backupError = (e: unknown): never => {
  if (e instanceof BackupCryptoError || e instanceof ArchiveError) throw badRequest(e.message);
  throw e;
};

/* ======================================================================== */
/* Settings & key                                                            */
/* ======================================================================== */

async function loadSettings(schoolOid: Types.ObjectId) {
  await BackupSettings.updateOne({ schoolId: schoolOid }, { $setOnInsert: { schoolId: schoolOid } }, { upsert: true });
  const s = await BackupSettings.findOne({ schoolId: schoolOid }).lean();
  if (!s) throw new Error("Backup settings could not be created");
  return s;
}

/**
 * The school's backup key, created on first use. If it can no longer be
 * unsealed (the server master key changed) a new one is made: older backups
 * then open only with the recovery key file downloaded before.
 */
async function schoolKey(schoolOid: Types.ObjectId): Promise<{ key: Buffer; keyId: string }> {
  const s = await loadSettings(schoolOid);
  if (s.keySealed) {
    try {
      const key = unsealBuffer(s.keySealed);
      return { key, keyId: keyIdOf(key) };
    } catch {
      console.error(`[backup] Backup key of school ${schoolOid} cannot be unsealed; generating a new one`);
    }
  }
  const key = generateBackupKey();
  const keyId = keyIdOf(key);
  const now = new Date();
  // Conditional write: if two requests race on first use, only one key wins.
  const res = await BackupSettings.updateOne(
    { schoolId: schoolOid, keySealed: s.keySealed ?? { $exists: false } },
    { $set: { keySealed: seal(key), keyId, keyCreatedAt: now, ...(s.keySealed ? { keyReplacedAt: now, recoveryKeyDownloadedAt: null } : {}) } },
  );
  if (res.modifiedCount === 0) return schoolKey(schoolOid);
  return { key, keyId };
}

/* ======================================================================== */
/* Create                                                                    */
/* ======================================================================== */

const FILE_KEY = /^[a-f0-9]{24}\/[A-Za-z0-9_-]+\.[a-z0-9]{1,5}$/;

/** Finds every storage key ("<schoolId>/<uuid>.<ext>") referenced anywhere in the documents. */
function collectFileKeys(value: unknown, prefix: string, out: Set<string>) {
  if (typeof value === "string") {
    if (value.startsWith(prefix) && FILE_KEY.test(value)) out.add(value);
  } else if (Array.isArray(value)) {
    for (const v of value) collectFileKeys(v, prefix, out);
  } else if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    for (const v of Object.values(value)) collectFileKeys(v, prefix, out);
  }
}

function backupStats(collections: Record<string, Doc[]>, files: number, missingFiles: number) {
  const records = Object.values(collections).reduce((n, d) => n + d.length, 0) + 1;
  const fees = collections.StudentFee ?? [];
  return {
    tables: Object.keys(collections).length + 1,
    records,
    files,
    missingFiles,
    students: collections.Student?.length ?? 0,
    feeAccounts: fees.length,
    feePayments: fees.reduce((n, f) => n + ((f.payments as Doc[] | undefined)?.filter((p) => !p.cancelledAt).length ?? 0), 0),
    dailyWork: collections.DailyAssignment?.length ?? 0,
    users: collections.SchoolUser?.length ?? 0,
    notifications: collections.Notification?.length ?? 0,
  };
}

function stamp(date: Date, timezone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}_${parts.hour}-${parts.minute}-${parts.second}`;
}

/** Reads the school's whole dataset straight from MongoDB (raw driver: exact documents, hidden fields included). */
async function snapshot(schoolOid: Types.ObjectId) {
  const school = await School.collection.findOne({ _id: schoolOid });
  if (!school) throw notFound("School");
  const collections: Record<string, Doc[]> = {};
  for (const [name, model] of Object.entries(COLLECTIONS)) {
    collections[name] = (await model.collection.find({ schoolId: schoolOid }).toArray()) as Doc[];
  }
  return { school: school as Doc, collections };
}

export async function createBackup(schoolOid: Types.ObjectId, opts: { kind?: BackupKind; trigger: BackupTrigger; actor?: Actor }) {
  const kind = opts.kind ?? "full";
  const { schoolId } = ref(schoolOid);
  const { key, keyId } = await schoolKey(schoolOid);
  const { school, collections } = await snapshot(schoolOid);

  const files: Array<{ key: string; data: Buffer }> = [];
  const missingFiles: string[] = [];
  if (kind === "full") {
    const keys = new Set<string>();
    collectFileKeys(school, `${schoolId}/`, keys);
    collectFileKeys(collections, `${schoolId}/`, keys);
    for (const k of [...keys].sort()) {
      const data = await storage().get(k);
      if (data) files.push({ key: k, data });
      else missingFiles.push(k);
    }
  }

  const createdAt = new Date();
  const { zip } = buildArchive({ kind, createdAt, school, collections, files, missingFiles });
  const encrypted = encryptBackup(zip, key);
  const tz = (school.settings as { timezone?: string } | undefined)?.timezone ?? "Asia/Kolkata";
  const fileName = `school_${kind}_${stamp(createdAt, tz)}_${opts.trigger}.zip.enc`;
  const storageKey = `backups/${schoolId}/${randomUUID()}.zip.enc`;
  await storage().put(storageKey, encrypted, "application/octet-stream");

  const doc = await Backup.create({
    schoolId: schoolOid,
    fileName,
    storageKey,
    kind,
    trigger: opts.trigger,
    size: encrypted.length,
    sha256: sha256Hex(encrypted),
    keyId,
    stats: backupStats(collections, files.length, missingFiles.length),
    createdById: opts.actor?.userId ? new Types.ObjectId(opts.actor.userId) : undefined,
    createdByName: opts.actor?.name ?? (opts.trigger === "auto" ? "Automatic" : undefined),
    createdAt,
  });

  if (opts.trigger === "auto") {
    const s = await loadSettings(schoolOid);
    await pruneBackups(schoolOid, "auto", s.auto?.keep ?? 7);
  } else if (opts.trigger === "pre-restore") {
    await pruneBackups(schoolOid, "pre-restore", PRE_RESTORE_KEEP);
  }
  return { doc: doc.toObject(), data: encrypted };
}

async function pruneBackups(schoolOid: Types.ObjectId, trigger: BackupTrigger, keep: number) {
  const old = await Backup.find({ schoolId: schoolOid, trigger }).sort({ createdAt: -1 }).skip(keep).select("storageKey").lean();
  for (const b of old) {
    await storage().delete(b.storageKey).catch(() => {});
    await Backup.deleteOne({ _id: b._id, schoolId: schoolOid });
  }
}

/* ======================================================================== */
/* Read / list / delete                                                      */
/* ======================================================================== */

export async function listBackups(schoolOid: Types.ObjectId) {
  return Backup.find({ schoolId: schoolOid }).sort({ createdAt: -1 }).limit(200).lean();
}

export async function getBackupFile(schoolOid: Types.ObjectId, id: string) {
  const doc = await Backup.findOne({ _id: id, schoolId: schoolOid }).lean();
  if (!doc) throw notFound("Backup");
  const data = await storage().get(doc.storageKey);
  if (!data) throw notFound("Backup file");
  return { doc, data };
}

export async function deleteBackup(auth: SchoolAuthContext, id: string, ip: string) {
  const doc = await Backup.findOne({ _id: id, schoolId: auth.schoolOid }).lean();
  if (!doc) throw notFound("Backup");
  await storage().delete(doc.storageKey);
  await Backup.deleteOne({ _id: doc._id, schoolId: auth.schoolOid });
  audit(auth, "backup.delete", { entityType: "Backup", entityId: doc._id, metadata: { fileName: doc.fileName }, ip });
}

/* ======================================================================== */
/* Verify                                                                    */
/* ======================================================================== */

export async function verifyBackup(schoolOid: Types.ObjectId, id: string) {
  const doc = await Backup.findOne({ _id: id, schoolId: schoolOid }).lean();
  if (!doc) throw notFound("Backup");
  let ok = false;
  let message: string;
  try {
    const data = await storage().get(doc.storageKey);
    if (!data) throw new ArchiveError("The backup file is missing from storage");
    if (data.length !== doc.size || sha256Hex(data) !== doc.sha256) throw new ArchiveError("Checksum mismatch: the file has changed since it was made");
    const { key, keyId } = await schoolKey(schoolOid);
    if (readBackupKeyId(data) !== keyId) {
      throw new ArchiveError("Checksum OK, but this backup was made with an earlier backup key. It can be restored with that key's recovery key file.");
    }
    const parsed = parseArchive(decryptBackup(data, key));
    const records = Object.values(parsed.manifest.collections).reduce((n, c) => n + c.count, 0) + 1;
    if (doc.stats?.records !== undefined && doc.stats.records !== records) throw new ArchiveError("Record count differs from when the backup was made");
    ok = true;
    message = `OK: checksum, decryption and ${Object.keys(parsed.manifest.collections).length + 1} tables / ${records} records / ${parsed.files.length} files verified`;
  } catch (e) {
    if (!(e instanceof ArchiveError || e instanceof BackupCryptoError)) throw e;
    message = e.message;
  }
  const verifiedAt = new Date();
  await Backup.updateOne({ _id: doc._id, schoolId: schoolOid }, { $set: { verifiedAt, verifyOk: ok, verifyMessage: message } });
  return { ok, message, verifiedAt };
}

/* ======================================================================== */
/* Restore                                                                   */
/* ======================================================================== */

function remapStrings(value: unknown, from: string, to: string): unknown {
  if (from === to) return value;
  if (typeof value === "string") return value.startsWith(from) && FILE_KEY.test(value) ? to + value.slice(from.length) : value;
  if (Array.isArray(value)) return value.map((v) => remapStrings(v, from, to));
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, remapStrings(v, from, to)]));
  }
  return value;
}

/**
 * Checks a decrypted backup before anything is touched: only known tables,
 * every document belongs to the backup's school, file keys are well-formed.
 * Then rewrites it for the target school (another server gives the school a
 * new id) and disarms queued messages so a restore never re-sends them.
 */
function prepareRestore(parsed: ParsedArchive, target: SchoolRef) {
  const source = parsed.manifest.school.id;
  if (!/^[a-f0-9]{24}$/.test(source) || String(parsed.school._id) !== source) throw badRequest("The backup's school record is invalid");
  const sourceOid = new Types.ObjectId(source);
  const collections: Record<string, Doc[]> = {};
  for (const [name, docs] of Object.entries(parsed.collections)) {
    if (!COLLECTIONS[name]) throw badRequest(`The backup contains an unknown table "${name}"`);
    collections[name] = docs.map((d) => {
      if (!(d._id instanceof Types.ObjectId) || !(d.schoolId instanceof Types.ObjectId) || !d.schoolId.equals(sourceOid)) {
        throw badRequest(`The backup contains a ${name} record that does not belong to its school`);
      }
      const out = remapStrings({ ...d }, `${source}/`, `${target.schoolId}/`) as Doc;
      out.schoolId = target.schoolOid;
      if (name === "Notification" && (out.status === "pending" || out.status === "processing")) {
        Object.assign(out, { status: "failed", failureReason: "Not sent: cancelled by a backup restore", lockedAt: null });
      }
      return out;
    });
  }
  for (const f of parsed.files) {
    if (!f.key.startsWith(`${source}/`) || !FILE_KEY.test(f.key)) throw badRequest("The backup contains an invalid file name");
  }
  const school = remapStrings(parsed.school, `${source}/`, `${target.schoolId}/`) as Doc;
  const schoolSet = Object.fromEntries(SCHOOL_RESTORE_FIELDS.filter((f) => school[f] !== undefined).map((f) => [f, school[f]]));
  const files = parsed.files.map((f) => ({ key: `${target.schoolId}/${f.key.slice(source.length + 1)}`, data: f.data }));
  return { collections, schoolSet, files, sourceSchoolId: source };
}

type Prepared = ReturnType<typeof prepareRestore>;

async function applyRestore(target: SchoolRef, p: Prepared, actor: Actor | undefined, session?: mongoose.ClientSession) {
  const o = session ? { session } : {};
  // Keep the admin doing the restore able to sign in, if the backup predates their account.
  const users = [...(p.collections.SchoolUser ?? [])];
  let keptActor = false;
  if (actor?.userId) {
    const me = await SchoolUser.collection.findOne({ _id: new Types.ObjectId(actor.userId), schoolId: target.schoolOid }, o);
    if (me && !users.some((u) => String(u._id) === actor.userId || u.email === me.email)) {
      users.push(me as Doc);
      keptActor = true;
    }
  }
  const data: Record<string, Doc[]> = { ...p.collections, SchoolUser: users };

  for (const [name, model] of Object.entries(COLLECTIONS)) {
    const docs = data[name] ?? [];
    if (name === "AuditLog") {
      // The activity log is append-only: keep current entries, add the backup's missing ones.
      // (Looked up by _id alone — only ids are read — so entries already on this server are skipped.)
      if (!docs.length) continue;
      const existing = new Set(
        (await model.collection.find({ _id: { $in: docs.map((d) => d._id as Types.ObjectId) } }, { ...o, projection: { _id: 1 } }).toArray()).map((d) => String(d._id)),
      );
      const add = docs.filter((d) => !existing.has(String(d._id)));
      if (add.length) await model.collection.insertMany(add, o);
      continue;
    }
    await model.collection.deleteMany({ schoolId: target.schoolOid }, o);
    if (docs.length) await model.collection.insertMany(docs, o);
  }
  if (Object.keys(p.schoolSet).length) await School.collection.updateOne({ _id: target.schoolOid }, { $set: p.schoolSet }, o);
  return { keptActor };
}

const txnUnsupported = (e: unknown) => {
  const err = e as { code?: number; message?: string };
  return err?.code === 20 || /Transaction numbers are only allowed|replica set|does not support transactions/i.test(err?.message ?? "");
};

/** Applies the restore in a transaction; without transaction support, applies directly and calls rollback() on failure. */
async function applyAtomically(target: SchoolRef, p: Prepared, actor: Actor | undefined, rollback: () => Promise<void>) {
  const session = await mongoose.startSession();
  try {
    let result: { keptActor: boolean } = { keptActor: false };
    await session.withTransaction(async () => {
      result = await applyRestore(target, p, actor, session);
    });
    return { ...result, transactional: true };
  } catch (e) {
    if (!txnUnsupported(e)) throw e;
  } finally {
    await session.endSession();
  }
  // Database without transactions (standalone MongoDB): apply directly, put the safety copy back on failure.
  try {
    return { ...(await applyRestore(target, p, actor)), transactional: false };
  } catch (e) {
    await rollback().catch((rollbackErr) => console.error("[backup] rollback from safety backup failed", rollbackErr));
    throw e;
  }
}

function decodeBackup(file: Buffer, current: { key: Buffer; keyId: string }, keyFile?: Buffer): ParsedArchive {
  try {
    const keyId = readBackupKeyId(file);
    let key: Buffer;
    if (keyId === current.keyId) key = current.key;
    else if (keyFile) {
      key = parseRecoveryKeyFile(keyFile);
      if (keyIdOf(key) !== keyId) throw new BackupCryptoError("The recovery key file does not match this backup. Select the key of the school/server the backup was made on.");
    } else {
      throw new BackupCryptoError("This backup was made with a different backup key (another server, or before the key changed). Also select its Recovery Key File (.key).");
    }
    return parseArchive(decryptBackup(file, key));
  } catch (e) {
    return backupError(e);
  }
}

export interface RestoreResult {
  tables: number;
  records: number;
  filesRestored: number;
  filesSkipped: number;
  safetyBackupId: string;
  safetyBackupFile: string;
  fromOtherSchool: boolean;
  keptYourAccount: boolean;
  /** The signed-in admin's account was replaced by the backup's copy: they must sign in again. */
  signInAgain: boolean;
}

export async function restoreBackup(
  target: SchoolRef & Actor & { role?: string },
  file: Buffer,
  opts: { keyFile?: Buffer; ip?: string; source: string },
): Promise<RestoreResult> {
  const current = await schoolKey(target.schoolOid);
  const parsed = decodeBackup(file, current, opts.keyFile);
  const prepared = prepareRestore(parsed, target);
  const actor: Actor = { userId: target.userId, name: target.name };

  // 1. Safety copy of what is about to be replaced. No safety copy => no restore.
  let safety: Awaited<ReturnType<typeof createBackup>>;
  try {
    safety = await createBackup(target.schoolOid, { kind: "full", trigger: "pre-restore", actor });
  } catch (e) {
    console.error("[backup] safety backup failed", e);
    throw new ApiError(500, "The safety backup of the current data could not be created, so nothing was restored or changed.", "safety_backup_failed");
  }

  // 2. Files first: additive only, existing files are never overwritten.
  let filesRestored = 0;
  for (const f of prepared.files) {
    if (await storage().get(f.key)) continue;
    await storage().put(f.key, f.data, "application/octet-stream");
    filesRestored++;
  }

  // 3. Data, all-or-nothing.
  let applied: { keptActor: boolean; transactional: boolean };
  try {
    applied = await applyAtomically(target, prepared, actor, async () => {
      await applyRestore(target, prepareRestore(parseArchive(decryptBackup(safety.data, current.key)), target), undefined);
    });
  } catch (e) {
    console.error("[backup] restore failed", e);
    const err = e as { code?: number; keyValue?: Record<string, unknown>; message?: string };
    if (err?.code === 11000) {
      const field = Object.keys(err.keyValue ?? {})[0] ?? /dup key: \{ (\w+)/.exec(err.message ?? "")?.[1];
      const why =
        field === "email"
          ? "a login email in the backup is already used by another school on this server"
          : field === "_id"
            ? "records from this backup already exist in another school on this server (it was restored there before)"
            : `a record in the backup (${field ?? "unique value"}) already exists in another school on this server`;
      throw new ApiError(409, `Restore stopped: ${why}. Your data was not changed.`, "conflict");
    }
    throw new ApiError(500, "Restore failed and was rolled back. Your data was not changed.", "restore_failed");
  }

  const records = Object.values(prepared.collections).reduce((n, d) => n + d.length, 0) + 1;
  const tables = Object.keys(prepared.collections).length + 1;
  audit(
    { userId: target.userId ?? String(target.schoolOid), role: (target.role ?? "school_admin") as "school_admin", name: target.name ?? "System", schoolId: target.schoolId },
    "backup.restore",
    {
      entityType: "Backup",
      entityId: safety.doc._id,
      metadata: { source: opts.source, backupCreatedAt: parsed.manifest.createdAt, records, files: filesRestored, fromSchool: prepared.sourceSchoolId, transactional: applied.transactional },
      ip: opts.ip,
    },
  );

  const restoredUsers = prepared.collections.SchoolUser ?? [];
  const sameUser = restoredUsers.find((u) => String(u._id) === target.userId);
  return {
    tables,
    records,
    filesRestored,
    filesSkipped: prepared.files.length - filesRestored,
    safetyBackupId: String(safety.doc._id),
    safetyBackupFile: safety.doc.fileName,
    fromOtherSchool: prepared.sourceSchoolId !== target.schoolId,
    keptYourAccount: applied.keptActor,
    signInAgain: !applied.keptActor && !sameUser,
  };
}

export async function restoreSavedBackup(auth: SchoolAuthContext, id: string, ip: string) {
  const { doc, data } = await getBackupFile(auth.schoolOid, id);
  return restoreBackup(auth, data, { ip, source: `saved:${doc.fileName}` });
}

/* ======================================================================== */
/* Recovery key                                                              */
/* ======================================================================== */

export async function recoveryKeyFile(auth: SchoolAuthContext, ip: string) {
  const { key } = await schoolKey(auth.schoolOid);
  const [s, school] = await Promise.all([loadSettings(auth.schoolOid), School.findById(auth.schoolOid).select("name code").lean()]);
  const file = buildRecoveryKeyFile(key, { id: auth.schoolId, name: school?.name ?? "" }, s.keyCreatedAt ?? new Date());
  await BackupSettings.updateOne({ schoolId: auth.schoolOid }, { $set: { recoveryKeyDownloadedAt: new Date() } });
  audit(auth, "backup.recovery_key_download", { ip });
  return { file, fileName: `${school?.code ?? "school"}_backup_recovery_${file.keyId}.key` };
}

/* ======================================================================== */
/* Overview & settings                                                       */
/* ======================================================================== */

export async function backupOverview(schoolOid: Types.ObjectId) {
  const s = await loadSettings(schoolOid);
  const [backups, lastAuto] = await Promise.all([
    listBackups(schoolOid),
    Backup.findOne({ schoolId: schoolOid, trigger: "auto" }).sort({ createdAt: -1 }).select("createdAt").lean(),
  ]);
  const autoCount = backups.filter((b) => b.trigger === "auto").length;
  return {
    auto: {
      enabled: s.auto?.enabled !== false,
      keep: s.auto?.keep ?? 7,
      kept: autoCount,
      lastBackupAt: lastAuto?.createdAt ?? null,
      lastError: s.auto?.lastError ?? null,
      checkIntervalMinutes: env.backup.checkIntervalMinutes,
      schedulerEnabled: env.backup.schedulerEnabled,
    },
    storage: env.storage.driver === "azure" ? { driver: "azure", location: `Azure Blob container "${env.storage.azureContainer}" › backups/` } : { driver: "local", location: `Server disk › ${env.storage.localDir.replace(/\\/g, "/")}/backups/` },
    key: {
      keyId: s.keyId ?? null,
      createdAt: s.keyCreatedAt ?? null,
      replacedAt: s.keyReplacedAt ?? null,
      downloadedAt: s.recoveryKeyDownloadedAt ?? null,
    },
    drive: {
      available: drive.driveAvailable(),
      connected: Boolean(s.drive?.refreshTokenSealed),
      accountEmail: s.drive?.accountEmail ?? null,
      autoUpload: s.drive?.autoUpload !== false,
      lastUploadAt: s.drive?.lastUploadAt ?? null,
      lastError: s.drive?.lastError ?? null,
      redirectUri: drive.driveRedirectUri(),
    },
    email: {
      sender: s.email?.sender ?? "",
      passwordSet: Boolean(s.email?.passwordSealed),
      recipients: s.email?.recipients ?? [],
      host: s.email?.host ?? "smtp.gmail.com",
      port: s.email?.port ?? 587,
      autoDaily: Boolean(s.email?.autoDaily),
      lastSentAt: s.email?.lastSentAt ?? null,
      lastError: s.email?.lastError ?? null,
      maxMb: Math.round(env.backup.emailMaxBytes / 1024 / 1024),
      ports: ALLOWED_SMTP_PORTS,
    },
    backups,
  };
}

export const updateBackupSettingsSchema = z.object({
  auto: z.object({ enabled: z.boolean().optional(), keep: z.number().int().min(1).max(60).optional() }).optional(),
  drive: z.object({ autoUpload: z.boolean().optional() }).optional(),
  email: z
    .object({
      sender: z.union([z.literal(""), z.string().trim().toLowerCase().email("Sender email is not valid")]).optional(),
      /** Empty/omitted keeps the saved password. Spaces (as Gmail shows it) are removed. */
      password: z.string().max(200).optional(),
      clearPassword: z.boolean().optional(),
      recipients: z.array(z.string().trim().toLowerCase().email("A recipient email is not valid")).max(10, "At most 10 recipients").optional(),
      host: z.string().trim().toLowerCase().max(120).optional(),
      port: z.number().int().optional(),
      autoDaily: z.boolean().optional(),
    })
    .optional(),
});

export async function updateBackupSettings(auth: SchoolAuthContext, input: z.infer<typeof updateBackupSettingsSchema>, ip: string) {
  const current = await loadSettings(auth.schoolOid);
  const $set: Record<string, unknown> = {};
  if (input.auto?.enabled !== undefined) $set["auto.enabled"] = input.auto.enabled;
  if (input.auto?.keep !== undefined) $set["auto.keep"] = input.auto.keep;
  if (input.drive?.autoUpload !== undefined) $set["drive.autoUpload"] = input.drive.autoUpload;
  const e = input.email;
  if (e) {
    const host = e.host ?? current.email?.host ?? "smtp.gmail.com";
    const port = e.port ?? current.email?.port ?? 587;
    if (e.host !== undefined || e.port !== undefined) {
      try {
        assertSafeSmtpHost(host, port);
      } catch (err) {
        throw badRequest((err as Error).message);
      }
      $set["email.host"] = host;
      $set["email.port"] = port;
    }
    if (e.sender !== undefined) $set["email.sender"] = e.sender;
    if (e.recipients !== undefined) $set["email.recipients"] = [...new Set(e.recipients)];
    if (e.autoDaily !== undefined) $set["email.autoDaily"] = e.autoDaily;
    const pw = e.password?.replace(/\s+/g, "");
    if (e.clearPassword) $set["email.passwordSealed"] = null;
    else if (pw) $set["email.passwordSealed"] = seal(pw);
    const willHave = {
      sender: e.sender ?? current.email?.sender,
      password: e.clearPassword ? null : pw || current.email?.passwordSealed,
      recipients: e.recipients ?? current.email?.recipients ?? [],
    };
    if ((e.autoDaily ?? current.email?.autoDaily) && (!willHave.sender || !willHave.password || !willHave.recipients.length)) {
      throw badRequest("To email the daily backup, fill in the sender email, app password and at least one recipient");
    }
  }
  if (Object.keys($set).length) await BackupSettings.updateOne({ schoolId: auth.schoolOid }, { $set });
  audit(auth, "backup.settings_update", { metadata: { sections: Object.keys(input) }, ip });
  return backupOverview(auth.schoolOid);
}

/* ======================================================================== */
/* Email                                                                     */
/* ======================================================================== */

async function smtpConfig(schoolOid: Types.ObjectId) {
  const s = await loadSettings(schoolOid);
  const em = s.email;
  if (!em?.sender || !em.passwordSealed || !em.recipients?.length) {
    throw badRequest("Save the sender email, app password and at least one recipient first");
  }
  let password: string;
  try {
    password = unseal(em.passwordSealed);
  } catch {
    throw badRequest("The saved app password can no longer be read. Enter it again and save.");
  }
  return { cfg: { host: em.host ?? "smtp.gmail.com", port: em.port ?? 587, sender: em.sender, password }, to: em.recipients };
}

async function mailOrBadRequest(schoolOid: Types.ObjectId, fn: () => Promise<void>) {
  try {
    await fn();
    await BackupSettings.updateOne({ schoolId: schoolOid }, { $set: { "email.lastSentAt": new Date(), "email.lastError": null } });
  } catch (e) {
    if (!(e instanceof EmailError)) throw e;
    await BackupSettings.updateOne({ schoolId: schoolOid }, { $set: { "email.lastError": e.message } });
    throw badRequest(e.message);
  }
}

export async function sendTestEmail(auth: SchoolAuthContext) {
  const { cfg, to } = await smtpConfig(auth.schoolOid);
  const school = await School.findById(auth.schoolOid).select("name").lean();
  await mailOrBadRequest(auth.schoolOid, () =>
    sendMail(cfg, {
      to,
      subject: `${school?.name ?? "School"} — backup email test`,
      text: `This is a test from SchoolConnect. Backup emails for ${school?.name ?? "your school"} will arrive at this address.`,
    }),
  );
  return { sentTo: to };
}

/**
 * Emails the newest backup: a fresh full backup, or — when that is larger than
 * the email limit — a data-only backup (no photos/attachments) instead.
 */
export async function emailBackup(schoolOid: Types.ObjectId, opts: { trigger: BackupTrigger; actor?: Actor; existing?: Awaited<ReturnType<typeof createBackup>> }) {
  const { cfg, to } = await smtpConfig(schoolOid);
  let b = opts.existing ?? (await createBackup(schoolOid, { kind: "full", trigger: opts.trigger, actor: opts.actor }));
  let downgraded = false;
  if (b.data.length > env.backup.emailMaxBytes) {
    b = await createBackup(schoolOid, { kind: "data", trigger: opts.trigger, actor: opts.actor });
    downgraded = true;
  }
  if (b.data.length > env.backup.emailMaxBytes) throw badRequest("Even the data-only backup is too large to email. Use Download or Google Drive instead.");
  const school = await School.findById(schoolOid).select("name").lean();
  const name = school?.name ?? "School";
  await mailOrBadRequest(schoolOid, () =>
    sendMail(cfg, {
      to,
      subject: `${name} — backup ${b.doc.fileName}`,
      text: [
        `Encrypted ${b.doc.kind === "full" ? "full" : "data-only"} backup of ${name} is attached (${(b.data.length / 1024).toFixed(1)} KB).`,
        ...(downgraded ? ["The full backup with photos was larger than the email limit, so this copy contains the data without photos/attachments."] : []),
        "",
        "To restore: Backup & Restore › Restore Backup. On a different server you also need the school's Recovery Key File (.key).",
      ].join("\n"),
      attachment: { filename: b.doc.fileName, content: b.data },
    }),
  );
  await Backup.updateOne({ _id: b.doc._id, schoolId: schoolOid }, { $set: { emailedAt: new Date() } });
  return { sentTo: to, fileName: b.doc.fileName, kind: b.doc.kind, size: b.data.length, downgraded };
}

/* ======================================================================== */
/* Google Drive                                                              */
/* ======================================================================== */

const STATE_AUD = "google-drive-connect";
const stateKey = () => new TextEncoder().encode(env.jwtSecret);

export async function driveConnectUrl(auth: SchoolAuthContext) {
  if (!drive.driveAvailable()) throw badRequest("Google Drive backup is not set up on this server (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET)");
  const state = await new SignJWT({ s: auth.schoolId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(auth.userId)
    .setAudience(STATE_AUD)
    .setExpirationTime("10m")
    .sign(stateKey());
  return drive.driveAuthUrl(state);
}

/** OAuth callback. The signed state (made for a school admin, 10 minutes) says which school is connecting. */
export async function driveConnectCallback(code: string, state: string) {
  let schoolId: string;
  let userId: string;
  try {
    const { payload } = await jwtVerify(state, stateKey(), { audience: STATE_AUD, algorithms: ["HS256"] });
    schoolId = String(payload.s);
    userId = String(payload.sub);
  } catch {
    throw badRequest("The Google sign-in link expired. Click Connect again.");
  }
  const schoolOid = new Types.ObjectId(schoolId);
  const admin = await SchoolUser.findOne({ _id: userId, schoolId: schoolOid, role: "school_admin", isActive: true }).select("name").lean();
  if (!admin) throw badRequest("Only an active school admin can connect Google Drive");
  const { refreshToken, accountEmail } = await drive.exchangeCode(code);
  await loadSettings(schoolOid);
  await BackupSettings.updateOne(
    { schoolId: schoolOid },
    { $set: { "drive.refreshTokenSealed": seal(refreshToken), "drive.accountEmail": accountEmail ?? null, "drive.connectedAt": new Date(), "drive.lastError": null, "drive.folderId": null } },
  );
  audit({ userId, role: "school_admin", name: admin.name, schoolId }, "backup.drive_connect", { metadata: { accountEmail } });
}

async function driveSession(schoolOid: Types.ObjectId) {
  const s = await loadSettings(schoolOid);
  if (!s.drive?.refreshTokenSealed) throw badRequest("Google Drive is not connected");
  let token: string;
  try {
    token = await drive.accessToken(unseal(s.drive.refreshTokenSealed));
  } catch (e) {
    const msg = e instanceof drive.DriveError ? `${e.message}. Disconnect and connect Google Drive again.` : "Google Drive access can no longer be read. Connect again.";
    await BackupSettings.updateOne({ schoolId: schoolOid }, { $set: { "drive.lastError": msg } });
    throw badRequest(msg);
  }
  const school = await School.findById(schoolOid).select("name").lean();
  const folderId = await drive.ensureFolder(token, s.drive.folderId ?? undefined, `SchoolConnect Backups - ${school?.name ?? "School"}`);
  if (folderId !== s.drive.folderId) await BackupSettings.updateOne({ schoolId: schoolOid }, { $set: { "drive.folderId": folderId } });
  return { token, folderId };
}

/** Uploads a saved backup (or a fresh full one) to the school's Drive folder. */
export async function uploadToDrive(schoolOid: Types.ObjectId, opts: { backupId?: string; actor?: Actor; existing?: Awaited<ReturnType<typeof createBackup>> }) {
  try {
    const { token, folderId } = await driveSession(schoolOid);
    const b = opts.existing ?? (opts.backupId ? await getBackupFile(schoolOid, opts.backupId) : await createBackup(schoolOid, { kind: "full", trigger: "manual", actor: opts.actor }));
    const fileId = await drive.uploadFile(token, folderId, b.doc.fileName, b.data);
    const now = new Date();
    await Promise.all([
      Backup.updateOne({ _id: b.doc._id, schoolId: schoolOid }, { $set: { "drive.fileId": fileId, "drive.uploadedAt": now } }),
      BackupSettings.updateOne({ schoolId: schoolOid }, { $set: { "drive.lastUploadAt": now, "drive.lastError": null } }),
    ]);
    return { fileId, fileName: b.doc.fileName };
  } catch (e) {
    if (e instanceof drive.DriveError) {
      await BackupSettings.updateOne({ schoolId: schoolOid }, { $set: { "drive.lastError": e.message } });
      throw badRequest(e.message);
    }
    throw e;
  }
}

export async function listDriveBackups(schoolOid: Types.ObjectId) {
  try {
    const { token, folderId } = await driveSession(schoolOid);
    return await drive.listFiles(token, folderId);
  } catch (e) {
    if (e instanceof drive.DriveError) throw badRequest(e.message);
    throw e;
  }
}

export async function disconnectDrive(auth: SchoolAuthContext, ip: string) {
  const s = await loadSettings(auth.schoolOid);
  if (s.drive?.refreshTokenSealed) {
    try {
      await drive.revoke(unseal(s.drive.refreshTokenSealed));
    } catch {
      /* token unreadable: just forget it */
    }
  }
  await BackupSettings.updateOne(
    { schoolId: auth.schoolOid },
    { $set: { "drive.refreshTokenSealed": null, "drive.accountEmail": null, "drive.folderId": null, "drive.connectedAt": null, "drive.lastError": null } },
  );
  audit(auth, "backup.drive_disconnect", { ip });
}

/* ======================================================================== */
/* Automatic daily backup (called by the scheduler)                          */
/* ======================================================================== */

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Runs the daily backup for one school if it is due. The due-check and the
 * "I'm running it" mark are one atomic update, so several app instances never
 * back up the same school twice.
 */
export async function runAutoBackupIfDue(schoolOid: Types.ObjectId, now = new Date()): Promise<"skipped" | "done" | "failed"> {
  await loadSettings(schoolOid);
  const claimed = await BackupSettings.findOneAndUpdate(
    { schoolId: schoolOid, "auto.enabled": { $ne: false }, $or: [{ "auto.lastRunAt": null }, { "auto.lastRunAt": { $lte: new Date(now.getTime() - DAY_MS + 60_000) } }] },
    { $set: { "auto.lastRunAt": now } },
    { returnDocument: "after" },
  ).lean();
  if (!claimed) return "skipped";

  let b: Awaited<ReturnType<typeof createBackup>>;
  try {
    b = await createBackup(schoolOid, { kind: "full", trigger: "auto" });
    await BackupSettings.updateOne({ schoolId: schoolOid }, { $set: { "auto.lastOkAt": new Date(), "auto.lastError": null } });
  } catch (e) {
    console.error(`[backup] automatic backup failed for school ${schoolOid}`, e);
    await BackupSettings.updateOne({ schoolId: schoolOid }, { $set: { "auto.lastError": (e as Error).message ?? "Backup failed" } });
    return "failed";
  }
  // Extra copies are best effort: their errors are saved and shown on the page.
  if (claimed.drive?.refreshTokenSealed && claimed.drive.autoUpload !== false) {
    await uploadToDrive(schoolOid, { existing: b }).catch((e) => console.error(`[backup] Drive upload failed for school ${schoolOid}:`, (e as Error).message));
  }
  if (claimed.email?.autoDaily) {
    await emailBackup(schoolOid, { trigger: "auto", existing: b }).catch((e) => console.error(`[backup] backup email failed for school ${schoolOid}:`, (e as Error).message));
  }
  return "done";
}
