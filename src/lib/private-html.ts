import { readFile } from "fs/promises";
import path from "path";
import { hasDb } from "@/lib/db/client";
import { getSetting } from "@/lib/db/settings";

// Certaines pages sont des HTML autonomes qui ne sont pas dans le dépôt, parce
// qu'il est public : ils vivent dans app_settings (valeur `{ html }`), lus
// côté serveur seulement. En local, `next dev` lit d'abord la copie de
// travail de `.private/` (ignorée par git), pour relire une modification sans
// la publier.
export async function loadPrivateHtml(key: string, file: string): Promise<string | null> {
  if (process.env.NODE_ENV === "development") {
    try {
      return await readFile(path.join(process.cwd(), ".private", file), "utf8");
    } catch {
      // pas de copie locale : on lit la base, comme en production
    }
  }
  if (!hasDb()) return null;
  const html = ((await getSetting(key)) as { html?: unknown } | null)?.html;
  return typeof html === "string" && html.length > 0 ? html : null;
}
