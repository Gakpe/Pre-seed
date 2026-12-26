import { hasDb } from "@/lib/db/client";
import { getSetting, setSetting } from "@/lib/db/settings";
import { getDemoSession } from "@/lib/demo";
import { getAdminEmail } from "@/lib/admin";

// État de la data room, piloté depuis l'espace admin.
//   open, accès normal
//   maintenance, fermée le temps d'une mise à jour ; les investisseurs sont
//                 prévenus par email à la réouverture
//   closed, fermée, sans promesse de date
export type DataRoomStatus = "open" | "maintenance" | "closed";

export const DATAROOM_STATUSES: DataRoomStatus[] = [
  "open",
  "maintenance",
  "closed",
];

// Chaque environnement a sa base (voir db/client.ts) : fermer la data room en
// local ne la ferme pas pour les investisseurs.
const SETTING_KEY = "dataroom_status";

function parse(value: unknown): DataRoomStatus {
  const s = (value as { status?: unknown } | null)?.status;
  return s === "maintenance" || s === "closed" ? s : "open";
}

// Par défaut ouverte : une erreur de lecture ne doit jamais fermer la data
// room au nez des investisseurs.
export async function getDataRoomStatus(): Promise<DataRoomStatus> {
  if (!hasDb()) return "open";
  try {
    return parse(await getSetting(SETTING_KEY));
  } catch {
    return "open";
  }
}

export async function setDataRoomStatus(status: DataRoomStatus): Promise<void> {
  await setSetting(SETTING_KEY, { status });
}

// Vrai quand la data room doit être refusée à l'appelant. Les admins et les
// sessions de démo passent toujours : c'est depuis l'admin qu'on la referme,
// et une démo doit rester montrable pendant une fermeture.
export async function dataRoomBlocked(): Promise<boolean> {
  if ((await getDataRoomStatus()) === "open") return false;
  if (await getDemoSession()) return false;
  return !(await getAdminEmail());
}
