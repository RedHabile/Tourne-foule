# TourniFoule

Jeu web React/Vite avec classement partage entre les appareils qui ouvrent la meme URL.

## Lancement

```sh
npm install
npm run dev
```

Le serveur de developpement expose le jeu et `/api/classement` sur le port 5173. Pour jouer depuis un autre appareil sur le meme reseau, ouvre l'adresse IP de la machine qui fait tourner ce serveur, avec le meme port. Pour publier le jeu, utilise le serveur de production :

```sh
npm run build
npm start
```

Le serveur de production utilise le port 3000 par defaut, configurable avec `PORT`. Tous les appareils doivent acceder au **meme serveur**. Heberger seulement `dist/index.html` ne fournit pas l'API du classement.

## Donnees du classement

- Le serveur enregistre les records dans `.data/leaderboard.json`. En production, definis `LEADERBOARD_FILE` vers un fichier sur un volume persistant et fais tourner une seule instance du serveur par fichier.
- Le pseudo est obligatoire pour commencer une partie et s'enregistre automatiquement des qu'il est valide. Le pseudo, le record local et la cle privee du profil restent dans le navigateur, pour ce site. Effacer les donnees du site efface cette cle. La vue **Classement** permet de changer le pseudo ou de retirer le score public.
- Le tableau demarre vide. Seuls les joueurs avec un pseudo et au moins une admission comptee en jeu sont inscrits par l'application. L'admin exclut la partie. Les sauvegardes anterieures au classement gardent leur progression, mais doivent recommencer une partie pour se classer.
- Le classement trie par meilleur total d'admissions par profil, puis par ordre d'obtention du score en cas d'egalite. Aucun compte externe n'est necessaire. Les cles de profil protegent les enregistrements des autres joueurs ; le moteur reste cote client et ne peut pas certifier l'absence de triche par un client modifie.

Test de l'API, avec un fichier de test temporaire :

```sh
npm test
```