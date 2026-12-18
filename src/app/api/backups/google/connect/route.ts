import { NextResponse } from "next/server";
import { schoolApi } from "@/server/http/handler";
import { driveConnectUrl } from "@/server/services/backup.service";

/** Starts the Google sign-in for Drive backup (browser navigation, not fetch). */
export const GET = schoolApi(["school_admin"], async ({ auth }) => NextResponse.redirect(await driveConnectUrl(auth)), { perMinute: 10 });
