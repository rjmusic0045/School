import { NextResponse } from "next/server";
import { schoolApi } from "@/server/http/handler";
import { notFound } from "@/server/http/errors";
import { isObjectId } from "@/server/utils/common";
import { getBackupFile } from "@/server/services/backup.service";
import { audit } from "@/server/services/audit.service";

type P = { id: string };

export const GET = schoolApi<P>(
  ["school_admin"],
  async ({ auth, params, ip }) => {
    if (!isObjectId(params.id)) throw notFound("Backup");
    const { doc, data } = await getBackupFile(auth.schoolOid, params.id);
    audit(auth, "backup.download", { entityType: "Backup", entityId: doc._id, metadata: { fileName: doc.fileName }, ip });
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(doc.fileName)}`,
        "Content-Length": String(data.length),
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  },
  { perMinute: 20 },
);
