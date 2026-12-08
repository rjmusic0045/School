import { SignJWT, jwtVerify } from "jose";
import { env } from "../config/env";

export type Role = "super_admin" | "school_admin" | "teacher";

export interface SessionClaims {
  sub: string; // user id
  role: Role;
  schoolId?: string; // absent for super_admin
  name: string;
  /** Must equal the account's sessionVersion; bumped on password change/reset. */
  ver: number;
}

export const SESSION_COOKIE = "sc_session";
const key = () => new TextEncoder().encode(env.jwtSecret);
const ISSUER = "school-connect";

export async function signSession(claims: SessionClaims): Promise<string> {
  return new SignJWT({ role: claims.role, schoolId: claims.schoolId, name: claims.name, ver: claims.ver })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.sub)
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(`${env.sessionHours}h`)
    .sign(key());
}

export async function verifySession(token: string | undefined): Promise<SessionClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { issuer: ISSUER, algorithms: ["HS256"] });
    if (!payload.sub || typeof payload.role !== "string") return null;
    return {
      sub: payload.sub,
      role: payload.role as Role,
      schoolId: typeof payload.schoolId === "string" ? payload.schoolId : undefined,
      name: String(payload.name ?? ""),
      ver: typeof payload.ver === "number" ? payload.ver : 0,
    };
  } catch {
    return null;
  }
}

/** Cookie attributes for the session token. */
export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: env.isProd,
    sameSite: "lax" as const,
    path: "/",
    maxAge: env.sessionHours * 3600,
  };
}

/** Short-lived signed token used in parent-facing attachment links. */
export async function signFileToken(fileKey: string, schoolId: string, days: number): Promise<string> {
  return new SignJWT({ k: fileKey, s: schoolId, t: "file" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(ISSUER)
    .setExpirationTime(`${days}d`)
    .sign(key());
}

export async function verifyFileToken(token: string): Promise<{ key: string; schoolId: string } | null> {
  try {
    const { payload } = await jwtVerify(token, key(), { issuer: ISSUER, algorithms: ["HS256"] });
    if (payload.t !== "file" || typeof payload.k !== "string" || typeof payload.s !== "string") return null;
    return { key: payload.k, schoolId: payload.s };
  } catch {
    return null;
  }
}
