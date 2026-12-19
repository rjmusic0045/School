import { NextResponse } from "next/server";
import { api } from "@/server/http/handler";
import { SESSION_COOKIE, verifySession } from "@/server/auth/jwt";
import { PlatformAdmin, SchoolUser } from "@/server/models";

/**
 * Clears the cookie and revokes the token: bumping sessionVersion makes this
 * JWT (and the account's other sessions) fail the live check in handler.ts.
 */
export const POST = api({ public: true }, async ({ req }) => {
  const claims = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (claims) {
    if (claims.role === "super_admin") {
      await PlatformAdmin.updateOne({ _id: claims.sub, sessionVersion: claims.ver }, { $inc: { sessionVersion: 1 } });
    } else if (claims.schoolId) {
      await SchoolUser.updateOne({ _id: claims.sub, schoolId: claims.schoolId, sessionVersion: claims.ver }, { $inc: { sessionVersion: 1 } });
    }
  }
  const res = NextResponse.json({ data: { ok: true } });
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
  return res;
});
