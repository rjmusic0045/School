/**
 * Runs once when the Next.js server starts: connects to MongoDB (starting the
 * in-memory dev database + demo seed if no MONGODB_URI) and starts the
 * background notification worker and the daily backup scheduler.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { connectDB } = await import("./server/db/connect");
  const { startNotificationWorker } = await import("./server/notifications/worker");
  const { startBackupScheduler } = await import("./server/backup/scheduler");
  try {
    await connectDB();
    startNotificationWorker();
    startBackupScheduler();
  } catch (e) {
    console.error("[startup] Database connection failed", e);
  }
}
