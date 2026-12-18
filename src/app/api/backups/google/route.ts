import { z } from "zod";
import { parseBody, schoolApi } from "@/server/http/handler";
import { badRequest } from "@/server/http/errors";
import { isObjectId } from "@/server/utils/common";
import { disconnectDrive, listDriveBackups, uploadToDrive } from "@/server/services/backup.service";
import { audit } from "@/server/services/audit.service";

/** Backups in the school's Google Drive folder. */
export const GET = schoolApi(["school_admin"], async ({ auth }) => listDriveBackups(auth.schoolOid), { perMinute: 30 });

const uploadSchema = z.object({ backupId: z.string().optional() });

/** Upload a saved backup, or (no backupId) a fresh full backup, to Google Drive. */
export const POST = schoolApi(
  ["school_admin"],
  async ({ req, auth, ip }) => {
    const { backupId } = await parseBody(req, uploadSchema);
    if (backupId && !isObjectId(backupId)) throw badRequest("Invalid backup");
    const r = await uploadToDrive(auth.schoolOid, { backupId, actor: auth });
    audit(auth, "backup.drive_upload", { metadata: { fileName: r.fileName }, ip });
    return r;
  },
  { perMinute: 6 },
);

export const DELETE = schoolApi(["school_admin"], async ({ auth, ip }) => {
  await disconnectDrive(auth, ip);
  return { ok: true };
});
