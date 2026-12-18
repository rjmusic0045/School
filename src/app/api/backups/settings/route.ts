import { parseBody, schoolApi } from "@/server/http/handler";
import { updateBackupSettings, updateBackupSettingsSchema } from "@/server/services/backup.service";

export const PATCH = schoolApi(["school_admin"], async ({ req, auth, ip }) =>
  updateBackupSettings(auth, await parseBody(req, updateBackupSettingsSchema), ip),
);
