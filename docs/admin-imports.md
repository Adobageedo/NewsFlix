# Déposer des débats, amendements et textes

Le bilan des données et les boutons **Fetch** et **Générer les articles du jour** sont décrits dans [admin-operations.md](admin-operations.md).

L’espace `/admin` est réservé aux comptes Supabase autorisés. Le fichier est privé et sa mise en file ne vaut pas publication. Les traitements et erreurs sont visibles dans le suivi ; un dossier incomplet conserve son motif d’attente.

## Formats pris en charge

| Type                     | Format                                                      | Limite                     |
| ------------------------ | ----------------------------------------------------------- | -------------------------- |
| Débat, amendement, texte | TXT UTF-8, JSON avec `content`, XML avec `document.content` | 4 Mo                       |
| Scrutins                 | JSON officiel reconnu ou archive ZIP JSON de l’Assemblée    | 20 Mo en ZIP, 4 Mo en JSON |
| Élus et groupes          | JSON officiel reconnu ou archive ZIP acteurs/organes        | 20 Mo en ZIP, 4 Mo en JSON |

Pour un PDF, fournir un export texte vérifié. Le système n’annonce pas de prise en charge universelle des fichiers parlementaires. Un format différent doit recevoir un adaptateur testé ; il reste en attente plutôt que d’être interprété arbitrairement.

Le TXT contient directement le passage ou le document officiel. Exemple de forme JSON :

```json
{ "content": "Contenu officiel disponible et vérifié." }
```

Exemple de forme XML :

```xml
<document><content>Contenu officiel disponible et vérifié.</content></document>
```

Ces exemples décrivent uniquement la structure ; ils ne sont pas des sources à publier.

## Informations à renseigner

- **Type** : débat, amendement, texte, scrutins ou élus/groupes.
- **URL originale** : une URL HTTPS de l’Assemblée, du Sénat ou de Légifrance. Ne pas renseigner une URL fictive.
- **Auteur ou intervenant** : uniquement lorsqu’il est établi dans la source. Pour un débat à plusieurs voix, ne pas attribuer le document entier à un seul élu. Le laisser vide ou déposer un passage clairement attribué.
- **Références législatives** : identifiants exacts du texte, de l’article ou de l’amendement, requis pour les débats, amendements et textes. Un sujet général, comme « santé », ne constitue pas un identifiant.

Les sources sont versionnées selon leur URL. Un nouveau fichier corrigeant la même source doit conserver son URL originale. Ne pas utiliser la même URL pour des sources différentes : cela serait interprété comme une nouvelle version du même document.

## Suivi et erreurs

« Importé » signifie que le fichier a été traité et sa source enregistrée, pas que le dossier a été publié. Les archives sont traitées par lots persistants ; un import ZIP n’est terminé qu’après le dernier lot. Les échecs transitoires ont des reprises bornées. Les erreurs définitives et les formats inconnus restent en attente.

Le bouton de relance reprend un import bloqué après correction de sa configuration. Un fichier dont le contenu est incorrect doit être remplacé par un nouveau dépôt corrigé. Les contrôles de sources, d’attribution et de votes restent applicables aux dépôts admin.

Un dépôt interrompu peut laisser une réservation dans le suivi. Les réservations de plus de deux heures ne consomment plus le quota actif. Une politique de nettoyage des fichiers abandonnés est à définir lors du déploiement.
