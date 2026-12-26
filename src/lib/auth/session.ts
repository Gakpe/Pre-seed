import { createHash, randomBytes } from "crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { collection, hasDb } from "@/lib/db/client";
import { getInvestor } from "@/lib/db/investors";
import type { Investor } from "@/lib/types";

// Session investisseur. Le cookie porte un jeton au hasard, la base n'en garde
// que l'empreinte : lire la base ne donne pas de session. 90 jours, pour qu'un
// investisseur ne ressaisisse pas de code pendant la levée.

export const SESSION_COOKIE = "minah_session";
const MAX_AGE_S = 90 * 86_400;

type SessionDoc = { _id: string; investor_id: string; created_at: Date; expires_at: Date };

const sessions = () => collection<SessionDoc>("sessions");
const digest = (token: string) => createHash("sha256").update(token).digest("hex");

/** À appeler depuis une route : pose le cookie sur la réponse. */
export async function openSession(investorId: string): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const now = Date.now();
  await (await sessions()).insertOne({
    _id: digest(token),
    investor_id: investorId,
    created_at: new Date(now),
    expires_at: new Date(now + MAX_AGE_S * 1000),
  });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE_S,
    path: "/",
  });
}

/** L'investisseur connecté, ou null. Lu une fois par requête. */
export const getSessionInvestor = cache(async (): Promise<Investor | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !hasDb()) return null;
  const session = await (await sessions()).findOne({
    _id: digest(token),
    expires_at: { $gt: new Date() },
  });
  return session ? getInvestor(session.investor_id) : null;
});

export async function closeSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token && hasDb()) await (await sessions()).deleteOne({ _id: digest(token) });
  store.delete(SESSION_COOKIE);
}
