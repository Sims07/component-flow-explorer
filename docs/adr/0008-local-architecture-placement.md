# ADR-0008 — Règles locales de placement Architecture

- Statut : accepté.
- Liens : [ADR-0004](0004-component-graph-kinds.md), [ADR-0006](0006-local-import-restore.md).

Le placement personnalisé est une préférence de présentation de la vue Architecture, pas une reclassification du graphe. Un profil contient une liste ordonnée de fragments de noms, lignes et colonnes. La première règle correspondante s'applique ; la comparaison littérale est insensible à la casse et aux accents et couvre les deux noms source. L'aperçu utilise le fichier entier pour rester stable lorsque l'utilisateur filtre la carte. Sans correspondance visible, le moteur conserve exactement le placement existant. Avec correspondance, il aligne la grille par cellule ; les nœuds non couverts utilisent leurs catégories et colonnes par défaut, sans modification de leur type ni des flux. Cette grille privilégie les cellules explicites plutôt que la proximité EIP/topic.

Le port de persistance stocke uniquement les règles validées, pas le fichier, les exemples ni le graphe. L'adaptateur localStorage est isolé par application, chemin et version de format. Pas de migration des imports : l'absence de profil conserve la disposition historique. En cas d'échec à l'écriture le profil courant reste inchangé. Le retour au défaut efface les règles du profil courant sans effacer l'import. Aucun transfert ni synchronisation inter-appareils.
