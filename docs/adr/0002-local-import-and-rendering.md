# ADR-0002 — Import local et moteur graphique

- Statut : proposé dans le lot 2
- Date : 2026-12-07

Cytoscape.js est injecté derrière GraphRenderer, et l'import derrière FileImporter. Papa Parse lit les CSV ; read-excel-file (MIT) remplace le lecteur ZIP/XML artisanal du prototype, sans CDN, avec précontrôle de taille du ZIP. Les imports restent en mémoire, les fichiers de plus de 80 Mo et les archives de plus de 200 Mo décompressés sont rejetés. Le choix de feuille Excel est automatique, meilleur score de colonnes OPEX parmi les 30 premières lignes ; en cas d'égalité, première feuille. Les valeurs sont conservées sans transformation, hors conversion de cellule Excel et neutralisation des formules à l'export CSV. Les noms techniques exacts sont privilégiés ; les homonymes sans identifiant nécessitent une validation humaine. L'annulation d'import ignore le résultat tardif mais n'interrompt pas un parseur synchrone déjà lancé.

Le graphe conserve une instance Cytoscape et les éléments retenus ; relayout lors de l'ajout de composants ou changement de disposition. Le graphe détaillé est une étape avant l'agrégation du lot 3. Vite produit un HTML embarqué ; le script seal-build pose une CSP interdisant les connexions réseau et autorisant le script par hash. Les exports sont déclenchés explicitement. Les couleurs de protocole et de sécurité sont déclaratives, jamais une attestation de conformité.

Le runtime est porté à Node 22.22.2 pour la compatibilité des tests DOM. Les métadonnées des dépendances proviennent de lockfiles publics contrôlés par npm ci et audit ; Storybook HTML avec addon a11y, Vite et Cytoscape sont embarqués uniquement comme nécessaires. Vérifier les avertissements de version, licences, tests et absence de réseau avant fusion.
