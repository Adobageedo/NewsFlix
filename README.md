# Prisme

Un fil mobile pour relier une question d’actualité, les angles des médias, les arguments attribués et les votes officiels. Le frontend React/Vite se déploie sur Vercel ; PostgreSQL et les traitements serveur résident dans Supabase. Aucun serveur permanent, Qdrant ou moteur de recommandation idéologique n’est nécessaire.

## Structure

```text
src/          # React et les pages du fil et de l’admin
public/       # Fichiers statiques publics
supabase/     # Migrations et fonctions serveur
scripts/      # Déploiement de production
archives/     # Ancien code NewsFlix, exclu du build et de Vercel
```

## Développement

Node 22+ (validé avec Node 24), npm, Docker pour les tests PostgreSQL.

```sh
npm ci --cache /workspace/.npm
npm test
npm run typecheck
npm run lint
npm run test:format
npm run build
npm run test:db
npm run test:e2e
npm run test:browser
npm run check:edge
npm run dev
```

Les tests navigateur utilisent Chromium dans `/usr/bin/chromium` ; adapter `playwright.config.ts` à une autre machine. Les tests DB créent **uniquement** la base jetable `prisme_test` du conteneur local `prisme-db` ; ne jamais les pointer sur un projet distant. `test:e2e` utilise de vraies transactions PostgreSQL et un modèle déterministe de test, pas un fournisseur IA réel.

Sans connexion Supabase, le fil affiche explicitement son état de configuration. Il ne bascule jamais sur des données de démonstration après une erreur.

```sh
# Mode visuel de développement uniquement, désactivé dans les builds de production :
VITE_REFERENCE_MODE=true npm run dev
```

Les quatre dossiers historiques de ce mode proviennent du cahier des charges : ils sont marqués **non vérifiés**, sans résumés, arguments ou appartenances inventés. Ils ne sont jamais insérés dans la base publique.

## Déploiement local vers Vercel

```sh
npm ci
pnpm run deploy prod
# ou : pnpm deploy:prod
```

Le script propose la connexion et le choix du projet si nécessaire, ajoute les variables dotenv locales absentes de la production Vercel, puis déploie. Les valeurs existantes sont conservées et les secrets ne sont pas affichés. `pnpm run deploy prod --dry-run` affiche uniquement les noms à ajouter.

Le mot `run` est nécessaire dans la première commande : `pnpm deploy` est une commande interne de pnpm. La Root Directory du projet Vercel doit être la racine du dépôt.

## Configuration et déploiement

Voir [le guide d’exploitation](docs/operations.md), [les contrôles et les limites](docs/architecture.md) et `.env.example`. Aucun secret réel ne figure dans ces fichiers. Aucun déploiement Vercel/Supabase n’a été réalisé pendant cette tâche.

## Administration

La route `/admin` permet de déposer des sources officielles dans un bucket privé, puis de consulter les imports, erreurs et dossiers en attente. L’accès exige un compte Supabase existant avec e-mail/mot de passe et une autorisation serveur. Les imports utilisent les mêmes contrôles de publication que les collecteurs. L’IA utilise Anthropic côté serveur via `ANTHROPIC_API_KEY` (ou `AI_API_KEY` si la clé est déjà enregistrée sous ce nom).

Voir [les étapes de déploiement](docs/deployment.md) et [les formats de fichiers](docs/admin-imports.md). Les conventions fournies sont conservées dans `CODING_STANDARDS.md` et `docs/newable/CLAUDE.reference.md`, avec leur application au projet dans `AGENTS.md`.

## Ancien système

`archives/Python/`, `archives/monitoring/` et `archives/Website/Dockerfile` sont des archives de NewsFlix. Ils ne font pas partie du parcours actif. Ne pas lancer leurs services, installer leurs dépendances ou utiliser leurs instructions de déploiement pour Prisme. Les pages React dépendantes des endpoints PHP distants ont été retirées. Les anciens README sont conservés comme historique, sans constituer la documentation actuelle.
