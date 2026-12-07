# ADR-0003 — Exploration à grande échelle

- Statut : proposé dans le lot 3.
- Date : 2026-12-07

Le regroupement topologique utilise les voisins non orientés, avec des graines par degré décroissant et identifiant déterministe, puis un parcours en largeur limité à 24 composants par groupe. Les groupes ne sont ni des domaines métier ni des communautés optimales. Chaque composant appartient à un seul groupe ; les flux orientés, parallèles et réflexifs sont conservés dans les agrégats, y compris les flux internes en boucle. L'ouverture d'un groupe affiche son sous-graphe interne ; les échanges externes restent accessibles dans la vue agrégée. Les filtres sont appliqués avant le calcul.

La DSM conserve uniquement les cellules non nulles en mémoire ; elle rend au plus 20 lignes et 20 colonnes à la fois. Les cycles correspondent aux composantes fortement connexes, calculées par Kosaraju itératif (y compris les boucles sur soi), sans énumérer tous les chemins cycliques. Les métriques comptent les flux entrants/sortants et les voisins distincts ; les 50 composants les plus connectés sont affichés. Les groupes sont recalculés après filtrage. Pas de nouvelle dépendance ni de transmission. Les tests synthétiques couvrent 2 000 composants et 10 000 flux ; le rendu navigateur à cette taille doit être mesuré séparément avant de fixer un SLA. Aucun fichier métier ne doit être publié.
