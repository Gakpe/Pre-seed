import { NextResponse } from "next/server";
import { ADMIN_COOKIE, isAdminEmail, normalizeEmail, signAdminToken } from "@/lib/admin";
import { checkCode, sendCode } from "@/lib/auth/codes";
import { readJson } from "@/lib/read-json";

// Connexion admin : une adresse de la whitelist (env + /admin/acces), confirmée
// par un code reçu par email. Il y avait ici un mot de passe partagé, dont la
// valeur était écrite dans ce dépôt public : il ne protégeait rien, et ne
// distinguait pas les admins entre eux.
//   {email}        envoie le code
//   {email, code}  ouvre la session
export async function POST(request: Request) {
  const body = await readJson(request);
  if (typeof body?.email !== "string") return new Response(null, { status: 400 });
  const email = normalizeEmail(body.email);
  if (!(await isAdminEmail(email))) return new Response(null, { status: 401 });

  if (typeof body.code !== "string") {
    const result = await sendCode(request, "admin", email, "fr");
    return new Response(null, { status: { sent: 204, limited: 429, failed: 502 }[result] });
  }
  if (!(await checkCode(request, "admin", email, body.code.trim()))) {
    return new Response(null, { status: 401 });
  }

  const res = new NextResponse(null, { status: 204 });
  res.cookies.set(ADMIN_COOKIE, signAdminToken(email), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 7,
    path: "/",
  });
  return res;
}
