// Véhicules de la vie locale : ils circulent seuls autour du joueur, qui peut en prendre le contrôle (vie.js).
// Terre : citadine, deudeuche, fourgonnette, camion, tracteur, van, vélo. Eau : barque, plate, canoë, gabare, pinasse,
// hors-bord, voilier. Air : ULM, montgolfière. Formes simples, sans marque ni logo ; conduite volontairement facile
// (la voiture de rallye, l'avion de chasse et l'hélicoptère gardent leur physique détaillée).
// Repère du jeu : x est, y nord, z altitude ; Three : (x, z, -y), avant des modèles vers -Z, cap 0 = nord.
import * as THREE from "../vendor/three.module.min.js";
import { matiere, mouiller } from "./rendu.js";
import { construireHelico } from "./aeronefs.js";
import { DETAILLES, habiller, rouler } from "./modeles3d.js";
import { FICHES_MONDE, MODELES_MONDE } from "./vehicules_monde.js";
import { VERSIONS, fichesCourse } from "./versions_course.js";
import { equiper } from "./kits.js";
import { FICHES_REGION, FORMES, ROUES, formeRoue } from "./vehicules_region.js";

// ------------------------------------------------------------------ modelage : une seule géométrie colorée par modèle
export class Forme {
  constructor() { this.p = []; this.n = []; this.c = []; }
  ajouter(g, couleur, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, lisse = false } = {}) {
    if (g.index) g = g.toNonIndexed();
    g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
    if (!lisse) g.computeVertexNormals();
    const k = new THREE.Color(couleur), P = g.attributes.position.array, N = g.attributes.normal.array;
    for (let i = 0; i < P.length; i += 3) { this.p.push(P[i], P[i + 1], P[i + 2]); this.n.push(N[i], N[i + 1], N[i + 2]); this.c.push(k.r, k.g, k.b); }
    return this;
  }
  boite(l, h, p, couleur, o) { return this.ajouter(new THREE.BoxGeometry(l, h, p), couleur, o); }
  tube(r0, r1, h, couleur, o, n = 10) { return this.ajouter(new THREE.CylinderGeometry(r0, r1, h, n), couleur, { lisse: n > 8, ...o }); }
  boule(r, couleur, o) { return this.ajouter(new THREE.SphereGeometry(r, 10, 8), couleur, { lisse: true, ...o }); }
  // profil de côté [[z, y], …] étiré sur la largeur l
  profil(pts, l, couleur, o = {}) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), { depth: l, bevelEnabled: false });
    g.rotateY(-Math.PI / 2); g.translate(l / 2, 0, 0);
    return this.ajouter(g, couleur, o);
  }
  // profil aux arêtes adoucies de b mètres
  doux(pts, l, couleur, b = 0.05, o = {}) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), { depth: Math.max(0.001, l - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 2 });
    g.rotateY(-Math.PI / 2); g.translate(l / 2 - b, 0, 0);
    return this.ajouter(g, couleur, o);
  }
  roues(liste, r, l = 0.2) {
    for (const [x, z] of liste) {
      this.tube(r, r, l, 0x17181a, { x, y: r, z, rz: Math.PI / 2 }, 14);
      this.tube(r * 0.55, r * 0.55, l + 0.02, 0xa8abad, { x, y: r, z, rz: Math.PI / 2 }, 10);
    }
    return this;
  }
  // coque pointue : plat-bord [[z, demi-largeur], …], fond rétréci
  // double : coque de catamaran, écartée de 1 m d'un côté (-1) ou de l'autre (1)
  coque(couples, haut, fond, couleur, interieur, double = 0) {
    const pos = [], T = (a, b, c) => pos.push(...a, ...b, ...c);
    for (let k = 0; k < couples.length - 1; k++) {
      const [z0, w0] = couples[k], [z1, w1] = couples[k + 1];
      for (const s of [-1, 1]) {
        const a = [s * w0, haut, z0], b = [s * w1, haut, z1], c = [s * w0 * 0.72, fond, z0 * 0.93], d = [s * w1 * 0.72, fond, z1 * 0.93];
        if (s > 0) { T(a, c, b); T(b, c, d); } else { T(a, b, c); T(b, d, c); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    this.ajouter(g, couleur, { x: double });
    const s = new THREE.Shape([...couples.map(([z, w]) => new THREE.Vector2(w * 0.86, -z)), ...[...couples].reverse().map(([z, w]) => new THREE.Vector2(-w * 0.86, -z))]);
    const f = new THREE.ShapeGeometry(s); f.rotateX(-Math.PI / 2);
    return this.ajouter(f, interieur, { x: double, y: fond + (haut - fond) * 0.35 });
  }
  geometrie() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    return g;
  }
}

const VITRE = 0x2b3a42, NOIR = 0x1c1d1f, BOIS = 0x7a5a38, PHARE = 0xf4f0d8, FEU = 0x9c1f1a;
const feux = (f, l, y, zAv, zAr) => { for (const s of [-1, 1]) f.boite(0.24, 0.14, 0.04, PHARE, { x: s * l, y, z: zAv }).boite(0.22, 0.14, 0.04, FEU, { x: s * l, y, z: zAr });
  // pare-chocs et plaques
  for (const z of [zAv, zAr]) f.boite(l * 2 + 0.3, 0.13, 0.1, NOIR, { y: y - 0.24, z }).boite(0.5, 0.11, 0.12, 0xf2f2ec, { y: y - 0.24, z: z + Math.sign(z) * 0.01 });
  return f;
};
const parebrise = (f, l, h, y, z, rx) => f.boite(l, h, 0.03, VITRE, { y, z, rx });

const MODELES = {
  citadine: (f, c) => feux(f.profil([[-1.9, 0.3], [-1.92, 0.68], [-1.0, 0.88], [1.8, 0.92], [1.85, 0.3]], 1.66, c)
    .profil([[-1.02, 0.86], [-0.35, 1.38], [1.35, 1.38], [1.78, 0.9]], 1.5, VITRE).profil([[-0.36, 1.37], [-0.3, 1.45], [1.3, 1.45], [1.38, 1.37]], 1.48, c)
    .roues([[-0.76, -1.22], [0.76, -1.22], [-0.76, 1.2], [0.76, 1.2]], 0.31), 0.62, 0.66, -1.92, 1.85),
  deudeuche: (f, c) => feux(f.profil([[-1.75, 0.42], [-1.6, 0.78], [-0.75, 0.98], [1.6, 0.98], [1.85, 0.62], [1.8, 0.42]], 1.18, c)
    .profil([[-0.78, 0.96], [-0.45, 1.5], [0.1, 1.6], [1.0, 1.52], [1.62, 0.98]], 1.2, VITRE).profil([[-0.46, 1.5], [0.1, 1.62], [1.02, 1.55], [1.1, 1.48], [0.1, 1.54]], 1.24, 0x4a4a46)
    .boite(0.24, 0.3, 0.9, c, { x: -0.68, y: 0.62, z: -1.1 }).boite(0.24, 0.3, 0.9, c, { x: 0.68, y: 0.62, z: -1.1 })
    .roues([[-0.66, -1.18], [0.66, -1.18], [-0.66, 1.2], [0.66, 1.2]], 0.32, 0.14), 0.45, 0.8, -1.72, 1.86),
  fourgonnette: (f, c) => feux(parebrise(f, 1.5, 0.74, 1.36, -1.045, 0.64).profil([[-2.0, 0.32], [-2.02, 0.75], [-1.3, 0.98], [-0.75, 1.72], [2.0, 1.78], [2.05, 0.32]], 1.72, c)
    .profil([[-1.24, 1.02], [-0.74, 1.64], [-0.1, 1.66], [-0.1, 1.02]], 1.74, VITRE).roues([[-0.78, -1.3], [0.78, -1.3], [-0.78, 1.3], [0.78, 1.3]], 0.33), 0.66, 0.72, -2.02, 2.05),
  van: (f, c) => feux(parebrise(f, 1.5, 0.62, 1.45, -2.04, 0.28).profil([[-2.1, 0.35], [-2.16, 1.02], [2.1, 1.02], [2.12, 0.35]], 1.74, c).profil([[-2.14, 1.02], [-1.9, 1.85], [2.05, 1.88], [2.1, 1.02]], 1.7, 0xeeeade)
    .profil([[-1.98, 1.15], [-1.85, 1.66], [1.75, 1.7], [1.8, 1.15]], 1.72, VITRE)
    .boite(0.5, 0.07, 2.3, 0xf2c14a, { x: -0.35, y: 1.98, z: 0.2 }).boite(0.5, 0.07, 2.1, 0x57b0b8, { x: 0.35, y: 1.98, z: 0.2 })
    .roues([[-0.78, -1.3], [0.78, -1.3], [-0.78, 1.35], [0.78, 1.35]], 0.33), 0.62, 0.8, -2.16, 2.12),
  police: (f, c) => MODELES.citadine(f, 0xeef0f2).boite(1.7, 0.09, 2.6, 0x1f3f8c, { y: 0.66, z: -0.1 }).boite(1.705, 0.05, 2.6, 0xb3261e, { y: 0.58, z: -0.1 }).boite(1.0, 0.08, 0.26, NOIR, { y: 1.49, z: 0.35 }),
  gendarmerie: (f, c) => MODELES.citadine(f, 0x1d3a6e).boite(1.7, 0.1, 2.6, 0xeef0f2, { y: 0.64, z: -0.1 }).boite(1.0, 0.08, 0.26, NOIR, { y: 1.49, z: 0.35 }),
  vsav: (f, c) => feux(parebrise(f, 1.7, 0.8, 1.6, -2.1, 0.5).profil([[-2.75, 0.4], [-2.78, 0.95], [-2.35, 1.22], [-1.85, 2.15], [-1.4, 2.6], [2.7, 2.6], [2.75, 0.4]], 2.0, 0xb8201a)
    .boite(2.02, 0.28, 4.0, 0xf2e14a, { y: 1.05, z: 0.6 }).boite(2.03, 0.5, 0.9, VITRE, { y: 1.75, z: -1.35 }).boite(1.3, 0.1, 0.3, NOIR, { y: 2.66, z: -1.2 })
    .roues([[-0.88, -1.75], [0.88, -1.75], [-0.88, 1.65], [0.88, 1.65]], 0.36, 0.26), 0.75, 0.82, -2.79, 2.76),
  // gendarmerie mobile et armée
  fourgon: (f, c) => feux(parebrise(f, 1.7, 0.8, 1.6, -2.3, 0.5).profil([[-2.85, 0.4], [-2.88, 0.95], [-2.45, 1.22], [-1.95, 2.1], [-1.5, 2.4], [2.8, 2.4], [2.85, 0.4]], 2.0, 0x1d3a6e)
    .boite(2.02, 0.16, 4.2, 0xeef0f2, { y: 1.0, z: 0.6 }).boite(2.03, 0.45, 3.2, VITRE, { y: 1.7, z: 0.6 }).boite(1.3, 0.1, 0.3, NOIR, { y: 2.46, z: -1.2 })
    .roues([[-0.88, -1.85], [0.88, -1.85], [-0.88, 1.75], [0.88, 1.75]], 0.38, 0.28), 0.75, 0.82, -2.89, 2.86),
  blinde: (f, c) => f.profil([[-3.0, 0.75], [-3.3, 1.25], [-2.6, 1.6], [-2.0, 2.2], [2.9, 2.2], [3.1, 0.75]], 2.4, c).boite(1.9, 0.28, 0.06, VITRE, { y: 1.86, z: -2.36, rx: 0.75 })
    .boite(2.44, 0.35, 5.4, 0x3f4532, { y: 0.95, z: 0 })
    .roues([[-1.08, -2.0], [1.08, -2.0], [-1.08, 0], [1.08, 0], [-1.08, 2.0], [1.08, 2.0]], 0.55, 0.36),
  char: (f, c) => { for (const s of [-1, 1]) { f.boite(0.6, 0.75, 6.6, 0x24251f, { x: s * 1.42, y: 0.5 }); for (let k = 0; k < 7; k++) f.tube(0.32, 0.32, 0.66, 0x4a5138, { x: s * 1.42, y: 0.4, z: -2.7 + k * 0.9, rz: Math.PI / 2 }, 12); }
    return f.profil([[-3.5, 0.8], [-2.6, 1.4], [3.3, 1.4], [3.4, 0.6], [-3.1, 0.5]], 2.3, c).boite(3.5, 0.12, 6.3, c, { y: 1.32, z: 0.1 }).boite(0.06, 0.42, 6.0, c, { x: -1.76, y: 1.08, z: 0.1 }).boite(0.06, 0.42, 6.0, c, { x: 1.76, y: 1.08, z: 0.1 })
      .boite(0.5, 0.1, 0.1, 0x2f3326, { x: -0.9, y: 1.42, z: -2.6 }).boite(0.22, 0.14, 0.1, 0xf0e2b0, { x: -1.2, y: 1.2, z: -3.05 }).boite(0.22, 0.14, 0.1, 0xf0e2b0, { x: 1.2, y: 1.2, z: -3.05 }).boite(1.9, 0.08, 1.3, 0x2f3326, { y: 1.42, z: 2.5 })
      .tube(0.2, 0.2, 1.4, 0x4a5138, { x: -1.0, y: 1.55, z: 3.35, rz: Math.PI / 2 }, 10).tube(0.2, 0.2, 1.4, 0x4a5138, { x: 1.0, y: 1.55, z: 3.35, rz: Math.PI / 2 }, 10); },
  drone: (f, c) => { f.boite(0.34, 0.12, 0.5, c, { y: 0.2 }).boule(0.09, 0x1a1c1f, { y: 0.1, z: -0.2 }).boite(0.06, 0.03, 0.03, 0xff4030, { y: 0.27, z: 0.22 }); for (const x of [-1, 1]) for (const z of [-1, 1]) f.boite(0.5, 0.03, 0.05, 0x2a2d31, { x: x * 0.3, y: 0.22, z: z * 0.3, ry: -x * z * Math.PI / 4 * -1 }).tube(0.2, 0.2, 0.015, 0x6b7078, { x: x * 0.46, y: 0.28, z: z * 0.46 }, 12); return f; },
  camion: (f, c) => feux(parebrise(f, 1.95, 0.72, 1.86, -3.35, 0.26).profil([[-3.4, 0.5], [-3.45, 1.4], [-3.2, 2.35], [-1.9, 2.4], [-1.9, 0.5]], 2.2, c).profil([[-3.44, 1.45], [-3.22, 2.2], [-2.5, 2.2], [-2.5, 1.45]], 2.22, VITRE)
    .boite(2.3, 2.3, 5.1, 0xe8e6df, { y: 2.0, z: 0.85 }).boite(2.1, 0.3, 6.4, NOIR, { y: 0.7, z: 0.2 })
    .roues([[-1, -2.5], [1, -2.5], [-1, 2.2], [1, 2.2]], 0.48, 0.32), 0.85, 0.85, -3.46, 3.42),
  tracteur: (f, c) => f.profil([[-1.75, 0.75], [-1.75, 1.45], [0.1, 1.55], [0.1, 0.75]], 0.72, c).boite(0.5, 0.5, 1.6, NOIR, { y: 0.75, z: 0.7 })
    .profil([[0.05, 1.3], [0.1, 2.4], [1.35, 2.4], [1.45, 1.3]], 1.2, VITRE).boite(1.35, 0.1, 1.5, c, { y: 2.46, z: 0.75 })
    .tube(0.05, 0.05, 0.9, NOIR, { x: 0.25, y: 1.95, z: -1.0 }, 6).boite(0.5, 0.12, 0.04, PHARE, { y: 1.25, z: -1.76 })
    .roues([[-0.72, -1.25], [0.72, -1.25]], 0.45, 0.28).roues([[-0.92, 0.85], [0.92, 0.85]], 0.8, 0.42),
  // ---- engins des codes de triche (codes.js)
  monstertruck: (f, c) => { feux(f.profil([[-2.5, 1.75], [-2.55, 2.25], [-1.15, 2.5], [2.5, 2.5], [2.55, 1.75]], 1.9, c).profil([[-1.1, 2.48], [-0.5, 3.15], [0.85, 3.15], [1.05, 2.48]], 1.7, VITRE).profil([[-0.52, 3.13], [-0.45, 3.24], [0.8, 3.24], [0.9, 3.13]], 1.72, c), 0.7, 2.1, -2.57, 2.57)
    .profil([[-2.3, 2.27], [-1.2, 2.53], [-1.2, 2.56], [-2.3, 2.3]], 0.7, 0xf2c14a).boite(1.6, 0.12, 1.3, NOIR, { y: 2.52, z: 1.75 }).boite(1.0, 0.25, 4.4, 0x9a9ca0, { y: 1.5 }).tube(0.1, 0.1, 2.6, 0xb8bcc0, { y: 1.0, z: -1.75, rz: Math.PI / 2 }).tube(0.1, 0.1, 2.6, 0xb8bcc0, { y: 1.0, z: 1.75, rz: Math.PI / 2 });
    for (const s of [-1, 1]) { f.tube(0.06, 0.06, 1.0, 0xd8dade, { x: s * 0.75, y: 2.95, z: 1.15 }, 8).boite(0.09, 0.09, 1.9, NOIR, { x: s * 0.72, y: 2.75, z: 1.65 });
      for (const z of [-1.75, 1.75]) f.tube(0.05, 0.05, 1.0, 0xf2c14a, { x: s * 0.75, y: 1.35, z, rx: 0.4 }, 8).tube(0.05, 0.05, 1.0, 0xf2c14a, { x: s * 0.75, y: 1.35, z, rx: -0.4 }, 8); }
    for (let k = -1; k <= 1; k++) f.boite(0.24, 0.2, 0.1, PHARE, { x: k * 0.45, y: 3.34, z: -0.3 });
    for (const x of [-1.35, 1.35]) for (const z of [-1.75, 1.75]) for (let a = 0; a < 14; a++) f.boite(0.78, 0.14, 0.2, 0x101113, { x, y: 0.95 + Math.cos(a * 0.4488) * 0.95, z: z + Math.sin(a * 0.4488) * 0.95, rx: a * 0.4488 });
    return f.roues([[-1.35, -1.75], [1.35, -1.75], [-1.35, 1.75], [1.35, 1.75]], 0.95, 0.72); },
  formule1: (f, c) => f.profil([[-2.75, 0.2], [-2.7, 0.32], [-0.9, 0.62], [-0.5, 0.62], [-0.45, 0.45], [0.35, 0.45], [0.4, 0.95], [0.75, 0.95], [2.1, 0.45], [2.1, 0.15], [-2.7, 0.12]], 0.62, c)
    .profil([[-0.6, 0.14], [-0.5, 0.52], [0.6, 0.55], [1.7, 0.3], [1.7, 0.12]], 1.45, c).boite(1.9, 0.04, 0.5, 0xf2f2ec, { y: 0.16, z: -2.7 }).boite(1.0, 0.05, 0.45, 0xf2f2ec, { y: 0.92, z: 2.35 }).boite(0.05, 0.5, 0.55, c, { x: -0.5, y: 0.75, z: 2.35 }).boite(0.05, 0.5, 0.55, c, { x: 0.5, y: 0.75, z: 2.35 })
    .boule(0.16, 0xf2c14a, { y: 0.72, z: 0.1 }).tube(0.03, 0.03, 1.5, NOIR, { y: 0.32, z: -1.75, rz: Math.PI / 2 }, 6).tube(0.03, 0.03, 1.5, NOIR, { y: 0.34, z: 1.6, rz: Math.PI / 2 }, 6).roues([[-0.8, -1.75], [0.8, -1.75]], 0.33, 0.34).roues([[-0.78, 1.65], [0.78, 1.65]], 0.35, 0.42),
  limousine: (f, c) => feux(f.profil([[-4.2, 0.3], [-4.22, 0.7], [-3.0, 0.92], [4.0, 0.95], [4.1, 0.3]], 1.72, c).profil([[-3.0, 0.9], [-2.3, 1.42], [3.0, 1.42], [3.6, 0.93]], 1.54, VITRE).profil([[-2.32, 1.41], [-2.25, 1.49], [2.95, 1.49], [3.05, 1.41]], 1.52, c)
    .boite(1.735, 0.05, 6.4, 0xc8cacc, { y: 0.62 }).boite(0.9, 0.22, 0.05, 0xd8dade, { y: 0.55, z: -4.22 }).roues([[-0.78, -3.2], [0.78, -3.2], [-0.78, 2.9], [0.78, 2.9]], 0.34, 0.24), 0.68, 0.68, -4.22, 4.1),
  bus: (f, c) => feux(f.profil([[-5.9, 0.4], [-5.95, 1.1], [-5.8, 2.95], [-5.6, 3.1], [5.8, 3.1], [5.9, 0.4]], 2.5, c).boite(2.52, 1.0, 10.4, VITRE, { y: 2.1, z: 0.1 }).boite(2.2, 1.35, 0.05, VITRE, { y: 2.05, z: -5.9, rx: 0.08 }).boite(1.7, 0.3, 0.08, 0x111111, { y: 2.9, z: -5.82 }).boite(1.3, 0.16, 0.1, 0xffb020, { y: 2.9, z: -5.84 })
    .boite(2.53, 0.16, 11.2, 0xf2f2ec, { y: 1.35 }).boite(1.6, 0.25, 2.4, 0xd8d8d2, { y: 3.2, z: 2.5 }).roues([[-1.12, -3.4], [1.12, -3.4], [-1.12, 3.1], [1.12, 3.1]], 0.5, 0.32), 1.0, 0.85, -5.96, 5.9),
  quad: (f, c) => f.profil([[-0.95, 0.5], [-0.85, 0.78], [-0.2, 0.85], [0.0, 0.7], [0.75, 0.75], [0.95, 0.85], [0.95, 0.6], [0.6, 0.42], [-0.6, 0.38]], 0.42, c).boite(1.05, 0.06, 0.5, c, { y: 0.72, z: -0.68 }).boite(1.05, 0.06, 0.55, c, { y: 0.76, z: 0.68 })
    .boite(0.32, 0.12, 0.75, NOIR, { y: 0.84, z: 0.35 }).tube(0.02, 0.02, 0.8, NOIR, { y: 1.08, z: -0.35, rz: Math.PI / 2 }, 6).tube(0.03, 0.03, 0.4, NOIR, { y: 0.92, z: -0.42, rx: -0.4 }, 6).boite(0.3, 0.1, 0.05, PHARE, { y: 0.72, z: -0.96 }).roues([[-0.5, -0.65], [0.5, -0.65], [-0.5, 0.65], [0.5, 0.65]], 0.31, 0.26),
  kart: (f, c) => f.boite(0.7, 0.05, 1.6, 0x3a3d44, { y: 0.14 }).profil([[-0.95, 0.12], [-0.85, 0.3], [-0.45, 0.32], [-0.45, 0.12]], 0.75, c).boite(0.16, 0.2, 0.9, c, { x: -0.55, y: 0.22 }).boite(0.16, 0.2, 0.9, c, { x: 0.55, y: 0.22 }).boite(0.4, 0.06, 0.4, NOIR, { y: 0.2, z: 0.35 }).boite(0.4, 0.42, 0.06, NOIR, { y: 0.4, z: 0.57, rx: 0.25 })
    .tube(0.14, 0.14, 0.03, NOIR, { y: 0.52, z: -0.2, rx: 0.9 }, 12).boite(0.25, 0.25, 0.3, 0x9a9ca0, { x: 0.4, y: 0.32, z: 0.6 }).roues([[-0.55, -0.65], [0.55, -0.65], [-0.58, 0.62], [0.58, 0.62]], 0.14, 0.17),
  moissonneuse: (f, c) => { f.boite(2.6, 1.9, 4.6, c, { y: 2.2, z: 0.9 }).boite(2.3, 0.5, 3.0, 0x2f3338, { y: 3.35, z: 1.4 }).profil([[-2.6, 1.6], [-2.5, 3.5], [-1.3, 3.55], [-1.3, 1.6]], 1.7, VITRE).boite(1.9, 0.12, 1.5, c, { y: 3.6, z: -1.95 }).tube(0.16, 0.16, 3.6, 0xf2c14a, { x: -1.8, y: 3.2, z: 0.9, rx: Math.PI / 2 })
      .boite(5.6, 0.7, 0.9, 0xf2c14a, { y: 0.55, z: -3.7 }).boite(0.8, 0.7, 1.6, 0x2f3338, { y: 0.95, z: -2.8, rx: 0.35 });
    for (let k = 0; k < 6; k++) f.boite(5.4, 0.05, 0.05, 0xc8472f, { y: 1.15 + Math.sin(k * 1.047) * 0.55, z: -4.25 + Math.cos(k * 1.047) * 0.55 });
    for (const x of [-2.6, 0, 2.6]) for (let k = 0; k < 3; k++) f.boite(0.05, 1.1, 0.05, 0xc8472f, { x, y: 1.15, z: -4.25, rx: k * 1.047 });
    return f.roues([[-1.5, -1.2], [1.5, -1.2]], 0.9, 0.62).roues([[-1.2, 2.5], [1.2, 2.5]], 0.55, 0.4); },
  bulldozer: (f, c) => { for (const s of [-1, 1]) { f.profil([[-1.9, 0.35], [-1.6, 0.95], [1.6, 0.95], [1.9, 0.35], [1.6, 0.02], [-1.6, 0.02]], 0.5, 0x24251f, { x: s * 1.05 }); for (let k = 0; k < 6; k++) f.tube(0.2, 0.2, 0.54, 0x6b6f72, { x: s * 1.05, y: 0.28, z: -1.4 + k * 0.56, rz: Math.PI / 2 }, 10); f.boite(0.14, 0.2, 2.4, c, { x: s * 1.42, y: 0.6, z: -1.4 }); }
    return f.profil([[-1.9, 0.7], [-1.9, 1.7], [0.1, 1.75], [0.1, 0.7]], 1.2, c).profil([[0.0, 1.0], [0.05, 2.9], [1.35, 2.9], [1.5, 1.0]], 1.4, VITRE).boite(1.6, 0.12, 1.6, c, { y: 2.96, z: 0.7 }).tube(0.07, 0.07, 0.9, NOIR, { x: 0.35, y: 2.1, z: -1.2 }, 8)
      .profil([[-2.95, 0.05], [-2.65, 0.45], [-2.65, 0.95], [-2.95, 1.35], [-2.8, 1.35], [-2.5, 0.95], [-2.5, 0.4], [-2.8, 0.05]], 3.5, 0xb8bcc0); },
  hotrod: (f, c) => { f.profil([[-1.7, 0.4], [-1.75, 0.85], [-0.4, 0.95], [1.7, 0.95], [1.75, 0.45]], 1.05, c).profil([[-0.35, 0.93], [-0.2, 1.38], [1.0, 1.42], [1.4, 0.95]], 1.15, c).profil([[-0.3, 0.98], [-0.17, 1.3], [0.85, 1.33], [1.1, 0.98]], 1.18, VITRE).boite(0.6, 0.35, 0.7, 0xc8cacc, { y: 1.08, z: -1.0 }).boite(0.4, 0.2, 0.4, NOIR, { y: 1.32, z: -1.0 });
    for (const s of [-1, 1]) { for (let k = 0; k < 4; k++) f.tube(0.045, 0.045, 0.45, 0xd8dade, { x: s * 0.62, y: 0.85, z: -1.3 + k * 0.2, rz: s * 1.0 }, 6); f.boite(0.02, 0.18, 1.0, 0xf2901c, { x: s * 0.535, y: 0.72, z: -1.05 }).boite(0.022, 0.1, 0.6, 0xf2d21c, { x: s * 0.535, y: 0.72, z: -1.2 }).boule(0.13, PHARE, { x: s * 0.62, y: 0.78, z: -1.72 }); }
    return f.roues([[-0.75, -1.45], [0.75, -1.45]], 0.32, 0.2).roues([[-0.8, 1.15], [0.8, 1.15]], 0.46, 0.42); },
  grandechelle: (f, c) => { feux(parebrise(f, 2.1, 0.8, 1.95, -4.42, 0.12).profil([[-4.4, 0.5], [-4.45, 1.4], [-4.35, 2.7], [-2.2, 2.75], [-2.2, 0.5]], 2.4, c).boite(2.42, 0.7, 1.7, VITRE, { y: 2.05, z: -3.3 }).boite(2.4, 1.1, 6.2, c, { y: 1.25, z: 1.0 }).boite(2.42, 0.22, 6.2, 0xf2e14a, { y: 1.1, z: 1.0 }).tube(0.7, 0.8, 0.6, 0x9a9ca0, { y: 2.1, z: 2.6 }, 14), 0.95, 0.85, -4.46, 4.12);
    for (const s of [-1, 1]) f.boite(0.09, 0.22, 7.6, 0xd8dade, { x: s * 0.42, y: 2.75, z: -0.4, rx: 0.06 }); for (let k = 0; k < 15; k++) f.boite(0.84, 0.05, 0.05, 0xd8dade, { y: 2.75 + (k - 7) * -0.03, z: -0.4 + (k - 7) * 0.5 });
    return f.boite(1.0, 0.7, 0.8, 0xd8dade, { y: 3.0, z: -4.5 }).boite(1.6, 0.1, 0.3, NOIR, { y: 2.8, z: -2.5 }).roues([[-1.05, -3.2], [1.05, -3.2], [-1.05, 2.4], [1.05, 2.4]], 0.5, 0.36); },
  soucoupe: (f, c) => { const L = (pts, k, y) => f.ajouter(new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), 28), k, { y, lisse: true });
    L([[0.01, 0.35], [1.4, 0.4], [3.2, 1.0], [3.3, 1.1], [3.2, 1.2], [1.5, 1.6], [0.01, 1.7]], c, 0); L([[1.35, 1.55], [1.2, 2.1], [0.75, 2.5], [0.01, 2.65]], 0x7fd8e8, 0);
    for (let k = 0; k < 12; k++) f.boule(0.13, k % 2 ? 0xffe14a : 0x5affa0, { x: Math.sin(k * 0.5236) * 2.9, y: 0.9, z: Math.cos(k * 0.5236) * 2.9 });
    for (let k = 0; k < 3; k++) f.tube(0.05, 0.05, 0.6, 0x8a8d92, { x: Math.sin(k * 2.094) * 1.5, y: 0.25, z: Math.cos(k * 2.094) * 1.5 }, 6); return f; },
  velo: (f, c) => {
    for (const z of [-0.53, 0.53]) f.ajouter(new THREE.TorusGeometry(0.33, 0.025, 6, 20), NOIR, { y: 0.34, z, ry: Math.PI / 2, lisse: true });
    return f.boite(0.04, 0.04, 0.62, c, { y: 0.78, z: -0.05 }).boite(0.04, 0.62, 0.04, c, { y: 0.55, z: 0.2, rx: -0.25 }).boite(0.04, 0.72, 0.04, c, { y: 0.55, z: -0.15, rx: 0.75 })
      .boite(0.04, 0.66, 0.04, c, { y: 0.62, z: -0.44, rx: -0.3 }).boite(0.46, 0.03, 0.03, NOIR, { y: 0.98, z: -0.36 }).boite(0.14, 0.05, 0.26, NOIR, { y: 0.9, z: 0.3 });
  },
  barque: (f, c) => f.coque([[-2.1, 0.02], [-1.5, 0.45], [-0.4, 0.68], [1.0, 0.66], [1.9, 0.5]], 0.42, -0.2, c, BOIS).boite(1.0, 0.18, 0.04, c, { y: 0.32, z: 1.88 })
    .boite(1.2, 0.05, 0.25, BOIS, { y: 0.3, z: -0.4 }).boite(1.2, 0.05, 0.25, BOIS, { y: 0.3, z: 0.8 }),
  plate: (f, c) => f.coque([[-2.6, 0.38], [-2.0, 0.55], [1.9, 0.62], [2.5, 0.5]], 0.34, -0.12, c, 0x3a3a34).boite(0.9, 0.2, 0.05, c, { y: 0.26, z: -2.56 }).boite(1.05, 0.2, 0.05, c, { y: 0.26, z: 2.46 })
    .boite(1.1, 0.05, 0.3, BOIS, { y: 0.27, z: -0.9 }).boite(1.1, 0.05, 0.3, BOIS, { y: 0.27, z: 0.7 }),
  canoe: (f, c) => f.coque([[-2.4, 0.02], [-1.6, 0.3], [0, 0.44], [1.6, 0.3], [2.4, 0.02]], 0.34, -0.12, c, 0x6b6558).boite(0.75, 0.04, 0.2, BOIS, { y: 0.24, z: 1.0 }).boite(0.75, 0.04, 0.2, BOIS, { y: 0.24, z: -1.0 }),
  gabare: (f, c) => f.coque([[-7.0, 0.1], [-5.4, 1.4], [-2, 2.0], [4, 2.0], [6.6, 1.2]], 1.0, -0.4, 0x4a3524, BOIS).boite(2.4, 0.5, 0.1, 0x4a3524, { y: 0.75, z: 6.5 })
    .tube(0.1, 0.14, 8.5, BOIS, { y: 4.8, z: -1.5 }, 8).boite(5.0, 4.2, 0.06, c, { y: 5.6, z: -1.62 }).tube(0.06, 0.06, 5.4, BOIS, { y: 7.75, z: -1.6, rz: Math.PI / 2 }, 6)
    .tube(0.42, 0.42, 0.9, 0x8a6236, { x: -0.7, y: 0.9, z: 1.2 }).tube(0.42, 0.42, 0.9, 0x8a6236, { x: 0.4, y: 0.9, z: 1.6 }).tube(0.42, 0.42, 0.9, 0x8a6236, { x: -0.2, y: 0.9, z: 2.6 }),
  pinasse: (f, c) => f.coque([[-4.6, 0.02], [-3.4, 0.62], [-0.6, 1.02], [2.6, 0.95], [4.2, 0.55]], 0.72, -0.25, c, BOIS).boite(1.0, 0.35, 0.06, c, { y: 0.55, z: 4.15 })
    .profil([[-1.4, 0.7], [-1.0, 1.3], [0.4, 1.3], [0.5, 0.7]], 1.2, VITRE).boite(1.3, 0.06, 1.7, 0xf0ece0, { y: 1.34, z: -0.3 }),
  horsbord: (f, c) => f.coque([[-2.7, 0.02], [-1.9, 0.6], [-0.6, 0.98], [1.6, 1.0], [2.4, 0.95]], 0.7, -0.25, c, 0xd8d4c8).boite(1.8, 0.5, 0.08, c, { y: 0.45, z: 2.36 })
    .boite(1.3, 0.4, 0.05, VITRE, { y: 0.98, z: -0.55, rx: 0.5 }).boite(0.4, 0.75, 0.4, NOIR, { y: 0.75, z: 2.6 }).boite(1.4, 0.3, 0.45, 0xb9b3a4, { y: 0.4, z: 1.0 }),
  voilier: (f, c) => {
    f.coque([[-4.0, 0.02], [-2.6, 0.8], [0, 1.25], [2.6, 1.1], [3.8, 0.8]], 0.85, -0.5, 0xf2f1ec, BOIS).boite(1.5, 0.5, 0.06, 0xf2f1ec, { y: 0.6, z: 3.74 })
      .profil([[-1.9, 0.8], [-1.4, 1.25], [0.8, 1.3], [0.9, 0.8]], 1.3, 0xf2f1ec).tube(0.05, 0.08, 10, 0xc8cacc, { y: 5.8, z: -0.6 }, 8).tube(0.05, 0.05, 3.9, 0xc8cacc, { y: 1.75, z: 1.3, rx: Math.PI / 2 }, 6);
    return f.profil([[-0.5, 1.9], [-0.5, 10.4], [3.1, 1.9]], 0.03, c).profil([[-0.75, 9.2], [-3.8, 1.1], [-0.8, 1.6]], 0.03, 0xf6f4ec);
  },
  // bord de mer
  surf: (f, c) => f.coque([[-1.3, 0.02], [-0.85, 0.2], [0, 0.29], [0.8, 0.24], [1.25, 0.12]], 0.1, 0.02, c, 0xf4f2ea).boite(0.05, 0.02, 2.0, NOIR, { y: 0.1 }).boite(0.02, 0.2, 0.18, NOIR, { y: -0.08, z: 1.0 }),
  jetski: (f, c) => f.coque([[-1.65, 0.05], [-1.1, 0.42], [0, 0.55], [1.5, 0.5]], 0.42, -0.1, 0xf0f0ec, NOIR).profil([[-1.35, 0.4], [-0.9, 0.78], [-0.35, 0.95], [-0.2, 0.62], [1.25, 0.6], [1.45, 0.4]], 0.5, c)
    .boite(0.36, 0.14, 1.2, NOIR, { y: 0.68, z: 0.5 }).tube(0.03, 0.03, 0.75, NOIR, { y: 1.05, z: -0.4, rz: Math.PI / 2 }, 8),
  zodiac: (f, c) => { for (const s of [-1, 1]) f.tube(0.24, 0.24, 3.4, c, { x: s * 0.8, y: 0.28, z: 0.35, rx: Math.PI / 2 }, 12).tube(0.24, 0.2, 1.5, c, { x: s * 0.45, y: 0.36, z: -1.85, rx: Math.PI / 2 - 0.12, ry: 0, rz: s * -0.52 }, 12);
    return f.boite(1.4, 0.1, 3.4, 0x4a4d52, { y: 0.16, z: 0.3 }).boite(1.3, 0.35, 0.1, 0x4a4d52, { y: 0.4, z: 1.9 }).boite(0.55, 0.7, 0.4, 0xf0f0ec, { y: 0.6, z: 0.2 }).boite(0.4, 0.6, 0.42, NOIR, { y: 0.75, z: 2.15 }).boite(0.8, 0.25, 0.5, 0x2f3338, { y: 0.4, z: 1.2 }); },
  windsurf: (f, c) => f.coque([[-1.35, 0.03], [-0.9, 0.28], [0.2, 0.36], [1.3, 0.24]], 0.14, 0.0, 0xf4f2ea, 0xdddad0).tube(0.02, 0.03, 4.6, NOIR, { y: 2.4, z: -0.35 }, 6).profil([[-0.36, 0.45], [-0.36, 4.7], [0.35, 4.4], [1.35, 1.7], [1.2, 1.1]], 0.02, c).tube(0.02, 0.02, 1.8, NOIR, { y: 1.45, z: 0.5, rx: Math.PI / 2 }, 6),
  catamaran: (f, c) => { for (const s of [-1, 1]) f.coque([[-2.6, 0.02], [-1.6, 0.14], [1.0, 0.17], [2.5, 0.1]].map(([z, w]) => [z, w]), 0.5, 0.0, 0xf4f2ea, 0xdddad0, s); return f.boite(2.3, 0.06, 1.9, 0x2f3338, { y: 0.55, z: 0.5 }).tube(0.04, 0.05, 8, 0xc8cacc, { y: 4.4, z: -0.5 }, 8).profil([[-0.42, 1.2], [-0.42, 8.3], [0.3, 7.6], [2.4, 1.2]], 0.03, c).profil([[-0.6, 6.2], [-2.5, 0.8], [-0.7, 1.1]], 0.03, 0xf6f4ec); },
  chalutier: (f, c) => f.coque([[-7.0, 0.1], [-5.2, 1.6], [-1, 2.2], [4, 2.2], [6.4, 1.8]], 1.7, -0.7, c, BOIS).boite(3.4, 0.9, 0.12, c, { y: 1.25, z: 6.2 }).boite(2.6, 2.3, 2.8, 0xf2f1ec, { y: 2.4, z: -1.6 }).boite(2.64, 0.6, 2.2, VITRE, { y: 3.0, z: -1.7 }).boite(2.9, 0.12, 3.2, c, { y: 3.6, z: -1.6 })
    .tube(0.09, 0.12, 6.5, 0xd8d4c8, { y: 4.6, z: 0.6 }, 8).tube(0.07, 0.07, 5, 0xd8d4c8, { y: 5.2, z: 2.6, rx: 1.05 }, 6).boite(3.2, 0.15, 0.15, 0xd8d4c8, { y: 4.2, z: 5.4 }).boite(0.15, 3, 0.15, 0xd8d4c8, { x: -1.5, y: 2.8, z: 5.4 }).boite(0.15, 3, 0.15, 0xd8d4c8, { x: 1.5, y: 2.8, z: 5.4 }).tube(0.5, 0.5, 2.6, 0x2f7a5a, { y: 1.7, z: 4.2, rz: Math.PI / 2 }),
  ulm: (f, c) => {
    f.profil([[-1.9, 0.75], [-1.7, 1.15], [-0.9, 1.4], [0.6, 1.4], [3.4, 1.15], [3.4, 0.95], [0.5, 0.6], [-1.5, 0.55]], 0.95, c).profil([[-1.3, 1.25], [-0.75, 1.85], [0.4, 1.85], [0.8, 1.35]], 0.9, VITRE)
      .boite(9.4, 0.13, 1.25, 0xf4f2ea, { y: 1.95, z: -0.3 }).boite(1.4, 0.15, 1.27, c, { x: 4.1, y: 1.955, z: -0.3 }).boite(1.4, 0.15, 1.27, c, { x: -4.1, y: 1.955, z: -0.3 })
      .boite(2.7, 0.07, 0.7, 0xf4f2ea, { y: 1.12, z: 3.3 }).profil([[2.7, 1.1], [3.3, 2.2], [3.75, 2.2], [3.7, 1.0]], 0.07, c);
    for (const s of [-1, 1]) f.boite(0.05, 1.7, 0.08, 0xc8cacc, { x: s * 1.15, y: 1.35, z: -0.3, rz: -s * 0.95 }).boite(0.06, 0.6, 0.1, NOIR, { x: s * 0.62, y: 0.45, z: 0.1, rz: s * 0.5 });
    return f.roues([[-0.8, 0.1], [0.8, 0.1], [0, -1.55]], 0.19, 0.12);
  },
  montgolfiere: (f, c, c2) => {
    // fuseaux de deux couleurs
    for (let i = 0; i < 12; i++) {
      const pts = [[0.9, 5.2], [3.2, 7.4], [6.0, 10.8], [7.4, 14.4], [7.0, 17.6], [4.8, 20.4], [1.8, 21.8], [0.01, 22.1]].map(([r, y]) => new THREE.Vector2(r, y));
      f.ajouter(new THREE.LatheGeometry(pts, 2, (i / 12) * Math.PI * 2, Math.PI / 6), i % 2 ? c : c2, { lisse: true });
    }
    f.boite(1.5, 0.95, 1.2, 0x9a7040, { y: 0.55 }).boite(1.56, 0.1, 1.26, 0x5a3f22, { y: 1.05 }).boite(0.4, 0.3, 0.4, 0xb8bcc0, { y: 2.6 });
    for (const [x, z] of [[-0.7, -0.55], [0.7, -0.55], [-0.7, 0.55], [0.7, 0.55]]) f.boite(0.04, 4.2, 0.04, NOIR, { x, y: 3.1, z });
    return f;
  },
};

// ------------------------------------------------------------------ fiches : v (m/s), acc, rayon de braquage, gabarit, œil, recul de caméra
const C = [0xb3261e, 0x1f4e8c, 0xe9e7e0, 0x3c3f43, 0x8fa6b2, 0x2f6b46, 0xd9b13b];
export const FICHES = {
  citadine: { nom: "la citadine", milieu: "terre", v: 36, acc: 5.5, rayon: 5.2, l: 0.85, L: 1.95, oeil: [-0.35, 1.15, 0.1], recul: 6, haut: 2.3, couleurs: C, ferme: true },
  deudeuche: { nom: "la vieille deudeuche", milieu: "terre", v: 27, acc: 2.6, rayon: 5, l: 0.8, L: 1.9, oeil: [-0.3, 1.25, 0.1], recul: 6, haut: 2.4, couleurs: [0x8fa07a, 0xb9b2a0, 0x9c3b30, 0x6f8ea0, 0xd9cfae], ferme: true, molle: 2.2 },
  fourgonnette: { nom: "la fourgonnette", milieu: "terre", v: 33, acc: 4, rayon: 5.6, l: 0.9, L: 2.1, oeil: [-0.35, 1.35, -0.4], recul: 6.6, haut: 2.7, couleurs: [0xe9e7e0, 0xe6c02c, 0x2c5c8a, 0xe9e7e0], ferme: true },
  van: { nom: "le van de surfeurs", milieu: "terre", v: 28, acc: 3, rayon: 5.6, l: 0.9, L: 2.28, oeil: [-0.35, 1.5, -1.3], recul: 6.8, haut: 2.8, couleurs: [0x4f9a9a, 0xd9733c, 0x86a84a], ferme: true, molle: 1.6 },
  camion: { nom: "le camion de livraison", milieu: "terre", v: 25, acc: 2.6, rayon: 7, l: 1.15, L: 3.5, oeil: [-0.5, 2.0, -2.7], recul: 11, haut: 4.4, couleurs: [0xb3261e, 0x1f4e8c, 0x2f6b46], ferme: true },
  tracteur: { nom: "le tracteur", milieu: "terre", v: 11.5, acc: 1.8, rayon: 4, l: 1.15, L: 1.8, oeil: [0, 2.0, 0.7], recul: 7, haut: 3.2, couleurs: [0x2f7a34, 0xb3261e, 0x2a5da0], ferme: true, toutTerrain: true },
  velo: { nom: "le vélo", milieu: "terre", v: 9.5, acc: 2.2, rayon: 2.2, l: 0.3, L: 0.85, oeil: [0, 1.62, 0.1], recul: 4, haut: 1.9, couleurs: C, assis: [0, 0.92, 0.25] },
  police: { nom: "la voiture de police", milieu: "terre", v: 47, acc: 7, rayon: 5, l: 0.9, L: 2.12, oeil: [-0.38, 1.35, 0.05], recul: 6, haut: 2.6, couleurs: [0xeef0f2], ferme: true, service: true, gyro: [0.35, 1.57, 0.35], sirene: [435, 580] },
  gendarmerie: { nom: "la voiture de gendarmerie", milieu: "terre", v: 47, acc: 7, rayon: 5, l: 0.9, L: 2.15, oeil: [-0.38, 1.35, 0.05], recul: 6, haut: 2.6, couleurs: [0x1d3a6e], ferme: true, service: true, gyro: [0.35, 1.57, 0.35], sirene: [435, 732] },
  fourgon: { nom: "le fourgon de gendarmerie mobile", milieu: "terre", v: 38, acc: 5, rayon: 6, l: 1.03, L: 2.49, oeil: [-0.4, 1.7, -1.4], recul: 8, haut: 3.2, couleurs: [0x1d3a6e], ferme: true, service: true, gyro: [0.45, 2.52, -1.2], sirene: [435, 732] },
  blinde: { nom: "le blindé de l'armée", milieu: "terre", v: 28, acc: 6.5, rayon: 5.2, l: 1.35, L: 3.6, oeil: [-0.4, 2.45, -2.0], recul: 9.5, haut: 4.2, glisseMur: true, tourelle: { x: 0.63, y: 2.64, z: -1.24, cy: 0.89, cz: -0.02, long: 1.1, az: 2.8, el: 1.6, min: -0.18, max: 1.1, oeil: [-0.35, 1.2, -0.8] }, couleurs: [0x5b6345], ferme: true, service: true, toutTerrain: true },
  char: { nom: "le char", milieu: "terre", v: 20, acc: 6.5, rayon: 5, l: 1.8, L: 3.44, oeil: [0, 3.1, 0.4], recul: 11.5, haut: 4.6, chenilles: true, glisseMur: true, couleurs: [0x5b6345], ferme: true, service: true, toutTerrain: true, tourelle: { y: 1.46, z: 0.05, cy: 0.4, cz: -1.35, long: 4.9, az: 1.7, el: 0.9, min: -0.17, max: 0.45, oeil: [0.1, 1.45, -0.75] }, ecrase: 9000 },
  drone: { nom: "le drone", milieu: "air", v: 24, acc: 8, rayon: 5, l: 0.65, L: 0.65, oeil: [0, 0, 0], recul: 5, haut: 2, couleurs: [0x3a3f45], service: true, vol: "helico" },
  helicombat: { nom: "l'hélicoptère de combat", milieu: "air", v: 60, acc: 8, rayon: 20, l: 2, L: 7, oeil: [0, 2, -3], recul: 20, haut: 6, couleurs: [0], service: true, vol: "helico" },
  vsav: { nom: "l'ambulance des pompiers", milieu: "terre", v: 36, acc: 4, rayon: 6.2, l: 1.0, L: 2.8, oeil: [-0.4, 1.75, -1.2], recul: 8, haut: 3.4, couleurs: [0xb8201a], ferme: true, service: true, gyro: [0.45, 2.76, -1.2], sirene: [435, 488] },
  monstertruck: { nom: "le monster truck", milieu: "terre", v: 31, acc: 9, rayon: 5, l: 1.6, L: 2.6, oeil: [-0.35, 2.85, -0.2], recul: 11, haut: 4.8, couleurs: [0x7a2fb0, 0x2fa84a, 0xe2571c], ferme: true, toutTerrain: true, molle: 3, saut: 9, ecrase: 6000 },
  formule1: { nom: "la formule 1", milieu: "terre", v: 92, acc: 17, rayon: 5.5, l: 0.95, L: 2.7, oeil: [0, 0.95, 0.0], recul: 6.5, haut: 2.1, couleurs: [0xc8141c, 0x1f4e8c, 0xf08a1c], ferme: true },
  limousine: { nom: "la limousine", milieu: "terre", v: 42, acc: 6, rayon: 6.5, l: 0.88, L: 4.2, oeil: [-0.35, 1.2, -1.6], recul: 10, haut: 3, couleurs: [0x15161a, 0xf2f1ec, 0xd85a9a], ferme: true },
  bus: { nom: "le bus", milieu: "terre", v: 26, acc: 3.6, rayon: 7.5, l: 1.25, L: 5.9, oeil: [-0.6, 2.1, -5.2], recul: 15, haut: 5.6, couleurs: [0x2a8f5a, 0x1f6fb0, 0xc8362c], ferme: true },
  quad: { nom: "le quad", milieu: "terre", v: 27, acc: 8, rayon: 3.4, l: 0.55, L: 0.95, oeil: [0, 1.65, 0.1], recul: 5, haut: 2.2, couleurs: [0xe2571c, 0x2fa84a, 0x1f4e8c], assis: [0, 0.92, 0.35], toutTerrain: true, molle: 2, saut: 5 },
  kart: { nom: "le kart", milieu: "terre", v: 34, acc: 10, rayon: 2.6, l: 0.6, L: 0.95, oeil: [0, 0.95, 0.3], recul: 4.2, haut: 1.6, couleurs: [0xc8141c, 0xf2c14a, 0x2a8fd0], assis: [0, 0.27, 0.35] },
  moissonneuse: { nom: "la moissonneuse-batteuse", milieu: "terre", v: 12, acc: 3, rayon: 4.5, l: 2.0, L: 4.0, oeil: [0, 3.0, -2.2], recul: 14, haut: 6, couleurs: [0x2f7a34, 0xc8362c], ferme: true, toutTerrain: true, ecrase: 3000 },
  bulldozer: { nom: "le bulldozer", milieu: "terre", v: 13, acc: 4.5, rayon: 3, l: 1.6, L: 2.7, oeil: [0, 2.4, 0.5], recul: 9, haut: 4.2, couleurs: [0xf2b01c], ferme: true, toutTerrain: true, chenilles: true, glisseMur: true, ecrase: 9000 },
  hotrod: { nom: "le hot rod", milieu: "terre", v: 58, acc: 12, rayon: 5, l: 0.85, L: 1.8, oeil: [-0.25, 1.15, 0.3], recul: 6, haut: 2.3, couleurs: [0x15161a, 0xb3261e, 0x5a2f8a], ferme: true },
  grandechelle: { nom: "la grande échelle des pompiers", milieu: "terre", v: 28, acc: 4, rayon: 7, l: 1.2, L: 4.4, oeil: [-0.6, 2.1, -3.7], recul: 13, haut: 5, couleurs: [0xb8201a], ferme: true, gyro: [0.7, 2.92, -2.5] },
  soucoupe: { nom: "la soucoupe volante", milieu: "air", v: 120, acc: 30, rayon: 8, l: 2.6, L: 2.6, oeil: [0, 2.2, 0], recul: 14, haut: 5, couleurs: [0xb8bcc8], ferme: true },
  barque: { nom: "la barque", milieu: "eau", v: 3.2, acc: 0.9, rayon: 4, l: 0.7, L: 2.1, oeil: [0, 1.15, 0.6], recul: 6, haut: 2.3, couleurs: [0x2f6b46, 0x2c5c8a, 0xb9b2a0], assis: [0, 0.32, 0.8] },
  plate: { nom: "la plate du Marais", milieu: "eau", v: 2.8, acc: 0.8, rayon: 4, l: 0.65, L: 2.6, oeil: [0, 1.7, 1.6], recul: 6.5, haut: 2.5, couleurs: [0x2b2d2a, 0x2f5a3a], debout: [0, 0.05, 1.8] },
  canoe: { nom: "le canoë", milieu: "eau", v: 3.8, acc: 1.2, rayon: 3, l: 0.45, L: 2.4, oeil: [0, 0.95, 0.8], recul: 5.6, haut: 2, couleurs: [0xb3261e, 0xd98a2c, 0x2f6b46], assis: [0, 0.22, 1.0] },
  gabare: { nom: "la gabare", milieu: "eau", v: 4.5, acc: 0.45, rayon: 16, l: 2.0, L: 7, oeil: [0, 2.5, 5], recul: 17, haut: 6, couleurs: [0xc9b68c, 0x9c4a32], debout: [0, 0.1, 5.2] },
  pinasse: { nom: "la pinasse", milieu: "eau", v: 9, acc: 1.6, rayon: 9, l: 1.0, L: 4.6, oeil: [0, 1.75, 1.6], recul: 11, haut: 3.6, couleurs: [0x2c6ea0, 0x3a8a6a, 0xe9e7e0, 0xc8523a], debout: [0, 0.1, 1.8] },
  horsbord: { nom: "le hors-bord", milieu: "eau", v: 17, acc: 4.2, rayon: 10, l: 1.0, L: 2.7, oeil: [0, 1.5, 0.6], recul: 8, haut: 2.8, couleurs: [0xe9e7e0, 0x1f4e8c, 0xb3261e], assis: [0, 0.55, 0.9], flane: 8 },
  voilier: { nom: "le voilier", milieu: "eau", v: 5.5, acc: 0.6, rayon: 11, l: 1.25, L: 4, oeil: [0, 2.0, 2.6], recul: 13, haut: 4.6, couleurs: [0xf6f4ec, 0xc8523a, 0x2c5c8a], assis: [0, 0.85, 2.6] },
  surf: { nom: "la planche de surf", milieu: "eau", v: 2.6, acc: 1.8, rayon: 3, l: 0.25, L: 0.9, oeil: [0, 1.75, 0.2], recul: 6, haut: 2.6, couleurs: [0xe23a2e, 0xf0b429, 0x2a8fd0, 0xf4f2ea], debout: [0, 0.1, 0.2], glisse: 6 },
  jetski: { nom: "le jet-ski", milieu: "eau", v: 23, acc: 6.5, rayon: 7, l: 0.5, L: 1.5, oeil: [0, 1.5, 0.3], recul: 6.5, haut: 2.5, couleurs: [0xe23a2e, 0x2a8fd0, 0xf0b429, 0x35a860], assis: [0, 0.76, 0.45], flane: 10 },
  zodiac: { nom: "le zodiac", milieu: "eau", v: 18, acc: 4.8, rayon: 8, l: 0.95, L: 2.4, oeil: [0, 1.95, 0.8], recul: 8, haut: 3, couleurs: [0xd8462c, 0x4a4f55, 0xe8a02c], debout: [0, 0.2, 0.7], flane: 7 },
  windsurf: { nom: "la planche à voile", milieu: "eau", v: 11, acc: 1.8, rayon: 6, l: 0.4, L: 1.3, oeil: [0.3, 1.8, 0.7], recul: 7, haut: 3, couleurs: [0xe23a2e, 0xf0b429, 0x2a8fd0, 0xd85a9a], debout: [0.25, 0.14, 0.5], flane: 6 },
  catamaran: { nom: "le catamaran de sport", milieu: "eau", v: 9, acc: 1.2, rayon: 8, l: 1.2, L: 2.6, oeil: [0, 1.7, 1.3], recul: 11, haut: 4.2, couleurs: [0xe23a2e, 0x2a8fd0, 0xf0b429], assis: [0.7, 0.62, 1.0], flane: 4.5 },
  chalutier: { nom: "le chalutier", milieu: "eau", v: 6, acc: 0.5, rayon: 18, l: 2.2, L: 7, oeil: [0, 3.0, -2.6], recul: 20, haut: 7.5, couleurs: [0x1f5fa8, 0xb3261e, 0x2f7a5a], debout: [0, 0.6, 2.6], flane: 2.5 },
  ulm: { nom: "l'ULM", milieu: "air", v: 42, l: 2.2, L: 2.4, oeil: [0, 1.55, -0.4], recul: 11, haut: 3.6, couleurs: [0xb3261e, 0x2c5c8a, 0xe6a02c], decollage: 14, ferme: true },
  montgolfiere: { nom: "la montgolfière", milieu: "air", v: 0, l: 1.2, L: 1.2, oeil: [0, 1.75, 0], recul: 26, haut: 9, couleurs: [0xb3261e, 0x2c5c8a, 0x7a2f6a, 0x2f7a4a], debout: [0, 0.1, 0.2] },
  // les nouveaux types vont toujours à la fin : le jeu à plusieurs échange leur rang
  jeep: { nom: "la vieille jeep", milieu: "terre", v: 26, acc: 4.2, rayon: 5, l: 0.82, L: 1.68, oeil: [-0.42, 1.42, 0.35], recul: 6, haut: 2.4, couleurs: [0x5b6345, 0x6b6a4a, 0x8a7d5a], toutTerrain: true, molle: 1.8, masse: 1320 },
  quatrelle: { nom: "la quatrelle", milieu: "terre", v: 30, acc: 3.2, rayon: 5.2, l: 0.84, L: 1.83, oeil: [-0.34, 1.3, 0.05], recul: 6.2, haut: 2.6, couleurs: [0xe9e7e0, 0xe6c02c, 0x5f8fc0, 0xcab98c, 0x8fa07a], ferme: true, molle: 1.9, masse: 750 },
  bombinette: { nom: "la bombinette", milieu: "terre", v: 53, acc: 7.5, rayon: 5, l: 0.85, L: 1.85, oeil: [-0.35, 1.12, 0.1], recul: 5.8, haut: 2.2, couleurs: [0xf0efe8, 0xb3161a, 0x55595d, 0x1c5f9e, 0x1c1d20], ferme: true, masse: 900 },
  grandbreak: { nom: "le grand break", milieu: "terre", v: 40, acc: 3.8, rayon: 5.8, l: 0.88, L: 2.4, oeil: [-0.36, 1.18, -0.1], recul: 7, haut: 2.5, couleurs: [0xe6e2d6, 0xc9b58c, 0x24609c, 0x3f5348, 0x7d2530, 0x9a9da0], ferme: true, molle: 1.4, masse: 1300 },
  vbl: { nom: "le petit blindé", milieu: "terre", v: 31, acc: 6.5, rayon: 5, l: 1.05, L: 1.94, oeil: [-0.45, 1.75, -0.15], recul: 7.5, haut: 3.2, couleurs: [0x5b6345], ferme: true, toutTerrain: true, masse: 3600, service: true, tourelle: { y: 1.88, z: 0.45, cy: 0.5, cz: -0.1, long: 1.5, az: 3, el: 2, min: -0.25, max: 1, oeil: [0, 0.95, 0.7] } },
  muse: { nom: "la petite muse", milieu: "terre", v: 45, acc: 5, rayon: 5, l: 0.84, L: 1.85, oeil: [-0.35, 1.15, 0.05], recul: 6, haut: 2.3, couleurs: [0xecebe4, 0x1d4f9c, 0x8e979c, 0x1c2747, 0xa3243b, 0xe8bf1f, 0x17181a], ferme: true, masse: 920 },
  carree: { nom: "la compacte carrée", milieu: "terre", v: 48, acc: 5.4, rayon: 5.2, l: 0.85, L: 2.0, oeil: [-0.36, 1.13, 0.1], recul: 6.1, haut: 2.3, couleurs: [0xe9e9e4, 0xb01c1c, 0x2d5f9e, 0xa9acae, 0x4c5054], ferme: true, masse: 950 },
  minuscule: { nom: "la minuscule", milieu: "terre", v: 40, acc: 5.2, rayon: 4.2, l: 0.72, L: 1.52, oeil: [-0.32, 1.08, 0.15], recul: 5.2, haut: 2.1, couleurs: [0x2f4a35, 0xb01c1c, 0x8fb7d6, 0xd9b13b, 0x17181a], ferme: true, masse: 640 },
  oursonne: { nom: "l'oursonne", milieu: "terre", v: 36, acc: 4.2, rayon: 4.8, l: 0.75, L: 1.69, oeil: [-0.33, 1.2, 0.1], recul: 5.6, haut: 2.3, couleurs: [0xe6e4da, 0xd9632a, 0x27406e, 0x7fa9c4, 0xd6c9a4], ferme: true, molle: 1.4, masse: 700 },
  municipale: { nom: "la voiture de police municipale", milieu: "terre", v: 42, acc: 5.5, rayon: 5.3, l: 0.9, L: 2.15, oeil: [-0.38, 1.35, 0.05], recul: 6.4, haut: 2.6, couleurs: [0xeef0f2], ferme: true, service: true, gyro: [0.35, 1.8, 0], sirene: [435, 580], masse: 1400 },
  fourgonpolice: { nom: "le fourgon de police", milieu: "terre", v: 38, acc: 5, rayon: 6, l: 1.03, L: 2.49, oeil: [-0.4, 1.7, -1.1], recul: 8, haut: 3.2, couleurs: [0xeef0f2], ferme: true, service: true, gyro: [0.45, 2.4, -1], sirene: [435, 580], masse: 3000 },
  crs: { nom: "le fourgon de CRS", milieu: "terre", v: 38, acc: 5, rayon: 6, l: 1.03, L: 2.49, oeil: [-0.4, 1.7, -1.1], recul: 8, haut: 3.2, couleurs: [0xeef0f2], ferme: true, service: true, gyro: [0.45, 2.4, -1], sirene: [435, 580], masse: 3200 },
  ...FICHES_REGION,
  ...FICHES_MONDE,
};
for (const [k, m] of Object.entries({ citadine: 1100, deudeuche: 620, fourgonnette: 1400, van: 1600, camion: 7500, tracteur: 4500, velo: 90, police: 1400, gendarmerie: 1400, vsav: 3500, fourgon: 3200, blinde: 13000, char: 54000, drone: 8, ulm: 450, monstertruck: 5000, formule1: 750, limousine: 2800, bus: 12000, quad: 320, kart: 170, moissonneuse: 14000, bulldozer: 20000, hotrod: 1100, grandechelle: 15000, soucoupe: 9000 })) FICHES[k].masse = m;
Object.assign(MODELES, FORMES, MODELES_MONDE); MODELES.jeep = MODELES.quatrelle = MODELES.vbl = (f, c) => MODELES.fourgonnette(f, c); MODELES.bombinette = MODELES.grandbreak = MODELES.muse = MODELES.carree = MODELES.minuscule = MODELES.oursonne = (f, c) => MODELES.citadine(f, c); MODELES.crs = MODELES.fourgonpolice = MODELES.fourgon; MODELES.municipale = MODELES.police; Object.assign(FICHES, fichesCourse(FICHES)); for (const [t, b] of VERSIONS) { MODELES[t] = (f, c, d) => MODELES[b](f, c, d); if (ROUES[b]) ROUES[t] = ROUES[b]; }      // forme d'attente, le temps de lire le modèle détaillé
// tenue de route conduite par le joueur : accélération de côté en virage (m/s²) et force des freins
const TENUE = { vbl: 15, jeeparmee: 15, formule1: 30, kart: 22, hotrod: 17, quad: 16, monstertruck: 15, bombinette: 15, police: 15, gendarmerie: 15, limousine: 12, blinde: 12, bus: 9, grandechelle: 9, moissonneuse: 9, camion: 9, tracteur: 9, velo: 8, enjambeur: 7, betaillere: 8, grumier: 7, laitier: 8, campingcar: 10, chasseneige: 9, mobylette: 10 };
const FREINS = { formule1: 26, kart: 17, hotrod: 15, monstertruck: 14, quad: 14, bus: 10, grandechelle: 10, camion: 10, velo: 7, betaillere: 10, grumier: 9, laitier: 10, chasseneige: 10, mobylette: 8 };
const OUBLI = { terre: 330, eau: 330, air: 1900 };

let MAT = null;
// la nuit, les faces peintes couleur phare ou feu s'allument (la nuit vient de lumieres.js)
function optiques(m) {
  const v = (h) => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`; };
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
    if (uNuit[0].x > 0.02) totalEmissiveRadiance += uNuit[0].x * (step(distance(vColor.rgb, ${v(PHARE)}), 0.02) * vec3(3.0, 2.7, 2.2) + step(distance(vColor.rgb, ${v(FEU)}), 0.02) * vec3(1.6, 0.06, 0.03));`); };
  m.customProgramCacheKey = () => "optiques"; return m;
}
const geos = new Map();
function maillage(type, couleur) {
  const cle = type + couleur;
  if (!geos.has(cle)) geos.set(cle, MODELES[type](new Forme(), couleur, 0xf0e2b0).geometrie());
  const m = new THREE.Mesh(geos.get(cle), MAT || (MAT = mouiller(optiques(matiere({ vertexColors: true, side: THREE.DoubleSide, rug: 0.5, metal: 0.1 })), 3)));
  m.castShadow = m.receiveShadow = true;
  return m;
}
// roues à part : une géométrie par taille, partagée
function monterRoues(v) {
  v.roues = []; v.rayonRoue = ROUES[v.type][0][2];
  for (const [x, z, r, l, fine] of ROUES[v.type]) {
    const cle = `roue${r}|${l}`; if (!geos.has(cle)) geos.set(cle, formeRoue(new Forme(), r, l, fine).geometrie());
    const m = new THREE.Mesh(geos.get(cle), MAT); m.position.set(x, r, z); m.rotation.order = "YXZ"; m.castShadow = true; m.receiveShadow = true; m.userData.avant = z < 0; m.userData.echelle = v.rayonRoue / r; v.objet.add(m); v.roues.push(m);
  }
}
const BLEU_GYRO = new THREE.MeshBasicMaterial({ color: 0x4aa0ff });
let geoPilote = null;
const geoTourelles = {};
// tourelle et tube (à part : il monte, descend et recule)
function tourelle(type) {
  const V = 0x566040, S = 0x4a5138, N = 0x2f3326;
  const M = 0x6b7780, M2 = 0x4e5860;
  return geoTourelles[type] || (geoTourelles[type] = (type === "cuirasse" ? [      // tourelle double de marine
    new Forme().profil([[-3.6, 0], [-3.1, 2.5], [1.5, 3.1], [3.4, 2.7], [3.6, 0]], 6, M).tube(3.1, 3.3, 0.5, M2, { y: 0.1 }, 20).boite(1.1, 0.5, 0.9, M2, { x: 1.7, y: 3.1, z: 1 }),
    new Forme().boite(3.6, 1.3, 0.8, M2, {}).tube(0.28, 0.4, 9, M, { x: -1, z: -4.6, rx: Math.PI / 2 }, 12).tube(0.28, 0.4, 9, M, { x: 1, z: -4.6, rx: Math.PI / 2 }, 12),
  ] : type === "sousmarin" ? [      // canon de pont
    new Forme().tube(0.7, 1.1, 1.1, M2, { y: 0.4 }, 14).boite(1.9, 1.3, 0.12, M, { y: 1.5, z: -0.7 }),
    new Forme().boite(0.5, 0.5, 1.5, M2, {}).tube(0.1, 0.15, 3, M2, { z: -2, rx: Math.PI / 2 }, 10),
  ] : type === "vbl" || type === "jeeparmee" ? [      // mitrailleuse lourde sur affût
    new Forme().tube(0.05, 0.08, type === "vbl" ? 0.5 : 0.95, N, { y: type === "vbl" ? 0.25 : 0.45 }, 8).boite(0.34, 0.32, 0.03, V, { x: -0.27, y: type === "vbl" ? 0.55 : 1, z: -0.35 }).boite(0.34, 0.32, 0.03, V, { x: 0.27, y: type === "vbl" ? 0.55 : 1, z: -0.35 }),
    new Forme().boite(0.13, 0.16, 0.75, N, { z: 0.05 }).boite(0.18, 0.2, 0.26, S, { x: -0.17, y: -0.02 }).tube(0.022, 0.03, 1.1, N, { z: -0.9, rx: Math.PI / 2 }, 8).tube(0.035, 0.035, 0.12, N, { z: -1.45, rx: Math.PI / 2 }, 8),
  ] : type === "char" ? [
    new Forme().profil([[-1.55, 0.05], [-1.25, 0.62], [-0.2, 0.78], [1.5, 0.72], [1.95, 0.5], [1.9, 0.08]], 2.3, V).boite(0.5, 0.42, 1.7, V, { x: -1.3, y: 0.36, z: 0.1 }).boite(0.5, 0.42, 1.7, V, { x: 1.3, y: 0.36, z: 0.1 })
      .tube(0.36, 0.38, 0.14, S, { x: 0.5, y: 0.82, z: 0.45 }, 14).tube(0.3, 0.32, 0.22, S, { x: -0.55, y: 0.84, z: 0.35 }, 14).boite(0.34, 0.26, 0.4, N, { x: -0.55, y: 1.02, z: 0.2 }).boite(2.2, 0.3, 0.5, S, { y: 0.38, z: 2.15 })
      .tube(0.012, 0.02, 1.9, N, { x: 0.95, y: 1.6, z: 1.6 }, 5).tube(0.012, 0.02, 1.6, N, { x: -0.95, y: 1.45, z: 1.6 }, 5).tube(0.03, 0.03, 0.9, N, { x: 0.5, y: 1.05, z: -0.1, rx: Math.PI / 2 }, 6)
      .tube(0.07, 0.07, 0.34, N, { x: -1.5, y: 0.62, z: -0.75, rx: 0.9 }, 8).tube(0.07, 0.07, 0.34, N, { x: -1.5, y: 0.62, z: -0.5, rx: 0.9 }, 8).tube(0.07, 0.07, 0.34, N, { x: 1.5, y: 0.62, z: -0.75, rx: 0.9 }, 8).tube(0.07, 0.07, 0.34, N, { x: 1.5, y: 0.62, z: -0.5, rx: 0.9 }, 8),
    new Forme().boite(0.7, 0.46, 0.5, V, { z: -0.1 }).tube(0.085, 0.1, 4.5, S, { z: -2.4, rx: Math.PI / 2 }, 12).tube(0.15, 0.15, 0.75, S, { z: -2.5, rx: Math.PI / 2 }, 12).tube(0.125, 0.125, 0.34, N, { z: -4.6, rx: Math.PI / 2 }, 12).tube(0.03, 0.03, 0.5, N, { x: 0.25, y: 0.08, z: -0.5, rx: Math.PI / 2 }, 6),
  ] : [
    new Forme().profil([[-0.75, 0], [-0.6, 0.46], [0.7, 0.5], [0.85, 0.06]], 1.25, V).boite(0.3, 0.3, 0.95, S, { x: -0.8, y: 0.32, z: 0.1 }).tube(0.17, 0.17, 0.2, N, { x: 0.32, y: 0.6, z: -0.1 }, 10).tube(0.01, 0.016, 1.4, N, { x: 0.5, y: 1.1, z: 0.7 }, 5),
    new Forme().boite(0.34, 0.26, 0.4, S, {}).tube(0.035, 0.045, 2.1, N, { z: -1.15, rx: Math.PI / 2 }, 8).tube(0.055, 0.055, 0.22, N, { z: -2.2, rx: Math.PI / 2 }, 8),
  ]).map((f) => f.geometrie()));
}
function pilote(debout) {
  geoPilote = geoPilote || {
    assis: new Forme().boite(0.4, 0.58, 0.24, 0x3f5f7f, { y: 0.32 }).boite(0.34, 0.16, 0.5, 0x3a3d44, { y: 0.06, z: -0.25 }).boite(0.3, 0.4, 0.14, 0x3a3d44, { y: -0.18, z: -0.46 })
      .boite(0.5, 0.1, 0.45, 0x3f5f7f, { y: 0.42, z: -0.24, rx: 0.3 }).boule(0.13, 0xd9a988, { y: 0.78 }).boule(0.14, 0x3a2a1c, { y: 0.83, z: 0.03 }).geometrie(),
    debout: new Forme().boite(0.32, 0.82, 0.2, 0x3a3d44, { y: 0.41 }).boite(0.42, 0.6, 0.24, 0x8c3b30, { y: 1.12 }).boite(0.54, 0.1, 0.4, 0x8c3b30, { y: 1.2, z: -0.2, rx: 0.3 })
      .boule(0.13, 0xd9a988, { y: 1.58 }).boule(0.14, 0x3a2a1c, { y: 1.63, z: 0.03 }).geometrie(),
  };
  const m = new THREE.Mesh(geoPilote[debout ? "debout" : "assis"], MAT);
  m.castShadow = true;
  return m;
}

// ------------------------------------------------------------------ moteur entendu quand on conduit
let SON = null;
function son(f, v, grave = 320) {
  if (!SON) {
    try {
      const A = new (window.AudioContext || window.webkitAudioContext)(), o = A.createOscillator(), p = A.createBiquadFilter(), g = A.createGain();
      o.type = "sawtooth"; p.type = "lowpass"; p.frequency.value = 320; g.gain.value = 0; o.connect(p).connect(g).connect(A.destination); o.start();
      SON = { A, o, g, p };
    } catch { SON = { muet: true }; }
  }
  if (SON.muet) return;
  if (v && SON.A.state === "suspended") SON.A.resume();
  SON.o.frequency.setTargetAtTime(f, SON.A.currentTime, 0.08); SON.g.gain.setTargetAtTime(v, SON.A.currentTime, 0.08); SON.p.frequency.setTargetAtTime(grave, SON.A.currentTime, 0.08);
}
const MUETS = new Set(["velo", "velo_course", "barque", "plate", "canoe", "gabare", "voilier", "montgolfiere", "surf", "windsurf", "catamaran", "croiseur", "troismats"]);

const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _qc = new THREE.Quaternion(), _va = new THREE.Vector3(), _vb = new THREE.Vector3(), _X = new THREE.Vector3(1, 0, 0), _Y = new THREE.Vector3(0, 1, 0), _eu = new THREE.Euler();
const borne = (v, a, b) => Math.max(a, Math.min(b, v));
const ecartAngle = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
// vent des montgolfières : tourne avec l'altitude au-dessus du sol (c'est ainsi qu'on les dirige)
export const vent = (h) => { const a = 0.8 + h * 0.011, v = 1.5 + Math.min(6, h * 0.018); return [Math.sin(a) * v, Math.cos(a) * v]; };

// ------------------------------------------------------------------ véhicule : même interface que les aéronefs pour Joueur.engin()
export class Vehicule {
  constructor(scene, monde, type, couleur) {
    this.type = type; this.f = FICHES[type]; this.monde = monde; this.scene = scene;
    this.couleur = couleur ?? this.f.couleurs[Math.floor(Math.random() * this.f.couleurs.length)];
    this.objet = new THREE.Group(); this.objet.rotation.order = "YXZ";
    if (type === "helicombat") { const M = construireHelico(); M.helico.position.y = 1.75; this.rotor = M.rotor; M.disque.material.opacity = 0.18; this.objet.add(M.helico); }
    else { const m = maillage(type, this.couleur); this.objet.add(m); if (DETAILLES[type]) habiller(this, m); else { if (ROUES[type]) monterRoues(this); if (this.f.course) equiper(this, [this.objet], type); } }
    if (this.f.tourelle) {
      const T = this.f.tourelle, [corps, tube] = tourelle(type);
      this.tourelle = new THREE.Mesh(corps, MAT); this.tourelle.position.set(T.x || 0, T.y, T.z); this.canon = new THREE.Mesh(tube, MAT); this.canon.position.set(0, T.cy, T.cz); this.tourelle.add(this.canon);
      this.tourelle.castShadow = this.canon.castShadow = true; this.objet.add(this.tourelle); this.visAz = this.visEl = 0; this.visDist = 120;
    }
    if (this.f.assis || this.f.debout) {
      this.pilote = pilote(!!this.f.debout); this.pilote.position.set(...(this.f.assis || this.f.debout)); this.objet.add(this.pilote);
      this.pilote.visible = false;
    }
    if (type === "ulm") {
      this.helice = new THREE.Mesh(new Forme().boite(1.7, 0.13, 0.04, NOIR).geometrie(), MAT); this.helice.position.set(0, 0.95, -1.98); this.objet.add(this.helice);
    }
    if (this.f.gyro) {        // feux bleus à éclats, allumés en urgence
      const [ecart, y, z] = this.f.gyro, g = new THREE.BoxGeometry(0.3, 0.12, 0.2);
      this.gyros = [-1, 1].map((s) => { const m = new THREE.Mesh(g, BLEU_GYRO); m.position.set(s * ecart, y, z); m.visible = false; this.objet.add(m); return m; });
    }
    scene.add(this.objet);
    this.x = this.y = this.z = 0; this.cap = 0; this.u = 0; this.v = new THREE.Vector3();
    this.assiette = this.roulis = 0; this.auSol = true; this.crash = 0; this.occupe = false; this.actif = false; this.vue = 0;
    this.gaz = 0; this.vz = 0; this.t = Math.random() * 10; this.camPos = new THREE.Vector3(); this.camInit = false; this.attend = 0;
  }
  get milieu() { return this.f.milieu; }
  get surEau() { return this.f.milieu === "eau" && this.u > 0.3; }
  allumer(a) { this.actif = a; this.occupe = a; this.route = null; this.camInit = false; this.vue = 0; if (this.tourelle) { this.visAz = this.cap; this.visEl = -0.06; this.loupe = false; } if (!a) { this.gaz = 0; this.u = 0; son(40, 0); } }
  cacher() { this.perdu = true; this.objet.visible = false; son(40, 0); }
  retirer() { this.scene.remove(this.objet); }
  touche(code) { if (code === "KeyX") { this.vue = 1 - this.vue; this.camInit = false; } }
  hauteurSol() { const s = this.monde.marche(this.x, this.y); return Number.isNaN(s) ? NaN : this.z - s; }

  placer(x, y, cap) {
    this.x = x; this.y = y; this.cap = cap ?? this.cap; this.u = this.vz = this.gaz = 0; this.auSol = true; this.camInit = false;
    const s = this.f.milieu === "eau" ? this.monde.niveauEau(x, y) : this.monde.marche(x, y);
    if (!Number.isNaN(s)) this.z = s;
    this.poser(0, true);
  }

  // obstacle au point : mur, tronc, ou le mauvais milieu (eau pour une voiture, rive pour un bateau)
  bloque(x, y) {
    if (this.f.milieu === "eau") return Number.isNaN(this.monde.niveauEau(x, y));
    if (Number.isNaN(this.monde.marche(x, y)) || this.monde.dedansBatiment(x, y, this.z + 0.3)) return true;
    for (const [ax, ay, r] of this.monde.arbresPres(x, y)) if ((ax - x) ** 2 + (ay - y) ** 2 < (r + this.f.l * 0.6) ** 2 && this.z < this.monde.marche(ax, ay) + 3) return true;
    return false;
  }

  // ---------------------------------------------------------------- tourelle : repère du canon, pointage, recul
  // bouche du canon et direction du tir, dans le repère du jeu (z = altitude), inclinaison de la caisse comprise
  _axes() {
    const T = this.f.tourelle, q = _qa.setFromEuler(this.objet.rotation), y = _qb.setFromAxisAngle(_Y, this.tourelle.rotation.y), x = _qc.setFromAxisAngle(_X, this.canon.rotation.x);
    const d = _va.set(0, 0, -1).applyQuaternion(x).applyQuaternion(y).applyQuaternion(q), p = _vb.set(0, T.cy, T.cz).applyQuaternion(y); p.x += T.x || 0; p.y += T.y; p.z += T.z; p.applyQuaternion(q).add(this.objet.position).addScaledVector(d, T.long);
    return [d, p];
  }
  direction() { const [d] = this._axes(); return [d.x, -d.z, d.y]; }
  bouche() { const [, p] = this._axes(); return [p.x, -p.z, p.y]; }
  // amène le canon vers le point (x, y, z), à la vitesse de la tourelle ; renvoie l'écart restant (rad)
  pointer(dt, [x, y, z], vitesse = 1) {
    const T = this.f.tourelle, h = this.z + T.y + T.cy, w = _va.set(x - this.x, z - h, -(y - this.y)).applyQuaternion(_qa.setFromEuler(this.objet.rotation).invert());
    const a = Math.atan2(-w.x, -w.z), e = borne(Math.atan2(w.y, Math.hypot(w.x, w.z)), T.min, T.max), r = this.tourelle.rotation, ea = ecartAngle(a, r.y), ee = e - this.canon.rotation.x, k = 1 - Math.exp(-dt * 12);
    r.y += borne(ea * k, -T.az * vitesse * dt, T.az * vitesse * dt); this.canon.rotation.x += borne(ee * k, -T.el * vitesse * dt, T.el * vitesse * dt);
    // suspension et retour du tube
    for (let n = Math.max(1, Math.ceil(dt / 0.012)), s = dt / n; n--;) { this.vTang = (this.vTang || 0) + (-(this.sTang || 0) * 70 - (this.vTang || 0) * 7) * s; this.sTang = (this.sTang || 0) + this.vTang * s; this.vRoul = (this.vRoul || 0) + (-(this.sRoul || 0) * 70 - (this.vRoul || 0) * 7) * s; this.sRoul = (this.sRoul || 0) + this.vRoul * s; }
    this.sTang = borne(this.sTang, -0.12, 0.12); this.recule = Math.max(0, (this.recule || 0) - dt * 1.9); this.canon.position.z = T.cz + 0.55 * this.recule ** 2 * (T.tir ?? (this.type === "char" ? 1 : 0.2));
    return Math.max(Math.abs(ea), Math.abs(ee));
  }
  reculer(k = 1) { const r = this.tourelle.rotation.y; this.recule = 1; if (this.f.milieu === "eau") k *= 0.03; this.vTang = (this.vTang || 0) + Math.cos(r) * 0.55 * k; this.vRoul = (this.vRoul || 0) - Math.sin(r) * 0.45 * k; this.u -= Math.cos(r) * 0.7 * k; }

  // ---------------------------------------------------------------- conduite par le joueur
  maj(dt, T) {
    const av = T.has("KeyW") || T.has("KeyZ") || T.has("ArrowUp") || T.gaz > 0.1, ar = T.has("KeyS") || T.has("ArrowDown") || T.frein > 0.1;
    const lat = (T.has("KeyD") || T.has("ArrowRight") ? 1 : 0) - (T.has("KeyA") || T.has("KeyQ") || T.has("ArrowLeft") ? 1 : 0) || T.dir || 0;
    const plus = T.has("ShiftLeft") || T.has("ShiftRight"), moins = T.has("Space");
    this.t += dt;
    if (this.tourelle && this.oeil_) { const [x, y, z] = this.oeil_, c = Math.cos(this.visEl), D = this.visDist; this.pointer(dt, [x + Math.sin(this.visAz) * c * D, y + Math.cos(this.visAz) * c * D, z + Math.sin(this.visEl) * D]); }
    if (this.type === "ulm" || this.f.vol === "avion") this.majUlm(dt, (ar ? 1 : 0) - (av ? 1 : 0) || -(T.av || 0), lat, plus, moins);
    else if (this.type === "soucoupe" || this.f.vol === "helico") this.majSoucoupe(dt, T.av || (av ? 1 : 0) - (ar ? 1 : 0), lat, plus, moins);
    else if (this.type === "montgolfiere") this.majBallon(dt, plus || av ? 1 : moins || ar ? -1 : 0, lat);
    else { if (this.f.plonge) this.plonger(dt, moins ? 1 : plus ? -1 : 0); this.majSurface(dt, av, ar, lat, moins && !this.f.plonge); }
    if (this.f.course && this.f.milieu === "terre") this.sonCourse(dt, av);
    else if (!MUETS.has(this.type)) son(this.f.vol === "helico" ? 48 : this.type === "ulm" || this.f.vol ? 55 + this.gaz * 60 : 38 + Math.abs(this.u) * (this.f.milieu === "eau" ? 6 : 3.4) % 60, this.type === "ulm" || this.f.vol ? 0.03 + this.gaz * 0.05 : 0.05);
  }

  // moteur préparé : six rapports, le régime monte puis retombe à chaque passage ; l'électrique siffle sans boîte
  sonCourse(dt, gaz) {
    if (this.type === "velo_course") return;
    const U = Math.abs(this.u), V = this.f.v, e = this.type === "electrique_record", b = [0, 0.16, 0.3, 0.46, 0.64, 0.82, 1.01]; let r = 1; while (r < 6 && U > V * b[r]) r++;
    if (r !== this.rapport) { if (r > (this.rapport || 1)) this.passe = 0.12; this.rapport = r; } this.passe = Math.max(0, (this.passe || 0) - dt);
    const t = borne((U / V - b[r - 1] * 0.55) / (b[r] - b[r - 1] * 0.55), 0, 1); son(e ? 120 + U * 7 : (this.f.masse > 5000 ? 30 : 46) + t * (this.f.masse > 5000 ? 55 : 125), (gaz ? 0.075 : 0.045) * (this.passe ? 0.3 : 1), e ? 900 : 380 + t * 900);
  }

  // sous-marin : Espace plonge, Maj remonte ; il faut du fond, loin du rivage
  plonger(dt, sens) {
    const M = this.monde, fond = M.dansMer(this.x, this.y) && M.mer.distance(this.x, this.y) > 250, n = this.immersion || 0;
    if (!fond && (sens > 0 || n > 0)) { if (sens > 0 && !(this.avis > this.t)) { this.avis = this.t + 6; this.surInfo && this.surInfo("Pas assez de fond pour plonger : gagnez le large"); } sens = -1; }
    this.immersion = borne(n + sens * 2.4 * dt, 0, this.f.plonge);
    if (n < 6 && this.immersion >= 6) this.surInfo && this.surInfo("En plongée : on ne vous voit plus"); else if (n > 0 && this.immersion === 0) this.surInfo && this.surInfo("En surface");
  }

  // soucoupe : vol libre sans inertie de vent, elle flotte quand on lâche tout
  majSoucoupe(dt, avant, lat, plus, moins) {
    const F = this.f, s = this.monde.marche(this.x, this.y);
    this.u += (avant * F.v - this.u) * Math.min(1, dt * 0.9); this.cap += lat * 1.6 * dt; this.gaz = 1;
    this.vz += (((plus ? 1 : 0) - (moins ? 1 : 0)) * (F.vol ? 11 : 28) - this.vz) * Math.min(1, dt * 2.5);
    const h = this.u * dt, nx = this.x + Math.sin(this.cap) * h, ny = this.y + Math.cos(this.cap) * h;
    if (Number.isNaN(this.monde.marche(nx, ny)) || this.monde.dedansBatiment(nx, ny, this.z + 0.5)) this.u *= -0.3; else { this.x = nx; this.y = ny; }
    this.z = Math.min(this.z + this.vz * dt, 3000);
    this.auSol = !Number.isNaN(s) && this.z <= s + 0.05; if (!Number.isNaN(s) && this.z < s) { this.z = s; this.vz = Math.max(0, this.vz); }
    this.v.set(Math.sin(this.cap) * this.u, this.vz, -Math.cos(this.cap) * this.u);
    this.assiette += (-this.u / F.v * 0.35 - this.assiette) * Math.min(1, dt * 4); this.roulis += (lat * 0.35 - this.roulis) * Math.min(1, dt * 4);
    this.appliquer();
  }
  // engin chenillé : il pivote sur place, garde son élan, freine court ; le nez plonge et se lève
  majChenilles(dt, av, ar, lat, frein) {
    const F = this.f, avant = this.u, eau = this.monde.dansEau(this.x, this.y), vmax = (eau ? 5 : F.v) * (1 - 0.22 * Math.abs(lat)); this.adherent = 1;
    this.u -= 9.81 * Math.sin(this.pente || 0) * 0.35 * dt;
    if (frein) this.u -= Math.sign(this.u) * Math.min(Math.abs(this.u), 13 * dt);
    else if (av) this.u += (this.u < 0 ? 12 : F.acc * Math.max(0, 1.15 - this.u / vmax)) * dt;
    else if (ar) this.u -= (this.u > 0.3 ? 11 : F.acc * Math.max(0, 1.1 + this.u / (vmax * 0.42))) * dt;
    else this.u -= Math.sign(this.u) * Math.min(Math.abs(this.u), 3.2 * dt);
    if (this.u > vmax) this.u -= (this.u - vmax) * Math.min(1, dt * 2);
    const but = lat * (1.2 - 0.5 * Math.min(1, Math.abs(this.u) / F.v)) * (this.u < -0.6 && ar ? -1 : 1);
    this.rot = (this.rot || 0) + (but - (this.rot || 0)) * (1 - Math.exp(-dt * 7)); this.cap += this.rot * dt; this.volant = lat * 0.4;
    if (dt > 0) this.vTang = (this.vTang || 0) + borne((this.u - avant) / dt, -14, 10) * 0.055 * dt * 7;
    this.avancer(this.u * dt, dt);
  }
  majSurface(dt, av, ar, lat, frein) {
    if (this.f.chenilles) return this.majChenilles(dt, av, ar, lat, frein);
    if (this.f.saut) {                              // Espace : suspensions qui propulsent (monster truck, quad)
      if (frein && !this.bond && !this.vBond) this.vBond = this.f.saut;
      frein = false;
      if (this.vBond || this.bond) { this.vBond -= 14 * dt; this.bond = Math.max(0, (this.bond || 0) + this.vBond * dt); if (!this.bond) this.vBond = 0; }
    }
    const F = this.f, eau = F.milieu === "eau";
    let vmax = F.v, adherence = eau ? 9 : F.freins || FREINS[this.type] || 12, tenue = (F.tenue || TENUE[this.type] || 12) * (this.dope ? 1.6 : 1);
    if (!eau) {
      const s = this.monde.surface(this.x, this.y);
      if (s !== "goudron" && F.course) { vmax *= F.terre; adherence *= 0.75; tenue *= F.terre > 0.8 ? 0.85 : 0.7; }      // pneus à crampons : presque aussi vite que sur la route
      else if (s !== "goudron" && !F.toutTerrain) { vmax *= s === "herbe" ? 0.4 : 0.6; adherence *= 0.65; tenue *= 0.7; }
      if (this.monde.dansEau(this.x, this.y)) vmax = 1.5;
      this.u -= 9.81 * Math.sin(this.pente || 0) * 0.5 * dt;
    }
    if (F.glisse && this.monde.dansMer(this.x, this.y)) {                 // la pente de la vague emporte la planche
      this.u -= 9.81 * Math.sin(this.vague || 0) * F.glisse * dt;
      if (this.u > vmax + 1.5 && !this.surf) { this.surf = true; this.surInfo && this.surInfo("Vous êtes sur la vague !"); } else if (this.u < vmax) this.surf = false;
    }
    if (av && !frein) this.u += (this.u < 0 ? adherence : F.acc * Math.max(0, 1 - this.u / vmax)) * dt;
    else if (ar) this.u -= (this.u > 0.2 && !eau ? adherence : F.acc * (this.u < -vmax * 0.25 ? 0 : 0.8)) * dt;
    else this.u -= Math.sign(this.u) * Math.min(Math.abs(this.u), (eau ? 0.25 + Math.abs(this.u) * 0.25 : 0.9) * dt);
    if (frein) this.u -= Math.sign(this.u) * Math.min(Math.abs(this.u), adherence * dt);
    if (this.u > vmax) this.u -= (this.u - vmax) * Math.min(1, dt * 1.5);
    // braquage : rayon de la fiche à basse vitesse, puis limité par la tenue de route ; le volant revient plus vite qu'il ne tourne
    const U = Math.abs(this.u), vif = eau ? 2 : Math.abs(lat) < Math.abs(this.volant || 0) || lat * (this.volant || 0) < 0 ? 12 : 8;
    this.volant = (this.volant || 0) + (lat - (this.volant || 0)) * (1 - Math.exp(-dt * vif));
    let w = Math.min(U / F.rayon, eau ? 0.9 : Math.max(0.42, tenue / Math.max(1, U)));
    if (!eau) {
      if (frein && U > 5) w = Math.min(U / F.rayon, w * (F.derive ? 2.3 : 1.7));                                        // Espace en virage : l'arrière décroche, on tourne court
      this.u -= Math.sign(this.u) * Math.min(U, Math.abs(this.volant) * Math.max(0, U - 14) * 0.16 * dt);      // en grand virage, la vitesse tombe un peu
    }
    if ((this.contact = Math.max(0, (this.contact || 0) - dt)) && (av || ar)) w = Math.max(w, 0.9);      // nez contre un mur : gaz et volant suffisent à pivoter
    const sens = U > 0.3 ? Math.sign(this.u) : ar ? -1 : 1, cap0 = this.cap, libre = !this.coince(this.x, this.y);
    this.cap += this.volant * w * sens * dt;
    if (libre && this.coince(this.x, this.y)) {                    // le mur gêne la rotation : l'engin se décale un peu, sinon il garde son cap
      const c = Math.cos(this.cap), n = Math.sin(this.cap); let ok = false;
      for (const e of [0.08, -0.08, 0.2, -0.2]) if (!this.coince(this.x + c * e, this.y - n * e)) { this.x += c * e; this.y -= n * e; ok = true; break; }
      if (!ok) this.cap = cap0;
    }
    // coincé : gaz ou marche arrière sans effet pendant une seconde
    this.tCoince = !libre && (av || ar) ? (this.tCoince || 0) + dt : 0;
    if (this.tCoince > 1) { this.tCoince = 0; this.sortirDuMur(); }
    this.avancer(this.u * dt, dt);
  }

  // déjà dans un mur ou un tronc (centre, avant ou arrière) : sortie au plus près, sinon retour sur la route
  coince(x, y) {
    const dx = Math.sin(this.cap), dy = Math.cos(this.cap), l = this.f.l * 0.8;
    for (const L of [this.f.L, -this.f.L]) for (const t of [0, l, -l]) if (this.bloque(x + dx * L + dy * t, y + dy * L - dx * t)) return true;
    return this.bloque(x, y);
  }
  sortirDuMur(route = false) {
    if (!route) for (let r = 0.2; r < 9; r += r < 1.6 ? 0.2 : 0.5) for (let k = 0; k < 16; k++) {
      const a = this.cap + k * Math.PI / 8, x = this.x + Math.sin(a) * r, y = this.y + Math.cos(a) * r;
      if (!this.coince(x, y)) { this.x = x; this.y = y; this.u = 0; return; }
    }
    const R = this.monde.routePres && this.f.milieu !== "eau" && this.monde.routePres(this.x, this.y, 150);
    if (R) { this.monde.aAltitude(R[3] + 1, () => this.placer(R[0], R[1], R[2])); this.surInfo && this.surInfo("Véhicule coincé : remis sur la route"); }
  }

  avancer(d, dt) {
    // le décor cassable cède si l'élan suffit (panneau, barrière, arbuste…)
    if (this.f.masse && Math.abs(this.u) > 1.2 && this.monde.percuter) {
      const u = Math.sign(this.u) * this.monde.percuter(this.x + Math.sin(this.cap) * d, this.y + Math.cos(this.cap) * d, this.cap, this.f.L + this.f.l * 0.6 + 0.2, this.f.l * 1.4, Math.abs(this.u), this.f.masse, this.actif);
      d *= u / this.u; this.u = u;
    }
    const dx = Math.sin(this.cap), dy = Math.cos(this.cap), s = Math.sign(d) || 1, L = this.f.L * s, l = this.f.l * 0.8;
    const nx = this.x + dx * d, ny = this.y + dy * d;
    const choc = d !== 0 && (this.bloque(nx + dx * L, ny + dy * L) || this.bloque(nx + dx * L + dy * l, ny + dy * L - dx * l) || this.bloque(nx + dx * L - dy * l, ny + dy * L + dx * l));
    if (choc) this.contact = 0.35;
    if (choc) {                                    // on racle le mur et on continue de côté, au lieu de rebondir
      let passe = false;
      for (const e of [0.25, -0.25, 0.55, -0.55, 0.95, -0.95]) {
        const a = this.cap + e, q = d * Math.cos(e) * 0.85, X = this.x + Math.sin(a) * q, Y = this.y + Math.cos(a) * q;
        if (this.bloque(X + dx * L, Y + dy * L) || this.bloque(X + dx * L + dy * l, Y + dy * L - dx * l) || this.bloque(X + dx * L - dy * l, Y + dy * L + dx * l)) continue;
        this.x = X; this.y = Y; this.u *= 1 - Math.min(0.5, dt * (0.6 + Math.abs(e) * 2)); passe = true;
        const c = this.cap; this.cap += Math.sign(e) * s * Math.min(Math.abs(e), 1.6 * dt); if (this.coince(X, Y)) this.cap = c;      // le nez s'aligne sur le mur
        break;
      }
      if (!passe && (Math.abs(this.u) < 8 || !this.bloque(nx + dx * L, ny + dy * L))) {            // seul un coin accroche : l'engin s'en écarte sans s'arrêter
        const g = this.bloque(nx + dx * L - dy * l, ny + dy * L + dx * l), dr = this.bloque(nx + dx * L + dy * l, ny + dy * L - dx * l), k = (g ? 1 : -1) * Math.min(0.12, 2.2 * dt), X = this.x + dy * k, Y = this.y - dx * k;
        if (g !== dr && !this.bloque(X, Y) && !this.bloque(X + dy * l * (g ? 1 : -1), Y - dx * l * (g ? 1 : -1))) { this.x = X; this.y = Y; this.u = Math.sign(this.u) * Math.max(Math.min(Math.abs(this.u), 2.5), Math.abs(this.u) * (1 - Math.min(0.5, dt * 2.5))); passe = true; }
      }
      if (!passe) this.u *= this.f.glisseMur || Math.abs(this.u) < 3 ? Math.exp(-dt * 14) : -0.2;
    } else { this.x = nx; this.y = ny; }
    this.v.set(dx * this.u, 0, -dy * this.u);
    this.poser(dt);
    return !choc;
  }

  majUlm(dt, tangage, lat, plus, moins) {
    const F = this.f, s = this.monde.marche(this.x, this.y);
    this.gaz = borne(this.gaz + ((plus ? 0.6 : 0) - (moins ? 0.8 : 0)) * dt, 0, 1);
    const P = F.pousse || 5.2; this.u += (this.gaz * P - P * (this.u / F.v) ** 2 - (this.auSol ? (moins ? 6 : 0.4) * Math.min(1, this.u) : 9.81 * Math.sin(this.assiette))) * dt;
    this.u = Math.max(0, this.u);
    const porte = this.u > F.decollage;
    if (this.auSol) {
      this.cap += lat * borne(this.u / 6, 0, 0.8) * dt;
      this.assiette += ((this.pente || 0) - this.assiette) * Math.min(1, dt * 4); this.roulis *= Math.exp(-dt * 4);
      if (porte && tangage > 0) { this.auSol = false; this.assiette = 0.12; this.vz = 1; }
    } else {
      const A = F.agile || 1; this.roulis += (lat * (A > 1 ? 1.1 : 0.75) - this.roulis) * Math.min(1, dt * (A > 1 ? 3.2 : 1.8));      // avions de guerre : plus vifs
      // décrochage : le nez tombe tant que la vitesse manque
      this.assiette += ((porte ? tangage * (A > 1 ? Math.min(0.85, P / 20) : 0.42) + 0.02 : -0.45) - this.assiette) * Math.min(1, dt * (porte ? (A > 1 ? 2.4 : 1.4) : 0.9));
      this.cap += (9.81 * Math.tan(this.roulis) * A / Math.max(12, this.u)) * dt;
      this.vz = this.u * Math.sin(this.assiette) - (porte ? 0.6 : 3.5);
    }
    const h = this.u * Math.cos(this.assiette) * dt, nx = this.x + Math.sin(this.cap) * h, ny = this.y + Math.cos(this.cap) * h;
    if (Number.isNaN(this.monde.marche(nx, ny)) || this.monde.dedansBatiment(nx, ny, this.z + 0.5) || (this.auSol && this.bloque(nx, ny))) {
      this.u = 0; this.cap += Math.PI; this.surInfo && this.surInfo("Demi-tour ! On ne passe pas.");
      if (!this.auSol) this.u = F.decollage + 4;
    } else { this.x = nx; this.y = ny; }
    if (this.auSol) { if (!Number.isNaN(s)) this.z = s; this.poser(dt); return; }
    this.z += this.vz * dt;
    if (!Number.isNaN(s) && this.z <= s) {
      this.z = s; this.auSol = true;
      if (this.vz < -4) { this.u *= 0.3; this.surInfo && this.surInfo("Atterrissage un peu rude… Le train a tenu !"); }
      else this.surInfo && this.surInfo("Posé en douceur");
    }
    this.v.set(Math.sin(this.cap) * this.u, this.vz, -Math.cos(this.cap) * this.u);
    this.appliquer();
  }

  majBallon(dt, montee, lat) {
    this.vz += ((montee > 0 ? 3.5 : montee < 0 ? -3 : this.auSol ? 0 : -0.15) - this.vz) * Math.min(1, dt * 0.7);
    const s = this.monde.marche(this.x, this.y), h = Number.isNaN(s) ? 100 : this.z - s;
    this.auSol = h < 0.05 && this.vz <= 0.05;
    const [vx, vy] = this.auSol ? [0, 0] : vent(h), nx = this.x + vx * dt, ny = this.y + vy * dt;
    if (!Number.isNaN(this.monde.marche(nx, ny)) && !this.monde.dedansBatiment(nx, ny, this.z)) { this.x = nx; this.y = ny; }
    this.cap += lat * 0.5 * dt;
    this.z += this.vz * dt;
    const bas = this.monde.marche(this.x, this.y);
    if (!Number.isNaN(bas) && this.z <= bas) { this.z = bas; if (this.vz < 0) this.vz = 0; }
    this.u = Math.hypot(vx, vy); this.v.set(vx, this.vz, -vy);
    this.assiette = Math.sin(this.t * 0.7) * 0.012; this.roulis = Math.cos(this.t * 0.55) * 0.012;
    this.appliquer();
  }

  // ---------------------------------------------------------------- pose sur le sol ou l'eau
  poser(dt, net = false) {
    const F = this.f, dx = Math.sin(this.cap), dy = Math.cos(this.cap), k = net ? 1 : Math.min(1, dt * 10);
    if (F.milieu === "eau") {
      const n = this.monde.niveauEau(this.x, this.y);
      if (!Number.isNaN(n)) this.z += (n - (this.immersion || 0) + Math.sin(this.t * 1.3) * 0.03 - this.z) * k;
      this.vague = this.gite = 0;
      if (this.monde.dansMer(this.x, this.y)) {                              // la coque épouse la houle
        const S = (a, b) => this.monde.mer.surface(this.x + dx * a + dy * b, this.y + dy * a - dx * b);
        this.vague = Math.atan((S(F.L, 0) - S(-F.L, 0)) / (2 * F.L)); this.gite = Math.atan((S(0, -F.l) - S(0, F.l)) / (2 * F.l)) * 0.7;
      }
      this.assiette = this.vague + Math.sin(this.t * 1.1) * 0.012 + borne(this.u * 0.008, 0, 0.1); this.roulis = this.gite + Math.sin(this.t * 0.9) * 0.02 + (this.volant || 0) * Math.min(0.12, Math.abs(this.u) * 0.012);
    } else {
      const M = (a, b) => this.monde.marche(this.x + dx * a + dy * b, this.y + dy * a - dx * b), e = F.L * 0.65, w = Math.max(0.4, F.l * 0.8);
      const za = M(e, 0), zb = M(-e, 0), zd = M(0, w), zg = M(0, -w), zc = M(0, 0);
      if ([za, zb, zd, zg, zc].some(Number.isNaN)) return this.appliquer();
      this.z += (Math.max(zc, (za + zb) / 2) - this.z) * k;
      this.pente = Math.atan((za - zb) / (2 * e));
      this.assiette += (this.pente - this.assiette) * k;
      const penche = this.type === "velo" || this.type === "mobylette" || F.deuxRoues ? (this.volant || 0) * Math.min(0.35, Math.abs(this.u) * 0.05) : -(this.volant || 0) * Math.min(0.05, Math.abs(this.u) * 0.003) * (F.molle || 1);
      this.roulis += (borne(Math.atan((zg - zd) / (2 * w)), -0.4, 0.4) + penche - this.roulis) * k;
    }
    this.appliquer();
  }
  appliquer() {
    this.objet.position.set(this.x, this.z + (this.bond || 0), -this.y);
    this.objet.rotation.set(this.assiette + borne((this.vBond || 0) * 0.03, -0.25, 0.3) + (this.sTang || 0), -this.cap, -this.roulis + (this.sRoul || 0));
    if (this.gyros) this.gyros.forEach((m, k) => { m.visible = !!this.urgence && Math.floor(performance.now() / 110) % 6 < 5 && Math.floor(performance.now() / 330) % 2 === k; });
    if (this.pilote) this.pilote.visible = this.occupe && !(this.actif && this.vue === 1);
    if (this.roues) rouler(this);
    if (this.tournants && (this.occupe || this.actif) && !this.epave) for (const m of this.tournants) { if (m.userData.rotor) m.rotation.y += m.userData.rotor; else m.rotation.z += 0.9 + this.gaz * 1.3; }
    if (this.rotor && !this.epave) this.rotor.rotation.y += 0.7;
    if (this.helice) this.helice.rotation.z += this.occupe ? 0.9 + this.gaz * 2 : 0;
  }

  // ---------------------------------------------------------------- caméra : poursuite ou à bord
  // engin à tourelle : le regard est indépendant de la caisse, c'est lui qui commande le canon
  cameraTir(cam, dt) {
    const F = this.f, T = F.tourelle, a = this.visAz, e = this.visEl, c = Math.cos(e), M = this.monde, s = (this.recule || 0) ** 3 * 0.012 * Math.sin(this.t * 70);
    cam.quaternion.setFromEuler(_eu.set(e + s, -a, 0, "YXZ"));
    if (this.vue === 1 || this.loupe) {
      _va.set(...T.oeil).applyQuaternion(_qb.setFromAxisAngle(_Y, this.tourelle.rotation.y)); _va.x += T.x || 0; _va.y += T.y; _va.z += T.z; _va.applyQuaternion(_qa.setFromEuler(this.objet.rotation)); cam.position.copy(this.objet.position).add(_va); this.camInit = false;
    } else {
      let r = F.recul; const pt = (k) => [this.x - Math.sin(a) * c * k, this.y - Math.cos(a) * c * k, this.z + F.haut - Math.sin(e) * k];
      for (let k = 2; k <= F.recul; k += 1.2) { const [x, y, z] = pt(k); if (M.dedansBatiment(x, y, z)) { r = Math.max(2, k - 1.2); break; } }
      this.recul_ = this.camInit ? this.recul_ + (r - this.recul_) * Math.min(1, dt * (r < this.recul_ ? 14 : 3)) : r; this.camInit = true;
      const [x, y, z] = pt(this.recul_), sol = M.marche(x, y); cam.position.set(x, Number.isNaN(sol) ? z : Math.max(z, sol + 0.8), -y);
    }
    if (this.immersion) { const n = M.niveauEau(cam.position.x, -cam.position.z); if (!Number.isNaN(n)) cam.position.y = Math.max(cam.position.y, n + 1.8); }      // périscope
    this.oeil_ = [cam.position.x, -cam.position.z, cam.position.y];
  }
  camera(cam, dt, regard = 0, tangage = 0) {
    if (this.tourelle) return this.cameraTir(cam, dt);
    const F = this.f;
    if (this.vue === 0) {
      const c = this.cap + regard, r = F.recul, p = new THREE.Vector3(this.x - Math.sin(c) * r, this.z + F.haut - tangage * r * 0.6, -(this.y - Math.cos(c) * r));
      const s = this.monde.marche(p.x, -p.z);
      if (!Number.isNaN(s)) p.y = Math.max(p.y, s + 0.8);
      this.camPos.lerp(p, this.camInit ? 1 - Math.exp(-dt * 9) : 1); this.camInit = true;
      cam.position.copy(this.camPos);
      cam.lookAt(new THREE.Vector3(this.x + Math.sin(this.cap) * 2, this.z + F.haut * 0.5, -(this.y + Math.cos(this.cap) * 2)));
    } else {
      const q = new THREE.Quaternion().setFromEuler(this.objet.rotation);
      cam.position.set(...F.oeil).applyQuaternion(q).add(this.objet.position);
      cam.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(tangage, regard * -1, 0, "YXZ")));
    }
  }

  // repousse un piéton hors du véhicule : nouvelle position, ou null s'il ne le touche pas
  repousser(x, y, r) {
    const dx = x - this.x, dy = y - this.y, l = this.f.l + r, L = this.f.L + r;
    if (Math.abs(dx) > L + l || Math.abs(dy) > L + l) return null;
    const s = Math.sin(this.cap), c = Math.cos(this.cap), le = dx * s + dy * c, cote = dx * c - dy * s;
    if (Math.abs(le) >= L || Math.abs(cote) >= l) return null;
    if (L - Math.abs(le) < l - Math.abs(cote)) { const e = (le < 0 ? -L : L) - le; return [x + s * e, y + c * e]; }
    const e = (cote < 0 ? -l : l) - cote; return [x + c * e, y - s * e];
  }

  // point où descendre : à gauche du véhicule, ou la rive la plus proche pour un bateau
  sortie() {
    if (this.f.milieu === "eau" && this.monde.dansMer(this.x, this.y)) return [this.x - Math.cos(this.cap) * (this.f.l + 0.8), this.y + Math.sin(this.cap) * (this.f.l + 0.8)];      // en mer, on plonge
    if (this.f.milieu !== "eau") { const d = this.f.l + 0.9; return [this.x - Math.cos(this.cap) * d, this.y + Math.sin(this.cap) * d]; }
    for (let r = 2; r < 120; r += 2) for (let a = 0; a < 6.28; a += 0.4) {
      const x = this.x + Math.cos(a) * r, y = this.y + Math.sin(a) * r;
      if (!Number.isNaN(this.monde.marche(x, y)) && Number.isNaN(this.monde.niveauEau(x, y))) return [x, y];
    }
    return [this.x, this.y];
  }

  // ---------------------------------------------------------------- conduite seule
  majSeul(dt, gene) { return this.monde.aAltitude(this.z, () => this.conduire(dt, gene)); }      // sur un pont haut, on y reste
  conduire(dt, gene) {
    this.t += dt;
    if (this.glisse) return this.glisser(dt);
    if (this.immersion && !this.hostile) this.immersion = Math.max(0, this.immersion - 2.4 * dt);      // livré à lui-même, il refait surface
    if (this.commande) return this.commande(dt);
    if (!this.occupe) { if (this.f.milieu === "eau") this.poser(dt); return true; }
    if (this.route) return this.suivreRoute(dt, gene);
    if (this.f.milieu === "eau") return this.flaner(dt, gene);
    if (this.f.milieu === "air") return this.planer(dt);
    return true;
  }
  // véhicule heurté : il part en glissade puis s'arrête
  glisser(dt) {
    // pneus en travers : freinent fort de côté, peu dans l'axe ; la caisse tourne sans entrer dans un mur
    const g = this.glisse, nx = this.x + g.x * dt, ny = this.y + g.y * dt, s = Math.sin(this.cap), c = Math.cos(this.cap);
    if (this.bloque(nx + Math.sign(g.x) * this.f.l * 0.8, ny + Math.sign(g.y) * this.f.l * 0.8) || this.bloque(nx, ny)) { g.x *= -0.2; g.y *= -0.2; g.w *= 0.5; } else { this.x = nx; this.y = ny; }
    const cap = this.cap; this.cap += g.w * dt; if (g.w && this.coince(this.x, this.y) ) { this.cap = cap; g.w = 0; }
    const frein = (v, a) => Math.sign(v) * Math.max(0, Math.abs(v) - a * dt), u = frein(g.x * s + g.y * c, 3.5), t = frein(g.x * c - g.y * s, 7);
    g.x = u * s + t * c; g.y = u * c - t * s; g.w = frein(g.w * Math.exp(-dt * 1.5), 1.2); this.u = 0;
    if (Math.hypot(g.x, g.y) < 0.2 && Math.abs(g.w) < 0.1) this.glisse = null;
    this.poser(dt);
    return true;
  }
  suivreRoute(dt, gene) {
    const R = this.route, V = Math.min(this.serre ? 2.5 : 99, this.vCroisiere * (this.virage || 1));     // serre : on laisse passer les secours
    this.u += borne((gene ? 0 : V) - this.u, -7 * dt, this.f.acc * 0.6 * dt);
    if (this.u < 0.02) { this.u = 0; this.v.set(0, 0, 0); return true; }
    R.avancer(this.u * dt);
    const [cx, cy, cap] = R.point(this.urgence ? 0 : this.serre ? (R.rue.l || 4) / 2 + 0.4 : Math.max(1, Math.min(1.7, (R.rue.l || 4) / 4)));
    if (Number.isNaN(this.monde.marche(cx, cy))) return false;          // hors des dalles chargées
    const e = ecartAngle(cap, this.cap), w = Math.min(1, dt * Math.max(1.5, this.u * 0.6));
    this.virage = borne(1.15 - Math.abs(e) * 1.3, 0.3, 1);
    this.cap += e * w; this.volant = borne(e * 2, -1, 1);
    const k = Math.min(1, dt * Math.max(3, this.u));
    this.x += (cx - this.x) * k; this.y += (cy - this.y) * k;
    this.poser(dt);
    return true;
  }
  flaner(dt, gene) {
    const F = this.f;
    this.but = this.but ?? this.cap;
    if ((this.attend -= dt) < 0) {
      this.attend = 0.6;
      // en mer, on reste au large des baigneurs
      const libre = (c) => { for (const d of [this.f.L + 2, this.f.L + 7]) { const qx = this.x + Math.sin(c) * d * (F.flane ? 2 : 1), qy = this.y + Math.cos(c) * d * (F.flane ? 2 : 1); if (this.bloque(qx, qy) || (this.monde.dansMer(qx, qy) && this.monde.mer.distance(qx, qy) < 235)) return false; } return true; };
      this.barree = !libre(this.but);
      if (this.barree) for (let k = 1; k < 13; k++) { const c = this.cap + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5; if (libre(c)) { this.but = c; this.barree = false; break; } }
      else if (Math.random() < 0.1) this.but += (Math.random() - 0.5) * 0.6;
    }
    this.u += borne((gene || this.barree ? 0 : F.flane && this.monde.dansMer(this.x, this.y) ? F.flane : Math.min(3.5, F.v * 0.45)) - this.u, -(F.flane || 1) * dt, Math.max(0.5, F.acc * 0.3) * dt);
    const e = ecartAngle(this.but, this.cap);
    this.volant = borne(e, -1, 1); this.cap += this.volant * Math.min(0.5, (this.u + 0.4) / this.f.rayon) * dt;
    const nx = this.x + Math.sin(this.cap) * this.u * dt, ny = this.y + Math.cos(this.cap) * this.u * dt;
    if (this.u > 0.01) { this.x = nx; this.y = ny; }
    this.poser(dt);
    return !Number.isNaN(this.monde.niveauEau(this.x, this.y));
  }
  planer(dt) {
    const s = this.monde.marche(this.x, this.y);
    if (Number.isNaN(s)) return false;
    this.auSol = false;
    if (this.type === "ulm" || this.f.vol) {
      const V = this.f.passe || 26; this.u = V; this.gaz = 0.6; this.cap += this.tour * dt; this.roulis += (Math.atan(this.tour * V / 9.81) - this.roulis) * Math.min(1, dt);
      this.x += Math.sin(this.cap) * V * dt; this.y += Math.cos(this.cap) * V * dt; if (this.f.vol === "helico") this.assiette = -0.08;
    } else { const [vx, vy] = vent(this.z - s); this.x += vx * dt; this.y += vy * dt; this.u = Math.hypot(vx, vy); this.roulis = Math.sin(this.t * 0.6) * 0.012; }
    this.z += borne(s + this.altitude - this.z, -2.5, 2.5) * dt;
    this.appliquer();
    return true;
  }
}

// ------------------------------------------------------------------ parcours le long des rues (BD TOPO, extrémités communes)
export const ROULABLE = new Set(["Route à 1 chaussée", "Route à 2 chaussées", "Rond-point", "Bretelle", "Route empierrée"]);
export class Parcours {
  constructor(dalles, rue, i, sens, permis) { Object.assign(this, { dalles, rue, i, sens, permis, d: 0 }); }
  bout() { const p = this.rue.p, j = this.i + this.sens; return j >= 0 && j < p.length ? [p[this.i], p[j]] : null; }
  avancer(d) {
    this.d += d;
    for (let garde = 0; garde < 40; garde++) {
      const b = this.bout();
      if (!b) { this.suivante(); continue; }
      const L = Math.hypot(b[1][0] - b[0][0], b[1][1] - b[0][1]);
      if (this.d <= L) return;
      this.d -= L; this.i += this.sens;
      if (!this.bout()) this.suivante();
    }
  }
  suivante() {
    const e = this.rue.p[this.i], choix = [];
    for (const r of this.dalles.ruesPres(e[0], e[1])) {
      if (r === this.rue || !this.permis(r)) continue;
      const n = r.p.length - 1, pres = (q) => Math.abs(q[0] - e[0]) < 2 && Math.abs(q[1] - e[1]) < 2;
      if (pres(r.p[0])) choix.push([r, 0, 1]); else if (pres(r.p[n])) choix.push([r, n, -1]);
    }
    if (choix.length) [this.rue, this.i, this.sens] = choix[Math.floor(Math.random() * choix.length)];
    else this.sens = -this.sens;                    // impasse : demi-tour
  }
  // position décalée à droite de l'axe, et cap
  point(droite) {
    const b = this.bout();
    if (!b) return [this.rue.p[this.i][0], this.rue.p[this.i][1], 0];
    const dx = b[1][0] - b[0][0], dy = b[1][1] - b[0][1], L = Math.hypot(dx, dy) || 1, t = this.d / L;
    return [b[0][0] + dx * t + (dy / L) * droite, b[0][1] + dy * t - (dx / L) * droite, Math.atan2(dx, dy)];
  }
  // au hasard autour d'un point, entre deux distances ; null si rien de convenable
  static hasard(dalles, x, y, r0, r1, permis) {
    const a = Math.random() * 6.283, r = r0 + Math.random() * (r1 - r0), px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    let mieux = null, dm = 40 * 40;
    for (const rue of dalles.ruesPres(px, py)) {
      if (!permis(rue)) continue;
      for (let i = 0; i < rue.p.length - 1; i++) {
        const q = rue.p[i], mx = (q[0] + rue.p[i + 1][0]) / 2, my = (q[1] + rue.p[i + 1][1]) / 2, d = (mx - px) ** 2 + (my - py) ** 2;
        if (d < dm && Math.hypot(mx - x, my - y) > r0 * 0.8) { dm = d; mieux = [rue, i]; }
      }
    }
    if (!mieux) return null;
    const sens = Math.random() < 0.5 ? 1 : -1, P = new Parcours(dalles, mieux[0], sens > 0 ? mieux[1] : mieux[1] + 1, sens, permis);
    const b = P.bout(); P.d = Math.hypot(b[1][0] - b[0][0], b[1][1] - b[0][1]) / 2;
    return P;
  }
}
// Trajet imposé (secours, police) : une seule ligne brisée, s'arrête au bout
export class Trajet extends Parcours {
  constructor(p, l = 5) { super(null, { p, l }, 0, 1, () => true); const n = p.length; this.capFin = n > 1 ? Math.atan2(p[n - 1][0] - p[n - 2][0], p[n - 1][1] - p[n - 2][1]) : 0; }
  suivante() { this.fini = true; this.d = 0; }
  avancer(d) { if (!this.fini) super.avancer(d); }
  point(droite) { if (this.bout()) return super.point(droite); const q = this.rue.p[this.rue.p.length - 1]; return [q[0], q[1], this.capFin]; }
  reste() { let r = -this.d; for (let k = this.i; k < this.rue.p.length - 1; k++) r += Math.hypot(this.rue.p[k + 1][0] - this.rue.p[k][0], this.rue.p[k + 1][1] - this.rue.p[k][1]); return Math.max(0, r); }
}
// Plus courts chemins par les routes des dalles chargées, depuis tous les carrefours jusqu'au point (x, y)
export class Reseau {
  constructor(dalles, x, y) {
    const rues = new Set(), cle = (q) => Math.round(q[0]) + "," + Math.round(q[1]);
    for (const d of dalles.d.values()) if (d.json && d.json.rues) for (const r of d.json.rues) if (ROULABLE.has(r.nat) && r.p.length > 1) rues.add(r);
    let dm = 120, but = null;
    const noeuds = new Map(), lier = (a, b, L, pts) => { if (!noeuds.has(a)) noeuds.set(a, []); noeuds.get(a).push([b, L, pts]); };
    for (const r of rues) {
      let L = 0;
      for (let i = 0; i < r.p.length - 1; i++) {
        const [ax, ay] = r.p[i], dx = r.p[i + 1][0] - ax, dy = r.p[i + 1][1] - ay, l = Math.hypot(dx, dy) || 1e-6;
        const t = borne(((x - ax) * dx + (y - ay) * dy) / (l * l), 0, 1), d = Math.hypot(x - ax - dx * t, y - ay - dy * t);
        if (d < dm) { dm = d; but = { r, i, p: [ax + dx * t, ay + dy * t] }; }
        L += l;
      }
      const a = cle(r.p[0]), b = cle(r.p[r.p.length - 1]);
      lier(a, b, L, r.p); lier(b, a, L, [...r.p].reverse());
    }
    this.noeuds = new Map();         // carrefour -> { p, d (m jusqu'au but), pts (jusqu'au carrefour suivant), vers }
    if (!but) return;
    this.but = but.p;
    const long = (P) => P.reduce((s, q, k) => s + (k ? Math.hypot(q[0] - P[k - 1][0], q[1] - P[k - 1][1]) : 0), 0), file = [];
    const voir = (k, p, d, pts, vers) => { const n = this.noeuds.get(k); if (!n || d < n.d) { this.noeuds.set(k, { p, d, pts, vers }); file.push([d, k]); } };
    const A = [...but.r.p.slice(0, but.i + 1), but.p], B = [...but.r.p.slice(but.i + 1).reverse(), but.p];
    voir(cle(A[0]), A[0], long(A), A, null); voir(cle(B[0]), B[0], long(B), B, null);
    while (file.length) {
      let m = 0; for (let k = 1; k < file.length; k++) if (file[k][0] < file[m][0]) m = k;
      const [d, k] = file[m]; file[m] = file[file.length - 1]; file.pop();
      if (d > this.noeuds.get(k).d || d > 1500) continue;
      for (const [b, L, pts] of noeuds.get(k) || []) voir(b, pts[pts.length - 1], d + L, [...pts].reverse(), k);
    }
  }
  chemin(k) { const pts = []; for (let n = this.noeuds.get(k); n; n = n.vers && this.noeuds.get(n.vers)) pts.push(...(pts.length ? n.pts.slice(1) : n.pts)); return pts; }
  // départ hors de vue du joueur, à une distance de route raisonnable
  depart(jx, jy, d0, d1) {
    const l = [...this.noeuds].filter(([, n]) => n.d > d0 && n.d < d1 && Math.hypot(n.p[0] - jx, n.p[1] - jy) > d0 * 0.6);
    const m = l.length ? l[Math.floor(Math.random() * l.length)] : [...this.noeuds].sort((a, b) => b[1].d - a[1].d)[0];
    return m && m[1].d > 40 ? this.chemin(m[0]) : null;
  }
  // du point de la route où se trouve le véhicule (et non du carrefour voisin, qui le ferait revenir sur ses pas) jusqu'au but
  depuis(x, y) {
    let m = null, cm = Infinity;
    for (const n of this.noeuds.values()) {
      if (Math.hypot(n.p[0] - x, n.p[1] - y) > 1500) continue;
      let s = 0;
      for (let i = 0; i < n.pts.length - 1; i++) {
        const [ax, ay] = n.pts[i], dx = n.pts[i + 1][0] - ax, dy = n.pts[i + 1][1] - ay, l = Math.hypot(dx, dy) || 1e-6;
        const u = borne(((x - ax) * dx + (y - ay) * dy) / (l * l), 0, 1), e = Math.hypot(x - ax - dx * u, y - ay - dy * u), c = e * 1.6 + n.d - s - u * l;
        if (e < 260 && c < cm) { cm = c; m = { n, i, u: u * l }; }
        s += l;
      }
    }
    if (!m) return null;
    const pts = [...m.n.pts.slice(m.i), ...(m.n.vers ? this.chemin(m.n.vers).slice(1) : [])]; let r = m.u + 9;        // on rejoint l'axe un peu plus loin, pas de côté
    while (pts.length > 2) { const l = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]); if (l > r) break; r -= l; pts.shift(); }
    const [a, b] = pts, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-6, u = Math.min(1, r / l); pts[0] = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    return Math.hypot(pts[0][0] - x, pts[0][1] - y) > 1 ? [[x, y], ...pts] : pts;
  }
}
export { OUBLI };
