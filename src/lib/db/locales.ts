import type { Locale } from "@/lib/i18n";
import { collection, iso } from "./client";

// Langue par défaut du portail pour une adresse, fixée par l'équipe ou par Yao
// d'après les échanges mail. Le choix fait sur le site garde la main.
type LocaleDoc = {
  /** L'adresse, en minuscules. */
  _id: string;
  locale: Locale;
  source: "admin" | "yao";
  note: string | null;
  updated_at: Date;
};

const locales = () => collection<LocaleDoc>("investor_locales");

export async function getDefaultLocale(email: string): Promise<Locale | null> {
  const row = await (await locales()).findOne({ _id: email });
  return row?.locale ?? null;
}

export async function listLocales() {
  const rows = await (await locales()).find().sort({ updated_at: -1 }).toArray();
  return rows.map(({ _id, updated_at, ...r }) => ({ email: _id, ...r, updated_at: iso(updated_at) }));
}

export async function setLocales(
  emails: string[],
  locale: Locale,
  source: LocaleDoc["source"],
  note: string | null
): Promise<void> {
  if (emails.length === 0) return;
  const updated_at = new Date();
  await (await locales()).bulkWrite(
    emails.map((email) => ({
      updateOne: {
        filter: { _id: email },
        update: { $set: { locale, source, note, updated_at } },
        upsert: true,
      },
    }))
  );
}
