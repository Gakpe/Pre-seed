import type { DocumentRow, Investor } from "@/lib/types";
import { collection } from "./client";

// Fiches de la data room, et la règle qui dit qui les lit. Cette règle était
// une politique d'accès Postgres (RLS), appliquée par la base ; MongoDB n'a pas
// d'équivalent. Toute lecture faite pour un investisseur passe donc par
// documentsFor() ou documentFor(). allDocuments() et documentBySlug() rendent
// tout, sans filtre : admin, démo, ou contrôle fait par l'appelant.

type DocumentDoc = Omit<DocumentRow, "slug"> & { _id: string };

const documents = () => collection<DocumentDoc>("documents");
const toRow = ({ _id, ...d }: DocumentDoc): DocumentRow => ({ slug: _id, ...d });

export async function allDocuments(): Promise<DocumentRow[]> {
  return (await (await documents()).find().sort({ sort_order: 1, _id: 1 }).toArray()).map(toRow);
}

export async function documentBySlug(slug: string): Promise<DocumentRow | null> {
  const d = await (await documents()).findOne({ _id: String(slug) });
  return d ? toRow(d) : null;
}

/**
 * Un compte validé lit le niveau 1, le niveau 2 si on le lui a ouvert, et les
 * fiches ouvertes par son onboarding. Un compte en attente ne lit que les
 * fiches de niveau 1 marquées pour lui ; un compte bloqué, rien.
 */
export function canRead(
  doc: Pick<DocumentRow, "slug" | "access_level" | "visible_to_pending">,
  investor: Pick<Investor, "status" | "level2_access">,
  unlockedSlugs: string[] = []
): boolean {
  if (investor.status === "approved") {
    return doc.access_level === 1 || investor.level2_access || unlockedSlugs.includes(doc.slug);
  }
  return investor.status === "pending" && doc.visible_to_pending && doc.access_level === 1;
}

export async function documentsFor(investor: Investor, unlockedSlugs: string[]): Promise<DocumentRow[]> {
  return (await allDocuments()).filter((d) => canRead(d, investor, unlockedSlugs));
}

export async function documentFor(
  investor: Investor,
  slug: string,
  unlockedSlugs: string[]
): Promise<DocumentRow | null> {
  const doc = await documentBySlug(slug);
  return doc && canRead(doc, investor, unlockedSlugs) ? doc : null;
}
