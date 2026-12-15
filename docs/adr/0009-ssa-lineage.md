# ADR-0009 — Référentiel de composition SSA / CO / CL

- Statut : accepté.
- Liens : [ADR-0006](0006-local-import-restore.md), [ADR-0007](0007-ssa-views.md).

Les échanges SSA décrivent les flux entre systèmes ; leur composition est un troisième jeu. Le référentiel ne produit aucun flux artificiel. Un lien repose sur les noms des colonnes `Nom SSA--`, `Nom court CO-- ou SSA--` et `Composant Logiciel`. Les IDs HOPEX et codes SSA ne jouent aucun rôle. Casse et espaces sont normalisés ; les préfixes typés SSA-- et CO-- sont facultatifs pour la comparaison. Un marqueur SSA-- dans la colonne du CO ne crée pas de CO. Les usages d’un même nom de CL montrent tous les rattachements d’origine sans fusionner les flux. Le patrimoine départage les SSA homonymes lorsque possible. L’inspecteur technique compare le nom source, sans appliquer les règles d’abréviation d’affichage : un CL ouvre ses usages, un CO ouvre la composition si son nom ne désigne qu’un SSA. Les modules portent les données de diffusion en parallèle de la hiérarchie. Les modules sont regroupés par nom et nature.

Le dernier fichier exploitable est conservé dans une base IndexedDB distincte : sa restauration ou son effacement ne modifie pas les deux sources existantes. Seul le tableau borné de la feuille retenue est mémorisé. Les tests emploient des données synthétiques.
