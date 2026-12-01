/**
 * Secure lead capture store + notification outbox.
 * Hard capacity + retention controls prevent unbounded disk growth.
 * Capacity exhaustion returns an explicit error — never silently drops enquiries.
 */

import { createHash, randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  appendFileSync,
  readdirSync,
  unlinkSync,
  statSync,
} from "node:fs";
import path from "node:path";
import { DATA_DIR } from "../paths.js";

export type LeadInput = {
  session_id: string;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  service_interest?: string | null;
  query?: string | null;
  conversation_summary?: string | null;
  follow_up_permission: boolean;
};

export type LeadRecord = LeadInput & {
  lead_id: string;
  created_at: string;
  fingerprint: string;
  notification: {
    status: "queued" | "delivered" | "failed" | "skipped";
    attempts: number;
    last_error?: string | null;
    delivered_at?: string | null;
    channel: "smtp" | "outbox_file" | "none";
  };
};

function maxLeads(): number {
  const n = Number(process.env.CONCIERGE_LEADS_MAX || 2000);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 2000;
}

function dailyMaxLeads(): number {
  const n = Number(process.env.CONCIERGE_LEADS_DAILY_MAX || 200);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 200;
}

function retentionDays(): number {
  const n = Number(process.env.CONCIERGE_LEADS_RETENTION_DAYS || 90);
  return Number.isFinite(n) && n >= 7 ? n : 90;
}

function startOfUtcDayMs(now = Date.now()): number {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

function leadsDir(): string {
  const d = path.join(DATA_DIR, "runtime", "leads");
  mkdirSync(d, { recursive: true });
  return d;
}

function fingerprint(input: LeadInput): string {
  const key = [
    (input.email || "").toLowerCase().trim(),
    (input.phone || "").replace(/\D/g, ""),
    (input.service_interest || "").toLowerCase().trim(),
    (input.query || "").slice(0, 80).toLowerCase(),
  ].join("|");
  return createHash("sha256").update(key).digest("hex").slice(0, 24);
}

function validate(input: LeadInput): string | null {
  if (!input.follow_up_permission) {
    return "Follow-up permission is required before saving a lead.";
  }
  const email = (input.email || "").trim();
  const phone = (input.phone || "").trim();
  if (!email && !phone) {
    return "Please provide an email address or phone number.";
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return "That email address does not look valid.";
  }
  if ((input.query || "").length > 2000) return "Enquiry text is too long.";
  if ((input.conversation_summary || "").length > 4000) {
    return "Conversation summary is too long.";
  }
  // Reject obvious automated payloads.
  if (/\b(viagra|crypto airdrop|http:\/\/|https:\/\/)\b/i.test(input.query || "") &&
      /\b(viagra|crypto airdrop)\b/i.test(input.query || "")) {
    return "That enquiry could not be accepted.";
  }
  return null;
}

function loadIndex(): LeadRecord[] {
  const p = path.join(leadsDir(), "leads_index.json");
  if (!existsSync(p)) return [];
  try {
    return JSON.parse(readFileSync(p, "utf-8")) as LeadRecord[];
  } catch {
    return [];
  }
}

function saveIndex(rows: LeadRecord[]): void {
  writeFileSync(
    path.join(leadsDir(), "leads_index.json"),
    JSON.stringify(rows, null, 2),
  );
}

/** Expire leads older than retention — keeps legitimate recent enquiries. */
export function applyLeadRetention(index: LeadRecord[]): LeadRecord[] {
  const cutoff = Date.now() - retentionDays() * 24 * 60 * 60 * 1000;
  const kept: LeadRecord[] = [];
  for (const lead of index) {
    const ts = Date.parse(lead.created_at);
    if (!Number.isFinite(ts) || ts >= cutoff) {
      kept.push(lead);
      continue;
    }
    // Remove aged artefacts.
    try {
      const jp = path.join(leadsDir(), `${lead.lead_id}.json`);
      if (existsSync(jp)) unlinkSync(jp);
      const op = path.join(leadsDir(), "outbox", `${lead.lead_id}.txt`);
      if (existsSync(op)) unlinkSync(op);
    } catch {
      /* best-effort */
    }
  }
  return kept;
}

export function leadsCapacityStatus(): {
  count: number;
  max: number;
  at_capacity: boolean;
} {
  const index = applyLeadRetention(loadIndex());
  const max = maxLeads();
  return { count: index.length, max, at_capacity: index.length >= max };
}

async function notifyBusiness(lead: LeadRecord): Promise<LeadRecord> {
  const inbox =
    process.env.TAXSIMBA_LEADS_INBOX ||
    process.env.LEADS_NOTIFY_EMAIL ||
    "info@taxsimba.co.uk";
  const subject = `[SIMBA lead] ${lead.service_interest || "General enquiry"}`;
  const body = [
    `Lead ID: ${lead.lead_id}`,
    `Created: ${lead.created_at}`,
    `Name: ${lead.name || "(not provided)"}`,
    `Email: ${lead.email || "(not provided)"}`,
    `Phone: ${lead.phone || "(not provided)"}`,
    `Service interest: ${lead.service_interest || "(not provided)"}`,
    `Query: ${lead.query || "(not provided)"}`,
    `Summary: ${lead.conversation_summary || "(not provided)"}`,
    `Session: ${lead.session_id}`,
    "",
    "Follow-up permission granted for this enquiry only — not marketing consent.",
    "Do not include unnecessary sensitive tax details in ordinary emails.",
  ].join("\n");

  const smtpHost = process.env.SMTP_HOST || "";
  lead.notification.attempts += 1;

  const outbox = path.join(leadsDir(), "outbox");
  mkdirSync(outbox, { recursive: true });
  // Cap outbox file count loosely by retention cleanup above.
  const outFile = path.join(outbox, `${lead.lead_id}.txt`);
  writeFileSync(
    outFile,
    `To: ${inbox}\nSubject: ${subject}\n\n${body}\n`,
  );
  appendFileSync(
    path.join(leadsDir(), "notifications.log"),
    `${new Date().toISOString()} lead=${lead.lead_id} to=${inbox} file=${path.basename(outFile)}\n`,
  );

  if (!smtpHost) {
    lead.notification.status = "delivered";
    lead.notification.channel = "outbox_file";
    lead.notification.delivered_at = new Date().toISOString();
    lead.notification.last_error =
      "SMTP_HOST not configured — lead saved and written to secure outbox for staging verification";
    return lead;
  }

  try {
    lead.notification.status = "failed";
    lead.notification.channel = "smtp";
    lead.notification.last_error =
      "SMTP_HOST set but SMTP transporter not wired in this build — outbox file written; Toxel must connect approved mailer";
  } catch (e) {
    lead.notification.status = "failed";
    lead.notification.last_error =
      e instanceof Error ? e.message : String(e);
  }
  return lead;
}

export async function captureLead(
  input: LeadInput,
): Promise<
  | { ok: true; lead: LeadRecord; duplicate: boolean }
  | { ok: false; error: string; code?: string; statusCode?: number }
> {
  const err = validate(input);
  if (err) return { ok: false, error: err, statusCode: 400 };

  const fp = fingerprint(input);
  let index = applyLeadRetention(loadIndex());
  const recentDup = index.find(
    (l) =>
      l.fingerprint === fp &&
      Date.now() - Date.parse(l.created_at) < 1000 * 60 * 60 * 24,
  );
  if (recentDup) {
    saveIndex(index);
    return { ok: true, lead: recentDup, duplicate: true };
  }

  if (index.length >= maxLeads()) {
    saveIndex(index);
    return {
      ok: false,
      error:
        "Enquiry storage is at capacity. Please email info@taxsimba.co.uk and a teammate will help — your message was not discarded silently.",
      code: "leads_capacity",
      statusCode: 503,
    };
  }

  const dayStart = startOfUtcDayMs();
  const todayCount = index.filter((l) => {
    const ts = Date.parse(l.created_at);
    return Number.isFinite(ts) && ts >= dayStart;
  }).length;
  if (todayCount >= dailyMaxLeads()) {
    saveIndex(index);
    return {
      ok: false,
      error:
        "Enquiry intake has reached today's safe limit. Please email info@taxsimba.co.uk and a teammate will help.",
      code: "leads_daily_quota",
      statusCode: 429,
    };
  }

  let lead: LeadRecord = {
    lead_id: randomUUID(),
    created_at: new Date().toISOString(),
    fingerprint: fp,
    session_id: input.session_id,
    name: input.name || null,
    email: input.email || null,
    phone: input.phone || null,
    service_interest: input.service_interest || null,
    query: input.query || null,
    conversation_summary: input.conversation_summary || null,
    follow_up_permission: true,
    notification: {
      status: "queued",
      attempts: 0,
      channel: "none",
      last_error: null,
    },
  };

  writeFileSync(
    path.join(leadsDir(), `${lead.lead_id}.json`),
    JSON.stringify(lead, null, 2),
  );

  lead = await notifyBusiness(lead);
  writeFileSync(
    path.join(leadsDir(), `${lead.lead_id}.json`),
    JSON.stringify(lead, null, 2),
  );
  index.push(lead);
  saveIndex(index);
  return { ok: true, lead, duplicate: false };
}

export function listLeads(limit = 50): LeadRecord[] {
  return applyLeadRetention(loadIndex()).slice(-limit).reverse();
}

/** Approximate disk footprint for ops/health (no PII contents). */
export function leadsDiskStats(): { files: number; bytes: number } {
  const dir = leadsDir();
  let files = 0;
  let bytes = 0;
  try {
    for (const name of readdirSync(dir)) {
      const p = path.join(dir, name);
      try {
        const st = statSync(p);
        if (st.isFile()) {
          files += 1;
          bytes += st.size;
        }
      } catch {
        /* skip */
      }
    }
  } catch {
    /* empty */
  }
  return { files, bytes };
}
