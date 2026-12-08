import mongoose from "mongoose";
import { env } from "../config/env";
import "../models"; // register every model before syncing indexes

type Cache = { conn?: typeof mongoose; promise?: Promise<typeof mongoose>; memoryUri?: string };
const g = globalThis as unknown as { __mongo?: Cache };
const cache: Cache = (g.__mongo ??= {});

mongoose.set("strictQuery", true);

/**
 * Connects once per process (cached across hot reloads).
 * Without MONGODB_URI an in-memory MongoDB is started for development and
 * seeded with demo data, so the app runs with zero setup.
 */
export async function connectDB(): Promise<typeof mongoose> {
  if (cache.conn) return cache.conn;
  if (!cache.promise) {
    cache.promise = (async () => {
      let uri = env.mongoUri;
      let isMemory = false;
      if (!uri) {
        if (env.isProd) throw new Error("MONGODB_URI is required in production");
        const { MongoMemoryReplSet } = await import("mongodb-memory-server");
        // Replica set => transactions are available, matching Atlas behaviour.
        const rs = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
        uri = rs.getUri("school_connect");
        cache.memoryUri = uri;
        isMemory = true;
        console.log(`[db] Started in-memory MongoDB (data resets on restart)`);
      }
      const conn = await mongoose.connect(uri, { maxPoolSize: 20, serverSelectionTimeoutMS: 15000 });
      // Only create missing indexes. syncIndexes() would also DROP any index not in the
      // schemas (e.g. added in Atlas). A conflicting index is logged, not fatal.
      await Promise.all(
        Object.values(mongoose.models).map((m) =>
          m.createIndexes().catch((e) => console.error(`[db] Could not create indexes for ${m.modelName}`, e)),
        ),
      );
      if (isMemory && env.seedDemoData) {
        const { seedDemoData } = await import("./seed");
        await seedDemoData();
      }
      return conn;
    })();
  }
  try {
    cache.conn = await cache.promise;
  } catch (e) {
    cache.promise = undefined;
    throw e;
  }
  return cache.conn;
}
