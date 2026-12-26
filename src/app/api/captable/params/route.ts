import { setSetting } from "@/lib/db/settings";
import { getAdminEmail } from "@/lib/admin";

// Sauvegarde des paramètres de la cap table (admins uniquement).
export async function POST(request: Request) {
  if (!(await getAdminEmail())) {
    return new Response(null, { status: 403 });
  }

  let params: unknown;
  try {
    params = JSON.parse(await request.text());
  } catch {
    return new Response(null, { status: 400 });
  }
  if (typeof params !== "object" || params === null || Array.isArray(params)) {
    return new Response(null, { status: 400 });
  }

  await setSetting("captable_params", params);

  return new Response(null, { status: 204 });
}
