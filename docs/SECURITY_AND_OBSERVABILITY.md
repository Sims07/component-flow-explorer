# Sécurité, confidentialité, résilience et observabilité

## Sécurité by design
Classer les données, documenter flux, frontières de confiance, menaces et rétention. Minimisation et local-first lorsque justifié ; cloud et télémétrie seulement après décision explicite et transparente. Un navigateur ne peut pas protéger un secret serveur : ne pas embarquer de clé dans un bundle ni considérer IndexedDB comme coffre-fort. CORS n'est pas une authentification ; HTTPS, origines explicites, moindre privilège. Valider schémas/tailles/types aux entrées (fichiers, réseau, stockage, IA), encoder les sorties, traiter HTML/Markdown non fiable sans exécution. Dépendances auditées, secrets scannés, licences vérifiées, corrections tracées. Pas de vraies données utilisateur dans tests, issues, artefacts ou Storybook.

Pour GitHub Actions : permissions minimales (lecture par défaut pour PR), séparation des workflows de déploiement, secrets non exposés au code non fiable, actions tierces contrôlées et idéalement épinglées au SHA, pas de `pull_request_target` exécutant une branche non fiable. Examiner alertes de dépendances, documenter les exceptions temporaires avec responsable et échéance. Ne pas confondre absence d'alerte et audit de sécurité complet.

## Données locales de Component Flow Explorer

Seules les lignes ou données normalisées du dernier import accepté de chaque source sont mémorisées dans des bases IndexedDB propres à l’application. La source technique et la source SSA ne se remplacent pas mutuellement. Ni le fichier source entier, ni les autres feuilles, ni les flux importés ne passent par CacheStorage, un serveur ou des journaux. Le cache hors ligne de la PWA contient exclusivement ses ressources publiques. Le bouton **Effacer l’import mémorisé** supprime cette copie sans supprimer le fichier original. Le jeu déjà ouvert reste visible tant que la page n’est pas quittée.

Le navigateur peut bloquer ou effacer son stockage (quota, navigation privée, politique d’entreprise, nettoyage). Un échec de sauvegarde est annoncé ; conserver le fichier source. Le périmètre du service worker, les noms de cache et de base et l’identité de la PWA sont distincts des autres applications. Sur une même origine, ce nommage évite les collisions accidentelles, mais ne constitue pas un cloisonnement de sécurité entre scripts : une origine dédiée est nécessaire si d’autres applications de cette origine ne sont pas de confiance.

## Résilience
Timeout et annulation explicites, retries bornés avec backoff/jitter seulement si opération sûre/idempotente ; distinguer erreur réseau, statut HTTP, contrat invalide, erreur métier et annulation. Aucun retry infini ni succès fictif. Préserver résultats partiels valides et isoler les erreurs. Versionner formats et migrations ; sauvegarde, vérification restauration et procédure de récupération pour stockage persistant. Tester échec, reprise, incompatibilité et limite de taille.

## Observabilité utile
Logs structurés avec intention lisible, identifiant de corrélation, étape, résultat, durée et catégorie d'erreur. Métriques adaptées au besoin : latence, taux d'échec, volume, ressources. Valeur absente distincte de zéro. Ne pas inventer métriques non exposées. Diagnostic local/export expurgé lorsque utile ; accès explicite, rétention bornée, purge, aucun secret, payload/image brute ou donnée personnelle par défaut. Les traces sensibles éventuelles sont une option documentée, pas de collecte systématique. UI utilisateur : erreur claire et action ; détails techniques séparés.

## Extension IA (optionnelle)
Port fournisseur ; implémentations locales/distantes interchangeables. Versionner prompts et contrats, valider sorties structurées, ne pas confondre HTTP 200 et résultat valide. Traiter documents et réponses comme données non fiables (injection de prompt) ; limiter outils et autorisations. Timeout, cancellation, budget, fallback explicite, résultats partiels et validation humaine pour décision à enjeu. Tests CI sur fixtures synthétiques et doubles déterministes, tests réels séparés et explicitement autorisés ; comparer qualité, latence, coût et configuration sans inventer les mesures.
