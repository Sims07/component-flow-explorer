# Architecture — DDD et ports/adaptateurs

## Principes
Monolithe modulaire par défaut ; DDD stratégique pour découvrir les bounded contexts, langage ubiquitaire, invariants et relations. Utiliser entités, value objects et agrégats uniquement quand ils clarifient le modèle. Aucun découpage par technologie seul. Les frontières suivent les responsabilités métier ; ne pas créer un contexte par écran ou par table.

```text
src/
  main.tsx                    # composition root, assemblage des dépendances
  shell/                      # navigation, orchestration inter-contextes
  <bounded-context>/
    domain/                   # règles, invariants, objets métier purs
    application/              # cas d'usage, orchestration métier
    ports/                    # contrats d'entrée/sortie, types indépendants
    adapters/                 # HTTP, stockage, fournisseurs, mapping
    ui/                       # présentation, événements, état de vue
    api/index.ts              # façade publique, types/événements stables
  shared/                     # primitives véritablement transversales
    ui/design-system/
    domain/                   # petit shared kernel si justifié
    adapters/                 # technique mutualisée sans logique métier
```

Ne créer que les dossiers utiles. Les adaptateurs entrants UI appellent les cas d'usage ; les sorties concrètes sont injectées.

| Couche | Dépendances internes autorisées |
|---|---|
| domain | domain propre et noyau pur partagé |
| ports | domain, ports propres |
| application | domain, ports, application propre, noyau pur partagé |
| adapters | domain, ports, utilitaires techniques ; pas d'UI ni d'implémentation applicative |
| ui | API/cas d'usage/ports d'entrée, types métier, Design System, noyau pur partagé ; pas d'adaptateur concret |
| api | contrats et cas d'usage qu'elle expose ; pas d'UI ni d'adaptateurs concrets |
| composition root | assemblage de toutes les couches, pas de règles métier |

Entre contextes : importer uniquement l'API publique de l'autre contexte, même pour les types. L'intégration inter-contexte se fait dans le shell ou via un port et un adaptateur dédié ; le domaine reste indépendant. Éviter cycles, accès directs aux données d'autrui, objets partagés mutables. Les événements décrivent un fait accompli, sont typés/versionnés lorsque nécessaire et ont un consommateur explicite. Documenter synchronisme, gestion d'erreur et idempotence si pertinente.

## Contrôles automatisés
Scanner tous les fichiers source, résoudre imports relatifs/alias, imports de types, réexports et imports dynamiques statiques. Utiliser AST TypeScript ou outil de graphe adapté plutôt qu'une simple regex sur quelques fichiers. Refuser les imports interdits, cycles, API navigateur/React dans le domaine, dépendances transversales privées. Les exceptions sont explicites, documentées et testées ; pas d'exclusion générale. Tester le contrôleur lui-même sur cas permis/interdits. Les tests fonctionnels ne sont pas des tests d'architecture.

## Décisions et évolutions
ADR pour stack, frontière métier, stockage, sécurité, contrats externes et décisions difficiles à inverser. Documenter contexte, options, conséquences, tests et migration. Toute évolution d'API ou de schéma traite compatibilité, données existantes et restauration. Pas de framework de médiation, bus ou microservice sans besoin démontré.

Le profil local de placement est un réglage de la seule vue Architecture : [ADR-0008](adr/0008-local-architecture-placement.md).

L’atelier de schémas conserve le dessin local séparément des sources analysées : [ADR-0010](adr/0010-architecture-studio.md).

Le shell coordonne les parcours et la recherche transversale. Chaque explorateur fournit sa propre fonction de restauration. Voir [ADR-0012](adr/0012-navigation.md).

Le module `shell/guides` produit les parcours à partir des modèles importés et des clés de rapprochement du domaine. Le panneau ne connaît que des choix et des destinations. Le contrôleur de navigation conserve les étapes, filtres et pages en mémoire selon [ADR-0012](adr/0012-navigation.md).

Les huit analyses utilisent un tableau de bord distinct de la navigation hiérarchique : les résultats sont filtrés et paginés localement, et les détails sont ouverts dans l’inspecteur. Les visualisations utilisent les mêmes résultats filtrés que le tableau. La sélection, le filtre et la catégorie sont restaurés avec l’étape ; ouvrir un explorateur reste une action explicite.

Le module `shell/discovery-home` compose les cartes d’entrée et les indicateurs groupés à partir des sources en mémoire. Les cartes appellent les mêmes commandes que la navigation principale ; aucune route, règle de rapprochement ou donnée métier supplémentaire n’est créée. Les densités et rôles typographiques sont centralisés dans le Design System.

La navigation du shell maintient trois destinations principales stables. Les explorateurs conservent leurs sous-vues, et le titre de vue est dérivé de la sélection active. Quitter Composer restaure le périmètre précédent sans modifier le schéma.

La composition du référentiel possède un canevas en lecture seule : les symboles DOM SSA/CO/CL sont partagés avec Composer via le Design System (sans importer le domaine Studio). La disposition automatique, l'inspection et les filtres restent propres à l'explorateur. Le passage explicite vers Composer utilise l'identité SSA du référentiel portée par le catalogue du shell ; une correspondance non unique ne crée aucun bloc. Les schémas déjà enregistrés et les sources restent indépendants.

La scène technique peut demander des cartes avec le drapeau optionnel `GraphScene.cards`. Le rendu Cytoscape dessine localement les pictogrammes et le total des flux. Le calcul du nombre de flux incidents est commun au classement et aux cartes. Les choix de tracé sont conservés dans le contexte de navigation de la session. Voir [ADR 0013](adr/0013-light-workspace.md).

Le port de rendu accepte une préférence de colonnes pour les cartes techniques. L’adaptateur calcule le placement, les tangentes des courbes et le cadrage. La projection filtrée reste la seule source des relations dans l’inspecteur. Voir [ADR 0014](adr/0014-flow-columns.md).

La recherche libre partage uniquement une primitive pure de comparaison de texte. Chaque écran choisit ses champs ; la primitive ne connaît ni le graphe ni les identifiants. Le noyau partagé ne dépend pas des contextes, du navigateur ni du Design System.
