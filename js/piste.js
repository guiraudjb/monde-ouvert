// Pistes de course (pistes.js, écrit par outils/pistes.py) : le long des circuits, la route est élargie, aplanie et dégagée, en course ou non.
//   sol      : le relief est ramené au niveau de la chaussée, avec un talus de raccord
//   décor    : rubans d'origine, arbres, panneaux, fossés, cultures, ponts étroits retirés de l'emprise
//   en course: barrières continues des deux côtés, vibreurs, panneaux de virage ; on ne sort plus de la piste
import * as THREE from "../vendor/three.module.min.js";
import { PISTES } from "./pistes.js";
import { matiere } from "./rendu.js";

const CASE = 20, PLAT = 5, TALUS = 9, PORTEE = 5.5 + PLAT + TALUS, OX = 489000, OY = 6398000;
const lisse = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const POSES = new Map(), grille = new Map(), parDalle = new Map();
// points : [x, y, z, gauche, droite, pont, distance]
for (const [id, v] of Object.entries(PISTES)) {
  const a = [0, 0, 0, 0, 0, 0], P = []; let d = 0;
  for (let k = 1; k < v.length; k += 6) {
    for (let q = 0; q < 6; q++) a[q] += v[k + q];
    const p = [a[0] / 10, a[1] / 10, a[2] / 100, a[3] / 10, a[4] / 10, a[5]], b = P[P.length - 1];
    if (b) d += Math.hypot(p[0] - b[0], p[1] - b[1]); p.push(d); P.push(p);
  }
  if (v[0]) P.push([...P[0].slice(0, 6), d + Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1])]);
  const piste = { id, boucle: !!v[0], P }; POSES.set(id, piste);
  for (let k = 1; k < P.length; k++) {
    const A = P[k - 1], B = P[k], s = { piste, k, A, B }, X = [A[0], B[0]], Y = [A[1], B[1]];
    for (let i = Math.floor((Math.min(...X) - PORTEE) / CASE); i <= Math.floor((Math.max(...X) + PORTEE) / CASE); i++)
      for (let j = Math.floor((Math.min(...Y) - PORTEE) / CASE); j <= Math.floor((Math.max(...Y) + PORTEE) / CASE); j++) { const c = i + "," + j; if (!grille.has(c)) grille.set(c, []); grille.get(c).push(s); }
    for (const x of [-PORTEE, PORTEE]) for (const y of [-PORTEE, PORTEE]) { const c = Math.floor((A[0] + x + OX) / 1000) + "_" + Math.floor((A[1] + y + OY) / 1000); if (!parDalle.has(c)) parDalle.set(c, new Set()); parDalle.get(c).add(s); }
  }
}
export const pisteDe = (id) => POSES.get(id);
export const concerne = (k) => parDalle.has(k);

// piste la plus proche d'un point : { bord : distance au bord (négative dans l'emprise), lat, z, demi, pont, d, bout }
export function pres(x, y, seule = null) {
  const l = grille.get(Math.floor(x / CASE) + "," + Math.floor(y / CASE)); if (!l) return null; let m = null;
  for (const { piste, k, A, B } of l) {
    if (seule && piste.id !== seule) continue;
    const dx = B[0] - A[0], dy = B[1] - A[1], L2 = dx * dx + dy * dy || 1e-9, brut = ((x - A[0]) * dx + (y - A[1]) * dy) / L2, t = Math.max(0, Math.min(1, brut));
    const ex = x - A[0] - t * dx, ey = y - A[1] - t * dy, r = Math.hypot(ex, ey), c = ex * dy - ey * dx >= 0 ? 1 : -1, i = c > 0 ? 4 : 3, demi = A[i] + t * (B[i] - A[i]), bord = r - demi;
    if (m && bord >= m.bord) continue;
    const bout = !piste.boucle && (k === 1 && brut < 0 || k === piste.P.length - 1 && brut > 1);
    m = { piste, k, bord, lat: c * r, z: A[2] + t * (B[2] - A[2]), demi, pont: !!(A[5] && B[5]), rive: !!(A[5] || B[5]), d: A[6] + t * (B[6] - A[6]), bout };
  }
  return m;
}
const dedans = (x, y, marge = 0) => { const p = pres(x, y); return !!p && p.bord < marge && !p.bout; };
// altitude ramenée à celle de la piste ; un ouvrage à un autre niveau (pont au-dessus, route dessous) garde la sienne
function poser(x, y, z, creux = 0) {      // creux : c'est le sol lui-même, remblayé ou déblayé quel que soit l'écart (remparts)
  const p = pres(x, y); if (!p || p.pont || p.bord > PLAT + TALUS || !creux && Math.abs(z - p.z) > (p.bord < PLAT ? 7 : 4)) return z;
  return z + (p.z - creux - z) * (1 - lisse(PLAT, PLAT + TALUS, p.bord));
}
// relief d'une dalle (grille de 4 m) ; sous un tablier le sol reste le sien
export function amenagerSol(k, h, o, N, PAS) {
  if (!parDalle.has(k)) return;
  const vus = new Set();
  for (const { A, B } of parDalle.get(k)) {
    const i0 = Math.max(0, Math.floor((Math.min(A[0], B[0]) - PORTEE - o[0]) / PAS)), i1 = Math.min(N - 1, Math.ceil((Math.max(A[0], B[0]) + PORTEE - o[0]) / PAS));
    const j0 = Math.max(0, Math.floor((o[1] + 1000 - Math.max(A[1], B[1]) - PORTEE) / PAS)), j1 = Math.min(N - 1, Math.ceil((o[1] + 1000 - Math.min(A[1], B[1]) + PORTEE) / PAS));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const n = j * N + i; if (vus.has(n)) continue; vus.add(n); h[n] = poser(o[0] + i * PAS, o[1] + 1000 - j * PAS, h[n], 0.14); }
  }
}
const semer = (P, pas) => { const R = [P[0]]; for (let k = 1; k < P.length; k++) { const a = P[k - 1], b = P[k], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / pas); for (let q = 1; q < n; q++) R.push(a.map((v, i) => v + ((b[i] ?? v) - v) * (q / n))); R.push(b); } return R; };
// ligne coupée là où elle entre dans l'emprise
function couper(P, marge, garder = () => false) {
  const S = []; let c = [];
  for (const p of semer(P, 2.5)) if (dedans(p[0], p[1], marge) && !garder(p)) { if (c.length > 1) S.push(c); c = []; } else c.push(p);
  if (c.length > 1) S.push(c); return S;
}
const touche = (P, m) => P.some(([x, y]) => { const p = pres(x, y); return p && p.bord < m; }) || P.some((b, k) => k && Math.hypot(b[0] - P[k - 1][0], b[1] - P[k - 1][1]) > 12) && semer(P, 6).some(([x, y]) => { const p = pres(x, y); return p && p.bord < m; });

// décor d'une dalle, avant sa construction (les listes reçues sont modifiées)
export function degager(d) {
  const { k, routes, campagne, signal, remarq, json } = d; let { arbres } = d; if (!parDalle.has(k)) return { arbres, routes };
  const neuves = [];
  for (const r of routes || []) {
    if (!touche(r.p, PLAT + TALUS)) { neuves.push(r); continue; }
    const autre = (p) => { const q = pres(p[0], p[1]); return !q.pont && Math.abs(p[2] - q.z) > 3.5 || q.pont && q.z - p[2] > 3; };      // passe dessus ou dessous
    for (const P of couper(r.p, -0.25, autre)) neuves.push({ ...r, p: P.map((p) => { const q = [...p]; q[2] = poser(p[0], p[1], p[2]); return q; }) });
  }
  const garde = [];
  for (let i = 0; i < arbres.length; i += 3) { const p = pres(arbres[i], arbres[i + 1]); if (!p || p.bout || p.bord > 2 + Math.min(2.5, arbres[i + 2] * 0.18)) garde.push(arbres[i], arbres[i + 1], arbres[i + 2]); }
  arbres = new Float32Array(garde);
  if (signal) {
    for (const [g, m] of [["p", 0.9], ["b", 0.9], ["m", 0.4]]) if (signal[g]) signal[g] = signal[g].filter((q) => !dedans(q[1], q[2], m));
    if (signal.g) signal.g = signal.g.filter((G) => Array.isArray(G) && !G.some((q) => Array.isArray(q) && dedans(q[0], q[1], 0.9)));
  }
  if (campagne) {
    if (campagne.f) campagne.f = campagne.f.flatMap((f) => (touche(f.p, 2.5) ? couper(f.p, 2.5).map((p) => ({ ...f, p })) : [f]));
    if (campagne.b) campagne.b = campagne.b.filter((b) => !(Array.isArray(b) && typeof b[0] === "number" && dedans(b[0], b[1], 2.5)));
    // parcelle qui mord sur l'emprise : son bord est repoussé, du côté où elle se trouve
    for (const p of campagne.p || []) if (touche(p.p, 1.5)) {
      let s = 0; const Q = semer(p.p, 4); for (const q of Q) { const e = pres(q[0], q[1]); if (e) s += e.lat; }
      p.p = Q.map((q) => { const e = pres(q[0], q[1]); if (!e || e.bord > 1.5 || e.bout) return q; const A = e.piste.P[e.k - 1], B = e.piste.P[e.k], L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, c = s < 0 ? -1 : 1, v = c * ((c < 0 ? A[3] : A[4]) + 1.6) - e.lat; return [q[0] + (B[1] - A[1]) / L * v, q[1] - (B[0] - A[0]) / L * v, ...q.slice(2)]; });
    }
  }
  if (remarq && remarq.mo) remarq.mo = remarq.mo.filter((q) => !dedans(q[0], q[1], 1));
  // sol peint en enrobé sous la piste
  for (const s of parDalle.get(k)) if (!s.A[5]) json.rues.push({ nat: "Route à 1 chaussée", l: s.A[3] + s.A[4] + 0.6, p: [[s.A[0], s.A[1]], [s.B[0], s.B[1]]] });
  return { arbres, routes: neuves };
}

// ponts d'un secteur : ceux que la piste emprunte sont remplacés par un tablier à sa largeur
export function degagerPonts(ponts) {
  const S = [];
  for (const p0 of ponts) {
    if (!touche(p0.p, p0.l / 2)) { S.push(p0); continue; }
    const p = { ...p0, p: semer(p0.p, 2) };      // points assez serrés pour couper juste
    const suit = p.p.map((q) => { const e = pres(q[0], q[1]); return !!e && !e.bout && q[2] - e.z < 3.2 && q[2] - e.z > -2.5 && e.bord < p.l / 2 - (e.rive ? 0.4 : 0); });      // emprunté, ou trop bas pour passer dessous
    if (!suit.some(Boolean)) { S.push(p0); continue; }
    let c = []; for (let k = 0; k <= p.p.length; k++) if (k < p.p.length && !suit[k]) c.push(p.p[k]); else { if (c.length > 1 && Math.hypot(c[0][0] - c.at(-1)[0], c[0][1] - c.at(-1)[1]) > 6) S.push({ ...p, p: c }); c = []; }
  }
  return S;
}
export function pontsDePiste() {
  const S = [];
  for (const { P } of POSES.values()) { let c = []; for (const p of [...P, null]) if (p && p[5]) c.push(p); else { if (c.length > 1) S.push({ n: "", nat: "Route à 1 chaussée", piste: true, l: 2 * Math.min(...c.map((q) => Math.min(q[3], q[4]))) + 0.5, p: c.map((q) => [q[0], q[1], q[2] - 0.02]) }); c = []; } }
  return S;
}
// milieu de la chaussée au plus près d'un point : [x, y]
export function centre(id, x, y) {
  const p = pres(x, y, id); if (!p) return [x, y];
  const A = p.piste.P[p.k - 1], B = p.piste.P[p.k], t = (p.d - A[6]) / (B[6] - A[6] || 1), L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, e = (A[4] - A[3] + t * (B[4] - A[4] - B[3] + A[3])) / 2;
  return [A[0] + t * (B[0] - A[0]) + (B[1] - A[1]) / L * e, A[1] + t * (B[1] - A[1]) - (B[0] - A[0]) / L * e];
}
// tronçons de la dalle : ruban continu, à la largeur de chaque point
export function rubans(k) {
  if (!parDalle.has(k)) return [];
  const S = new Set([...parDalle.get(k)].filter(({ A }) => Math.floor((A[0] + OX) / 1000) + "_" + Math.floor((A[1] + OY) / 1000) === k)), R = [];
  const T = [...S].sort((a, b) => (a.piste.id < b.piste.id ? -1 : a.piste.id > b.piste.id ? 1 : a.k - b.k)); let c = null, av = null;
  for (const s of T) { if (!av || av.piste !== s.piste || av.k !== s.k - 1) { c = { piste: s.piste, i0: s.k - 1, P: [s.A] }; R.push(c); } c.P.push(s.B); av = s; }
  return R;
}
const normale = (P, k, boucle) => { const n = P.length, a = P[k ? k - 1 : boucle ? n - 2 : 0], b = P[k < n - 1 ? k + 1 : boucle ? 1 : n - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / L, -(b[0] - a[0]) / L]; };

let MAT = null;
function materiaux() {
  if (MAT) return MAT;
  const c = document.createElement("canvas"); c.width = 512; c.height = 512; const g = c.getContext("2d"); g.fillStyle = "#505154"; g.fillRect(0, 0, 512, 512);
  for (let k = 0; k < 30000; k++) { const v = 68 + Math.random() * 30 | 0; g.fillStyle = `rgb(${v},${v},${v + 2})`; g.fillRect(Math.random() * 512, Math.random() * 512, 1.3, 1.3); }
  for (const x of [0.33, 0.67]) { const d = g.createLinearGradient(512 * (x - 0.1), 0, 512 * (x + 0.1), 0); d.addColorStop(0, "rgba(30,30,32,0)"); d.addColorStop(0.5, "rgba(30,30,32,.28)"); d.addColorStop(1, "rgba(30,30,32,0)"); g.fillStyle = d; g.fillRect(512 * (x - 0.1), 0, 512 * 0.2, 512); }
  g.fillStyle = "#e9e8e2"; g.fillRect(14, 0, 8, 512); g.fillRect(490, 0, 8, 512);
  const t = new THREE.CanvasTexture(c); t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return (MAT = { piste: matiere({ map: t, eau: 2, rug: 0.92, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 }), flanc: matiere({ color: 0x6e6b60, side: THREE.DoubleSide }), course: matiere({ vertexColors: true, rug: 0.8, side: THREE.DoubleSide }) });
}
const maille = (p, i, mat, uv, col) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); if (uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); if (col) g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(i); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m; };
// ruban de la piste et segments pour les roues : [ax, ay, az, bx, by, bz, demi, dalle, type, s0, lg, LT, marquage, défauts]
export function construirePiste(k, o) {
  const M = materiaux(), G = new THREE.Group(), segs = [], p = [], uv = [], i = [], fp = [], fi = [];
  for (const { piste, i0, P: c } of rubans(k)) {
    const n0 = p.length / 3, f0 = fp.length / 3;
    c.forEach((q, j) => {
      const n = normale(piste.P, i0 + j, piste.boucle), x = q[0] - o[0], y = q[1] - o[1], z = q[2] + 0.05, v = q[6] / 11;
      p.push(x - n[0] * q[3], z, -(y - n[1] * q[3]), x, z + 0.03, -y, x + n[0] * q[4], z, -(y + n[1] * q[4])); uv.push(0, v, 0.5, v, 1, v);
      for (const [s, e] of [[-1, q[3]], [1, q[4]]]) fp.push(x + n[0] * s * e, z - 0.01, -(y + n[1] * s * e), x + n[0] * s * (e + 0.5), z - 0.4, -(y + n[1] * s * (e + 0.5)));
      if (!j) return; const a = n0 + 3 * j, b = a - 3; i.push(b, b + 1, a, b + 1, a + 1, a, b + 1, b + 2, a + 1, b + 2, a + 2, a + 1);
      const e = f0 + 4 * j, f = e - 4; if (!q[5]) fi.push(f, f + 1, e, f + 1, e + 1, e, f + 2, f + 3, e + 2, f + 3, e + 3, e + 2);
      // bande de roulement un peu décalée quand les deux côtés diffèrent
      const A = c[j - 1], B = q, w = Math.min(A[3] + A[4], B[3] + B[4]) / 2 + 0.15, da = (A[4] - A[3]) / 2, db = (B[4] - B[3]) / 2;
      segs.push([A[0] + n[0] * da, A[1] + n[1] * da, A[2] + 0.06, B[0] + n[0] * db, B[1] + n[1] * db, B[2] + 0.06, w, k, "piste", 0, 1, 1, 2, null]);
    });
  }
  if (i.length) { G.add(maille(p, i, M.piste, uv), maille(fp, fi, M.flanc)); G.children[0].renderOrder = 3; for (let q = 0, N = G.children[0].geometry.attributes.normal; q < N.count; q++) N.setXYZ(q, 0, 1, 0); }
  return { groupe: G, segs };
}

// ------------------------------------------------------------------ bornage, pendant une course seulement
// hors de la piste ? (les bouts d'un tracé ouvert restent libres)
export function hors(id, x, y) { const p = pres(x, y, id); return !p ? false : p.bord > 0.1 && !p.bout; }
const ROUGE = [0.75, 0.03, 0.03], BLANC = [0.85, 0.85, 0.83], BETON = [0.42, 0.42, 0.4], NOIR = [0.02, 0.02, 0.02];
export function construireBornage(id) {
  const { P, boucle } = POSES.get(id), n = P.length, M = materiaux(), G = new THREE.Group(), nr = P.map((q, k) => normale(P, k, boucle));
  // virage : courbure signée sur ± 3 points (positive vers la droite)
  const cap = (k) => { const a = P[k], b = P[k + 1]; return Math.atan2(b[0] - a[0], b[1] - a[1]); }, tour = (k) => (boucle ? ((k % (n - 1)) + n - 1) % (n - 1) : Math.max(0, Math.min(n - 2, k)));
  const K = P.map((_, k) => { let d = cap(tour(k + 3)) - cap(tour(k - 3)); d = Math.atan2(Math.sin(d), Math.cos(d)); return d / 24; });
  for (let b0 = 0; b0 < n - 1; b0 += 40) {
    const p = [], i = [], c = [], q4 = (a, b, d, e, col) => { const m = p.length / 3; for (const v of [a, b, d, e]) { p.push(v[0], v[2], -v[1]); c.push(...col); } i.push(m, m + 1, m + 2, m, m + 2, m + 3); };
    for (let k = b0; k < Math.min(b0 + 40, n - 1); k++) for (const [s, w] of [[-1, 3], [1, 4]]) {
      const A = P[k], B = P[k + 1], at = (t, e, z) => { const h = (A[w] + t * (B[w] - A[w]) + e) * s, nx = nr[k][0] + t * (nr[k + 1][0] - nr[k][0]), ny = nr[k][1] + t * (nr[k + 1][1] - nr[k][1]); return [A[0] + t * (B[0] - A[0]) + nx * h, A[1] + t * (B[1] - A[1]) + ny * h, A[2] + t * (B[2] - A[2]) + z]; };
      // vibreur à la corde des virages (rayon de moins de 90 m)
      if (Math.max(Math.abs(K[k]), Math.abs(K[k + 1])) > 1 / 90 && K[k] * s > 0) for (let t = 0; t < 4; t++) q4(at(t / 4, -0.85, 0.085), at(t / 4, -0.02, 0.13), at((t + 1) / 4, -0.02, 0.13), at((t + 1) / 4, -0.85, 0.085), t % 2 ? BLANC : ROUGE);
      // barrière : pas en travers d'une autre partie de la piste
      const m = at(0.5, 0.35, 0), e = pres(m[0], m[1], id); if (e && e.bord < 0.1) continue;
      for (let t = 0; t < 2; t++) { const a = t / 2, b = a + 0.49, col = (k * 2 + t) % 2 ? BLANC : ROUGE;
        q4(at(a, 0.12, -0.35), at(b, 0.12, -0.35), at(b, 0.2, 0.55), at(a, 0.2, 0.55), BETON); q4(at(a, 0.2, 0.55), at(b, 0.2, 0.55), at(b, 0.24, 0.95), at(a, 0.24, 0.95), col); q4(at(a, 0.24, 0.95), at(b, 0.24, 0.95), at(b, 0.46, 0.95), at(a, 0.46, 0.95), col); q4(at(a, 0.46, 0.95), at(b, 0.46, 0.95), at(b, 0.6, -0.5), at(a, 0.6, -0.5), BETON); }
      // panneaux à chevrons à l'extérieur des virages serrés
      if (Math.abs(K[k]) > 1 / 60 && K[k] * s < 0 && k % 2 === 0) { const x = at(0.5, 0.42, 0.95), t = [(B[0] - A[0]) / 4, (B[1] - A[1]) / 4], v = (u, z) => [x[0] + t[0] * u - nr[k][0] * s * 0.03, x[1] + t[1] * u - nr[k][1] * s * 0.03, x[2] + z], f = (u, z) => { const r = v(u, z); return [r[0] - nr[k][0] * s * 0.04, r[1] - nr[k][1] * s * 0.04, r[2]]; };
        q4(v(-1, 0.05), v(1, 0.05), v(1, 1.15), v(-1, 1.15), NOIR); for (const u of [-0.75, 0.05]) { q4(f(u, 0.15), f(u + 0.35, 0.15), f(u + 0.7, 0.6), f(u + 0.35, 0.6), BLANC); q4(f(u + 0.35, 0.6), f(u + 0.7, 0.6), f(u + 0.35, 1.05), f(u, 1.05), BLANC); } }
    }
    if (i.length) { const m = maille(p, i, M.course, null, c); m.castShadow = true; G.add(m); }
  }
  return G;
}
