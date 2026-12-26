# Intégration Yao, portail investisseurs Minah

Yao passe par une API que le portail lui réserve, **`https://pre-seed.minah.io/api/yao`**
(`src/app/api/yao/[resource]/route.ts`), avec le jeton `YAO_TOKEN` d'Heroku :
`Authorization: Bearer <jeton>`. Il n'a pas d'accès à la base. Sans jeton valide, l'API répond 404.

| Ressource | Lecture | Écriture |
| --- | --- | --- |
| `notifications` | alertes à poster, avec la personne et le texte complet d'une question | `POST {id}` : postée |
| `investors` | tous les comptes et leurs statistiques | |
| `investor?id=` | événements, intérêts Kupanda, questions, notes d'une personne | |
| `requests` | toutes les questions et tous les intérêts Kupanda | |
| `preapproved` | la liste, et les adresses retirées à la main | `POST {emails, source, note}`, `DELETE {email}` |
| `locales` | langues fixées par adresse | `POST {emails, locale, note}` |

Yao ne peut ni valider ou bloquer un compte, ni ouvrir le niveau 2, ni lire les contenus hors dépôt.

Changer le jeton : `heroku config:set YAO_TOKEN=… -a pre-seed`, puis `MINAH_PORTAIL_TOKEN` dans
`~/minah-notifications/.env` sur l'Air, puis relancer le worker.

## Où ça tourne

Sur le MacBook Air (`ssh meta_gak`), credentials dans `~/minah-notifications/.env`
(`MINAH_PORTAIL_URL`, `MINAH_PORTAIL_TOKEN`) :

- **Worker d'alertes** : `~/minah-notifications/`, service launchd `com.gakos.minah-notifications`,
  log `worker.log`, heartbeat `~/.openclaw/heartbeats/minah-notifications.json` surveillé par le
  gateway-watchdog. Code dans GAK_OS, `scripts/minah-notifications-worker.mjs`.
- **Skills** `minah-portail` (lecture), `minah-preapprouves` et `minah-langue`, dans
  `~/.openclaw/workspace/skills/`. Code dans GAK_OS, `scripts/yao-skills/`.
- **Synchronisation des pré-approuvés** depuis la liste de levée de Minah OS, chaque jour à 8 h :
  `com.gakos.minah-preapproved-sync`.

Livrer une nouvelle version du worker : copier le script dans `~/minah-notifications/`, puis
`launchctl kickstart -k gui/$(id -u)/com.gakos.minah-notifications`, puis vérifier `worker.log`.

## Alertes

Le portail remplit la file `notifications` (`src/lib/db/notifications.ts`), débounce compris : une
alerte bavarde (`first_login`, `long_session`, `return_visit`) au plus par investisseur toutes les
30 minutes, les autres passent toujours. Le worker la relève chaque minute.

### Où va chaque alerte

| Alerte | Telegram | Slack |
| --- | --- | --- |
| `signup`, `first_login` | oui | **oui** |
| `question` | oui | **oui** |
| `interest`, `kupanda_interest` | oui | **oui** |
| `docsend_click`, `long_session`, `return_visit` | oui | non |

**Telegram** est le canal par défaut, celui de la conversation avec Yao. Il est
déjà câblé : Yao est le capitaine `minah`, et `sendCaptainMessage('minah',
message)` de GAK_OS fait le travail.

**Slack** reçoit en plus les alertes que l'équipe doit voir sans passer par
la conversation privée de Julien : les deux qui disent qu'un investisseur vient
d'arriver, `signup` et `first_login`, les questions, `question`, et les
intérêts, `interest` (tour pre-seed, ouvre le niveau 2 après validation) et
`kupanda_interest` (obligation Kupanda, depuis le bas de la term sheet, tranche
dans le payload). Pour une question, le portail joint le texte complet (le message de la
file est tronqué à 300 caractères). Poste via `chat.postMessage` avec le `SLACK_BOT_TOKEN` déjà
utilisé par le slack-worker, sur le canal défini par `SLACK_INVESTORS_CHANNEL`.

**Email** : indépendamment de la file, le portail envoie lui-même chaque
question aux fondateurs (socle `ADMIN_EMAILS`), texte complet et brief de la
personne (statut, inscription, visites, temps passé, documents ouverts,
intérêt). Voir `src/lib/question-mail.ts`. Yao n'a rien à faire pour l'email.

Un investisseur qui s'inscrit puis se connecte dans la foulée produit les deux
alertes. Les dédoublonner n'a pas d'intérêt : `signup` porte l'entité et le
`ref`, `first_login` dit qu'il est effectivement entré.

### Règles du worker

- Marquer l'alerte postée **après** l'envoi réussi, jamais avant : une panne Telegram ou Slack ne
  doit pas faire disparaître une alerte.
- Traiter de la plus ancienne à la plus récente, une à la fois.
- Machine endormie : les alertes s'accumulent en base et partent au réveil.
