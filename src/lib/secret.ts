import { createHmac, timingSafeEqual } from "crypto";

// Secret de signature des cookies admin et démo, et des codes d'accès. En
// production son absence est une erreur : retomber sur une valeur écrite dans un
// dépôt public permettrait à n'importe qui de se fabriquer un cookie d'admin.
function secret(): string {
  const value = process.env.AUTH_SECRET;
  if (value) return value;
  if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET manquant");
  return "minah-dev-secret";
}

/** `purpose` sépare les usages : une signature de démo ne vaut rien ailleurs. */
export function sign(purpose: string, payload: string): string {
  return createHmac("sha256", secret()).update(`${purpose}:${payload}`).digest("hex");
}

export function verifySignature(purpose: string, payload: string, signature: string): boolean {
  const expected = Buffer.from(sign(purpose, payload));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
