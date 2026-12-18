import { z } from "zod";
import { parseBody, schoolApi } from "@/server/http/handler";
import { backupOverview, createBackup } from "@/server/services/backup.service";
import { audit } from "@/server/services/audit.service";

/** Backup & Restore page data: settings summary + saved backups. */
export const GET = schoolApi(["school_admin"], async ({ auth }) => backupOverview(auth.schoolOid));

const createSchema = z.object({ kind: z.enum(["full", "data"]).default("full") });

/** Create a manual backup now (kept until deleted). */
export const POST = schoolApi(
  ["school_admin"],
  async ({ req, auth, ip }) => {
    const { kind } = await parseBody(req, createSchema);
    const { doc } = await createBackup(auth.schoolOid, { kind, trigger: "manual", actor: auth });
    audit(auth, "backup.create", { entityType: "Backup", entityId: doc._id, metadata: { fileName: doc.fileName, kind, size: doc.size }, ip });
    return doc;
  },
  { perMinute: 6 },
);
