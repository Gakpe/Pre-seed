// Outils de la base MongoDB du portail.
//
//   node scripts/db.mjs indexes prod|dev   crée les index (rejouable sans risque)
//   node scripts/db.mjs export             copie la production dans .private/backups/
//   node scripts/db.mjs seed-dev           refait la base de développement : fiches et réglages
//                                          de production, investisseurs fictifs
//
// L'offre gratuite d'Atlas ne garde aucune sauvegarde : `export` est la seule.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { BSON } from "mongodb";
import { root, withDb } from "./lib/mongo.mjs";

const INDEXES = {
  investors: [[{ email: 1 }, { unique: true }], [{ status: 1 }]],
  events: [[{ investor_id: 1, created_at: -1 }], [{ type: 1, created_at: -1 }], [{ session_id: 1 }]],
  notifications: [[{ investor_id: 1, created_at: -1 }], [{ processed_at: 1 }]],
  investor_notes: [[{ investor_id: 1, created_at: -1 }]],
  kupanda_interests: [[{ investor_id: 1, created_at: -1 }]],
  questions: [[{ investor_id: 1, created_at: -1 }]],
  // Effacés d'eux-mêmes à leur échéance.
  sessions: [[{ expires_at: 1 }, { expireAfterSeconds: 0 }], [{ investor_id: 1 }]],
  login_codes: [[{ expires_at: 1 }, { expireAfterSeconds: 0 }]],
  rate_limits: [[{ expires_at: 1 }, { expireAfterSeconds: 0 }]],
};
// Ce qui n'a pas à sortir de la base : jetons et codes, inutiles ailleurs.
const EPHEMERAL = new Set(["sessions", "login_codes", "rate_limits"]);

async function createIndexes(db) {
  for (const [name, list] of Object.entries(INDEXES)) {
    for (const [keys, options] of list) await db.collection(name).createIndex(keys, options ?? {});
  }
}

const [cmd, target] = process.argv.slice(2);

if (cmd === "indexes") {
  await withDb(target, createIndexes);
  console.log(`index en place (${target})`);
} else if (cmd === "export") {
  await withDb("prod", async (db) => {
    const out = {};
    for (const { name } of await db.listCollections().toArray()) {
      if (!EPHEMERAL.has(name)) out[name] = await db.collection(name).find().toArray();
    }
    const dir = path.join(root, ".private", "backups");
    mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `preseed-${new Date().toISOString().slice(0, 16).replace(":", "h")}.json.gz`);
    writeFileSync(file, gzipSync(BSON.EJSON.stringify(out)), { mode: 0o600 });
    console.log(`écrit : ${path.relative(root, file)}`);
    for (const [name, rows] of Object.entries(out)) console.log(`  ${name.padEnd(24)} ${rows.length}`);
  });
} else if (cmd === "seed-dev") {
  const content = await withDb("prod", async (db) => ({
    documents: await db.collection("documents").find().toArray(),
    app_settings: await db.collection("app_settings").find().toArray(),
  }));
  await withDb("dev", async (db) => {
    await db.dropDatabase();
    for (const [name, rows] of Object.entries(content)) if (rows.length) await db.collection(name).insertMany(rows);
    const person = (n, over) => ({
      _id: `00000000-0000-4000-8000-00000000000${n}`,
      full_name: `Investisseur Test ${n}`,
      entity: "Fonds fictif",
      status: "approved",
      tags: [],
      ref: null,
      created_at: new Date(),
      last_seen_at: null,
      interest_expressed_at: null,
      interest_tranche: null,
      level2_access: false,
      ...over,
    });
    await db.collection("investors").insertMany([
      person(1, { email: "niveau1@example.com" }),
      person(2, { email: "niveau2@example.com", level2_access: true }),
      person(3, { email: "attente@example.com", status: "pending" }),
      person(4, { email: "bloque@example.com", status: "blocked", level2_access: true }),
    ]);
    await createIndexes(db);
  });
  console.log("base de développement refaite, 4 investisseurs fictifs");
} else {
  console.log("usage : node scripts/db.mjs indexes prod|dev | export | seed-dev");
  process.exit(1);
}
