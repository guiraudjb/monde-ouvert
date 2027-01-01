// Versions de course des véhicules civils : la voiture de tous les jours, préparée. Noms inventés, aucune marque.
// Une ligne : type, véhicule de départ, nom, code à taper, vitesse (km/h), accélération (m/s²), tenue en virage (m/s²), préparation.
// Préparation : c caisse, b et b2 couleurs des bandes, n numéro, mot texte de la portière, bandes (double, large, cote, damier), aile (becquet, coffre, toit), phares (nombre),
// prise (d'air sur le capot), garde (hauteur de caisse en plus ou en moins), jante, pneu (largeur), pot (arriere, cote, haut), bavettes ; terre : vitesse gardée hors du goudron.
const NOIR = 0x17181a, BLANC = 0xf0efe9, ROUGE = 0xb5161c, BLEU = 0x1d4f9c, JAUNE = 0xe8b820, OR = 0xc79a3a, ALU = 0xb9bcc0, CIEL = 0x6fb2dc, VERT = 0x1e6b3c, ORANGE = 0xe0661c;
const RALLYE = { phares: 4, bavettes: true, garde: 0.03, pneu: 1.15, jante: BLANC, terre: 0.92 }, PISTE = { garde: -0.05, pneu: 1.35, jante: ALU, pot: "cote" }, SABLE = { garde: 0.1, pneu: 1.3, bavettes: true, phares: 4, jante: BLANC, terre: 1 };
export const VERSIONS = [
  ["quatrelle_berlinette", "quatrelle", "la quatrelle à moteur de berlinette", "BERLINETT", 196, 8.6, 16, { c: BLEU, b: BLANC, n: 4, mot: "BERLINETTE", bandes: "double", aile: "becquet", phares: 2, pneu: 1.3, garde: -0.05, jante: OR, pot: "arriere" }],
  ["quatrelle_sables", "quatrelle", "la quatrelle des sables", "DUNES", 158, 7, 14, { c: JAUNE, b: ROUGE, b2: BLANC, n: 104, mot: "RAID", bandes: "cote", prise: true, ...SABLE }],
  ["bombinette_gti", "bombinette", "la bombinette à injection", "INJECTION", 212, 8.8, 17, { c: ROUGE, b: NOIR, mot: "1.9", bandes: "cote", aile: "becquet", phares: 2, pneu: 1.15, garde: -0.03, jante: ALU, pot: "arriere" }],
  ["bombinette_rallye", "bombinette", "la bombinette de rallye", "SPECIALE", 228, 12.5, 20, { c: BLANC, b: ROUGE, b2: JAUNE, n: 2, mot: "RALLYE", bandes: "cote", aile: "toit", prise: true, pot: "arriere", ...RALLYE }],
  ["deudeuche_cross", "deudeuche", "la deudeuche de cross", "POPCROSS", 142, 6.4, 13, { c: ORANGE, b: BLANC, n: 22, mot: "CROSS", bandes: "large", prise: true, pot: "cote", ...SABLE }],
  ["muse_championne", "muse", "la petite muse championne", "CHAMPIONN", 218, 8.9, 17.5, { c: 0x1b2f6b, b: OR, mot: "16 S", bandes: "cote", aile: "becquet", prise: true, pneu: 1.2, garde: -0.03, jante: OR, pot: "arriere" }],
  ["muse_maxi", "muse", "la petite muse large", "LARGE", 232, 11, 20.5, { c: JAUNE, b: BLANC, b2: BLEU, n: 8, mot: "ASPHALTE", bandes: "double", aile: "toit", phares: 4, pneu: 1.5, garde: -0.05, jante: BLANC, pot: "arriere" }],
  ["carree_compresseur", "carree", "la compacte carrée à compresseur", "COMPRESSE", 224, 9.2, 17, { c: NOIR, b: ROUGE, mot: "COMPRESSEUR", bandes: "cote", aile: "becquet", pneu: 1.2, garde: -0.04, jante: ALU, pot: "arriere" }],
  ["carree_rallye", "carree", "la compacte carrée de rallye", "REGIONAL", 214, 11, 19, { c: BLANC, b: VERT, b2: ROUGE, n: 15, mot: "RALLYE", bandes: "large", aile: "becquet", pot: "arriere", ...RALLYE }],
  ["minuscule_montagne", "minuscule", "la minuscule de montagne", "MONTAGNE", 186, 8.4, 18, { c: ROUGE, b: BLANC, n: 37, mot: "MONTAGNE", bandes: "double", pot: "arriere", ...RALLYE, garde: 0 }],
  ["oursonne_raid", "oursonne", "l'oursonne de raid", "TANIERE", 164, 7.2, 14.5, { c: VERT, b: BLANC, b2: ROUGE, n: 61, mot: "QUATRE ROUES", bandes: "cote", prise: true, ...SABLE }],
  ["grandbreak_savane", "grandbreak", "le grand break de la savane", "SAVANE", 198, 7.8, 14.5, { c: 0xe8e2cf, b: BLEU, b2: ROUGE, n: 11, mot: "SAVANE", bandes: "large", ...SABLE, garde: 0.07 }],
  ["jeep_cross", "jeep", "la jeep de cross", "GADOUE", 148, 8, 15, { c: 0x6b2430, b: JAUNE, n: 44, mot: "BOUE", bandes: "large", pot: "cote", ...SABLE }],
  ["breakcourse_24h", "breakcourse", "le break des vingt-quatre heures", "ENDURANCE", 312, 14, 23, { c: 0x6e7173, b: ROUGE, b2: NOIR, n: 24, mot: "ENDURANCE", bandes: "large", aile: "coffre", phares: 2, ...PISTE }],
  ["berline80_turbo", "berline80", "la berline des années 80, large et turbo", "GROSTURBO", 262, 11.5, 19.5, { c: BLANC, b: CIEL, b2: ROUGE, n: 50, mot: "TURBO", bandes: "cote", aile: "coffre", ...PISTE, pneu: 1.5, jante: OR }],
  ["aileron_tourisme", "aileron", "la sportive de championnat", "TOURISME", 268, 11.8, 21, { c: BLANC, b: ROUGE, b2: BLEU, n: 31, mot: "TOURISME", bandes: "double", aile: "coffre", ...PISTE }],
  ["toutchemin_sommets", "toutchemin", "le tout-chemin des sommets", "SOMMETS", 236, 12.5, 18.5, { c: JAUNE, b: NOIR, n: 99, mot: "SOMMETS", bandes: "large", aile: "toit", prise: true, ...RALLYE, pneu: 1.4 }],
  ["petitecarree_turbo", "petitecarree", "la petite carrée turbo", "TURBINE", 208, 9.6, 16, { c: 0x25282c, b: JAUNE, mot: "TURBO", bandes: "cote", aile: "becquet", prise: true, pneu: 1.15, garde: -0.03, jante: ALU, pot: "arriere" }],
  ["compacte_mondial", "compacte", "la compacte du mondial", "MONDIAL", 226, 13, 21, { c: BLEU, b: BLANC, b2: ROUGE, n: 5, mot: "MONDIAL", bandes: "large", aile: "toit", prise: true, pot: "arriere", ...RALLYE }],
  ["croupe_trophee", "croupe", "la compacte du trophée", "TROPHEE", 258, 11, 22, { c: JAUNE, b: NOIR, b2: BLANC, n: 9, mot: "TROPHEE", bandes: "double", aile: "toit", prise: true, ...PISTE, jante: NOIR }],
  ["affutee_grandtourisme", "affutee", "la berline affûtée de grand tourisme", "PADDOCK", 282, 12.5, 22.5, { c: 0x9ba0a5, b: BLEU, b2: CIEL, n: 77, mot: "GRAND TOURISME", bandes: "cote", aile: "coffre", ...PISTE }],
  ["familiale_pressee", "familiale", "la familiale très pressée", "PRESSEE", 248, 10.2, 19.5, { c: ROUGE, b: BLANC, n: 18, mot: "EN RETARD", bandes: "double", aile: "toit", ...PISTE }],
  ["puce_coupe", "puce", "la puce de coupe", "PIQURE", 198, 8.4, 18.5, { c: ORANGE, b: NOIR, b2: BLANC, n: 13, mot: "COUPE", bandes: "damier", aile: "becquet", ...PISTE, pneu: 1.2 }],
  ["rondelette_coupe", "rondelette", "la rondelette de coupe", "TOUPIE", 204, 8.8, 18.5, { c: VERT, b: JAUNE, n: 27, mot: "COUPE", bandes: "double", aile: "becquet", ...PISTE, pneu: 1.2 }],
  ["tricorps_turbo", "tricorps", "la turbo cachée du grand-père", "MAMIE", 206, 9.4, 16, { c: NOIR, b: ROUGE, mot: "TURBO", bandes: "cote", aile: "coffre", prise: true, pneu: 1.15, garde: -0.03, jante: ALU, pot: "arriere" }],
  ["meridionale_sprint", "meridionale", "la méridionale de rallye", "CIGALE", 216, 11.2, 20, { c: BLANC, b: JAUNE, b2: ROUGE, n: 3, mot: "RALLYE", bandes: "cote", aile: "toit", pot: "arriere", ...RALLYE, garde: -0.03, pneu: 1.4 }],
  ["grandeberline_speciale", "grandeberline", "la grande berline de spéciale", "EPINGLE", 242, 12.6, 21, { c: VERT, b: BLANC, b2: JAUNE, n: 6, mot: "SPECIALE", bandes: "large", aile: "coffre", prise: true, pot: "arriere", ...RALLYE }],
  ["electrique_record", "electrique", "l'électrique des records", "FOUDRE", 322, 17, 23, { c: BLANC, b: CIEL, b2: NOIR, n: 1, mot: "1000 VOLTS", bandes: "double", aile: "coffre", ...PISTE, pot: null }],
  ["anguleuse_glisse", "anguleuse", "l'anguleuse de glisse", "TRAVERS", 218, 10.4, 15, { c: BLANC, b: NOIR, n: 86, mot: "GLISSE", bandes: "cote", aile: "coffre", ...PISTE, glisse: true }],
  ["pickup_desert", "pickup", "le pick-up du désert", "DESERT", 206, 9.6, 16, { c: ROUGE, b: BLANC, b2: BLEU, n: 303, mot: "DESERT", bandes: "large", prise: true, pot: "cote", ...SABLE }],
  ["pickuptravail_raid", "pickuptravail", "le pick-up de raid", "BIVOUAC", 188, 8.4, 15, { c: 0xe8e2cf, b: ORANGE, n: 212, mot: "RAID", bandes: "cote", pot: "cote", ...SABLE }],
  ["citadine_coupe", "citadine", "la citadine de coupe", "ECOLE", 202, 8.6, 18.5, { c: CIEL, b: BLANC, b2: ROUGE, n: 40, mot: "COUPE", bandes: "double", aile: "becquet", ...PISTE, pneu: 1.2 }],
  ["van_sixcylindres", "van", "le van à six cylindres", "HOULE", 212, 8.6, 15, { c: ORANGE, b: BLANC, n: 6, mot: "SIX CYLINDRES", bandes: "large", aile: "toit", pneu: 1.3, garde: -0.06, jante: ALU, pot: "cote" }],
  ["artisan_chrono", "artisan", "le fourgon de l'artisan, livraison chronométrée", "EXPRESS", 236, 9.6, 17, { c: BLANC, b: ROUGE, n: 17, mot: "EXPRESS", bandes: "large", aile: "toit", ...PISTE }],
  ["minibus_piste", "minibus", "le minibus de piste", "TAXI", 214, 8.4, 16, { c: BLANC, b: BLEU, b2: ROUGE, n: 9, mot: "BAPTEMES", bandes: "cote", aile: "toit", ...PISTE }],
  ["poidslourd_course", "poidslourd", "le poids lourd de course", "TITAN", 162, 6.5, 13, { c: ROUGE, b: BLANC, n: 88, mot: "COURSE", bandes: "cote", pneu: 1, jante: ALU, pot: "haut" }],
  ["fourgonnette_service", "fourgonnette", "la fourgonnette d'assistance rapide", "STAND", 192, 8, 15.5, { c: JAUNE, b: NOIR, n: 12, mot: "ASSISTANCE", bandes: "cote", phares: 2, pot: "arriere" }],
  ["camion_raid", "camion", "le camion de raid", "MASTODON", 152, 6, 12.5, { c: BLEU, b: BLANC, n: 500, mot: "RAID", bandes: "cote", pot: "haut", terre: 1 }],
  ["tracteur_competition", "tracteur", "le tracteur de compétition", "LABOUR", 104, 6.5, 12, { c: NOIR, b: ROUGE, n: 47, mot: "", pot: "haut", terre: 1 }],
  ["campingcar_course", "campingcar", "le camping-car de course", "AOUTIEN", 178, 7.2, 13.5, { c: BLANC, b: ORANGE, n: 7, mot: "VACANCES", bandes: "cote", aile: "toit", pot: "cote" }],
  ["scooter_kit", "scooter", "le scooter débridé", "DEBRIDE", 142, 7.6, 14, { c: NOIR, b: JAUNE, n: 50, deux: true }],
  ["motoancienne_sprint", "motoancienne", "la moto de collection de vitesse", "CUIR", 214, 11, 16, { c: VERT, b: BLANC, n: 7, deux: true }],
  ["mobylette_kit", "mobylette", "la mobylette débridée", "BRICOLE", 104, 5, 12, { c: ORANGE, b: BLANC, n: 49, deux: true }],
  ["velo_course", "velo", "le vélo de course", "PELOTON", 58, 3.4, 10, { c: JAUNE, b: NOIR, n: 1, deux: true }],
];
export const VERSION = new Map(VERSIONS.map((l) => [l[0], { base: l[1], kit: l[7] }]));
// fiches tirées de celles des véhicules de départ
export const fichesCourse = (F) => Object.fromEntries(VERSIONS.map(([t, base, nom, , kmh, acc, tenue, kit]) => {
  const { passe, ...B } = F[base];
  return [t, { ...B, nom, v: kmh / 3.6, acc, tenue, freins: Math.min(22, tenue), terre: kit.terre || (B.toutTerrain ? 1 : 0.55), toutTerrain: false, derive: !!kit.glisse, molle: (B.molle || 1) * 0.5, rayon: B.rayon * 0.92, couleurs: [kit.c], masse: Math.round(B.masse * 0.85), deuxRoues: !!kit.deux, course: true }];
}));
// un véhicule de la circulation sur trente est une version de course
const PAR_BASE = {}; for (const [t, b] of VERSIONS) (PAR_BASE[b] ||= []).push(t);
export const PREPARES = PAR_BASE;
export const preparer = (type, part = 1 / 30) => { const l = PAR_BASE[type]; return l && Math.random() < part ? l[Math.floor(Math.random() * l.length)] : type; };
