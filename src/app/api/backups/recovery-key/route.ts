import { NextResponse } from "next/server";
import { schoolApi } from "@/server/http/handler";
import { recoveryKeyFile } from "@/server/services/backup.service";

/** Downloads the school's backup recovery key (.key). Keep it apart from the backups. */
export const GET = schoolApi(
  ["school_admin"],
  async ({ auth, ip }) => {
    const { file, fileName } = await recoveryKeyFile(auth, ip);
    return new NextResponse(JSON.stringify(file, null, 2), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  },
  { perMinute: 10 },
);
