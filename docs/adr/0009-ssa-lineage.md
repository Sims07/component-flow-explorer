# ADR-0009 — Référentiel de composition SSA / CO / CL

- Statut : accepté.
- Liens : [ADR-0006](0006-local-import-restore.md), [ADR-0007](0007-ssa-views.md).

Les échanges SSA décrivent les flux entre systèmes ; leur composition est un troisième jeu. Le référentiel ne complète pas les nœuds techniques et ne produit aucun flux artificiel. HOPEX identifie les SSA, CL et modules ; sans identifiant d’un CL, son nom n’est pas supposé globalement unique. Un CO est rattaché à un SSA lorsqu’un libellé CO explicite est fourni. Le transcodage n’invente pas de CO à partir d’un marqueur SSA. Les correspondances avec les échanges sont non destructives : code unique, sinon nom normalisé et patrimoine lorsque renseigné, rejet des preuves contradictoires. Les modules portent les données de diffusion en parallèle de la hiérarchie.

Le dernier fichier exploitable est conservé dans une base IndexedDB distincte : sa restauration ou son effacement ne modifie pas les deux sources existantes. Seul le tableau borné de la feuille retenue est mémorisé. Les tests emploient des données synthétiques.
