# SurfTrack (nom provisoire)

Application web progressive (PWA) réalisée pendant **La Nuit de l’Info 2026** pour le défi de **Surfrider Foundation Europe**.

Les surfeurs testeurs de Surfrider remplissent aujourd’hui un **formulaire papier** après chaque session (date, durée, spot, pollution visible…). SurfTrack le remplace : **une session se note en moins de 15 secondes**, même sans réseau, et les données remontent automatiquement à Surfrider pour soutenir le suivi de la qualité des eaux côtières toute l’année.

## Fonctionnalité 1 – Noter une session

- Deux modes : chronomètre (« Je pars surfer ») ou saisie après coup (« J’ai surfé »).
- Spot proposé automatiquement par GPS (liste de spots du Pays basque et des Landes).
- Pas de compte : un pseudo suffit, un identifiant anonyme est créé sur le téléphone.
- Détails facultatifs : pollution observée, fréquentation du spot, produits utilisés.
- Hors ligne d’abord : tout est enregistré sur le téléphone puis synchronisé avec Supabase.

## Stack

React + Vite + TypeScript · vite-plugin-pwa · Dexie (IndexedDB) · Supabase (Postgres) · déploiement Vercel ou Netlify. Uniquement des technologies libres et gratuites.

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
```

## Variables d’environnement

| Variable | Rôle |
|---|---|
| `VITE_SUPABASE_URL` | URL du projet Supabase |
| `VITE_SUPABASE_ANON_KEY` | Clé publique « anon » |

Le fichier `.env` n’est **jamais** commité. Sur Vercel/Netlify, ajouter ces variables dans les réglages du projet.

## Base de données (Supabase)

1. Créer un projet sur [supabase.com](https://supabase.com) (offre gratuite).
2. Ouvrir **SQL Editor**, coller tout le contenu de [`supabase/schema.sql`](supabase/schema.sql) et cliquer sur **Run**. Le script peut être relancé sans risque.
3. Copier l’URL du projet et la clé `anon` (Project Settings → API) dans `.env`.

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
