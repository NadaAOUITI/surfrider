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

## Déploiement

- **Vercel** : importer le dépôt, framework « Vite » (configuration dans `vercel.json`).
- **Netlify** : importer le dépôt (configuration dans `netlify.toml`).

## Licence

Code publié sous licence **MIT** (voir [LICENSE](LICENSE)). Le logo est une création originale de l’équipe, publiée sous la même licence. Aucun asset soumis à droits.
