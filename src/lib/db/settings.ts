import { collection } from "./client";

// Réglages et contenus hors dépôt (clé → valeur) : cap table, business plan,
// documents Kupanda, admins ajoutés, état de la data room…
type SettingDoc = { _id: string; value: unknown; updated_at: Date };

export async function getSetting(key: string): Promise<unknown> {
  const doc = await (await collection<SettingDoc>("app_settings")).findOne({ _id: key });
  return doc?.value ?? null;
}

export async function setSetting(key: string, value: unknown): Promise<void> {
  await (await collection<SettingDoc>("app_settings")).updateOne(
    { _id: key },
    { $set: { value, updated_at: new Date() } },
    { upsert: true }
  );
}
