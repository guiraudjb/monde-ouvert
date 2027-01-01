// Véhicules du pays : vignes, élevage, forêt, lait, neige, huîtres, vacances. Formes calculées, roues à part qui tournent et braquent.
import * as THREE from "../vendor/three.module.min.js";
const VITRE = 0x2b3a42, NOIR = 0x1c1d1f, PHARE = 0xf4f0d8, FEU = 0x9c1f1a, ALU = 0xb9bdc0, CREME = 0xf1efe6, Q = Math.PI / 2;
// cabine de camion aux arêtes adoucies, posée à partir de z0 (nez) ; h : hauteur du toit
function cabine(f, c, z0, h, l = 2.25) {
  f.doux([[z0, 0.55], [z0 - 0.02, 1.45], [z0 + 0.22, h], [z0 + 1.75, h], [z0 + 1.75, 0.55]], l, c, 0.09)
    .profil([[z0 + 0.03, 1.5], [z0 + 0.2, h - 0.22], [z0 + 0.26, h - 0.22], [z0 + 0.1, 1.5]], l - 0.3, VITRE, { z: -0.03 })
    .profil([[z0 + 0.35, 1.45], [z0 + 0.47, h - 0.24], [z0 + 1.35, h - 0.24], [z0 + 1.35, 1.45]], l + 0.02, VITRE)
    .boite(l - 0.5, 0.34, 0.05, NOIR, { y: 1.05, z: z0 - 0.04 }).boite(l + 0.04, 0.24, 0.3, 0x3a3d40, { y: 0.6, z: z0 + 0.1 });
  for (const s of [-1, 1]) f.boite(0.34, 0.17, 0.05, PHARE, { x: s * (l / 2 - 0.3), y: 0.82, z: z0 - 0.06 }).boite(0.08, 0.42, 0.2, NOIR, { x: s * (l / 2 + 0.17), y: 1.85, z: z0 + 0.3 }).boite(0.02, 0.05, 0.18, NOIR, { x: s * (l / 2 + 0.02), y: 1.35, z: z0 + 1.2 })
    .boite(0.3, 0.06, 0.45, NOIR, { x: s * (l / 2 - 0.1), y: 0.45, z: z0 + 1.2 });
  return f;
}
const arriere = (f, l, z, y = 0.75) => { for (const s of [-1, 1]) f.boite(0.3, 0.15, 0.05, FEU, { x: s * l, y, z }); return f.boite(0.5, 0.11, 0.05, 0xf2f2ec, { y: y - 0.05, z }).boite(l * 2 + 0.3, 0.1, 0.08, ALU, { y: y - 0.22, z: z - 0.03 }); };
const gardeBoue = (f, x, z, r, c, l = 0.34) => { for (let k = 0; k < 14; k++) { const a = 0.15 + (k / 13) * 2.5, A = z < 0 ? Math.PI - a - 0.2 : a; f.boite(l, 0.02, r * 0.25, c, { x, y: r + Math.sin(A) * (r + 0.05), z: z + Math.cos(A) * (r + 0.05), rx: Q - A }); } return f; };

export const FORMES = {
  // tracteur haut sur pattes qui passe par-dessus les rangs
  enjambeur: (f, c) => {
    for (const s of [-1, 1]) { f.doux([[-1.55, 1.25], [-1.55, 1.55], [1.55, 1.55], [1.55, 1.25]], 0.3, c, 0.04, { x: s * 0.82 }); for (const z of [-1.25, 1.25]) f.boite(0.17, 1.0, 0.2, 0x3a3d40, { x: s * 0.82, y: 0.95, z }).tube(0.05, 0.05, 0.8, ALU, { x: s * 0.7, y: 1.05, z }, 8);
      f.boite(0.5, 0.6, 1.3, CREME, { x: s * 1.0, y: 1.9, z: 0.75 }).tube(0.05, 0.05, 1.3, ALU, { x: s * 0.62, y: 0.85, z: 1.75 }, 6); for (let k = 0; k < 4; k++) f.boite(0.1, 0.07, 0.1, NOIR, { x: s * 0.55, y: 0.5 + k * 0.28, z: 1.75 }); }
    f.doux([[-1.55, 1.6], [-1.5, 2.15], [-0.55, 2.25], [-0.55, 1.6]], 1.5, c, 0.06).boite(0.9, 0.3, 0.04, NOIR, { y: 1.88, z: -1.56 }).boite(1.95, 0.12, 2.9, 0x3a3d40, { y: 1.58 })
      .doux([[-0.6, 1.65], [-0.45, 3.15], [0.75, 3.15], [0.8, 1.65]], 1.25, VITRE, 0.05).doux([[-0.6, 3.12], [-0.55, 3.28], [0.85, 3.28], [0.9, 3.12]], 1.4, c, 0.05);
    for (const x of [-0.63, 0.63]) for (const z of [-0.52, 0.78]) f.boite(0.06, 1.5, 0.06, NOIR, { x, y: 2.4, z, rx: z < 0 ? 0.1 : 0.03 });
    for (const s of [-1, 1]) f.boite(0.2, 0.12, 0.05, PHARE, { x: s * 0.6, y: 3.08, z: -0.64 }).boite(0.2, 0.1, 0.05, FEU, { x: s * 0.95, y: 1.45, z: 1.58 }).boite(0.04, 0.04, 0.5, NOIR, { x: s * 1.0, y: 0.95, z: -1.55, rx: 0.9 });
    return f.tube(0.07, 0.07, 0.18, 0xf29a1c, { y: 3.37, z: 0.6 }, 8);
  },
  betaillere: (f, c) => {
    cabine(f, c, -3.5, 2.45); f.boite(0.9, 0.24, 6.6, NOIR, { y: 0.72, z: 0.1 }).boite(2.3, 0.14, 5.2, 0x4a4d50, { y: 0.98, z: 0.95 });
    for (const s of [-1, 1]) {        // ridelles ajourées
      for (let k = 0; k < 7; k++) f.boite(0.07, 1.95, 0.09, ALU, { x: s * 1.12, y: 2.0, z: -1.6 + k * 0.85 });
      for (const [y, h] of [[1.3, 0.5], [1.84, 0.3], [2.24, 0.24], [2.6, 0.24]]) f.boite(0.04, h, 5.15, y < 1.5 ? c : 0x9a7a50, { x: s * 1.1, y, z: 0.95 });
      f.boite(0.05, 0.28, 2.2, 0x55585b, { x: s * 1.05, y: 0.68, z: 0.35 });
    }
    f.boite(2.2, 1.9, 0.06, 0x9a7a50, { y: 2.0, z: -1.62 }).boite(2.2, 1.9, 0.08, 0x8a6a42, { y: 2.0, z: 3.5 }).doux([[-1.68, 2.94], [-1.6, 3.06], [3.5, 3.06], [3.58, 2.94]], 2.34, CREME, 0.03);
    for (let k = 0; k < 6; k++) f.boite(1.9, 0.05, 0.05, ALU, { y: 1.25 + k * 0.3, z: 3.56 });
    for (const z of [0.1, 1.4, 2.6]) f.doux([[z, 1.15], [z, 1.95], [z + 0.9, 1.95], [z + 0.9, 1.15]], 1.5, [0xa5562c, 0xe8e0cf, 0x6a2f1c][Math.round(z) % 3], 0.12);      // dos des bêtes entre les planches
    return arriere(f, 0.9, 3.56);
  },
  grumier: (f, c) => {
    cabine(f, c, -4.6, 2.75, 2.35); f.boite(0.9, 0.26, 8.6, NOIR, { y: 0.8, z: -0.1 }).boite(2.3, 1.9, 0.12, 0x6b6f72, { y: 2.0, z: -2.55 }).tube(0.09, 0.09, 1.9, ALU, { x: -1.0, y: 2.2, z: -2.75 }, 10);
    for (const z of [-1.9, 0.4, 2.7]) { f.boite(2.3, 0.16, 0.2, 0x6b6f72, { y: 1.05, z }); for (const s of [-1, 1]) f.boite(0.1, 1.9, 0.14, 0x6b6f72, { x: s * 1.1, y: 2.0, z }); }
    let n = 0; for (const [y, N] of [[1.33, 5], [1.7, 4], [2.06, 5], [2.43, 4], [2.79, 3]]) for (let k = 0; k < N; k++) {        // billons de tailles inégales
      const x = (k - (N - 1) / 2) * 0.42, r = 0.19 + ((n * 7) % 5) * 0.006, L = 5.9 + ((n * 5) % 7) * 0.08, z = 0.5 + (((n * 3) % 5) - 2) * 0.05; n++;
      f.tube(r, r * 0.94, L, [0x7a4f38, 0x6b4632, 0x85593f][n % 3], { x, y, z, rx: Q }, 9).tube(r * 0.9, r * 0.84, L + 0.03, 0xdcb67c, { x, y, z, rx: Q }, 9);
    }
    f.boite(0.5, 0.5, 0.5, 0xd9641c, { y: 1.35, z: 4.1 }).boite(0.18, 2.4, 0.2, 0xd9641c, { y: 2.6, z: 4.1 }).boite(0.16, 0.18, 2.6, 0xd9641c, { y: 3.75, z: 2.9, rx: 0.06 });
    return arriere(f, 0.95, 4.3, 0.85);
  },
  laitier: (f, c) => {
    cabine(f, c, -3.9, 2.6); f.boite(0.9, 0.26, 7.3, NOIR, { y: 0.75, z: 0 });
    f.ajouter(new THREE.CapsuleGeometry(1.02, 3.7, 8, 20), 0xd3d7da, { y: 1.98, z: 0.95, rx: Q, lisse: true });
    for (const z of [-0.7, 0.4, 1.5, 2.6]) f.tube(1.035, 1.035, 0.07, 0xa9adb0, { y: 1.98, z, rx: Q }, 22);
    for (const z of [0, 1.9]) f.tube(0.26, 0.28, 0.18, 0xa9adb0, { y: 3.03, z }, 14); f.boite(0.5, 0.04, 4.0, 0x6b6f72, { y: 3.0, z: 0.95 });
    for (const s of [-1, 1]) f.boite(0.02, 0.3, 3.4, c, { x: s * 1.03, y: 1.98, z: 0.95 }).boite(0.06, 0.3, 2.1, 0x8a8e91, { x: s * 1.0, y: 0.68, z: 0.15 }).boite(0.04, 1.9, 0.05, ALU, { x: s * 0.2, y: 2.0, z: 3.05 });
    for (let k = 0; k < 6; k++) f.boite(0.4, 0.03, 0.05, ALU, { y: 1.2 + k * 0.32, z: 3.05 });
    return arriere(f.boite(1.6, 0.6, 0.35, 0x8a8e91, { y: 0.95, z: 3.3 }), 0.9, 3.5);
  },
  campingcar: (f, c) => {
    f.doux([[-3.05, 0.38], [-3.08, 0.85], [-2.35, 1.15], [-1.7, 1.95], [-1.0, 1.95], [-1.0, 0.38]], 1.95, CREME, 0.07).profil([[-2.3, 1.2], [-1.76, 1.88], [-1.2, 1.88], [-1.2, 1.2]], 1.97, VITRE).profil([[-2.33, 1.17], [-1.75, 1.9], [-1.69, 1.88], [-2.26, 1.15]], 1.66, VITRE, { z: -0.03 })
      .doux([[-2.5, 1.98], [-2.35, 2.75], [-1.9, 2.95], [3.05, 2.95], [3.1, 0.5], [-1.1, 0.5], [-1.1, 1.95]], 2.2, CREME, 0.1)
      .boite(2.215, 0.16, 4.0, c, { y: 1.05, z: 1.0 }).boite(2.215, 0.06, 4.0, 0x6b6f72, { y: 0.9, z: 1.0 }).boite(1.5, 0.32, 0.05, VITRE, { y: 2.42, z: -2.44, rx: 0.19 });
    for (const s of [-1, 1]) f.doux([[-0.5, 1.6], [-0.5, 2.2], [0.6, 2.2], [0.6, 1.6]], 0.04, VITRE, 0.015, { x: s * 1.1 }).boite(0.03, 0.5, 0.75, VITRE, { x: s * 1.11, y: 1.9, z: 2.3 }).boite(0.24, 0.16, 0.05, PHARE, { x: s * 0.7, y: 0.78, z: -3.09 }).boite(0.08, 0.3, 0.18, NOIR, { x: s * 1.1, y: 1.4, z: -1.95 });
    f.boite(0.03, 1.75, 0.62, 0xdedbd0, { x: 1.11, y: 1.45, z: 1.35 }).tube(0.07, 0.07, 3.1, 0xd8d6cc, { x: 1.16, y: 2.72, z: 0.9, rx: Q }, 8).boite(0.75, 0.16, 0.75, 0xd8d6cc, { y: 3.02, z: 0.3 }).boite(0.9, 0.05, 1.2, 0x24324a, { x: -0.4, y: 2.99, z: 1.8 }).boite(1.95, 0.24, 0.12, 0x6b6f72, { y: 0.5, z: -3.08 });
    for (const x of [-0.35, 0.35]) f.boite(0.04, 0.9, 0.04, ALU, { x, y: 1.35, z: 3.3 }); f.boite(1.5, 0.05, 0.4, ALU, { y: 0.92, z: 3.3 });
    for (const d of [0, 0.14]) for (const x of [-0.42, 0.42]) f.ajouter(new THREE.TorusGeometry(0.31, 0.022, 6, 18), NOIR, { x, y: 1.28, z: 3.24 + d, lisse: true });
    return arriere(f, 0.85, 3.12, 0.7);
  },
  mobylette: (f, c) => {
    f.profil([[-0.42, 0.78], [-0.36, 0.84], [-0.12, 0.46], [0.3, 0.5], [0.36, 0.38], [-0.14, 0.33]], 0.1, c).boite(0.16, 0.2, 0.3, 0x6b6f72, { y: 0.36, z: 0.08 }).doux([[0.05, 0.5], [0.12, 0.72], [0.55, 0.68], [0.6, 0.45]], 0.2, c, 0.03)
      .doux([[0.1, 0.82], [0.1, 0.9], [0.5, 0.94], [0.52, 0.84]], 0.26, NOIR, 0.03).boite(0.28, 0.03, 0.42, ALU, { y: 0.8, z: 0.72 }).tube(0.035, 0.035, 0.6, ALU, { x: 0.13, y: 0.28, z: 0.45, rx: Q }, 8)
      .tube(0.022, 0.022, 0.6, ALU, { y: 1.0, z: -0.42, rz: Q }, 6).tube(0.085, 0.07, 0.12, c, { y: 0.88, z: -0.55, rx: Q }, 12).tube(0.07, 0.07, 0.02, PHARE, { y: 0.88, z: -0.62, rx: Q }, 12).boite(0.1, 0.06, 0.04, FEU, { y: 0.72, z: 0.95 }).boite(0.46, 0.03, 0.06, NOIR, { y: 0.3, z: 0.05 });
    for (const s of [-1, 1]) f.tube(0.018, 0.018, 0.62, ALU, { x: s * 0.07, y: 0.58, z: -0.52, rx: 0.32 }, 6).tube(0.02, 0.02, 0.12, NOIR, { x: s * 0.27, y: 1.0, z: -0.4, rz: Q }, 6).tube(0.012, 0.012, 0.4, ALU, { x: s * 0.09, y: 0.5, z: 0.62, rx: -0.2 }, 5).boite(0.12, 0.28, 0.32, 0x6a4526, { x: s * 0.2, y: 0.6, z: 0.74 });
    gardeBoue(f, 0, -0.62, 0.29, c, 0.09); return gardeBoue(f, 0, 0.62, 0.29, c, 0.09);
  },
  chasseneige: (f, c) => {
    cabine(f, c, -2.9, 2.75, 2.3); f.boite(0.9, 0.26, 6.2, NOIR, { y: 0.75, z: 0.2 });
    f.doux([[-1.0, 1.0], [-1.0, 2.3], [3.0, 2.3], [3.2, 1.5], [3.0, 1.0]], 2.1, c, 0.06).profil([[-0.9, 2.28], [-0.5, 2.62], [2.5, 2.62], [2.9, 2.28]], 1.8, 0xe9edf0).tube(0.5, 0.5, 0.06, ALU, { y: 0.5, z: 3.55 }, 16).boite(0.4, 0.9, 0.3, 0x6b6f72, { y: 1.0, z: 3.25 });
    for (let k = 0; k < 9; k++) { const a = -0.55 + k * 0.19; f.boite(3.1, 0.24, 0.05, k % 2 ? 0xd94a1c : 0xe8641c, { y: 0.62 + Math.sin(a) * 0.62, z: -3.35 - Math.cos(a) * 0.5 + 0.4, rx: a }); }       // lame creuse
    for (const s of [-1, 1]) { f.boite(0.12, 0.14, 1.0, 0x3a3d40, { x: s * 0.5, y: 0.65, z: -3.1 }).boite(0.05, 0.7, 0.05, 0xf2e14a, { x: s * 1.5, y: 1.45, z: -3.5 }).boite(0.05, 0.16, 0.16, PHARE, { x: s * 0.9, y: 2.55, z: -2.72 }); for (let k = 0; k < 5; k++) f.boite(0.02, 0.3, 0.2, k % 2 ? 0xc8281c : 0xf2f2ec, { x: s * 1.07, y: 1.25, z: -0.5 + k * 0.7 }); }
    return arriere(f.boite(1.2, 0.14, 0.24, 0xf29a1c, { y: 2.9, z: -2.0 }), 0.9, 3.3);
  },
  // bateau plat des parcs à huîtres, chargé de poches
  chaland: (f, c) => {
    f.profil([[-4.0, 0.75], [-3.3, -0.1], [3.6, -0.1], [3.7, 0.62], [-3.9, 0.85]], 2.7, ALU).boite(2.5, 0.04, 6.6, 0x85898c, { y: 0.8, z: 0.2, rx: -0.015 });
    for (const s of [-1, 1]) { f.boite(0.1, 0.22, 7.3, c, { x: s * 1.33, y: 0.9, z: -0.05 }); for (let k = 0; k < 5; k++) f.tube(0.02, 0.02, 0.7, ALU, { x: s * 1.3, y: 1.3, z: -3.2 + k * 0.8 }, 5); f.boite(0.03, 0.03, 3.3, ALU, { x: s * 1.3, y: 1.62, z: -1.6 }); }
    for (let i = 0; i < 2; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 3; k++) f.boite(0.95, 0.15, 0.52, [0x35382f, 0x2b2e28, 0x44463a][(i + j + k) % 3], { x: (i - 0.5) * 1.1, y: 0.92 + k * 0.16, z: -2.7 + j * 0.62, ry: ((i * 3 + j * 5 + k) % 5 - 2) * 0.03 });
    f.doux([[1.3, 0.8], [1.35, 1.75], [1.9, 1.75], [1.9, 0.8]], 0.8, CREME, 0.04).boite(0.7, 0.4, 0.04, VITRE, { y: 1.95, z: 1.35, rx: 0.2 }).tube(0.16, 0.16, 0.03, NOIR, { y: 1.72, z: 1.95, rx: 1.1 }, 12).boite(0.45, 0.85, 0.5, NOIR, { y: 1.0, z: 3.85 }).boite(0.2, 0.8, 0.2, 0x3a3d40, { y: 0.1, z: 3.9 });
    return f.tube(0.05, 0.06, 2.0, 0xe08a1c, { x: 0.9, y: 1.8, z: 0.4 }, 8).boite(0.08, 0.1, 2.0, 0xe08a1c, { x: 0.9, y: 2.85, z: -0.4, rx: -0.15 });
  },
};
// roues : [x, z, rayon, largeur] ; « rayons » : roue fine de mobylette
export const ROUES = {
  enjambeur: [[-0.82, -1.25, 0.5, 0.3], [0.82, -1.25, 0.5, 0.3], [-0.82, 1.25, 0.62, 0.34], [0.82, 1.25, 0.62, 0.34]],
  betaillere: [[-0.98, -2.55, 0.46, 0.28], [0.98, -2.55, 0.46, 0.28], [-0.92, 2.1, 0.46, 0.46], [0.92, 2.1, 0.46, 0.46]],
  grumier: [[-1.0, -3.6, 0.5, 0.3], [1.0, -3.6, 0.5, 0.3], [-0.92, 1.6, 0.5, 0.52], [0.92, 1.6, 0.5, 0.52], [-0.92, 2.75, 0.5, 0.52], [0.92, 2.75, 0.5, 0.52]],
  laitier: [[-0.98, -2.9, 0.48, 0.3], [0.98, -2.9, 0.48, 0.3], [-0.9, 2.05, 0.48, 0.5], [0.9, 2.05, 0.48, 0.5]],
  campingcar: [[-0.86, -2.15, 0.35, 0.22], [0.86, -2.15, 0.35, 0.22], [-0.95, 1.7, 0.35, 0.24], [0.95, 1.7, 0.35, 0.24]],
  mobylette: [[0, -0.62, 0.29, 0.06, 1], [0, 0.62, 0.29, 0.06, 1]],
  chasseneige: [[-0.98, -1.9, 0.52, 0.32], [0.98, -1.9, 0.52, 0.32], [-0.9, 1.9, 0.52, 0.52], [0.9, 1.9, 0.52, 0.52]],
};
export function formeRoue(f, r, l, fine) {
  if (fine) { f.ajouter(new THREE.TorusGeometry(r - 0.03, 0.032, 8, 24), 0x17181a, { ry: Q, lisse: true }).tube(0.05, 0.05, l + 0.05, ALU, { rz: Q }, 8); for (let k = 0; k < 7; k++) f.boite(0.008, r * 1.85, 0.008, ALU, { rx: (k / 7) * Math.PI }); return f; }
  f.ajouter(new THREE.LatheGeometry([[r * 0.58, -l / 2], [r * 0.9, -l / 2], [r, -l * 0.34], [r, l * 0.34], [r * 0.9, l / 2], [r * 0.58, l / 2]].map(([a, b]) => new THREE.Vector2(a, b)), 22), 0x1a1b1d, { rz: Q, lisse: true });
  f.tube(r * 0.58, r * 0.58, l * 0.7, 0x8e9295, { rz: Q }, 16).tube(r * 0.2, r * 0.2, l * 0.95, 0x6b6f72, { rz: Q }, 10);
  for (let k = 0; k < 6; k++) f.tube(r * 0.05, r * 0.05, l * 0.8, 0x3a3d40, { y: Math.cos(k * 1.047) * r * 0.38, z: Math.sin(k * 1.047) * r * 0.38, rz: Q }, 5);
  return f;
}
const T = { milieu: "terre", ferme: true };
export const FICHES_REGION = {
  enjambeur: { nom: "l'enjambeur des vignes", ...T, v: 9, acc: 1.8, rayon: 3.6, l: 1.1, L: 1.8, oeil: [0, 2.75, 0.1], recul: 8, haut: 4.2, couleurs: [0x1f5fa8, 0xb3261e, 0x2f7a34, 0xd9a21c], toutTerrain: true, masse: 3800 },
  betaillere: { nom: "la bétaillère", ...T, v: 24, acc: 2.5, rayon: 7, l: 1.17, L: 3.55, oeil: [-0.5, 2.0, -2.5], recul: 11, haut: 4.4, couleurs: [0x1f4e8c, 0xb3261e, 0x2f6b46, 0xe9e7e0], masse: 8000 },
  grumier: { nom: "le grumier", ...T, v: 23, acc: 2, rayon: 8, l: 1.2, L: 4.5, oeil: [-0.55, 2.2, -3.6], recul: 14, haut: 5, couleurs: [0x2f6b46, 0xb3261e, 0xe08a1c], masse: 19000 },
  laitier: { nom: "le camion de ramassage du lait", ...T, v: 25, acc: 2.4, rayon: 7.4, l: 1.15, L: 3.75, oeil: [-0.5, 2.1, -2.9], recul: 12, haut: 4.6, couleurs: [0x2a6fb0, 0xe9e7e0, 0x3a8a5a], masse: 14000 },
  campingcar: { nom: "le camping-car", ...T, v: 29, acc: 3, rayon: 6.2, l: 1.1, L: 3.2, oeil: [-0.45, 1.6, -1.55], recul: 9.5, haut: 4.2, couleurs: [0x2a5da0, 0x8a3b2c, 0x3a7a6a, 0x6b6f72], molle: 1.6, masse: 3400 },
  mobylette: { nom: "la mobylette", milieu: "terre", v: 14, acc: 2.6, rayon: 2.6, l: 0.32, L: 0.95, oeil: [0, 1.62, 0.1], recul: 4.2, haut: 1.9, couleurs: [0x2a6fb0, 0xe08a1c, 0xd9c9a0, 0x8a1f1a], assis: [0, 0.95, 0.3], masse: 130 },
  chasseneige: { nom: "le chasse-neige", ...T, v: 21, acc: 2.6, rayon: 7, l: 1.5, L: 3.6, oeil: [-0.5, 2.15, -1.9], recul: 11, haut: 4.6, couleurs: [0xe8741c], toutTerrain: true, masse: 15000 },
  chaland: { nom: "le chaland des parcs à huîtres", milieu: "eau", v: 8, acc: 1.3, rayon: 8, l: 1.35, L: 4, oeil: [0, 2.5, 2.4], recul: 11, haut: 3.8, couleurs: [0x2c6ea0, 0xc8523a, 0x3a8a6a], debout: [0, 0.82, 2.35], flane: 4 },
};
// où on les croise : département -> types en plus dans la circulation ou sur l'eau
const OU = {
  enjambeur: "10 16 17 21 33 33 33 37 41 49 51 51 67 68 69 71 89", betaillere: "03 09 12 12 15 15 19 19 23 23 25 36 39 43 48 48 50 53 58 61 63 64 64b 65 70 71 73 74 79 85 86 87 87",
  grumier: "05 07 09 19 23 25 33 38 39 40 40 48 58 63 67 68 70 73 81 87 88 88", laitier: "12 14 15 15 22 25 29 35 39 43 44 50 53 56 61 62 63 64 70 72 73 74 76 79 80 85",
  campingcar: "04 05 06 07 09 11 12 14 17 17 22 24 29 2A 2B 30 33 34 40 40 44 46 48 50 56 63 64 64b 65 66 73 74 83 84 85 85", mobylette: "04 07 09 11 13 16 17 24 26 2A 2B 30 31 32 32 34 40 46 47 47 59 62 66 79 81 82 83 84 85 86",
  chasseneige: "04 05 06 09 15 25 38 39 63 64b 65 66 73 74 88",
};
const BASSINS = { "17": "chaland", "22": "chaland", "29": "chaland", "33": "chaland pinasse pinasse", "34": "chaland", "35": "chaland", "40": "pinasse", "44": "chaland", "50": "chaland", "56": "chaland chaland", "76": "chaland", "85": "chaland" };
export function repandre(TERROIRS) {
  for (const [type, ou] of Object.entries(OU)) for (const d of ou.split(" ")) if (TERROIRS[d]) TERROIRS[d].routiers = [...TERROIRS[d].routiers, type];
  for (const [d, b] of Object.entries(BASSINS)) if (TERROIRS[d]) TERROIRS[d].bassin = b.split(" ");
}
