import { getSessionInvestor } from "@/lib/auth/session";
import { getDemoSession } from "@/lib/demo";
import { dataRoomBlocked } from "@/lib/dataroom";
import { recordEvent } from "@/lib/db/events";
import { expressInterest } from "@/lib/db/investors";

export async function POST(request: Request) {
  // L'intérêt d'une démo vit dans le cookie de démo, pas en base.
  if (await getDemoSession()) return new Response(null, { status: 403 });
  // Data room fermée : plus rien ne remonte à l'équipe non plus.
  if (await dataRoomBlocked()) return new Response(null, { status: 403 });

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(await request.text());
  } catch {
    return new Response(null, { status: 400 });
  }
  const tranche = typeof body.tranche === "string" ? body.tranche.slice(0, 100) : null;
  if (!tranche) return new Response(null, { status: 400 });

  const investor = await getSessionInvestor();
  if (!investor) return new Response(null, { status: 401 });

  // Enregistre l'intention seulement : l'ouverture du niveau 2 est validée
  // manuellement par l'équipe, depuis /admin.
  await expressInterest(investor, tranche);
  await recordEvent(investor, {
    type: "cta_click",
    path: "/investors/home",
    label: `interet:${tranche}`,
    session_id: typeof body.session_id === "string" ? body.session_id.slice(0, 64) : null,
  });

  return new Response(null, { status: 204 });
}
