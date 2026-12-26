import { NextResponse } from "next/server";
import { ADMIN_COOKIE, isAdminEmail, normalizeEmail, signAdminToken } from "@/lib/admin";
import { checkCode, sendCode } from "@/lib/auth/codes";
import { allow, clientIp } from "@/lib/auth/limits";
import { readJson } from "@/lib/read-json";

// Connexion admin : une adresse de la whitelist (env + /admin/acces) et, selon
// l'environnement :
//   ADMIN_PASSWORD posé     le mot de passe partagé de l'équipe, {email, password}
//   ADMIN_PASSWORD absent   un code reçu par email, {email} puis {email, code}
// Le mot de passe ne distingue pas les admins entre eux : qui le connaît entre
// sous n'importe laquelle de ces adresses. Sa valeur ne s'écrit pas ici.
export async function POST(request: Request) {
  const body = await readJson(request);
  if (typeof body?.email !== "string") return new Response(null, { status: 400 });
  const email = normalizeEmail(body.email);
  const password = process.env.ADMIN_PASSWORD;
  if (password && !(await allow(`admin-ip:${clientIp(request)}`, 20, 3_600_000))) {
    return new Response(null, { status: 429 });
  }
  if (!(await isAdminEmail(email))) return new Response(null, { status: 401 });

  if (password) {
    if (body.password !== password) return new Response(null, { status: 401 });
  } else if (typeof body.code !== "string") {
    const result = await sendCode(request, "admin", email, "fr");
    return new Response(null, { status: { sent: 204, limited: 429, failed: 502 }[result] });
  } else if (!(await checkCode(request, "admin", email, body.code.trim()))) {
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
