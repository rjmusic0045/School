import { z } from "zod";
import { parseBody, schoolApi } from "@/server/http/handler";
import { emailBackup, sendTestEmail } from "@/server/services/backup.service";
import { audit } from "@/server/services/audit.service";

const schema = z.object({ action: z.enum(["test", "send"]) });

/** action=test sends a test email; action=send emails a fresh encrypted backup. Uses the saved settings. */
export const POST = schoolApi(
  ["school_admin"],
  async ({ req, auth, ip }) => {
    const { action } = await parseBody(req, schema);
    if (action === "test") return sendTestEmail(auth);
    const r = await emailBackup(auth.schoolOid, { trigger: "manual", actor: auth });
    audit(auth, "backup.email", { metadata: { fileName: r.fileName, kind: r.kind, to: r.sentTo.length }, ip });
    return r;
  },
  { perMinute: 5 },
);
