// Véhicules modelés en détail (fichiers veh_<nom>.bin, faits par outils/vehicules3d/convertir.py).
// Chargés à la première rencontre ; en attendant, ou si le fichier manque, le véhicule garde sa forme simple.
// Deux niveaux : détaillé avec roues qui tournent et braquent, puis léger au-delà de LOIN mètres.
import * as THREE from "../vendor/three.module.min.js";
import { matiere } from "./rendu.js";

// type du jeu -> fichier ; auteurs et licences : page des crédits
export const DETAILLES = { jeep: "jeep", deudeuche: "deudeuche", quatrelle: "quatrelle", bombinette: "bombinette", grandbreak: "grandbreak", vbl: "vbl", blinde: "griffon", char: "leclerc", muse: "muse", carree: "carree", minuscule: "minuscule", oursonne: "oursonne", van: "van",
  gendarmerie: ["gend_duster", "gend_kangoo"], fourgon: "gend_fourgon", police: "police_kangoo", fourgonpolice: "police_fourgon", crs: "crs", municipale: ["muni_duster", "muni_kangoo"] };
// dans la circulation, une partie des véhicules ordinaires laisse la place aux modèles détaillés : [type, part]
const PLACE = { tracteur: [["jeep", 0.2]], fourgonnette: [["quatrelle", 0.6]], citadine: [["bombinette", 0.18], ["grandbreak", 0.12], ["muse", 0.2], ["carree", 0.18], ["oursonne", 0.12], ["minuscule", 0.08], ["municipale", 0.03]], camion: [["vbl", 0.08]] };
export const varier = (type) => { let h = Math.random(); for (const [t, p] of PLACE[type] || []) if ((h -= p) < 0) return t; return type; };

const LOIN = 40, fichiers = new Map(), teintes = new Map();
function lire(nom) {
  if (!fichiers.has(nom)) fichiers.set(nom, fetch(new URL(`veh_${nom}.bin`, import.meta.url)).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(async (b) => {
    const t = new DataView(b).getUint32(4, true), T = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, t))), d0 = 8 + t;
    for (const p of T.parties) {
      let o = d0 + p.debut; const n = p.sommets, prendre = (C, k) => { const a = new C(b, o, k); o += k * C.BYTES_PER_ELEMENT; return a; };
      p.pos = new THREE.BufferAttribute(prendre(Float32Array, n * 3), 3); p.nor = new THREE.BufferAttribute(prendre(Int8Array, n * 4), 4, true); p.col = prendre(Uint8Array, n * 4);
      if (T.uv) p.uv = new THREE.BufferAttribute(prendre(Float32Array, n * 2), 2);
      p.idx = new THREE.BufferAttribute(prendre(n < 65536 ? Uint16Array : Uint32Array, p.indices), 1);
    }
    let map = null;
    if (T.image) {
      const im = await createImageBitmap(new Blob([new Uint8Array(b, d0 + T.image[0], T.image[1])], { type: "image/webp" }));
      map = new THREE.Texture(im); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.needsUpdate = true;
    }
    T.mat = matiere({ vertexColors: true, map, side: THREE.DoubleSide, rug: 0.5, metal: 0.1 });
    return T;
  }).catch((e) => { console.warn("modèle", nom, e); return null; }));
  return fichiers.get(nom);
}
// géométrie d'une partie dans la couleur demandée ; tout est partagé, sauf les couleurs
function geometrie(T, k, couleur) {
  const cle = T.nom + k + "|" + couleur;
  if (!teintes.has(cle)) {
    const p = T.parties[k], g = new THREE.BufferGeometry(), n = p.sommets, c = new Float32Array(n * 3), q = new THREE.Color(), peint = new THREE.Color(couleur ?? 0xffffff);
    for (let i = 0; i < n; i++) {
      if (p.col[i * 4 + 3] && couleur !== undefined) q.copy(peint); else q.setRGB(p.col[i * 4] / 255, p.col[i * 4 + 1] / 255, p.col[i * 4 + 2] / 255, THREE.SRGBColorSpace);
      c[i * 3] = q.r; c[i * 3 + 1] = q.g; c[i * 3 + 2] = q.b;
    }
    g.setAttribute("position", p.pos); g.setAttribute("normal", p.nor); g.setAttribute("color", new THREE.BufferAttribute(c, 3)); if (p.uv) g.setAttribute("uv", p.uv);
    g.setIndex(p.idx); g.computeBoundingSphere(); teintes.set(cle, g);
  }
  return teintes.get(cle);
}

// remplace la forme simple du véhicule v par son modèle dès qu'il est lu
export async function habiller(v, simple) {
  const D = DETAILLES[v.type], T = await lire(Array.isArray(D) ? D[Math.floor(Math.random() * D.length)] : D); if (!T || v.epave || v.perdu) return;
  const lod = new THREE.LOD(), n = [new THREE.Group(), new THREE.Group()]; v.roues = [];
  const piece = (nom) => T.parties.findIndex((p) => p.nom === nom && !p.niveau);
  if (v.tourelle && piece("tourelle") >= 0) {      // la tourelle du jeu garde son pointage, elle change seulement de forme
    const a = piece("tourelle"), c = piece("canon"), P = T.parties[a].pivot;
    v.tourelle.geometry = geometrie(T, a, v.couleur); v.tourelle.material = T.mat; v.tourelle.position.set(...P);
    if (c >= 0) { const C = T.parties[c].pivot; v.canon.geometry = geometrie(T, c, v.couleur); v.canon.material = T.mat; v.canon.position.set(C[0] - P[0], C[1] - P[1], C[2] - P[2]); }
  }
  T.parties.forEach((p, k) => {
    if (["tourelle", "canon", "maillon"].includes(p.nom)) return;
    const m = new THREE.Mesh(geometrie(T, k, v.couleur), T.mat); m.castShadow = m.receiveShadow = true; m.userData.commun = true; m.position.set(...p.pivot);
    if (p.nom.startsWith("roue:")) { m.rotation.order = "YXZ"; v.roues.push(m); m.userData.avant = p.pivot[2] < 0 && !v.f.chenilles; m.userData.cote = Math.sign(p.pivot[0]); }
    n[p.niveau].add(m);
  });
  if (T.chenille && piece("maillon") >= 0) {       // chenilles : un seul maillon, répété le long du contour
    const C = T.chenille, m = new THREE.InstancedMesh(geometrie(T, piece("maillon"), v.couleur), T.mat, C.nombre * 2);
    m.castShadow = true; m.receiveShadow = true; m.userData.commun = true; m.frustumCulled = false; n[0].add(m); v.chenille = { ...C, m, pos: [0, 0] }; avancerChenilles(v, 0, 0);
  }
  if (T.gyro && v.gyros) {                         // éclats bleus à la place exacte de la rampe
    const [x, y, z, l, h, p] = T.gyro; v.gyros.forEach((g, k) => { g.position.set(k ? x : -x, y, z); g.scale.set(l / 0.3 * 1.04, h / 0.12 * 1.1, p / 0.2 * 1.06); });
  }
  v.rayonRoue = T.rayon || 0.33; lod.addLevel(n[0], 0); lod.addLevel(n[1], LOIN, 0.1); v.objet.add(lod); v.objet.remove(simple); v.detail = lod;
}
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Vector3(1, 1, 1), _x = new THREE.Vector3(1, 0, 0);
function avancerChenilles(v, g, d) {
  const C = v.chenille, K = C.contour, n = K.length, pas = C.longueur / C.nombre, u = C.longueur / n;
  [g, d].forEach((a, c) => {
    C.pos[c] = (((C.pos[c] + a) % pas) + pas) % pas;
    for (let i = 0; i < C.nombre; i++) {
      const s = (i * pas + C.pos[c]) / u, k = Math.floor(s), t = s - k, A = K[k % n], B = K[(k + 1) % n], D = K[(k + 3) % n], E = K[(k + n - 2) % n];
      _p.set(c ? C.voie : -C.voie, A[1] + (B[1] - A[1]) * t, A[0] + (B[0] - A[0]) * t); _q.setFromAxisAngle(_x, Math.atan2(D[1] - E[1], -(D[0] - E[0])));
      C.m.setMatrixAt(i + c * C.nombre, _m.compose(_p, _q, _e));
    }
  });
  C.m.instanceMatrix.needsUpdate = true;
}
// roues : elles tournent de la distance parcourue, celles de devant suivent le volant
export function rouler(v) {
  const d = (v.x - (v.rx ?? v.x)) * Math.sin(v.cap) + (v.y - (v.ry ?? v.y)) * Math.cos(v.cap); v.rx = v.x; v.ry = v.y;
  if (v.chenille) {                                 // char : chaque côté à sa vitesse, il pivote sur place
    const w = Math.atan2(Math.sin(v.cap - (v.rc ?? v.cap)), Math.cos(v.cap - (v.rc ?? v.cap))) * v.chenille.voie; v.rc = v.cap;
    if (Math.abs(d) > 5 || (Math.abs(d) < 1e-4 && Math.abs(w) < 1e-4)) return;
    const a = [d + w, d - w]; v.tours ||= [0, 0]; for (const c of [0, 1]) v.tours[c] = (v.tours[c] - a[c] / v.rayonRoue) % (2 * Math.PI);
    for (const m of v.roues) m.rotation.x = v.tours[m.userData.cote > 0 ? 1 : 0];
    return avancerChenilles(v, a[0], a[1]);
  }
  if (Math.abs(d) < 5) v.tourRoue = ((v.tourRoue || 0) - d / v.rayonRoue) % (2 * Math.PI);
  for (const m of v.roues) m.rotation.set(v.tourRoue, m.userData.avant ? -(v.volant || 0) * 0.5 : 0, 0);
}
