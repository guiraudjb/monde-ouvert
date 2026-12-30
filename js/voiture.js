// Voiture de rallye : kit car traction des années 90, d'après la Peugeot 306 Maxi (silhouette de compacte
// 3 portes à ailes très élargies, sans logo). Caractéristiques retenues (sources concordantes : moteur, poids,
// boîte ; la puissance varie de 260 à 300 ch selon les sources et les évolutions) :
// 2.0 16 soupapes atmosphérique (1 998 cm³), 280 ch à 8 500 tr/min, 250 N·m vers 7 000, rupteur 9 000 ;
// 960 kg, boîte séquentielle 6 rapports, traction avec autobloquant, empattement 2,61 m,
// largeur 1,86 m (voies élargies), freins de 355 mm. Boîte manuelle ou automatique (touche B).
// Physique : modèle bicyclette (dérive des pneus, cercle d'adhérence, transfert de charge), turbo avec
// temps de réponse, embrayage automatique au démarrage, frein à main sur l'arrière, adhérence selon
// le revêtement (enrobé, cailloux, terre, herbe, eau), sauts sur les bosses.
// Commandes : Z accélérer · S freiner · Q/D tourner · E monter un rapport · C descendre · Espace frein à main
//             B boîte automatique / manuelle · X vue (poursuite / capot / intérieur)
//             En boîte automatique : S maintenu à l'arrêt passe la marche arrière (S recule, Z freine).
import * as THREE from "../vendor/three.module.min.js";
import { ORIGINE } from "./origine.js";
import { boiteBiseautee, vernis, micro, Q } from "./rendu.js";

const G = 9.81;
const FICHE = {
  masse: 960, inertie: 1150, a: 1.02, b: 1.59, hcg: 0.44, voie: 1.56, roue: 0.31,
  rapports: [-3.20, 0, 2.92, 2.18, 1.76, 1.47, 1.26, 1.10],   // R, N, 1..6 (séquentielle à rapports serrés)
  pont: 4.70, rendement: 0.9, ralenti: 1100, rupteur: 9000, maxi: 9300, amort: 550, trainee: 0.35, roulement: 6,
  demiL: 1.9, demiW: 0.84, coins: [[1.7, 0.75], [1.7, -0.75], [-1.7, 0.75], [-1.7, -0.75], [1.9, 0], [-1.9, 0]],
};
// moto de cross (hors piste) : 450 cm³ 4 temps monocylindre, ~60 ch à 9 500 tr/min, 50 N·m, 110 kg + pilote 75 kg,
// 6 rapports (même boîte séquentielle que la voiture), roues de 21/18 pouces à crampons
const MOTO = {
  masse: 185, inertie: 55, a: 0.70, b: 0.78, hcg: 0.78, voie: 0, roue: 0.34,
  rapports: [-3.0, 0, 3.10, 2.30, 1.80, 1.48, 1.27, 1.12], pont: 7.6, rendement: 0.92,
  ralenti: 1700, rupteur: 11000, maxi: 11500, amort: 32, trainee: 0.17, roulement: 1.6, puissance: 1.45, gAir: 6.8,       // gAir : on plane un peu, pour les sauts géants
  demiL: 1.05, demiW: 0.35, coins: [[1.05, 0.3], [1.05, -0.3], [-1.0, 0.3], [-1.0, -0.3]],
  courbe: [[1500, 22], [4000, 36], [6000, 45], [7500, 50], [9000, 48], [10000, 44], [11000, 37], [11500, 31]],
  mu: { goudron: 1.05, gravier: 1.0, terre: 1.05, herbe: 1.0, eau: 0.6 },
};
const NOMS = ["R", "N", "1", "2", "3", "4", "5", "6"];
const DERNIER = NOMS.length - 1;
const SURFACES = {
  goudron: { mu: 1.05, poussiere: null },
  gravier: { mu: 0.74, poussiere: [0.86, 0.82, 0.72] },
  terre: { mu: 0.66, poussiere: [0.62, 0.52, 0.38] },
  herbe: { mu: 0.58, poussiere: [0.45, 0.42, 0.30] },
  eau: { mu: 0.42, poussiere: [0.8, 0.85, 0.9] },
};

// couple moteur (N·m) : atmosphérique pointu, creux en bas, 250 N·m vers 7 000 tr/min, 280 ch à 8 500
const COURBE = [[1000, 105], [3000, 150], [4500, 190], [6000, 232], [7000, 250], [8000, 243], [8500, 232], [9000, 214], [9300, 196]];
FICHE.courbe = COURBE;
function couple(rpm, courbe = COURBE) {
  let p = courbe[0][1];
  for (let i = 0; i < courbe.length - 1; i++) {
    const [r0, c0] = courbe[i], [r1, c1] = courbe[i + 1];
    if (rpm >= r0 && rpm <= r1) { p = c0 + (c1 - c0) * (rpm - r0) / (r1 - r0); break; }
    if (rpm > r1) p = c1;
  }
  return p;
}
const pneu = (alpha) => Math.sin(1.3 * Math.atan(8 * alpha));   // pic vers 11°, puis léger décrochage

// ------------------------------------------------------------------ modèle 3D (repère : avant = -z, droite = +x)
function texteBandes() {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#f4f4f0"; g.fillRect(0, 0, 512, 128);
  // bandes de course tricolores le long du flanc
  const bandes = [["#1f3f9a", 58], ["#f4f4f0", 64], ["#c8202c", 70]];
  for (const [col, y] of bandes) { g.fillStyle = col; g.fillRect(0, y, 512, 5); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  // UV des flancs = coordonnées du profil (m) : z -2,02..2,02, y 0,22..0,98
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  t.repeat.set(1 / 4.04, 1 / 0.76); t.offset.set(0.5, -0.22 / 0.76);
  return t;
}

export function construireModele() {
  const voiture = new THREE.Group(), caisse = new THREE.Group();
  voiture.add(caisse);
  const peinture = vernis({ color: 0xe4e4df });
  const flanc = vernis({ map: texteBandes() });
  const noir = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.8 });
  const vitre = new THREE.MeshStandardMaterial({ color: 0x1b2630, roughness: 0.05, metalness: 0.6 });
  const chrome = new THREE.MeshStandardMaterial({ color: 0xcfd3d6, roughness: 0.2, metalness: 0.9 });
  const phare = new THREE.MeshStandardMaterial({ color: 0xfff6dc, emissive: 0xfff0cc, emissiveIntensity: 2.6, roughness: 0.2 });
  const feu = new THREE.MeshStandardMaterial({ color: 0xb01818, emissive: 0x300404, roughness: 0.3 });
  const orange = new THREE.MeshStandardMaterial({ color: 0xe08a1a, roughness: 0.3 });

  // caisse : profil latéral extrudé (z = longueur, y = hauteur) d'une compacte 3 portes de 4,0 m :
  // capot plongeant, pare-brise incliné, pavillon long, hayon incliné, arrière court
  const profil = [[-1.95, 0.22], [-2.02, 0.36], [-2.00, 0.56], [-1.90, 0.67], [-0.86, 0.86], [1.70, 0.96], [1.93, 0.94],
    [1.99, 0.62], [2.00, 0.30], [1.90, 0.22]];
  const forme = new THREE.Shape(profil.map(([z, y]) => new THREE.Vector2(z, y)));
  const geoCaisse = new THREE.ExtrudeGeometry(forme, { depth: 1.62, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 3 });
  geoCaisse.translate(0, 0, -0.81);
  geoCaisse.rotateY(-Math.PI / 2);          // extrusion selon x (largeur), profil dans (z, y)
  const mCaisse = new THREE.Mesh(geoCaisse, [flanc, peinture]);   // groupe 0 = flancs (faces du profil)
  caisse.add(mCaisse);
  // habitacle : vitrage (pare-brise, vitres latérales, lunette du hayon), rentré vers le haut
  const vitrage = [[-0.86, 0.86], [-0.08, 1.33], [1.42, 1.33], [1.90, 0.96]];
  const fv = new THREE.Shape(vitrage.map(([z, y]) => new THREE.Vector2(z, y)));
  const geoV = new THREE.ExtrudeGeometry(fv, { depth: 1.44, bevelEnabled: false });
  geoV.translate(0, 0, -0.72); geoV.rotateY(-Math.PI / 2);
  const pos = geoV.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), k = 1 - 0.15 * THREE.MathUtils.clamp((y - 0.88) / 0.45, 0, 1);
    pos.setX(i, pos.getX(i) * k);
  }
  geoV.computeVertexNormals();
  caisse.add(new THREE.Mesh(geoV, vitre));
  const pavillon = new THREE.Mesh(boiteBiseautee(1.24, 0.05, 1.52), peinture);
  pavillon.position.set(0, 1.345, 0.67);
  caisse.add(pavillon);
  for (const sx of [-1, 1]) {
    for (const [z0, y0, z1, y1] of [[-0.86, 0.87, -0.08, 1.33], [1.42, 1.33, 1.90, 0.96]]) {
      const L = Math.hypot(z1 - z0, y1 - y0);
      const m = new THREE.Mesh(boiteBiseautee(0.08, L, 0.08), peinture);
      m.position.set(sx * 0.65, (y0 + y1) / 2, (z0 + z1) / 2);
      m.rotation.x = Math.atan2(z1 - z0, y1 - y0);
      caisse.add(m);
    }
    const b = new THREE.Mesh(boiteBiseautee(0.07, 0.46, 0.16), peinture);   // montant milieu (porte longue)
    b.position.set(sx * 0.66, 1.10, 0.62);
    caisse.add(b);
  }
  const boite = (w, h, d, x, y, z, mat) => { const m = new THREE.Mesh(boiteBiseautee(w, h, d), mat); m.position.set(x, y, z); caisse.add(m); return m; };
  // bouclier avant à grandes entrées d'air, bouclier arrière, bas de caisse, becquet de hayon
  boite(1.78, 0.30, 0.14, 0, 0.38, -1.99, peinture);
  boite(1.10, 0.15, 0.04, 0, 0.36, -2.07, noir);                  // entrée d'air centrale
  for (const sx of [-1, 1]) boite(0.26, 0.12, 0.04, sx * 0.68, 0.33, -2.05, noir);   // écopes de freins
  boite(0.70, 0.08, 0.03, 0, 0.58, -2.02, noir);                  // calandre fine
  boite(1.80, 0.06, 0.30, 0, 0.21, -1.96, noir);                  // lame
  boite(1.76, 0.28, 0.14, 0, 0.36, 1.99, peinture);
  boite(1.70, 0.08, 2.5, 0, 0.27, 0.1, noir);
  const bq = boite(1.30, 0.04, 0.34, 0, 1.33, 1.50, peinture); bq.rotation.x = -0.18;
  for (const sx of [-1, 1]) boite(0.05, 0.10, 0.05, sx * 0.5, 1.31, 1.42, noir);
  for (const sx of [-1, 1]) boite(0.06, 0.20, 0.36, sx * 0.86, 0.64, 0.92, noir);   // écopes avant les roues AR
  // ailes très élargies : arc de 6 segments autour de chaque roue, couleur caisse, bord noir
  for (const sx of [-1, 1]) for (const zc of [-1.20, 1.41]) {
    for (let k = 0; k < 6; k++) {
      const a0 = Math.PI * (k / 6), a1 = Math.PI * ((k + 1) / 6), Rr = 0.44;
      const z0 = zc + Math.cos(a0) * Rr, y0 = FICHE.roue + Math.sin(a0) * Rr, z1 = zc + Math.cos(a1) * Rr, y1 = FICHE.roue + Math.sin(a1) * Rr;
      const seg = new THREE.Mesh(boiteBiseautee(0.16, 0.13, Math.hypot(z1 - z0, y1 - y0) + 0.03), peinture);
      seg.position.set(sx * 0.85, (y0 + y1) / 2 + 0.02, (z0 + z1) / 2);
      seg.rotation.x = -Math.atan2(y1 - y0, z1 - z0);
      caisse.add(seg);
      const bord = new THREE.Mesh(boiteBiseautee(0.17, 0.03, Math.hypot(z1 - z0, y1 - y0) + 0.03), noir);
      bord.position.copy(seg.position).addScaledVector(new THREE.Vector3(0, Math.sin((a0 + a1) / 2), Math.cos((a0 + a1) / 2)), -0.07);
      bord.rotation.x = seg.rotation.x;
      caisse.add(bord);
    }
  }
  // optiques : phares étirés en biseau, antibrouillards ronds dans le bouclier, feux arrière horizontaux
  for (const sx of [-1, 1]) {
    const ph = boite(0.44, 0.12, 0.08, sx * 0.53, 0.59, -2.00, phare); ph.rotation.z = sx * 0.07;
    boite(0.46, 0.15, 0.06, sx * 0.53, 0.59, -1.985, noir).rotation.z = sx * 0.07;
    boite(0.10, 0.10, 0.05, sx * 0.82, 0.58, -1.96, orange);
    boite(0.40, 0.17, 0.04, sx * 0.60, 0.78, 1.96, feu);
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 16), phare);
    l.rotation.x = Math.PI / 2; l.position.set(sx * 0.40, 0.40, -2.06); caisse.add(l);
  }
  boite(0.52, 0.11, 0.02, 0, 0.50, 2.06, new THREE.MeshStandardMaterial({ color: 0xf2d43a, roughness: 0.6 }));   // plaque
  for (const sx of [-1, 1]) boite(0.04, 0.09, 0.17, sx * 0.90, 0.98, -0.72, noir);  // rétroviseurs
  for (const sx of [-1, 1]) for (const z of [-0.70, 1.86]) boite(0.32, 0.24, 0.02, sx * 0.70, 0.23, z, new THREE.MeshStandardMaterial({ color: 0x1f3f9a, roughness: 0.8 }));
  // roues : pneus larges 18 pouces, jantes blanches à 6 branches
  const roues = [];
  const geoPneu = new THREE.CylinderGeometry(FICHE.roue, FICHE.roue, 0.25, 24);
  geoPneu.rotateZ(Math.PI / 2);
  const geoJante = new THREE.CylinderGeometry(0.22, 0.22, 0.255, 18);
  geoJante.rotateZ(Math.PI / 2);
  const jante = new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.35, metalness: 0.2 });
  const moyeu = new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.5, metalness: 0.6 });
  const pneuMat = new THREE.MeshStandardMaterial({ color: 0x1c1c1c, roughness: 1, ...(Q.relief ? { roughnessMap: micro(0.85, 0.2, 3), bumpMap: micro(0.85, 0.2, 3), bumpScale: 0.004 } : {}) });
  for (const [x, z, avant] of [[-0.78, -1.20, true], [0.78, -1.20, true], [-0.78, 1.41, false], [0.78, 1.41, false]]) {
    const pivot = new THREE.Group(), tourne = new THREE.Group();
    pivot.position.set(x, FICHE.roue, z);
    const pn = new THREE.Mesh(geoPneu, pneuMat), j = new THREE.Mesh(geoJante, jante);
    tourne.add(pn, j);
    for (let k = 0; k < 3; k++) {
      const br = new THREE.Mesh(boiteBiseautee(0.26, 0.40, 0.05), moyeu);
      br.rotation.x = (k * Math.PI) / 3;
      tourne.add(br);
    }
    // disque de frein de 355 mm visible derrière les branches
    const disque = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.03, 20), chrome);
    disque.rotation.z = Math.PI / 2; disque.position.x = -Math.sign(x) * 0.06;
    pivot.add(disque);
    pivot.add(tourne);
    voiture.add(pivot);
    roues.push({ pivot, tourne, avant, x, z });
  }
  voiture.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { voiture, caisse, roues };
}

// ------------------------------------------------------------------ moto de cross (avant = -z), pilote debout
// Même livrée : plastiques blancs, bandes bleue et rouge, selle et pneus noirs, plaque numéro jaune.
export function construireMoto() {
  const moto = new THREE.Group(), chassis = new THREE.Group();
  moto.add(chassis);
  const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, metalness: 0.1, ...o });
  const blanc = mat(0xf4f4f0), bleu = mat(0x1f3f9a), rouge = mat(0xc8202c), noir = mat(0x161616, { roughness: 0.8 });
  const alu = mat(0xb8bcc2, { roughness: 0.3, metalness: 0.8 }), jaune = mat(0xf2d43a), peau = mat(0xd8a888);
  const boite = (w, h, l, m, x, y, z, rx = 0, parent = chassis) => {
    const b = new THREE.Mesh(boiteBiseautee(w, h, l), m); b.position.set(x, y, z); b.rotation.x = rx; parent.add(b); return b;
  };
  const RAV = 0.36, RAR = 0.34, zAv = -0.74, zAr = 0.76;
  // cadre, moteur, réservoir, selle, garde-boue, plaque, échappement
  boite(0.10, 0.08, 1.05, alu, 0, 0.78, -0.08, -0.25);                     // poutre du cadre
  boite(0.26, 0.34, 0.40, alu, 0, 0.48, -0.02);                            // moteur
  boite(0.10, 0.30, 0.10, noir, 0, 0.70, -0.30, 0.4);                      // culasse
  boite(0.30, 0.20, 0.46, blanc, 0, 0.92, -0.22);                          // réservoir et ouïes
  for (const sx of [-1, 1]) { boite(0.03, 0.22, 0.42, bleu, sx * 0.16, 0.86, -0.30); boite(0.03, 0.05, 0.40, rouge, sx * 0.17, 0.80, -0.30); }
  boite(0.24, 0.07, 0.78, noir, 0, 0.99, 0.22);                            // selle longue
  boite(0.26, 0.12, 0.62, blanc, 0, 0.92, 0.55, 0.12);                     // garde-boue arrière et flancs
  for (const sx of [-1, 1]) boite(0.03, 0.16, 0.34, jaune, sx * 0.14, 0.84, 0.45);   // plaques latérales
  boite(0.06, 0.06, 0.60, alu, 0.15, 0.62, 0.38, -0.25);                   // silencieux
  // bras oscillant, amortisseur
  for (const sx of [-1, 1]) boite(0.04, 0.07, 0.62, alu, sx * 0.09, 0.42, 0.46, 0.12);
  boite(0.07, 0.36, 0.07, rouge, 0, 0.66, 0.18, -0.35);
  // direction : fourche, garde-boue haut, plaque frontale, guidon (pivote)
  const direction = new THREE.Group(); direction.position.set(0, 1.0, -0.52); direction.rotation.x = -0.45; chassis.add(direction);
  const tourne = new THREE.Group(); direction.add(tourne);
  for (const sx of [-1, 1]) boite(0.05, 0.82, 0.05, alu, sx * 0.08, -0.40, 0, 0, tourne);
  boite(0.20, 0.06, 0.12, alu, 0, 0.0, 0, 0, tourne);                      // té de fourche
  boite(0.66, 0.03, 0.03, alu, 0, 0.12, 0.06, 0, tourne);                  // guidon
  boite(0.22, 0.20, 0.04, jaune, 0, 0.05, -0.10, 0.3, tourne);             // plaque frontale
  boite(0.18, 0.04, 0.50, blanc, 0, -0.30, -0.18, 0.55, tourne);           // garde-boue avant haut
  // roues à crampons (rayons suggérés par 2 disques), axe avant dans la fourche
  const roue = (r, larg) => {
    const g = new THREE.Group(), pn = new THREE.Mesh(new THREE.TorusGeometry(r - 0.06, 0.06, 8, 22), noir);
    pn.rotation.y = Math.PI / 2; pn.scale.set(1, 1, larg / 0.12); g.add(pn);
    const j = new THREE.Mesh(new THREE.TorusGeometry(r - 0.12, 0.015, 6, 22), alu); j.rotation.y = Math.PI / 2; g.add(j);
    for (let k = 0; k < 4; k++) { const ry = new THREE.Mesh(boiteBiseautee(0.01, 2 * (r - 0.13), 0.01), alu); ry.rotation.x = (k * Math.PI) / 4; g.add(ry); }
    for (let k = 0; k < 16; k++) {           // crampons
      const c = new THREE.Mesh(boiteBiseautee(larg * 1.05, 0.035, 0.05), noir), a = (k / 16) * Math.PI * 2;
      c.position.set(0, Math.sin(a) * r, Math.cos(a) * r); c.rotation.x = -a; g.add(c);
    }
    return g;
  };
  const rouAv = roue(RAV, 0.09), rouAr = roue(RAR, 0.13);
  const pivotAv = new THREE.Group(); pivotAv.position.set(0, RAV, zAv); moto.add(pivotAv); pivotAv.add(rouAv);
  const pivotAr = new THREE.Group(); pivotAr.position.set(0, RAR, zAr); moto.add(pivotAr); pivotAr.add(rouAr);
  // pilote debout sur les repose-pieds : casque, maillot, pantalon, bottes, bras vers le guidon
  const pilote = new THREE.Group(); chassis.add(pilote);
  for (const sx of [-1, 1]) {
    boite(0.12, 0.42, 0.14, noir, sx * 0.17, 0.66, 0.10, 0.2, pilote);    // bottes et tibias
    boite(0.14, 0.42, 0.16, bleu, sx * 0.15, 1.02, 0.12, -0.45, pilote);  // cuisses
    boite(0.09, 0.40, 0.09, blanc, sx * 0.22, 1.42, -0.20, 1.0, pilote);  // bras
    boite(0.08, 0.08, 0.08, noir, sx * 0.30, 1.22, -0.44, 0, pilote);    // gants
  }
  boite(0.38, 0.52, 0.24, blanc, 0, 1.46, 0.02, -0.55, pilote);           // buste penché
  boite(0.39, 0.06, 0.25, rouge, 0, 1.40, 0.05, -0.55, pilote);
  boite(0.39, 0.06, 0.25, bleu, 0, 1.47, 0.0, -0.55, pilote);
  const casque = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), blanc); casque.position.set(0, 1.78, -0.18); pilote.add(casque);
  boite(0.20, 0.04, 0.16, bleu, 0, 1.86, -0.24, 0.3, pilote);               // visière
  boite(0.16, 0.10, 0.06, noir, 0, 1.75, -0.33, 0, pilote);                 // masque
  boite(0.10, 0.08, 0.12, peau, 0, 1.62, -0.12, 0, pilote);                 // cou
  moto.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { moto, chassis, tourne, rouAv, rouAr };
}

// ------------------------------------------------------------------ bateau de course (offshore à coque en V)
// Même livrée que la voiture : coque blanche, bandes bleue et rouge, fond noir, 4 longues portées à la proue.
// Repère : avant vers -z, ligne de flottaison en y = 0.
export function construireBateau() {
  const bateau = new THREE.Group(), coque = new THREE.Group();
  bateau.add(coque);
  const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.1, flatShading: true, ...o });
  const blanc = mat(0xf4f4f0), bleu = mat(0x1c3c9c), rouge = mat(0xc41e2a), fond = mat(0x18191c, { roughness: 0.7 });
  const noir = mat(0x141414, { roughness: 0.8 }), chrome = mat(0xcfd3d6, { roughness: 0.2, metalness: 0.9 });
  const vitre = mat(0x1b2630, { roughness: 0.05, metalness: 0.6, transparent: true, opacity: 0.75 });
  const phare = mat(0xfff6dc, { emissive: 0x665a40, roughness: 0.2 });
  // couples : [z, demi-largeur, quille, bouchain, pont]
  const S = [[-2.55, 0.03, 0.62, 0.66, 0.88], [-2.3, 0.38, 0.12, 0.40, 0.87], [-1.9, 0.62, -0.10, 0.18, 0.85], [-1.3, 0.80, -0.20, 0.06, 0.83],
    [-0.4, 0.88, -0.24, 0.03, 0.81], [0.6, 0.90, -0.24, 0.02, 0.79], [1.6, 0.90, -0.22, 0.02, 0.77], [2.25, 0.88, -0.20, 0.03, 0.76]];
  const BANDES = [[0, 0.30, blanc], [0.30, 0.38, bleu], [0.38, 0.44, blanc], [0.44, 0.52, rouge], [0.52, 1, blanc]];
  const tris = new Map();
  const ajoute = (m, ...pts) => { if (!tris.has(m)) tris.set(m, []); for (const p of pts) tris.get(m).push(...p); };
  const bord = (c, f, cote) => { const [z, w, , b, d] = c; return [cote * w * (1 - 0.06 * f), d + (b - d) * f, z]; };
  for (let i = 0; i < S.length - 1; i++) {
    const A = S[i], B = S[i + 1];
    for (const cote of [-1, 1]) {
      const quad = (m, a0, a1, b0, b1) => cote > 0 ? ajoute(m, a0, b0, a1, a1, b0, b1) : ajoute(m, a0, a1, b0, a1, b1, b0);
      for (const [f0, f1, m] of BANDES) quad(m, bord(A, f0, cote), bord(A, f1, cote), bord(B, f0, cote), bord(B, f1, cote));
      quad(fond, bord(A, 1, cote), [0, A[2], A[0]], bord(B, 1, cote), [0, B[2], B[0]]);
    }
    // pont
    ajoute(blanc, bord(A, 0, -1), bord(B, 0, -1), bord(A, 0, 1), bord(A, 0, 1), bord(B, 0, -1), bord(B, 0, 1));
  }
  // tableau arrière
  const T = S[S.length - 1], c = [0, (T[2] + T[4]) / 2, T[0]];
  const contour = [bord(T, 0, -1), bord(T, 1, -1), [0, T[2], T[0]], bord(T, 1, 1), bord(T, 0, 1)];
  for (let i = 0; i < contour.length; i++) ajoute(blanc, c, contour[i], contour[(i + 1) % contour.length]);
  for (const [m, l] of tris) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(l, 3));
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, m); mesh.material.side = THREE.DoubleSide;
    coque.add(mesh);
  }
  const boite = (w, h, l, m, x, y, z) => { const b = new THREE.Mesh(boiteBiseautee(w, h, l), m); b.position.set(x, y, z); coque.add(b); return b; };
  // cockpit, sièges, pare-brise, arceau
  boite(1.30, 0.06, 1.6, noir, 0, 0.80, 0.85);
  boite(0.5, 0.45, 0.5, noir, -0.32, 0.98, 1.15); boite(0.5, 0.45, 0.5, noir, 0.32, 0.98, 1.15);
  const pb = boite(1.45, 0.50, 0.04, vitre, 0, 1.05, -0.05); pb.rotation.x = 0.65;
  const arceau = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.035, 6, 16, Math.PI), chrome);
  arceau.position.set(0, 0.85, 1.55); coque.add(arceau);
  // longues portées sur une barre à la proue
  boite(1.0, 0.04, 0.04, noir, 0, 1.0, -1.55);
  for (const x of [-0.39, -0.13, 0.13, 0.39]) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 12), phare);
    l.rotation.x = Math.PI / 2; l.position.set(x, 1.1, -1.6); coque.add(l);
  }
  // moteur hors-bord (pivote avec la barre)
  const moteur = new THREE.Group(); moteur.position.set(0, 0, 2.3); coque.add(moteur);
  const capot = new THREE.Mesh(boiteBiseautee(0.58, 0.72, 0.62), noir); capot.position.set(0, 1.12, 0.22); moteur.add(capot);
  const bande = new THREE.Mesh(boiteBiseautee(0.6, 0.08, 0.64), rouge); bande.position.set(0, 1.0, 0.22); moteur.add(bande);
  const jambe = new THREE.Mesh(boiteBiseautee(0.14, 0.95, 0.26), chrome); jambe.position.set(0, 0.35, 0.28); moteur.add(jambe);
  const helice = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 3), chrome); helice.rotation.x = Math.PI / 2; helice.position.set(0, -0.08, 0.42); moteur.add(helice);
  bateau.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return { bateau, coque, moteur, helice };
}

// ------------------------------------------------------------------ son (synthèse WebAudio)
class Son {
  constructor() {
    const A = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    const bruit = A.createBuffer(1, A.sampleRate * 2, A.sampleRate), d = bruit.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const sourceBruit = () => { const s = A.createBufferSource(); s.buffer = bruit; s.loop = true; s.start(); return s; };
    this.maitre = A.createGain(); this.maitre.gain.value = 0.55; this.maitre.connect(A.destination);
    // moteur : allumage 4 cylindres (2 explosions par tour) + sous-harmonique, filtré selon la charge
    this.filtre = A.createBiquadFilter(); this.filtre.type = "lowpass"; this.filtre.Q.value = 2.5;
    this.gMoteur = A.createGain(); this.gMoteur.gain.value = 0;
    this.o1 = A.createOscillator(); this.o1.type = "sawtooth";
    this.o2 = A.createOscillator(); this.o2.type = "square";
    this.o3 = A.createOscillator(); this.o3.type = "sawtooth";
    const g2 = A.createGain(); g2.gain.value = 0.45; const g3 = A.createGain(); g3.gain.value = 0.25;
    this.o1.connect(this.filtre); this.o2.connect(g2).connect(this.filtre); this.o3.connect(g3).connect(this.filtre);
    this.filtre.connect(this.gMoteur).connect(this.maitre);
    for (const o of [this.o1, this.o2, this.o3]) o.start();
    // admission (souffle)
    const adm = sourceBruit(); this.fAdm = A.createBiquadFilter(); this.fAdm.type = "bandpass"; this.fAdm.Q.value = 1.2;
    this.gAdm = A.createGain(); this.gAdm.gain.value = 0;
    adm.connect(this.fAdm).connect(this.gAdm).connect(this.maitre);
    // sifflement du turbo
    this.oTurbo = A.createOscillator(); this.oTurbo.type = "sine";
    this.gTurbo = A.createGain(); this.gTurbo.gain.value = 0;
    this.oTurbo.connect(this.gTurbo).connect(this.maitre); this.oTurbo.start();
    // soupape de décharge (pschitt au lever de pied)
    const sd = sourceBruit(); this.fDecharge = A.createBiquadFilter(); this.fDecharge.type = "bandpass"; this.fDecharge.frequency.value = 2600; this.fDecharge.Q.value = 0.9;
    this.gDecharge = A.createGain(); this.gDecharge.gain.value = 0;
    sd.connect(this.fDecharge).connect(this.gDecharge).connect(this.maitre);
    // crissement des pneus
    const sc = sourceBruit(); this.fCri = A.createBiquadFilter(); this.fCri.type = "bandpass"; this.fCri.frequency.value = 1100; this.fCri.Q.value = 9;
    this.gCri = A.createGain(); this.gCri.gain.value = 0;
    sc.connect(this.fCri).connect(this.gCri).connect(this.maitre);
    // choc (tôle et pare-chocs)
    const sch = sourceBruit(); this.fChoc = A.createBiquadFilter(); this.fChoc.type = "lowpass"; this.fChoc.frequency.value = 380;
    this.gChoc = A.createGain(); this.gChoc.gain.value = 0;
    sch.connect(this.fChoc).connect(this.gChoc).connect(this.maitre);
    // roulement sur cailloux / terre
    const sr = sourceBruit(); this.fRoul = A.createBiquadFilter(); this.fRoul.type = "lowpass"; this.fRoul.frequency.value = 700;
    this.gRoul = A.createGain(); this.gRoul.gain.value = 0;
    sr.connect(this.fRoul).connect(this.gRoul).connect(this.maitre);
  }
  maj(e) {
    const A = this.ctx, t = A.currentTime, lisse = 0.03;
    if (A.state === "suspended") A.resume();
    const f = (e.rpm / 60) * (e.mono ? 1 : 2);   // 4 cylindres : 2 explosions par tour ; monocylindre : son plus grave et rauque
    this.o1.frequency.setTargetAtTime(f, t, lisse);
    this.o2.frequency.setTargetAtTime(f / 2, t, lisse);
    this.o3.frequency.setTargetAtTime(f * 1.5, t, lisse);
    const coupe = e.coupure ? 0.25 : 1;
    this.filtre.frequency.setTargetAtTime(250 + e.gaz * 1800 + e.rpm * 0.25, t, lisse);
    this.gMoteur.gain.setTargetAtTime(e.actif ? (0.10 + 0.16 * e.gaz) * coupe : 0, t, lisse);
    this.fAdm.frequency.setTargetAtTime(400 + e.rpm * 0.4, t, lisse);
    this.gAdm.gain.setTargetAtTime(e.actif ? 0.02 + 0.06 * e.gaz * (0.4 + e.boost) : 0, t, lisse);
    this.oTurbo.frequency.setTargetAtTime(1800 + e.boost * 5200 + e.rpm * 0.3, t, 0.05);
    this.gTurbo.gain.setTargetAtTime(e.actif && e.turbo ? 0.022 * e.boost : 0, t, 0.05);
    if (e.decharge) { this.gDecharge.gain.cancelScheduledValues(t); this.gDecharge.gain.setValueAtTime(0.22 * e.decharge, t); this.gDecharge.gain.setTargetAtTime(0, t + 0.05, 0.12); }
    if (e.choc) { this.gChoc.gain.cancelScheduledValues(t); this.gChoc.gain.setValueAtTime(0.9 * e.choc, t); this.gChoc.gain.setTargetAtTime(0, t + 0.02, 0.09); }
    this.gCri.gain.setTargetAtTime(e.actif ? Math.min(e.cri, 1) * 0.12 : 0, t, 0.05);
    this.gRoul.gain.setTargetAtTime(e.actif ? Math.min(e.roulement, 1) * 0.18 : 0, t, 0.05);
  }
  couper() { this.gMoteur.gain.value = 0; this.gAdm.gain.value = 0; this.gTurbo.gain.value = 0; this.gCri.gain.value = 0; this.gRoul.gain.value = 0; }
}

// ------------------------------------------------------------------ poussière
export class Poussiere {
  constructor(scene, n = 400) {
    this.n = n; this.k = 0;
    this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 3); this.vie = new Float32Array(n); this.v = new Float32Array(n * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.p, 3));
    g.setAttribute("color", new THREE.BufferAttribute(this.c, 3));
    const t = document.createElement("canvas"); t.width = t.height = 64;
    const x = t.getContext("2d"), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,0.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.6, map: new THREE.CanvasTexture(t), vertexColors: true, transparent: true, depthWrite: false, opacity: 0.55 }));
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  emettre(x, y, z, vx, vy, vz, col) {
    const P = this.points.position;        // grains en 32 bits : placés par rapport à un point proche
    if (Math.abs(x - P.x) > 2000 || Math.abs(z - P.z) > 2000) {
      const nx = Math.round(x), nz = Math.round(z);
      for (let i = 0; i < this.n; i++) { this.p[3 * i] += P.x - nx; this.p[3 * i + 2] += P.z - nz; }
      P.set(nx, 0, nz);
    }
    const k = this.k = (this.k + 1) % this.n;
    this.p.set([x - P.x, y, z - P.z], 3 * k); this.v.set([vx, vy, vz], 3 * k); this.vie[k] = 1;
    this.c.set(col, 3 * k);
  }
  maj(dt) {
    for (let k = 0; k < this.n; k++) {
      if (this.vie[k] <= 0) { this.p[3 * k + 1] = -1e4; continue; }
      this.vie[k] -= dt * 0.55;
      for (let a = 0; a < 3; a++) { this.p[3 * k + a] += this.v[3 * k + a] * dt; this.v[3 * k + a] *= 1 - dt * 1.5; }
      this.v[3 * k + 1] += dt * 0.3;
      const f = Math.max(this.vie[k], 0);
      for (let a = 0; a < 3; a++) this.c[3 * k + a] = this.c[3 * k + a] * (0.985 + 0.015 * f);
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}

// ------------------------------------------------------------------ la voiture
export class Voiture {
  constructor(scene, monde) {
    this.monde = monde;
    const M = construireModele();
    this.objet = M.voiture; this.caisse = M.caisse; this.roues = M.roues;
    this.objet.visible = false;
    scene.add(this.objet);
    const B = construireBateau();
    this.objetBateau = B.bateau; this.coque = B.coque; this.moteurHB = B.moteur; this.helice = B.helice;
    this.objetBateau.visible = false;
    scene.add(this.objetBateau);
    const Mo = construireMoto();
    this.objetMoto = Mo.moto; this.chassisMoto = Mo.chassis; this.guidon = Mo.tourne; this.rouAv = Mo.rouAv; this.rouAr = Mo.rouAr;
    this.objetMoto.visible = false;
    scene.add(this.objetMoto);
    this.moto = false; this.tHors = 0; this.tRoute = 0;
    this.bateau = false; this.morph = 1; this.tEau = 0; this.tTerre = 0; this.temps = 0;
    this.poussiere = new Poussiere(scene);
    this.son = null;
    this.vue = 0;                   // 0 poursuite, 1 capot, 2 intérieur
    this.camPos = new THREE.Vector3(); this.camCible = new THREE.Vector3(); this.camInit = false;
    this.regard = 0;                // décalage de regard à la souris
    try { this.auto = localStorage.getItem("monde-boite") === "auto"; } catch (e) { this.auto = false; }
    this.placer(0, 0, 0);
    this.hud = this.creerHud();
  }

  // fiche du véhicule actuel (voiture ou moto de cross)
  get F() { return this.moto ? MOTO : FICHE; }

  placer(x, y, cap) {
    this.x = x; this.y = y; this.cap = cap;
    this.u = 0; this.s = 0; this.w = 0;       // vitesse avant, latérale (vers la droite), lacet
    this.z = this.monde.marche(x, y); if (Number.isNaN(this.z)) this.z = 0;
    this.vz = 0; this.vzLisse = 0; this.enLair = false;
    this.moto = false; this.tHors = 0; this.tRoute = 0;
    this.rapport = 2; this.rpm = FICHE.ralenti; this.boost = 0; this.braquage = 0;
    this.passage = 0; this.ax = 0; this.ay = 0; this.roulis = 0; this.tangage = 0; this.tour = 0;
    this.gazAvant = 0; this.camInit = false;
    this.bateau = false; this.morph = 1; this.tEau = 0; this.tTerre = 0;
    this.visibles();
  }

  visibles() {
    this.objet.visible = !!this.affiche && !this.bateau && !this.moto;
    this.objetBateau.visible = !!this.affiche && this.bateau;
    this.objetMoto.visible = !!this.affiche && !this.bateau && this.moto;
  }

  // la voiture qui tombe à l'eau devient bateau de course ; le bateau qui touche la berge redevient voiture
  transformer(bateau) {
    this.bateau = bateau; this.morph = 0;
    if (bateau) this.moto = false;
    this.enLair = false; this.vz = 0; this.vzLisse = 0; this.camInit = this.camInit && true;
    if (!bateau) {
      // rapport adapté à la vitesse en sortant de l'eau
      this.rapportAdapte();
    }
    // gerbe d'eau
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * 6.283, v = 2 + Math.random() * 4;
      this.poussiere.emettre(this.x + Math.cos(a) * 1.2, this.z + 0.3, -(this.y + Math.sin(a) * 1.8),
        Math.cos(a) * v * 0.6, 3 + Math.random() * 5, -Math.sin(a) * v * 0.6, [0.93, 0.96, 1]);
    }
    this.choc = Math.max(this.choc || 0, 0.6);
    this.visibles();
    if (this.surTransformation) this.surTransformation(bateau ? "bateau" : "voiture");
  }

  rapportAdapte() {
    const F = this.F, R = F.rapports; let r = 2;
    while (r < DERNIER && Math.abs(this.u) / F.roue * R[r] * F.pont * 60 / (2 * Math.PI) > F.rupteur * 0.83) r++;
    this.rapport = r;
    this.rpm = Math.max(F.ralenti, Math.abs(this.u) / F.roue * R[r] * F.pont * 60 / (2 * Math.PI));
  }

  // hors piste (herbe, hors de tout ruban de route) : la voiture devient moto de cross ; de retour sur l'enrobé
  // ou les cailloux, la moto redevient voiture
  transformerMoto(moto) {
    this.moto = moto; this.morph = 0;
    this.rapportAdapte();
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * 6.283, v = 1.5 + Math.random() * 3;
      this.poussiere.emettre(this.x + Math.cos(a) * 1.0, this.z + 0.4, -(this.y + Math.sin(a) * 1.5),
        Math.cos(a) * v * 0.6, 1.5 + Math.random() * 3, -Math.sin(a) * v * 0.6, [0.62, 0.55, 0.42]);
    }
    this.visibles();
    if (this.surTransformation) this.surTransformation(moto ? "moto" : "voiture");
  }

  allumer(actif) {
    this.actif = actif;
    this.affiche = true; this.visibles();
    this.hud.style.display = actif ? "block" : "none";
    if (actif && !this.son) { try { this.son = new Son(); } catch (e) { this.son = null; } }
    if (!actif && this.son) this.son.couper();
  }

  touche(code) {
    if (code === "KeyB") {
      this.auto = !this.auto;
      try { localStorage.setItem("monde-boite", this.auto ? "auto" : "manuelle"); } catch (e) { /* stockage refusé */ }
      if (this.auto && this.rapport === 1) this.rapport = 2;
      if (this.surBoite) this.surBoite(this.auto);
    }
    if (code === "KeyE" || code === "PageUp") this.changer(+1);
    if (code === "KeyC" || code === "PageDown") this.changer(-1);
    if (code === "KeyX") { this.vue = (this.vue + 1) % 3; this.camInit = false; }
  }
  changer(sens) {
    if (this.bateau) return;
    const r = THREE.MathUtils.clamp(this.rapport + sens, 0, DERNIER);
    if (r === this.rapport) return;
    if (r === 0 && this.u > 1.5) return;          // pas de marche arrière en roulant
    this.rapport = r; this.passage = 0.07;        // séquentielle : passage très bref, gaz coupés
  }

  surface() {
    if (this.monde.dansEau && this.monde.dansEau(this.x, this.y)) return "eau";
    return (this.monde.surface && this.monde.surface(this.x, this.y)) || "herbe";
  }

  // boîte automatique : passe les rapports d'après le régime, la marche arrière à l'arrêt
  boiteAuto(dt, gazT, freinT) {
    const F = this.F, R = F.rapports;
    if (this.rapport === 1) this.rapport = 2;
    const arret = Math.abs(this.u) < 0.6;
    // marche arrière : S maintenu à l'arrêt ; retour en première avec Z à l'arrêt
    this.attenteR = arret && freinT && !gazT && this.rapport !== 0 ? (this.attenteR || 0) + dt : 0;
    if (this.attenteR > 0.35) { this.rapport = 0; this.passage = 0.12; this.attenteR = 0; }
    if (this.rapport === 0) {
      if (arret && gazT && !freinT) { this.rapport = 2; this.passage = 0.12; }
      return { gaz: freinT, frein: gazT };            // en arrière : S recule, Z freine
    }
    if (this.passage === 0) {
      if (this.rpm > F.rupteur - 250 && this.rapport < DERNIER && gazT) this.changer(+1);
      else if (this.rapport > 2) {
        const apres = this.rpm * R[this.rapport - 1] / R[this.rapport];
        const seuil = F.rupteur * (gazT ? 0.67 : freinT ? 0.72 : 0.33);   // rétrograde pour rester dans la plage de puissance
        if (this.rpm < seuil && apres < F.rupteur - 600) this.changer(-1);
      }
    }
    return { gaz: gazT, frein: freinT };
  }

  maj(dt, T) {
    let F = this.F;
    this.temps += dt;
    if (!(this.chute > 0)) this.sortirDuMur(dt, T.has("KeyW") || T.has("KeyZ") || T.has("ArrowUp") || T.gaz > 0.3, T.has("KeyS") || T.has("ArrowDown") || T.frein > 0.3);
    // passage voiture <-> bateau
    if (!this.bateau) {
      this.tEau = !this.enLair && this.surface() === "eau" ? this.tEau + dt : 0;
      if (this.tEau > (this.moto ? 0.7 : 0.12)) this.transformer(true);
    } else {
      const eau = this.monde.niveauEau ? !Number.isNaN(this.monde.niveauEau(this.x, this.y)) : this.surface() === "eau";
      this.tTerre = eau ? 0 : this.tTerre + dt;
      if (this.tTerre > 0.2) this.transformer(false);
    }
    if (this.bateau) return this.majBateau(dt, T);
    // passage voiture <-> moto de cross
    const sv = this.surface();
    if (!this.moto) {
      this.tHors = sv === "herbe" && !this.enLair && Math.abs(this.u) > 0.5 ? this.tHors + dt : 0;
      if (this.tHors > 0.5) { this.tHors = 0; this.transformerMoto(true); }
    } else {
      this.tRoute = (sv === "goudron" || sv === "gravier") && !this.enLair ? this.tRoute + (sv === "goudron" ? dt : dt * 0.3) : 0;       // un chemin se suit à moto
      if (this.tRoute > 0.9) { this.tRoute = 0; this.transformerMoto(false); }
    }
    F = this.F;
    if (this.moto) return this.majMoto(dt, T);
    let gaz = T.has("KeyW") || T.has("KeyZ") || T.has("ArrowUp") ? 1 : T.gaz || 0;
    let frein = T.has("KeyS") || T.has("ArrowDown") ? 1 : T.frein || 0;
    if (this.auto) ({ gaz, frein } = this.boiteAuto(dt, gaz, frein));
    const dir = (T.has("KeyD") || T.has("ArrowRight") ? 1 : 0) - (T.has("KeyA") || T.has("ArrowLeft") ? 1 : 0) || T.dir || 0;
    const fam = T.has("Space") ? 1 : 0;
    const surf = sv, mu = this.moto ? MOTO.mu[surf] : SURFACES[surf].mu;
    // direction : braquage progressif, réduit avec la vitesse
    const bmax = (this.moto ? 0.75 : 0.62) / (1 + Math.abs(this.u) / 14);
    const cibleB = dir * bmax;
    this.braquage += THREE.MathUtils.clamp(cibleB - this.braquage, -dt * 5.5, dt * 5.5);   // direction directe
    if (!dir) this.braquage *= Math.exp(-dt * 7);

    const N = 4, h = dt / N;
    let cri = 0, patinage = 0;
    for (let k = 0; k < N; k++) {
      const L = F.a + F.b, m = F.masse;
      // charges verticales avec transfert longitudinal
      // transfert limité (suspensions) : au plus 12 % du poids
      const tr = THREE.MathUtils.clamp(m * this.ax * F.hcg / L, -0.12 * m * G, 0.12 * m * G);
      let Nf = m * G * F.b / L - tr, Nr = m * G * F.a / L + tr;
      Nf = Math.max(Nf, 200); Nr = Math.max(Nr, 200);
      // moteur et transmission
      const ratio = F.rapports[this.rapport] * F.pont;
      const rpmRoue = Math.abs(this.u) / F.roue * Math.abs(ratio) * 60 / (2 * Math.PI);
      this.passage = Math.max(0, this.passage - h);
      const coupure = this.rpm > F.rupteur;
      const g = this.passage > 0 || coupure ? 0 : gaz;
      this.boost = g;   // pas de turbo : charge = ouverture des gaz (son d'admission)
      let Fx = 0;
      if (ratio === 0) {
        // point mort : le moteur monte en régime librement
        const cible = F.ralenti + g * (F.maxi - F.ralenti);
        this.rpm += (cible - this.rpm) * (1 - Math.exp(-h * (g ? 3.5 : 1.8)));
      } else {
        // embrayage : patine sous 1 500 tr/min (démarrage), sinon régime imposé par les roues
        const glisse = rpmRoue < F.rupteur * (g ? 0.42 : 0.16);
        const rpmEmb = glisse ? Math.max(rpmRoue, F.ralenti + g * F.rupteur * 0.53) : rpmRoue;
        this.rpm += (rpmEmb - this.rpm) * (1 - Math.exp(-h * 12));
        let C = g > 0 ? couple(this.rpm, F.courbe) * g : -(16 + this.rpm * 0.004) * F.masse / 960;   // frein moteur
        if (glisse && !g) C = 0;
        Fx = C * ratio * F.rendement / F.roue;     // rapport négatif : marche arrière
        // frein moteur : toujours opposé au sens de la marche (sinon une voiture qui recule en prise s'emballe)
        if (C < 0) Fx = -Math.sign(this.u) * Math.abs(C * ratio) * F.rendement / F.roue;
      }
      this.rpm = THREE.MathUtils.clamp(this.rpm, F.ralenti * 0.9, F.maxi);
      this.coupure = coupure;
      // freins (avant 65 %, arrière 35 %) ; frein à main : arrière bloqué
      const vSigne = Math.sign(this.u) || 0;
      let FxF = Fx, FxR = 0;
      if (frein) { FxF -= vSigne * 0.65 * 1.3 * mu * m * G; FxR -= vSigne * 0.35 * 1.3 * mu * m * G; }
      if (fam) FxR -= vSigne * 0.8 * mu * Nr;
      if (Math.abs(this.u) < 0.4 && (frein || fam) && !g) { FxF = 0; FxR = 0; this.u *= 0.8; }
      // dérive des pneus
      const uAbs = Math.max(Math.abs(this.u), 2.5);
      const sf = this.s + F.a * this.w, sr = this.s - F.b * this.w;
      const af = Math.atan2(sf, uAbs) - this.braquage * Math.sign(this.u || 1);
      const ar = Math.atan2(sr, uAbs);
      let FyF = -mu * Nf * 1.08 * pneu(af * 1.25), FyR = -mu * Nr * 1.22 * pneu(ar * 1.6) * (fam ? 0.3 : 1);   // arrière plus rigide : sous-virage de traction
      // cercle d'adhérence (traction avant : le patinage mange la tenue latérale)
      const limF = mu * Nf * 1.15, tF = Math.hypot(FxF, FyF);
      if (tF > limF) { patinage = Math.max(patinage, (tF - limF) / limF); FxF *= limF / tF; FyF *= limF / tF; }
      const limR = mu * Nr * 1.2, tR = Math.hypot(FxR, FyR);
      if (tR > limR) { FxR *= limR / tR; FyR *= limR / tR; }
      cri = Math.max(cri, Math.abs(ar) > 0.12 ? (Math.abs(ar) - 0.12) * 4 : 0, Math.abs(af) > 0.14 ? (Math.abs(af) - 0.14) * 4 : 0, patinage * 2);
      if (this.enLair) { FxF = FxR = FyF = FyR = 0; }
      // pente : gravité le long de la voiture
      const ca = Math.cos(this.braquage), sa = Math.sin(this.braquage);
      const fwd = [Math.sin(this.cap), Math.cos(this.cap)];
      const zAv = this.monde.marche(this.x + fwd[0] * 1.2, this.y + fwd[1] * 1.2), zAr = this.monde.marche(this.x - fwd[0] * 1.2, this.y - fwd[1] * 1.2);
      const pente = Number.isNaN(zAv) || Number.isNaN(zAr) ? 0 : (zAv - zAr) / 2.4;
      const trainee = F.trainee * this.u * Math.abs(this.u) + F.roulement * this.u * (surf === "goudron" ? 1 : 3.5) + (surf === "eau" ? 220 * this.u * m / 960 : 0);
      const fxTot = FxF * ca - FyF * sa + FxR - trainee - m * G * pente * (this.enLair ? 0 : 1);
      const fyTot = FyF * ca + FxF * sa + FyR;
      // amortissement de lacet (relaxation des pneus, châssis) : rend la glisse rattrapable
      const mz = F.a * (FyF * ca + FxF * sa) - F.b * FyR - this.w * (fam ? F.amort * 0.36 : F.amort);
      this.ax = fxTot / m; this.ay = fyTot / m;
      this.u += (this.ax + this.s * this.w) * h;
      this.s += (this.ay - this.u * this.w) * h;
      this.w += (mz / F.inertie) * h;
      if (Math.abs(this.u) < 1) { this.s *= Math.exp(-h * 8); this.w *= Math.exp(-h * 8); }
      if (this.enLair) this.w *= Math.exp(-h * 0.5);
      const cap0 = this.cap;
      this.cap += this.w * h;
      // déplacement
      const sx = Math.sin(this.cap), sy = Math.cos(this.cap), rx = Math.cos(this.cap), ry = -Math.sin(this.cap);
      let nx = this.x + (sx * this.u + rx * this.s) * h, ny = this.y + (sy * this.u + ry * this.s) * h;
      this.percuter(nx, ny);
      let sol = this.monde.marche(nx, ny);
      if (Number.isNaN(sol) || this.heurte(nx, ny)) {
        const g = this.glisser(nx - this.x, ny - this.y, cap0, h);
        if (!g) {      // choc de face : rebond amorti ; la caisse garde son cap d'avant (sinon un coin entrerait dans le mur)
          this.cap = cap0;
          this.choc = Math.max(this.choc || 0, Math.min(Math.hypot(this.u, this.s) / 15, 1));
          this.u *= -0.25; this.s *= -0.25; this.w *= 0.3;
          cri = 1;
          continue;
        }
        [nx, ny] = g; sol = this.monde.marche(nx, ny); cri = Math.max(cri, 0.5);
      }
      const arbre = this.arbre(nx, ny);
      if (arbre && !this.arbre(this.x, this.y)) {     // déjà contre un tronc (posée dessus) : on peut se dégager
        // un tronc arrête net la voiture ; elle pivote un peu si le choc est décalé
        this.choc = Math.max(this.choc || 0, Math.min(Math.hypot(this.u, this.s) / 12, 1));
        this.w += THREE.MathUtils.clamp(-arbre.t * this.u * 0.15, -1.5, 1.5);
        this.u *= -0.08; this.s *= 0.2;
        continue;
      }
      this.x = nx; this.y = ny;
      // vertical : on suit le sol ; on ne décolle que si le sol se dérobe plus vite que la chute libre
      // (vitesse verticale du sol lissée sur ~0,1 s : les facettes du terrain ne font pas sauter la voiture)
      if (this.enLair) {
        this.vz -= G * h; this.z += this.vz * h;
        if (this.z <= sol) {
          this.z = sol; this.enLair = false;
          this.reception = Math.max(-this.vz - 2, 0); this.vz = 0;
        }
      } else {
        const vzSol = (sol - this.z) / h;
        this.vzLisse = (this.vzLisse || 0) + (THREE.MathUtils.clamp(vzSol, -20, 20) - (this.vzLisse || 0)) * (1 - Math.exp(-h / 0.1));
        const balistique = this.z + this.vzLisse * h - 0.5 * G * h * h;
        if (Math.abs(this.u) > 12 && this.vzLisse > 1.2 && balistique > sol + 0.04) {
          this.enLair = true; this.vz = this.vzLisse; this.z = balistique;
        } else { this.vz = this.vzLisse; this.z = sol; }
      }
    }
    const decharge = 0;   // atmosphérique : pas de soupape de décharge
    this.gazAvant = gaz;
    this.surf = surf;
    this.vitesse = this.u;
    // poussière derrière les roues avant (hors enrobé)
    const P = SURFACES[surf].poussiere;
    const vit = Math.hypot(this.u, this.s);
    if (P && !this.enLair && (vit > 4 || patinage > 0.1) && (!this.moto || Math.random() < 0.5)) {
      const n = Math.min(4, Math.ceil(vit / 8 + patinage * 3));
      for (let i = 0; i < n; i++) {
        const cote = Math.random() < 0.5 ? -0.7 : 0.7, sx = Math.sin(this.cap), sy = Math.cos(this.cap);
        const px = this.x - sx * 1.4 + Math.cos(this.cap) * cote, py = this.y - sy * 1.4 - Math.sin(this.cap) * cote;
        this.poussiere.emettre(px, this.z + 0.3, -py, -sx * vit * 0.15 + (Math.random() - 0.5), 0.6 + Math.random() * 0.8, sy * vit * 0.15 + (Math.random() - 0.5), P);
      }
    }
    this.poussiere.maj(dt);
    if (this.son) this.son.maj({
      actif: this.actif, rpm: this.rpm, gaz: this.passage > 0 ? 0 : gaz, boost: this.boost, coupure: this.coupure, turbo: false, mono: this.moto,
      decharge, choc: this.choc || 0, cri: surf === "goudron" ? cri : cri * 0.3, roulement: surf === "goudron" ? 0 : vit / 25,
    });
    this.choc = 0;
    this.poser(dt);
    this.dessinerHud();
  }

  // ---------------------------------------------------------------- moto de cross
  // Virage par l'inclinaison : le pilote demande un angle (Q/D), la moto s'y couche en ~0,2 s ; vitesse de lacet
  // d'équilibre g·tan(angle)/v, angle borné par l'adhérence (atan μ). Le patinage de la roue arrière (gaz sur sol
  // meuble) mange l'adhérence latérale : l'arrière décroche et la moto part en dérive, rattrapable.
  // Sol : la moto suit le relief ; sur une crête (le sol se dérobe plus vite que la chute libre) elle décolle avec
  // la vitesse verticale qu'elle avait sur la rampe. Espace maintenu comprime les suspensions, relâché : impulsion.
  // Réglée pour foncer : direction adoucie et qui se calme avec la vitesse, petites bosses avalées par les suspensions, crêtes et
  // Espace qui catapultent. En l'air la moto se remet d'elle-même dans la trajectoire (Q/D oriente, frein = l'avant plonge), toutes les
  // réceptions tiennent ; elle esquive les troncs. On ne tombe que contre un mur, à plus de 80 km/h.
  majMoto(dt, T) {
    const F = MOTO, m = F.masse, L = F.a + F.b;
    let gaz = T.has("KeyW") || T.has("KeyZ") || T.has("ArrowUp") ? 1 : T.gaz || 0;
    let frein = T.has("KeyS") || T.has("ArrowDown") ? 1 : T.frein || 0;
    const dir = (T.has("KeyD") || T.has("ArrowRight") ? 1 : 0) - (T.has("KeyA") || T.has("ArrowLeft") ? 1 : 0) || T.dir || 0;
    const pompe = T.has("Space");
    const surf = this.surface(), mu = F.mu[surf];
    this.chute = Math.max(0, (this.chute || 0) - dt);
    if (this.chute > 0) {          // à terre : la moto est couchée, on attend
      this.u *= Math.exp(-dt * 4); this.s *= Math.exp(-dt * 4); this.w = 0;
      this.x += (Math.sin(this.cap) * this.u + Math.cos(this.cap) * this.s) * dt;
      this.y += (Math.cos(this.cap) * this.u - Math.sin(this.cap) * this.s) * dt;
      const sol = this.monde.marche(this.x, this.y); if (!Number.isNaN(sol)) this.z = sol;
      this.rpm += (F.ralenti - this.rpm) * (1 - Math.exp(-dt * 3));
      if (this.chute <= dt) { this.roulis = 0; this.tangage = 0; this.u = 0; this.s = 0; this.rapport = 2; }
      gaz = 0; frein = 0;
      this.finMoto(dt, surf, 0, 0, 0);
      return;
    }
    ({ gaz, frein } = this.boiteAuto(dt, gaz, frein));         // toujours automatique à moto : on regarde le paysage
    const sx = Math.sin(this.cap), sy = Math.cos(this.cap);
    const N = 4, h = dt / N;
    let cri = 0, patinage = 0;
    this.demande = (this.demande || 0) + THREE.MathUtils.clamp(dir - (this.demande || 0), -dt * 4.5, dt * 4.5);      // le guidon ne claque pas
    const doux = this.demande;
    for (let k = 0; k < N; k++) {
      // ---- moteur et boîte (comme la voiture)
      const ratio = F.rapports[this.rapport] * F.pont;
      const rpmRoue = Math.abs(this.u) / F.roue * Math.abs(ratio) * 60 / (2 * Math.PI);
      this.passage = Math.max(0, this.passage - h);
      const coupure = this.rpm > F.rupteur;
      const g = this.passage > 0 || coupure ? 0 : gaz;
      this.boost = g; this.coupure = coupure;
      let Fx = 0;
      if (ratio === 0) {
        this.rpm += (F.ralenti + g * (F.maxi - F.ralenti) - this.rpm) * (1 - Math.exp(-h * 3.5));
      } else {
        const glisse = rpmRoue < F.rupteur * (g ? 0.42 : 0.16);
        const rpmEmb = glisse ? Math.max(rpmRoue, F.ralenti + g * F.rupteur * 0.53) : rpmRoue;
        this.rpm += (rpmEmb - this.rpm) * (1 - Math.exp(-h * 12));
        if (g > 0) Fx = couple(this.rpm, F.courbe) * F.puissance * g * ratio * F.rendement / F.roue;
        else if (!glisse) Fx = -Math.sign(this.u) * (4 + this.rpm * 0.0008) * Math.abs(ratio) * F.rendement / F.roue;
      }
      this.rpm = THREE.MathUtils.clamp(this.rpm, F.ralenti * 0.9, F.maxi);
      if (!this.enLair) {
        // ---- charges : transfert vers l'arrière à l'accélération (au plus 35 %)
        const tr = THREE.MathUtils.clamp(m * (this.ax || 0) * F.hcg / L, -0.35 * m * G, 0.35 * m * G);
        const Nr = Math.max(m * G * F.a / L + tr, 100), Nf = Math.max(m * G * F.b / L - tr, 100);
        // ---- traction arrière bornée par l'adhérence : l'excédent = patinage
        const limR = mu * Nr * 1.1;
        if (Math.abs(Fx) > limR) { patinage = Math.max(patinage, (Math.abs(Fx) - limR) / limR); Fx = Math.sign(Fx) * limR; }
        // ---- freins : avant (70 %) + arrière, bornés par l'adhérence de chaque roue
        let Fb = 0;
        if (frein) Fb = -Math.sign(this.u) * (Math.min(0.7 * 1.25 * m * G, mu * Nf) + Math.min(0.3 * 1.25 * m * G, mu * Nr));
        if (Math.abs(this.u) < 0.4 && frein && !g) { Fb = 0; Fx = 0; this.u *= 0.8; }
        // ---- pente et traînée
        const zAv = this.monde.marche(this.x + sx * 2, this.y + sy * 2), zAr = this.monde.marche(this.x - sx * 2, this.y - sy * 2);
        const pente = Number.isNaN(zAv) || Number.isNaN(zAr) ? 0 : THREE.MathUtils.clamp((zAv - zAr) / 4, -1, 1) * 0.75;
        const trainee = F.trainee * this.u * Math.abs(this.u) + F.roulement * this.u * (surf === "goudron" ? 1 : 1.6);
        this.ax = (Fx + Fb - trainee) / m - G * pente;
        this.u += this.ax * h;
        // ---- inclinaison demandée, bornée par l'adhérence restante (cercle d'adhérence)
        const v = Math.abs(this.u);
        const resteLat = Math.sqrt(Math.max(0.05, 1 - Math.min(1, (Math.abs(Fx) + Math.abs(Fb)) / (mu * m * G * 1.1)) ** 2));
        const leanMax = 0.68 * THREE.MathUtils.smoothstep(v, 1.5, 7);
        const cible = doux * leanMax;
        this.incl = (this.incl || 0) + (cible - (this.incl || 0)) * (1 - Math.exp(-h * 5));
        // vitesse de lacet : basse vitesse = géométrie (guidon), sinon équilibre g·tan(angle)/v
        const wGeo = this.u * Math.tan(doux * 0.38) / L;
        const wEq = v > 0.5 ? Math.sign(this.u) * G * Math.tan(this.incl) / v : 0;
        const f = THREE.MathUtils.smoothstep(v, 2, 6);
        let wC = wGeo * (1 - f) + wEq * f;
        // dérive : l'accélération latérale demandée dépasse ce que les pneus donnent encore
        const aDem = Math.abs(this.u * wC), aDispo = mu * G * resteLat;
        if (aDem > aDispo && v > 4) {
          const exces = (aDem - aDispo) / aDem;
          this.s -= Math.sign(wC * this.u) * exces * aDem * h * 0.45;     // l'arrière glisse vers l'extérieur
          wC *= 1 + exces * 0.15;                                       // la moto pivote (glisse contrôlée)
          cri = Math.max(cri, exces * 2);
        }
        this.w = wC;
        this.s *= Math.exp(-h * (2.5 + 6 * resteLat * mu));            // l'adhérence ramène la moto dans l'axe
        this.ay = this.u * this.w;
      } else {
        // ---- en l'air : chute libre, contrôle d'assiette
        this.ax = -F.trainee * this.u * Math.abs(this.u) / m;
        this.u += this.ax * h;
        this.vz -= F.gAir * h;
        // le pilote accompagne la trajectoire ; frein : l'avant plonge
        const traj = Math.atan2(this.vz, Math.max(Math.abs(this.u), 1));
        this.q = (this.q || 0) + ((frein ? -2.5 : 0) - (this.tangage - traj * 0.8 - 0.06) * 6) * h;
        this.q *= Math.exp(-h * 4);
        this.tangage += this.q * h;
        this.pRoulis = (this.pRoulis || 0) + (doux * 3 - this.roulis * 7) * h;       // on se couche pour le style, la moto se redresse seule
        this.pRoulis *= Math.exp(-h * 3.5);
        this.roulis += this.pRoulis * h;
        this.incl = this.roulis; this.w += (doux * 0.5 - this.w) * (1 - Math.exp(-h * 3));
        this.sommet = Math.max(this.sommet || 0, this.z);
        this.ay = 0;
      }
      // ---- déplacement, obstacles
      const cs = Math.sin(this.cap), cc = Math.cos(this.cap);
      const nx = this.x + (cs * this.u + cc * this.s) * h, ny = this.y + (cc * this.u - cs * this.s) * h;
      this.percuter(nx, ny);
      const sol = this.monde.marche(nx, ny);
      const mur = Number.isNaN(sol) || this.heurte(nx, ny), haut = this.enLair && this.z > sol + 5;
      if (!mur && !haut && this.arbre(nx, ny) && !this.arbre(this.x, this.y)) {      // un tronc : on passe à côté
        let passe = false;
        for (const e of [0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4]) {
          const ex = nx + cc * e, ey = ny - cs * e;
          if (this.arbre(ex, ey) || this.heurte(ex, ey) || Number.isNaN(this.monde.marche(ex, ey))) continue;
          this.x = ex; this.y = ey; this.u *= 1 - 0.03 * Math.abs(e); this.incl = (this.incl || 0) + Math.sign(e) * 0.12; passe = true; break;
        }
        if (passe) { if (!this.enLair) this.z = this.monde.marche(this.x, this.y); continue; }
      }
      if (mur || !haut && this.arbre(nx, ny) && !this.arbre(this.x, this.y)) {
        const v0 = Math.hypot(this.u, this.s);
        this.choc = Math.max(this.choc || 0, Math.min(v0 / 12, 1));
        if (v0 > 22) { this.tomber("Chute contre un obstacle !"); return this.finMoto(dt, surf, 0, 0, 0); }
        this.u *= -0.15; this.s *= -0.15;
        continue;
      }
      this.cap += this.w * h;
      if (this.heurte(nx, ny)) this.cap -= this.w * h;      // pas de rotation dans un mur
      this.x = nx; this.y = ny;
      // ---- vertical
      if (this.enLair) {
        this.z += this.vz * h;
        if (this.z <= sol) {
          // réception : assiette comparée à la pente sous les roues
          const zf = this.monde.marche(this.x + cs * 0.75, this.y + cc * 0.75), zr = this.monde.marche(this.x - cs * 0.75, this.y - cc * 0.75);
          const pSol = Number.isNaN(zf) || Number.isNaN(zr) ? 0 : Math.atan2(zf - zr, 1.5);
          const ecart = Math.abs(this.tangage - pSol), choc = -this.vz;
          this.z = sol; this.enLair = false; this.q = 0; this.pRoulis = 0;
          this.reception = Math.min(5, Math.max(choc - 2, 0));
          if (this.saut) {
            const long = Math.hypot(this.x - this.saut.x, this.y - this.saut.y), fleche = (this.sommet || this.z) - this.saut.z;
            if (long > 30 && this.surTransformation) this.surTransformation(`chute:${long > 90 ? "Saut géant" : "Joli saut"} : ${Math.round(long)} m de long, ${Math.max(1, Math.round(fleche))} m de haut`);
          }
          this.choc = Math.max(this.choc || 0, Math.min(choc / 10, 1));
          // réception imparfaite : on perd de la vitesse ; vitesse verticale reportée le long de la pente
          this.u = this.u * Math.cos(Math.min(ecart, 0.35)) + Math.max(0, Math.sin(-pSol)) * choc * 0.5;
          this.vz = 0; this.vzSol = 0;
        }
      } else {
        const vzSol = (sol - this.z) / h;
        // compression des suspensions (Espace) : relâchée, elle donne une impulsion
        if (pompe) this.precharge = Math.min(1, (this.precharge || 0) + h * 2.5);
        let impulsion = 0;
        if (!pompe && this.precharge > 0.15) { impulsion = 1.5 + this.precharge * (3.5 + Math.min(6, Math.abs(this.u) * 0.22)); }
        if (!pompe) this.precharge = 0;
        // décollage : le sol se dérobe (crête) alors qu'on montait, ou impulsion
        const vzAvant = this.vzSol || 0;
        const crete = (Math.abs(this.u) > 6 && vzAvant > 1.2 && vzSol < vzAvant - Math.max(1.8, Math.abs(this.u) * 0.12))
          || (Math.abs(this.u) > 4 && vzSol < -7 - Math.abs(this.u) * 0.12);                    // talus, bord de fossé : le sol disparaît
        if (crete || impulsion) {
          this.enLair = true;
          this.vz = Math.max(vzAvant, 0) * (crete ? 1.5 : 1) + (crete ? 0.8 + this.precharge * 4 : 0) + impulsion; this.precharge = 0; this.sommet = this.z;
          this.z = Math.max(sol, this.z) + this.vz * h;
          // assiette au décollage : celle de la rampe ; rotation selon la cassure de pente
          this.q = THREE.MathUtils.clamp((vzSol - vzAvant) / Math.max(Math.abs(this.u), 1) * 2, -1.2, 0.4) + (impulsion ? 0.3 : 0);
          this.pRoulis = 0;
          this.saut = { x: this.x, y: this.y, z: this.z };
        } else {
          this.z = sol;
          this.vzSol = vzAvant + (THREE.MathUtils.clamp(vzSol, -15, 15) - vzAvant) * (1 - Math.exp(-h / 0.05));
        }
      }
    }
    this.finMoto(dt, surf, gaz, cri, patinage);
  }

  tomber(msg) {
    this.chute = 1.3; this.enLair = false; this.vz = 0; this.q = 0; this.pRoulis = 0; this.precharge = 0;
    this.u *= 0.35; this.s *= 0.35;
    this.choc = 1;
    if (this.surTransformation) this.surTransformation("chute:" + msg);
  }

  finMoto(dt, surf, gaz, cri, patinage) {
    this.gazAvant = gaz;
    this.surf = surf;
    this.vitesse = this.u;
    const P = SURFACES[surf].poussiere, vit = Math.hypot(this.u, this.s);
    if (P && !this.enLair && (vit > 5 || patinage > 0.1)) {
      const n = Math.min(3, Math.ceil(vit / 10 + patinage * 3));
      for (let i = 0; i < n; i++) {
        const sx = Math.sin(this.cap), sy = Math.cos(this.cap);
        this.poussiere.emettre(this.x - sx * 0.9, this.z + 0.25, -(this.y - sy * 0.9),
          -sx * (2 + patinage * 6) + (Math.random() - 0.5), 0.8 + Math.random() * (1 + patinage), sy * (2 + patinage * 6) + (Math.random() - 0.5), P);
      }
    }
    this.poussiere.maj(dt);
    if (this.son) this.son.maj({
      actif: this.actif, rpm: this.rpm, gaz: this.passage > 0 ? 0 : gaz, boost: this.boost, coupure: this.coupure, turbo: false, mono: true,
      decharge: 0, choc: this.choc || 0, cri: cri * 0.4, roulement: surf === "goudron" ? 0 : vit / 25,
    });
    this.choc = 0;
    this.poserMoto(dt);
    this.dessinerHud();
  }

  // ---------------------------------------------------------------- bateau : physique simplifiée de coque planante
  // poussée de l'hélice (puissance du moteur), traînée de carène avec la « bosse » avant déjaugeage (~25 km/h),
  // barre au moteur hors-bord, glisse latérale en virage, coque qui s'incline à l'intérieur du virage.
  majBateau(dt, T) {
    const gaz = T.has("KeyW") || T.has("KeyZ") || T.has("ArrowUp") ? 1 : T.gaz || 0;
    const frein = T.has("KeyS") || T.has("ArrowDown") ? 1 : T.frein || 0;
    const dir = (T.has("KeyD") || T.has("ArrowRight") ? 1 : 0) - (T.has("KeyA") || T.has("ArrowLeft") ? 1 : 0) || T.dir || 0;
    const m = 900, N = 4, h = dt / N;
    this.braquage += THREE.MathUtils.clamp(dir * 0.5 - this.braquage, -dt * 3, dt * 3);
    if (!dir) this.braquage *= Math.exp(-dt * 4);
    let gerbe = 0;
    for (let i = 0; i < N; i++) {
      const u = this.u, au = Math.abs(u);
      const bosse = Math.exp(-(((au - 7) / 3.2) ** 2));                 // traînée de vague avant déjaugeage
      let Fx = gaz ? Math.min(7000, 95000 / Math.max(au, 1)) : 0;
      if (frein) Fx -= u > 0.5 ? 4500 : Math.min(3000, 30000 / Math.max(au, 1));    // marche arrière de l'hélice
      Fx -= 40 * u + 2.9 * u * au + 1900 * bosse * Math.sign(u) + 60 * u * (gaz || frein ? 0 : 1);
      this.u += (Fx / m + this.w * this.s) * h;
      // barre : vitesse de lacet visée, plus la poussée orientée à basse vitesse
      const wCible = (u * Math.sin(this.braquage)) / 7 + (gaz ? this.braquage * 0.6 : 0) * Math.sign(u || 1);
      this.w += (THREE.MathUtils.clamp(wCible, -1.0, 1.0) - this.w) * (1 - Math.exp(-h / 0.35));
      // glisse latérale amortie par la coque en V
      this.s += -this.w * u * h;
      this.s *= Math.exp(-h / 0.55);
      gerbe = Math.max(gerbe, Math.abs(this.s) / 6);
      const cap0 = this.cap;
      this.cap += this.w * h;
      const sx = Math.sin(this.cap), sy = Math.cos(this.cap), rx = Math.cos(this.cap), ry = -Math.sin(this.cap);
      const nx = this.x + (sx * this.u + rx * this.s) * h, ny = this.y + (sy * this.u + ry * this.s) * h;
      const sol = this.monde.marche(nx, ny);
      if (Number.isNaN(sol) || this.heurte(nx, ny) || (this.arbre(nx, ny) && !this.arbre(this.x, this.y))) {
        this.choc = Math.max(this.choc || 0, Math.min(Math.hypot(this.u, this.s) / 12, 1));
        this.u *= -0.2; this.s *= -0.2; this.w *= 0.3; this.cap = cap0;
        continue;
      }
      this.x = nx; this.y = ny;
    }
    // hauteur : niveau de l'eau, coque qui se soulève en déjaugeant, vaguelettes
    const au = Math.abs(this.u), plane = THREE.MathUtils.smoothstep(au, 6, 14);
    let niv = this.monde.niveauEau ? this.monde.niveauEau(this.x, this.y) : NaN;
    if (Number.isNaN(niv)) niv = this.monde.marche(this.x, this.y);
    if (Number.isNaN(niv)) niv = this.z;
    const houle = 0.05 * Math.sin(this.temps * 2.3) + 0.03 * Math.sin(this.temps * 3.7 + 1) + (au > 10 ? 0.04 * Math.sin(this.temps * au * 0.9) : 0);
    this.z = niv - 0.15 + 0.2 * plane + houle;
    // assiette : proue levée à la bosse et à l'accélération, gîte à l'intérieur du virage
    const bosse = Math.exp(-(((au - 7) / 3.2) ** 2));
    const tCible = 0.13 * bosse + 0.04 * gaz * Math.min(au / 8, 1) - 0.05 * frein * Math.min(au / 5, 1) + 0.02 * Math.sin(this.temps * 1.9);
    const rCible = THREE.MathUtils.clamp(-this.w * this.u * 0.02, -0.28, 0.28) + 0.03 * Math.sin(this.temps * 1.4);
    const k = 1 - Math.exp(-dt * 4);
    this.tangage += (tCible - this.tangage) * k; this.roulis += (rCible - this.roulis) * k;
    // moteur : régime d'après la vitesse et les gaz (hélice qui « décroche » à l'arrêt)
    const rpmCible = 1100 + (gaz || frein ? 1700 : 0) + Math.min(au / 27, 1) * 4600;
    this.rpm += (rpmCible - this.rpm) * (1 - Math.exp(-dt * 3));
    this.boost += ((gaz ? 0.4 + 0.6 * Math.min(au / 20, 1) : 0) - this.boost) * (1 - Math.exp(-dt * 3));
    const decharge = this.gazAvant && !gaz && this.boost > 0.5 ? this.boost : 0;
    this.gazAvant = gaz; this.coupure = false; this.passage = 0;
    this.surf = "eau"; this.vitesse = this.u; this.ax = 0; this.ay = this.u * this.w;
    // sillage, gerbe de proue et « queue de coq » derrière l'hélice
    const sx = Math.sin(this.cap), sy = Math.cos(this.cap), rx = Math.cos(this.cap), ry = -Math.sin(this.cap);
    const eclat = [0.93, 0.96, 1];
    if (au > 1.5) {
      const n = Math.min(6, Math.ceil(au / 5 + gerbe * 4));
      for (let i = 0; i < n; i++) {
        const cote = Math.random() < 0.5 ? -1 : 1;
        // sillage arrière
        const px = this.x - sx * 2.6 + rx * cote * 0.3, py = this.y - sy * 2.6 + ry * cote * 0.3;
        this.poussiere.emettre(px, niv + 0.1, -py, -sx * au * 0.25 + (Math.random() - 0.5), 0.8 + au * 0.08 * Math.random() * (gaz ? 2 : 1), sy * au * 0.25 + (Math.random() - 0.5), eclat);
        // moustaches de proue (avant déjaugeage) et gerbe de virage
        if (bosse > 0.3 || gerbe > 0.3 || Math.random() < 0.3) {
          const bx = this.x + sx * (plane ? 0.2 : -1.3) + rx * cote * 0.9, by = this.y + sy * (plane ? 0.2 : -1.3) + ry * cote * 0.9;
          this.poussiere.emettre(bx, niv + 0.15, -by, rx * cote * (1.5 + gerbe * 4), 0.8 + Math.random() * 1.5, -ry * cote * (1.5 + gerbe * 4), eclat);
        }
      }
    }
    this.poussiere.maj(dt);
    if (this.son) this.son.maj({
      actif: this.actif, rpm: this.rpm, gaz, boost: this.boost, coupure: false, turbo: true,
      decharge, choc: this.choc || 0, cri: 0, roulement: au / 30 + gerbe * 0.5,
    });
    this.choc = 0;
    this.poserBateau(dt);
    this.dessinerHud();
  }

  poserBateau(dt) {
    this.zAff = this.zAff === undefined || Math.abs(this.zAff - this.z) > 3 ? this.z : this.zAff + (this.z - this.zAff) * (1 - Math.exp(-dt / 0.15));
    this.objetBateau.position.set(this.x, this.zAff, -this.y);
    this.objetBateau.rotation.set(this.tangage, -this.cap, -this.roulis, "YXZ");
    this.moteurHB.rotation.y = -this.braquage * 0.8;
    this.helice.rotation.y += this.rpm * dt * 0.1;
    // apparition : petite mise à l'échelle avec rebond
    this.morph = Math.min(1, this.morph + dt / 0.35);
    const e = 1 + 2.2 * (this.morph - 1) ** 3 + 1.2 * (this.morph - 1) ** 2;
    this.objetBateau.scale.setScalar(Math.max(0.05, e));
  }

  // tronc touché par la caisse (rectangle 3,8 x 1,7 m) en (x, y) : position latérale t du tronc, ou null
  arbre(x, y) {
    if (!this.monde.arbresPres) return null;
    const sx = Math.sin(this.cap), sy = Math.cos(this.cap);
    for (const [ax, ay, r] of this.monde.arbresPres(x, y)) {
      const dx = ax - x, dy = ay - y;
      if (dx * dx + dy * dy > 9) continue;
      const l = dx * sx + dy * sy, t = dx * sy - dy * sx;
      if (Math.abs(l) < this.F.demiL + r && Math.abs(t) < this.F.demiW + r) return { l, t };
    }
    return null;
  }

  // décor cassable (panneaux, barrières, arbustes) : il cède si l'élan suffit, et la voiture perd de la vitesse
  percuter(x, y) {
    const v = Math.hypot(this.u, this.s);
    if (v < 1.2 || !this.monde.percuter) return;
    const k = this.monde.percuter(x, y, this.cap, this.F.demiL, this.F.demiW, v, this.F.masse, true) / v;
    if (k < 1) { this.u *= k; this.s *= k; this.choc = Math.max(this.choc || 0, 0.25 + (1 - k)); }
  }

  // le long d'un mur : le déplacement est dévié au plus près de sa direction et la caisse s'aligne peu à peu ; null si rien ne passe
  glisser(dx, dy, cap0, h) {
    const q = Math.hypot(dx, dy); if (q < 1e-7) return null;
    const a0 = Math.atan2(dx, dy), v = Math.hypot(this.u, this.s), sens = this.u < 0 ? -1 : 1;
    for (const e of [0.06, 0.15, 0.3, 0.5, 0.75]) for (const c of [1, -1]) for (const tour of [Math.min(0.02, q * 0.35), 0]) {
      const a = a0 + c * e, r = q * Math.cos(e), x = this.x + Math.sin(a) * r, y = this.y + Math.cos(a) * r;
      this.cap = cap0 + c * tour;
      if (this.heurte(x, y) || Number.isNaN(this.monde.marche(x, y))) continue;
      const t = this.temps;
      if (t - (this.tMur ?? -9) > 0.35) { this.choc = Math.max(this.choc || 0, Math.min(v * Math.sin(e) / 10, 1)); this.u *= 1 - 0.5 * Math.sin(e); }
      this.tMur = t; this.u *= Math.exp(-h * (0.5 + 2.5 * e)); this.s *= Math.exp(-h * 6); this.w *= Math.exp(-h * 8);
      return [x, y];
    }
    this.cap = cap0; return null;
  }

  // caisse déjà dans un mur (changement d'engin, décor chargé après coup, téléportation) : sortie au plus près.
  // Coincée malgré tout (avant et arrière essayés pendant 3 s sans bouger) : remise sur la route la plus proche.
  sortirDuMur(dt, avant, arriere) {
    if (this.heurte(this.x, this.y)) {
      const x0 = this.x, y0 = this.y, c0 = this.cap; let ok = false;
      for (let r = 0.15; r < 7 && !ok; r += r < 1.5 ? 0.15 : 0.4) for (let k = 0; k < 16 && !ok; k++) {
        const a = c0 + k * Math.PI / 8, x = x0 + Math.sin(a) * r, y = y0 + Math.cos(a) * r;
        for (const t of [0, 0.25, -0.25]) { this.cap = c0 + t; if (!this.heurte(x, y) && !Number.isNaN(this.monde.marche(x, y)) && !this.arbre(x, y)) { this.x = x; this.y = y; ok = true; break; } }
      }
      if (ok) { this.u *= 0.3; this.s = this.w = 0; if (!this.enLair) this.z = this.monde.marche(this.x, this.y); }
      else { this.cap = c0; if (!this.remettreSurRoute()) return; }
    }
    const B = this.blocage ||= { x: this.x, y: this.y, av: 0, ar: 0 };
    if (Math.hypot(this.x - B.x, this.y - B.y) > 1.5) { this.blocage = null; return; }
    if (avant) B.av += dt; if (arriere) B.ar += dt;
    if (B.av > 0.7 && B.ar > 0.7 && B.av + B.ar > 3) { this.blocage = null; this.remettreSurRoute(); }
  }
  remettreSurRoute() {
    const R = this.monde.routePres && this.monde.routePres(this.x, this.y, 150); if (!R) return false;
    this.monde.aAltitude(R[3] + 1, () => this.placer(R[0], R[1], Math.cos(R[2] - this.cap) < 0 ? R[2] + Math.PI : R[2]));
    this.blocage = null; this.monde.info && this.monde.info("Véhicule coincé : remis sur la route"); return true;
  }

  heurte(x, y) {
    const sx = Math.sin(this.cap), sy = Math.cos(this.cap), rx = Math.cos(this.cap), ry = -Math.sin(this.cap);
    for (const [l, t] of this.F.coins) {
      const px = x + sx * l + rx * t, py = y + sy * l + ry * t;
      if (this.monde.dedansBatiment(px, py, this.z + 0.5) || this.monde.horsPiste && this.monde.horsPiste(px, py)) return true;      // en course, les barrières
    }
    return false;
  }

  poserMoto(dt) {
    const sx = Math.sin(this.cap), sy = Math.cos(this.cap);
    const z = (l) => { const v = this.monde.marche(this.x + sx * l, this.y + sy * l); return Number.isNaN(v) ? this.z : v; };
    const tSol = Math.atan2(z(1.6) - z(-1.6), 3.2), k = 1 - Math.exp(-dt * 8);
    if (this.chute > 0) {
      // couchée sur le flanc
      this.roulis += (1.35 - this.roulis) * (1 - Math.exp(-dt * 6));
      this.tangage += (tSol - this.tangage) * k;
    } else if (!this.enLair) {
      // au sol : assiette de la pente (+ cabrage à l'accélération), inclinaison = angle demandé
      this.tangage += (tSol + THREE.MathUtils.clamp(this.ax * 0.012, -0.10, 0.12) - this.tangage) * k;
      // roulis positif = haut de la moto vers la droite (rotation.z = -roulis) : on se couche DANS le virage
      this.roulis += ((this.incl || 0) - this.roulis) * (1 - Math.exp(-dt * 14));
    }
    this.zAff = this.zAff === undefined || Math.abs(this.zAff - this.z) > 2 ? this.z : this.zAff + (this.z - this.zAff) * (1 - Math.exp(-dt / (this.enLair ? 0.03 : 0.06)));
    this.objetMoto.position.set(this.x, this.zAff, -this.y);
    this.morph = Math.min(1, this.morph + dt / 0.35);
    this.objetMoto.scale.setScalar(Math.max(0.05, 1 + 2.2 * (this.morph - 1) ** 3 + 1.2 * (this.morph - 1) ** 2));
    this.objetMoto.rotation.set(this.tangage, -this.cap, -this.roulis, "YXZ");
    // suspensions : écrasées à la réception et pendant la précharge (Espace), détendues en l'air
    const ecrase = (this.reception ? 0.06 * Math.min(this.reception, 4) : 0) + 0.12 * (this.precharge || 0) - (this.enLair ? 0.06 : 0);
    this.chassisMoto.position.y += (-ecrase - this.chassisMoto.position.y) * (1 - Math.exp(-dt * 18));
    this.reception = Math.max(0, (this.reception || 0) - dt * 10);
    this.tour += (this.u / MOTO.roue) * dt;
    this.guidon.rotation.y = -this.braquage * 0.6;
    this.rouAv.rotation.x = -this.tour; this.rouAr.rotation.x = -this.tour;
  }

  poser(dt) {
    if (this.moto) return this.poserMoto(dt);
    // assiette : pente du sol sous les roues + roulis/tangage dus aux accélérations
    const sx = Math.sin(this.cap), sy = Math.cos(this.cap), rx = Math.cos(this.cap), ry = -Math.sin(this.cap);
    const z = (l, t) => { const v = this.monde.marche(this.x + sx * l + rx * t, this.y + sy * l + ry * t); return Number.isNaN(v) ? this.z : v; };
    const tSol = Math.atan2(z(1.2, 0) - z(-1.2, 0), 2.4), rSol = Math.atan2(z(0, 0.7) - z(0, -0.7), 1.4);
    const k = 1 - Math.exp(-dt * 12);
    this.tangage += ((this.enLair ? this.tangage : tSol) - this.tangage) * k;
    this.roulis += ((this.enLair ? this.roulis : rSol) - this.roulis) * k;
    const rC = THREE.MathUtils.clamp(this.ay * 0.005, -0.03, 0.03), tC = THREE.MathUtils.clamp(-this.ax * 0.004, -0.025, 0.025);   // suspensions fermes
    // hauteur affichée légèrement lissée (bord de chaussée, facettes du terrain)
    this.zAff = this.zAff === undefined || Math.abs(this.zAff - this.z) > 2 ? this.z : this.zAff + (this.z - this.zAff) * (1 - Math.exp(-dt / 0.04));
    this.objet.position.set(this.x, this.zAff, -this.y);
    this.morph = Math.min(1, this.morph + dt / 0.35);
    this.objet.scale.setScalar(Math.max(0.05, 1 + 2.2 * (this.morph - 1) ** 3 + 1.2 * (this.morph - 1) ** 2));
    this.objet.rotation.set(this.tangage, -this.cap, -this.roulis, "YXZ");
    this.caisse.rotation.set(tC, 0, rC);
    this.caisse.position.y = this.reception ? -0.05 * Math.min(this.reception, 4) : 0;
    this.reception = Math.max(0, (this.reception || 0) - dt * 10);
    this.tour += (this.u / FICHE.roue) * dt;
    for (const r of this.roues) {
      r.pivot.rotation.y = r.avant ? -this.braquage : 0;
      r.tourne.rotation.x = -this.tour;
    }
  }

  // caméra : poursuite (souple, suit la dérive), capot ou intérieur
  camera(cam, dt, regard = 0, tangage = 0) {
    const sx = Math.sin(this.cap), sy = Math.cos(this.cap);
    if (this.vue === 0) {
      const dirMvt = Math.hypot(this.u, this.s) > 3 ? this.cap + Math.atan2(this.s, Math.abs(this.u)) * 0.5 : this.cap;
      const c = dirMvt + regard;
      const recul = this.bateau ? 7.5 : this.moto ? 4.6 : 6.2;
      const p = new THREE.Vector3(this.x - Math.sin(c) * recul, this.z + (this.bateau ? 2.8 : this.moto ? 2.2 : 2.3) - tangage * 3, -(this.y - Math.cos(c) * recul));
      const sol = this.monde.marche(p.x, -p.z);
      if (!Number.isNaN(sol)) p.y = Math.max(p.y, sol + 0.8);
      const cible = new THREE.Vector3(this.x + sx * 2, this.z + 1.0, -(this.y + sy * 2));
      const k = this.camInit ? 1 - Math.exp(-dt * 11) : 1;
      this.camPos.lerp(p, k); this.camCible.lerp(cible, k); this.camInit = true;
      cam.position.copy(this.camPos);
      cam.lookAt(this.camCible);
    } else {
      // repère de la caisse
      const ref = this.bateau ? this.coque : this.moto ? this.chassisMoto : this.caisse;
      (this.bateau ? this.objetBateau : this.moto ? this.objetMoto : this.objet).updateMatrixWorld(true);
      const local = this.moto ? (this.vue === 1 ? new THREE.Vector3(0, 1.35, -0.75) : new THREE.Vector3(0, 1.92, -0.28))
        : this.bateau ? (this.vue === 1 ? new THREE.Vector3(0, 1.45, -0.6) : new THREE.Vector3(-0.32, 1.45, 1.15))
        : this.vue === 1 ? new THREE.Vector3(0, 1.05, -1.3) : new THREE.Vector3(-0.38, 1.10, 0.28);
      cam.position.copy(local.applyMatrix4(ref.matrixWorld)); cam.position.x += ORIGINE.x; cam.position.z += ORIGINE.z;
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(tangage * 0.6, regard, 0, "YXZ"));
      cam.quaternion.copy(ref.getWorldQuaternion(new THREE.Quaternion())).multiply(q);
    }
  }

  // ---------------------------------------------------------------- compte-tours
  creerHud() {
    const c = document.createElement("canvas");
    c.width = 260; c.height = 260;
    c.style.cssText = "position:fixed;right:200px;bottom:10px;display:none;pointer-events:none;";
    document.body.appendChild(c);
    this.g = c.getContext("2d");
    return c;
  }
  dessinerHud() {
    const g = this.g, C = 130, R = 112;
    g.clearRect(0, 0, 260, 260);
    g.fillStyle = "rgba(12,16,20,0.78)"; g.beginPath(); g.arc(C, C, R + 12, 0, 6.3); g.fill();
    const F = this.F, plein = this.moto ? 12000 : 10000;
    const ang = (rpm) => Math.PI * 0.75 + (rpm / plein) * Math.PI * 1.5;
    g.lineWidth = 9; g.strokeStyle = "#c42020";
    g.beginPath(); g.arc(C, C, R - 6, ang(F.rupteur), ang(plein)); g.stroke();
    g.strokeStyle = "#ddd"; g.fillStyle = "#ddd"; g.font = "bold 15px system-ui"; g.textAlign = "center"; g.textBaseline = "middle";
    for (let r = 0; r <= plein; r += 500) {
      const a = ang(r), l = r % 1000 ? 8 : 16;
      g.lineWidth = r % 1000 ? 1.5 : 3;
      g.beginPath(); g.moveTo(C + Math.cos(a) * R, C + Math.sin(a) * R); g.lineTo(C + Math.cos(a) * (R - l), C + Math.sin(a) * (R - l)); g.stroke();
      if (!(r % 1000)) g.fillText(r / 1000, C + Math.cos(a) * (R - 30), C + Math.sin(a) * (R - 30));
    }
    g.font = "11px system-ui"; g.fillText("tr/min x1000", C, C + 44);
    // témoins de passage (7 000 → 8 800 tr/min), en bateau : pression du turbo du hors-bord
    if (this.bateau) {
      g.strokeStyle = "#333"; g.lineWidth = 6; g.beginPath(); g.arc(C, C, 52, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
      g.strokeStyle = "#f0a020"; g.beginPath(); g.arc(C, C, 52, Math.PI * 1.15, Math.PI * (1.15 + 0.7 * this.boost)); g.stroke();
      g.fillStyle = "#f0a020"; g.font = "10px system-ui"; g.fillText("TURBO", C, C - 64);
    } else {
      for (let k = 0; k < 7; k++) {
        const seuil = F.rupteur - 2000 + k * 300, allume = this.rpm >= seuil;
        g.fillStyle = allume ? (k < 3 ? "#30d050" : k < 5 ? "#f0c020" : "#ff3030") : "#2a2a2a";
        g.beginPath(); g.arc(C - 54 + k * 18, C - 62, 6, 0, 6.3); g.fill();
      }
    }
    // rapport et vitesse
    g.fillStyle = this.rpm > F.rupteur - 300 ? "#ff4040" : "#fff";
    g.font = "bold 46px system-ui"; g.fillText(this.bateau ? "≈" : NOMS[this.rapport], C, C + 4);
    g.fillStyle = this.bateau ? "#5fe0ff" : this.auto ? "#7fd0ff" : "#aaa"; g.font = "bold 12px system-ui";
    g.fillText(this.bateau ? "BATEAU" : (this.moto ? "MOTO · " : "") + (this.auto ? "AUTO" : "MANUELLE"), C, C + 30);
    g.fillStyle = "#fff"; g.font = "bold 22px system-ui";
    g.fillText(`${Math.round(Math.abs(this.u) * 3.6)} km/h`, C, C + 78);
    // aiguille
    const a = ang(this.rpm);
    g.strokeStyle = "#ff3b2f"; g.lineWidth = 4;
    g.beginPath(); g.moveTo(C - Math.cos(a) * 14, C - Math.sin(a) * 14); g.lineTo(C + Math.cos(a) * (R - 10), C + Math.sin(a) * (R - 10)); g.stroke();
    g.fillStyle = "#222"; g.beginPath(); g.arc(C, C, 7, 0, 6.3); g.fill();
    if (this.surf && this.surf !== "goudron") { g.fillStyle = "#cdb88a"; g.font = "11px system-ui"; g.fillText(this.surf, C, C + 100); }
  }
}
