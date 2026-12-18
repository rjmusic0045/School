import { NextResponse } from "next/server";
import { api } from "@/server/http/handler";
import { ApiError } from "@/server/http/errors";
import { env } from "@/server/config/env";
import { driveConnectCallback } from "@/server/services/backup.service";
import { DriveError } from "@/server/backup/googleDrive";

/**
 * Google redirects here after consent. Public route: the school is identified
 * by the signed, short-lived `state` created by /api/backups/google/connect.
 */
export const GET = api({ public: true, perMinute: 20 }, async ({ req }) => {
  const back = new URL("/school/backup", env.appUrl);
  const sp = req.nextUrl.searchParams;
  const code = sp.get("code");
  const state = sp.get("state");
  if (sp.get("error") || !code || !state) {
    back.searchParams.set("drive", "cancelled");
    return NextResponse.redirect(back);
  }
  try {
    await driveConnectCallback(code, state);
    back.searchParams.set("drive", "connected");
  } catch (e) {
    const known = e instanceof ApiError || e instanceof DriveError;
    if (!known) console.error("[backup] Google Drive connect failed", e);
    back.searchParams.set("drive", "error");
    back.searchParams.set("message", known ? (e as Error).message.slice(0, 200) : "Connection failed");
  }
  return NextResponse.redirect(back);
});
