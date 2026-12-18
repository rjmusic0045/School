import mongoose from "mongoose";
import { strToU8, strFromU8, unzipSync, zipSync, type Zippable } from "fflate";
import { sha256Hex } from "./crypto";

/**
 * Plain (pre-encryption) backup archive: a ZIP with
 *   manifest.json            what is inside + SHA-256 of every entry
 *   data/School.json         the school profile
 *   data/<Collection>.json   every document of the school, as canonical Extended JSON
 *   files/<storage key>      uploaded files (logo, attachments) — "full" backups only
 *
 * Extended JSON keeps ObjectIds and Dates exact, so a restore writes back
 * byte-for-byte the same documents.
 */
const { EJSON } = mongoose.mongo.BSON;
export const ARCHIVE_FORMAT = "schoolconnect-backup";
export const ARCHIVE_VERSION = 1;

export type Doc = Record<string, unknown>;

export interface ManifestFile {
  key: string;
  size: number;
  sha256: string;
}

export interface Manifest {
  format: typeof ARCHIVE_FORMAT;
  version: number;
  kind: "full" | "data";
  createdAt: string;
  school: { id: string; name: string; code: string };
  collections: Record<string, { count: number; sha256: string }>;
  schoolSha256: string;
  files: ManifestFile[];
  /** Referenced by the data but not found in storage when the backup was made. */
  missingFiles: string[];
}

export interface ArchiveInput {
  kind: "full" | "data";
  createdAt: Date;
  school: Doc;
  collections: Record<string, Doc[]>;
  files: Array<{ key: string; data: Buffer }>;
  missingFiles: string[];
}

export interface ParsedArchive {
  manifest: Manifest;
  school: Doc;
  collections: Record<string, Doc[]>;
  files: Array<{ key: string; data: Buffer }>;
}

export class ArchiveError extends Error {}

const toJson = (v: unknown) => EJSON.stringify(v as Doc, { relaxed: false });

export function buildArchive(input: ArchiveInput): { zip: Buffer; manifest: Manifest } {
  const entries: Zippable = {};
  const schoolJson = strToU8(toJson(input.school));
  entries["data/School.json"] = [schoolJson, { level: 6 }];

  const collections: Manifest["collections"] = {};
  for (const [name, docs] of Object.entries(input.collections)) {
    const bytes = strToU8(toJson(docs));
    entries[`data/${name}.json`] = [bytes, { level: 6 }];
    collections[name] = { count: docs.length, sha256: sha256Hex(bytes) };
  }

  const files: ManifestFile[] = [];
  for (const f of input.files) {
    // Images/PDFs are already compressed: store them as-is.
    entries[`files/${f.key}`] = [new Uint8Array(f.data), { level: 0 }];
    files.push({ key: f.key, size: f.data.length, sha256: sha256Hex(f.data) });
  }

  const s = input.school as { _id: unknown; name?: string; code?: string };
  const manifest: Manifest = {
    format: ARCHIVE_FORMAT,
    version: ARCHIVE_VERSION,
    kind: input.kind,
    createdAt: input.createdAt.toISOString(),
    school: { id: String(s._id), name: String(s.name ?? ""), code: String(s.code ?? "") },
    collections,
    schoolSha256: sha256Hex(schoolJson),
    files,
    missingFiles: input.missingFiles,
  };
  entries["manifest.json"] = [strToU8(JSON.stringify(manifest, null, 2)), { level: 6 }];
  return { zip: Buffer.from(zipSync(entries)), manifest };
}

/** Unzips and checks every entry against the manifest checksums. */
export function parseArchive(zip: Buffer): ParsedArchive {
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(new Uint8Array(zip));
  } catch {
    throw new ArchiveError("The backup archive is not a valid ZIP");
  }
  const mBytes = entries["manifest.json"];
  if (!mBytes) throw new ArchiveError("The backup has no manifest");
  let manifest: Manifest;
  try {
    manifest = JSON.parse(strFromU8(mBytes));
  } catch {
    throw new ArchiveError("The backup manifest is damaged");
  }
  if (manifest.format !== ARCHIVE_FORMAT) throw new ArchiveError("Not a SchoolConnect backup");
  if (manifest.version > ARCHIVE_VERSION) throw new ArchiveError("This backup was made by a newer version of the app");

  const parseJson = (path: string, expectedSha: string) => {
    const bytes = entries[path];
    if (!bytes) throw new ArchiveError(`The backup is missing ${path}`);
    if (sha256Hex(bytes) !== expectedSha) throw new ArchiveError(`Checksum mismatch in ${path}`);
    try {
      return EJSON.parse(strFromU8(bytes), { relaxed: false }) as unknown;
    } catch {
      throw new ArchiveError(`${path} is damaged`);
    }
  };

  const school = parseJson("data/School.json", manifest.schoolSha256) as Doc;
  const collections: Record<string, Doc[]> = {};
  for (const [name, meta] of Object.entries(manifest.collections ?? {})) {
    if (!/^[A-Za-z]+$/.test(name)) throw new ArchiveError(`Invalid table name ${name}`);
    const docs = parseJson(`data/${name}.json`, meta.sha256);
    if (!Array.isArray(docs) || docs.length !== meta.count) throw new ArchiveError(`Record count mismatch in ${name}`);
    collections[name] = docs as Doc[];
  }

  const files = (manifest.files ?? []).map((f) => {
    const bytes = entries[`files/${f.key}`];
    if (!bytes) throw new ArchiveError(`The backup is missing file ${f.key}`);
    if (sha256Hex(bytes) !== f.sha256) throw new ArchiveError(`Checksum mismatch in file ${f.key}`);
    return { key: f.key, data: Buffer.from(bytes) };
  });

  return { manifest, school, collections, files };
}
