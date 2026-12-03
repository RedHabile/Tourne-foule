# CrowdRush

Jeu web de gestion de foule construit avec React, TypeScript et Vite. Fais tourner les portiques, accueille les visiteurs et développe ton magasin. Le classement en ligne utilise **Supabase** (base PostgreSQL + Edge Function). Le site du jeu est un simple site statique, publiable gratuitement sur Cloudflare Pages ou un hébergeur équivalent.

## Développement local

```bash
npm ci
npm test
npm run dev
```

En local, le serveur Node conserve une petite API de développement et enregistre les scores dans `.data/leaderboard.json`. En production, le navigateur communique directement avec l'Edge Function Supabase.

## Classement en ligne

Le projet Supabase utilisé est **bullet-echo** (`wljkszykftuxujctxbmr`), indépendant de Spike Protocol.

- Edge Function déployée : `tournifoule-leaderboard`
- Endpoint : `https://wljkszykftuxujctxbmr.supabase.co/functions/v1/tournifoule-leaderboard`
- Schéma SQL appliqué : `supabase/migrations/20261202214000_tournifoule_leaderboard.sql`
- Configuration publique du navigateur : `src/supabaseConfig.ts`

La clé présente dans `src/supabaseConfig.ts` est une clé **publishable** conçue pour être utilisée dans le navigateur. Ne jamais ajouter une clé `secret` ou `service_role` au code du jeu.

La table du classement et la table de limitation sont protégées par RLS et ne sont pas directement accessibles aux visiteurs. Seule l'Edge Function utilise la clé serveur côté Supabase. Les jetons des appareils sont hachés avant d'être enregistrés en base.

Le classement conserve le meilleur score par appareil et affiche les 50 meilleurs. Les écritures sont limitées à 36 requêtes par minute et par jeton. Comme les scores sont calculés dans le navigateur, cette protection limite les abus simples mais ne constitue pas un système anti-triche inviolable.

## Publication gratuite du site

1. Relier le dépôt GitHub `RedHabile/Tourne-foule` à Cloudflare Pages.
2. Choisir le déploiement d'un site **statique**.
3. Commande de build : `npm run build`.
4. Dossier de sortie : `dist`.
5. Ne créer aucune base D1 et ne configurer aucun binding Cloudflare. Le classement est géré par Supabase.

À chaque mise à jour de la branche `main`, Cloudflare Pages reconstruira automatiquement le site.

## Vérifications

```bash
npm test
npx tsc --noEmit
npm run build
deno check supabase/functions/tournifoule-leaderboard/index.ts
```

Les quotas gratuits de Supabase et de l'hébergeur s'appliquent et peuvent évoluer. Ne configurez aucun moyen de paiement sans l'accord d'un parent.