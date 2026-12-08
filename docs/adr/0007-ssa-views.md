# ADR-0007 — Échanges SSA et patrimoines

- Statut : proposé.
- Liens : [ADR-0004](0004-component-graph-kinds.md), [ADR-0006](0006-local-import-restore.md).

## Décision

Les échanges SSA et les échanges entre composants techniques sont deux sources, non deux formats interchangeables. Les deux commandes d’import sont explicites, chacune avec ses contrôles, sa copie locale et son effacement. La création de la copie SSA ne migre pas et ne réécrit pas le dernier import technique existant. Un fichier invalide ou un import annulé ne remplace aucune copie. Les mailles de navigation ne sont pas des opérations d’import.

Le modèle macro identifie les sous-systèmes par les noms Émetteur et Récepteur, en supprimant seulement les espaces extérieurs. Le préfixe et la casse sont conservés. Les codes textuels éventuels ne servent que de métadonnées ; les copies locales déjà enregistrées avec une identité par code restent lisibles. Le graphe représente exactement les échanges importés et mutualise les algorithmes de dépendances, de cycles et de DSM avec la maille technique. Les métadonnées applicatives sont traitées seulement dans leur vue. Les liens projet valides sont ouverts sur demande, sans préchargement. Comparer des libellés, des noms techniques ou des URL ne suffit pas pour rattacher le graphe technique au graphe SSA ; ce raccord ne fait pas partie de cette décision.

La maille Patrimoines est une projection des rattachements déclarés dans la source SSA, distincte des groupes topologiques de la maille technique. Les flux internes ne contribuent pas aux liens transverses. Les liens orientés parallèles restent comptés individuellement et associés à leurs échanges SSA d’origine. Un rattachement manquant reste visible et ne devient pas un patrimoine déclaré.

## Vérification

Les tests utilisent des exports fictifs. Ils vérifient la coexistence et la réouverture des deux imports, la conservation de la sauvegarde technique créée par la PWA existante et le calcul sans déduction de données absentes. Aucune valeur de sécurité, de trafic ou d’ordre d’exécution n’est imputée aux échanges SSA.

## Lecture des graphes macro

La légende distingue la couleur des nœuds (patrimoine) de celle des flèches (état en SSA ; liaison interne, transverse ou indéterminée en Patrimoines). La palette est construite sur l’import entier, pour qu’un filtre ne recolore pas les éléments restants. Grille, cercle, hiérarchie dirigée et force dirigée sont des dispositions visuelles, sans effet sur la nature des flux. La vue Patrimoines démarre en cercle et Impact en hiérarchie, sauf choix explicite. Le cadrage montre l’ensemble ; le zoom à 100 % privilégie la lecture des libellés, et les totaux sur flèches restent disponibles sur demande.

La légende est à côté du graphe sur ordinateur pour ne pas repousser la carte sous les commandes. Sur un écran étroit, le même contrôle reste visible avant la carte, replié à la première ouverture.
