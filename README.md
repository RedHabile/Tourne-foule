# TourniFoule

Jeu web construit avec React, TypeScript et Vite. Le classement en ligne utilise **Cloudflare Pages Functions + D1** afin de pouvoir publier le jeu avec les offres gratuites de Cloudflare.

## Développement local

```bash
npm ci
npm test
npm run dev
```

Le serveur Node local continue de fournir l'API du classement et d'enregistrer les scores dans `.data/leaderboard.json`.

## Préparer le classement Cloudflare gratuit

1. Créer un compte Cloudflare avec l'accord d'un parent si nécessaire.
2. Dans **Workers & Pages**, créer une application **Pages** reliée au dépôt GitHub `RedHabile/Tourne-foule`.
3. Choisir le framework **Vite**, la commande de build `npm run build` et le dossier de sortie `dist`.
4. Dans **Storage & databases > D1 SQL Database**, créer une base nommée `tourne-foule-db`.
5. Ouvrir la console SQL de cette base et exécuter le contenu de `migrations/0001_leaderboard.sql`.
6. Dans les paramètres du projet Pages, ouvrir **Settings > Functions > D1 database bindings** et ajouter une liaison :
   - Variable name : `DB`
   - D1 database : `tourne-foule-db`
7. Relancer un déploiement Pages.

Les fonctions dans `functions/api` exposent automatiquement `/api/classement` et `/api/classement/me`. Le jeu conserve la même adresse d'API et n'a donc pas besoin d'un changement côté navigateur.

## Vérifications

```bash
npm test
node --check functions/_lib/leaderboard.js
node --check functions/api/classement.js
node --check functions/api/classement/me.js
npx tsc --noEmit
npm run build
```

Les quotas de l'offre gratuite Cloudflare s'appliquent. Ils peuvent évoluer et ne constituent pas une garantie de disponibilité illimitée. Ne configurez aucun moyen de paiement sans l'accord d'un parent.
