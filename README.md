# Portail investisseurs Minah

Prototype Next.js 16 (App Router) + MongoDB (Atlas) + PostHog (EU) pour la levée
pre-seed. Deux zones :

- **Publique** (`/`) : vitrine minimale, analytics anonyme (Plausible, optionnel).
- **Investisseurs** (`/investors`) : accès par code reçu par email,
  validé par l'équipe ou pré-approuvé. Data room à deux niveaux (le niveau 2 est
  ouvert à la main), suivi de la navigation, alertes par Yao, `/admin`.

## Lancer en local

```bash
npm install
cp .env.example .env.local   # puis remplir (voir ci-dessous)
npm run dev                  # ou PORT=3100 npm run dev si 3000 est pris
```

`.env.local` :

| Variable | Rôle |
|---|---|
| `MONGODB_URI` | adresse du cluster, **nom de la base compris** (`…mongodb.net/preseed_dev`) |
| `AUTH_SECRET` | signature des cookies et des codes, obligatoire en production |
| `RESEND_API_KEY` | envoi des emails, codes de connexion compris (inutile en local) |
| `YAO_TOKEN` | jeton de Yao sur `/api/yao`, l'API est fermée s'il manque |
| `ADMIN_PASSWORD` | mot de passe partagé de `/admin` ; absent, l'admin s'ouvre par code email |
| `ADMIN_EMAILS` | emails admin séparés par des virgules (accès `/admin`) |
| `NEXT_PUBLIC_POSTHOG_KEY` / `_HOST` / `_PROJECT_URL` | PostHog EU, inactif si vide |
| `NEXT_PUBLIC_PLAUSIBLE_DOMAIN` | analytics publique, inactif si vide |

## Base de données

Collections et règles d'accès dans `src/lib/db/`, outils dans `scripts/db.mjs`
(index, export, base locale). `supabase/` est l'ancien schéma, gardé pour mémoire.
La connexion est décrite dans [`docs/emails-auth.md`](docs/emails-auth.md).

## Gestes courants

**Ajouter un document à la data room** — un document dans la collection
`documents`, `_id` = slug :
`docsend_url` renseigné → lien DocSend ; sinon `content` (texte) → page interne
`/investors/docs/<slug>`. `access_level` 2 = réservé après manifestation
d'intérêt ; `visible_to_pending` = visible avant approbation.

**Bloquer / rétablir un investisseur** — `/admin` (connecté avec un email de
`ADMIN_EMAILS`), boutons sur la liste ou la fiche. La fiche montre la timeline
complète (pages, durées, documents ouverts) et le lien replay PostHog.

**Modifier les conditions du deal** (montants, tranches, jauge) —
`src/lib/deal.ts`.

## Alertes

Le portail remplit la collection `notifications` ; Yao la relève par `/api/yao` et
poste sur Telegram et Slack, voir [`docs/yao.md`](docs/yao.md).

## Tracking

`TrackingProvider` (zone investisseurs) enregistre `page_view`, `page_leave`
(durée + scroll max, `sendBeacon`), `docsend_click`, `cta_click` dans `events`,
et identifie l'utilisateur dans PostHog (session replay). Les arrivées par lien
personnalisé `/investors?ref=xxx` sont tracées même sans inscription
(event anonyme portant le `ref`).

## Hors périmètre du premier jet

Hébergement de fichiers, niveaux d'accès multiples au-delà du niveau 2,
intégration Folk/Make, NDA à l'entrée. Déploiement : local pour l'instant
(Railway/Vercel ensuite — rien n'est couplé à Vercel).
