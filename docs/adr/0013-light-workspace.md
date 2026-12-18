# ADR 0013 — Cartographie claire et analyse du périmètre visible

Décision acceptée le 18 décembre 2026.

Sur grand écran, la lecture des échanges et la comparaison des composants demandent des niveaux de détail différents. Cartographie emploie des cartes avec des pictogrammes locaux et un compteur. Architecture conserve ses formes spécialisées et son tracé direct initial. Les courbes de Cartographie se limitent aux liaisons simples pour conserver la distinction des boucles et des faisceaux. Une seule palette claire est maintenue.

Le classement porte sur les flux filtrés et compte chaque boucle une fois. Le tri est limité à la restitution des cinq premiers résultats. Le mode groupé reste le point d’entrée pour les imports volumineux. Les tests de rendu vérifient les compteurs, le focus et les tracés. Les tests navigateur vérifient aussi le filtrage, la navigation et la place réservée à la carte. Aucun changement de stockage ou de service externe.
