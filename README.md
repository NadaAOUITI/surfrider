# SurfTrack (nom provisoire)

Application web progressive (PWA) réalisée pendant **La Nuit de l’Info 2026** pour le défi de **Surfrider Foundation Europe**.

Les surfeurs testeurs de Surfrider remplissent aujourd’hui un **formulaire papier** après chaque session (date, durée, spot, pollution visible…). SurfTrack le remplace : **une session se note en moins de 15 secondes**, même sans réseau, et les données remontent automatiquement à Surfrider pour soutenir le suivi de la qualité des eaux côtières toute l’année.

## Fonctionnalité 1 – Noter une session

- Deux modes : chronomètre (« Je pars surfer ») ou saisie après coup (« J’ai surfé »).
- Spot proposé automatiquement par GPS (liste de spots du Pays basque et des Landes).
- Pas de compte : un pseudo suffit, un identifiant anonyme est créé sur le téléphone.
- Détails facultatifs : pollution observée, fréquentation du spot, produits utilisés.
- Hors ligne d’abord : tout est enregistré sur le téléphone puis synchronisé avec Supabase.

### Parcours

1. **Premier lancement** : pseudo, activité, accord de partage avec Surfrider.
2. **Accueil** : « J’ai surfé » (saisie après coup) ou « Je pars surfer » (chrono), dernière session, état de synchronisation.
3. **Chrono** : l’heure de départ est enregistrée sur le téléphone, le chrono survit à la fermeture de l’application. Au-delà de 5 h, l’application demande « Tu as oublié d’arrêter ? ».
4. **Saisie rapide** : spot détecté par GPS, date, début, fin (fin = maintenant, début = maintenant − durée habituelle). Minimum : **2 touches** depuis l’accueil.
5. **Détails (facultatif)** : pollution observée (avec intensité), fréquentation, produits utilisés, « Comme la dernière fois ».
6. **Confirmation** : résumé + emplacement réservé `<RewardSlot />` pour un futur mini-jeu.

### Contrôles de cohérence (jamais bloquants)

Règles dans [`src/lib/flags.ts`](src/lib/flags.ts) (fonctions pures, testées). En cas d’anomalie, l’application prévient, propose une correction, et si l’utilisateur garde ses valeurs, la session est enregistrée avec le signalement dans `flags`.

| Règle | Signalement | Affichage |
|---|---|---|
| fin ≤ début | `end_before_start` | avertissement + correction proposée |
| durée > 5 h | `long_duration` | « Tu es sûr ? » + correction proposée |
| début dans le futur | `future_start` | avertissement + correction proposée |
| GPS à plus de 2 km du spot choisi | `gps_far_from_spot` | silencieux |
| chevauche une autre session | `possible_duplicate` | avertissement |
| un compteur > 500 | `crowd_outlier` | avertissement |

## Fonctionnalité 2 – Conditions de surf

- **Accueil** : une carte « conditions » pour le spot favori (sinon le plus proche) : note, houle, vent (offshore / onshore / side-shore), marée, température de l’eau.
- **Fiche spot** : maintenant, heure par heure aujourd’hui, 3 prochains jours, marée, et « Comment est calculée cette note ? ».
- **Favoris** : étoile sur chaque spot (stockés sur le téléphone).
- **Conditions jointes aux sessions** : à l’enregistrement, un instantané des conditions (heure la plus proche du début) est ajouté à la session ; s’il n’est pas disponible hors ligne, il est complété à la prochaine synchronisation (sessions des 2 derniers jours).
- **Hors ligne** : les prévisions sont mises en cache 30 min par spot ; affichage « Hors ligne · mis à jour il y a X min ».

### Note de surf (1 à 5)

Départ à 1, puis : +1 houle entre 0,6 et 2,5 m · +1 période ≥ 9 s · +1 de plus si période ≥ 12 s · +1 vent offshore ou < 12 km/h · −1 vent onshore > 25 km/h. Bornée entre 1 et 5 : 4–5 « Bon », 3 « Moyen », 1–2 « Faible ». Pour les 3 prochains jours, c’est la meilleure note entre 7 h et 20 h.

### Alerte pluie

Cumul de pluie des 48 dernières heures : ≥ 10 mm alerte orange, ≥ 20 mm alerte rouge (risque de pollution après fortes pluies). *Indication, pas une mesure officielle.* Les marées sont estimées par un modèle, à titre indicatif.

### Données

Prévisions fournies par [Open-Meteo](https://open-meteo.com) (API Marine et Météo), sous licence **CC BY 4.0** — appelées directement depuis le téléphone, sans clé. La houle est lue à un point au large (`forecast_lat/lng`), le vent et la pluie sur la plage.

## Fonctionnalité 3 – Espace Surfrider

Page publique **`/surfrider`** (sans connexion, lien discret en bas de l’accueil) qui transforme les sessions en arguments pour une surveillance de la qualité de l’eau **toute l’année** (aujourd’hui, elle n’est obligatoire qu’en été).

- **Bandeau plaidoyer** : part des sessions et des heures d’exposition hors de la saison de surveillance (15 juin – 15 septembre, constante `MONITORING_SEASON` dans `src/lib/stats.ts`).
- **Chiffres clés** : sessions, temps d’exposition total (bouton « Vérifier ce chiffre », futur *Data Detective*), surfeurs actifs, % de sessions avec pollution, durée moyenne, et « N sessions signalées » (types d’anomalies au survol).
- **Carte** Leaflet + OpenStreetMap : un cercle par spot (taille et nombre = sessions, couleur = taux de pollution), tableau des spots à côté.
- **Graphiques** (Chart.js) : sessions par mois (saison de surveillance en jaune), types de pollution, produits utilisés, exposition par spot. Valeurs écrites sur les barres et tableau de données sous chaque graphique.
- **Pluie × pollution** : % de sessions avec pollution après ≥ 10 mm de pluie sur 48 h, contre temps sec (sessions sans conditions exclues de cette comparaison seulement).
- **Filtres** : période (30 jours, 3 mois, 12 mois, tout, dates), spots, activité, et « Inclure les données de démonstration ». Tout suit les filtres, export compris.
- **Export CSV** anonymisé : UTF-8 avec BOM, séparateur `;`, virgule décimale, en-têtes en français, conditions et pollution à plat. Aucun pseudo ni identifiant utilisateur : chaque surfeur est remplacé par un pseudonyme haché stable (`S-…`).

Les données viennent de la vue Supabase `dashboard_sessions` (migration 003), qui n’expose ni pseudo, ni identifiant utilisateur, ni identifiant d’appareil, ni position GPS. Tous les calculs sont des fonctions pures testées (`src/lib/stats.ts`, `src/lib/csv.ts`).

### Données de démonstration

[`supabase/seed/demo_seed.sql`](supabase/seed/demo_seed.sql) : 40 surfeurs fictifs et 305 sessions sur 12 mois (plus de sessions l’été mais beaucoup hors saison, week-ends plus chargés, pollution plus fréquente après la pluie, crème solaire surtout l’été), avec quelques anomalies volontaires pour une future fonctionnalité : 2 doublons exacts, 1 fin avant le début, 1 session de 11 h, 1 session sans fin. Toutes les lignes ont `is_demo = true`.

Le fichier est généré par `node scripts/generate-demo-seed.mjs [AAAA-MM-JJ]` (date du dernier jour, résultat identique à chaque exécution). Pour supprimer la démo :

```sql
delete from public.sessions where is_demo;
delete from public.users    where is_demo;
```

## Défi Capgemini « Casse-site » – Nettoie le spot

Casse-briques où **chaque brique est un vrai signalement de pollution** déclaré par les surfeurs
sur un spot (`sessions.pollution`, vue `dashboard_sessions`, données de démo incluses).
Casser les briques = nettoyer le spot. La planche est une planche de surf, la balle une goutte d’écume.

- **URL** : `/app/nettoie` (spot le plus signalé), `/app/nettoie/<spotId>`, `/app/nettoie/tempete`.
  Aucun profil requis : un examinateur peut ouvrir le lien directement.
- **Données → briques** : une brique par observation (60 max, les plus récentes). Moins de 12 :
  complété par les spots les plus proches (niveau « Région », 24 briques). Aucune donnée : « Niveau d’exemple ».
  En ligne : Supabase (mis en cache dans Dexie) ; hors ligne : cache + sessions du téléphone.
  Chaque brique cassée affiche sa source : « Signalé le 12/11 · gravité 2 ».
- **Types** : Déchets (1 coup) · Film huileux (2 coups, ralentit la balle 3 s) · Mousse (2 bulles à
  attraper) · Couleur de l’eau (tache à l’écran 2 s) · Odeur (ondulation) · Animaux morts (brique grise
  « ? », non graphique). Gravité 2/3 : +1/+2 coups (fissures).
- **Mécaniques** : angle selon le point d’impact sur la planche, houle (la planche ondule, désactivable),
  bonus Wax / Houle (2ᵉ balle) / Bouée (vie), 3 vies, combo ×8, record par spot.
- **Vagues courtes** (démo rapide) : 20 déchets max pour la 1ʳᵉ vague, 16 pour les suivantes.
- **L’eau se nettoie** : eau trouble brun-olive et sable terne au départ → turquoise limpide et sable doré
  à mesure que la vague avance ; au-delà de 75 %, algues et poissons apparaissent sous la surface (ils
  fuient quand la vague du surfeur passe).
- **3 vagues** : Marée calme (le spot choisi) → Courant fort → Marée noire (les spots voisins les plus
  proches, toujours de vrais signalements ; sinon « Les déchets reviennent ! »). Vitesse de base selon
  l’écran, +1 % par touche et +0,3 %/s (plafond ×1,85), un peu de répit après une vie perdue ou une
  vague. À partir de la vague 2 le mur descend lentement ; en Marée noire le pétrole résiste un coup de plus.
  Score multiplié par le numéro de vague. Une vague est gagnée à 85 % de pollution nettoyée : un surfeur
  souriant passe sur une grosse vague qui emporte le reste (son de vague synthétisé), puis le joueur
  choisit « Vague suivante » ou « Terminer ».
- **Cœurs et bonus** : 3 cœurs (le cœur perdu se brise) ; 1 déchet sur 5 lâche une bulle bonus :
  🫧 Multi-Écume (3 balles), 🛹 Longboard (planche +45 % pendant 10 s), ❤️ Cœur (max 3).
- **Lien jeu ↔ appli** : une vague gagnée marque son spot dans `localStorage` (`ecume_cleaned_spots`) ;
  la liste des spots et la page du spot affichent alors « 🟢 Spot assaini via le jeu « Nettoie le spot » »
  (progression du jeu, pas la qualité réelle de l’eau).
- **Record et classement** : bouton 🏆 dans la barre du jeu (met en pause) et sur l’écran d’accueil ; record en direct dans la barre du haut ; en fin de partie, top 4 des parties
  jouées sur ce téléphone avec des pseudos anonymes (« Surfeur #402 », « Gardien La Piste »…), stocké en
  local, aucun nom demandé.
- **Visuel** : vue d’en haut d’un vrai spot (houle qui roule vers la plage, écume qui monte et descend
  sur le sable), vraies bouteilles, nappes irisées, mousse, eau trouble, nuage d’odeur ; planche de surf
  qui s’incline, goutte d’écume avec traînée.
- **Encouragements** : « Bien joué ! », « Tube parfait ! ×8 », « La moitié ! L’eau s’éclaircit »,
  « Dernier déchet ! », « Pas grave, on y retourne ! »… 2 messages max à l’écran, jamais devant la balle.
- **Finitions** : particules, secousse, ondes d’eau propre, sons Web Audio (coupables), fond qui passe
  de trouble à turquoise, `prefers-reduced-motion` respecté, pause (bouton, Échap/P, onglet masqué).
- **Mode Tempête « L’Insubmersible Écume »** : la vraie page d’accueil devient la coque d’un paquebot.
  Chaque mot, bouton et le logo sont des briques ; quand la moitié d’un bloc (titre, paragraphe, boutons…)
  est cassée, le bloc entier se fissure, se détache comme une dalle rigide, tombe dans la mer déchaînée
  en bas de l’écran (gerbe d’écume, son d’impact, secousse), se cabre à 35–50° et coule (bulles). L’eau
  monte à mesure que le site sombre. À 85 %, le reste de la page se cabre à 40° et glisse sous les
  vagues, puis un canot de sauvetage affiche le bilan (score, record, Rejouer). Un quatuor joue sur un
  radeau (« Ce fut un honneur de coder avec vous. »). Musique originale synthétisée en Web Audio
  (motif de 4 s au premier naufrage, final de 7 s avec corne de brume), une seule mélodie à la fois,
  coupée en 0,15 s par la pause, le son coupé ou la sortie. Balle bouée orange et blanche, 6 dalles
  animées max (transform GPU). « Remettre le site en état » recharge la page.
- **Entrées** : carte sur l’écran de confirmation de session, bouton sur chaque fiche spot, menu de l’app.
- Code : `src/game/` (`level.ts` testé, `engine.ts`, `draw.ts`, `audio.ts`, `Nettoie.tsx`, `Tempete.tsx`).
  `?debug` expose le moteur (`window.__engine`) pour les tests automatisés.

## Stack

React + Vite + TypeScript · vite-plugin-pwa · Dexie (IndexedDB) · Supabase (Postgres) · Leaflet (BSD-2) + tuiles OpenStreetMap · Chart.js + react-chartjs-2 (MIT) · déploiement Vercel ou Netlify. Uniquement des technologies libres et gratuites.

## Lancer le projet

Prérequis : Node.js 20 ou plus récent.

```bash
npm install
cp .env.example .env   # puis renseigner l’URL et la clé anon Supabase
npm run dev            # http://localhost:5173
```

Autres commandes :

```bash
npm run build     # build de production dans dist/
npm run preview   # sert le build (le service worker PWA n’est actif qu’ici)
npm test          # tests unitaires : anomalies, note de surf, vent, marée, pluie, statistiques, CSV (Vitest)
npm run lint      # oxlint
```

Organisation du code : `src/screens` (écrans), `src/components` (boutons, puces, compteurs, cartes, badge), `src/lib` (règles, dates, GPS, libellés), `src/db` (Dexie, Supabase, synchronisation).

## Variables d’environnement

| Variable | Rôle |
|---|---|
| `VITE_SUPABASE_URL` | URL du projet Supabase |
| `VITE_SUPABASE_ANON_KEY` | Clé publique « anon » |

Le fichier `.env` n’est **jamais** commité. Sur Vercel/Netlify, ajouter ces variables dans les réglages du projet.

## Base de données (Supabase)

1. Créer un projet sur [supabase.com](https://supabase.com) (offre gratuite).
2. Ouvrir **SQL Editor**, coller tout le contenu de [`supabase/schema.sql`](supabase/schema.sql) et cliquer sur **Run**. Le script peut être relancé sans risque.
3. Exécuter ensuite, dans l’ordre, chaque fichier de [`supabase/migrations/`](supabase/migrations) (`002_feature2_conditions.sql` : orientation des spots, point de prévision, colonne `conditions` des sessions ; `003_feature3_dashboard.sql` : `is_demo`, fin de session facultative, vue `dashboard_sessions`). **Base existante : lancer chaque migration avant de déployer la fonctionnalité correspondante.** Optionnel : coller ensuite [`supabase/seed/demo_seed.sql`](supabase/seed/demo_seed.sql) pour les données de démonstration.
4. Copier l’URL du projet et la clé `anon` (Project Settings → API) dans `.env`.

Tables : `users`, `spots` (22 spots du Pays basque et des Landes pré-remplis), `sessions`.

### Fonctionnement hors ligne

Chaque enregistrement est d’abord écrit sur le téléphone (IndexedDB via Dexie) avec le statut `pending`, puis envoyé à Supabase au démarrage, au retour du réseau, après chaque enregistrement, et toutes les 30 s en cas d’échec. L’envoi utilise un *upsert* sur l’identifiant (généré sur le téléphone) : renvoyer une session ne crée jamais de doublon.

### Sécurité

Pas de comptes utilisateurs dans cette version : l’application utilise la clé publique `anon`. Le Row Level Security est activé mais, **pour le périmètre du hackathon**, il autorise la lecture, l’insertion et la modification à tout détenteur de cette clé (aucune suppression, spots de référence non modifiables). En production, il faudrait authentifier les appareils (par ex. Supabase Anonymous Sign-In) et limiter chaque utilisateur à ses propres lignes.

## Déploiement

- **Vercel** : importer le dépôt, framework « Vite » (configuration dans `vercel.json`).
- **Netlify** : importer le dépôt (configuration dans `netlify.toml`).

## Licence

Code publié sous licence **MIT** (voir [LICENSE](LICENSE)). Le logo est une création originale de l’équipe, publiée sous la même licence. Aucun asset soumis à droits.
