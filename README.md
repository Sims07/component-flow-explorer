# Component Flow Explorer

Explorateur local de flux entre composants à partir d'extractions OPEX. Le socle initial affiche uniquement un résumé synthétique ; l'import et les vues du prototype restent à implémenter dans les lots suivants.

## Développement

Node 22.16.0 / npm 10.9.2 (`.nvmrc`). Installation : `npm ci`. Lancement : `npm run dev`. Build statique : `npm run build` puis `npm run preview`.

## Qualité

`npm run format:check`, `npm run lint`, `npm run typecheck`, `npm run check:test-discovery`, `npm run test:architecture`, `npm run test:coverage`, `npm run build`, `npx playwright install --with-deps chromium webkit`, `npm run test:e2e`, `npm audit --audit-level=high`. Le workflow Quality exécute ces garde-fous (l'architecture fait partie de la couverture).

Les contrôles réellement passés sont ceux du SHA courant de la PR. Le dépôt ne contient aucune donnée OPEX réelle. Voir [cadrage](docs/PROJECT.md), [ADR initial](docs/adr/0001-web-static.md) et [AGENTS.md](AGENTS.md).

## Livraison

GitHub Pages : build relatif compatible avec un sous-chemin ; publication et smoke test à réaliser dans un lot ultérieur. Ne pas publier de fichiers métier. Protection main : exiger PR et check Quality / quality, sans force push ; configuration administrative à vérifier dans Settings > Rules. Le retour arrière s'effectue par PR de revert et redéploiement de l'artefact précédent.
