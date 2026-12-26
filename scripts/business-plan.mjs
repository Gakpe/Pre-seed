// Synchronise les données du business plan entre la base et une copie de travail locale.
//
// Les chiffres du BP ne sont pas dans le dépôt, qui est public : ils vivent dans app_settings,
// clé `business_plan`. On les modifie dans `.private/business_plan.json` (ignoré par git ;
// `next dev` le lit en priorité), puis on les publie.
//
//   node scripts/business-plan.mjs pull     base → .private/business_plan.json
//   node scripts/business-plan.mjs push     .private/business_plan.json → base (en ligne aussitôt)
//   node scripts/business-plan.mjs status   compare les deux, sans rien écrire
import { syncContent } from "./lib/content.mjs";

// Comparaison sur le contenu, pas sur la mise en forme : clés triées, sans espaces.
const canon = (text) =>
  JSON.stringify(JSON.parse(text), (_, x) =>
    x && typeof x === "object" && !Array.isArray(x)
      ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a.localeCompare(b)))
      : x
  );

await syncContent({
  key: "business_plan",
  file: "business_plan.json",
  script: "business-plan.mjs",
  same: canon,
  read: (value) => JSON.stringify(value, null, 1),
  write: (text) => {
    const data = JSON.parse(text);
    for (const k of ["strategies", "strategy_revenue", "pnl_split", "cash_flows", "levers"]) {
      if (!Array.isArray(data[k]) || data[k].length === 0) {
        throw new Error(`Le fichier local n'a pas de « ${k} » : rien écrit.`);
      }
    }
    return data;
  },
});
