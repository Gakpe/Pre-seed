<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Base de données

MongoDB depuis le 26/12/2026 (Supabase avant). Deux bases sur un cluster Atlas
propre au portail :

| Base | Usage |
| --- | --- |
| `preseed` | Production (variable `MONGODB_URI` d'Heroku) |
| `preseed_dev` | Local (`MONGODB_URI` de `.env.local`), investisseurs fictifs |

- Un `npm run dev` n'écrit donc plus dans les données des investisseurs, et
  n'envoie aucun email : le code de connexion s'affiche dans le terminal.
- `node scripts/db.mjs seed-dev` refait la base locale depuis les fiches et
  réglages de production ; `export` copie la production dans
  `.private/backups/` ; `indexes prod|dev` pose les index. **L'offre gratuite
  d'Atlas ne garde aucune sauvegarde** : lancer `export` avant toute opération
  large sur la production.
- Les scripts de contenu (`captable`, `business-plan`) visent la production :
  leur `push` met en ligne aussitôt.
- La plateforme Minah a son propre cluster MongoDB, en production : ne pas s'y
  connecter depuis ce dépôt sans accord explicite de Julien.

**Rien dans la base ne protège les fiches.** Postgres appliquait lui-même la
règle d'accès (RLS) ; MongoDB non. La règle est `canRead`
(`src/lib/db/documents.ts`), et toute lecture faite pour un investisseur passe
par `documentsFor` ou `documentFor`. `allDocuments` et `documentBySlug` rendent
tout : admin, démo, ou contrôle fait par l'appelant. La personne connectée vient
de `getSessionInvestor()`, jamais d'un identifiant reçu du navigateur. Une valeur
reçue du navigateur est vérifiée comme texte avant d'entrer dans une requête : un
objet y deviendrait un opérateur.

Connexion (code par email, mot de passe pour l'admin) : `docs/emails-auth.md`.
Ce que lit et écrit Yao passe par `/api/yao` : `docs/yao.md`.

# Projets Supabase interdits

Le portail n'utilise plus Supabase. S'il reste un jeton de compte dans
l'environnement, il ouvre d'autres projets, qui ne relèvent pas de ce dépôt :
Paloneo (`anecaqvesjjkfmieuqkl`), Gakpe's Project (`ebvhusfooqjgcvyyrkin`) et
Minah_OS (`rguyocqjdmhzxzuehlha`). Ne pas les lister, lire, modifier ou
supprimer, ne pas toucher aux réglages de l'organisation ni à la facturation.

Exception accordée par Julien le 25/09/2026, **ponctuelle et en lecture
seule** : lire les emails de `fundraising_prospects` dans Minah_OS pour
alimenter les pré-approuvés du portail. Fait ce jour-là, 132 adresses. Toute
nouvelle lecture de Minah_OS demande un nouvel accord explicite.

# Langage visuel de la zone investisseurs

Conventions arrêtées le 11/09/2026 sur l'accueil et la fiche « La levée en
cours », étendues le 14/09/2026 à « Pourquoi Minah ? », à la note de marché et
au business model, puis à la term sheet Kupanda, au track record, au
go-to-market et à l'équipe (PR 48). Le 08/10/2026, la data room de niveau 2 a
suivi : la roadmap technique (largeur `max-w-5xl`, sections numérotées, plus de
police à empattements), la gestion du risque (section « La cascade de
protection » à picto, intitulés en casse normale) et les scénarios de sortie.
La cap table interactive a suivi le 25/11/2026 (HTML autonome servi en
iframe, voir plus bas où il vit). Les fiches en pause (go-to-market
de niveau 2, roadmap écosystème) ne sont pas alignées. Pour toute fiche nouvelle, s'y conformer plutôt que
d'inventer un traitement de plus.

## Titres

| Niveau | Traitement |
|---|---|
| En-tête de fiche | Carte `rounded-xl border border-foreground/10 bg-white/60 px-6 py-9 text-center`, titre `text-3xl font-semibold tracking-tight`, filet `h-[3px] w-10 rounded-full bg-brand` dessous |
| Titre de section | Pastille (picto ou numéro) + libellé `text-2xl font-semibold leading-tight tracking-tight` |
| Titre de carte | `text-sm font-semibold`, casse normale |

Pastille numérotée : `grid h-9 w-9 place-items-center rounded-lg bg-brand/10
font-mono text-sm font-semibold text-marsala`. En `h-6 w-6` et `text-[11px]`
dans les listes de la data room.

Les titres de section passent par `SectionTitle`
(`src/app/investors/docs/[slug]/section-title.tsx`) : pastille orangée
`h-9 w-9` en marsala, `icon` pour un picto au trait (définis dans le même
fichier), `n` pour un numéro. Picto quand la fiche se lit comme un raisonnement
(Pourquoi Minah, business model, term sheet), numéro quand elle se lit comme
une suite de chapitres (la levée, la note de marché, le track record, le
go-to-market). La levée et la note de marché ont encore leur propre copie du
titre numéroté : les rebrancher sur `SectionTitle` en passant dessus. Choisir
un nouveau picto sur une planche de variantes, pas au jugé ; le picto
« document » de la term sheet a été posé sans planche.

L'en-tête encadré est géré par `framedHeader` dans `page.tsx` : la levée,
Pourquoi Minah, la note de marché, le business model, la term sheet, le track
record, le go-to-market, l'équipe, la gestion du risque, les scénarios de
sortie. La catégorie s'affiche sous le titre
(`headerCategory`), sauf quand elle répète le titre (« Business model » sous
« Business model Minah », « Kupanda » sous « Term sheet Kupanda », et de même
pour le track record, le go-to-market et l'équipe). Le chapô d'une fiche
encadrée vient sous l'en-tête, en 15 px ; sur l'équipe, fiche très large, il
reste dans une colonne `max-w-3xl`. Les titres en question finissent par « ? » en base
(« Pourquoi Minah ? », avec espace insécable en français).

Un titre de section ne porte pas de sous-titre. L'intitulé numéroté suffit,
les phrases d'accroche du type « Où en est le tour. » ont été supprimées.

L'en-tête de fiche ne répète pas la catégorie. Sur une fiche à double titre
(« Pourquoi la dette » et « Pourquoi maintenant » sur la note de marché), le
titre passe devant et la catégorie derrière.

**Les petites majuscules espacées sont bannies** comme traitement de titre
(`text-[10px] font-semibold uppercase tracking-[0.14em]` et ses variantes).
Il en reste une trentaine dans les autres fiches, à convertir en titre de
carte au fil des passages. Attention : certaines sont des étiquettes de
graphique ou de légende, pas des titres, et gardent leur traitement propre.

## Pastilles et cadres

Les pastilles `rounded-full` sont **réservées aux statuts**. Jamais deux
familles de pastilles sur une même ligne : le rôle d'un souscripteur et son
statut en pastilles côte à côte rendaient la ligne illisible, le rôle est
repassé en texte simple.

Cadre blanc `border-foreground/10 bg-white/50` pour le contenu accessible,
cadre gris `border-neutral-300/70 bg-neutral-200/40` pour le contenu
verrouillé. Un contenu débloqué repasse en blanc. Un fond grisé décoratif (fin
de papier, rapports de référence) reste plus clair que ce gris :
`bg-foreground/[0.03]`.

**Pas de carte dans une carte**, et **pas de liseré gauche** (`border-l-[3px]`)
pour signaler une citation ou un chiffre : Hervé les a refusés. Une sous-partie
d'une carte devient un second `SectionTitle` dans la carte.

Citations : carte blanche encadrée, texte en encre, guillemets en `text-brand`
dans la ligne, avec espaces insécables (`«\u00a0…\u00a0»` en français, “…” en
anglais). Chiffre mis en avant : centré, entre deux filets courts, ou dans un
bandeau `border-y` avec séparateurs verticaux. Une grille de chiffres qui porte
des précisions (chiffres consolidés du track record) garde ses cases jointives
(`gap-px` sur fond `bg-foreground/10`), chaque précision dans sa case : Hervé
a préféré ce format à un bandeau avec précisions renvoyées en note. Une phrase
de clôture qui ne cite personne prend la carte blanche des citations, sans
guillemets.

Une rangée de cartes dont les textes ont des longueurs très inégales laisse des
cartes à moitié vides : passer en colonnes séparées par des filets (`border-y`
et séparateurs verticaux, chemin vers 100 M€ du go-to-market). Une grille à
deux colonnes au nombre de cartes impair : la dernière prend toute la largeur.

Les pastilles arrondies restant réservées aux statuts, un lien ou un bouton
prend des angles `rounded-lg` (liens vers les fonds du track record, bouton du
bandeau photos du go-to-market).

Corps de texte des fiches en `text-[15px] leading-[1.8] text-neutral-700`,
texte secondaire en `text-sm`. Pas de police à empattements dans les fiches.
Espaces insécables entre un nombre et son unité (« 8 % », « 5,1 Md $ »).

## Couleur

**L'orange de marque ne passe pas en texte sur fond clair.** `--brand`
(#f26404) donne 2,68 de contraste sur la pastille claire et 2,75 sur un fond
orangé à 10 %, en dessous du plancher WCAG AA large de 3,0. La combinaison
validée est le chiffre en `text-marsala` sur `bg-brand/10`, à 11,42.

Calculer le ratio avant de proposer une couleur, pas après.

Exception assumée : les valeurs de la term sheet Kupanda sont en `text-brand`,
en 15 px sur carte blanche (3,07, sous le seuil AA de 4,5). Hervé l'a choisi
en connaissance de cause le 14/09/2026, face à un orange assombri `#c2410c` à
5,00. Ne pas en faire une règle pour les autres fiches.

Autre exception, choisie par Hervé le 08/10/2026 : sur la cascade de risque,
l'orange revient sur le filet et le point des en-têtes de colonnes (Niveau,
Déclencheur, Protection), le texte restant en encre. En texte, cet orange
donnait 2,87. Le picto « couches » de la cascade a été posé sans planche.

Le texte en `text-neutral-400` échoue aussi (2,29 sur le fond) : `neutral-500`
est à 4,31, `neutral-600` à 7,11. Préférer `neutral-600` pour le texte
secondaire en 14 px et moins.

Le CSS du projet pose qu'il n'y a **qu'une seule tache orange par écran**
(halo du layout). Le filet de l'en-tête de fiche en est une seconde : en tenir
compte en généralisant l'en-tête à toutes les fiches.

## Détails qui ont déjà mordu

- Un lien sortant dont le libellé se termine par une flèche doit être
  `whitespace-nowrap`, sinon la flèche se détache seule en fin de ligne.
- Le titre et la catégorie d'une fiche viennent de la table `documents`, pas
  du code. Sur une fiche on masque leur affichage, on ne les supprime pas :
  ils servent aussi à la liste de la data room.
- Un variant Tailwind ne s'applique pas à une classe CSS maison. `sm:ma-classe`
  ne génère rien, il faut une media query dans `globals.css`.
- Dans une media query qui redéfinit un état animé, redéclarer l'état ouvert
  après l'état fermé : à spécificité égale, c'est l'ordre qui tranche.
- Un contenu qui change au survol doit garder une hauteur fixe (variantes
  empilées dans une même cellule de grille, seule l'active visible). Sinon la
  mise en page bouge sous la souris, le survol se perd et clignote en boucle :
  c'est arrivé sur la carte des taux de la note de marché.
- Une section pleine largeur (`w-screen`) passe sous le fil d'Ariane de la
  note : lui poser `data-note-dark` pour qu'il bascule en clair, et aligner
  son contenu sur `max-w-5xl`.
- Marqueur SVG avec `orient="auto"` : dessiner la pointe vers la droite.
  Dessinée dans le sens du trait, elle tourne deux fois et tombe de côté.
- Le chapô de la note de marché et de Pourquoi Minah vit dans le code, pas en
  base : la base est la production, un texte modifié y part en ligne aussitôt.
  Celui de l'équipe, lui, est en base.
- Portraits de l'équipe : la carte a une hauteur fixe au large, le panneau du
  profil doit tenir dedans. Mesurer au survol la hauteur du contenu contre celle
  de la carte, pour chacun des trois : celui de Coralie débordait à 1440 px, il
  tient depuis la PR 48 à partir de 1 150 px et déborde encore en dessous.
- Le go-to-market est une fiche de niveau 2 : une session démo de niveau 1
  tombe sur une 404.
- Une pastille posée sur une ligne de frise : `bg-brand/10` est translucide,
  la ligne se voit à travers le numéro. Mettre la pastille sur un fond opaque
  (`bg-background`), comme sur la frise des sorties financières.
- Fiches en pause (`UNAVAILABLE_SLUGS`, aucune depuis la réouverture de la cap
  table au niveau 2 le 25/11/2026) : elles répondent 404 en démo et aux
  investisseurs, mais s'ouvrent aux admins (Julien, Hervé, Coralie), même sans
  compte investisseur : c'est ainsi que l'équipe les relit avant ouverture.
  `/api/captable` suit la même règle. Une fiche en pause listée dans
  `DEMO_OPEN_SLUGS` s'ouvre en plus à toute session démo, marquée « Brouillon,
  visible en démo ». En local seulement, `/api/dev-preview?...&paused=1` (cookie
  `minah_preview_paused=1`) les ouvre dans une session démo.
- Roadmap technique en vue d'ensemble : six colonnes de période, 126 px
  minimum chacune pour tenir dans `max-w-5xl` sans défilement horizontal.
- Due diligence Kupanda : ses textes suivent la dataroom Kupanda du front
  (`minah-front-v0.1`), un chiffre qui change se change aux deux endroits. Ses
  documents (titres, niveaux, liens DocSend) vivent dans `app_settings`, clé
  `kupanda_documents`, jamais dans le code : le dépôt est public et un lien de
  niveau 2 ne doit pas partir vers une personne de niveau 1.
- Kupanda 1 ferme le 1er décembre 2026 : la fiche bascule seule le 2
  (`isK1Closed`). En local, `/api/dev-preview?...&k1=closed` montre cet état,
  `&level=1&onboarding=<adresse>` la vue d'une personne de niveau 1.
- Cap table interactive (« Equity story ») : son HTML, son moteur et ses
  textes ne sont **pas dans le dépôt**, qui est public ; c'est la table de
  capitalisation de la société. Ils vivent dans `app_settings`, clé
  `captable_html`, et `/api/captable` les sert. Copie de travail :
  `.private/captable.html` (ignorée par git, servie en priorité par
  `next dev`), synchronisée par `node scripts/captable.mjs pull | push |
  status` ; `push` met la fiche en ligne aussitôt. Ne pas recopier ses
  chiffres, ses termes ni ses noms dans le code, les commits ou ce fichier.
  L'ancienne version du fichier reste dans l'historique git.
- La même fiche, côté forme : Julien a demandé une page courte, la frise puis
  une seule section qui détaille l'étape cliquée, la barre entre fondateurs et
  la cap table fully diluted. Elle est bilingue (`tr(fr, en)` dans le fichier,
  langue injectée par la route) : tout texte ajouté pour les investisseurs
  s'écrit dans les deux langues. Ce qui est interne (panneau des hypothèses,
  notes de travail) est balisé `interne:début` / `interne:fin`, et la route le
  retire du HTML servi aux investisseurs : écrire la fiche pour eux, garder nos
  explications dans ces balises.
- Sa mise en page (Julien, 25/11/2026, après un essai d'Hervé le même jour
  avec les étapes dans la marge de la page et le détail à côté du graphique) :
  une colonne centrée ; le chapô en tête, puis le graphique, seul, et les étapes
  juste dessous ; ensuite l'explication de l'étape choisie (son titre, sans
  fond ; au Seed, le curseur de valorisation à sa droite ; puis son détail, la
  barre entre fondateurs et la cap table fully diluted) ; la simulation de
  ticket en dernier, seule et centrée, au Seed seulement. Les étapes sont dans la fiche, plus dans la page : `captable.tsx`
  ne rend que le cadre. La fiche fige encore la hauteur de l'en-tête d'étape et
  de la légende du graphique sur l'étape la plus longue, pour que le graphique
  ne bouge pas d'une étape à l'autre.
- Business plan (« Revenus, cash et runway », ouvert au niveau 2 depuis le
  02/12/2026) : ses
  chiffres ne sont **pas dans le dépôt** non plus. Ils vivent dans
  `app_settings`, clé `business_plan` ; `calc.ts` recalcule tout ce que la fiche
  affiche. Copie de travail : `.private/business_plan.json` (ignorée par git,
  lue en priorité par `next dev`), synchronisée par `node
  scripts/business-plan.mjs pull | push | status` ; `push` met la fiche en ligne
  aussitôt. Depuis le 02/12/2026, ces chiffres sont des estimations de l'équipe
  posées en séance, plus le fichier Excel de septembre : revenus, dépenses et
  trésorerie doivent rester cohérents entre eux (la trésorerie encaisse aux
  échéances de coupons, tous les six mois). Un champ nouveau dans les données
  demande le code qui le lit : pousser le code, attendre le déploiement, puis
  `push` des données. La section « Où est le risque » est masquée (`SHOW_RISK`).
- `divide-y` de Tailwind 4 pose le filet **sous** chaque ligne, plus au-dessus :
  pour le retirer entre deux lignes, c'est `!border-b-0` sur la première.

## Voix éditoriale

Les anti-patterns d'écriture IA sont dans
`~/Documents/VIBE/3_CONTENT/LINKEDIN/VOICE_GUIDE.md`, pas dans le brandbook,
qui ne traite que du visuel. À appliquer sur toute copie destinée aux
investisseurs : pas de « ce n'est pas X, c'est Y », pas de concepts inventés
du type « Dimension impact : », pas de participiales empilées, pas de
superlatifs non justifiés.
