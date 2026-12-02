import { readFile } from "fs/promises";
import path from "path";
import { createAdminClient } from "@/lib/supabase/admin";
import type { BusinessPlanData } from "./calc";

// Les chiffres du business plan vivent dans app_settings, lisibles avec la
// seule clé service : le dépôt GitHub est public, ils n'ont pas leur place
// dans le code. Pour mettre à jour le BP, on remplace la valeur de cette clé ;
// la page recalcule tout (voir calc.ts).
export const BP_SETTING_KEY = "business_plan";

//
// Copie de travail : `.private/business_plan.json` (ignorée par git), que
// `next dev` lit en priorité pour relire un changement sans le publier.
// `node scripts/business-plan.mjs pull | push | status` la synchronise avec la
// base ; `push` met la fiche à jour aussitôt.
export async function getBusinessPlan(): Promise<BusinessPlanData | null> {
  if (process.env.NODE_ENV === "development") {
    try {
      const local = await readFile(path.join(process.cwd(), ".private", "business_plan.json"), "utf8");
      return JSON.parse(local) as BusinessPlanData;
    } catch {
      // pas de copie locale : on lit la base, comme en production
    }
  }
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return null;
  const { data } = await createAdminClient()
    .from("app_settings")
    .select("value")
    .eq("key", BP_SETTING_KEY)
    .maybeSingle();
  return (data?.value as BusinessPlanData | null) ?? null;
}
