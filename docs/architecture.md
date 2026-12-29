# Architecture, garanties et limites

## Parcours actif

`src/` : fil vertical React/TypeScript, SVG par sujet, volets HTML natifs accessibles au clavier, état en sessionStorage, résumés d’articles, détail par groupe et par élu, sources et classement par effectif historique. Pas d’appels IA lors de la lecture. Les introductions sont limitées à 190 caractères et 32 mots côté métier, puis mesurées réellement dans le navigateur. En cas de dépassement des cinq lignes, le contexte reste intégralement disponible dans le volet ; le chapeau est remplacé par une invitation explicite à le consulter, sans couper une phrase.

`supabase/functions/_shared/` : règles métier indépendantes du fournisseur, schémas Zod, collecte RSS et archives JSON, normalisation des scrutins et acteurs, contrôle des preuves, adaptateur HTTP IA configurable. L’adaptateur utilise un schéma JSON généré depuis Zod. Les validations externes utilisent les contrats partagés, sans assertions de types. Les sources sont des données non fiables, jamais des instructions ni des outils exécutables.

`supabase/functions/worker/` : requête POST authentifiée par un secret distinct des clés publiques. Chaque invocation revendique un travail, dispose d’un bail de 90 secondes et termine ou enregistre son erreur. Maximum trois baux actifs. Les reprises exponentielles sont bornées et les états held consultables. Un timeout de collecte ou d’IA conduit à une nouvelle tentative ; les formats ou liens insuffisants restent en attente.

Les archives privées sont conservées dans Supabase Storage, puis traitées par lots de vingt enregistrements persistants. Le téléchargement est borné, les redirections refusées et les destinations doivent être autorisées dans la configuration du flux. Les entrées ZIP trop volumineuses sont refusées. L’import complet de milliers de votes ne doit pas tenir dans une seule invocation.

## Données et publication

Le schéma `editorial` contient origines, documents et versions, partis distincts des groupes, mandats et appartenances datées, mesures et versions de textes, votes et révisions, dossiers, résumés, arguments, contrôles et tentatives. Les archives officielles sont aussi conservées : une interprétation ne remplace jamais le document source.

Les tables éditoriales ne sont pas exposées aux lecteurs et leur RLS n’accorde aucune écriture anonyme. Seules les publications dénormalisées sont lisibles publiquement. `feed_page` utilise un curseur numérique décroissant et une limite bornée ; les insertions postérieures ne se glissent pas dans la page suivante. Une correction retire atomiquement les publications dépendantes avant de programmer leur recalcul. Une mise au point ne doit pas remplacer silencieusement le résultat officiel.

Une URL canonique est unique ; une version est identifiée par document et empreinte du contenu, de l’auteur, du niveau d’accès et des métadonnées. Le cache IA est lié aux versions, au modèle et à la version du prompt. Le quota journalier réserve un budget conservateur avant l’appel ; le cache conserve aussi les tokens déclarés par le fournisseur. Ce sont des budgets de tokens/appels, pas une facturation monétaire certifiée.

Les contrôles bloquent : absence de versions courantes, citations absentes, auteur incorrect, portée collective non prouvée, reprises issues d’une seule origine, accès annoncé supérieur à l’accès réel, dépassement du budget, rattachement sans référence exacte, totaux incohérents, chiffres différents des imports officiels, identités/appartenances historiques manquantes et portée législative différente du résultat normalisé.

Le mode de publication est volontairement extractif : titre, chapeau, contexte, résumés et arguments doivent être présents dans les versions collectées. Une reformulation libre du modèle n’est pas automatiquement considérée comme étayée. Le système préfère mettre en attente un dossier plutôt que publier une assertion sans contrôle déterministe. Cela limite fortement le débit et la qualité rédactionnelle ; ce n’est pas une preuve absolue de vérité ou d’absence de contradictions sémantiques.

## Limites constatées et éléments non validés

- Le réseau de cette instance a refusé les documentations Vercel/Supabase et l’archive réelle de l’Assemblée (CONNECT 403). La configuration en brouillon propose les domaines nécessaires ; cela ne prouve pas qu’ils sont appliqués à cette instance.
- Les scrutins 4745, 852, 3508 et 2107 sont testés avec leurs données officielles réelles ; la presse, les identités et le modèle de ces tests restent synthétiques. Les formats actuels, révisions et mises au point doivent être vérifiés avant activation. Les mises au point non interprétées doivent rester en attente, sans modifier les votes officiels.
- Les RSS fournissent des aperçus ; aucun paywall n’est contourné. Le rapprochement automatique exige un identifiant législatif explicite dans les données collectées. Les articles exprimant seulement un thème restent en attente. L’extraction actuelle des références est conservatrice et ne couvre pas toutes les formes éditoriales.
- L’import acteur/organe attend les structures JSON AN `acteur`, `organe`, `mandats.mandat`. Les débats, textes et amendements de formats différents restent conservables comme documents mais leur extraction dédiée n’est pas validée. Les champs relationnels pour mesures, événements et références sont présents ; leur alimentation exhaustive reste à compléter à partir des formats officiels vérifiés.
- L’identification d’une agence ne doit pas être inférée d’un simple contenu proche. En l’absence de provenance de dépêche structurée, la règle de diversité des origines ne suffit pas à exclure toutes les reprises. Il faut configurer l’origine éditoriale réelle et compléter ce point avant une publication courante.
- Le contrôle extractif ne résout pas toutes les contradictions entre sources. La publication politique courante entièrement automatique n’est donc pas déclarée prête. Les références historiques ne sont pas une actualité opérationnelle.
- La chaîne locale a un modèle synthétique explicitement identifié ; aucun appel fournisseur réel, déploiement, Cron distant ou projet Supabase hébergé n’a été validé.
- Les limites actuelles de durée des fonctions et les mécanismes de planification n’ont pas pu être confirmés dans la documentation en ligne. Les délais internes sont des choix conservateurs à confirmer selon le plan, pas des limites officielles annoncées.
- Les conventions Newable et le CLAUDE du portail client ont été fournis et lus. Les règles de typage, découpage, commentaires, formatage et localisation sont appliquées au parcours actif et automatisées par ESLint/TypeScript. Les autres projets Newable et leurs instructions spécifiques restent non consultés. La stack Supabase/Vercel est conservée conformément à la demande Prisme.

## Validation de cette instance

Installation répétée avec le lockfile, build Vite, typage TypeScript et Deno : réussis. Les tests métier et les tests Chromium couvrent le fil de 320 à 768 px ainsi que la connexion admin, le refus d’un compte non autorisé et le dépôt signé avec mise en file. Les échanges Supabase du navigateur et les appels Anthropic sont simulés dans ces tests, sans prétendre valider un service hébergé. Les assertions SQL vérifient RLS, idempotence, baux, limite de concurrence, correction et pagination. Le test E2E PostgreSQL vérifie publication, retrait, republication et maintien en attente avec des sources et un modèle synthétiques. Le worker Deno démarré localement renvoie bien 405 sur GET et 401 sur un POST sans authentification. La nouvelle tentative d’accès à l’archive réelle demeure refusée par le proxy (CONNECT 403).

## Administration et fournisseur IA

La fonction `admin` vérifie le JWT avec Supabase Auth puis l’appartenance à `editorial.admin_users`. Les origines CORS doivent être déclarées dans `ADMIN_ORIGINS`. Le frontend ne reçoit que la clé publique, son jeton de session et un jeton de dépôt limité à un chemin privé. Les fonctions de gestion d’import ne sont accordées qu’au service role. Un utilisateur connecté ne peut ni se nommer administrateur ni écrire une publication.

Les dépôts sont enregistrés avec leur source officielle, auteur déclaré et références législatives. Le stockage est immuable par chemin. La mise en file vérifie la présence et la taille réelle de l’objet et demeure idempotente. Une suppression de compte retire son droit admin et anonymise son identifiant sur les dépôts conservés. Les quotas bornent les dépôts actifs et quotidiens ; les réservations non terminées depuis plus de deux heures ne consomment plus le quota actif. Prévoir une purge des objets abandonnés et des archives selon une durée de conservation adaptée.

Anthropic Messages est le fournisseur par défaut. `ANTHROPIC_API_KEY` est prioritaire, avec `AI_API_KEY` comme alias compatible. L’adaptateur conserve une option OpenAI explicite et valide les réponses externes avant usage. Aucun appel IA ne se produit dans le navigateur ou à l’ouverture d’un volet.

Les scripts `npm run check` et le workflow GitHub Actions exécutent les contrôles de typage, lint, format, tests et build. La CI ajoute les tests PostgreSQL ; son exécution distante reste à vérifier lors du prochain push. Les tests navigateur sont lancés localement avec Chromium et des services simulés.

L’admin utilise une connexion e-mail/mot de passe Supabase, sans lien de connexion. En production, une fonction Vercel `/api/admin` sert de relais de même origine vers Supabase ; elle valide la requête et transmet le jeton utilisateur, sans clé privilégiée ni en-tête Origin navigateur. L’autorisation administrative reste vérifiée par Supabase. Les erreurs de fonction non déployée, de session expirée et de backend indisponible sont distinguées.
