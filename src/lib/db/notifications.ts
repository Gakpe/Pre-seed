import { randomUUID } from "crypto";
import type { Investor } from "@/lib/types";
import { collection, iso } from "./client";

// File des alertes de l'équipe. Le worker de Yao la relève par /api/yao et les
// poste sur Telegram et Slack (docs/yao.md). Les questions partent en plus par
// email aux fondateurs, voir question-mail.ts.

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
export function investorLabel(i: Pick<Investor, "full_name" | "email" | "entity">): string {
  return (i.full_name ?? i.email) + (i.entity ? ` (${i.entity})` : "");
}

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

/** Les alertes que Yao n'a pas encore postées, de la plus ancienne à la plus récente. */
export async function listUnprocessed(limit: number) {
  const rows = await (await collection<NotificationDoc>("notifications"))
    .find({ processed_at: null })
    .sort({ created_at: 1 })
    .limit(limit)
    .toArray();
  return rows.map(({ _id, created_at, kind, message, payload, investor_id }) => ({
    id: _id,
    kind,
    message,
    payload,
    investor_id,
    created_at: iso(created_at),
  }));
}

export async function markProcessed(id: string): Promise<boolean> {
  const { matchedCount } = await (
    await collection<NotificationDoc>("notifications")
  ).updateOne({ _id: id }, { $set: { processed_at: new Date() } });
  return matchedCount === 1;
}
