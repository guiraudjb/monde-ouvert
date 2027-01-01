# Sources du monde

D'où vient chaque élément du jeu : jeux de données d'origine, fichiers reçus, programmes qui les transforment, fichiers lus par le jeu.
Relevé le 29/12/2026 dans les programmes et les fichiers eux-mêmes. Coordonnées en Lambert 93 (EPSG:2154) ; repère du jeu = Lambert 93 − (489000, 6398000).

## 1. Vue d'ensemble

| Ce qu'on voit | Source | Producteur | Licence |
|---|---|---|---|
| Sol, toits, arbres (zones détaillées) | LiDAR HD : MNT, MNS, MNH | IGN | Licence Ouverte 2.0 |
| Relief partout ailleurs, trous du LiDAR | RGE ALTI | IGN | Licence Ouverte 2.0 |
| Photo du sol, couleur des toits | BD ORTHO | IGN | Licence Ouverte 2.0 |
| Bâtiments, routes, ponts, rivières, lieux, casernes, hôpitaux | BD TOPO v3 | IGN | Licence Ouverte 2.0 |
| Cultures des champs | Registre parcellaire graphique, 2020 à 2025 | ASP, diffusé par l'IGN | Licence Ouverte 2.0 |
| Communes, intercommunalités, population, mairies | API Découpage administratif | geo.api.gouv.fr | Licence Ouverte 2.0 |
| Monuments historiques | Base Mérimée | ministère de la Culture | Licence Ouverte 2.0 |
| Police ou gendarmerie selon la commune | Compétence territoriale police-gendarmerie | ministère de l'Intérieur | Licence Ouverte 2.0 |
| Pharmacies | FINESS, extraction géolocalisée | ministère de la Santé | Licence Ouverte 2.0 |
| Commerces : noms, enseignes, positions (57 632) | OpenStreetMap, par GéoDataMine | © contributeurs OpenStreetMap | **ODbL** |
| Commerces manquants, sans nom (17 177) | Base permanente des équipements 2026 | Insee, export Geoptis | Licence Ouverte 2.0 |
| Stations-service (1 477) | Prix des carburants, comparé à OpenStreetMap | ministère de l'Économie | Licence Ouverte 2.0 |
| Style des façades (essai sur un village) | Panoramax, 601 photos | contributeurs Panoramax | Licence Ouverte 2.0 (`etalab-2.0`) |
| Ruelles (essai sur un village) | OpenStreetMap | © contributeurs OpenStreetMap | **ODbL** |
| Moteur 3D | three.js r170 | auteurs de three.js | MIT |

L'ODbL est la seule licence à partage à l'identique : la liste des commerces (`commerces.json`) et les ruelles d'essai doivent rester sous ODbL si on les diffuse.

## 2. Données demandées aux services en ligne

Téléchargées par les programmes, département par département.

### Géoplateforme de l'IGN, images : `https://data.geopf.fr/wms-r/wms`
| Couche | Demande | Programme | Devient |
|---|---|---|---|
| `IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93` | grille de 4 m par km² | `dalles.py` | `terrain_mnt.bin` (sol mesuré), `terrain.bin` (sol aplani sous les routes) |
| même couche | 1 m | `campagne.py` | fossés, dans `campagne.json` |
| `IGNF_LIDAR-HD_MNS_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93` | 1 m, sur les bâtiments | `dalles.py` | `toits.bin`, puis `maisons.json` |
| `IGNF_LIDAR-HD_MNH_ELEVATION.ELEVATIONGRIDCOVERAGE.LAMB93` | 2 m | `dalles.py` | `arbres_lidar.bin`, puis `arbres.bin` (sans les arbres posés sur une voie) |
| `ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES` (RGE ALTI) | 20 m par carré de 20 km ; secours à 4 m | `socle.py`, `dalles.py` | `socle/<i>_<j>/relief.bin`, trous de `terrain.bin` |
| `HR.ORTHOIMAGERY.ORTHOPHOTOS` (BD ORTHO) | 2048 px par km² (0,49 m) ; 1250 px par 5 km (4 m) | `dalles.py`, `socle.py` | `ortho.jpg`, `ortho_bas.jpg`, `socle/…/p_<a>_<b>.jpg`, cartes |

### Géoplateforme de l'IGN, objets : `https://data.geopf.fr/wfs/ows`
Reçus en blocs de 5 km (`donnees/territoire/bdtopo/<couche>_<x>_<y>.json`, `donnees/territoire/rpg/<année>_<x>_<y>.json`).

| Couche | Ce qui en est lu | Programme |
|---|---|---|
| `BDTOPO_V3:batiment` | emprise, nature, usage, hauteur, altitudes du toit, étages, matériaux des murs et du toit | `dalles.py`, `maisons.py` |
| `BDTOPO_V3:troncon_de_route` | tracé, nature, importance, largeur, sens, numéro, nom, position au sol, zone urbaine, accès | `routes.py`, `ponts.py`, `signalisation.py` |
| `BDTOPO_V3:troncon_hydrographique` | cours d'eau : largeur, persistance, nom | `eau.py` |
| `BDTOPO_V3:surface_hydrographique` | rivières larges, lacs, mares | `eau.py` |
| `BDTOPO_V3:zone_d_activite_ou_d_interet` | mairies, écoles, places, casernes, gendarmeries, hôpitaux… | `dalles.py`, `remarquables.py`, `secteurs.py` |
| `BDTOPO_V3:zone_d_habitation` | lieux-dits | `dalles.py` |
| `BDTOPO_V3:construction_ponctuelle` | croix, calvaires, clochers, mégalithes | `remarquables.py`, `maisons.py` |
| `BDTOPO_V3:construction_lineaire` | ouvrages linéaires, dont les ponts | `dalles.py`, `verifier_eau.py` |
| `BDTOPO_V3:cimetiere` | cimetières | `remarquables.py` |
| `RPG.2020` à `RPG.2023` `:parcelles_graphiques` | contour, code de culture, groupe | `campagne.py` |
| `IGNF_RPG_PARCELLES-AGRICOLES-CATEGORISEES_2024:parcelles_agricole_categorisees_2024` | idem | `campagne.py` |
| `LANDUSE.AGRICULTURE2025:parcelles_graphiques` | idem | `campagne.py` |

Une seule année de RPG est gardée : celle qui correspond le mieux à la photo aérienne (2024 sur le premier territoire).

### Autres services
| Service | Contenu | Programme | Fichier |
|---|---|---|---|
| `https://geo.api.gouv.fr` | communes, contours, mairies, population, EPCI, départements | `socle.py`, `territoire.py`, `secteurs.py` | `donnees/territoire/france/<dép>.json`, `communes.json` |
| `https://api.panoramax.xyz/api` | photos de rue à 360° d'une commune | `panoramax.py` | `donnees/brut/panoramax/` |

## 3. Fichiers téléchargés à la main

Aucun programme ne les télécharge : **à remettre en place soi-même** pour tout reconstruire. Dossier `donnees/brut/`.

| Fichier | Origine | Programme |
|---|---|---|
| `merimee/merimee.csv` (100 Mo) | <https://ministere-culture.s3.sbg.io.cloud.ovh.net/POP/merimee.csv> | `atelier.py` → `mh_france.json`, puis `remarquables.py` |
| `sante/finess_etablissements.csv` (48 Mo) | <https://static.data.gouv.fr/resources/finess-extraction-du-fichier-des-etablissements/20260512-091152/etalab-cs1100507-stock-20260512-0339.csv> | `pharmacies.py` (catégorie 620) |
| `securite/competence_pn_gn.csv` (3 Mo) | <https://static.data.gouv.fr/resources/competence-territoriale-gendarmerie-et-police-nationales/c53cd4d4-4623-4772-9b8c-bc72a9cdf4c2/20261228-040028/export-competence-territoriale-pn-gn.csv> | `secteurs.py` → `ordre.json` |
| `osm/bourg_osm.json` (82 Ko, 111 objets) | <https://overpass-api.de/api/interpreter> | `osm_manques.py`, puis `bourg.py` |
| `commerces/banco.zip` (46 Mo) | <https://geodatamine.fr/dump/shop_craft_office_csv.zip> | `commerces.py` |
| `commerces/restaurant.zip`, `bank.zip`, `fuel.zip` (11 Mo) | <https://geodatamine.fr/dump/restaurant_csv.zip> (de même `bank_csv`, `fuel_csv`) | `commerces.py` |
| `commerces/carburants.json` (compressé à la réception : `gzip -d`) | <https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/prix-des-carburants-en-france-flux-instantane-v2/exports/json> | `commerces.py` |
| `commerces/bpe.zip` (149 Mo) | <https://static.data.gouv.fr/resources/bpe-base-permanente-des-equipements/20261120-100402/base-permanente-des-equipements-geoptis.zip> | `commerces_bpe.py` → `bpe_region.csv`, puis `commerces.py` |
| `ban/adresses-47.csv.gz` (7 Mo) | <https://adresse.data.gouv.fr/data/ban/adresses/latest/csv/adresses-47.csv.gz> | aucun : consulté une fois, absent du jeu |

### Matières numérisées (murs, toits, sols)

[Poly Haven](https://polyhaven.com), licence CC0 : rustic_stone_wall_02, white_plaster_rough_01, brick_wall_006, clay_roof_tiles_02, roof_slates_03, asphalt_04, gravel_floor_02, leafy_grass, withered_grass, grey_plaster_02. Assemblées par `outils/matieres/emballer.py` → `web/js/pbr_couleur.webp` et `pbr_relief.webp`.

L'édition la plus récente de chaque fichier convient toujours.

`merimee/mh_<dép>.json` et `merimee/a_venir/` sont des extraits de Mérimée par département.

## 4. Du fichier source au fichier du jeu

Fichiers d'une dalle de 1 km², `web/data/territoire/dalles/<x>_<y>/` :

| Fichier | Contenu | Sources | Programme |
|---|---|---|---|
| `terrain.bin` | sol à 4 m | MNT LiDAR, RGE ALTI, BD TOPO routes | `dalles.py`, `routes.py`, `ponts.py` |
| `ortho.jpg`, `ortho_bas.jpg` | photo du sol | BD ORTHO | `dalles.py` |
| `dalle.json` | emprises des bâtiments, voies | BD TOPO | `dalles.py` |
| `maisons.json` | volumes, toits, matériaux | BD TOPO, MNS LiDAR, BD ORTHO, (Panoramax) | `maisons.py`, `styles_facades.py` |
| `arbres.bin` | position et hauteur | MNH LiDAR | `dalles.py`, `routes.py` |
| `routes.json` | chaussées en relief | BD TOPO, MNT LiDAR | `routes.py` |
| `campagne.json` | cultures, bottes, fossés | RPG, BD ORTHO, MNT LiDAR | `campagne.py` |
| `remarquables.json` | places, croix, cimetières, monuments | BD TOPO, Mérimée | `remarquables.py` |
| `signalisation.json` | panneaux, glissières | BD TOPO, MNT LiDAR, règles du code de la route | `signalisation.py` |
| `bourg.json` | trottoirs, ruelles (essai sur un village) | BD TOPO, OpenStreetMap | `bourg.py` |

Fichiers communs, `web/data/territoire/` :

| Fichier | Contenu | Sources | Programme |
|---|---|---|---|
| `monde.json` | 4 293 communes, 12 départements, liste des dalles | geo.api.gouv.fr | `secteurs.py` |
| `secteurs/<i>_<j>.json`, `…_eau.json` | lieux, contours, eau et ponts par carré de 20 km | BD TOPO, Mérimée, geo.api.gouv.fr | `secteurs.py` (d'après `eau.py`, `ponts.py`) |
| `socle/<i>_<j>/` | relief à 20 m, photo à 4 m | RGE ALTI, BD ORTHO | `socle.py` |
| `mer.json` | emprise de l'océan | contours des communes, RGE ALTI | `mer.py` |
| `ordre.json` | 158 gendarmeries, 17 commissariats, 157 casernes, 137 hôpitaux, service compétent par commune | ministère de l'Intérieur, BD TOPO | `secteurs.py` |
| `pharmacies.json` | 1 977 pharmacies | FINESS | `pharmacies.py` |
| `commerces.json` | 74 810 commerces en 33 genres (lu par `enseignes.js`) | OpenStreetMap, Insee, ministère de l'Économie | `commerces.py` |

Ordre de fabrication d'un département : `atelier` → `dalles` → `maisons` → `eau` → `routes` → `campagne` → `remarquables` → `ponts` → `signalisation` → publication → `secteurs` (`departements/outillage/travail/chaine_zone.sh`).
`socle`, `mer` et `pharmacies` se lancent à part, une fois pour toute la région.

## 5. Ce qui n'est pas une donnée réelle

- **Panneaux** : déduits du réseau et des règles françaises, pas relevés sur place.
- **Volumes des maisons** : formes simples ajustées au LiDAR ; portes, fenêtres et façades sont génériques, sauf dans le village d'essai.
- **Bottes de foin, passants, circulation, vagues, engins de plage** : placés par calcul.
- **Dialogues et spécialités locales** (`web/js/terroir.js`) : écrits pour le jeu.
- **Armes, personnages, autres véhicules et char** : modèles dessinés pour le jeu.
- **Véhicules détaillés** (`js/veh_*.bin`) : modèles d'auteurs, allégés, modifiés et sans marque, sans lien avec les constructeurs. Merci à eux :
  - `veh_bombinette.bin` : [Thcyrax](https://sketchfab.com/3d-models/vehicle-peugeot-205-727854c39293489c84a3f56e8a61ff86), CC BY 4.0
  - `veh_carree.bin` : [ARDmation](https://sketchfab.com/3d-models/volkswagen-golf-ii-740500f10bc94e7a91c2290e445fcb39), CC BY 4.0
  - `veh_crs.bin`, `veh_gend_fourgon.bin`, `veh_police_fourgon.bin` : [razor24](https://sketchfab.com/3d-models/8a651ad182414bb0a8b6c6d8d5bd7c01), CC BY 4.0
  - `veh_deudeuche.bin` : [helijah](https://sketchfab.com/3d-models/citroen-2-cv-tsUhcbfiXRKN6XODFXz8jMHOWI9), CC BY 4.0
  - `veh_jeep.bin` : [Artyom Shebunin (Artie31)](https://opengameart.org/content/lowpoly-soviet-jeep), CC0
  - `veh_gend_duster.bin`, `veh_muni_duster.bin` : [solid3DDD](https://sketchfab.com/3d-models/ea275644cd634593b6a97eacf0ede405), CC BY 4.0
  - `veh_gend_kangoo.bin`, `veh_muni_kangoo.bin`, `veh_police_kangoo.bin` : [MaG80](https://sketchfab.com/3d-models/794dd0d59d7d4eae9a15a87802546619), CC BY 4.0
  - `veh_grandbreak.bin` : [Mohamed Fsili](https://sketchfab.com/3d-models/peugeot-504-break-71831821ad8a4884b78b5996e6039fc5), CC BY 4.0
  - `veh_griffon.bin` : [Waroxed](https://sketchfab.com/3d-models/6a580a4764a74ee59d3f6403af5e034a), CC BY 4.0
  - `veh_minuscule.bin` : [sharpbrothers](https://sketchfab.com/3d-models/mini-cooper-low-poly-95b3227e56204df4a00b37b38f32c5f5), CC BY 4.0
  - `veh_muse.bin` : [CatMarkGames](https://sketchfab.com/3d-models/low-poly-style-car-renault-clio-1995-57d8a8ab30a0404492cc5247fd8d5927), CC BY 4.0
  - `veh_oursonne.bin` : [3DShinobi](https://sketchfab.com/3d-models/low-poly-1990-fiat-panda-bff7e6912fee462fb50e1d1acaf777d1), CC BY 4.0
  - `veh_quatrelle.bin` : [Mohamed Fsili](https://sketchfab.com/3d-models/renault-4l-cfb86acde13541a7a6e45b46183580c3), CC BY 4.0
  - `veh_van.bin` : [Vanya Dzhus](https://sketchfab.com/3d-models/volkswagen-t3-poly-77c72e749da24942b34cc2d2959d66bf), CC BY 4.0
  - `veh_vbl.bin` : [melamori](https://sketchfab.com/3d-models/004de070b2f649b69156fc0b3e00ec7a), CC BY 4.0
  - `veh_affutee.bin` : [ahmedeyt](https://sketchfab.com/models/b30d0baf6c3d4ca4adf2f484a90fc861), CC BY 4.0
  - `veh_aileron.bin` : [roh3d](https://sketchfab.com/3d-models/low-poly-car-bmw-e30-1985-white-9dea494b447e442fafbddfc7eccbf158), CC BY 4.0
  - `veh_anguleuse.bin` : [DU1701](https://sketchfab.com/3d-models/low-poly-toyota-corolla-e80-sedan-6254cf268d9b46f79dd2a6511e153891), CC BY 4.0
  - `veh_artisan.bin` : [solid3DDD](https://sketchfab.com/3d-models/mercedes-vito-utility-car-fe704a2aa87a4921990d4973a6eef36d), CC BY 4.0
  - `veh_autocaravane.bin` : [madtrollstudio](https://poly.pizza/m/zrqfTP5xNh), CC BY 3.0
  - `veh_avionappui.bin` : [Good-GGBood](https://github.com/Good-GGBood/Game-Model), CC BY 4.0
  - `veh_avionbrousse.bin` : [Zuujis](https://github.com/zuujis-cc0/free-game-assets-aircraft), CC0
  - `veh_avionligne.bin` : [amvlab](https://github.com/amvlab/aircraft-models), CC BY 4.0
  - `veh_avionradar.bin` : [Good-GGBood](https://github.com/Good-GGBood/Game-Model), CC BY 4.0
  - `veh_berline80.bin` : [ardmation](https://sketchfab.com/3d-models/classic-bmw-e21-f22f3e70fe6d4a1f80f1593b0f63039a), CC BY 4.0
  - `veh_breakcourse.bin` : [yokatann](https://sketchfab.com/3d-models/low-poly-audi-rs-6-avant-7278278dc3664c42a640c316781f98e7), CC BY 4.0
  - `veh_canotsauvetage.bin` : [Quaternius](https://opengameart.org/content/lowpoly-ship-pack), CC0
  - `veh_chasseurancien.bin` : [Zuujis](https://github.com/zuujis-cc0/free-game-assets-aircraft), CC0
  - `veh_compacte.bin` : [strelka](https://sketchfab.com/3d-models/low-poly-ford-focus-8c8be07c23c443cda84fb80381750b27), CC BY 4.0
  - `veh_croiseur.bin` : [Johan Solve](https://github.com/johansolve/elan333-3d-model), CC BY 4.0
  - `veh_croupe.bin` : [KidBi-Gaming](https://sketchfab.com/3d-models/renault-megane-low-poly-game-ready-3d-model-500adb9c72c84be18e3e13410ad80da0), CC BY 4.0
  - `veh_cuirasse.bin` : [Thomas de Rivaz](https://poly.pizza/m/aYAmfkUYZjg), CC BY 3.0
  - `veh_electrique.bin` : [Thcyrax](https://sketchfab.com/3d-models/vehicle-tesla-model-3-43512c27667f412297bced6b9857a735), CC BY 4.0
  - `veh_elevateur.bin` : [KolosStudios](https://poly.pizza/m/DTQBuenKJY), CC BY 3.0
  - `veh_familiale.bin` : [Skrekliam](https://sketchfab.com/3d-models/low-poly-kia-ceed-2013-sw-0845c8e6907f43d781fda96217823132), CC BY 4.0
  - `veh_grandeberline.bin` : [DU1701](https://sketchfab.com/3d-models/low-poly-skoda-octavia-rs-2020-d567807ce57e415ba9a1ffdf07e0cf5b), CC BY 4.0
  - `veh_helicoleger.bin` : [kazuma](https://poly.pizza/m/EQJ2MECUbx), CC0 1.0
  - `veh_intercepteur.bin` : [Good-GGBood](https://github.com/Good-GGBood/Game-Model), CC BY 4.0
  - `veh_meridionale.bin` : [ngon_3d](https://sketchfab.com/3d-models/1996-seat-ibiza-free-download-aca74285d9874785bff308c7c288f445), CC BY 4.0
  - `veh_minibus.bin` : [Alvin.Woodly](https://sketchfab.com/3d-models/low-poly-2013-toyota-hiace-f83b4ed4d8534efb81def77b6c1b642d), CC BY 4.0
  - `veh_motoancienne.bin` : [Zsky](https://poly.pizza/m/9SwnIlPjNv), CC BY 3.0
  - `veh_paquebot.bin` : [Quaternius](https://opengameart.org/content/lowpoly-ship-pack), CC0
  - `veh_petitecarree.bin` : [ardmation](https://sketchfab.com/3d-models/fiat-uno-1994-e81d01b9513947ac9e223fff1e669eff), CC BY 4.0
  - `veh_pickup.bin` : [Muhammad Reyhan](https://poly.pizza/m/4qjS9tFhsJg), CC BY 3.0
  - `veh_pickuptravail.bin` : [Muhammad Reyhan](https://poly.pizza/m/8-0nFArehjd), CC BY 3.0
  - `veh_poidslourd.bin` : [J-Toastie](https://poly.pizza/m/Fy3WI3uXNQ), CC BY 3.0
  - `veh_porteconteneurs.bin` : [Alex Safayan](https://poly.pizza/m/3AmDGcCu6Ll), CC BY 3.0
  - `veh_puce.bin` : [tatsuteb](https://sketchfab.com/3d-models/low-poly-nissan-micra-k11-b174848b63704c9990c164c03eaac9f6), CC BY 4.0
  - `veh_remorqueur.bin` : [Some “Random” Person](https://poly.pizza/m/0C28iix4FPm), CC BY 3.0
  - `veh_rondelette.bin` : [JiggleSticks](https://sketchfab.com/3d-models/opel-corsa-b-low-poly-773b1c83b4a240f2ac415c351d3a65c6), CC BY 4.0
  - `veh_scooter.bin` : [Jasmine Roberts](https://poly.pizza/m/blGLclvvdEM), CC BY 3.0
  - `veh_sousmarin.bin` : [Poly by Google](https://poly.pizza/m/dfSQmeuuYt3), CC BY 3.0
  - `veh_supersonique.bin` : [Zuujis](https://github.com/zuujis-cc0/free-game-assets-aircraft), CC0
  - `veh_toutchemin.bin` : [solid3DDD](https://sketchfab.com/3d-models/dacia-duster-low-poly-ea275644cd634593b6a97eacf0ede405), CC BY 4.0
  - `veh_tricorps.bin` : [ardmation](https://sketchfab.com/3d-models/renault-9-broadway-38c8effbb71a48c1b273b3d1c44a05c4), CC BY 4.0
  - `veh_troismats.bin` : [Quaternius](https://opengameart.org/content/lowpoly-ship-pack), CC0
  - `veh_yacht.bin` : [Alex Safayan](https://poly.pizza/m/9znU2c-dTSR), CC BY 3.0

L'IA intervient à deux endroits : lecture du style des façades (Gemma 4, en local, `styles_facades.py`) et chansons de la radio (paroles originales, musique YuE2, `travail/radio/`). Aucune photo de rue n'est affichée dans le jeu.

## 6. Conservation et refabrication

- `donnees/` et `web/data/` ne sont pas dans git : ils existent seulement sur le stockage du labo.
- Les blocs BD TOPO et RPG d'un département sont **effacés après sa mise en ligne** (`chaine_zone.sh`) ; il reste ceux des premiers territoires.
- **Pas de suivi de versions** : le but est une carte complète, quelle que soit la date de publication des données. Deux départements peuvent donc venir d'éditions différentes ; on refabrique avec ce que les services livrent le jour même.
- Premier prototype (Duras, 2 km × 2 km) : `telecharger.py` et `preparer.py`, fichiers `donnees/brut/*.geojson`, `*.npy` et `web/data/*.bin`. Le jeu actuel ne les lit plus.

## 7. Mention à afficher

> IGN — LiDAR HD, RGE ALTI, BD ORTHO, BD TOPO, RPG (Licence Ouverte 2.0) ; communes : geo.api.gouv.fr ; monuments historiques : base Mérimée, ministère de la Culture ; compétence police-gendarmerie : ministère de l'Intérieur ; pharmacies : FINESS, ministère de la Santé ; photos de rue : Panoramax (etalab-2.0) ; commerces : © contributeurs OpenStreetMap (ODbL), Insee, ministère de l'Économie ; ruelles : © contributeurs OpenStreetMap (ODbL)
