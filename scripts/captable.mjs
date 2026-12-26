// Synchronise la cap table interactive entre la base et une copie de travail locale.
//
// Le HTML de la cap table (moteur, textes, hypothèses) n'est pas dans le dépôt, qui est public :
// il vit dans app_settings, clé `captable_html`. On le modifie dans `.private/captable.html`
// (ignoré par git ; `next dev` le sert en priorité), puis on le publie.
//
//   node scripts/captable.mjs pull     base → .private/captable.html
//   node scripts/captable.mjs push     .private/captable.html → base (en ligne aussitôt)
//   node scripts/captable.mjs status   compare les deux, sans rien écrire
import { html, syncContent } from "./lib/content.mjs";

await syncContent({
  key: "captable_html",
  file: "captable.html",
  script: "captable.mjs",
  ...html("interne:début", "la cap table"),
});
