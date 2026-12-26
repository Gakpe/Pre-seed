import { timingSafeEqual } from "crypto";
import { isEmailShaped, normalizeEmail } from "@/lib/admin";
import { listEvents, listStats } from "@/lib/db/events";
import { getInvestor, listInvestors } from "@/lib/db/investors";
import { listLocales, setLocales } from "@/lib/db/locales";
import { listNotes } from "@/lib/db/notes";
import { listUnprocessed, markProcessed } from "@/lib/db/notifications";
import { listKupandaInterests, listQuestions } from "@/lib/db/requests";
import { addPreapproved, listPreapproved, listRemoved, removePreapproved } from "@/lib/preapproved";
import { readJson } from "@/lib/read-json";

// La porte de Yao : ce que lisent et écrivent son worker d'alertes et ses skills
// (minah-portail, minah-preapprouves, minah-langue), voir docs/yao.md. Le jeton
// YAO_TOKEN ne donne que cela : ni les statuts, ni le niveau 2, ni les contenus
// hors dépôt, ni les liens des fiches.

type Context = RouteContext<"/api/yao/[resource]">;

function authorized(request: Request): boolean {
  const expected = Buffer.from(`Bearer ${process.env.YAO_TOKEN}`);
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  return (
    Boolean(process.env.YAO_TOKEN) &&
    expected.length === given.length &&
    timingSafeEqual(expected, given)
  );
}

const notFound = () => new Response(null, { status: 404 });
const bad = (error: string) => Response.json({ error }, { status: 400 });

export async function GET(request: Request, { params }: Context) {
  if (!authorized(request)) return notFound();
  switch ((await params).resource) {
    case "notifications": {
      const rows = await listUnprocessed(20);
      const questions = rows.some((r) => r.kind === "question") ? await listQuestions() : [];
      return Response.json(
        await Promise.all(
          rows.map(async (r) => ({
            ...r,
            investor: await getInvestor(r.investor_id),
            question: questions.find((q) => q.id === r.payload.question_id)?.body ?? null,
          }))
        )
      );
    }
    case "investors": {
      const [investors, stats] = await Promise.all([listInvestors(), listStats()]);
      const byId = new Map(stats.map((s) => [s.investor_id, s]));
      return Response.json(investors.map((i) => ({ ...i, stats: byId.get(i.id) ?? null })));
    }
    case "investor": {
      const id = new URL(request.url).searchParams.get("id") ?? "";
      const [events, kupanda, questions, notes] = await Promise.all([
        listEvents(id),
        listKupandaInterests(id),
        listQuestions(id),
        listNotes(id),
      ]);
      return Response.json({ events, kupanda, questions, notes });
    }
    case "requests": {
      const [kupanda, questions] = await Promise.all([listKupandaInterests(), listQuestions()]);
      return Response.json({ kupanda, questions });
    }
    case "preapproved": {
      const [list, removed] = await Promise.all([listPreapproved(), listRemoved()]);
      return Response.json({ list, removed });
    }
    case "locales":
      return Response.json(await listLocales());
    default:
      return notFound();
  }
}

export async function POST(request: Request, { params }: Context) {
  if (!authorized(request)) return notFound();
  const body = (await readJson(request)) ?? {};
  const note = typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 200) : null;
  const raw = (Array.isArray(body.emails) ? body.emails : [])
    .filter((e): e is string => typeof e === "string")
    .slice(0, 500);
  const emails = [...new Set(raw.map(normalizeEmail).filter(isEmailShaped))];
  const rejected = raw.filter((e) => !isEmailShaped(normalizeEmail(e)));

  switch ((await params).resource) {
    case "notifications":
      if (typeof body.id !== "string") return bad("id manquant");
      return (await markProcessed(body.id)) ? new Response(null, { status: 204 }) : notFound();
    case "preapproved": {
      if (body.source !== "yao" && body.source !== "minah_os") return bad("source inconnue");
      return Response.json({ ...(await addPreapproved(emails, note, body.source)), rejected });
    }
    case "locales":
      if (body.locale !== "fr" && body.locale !== "en") return bad("langue inconnue");
      await setLocales(emails, body.locale, "yao", note);
      return Response.json({ set: emails, locale: body.locale, rejected });
    default:
      return notFound();
  }
}

export async function DELETE(request: Request, { params }: Context) {
  if (!authorized(request) || (await params).resource !== "preapproved") return notFound();
  const body = await readJson(request);
  const email = normalizeEmail(typeof body?.email === "string" ? body.email : "");
  if (!isEmailShaped(email)) return bad("adresse invalide");
  return Response.json({ was: await removePreapproved(email, "yao") });
}
