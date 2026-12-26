import { randomUUID } from "crypto";
import type { EventType, Investor, InvestorStats } from "@/lib/types";
import { collection, iso } from "./client";
import { touchLastSeen } from "./investors";
import { investorLabel, longSessionAlreadyNotified, queueNotification } from "./notifications";

type EventDoc = {
  _id: string;
  investor_id: string | null;
  session_id: string | null;
  type: EventType;
  path: string | null;
  label: string | null;
  duration_ms: number | null;
  scroll_depth: number | null;
  ref: string | null;
  created_at: Date;
};

export type EventRow = Omit<EventDoc, "_id" | "created_at"> & { id: string; created_at: string };

const events = () => collection<EventDoc>("events");

const toEvent = ({ _id, created_at, ...rest }: EventDoc): EventRow => ({
  ...rest,
  id: _id,
  created_at: iso(created_at),
});

const WEEK_MS = 7 * 86_400_000;
const LONG_SESSION_MS = 300_000;

export type EventInput = Partial<Omit<EventDoc, "_id" | "investor_id" | "created_at">> & {
  type: EventType;
};

// Enregistre un événement et en tire les alertes et la dernière visite, ce que
// faisaient les déclencheurs de l'ancienne base. `investor` null : visite
// anonyme (lien personnalisé).
export async function recordEvent(investor: Investor | null, input: EventInput): Promise<void> {
  const doc: EventDoc = {
    _id: randomUUID(),
    investor_id: investor?.id ?? null,
    session_id: input.session_id ?? null,
    type: input.type,
    path: input.path ?? null,
    label: input.label ?? null,
    duration_ms: input.duration_ms ?? null,
    scroll_depth: input.scroll_depth ?? null,
    ref: input.ref ?? null,
    created_at: new Date(),
  };
  const col = await events();
  await col.insertOne(doc);
  if (!investor) return;

  const who = investorLabel(investor);
  if (doc.type === "login") {
    const logins = await col.countDocuments({ investor_id: investor.id, type: "login" }, { limit: 2 });
    if (logins === 1) await queueNotification(investor, "first_login", `👋 Premier login : ${who}`);
  }
  if ((doc.type === "login" || doc.type === "page_view") && investor.last_seen_at) {
    const away = Date.now() - Date.parse(investor.last_seen_at);
    if (away > WEEK_MS) {
      await queueNotification(
        investor,
        "return_visit",
        `↩️ ${who} de retour après ${Math.floor(away / 86_400_000)} jours`
      );
    }
  }
  if (doc.type === "docsend_click") {
    await queueNotification(
      investor,
      "docsend_click",
      `📄 ${who} a ouvert « ${doc.label ?? "document"} »`,
      { label: doc.label, path: doc.path }
    );
  }
  if (doc.type === "page_leave" && doc.session_id) {
    const [sum] = await col
      .aggregate<{ total: number }>([
        { $match: { investor_id: investor.id, session_id: doc.session_id, type: "page_leave" } },
        { $group: { _id: null, total: { $sum: "$duration_ms" } } },
      ])
      .toArray();
    const total = sum?.total ?? 0;
    if (total >= LONG_SESSION_MS && !(await longSessionAlreadyNotified(doc.session_id))) {
      await queueNotification(
        investor,
        "long_session",
        `⏱ ${who} : ${Math.round(total / 60_000)} min sur l'espace investisseurs`,
        { session_id: doc.session_id, duration_ms: total }
      );
    }
  }
  await touchLastSeen(investor.id, doc.created_at);
}

/** Synthèse par investisseur : sessions, temps passé, clics, pages vues. */
export async function listStats(investorId?: string): Promise<InvestorStats[]> {
  const count = (type: EventType) => ({ $sum: { $cond: [{ $eq: ["$type", type] }, 1, 0] } });
  const rows = await (await events())
    .aggregate<Omit<InvestorStats, "investor_id" | "sessions"> & { _id: string; ids: (string | null)[] }>([
      { $match: { investor_id: investorId ? String(investorId) : { $ne: null } } },
      {
        $group: {
          _id: "$investor_id",
          ids: { $addToSet: "$session_id" },
          total_duration_ms: {
            $sum: { $cond: [{ $eq: ["$type", "page_leave"] }, "$duration_ms", 0] },
          },
          docsend_clicks: count("docsend_click"),
          page_views: count("page_view"),
        },
      },
    ])
    .toArray();
  return rows.map(({ _id, ids, ...r }) => ({
    investor_id: _id,
    sessions: ids.filter((s) => s !== null).length,
    ...r,
  }));
}

/** Les événements d'une personne, du plus récent au plus ancien. */
export async function listEvents(
  investorId: string,
  { type, limit = 0 }: { type?: EventType; limit?: number } = {}
): Promise<EventRow[]> {
  const rows = await (await events())
    .find({ investor_id: String(investorId), ...(type ? { type } : {}) })
    .sort({ created_at: -1, _id: -1 })
    .limit(limit)
    .toArray();
  return rows.map(toEvent);
}

/** Les temps de lecture de tous les investisseurs depuis une date. */
export async function listLeavesSince(since: Date): Promise<EventRow[]> {
  const rows = await (await events())
    .find({ type: "page_leave", investor_id: { $ne: null }, created_at: { $gte: since } })
    .toArray();
  return rows.map(toEvent);
}

export async function hasOpenedDocument(investorId: string): Promise<boolean> {
  const found = await (await events()).findOne(
    {
      investor_id: String(investorId),
      $or: [{ type: "docsend_click" }, { path: /^\/investors\/docs\// }],
    },
    { projection: { _id: 1 } }
  );
  return found !== null;
}
