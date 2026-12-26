import { randomInt } from "crypto";
import { collection } from "@/lib/db/client";
import { sendBatch } from "@/lib/email";
import { t, type Locale } from "@/lib/i18n";
import { CODE_LENGTH } from "@/lib/auth/code-length";
import { sign, verifySignature } from "@/lib/secret";
import { allow, clientIp } from "./limits";

// Codes d'accès à usage unique, envoyés par Resend. Le code n'est gardé que
// signé ; un nouveau code remplace le précédent.

export type CodePurpose = "investor" | "admin";
export type Profile = { full_name: string | null; entity: string | null; ref: string | null };

type CodeDoc = {
  /** `usage:adresse`, une seule demande en cours à la fois. */
  _id: string;
  hash: string;
  attempts: number;
  profile: Profile | null;
  expires_at: Date;
};

const HOUR = 3_600_000;
const TTL_MINUTES = 30;
const MAX_ATTEMPTS = 5;

const codes = () => collection<CodeDoc>("login_codes");

function codeMail(code: string, locale: Locale) {
  return {
    subject: t(locale, "auth.mail.subject"),
    html:
      `<h2>${t(locale, "auth.mail.title")}</h2>` +
      `<p>${t(locale, "auth.mail.intro")}</p>` +
      `<p style="font-size:30px;font-weight:600;letter-spacing:8px;margin:20px 0">${code}</p>` +
      `<p>${t(locale, "auth.mail.validity", { n: TTL_MINUTES })}</p>` +
      `<p style="color:#888;font-size:12px">${t(locale, "auth.mail.ignore")}</p>`,
  };
}

export async function sendCode(
  request: Request,
  purpose: CodePurpose,
  email: string,
  locale: Locale,
  profile: Profile | null = null
): Promise<"sent" | "limited" | "failed"> {
  const id = `${purpose}:${email}`;
  if (!(await allow(`send-ip:${clientIp(request)}`, 30, HOUR))) return "limited";
  if (!(await allow(`send:${id}`, 6, HOUR))) return "limited";

  const code = String(randomInt(10 ** CODE_LENGTH)).padStart(CODE_LENGTH, "0");
  await (await codes()).replaceOne(
    { _id: id },
    {
      hash: sign("code", `${id}:${code}`),
      attempts: 0,
      profile,
      expires_at: new Date(Date.now() + TTL_MINUTES * 60_000),
    },
    { upsert: true }
  );
  // En local aucun email ne part (voir email.ts) : le code se lit ici.
  if (process.env.NODE_ENV === "development") console.log(`code d'accès ${id} : ${code}`);
  const { failed } = await sendBatch([{ to: email, ...codeMail(code, locale) }]);
  return failed ? "failed" : "sent";
}

/** Le profil saisi à la demande quand le code est bon, faux sinon. */
export async function checkCode(
  request: Request,
  purpose: CodePurpose,
  email: string,
  code: string
): Promise<{ profile: Profile | null } | false> {
  const id = `${purpose}:${email}`;
  if (!(await allow(`check-ip:${clientIp(request)}`, 60, HOUR))) return false;
  const col = await codes();
  // L'essai est compté avant la comparaison : des essais lancés en parallèle ne
  // passent pas la limite.
  const doc = await col.findOneAndUpdate(
    { _id: id, expires_at: { $gt: new Date() }, attempts: { $lt: MAX_ATTEMPTS } },
    { $inc: { attempts: 1 } }
  );
  if (!doc || !verifySignature("code", `${id}:${code}`, doc.hash)) return false;
  // Usage unique : seul celui qui efface le code l'a consommé.
  const { deletedCount } = await col.deleteOne({ _id: id, hash: doc.hash });
  return deletedCount === 1 ? { profile: doc.profile } : false;
}
