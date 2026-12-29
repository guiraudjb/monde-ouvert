# Monde ouvert — Nouvelle-Aquitaine

Jeu en monde ouvert dans le navigateur (three.js), construit sur les données publiques : relief, routes, maisons, arbres et océan à leur vraie place.

Ce dépôt est le **dépôt central** : le code, la radio et les cartes d'ensemble. Les données détaillées sont dans un dépôt par département (`monde-ouvert-33` : Gironde).

## Publication
1. Publier `monde-ouvert-33` et `monde-ouvert` sur le même compte, avec GitHub Pages (branche `main`, dossier racine).
2. Ouvrir `https://<compte>.github.io/monde-ouvert/`.

La table « secteur de 20 km → dépôt » est dans `data/territoire/monde.json` (`depots`). Pour héberger des données ailleurs, il suffit de changer `depots.adresses`.
Fichiers fabriqués par `outils/depots.py` du dépôt de travail : ne pas les modifier ici.

## Licence
Code du jeu : MIT (fichier `LICENSE`). Les données gardent la licence de leur source, ci-dessous et dans `SOURCES.md`.

## Sources des données
- IGN : BD ORTHO, BD TOPO, RGE ALTI / LiDAR HD, registre parcellaire graphique (Licence Ouverte 2.0)
- © les contributeurs d'OpenStreetMap (ODbL), dont la liste des commerces `data/territoire/commerces.json`, elle-même sous ODbL ; compléments Insee (base permanente des équipements) et prix des carburants, ministère de l'Économie (Licence Ouverte 2.0)
- FINESS, ministère de la Santé ; gendarmeries et commissariats, ministère de l'Intérieur ; monuments historiques, ministère de la Culture ; communes, geo.api.gouv.fr (Licence Ouverte 2.0)
- [three.js](https://threejs.org) (MIT). Chansons originales, générées avec YuE2.
