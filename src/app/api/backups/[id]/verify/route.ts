import { schoolApi } from "@/server/http/handler";
import { notFound } from "@/server/http/errors";
import { isObjectId } from "@/server/utils/common";
import { verifyBackup } from "@/server/services/backup.service";

type P = { id: string };

/** Re-checks checksum, decrypts and validates every table/file inside. */
export const POST = schoolApi<P>(
  ["school_admin"],
  async ({ auth, params }) => {
    if (!isObjectId(params.id)) throw notFound("Backup");
    return verifyBackup(auth.schoolOid, params.id);
  },
  { perMinute: 20 },
);
