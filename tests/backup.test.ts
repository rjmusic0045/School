/**
 * Backup & Restore tests: crypto, archive format, and the full service flow
 * against an in-memory MongoDB seeded with the demo schools. Google Drive is
 * exercised against a stubbed `fetch`, so no network access is needed.
 *
 * Run: npm test
 */
import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

// Configure the app before any server module reads process.env.
const storageDir = mkdtempSync(path.join(tmpdir(), "sc-backup-test-"));
delete process.env.MONGODB_URI;
Object.assign(process.env, {
  STORAGE_DRIVER: "local",
  STORAGE_LOCAL_DIR: storageDir,
  NOTIFICATION_WORKER: "false",
  BACKUP_SCHEDULER: "false",
  SEED_DEMO_DATA: "true",
  BACKUP_MASTER_KEY: "test-master-key-1",
  GOOGLE_CLIENT_ID: "test-client.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "test-secret",
  APP_URL: "http://localhost:3000",
});

type Svc = typeof import("../src/server/services/backup.service");
type Models = typeof import("../src/server/models");
type Crypto = typeof import("../src/server/backup/crypto");
type Archive = typeof import("../src/server/backup/archive");
type Ctx = import("../src/server/http/handler").SchoolAuthContext;

let svc: Svc;
let m: Models;
let crypto: Crypto;
let archive: Archive;
let mongoose: typeof import("mongoose").default;
let storage: typeof import("../src/server/storage").storage;
let ApiError: typeof import("../src/server/http/errors").ApiError;
let auth: Ctx;

const PNG = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8cfc0f01f0005000201a0a5c8b50000000049454e44ae426082", "hex");

const SCHOOL_TABLES = ["SchoolUser", "Student", "Guardian", "StudentFee", "DailyAssignment", "Notification", "NotificationPreference", "Teacher", "TeacherAssignment", "AcademicYear", "Class", "Section", "Subject", "NotificationTemplate"];
/** Removes a school's data (as if it never existed on this server). */
async function wipeSchool(schoolId: import("mongoose").Types.ObjectId) {
  for (const name of SCHOOL_TABLES) await mongoose.model(name).collection.deleteMany({ schoolId });
}

async function rejectsWith(p: Promise<unknown>, status: number, re?: RegExp) {
  await assert.rejects(p, (e: unknown) => {
    assert.ok(e instanceof ApiError, `expected ApiError, got ${String(e)}`);
    assert.equal(e.status, status, e.message);
    if (re) assert.match(e.message, re);
    return true;
  });
}

before(async () => {
  ({ default: mongoose } = await import("mongoose"));
  const { connectDB } = await import("../src/server/db/connect");
  await connectDB();
  svc = await import("../src/server/services/backup.service");
  m = await import("../src/server/models");
  crypto = await import("../src/server/backup/crypto");
  archive = await import("../src/server/backup/archive");
  ({ storage } = await import("../src/server/storage"));
  ({ ApiError } = await import("../src/server/http/errors"));

  const school = await m.School.findOne({ code: "abc-school-hyderabad" }).lean();
  const admin = await m.SchoolUser.findOne({ schoolId: school!._id, email: "admin@abcschool.test" }).lean();
  auth = { userId: String(admin!._id), role: "school_admin", name: admin!.name, schoolId: String(school!._id), schoolOid: school!._id };

  // Give the school a logo file so "full" backups carry a photo.
  const logoKey = `${auth.schoolId}/0b6e2a9c-1111-4c3e-9a51-6a0c2f8d1e01.png`;
  await storage().put(logoKey, PNG, "image/png");
  await m.School.updateOne({ _id: auth.schoolOid }, { $set: { logoKey } });
});

after(async () => {
  await mongoose.disconnect();
  rmSync(storageDir, { recursive: true, force: true });
});

/* ------------------------------------------------------------------------ */

describe("crypto", () => {
  it("seals and unseals secrets with the master key", () => {
    const s = crypto.seal("app-password-123");
    assert.notEqual(s, "app-password-123");
    assert.equal(crypto.unseal(s), "app-password-123");
  });

  it("encrypts backups so only the right key opens them, and detects tampering", () => {
    const key = crypto.generateBackupKey();
    const plain = Buffer.from("hello backup");
    const enc = crypto.encryptBackup(plain, key);
    assert.equal(crypto.readBackupKeyId(enc), crypto.keyIdOf(key));
    assert.deepEqual(crypto.decryptBackup(enc, key), plain);

    assert.throws(() => crypto.decryptBackup(enc, crypto.generateBackupKey()), /different key/);
    const tampered = Buffer.from(enc);
    tampered[tampered.length - 1] ^= 0xff;
    assert.throws(() => crypto.decryptBackup(tampered, key), /damaged or has been modified/);
    assert.throws(() => crypto.readBackupKeyId(Buffer.from("PK\u0003\u0004 not ours at all, really")), /not a SchoolConnect backup/);
  });

  it("round-trips the recovery key file and rejects junk", () => {
    const key = crypto.generateBackupKey();
    const file = crypto.buildRecoveryKeyFile(key, { id: "x", name: "X" }, new Date());
    assert.deepEqual(crypto.parseRecoveryKeyFile(JSON.stringify(file)), key);
    assert.throws(() => crypto.parseRecoveryKeyFile("not json"), /not valid/);
    assert.throws(() => crypto.parseRecoveryKeyFile(JSON.stringify({ ...file, keyId: "0000000000000000" })), /damaged/);
  });
});

describe("archive", () => {
  it("keeps ObjectIds and Dates exact and checks every entry", () => {
    const { Types } = mongoose;
    const id = new Types.ObjectId();
    const when = new Date("2026-09-28T06:25:11.000Z");
    const { zip, manifest } = archive.buildArchive({
      kind: "full",
      createdAt: when,
      school: { _id: id, name: "S", code: "s" },
      collections: { Student: [{ _id: new Types.ObjectId(), schoolId: id, dob: when }] },
      files: [{ key: `${id}/a.png`, data: PNG }],
      missingFiles: [],
    });
    assert.equal(manifest.collections.Student.count, 1);
    const parsed = archive.parseArchive(zip);
    const st = parsed.collections.Student[0];
    assert.ok(st.schoolId instanceof Types.ObjectId && st.schoolId.equals(id));
    assert.ok(st.dob instanceof Date && st.dob.getTime() === when.getTime());
    assert.deepEqual(parsed.files[0].data, PNG);
    assert.throws(() => archive.parseArchive(Buffer.from("nope")), /not a valid ZIP/);
  });
});

/* ------------------------------------------------------------------------ */

describe("backup service", () => {
  let fullId: string;

  it("creates an encrypted full backup with data and photos", async () => {
    const { doc, data } = await svc.createBackup(auth.schoolOid, { kind: "full", trigger: "manual", actor: auth });
    fullId = String(doc._id);
    assert.match(doc.fileName, /^school_full_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}_manual\.zip\.enc$/);
    assert.ok(doc.storageKey.startsWith(`backups/${auth.schoolId}/`), "stored outside the attachment prefix");
    assert.equal(doc.sha256, crypto.sha256Hex(data));
    const students = await m.Student.countDocuments({ schoolId: auth.schoolOid });
    assert.ok(students > 0);
    assert.equal(doc.stats?.students, students);
    assert.equal(doc.stats?.files, 1);
    assert.ok((doc.stats?.tables ?? 0) >= 16);
    // Not readable as plain ZIP / JSON.
    assert.ok(!data.includes(Buffer.from("admin@abcschool.test")));
  });

  it("creates a data-only backup without photos", async () => {
    const { doc } = await svc.createBackup(auth.schoolOid, { kind: "data", trigger: "manual", actor: auth });
    assert.equal(doc.kind, "data");
    assert.equal(doc.stats?.files, 0);
  });

  it("verifies a good backup and flags a modified one", async () => {
    const ok = await svc.verifyBackup(auth.schoolOid, fullId);
    assert.equal(ok.ok, true, ok.message);

    const { doc, data } = await svc.getBackupFile(auth.schoolOid, fullId);
    const bad = Buffer.from(data);
    bad[100] ^= 0x01;
    await storage().put(doc.storageKey, bad, "application/octet-stream");
    const res = await svc.verifyBackup(auth.schoolOid, fullId);
    assert.equal(res.ok, false);
    assert.match(res.message, /Checksum mismatch/);
    await storage().put(doc.storageKey, data, "application/octet-stream");
    assert.equal((await svc.verifyBackup(auth.schoolOid, fullId)).ok, true);
  });

  it("keeps each school's backups private", async () => {
    const other = await m.School.findOne({ code: "sunrise-public-school-vijayawada" }).lean();
    const list = await svc.listBackups(other!._id);
    assert.equal(list.length, 0);
    await rejectsWith(svc.getBackupFile(other!._id, fullId), 404);
  });

  it("restores a saved backup: replaces data, takes a safety backup, never re-sends messages", async () => {
    const student = await m.Student.findOne({ schoolId: auth.schoolOid }).lean();
    // A queued message inside the backup must not be sent again after restore.
    const notif = await m.Notification.findOne({ schoolId: auth.schoolOid }).lean();
    if (notif) await m.Notification.updateOne({ _id: notif._id, schoolId: auth.schoolOid }, { $set: { status: "pending" } });
    const { doc: before } = await svc.createBackup(auth.schoolOid, { kind: "full", trigger: "manual", actor: auth });

    // Change things after the backup.
    await m.Student.deleteOne({ _id: student!._id, schoolId: auth.schoolOid });
    await m.School.updateOne({ _id: auth.schoolOid }, { $set: { name: "Renamed School", status: "active" } });
    await m.Student.create({ ...student, _id: new mongoose.Types.ObjectId(), admissionNo: "NEW-AFTER-BACKUP" });
    const logsBefore = await m.AuditLog.countDocuments({ schoolId: auth.schoolOid });

    const r = await svc.restoreSavedBackup(auth, String(before._id), "127.0.0.1");
    assert.equal(r.signInAgain, false);
    assert.equal(r.fromOtherSchool, false);

    assert.ok(await m.Student.findOne({ _id: student!._id, schoolId: auth.schoolOid }).lean(), "deleted student is back");
    assert.equal(await m.Student.countDocuments({ schoolId: auth.schoolOid, admissionNo: "NEW-AFTER-BACKUP" }), 0, "newer student is gone");
    assert.equal((await m.School.findById(auth.schoolOid).lean())!.name, "ABC School");
    assert.ok((await m.AuditLog.countDocuments({ schoolId: auth.schoolOid })) >= logsBefore, "activity log is never shrunk");
    if (notif) {
      const n = await m.Notification.findOne({ _id: notif._id, schoolId: auth.schoolOid }).lean();
      assert.equal(n!.status, "failed");
      assert.match(String(n!.failureReason), /cancelled by a backup restore/);
    }
    const safety = await m.Backup.findOne({ schoolId: auth.schoolOid, _id: r.safetyBackupId }).lean();
    assert.equal(safety?.trigger, "pre-restore");
    // The safety copy holds the pre-restore state (with the newer student).
    assert.equal(safety?.stats?.students, (before.stats?.students ?? 0));
  });

  it("restores the photo file only if it is missing, never overwriting", async () => {
    const school = await m.School.findById(auth.schoolOid).lean();
    await storage().delete(school!.logoKey!);
    const r = await svc.restoreSavedBackup(auth, fullId, "127.0.0.1");
    assert.equal(r.filesRestored, 1);
    assert.deepEqual(await storage().get(school!.logoKey!), PNG);
    const again = await svc.restoreSavedBackup(auth, fullId, "127.0.0.1");
    assert.equal(again.filesRestored, 0);
    assert.equal(again.filesSkipped, 1);
  });

  it("keeps the restoring admin's account if the backup predates it", async () => {
    const { doc } = await svc.createBackup(auth.schoolOid, { kind: "data", trigger: "manual", actor: auth });
    const newAdmin = await m.SchoolUser.create({ schoolId: auth.schoolOid, name: "New Admin", email: "newadmin@abcschool.test", passwordHash: "x", role: "school_admin" });
    const newAuth: Ctx = { ...auth, userId: String(newAdmin._id), name: "New Admin" };
    const r = await svc.restoreSavedBackup(newAuth, String(doc._id), "127.0.0.1");
    assert.equal(r.keptYourAccount, true);
    assert.ok(await m.SchoolUser.findOne({ _id: newAdmin._id, schoolId: auth.schoolOid }).lean());
    await m.SchoolUser.deleteOne({ _id: newAdmin._id, schoolId: auth.schoolOid });
  });

  it("needs the recovery key file once the school key has changed (new server)", async () => {
    const { data } = await svc.getBackupFile(auth.schoolOid, fullId);
    const { file: keyFile } = await svc.recoveryKeyFile(auth, "127.0.0.1");

    // Simulate a different server: the stored key can no longer be unsealed.
    await m.BackupSettings.updateOne({ schoolId: auth.schoolOid }, { $set: { keySealed: "v1:AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" } });
    await rejectsWith(svc.restoreBackup(auth, data, { source: "test" }), 400, /Recovery Key File/);
    const s = await m.BackupSettings.findOne({ schoolId: auth.schoolOid }).lean();
    assert.ok(s?.keyReplacedAt, "a new key was created and the change recorded");
    assert.notEqual(s?.keyId, keyFile.keyId);

    await rejectsWith(svc.restoreBackup(auth, data, { source: "test", keyFile: Buffer.from(JSON.stringify(crypto.buildRecoveryKeyFile(crypto.generateBackupKey(), { id: "x", name: "x" }, new Date()))) }), 400, /does not match/);
    const r = await svc.restoreBackup(auth, data, { source: "test", keyFile: Buffer.from(JSON.stringify(keyFile)) });
    assert.ok(r.records > 0);
    // Verify reports old-key backups honestly instead of "damaged".
    const v = await svc.verifyBackup(auth.schoolOid, fullId);
    assert.equal(v.ok, false);
    assert.match(v.message, /earlier backup key/);
  });

  it("rejects a crafted backup that carries another school's records, changing nothing", async () => {
    const { key } = await import("../src/server/backup/crypto").then(async (c) => {
      const { file } = await svc.recoveryKeyFile(auth, "127.0.0.1");
      return { key: c.parseRecoveryKeyFile(JSON.stringify(file)) };
    });
    const other = await m.School.findOne({ code: "sunrise-public-school-vijayawada" }).lean();
    const school = await m.School.collection.findOne({ _id: auth.schoolOid });
    const { zip } = archive.buildArchive({
      kind: "data",
      createdAt: new Date(),
      school: school!,
      collections: { Student: [{ _id: new mongoose.Types.ObjectId(), schoolId: other!._id, name: "Injected" }] },
      files: [],
      missingFiles: [],
    });
    const before = await m.Student.countDocuments({ schoolId: auth.schoolOid });
    await rejectsWith(svc.restoreBackup(auth, crypto.encryptBackup(zip, key), { source: "test" }), 400, /does not belong/);
    assert.equal(await m.Student.countDocuments({ schoolId: auth.schoolOid }), before);
    assert.equal(await m.Student.countDocuments({ schoolId: other!._id, name: "Injected" }), 0);
  });

  it("restores into a different school (moved to a new server) with ids and file paths remapped", async () => {
    const { data } = await svc.createBackup(auth.schoolOid, { kind: "full", trigger: "manual", actor: auth });
    const { file: keyFile } = await svc.recoveryKeyFile(auth, "127.0.0.1");
    const target = await m.School.create({ name: "New Server School", code: "new-server-school", email: "n@x.test", phone: "+919876500999", status: "active" });
    const tAuth: Ctx = { ...auth, userId: String(new mongoose.Types.ObjectId()), schoolId: String(target._id), schoolOid: target._id };

    // Same server: the backup's logins already exist in ABC School -> stopped, rolled back.
    await rejectsWith(svc.restoreBackup(tAuth, data, { source: "test", keyFile: Buffer.from(JSON.stringify(keyFile)) }), 409, /already exist in another school/);
    assert.equal(await m.Student.countDocuments({ schoolId: target._id }), 0);

    // On a fresh server the original school is not there.
    const abcStudents = await m.Student.countDocuments({ schoolId: auth.schoolOid });
    await wipeSchool(auth.schoolOid);
    const r = await svc.restoreBackup(tAuth, data, { source: "test", keyFile: Buffer.from(JSON.stringify(keyFile)) });
    assert.equal(r.fromOtherSchool, true);
    assert.equal(r.signInAgain, true);
    assert.equal(await m.Student.countDocuments({ schoolId: target._id }), abcStudents);
    const t = await m.School.findById(target._id).lean();
    assert.equal(t!.name, "ABC School");
    assert.equal(t!.code, "new-server-school", "code/status are not taken from the backup");
    assert.ok(t!.logoKey!.startsWith(`${target._id}/`));
    assert.deepEqual(await storage().get(t!.logoKey!), PNG);

    // Put ABC back for the remaining tests.
    await wipeSchool(target._id);
    await svc.restoreBackup(auth, data, { source: "test" });
    assert.ok(await m.SchoolUser.findOne({ schoolId: auth.schoolOid, email: "admin@abcschool.test" }).lean());
  });

  it("runs the automatic backup once a day and keeps only the configured number", async () => {
    await m.BackupSettings.updateOne({ schoolId: auth.schoolOid }, { $set: { "auto.keep": 2, "auto.lastRunAt": null } });
    const t0 = new Date();
    assert.equal(await svc.runAutoBackupIfDue(auth.schoolOid, t0), "done");
    assert.equal(await svc.runAutoBackupIfDue(auth.schoolOid, new Date(t0.getTime() + 60 * 60_000)), "skipped");
    assert.equal(await svc.runAutoBackupIfDue(auth.schoolOid, new Date(t0.getTime() + 25 * 3600_000)), "done");
    assert.equal(await svc.runAutoBackupIfDue(auth.schoolOid, new Date(t0.getTime() + 50 * 3600_000)), "done");
    const autos = await m.Backup.find({ schoolId: auth.schoolOid, trigger: "auto" }).lean();
    assert.equal(autos.length, 2);
    for (const b of autos) assert.ok(await storage().get(b.storageKey));

    await m.BackupSettings.updateOne({ schoolId: auth.schoolOid }, { $set: { "auto.enabled": false, "auto.lastRunAt": null } });
    assert.equal(await svc.runAutoBackupIfDue(auth.schoolOid), "skipped");
    await m.BackupSettings.updateOne({ schoolId: auth.schoolOid }, { $set: { "auto.enabled": true } });
  });

  it("validates email settings and never returns the password", async () => {
    await rejectsWith(svc.updateBackupSettings(auth, { email: { host: "127.0.0.1", port: 587 } }, "ip"), 400, /public host name/);
    await rejectsWith(svc.updateBackupSettings(auth, { email: { host: "smtp.gmail.com", port: 3306 } }, "ip"), 400, /Port/);
    await rejectsWith(svc.updateBackupSettings(auth, { email: { autoDaily: true } }, "ip"), 400, /sender email/);
    await rejectsWith(svc.sendTestEmail(auth), 400, /Save the sender/);

    const o = await svc.updateBackupSettings(
      auth,
      { email: { sender: "school@gmail.com", password: "abcd efgh ijkl mnop", recipients: ["owner@gmail.com", "owner@gmail.com"], host: "smtp.gmail.com", port: 587, autoDaily: true } },
      "ip",
    );
    assert.equal(o.email.passwordSet, true);
    assert.deepEqual(o.email.recipients, ["owner@gmail.com"]);
    assert.ok(!JSON.stringify(o).includes("abcdefghijklmnop"));
    const s = await m.BackupSettings.findOne({ schoolId: auth.schoolOid }).lean();
    assert.equal(crypto.unseal(s!.email!.passwordSealed!), "abcdefghijklmnop");
    await svc.updateBackupSettings(auth, { email: { autoDaily: false } }, "ip");
  });

  it("connects Google Drive, uploads, lists and disconnects (stubbed Google API)", async () => {
    const realFetch = globalThis.fetch;
    const calls: string[] = [];
    const uploaded: Buffer[] = [];
    const idToken = `x.${Buffer.from(JSON.stringify({ email: "school@gmail.com" })).toString("base64url")}.y`;
    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      calls.push(`${init?.method ?? "GET"} ${url.split("?")[0]}`);
      const j = (b: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json", ...headers } });
      if (url.startsWith("https://oauth2.googleapis.com/token")) {
        const body = String(init?.body);
        return body.includes("authorization_code") ? j({ access_token: "at", refresh_token: "rt-123", id_token: idToken }) : j({ access_token: "at2" });
      }
      if (url.startsWith("https://oauth2.googleapis.com/revoke")) return j({});
      if (url.startsWith("https://www.googleapis.com/drive/v3/files") && init?.method === "POST") return j({ id: "folder-1" });
      if (url.startsWith("https://www.googleapis.com/drive/v3/files/folder-1")) return j({ id: "folder-1", trashed: false });
      if (url.startsWith("https://www.googleapis.com/drive/v3/files")) return j({ files: [{ id: "f1", name: "school_full.zip.enc", size: "100", createdTime: "2026-12-12T00:00:00Z" }] });
      if (url.startsWith("https://www.googleapis.com/upload/drive/v3/files")) return new Response(null, { status: 200, headers: { Location: "https://upload.example/session-1" } });
      if (url === "https://upload.example/session-1") {
        uploaded.push(Buffer.from(init!.body as Uint8Array));
        return j({ id: "drive-file-1" });
      }
      return j({ error: "unexpected" }, 500);
    }) as typeof fetch;
    try {
      const url = new URL(await svc.driveConnectUrl(auth));
      assert.equal(url.searchParams.get("scope"), "https://www.googleapis.com/auth/drive.file openid email");
      assert.equal(url.searchParams.get("redirect_uri"), "http://localhost:3000/api/backups/google/callback");
      const state = url.searchParams.get("state")!;

      await rejectsWith(svc.driveConnectCallback("code", state + "x"), 400, /expired/);
      await svc.driveConnectCallback("code", state);
      let o = await svc.backupOverview(auth.schoolOid);
      assert.equal(o.drive.connected, true);
      assert.equal(o.drive.accountEmail, "school@gmail.com");
      assert.ok(!JSON.stringify(o).includes("rt-123"));

      const r = await svc.uploadToDrive(auth.schoolOid, { backupId: fullId });
      assert.equal(r.fileId, "drive-file-1");
      const { data } = await svc.getBackupFile(auth.schoolOid, fullId);
      assert.deepEqual(uploaded[0], data, "the encrypted file is uploaded unchanged");
      const b = await m.Backup.findOne({ _id: fullId, schoolId: auth.schoolOid }).lean();
      assert.equal(b?.drive?.fileId, "drive-file-1");

      // Automatic backup also goes to Drive when connected.
      await m.BackupSettings.updateOne({ schoolId: auth.schoolOid }, { $set: { "auto.lastRunAt": null } });
      assert.equal(await svc.runAutoBackupIfDue(auth.schoolOid), "done");
      assert.equal(uploaded.length, 2);

      const files = await svc.listDriveBackups(auth.schoolOid);
      assert.equal(files[0].id, "f1");

      await svc.disconnectDrive(auth, "ip");
      o = await svc.backupOverview(auth.schoolOid);
      assert.equal(o.drive.connected, false);
      assert.ok(calls.some((c) => c.startsWith("POST https://oauth2.googleapis.com/revoke")));
    } finally {
      globalThis.fetch = realFetch;
    }
  });

  it("deletes a backup and its file", async () => {
    const { doc } = await svc.createBackup(auth.schoolOid, { kind: "data", trigger: "manual", actor: auth });
    await svc.deleteBackup(auth, String(doc._id), "ip");
    assert.equal(await storage().get(doc.storageKey), null);
    await rejectsWith(svc.getBackupFile(auth.schoolOid, String(doc._id)), 404);
  });
});
