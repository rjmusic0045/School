import { z } from "zod";
import { parseBody, schoolApi } from "@/server/http/handler";
import { notFound } from "@/server/http/errors";
import { isObjectId } from "@/server/utils/common";
import { restoreSavedBackup } from "@/server/services/backup.service";

type P = { id: string };
const schema = z.object({ confirm: z.literal("RESTORE", { message: 'Type RESTORE to confirm' }) });

/** Restores one of the saved backups. Replaces all of the school's current data (a safety backup is taken first). */
export const POST = schoolApi<P>(
  ["school_admin"],
  async ({ req, auth, params, ip }) => {
    if (!isObjectId(params.id)) throw notFound("Backup");
    await parseBody(req, schema);
    return restoreSavedBackup(auth, params.id, ip);
  },
  { perMinute: 3 },
);
