# TourniFoule

**TourniFoule** est un jeu web construit avec React, TypeScript et Vite. Le jeu inclut un classement partagé entre tous les joueurs qui utilisent la même adresse de site.

## Lancer le jeu en local

Node.js 22 ou plus récent est recommandé.

```bash
npm ci
npm run dev
```

Le serveur de développement démarre sur `http://localhost:5173` et fournit aussi l'API du classement.

## Vérifier et construire

```bash
npm test
npm run build
npm start
```

Le serveur de production écoute sur le port fourni par l'hébergeur (ou le port 3000 par défaut). Le jeu et son API doivent être servis par **le même service** afin que le classement fonctionne.

## Publication sur Render

Le dépôt contient un fichier `render.yaml` prêt pour Render :

1. Ouvre [Render](https://render.com/) et connecte le compte GitHub qui possède ce dépôt.
2. Choisis **New → Blueprint** puis sélectionne `RedHabile/Tourne-foule`.
3. Vérifie la configuration proposée avant de confirmer le déploiement.
4. Render construit le jeu, lance les tests et démarre le serveur. L'adresse publique du service devient l'adresse du jeu.

Le classement utilise un disque persistant monté dans `/var/data`. Le Blueprint demande donc une instance Render payante compatible avec les disques persistants. **Ne valide aucun abonnement ni paiement sans l'accord d'un parent ou responsable légal.** Le dépôt n'active pas de service ni de paiement automatiquement.

## Pourquoi pas GitHub Pages ?

GitHub Pages héberge des fichiers statiques. TourniFoule a également besoin de son serveur Node.js pour `/api/classement` et de stockage persistant pour les records. Publier uniquement le dossier `dist` ferait fonctionner l'interface, mais pas le classement partagé.

## Données et classement

- Les records sont enregistrés dans le fichier défini par `LEADERBOARD_FILE` (par défaut `.data/leaderboard.json`).
- En production, le Blueprint définit `LEADERBOARD_FILE=/var/data/leaderboard.json` sur le disque persistant.
- Le pseudo, le record local et le jeton privé du profil sont conservés dans le navigateur du joueur.
- Le classement public ne contient pas les jetons privés.
- Le classement est un classement de confort, pas un système anti-triche : le moteur du jeu fonctionne dans le navigateur.

## Vérifications automatiques

GitHub Actions exécute les tests du classement, vérifie les types TypeScript et construit le jeu à chaque proposition de modification et à chaque mise à jour de `main`.
