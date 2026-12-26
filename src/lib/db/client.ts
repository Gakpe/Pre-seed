import { MongoClient, type Collection, type Db, type Document } from "mongodb";

// Base MongoDB du portail (remplace Supabase depuis le 26/12/2026).
//
// Le nom de la base est dans l'adresse de connexion : `…mongodb.net/preseed` en
// production (variable d'Heroku), `…/preseed_dev` en local. Une adresse sans
// nom de base est refusée : le pilote retomberait en silence sur « test ».
//
// Rien ici ne filtre qui lit quoi : MongoDB n'a pas d'équivalent des règles
// d'accès que portait Postgres. Les règles vivent dans documents.ts (canRead) et
// dans la session (auth/session.ts) ; toute lecture faite pour un investisseur
// passe par là.

const store = globalThis as unknown as { __minahMongo?: Promise<MongoClient> };

export function hasDb(): boolean {
  return Boolean(process.env.MONGODB_URI);
}

export async function getDb(): Promise<Db> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI manquant");
  // Un seul client par processus, gardé entre deux rechargements de `next dev`.
  store.__minahMongo ??= new MongoClient(uri, {
    appName: "minah-pre-seed",
    ignoreUndefined: true,
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 8000,
  })
    .connect()
    .catch((e) => {
      // Une connexion ratée ne doit pas condamner les requêtes suivantes.
      store.__minahMongo = undefined;
      throw e;
    });
  const db = (await store.__minahMongo).db();
  if (db.databaseName === "test") {
    throw new Error("MONGODB_URI doit nommer la base (…mongodb.net/preseed_dev)");
  }
  return db;
}

export async function collection<T extends Document>(name: string): Promise<Collection<T>> {
  return (await getDb()).collection<T>(name);
}

/** Les pages et les composants attendent des dates en texte ISO. */
export const iso = (d: Date): string => d.toISOString();
export const isoOrNull = (d: Date | null | undefined): string | null => (d ? d.toISOString() : null);

/** Erreur « clé en double » : la ligne existe déjà. */
export function isDuplicate(e: unknown): boolean {
  return (e as { code?: unknown } | null)?.code === 11000;
}
