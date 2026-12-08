import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { connectDB } from "@/server/db/connect";

export const dynamic = "force-dynamic";

const TIMEOUT_MS = 5000;

/**
 * Liveness/readiness probe for Azure App Service Health check.
 * 200 when MongoDB answers a ping, 503 otherwise. Reveals no internals.
 */
export async function GET() {
  const started = Date.now();
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      (async () => {
        await connectDB();
        await mongoose.connection.db!.admin().ping();
      })(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), TIMEOUT_MS);
      }),
    ]);
    return NextResponse.json({ status: "ok", db: "up", ms: Date.now() - started }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("[health] database check failed", e);
    return NextResponse.json({ status: "error", db: "down" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  } finally {
    clearTimeout(timer);
  }
}
