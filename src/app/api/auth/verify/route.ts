import { normalizeEmail } from "@/lib/admin";
import { checkCode } from "@/lib/auth/codes";
import { openSession } from "@/lib/auth/session";
import { recordEvent } from "@/lib/db/events";
import { createInvestor, getInvestorByEmail } from "@/lib/db/investors";
import { readJson } from "@/lib/read-json";

// Vérifie le code, crée le compte à la première entrée, ouvre la session.
export async function POST(request: Request) {
  const body = await readJson(request);
  if (typeof body?.email !== "string" || typeof body.code !== "string") {
    return new Response(null, { status: 400 });
  }
  const email = normalizeEmail(body.email);
  const checked = await checkCode(request, "investor", email, body.code.trim());
  if (!checked) return new Response(null, { status: 401 });

  const investor =
    (await getInvestorByEmail(email)) ??
    (await createInvestor({
      email,
      full_name: checked.profile?.full_name ?? null,
      entity: checked.profile?.entity ?? null,
      ref: checked.profile?.ref ?? null,
    }));
  await openSession(investor.id);
  try {
    await recordEvent(investor, {
      type: "login",
      path: "/investors",
      session_id: typeof body.session_id === "string" ? body.session_id.slice(0, 64) : null,
    });
  } catch (e) {
    // L'entrée ne doit jamais échouer à cause du suivi.
    console.error("login :", e instanceof Error ? e.message : e);
  }
  return new Response(null, { status: 204 });
}
