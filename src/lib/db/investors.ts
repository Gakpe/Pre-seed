import { randomUUID } from "crypto";
import type { Investor, InvestorStatus } from "@/lib/types";
import { collection, iso, isDuplicate, isoOrNull } from "./client";
import { investorLabel, queueNotification } from "./notifications";
import { findPreapproved } from "./preapproved";

export type InvestorDoc = {
  _id: string;
  /** En minuscules, unique (index). */
  email: string;
  full_name: string | null;
  entity: string | null;
  status: InvestorStatus;
  tags: string[];
  ref: string | null;
  created_at: Date;
  last_seen_at: Date | null;
  interest_expressed_at: Date | null;
  interest_tranche: string | null;
  level2_access: boolean;
};

const investors = () => collection<InvestorDoc>("investors");
// Les identifiants arrivent d'adresses et d'actions serveur : un objet glissé à
// la place d'un texte deviendrait un opérateur de requête.
const byId = (id: string) => ({ _id: String(id) });

export function toInvestor(d: InvestorDoc): Investor {
  return {
    id: d._id,
    email: d.email,
    full_name: d.full_name,
    entity: d.entity,
    email_domain: d.email.split("@")[1] ?? null,
    status: d.status,
    tags: d.tags,
    ref: d.ref,
    created_at: iso(d.created_at),
    last_seen_at: isoOrNull(d.last_seen_at),
    interest_expressed_at: isoOrNull(d.interest_expressed_at),
    interest_tranche: d.interest_tranche,
    level2_access: d.level2_access,
  };
}

export async function getInvestor(id: string): Promise<Investor | null> {
  const d = await (await investors()).findOne(byId(id));
  return d ? toInvestor(d) : null;
}

export async function getInvestorByEmail(email: string): Promise<Investor | null> {
  const d = await (await investors()).findOne({ email: String(email) });
  return d ? toInvestor(d) : null;
}

/** Du plus récemment actif au plus ancien, les jamais venus en dernier. */
export async function listInvestors(): Promise<Investor[]> {
  const rows = await (await investors()).find().sort({ last_seen_at: -1 }).toArray();
  return rows.map(toInvestor);
}

export async function listPendingInvestors(): Promise<Investor[]> {
  const rows = await (await investors()).find({ status: "pending" }).sort({ created_at: 1 }).toArray();
  return rows.map(toInvestor);
}

export async function countPendingInvestors(): Promise<number> {
  return (await investors()).countDocuments({ status: "pending" });
}

// Première entrée d'une adresse confirmée par son code. Une adresse
// pré-approuvée entre validée (et au niveau 2 si c'était prévu) ; les autres
// attendent la décision de l'équipe.
export async function createInvestor(input: {
  email: string;
  full_name: string | null;
  entity: string | null;
  ref: string | null;
}): Promise<Investor> {
  const pre = await findPreapproved(input.email);
  const doc: InvestorDoc = {
    _id: randomUUID(),
    email: input.email,
    full_name: input.full_name,
    entity: input.entity,
    status: pre ? "approved" : "pending",
    tags: [],
    ref: input.ref,
    created_at: new Date(),
    last_seen_at: null,
    interest_expressed_at: null,
    interest_tranche: null,
    level2_access: pre?.level2_access ?? false,
  };
  try {
    await (await investors()).insertOne(doc);
  } catch (e) {
    // Deux onglets validés en même temps : le premier a créé le compte.
    const existing = isDuplicate(e) ? await getInvestorByEmail(input.email) : null;
    if (existing) return existing;
    throw e;
  }
  const investor = toInvestor(doc);
  await queueNotification(
    investor,
    "signup",
    (pre
      ? "📥 Nouvelle inscription, pré-approuvée, accès ouvert : "
      : "📥 Nouvelle inscription à valider : ") +
      `${investorLabel(investor)}, @${investor.email_domain ?? "?"}` +
      (investor.ref ? ` · ref ${investor.ref}` : ""),
    { email: investor.email, entity: investor.entity, ref: investor.ref, status: investor.status }
  );
  return investor;
}

export async function setStatus(id: string, status: InvestorStatus): Promise<void> {
  await (await investors()).updateOne(byId(id), { $set: { status } });
}

/** Valide un compte en attente. Null s'il ne l'était pas : pas d'email à envoyer. */
export async function approvePending(id: string): Promise<Investor | null> {
  const d = await (await investors()).findOneAndUpdate(
    { ...byId(id), status: "pending" },
    { $set: { status: "approved" } },
    { returnDocument: "after" }
  );
  return d ? toInvestor(d) : null;
}

/** Valide les comptes en attente à ces adresses, et rend celles qui l'étaient. */
export async function approvePendingByEmail(emails: string[]): Promise<string[]> {
  const col = await investors();
  const filter = { email: { $in: emails }, status: "pending" as const };
  const pending = await col.find(filter, { projection: { email: 1 } }).toArray();
  if (pending.length) await col.updateMany(filter, { $set: { status: "approved" } });
  return pending.map((i) => i.email);
}

export async function setLevel2(id: string, granted: boolean): Promise<void> {
  await (await investors()).updateOne(byId(id), { $set: { level2_access: granted === true } });
}

export async function expressInterest(investor: Investor, tranche: string): Promise<void> {
  await (await investors()).updateOne(byId(investor.id), {
    $set: { interest_expressed_at: new Date(), interest_tranche: tranche },
  });
  // Seul le premier intérêt alerte : un changement de tranche se lit dans l'admin.
  if (!investor.interest_expressed_at) {
    await queueNotification(
      investor,
      "interest",
      `🎯 ${investorLabel(investor)} manifeste un intérêt : ${tranche}`,
      { tranche }
    );
  }
}

export async function touchLastSeen(id: string, at: Date): Promise<void> {
  await (await investors()).updateOne(byId(id), { $max: { last_seen_at: at } });
}
