import { env } from "../config/env";
import { connectDB } from "../db/connect";
import { School } from "../models";
import { runAutoBackupIfDue } from "../services/backup.service";

/**
 * Daily automatic backups. Runs shortly after the server starts and then every
 * BACKUP_CHECK_INTERVAL_MINUTES; each school is backed up once every 24 hours.
 * Safe with several app instances (the per-school claim is atomic).
 */
const STARTUP_DELAY_MS = 60_000;

const g = globalThis as unknown as { __backupScheduler?: { timer?: NodeJS.Timeout; startTimer?: NodeJS.Timeout; running: boolean } };
const state = (g.__backupScheduler ??= { running: false });

export async function runBackupTick(): Promise<{ done: number; failed: number }> {
  const result = { done: 0, failed: 0 };
  if (state.running) return result;
  state.running = true;
  try {
    await connectDB();
    const schools = await School.find({ status: "active" }).select("_id").lean();
    for (const s of schools) {
      const r = await runAutoBackupIfDue(s._id);
      if (r === "done") result.done++;
      if (r === "failed") result.failed++;
    }
    if (result.done || result.failed) console.log(`[backup] automatic backups: ${result.done} done, ${result.failed} failed`);
  } catch (e) {
    console.error("[backup] scheduler tick failed", e);
  } finally {
    state.running = false;
  }
  return result;
}

export function startBackupScheduler() {
  if (!env.backup.schedulerEnabled || state.timer) return;
  state.startTimer = setTimeout(() => void runBackupTick(), STARTUP_DELAY_MS);
  state.timer = setInterval(() => void runBackupTick(), env.backup.checkIntervalMinutes * 60_000);
  state.startTimer.unref?.();
  state.timer.unref?.();
  console.log(`[backup] Backup scheduler started (checks every ${env.backup.checkIntervalMinutes} min)`);
}
