# ADR-0003 — Exploration à grande échelle

- Statut : proposé dans le lot 3.
- Date : 2026-12-07

Le regroupement topologique utilise les voisins non orientés, avec des graines par degré décroissant et identifiant déterministe, puis un parcours en largeur limité à 24 composants par groupe. Les groupes ne sont ni des domaines métier ni des communautés optimales. Chaque composant appartient à un seul groupe ; les flux orientés, parallèles et réflexifs sont conservés dans les agrégats, y compris les flux internes en boucle. L'ouverture d'un groupe affiche son sous-graphe interne ; les échanges externes restent accessibles dans la vue agrégée. Les filtres sont appliqués avant le calcul.

La DSM conserve uniquement les cellules non nulles en mémoire ; elle rend au plus 20 lignes et 20 colonnes à la fois. Les cycles correspondent aux composantes fortement connexes, calculées par Kosaraju itératif (y compris les boucles sur soi), sans énumérer tous les chemins cycliques. Les métriques comptent les flux entrants/sortants et les voisins distincts ; les 50 premiers composants selon le tri actif sont affichés (par défaut, total des flux décroissant). Le tri porte sur tous les composants filtrés, avant limitation à 50. Les cycles sont triables par taille ou par premier nom de composant, et leur détail reste dépliable. Les groupes sont recalculés après filtrage. Pas de nouvelle dépendance ni de transmission. Les tests synthétiques couvrent 2 000 composants et 10 000 flux ; le rendu navigateur à cette taille doit être mesuré séparément avant de fixer un SLA. Aucun fichier métier ne doit être publié.

Les dispositions de rendu n'affectent ni le regroupement topologique ni les calculs. Le mode automatique utilise une force dirigée jusqu'à 120 nœuds et 600 liens puis une grille pour borner le coût du placement ; l'utilisateur peut choisir explicitement une autre disposition. L'épaisseur des liens agrégés suit une échelle logarithmique plafonnée (pas une mesure de criticité). L'atténuation du voisinage ne modifie pas les données, les indicateurs ni les exports CSV. La mini-carte est dessinée en mémoire à partir des positions du moteur, sans dépendance ni requête réseau.

La projection DSM indexe les références des flux par paire orientée, sans matrice dense ; les totaux entrants/sortants sont calculés en un passage sur les flux retenus par la mesure. L’ordre topologique réutilise les groupes et leurs membres, sans optimisation de partition ni modification de leur sémantique. Les marqueurs de réciprocité suivent la mesure, tandis que les cycles de composants suivent la projection globale filtrée, tous types d’échange. Les liens internes aux groupes ne sont pas interprétés comme des cycles. Une cellule agrégée conserve la liste exacte des contrats et permet l’inspection paginée. La limite de 20 × 20 cellules de dépendance est inchangée.

## Lecture locale des motifs de matrice

Un encart au-dessus du tableau explique au plus trois motifs, avec des exemples
de cellules qui ouvrent directement la bonne page de la DSM. Le calcul parcourt
les paires orientées non nulles de la projection affichée, sur tous les axes,
après les filtres et le choix du type de flux. Une paire répétée ou réflexive
ne gonfle pas les motifs. Les formes sont des observations, pas un score de
criticité ni une qualification automatique de l'architecture.

- **Cycle** : plus grande composante fortement connexe d’au moins deux éléments,
  avec un chemin témoin. En vue agrégée, on parle seulement de **cases en
  miroir**, jamais d’un cycle réel de composants ou de SSA.
- **Ligne / colonne chargée** : au moins 3 voisins distincts, et au moins la
  racine du nombre d’éléments arrondie à l’entier supérieur. On montre la
  plus forte concentration.
- **Blocs isolés** : au moins deux ensembles faiblement connexes de deux
  éléments ou plus. Les éléments isolés ne comptent pas. Ils forment des
  blocs diagonaux si les axes sont réordonnés en conséquence.
- **Triangle** : au moins quatre paires hors diagonale, toutes du même côté
  dans le tri courant. Cela ne suffit pas à reconnaître des couches.

L'analyse utilise des index clairsemés et réutilise la détection itérative
des cycles. Elle ne modifie ni les données ni le tri, ne demande aucune
configuration et n'appelle aucun service ni LLM. Tests : graphes synthétiques
et accès au témoin à travers la pagination et les filtres.
