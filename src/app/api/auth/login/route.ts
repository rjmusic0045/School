import { NextResponse } from "next/server";
import { api, parseBody } from "@/server/http/handler";
import { tooMany } from "@/server/http/errors";
import { rateLimit } from "@/server/security/rateLimit";
import { login, loginSchema } from "@/server/services/auth.service";
import { SESSION_COOKIE, sessionCookieOptions } from "@/server/auth/jwt";

export const POST = api({ public: true, perMinute: 10 }, async ({ req, ip }) => {
  const input = await parseBody(req, loginSchema);
  // Brute-force protection per account, independent of IP.
  if (!rateLimit(`login:${input.email}`, 10, 15 * 60_000).ok) throw tooMany("Too many login attempts. Try again in 15 minutes.");
  const { token, user } = await login(input, ip);
  const res = NextResponse.json({ data: { user } });
  res.cookies.set(SESSION_COOKIE, token, sessionCookieOptions());
  return res;
});
