import { schoolApi } from "@/server/http/handler";
import { badRequest } from "@/server/http/errors";
import { env } from "@/server/config/env";
import { restoreBackup } from "@/server/services/backup.service";

/**
 * Upload & Restore: multipart form with
 *   file     the backup (.zip.enc)
 *   keyFile  optional recovery key (.key) — needed for a backup from another server
 *   confirm  must be "RESTORE"
 */
export const POST = schoolApi(
  ["school_admin"],
  async ({ req, auth, ip }) => {
    const form = await req.formData().catch(() => {
      throw badRequest("Upload the backup file as a form");
    });
    if (form.get("confirm") !== "RESTORE") throw badRequest("Type RESTORE to confirm");
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) throw badRequest("Choose a backup file (.zip.enc)");
    if (file.size > env.backup.maxRestoreBytes) throw badRequest(`Backup file is too large (max ${Math.round(env.backup.maxRestoreBytes / 1024 / 1024)} MB)`);
    const keyFile = form.get("keyFile");
    let key: Buffer | undefined;
    if (keyFile instanceof File && keyFile.size > 0) {
      if (keyFile.size > 16 * 1024) throw badRequest("That is not a recovery key file (.key)");
      key = Buffer.from(await keyFile.arrayBuffer());
    }
    const data = Buffer.from(await file.arrayBuffer());
    return restoreBackup(auth, data, { keyFile: key, ip, source: `upload:${file.name.slice(0, 120)}` });
  },
  { perMinute: 3 },
);
