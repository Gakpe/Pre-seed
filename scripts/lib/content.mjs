// Synchronise un contenu hors dépôt entre la base et sa copie de travail de `.private/`.
// La base visée est celle de production : `push` met le contenu en ligne aussitôt.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { root, withDb } from "./mongo.mjs";

const sha = (s) => createHash("sha256").update(s).digest("hex").slice(0, 12);

/**
 * `read` : valeur en base → texte du fichier ; `write` : texte du fichier → valeur en base
 * (lève si le fichier ne ressemble pas à ce qu'on attend) ; `same` : forme comparée.
 */
export async function syncContent({ key, file, script, read, write, same = (text) => text }) {
  const cmd = process.argv[2];
  if (!["pull", "push", "status"].includes(cmd)) {
    console.log(`usage : node scripts/${script} pull | push | status`);
    process.exit(1);
  }
  const local = path.join(root, ".private", file);
  await withDb("prod", async (db) => {
    const settings = db.collection("app_settings");
    const row = await settings.findOne({ _id: key });
    const inBase = row ? read(row.value) : null;
    const onDisk = existsSync(local) ? readFileSync(local, "utf8") : null;
    const print = (text) => sha(same(text));

    if (cmd === "status") {
      console.log("base  :", inBase === null ? "absente" : `${print(inBase)}, du ${row.updated_at.toISOString()}`);
      console.log("local :", onDisk === null ? "absent" : print(onDisk));
      console.log(inBase !== null && onDisk !== null && print(inBase) === print(onDisk) ? "identiques" : "différents");
    } else if (cmd === "pull") {
      if (inBase === null) throw new Error("Rien en base.");
      mkdirSync(path.dirname(local), { recursive: true });
      writeFileSync(local, inBase);
      console.log(`écrit : .private/${file} (${print(inBase)})`);
    } else {
      if (onDisk === null) throw new Error(`Pas de copie locale : .private/${file}`);
      await settings.updateOne(
        { _id: key },
        { $set: { value: write(onDisk), updated_at: new Date() } },
        { upsert: true }
      );
      console.log(`publié : ${print(onDisk)}${inBase === null ? " (première publication)" : ` (remplace ${print(inBase)})`}`);
    }
  });
}

/** Contenu HTML, rangé en base sous `{ html }`. */
export const html = (marker, what) => ({
  read: (value) => value?.html ?? "",
  write: (text) => {
    if (!text.includes("<!doctype html>") || !text.includes(marker)) {
      throw new Error(`Le fichier local ne ressemble pas à ${what} : rien écrit.`);
    }
    return { html: text };
  },
});
