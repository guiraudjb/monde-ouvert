// Le pays : troupeaux de la race locale dans les prés, et objets typiques du département (bories, pigeonniers, moulins, cabanes, grumes, ruches…).
// Modèles : obj_<nom>.bin (outils/region). Places tirées au sort une fois pour toutes par dalle, jamais sur une route, un bâtiment, l'eau ou une culture.
import * as THREE from "../vendor/three.module.min.js";
import { Q, matiere } from "./rendu.js";

const n = (t) => t.split(" ");
// race -> départements ; « autres » : là où rien n'est dit
const RACES = {
  limousine: n("87 87 19 19 23 24 24 16 86 46 46"), salers: n("15 15 15 63 19"), blonde: n("47 47 32 32 82 40 40 64 33 33 81 31 65 24"), charolaise: n("03 71 71 58 58 36 36 18 18 21 42 23 89 52"),
  pienoire: n("35 22 29 56 53 50 14 61 59 62 80 02 44 72 76 79 85 27 60 17 33"), aubrac: n("12 12 48 48 15 43 34"), gasconne: n("09 09 65 65 31 11 66 66"), manech: n("64b 64b 64b 64"), lacaune: n("12 12 81 81 48 34 11 46 46 82 04 05 13 84"),
  baudet: n("79 79 17 17 85 86 16"), pottok: n("64b 64b 64 40"), oie: n("24 24 32 32 40 47 46 82"),
};
const AUTRES = ["charolaise", "pienoire"], BANDES = { lacaune: [10, 22], manech: [10, 22], oie: [12, 26], baudet: [2, 4], pottok: [3, 7] };      // tête par troupeau, sinon 4 à 11
// objet : [lieu, rayon au sol, hauteur, { département: nombre moyen par km² }]
const P = (q, t) => Object.fromEntries(n(t).map((d) => [d, q]));
const OBJETS = {
  borie: ["pre", 2.2, 3.4, { ...P(0.5, "24 46 84"), ...P(0.25, "12 82 07 30 48 04 34") }], pigeonnier: ["pre", 2.6, 8.5, { ...P(0.3, "82 81 47 46"), ...P(0.18, "32 31 24 12") }],
  moulin: ["haut", 3.6, 11.5, { ...P(0.12, "85 44 49 59 28"), ...P(0.07, "11 47 17 32 31 34 13 82 29 56 80 62") }], cabane: ["mer", 2.8, 3.6, P(2.5, "17 33 40 85 44 56 50 34 11")],
  croix: ["carrefour", 0.8, 3, { ...P(0.45, "15 23 19 63 12 48 43 87 29 22 56 35"), ...P(0.15, "64 64b 65 09 31 32 46 47 24 82 81 79 86 85 53 50 03 42 73 74") }], stele: ["carrefour", 0.4, 1.3, P(0.7, "64b")],
  puits: ["maison", 1.1, 3, { ...P(0.5, "16 17 86 79 24 46 47"), ...P(0.3, "36 37 41 82 18 49 32 85 33 45 72") }], barriques: ["vigne", 1.4, 1.75, P(1.6, "33 16 17 21 51 71 68 67 11 66 34 32 46 47 24 30 84 69 10 89 49 37 82 81")],
  ruches: ["bord", 1.5, 1.1, { ...P(0.5, "04 05 26 30 48 66 84 83 07 2A 2B 11 34"), ...P(0.25, "40 33 24 47 65 64 09 31 32 12 46 23 19") }], grumes: ["bois", 3, 2.3, { ...P(1, "40 33 88 39 25"), ...P(0.5, "19 23 87 09 05 48 63 58 81 67 68 70 73 07 38 64 65") }],
  sechoir: ["pre", 5, 6.5, { ...P(0.3, "24 47"), ...P(0.15, "46 33 16 67 82 32") }], orri: ["pre", 1.9, 2.4, P(0.4, "09 66 65")], alambic: ["maison", 1.4, 2.9, { ...P(0.3, "16 32 40"), ...P(0.12, "47 17 24") }], four: ["maison", 1.8, 2.8, P(0.3, "87 23 19 24 46 15 63 73 38 43 48")],
};

// ------------------------------------------------------------------ modèles
const modeles = new Map();
export function lireObjet(nom) {
  if (!modeles.has(nom)) modeles.set(nom, fetch(new URL(`obj_${nom}.bin`, import.meta.url)).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(async (b) => {
    const t = new DataView(b).getUint32(4, true), T = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, t))); let o = 8 + t; T.etages = [];
    for (const e of T.niveaux) {
      const [p, N, u, i] = e.blocs, g = new THREE.BufferGeometry(), k = e.sommets;
      g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(b, o, k * 3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(b, o + p, k * 4), 4, true)); g.setAttribute("uv", new THREE.BufferAttribute(new Uint16Array(b, o + p + N, k * 2), 2, true));
      g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, o + p + N + u, e.indices), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); g.userData.partage = true;
      const im = await createImageBitmap(new Blob([new Uint8Array(b, o + p + N + u + i, e.image)], { type: "image/webp" }), { imageOrientation: "flipY" }), map = new THREE.Texture(im);
      map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; map.needsUpdate = true; T.etages.push([g, matiere({ map, rug: 0.92 })]); o += e.blocs.reduce((a, v) => a + v, 0);
    }
    return T;
  }).catch((e) => { console.warn("objet", nom, e); return null; }));
  return modeles.get(nom);
}

// ------------------------------------------------------------------ places
const dans = (A, x, y) => { let c = false; for (let i = 0, j = A.length - 1; i < A.length; j = i++) if ((A[i][1] > y) !== (A[j][1] > y) && x < ((A[j][0] - A[i][0]) * (y - A[i][1])) / (A[j][1] - A[i][1]) + A[i][0]) c = !c; return c; };
const ecart = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
const bordDe = (A, x, y) => { let m = 1e9; for (let i = 0, j = A.length - 1; i < A.length; j = i++) m = Math.min(m, ecart(x, y, A[j], A[i])); return m; };
const aire = (A) => { let s = 0; for (let i = 0, j = A.length - 1; i < A.length; j = i++) s += A[j][0] * A[i][1] - A[i][0] * A[j][1]; return Math.abs(s / 2); };
const boiteDe = (A) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of A) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [a, b, c, d]; };

// rend { groupe, collisions, arbres } : arbres sans ceux qui gênaient
export function* construireRegion({ dep, camp, json, routes, arbres, Z, o, eau, mer, cle, remarq, signal }) {
  const groupe = new THREE.Group(), collisions = []; if (!dep) return { groupe, collisions, arbres };
  let g = 7; for (const c of String(cle)) g = (g * 31 + c.charCodeAt(0)) >>> 0;
  const al = () => { g = (g + 0x6d2b79f5) >>> 0; let t = Math.imul(g ^ (g >>> 15), 1 | g); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const [ox, oy] = o, parcelles = ((camp && camp.p) || []).map((p) => ({ c: p.c, p: p.p, t: p.t || [], b: boiteDe(p.p) })), bati = json.bat.map((b) => ({ r: b.r, b: boiteDe(b.r) }));
  const voies = []; for (const r of [...json.rues, ...(routes || [])]) for (let k = 1; k < r.p.length; k++) voies.push([r.p[k - 1], r.p[k], (r.w || r.l || 3) / 2, r.nat || r.t || ""]);
  yield;
  const T = eau.image.width, pix = eau.image.getContext("2d").getImageData(0, 0, T, T).data, mouille = (x, y) => { const i = Math.floor(((x - ox) * T) / 1000), j = Math.floor((1 - (y - oy) / 1000) * T), k = (Math.max(0, Math.min(T - 1, j)) * T + Math.max(0, Math.min(T - 1, i))) * 4; return pix[k] > 120 || pix[k + 2] > 120 || mer(x, y); };
  const poses = [], gene = [];
  for (const q of (remarq && remarq.mo) || []) gene.push([q[0], q[1], 5]); for (const q of (signal && signal.p) || []) gene.push([q[1], q[2], 2]);
  const libre = (x, y, r, { pente = 0.16, pre = false } = {}) => {
    if (x < ox + r + 2 || y < oy + r + 2 || x > ox + 998 - r || y > oy + 998 - r) return false;
    for (const p of parcelles) if (!(pre && (p.c === "prairie" || p.c === "jachere")) && x > p.b[0] - r && x < p.b[2] + r && y > p.b[1] - r && y < p.b[3] + r && (dans(p.p, x, y) || bordDe(p.p, x, y) < r)) { if (!(p.c === "prairie" || p.c === "jachere")) return false; }
    for (const b of bati) if (x > b.b[0] - r - 1 && x < b.b[2] + r + 1 && y > b.b[1] - r - 1 && y < b.b[3] + r + 1 && (dans(b.r, x, y) || bordDe(b.r, x, y) < r + 0.6)) return false;
    for (const [a, b, l] of voies) if (ecart(x, y, a, b) < l + r + 1.2) return false;
    for (const q of [...poses, ...gene]) if (Math.hypot(q[0] - x, q[1] - y) < q[2] + r + 0.8) return false;
    let bas = 1e9, haut = -1e9; for (let k = 0; k < 8; k++) { const X = x + Math.cos(k * 0.785) * r, Y = y + Math.sin(k * 0.785) * r, z = Z(X, Y); if (mouille(X, Y)) return false; bas = Math.min(bas, z); haut = Math.max(haut, z); }
    return haut - bas < pente * 2 * r + 0.1;
  };
  const face = (x, y) => { let m = 1e9, a = 0; for (const [A, B] of voies) { const d = ecart(x, y, A, B); if (d < m) { m = d; const dx = B[0] - A[0], dy = B[1] - A[1], t = Math.max(0, Math.min(1, ((x - A[0]) * dx + (y - A[1]) * dy) / (dx * dx + dy * dy || 1))); a = Math.atan2(A[1] + t * dy - y, A[0] + t * dx - x); } } return [a, m]; };
  const hasard = (L) => L[Math.floor(al() * L.length)], pres = parcelles.filter((p) => (p.c === "prairie" || p.c === "jachere") && aire(p.p) > 2500), vignes = parcelles.filter((p) => p.c === "vigne");
  const routier = voies.filter((v) => !/Sentier|Escalier/.test(v[3]) && v[2] >= 1.4), noeuds = []; { const vu = new Map(); for (const r of json.rues) if (!/Sentier/.test(r.nat || "")) for (const q of [r.p[0], r.p.at(-1)]) { const k = Math.round(q[0]) + "," + Math.round(q[1]); vu.set(k, [(vu.get(k) || [0])[0] + 1, q]); } for (const [c, q] of vu.values()) if (c > 2) noeuds.push(q); }
  const nbA = arbres.length / 3, autour = (q, a, b) => { const t = al() * 6.283, r = a + al() * (b - a); return [q[0] + Math.cos(t) * r, q[1] + Math.sin(t) * r]; }, sur = ([a, b], m, M) => { const t = al(), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = (m + al() * (M - m)) * (al() < 0.5 ? -1 : 1); return [a[0] + (b[0] - a[0]) * t - ((b[1] - a[1]) / L) * d, a[1] + (b[1] - a[1]) * t + ((b[0] - a[0]) / L) * d]; };
  // candidat selon le lieu voulu
  const proposer = {
    pre: () => { if (!pres.length) return null; const p = hasard(pres), x = p.b[0] + al() * (p.b[2] - p.b[0]), y = p.b[1] + al() * (p.b[3] - p.b[1]); return dans(p.p, x, y) && bordDe(p.p, x, y) < 30 && bordDe(p.p, x, y) > 5 ? [x, y] : null; },
    haut: () => { let m = null; for (let k = 0; k < 24; k++) { const x = ox + 30 + al() * 940, y = oy + 30 + al() * 940, z = Z(x, y); if (!m || z > m[2]) m = [x, y, z]; } return m; },
    mer: () => { const x = ox + 10 + al() * 980, y = oy + 10 + al() * 980; if (!mer(x, y)) return null; for (let k = 0, a = al() * 6.283; k < 12; k++) for (const r of [5, 9, 14]) { const X = x + Math.cos(a + k * 0.52) * r, Y = y + Math.sin(a + k * 0.52) * r; if (!mer(X, Y)) return [X + Math.cos(a + k * 0.52) * 4, Y + Math.sin(a + k * 0.52) * 4]; } return null; },
    carrefour: () => (noeuds.length ? autour(hasard(noeuds), 4, 11) : null), maison: () => (bati.length ? autour(hasard(hasard(bati).r), 2, 8) : null),
    vigne: () => (vignes.length ? autour(hasard(hasard(vignes).p), 2, 8) : null), bord: () => (routier.length ? sur(hasard(routier), 6, 30) : null),
    bois: () => { if (!routier.length || nbA < 300) return null; const q = sur(hasard(routier), 5, 9); if (bati.some((b) => Math.hypot(b.r[0][0] - q[0], b.r[0][1] - q[1]) < 90)) return null; let c = 0; for (let k = 0; k < 400; k++) { const i = Math.floor(al() * nbA) * 3; if (Math.hypot(arbres[i] - q[0], arbres[i + 1] - q[1]) < 60) c++; } return c >= Math.max(4, 400 * 45 / nbA) ? q : null; },
  };
  const places = new Map(), ajouter = (nom, x, y, a, e) => { if (!places.has(nom)) places.set(nom, []); places.get(nom).push([x, y, a, e]); };
  for (const [nom, [lieu, r, h, ou]] of Object.entries(OBJETS)) {
    const moy = ou[dep] || 0, nb = Math.floor(moy) + (al() < moy % 1 ? 1 : 0);
    for (let k = 0, e = 0; k < nb && e < (lieu === "mer" ? 400 : 40); e++) {
      const q = proposer[lieu](); if (!q || !libre(q[0], q[1], r, { pente: nom === "orri" ? 0.35 : 0.2 })) continue;
      const [a, d] = face(q[0], q[1]); if ((lieu === "haut" || lieu === "pre") && d > 160) continue;
      poses.push([q[0], q[1], r]); ajouter(nom, q[0], q[1], a + Math.PI / 2 + (nom === "grumes" ? Math.PI / 2 * 0 : (al() - 0.5) * 0.3), 1); k++; e = 0;
      // cabanes d'ostréiculteurs : en rang
      if (nom === "cabane") for (const s of [-1, 1, 2]) { const X = q[0] - Math.sin(a) * 7 * s, Y = q[1] + Math.cos(a) * 7 * s; if (libre(X, Y, r)) { poses.push([X, Y, r]); ajouter(nom, X, Y, a + Math.PI / 2, 0.94 + al() * 0.1); } }
    }
    if (nom === "moulin" || nom === "ruches") yield;
  }
  // troupeaux
  const races = Object.entries(RACES).flatMap(([k, L]) => L.filter((d) => d === dep).map(() => k)), reste = [14, 30, 50][Q.rang]; let tetes = 0;
  for (const p of pres.sort(() => al() - 0.5)) {
    const S = aire(p.p); if (tetes >= reste || S < 4000 || al() > 0.4) continue;
    const race = hasard(races.length ? races : AUTRES), [m, M] = BANDES[race] || [4, 11], nb = Math.min(reste - tetes, Math.round(m + al() * (M - m)), Math.floor(S / (race === "oie" ? 60 : 350))); let c = null;
    for (let k = 0; k < 20 && !c; k++) { const x = p.b[0] + al() * (p.b[2] - p.b[0]), y = p.b[1] + al() * (p.b[3] - p.b[1]); if (dans(p.p, x, y) && bordDe(p.p, x, y) > 9) c = [x, y]; } if (!c) continue;
    const R = (race === "oie" ? 2 : race === "manech" || race === "lacaune" ? 3.2 : 7) * Math.sqrt(nb), sens = al() * 6.283;
    for (let k = 0, e = 0; k < nb && e < nb * 5; e++) { const t = al() * 6.283, d = Math.sqrt(al()) * R, x = c[0] + Math.cos(t) * d, y = c[1] + Math.sin(t) * d, r = race === "oie" ? 0.35 : race === "manech" || race === "lacaune" ? 0.6 : 1.1; if (!dans(p.p, x, y) || bordDe(p.p, x, y) < 3 || !libre(x, y, r, { pente: 0.4, pre: true })) continue;
      poses.push([x, y, r]); ajouter(race + "|" + tetes, x, y, sens + (al() - 0.5) * 2.4, (BANDES[race] ? 0.9 : al() < 0.16 ? 0.62 : 0.93) + al() * 0.12); k++; }
    tetes += nb; yield;
  }
  if (poses.length) { const garde = []; for (let k = 0; k < arbres.length; k += 3) { const x = arbres[k], y = arbres[k + 1]; if (!poses.some((q) => Math.abs(q[0] - x) < 8 && Math.hypot(q[0] - x, q[1] - y) < q[2] + 0.8 + Math.min(1.6, arbres[k + 2] * 0.12))) garde.push(x, y, arbres[k + 2]); } arbres = new Float32Array(garde); }
  // pose : un groupe par troupeau ou par sorte d'objet proche, deux finesses
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  for (const [cleP, L] of places) {
    const nom = cleP.split("|")[0], grand = OBJETS[nom], lots = grand ? L.map((l) => [l]) : [L];
    for (const lot of lots) {
      const cx = lot.reduce((s, l) => s + l[0], 0) / lot.length, cy = lot.reduce((s, l) => s + l[1], 0) / lot.length, lod = new THREE.LOD(); lod.position.set(cx - ox, Z(cx, cy), oy - cy); lod.userData.pays = nom; groupe.add(lod);
      for (const [x, y, a, e] of lot) { const H = grand ? grand[2] : 1.4, bas = Math.min(Z(x + 0.5, y), Z(x - 0.5, y), Z(x, y + 0.5), Z(x, y - 0.5)); if (nom !== "oie") { const r = grand ? grand[1] * 0.86 : 0.45 * e, l = grand ? r : (nom === "manech" || nom === "lacaune" ? 0.5 : 0.95) * e, C = Math.cos(a), S = Math.sin(a), R = [[-r, -l], [r, -l], [r, l], [-r, l]].map(([u, v]) => [x + u * C - v * S, y + u * S + v * C]), b = boiteDe(R); collisions.push({ r: R, faite: bas + H * e, minx: b[0], miny: b[1], maxx: b[2], maxy: b[3] }); } }
      lireObjet(nom).then((T) => {
        if (!T) return;
        T.etages.forEach(([geo, mat], k) => {
          const im = new THREE.InstancedMesh(geo, mat, lot.length);
          lot.forEach(([x, y, a, e], i) => { const r = grand ? grand[1] * 0.7 : 0.5, z = grand ? Math.min(Z(x + r, y), Z(x - r, y), Z(x, y + r), Z(x, y - r), Z(x, y)) : Z(x, y); im.setMatrixAt(i, m4.compose(new THREE.Vector3(x - cx, z - lod.position.y - (grand ? 0.04 : 0.01), cy - y), q4.setFromAxisAngle(Y, a), new THREE.Vector3(e, e, e))); });
          im.castShadow = !k; im.receiveShadow = true; im.computeBoundingSphere(); lod.addLevel(im, k ? (grand && grand[2] > 5 ? 70 : 32) * Math.max(0.7, Q.facteur) : 0, 0.05);
        });
        lod.addLevel(new THREE.Object3D(), (grand && grand[2] > 5 ? 1100 : grand ? 420 : 380) * Math.max(0.6, Q.facteur), 0.05); lod.updateMatrixWorld(true);
      });
    }
  }
  return { groupe, collisions, arbres };
}
