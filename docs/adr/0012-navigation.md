# ADR-0012 — Navigation locale entre explorateurs

Décision retenue pour GitHub Pages. Le shell conserve en mémoire au plus 40 étapes. Chaque explorateur capture ses propres filtres, sélections et paramètres. Le port graphique peut restituer le cadrage et les positions. Le navigateur conserve seulement un identifiant aléatoire de session et un indice. L’adresse de la page reste inchangée. Une route par composant aurait exposé des noms métier et imposé une gestion des liens directs sans les fichiers.

Le catalogue de recherche est construit à la demande à partir des sources en mémoire. Chaque entrée garde sa provenance et son identifiant local. Les correspondances ambiguës restent soumises aux règles du référentiel. Le remplacement des sources invalide le catalogue et les étapes précédentes. Les dessins, réglages de placement et classifications de session ne sont pas annulés par un retour. Aucune migration de stockage.

Les scénarios de test couvrent les trois imports, les allers-retours entre inspecteurs et référentiel, le tri, la recherche, la sélection et le zoom.

Les parcours guidés réutilisent les mêmes destinations et les règles de [l’ADR-0009](0009-ssa-lineage.md). Les niveaux conservent leurs filtres dans la session. Les index sont invalidés au remplacement de source. En cas de plusieurs correspondances techniques, la sélection est explicite. Aucun flux supplémentaire n’est déduit de la composition ou de la livraison.

Les analyses du lot 6 distinguent le tableau de bord (résultats immédiats, filtre, inspecteur, visualisations) du parcours hiérarchique patrimoine–flux. Les catégories de sécurité peuvent se recouper : leur union déduplique les flux par identifiant, les compteurs par catégorie ne sont pas additifs. La matrice inter-patrimoines et les couples synchrones représentent les directions importées ; les graphiques de classement sont bornés visuellement et le tableau complet reste paginé. Aucune nouvelle navigation imbriquée n’est créée par la sélection d’un résultat.


La navigation principale expose toujours Explorer, Analyser et Composer, indépendamment de la vue. Cartographie et Architecture restent des vues d’Explorer. Composer est une destination idempotente ; Explorer et Analyser rétablissent le dernier périmètre approprié. Le titre situe la vue courante, le fil n’est visible que pour une sélection qui ajoute du contexte. Les routes et la restauration locale restent inchangées.
