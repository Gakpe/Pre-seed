import { randomUUID } from "crypto";
import type { Investor, KupandaInterest } from "@/lib/types";
import { collection, iso, isoOrNull } from "./client";
import { investorLabel, queueNotification } from "./notifications";

// Ce que les investisseurs adressent à l'équipe : questions et intérêts Kupanda.

type QuestionDoc = {
  _id: string;
  investor_id: string;
  body: string;
  created_at: Date;
  answered_at: Date | null;
};
type KupandaInterestDoc = Omit<KupandaInterest, "id" | "created_at"> & { _id: string; created_at: Date };

const kupandaInterests = () => collection<KupandaInterestDoc>("kupanda_interests");

export async function addQuestions(investor: Investor, bodies: string[]): Promise<void> {
  const created_at = new Date();
  const docs = bodies.map((body) => ({
    _id: randomUUID(),
    investor_id: investor.id,
    body,
    created_at,
    answered_at: null,
  }));
  await (await collection<QuestionDoc>("questions")).insertMany(docs);
  for (const q of docs) {
    await queueNotification(
      investor,
      "question",
      `📩 ${investorLabel(investor)} pose une question : « ${q.body.slice(0, 300)} »`,
      { question_id: q._id }
    );
  }
}

/** De la plus récente à la plus ancienne ; d'une seule personne si `investorId` est donné. */
export async function listQuestions(investorId?: string) {
  const rows = await (await collection<QuestionDoc>("questions"))
    .find(investorId === undefined ? {} : { investor_id: String(investorId) })
    .sort({ created_at: -1 })
    .toArray();
  return rows.map(({ _id, created_at, answered_at, ...q }) => ({
    id: _id,
    ...q,
    created_at: iso(created_at),
    answered_at: isoOrNull(answered_at),
  }));
}

export async function addKupandaInterest(investor: Investor, tranche: string): Promise<void> {
  const _id = randomUUID();
  await (await kupandaInterests()).insertOne({
    _id,
    investor_id: investor.id,
    tranche,
    created_at: new Date(),
  });
  await queueNotification(
    investor,
    "kupanda_interest",
    `💶 ${investorLabel(investor)} est intéressé par Kupanda : ${tranche}`,
    { tranche, kupanda_interest_id: _id }
  );
}

/** Du plus récent au plus ancien ; d'une seule personne si `investorId` est donné. */
export async function listKupandaInterests(investorId?: string): Promise<KupandaInterest[]> {
  const rows = await (await kupandaInterests())
    .find(investorId === undefined ? {} : { investor_id: String(investorId) })
    .sort({ created_at: -1 })
    .toArray();
  return rows.map(({ _id, created_at, ...k }) => ({ id: _id, ...k, created_at: iso(created_at) }));
}
