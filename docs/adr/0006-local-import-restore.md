# ADR-0006 — Mémoriser le dernier import local

- Statut : proposé.
- Date : 2026-12-08.
- Liens : [ADR-0002](0002-local-import-and-rendering.md), [ADR-0005](0005-pwa-shell.md).

La réouverture doit retrouver le dernier fichier sans serveur. L’application mémorise uniquement le dernier import réussi, sous forme de lignes normalisées et de métadonnées d’import. Le modèle et les projections sont reconstruits et validés à la lecture. Le port de stockage sépare IndexedDB de l’interface et du domaine. Une ouverture concurrente d’un fichier ou du jeu de démonstration rend une restauration tardive caduque. Un import annulé ou invalide n’écrase pas la copie précédente.

IndexedDB accepte des volumes au-delà des limites usuelles de localStorage et permet de remplacer la seule copie mémorisée par transaction. L’application n’utilise ni stockage global partagé ni CacheStorage pour les données importées. La suppression vise uniquement cette copie ; le jeu actif et le fichier source ne sont pas supprimés. Navigateur refusant le stockage : l’exploration continue en mémoire et l’interface indique que la prochaine session peut nécessiter un nouvel import.

La mémorisation est locale à l’origine et au profil ; elle ne remplace pas un fichier de sauvegarde indépendant. Les tests utilisent des données fictives, testent la réouverture connectée et hors ligne et distinguent la copie privée des ressources publiques du cache.
