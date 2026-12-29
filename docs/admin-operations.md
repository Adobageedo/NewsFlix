# Vérifier les données, récupérer les sources et générer les articles

## Bilan de la base

L’espace `/admin` affiche les compteurs lus directement dans Supabase : documents, sources de presse, scrutins, élus, groupes, articles publiés et tâches. Un bilan absent reste explicitement indisponible ; il n’est pas remplacé par des zéros.

Les archives téléchargées sont suivies séparément. Un ZIP stocké ne signifie pas que toutes ses données sont déjà importées. Un article généré ou une tâche terminée ne signifie pas qu’un article a été publié : les dossiers en attente restent visibles avec leurs motifs.

Depuis le Mac où se trouve le `.env`, les mêmes compteurs peuvent être lus sans mutation :

```sh
pnpm run sources inventory
```

Cette commande utilise localement `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY`. Elle n’affiche pas les clés et n’a pas besoin du token du worker. Un fichier `.env` uniquement présent sur le Mac n’est pas accessible à une autre session cloud.

## Fetch : forcer une actualisation

Le bouton ouvre une modale avec deux cases cochées par défaut : toutes les sources actives de l’Assemblée nationale et tous les flux RSS/Atom des journaux configurés. Il est possible de ne sélectionner qu’une famille. Les sources désactivées restent désactivées.

La commande met les collectes en file même si leur prochain intervalle n’est pas atteint. Les en-têtes HTTP et les hash continuent d’éviter les réimports identiques. Une collecte ou une archive déjà en cours est réutilisée pour éviter les doublons. Les tâches sont exécutées par le worker, et le suivi s’actualise toutes les quinze secondes lorsqu’il reste des travaux en attente.

« Tous les articles de journaux » désigne les entrées des flux configurés. Le système importe le contenu fourni par les éditeurs, notamment les extraits RSS ; il ne récupère pas automatiquement tous les journaux du Web et ne contourne pas les accès payants. Si aucun flux de presse n’est actif, le bilan et la modale l’indiquent. Les flux se configurent dans `editorial.feeds` avec une origine `media` ou `agency` et le format `rss`.

## Générer les articles du jour

Le jour est calculé par le serveur à l’heure de Paris. Les sources éditoriales concernées sont les versions courantes importées ce jour-là : presse, débats, amendements et textes. Les fiches d’élus, groupes et scrutins ne deviennent pas seules des sujets éditoriaux.

La mise en file sélectionne une source récente par référence législative précise, avec au moins une source courante d’une autre origine partageant cette référence. Une référence absente ou un thème général ne suffit pas. Une demande traite au plus cinquante mesures ; le résultat indique les tâches ajoutées, déjà prises en charge et restantes. Une deuxième demande identique ne crée pas de doublons. Les préparations automatiques déjà en cours et les articles déjà publiés à partir des mêmes sources sont reconnus.

Le worker lit au plus six sources actuelles correspondant à la mesure demandée et ses données officielles. L’IA prépare un dossier structuré à partir de passages sourcés. Le cache dépend des versions, de la mesure et du modèle ; les budgets serveur s’appliquent avant chaque nouvel appel.

Les contrôles vérifient ensuite les citations, auteurs, origines indépendantes, références, chiffres de vote et appartenances historiques. Seul un dossier satisfaisant tous les contrôles est publié. Sinon, il reste en attente ou bloqué avec un motif. Le bouton ne garantit donc pas un nombre d’articles publiés et ne lève pas les contrôles éditoriaux. Le fonctionnement reste extractif : la rédaction libre et le rapprochement de textes sans références législatives exactes ne sont pas déclarés opérationnels.

## Déploiement

Le déploiement Vercel publie les boutons. Les nouvelles commandes nécessitent aussi la migration et les dernières fonctions `admin` et `worker` sur Supabase. Si le bilan n’est pas fourni par le backend, les commandes restent désactivées.

Avec le `.env` de production et la CLI liée au bon projet, `pnpm run sources setup` applique ces étapes et vérifie le lien du projet. Les variables serveur et la planification sont détaillées dans [official-sources.md](official-sources.md). Sans worker planifié, les commandes peuvent ajouter des tâches mais elles restent en attente ; l’interface le signale explicitement.
