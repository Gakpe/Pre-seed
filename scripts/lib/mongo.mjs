// Connexion des scripts à la base du portail. L'adresse vient de .env.local
// (MONGODB_URI), qui vise la base de développement ; un script qui touche à la
// production la nomme explicitement.
import { readFileSync } from "node:fs";
import path from "node:path";
import { MongoClient } from "mongodb";

export const root = path.resolve(import.meta.dirname, "../..");
export const DB = { prod: "preseed", dev: "preseed_dev" };

export async function withDb(target, run) {
  if (!DB[target]) throw new Error(`base inconnue : ${target} (prod ou dev)`);
  const line = readFileSync(path.join(root, ".env.local"), "utf8").match(/^MONGODB_URI="?([^"\n]+)/m);
  if (!line) throw new Error("MONGODB_URI absent de .env.local");
  const client = new MongoClient(line[1], { appName: "minah-pre-seed-scripts", ignoreUndefined: true });
  try {
    await client.connect();
    return await run(client.db(DB[target]), client);
  } finally {
    await client.close();
  }
}
