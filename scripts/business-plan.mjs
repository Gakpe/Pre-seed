// Synchronise les données du business plan entre la base et une copie de travail locale.
//
// Les chiffres du BP ne sont pas dans le dépôt, qui est public : ils vivent dans app_settings,
// clé `business_plan`. On les modifie dans `.private/business_plan.json` (ignoré par git ;
// `next dev` le lit en priorité), puis on les publie.
//
//   node scripts/business-plan.mjs pull     base → .private/business_plan.json
//   node scripts/business-plan.mjs push     .private/business_plan.json → base (en ligne aussitôt)
//   node scripts/business-plan.mjs status   compare les deux, sans rien écrire
//
// La base est la production : `push` met la fiche « Revenus, cash et runway » à jour aussitôt.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import path from "node:path";

const REF = "nuzklwegigoykemeznzw"; // projet Pre-seed, le seul autorisé (AGENTS.md)
const KEY = "business_plan";
const root = path.resolve(import.meta.dirname, "..");
const local = path.join(root, ".private", "business_plan.json");

const env = Object.fromEntries(
  readFileSync(path.join(root, ".env.local"), "utf8")
    .split("\n")
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).trim().replace(/^"|"$/g, "")])
);
const url = env.NEXT_PUBLIC_SUPABASE_URL;
if (!url?.includes(REF)) throw new Error("Ce script n'écrit que dans le projet Pre-seed : arrêt.");
const headers = {
  apikey: env.SUPABASE_SERVICE_ROLE_KEY,
  Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
  "Content-Type": "application/json",
};
// Comparaison sur le contenu, pas sur la mise en forme : clés triées, sans espaces.
const canon = (v) =>
  JSON.stringify(v, (_, x) =>
    x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b))) : x
  );
const sha = (v) => createHash("sha256").update(canon(v)).digest("hex").slice(0, 12);

async function remote() {
  const res = await fetch(`${url}/rest/v1/app_settings?key=eq.${KEY}&select=value,updated_at`, { headers });
  if (!res.ok) throw new Error(`lecture : ${res.status}`);
  const [row] = await res.json();
  return row ? { value: row.value, updatedAt: row.updated_at } : null;
}

const cmd = process.argv[2];
const inBase = await remote();
const onDisk = existsSync(local) ? JSON.parse(readFileSync(local, "utf8")) : null;

if (cmd === "status") {
  console.log("base  :", inBase ? `${sha(inBase.value)}, du ${inBase.updatedAt}` : "absente");
  console.log("local :", onDisk === null ? "absent" : sha(onDisk));
  console.log(inBase && onDisk !== null && canon(inBase.value) === canon(onDisk) ? "identiques" : "différents");
} else if (cmd === "pull") {
  if (!inBase) throw new Error("Rien en base.");
  mkdirSync(path.dirname(local), { recursive: true });
  writeFileSync(local, JSON.stringify(inBase.value, null, 1));
  console.log(`écrit : .private/business_plan.json (${sha(inBase.value)})`);
} else if (cmd === "push") {
  if (onDisk === null) throw new Error("Pas de copie locale : .private/business_plan.json");
  for (const k of ["strategies", "strategy_revenue", "pnl_split", "cash_flows", "levers"]) {
    if (!Array.isArray(onDisk[k]) || onDisk[k].length === 0) throw new Error(`Le fichier local n'a pas de « ${k} » : rien écrit.`);
  }
  const res = await fetch(`${url}/rest/v1/app_settings?on_conflict=key`, {
    method: "POST",
    headers: { ...headers, Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ key: KEY, value: onDisk, updated_at: new Date().toISOString() }),
  });
  if (!res.ok) throw new Error(`écriture : ${res.status} ${await res.text()}`);
  console.log(`publié : ${sha(onDisk)}${inBase ? ` (remplace ${sha(inBase.value)})` : " (première publication)"}`);
} else {
  console.log("usage : node scripts/business-plan.mjs pull | push | status");
  process.exit(1);
}
