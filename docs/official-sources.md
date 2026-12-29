# Récupération automatique des sources officielles

La collecte s’exécute dans Supabase, même lorsque le Mac est éteint. Elle conserve les archives privées, reprend les imports par lots et expose les derniers téléchargements dans `/admin`. Un téléchargement réussi ne vaut ni import terminé ni publication.

## Installation sur le projet existant

Depuis la racine du dépôt, après récupération de `main` :

Si la CLI Supabase est déjà connectée au bon projet et les variables serveur décrites ci-dessous sont configurées, une seule commande vérifie les archives, applique les migrations, déploie les fonctions puis active la planification :

```sh
pnpm run sources setup
```

Une étape en échec arrête la suite. Cette commande modifie le backend du projet lié ; elle vérifie d’abord que ce projet correspond à `SUPABASE_URL`. Un lien absent ou différent bloque les commandes de déploiement. `check` reste disponible pour une vérification sans écriture distante. Pour effectuer les étapes de déploiement séparément :

```sh
npm ci
supabase db push
supabase functions deploy worker --use-api --import-map supabase/functions/deno.json
supabase functions deploy admin --use-api --import-map supabase/functions/deno.json
```

Les migrations ajoutent les points de reprise et les RPC privées. Elles installent `pg_cron` et `pg_net` lorsqu’ils sont disponibles ; elles n’activent aucune source. Vault doit être disponible sur le projet Supabase.

## Vérification puis activation

Pour vérifier les archives officielles actuelles sans clé serveur, sans écriture distante et sans publication :

```sh
pnpm run sources check
```

Le manifeste par défaut vérifie les scrutins et l’archive historique des élus et organes depuis la XIe législature (celle des seuls élus actifs ne permet pas de retrouver les votants ayant quitté l’Assemblée). Les URLs sont contrôlées à chaque exécution ; une adresse indisponible, une archive trop grande ou un format non reconnu bloque l’activation. Les scrutins sont vérifiés en entier, avec leur législature ; les acteurs et groupes passent leurs schémas avant configuration. Les groupes historiques explicitement datés sont conservés. Les déclarations `deport/DPTR*.json` et les pays `pays/GOP*.json` restent dans le ZIP privé et sont comptés comme non interprétés, sans être transformés en élus ou groupes.

Pour activer, fournir localement `SUPABASE_URL` avec l’URL du projet hébergé, `SUPABASE_SERVICE_ROLE_KEY` et `WORKER_TOKEN`, puis exécuter :

```sh
pnpm run sources enable
pnpm run sources status
```

Les fichiers dotenv de production à la racine sont lus comme pour le script de déploiement ; ces trois variables peuvent aussi être exportées dans le terminal. La clé serveur n’est jamais destinée au navigateur et ne doit pas recevoir un préfixe `VITE_`. Les valeurs ne sont pas affichées. `WORKER_TOKEN` doit contenir au moins 32 caractères et correspondre au secret déjà configuré dans Supabase. L’activation fait une requête de santé authentifiée, sans traiter de tâche, pour vérifier la version du worker et le token.

`enable` refait d’abord les vérifications réelles. La configuration des sources, les secrets Vault et les deux tâches cron sont ensuite enregistrés dans une seule transaction. Une erreur annule cette activation, sans conserver une configuration partielle. L’opération peut être répétée : les tâches cron et les sources sont mises à jour sans remettre à zéro leurs points de reprise ni supprimer les autres sources déjà configurées.

Le worker reçoit les premières collectes dans sa file. Il vérifie les sources dues toutes les quinze minutes et appelle le worker toutes les quinze secondes tant qu’une tâche est prête, une tâche par appel. Les élus passent avant les scrutins. Les deux archives de l’Assemblée sont actualisées chaque semaine ; un vote peut donc attendre jusqu’à sept jours avant d’être importé. **Fetch** dans `/admin` force une actualisation. Les budgets IA et les contrôles de publication existants s’appliquent aux étapes éditoriales suivantes.

## Flux de presse

`pnpm run sources press` vérifie puis active les flux RSS français issus des archives NewsFlix, ainsi que LCP. La liste est dans `collectors/press.ts`. Un flux illisible est ignoré et signalé. Chaque flux est relevé toutes les deux heures. Un article sans référence officielle est conservé et mis en attente avec son motif, sans occuper le worker.

## Rattachement des articles aux scrutins

Une publication est rattachée à un scrutin lorsqu’elle contient un lien vers sa page officielle (`https://www.assemblee-nationale.fr/dyn/<législature>/scrutins/<numéro>`), qui donne l’identifiant exact du vote. `referenceLegislative` est vide dans les archives réelles et ne sert plus de clé unique. Ni le thème, ni les chiffres cités ne suffisent : la presse peut les retranscrire avec une erreur. Un article sans ce lien ne peut pas ouvrir de dossier.

Un article qui cite un scrutin (en pratique, ceux de LCP) sert d’ancre. À chaque relevé de presse, `pipeline/related.ts` cherche les articles d’autres médias sur le même sujet : parution à deux jours d’écart au plus, trois mots significatifs communs présents dans le titre, et un score qui favorise les mots rares. Les trois meilleurs médias sont retenus et la préparation est relancée. L’IA doit écarter un article hors sujet ; la justification du dossier distingue les médias qui citent le vote de ceux rapprochés par sujet.

Deux origines éditoriales distinctes restent nécessaires, dont une au moins cite le scrutin. Si le vote n’est pas encore importé, le dossier attend et sa préparation est relancée à l’import. Les fiches de scrutins, d’élus et d’organes ne créent plus de travaux de préparation.

L’IA ne reçoit que le résumé du vote et ne renvoie aucun résultat : le serveur assemble totaux, groupes, votes individuels et mises au point depuis les données importées. Un chiffre de presse contraire au résultat officiel bloque la publication (`official_figures`). Les membres absents du relevé nominatif sont comptés à part. Un scrutin dont les votes nominatifs ne correspondent pas aux décomptes reste bloqué ; `sources check` les signale dans `inconsistentScrutin`.

## Ajouter une archive officielle

Un manifeste JSON permet de configurer plusieurs archives sans déposer les fichiers manuellement. Chaque source possède `name`, `url`, `format`, `legislature` et `intervalSeconds` (de 900 à 604800).

| Format             | Comportement                                                                            |
| ------------------ | --------------------------------------------------------------------------------------- |
| `scrutins`         | Archive ZIP JSON de scrutins reconnue, normalisation des votes                          |
| `official_json`    | Archive ZIP JSON acteurs/organes reconnue, organes traités avant les acteurs            |
| `official_archive` | Récupération privée d’une archive ZIP JSON/XML sans prétendre en extraire les documents |

Pour les débats et amendements, `official_archive` automatise la récupération du ZIP à son URL officielle. L’extraction du contenu, des interventions et des références législatives de leurs formats natifs reste un travail distinct : ces archives ne sont pas envoyées au modèle et ne deviennent pas des publications automatiquement.

```sh
pnpm run sources check --manifest mes-sources.json
pnpm run sources enable --manifest mes-sources.json
```

Renseigner les URLs réelles des archives proposées par l’institution, jamais une URL d’exemple. Les destinations acceptées sont les hôtes explicites de l’Assemblée, du Sénat et de Légifrance. HTTPS est obligatoire, sans port alternatif, redirection, identifiants ni fragment. Une URL du manifeste n’autorise pas un autre domaine découvert dans l’archive.

## Reprises, limites et supervision

Les archives sont limitées à 60 Mo compressés, 100 000 entrées, 1 Go déclaré après décompression et 4 Mo par entrée JSON/XML. Chaque nouveau lot interprète au plus cent enregistrements et décompresse au plus 8 Mo d’entrées. Parmi les organes, seuls les groupes politiques sont importés ; les autres restent dans l’archive privée. Les anciennes tâches d’import manuel conservent leur interprétation du curseur.

Les en-têtes ETag/Last-Modified permettent une réponse HTTP `304` sans téléchargement répété. Sans ces en-têtes, le hash des octets empêche de réimporter un contenu identique. Une seule collecte en attente ou en cours est autorisée par source ; une archive encore en traitement bloque aussi la collecte suivante pour éviter d’accumuler des versions en retard. Les tâches d’import sont prioritaires sur la préparation éditoriale. Un échec conserve la dernière version récupérée et son motif ; les reprises restent bornées. Les imports de versions différentes conservent des chemins privés immuables.

`/admin` distingue le dernier téléchargement, les imports, les tâches et les dossiers en attente. `pnpm run sources status` affiche aussi les dernières vérifications et erreurs. Pour arrêter une source, désactiver son champ `editorial.feeds.enabled` dans le SQL editor ; la planification du traitement des autres tâches reste utilisable.

Le suivi `status` nécessite seulement l’URL et la clé serveur ; il reste consultable lorsque le worker est indisponible ou que son token n’est pas encore configuré.

Le workflow GitHub **Official source audit** vérifie les archives par défaut chaque lundi et pour les PR qui modifient les collecteurs. Il ne contient pas de clé Supabase, n’active aucune source et ne publie rien. Son rapport est conservé sept jours. La santé du projet hébergé, l’exécution effective de cron et la conservation des archives doivent également être surveillées sur le projet Supabase.
