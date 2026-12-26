import { isEmailShaped, normalizeEmail } from "@/lib/admin";
import { iso } from "@/lib/db/client";
import { approvePendingByEmail, listInvestors } from "@/lib/db/investors";
import {
  preapproved,
  preapprovedRemoved,
  type PreapprovedSource,
} from "@/lib/db/preapproved";
import type { InvestorStatus } from "@/lib/types";

// Emails pré-approuvés : une inscription avec l'un d'eux est approuvée à la
// création, sans passer par la file de validation. La décision est prise par
// createInvestor (db/investors.ts), ce module tient la liste.

export type { PreapprovedSource };

export type Preapproved = {
  email: string;
  source: PreapprovedSource;
  note: string | null;
  created_at: string;
  /** Statut du compte portail s'il existe déjà pour cet email. */
  investor_status: InvestorStatus | null;
};

// Une saisie libre : un email par ligne, ou séparés par virgules, points-virgules,
// espaces. On garde ce qui a la forme d'un email, en minuscules, sans doublon.
export function parseEmails(input: string): { emails: string[]; rejected: string[] } {
  const seen = new Set<string>();
  const emails: string[] = [];
  const rejected: string[] = [];
  for (const raw of input.split(/[\s,;]+/)) {
    const token = raw.trim().replace(/^<|>$/g, "");
    if (!token) continue;
    const email = normalizeEmail(token);
    if (!isEmailShaped(email)) {
      rejected.push(token);
      continue;
    }
    if (!seen.has(email)) {
      seen.add(email);
      emails.push(email);
    }
  }
  return { emails, rejected };
}

export async function listPreapproved(): Promise<Preapproved[]> {
  const [rows, investors] = await Promise.all([
    (await preapproved()).find().sort({ created_at: -1 }).toArray(),
    listInvestors(),
  ]);
  const statusByEmail = new Map(investors.map((i) => [i.email, i.status]));
  return rows.map((r) => ({
    email: r._id,
    source: r.source,
    note: r.note,
    created_at: iso(r.created_at),
    investor_status: statusByEmail.get(r._id) ?? null,
  }));
}

export type PreapprovedResult = {
  added: string[];
  already: string[];
  /** Retirées à la main : la synchronisation ne les remet pas. */
  skipped: string[];
  /** Comptes qui attendaient, et que l'ajout vient d'ouvrir. */
  opened: string[];
};

// Une adresse déjà présente garde sa ligne. Les comptes en attente à l'une de
// ces adresses sont validés dans la foulée.
export async function addPreapproved(
  emails: string[],
  note: string | null,
  source: PreapprovedSource = "admin"
): Promise<PreapprovedResult> {
  if (emails.length === 0) return { added: [], already: [], skipped: [], opened: [] };
  const removed = await preapprovedRemoved();
  let skipped: string[] = [];
  if (source === "minah_os") {
    skipped = (await removed.find({ _id: { $in: emails } }).toArray()).map((r) => r._id);
  } else {
    await removed.deleteMany({ _id: { $in: emails } });
  }
  const kept = emails.filter((e) => !skipped.includes(e));
  if (kept.length === 0) return { added: [], already: [], skipped, opened: [] };
  const created_at = new Date();
  const { upsertedIds } = await (await preapproved()).bulkWrite(
    kept.map((email) => ({
      updateOne: {
        filter: { _id: email },
        update: { $setOnInsert: { source, note, created_at, level2_access: false } },
        upsert: true,
      },
    }))
  );
  const added = new Set(Object.values(upsertedIds) as string[]);
  return {
    added: kept.filter((e) => added.has(e)),
    already: kept.filter((e) => !added.has(e)),
    skipped,
    opened: await approvePendingByEmail(kept),
  };
}

export async function listRemoved(): Promise<string[]> {
  return (await (await preapprovedRemoved()).find().sort({ _id: 1 }).toArray()).map((r) => r._id);
}

/** Vrai si l'adresse était dans la liste. Ne ferme aucun compte déjà validé. */
export async function removePreapproved(
  email: string,
  by: "admin" | "yao" = "admin"
): Promise<boolean> {
  const _id = normalizeEmail(email);
  const { deletedCount } = await (await preapproved()).deleteOne({ _id });
  // Garde la trace du retrait : un ajout en lot ne doit pas la ramener.
  await (await preapprovedRemoved()).updateOne(
    { _id },
    { $set: { removed_by: by, removed_at: new Date() } },
    { upsert: true }
  );
  return deletedCount === 1;
}
