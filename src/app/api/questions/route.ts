import { after } from "next/server";
import { getSessionInvestor } from "@/lib/auth/session";
import { getDemoSession } from "@/lib/demo";
import { dataRoomBlocked } from "@/lib/dataroom";
import { addQuestions } from "@/lib/db/requests";
import { mailQuestionsToTeam } from "@/lib/question-mail";

// Reçoit une liste de questions distinctes ({questions: string[]}),
// une ligne et une alerte par question. Les fondateurs reçoivent un email avec le texte complet
// et un brief de la personne, envoyé après la réponse pour ne pas la retarder.
export async function POST(request: Request) {
  // Une question posée en démo ne doit pas alerter l'équipe.
  if (await getDemoSession()) return new Response(null, { status: 403 });
  // Data room fermée : plus rien ne remonte à l'équipe non plus.
  if (await dataRoomBlocked()) return new Response(null, { status: 403 });

  let body: Record<string, unknown>;
  try {
    body = JSON.parse(await request.text());
  } catch {
    return new Response(null, { status: 400 });
  }

  const raw = Array.isArray(body.questions)
    ? body.questions
    : typeof body.body === "string"
      ? [body.body]
      : [];
  const questions = raw
    .filter((q): q is string => typeof q === "string")
    .map((q) => q.trim().slice(0, 3000))
    .filter(Boolean)
    .slice(0, 10);
  if (questions.length === 0) return new Response(null, { status: 400 });

  const investor = await getSessionInvestor();
  if (!investor) return new Response(null, { status: 401 });

  await addQuestions(investor, questions);

  after(() => mailQuestionsToTeam(investor, questions));

  return new Response(null, { status: 204 });
}
