import { randomUUID } from "crypto";
import { after } from "next/server";
import { sendBatch } from "@/lib/email";
import { SITE_URL } from "@/lib/site";
import type { Investor } from "@/lib/types";
import { collection } from "./client";

// Alertes de l'équipe. Elles étaient posées par des déclencheurs Postgres et
// relevées par le worker de Yao ; le portail les écrit désormais lui-même, dans
// la même forme (`processed_at` compris, si le worker revient les lire), et
// envoie par email celles qui appellent un geste. Les questions ont leur propre
// email, voir question-mail.ts.

export type NotificationKind =
  | "signup"
  | "first_login"
  | "docsend_click"
  | "long_session"
  | "return_visit"
  | "interest"
  | "question"
  | "kupanda_interest";

type NotificationDoc = {
  _id: string;
  investor_id: string;
  kind: NotificationKind;
  message: string;
  payload: Record<string, unknown>;
  created_at: Date;
  processed_at: Date | null;
};

// Alertes « bavardes » : une seule par investisseur toutes les 30 minutes.
const CHATTY: NotificationKind[] = ["first_login", "long_session", "return_visit"];
const EMAILED = new Set<NotificationKind>(["signup", "interest", "kupanda_interest"]);
// Les alertes partent à Julien seul, comme sur Telegram.
const RECIPIENT = "jgakpe@minah.io";

export function investorLabel(i: Pick<Investor, "full_name" | "email" | "entity">): string {
  return (i.full_name ?? i.email) + (i.entity ? ` (${i.entity})` : "");
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Ne lève jamais : une alerte ratée ne doit pas casser le geste qui la cause.
export async function queueNotification(
  investor: Investor,
  kind: NotificationKind,
  message: string,
  payload: Record<string, unknown> = {}
): Promise<void> {
  try {
    const col = await collection<NotificationDoc>("notifications");
    if (CHATTY.includes(kind)) {
      const recent = await col.findOne(
        {
          investor_id: investor.id,
          kind: { $in: CHATTY },
          created_at: { $gt: new Date(Date.now() - 30 * 60_000) },
        },
        { projection: { _id: 1 } }
      );
      if (recent) return;
    }
    await col.insertOne({
      _id: randomUUID(),
      investor_id: investor.id,
      kind,
      message,
      payload,
      created_at: new Date(),
      processed_at: null,
    });
    if (!EMAILED.has(kind)) return;
    after(async () => {
      const page =
        kind === "signup" && investor.status === "pending"
          ? `${SITE_URL}/admin/validation`
          : `${SITE_URL}/admin/investors/${investor.id}`;
      const { failed } = await sendBatch([
        {
          to: RECIPIENT,
          subject: message.slice(0, 200),
          html: `<p>${escapeHtml(message)}</p><p>${escapeHtml(investor.email)}</p><p><a href="${page}">Ouvrir dans l'admin</a></p>`,
        },
      ]);
      if (failed) console.error(`alerte ${kind} : email en échec`);
    });
  } catch (e) {
    console.error("notification :", e instanceof Error ? e.message : e);
  }
}

export async function longSessionAlreadyNotified(sessionId: string): Promise<boolean> {
  const col = await collection<NotificationDoc>("notifications");
  return Boolean(
    await col.findOne(
      { kind: "long_session", "payload.session_id": sessionId },
      { projection: { _id: 1 } }
    )
  );
}
