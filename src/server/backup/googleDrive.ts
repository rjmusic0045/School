import { env } from "../config/env";

/**
 * Minimal Google Drive client (OAuth 2.0 + Drive v3 REST, no SDK).
 * Scope `drive.file`: the app can only see files it created itself, never the
 * rest of the school's Drive.
 */
const SCOPES = ["https://www.googleapis.com/auth/drive.file", "openid", "email"];
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const DRIVE = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
const FOLDER_MIME = "application/vnd.google-apps.folder";

export class DriveError extends Error {}

export const driveAvailable = () => Boolean(env.google.clientId && env.google.clientSecret);
export const driveRedirectUri = () => `${env.appUrl.replace(/\/$/, "")}/api/backups/google/callback`;

export function driveAuthUrl(state: string): string {
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.searchParams.set("client_id", env.google.clientId);
  u.searchParams.set("redirect_uri", driveRedirectUri());
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", SCOPES.join(" "));
  u.searchParams.set("access_type", "offline");
  u.searchParams.set("prompt", "consent"); // always returns a refresh token
  u.searchParams.set("include_granted_scopes", "true");
  u.searchParams.set("state", state);
  return u.toString();
}

async function json<T>(res: Response, what: string): Promise<T> {
  const body = (await res.json().catch(() => null)) as (T & { error?: { message?: string } | string; error_description?: string }) | null;
  if (!res.ok) {
    const e = body?.error;
    const msg = body?.error_description ?? (typeof e === "string" ? e : e?.message) ?? `HTTP ${res.status}`;
    throw new DriveError(`Google Drive ${what} failed: ${msg}`);
  }
  return body as T;
}

async function tokenRequest(params: Record<string, string>) {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: env.google.clientId, client_secret: env.google.clientSecret, ...params }),
    signal: AbortSignal.timeout(20_000),
  });
  return json<{ access_token: string; refresh_token?: string; id_token?: string }>(res, "sign-in");
}

/** Exchanges the OAuth code for tokens. The account email comes from the ID token Google just issued to us over TLS. */
export async function exchangeCode(code: string): Promise<{ refreshToken: string; accountEmail?: string }> {
  const t = await tokenRequest({ code, grant_type: "authorization_code", redirect_uri: driveRedirectUri() });
  if (!t.refresh_token) throw new DriveError("Google did not return offline access. Remove the app from your Google account permissions and connect again.");
  let accountEmail: string | undefined;
  try {
    const payload = JSON.parse(Buffer.from((t.id_token ?? "").split(".")[1] ?? "", "base64url").toString("utf8"));
    if (typeof payload.email === "string") accountEmail = payload.email;
  } catch {
    /* email is informational only */
  }
  return { refreshToken: t.refresh_token, accountEmail };
}

export async function accessToken(refreshToken: string): Promise<string> {
  return (await tokenRequest({ refresh_token: refreshToken, grant_type: "refresh_token" })).access_token;
}

export async function revoke(refreshToken: string): Promise<void> {
  await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(refreshToken)}`, { method: "POST", signal: AbortSignal.timeout(10_000) }).catch(() => {});
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Returns a usable folder id: the remembered one if it still exists, otherwise a new folder. */
export async function ensureFolder(token: string, folderId: string | undefined, name: string): Promise<string> {
  if (folderId) {
    const res = await fetch(`${DRIVE}/files/${encodeURIComponent(folderId)}?fields=id,trashed`, { headers: auth(token), signal: AbortSignal.timeout(20_000) });
    if (res.ok) {
      const f = (await res.json()) as { trashed?: boolean };
      if (!f.trashed) return folderId;
    }
  }
  const res = await fetch(`${DRIVE}/files?fields=id`, {
    method: "POST",
    headers: { ...auth(token), "Content-Type": "application/json" },
    body: JSON.stringify({ name, mimeType: FOLDER_MIME }),
    signal: AbortSignal.timeout(20_000),
  });
  return (await json<{ id: string }>(res, "folder creation")).id;
}

/** Resumable upload: works for any file size (simple multipart is limited to 5 MB). */
export async function uploadFile(token: string, folderId: string, name: string, data: Buffer): Promise<string> {
  const start = await fetch(`${UPLOAD}?uploadType=resumable&fields=id`, {
    method: "POST",
    headers: { ...auth(token), "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": "application/octet-stream", "X-Upload-Content-Length": String(data.length) },
    body: JSON.stringify({ name, parents: [folderId], mimeType: "application/octet-stream" }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!start.ok) await json(start, "upload");
  const location = start.headers.get("location");
  if (!location) throw new DriveError("Google Drive upload failed: no upload session");
  const put = await fetch(location, {
    method: "PUT",
    headers: { "Content-Type": "application/octet-stream" },
    body: new Uint8Array(data),
    signal: AbortSignal.timeout(10 * 60_000),
  });
  return (await json<{ id: string }>(put, "upload")).id;
}

export interface DriveFile {
  id: string;
  name: string;
  size?: string;
  createdTime: string;
  webViewLink?: string;
}

export async function listFiles(token: string, folderId: string): Promise<DriveFile[]> {
  const u = new URL(`${DRIVE}/files`);
  u.searchParams.set("q", `'${folderId.replace(/'/g, "")}' in parents and trashed = false`);
  u.searchParams.set("fields", "files(id,name,size,createdTime,webViewLink)");
  u.searchParams.set("orderBy", "createdTime desc");
  u.searchParams.set("pageSize", "50");
  const res = await fetch(u, { headers: auth(token), signal: AbortSignal.timeout(20_000) });
  return (await json<{ files: DriveFile[] }>(res, "listing")).files ?? [];
}
