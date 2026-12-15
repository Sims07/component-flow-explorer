# Component Flow Explorer — cadrage

Statut : lots 1 à 3 fusionnés ; lot 4 de déploiement continu en validation.

| Champ | Valeur |
|---|---|
| Dépôt | Sims07/component-flow-explorer |
| Utilisateur | Architecte solution |
| Problème | Explorer des centaines de composants et les échanges orientés issus de fichiers d'échanges |
| Données | CSV / XLSX, 25 colonnes techniques ou export SSA ; données confidentielles |
| Volumes représentatifs | 426 composants, 889 flux ; stress synthétique cible 2 000 / 10 000 |
| Plateforme | PWA statique, Edge/Chrome et WebKit ; GitHub Pages compatible |
| Hébergement | Assets publics uniquement ; calcul local et dernier import dans le navigateur |
| Exclusions | Backend, IA, télémétrie, synchronisation entre appareils, données réelles dans le dépôt |

## Modèle métier

Un composant est une extrémité d'échange, identifié de préférence par son nom technique exact (espaces extérieurs supprimés). À défaut, son nom lisible est utilisé dans un espace d'identité distinct. Les ambiguïtés doivent être diagnostiquées à l'import ; ne pas fusionner automatiquement les homonymes. Un flux est un enregistrement orienté appelant → appelé, identifié indépendamment : les flux parallèles, réciproques et réflexifs sont préservés. Un type d'échange inconnu reste inconnu.

Un contexte initial Flow Exploration contient le graphe, les dépendances, les filtres et projections. Les groupes topologiques ne sont pas des domaines métier validés. Un chemin de dépendances n'est pas une preuve de propagation réelle d'une panne.

## Parcours et lots

1. Socle strict, modèle et tranche synthétique, contrôles qualité.
2. Design System, import CSV/XLSX et reprise du prototype (cartographie, dépendances, middleware, sécurité, volumétrie, détail et exports).
3. Exploration à grande échelle : regroupement automatique, flux agrégés, navigation multiniveau, focalisation, matrice DSM, cycles et métriques.
4. Livraison continue GitHub Pages : artefact validé, publication sur main, vérification du commit et du HTML publié.

Les imports doivent reconnaître Nom, Etat, Type de contrat, Appelant, Nom technique Appelant, Appelé, Nom technique Appelé, Protocole et nature, Complément Protocole, Middleware, Type d'échange (A/S), Transactionnel (O/N), Contrôle d'accès, Chiffrement données, Signature, Fréquence et Volumétrie, Format, Commentaire, Niveau de Sécurité, Volume Unitaire max des Fichiers en Mo, Volume max des fichiers transférés sur 24h en Mo, Nombre de fichiers Traités quotidiennement, Nombre d enregistrement traités, Taille Unitaire des messages en Ko, CF Référencé. Préserver valeurs brutes, distinguer manquant et zéro.

## Source applicative SSA

L’export SSA requiert les noms Émetteur et Récepteur ; Code SSA, Patrimoine et URL de site projet sont facultatifs. Il complète la source technique sans l’écraser. Les flux des vues Patrimoines et SSA reposent sur cet export. Un référentiel SSA / CO / CL facultatif sert à explorer la composition, les usages et les modules, avec des liens de navigation par nom vers le référentiel depuis les composants techniques et les SSA, sans créer de flux. Voir [ADR-0009](adr/0009-ssa-lineage.md).

## Exigences non fonctionnelles

Tests Chromium/WebKit, données fictives, aucune transmission des fichiers, contrôles d'encodage/format/volume et exports explicites. Mesurer import, calcul et rendu sur jeux synthétiques déterministes avant de fixer un budget de latence ; aucun SLA inventé. Objectif WCAG 2.2 AA, navigation clavier et alternative tabulaire au graphe.

## Schémas d’architecture

Un espace distinct permet de composer une vue d’architecture, à partir de SSA choisis dans les imports. On peut déplacer les blocs, ouvrir leurs CO et CL, choisir les échanges à afficher, annoter le dessin et l’exporter dans un format draw.io modifiable. L’atelier n’ajoute ni flux ni composants aux données importées. Voir [ADR-0010](adr/0010-architecture-studio.md).

## Regroupement métier de l’architecture technique

La vue Architecture peut condenser ses composants et leurs flux existants par patrimoine puis SSA, ou présenter tous les SSA. Le référentiel local relie les noms de CL et de CO aux SSA ; les correspondances incertaines restent séparées. La carte détaillée conserve les couches, les règles de placement et une vue de focus. [ADR-0011](adr/0011-business-architecture.md).
