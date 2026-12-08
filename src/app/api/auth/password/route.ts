import { NextResponse } from "next/server";
import { api, parseBody } from "@/server/http/handler";
import { SESSION_COOKIE, sessionCookieOptions } from "@/server/auth/jwt";
import { changePassword, changePasswordSchema } from "@/server/services/auth.service";

/** Other sessions are signed out; this one gets a fresh cookie. */
export const POST = api({ perMinute: 10 }, async ({ req, auth }) => {
  const token = await changePassword(auth, await parseBody(req, changePasswordSchema));
  const res = NextResponse.json({ data: { ok: true } });
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  return res;
});
