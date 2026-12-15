# ADR-0004 — Types visuels et disposition du graphe

- Statut : proposé.
- Date : 2026-12-08.
- Liens : [ADR-0003](0003-large-scale-exploration.md).

Les fichiers n'exposent pas de type de composant garanti. La cartographie déduit des types indicatifs des mots (séparateurs ou casse), d'abord dans le nom technique, puis dans le nom affiché. Dans un même nom, la priorité est Topic, BDD, EIP, BFF, Batch, Front puis API/service. Un BFF ou Batch explicitement nommé dans le libellé peut préciser un type technique Front/API générique, sans écraser un Topic, une BDD ni un EIP. L'utilisateur peut remplacer cette estimation dans l'inspecteur sans modifier les données ni les exports structurés.

La mention « AM Gateway » (casse indifférente, dans le nom lisible ou technique) identifie un gateway d’authentification distinct. Cette règle précède la convention des acteurs sans tiret, mais ne remplace pas un acteur explicitement préfixé Ext_SI. La vue Architecture place les gateways sur une couche dédiée entre BFF et services. Leur filtre masque les gateways et leurs liaisons incidentes sans ajouter de liens directs ni modifier l’import.

Le marqueur `DESIR` (mot dans le libellé ou le nom technique, casse et accent indifférents, y compris entre séparateurs) distingue un bus d’intégration ESB dans la couche « Services et intégration ». Les types manuels et les marqueurs explicites d’acteur externe ou d’AM Gateway priment. Les bus ont leur forme et symbole de routage, une couleur turquoise, et un filtre avec compteur. Ce filtre retire uniquement les bus et les flux qui leur sont liés, sans inférer de liaisons.

L'affichage doit distinguer les types sans dépendre uniquement de la couleur. Cytoscape rend des polygones avec face elliptique locale pour les deux cylindres et un hexagone pour les EIP et une étiquette à pointe pour les BFF et un rectangle à coins coupés pour les batchs. Ni extension de rendu ni nouvelle requête. La vue par couches place Front au-dessus des BFF, qui précèdent les API/services, EIP, batchs et autres, puis Topic et BDD. Le placement déterministe utilise des lignes bornées par la racine du nombre de nœuds, indépendamment des arêtes. Il ne prétend pas définir une architecture physique ni un ordre d'exécution. En mode automatique la disposition en couches n'est utilisée que si un type est reconnu ; les groupes agrégés gardent leur disposition propre et les autres modes restent disponibles.

Aucun nouvel échange n'est créé. Les compteurs de l'inspecteur EIP décrivent les flux visibles Topic → EIP et EIP → Topic et ne prétendent pas inférer une intention de publication ou abonnement absente du fichier. Les tests couvrent la détection, les formes, les couches et les directions des échanges ; les fixtures sont fictives et la CSP reste inchangée.

L’onglet Architecture verrouille cette disposition et possède des filtres de types indépendants des autres vues. Masquer un type retire aussi ses flux incidents de la projection visible, sans créer de raccourcis entre les composants restants. Dans l’onglet Architecture, les traitements batch visibles occupent une colonne à droite des « API et services », dans le SI interne et avant la frontière ESB. La colonne disparaît si aucun batch n’est visible. Cette séparation ne change ni les liens ni la disposition de la Cartographie et n’implique aucun ordre d’exécution.

Avant l’inférence des types techniques, la convention d’import identifie les acteurs : le préfixe `Ext_SI` dans l’un des deux noms indique un acteur externe ; un libellé Appelant/Appelé non vide sans tiret indique un acteur. En l’absence du libellé, le nom technique seul ne déclenche pas la règle du tiret. Les acteurs (silhouette UML) et acteurs externes (losange) occupent la couche supérieure, indépendamment du sens de leurs flux. Les remplacements manuels priment sur l’inférence.

Les libellés de Cartographie et Architecture peuvent masquer un préfixe de code délimité par `--`, partagé par au moins trois composants distincts du jeu technique complet. C'est une projection de présentation, recalculée sur import/restauration, indépendante des filtres. Un nom raccourci doit rester distinct des noms d'origine et des autres candidats ; sinon le libellé complet est conservé. Cela ne change ni l'identité, ni la classification, ni la recherche, ni les exports structurés.

Le moteur de rendu des cartes techniques mesure le libellé dans la police utilisée sur le graphe. Il affiche au plus deux lignes, réduit légèrement la police si nécessaire en Architecture et propose le libellé complet au survol si les deux lignes ne suffisent pas. L’inspecteur conserve l’accès au nom source. La maille macro et les données ne changent pas.

Les cartes techniques gardent le tracé direct par défaut. Le contrôle « Tracé des flux » active le tracé orthogonal natif de Cytoscape (`taxi`) sans recalculer la disposition. Les boucles et les liaisons multiples entre les mêmes extrémités, y compris réciproques, restent courbes pour éviter leur superposition. Ce tracé ne cherche pas à contourner les autres composants ; il ne modifie ni les données ni les cartes macro.

## SI interne et frontière des échanges

La vue Architecture dédiée sépare horizontalement le SI interne, le couloir
« Frontière » (DESIR/ESB identifiés) et « Hors SI » (acteurs externes). Une zone
vide n'occupe pas de place. Cartographie garde sa disposition existante. Les
acteurs internes restent au-dessus des fronts ; les EIP ont leur bande juste
au-dessus des événements, distincte des bases de données. Le placement des EIP
privilégie les colonnes des topics directement liés dans l’un ou l’autre sens,
sans compter plusieurs fois les échanges parallèles. Un EIP sans lien visible
reste dans sa bande sans proximité prétendument inférée.

Les zones sont des repères graphiques, pas une règle d’appartenance métier
ni un changement de routage. Un échange direct reste direct et une entrée
externe garde son sens. Les filtres n’ajoutent aucun flux de remplacement.
Sur une carte de plus de 40 liens, sans sélection et avec Mode focus actif,
les liens sont atténués et leurs libellés masqués. La sélection conserve la
mise en évidence des appelants jusqu’à la racine ; couper Mode focus restitue
l’ensemble des traits. Le calcul reste local et testable sur données fictives.
