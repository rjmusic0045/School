"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArchiveRestore,
  CalendarClock,
  CheckCircle2,
  CloudUpload,
  Download,
  FileKey,
  FolderOpen,
  HardDriveDownload,
  KeyRound,
  Mail,
  Plus,
  RotateCcw,
  Save,
  Send,
  Settings2,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  Unplug,
  Upload,
  XCircle,
} from "lucide-react";
import { Alert, Badge, Button, Card, Checkbox, ConfirmDialog, EmptyState, ErrorBanner, Field, Input, LoadingBlock, Modal, PageHeader, Select, Table, Td, Th, Toggle } from "@/components/ui";
import { useToast } from "@/components/ui/Toast";
import { useSession } from "@/components/layout/Session";
import { useApi } from "@/lib/hooks";
import { apiGet, apiSend, apiUpload } from "@/lib/api";
import { cn, fmtBytes, fmtDateTime } from "@/lib/format";

/* ------------------------------------------------------------------ */
/* Types (mirror GET /api/backups)                                     */
/* ------------------------------------------------------------------ */

interface BackupRow {
  _id: string;
  fileName: string;
  kind: "full" | "data";
  trigger: "auto" | "manual" | "pre-restore";
  size: number;
  sha256: string;
  keyId: string;
  createdAt: string;
  createdByName?: string;
  stats?: { tables?: number; records?: number; files?: number; missingFiles?: number; students?: number; feeAccounts?: number; feePayments?: number; dailyWork?: number; users?: number; notifications?: number };
  verifiedAt?: string;
  verifyOk?: boolean;
  verifyMessage?: string;
  drive?: { fileId?: string; uploadedAt?: string };
  emailedAt?: string;
}

interface Overview {
  auto: { enabled: boolean; keep: number; kept: number; lastBackupAt: string | null; lastError: string | null; checkIntervalMinutes: number; schedulerEnabled: boolean };
  storage: { driver: "azure" | "local"; location: string };
  key: { keyId: string | null; createdAt: string | null; replacedAt: string | null; downloadedAt: string | null };
  drive: { available: boolean; connected: boolean; accountEmail: string | null; autoUpload: boolean; lastUploadAt: string | null; lastError: string | null; redirectUri: string };
  email: { sender: string; passwordSet: boolean; recipients: string[]; host: string; port: number; autoDaily: boolean; lastSentAt: string | null; lastError: string | null; maxMb: number; ports: number[] };
  backups: BackupRow[];
}

interface RestoreResult {
  tables: number;
  records: number;
  filesRestored: number;
  filesSkipped: number;
  safetyBackupFile: string;
  fromOtherSchool: boolean;
  keptYourAccount: boolean;
  signInAgain: boolean;
}

interface DriveFile {
  id: string;
  name: string;
  size?: string;
  createdTime: string;
  webViewLink?: string;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/** Downloads through fetch so API errors show as a toast instead of a JSON page. */
async function downloadFile(url: string) {
  const res = await fetch(url, { credentials: "same-origin", cache: "no-store" });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error(body?.error?.message ?? `Download failed (${res.status})`);
  }
  const cd = res.headers.get("content-disposition") ?? "";
  const name = decodeURIComponent(/filename\*=UTF-8''([^;]+)/.exec(cd)?.[1] ?? "backup.zip.enc");
  const href = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10_000);
}

const TRIGGER_LABEL: Record<BackupRow["trigger"], { label: string; tone: "blue" | "slate" | "amber" }> = {
  auto: { label: "Automatic", tone: "blue" },
  manual: { label: "Manual", tone: "slate" },
  "pre-restore": { label: "Safety copy", tone: "amber" },
};

function summary(s: BackupRow["stats"]) {
  if (!s) return "";
  const parts = [
    `${s.students ?? 0} students`,
    `${s.feePayments ?? 0} fee receipts`,
    `${s.feeAccounts ?? 0} fee accounts`,
    `${s.dailyWork ?? 0} daily work`,
    `${s.users ?? 0} user accounts`,
    `${s.notifications ?? 0} parent messages`,
    `${s.files ?? 0} photos/files`,
  ];
  return `${s.tables ?? 0} tables / ${s.records ?? 0} records — ${parts.join(", ")}`;
}

function Section({ tone, icon, title, actions, children }: { tone: "blue" | "green" | "amber" | "red" | "violet" | "sky"; icon: React.ReactNode; title: React.ReactNode; actions?: React.ReactNode; children: React.ReactNode }) {
  const t = {
    blue: ["border-sky-200 bg-sky-50/60", "bg-sky-100 text-sky-600"],
    sky: ["border-sky-200 bg-white", "bg-white text-sky-600 ring-1 ring-slate-200"],
    green: ["border-emerald-200 bg-emerald-50/60", "bg-emerald-500 text-white"],
    amber: ["border-amber-200 bg-amber-50/60", "bg-amber-400 text-white"],
    red: ["border-rose-200 bg-rose-50/60", "bg-rose-500 text-white"],
    violet: ["border-violet-200 bg-violet-50/50", "bg-violet-500 text-white"],
  }[tone];
  return (
    <Card className={cn("border p-5", t[0])}>
      <div className="flex flex-col gap-4 sm:flex-row">
        <div className={cn("flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl [&_svg]:h-6 [&_svg]:w-6", t[1])}>{icon}</div>
        <div className="min-w-0 flex-1">
          <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            {actions}
          </div>
          {children}
        </div>
      </div>
    </Card>
  );
}

function FilePick({ label, accept, file, onPick, icon }: { label: string; accept: string; file: File | null; onPick: (f: File | null) => void; icon: React.ReactNode }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-600 [&_svg]:h-4 [&_svg]:w-4">{icon}</span>
      <span className="text-sm font-medium text-slate-800">{label}</span>
      <span className="min-w-0 flex-1 truncate text-sm text-slate-500">{file ? `${file.name} (${fmtBytes(file.size)})` : "No file chosen"}</span>
      {file && (
        <Button size="sm" variant="ghost" onClick={() => onPick(null)} aria-label={`Clear ${label}`}>
          Clear
        </Button>
      )}
      <Button size="sm" variant="secondary" onClick={() => input.current?.click()}>
        Browse
      </Button>
      <input
        ref={input}
        type="file"
        hidden
        accept={accept}
        onChange={(e) => {
          onPick(e.target.files?.[0] ?? null);
          e.target.value = "";
        }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function BackupPage() {
  const { me } = useSession();
  const toast = useToast();
  const router = useRouter();
  const ov = useApi<Overview>(me?.role === "school_admin" ? "/api/backups" : null);

  // Result of the Google sign-in redirect (?drive=connected|error|cancelled).
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const d = sp.get("drive");
    if (!d) return;
    if (d === "connected") toast.success("Google Drive connected");
    else if (d === "error") toast.error(sp.get("message") ?? "Google Drive could not be connected");
    else toast.error("Google Drive connection was cancelled");
    router.replace("/school/backup");
  }, [router, toast]);

  if (me && me.role !== "school_admin") {
    return (
      <>
        <PageHeader title="Backup & Restore" />
        <Alert tone="amber" title="School admins only">
          Only a school admin can make or restore backups.
        </Alert>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Backup & Restore" description="Encrypted backups of all your school's data and photos — automatic, on demand, to Google Drive and by email." />
      {ov.error && !ov.data && <ErrorBanner message={ov.error} onRetry={ov.reload} />}
      {!ov.data ? (
        !ov.error && <LoadingBlock />
      ) : (
        <div className="space-y-5">
          <AutoBackup o={ov.data} reload={ov.reload} />
          <div className="grid gap-5 lg:grid-cols-2">
            <DownloadNow reload={ov.reload} />
            <ManualBackup reload={ov.reload} />
          </div>
          <Restore reload={ov.reload} />
          <RecoveryKey o={ov.data} reload={ov.reload} />
          <GoogleDrive o={ov.data} reload={ov.reload} />
          <EmailBackup o={ov.data} reload={ov.reload} />
          <SavedBackups o={ov.data} reload={ov.reload} />
        </div>
      )}
    </>
  );
}

type Props = { o: Overview; reload: () => Promise<void> };

/* ---------------- Automatic backup ---------------- */

function AutoBackup({ o, reload }: Props) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ enabled: o.auto.enabled, keep: o.auto.keep });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await apiSend("/api/backups/settings", "PATCH", { auto: f });
      toast.success("Automatic backup settings saved");
      setOpen(false);
      await reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const on = o.auto.enabled && o.auto.schedulerEnabled;
  return (
    <Section
      tone="blue"
      icon={<CalendarClock />}
      title={
        <span className="inline-flex flex-wrap items-center gap-2">
          Automatic Backup
          <Badge tone={on ? "green" : "slate"} dot>
            {on ? "ON — every day" : "OFF"}
          </Badge>
        </span>
      }
      actions={
        <Button
          size="sm"
          variant="secondary"
          icon={<Settings2 className="h-4 w-4" />}
          onClick={() => {
            setF({ enabled: o.auto.enabled, keep: o.auto.keep });
            setOpen(true);
          }}
        >
          Configure
        </Button>
      }
    >
      <ul className="space-y-1 text-sm text-slate-700">
        <li>
          <span className="font-medium">Server:</span> Last automatic backup {o.auto.lastBackupAt ? fmtDateTime(o.auto.lastBackupAt) : "— not yet"} ({o.auto.kept} of {o.auto.keep} kept)
        </li>
        <li>
          <span className="font-medium">Google Drive:</span> {o.drive.connected && o.drive.autoUpload ? "ON" : "OFF"}
          {!o.drive.connected && " — connect below"}
        </li>
        <li>
          <span className="font-medium">Email:</span> {o.email.autoDaily ? "ON" : "OFF"}
          {!o.email.autoDaily && " — set up below"}
        </li>
      </ul>
      <div className="mt-3 rounded-xl bg-white/70 px-3 py-2 text-sm ring-1 ring-sky-100">
        <p className="flex items-center gap-2 text-slate-700">
          <FolderOpen className="h-4 w-4 text-amber-500" /> Backup location: <span className="font-mono text-xs text-sky-700">{o.storage.location}</span>
        </p>
        <p className="mt-0.5 text-xs text-slate-500">Runs when the server starts and is re-checked every {o.auto.checkIntervalMinutes} minutes; each school is backed up once a day.</p>
      </div>
      {!o.auto.schedulerEnabled && <p className="mt-2 text-sm text-amber-700">The backup scheduler is turned off on this server (BACKUP_SCHEDULER=false).</p>}
      {o.auto.lastError && (
        <p className="mt-2 flex items-center gap-1.5 text-sm text-rose-700">
          <TriangleAlert className="h-4 w-4" /> Last automatic backup failed: {o.auto.lastError}
        </p>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Automatic backup"
        size="sm"
        footer={
          <Button loading={busy} onClick={save}>
            Save
          </Button>
        }
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-slate-800">Back up every day</p>
              <p className="text-xs text-slate-500">A full backup (data + photos), once every 24 hours.</p>
            </div>
            <Toggle label="Automatic backup" checked={f.enabled} onChange={(v) => setF({ ...f, enabled: v })} />
          </div>
          <Field label="Automatic backups to keep" hint="Older automatic backups are deleted. Manual backups are kept until you delete them.">
            <Select value={f.keep} onChange={(e) => setF({ ...f, keep: Number(e.target.value) })}>
              {[3, 5, 7, 10, 14, 21, 30, 60].map((n) => (
                <option key={n} value={n}>
                  {n} days
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Modal>
    </Section>
  );
}

/* ---------------- Download / manual ---------------- */

function DownloadNow({ reload }: { reload: () => Promise<void> }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const b = await apiSend<BackupRow>("/api/backups", "POST", { kind: "full" });
      await downloadFile(`/api/backups/${b._id}/download`);
      toast.success(`Downloaded ${b.fileName}`);
      await reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section tone="green" icon={<HardDriveDownload />} title="Download Full Backup">
      <p className="text-sm text-slate-600">Fresh backup of everything right now — all data + photos/attachments. Keep it on a pen-drive or another computer.</p>
      <Button className="mt-4" variant="success" loading={busy} icon={<Download className="h-4 w-4" />} onClick={go}>
        Download Full Backup
      </Button>
    </Section>
  );
}

function ManualBackup({ reload }: { reload: () => Promise<void> }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const b = await apiSend<BackupRow>("/api/backups", "POST", { kind: "full" });
      toast.success(`Backup created: ${b.fileName}`);
      await reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section tone="amber" icon={<ShieldCheck />} title="Create Manual Backup">
      <p className="text-sm text-slate-600">Save a full backup (data + photos) on the server now. Manual backups are kept until you delete them.</p>
      <Button className="mt-4 bg-gradient-to-b from-orange-500 to-orange-600 text-white hover:to-orange-700" variant="primary" loading={busy} icon={<Plus className="h-4 w-4" />} onClick={go}>
        Create Backup Now
      </Button>
    </Section>
  );
}

/* ---------------- Restore ---------------- */

function RestoreDone({ r, onClose }: { r: RestoreResult | null; onClose: () => void }) {
  return (
    <Modal
      open={Boolean(r)}
      onClose={onClose}
      title="Restore complete"
      size="sm"
      footer={<Button onClick={onClose}>{r?.signInAgain ? "Sign in again" : "Reload"}</Button>}
    >
      {r && (
        <div className="space-y-2 text-sm text-slate-700">
          <p className="flex items-center gap-2 font-medium text-emerald-700">
            <CheckCircle2 className="h-5 w-5" /> {r.tables} tables / {r.records} records restored
          </p>
          <p>
            Photos/files: {r.filesRestored} added back, {r.filesSkipped} already present (never overwritten).
          </p>
          <p>
            Safety backup of the replaced data: <span className="font-mono text-xs">{r.safetyBackupFile}</span>
          </p>
          {r.fromOtherSchool && <p>This backup came from another server; it was moved onto your school.</p>}
          {r.keptYourAccount && <p>Your own login was kept because the backup is older than your account.</p>}
          {r.signInAgain && <Alert tone="amber">Your login now comes from the backup — sign in again with the password that was valid when the backup was made.</Alert>}
        </div>
      )}
    </Modal>
  );
}

function finishRestore(r: RestoreResult | null) {
  if (!r) return;
  window.location.href = r.signInAgain ? "/login" : "/school/backup";
}

function Restore({ reload }: { reload: () => Promise<void> }) {
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [keyFile, setKeyFile] = useState<File | null>(null);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<RestoreResult | null>(null);

  const go = async () => {
    if (!file) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      if (keyFile) fd.append("keyFile", keyFile);
      fd.append("confirm", confirm);
      const r = await apiUpload<RestoreResult>("/api/backups/restore", fd);
      setDone(r);
      setFile(null);
      setKeyFile(null);
      setConfirm("");
      await reload().catch(() => {});
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      tone="red"
      icon={<RotateCcw />}
      title="Restore Backup"
      actions={
        <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-700">
          <TriangleAlert className="h-3.5 w-3.5" /> This will replace all current data.
        </span>
      }
    >
      <p className="text-sm text-slate-600">
        Upload a backup (<code>.zip.enc</code>). Photos in a full backup are added back (existing photos are never overwritten or deleted). A verified safety backup of the current data is made
        automatically before anything is overwritten — if that safety backup cannot be created, the restore stops and nothing is changed.
      </p>
      <div className="mt-3 space-y-3">
        <FilePick label="Choose Backup File" accept=".enc,.zip.enc" file={file} onPick={setFile} icon={<Upload />} />
        <p className="text-sm text-slate-600">
          <KeyRound className="mr-1 inline h-4 w-4 text-amber-500" />
          Restoring on a NEW / different server? Also select the Recovery Key File (.key) of the server the backup was made on (not needed on the same server):
        </p>
        <FilePick label="Choose Recovery Key File" accept=".key,application/json" file={keyFile} onPick={setKeyFile} icon={<FileKey />} />
        <p className="text-sm text-slate-600">Type RESTORE below to confirm you understand this replaces all current data:</p>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Input className="flex-1" placeholder="Type RESTORE to confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-label="Type RESTORE to confirm" />
          <Button variant="danger" loading={busy} disabled={!file || confirm !== "RESTORE"} icon={<ArchiveRestore className="h-4 w-4" />} onClick={go}>
            Upload &amp; Restore Now
          </Button>
        </div>
      </div>
      <RestoreDone r={done} onClose={() => finishRestore(done)} />
    </Section>
  );
}

/* ---------------- Recovery key ---------------- */

function RecoveryKey({ o, reload }: Props) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      await downloadFile("/api/backups/recovery-key");
      toast.success("Recovery key downloaded — store it apart from your backups");
      await reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section
      tone="amber"
      icon={<KeyRound />}
      title="Backup Recovery Key"
      actions={
        <Button className="bg-gradient-to-b from-orange-500 to-orange-600 text-white hover:to-orange-700" loading={busy} icon={<KeyRound className="h-4 w-4" />} onClick={go}>
          Download Recovery Key
        </Button>
      }
    >
      <p className="text-sm text-slate-600">
        All backups are locked (encrypted) with a key that lives only on this server. If the server or its database is lost, or you move to a new server, your backups can be opened only with this
        key file. Download it once and keep it safe (pen-drive / email) — separately from the backups — and never give it to anyone else.
      </p>
      <p className="mt-2 text-xs text-slate-500">
        Key ID {o.key.keyId ?? "— created with the first backup"}
        {o.key.downloadedAt ? ` · last downloaded ${fmtDateTime(o.key.downloadedAt)}` : " · not downloaded yet"}
      </p>
      {o.key.replacedAt && (
        <Alert tone="amber" title={`The backup key was replaced on ${fmtDateTime(o.key.replacedAt)}`}>
          Backups made before that date open only with the recovery key file you downloaded earlier. Download the new key now.
        </Alert>
      )}
    </Section>
  );
}

/* ---------------- Google Drive ---------------- */

function GoogleDrive({ o, reload }: Props) {
  const toast = useToast();
  const [busy, setBusy] = useState<"" | "upload" | "disconnect" | "auto">("");
  const [files, setFiles] = useState<DriveFile[] | null>(null);
  const [listErr, setListErr] = useState<string | null>(null);
  const d = o.drive;

  useEffect(() => {
    if (!d.connected) return;
    let off = false;
    apiGet<DriveFile[]>("/api/backups/google").then(
      (f) => !off && (setFiles(f), setListErr(null)),
      (e: Error) => !off && setListErr(e.message),
    );
    return () => {
      off = true;
    };
  }, [d.connected, d.lastUploadAt]);

  const upload = async () => {
    setBusy("upload");
    try {
      const r = await apiSend<{ fileName: string }>("/api/backups/google", "POST", {});
      toast.success(`Uploaded ${r.fileName} to Google Drive`);
      await reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy("");
    }
  };
  const disconnect = async () => {
    setBusy("disconnect");
    try {
      await apiSend("/api/backups/google", "DELETE");
      toast.success("Google Drive disconnected");
      setFiles(null);
      await reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy("");
    }
  };
  const setAuto = async (v: boolean) => {
    setBusy("auto");
    try {
      await apiSend("/api/backups/settings", "PATCH", { drive: { autoUpload: v } });
      await reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy("");
    }
  };

  return (
    <Section
      tone="sky"
      icon={<CloudUpload />}
      title={
        <span className="inline-flex flex-wrap items-center gap-2">
          Google Drive Cloud Backup
          {d.connected ? <Badge tone="green">Connected{d.accountEmail ? ` · ${d.accountEmail}` : ""}</Badge> : <Badge>Not connected</Badge>}
        </span>
      }
      actions={
        d.connected ? (
          <div className="flex gap-2">
            <Button variant="success" loading={busy === "upload"} icon={<CloudUpload className="h-4 w-4" />} onClick={upload}>
              Upload Backup to Drive
            </Button>
            <Button variant="secondary" loading={busy === "disconnect"} icon={<Unplug className="h-4 w-4 text-rose-500" />} onClick={disconnect} aria-label="Disconnect Google Drive" title="Disconnect Google Drive" />
          </div>
        ) : d.available ? (
          // Plain link (full navigation): an API route that redirects to Google's sign-in page, not a Next.js page.
          // eslint-disable-next-line @next/next/no-html-link-for-pages
          <a
            href="/api/backups/google/connect"
            className="inline-flex h-10 items-center gap-2 rounded-[10px] bg-gradient-to-b from-emerald-500 to-emerald-600 px-4 text-sm font-medium text-white shadow-sm hover:to-emerald-700"
          >
            <CloudUpload className="h-4 w-4" /> Connect Google Drive
          </a>
        ) : null
      }
    >
      {!d.available && !d.connected ? (
        <p className="text-sm text-slate-600">
          Google Drive backup is not enabled on this server yet. The platform administrator sets <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> (Google Cloud OAuth client,
          redirect URI <code className="break-all">{d.redirectUri}</code>).
        </p>
      ) : (
        <>
          <p className="text-sm text-slate-600">Encrypted backups are copied to a &quot;SchoolConnect Backups&quot; folder in the school&apos;s Google Drive. The app can see only the files it creates there.</p>
          {d.connected && (
            <div className="mt-3">
              <Checkbox label="Daily automatic backup to Google Drive too (recommended)" checked={d.autoUpload} disabled={busy === "auto"} onChange={setAuto} />
            </div>
          )}
          {d.lastError && (
            <p className="mt-2 flex items-center gap-1.5 text-sm text-rose-700">
              <TriangleAlert className="h-4 w-4" /> {d.lastError}
            </p>
          )}
          {d.connected && (
            <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm ring-1 ring-slate-100">
              <p className="font-medium text-slate-800">Cloud Backups on Google Drive:</p>
              {listErr ? (
                <p className="text-rose-700">{listErr}</p>
              ) : files === null ? (
                <p className="text-slate-500">Loading…</p>
              ) : files.length === 0 ? (
                <p className="text-slate-600">No cloud backups yet. Click &quot;Upload Backup to Drive&quot; to create one.</p>
              ) : (
                <ul className="mt-1 divide-y divide-slate-100">
                  {files.slice(0, 10).map((f) => (
                    <li key={f.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                      {f.webViewLink ? (
                        <a href={f.webViewLink} target="_blank" rel="noreferrer" className="font-mono text-xs text-sky-700 hover:underline">
                          {f.name}
                        </a>
                      ) : (
                        <span className="font-mono text-xs">{f.name}</span>
                      )}
                      <span className="text-xs text-slate-500">
                        {fmtDateTime(f.createdTime)} · {f.size ? fmtBytes(Number(f.size)) : "—"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </>
      )}
    </Section>
  );
}

/* ---------------- Email ---------------- */

function EmailBackup({ o, reload }: Props) {
  const toast = useToast();
  const e0 = o.email;
  const [f, setF] = useState({ sender: e0.sender, password: "", recipients: e0.recipients.join(", "), host: e0.host, port: e0.port, autoDaily: e0.autoDaily });
  const [busy, setBusy] = useState<"" | "save" | "test" | "send">("");

  const save = async (quiet = false) => {
    await apiSend("/api/backups/settings", "PATCH", {
      email: {
        sender: f.sender.trim(),
        ...(f.password.trim() ? { password: f.password } : {}),
        recipients: f.recipients
          .split(/[,;\s]+/)
          .map((s) => s.trim())
          .filter(Boolean),
        host: f.host.trim(),
        port: Number(f.port),
        autoDaily: f.autoDaily,
      },
    });
    setF((x) => ({ ...x, password: "" }));
    if (!quiet) toast.success("Email backup settings saved");
    await reload();
  };
  const run = async (what: "save" | "test" | "send") => {
    setBusy(what);
    try {
      if (what === "save") return await save();
      await save(true);
      if (what === "test") {
        const r = await apiSend<{ sentTo: string[] }>("/api/backups/email", "POST", { action: "test" });
        toast.success(`Test email sent to ${r.sentTo.join(", ")}`);
      } else {
        const r = await apiSend<{ sentTo: string[]; fileName: string; downgraded: boolean }>("/api/backups/email", "POST", { action: "send" });
        toast.success(`${r.fileName} emailed to ${r.sentTo.join(", ")}${r.downgraded ? " (data only — the full backup was too large)" : ""}`);
      }
      await reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy("");
    }
  };

  return (
    <Section tone="violet" icon={<Mail />} title="Email Backup">
      <p className="text-sm text-slate-600">
        Sends the encrypted backup to your email as an attachment — automatically every day and/or whenever you click &quot;Email Backup Now&quot;. If the full backup (with photos) is larger than {e0.maxMb} MB, a
        data-only backup (every record, without photos) is emailed instead.
      </p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Field label="Sender email (Gmail)">
          <Input type="email" placeholder="yourschool@gmail.com" value={f.sender} onChange={(e) => setF({ ...f, sender: e.target.value })} />
        </Field>
        <Field label="App password" hint={e0.passwordSet ? "Saved — leave empty to keep it" : undefined}>
          <Input type="password" autoComplete="new-password" placeholder={e0.passwordSet ? "•••• •••• •••• ••••" : "16-letter Gmail App Password"} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        </Field>
        <Field label="Send backup to (one or more emails, comma separated)">
          <Input placeholder="owner@gmail.com, principal@gmail.com" value={f.recipients} onChange={(e) => setF({ ...f, recipients: e.target.value })} />
        </Field>
        <div className="grid grid-cols-[1fr_7rem] gap-3">
          <Field label="Mail server">
            <Input placeholder="smtp.gmail.com" value={f.host} onChange={(e) => setF({ ...f, host: e.target.value })} />
          </Field>
          <Field label="Port">
            <Select value={f.port} onChange={(e) => setF({ ...f, port: Number(e.target.value) })}>
              {e0.ports.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </div>
      <div className="mt-3">
        <Checkbox label="Email the automatic backup every day" checked={f.autoDaily} onChange={(v) => setF({ ...f, autoDaily: v })} />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button className="bg-gradient-to-b from-violet-500 to-violet-600 hover:to-violet-700" loading={busy === "save"} disabled={Boolean(busy)} icon={<Save className="h-4 w-4" />} onClick={() => run("save")}>
          Save Settings
        </Button>
        <Button variant="secondary" loading={busy === "test"} disabled={Boolean(busy)} icon={<Send className="h-4 w-4" />} onClick={() => run("test")}>
          Send Test Email
        </Button>
        <Button variant="success" loading={busy === "send"} disabled={Boolean(busy)} icon={<Mail className="h-4 w-4" />} onClick={() => run("send")}>
          Email Backup Now
        </Button>
      </div>
      {(e0.lastSentAt || e0.lastError) && (
        <p className={cn("mt-2 text-sm", e0.lastError ? "text-rose-700" : "text-slate-500")}>{e0.lastError ? `Last attempt failed: ${e0.lastError}` : `Last email sent ${fmtDateTime(e0.lastSentAt)}`}</p>
      )}
      <p className="mt-3 text-xs text-slate-500">
        Gmail setup (one time): Google Account › Security › turn on 2-Step Verification › search &quot;App passwords&quot; › create one named &quot;School Backup&quot; › paste the 16-letter password above.
        Your normal Gmail password will not work. For Outlook/Hotmail use server smtp-mail.outlook.com, port 587.
      </p>
    </Section>
  );
}

/* ---------------- Saved backups ---------------- */

function SavedBackups({ o, reload }: Props) {
  const toast = useToast();
  const [busy, setBusy] = useState<string>("");
  const [restoring, setRestoring] = useState<BackupRow | null>(null);
  const [deleting, setDeleting] = useState<BackupRow | null>(null);
  const [confirm, setConfirm] = useState("");
  const [done, setDone] = useState<RestoreResult | null>(null);

  const act = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy("");
    }
  };

  const verify = (b: BackupRow) =>
    act(`verify:${b._id}`, async () => {
      const r = await apiSend<{ ok: boolean; message: string }>(`/api/backups/${b._id}/verify`, "POST");
      if (r.ok) toast.success(r.message);
      else toast.error(r.message);
      await reload();
    });

  return (
    <Card>
      <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-4">
        <ShieldCheck className="h-5 w-5 text-emerald-600" />
        <h2 className="text-base font-semibold text-slate-900">Saved Backups ({o.backups.length})</h2>
      </div>
      {o.backups.length === 0 ? (
        <EmptyState title="No backups yet" description="Create one with “Create Backup Now”, or wait for the automatic daily backup." />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th className="w-10">#</Th>
              <Th>File name</Th>
              <Th>Date</Th>
              <Th>Size</Th>
              <Th className="text-right">Actions</Th>
            </tr>
          </thead>
          <tbody>
            {o.backups.map((b, i) => (
              <tr key={b._id} className="align-top">
                <Td className="text-slate-500">{i + 1}</Td>
                <Td>
                  <p className="break-all font-mono text-xs text-slate-800">{b.fileName}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <Badge tone="brand">{b.kind === "full" ? "Full (Data + Photos)" : "Data only"}</Badge>
                    <Badge tone="green">Encrypted</Badge>
                    <Badge tone="blue">Checksummed</Badge>
                    <Badge tone={TRIGGER_LABEL[b.trigger].tone}>{TRIGGER_LABEL[b.trigger].label}</Badge>
                    {b.drive?.fileId && <Badge tone="green">On Google Drive</Badge>}
                    {b.emailedAt && <Badge tone="brand">Emailed</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{summary(b.stats)}</p>
                  {(b.stats?.missingFiles ?? 0) > 0 && <p className="text-xs text-amber-700">{b.stats?.missingFiles} referenced file(s) were missing from storage</p>}
                  {b.verifiedAt && (
                    <p className={cn("mt-0.5 flex items-center gap-1 text-xs", b.verifyOk ? "text-emerald-700" : "text-rose-700")}>
                      {b.verifyOk ? <CheckCircle2 className="h-3.5 w-3.5" /> : <XCircle className="h-3.5 w-3.5" />}
                      {b.verifyOk ? "Verified" : "Verify failed"} {fmtDateTime(b.verifiedAt)}
                      {!b.verifyOk && b.verifyMessage ? ` — ${b.verifyMessage}` : ""}
                    </p>
                  )}
                </Td>
                <Td className="whitespace-nowrap text-sm text-slate-600">{fmtDateTime(b.createdAt)}</Td>
                <Td className="whitespace-nowrap text-sm text-slate-600">{fmtBytes(b.size)}</Td>
                <Td>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    <Button size="sm" variant="secondary" loading={busy === `dl:${b._id}`} icon={<Download className="h-3.5 w-3.5 text-emerald-600" />} onClick={() => act(`dl:${b._id}`, () => downloadFile(`/api/backups/${b._id}/download`))}>
                      Download
                    </Button>
                    <Button size="sm" variant="secondary" loading={busy === `verify:${b._id}`} icon={<ShieldCheck className="h-3.5 w-3.5 text-sky-600" />} onClick={() => verify(b)}>
                      Verify
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon={<ArchiveRestore className="h-3.5 w-3.5 text-rose-600" />}
                      onClick={() => {
                        setConfirm("");
                        setRestoring(b);
                      }}
                    >
                      Restore
                    </Button>
                    <Button size="sm" variant="ghost" icon={<Trash2 className="h-3.5 w-3.5" />} aria-label={`Delete ${b.fileName}`} onClick={() => setDeleting(b)} />
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      <Modal
        open={Boolean(restoring)}
        onClose={() => setRestoring(null)}
        title="Restore this backup?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRestoring(null)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={confirm !== "RESTORE"}
              loading={busy === "restore"}
              onClick={() =>
                act("restore", async () => {
                  const r = await apiSend<RestoreResult>(`/api/backups/${restoring!._id}/restore`, "POST", { confirm });
                  setRestoring(null);
                  setDone(r);
                })
              }
            >
              Restore Now
            </Button>
          </>
        }
      >
        {restoring && (
          <div className="space-y-3 text-sm text-slate-600">
            <p>
              All current data will be replaced with <span className="font-mono text-xs text-slate-800">{restoring.fileName}</span> from {fmtDateTime(restoring.createdAt)}. A safety backup of the current
              data is made first.
            </p>
            <Field label="Type RESTORE to confirm">
              <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="RESTORE" autoFocus />
            </Field>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete backup?"
        danger
        confirmLabel="Delete"
        loading={busy === "delete"}
        message={
          <>
            <span className="font-mono text-xs">{deleting?.fileName}</span> will be deleted from the server. Copies on Google Drive or in email are not affected.
          </>
        }
        onClose={() => setDeleting(null)}
        onConfirm={() =>
          act("delete", async () => {
            await apiSend(`/api/backups/${deleting!._id}`, "DELETE");
            setDeleting(null);
            toast.success("Backup deleted");
            await reload();
          })
        }
      />
      <RestoreDone r={done} onClose={() => finishRestore(done)} />
    </Card>
  );
}
