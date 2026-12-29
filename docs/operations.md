# Démarrage, configuration et exploitation

## Développement local

1. Installer les dépendances avec le lockfile (`npm ci` à la racine). Les caches npm/Deno peuvent être placés dans `/workspace/.npm` et `/workspace/.deno` pour cette machine.
2. Exécuter `npm run test:db` puis `npm run test:e2e`. Les données synthétiques sont transactionnelles et annulées ; elles ne deviennent pas des publications réelles.
3. Lancer `npm run dev`. Aucun backend distant n’est nécessaire pour modifier les composants. Le mode référence est explicite et réservé au développement.
4. Pour une intégration Supabase complète, installer la CLI officielle, exécuter `supabase start`, puis `supabase db reset`. Utiliser les clés locales affichées par la CLI dans des fichiers ignorés, jamais dans Git. Cette pile complète n’a pas été démarrée dans la validation PostgreSQL de cette tâche.

## Projet Supabase hébergé

Créer un projet, lier la CLI au projet choisi et appliquer les migrations avec `supabase db push`. Cette commande ne déploie pas les fonctions : exécuter aussi `supabase functions deploy admin --use-api` et `supabase functions deploy worker --use-api`. Leur fichier partagé de dépendances est déclaré dans `supabase/config.toml`. La vérification JWT automatique est désactivée : `admin` vérifie la session Supabase et le droit administrateur ; `worker` vérifie lui-même `Authorization: Bearer WORKER_TOKEN`. Ne jamais déployer le worker sans un token long généré aléatoirement et réservé au serveur.

`SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` sont fournis au runtime des fonctions Supabase. Configurer côté serveur :

- `WORKER_TOKEN`, secret distinct de toute clé publique.
- `ANTHROPIC_API_KEY` (ou l’alias `AI_API_KEY`), `AI_PROVIDER=anthropic`, `AI_MODEL`, `AI_DAILY_CALL_LIMIT`, `AI_DAILY_TOKEN_LIMIT`.
- `ADMIN_ORIGINS`, liste des origines frontend exactes autorisées à accéder à l’admin.

Le fournisseur par défaut est Anthropic Messages (`https://api.anthropic.com/v1/messages`) ; il reste remplaçable via l’interface `Model`. Ne pas envoyer de documents sans droit de traitement au fournisseur. Une clé manquante produit une erreur explicite et des reprises bornées, sans contenu fictif.

Configurer les flux via le SQL editor ou un outil serveur privilégié : origine éditoriale réelle, URL HTTPS vérifiée, liste précise d’hôtes, format, accès `preview` par défaut. `supabase/feeds.example.sql` est un exemple désactivé. Vérifier les archives 16e et 17e législatures et les formats acteurs/groupes avant de les activer ; importer les groupes avant les acteurs. Un format officiel inconnu reste en erreur, sans supposition sur ses champs.

Le bucket privé `prisme-imports` est créé par la migration dans Supabase. Il conserve les archives nécessaires aux reprises. Prévoir une politique de conservation avant mise en production.

## Planification

La configuration automatisée et les vérifications des archives officielles sont décrites dans [official-sources.md](official-sources.md). Les points de reprise empêchent d’accumuler plusieurs collectes pour la même source ; le suivi conserve le dernier téléchargement et la dernière erreur.

Après déploiement, créer les secrets Vault `prisme_worker_url` (URL exacte de la fonction) et `prisme_worker_token` (même secret que WORKER_TOKEN), puis exécuter `supabase/schedule.sql`. Il planifie une collecte toutes les quinze minutes et un appel toutes les quinze secondes lorsqu’une tâche est prête via `pg_cron` et `pg_net`. Le script vérifie la présence des secrets. Ces extensions et la cadence doivent être confirmées sur le projet ; elles n’ont pas été exécutées sur un service hébergé durant cette tâche.

Les lots sont persistants, bornés et idempotents. Les baux permettent une reprise après interruption. Le délai interne de collecte est de 15 secondes pour les RSS et de 45 secondes pour les archives officielles ; l’appel IA dispose de 35 secondes et le bail de 90 secondes. Vérifier ces valeurs face aux limites actuelles du plan Supabase. Les durées officielles n’ont pas pu être consultées depuis cette instance.

## Vercel

Importer ce dépôt avec la racine du dépôt comme Root Directory. `vercel.json` construit `dist`, avec réécriture SPA. Configurer uniquement :

- `VITE_SUPABASE_URL` : URL publique du projet.
- `VITE_SUPABASE_ANON_KEY` : clé publique, protégée par les RLS.

Ne jamais y placer `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`, `AI_API_KEY` ou `WORKER_TOKEN`. Le site ne contient aucune fonction longue : collecte et génération restent côté Supabase. Les données de référence sont désactivées en production, même si `VITE_REFERENCE_MODE=true` est défini.

## Supervision et reprises

Consulter `editorial.jobs`, `editorial.attempts`, `editorial.revisions`, `editorial.checks`, `editorial.budgets` et `editorial.ai_cache` via une connexion administrative. La fonction admin expose uniquement les suivis nécessaires aux administrateurs dont la session et les droits sont vérifiés côté serveur. Les raisons de mise en attente sont persistées ; ne pas effacer un échec pour simuler une réussite.

Après correction d’une configuration manquante, remettre **uniquement les travaux concernés** en file avec `state='queued', attempts=0, run_after=now(), lease_until=null, lease_token=null`, en filtrant par identifiant ou motif exact. Ne pas relancer automatiquement des formats inconnus ou des sources sans preuve. Les corrections de documents collectés retirent les publications concernées et programment un nouveau travail.

Les logs applicatifs contiennent identifiant de travail et code d’erreur borné, sans corps d’article ni clés. L’API publique ne transmet que les snapshots publiés ; aucune bascule vers une référence historique ne masque un incident réseau.

## Conditions avant publication courante

Autoriser les domaines proposés dans les paramètres de l’environnement cloud, enregistrer puis publier cette configuration pour les futures tâches. Ce brouillon n’active ni un déploiement ni une connexion Supabase.

Fournir le projet Supabase et la configuration serveur dans leurs outils sécurisés, vérifier les sources réelles, adapter les formats non reconnus, compléter l’attribution des reprises de dépêches et la gestion des contradictions, puis rejouer les cas historiques contre les données officielles. Voir les limites précises dans `architecture.md`. La chaîne politique entièrement automatique reste non validée tant que ces points ne sont pas résolus.

## Espace admin

Suivre `docs/deployment.md` pour créer le premier compte et attribuer son droit via SQL. L’administration est disponible sur `/admin`, avec connexion par e-mail et mot de passe pour les comptes existants. Le compte Supabase doit disposer d’un mot de passe et d’une adresse confirmée. Les formats acceptés et leurs limites sont détaillés dans `docs/admin-imports.md`.

## Script de production et archives

`pnpm run deploy prod` synchronise les variables locales absentes dans Vercel puis déploie la production. Voir `deployment.md` pour les priorités dotenv et la simulation. Les sources React et la configuration Vite sont à la racine. `archives/` conserve le code retiré et n’est ni compilé ni envoyé à Vercel. Les tests navigateur utilisent le port dédié 4173 pour ne pas dépendre du serveur de développement.
