# Livraison, GitHub et CI/CD

## Flux
1. Cadrer critères, non-objectifs, données, architecture et risques ; découper si utile en lots testables et fusionnables indépendamment.
2. Lire l'état actuel de main et PR ouvertes. Créer branche courte depuis base à jour. Éviter collisions entre lots parallèles ; coordonner fichiers communs.
3. Implémenter code + tests + doc ; commits lisibles. Exécuter contrôles accessibles localement, ouvrir PR avec critères et preuves. Ne pas commiter secrets, artefacts ou données réelles.
4. Contrôler tous les checks requis sur le SHA HEAD actuel, et non le vert d'un ancien commit. Si checks absents/en cours/échoués, lire logs, corriger et relancer. Aucun contournement, aucun faux vert.
5. Après vert, relire diff complet (métier, dépendances, tests, UX, sécurité, performance, documentation). Toute modification invalide le vert précédent : retour au point 4. Vérifier conflits et revue requise ; ne pas se substituer à une approbation indépendante obligatoire.
6. Fusion autorisée pour les réalisations demandées après validation complète ; mode squash par défaut si accepté par le dépôt, sinon politique GitHub. Vérifier HEAD avant fusion, statut réellement merged et, si demandé, déploiement + smoke test. Aucun push direct main. Les migrations destructives, coûts, exposition de données et changements hors périmètre nécessitent accord spécifique.

## Pipeline cible
PR : checkout, Node fixé, npm ci, format/lint, typecheck, discovery, architecture, tests et couverture, build, Storybook si UI, E2E Chromium/WebKit et sécurité. Publier rapports, traces et captures même si échec (sans données sensibles). Préférer réutiliser les résultats de tests plutôt que trois exécutions identiques. Jobs/checks nommés de façon stable ; aucune étape obligatoire `continue-on-error`. Rejouer sur main si nécessaire ; déploiement uniquement sur main validée, artefact buildé et versionné, environnement protégé si requis. Aucun commit de badge automatique sur main : publier métriques en artefact ou service approuvé.

Configurer protection/ruleset main : PR obligatoire, checks requis, branche à jour ou merge queue selon concurrence, interdiction force push/suppression, permissions minimales. Si droits admin absents, documenter configuration manuelle et ne pas simuler l'activation. Éviter les workflows ignorés par filtre de chemins lorsqu'un check est requis. Distinguer statut CI PR et statut de déploiement.

## Definition of Ready / Done
Ready : objectif, critères vérifiables, non-objectifs, données et dépendances connus ou hypothèses documentées. Done : critères prouvés, tests adaptés, docs, CI verte SHA actuel, relecture complète, fusion confirmée, déploiement si demandé. Blocage = état réel indiqué ; pas de promesse de surveillance en arrière-plan. Déploiement : version visible/commit, smoke test, procédure de rollback (migrations compatibles ou restauration explicitement planifiée).

## Publication GitHub Pages

- Initialisation administrative : [Settings > Pages](https://github.com/Sims07/component-flow-explorer/settings/pages), sélectionner **GitHub Actions** comme source. Vérifier l’environnement `github-pages` et restreindre le déploiement à `main`. Aucun secret personnalisé nécessaire. La configuration administrative n’est pas effectuée par le workflow.
- `Quality / quality` garde son nom et ses contrôles. Après succès, le job empaquette uniquement `dist/` (HTML autonome avec CSP, manifeste, icônes, service worker et `commit.txt` contenant le SHA construit). Les PR testent aussi la création de cet artefact, mais ne déploient jamais. Les artefacts sont conservés sept jours.
- `deploy` dépend de `quality` et n’est autorisé que pour un push ou un lancement manuel sur `main`. Il utilise l’artefact exact du même run, sans reconstruction, avec permissions Pages et OIDC limitées au job. Les runs d’une même référence sont annulés au profit du plus récent.
- Le smoke test HTTPS compare le SHA de `commit.txt` et les empreintes SHA-256 du HTML, du manifeste et du service worker servis à celles du build. Les tentatives sont bornées pour tolérer la propagation CDN. Une divergence rend le job rouge ; cela ne retire pas automatiquement une publication déjà effectuée. Les tests navigateur sont exécutés avant publication.
- URL cible : https://sims07.github.io/component-flow-explorer/ ; [commit publié](https://sims07.github.io/component-flow-explorer/commit.txt). Ne considérer la publication vérifiée que si le job deploy est vert et le commit attendu accessible.
- Première publication ou relance après activation : Actions > Quality > Run workflow > main. En cas de régression applicative, créer une PR de revert vers le dernier état valide ; après fusion, la même chaîne reconstruit, teste et publie le revert. En cas de problème de configuration, corriger la configuration puis relancer Quality sur main. Ne pas déployer un ancien SHA par contournement des checks.
