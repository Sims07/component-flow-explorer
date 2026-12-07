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

Les tableaux triables utilisent des boutons natifs dans les en-têtes, des flèches visibles et `aria-sort` sur la colonne active. Le tri est numérique pour les mesures et alphabétique (français) pour les noms. Une nouvelle activation inverse le sens sans recréer les en-têtes ni déplacer le focus clavier.

La matrice DSM utilise une scorecard à seuils fixes (0 gris, 1 vert, 2–4 jaune, 5–9 orange, 10 et plus rouge). Les nombres de flux exacts restent visibles et une légende explicite distingue intensité des échanges et criticité. Les mêmes seuils s'appliquent aux groupes et composants, indépendamment de la pagination et des filtres. Les en-têtes restent lisibles lors du défilement et la matrice conserve sa pagination.

Sur ordinateur avec pointeur fin, la densité compacte du Design System utilise une hauteur minimale de 32 px et un espacement de 8 px ; les contrôles tactiles et petits écrans conservent 44 px. Les panneaux de filtres et d’inspection se replient indépendamment et proposent deux largeurs sur grand écran ; les réglages restent dans la session de la page, sans stockage persistant. Une sélection rouvre l’inspecteur. La barre du graphe sépare les commandes de rendu de la navigation et indique le zoom réel. Le plein écran natif est proposé si le navigateur le permet. Les indicateurs restent textuels et une bande de répartition expose aussi les pourcentages des types d’échange. Les règles de calcul et les données importées sont inchangées.

La DSM propose un ordre commun aux deux axes (topologique par groupes indicatifs, alphabétique, ou nombre total de flux entrants et sortants). Un sélecteur de composant/groupe rejoint sa page diagonale et marque ses en-têtes ; les pages restent indépendantes et peuvent être réalignées. Les cellules non nulles sont des boutons accessibles ouvrant les contrats correspondants dans l’inspecteur, paginés par 50 ; le retour conserve la cellule et la page de contrats. Les totaux portent sur toute la projection selon le type de flux choisi, non sur la seule page. La diagonale est soulignée par un contour discontinu ; ↔ signale une réciprocité directe dans la mesure choisie, ⟳ un arc interne à une composante fortement connexe au niveau composant sur l’ensemble des types de flux de la projection. Une réciprocité entre groupes n’est pas une preuve de cycle. Les volumes métier et la criticité ne sont pas assimilés aux nombres de contrats.
