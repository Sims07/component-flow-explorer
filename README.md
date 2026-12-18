# Component Flow Explorer

Explorateur local de flux entre composants à partir de fichiers d'échanges. L'application v0.3 importe des fichiers CSV/XLSX de flux dans le navigateur, permet de filtrer et d'explorer les flux, et propose une alternative tabulaire au graphe. Les données ne sont jamais envoyées au serveur. Le dernier import réussi de chaque source est mémorisé sur cet appareil dans ce profil de navigateur.

## Développement

Node 22.22.2 / npm 10.9.2 (`.nvmrc`). Installation : `npm ci`. Lancement : `npm run dev`. Build statique : `npm run build` puis `npm run preview`.

## Qualité

`npm run format:check`, `npm run lint`, `npm run typecheck`, `npm run check:test-discovery`, `npm run test:architecture`, `npm run test:coverage`, `npm run build`, `npx playwright install --with-deps chromium webkit`, `npm run test:e2e`, `npm audit --audit-level=high`. Le workflow Quality exécute ces garde-fous (l'architecture fait partie de la couverture).

Les contrôles réellement passés sont ceux du SHA courant de la PR. Le dépôt ne contient aucune donnée de flux réelle. Voir [cadrage](docs/PROJECT.md), [ADR initial](docs/adr/0001-web-static.md) et [AGENTS.md](AGENTS.md).

## Import

CSV UTF-8/Windows-1252/UTF-16 avec séparateur reconnu et XLSX (feuille la plus compatible). 80 Mo maximum ; fichier invalide : jeu précédent conservé. Les 25 champs sont disponibles dans l'inspecteur. Les classifications manuelles sont uniquement en mémoire. Les vues Groupes, Matrice DSM et Cycles et métriques facilitent l'exploration de grands graphes. Au-delà de 100 composants, la vue Groupes est ouverte par défaut. Les groupes topologiques, limités à 24 membres, sont indicatifs et recalculés après filtrage. La DSM est orientée appelant → appelé, paginée par 20 lignes et colonnes. Les cycles sont des ensembles fortement connexes et non une preuve d'impact réel. L'export CSV conserve tous les flux filtrés, même lors d'un zoom sur un groupe. Storybook : `npm run storybook` / `npm run build-storybook`.

Dans **Matrice DSM**, « Motifs de la matrice » explique les formes détectées (cycle,
cases en miroir, ligne/colonne chargée, blocs isolés, triangle). Les exemples
envoient à la cellule correspondante, même sur une autre page. La lecture se
recalcule sur le périmètre et les filtres courants, intégralement dans le
navigateur, sans LLM. Voir les [règles de détection](docs/adr/0003-large-scale-exploration.md#lecture-locale-des-motifs-de-matrice).

## Parcours de découverte

**Accueil** ouvre la recherche locale et les indicateurs des seules sources présentes. Sans fichier, les exemples sont signalés. La recherche ignore les accents et propose les 40 premiers résultats. Un résultat ouvre directement le périmètre correspondant et remplace les filtres locaux qui le masqueraient. Le retour restitue le contexte précédent. Les cinq dernières visites distinctes restent accessibles pendant la session.

- **Explorer** propose les cartes, l’architecture, les groupes et les tableaux selon le périmètre. Dans un flux, inspecter un acteur ouvre sa fiche sur place.
- **Analyser** ouvre les dépendances ou l’impact, puis donne accès aux matrices et métriques. Les middlewares, la sécurité et la volumétrie sont propres aux échanges techniques.
- **Composer** ouvre l’atelier de schémas. Les trois entrées principales restent toujours identiques : revenir par Explorer ou Analyser, sans fermer le schéma par un second clic sur Composer. Ses commandes Annuler et Rétablir restent indépendantes de la navigation.
- Les flèches du parcours et celles du navigateur parcourent les 40 derniers écrans de la session. Les titres et onglets indiquent la vue courante ; le fil indique le contexte d’une sélection lorsqu’il apporte une information supplémentaire. Un rechargement ou un nouvel import invalide ces étapes. Les imports mémorisés restent indépendants.

## Ergonomie de l’espace de travail

Les panneaux Filtres et Inspecteur se replient séparément ; leurs largeurs sont réglables sur grand écran. La barre de navigation du graphe affiche le niveau de zoom réel et le mode plein écran est disponible si le navigateur le permet. Les préférences sont limitées à la session de la page.

La disposition automatique s’adapte à la taille du graphe ; le choix reste libre sur les groupes. Molette : zoom rapide centré sous le curseur ; Maj + molette : précision ; double-clic : centrer un composant. Le mode focus atténue le reste du graphe et la mini-carte permet de recentrer la vue. L’épaisseur des liens agrégés reflète le nombre de flux, pas leur criticité.

## Livraison

GitHub Pages : [application](https://sims07.github.io/component-flow-explorer/). Le workflow Quality publie `dist/` après tous les contrôles sur `main` (push ou lancement manuel), puis vérifie le commit et l’empreinte SHA-256 du HTML servi. Activation initiale obligatoire : Settings > Pages > Build and deployment > Source > GitHub Actions. Voir [procédure de livraison](docs/DELIVERY.md). Pour usage local, ouvrir ce fichier HTML dans le navigateur. Ne pas publier de fichiers métier. Protection main : exiger PR et check Quality / quality, sans force push ; configuration administrative à vérifier dans Settings > Rules. Le retour arrière s'effectue par PR de revert et redéploiement de l'artefact précédent.

### Cartographie par couches

Les noms techniques, puis les noms affichés, donnent des indices : `Topic` (cylindre horizontal), `BDD` (vertical), `EIP` (hexagone), `BFF` ou Backend for Frontend (étiquette à pointe), `Front`/`IHM`/`Portail`, `API`/`Service` et `Batch` (rectangle à coins coupés). L'inspecteur permet de corriger un type pour la session. La disposition **Par couches** place les fronts en haut, puis les BFF, les API/services, EIP et batchs, et enfin les topics et bases. **Automatique** utilise ces couches quand un type est reconnu dans un graphe de composants. Les flèches restent celles du fichier : l'inspecteur d'un EIP compte uniquement les flux visibles venant de topics ou allant vers eux.

L’onglet **Architecture** garde la disposition par couches et permet de masquer chaque type de composant, sans modifier la Cartographie. Les cases reprennent formes et couleurs du graphe et servent de légende. Les flux reliés à des composants masqués disparaissent également, sans créer de liens de substitution.

Dans **Architecture**, le champ **Nom du composant** filtre par nom affiché ou technique (même partiel, sans distinction de casse ou d’accents). Il se combine aux cases de types sans modifier la Cartographie. La case **Masquer les composants archivés**, décochée par défaut, retire les noms qui contiennent « Archivé » sans distinction de casse (pas « Archives »). Seuls les liens entre composants encore visibles sont conservés.

Dans **Cartographie** et **Architecture**, un préfixe de code suivi de `--` est masqué dans les libellés de la carte s'il est partagé par au moins trois composants du jeu technique chargé. Un libellé reste entier si le raccourcir ferait apparaître un doublon. Les filtres n'affectent pas cette détection ; les noms d'origine restent dans l'inspecteur, la recherche et les exports de données. Sur les cartes techniques, les libellés peuvent occuper deux lignes. Si le texte reste abrégé, le libellé complet de la carte apparaît au survol ; l’inspecteur reste accessible sans souris.

Les composants dont l'un des noms contient le mot `DESIR` sont affichés comme **DESIR (ESB)**, en turquoise avec un symbole de routage. Dans **Architecture**, ils occupent un couloir **Frontière**, entre le **SI interne** et le **Hors SI** (dont les `Ext_SI`). Les acteurs internes restent au-dessus des fronts. Les EIP se placent dans une bande juste au-dessus des topics, près de ceux avec lesquels ils échangent. Les batchs ont une colonne à droite des API et services, à l’intérieur du SI. Elle n’apparaît que si au moins un batch est visible. Les bases ont leur propre bande. Les flèches restent celles du fichier, y compris les échanges directs avec un SI externe. La légende permet toujours de masquer chaque type et ses flux incidents.

Quand **Mode focus** est actif, une vue d’ensemble de plus de 40 liens est atténuée avant la sélection. Décochez le mode pour retrouver tous les traits et, si activés, leurs libellés. La Cartographie classique conserve sa disposition.

Dans la barre de la carte technique, **Tracé des flux → Orthogonal (90°)** remplace le tracé direct par des coudes sans déplacer les composants. Les boucles et les flux parallèles ou réciproques restent courbes pour éviter de les superposer.

Dans **Architecture** et dans la Cartographie par couches, le **Mode focus** met en évidence tous les appelants directs et indirects du composant sélectionné jusqu'aux racines, sur les flux visibles après filtrage. Les autres flux restent en arrière-plan.

Dans les libellés Appelant et Appelé, un nom renseigné sans tiret désigne un **acteur** (silhouette UML). Le préfixe `Ext_SI` dans le libellé ou le nom technique désigne un **acteur externe** (losange), même en présence d’un tiret. Les deux catégories ont leur filtre et se placent au-dessus des fronts. L’inspecteur permet de corriger un cas atypique.

## Installation et usage hors ligne

Ouvrir [Component Flow Explorer](https://sims07.github.io/component-flow-explorer/) puis utiliser la commande d’installation du navigateur (par exemple « Installer » dans Chrome/Edge ou « Ajouter à l’écran d’accueil » dans Safari iOS). Après une première visite en ligne et l’installation en arrière-plan des fichiers de l’application, les écrans et l’import local restent utilisables hors connexion. Le cache hors ligne ne contient que les fichiers statiques de Component Flow Explorer, jamais les fichiers importés ou les exports. Ouvrir directement le HTML autonome reste possible sans installer l’application.


La **version** affichée correspond à la page réellement chargée, y compris hors connexion. **Version → Rechercher une mise à jour** ne modifie aucun import ; lorsqu’une nouvelle version est prête, **Installer la mise à jour** l’active puis recharge uniquement cette fenêtre. L’installation est différée si un import ou une écriture locale est en cours.

Le design Carnet d’architecture affiche le périmètre et les compteurs centrés au-dessus des onglets. Dans Architecture, l’inspecteur et la légende filtrante sont à côté de la carte sur ordinateur.

Dans **Architecture**, la légende donne le nombre de composants uniques par type dans le jeu technique chargé. Les compteurs ne diminuent pas lorsqu’un filtre masque des composants. Décoche **AM Gateway** pour masquer les gateways d’authentification et leurs liaisons directes dans cette vue, sans modifier les données.

## Échanges applicatifs et patrimoines

Ouvrir **Sources** (ou **Importer un fichier** au premier usage). Choisir **Échanges applicatifs (SSA)** pour le fichier orienté Émetteur → Récepteur, ou **Échanges techniques** pour le fichier Appelant → Appelé. Le menu indique les fichiers ouverts et permet de les remplacer. **Copies locales et démonstration** regroupe les commandes d’effacement de la dernière copie enregistrée et les données fictives. Aucun des fichiers n’est obligatoire pour explorer l’autre. Ils sont restaurés séparément au démarrage et le remplacement d’un fichier n’efface pas l’autre.

Le sélecteur **Périmètre** passe d’une maille à l’autre sans changer les fichiers chargés. Les trois mailles affichent les compteurs de la sélection visible dans un bandeau compact. Les vues **SSA** et **Patrimoines** identifient les sous-systèmes par leurs noms Émetteur et Récepteur et utilisent les rattachements déclarés. Les codes sont facultatifs. Les échanges entre patrimoines peuvent être suivis jusqu’aux SSA sources. Les liens de sites projets s’ouvrent uniquement à la demande. Aucune correspondance SSA → composants techniques n’est déduite. Voir [ADR SSA](docs/adr/0007-ssa-views.md).
Dans les graphes macro, la **Légende des couleurs** distingue les patrimoines et les flèches. Change la **Disposition** (grille, cercle, hiérarchique, force dirigée), ou utilise **Lire à 100 %** si le cadrage d’ensemble rend les libellés petits.

### Personnaliser le placement dans Architecture

Dans **Architecture → Légende et filtres → Paramétrage**, ajoute une règle en indiquant un fragment de nom, la ligne et la colonne. Par exemple, « BFF » → ligne **BFF**, colonne **Cœur du SI**. Le texte est comparé aux noms affichés et techniques, sans distinction de casse ou d’accents. La première règle qui correspond l’emporte ; l’aperçu indique les composants réellement concernés par chaque règle dans le fichier chargé. Utilise **Monter** ou **Descendre** pour changer la priorité, puis **Appliquer**. Les autres composants conservent leur catégorie habituelle. Le bouton **Ajouter une règle** reste visible pendant le défilement. Clique sur une règle pour déplier ses champs et ses actions. Dans **Lignes et colonnes**, les axes existants sont visibles dans l’ordre de la grille : renomme-les, change leur position ou ajoute un axe au début ou après celui de ton choix. Les axes ajoutés deviennent immédiatement disponibles dans les règles et peuvent ensuite être déplacés. Pour en retirer un, réaffecte d’abord les règles qui l’utilisent.

Le profil est mémorisé dans ce navigateur et réutilisé après un nouvel import. La disposition personnalisée aligne les lignes entre les colonnes occupées. Les types, formes, liens, données importées, et la Cartographie classique ne changent pas. Pour revenir à la disposition originale, sélectionne **Rétablir la disposition par défaut**, puis **Appliquer**.

### Explorer le référentiel SSA / CO / CL

Dans **Sources**, importe le **Référentiel SSA / CO / CL** (CSV ou Excel). Ce troisième fichier ne remplace ni les flux techniques, ni les échanges SSA. Dans le périmètre **Référentiel SSA / CO / CL** :

- **Composition SSA** ouvre les CO d’un SSA et liste leurs composants logiciels (CL). Les entrées sans CO explicite restent sous **CO non renseigné**. Le filtre **Masquer les CL dépréciés** s’applique à l’affichage.
- **Usages d’un CL** montre tous ses rattachements SSA / CO. Les rattachements sont regroupés par nom de CL, y compris si les identifiants HOPEX diffèrent.
- **Modules de diffusion** présente les CL concernés, regroupés par libellé de mise en production, état et nature du module. Ce n’est pas un niveau de la hiérarchie du SSA.

Dans l’inspecteur du périmètre **SSA**, **Voir sa composition** apparaît pour une correspondance unique. La correspondance repose sur le nom ; le patrimoine ne sert qu’à départager les homonymes. Dans l’inspecteur technique, un nom de CL ouvre ses usages et un nom de CO non ambigu ouvre sa composition. Les IDs HOPEX et le Code SSA du référentiel ne participent pas aux rapprochements. Aucun flux n’est créé. Le dernier référentiel est mémorisé séparément et localement dans le navigateur.

### Explorer l’architecture par patrimoine ou SSA

Charge les **échanges techniques** et le **référentiel SSA / CO / CL** depuis **Sources**. Dans **Architecture → Regrouper par**, choisis **Patrimoine**, **SSA**, ou **Aucun** pour la carte technique habituelle. Ouvre un patrimoine pour voir ses SSA, puis un SSA pour retrouver ses composants par couches. Les flèches chiffrées ouvrent les flux techniques réels. Tu peux aussi chercher directement un composant. Les noms ambigus et sans correspondance ne sont pas rattachés par supposition.

### Composer un schéma d’architecture

Les commandes sont regroupées par fonction : historique, organisation, panneaux et affichage dans Composer. Les autres vues utilisent le même style segmenté ; les boutons actifs sont repérables sans confondre leur état avec les couleurs métier du graphe.

Ouvre **Composer** dans l’en-tête. Glisse un SSA de la **Bibliothèque** vers le plan de travail (ou clique dessus). Déplie les SSA utiles pour afficher leurs groupes CO et leurs composants CL. Coche les **Échanges** à droite : seules les liaisons importées entre SSA présents sont proposées, et leurs flèches restent rattachées aux cadres SSA. Le bouton **×** retire du schéma un SSA, un composant libre ou une note, ainsi que ses éventuelles liaisons, sans toucher à la bibliothèque ni aux imports. **Annuler** restaure l’élément et ses liaisons. Tu peux aussi ajouter un composant, une note et tracer un flux manuel, affiché en pointillé. Les schémas sont mémorisés dans ce navigateur séparément des sources. **Exporter en draw.io** télécharge un fichier modifiable, sans envoyer les données à un serveur.

Dans l’atelier **Composer**, glisse le libellé d’un flux à gauche ou à droite pour déplacer son tracé sans changer ses deux extrémités. Au clavier, sélectionne le libellé et utilise **← / →** (avec **Maj** pour un pas plus grand). Le volet **Échanges** propose les mêmes réglages et **Automatique** rétablit le tracé initial. Le décalage est annulable, reste mémorisé et est transmis à l’export draw.io.

### Parcours guidés

**Parcours guidés** est accessible près d’Accueil. Les propositions dépendent des fichiers chargés. Pour la composition, importer le référentiel SSA / CO / CL puis choisir **Du patrimoine aux flux**. Chaque nom dans le chemin permet de revenir à son niveau. Les étapes longues proposent une recherche et des pages de 30 résultats.

- Le chemin part du patrimoine déclaré dans le référentiel. Un SSA ouvre sa composition et les échanges SSA rapprochés. Les lignes sans CO restent accessibles sous **CO non renseigné**. **Voir les flux** est aussi disponible depuis la composition et les usages du CL.
- Avec les échanges techniques, un CL retrouve ses composants par nom. En cas d’homonymie, choisir explicitement un identifiant technique. Les flux sont ceux du composant, y compris si plusieurs SSA utilisent le CL.
- Le référentiel donne les CL dépréciés, les CL mutualisés et les applications potentiellement touchées par une livraison. Les échanges SSA donnent les liaisons entre patrimoines renseignés et distincts. Les flux techniques permettent de cibler un middleware, les appels synchrones ou les protections déclarées.
- La sécurité distingue une valeur négative explicite (non, N, false ou 0) d’une cellule vide. Plusieurs listes peuvent inclure le même flux. Ces informations ne prouvent pas la conformité.
- **Qualité des rapprochements** compte les recherches par direction (SSA vers référentiel, CL vers technique et composant vers CL ou CO). Un même lien peut être compté dans deux directions. Un CL partagé peut être identifié de manière unique tout en présentant plusieurs rattachements.

Dans **Composer**, sélectionne un SSA ou, après dépliage, un CO ou un CL pour consulter sa fiche sous **Échanges**. Les descriptions et modules proviennent du référentiel chargé. Clique sur le trait ou son libellé et glisse le cercle vide (départ) ou plein (arrivée) sur un bord de son bloc. Les flèches permettent un réglage fin au clavier. **Automatique** efface aussi les ancrages personnalisés. Clique dans une zone vide du schéma ou appuie sur **Échap** pour quitter la sélection du flux sans modifier son tracé.

Dans **Composer**, maintiens le bouton gauche sur le fond quadrillé et déplace la souris pour parcourir le schéma. La sélection du flux reste active pendant le déplacement. **Ajuster** ramène la vue d’ensemble.

Les huit tableaux de bord de **Parcours guidés** utilisent la largeur de l’écran. Les résultats s’affichent directement, avec recherche, pagination et indicateurs du périmètre filtré. Sélectionner une ligne ouvre les détails à droite (sous la liste sur téléphone) ; **Ouvrir dans l’explorateur** rejoint volontairement la vue source. Les graphiques de rattachement, de classement, de livraison, de middleware, la matrice inter-patrimoines, les couples synchrones et les répartitions sécurité/qualité sont calculés localement. Les catégories de sécurité se recoupent, sans double comptage du total des flux. Le parcours **Du patrimoine aux flux** reste hiérarchique.

Composer — interactions avancées :
- Molette : zoom autour du pointeur. Ctrl/Cmd + clic : sélection multiple. Maj + glisser sur le fond : rectangle de sélection. Glisser un bloc sélectionné déplace le groupe. Magnétisme : guides d’alignement facultatifs. Ctrl/Cmd+Z et Ctrl/Cmd+Y : annuler/rétablir ; Suppr : retirer la sélection du dessin.
- Plein écran et panneaux rétractables. Les poignées rectangulaires décalent les segments. Double-clic sur un flux déjà sélectionné ou bouton Ajouter un point pour créer un point de passage. Alt + glisser le libellé ou Libellé seul pour le déplacer indépendamment. Automatique remet le tracé à zéro.
- Regrouper les flux : regroupe temporairement les échanges de même sens, type et état ; clique sur le groupe pour revenir aux échanges individuels. L’export conserve les échanges individuels. Les couleurs des flux sont bleu (existant ou importé sans état reconnu), vert (nouveau/futur ou manuel sans état reconnu), orange (modifié) et rouge (à supprimer/archivé). Choisis éventuellement un état cible dans l’inspecteur, conservé dans le schéma sans modifier la source.
- Clic droit ou sélection d’un SSA : consulter et ajouter les émetteurs/récepteurs absents. Sélectionner deux SSA avec Ctrl/Cmd permet d’ajouter un plus court chemin orienté dans chaque sens, s’il existe. Disposition architecture applique les règles de placement enregistrées aux noms des blocs.

L’accueil distingue les trois espaces **Explorer**, **Analyser**, **Composer**, la recherche et les raccourcis. Les indicateurs sont regroupés par source disponible (échanges SSA, référentiel, échanges techniques). Les parcours guidés adoptent une densité confortable et des titres et chiffres plus lisibles ; les cartes techniques, DSM et Composer gardent leurs commandes compactes.

Dans **Explorer → Référentiel SSA / CO / CL → Composition SSA**, le mode Schéma présente les CO et CL imbriqués avec les symboles de Composer, un inspecteur et une alternative Arborescence. Un ajout explicite au Composer conserve l'identité de la source, sans modifier le référentiel.

### Lecture sur ordinateur
Dans **Explorer → Cartographie**, chaque carte indique le type et le nombre de flux visibles. Une boucle compte une fois. Choisir **Courbe**, **Direct** ou **Orthogonal** dans *Tracé des flux*. La vue Architecture garde ses formes et un réglage de tracé indépendant. Le mode focus met en évidence les relations de la sélection. Le zoom, le cadrage et l’export PNG sont regroupés sur la carte.

Dans **Analyser**, l’inspecteur sans sélection classe les cinq premiers composants par nombre de flux techniques visibles. Sélectionner une ligne pour voir son détail, puis **Revoir le classement** pour revenir. La présentation reste claire, y compris si le système préfère un thème sombre.

### Carte de gauche à droite
Dans Explorer et les graphes d’Analyser, **Automatique** propose une lecture de gauche à droite des dépendances sur les graphes compacts. **Disposition → Gauche → droite** force les colonnes. **Par couches** conserve le placement par type. Les colonnes indiquent une profondeur d’appel, pas une classification métier.

En colonnes, sélectionner une carte éclaire ses échanges directs dans les deux sens. L’inspecteur présente les compteurs, les voisins et les noms de flux cliquables. La vue Architecture conserve le suivi des appelants en amont. Sur grand écran, la recherche se déplie au survol ou au clavier. Filtres et Inspecteur restent repliables indépendamment.

### Recherche à plusieurs mots

Les champs de recherche libre retiennent les résultats contenant **tous** les mots saisis, dans n’importe quel ordre. Par exemple, `portail api` retrouve « API du Portail ». La recherche ignore les accents, la casse et les espaces répétés. Sur une ligne de flux, les mots peuvent se trouver dans des colonnes différentes (par exemple `portail REST`). Les filtres à valeur exacte, les règles de classement et les rapprochements d’identifiants ne changent pas.

La recherche générale est commune à Cartographie et Architecture. Dans Architecture, le bandeau indique le texte de la recherche commune active : cliquez dessus pour le modifier, ou sur × pour l’effacer sans retirer les autres filtres. La recherche d’un composant et le regroupement restent propres à la vue Architecture.
