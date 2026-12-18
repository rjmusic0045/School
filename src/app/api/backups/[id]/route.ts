import { schoolApi } from "@/server/http/handler";
import { notFound } from "@/server/http/errors";
import { isObjectId } from "@/server/utils/common";
import { deleteBackup } from "@/server/services/backup.service";

type P = { id: string };

export const DELETE = schoolApi<P>(["school_admin"], async ({ auth, params, ip }) => {
  if (!isObjectId(params.id)) throw notFound("Backup");
  await deleteBackup(auth, params.id, ip);
  return { ok: true };
});
