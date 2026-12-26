# Connexion et emails

## Codes d'accès

Les investisseurs entrent avec un **code à 6 chiffres reçu par email**, sans mot de passe ni lien.
Le code vaut 30 minutes, une seule fois, et se bloque après 5 erreurs.

| Étape | Investisseur | Admin |
| --- | --- | --- |
| Demande | `POST /api/auth/code` | `POST /api/admin-login` `{email}` |
| Vérification | `POST /api/auth/verify` | `POST /api/admin-login` `{email, code}` |
| Cookie | `minah_session`, 90 jours | `minah_admin`, 7 jours |

- **Admins** : tant que `ADMIN_PASSWORD` est posé, l'admin s'ouvre avec ce mot de passe partagé
  (`{email, password}`), pas par code. Le retirer d'Heroku (`heroku config:unset ADMIN_PASSWORD`)
  fait passer l'admin au code par email, sans toucher au code.
- Le compte d'un nouvel investisseur est créé à la vérification, pas à la demande : une adresse
  jamais confirmée ne laisse rien.
- La base garde la signature du code et l'empreinte du jeton de session, jamais leur valeur.
- Limites, par heure : 6 envois par adresse, 30 par IP, 60 vérifications par IP, 20 essais
  de mot de passe admin par IP.
- Code : `src/lib/auth/`. Signature : `AUTH_SECRET`, obligatoire en production.

## Envoi

Tout part de `sendBatch` (`src/lib/email.ts`), par l'API Resend (`RESEND_API_KEY`), expéditeur
`Minah <access@minah.io>`. Un envoi par destinataire, jamais de liste groupée : personne ne doit
découvrir les autres investisseurs dans un champ de destinataires.

**En local (`next dev`) aucun email ne part** : le code et l'objet des messages s'affichent dans
le terminal.
