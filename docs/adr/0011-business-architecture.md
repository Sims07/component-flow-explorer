# ADR-0011 — Synthèse métier de l’architecture technique

- Statut : accepté.
- Liens : [Composition SSA / CO / CL](0009-ssa-lineage.md), [Atelier indépendant](0010-architecture-studio.md).

Ce regroupement est une projection des échanges **techniques**, jamais un mélange avec l’export des échanges SSA. Un index de noms normalisés de CO et de CL retrouve leur SSA dans le référentiel ; on ne consulte ni IDs ni codes. Une identité correspondant à plusieurs SSA est conservée dans un groupe ambigu. En l’absence de correspondance, le composant reste non rattaché. Les acteurs externes constituent un groupe à part.

La projection résume chaque couple orienté en comptant les flux techniques réels, parallèles compris, et garde les flux internes en inspection. En ouvrant un patrimoine, on ne conserve que ses SSA et les groupes voisins pertinents. En ouvrant un SSA, le rendu réutilise le moteur d’architecture pour ses composants, avec les voisins hors groupe rabattus sur des blocs repliés à droite. On conserve les filtres techniques et les règles de disposition. Le focus montre un composant et ses voisins directs à l’intérieur du groupe ; pour un groupe de plus de 60 composants, on ouvre d’abord cette vue de focus. Les vues **Aucun** et **Groupes** (groupement topologique) restent distinctes.

Pas de sauvegarde nouvelle ni de copie des imports ; tout est calculé dans le navigateur. Le parcours est testé avec des données synthétiques.
