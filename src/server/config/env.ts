/**
 * Centralised, typed access to environment configuration.
 * Everything that talks to the outside world is opt-in: messaging stays in
 * "mock" mode until NOTIFICATIONS_MODE=live AND provider credentials exist.
 */
function str(name: string, fallback = ""): string {
  return process.env[name]?.trim() || fallback;
}
function int(name: string, fallback: number): number {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

const isProd = process.env.NODE_ENV === "production";

const jwtSecret = str("JWT_SECRET");
// Enforced when the production server runs (not while `next build` collects pages).
if (isProd && process.env.NEXT_PHASE !== "phase-production-build" && jwtSecret.length < 32) {
  throw new Error("JWT_SECRET must be set to at least 32 characters in production");
}

export const env = {
  isProd,
  appUrl: str("APP_URL", "http://localhost:3000"),

  /** Empty => an in-memory MongoDB is started (development only). */
  mongoUri: str("MONGODB_URI"),
  seedDemoData: str("SEED_DEMO_DATA", isProd ? "false" : "true") === "true",

  jwtSecret: jwtSecret || "dev-only-insecure-secret-change-me-please-0123456789",
  sessionHours: int("SESSION_HOURS", 12),
  /** Reverse proxies in front of the app that append to X-Forwarded-For (Azure App Service: 1). 0 = ignore the header. */
  trustedProxyHops: Math.max(0, Math.trunc(Number(process.env.TRUSTED_PROXY_HOPS ?? 1)) || 0),

  storage: {
    driver: str("STORAGE_DRIVER", "local") as "local" | "azure",
    localDir: str("STORAGE_LOCAL_DIR", "./storage/uploads"),
    azureConnectionString: str("AZURE_STORAGE_CONNECTION_STRING"),
    azureContainer: str("AZURE_STORAGE_CONTAINER", "school-connect"),
    maxUploadBytes: int("MAX_UPLOAD_MB", 10) * 1024 * 1024,
  },

  notifications: {
    /** "mock" never contacts a provider. "live" sends only if credentials are configured. */
    mode: str("NOTIFICATIONS_MODE", "mock") as "mock" | "live",
    workerEnabled: str("NOTIFICATION_WORKER", "true") === "true",
    workerIntervalMs: int("NOTIFICATION_WORKER_INTERVAL_MS", 3000),
    batchSize: int("NOTIFICATION_BATCH_SIZE", 50),
    maxAttempts: int("NOTIFICATION_MAX_ATTEMPTS", 4),
    attachmentLinkDays: int("ATTACHMENT_LINK_DAYS", 14),
  },

  sms: {
    /** Generic DLT-compliant HTTP gateway (MSG91 / Gupshup / Kaleyra style). */
    httpUrl: str("SMS_HTTP_URL"),
    apiKey: str("SMS_API_KEY"),
    defaultSenderId: str("SMS_SENDER_ID"),
    defaultDltEntityId: str("SMS_DLT_ENTITY_ID"),
  },

  whatsapp: {
    /** Official WhatsApp Business Platform (Cloud API). */
    graphVersion: str("WHATSAPP_GRAPH_VERSION", "v21.0"),
    phoneNumberId: str("WHATSAPP_PHONE_NUMBER_ID"),
    accessToken: str("WHATSAPP_ACCESS_TOKEN"),
    appSecret: str("WHATSAPP_APP_SECRET"),
    webhookVerifyToken: str("WHATSAPP_WEBHOOK_VERIFY_TOKEN"),
  },

  smsWebhookToken: str("SMS_WEBHOOK_TOKEN"),
};
