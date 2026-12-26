import { cache } from "react";
import { cookies } from "next/headers";
import { LOCALE_COOKIE, type Locale } from "@/lib/i18n";
import { getSessionInvestor } from "@/lib/auth/session";
import { collection, hasDb } from "@/lib/db/client";
import { getDemoSession } from "@/lib/demo";

// Langue de la page. Dans l'ordre :
//   1. le choix fait par la personne sur le site (cookie minah_locale, posé
//      par le sélecteur FR / EN) : il garde toujours la main ;
//   2. la langue par défaut de son adresse (table investor_locales, fixée par
//      l'équipe d'après les échanges mail). En démo, celle de
//      l'adresse dont on rejoue l'onboarding ;
//   3. le français.
// Mis en cache par requête : la page et le layout l'appellent tous deux.
export const getLocale = cache(async (): Promise<Locale> => {
  const chosen = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (chosen === "en" || chosen === "fr") return chosen;
  return (await defaultLocaleForVisitor()) ?? "fr";
});

async function defaultLocaleForVisitor(): Promise<Locale | null> {
  if (!hasDb()) return null;
  try {
    const demo = await getDemoSession();
    const email = demo ? demo.onboarding : (await getSessionInvestor())?.email;
    if (!email) return null;
    const row = await (
      await collection<{ _id: string; locale: Locale }>("investor_locales")
    ).findOne({ _id: email.trim().toLowerCase() });
    return row?.locale === "en" || row?.locale === "fr" ? row.locale : null;
  } catch {
    // Une langue introuvable ne doit jamais casser la page.
    return null;
  }
}
