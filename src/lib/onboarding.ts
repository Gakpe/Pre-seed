import { collection, hasDb, iso } from "@/lib/db/client";
import { hasOpenedDocument } from "@/lib/db/events";
import { normalizeEmail } from "@/lib/admin";
import { docFields, type Locale } from "@/lib/i18n";
import { OWN_PAGE_SLUGS } from "@/lib/own-pages";
import type { DocumentRow } from "@/lib/types";

// Onboarding des investisseurs : l'accueil de la data room, en tête de
// /investors/home.
//
// Par défaut, la même visite guidée pour tous : un mot d'accueil, « Pourquoi
// Minah ? », puis le rendez-vous. Une ligne de la table `onboardings` le remplace
// pour une personne précise : un message à son intention, ses fiches mises en
// avant, et des fiches ouvertes au-dessus de son niveau. L'ouverture est
// appliquée par canRead (db/documents.ts) ; ce module lit et écrit la table.

export type Onboarding = {
  email: string;
  message_fr: string | null;
  message_en: string | null;
  focus_slugs: string[];
  unlocked_slugs: string[];
  note: string | null;
  created_at: string;
  updated_at: string;
};

export type OnboardingInput = {
  email: string;
  message_fr: string | null;
  message_en: string | null;
  focus_slugs: string[];
  unlocked_slugs: string[];
  note: string | null;
};

// L'accueil par défaut met en lumière « Pourquoi Minah ? » (voir welcome.tsx).
export const DEFAULT_FOCUS = ["pourquoi-minah"];

type OnboardingDoc = Omit<Onboarding, "email" | "created_at" | "updated_at"> & {
  /** L'adresse, en minuscules. */
  _id: string;
  created_at: Date;
  updated_at: Date;
};

const onboardings = () => collection<OnboardingDoc>("onboardings");
const toOnboarding = ({ _id, created_at, updated_at, ...o }: OnboardingDoc): Onboarding => ({
  email: _id,
  ...o,
  created_at: iso(created_at),
  updated_at: iso(updated_at),
});

export async function getOnboarding(email: string): Promise<Onboarding | null> {
  if (!hasDb()) return null;
  const doc = await (await onboardings()).findOne({ _id: normalizeEmail(email) });
  return doc ? toOnboarding(doc) : null;
}

// Vrai si la personne a déjà parcouru la data room : une fiche ouverte ou un
// DocSend cliqué. La visite guidée par défaut ne se lance qu'à la première
// vraie connexion, quand ce n'est pas le cas. Les vues de /investors/home ne
// comptent pas : un compte en attente de validation y voit l'écran d'attente.
// Dans le doute (erreur de lecture), on considère la data room parcourue :
// mieux vaut une visite manquée qu'imposée à un habitué.
export async function hasExploredDataRoom(investorId: string): Promise<boolean> {
  try {
    return await hasOpenedDocument(investorId);
  } catch {
    return true;
  }
}

export async function listOnboardings(): Promise<Onboarding[]> {
  return (await (await onboardings()).find().sort({ updated_at: -1 }).toArray()).map(toOnboarding);
}

export async function saveOnboarding({ email, ...input }: OnboardingInput): Promise<void> {
  const now = new Date();
  await (await onboardings()).updateOne(
    { _id: normalizeEmail(email) },
    { $set: { ...input, updated_at: now }, $setOnInsert: { created_at: now } },
    { upsert: true }
  );
}

export async function deleteOnboarding(email: string): Promise<void> {
  await (await onboardings()).deleteOne({ _id: normalizeEmail(email) });
}

// Message à afficher : l'anglais retombe sur le français.
export function onboardingMessage(o: Onboarding | null, locale: Locale): string | null {
  if (!o) return null;
  const text = locale === "en" ? o.message_en || o.message_fr : o.message_fr;
  return text?.trim() || null;
}

export type WelcomeStep = {
  slug: string;
  title: string;
  /** Catégorie (française, identifiant stable) : la visite regroupe les fiches
   *  mises en avant consécutives d'une même catégorie sur une seule étape. */
  category: string;
  /** Lien DocSend (nouvel onglet, tracé) ou page interne. */
  href: string;
  external: boolean;
  /** Fiche ouverte à cette personne au-dessus de son niveau. */
  openedForYou: boolean;
};

// Les étapes de l'accueil, à partir des fiches que la personne voit déjà (la
// règle d'accès a filtré `docs`) : une fiche mise en avant mais invisible pour elle est
// simplement omise, l'accueil ne promet rien qu'il n'ouvre pas.
export function welcomeSteps(
  docs: DocumentRow[],
  onboarding: Onboarding | null,
  level2Unlocked: boolean,
  locale: Locale
): WelcomeStep[] {
  const slugs = onboarding?.focus_slugs.length ? onboarding.focus_slugs : DEFAULT_FOCUS;
  const unlocked = new Set(onboarding?.unlocked_slugs ?? []);
  return slugs.flatMap((slug) => {
    const doc = docs.find((d) => d.slug === slug);
    if (!doc) return [];
    const fields = docFields(doc, locale);
    const docsend = OWN_PAGE_SLUGS.has(doc.slug) ? null : fields.docsendUrl;
    return [
      {
        slug,
        title: fields.title,
        category: doc.category,
        href: docsend ?? `/investors/docs/${slug}`,
        external: Boolean(docsend),
        openedForYou: doc.access_level > 1 && !level2Unlocked && unlocked.has(slug),
      },
    ];
  });
}
