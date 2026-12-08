# ADR 0005 — Application installable et cache hors ligne isolé

## Statut

Accepté pour la livraison PWA.

## Contexte

Plusieurs applications sont publiées sur la même origine GitHub Pages. L’explorateur doit s’installer sans prendre l’identifiant d’une autre application ni intercepter ses URL, et rester utilisable après une visite connectée. Le HTML autonome reste utilisable comme fichier local.

## Décision

Le manifeste fixe l’identité `/component-flow-explorer/` (interprétée par rapport à l’origine du lancement). Son URL de lancement, son scope et ses icônes sont relatifs au manifeste. Le service worker est servi dans le répertoire du projet et enregistré uniquement avec le scope `/component-flow-explorer/`, sans élargissement par en-tête ni enregistrement à la racine de l’origine ; un worker différent au même scope n’est pas remplacé.

Le cache porte un nom propre à l’application, à l’URL complète du scope et à l’empreinte SHA-256 des fichiers d’interface et du worker. La mise à jour installe les fichiers statiques, puis retire uniquement les anciens caches de cette application et de ce scope quand elle s’active. Pas de désinstallation d’autres workers ni d’activation forcée. Hors ligne, seuls les points d’entrée de l’explorateur et une liste fermée de ressources statiques ont un repli vers le cache. Les imports, projets et exports ne sont ni transférés ni stockés dans Cache Storage. Ce cloisonnement évite les collisions de noms ; les applications d’une même origine ne constituent pas une frontière de sécurité.

Le build garde le script embarqué protégé par hash, le réseau applicatif bloqué (`connect-src 'none'`) et les Blob workers XLSX. L’origine locale est autorisée par la CSP pour le worker, les icônes et le manifeste ; le service worker ne récupère que les ressources de l’explorateur. Les tests reproduisent le sous-chemin Pages, l’ouverture hors ligne et la coexistence avec les workers et caches voisins.
