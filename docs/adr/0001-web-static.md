# ADR-0001 — Web statique et contexte Flow Exploration

- Statut : accepté dans le périmètre des trois lots autorisés
- Date : 2026-12-07
- Décideurs : propriétaire du projet, mise en œuvre agent

## Contexte

Le prototype HTML a prouvé l'import de flux et l'intérêt du graphe, mais le rendu exhaustif est illisible sur 426 composants / 889 flux. Le dépôt impose des sources strictement typées, testées et découplées.

## Décision

TypeScript strict, Vite et DOM natif sans React ; un seul bounded context Flow Exploration. Le domaine n'importe ni moteur graphique ni API navigateur ; configuration TypeScript spécifique sans DOM ni Node. Le composition root assemble les adaptateurs. Base Vite relative pour GitHub Pages. Cytoscape est prévu au lot 2, derrière une interface de rendu. Storybook profil HTML prévu avec le Design System au lot 2. Le build HTML autonome est un livrable distinct à valider au lot 2 ; le build Pages ne dépend pas de ce packaging.

Les données importées restent en mémoire, sans télémétrie, CDN ni serveur de données. Le dépôt public ne contient que des fixtures artificielles. Les identités techniques sont comparées exactement, sans rapprochement approximatif.

## Qualité et conséquences

Node 22.16.0 / npm 10.9.2 comme point de départ reproductible ; versions des outils et résolution transitive reprises de lockfiles publics existants (Companion pour l'outillage générique, Nest pour Prettier), sans code métier. Validation npm ci, audit, tests et compatibilité requise avant fusion ; pas de prétention à une installation déjà réalisée. Les seuils de couverture sont 80 % lignes / 70 % branches global et 90 % / 85 % cœur métier. Seule l'entrée de composition main.ts est exclue, vérifiée par E2E. Les rapports incluent les quatre métriques. Les contrôles d'architecture AST et de découverte ont leurs propres tests négatifs.

Réexaminer la stack si le DOM natif devient complexe ou si les performances du graphe ne répondent pas aux mesures. Le passage à React n'est pas requis pour publier sur Pages.

La CI initiale a révélé un échec de formatage (preuve de contrôle négatif) et des peers optionnels inutiles, retirés du lockfile. ESLint 9.39.5 est signalé hors support par npm ; suivi de mise à niveau à réaliser sans affaiblir les contrôles. Les protections de branche sont actuellement désactivées et l'API d'administration retourne 403 ; leur activation doit être réalisée dans Settings par le propriétaire.
