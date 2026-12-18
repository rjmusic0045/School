import { isIP } from "node:net";
import nodemailer from "nodemailer";

/** SMTP sending for "Email Backup" (Gmail with an App Password, Outlook, any SMTP server). */
export interface SmtpConfig {
  host: string;
  port: number;
  sender: string;
  password: string;
}

export const ALLOWED_SMTP_PORTS = [25, 465, 587, 2525] as const;

export class EmailError extends Error {}

/**
 * The SMTP server is chosen by a school admin, so the server must not be
 * pointed at internal addresses: only public hostnames on mail ports.
 */
export function assertSafeSmtpHost(host: string, port: number) {
  const h = host.trim().toLowerCase();
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(h) || isIP(h) || h.endsWith(".local") || h.endsWith(".internal") || h.includes("localhost")) {
    throw new EmailError("Mail server must be a public host name, e.g. smtp.gmail.com");
  }
  if (!(ALLOWED_SMTP_PORTS as readonly number[]).includes(port)) {
    throw new EmailError(`Port must be one of ${ALLOWED_SMTP_PORTS.join(", ")}`);
  }
}

export async function sendMail(
  cfg: SmtpConfig,
  msg: { to: string[]; subject: string; text: string; attachment?: { filename: string; content: Buffer } },
) {
  assertSafeSmtpHost(cfg.host, cfg.port);
  const transport = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.port === 465,
    requireTLS: cfg.port !== 465 && cfg.port !== 25,
    auth: { user: cfg.sender, pass: cfg.password },
    connectionTimeout: 20_000,
    greetingTimeout: 20_000,
    socketTimeout: 120_000,
  });
  try {
    await transport.sendMail({
      from: cfg.sender,
      to: msg.to.join(", "),
      subject: msg.subject,
      text: msg.text,
      attachments: msg.attachment ? [{ filename: msg.attachment.filename, content: msg.attachment.content, contentType: "application/octet-stream" }] : undefined,
    });
  } catch (e) {
    const err = e as { code?: string; responseCode?: number; message?: string };
    if (err.code === "EAUTH" || err.responseCode === 535) {
      throw new EmailError("The mail server rejected the sign-in. For Gmail use a 16-letter App Password, not your normal password.");
    }
    throw new EmailError(`Email could not be sent: ${err.message ?? "unknown error"}`);
  } finally {
    transport.close();
  }
}
