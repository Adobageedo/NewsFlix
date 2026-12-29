# Déployer Prisme sur Vercel et Supabase

Le code et les migrations sont préparés. Aucun projet distant n’a été créé ou déployé depuis cette session. Ces étapes demandent un projet Supabase, un projet Vercel et leurs accès de déploiement.

## 1. Créer le backend Supabase

Depuis la racine du dépôt, avec la CLI officielle authentifiée :

```sh
supabase link --project-ref VOTRE_PROJECT_REF
supabase db push
supabase functions deploy admin --use-api
supabase functions deploy worker --use-api
```

Les migrations créent les tables, les RPC privées, les RLS et le bucket privé `prisme-imports`. Ne pas exposer le schéma `editorial` dans les paramètres API. La configuration des fonctions désactive leur vérification JWT automatique : `admin` vérifie le jeton avec Supabase Auth et le droit admin côté serveur ; `worker` exige son secret dédié.

`supabase db push` déploie uniquement les migrations SQL. Le message « Remote database is up to date » ne confirme pas le déploiement des fonctions. `--use-api` compile les fonctions côté Supabase sans demander Docker sur votre machine. `supabase/config.toml` déclare explicitement leur fichier partagé de dépendances `functions/deno.json`.

## 2. Définir les secrets serveur

Dans les paramètres des Edge Functions Supabase, configurer :

| Variable               | Valeur attendue                                                                                         |
| ---------------------- | ------------------------------------------------------------------------------------------------------- |
| `ANTHROPIC_API_KEY`    | Votre clé Anthropic, exclusivement côté serveur                                                         |
| `AI_PROVIDER`          | `anthropic`                                                                                             |
| `AI_MODEL`             | Modèle disponible sur votre compte ; défaut configurable `claude-sonnet-4-6`                            |
| `WORKER_TOKEN`         | Secret aléatoire long réservé au worker et à la planification                                           |
| `ADMIN_ORIGINS`        | URL exacte du frontend Vercel, sans chemin ni slash final ; plusieurs origines séparées par une virgule |
| `AI_DAILY_CALL_LIMIT`  | Budget d’appels, défaut 40                                                                              |
| `AI_DAILY_TOKEN_LIMIT` | Budget de tokens, défaut 100000                                                                         |

`AI_API_KEY` est accepté si votre clé Anthropic est déjà enregistrée sous ce nom. Une seule clé est nécessaire ; `ANTHROPIC_API_KEY` prend priorité si les deux existent. Retirer tout ancien `AI_ENDPOINT` OpenAI : la valeur Anthropic est `https://api.anthropic.com/v1/messages`, ou laisser le champ absent pour utiliser le défaut du fournisseur.

`SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` sont fournis aux fonctions par Supabase. Ne pas les copier dans la configuration frontend.

Le brouillon cloud de développement est distinct des secrets Supabase. Il déclare maintenant `ANTHROPIC_API_KEY` et autorise `api.anthropic.com`. L’ancienne exigence `AI_API_KEY` visait `api.openai.com` ; le changement de ses destinations a été refusé comme conflit de configuration. Dans les paramètres cloud, retirer cette ancienne exigence si vous utilisez `ANTHROPIC_API_KEY`, ou modifier sa destination vers `api.anthropic.com` si vous conservez l’alias. Aucun secret n’a été lu ou copié par l’agent.

## 3. Déployer depuis votre machine

Tout le frontend est à la racine du dépôt (`src/`, `public/`, `index.html`, `vite.config.ts`). Dans Vercel, la **Root Directory est la racine du dépôt**, sans `Website`. Le build produit `dist/` et utilise un unique `package.json` et `package-lock.json`.

Avec Node 22+ et les dépendances installées (`npm ci` utilise le lockfile unique ; pnpm sert aussi à lancer les scripts) :

```sh
npm ci
pnpm run deploy prod
# Équivalent court :
pnpm deploy:prod
```

`pnpm deploy prod` seul est une commande interne de pnpm pour copier un package de workspace. Utiliser `run deploy` ou le raccourci `deploy:prod` pour exécuter ce script.

Le script :

1. Lance la connexion Vercel si nécessaire, puis réutilise `.vercel/project.json` ou propose de choisir le projet avec `vercel link`.
2. Lit les fichiers dotenv locaux sans les exécuter.
3. Liste les noms des variables de production, y compris partagées, sans les déchiffrer.
4. Ajoute uniquement les noms absents en production. Une variable existante, même vide, est conservée. Une clé présente seulement en preview reçoit sa propre valeur de production, sans modification de la preview.
5. Vérifie la Root Directory. Si elle pointe sur l’ancien `Website`, migre uniquement ce réglage vers la racine ; un autre sous-dossier inattendu bloque le déploiement.
6. Lance `vercel deploy --prod --yes` et affiche son URL et ses logs.

Pour inspecter les ajouts sans écriture distante ni déploiement :

```sh
pnpm run deploy prod --dry-run
```

Cette simulation lit Vercel : la connexion et le choix d’un projet restent nécessaires.

Les fichiers sont lus dans cet ordre, le dernier ayant priorité : les quatre anciens fichiers `Website/.env`, `Website/.env.local`, `Website/.env.production`, `Website/.env.production.local` s’ils subsistent sur votre machine, puis `.env`, `.env.local`, `.env.production`, `.env.production.local` à la racine. Les variables déjà exportées dans le terminal priment pour les noms trouvés dans ces fichiers. Les deux variables publiques Supabase peuvent aussi venir directement du terminal. Les valeurs vides sont ignorées et les références shell restent littérales.

`SUPABASE_URL` et `SUPABASE_ANON_KEY` (ou `SUPABASE_PUBLISHABLE_KEY`) peuvent servir d’alias pour créer les deux variables publiques du frontend :

- `VITE_SUPABASE_URL` : URL HTTPS publique du projet Supabase.
- `VITE_SUPABASE_ANON_KEY` : clé publique, jamais la clé service role.

Le script refuse de déployer si ces deux noms n’existent ni localement ni dans Vercel. Il n’écrase jamais un nom déjà configuré, même si sa valeur locale diffère. Pour changer volontairement une valeur distante, utiliser les paramètres Vercel.

Les valeurs ajoutées sont envoyées chiffrées au repos via l’API officielle appelée par le CLI, avec un corps transmis par stdin. Seuls leurs noms sont affichés. Les tokens de déploiement (`VERCEL_TOKEN`, `SUPABASE_ACCESS_TOKEN`, etc.) ne sont pas importés comme variables applicatives. Les fichiers `.env*`, `archives/`, `.vercel/` et les sorties locales sont exclus de l’envoi de sources ; les exemples dotenv restent versionnables sur Git mais ne sont pas envoyés au build Vercel.

Les clés non préfixées `VITE_` peuvent être stockées comme variables serveur Vercel conformément au fichier local. Cela ne les configure pas dans les fonctions Supabase : leurs secrets et `ADMIN_ORIGINS` doivent être configurés séparément sur Supabase. Seules les clés publiques préfixées `VITE_` sont destinées au navigateur. Les routes `/` et `/admin` utilisent la réécriture SPA de `vercel.json`.

## 4. Activer votre compte administrateur

Dans Supabase Auth, créer un compte Email/Password pour l’administrateur, avec une adresse confirmée et un mot de passe. Si le compte utilisait uniquement les liens de connexion, lui définir un mot de passe avec un outil administrateur Supabase avant de se connecter. La page `/admin` utilise `signInWithPassword` et ne crée pas automatiquement de compte. Aucun e-mail de connexion n’est envoyé ; le SMTP n’est pas requis pour cette connexion.

Copier l’UUID du compte depuis Supabase Auth puis exécuter dans le SQL editor :

```sql
insert into editorial.admin_users(user_id)
values ('UUID_DU_COMPTE_SUPABASE');
```

Cette opération est réservée au propriétaire du backend. Le frontend ne peut pas attribuer ce droit. Un utilisateur simplement connecté doit recevoir un refus d’accès. Une fois autorisé, ouvrir `/admin`, saisir l’adresse e-mail et le mot de passe puis déposer un fichier selon `admin-imports.md`.

## 5. Activer les traitements de fond

Pour vérifier et activer la récupération planifiée des archives officielles avec leurs points de reprise, suivre [Récupération automatique des sources](official-sources.md). Les commandes `pnpm run sources check`, `enable` et `status` séparent la vérification réelle, l’activation et le suivi. L’activation configure Vault et les deux tâches cron en une seule transaction.

Dans Supabase Vault, créer `prisme_worker_url` avec l’URL exacte `/functions/v1/worker` et `prisme_worker_token` avec le même secret que `WORKER_TOKEN`. Exécuter `supabase/schedule.sql` pour la collecte et le traitement des files. Vérifier les extensions `pg_cron` et `pg_net`, leurs journaux, les limites du plan et la cadence.

Le dépôt d’un fichier le met en file. Sans invocation du worker, il reste en attente. L’admin affiche les imports, les tâches et les raisons bloquantes, sans forcer une publication.

## 6. Vérifier avant une ouverture publique

- Tester la connexion par e-mail et mot de passe, le refus d’un compte non admin et un dépôt réel dans le bucket privé.
- Vérifier qu’un fichier conforme est importé, qu’un format inconnu affiche un motif et qu’une correction retire la publication dépendante.
- Faire un appel réel à Anthropic avec votre modèle disponible et contrôler le budget.
- Vérifier les données officielles, les effectifs historiques, les références précises et les reprises de dépêches avant d’activer des flux publics.
- Régler la conservation des archives, objets abandonnés et journaux, les sauvegardes et la supervision.

Les tests locaux utilisent PostgreSQL réel, des données synthétiques et des appels réseau simulés pour l’admin et Anthropic. Ils ne constituent pas une validation des services hébergés. L’extraction exhaustive des formats officiels, l’attribution des reprises et la gestion complète des contradictions restent des limites documentées dans `architecture.md`.

## Accès à l’API admin en production

Le navigateur utilise `/api/admin` sur le même domaine Vercel. Cette fonction relaie uniquement les commandes validées, le jeton de session et la clé publique vers la fonction Supabase `admin`. Elle ne transmet pas l’en-tête Origin du navigateur : les restrictions CORS d’un appel direct ne bloquent donc pas la production. La fonction Supabase continue de vérifier la session et le droit admin. Aucune clé service role n’est nécessaire au relais Vercel.

La fonction Supabase doit toujours être déployée. Si les migrations sont déjà appliquées mais que l’interface affiche « fonction admin non déployée », exécuter depuis la racine du dépôt, avec la CLI Supabase connectée au même projet que Vercel :

```sh
supabase functions deploy admin --use-api
supabase functions list
```

La première commande doit confirmer `Deployed Functions on project …: admin`, et la liste doit contenir `admin` avec le statut `ACTIVE`. Si la CLI n’est pas liée, ajouter `--project-ref VOTRE_PROJECT_REF` aux deux commandes. Recharger ensuite `/admin` ; aucun nouveau déploiement Vercel n’est nécessaire pour publier la fonction Supabase.

En développement Vite, les appels restent directs et l’origine locale doit être autorisée. En production, vérifier que le déploiement Vercel contient la fonction `/api/admin` et les deux variables publiques Supabase. Copier des variables dans Vercel ne déploie pas les fonctions Supabase. Le worker se déploie séparément avec `supabase functions deploy worker --use-api` ; il reste nécessaire pour traiter les fichiers mis en file.
