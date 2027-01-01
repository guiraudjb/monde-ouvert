// Préparation « course » posée sur n'importe quel modèle : la carrosserie est relevée une fois (dessus et côtés), puis les bandes, numéros, ailes, élargisseurs et phares en suivent la forme.
import * as THREE from "../vendor/three.module.min.js";
import { matiere, mouiller } from "./rendu.js";
import { VERSION } from "./versions_course.js";
import { Forme } from "./vehicules.js";

const PAS = 0.02, NOIR = 0x1b1c1e, CHROME = 0xa9adb2, PHARE = 0xf4f0d8, prets = new Map();
let MAT = null;
// relevé d'une face : cote la plus haute (ou la plus extérieure) tous les 2 cm
function releve(tris, a, b, c, sens, B) {
  const a0 = B.min.getComponent(a) - 0.04, b0 = B.min.getComponent(b) - 0.04, W = Math.ceil((B.max.getComponent(a) - a0 + 0.06) / PAS), H = Math.ceil((B.max.getComponent(b) - b0 + 0.06) / PAS), v = new Float32Array(W * H).fill(-1e9);
  for (let i = 0; i < tris.length; i += 9) {
    const x0 = (tris[i + a] - a0) / PAS, y0 = (tris[i + b] - b0) / PAS, x1 = (tris[i + 3 + a] - a0) / PAS, y1 = (tris[i + 3 + b] - b0) / PAS, x2 = (tris[i + 6 + a] - a0) / PAS, y2 = (tris[i + 6 + b] - b0) / PAS;
    const d = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0); if (Math.abs(d) < 1e-6) continue;
    const z0 = tris[i + c] * sens, z1 = tris[i + 3 + c] * sens, z2 = tris[i + 6 + c] * sens;
    for (let y = Math.max(0, Math.ceil(Math.min(y0, y1, y2))), ym = Math.min(H - 1, Math.floor(Math.max(y0, y1, y2))); y <= ym; y++) for (let x = Math.max(0, Math.ceil(Math.min(x0, x1, x2))), xm = Math.min(W - 1, Math.floor(Math.max(x0, x1, x2))); x <= xm; x++) {
      const u = ((x - x0) * (y2 - y0) - (x2 - x0) * (y - y0)) / d, w = ((x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)) / d;
      if (u < -1e-4 || w < -1e-4 || u + w > 1.0001) continue;
      const z = z0 + (z1 - z0) * u + (z2 - z0) * w; if (z > v[y * W + x]) v[y * W + x] = z;
    }
  }
  return { a, b, c, sens, a0, b0, W, H, v, lire(p, q) { const x = Math.round((p - a0) / PAS), y = Math.round((q - b0) / PAS); return x < 0 || y < 0 || x >= W || y >= H || v[y * W + x] < -1e8 ? NaN : v[y * W + x]; } };
}
// film collé sur une face, entre p0..p1 et q0..q1 ; les vitres inclinées, les trous et les arêtes restent nus
function coller(D, R, [p0, p1, q0, q1], uv, pente, garder) {
  const n = 2, e = n * PAS, i0 = Math.max(0, Math.round((p0 - R.a0) / PAS)), i1 = Math.min(R.W - 1 - n, Math.round((p1 - R.a0) / PAS)), j0 = Math.max(0, Math.round((q0 - R.b0) / PAS)), j1 = Math.min(R.H - 1 - n, Math.round((q1 - R.b0) / PAS));
  for (let j = j0; j < j1; j += n) for (let i = i0; i < i1; i += n) {
    const A = R.v[j * R.W + i], B = R.v[j * R.W + i + n], C = R.v[(j + n) * R.W + i], E = R.v[(j + n) * R.W + i + n];
    if (Math.min(A, B, C, E) < -1e8 || Math.abs(B - A) + Math.abs(E - C) > 2 * e * pente[0] || Math.abs(C - A) + Math.abs(E - B) > 2 * e * pente[1] || Math.abs(A + E - B - C) > 0.03) continue;
    const p = R.a0 + i * PAS, q = R.b0 + j * PAS; if (garder && !garder(p, q, A)) continue;
    const S = [[p, q, A], [p + e, q, B], [p + e, q + e, E], [p, q + e, C]].map(([s, t, h]) => { const P = [0, 0, 0]; P[R.a] = s; P[R.b] = t; P[R.c] = (h + 0.008) * R.sens; return { P, u: uv(s, t) }; });
    const N = [0, 0, 0]; N[R.a] = -(B - A + E - C) / (2 * e); N[R.b] = -(C - A + E - B) / (2 * e); N[R.c] = R.sens; const l = Math.hypot(...N);
    for (const k of R.sens > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) { D.p.push(...S[k].P); D.n.push(N[0] / l, N[1] / l, N[2] / l); D.u.push(...S[k].u); }
  }
}
const hexa = (c) => "#" + c.toString(16).padStart(6, "0");
const clair = (c) => ((c >> 16) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11) > 120;
// planche des films : en haut le dessus (l'avant à gauche), en bas le flanc
function planche(K, L, l, toit, porte) {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 512; const g = c.getContext("2d"), b = hexa(K.b), b2 = hexa(K.b2 ?? K.b), X = (m) => m / L * 1024, Y = (m) => 160 + m / l * 320;
  const rond = (x, y, r, angle, k = 1) => { g.save(); g.translate(x, y); g.scale(1, k); g.rotate(angle); g.fillStyle = clair(K.c) ? "#17181a" : "#f4f3ee"; g.beginPath(); g.arc(0, 0, r * 1.1, 0, 7); g.fill(); g.fillStyle = clair(K.c) ? "#f4f3ee" : "#17181a"; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.fillStyle = clair(K.c) ? "#17181a" : "#f4f3ee"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `900 ${r * (K.n > 99 ? 0.95 : 1.35)}px Arial, sans-serif`; g.fillText(K.n, 0, r * 0.08); g.restore(); };
  // dessus
  g.save(); g.beginPath(); g.rect(0, 0, 1024, 320); g.clip();
  if (K.bandes === "double") { g.fillStyle = b; g.fillRect(0, Y(-0.3), 1024, Y(0.2) - Y(0)); g.fillRect(0, Y(0.1), 1024, Y(0.2) - Y(0)); if (K.b2 !== undefined) { g.fillStyle = b2; g.fillRect(0, Y(-0.07), 1024, Y(0.14) - Y(0)); } }
  else if (K.bandes === "large") { g.fillStyle = b; g.fillRect(0, Y(-0.36), 1024, Y(0.72) - Y(0)); if (K.b2 !== undefined) { g.fillStyle = b2; g.fillRect(0, Y(-0.46), 1024, Y(0.06) - Y(0)); g.fillRect(0, Y(0.4), 1024, Y(0.06) - Y(0)); } }
  else if (K.bandes === "cote") { g.fillStyle = b; g.fillRect(0, Y(0.3), 1024, Y(0.16) - Y(0)); if (K.b2 !== undefined) { g.fillStyle = b2; g.fillRect(0, Y(0.48), 1024, Y(0.08) - Y(0)); } }
  else if (K.bandes === "damier") { const t = X(0.16); for (let i = 0; i * t < 1024; i++) for (let j = 0; j < 6; j++) { g.fillStyle = (i + j) % 2 ? b : b2; g.fillRect(i * t, Y(-0.48 + j * 0.16), t + 1, Y(0.16) - Y(0) + 1); } }
  if (K.n && toit) { const r = Math.min(0.34, toit[1] * 0.42), k = (320 / l) / (1024 / L); rond(X(toit[0]), 160, X(r), Math.PI / 2 * -1, k); }
  g.restore();
  // flanc : bande du bas, nom, numéro
  const h = 192, y0 = 320, k = porte[1] / porte[0];      // k : hauteur / longueur
  g.save(); g.beginPath(); g.rect(0, y0, 1024, h); g.clip();
  const bas = y0 + h * 0.64; g.fillStyle = b; g.fillRect(0, bas, 1024, h * 0.3); if (K.b2 !== undefined) { g.fillStyle = b2; g.fillRect(0, bas - h * 0.1, 1024, h * 0.08); }
  const sy = h / (1024 * k);
  if (K.mot) { g.save(); g.translate(20, bas + h * 0.16); g.scale(1, sy); g.fillStyle = clair(K.b) ? "#17181a" : "#f4f3ee"; g.textBaseline = "middle"; g.font = `italic 900 ${h * 0.25 / sy}px Arial, sans-serif`; g.fillText(K.mot, 0, 0, 560); g.restore(); }
  if (K.n) rond(700, y0 + h * 0.46, Math.min(h * 0.4 / sy, 190), 0, sy);
  g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// élargisseur d'aile : un arc autour de la roue, x = flanc
function elargisseur(f, x, y, z, r, c, e) {
  const s = Math.sign(x), P = [], n = 14, a0 = -0.12, a1 = Math.PI + 0.12, q = (a, b, d, g) => P.push(...a, ...b, ...d, ...a, ...d, ...g);
  for (let i = 0; i < n; i++) {
    const [u, v] = [i, i + 1].map((k) => a0 + (a1 - a0) * k / n), p = (a, R, X) => [X, y + Math.sin(a) * R, z + Math.cos(a) * R], X0 = x - s * 0.06, X1 = x + s * e;
    for (const [R0, A, R1, B] of [[r, X1, r * 1.1, X1], [r * 1.1, X1, r * 1.24, X0], [r, X0, r, X1]]) { const L = [p(u, R0, A), p(u, R1, B), p(v, R1, B), p(v, R0, A)]; if (s > 0) L.reverse(); q(...L); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); f.ajouter(g, c);
}
function monter(tris, roues, rayon, K) {
  const B = new THREE.Box3(); for (let i = 0; i < tris.length; i += 3) B.expandByPoint(new THREE.Vector3(tris[i], tris[i + 1], tris[i + 2]));
  const dessus = releve(tris, 0, 2, 1, 1, B), droite = releve(tris, 2, 1, 0, 1, B), gauche = releve(tris, 2, 1, 0, -1, B), f = new Forme(), D = { p: [], n: [], u: [] };
  const Z0 = B.min.z, Z1 = B.max.z, L = Z1 - Z0, H = B.max.y, bas = B.min.y;
  // largeur de la caisse sans les rétroviseurs : au milieu de la hauteur
  const flanc = (z, y) => Math.max(...[-0.06, 0, 0.06].map((d) => droite.lire(z + d, y)).filter((v) => v > 0), -1), l2 = [0.25, 0.4, 0.6, 0.75].map((t) => flanc(Z0 + L * t, bas + (H - bas) * 0.35)).filter((v) => v > 0).sort((a, b) => a - b), demi = l2.length ? l2[l2.length >> 1] : B.max.x * 0.9, l = demi * 2;
  const Y = (z, x = 0) => dessus.lire(x, z), haut = (z) => { const v = [0, 0.1, -0.1, 0.25].map((x) => Y(z, x)).filter((q) => !Number.isNaN(q)); v.sort((a, b) => a - b); return v.length ? v[v.length >> 1] : NaN; };      // médiane : ni antenne, ni essuie-glace
  let t0 = null, t1 = null, toit = 0; for (let z = Z0; z <= Z1; z += 0.04) toit = Math.max(toit, haut(z) || 0);      // le toit sans l'antenne ; sa fin : là où il plonge vers la lunette
  for (let z = Z0; z <= Z1; z += 0.04) { const h = haut(z); if (h > toit - 0.1 || (t0 !== null && h > toit - 0.24 && haut(z - 0.12) - h < 0.045)) { t0 ??= z; t1 = z; } }
  const av = roues.filter((r) => r[2] < 0), ar = roues.filter((r) => r[2] >= 0), za = av.length ? Math.max(...av.map((r) => r[2])) : Z0 + L * 0.2, zr = ar.length ? Math.min(...ar.map((r) => r[2])) : Z1 - L * 0.22;
  const capot = Math.min(haut(Z0 + (za - Z0) * 0.9) || H * 0.6, H * 0.72), ceinture = Math.min(capot, bas + (H - bas) * 0.6);
  // films
  const long = roues.length > 4, d0 = long ? Z0 + L * 0.36 : za + rayon * 1.6, d1 = long ? Z1 - 0.6 : zr - rayon * 1.3, e0 = long ? bas + 1.7 : bas + 0.1, e1 = long ? H - 0.5 : ceinture, lp = Math.max(0.4, d1 - d0);
  if (K.bandes) coller(D, dessus, [-demi * 0.8, demi * 0.8, Z0, Z1], (x, z) => [(z - Z0) / L, 1 - (0.3125 - x / l * 0.625)], [0.5, 0.42], (x, z, h) => h > bas + (H - bas) * 0.35);
  if (K.bandes || K.mot) for (const [R, s] of [[droite, 1], [gauche, -1]]) coller(D, R, [d0, d1, e0, e1], (z, y) => [s > 0 ? 1 - (z - d0) / lp : (z - d0) / lp, (y - e0) / (e1 - e0) * 0.375], [0.5, 0.9], (z, y, h) => h > demi * 0.72);
  // aile arrière
  const coul = K.b2 ?? K.b, aile = (y, z, w, p, pied) => { f.boite(w, 0.025, p, K.aile === "becquet" ? K.c : NOIR, { y, z, rx: -0.14 }); for (const s of [-1, 1]) { f.boite(0.025, pied > 0.1 ? 0.17 : 0.06, p * 1.15, coul, { x: s * w / 2, y: y - 0.01, z }); if (pied > 0.03) f.boite(0.03, pied + 0.04, p * 0.5, NOIR, { x: s * w * 0.3, y: y - pied / 2, z }); } };
  const hayon = Z1 - t1 < 0.75 || K.aile === "toit", zc = Z1 - 0.22, hc = haut(zc) || capot;
  if (K.aile === "becquet") { if (hayon) aile(haut(t1 - 0.03) + 0.045, t1 + 0.05, l * 0.72, 0.2, 0.045); else aile(hc + 0.07, zc + 0.08, l * 0.8, 0.18, 0.07); }
  else if (K.aile === "toit") { const h = haut(t1 - 0.1) || H; aile(h + 0.17, t1 - 0.02, l * 0.82, 0.26, 0.17); f.boite(l * 0.7, 0.02, 0.16, NOIR, { y: h + 0.05, z: t1 + 0.03, rx: -0.14 }); }
  else if (K.aile === "coffre") aile(hc + 0.27, zc + 0.04, l * 0.88, 0.28, 0.27);
  // élargisseurs, lame avant, bas de caisse
  const large = (K.pneu || 1) >= 1.2;
  if (roues.length === 4 && large) for (const [x, y, z] of roues) { let X = 0; for (const a of [0.5, 0.9, 1.57, 2.2, 2.6]) { const q = flanc(z + Math.cos(a) * rayon * 1.24, y + Math.sin(a) * rayon * 1.24); if (q > 0) X = Math.max(X, q); } X ||= demi; elargisseur(f, Math.sign(x) * Math.min(X, demi * 1.06), y, z, rayon * 1.16, K.c, 0.035 + ((K.pneu || 1) - 1) * 0.06); }
  const nez = (y) => { for (let z = Z0; z < Z0 + 0.5; z += PAS) if (droite.lire(z, y) > 0) return z; return NaN; };
  if ((K.garde || 0) < 0) { let y = bas + 0.06; while (y < bas + 0.4 && !(nez(y) < Z0 + 0.22)) y += 0.02; f.boite(l * 0.82, 0.025, 0.22, NOIR, { y: y + 0.005, z: (nez(y) || Z0) + 0.09 }); for (const s of [-1, 1]) f.boite(0.05, 0.07, Math.max(0.3, d1 - d0), NOIR, { x: s * (demi - 0.01), y: bas + 0.07, z: (d0 + d1) / 2 }); }
  // phares longue portée au bord du capot, prise d'air, pots, bavettes
  if (K.phares) { let z = Z0 + 0.1, y = NaN; for (; z < za; z += 0.04) { y = haut(z); if (y > bas + (capot - bas) * 0.72) break; } const r = Math.min(0.1, l * 0.055); if (!(y > 0)) { y = capot; z = Z0 + 0.12; }
    f.boite(l * 0.62, 0.03, 0.04, NOIR, { y: y + 0.03, z: z + 0.06 });
    for (let i = 0; i < K.phares; i++) { const x = (i - (K.phares - 1) / 2) * r * 2.25; f.tube(r, r * 0.75, 0.09, NOIR, { x, y: y + r + 0.03, z: z + 0.05, rx: -Math.PI / 2 }, 14).tube(r * 0.88, r * 0.88, 0.012, PHARE, { x, y: y + r + 0.03, z: z + 0.0, rx: Math.PI / 2 }, 14); } }
  if (K.prise) { const z = (Z0 + za) / 2 + 0.25, h = haut(z); if (h < H * 0.85) f.profil([[z - 0.2, h - 0.02], [z - 0.17, h + 0.085], [z + 0.22, h + 0.03], [z + 0.24, h - 0.02]], l * 0.3, K.c).boite(l * 0.27, 0.06, 0.02, NOIR, { y: h + 0.04, z: z - 0.19 }); }
  let yp = bas + 0.05; while (yp < bas + 0.45 && !(droite.lire(Z1 - 0.07, yp) > 0)) yp += 0.02;      // bas du pare-chocs arrière
  if (K.pot === "arriere") for (const s of l > 1.55 ? [-1, 1] : [1]) f.tube(0.045, 0.045, 0.22, CHROME, { x: s * l * 0.3, y: yp - 0.02, z: Z1 - 0.07, rx: Math.PI / 2 }, 12).tube(0.036, 0.036, 0.224, 0x0c0c0d, { x: s * l * 0.3, y: yp - 0.02, z: Z1 - 0.07, rx: Math.PI / 2 }, 12);
  else if (K.pot === "cote") for (const s of [-1, 1]) f.tube(0.045, 0.045, 0.5, CHROME, { x: s * (demi + 0.01), y: bas + 0.04, z: d1 - 0.22, rx: Math.PI / 2 }, 12);
  else if (K.pot === "haut") for (const s of [-1, 1]) { const z = Math.min(0, za + rayon + 0.5); f.tube(0.07, 0.07, 1.1, CHROME, { x: s * Math.min(demi * 0.9, 1.1), y: (haut(z) || H) * 0.95, z }, 12); }
  if (K.bavettes && roues.length === 4) for (const [x, y, z] of roues) f.boite(0.24, rayon * 0.9, 0.015, K.b, { x: x * 1.02, y: y * 0.72, z: z + rayon * 1.13 });
  const decor = new THREE.BufferGeometry(); decor.setAttribute("position", new THREE.Float32BufferAttribute(D.p, 3)); decor.setAttribute("normal", new THREE.Float32BufferAttribute(D.n, 3)); decor.setAttribute("uv", new THREE.Float32BufferAttribute(D.u, 2));
  const mat = D.p.length ? mouiller(matiere({ map: planche(K, L, l, t0 === null ? null : [(t0 + t1) / 2 - Z0, Math.min(l, t1 - t0)], [lp, e1 - e0]), alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide, rug: 0.45, metal: 0.05 }), 3) : null;
  return { solide: f.p.length ? f.geometrie() : null, decor, mat, K };
}
// deux-roues : plaques à numéro devant et sur les côtés
function plaques(K, L) {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"); g.fillStyle = hexa(K.b); g.fillRect(0, 0, 128, 128); g.fillStyle = clair(K.b) ? "#17181a" : "#f4f3ee"; g.font = "900 84px Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(K.n, 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const P = [], U = [], N = [];
  const pose = (x, y, z, ry) => { const q = new THREE.PlaneGeometry(0.24, 0.24).toNonIndexed().rotateY(ry).translate(x, y, z); P.push(...q.attributes.position.array); N.push(...q.attributes.normal.array); U.push(...q.attributes.uv.array); };
  pose(0, 0.82, -L * 0.72, Math.PI); pose(0.17, 0.6, L * 0.55, Math.PI / 2); pose(-0.17, 0.6, L * 0.55, -Math.PI / 2);
  const d = new THREE.BufferGeometry(); d.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); d.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); d.setAttribute("uv", new THREE.Float32BufferAttribute(U, 2));
  return { solide: null, decor: d, mat: mouiller(matiere({ map: t, side: THREE.DoubleSide, rug: 0.5 }), 3), K };
}
// jantes peintes : le coeur clair de la roue prend la couleur de la préparation
const jantes = new Map();
function jante(g, couleur) {
  const cle = g.uuid + couleur; if (jantes.has(cle)) return jantes.get(cle);
  const h = g.clone(), P = g.attributes.position.array, C = new Float32Array(g.attributes.color.array), k = new THREE.Color(couleur); let R = 0; for (let i = 0; i < P.length; i += 3) R = Math.max(R, Math.hypot(P[i + 1], P[i + 2]));
  for (let i = 0; i < P.length; i += 3) if (Math.hypot(P[i + 1], P[i + 2]) < R * 0.72 && Math.max(C[i], C[i + 1], C[i + 2]) > 0.1) { C[i] = k.r; C[i + 1] = k.g; C[i + 2] = k.b; }
  h.setAttribute("color", new THREE.BufferAttribute(C, 3)); jantes.set(cle, h); return h;
}
// pose la préparation sur le véhicule v ; niveaux : groupes où la montrer (détail, de loin)
export function equiper(v, niveaux, modele) {
  const V = VERSION.get(v.type); if (!V) return; const K = V.kit, roues = v.roues || [], cle = v.type + "|" + modele, dy = K.deux ? 0 : K.garde || 0, n0 = niveaux[0];
  if (!prets.has(cle)) {
    if (K.deux) prets.set(cle, plaques(K, v.f.L));
    else {
      const T = [], p = new THREE.Vector3();
      for (const m of n0.children) {
        if (!m.isMesh || roues.includes(m) || m.material.transparent) continue; m.updateMatrix(); const P = m.geometry.attributes.position, I = m.geometry.index, n = I ? I.count : P.count;
        for (let i = 0; i < n; i++) { p.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(m.matrix); T.push(p.x, p.y, p.z); }
      }
      prets.set(cle, monter(T, roues.map((m) => m.position.toArray()), v.rayonRoue || 0.32, K));
    }
  }
  const E = prets.get(cle); MAT ||= mouiller(matiere({ vertexColors: true, side: THREE.DoubleSide, rug: 0.45, metal: 0.15 }), 3);
  for (const n of niveaux) {
    for (const m of n.children) if (!roues.includes(m)) m.position.y += dy;
    for (const [g, mat] of [[E.solide, MAT], [E.decor, E.mat]]) if (g && mat) { const m = new THREE.Mesh(g, mat); m.castShadow = mat === MAT; m.receiveShadow = true; m.userData.commun = true; m.position.y = dy; n.add(m); }
  }
  for (const m of roues) { const w = K.pneu || 1; m.scale.x = w; if (K.jante && m.geometry.attributes.color) m.geometry = jante(m.geometry, K.jante); if (!K.deux) m.position.x += Math.sign(m.position.x) * (w - 1) * 0.1; }
}
