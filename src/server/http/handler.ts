import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import { Types } from "mongoose";
import { connectDB } from "../db/connect";
import { SESSION_COOKIE, verifySession, type Role } from "../auth/jwt";
import { ApiError, badRequest, forbidden, tooMany, unauthorized } from "./errors";
import { clientIp, rateLimit } from "../security/rateLimit";
import { PlatformAdmin, School, SchoolUser, Teacher } from "../models";
import { TenantIsolationError } from "../plugins/tenant";

export interface AuthContext {
  userId: string;
  role: Role;
  name: string;
  /** Present for school_admin / teacher. Every school-scoped query uses this. */
  schoolId?: string;
  schoolOid?: Types.ObjectId;
  /** Teacher profile id when role === "teacher". */
  teacherId?: string;
}

export interface SchoolAuthContext extends AuthContext {
  schoolId: string;
  schoolOid: Types.ObjectId;
}

export interface HandlerArgs<P, A> {
  req: NextRequest;
  params: P;
  auth: A;
  ip: string;
}

interface Options {
  /** Roles allowed. Omit together with `public: true` for unauthenticated routes. */
  roles?: Role[];
  public?: boolean;
  /** Requests per minute per IP+route. Default 240. */
  perMinute?: number;
}

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Wraps a route handler with: DB connection, rate limiting, CSRF origin check,
 * JWT authentication, live account/school status check, role authorization,
 * and uniform error responses.
 */
export function api<P = Record<string, string>, A = AuthContext>(
  opts: Options,
  handler: (args: HandlerArgs<P, A>) => Promise<unknown>,
) {
  return async (req: NextRequest, ctx: { params: Promise<P> }) => {
    const ip = clientIp(req);
    let authenticating = false;
    try {
      const rl = rateLimit(`api:${ip}:${req.method}:${req.nextUrl.pathname}`, opts.perMinute ?? 240, 60_000);
      if (!rl.ok) throw tooMany();

      if (MUTATING.has(req.method)) assertSameOrigin(req);

      await connectDB();
      const params = ((await ctx?.params) ?? {}) as P;

      let auth: AuthContext | null = null;
      if (!opts.public) {
        authenticating = true;
        auth = await authenticate(req);
        authenticating = false;
        if (opts.roles && !opts.roles.includes(auth.role)) throw forbidden();
      }

      const result = await handler({ req, params, auth: auth as A, ip });
      if (result instanceof Response) return result;
      return NextResponse.json({ data: result ?? null });
    } catch (err) {
      const res = errorResponse(err);
      // Drop a dead session cookie: proxy.ts only checks the signature, so keeping it
      // would bounce the browser between /login and the app forever.
      if (authenticating && res.status === 401) res.cookies.delete(SESSION_COOKIE);
      return res;
    }
  };
}

/** Shortcut for school-scoped routes: guarantees auth.schoolId is set. */
export function schoolApi<P = Record<string, string>>(
  roles: Array<"school_admin" | "teacher">,
  handler: (args: HandlerArgs<P, SchoolAuthContext>) => Promise<unknown>,
  opts: Omit<Options, "roles" | "public"> = {},
) {
  return api<P, SchoolAuthContext>({ ...opts, roles }, handler);
}

const SESSION_REVOKED = "Your session has ended, please sign in again";

async function authenticate(req: NextRequest): Promise<AuthContext> {
  const claims = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);
  if (!claims) throw unauthorized();

  if (claims.role === "super_admin") {
    const admin = await PlatformAdmin.findById(claims.sub).select("isActive sessionVersion").lean();
    if (!admin?.isActive) throw unauthorized("Your account is disabled");
    if ((admin.sessionVersion ?? 0) !== claims.ver) throw unauthorized(SESSION_REVOKED);
    return { userId: claims.sub, role: claims.role, name: claims.name };
  }

  if (!claims.schoolId) throw unauthorized();
  const schoolOid = new Types.ObjectId(claims.schoolId);
  const [user, school] = await Promise.all([
    SchoolUser.findOne({ _id: claims.sub, schoolId: schoolOid }).select("isActive role mustChangePassword sessionVersion").lean(),
    School.findById(schoolOid).select("status").lean(),
  ]);
  if (!user?.isActive) throw unauthorized("Your account is disabled");
  if ((user.sessionVersion ?? 0) !== claims.ver) throw unauthorized(SESSION_REVOKED);
  if (user.role !== claims.role) throw unauthorized("Your role has changed, please sign in again");
  // A temporary password only unlocks the auth endpoints (me, change password, logout).
  if (user.mustChangePassword && !req.nextUrl.pathname.startsWith("/api/auth/")) {
    throw forbidden("Set a new password before continuing");
  }
  if (school?.status !== "active") {
    throw forbidden(school?.status === "pending" ? "Your school is awaiting approval" : "Your school account is not active");
  }

  const auth: AuthContext = { userId: claims.sub, role: claims.role, name: claims.name, schoolId: claims.schoolId, schoolOid };
  if (claims.role === "teacher") {
    const t = await Teacher.findOne({ schoolId: schoolOid, userId: claims.sub }).select("_id isActive").lean();
    if (!t?.isActive) throw forbidden("Teacher profile is inactive");
    auth.teacherId = String(t._id);
  }
  return auth;
}

function assertSameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin) return; // non-browser clients (server-to-server, curl)
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    if (new URL(origin).host !== host) throw forbidden("Cross-site request blocked");
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw forbidden("Cross-site request blocked");
  }
}

export function errorResponse(err: unknown) {
  if (err instanceof ApiError) {
    return NextResponse.json({ error: { code: err.code, message: err.message, details: err.details } }, { status: err.status });
  }
  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
    const first = details[0];
    const message = first ? `${first.path ? first.path + ": " : ""}${first.message}` : "Invalid input";
    return NextResponse.json({ error: { code: "validation", message, details } }, { status: 400 });
  }
  const e = err as { code?: number; keyValue?: Record<string, unknown>; name?: string; message?: string; errors?: Record<string, { message: string }> };
  if (e?.code === 11000) {
    const field = Object.keys(e.keyValue ?? {}).filter((k) => k !== "schoolId").join(", ");
    return NextResponse.json({ error: { code: "duplicate", message: `A record with this ${field || "value"} already exists` } }, { status: 409 });
  }
  if (e?.name === "ValidationError") {
    const msg = Object.values(e.errors ?? {})[0]?.message ?? "Invalid input";
    return NextResponse.json({ error: { code: "validation", message: msg } }, { status: 400 });
  }
  if (e?.name === "CastError") {
    return NextResponse.json({ error: { code: "bad_request", message: "Invalid identifier" } }, { status: 400 });
  }
  if (err instanceof TenantIsolationError) console.error("[SECURITY]", err.message);
  else console.error("[api] Unhandled error", err);
  return NextResponse.json({ error: { code: "server_error", message: "Something went wrong" } }, { status: 500 });
}

export async function parseBody<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw badRequest("Request body must be JSON");
  }
  return schema.parse(json);
}

export function parseQuery<T>(req: NextRequest, schema: ZodType<T>): T {
  return schema.parse(Object.fromEntries(req.nextUrl.searchParams));
}
