import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionInvestor } from "@/lib/auth/session";
import { hasDb } from "@/lib/db/client";
import { getSetting, setSetting } from "@/lib/db/settings";
import { sign, verifySignature } from "@/lib/secret";

export const ADMIN_COOKIE = "minah_admin";

// La whitelist a deux étages :
//   - ADMIN_EMAILS (variable d'environnement) : socle indéracinable. On ne peut
//     pas le retirer depuis l'interface, ce qui garantit qu'on ne peut jamais
//     se verrouiller dehors, ni par erreur ni par malveillance.
//   - app_settings.admin_emails : les accès ajoutés depuis /admin/acces.
// L'autorisation est l'union des deux.
const ADMIN_SETTING_KEY = "admin_emails";

export type AdminEntry = { email: string; source: "env" | "db" };

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isEmailShaped(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function envAdmins(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map(normalizeEmail)
    .filter(Boolean);
}

async function dbAdmins(): Promise<string[]> {
  if (!hasDb()) return [];
  try {
    const list = ((await getSetting(ADMIN_SETTING_KEY)) as { emails?: unknown } | null)?.emails;
    if (!Array.isArray(list)) return [];
    return list
      .filter((e): e is string => typeof e === "string")
      .map(normalizeEmail)
      .filter(Boolean);
  } catch {
    // Une base injoignable ne doit pas priver d'accès les admins de l'env.
    return [];
  }
}

// Whitelist complète, dédoublonnée, triée, l'env d'abord.
export async function listAdmins(): Promise<AdminEntry[]> {
  const env = envAdmins();
  const extra = (await dbAdmins()).filter((e) => !env.includes(e));
  return [
    ...env.sort().map((email) => ({ email, source: "env" as const })),
    ...extra.sort().map((email) => ({ email, source: "db" as const })),
  ];
}

export async function isAdminEmail(
  email: string | undefined | null
): Promise<boolean> {
  if (!email) return false;
  const target = normalizeEmail(email);
  if (envAdmins().includes(target)) return true;
  return (await dbAdmins()).includes(target);
}

export async function addAdmin(email: string): Promise<void> {
  const target = normalizeEmail(email);
  const current = await dbAdmins();
  if (current.includes(target) || envAdmins().includes(target)) return;
  await saveDbAdmins([...current, target]);
}

// Les emails de l'environnement ne sont pas retirables : ils ne vivent pas ici.
export async function removeAdmin(email: string): Promise<void> {
  const target = normalizeEmail(email);
  await saveDbAdmins((await dbAdmins()).filter((e) => e !== target));
}

async function saveDbAdmins(emails: string[]): Promise<void> {
  await setSetting(ADMIN_SETTING_KEY, { emails });
}

export function signAdminToken(email: string): string {
  const payload = Buffer.from(normalizeEmail(email)).toString("base64url");
  return `${payload}.${sign("admin", payload)}`;
}

// Vérifie uniquement la signature, l'appartenance à la whitelist est
// contrôlée séparément, pour qu'un retrait d'accès prenne effet aussitôt
// même si la personne a encore son cookie.
function readAdminToken(token: string | undefined): string | null {
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig || !verifySignature("admin", payload, sig)) return null;
  return Buffer.from(payload, "base64url").toString();
}

// Email admin de la requête courante : session investisseur (email whitelisté)
// ou cookie posé par /admin/login. Null sinon.
export async function getAdminEmail(): Promise<string | null> {
  const investor = await getSessionInvestor();
  if (investor && (await isAdminEmail(investor.email))) return investor.email;
  const cookieStore = await cookies();
  const email = readAdminToken(cookieStore.get(ADMIN_COOKIE)?.value);
  return email && (await isAdminEmail(email)) ? normalizeEmail(email) : null;
}

// Certains gestes sont réservés à Julien, quel que soit le nombre d'admins :
// ouvrir le niveau 2 à un investisseur, changer l'état d'une brique de la
// roadmap. Les autres admins voient, ils ne décident pas.
export const OWNER_EMAIL = "jgakpe@minah.io";

export async function isOwner(): Promise<boolean> {
  return (await getAdminEmail()) === OWNER_EMAIL;
}

// Garde des pages /admin : renvoie vers la connexion admin dédiée.
export async function requireAdmin(): Promise<string> {
  const email = await getAdminEmail();
  if (!email) redirect("/admin/login");
  return email;
}
