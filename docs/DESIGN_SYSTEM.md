# Design System et contrat UX

## Fondations
Définir palette, typographie, spacing, rayons, élévation, focus, motion, états sémantiques, thème initial et direction visuelle selon le produit. Tokens CSS sémantiques centralisés (`--ds-*`), composants partagés : Button, Field, TextInput, TextArea, Select, Checkbox, Switch, Alert, Progress, Dialog selon besoin. Le métier compose et gère le layout, ne redéfinit pas les contrôles. Pas de couleur brute hors fondations (sauf données métier documentées). Aucun thème sombre automatique ou nouveau thème sans demande et ADR/lot adapté. Ne pas recopier la palette Atelier de Companion.

## Accessibilité et ergonomie
Objectif WCAG 2.2 AA pour les interfaces web ; contraste texte normal >= 4,5:1, grand texte et composants non textuels concernés >= 3:1 ; focus visible, clavier, labels et erreurs associés, cibles adaptées (44 px visés pour contrôles usuels), zoom et responsive. Ne pas utiliser la couleur seule. Respecter reduced motion et forced colors. Préférer les contrôles natifs. Switch actif immédiatement reconnaissable par couleur, position et état accessible ; disabled distinct. Hiérarchie des actions, pas de lien discret pour action principale.

## Contrat pour toute action asynchrone
- Avant : action repérable, libellé précis, conditions et validation claires.
- Dès le clic : état en cours immédiat, empêcher doublons, désactiver seulement les actions incompatibles.
- Pendant : afficher étape connue, durée mesurée si utile, progression uniquement mesurée ; aucun pourcentage fictif. Statut annoncé via role=status ; erreurs via alert selon besoin.
- Interruption : proposer annulation quand possible, propager AbortSignal, ignorer réponse tardive, préserver données validées. Documenter si opération serveur non annulable.
- Fin : succès exploitable ; erreur compréhensible, réessai sûr, données conservées. Pour écriture, éviter doublons/idempotence.
- Navigation : état long dans service/store approprié, pas exclusivement dans composant démontable ; retour à la tâche identifiable. Ne pas promettre persistance après fermeture du navigateur sans preuve.
- Tests : lancement, double clic, réussite, erreur, annulation et navigation pour tâches longues ; vérifier clavier et statuts accessibles.

## Storybook et régression
Stories des composants et variantes significatives (actif, disabled, erreur, loading), vrais styles dans le même ordre de cascade que l'app. Données synthétiques, pas de réseau. Build Storybook en CI. Tests composants et E2E desktop/mobile des parcours critiques ; captures/trace sur échec. Captures seules = preuves, pas comparaison visuelle automatique ; si snapshots retenus, baselines versionnées, environnement stable et revue des changements. Un changement UI inclut les stories et tests concernés. Vérifier le rendu réel, pas seulement la présence de CSS.

La navigation des vues utilise un soulignement pour la sélection et défile horizontalement sur petit écran. Les indicateurs présentent les totaux de la projection filtrée. Le canevas quadrillé et son pied de légende distinguent le graphe des commandes et de l’inspecteur.

L’import CSV/XLSX affiche une progression indéterminée et annonce les étapes de lecture, validation et construction de la cartographie. Le navigateur a une occasion de rendre l’état de chargement avant les traitements synchrones ; l’animation peut toutefois s’interrompre pendant un calcul synchrone. L’annulation conserve le jeu précédent et ignore les résultats tardifs. Aucun pourcentage non mesuré n’est affiché.

Un changement de disposition affiche une progression indéterminée au-dessus du graphe, avant le calcul. Un choix suivant remplace un choix encore en attente ; l’export PNG est indisponible jusqu’à la fin du calcul. Les filtres et la sélection restent en place. Le dessin reste synchrone : le texte reste visible, mais l’animation peut marquer une pause pendant le calcul.

Les tableaux triables utilisent des boutons natifs dans les en-têtes, des flèches visibles et `aria-sort` sur la colonne active. Le tri est numérique pour les mesures et alphabétique (français) pour les noms. Une nouvelle activation inverse le sens sans recréer les en-têtes ni déplacer le focus clavier.

La matrice DSM utilise une scorecard à seuils fixes (0 gris, 1 vert, 2–4 jaune, 5–9 orange, 10 et plus rouge). Les nombres de flux exacts restent visibles et une légende explicite distingue intensité des échanges et criticité. Les mêmes seuils s'appliquent aux groupes et composants, indépendamment de la pagination et des filtres. Les en-têtes restent lisibles lors du défilement et la matrice conserve sa pagination.

Sur ordinateur avec pointeur fin, la densité compacte du Design System utilise une hauteur minimale de 32 px et un espacement de 8 px ; les contrôles tactiles et petits écrans conservent 44 px. Les panneaux de filtres et d’inspection se replient indépendamment et proposent deux largeurs sur grand écran ; les réglages restent dans la session de la page, sans stockage persistant. Une sélection rouvre l’inspecteur. La barre du graphe sépare les commandes de rendu de la navigation et indique le zoom réel. Le plein écran natif est proposé si le navigateur le permet. Les indicateurs restent textuels et une bande de répartition expose aussi les pourcentages des types d’échange. Les règles de calcul et les données importées sont inchangées.

La cartographie propose une disposition automatique (force dirigée sur les graphes de 120 nœuds et 600 liens au plus, grille au-delà) et des dispositions explicites, y compris pour les groupes. Les libellés apparaissent à partir d'une taille lisible à l'écran. Le mode focus atténue les éléments hors voisinage sans filtrer les données ; il peut être désactivé. La molette est trois fois plus sensible en échelle logarithmique que le mode précision (Maj ou Ctrl + molette) ; elle conserve le point sous le curseur. Le double-clic centre un nœud à un zoom d'au moins 100 %. La mini-carte locale représente les positions des nœuds et le rectangle de la vue ; un clic recentre sur le point choisi, le clavier recentre sur le graphe. Les liens ne sont pas redessinés dans la mini-carte, pour limiter le coût sur les grands graphes.

La DSM propose un ordre commun aux deux axes (topologique par groupes indicatifs, alphabétique, ou nombre total de flux entrants et sortants). Un sélecteur de composant/groupe rejoint sa page diagonale et marque ses en-têtes ; les pages restent indépendantes et peuvent être réalignées. Les cellules non nulles sont des boutons accessibles ouvrant les contrats correspondants dans l’inspecteur, paginés par 50 ; le retour conserve la cellule et la page de contrats. Les totaux portent sur toute la projection selon le type de flux choisi, non sur la seule page. La diagonale est soulignée par un contour discontinu ; ↔ signale une réciprocité directe dans la mesure choisie, ⟳ un arc interne à une composante fortement connexe au niveau composant sur l’ensemble des types de flux de la projection. Une réciprocité entre groupes n’est pas une preuve de cycle. Les volumes métier et la criticité ne sont pas assimilés aux nombres de contrats.

Dans Architecture, chaque filtre de type est une case légendée par une vignette reprenant la géométrie et la couleur du nœud. Les vignettes SVG locales sont décoratives pour le lecteur d’écran : le nom et l’état de la case restent accessibles. Le sélecteur Couleur s’applique aux flux, pas aux types de nœuds.

Les compteurs des trois mailles (technique, SSA et patrimoines) partagent une rangée de chiffres grands, avec leurs libellés en dessous. Le sélecteur **Périmètre** choisit la maille ; seuls les modes d’analyse sont des onglets. Ils suivent les statistiques, avant les filtres. Les avertissements non bloquants d’import SSA sont réservés à la console locale (résumés agrégés, sans données source). Sur petit écran, ils défilent horizontalement sans augmenter la hauteur de l’en-tête. Les détails et erreurs d’import restent accessibles dans **Sources** ; une restauration ou une sauvegarde réussie ne crée pas de notification. La version, les actions de mise à jour et leur résultat sont regroupés dans **Version**, sans ligne de statut au-dessus de la carte.

## Carnet d’architecture

Le thème clair ivoire et vert reprend la maquette validée. Les chiffres restent grands et centrés avec leurs libellés, sous un filet ; le sélecteur de périmètre et les compteurs partagent une rangée lorsque la largeur le permet. Le titre de vue (24 px) et l’onglet actif souligné situent la vue ; le périmètre et les compteurs restent secondaires.

Sur ordinateur, **Explorer** et **Analyser** (périmètre Composants techniques) partagent une rangée fixe : onglets à gauche, historique et choix du périmètre à droite. Le titre reste disponible pour la navigation assistée, sans dupliquer l’onglet à l’écran. Le fil d’Ariane d’une sélection appartient au contenu ; les indicateurs du périmètre sont après la zone de travail. Les vues SSA, Patrimoines, Référentiel et la navigation compacte conservent leurs contrôles dédiés.

Dans **Architecture**, le graphe s’étend jusqu’à la colonne qui accueille l’inspecteur, puis la légende filtrante. La recherche générale reste accessible via **Filtres** et a son propre état d’affichage dans cette vue. Les couches effectivement visibles sont comptées et repérées sur la carte ; leurs libellés suivent le panoramique et le zoom et se masquent sur petit écran. Les couleurs pastel et les formes des nœuds sont des repères visuels complémentaires. Les couches conservent leurs règles de classement ; les fichiers importés, les exports de flux et la persistance locale ne changent pas.

## Hiérarchie de lecture et densités (lot 7)

Les rôles typographiques utilisent des tokens partagés : titre principal 28–32 px, section 24 px, carte ou titre d’entité 20 px, texte courant 16 px, texte dense et légende 14 px, métadonnées 12 px à l’échelle par défaut. La base relative conserve les dimensions des cartes et canevas existants et respecte la préférence de taille de police du navigateur. Les espaces de découverte et d’analyse guidée utilisent la densité confortable (48 px, recherche 52 px), les espaces de cartographie, DSM et Composer restent compacts (32 px avec pointeur fin, 44 px sur petit écran ou tactile). Les commandes secondaires ne concurrencent pas les tâches principales : les trois espaces ont des cartes accessibles et le menu principal fixe utilise des entrées de 18 px (16 px sur mobile), une sélection contrastée et des onglets contextuels de 16 px (exception du bandeau mobile sur deux lignes : cibles larges de 34 px minimum pour les espaces, 44 px pour les utilitaires), tandis que les raccourcis et l’historique gardent une présentation plus discrète. Les compteurs de l’accueil sont regroupés par source disponible sans confondre les SSA référencés et ceux des échanges ; les vues guidées affichent les compteurs du filtre courant à 32 px. La géométrie des objets et flux du canevas Composer n’est pas modifiée.

Dans Explorer > Composition SSA, la représentation graphique par défaut utilise les symboles du Composer, des CO en grille et des CL sélectionnables. Un inspecteur affiche les métadonnées et les liens d'usages/flux du CL. L'arborescence demeure disponible comme alternative textuelle. Ajuster restaure l'échelle naturelle ; Maj+molette ou les boutons changent le zoom, le fond se déplace à la souris. Sur petit écran, l'inspecteur passe sous le canevas. La composition n'infère pas d'échanges à partir des rattachements.
L'option « Afficher les échanges SSA » présente les contrats importés et leurs directions, uniquement si le rapprochement du SSA est unique. Ils restent au niveau SSA : aucun lien entre CL n'est déduit.

Le bouton **Accueil** (icône maison et libellé) reste dans le bandeau, séparé des
trois espaces de travail. **Explorer pas à pas** est une carte de l’accueil ; le
parcours actif appartient à Explorer et conserve ses étapes. Les commandes de
retour et d’avance apparaissent en contexte, uniquement si un historique est
disponible, et utilisent le même historique que le navigateur. Composer
n’affiche pas ces flèches : Annuler et Rétablir y concernent seulement le schéma.

## Poste de travail clair
La barre de navigation vert forêt reste le repère commun. Les surfaces sont claires même si le système demande un affichage sombre. Sur ordinateur, les indicateurs compacts d’Explorer libèrent de la hauteur. Dans Analyser, les valeurs sont présentées dans des cartes et le classement utilise des jauges avec une valeur textuelle. Le bleu et l’ocre distinguent les échanges synchrones et asynchrones en complément du trait continu ou discontinu. Les halos du graphe utilisent les couleurs des arêtes et une bordure verte pour la sélection.

### Lecture des relations
En mode clair, le contour émeraude signale le composant sélectionné. Les flèches et les compteurs distinguent les deux sens. Le motif discontinu identifie l’asynchrone sur la carte. Les commandes de carte sont flottantes sur ordinateur, la recherche compacte reste accessible au clavier. L’inspecteur conserve le nom complet et les attributs techniques sous les relations directes. Voir la story DirectConnections.

Dans les cartes techniques, le mode focus permet de suivre le chemin sortant d’un composant, un saut à la fois, au double-clic ou avec **Voir les flux suivants** dans l’inspecteur. Les flux déjà dépliés restent repérés pendant l’exploration ; le fond de carte ou **Effacer le chemin** les réinitialise. Les filtres et le périmètre ne changent pas : l’inspecteur indique si des flux sortants sont masqués. Hors mode focus, le double-clic conserve son zoom. Les nœuds agrégés et la vue Dépendances gardent leur fonctionnement dédié.

Dans **Composer**, l’état d’un composant est représenté par un fond clair et une bordure bleue (existant), rouge (à supprimer ou archivé) ou orange (modifié). La sélection reprend le halo émeraude d’Explorer (6 px, 32 % d’opacité, contour de 2 px) pour les SSA, CO, CL et composants libres, sans remplacer la bordure ni le fond d’état. Le nom reste foncé ; à la désélection, le halo disparaît. L’inspecteur indique l’état en toutes lettres et permet de le modifier uniquement dans le schéma. Les états CL explicites du référentiel sont conservés à l’affichage ; une modification locale est prioritaire. Les notes ne sont pas concernées et la palette est reprise dans l’export draw.io.
Les **flux** reprennent la palette des composants : bleu pour les flux existants, vert pour les nouveaux ou futurs, rouge pour les flux à supprimer ou archivés, orange pour les flux modifiés. Sans état reconnu, un flux importé est représenté en bleu et un flux manuel en vert, sans inventer ni modifier l’état source. Le trait, la pointe et le libellé partagent la couleur ; les flux futurs et manuels restent en pointillé. L’état d’origine est lu dans l’échange ; l’inspecteur peut le remplacer pour ce schéma sans modifier le fichier. Les états différents ne sont pas regroupés, et l’export draw.io conserve les couleurs et les tracés.

## Commandes segmentées (maquette C)

Les familles de commandes utilisent un conteneur `ds-segment` nommé, dont les boutons natifs conservent leurs libellés, leur focus et leurs états. L’action principale reste pleine et verte ; les commandes secondaires ont un fond transparent et les états actifs un fond vert pâle avec un filet contrasté. Les onglets, les commandes de carte et les contrôles d’analyse suivent le même langage visuel. Le bandeau forêt et les couleurs métier des objets et flux restent inchangés. Les groupes peuvent passer à la ligne et conservent les cibles tactiles du Design System. Les icônes locales sont décoratives et les commandes compactes gardent leur libellé accessible et une infobulle.

### Architecture et accueil, largeur de travail

Dans **Architecture**, le bandeau compact place le regroupement et la recherche à gauche,
les filtres et le mode focus à droite. **Affichage** ouvre le tracé, la couleur, les
libellés et la largeur des panneaux au-dessus de la carte sans déplacer le graphe.
Sur ordinateur, les filtres généraux sont également superposés ; la légende de types reste
dans son panneau. En mode regroupé, la recherche du bandeau localise un composant et
le filtre de nom reste dans la légende. Le contexte du regroupement et ses compteurs
se lisent sous la carte. Les commandes reviennent à la ligne sur petit écran.
L’**Accueil** utilise la largeur du poste avec les marges des autres vues ; ses cartes
et compteurs se réorganisent selon la place disponible.

Dans **Composer**, seul le canevas masque les barres de défilement natives : le glissement du fond, le zoom et **Ajuster** restent disponibles. Les panneaux et le reste de la page conservent leur défilement habituel.
