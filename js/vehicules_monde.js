// Véhicules venus de modèles libres (CC0 et CC BY, auteurs sur la page des crédits) : voitures d'Europe, utilitaires, deux-roues, avions, hélicoptère, navires.
// Noms inventés, aucune marque. Le fichier veh_<type>.bin porte le même nom que le type ; en attendant sa lecture, une forme très simple.
const COUL = [0xe9e9e4, 0xb01c1c, 0x2d5f9e, 0xa9acae, 0x4c5054, 0x17181a, 0x2f4a35, 0x7d2530], CLAIR = [0xe9e9e4, 0xe9e7e0, 0xa9acae, 0x2c5c8a, 0xb01c1c];
// voiture : nom, longueur, largeur, hauteur, vitesse, accélération, masse
const auto = (nom, lo, la, h, v, acc, masse, plus = {}) => ({ nom, milieu: "terre", v, acc, rayon: 4.2 + lo * 0.24, l: la / 2, L: lo / 2, oeil: [-0.36, h * 0.8, 0.05], recul: 4 + lo * 0.52, haut: 0.9 + h, hauteur: h, couleurs: COUL, ferme: true, masse, ...plus });
const navire = (nom, lo, la, h, v, acc, masse, plus = {}) => ({ nom, milieu: "eau", v, acc, rayon: lo * 1.1, l: la / 2, L: lo / 2, oeil: [0, h * 0.5, -lo * 0.1], recul: lo * 1.15 + 5, haut: lo * 0.3 + 3, hauteur: h, couleurs: [0xe9e7e0], ferme: true, masse, flane: v * 0.5, ...plus });
const avion = (nom, lo, env, h, v, decollage, pousse, masse, plus = {}) => ({ nom, milieu: "air", vol: "avion", v, pousse, decollage, l: env * 0.3, L: lo / 2, oeil: [0, h * 0.55, -lo * 0.32], recul: lo * 1.35 + 4, haut: lo * 0.3 + 2, hauteur: h, couleurs: [0xe9e7e0], ferme: true, masse, passe: v * 0.6, ...plus });
export const FICHES_MONDE = {
  breakcourse: auto("le break de course", 4.99, 1.95, 1.48, 76, 10.5, 2000, { couleurs: [0x6e7173, 0xe9e9e4, 0x17181a, 0x1d4f9c, 0x8a1c1c] }),
  berline80: auto("la berline des années 80", 4.36, 1.62, 1.38, 48, 5.2, 1050, { couleurs: [0xe9e9e4, 0xb0401c, 0xd9a72c, 0x8fb7a6, 0x2d5f9e, 0x4c5054] }),
  aileron: auto("la sportive à aileron", 4.35, 1.68, 1.37, 66, 9, 1200),
  toutchemin: auto("le tout-chemin", 4.34, 1.82, 1.66, 46, 5, 1300, { toutTerrain: true }),
  petitecarree: auto("la petite carrée", 3.69, 1.55, 1.42, 42, 4.6, 780),
  compacte: auto("la compacte", 4.34, 1.84, 1.5, 51, 5.8, 1250),
  croupe: auto("la compacte au hayon droit", 4.21, 1.78, 1.46, 51, 5.6, 1200),
  affutee: auto("la berline affûtée", 4.68, 1.82, 1.43, 54, 6.2, 1300),
  familiale: auto("la familiale", 4.5, 1.78, 1.5, 50, 5.4, 1350),
  artisan: auto("le fourgon de l'artisan", 4.76, 1.9, 1.9, 45, 4.4, 1900, { couleurs: CLAIR, recul: 7.4, haut: 2.9 }),
  puce: auto("la puce", 3.72, 1.58, 1.43, 42, 4.8, 800),
  rondelette: auto("la rondelette", 3.73, 1.61, 1.42, 43, 4.8, 850),
  tricorps: auto("la berline du grand-père", 4.06, 1.63, 1.4, 42, 4.3, 850, { couleurs: [0xe9e9e4, 0xcfc4a4, 0x6b2430, 0x4a6a86, 0xa9acae], molle: 1.6 }),
  meridionale: auto("la méridionale", 3.85, 1.64, 1.42, 47, 5.4, 950, { couleurs: [0xd9a72c, 0xb01c1c, 0xe9e9e4, 0x2d5f9e, 0x17181a] }),
  grandeberline: auto("la grande berline", 4.69, 1.83, 1.47, 62, 7.4, 1450),
  electrique: auto("l'électrique", 4.69, 1.85, 1.44, 62, 10, 1800),
  anguleuse: auto("l'anguleuse", 4.14, 1.64, 1.38, 43, 4.5, 900, { molle: 1.4 }),
  minibus: auto("le minibus", 4.7, 1.72, 1.95, 41, 4, 1900, { couleurs: CLAIR, recul: 7.5, haut: 3 }),
  poidslourd: auto("le poids lourd", 13.2, 2.5, 3.9, 25, 1.9, 24000, { rayon: 9, oeil: [-0.6, 2.5, -5.0], recul: 18, haut: 6.5, couleurs: [0xb3261e, 0x1f4e8c, 0xe9e7e0, 0x2f6b46, 0xe08a1c], ecrase: 0 }),
  pickup: auto("le pick-up", 5.1, 1.85, 1.8, 44, 4.8, 1850, { toutTerrain: true, molle: 1.5 }),
  pickuptravail: auto("le pick-up de chantier", 5.0, 1.75, 1.75, 41, 4.2, 1600, { toutTerrain: true, molle: 1.7, couleurs: [0x2d5f9e, 0xe9e7e0, 0xb01c1c, 0x8a7d5a] }),
  autocaravane: auto("l'autocaravane", 7.2, 2.6, 3.2, 27, 2.6, 4200, { rayon: 7, oeil: [-0.5, 2.0, -2.5], recul: 11.5, haut: 4.8, molle: 1.6, couleurs: [0x8a5a3c, 0x2a5da0, 0x3a7a6a] }),
  scooter: { nom: "le scooter", milieu: "terre", deuxRoues: true, v: 25, acc: 4.2, rayon: 2.4, l: 0.35, L: 0.88, oeil: [0, 1.6, 0.1], recul: 4.2, haut: 1.9, hauteur: 1.7, couleurs: [0x9fc4b8, 0xb01c1c, 0xe9e1c8, 0x2d5f9e, 0x17181a], assis: [0, 0.8, 0.28], masse: 190 },
  motoancienne: { nom: "la moto de collection", milieu: "terre", deuxRoues: true, v: 40, acc: 7, rayon: 3.2, l: 0.42, L: 1.1, oeil: [0, 1.6, 0.1], recul: 4.8, haut: 2, hauteur: 1.7, couleurs: [0x3f4a2c, 0x17181a, 0x6b2430], assis: [0, 0.78, 0.25], masse: 290 },
  elevateur: auto("le chariot élévateur", 3.4, 1.25, 2.1, 7, 2, 3200, { rayon: 2, oeil: [0, 1.9, 0.5], recul: 6, couleurs: [0xe6a02c], ferme: false }),
  avionligne: avion("l'avion de ligne", 37.6, 35.8, 11.5, 230, 68, 9, 64000, { ciel: 900 }),
  avionbrousse: avion("l'avion de brousse", 12.7, 15.9, 4.6, 88, 26, 6, 3600),
  supersonique: avion("le supersonique", 61.7, 25.6, 11.6, 420, 88, 14, 120000, { ciel: 1100 }),
  chasseurancien: avion("le chasseur des années 40", 9.5, 12.2, 3.7, 165, 34, 11, 3000, { agile: 2.2 }),
  avionappui: avion("l'avion d'appui", 13.4, 14.8, 4.5, 190, 48, 12, 14000, { couleurs: [0x5b6345], agile: 2.2 }),
  avionradar: avion("l'avion-radar", 15.2, 21.7, 6.1, 160, 46, 9, 23000, { agile: 1.7 }),
  intercepteur: avion("l'intercepteur", 15.4, 11.9, 4.6, 380, 62, 20, 15000, { agile: 3.2 }),
  helicoleger: { nom: "l'hélicoptère léger", milieu: "air", vol: "helico", v: 62, acc: 8, rayon: 14, l: 1.3, L: 4.6, oeil: [0, 1.7, -2.2], recul: 15, haut: 4.5, hauteur: 3.1, couleurs: [0x17181a], ferme: true, masse: 1100, passe: 38 },
  croiseur: navire("le voilier de croisière", 10, 3.4, 16, 6.5, 0.8, 5000, { tirant: 1.75, oeil: [0, 2.6, 3.0], recul: 17, haut: 6, ferme: false, flane: 3, rayon: 10, debout: [0, 1.15, 3.1] }),
  remorqueur: navire("le remorqueur", 24, 8, 13, 8, 1.1, 300000, { tirant: 2.4, rayon: 16 }),
  yacht: navire("le yacht", 28, 6, 8, 15, 1.8, 120000, { tirant: 1.5, rayon: 24 }),
  porteconteneurs: navire("le porte-conteneurs", 120, 25, 44, 11, 0.35, 9000000, { tirant: 7 }),
  cuirasse: navire("le navire de guerre", 90, 17, 28, 20, 2.4, 3000000, { tirant: 6, rayon: 48, recul: 66, haut: 42, tourelle: { y: 9, z: -38, cy: 1.9, cz: -2.6, long: 9.5, az: 1.1, el: 0.6, min: -0.16, max: 0.9, tir: 1.6, portee: 900, oeil: [0, 5.5, 1.5] } }),
  sousmarin: navire("le sous-marin", 66, 9, 15, 17, 2.4, 2500000, { plonge: 11, tirant: 5.2, rayon: 34, recul: 48, haut: 31, tourelle: { y: 9.4, z: -19, cy: 1.3, cz: -0.5, long: 3.4, az: 1.8, el: 1.1, min: -0.25, max: 1, tir: 0.4, portee: 900, oeil: [0, 9.5, 8] } }),
  paquebot: navire("le paquebot", 140, 31, 49, 12, 0.35, 20000000, { tirant: 7 }),
  canotsauvetage: navire("le canot de sauvetage", 5.2, 3, 1, 19, 5, 700, { couleurs: [0xc8321e, 0xe8741c], tirant: 0.25, rayon: 8, recul: 8.5, haut: 3, oeil: [0, 1.9, 0.7], debout: [0, 0.35, 0.8], ferme: false, flane: 7 }),
  troismats: navire("le trois-mâts", 48, 12.8, 29, 7, 0.45, 500000, { tirant: 3.2, rayon: 34 }),
  jeeparmee: { nom: "la jeep armée", milieu: "terre", v: 30, acc: 6, rayon: 4.6, l: 0.82, L: 1.68, oeil: [-0.42, 1.42, 0.35], recul: 6.5, haut: 2.6, hauteur: 1.8, couleurs: [0x5b6345], toutTerrain: true, molle: 1.5, masse: 1300, service: true, tourelle: { y: 0.7, z: 0.35, cy: 0.95, cz: -0.1, long: 1.5, az: 3.4, el: 2.4, min: -0.3, max: 1, oeil: [0, 1.3, 0.75] } },
};
export const MODELES_MONDE = Object.fromEntries(Object.entries(FICHES_MONDE).map(([k, F]) => [k, (f, c) => f.boite(F.l * (F.vol ? 0.5 : 1.8), Math.min(F.hauteur * 0.6, F.L), F.L * 1.8, c, { y: F.hauteur * 0.4 })]));
// au large, loin des côtes : les gros bateaux, à leur distance
export const AU_LARGE = ["porteconteneurs", "paquebot", "cuirasse", "sousmarin", "troismats", "remorqueur", "yacht", "yacht"];
// part des nouveaux modèles dans la circulation : type ordinaire -> [type, part]
export const PLACE_MONDE = {
  citadine: [["petitecarree", 0.05], ["compacte", 0.055], ["croupe", 0.055], ["affutee", 0.035], ["familiale", 0.05], ["puce", 0.05], ["rondelette", 0.05], ["tricorps", 0.04], ["meridionale", 0.04], ["grandeberline", 0.045], ["electrique", 0.04], ["anguleuse", 0.03], ["toutchemin", 0.055], ["breakcourse", 0.015], ["berline80", 0.03], ["aileron", 0.02], ["pickup", 0.02], ["pickuptravail", 0.02]],
  fourgonnette: [["artisan", 0.28], ["minibus", 0.12]], camion: [["poidslourd", 0.3]], campingcar: [["autocaravane", 0.3]], mobylette: [["scooter", 0.4], ["motoancienne", 0.15]], velo: [["scooter", 0.1]], tracteur: [["elevateur", 0.03]], bus: [["minibus", 0.2]],
};
