# ADR 0014 — Colonnes et relations directes

Décision acceptée le 18 décembre 2026.

Le classement par type ne suffit pas pour lire une chaîne d’appels sur un écran large. L’option de lecture horizontale complète les dispositions existantes. Elle regroupe les composantes fortement connexes au même niveau puis calcule les profondeurs sur le graphe condensé. Trois passes aller-retour ordonnent les voisins par barycentre. Cette heuristique ne garantit pas l’absence de croisements.

Le choix automatique s’applique jusqu’à 100 composants et 600 flux et conserve les couches si la grille dépasse douze colonnes ou douze lignes. Le choix explicite reste disponible. Les graphes groupés et la vue Architecture conservent leurs dispositions propres. Les flux parallèles, réciproques et réflexifs gardent leur routage distinct.

Le cadrage tient compte des outils flottants et de la mini-carte. Les tests couvrent les cycles, les arêtes parallèles, le changement de disposition et la lecture des relations dans les deux sens. Les seuils pourront être revus à partir de graphes fictifs supplémentaires. Aucun nouveau stockage ni accès distant.
