import { collection } from "@/lib/db/client";

type LimitDoc = { _id: string; count: number; expires_at: Date };

/** Compte un essai ; faux quand la limite de la fenêtre est dépassée. */
export async function allow(key: string, max: number, windowMs: number): Promise<boolean> {
  const slot = Math.floor(Date.now() / windowMs);
  const doc = await (await collection<LimitDoc>("rate_limits")).findOneAndUpdate(
    { _id: `${key}:${slot}` },
    { $inc: { count: 1 }, $setOnInsert: { expires_at: new Date((slot + 1) * windowMs) } },
    { upsert: true, returnDocument: "after" }
  );
  return (doc?.count ?? 1) <= max;
}

// Le routeur Heroku ajoute l'adresse réelle en fin de liste ; ce qui précède
// est fourni par le client et ne prouve rien.
export function clientIp(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",").pop()?.trim() || "inconnue";
}
