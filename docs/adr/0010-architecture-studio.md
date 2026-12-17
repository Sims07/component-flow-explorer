# ADR-0010 — Atelier de schémas indépendant des sources

- Statut : accepté.
- Liens : [ADR-0007](0007-ssa-views.md), [ADR-0009](0009-ssa-lineage.md).

L’atelier compose des vues destinées à communiquer, différentes des cartographies qui visent à montrer les données importées. Le module Architecture Studio possède le dessin (position, dépliage, choix des flux et annotations) ; Flow Exploration possède les imports. Le shell lui transmet un catalogue en lecture seule. La liaison avec le référentiel réutilise la résolution par nom et la détection d’homonymes. Le glisser-déposer mémorise une copie de la composition, qui ne se réorganise pas à chaque import. Si le référentiel enrichit un SSA jusque-là sans composition, ses détails sont ajoutés sans déplacer sa carte.

Seuls les échanges SSA dont les deux extrémités figurent sur le schéma sont proposés ; ils ne sont ajoutés que sur sélection. Le référentiel décrit des rattachements, pas des flux : ouvrir un SSA ne répartit pas ses échanges entre les CO et CL. Un flux dessiné à la main ne modifie aucun import et se distingue par un trait pointillé. Cette première version ne rattache pas automatiquement les flux techniques aux CL.

Les schémas sont stockés sous une clé localStorage propre à l’atelier et à la portée de l’application. La lecture valide le format et les références ; un stockage invalide n’est pas écrasé par une sauvegarde automatique. Pas de service de rendu distant. L’export draw.io transporte des éléments éditables et la géométrie des blocs visibles. Le rendu HTML/SVG partage cette géométrie et permet des contrôles accessibles au clavier, sans intégrer d’éditeur externe.

Un tracé déplacé à la main mémorise un décalage horizontal facultatif, propre à la représentation du flux. Les ancrages restent liés aux deux nœuds. Le dessin et l’export partagent les mêmes points de passage ; le format de stockage reste compatible avec les schémas sans décalage.

Les points de départ et d’arrivée facultatifs sont des coordonnées relatives au contour de chaque bloc. Le déplacement et le dépliage conservent cette position. Le tracé orthogonal et ses points d’export sont calculés ensemble. Les fiches consultent le catalogue courant via le shell, sans copier les définitions et modules dans les dessins.

Les points intermédiaires et le décalage indépendant du libellé sont facultatifs dans le format v1. Les tracés manuels suivent les ancrages et conservent les points de passage en coordonnées du schéma. Le regroupement est un mode de lecture temporaire par couple orienté, type et état. L’export conserve chaque échange individuel. Le routeur recherche un détour orthogonal parmi des trajets candidats autour des obstacles, sans garantir l’absence de croisement dans toutes les configurations.

L’ajout de voisins et de chemins orientés est basé sur les échanges SSA importés uniquement. Il constitue une modification annulable du dessin. Les émetteurs et récepteurs restent identifiés par leurs rôles déclarés dans la source. Pour la disposition d’architecture, le shell fournit une fonction de placement qui lit le profil existant et applique les règles de nommage, sans dépendance de l’atelier vers le contexte technique.
