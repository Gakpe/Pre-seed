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

// Une adresse déjà présente garde sa ligne. Les comptes en attente à l'une de
// ces adresses sont validés dans la foulée.
export async function addPreapproved(
  emails: string[],
  note: string | null,
  source: PreapprovedSource = "admin"
): Promise<void> {
  if (emails.length === 0) return;
  const created_at = new Date();
  await (await preapproved()).bulkWrite(
    emails.map((email) => ({
      updateOne: {
        filter: { _id: email },
        update: { $setOnInsert: { source, note, created_at, level2_access: false } },
        upsert: true,
      },
    }))
  );
  await (await preapprovedRemoved()).deleteMany({ _id: { $in: emails } });
  await approvePendingByEmail(emails);
}

export async function removePreapproved(email: string): Promise<void> {
  const _id = normalizeEmail(email);
  await (await preapproved()).deleteOne({ _id });
  // Garde la trace du retrait : un ajout en lot ne doit pas la ramener.
  await (await preapprovedRemoved()).updateOne(
    { _id },
    { $set: { removed_by: "admin", removed_at: new Date() } },
    { upsert: true }
  );
}
