import { isEmailShaped, normalizeEmail } from "@/lib/admin";
import { sendCode, type Profile } from "@/lib/auth/codes";
import { getInvestorByEmail } from "@/lib/db/investors";
import { readJson } from "@/lib/read-json";

const text = (v: unknown) =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, 200) : null;

// Demande d'un code d'accès. `mode: "new"` porte le profil saisi, gardé avec le
// code : le compte n'est créé qu'une fois l'adresse confirmée.
export async function POST(request: Request) {
  const body = await readJson(request);
  const email = normalizeEmail(typeof body?.email === "string" ? body.email : "");
  if (!body || !isEmailShaped(email) || email.length > 254) {
    return new Response(null, { status: 400 });
  }

  let profile: Profile | null = null;
  if (body.mode === "new") {
    profile = { full_name: text(body.full_name), entity: text(body.entity), ref: text(body.ref) };
  } else if (!(await getInvestorByEmail(email))) {
    return new Response(null, { status: 404 });
  }

  const locale = body.locale === "en" ? "en" : "fr";
  const result = await sendCode(request, "investor", email, locale, profile);
  return new Response(null, { status: { sent: 204, limited: 429, failed: 502 }[result] });
}
