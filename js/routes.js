// Rubans de voies (outils/routes.py → routes.json) : chaussée lisse posée sur le sol aplani.
// t : goudron (enrobé, marquage m = 0 aucun, 1 axe, 2 axe + rives), gravier (cailloux blancs),
// chemin (deux bandes de roulement en cailloux blancs, herbe au milieu), terre (sentier).
import * as THREE from "../vendor/three.module.min.js";
import { matiere } from "./rendu.js";

let graine = 11;
const alea = () => ((graine = (graine * 16807) % 2147483647) / 2147483647);

function toile(l, h, dessin, transparent = false) {
  const c = document.createElement("canvas");
  c.width = l; c.height = h;
  const g = c.getContext("2d");
  dessin(g, l, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.ClampToEdgeWrapping; t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.generateMipmaps = true;
  t.userData.transparent = transparent;
  return t;
}

function grain(g, l, h, n, couleurs, taille) {
  for (let k = 0; k < n; k++) {
    g.fillStyle = couleurs[Math.floor(alea() * couleurs.length)];
    const s = taille[0] + alea() * (taille[1] - taille[0]);
    g.fillRect(alea() * l, alea() * h, s, s);
  }
}

// enrobé usé (réflexion ≈ 0,12) : 256 px de large (toute la chaussée), 512 px = 13 m (tiret de 3 m, intervalle de 10 m)
function enrobe(marque) {
  return (g, l, h) => {
    g.fillStyle = "#636364"; g.fillRect(0, 0, l, h);
    grain(g, l, h, 26000, ["#5c5c5e", "#6b6b6c", "#606062", "#727170", "#575759", "#7b7975"], [0.6, 1.4]);
    // traces de roues un peu plus lisses et plus claires
    for (const x of [0.25, 0.75]) {
      const d = g.createLinearGradient(l * (x - 0.12), 0, l * (x + 0.12), 0);
      d.addColorStop(0, "rgba(118,118,119,0)"); d.addColorStop(0.5, "rgba(118,118,119,0.16)"); d.addColorStop(1, "rgba(118,118,119,0)");
      g.fillStyle = d; g.fillRect(l * (x - 0.12), 0, l * 0.24, h);
    }
    // bords usés
    const b = g.createLinearGradient(0, 0, l * 0.06, 0);
    b.addColorStop(0, "rgba(70,62,50,0.55)"); b.addColorStop(1, "rgba(70,62,50,0)");
    g.fillStyle = b; g.fillRect(0, 0, l * 0.06, h);
    g.save(); g.translate(l, 0); g.scale(-1, 1); g.fillRect(0, 0, l * 0.06, h); g.restore();
    g.fillStyle = "rgba(222,221,212,0.86)";
    if (marque >= 1) g.fillRect(l / 2 - 2.5, 0, 5, h * 3 / 13);                 // axe : tiret 3 m / 13 m
    if (marque >= 2) { g.fillRect(l * 0.05, 0, 4, h); g.fillRect(l * 0.95 - 4, 0, 4, h); } // rives continues
  };
}
// entre deux voies réunies (voies.js) : double ligne continue, ou bande hachurée quand l'espace est large
function entreVoies(zebra) {
  return (g, l, h) => {
    g.fillStyle = "#636364"; g.fillRect(0, 0, l, h);
    grain(g, l, h, 26000, ["#5c5c5e", "#6b6b6c", "#606062", "#727170", "#575759", "#7b7975"], [0.6, 1.4]);
    const blanc = "rgba(222,221,212,0.86)"; g.fillStyle = blanc;
    if (!zebra) { g.fillRect(l * 0.37, 0, l * 0.09, h); g.fillRect(l * 0.54, 0, l * 0.09, h); return; }
    g.fillRect(l * 0.15, 0, l * 0.045, h); g.fillRect(l * 0.805, 0, l * 0.045, h);
    g.save(); g.beginPath(); g.rect(l * 0.17, 0, l * 0.66, h); g.clip();
    for (let k = -1; k <= 4; k++) { const y = k * h / 4; g.beginPath(); g.moveTo(l * 0.17, y); g.lineTo(l * 0.83, y + h * 0.17); g.lineTo(l * 0.83, y + h * 0.17 + 20); g.lineTo(l * 0.17, y + 20); g.closePath(); g.fill(); }
    g.restore();
  };
}
// cailloux blancs (calcaire) : 256 px = toute la largeur, 256 px = 4 m
function cailloux(g, l, h, x0 = 0, x1 = l) {
  g.fillStyle = "#cfc8b8"; g.fillRect(x0, 0, x1 - x0, h);
  grain(g, x1 - x0, h, 3500, ["#e9e5da", "#d8d1c2", "#bfb6a4", "#f2efe7", "#a99f8c"], [1.5, 4.5]);
}
function gravier(g, l, h) {
  cailloux(g, l, h);
  grain(g, l, h, 1200, ["rgba(120,110,90,0.35)", "rgba(255,255,250,0.5)"], [2, 5]);
  bordsDoux(g, l, h, 0.12);
}
function chemin(g, l, h) {
  g.fillStyle = "#d6cfbf"; g.fillRect(0, 0, l, h);
  grain(g, l, h, 4000, ["#ebe7dc", "#d4ccbb", "#bcb39f", "#f4f1ea", "#a79d89"], [1.5, 4]);
  // bande d'herbe au milieu et herbe sur les bords
  for (const [a, b] of [[0.40, 0.60], [0, 0.07], [0.93, 1]]) {
    g.fillStyle = "rgba(96,112,58,0.85)"; g.fillRect(l * a, 0, l * (b - a), h);
    grain(g, l * (b - a), h, 600, ["#7d8f4a", "#5e7036", "#93a35c"], [1, 3]);
  }
  for (let k = 0; k < 900; k++) {   // herbe qui déborde, irrégulière
    g.fillStyle = ["#6f8440", "#58692f", "#8a9b55"][k % 3];
    const x = (alea() < 0.5 ? 0.40 + (alea() - 0.5) * 0.06 : 0.60 + (alea() - 0.5) * 0.06) * l;
    g.fillRect(x, alea() * h, 2, 3 + alea() * 4);
  }
  bordsDoux(g, l, h, 0.1);
}
function terre(g, l, h) {
  g.fillStyle = "#8d7556"; g.fillRect(0, 0, l, h);
  grain(g, l, h, 3000, ["#7a6348", "#a08866", "#6b553c", "#b39b78"], [1, 3]);
  bordsDoux(g, l, h, 0.25);
}
// bords en fondu (transparence) : le ruban se mêle au sol
function bordsDoux(g, l, h, f) {
  g.globalCompositeOperation = "destination-out";
  for (const [x0, x1, a0, a1] of [[0, l * f, 1, 0], [l * (1 - f), l, 0, 1]]) {
    const d = g.createLinearGradient(x0, 0, x1, 0);
    d.addColorStop(0, `rgba(0,0,0,${a0})`); d.addColorStop(1, `rgba(0,0,0,${a1})`);
    g.fillStyle = d; g.fillRect(x0, 0, x1 - x0, h);
  }
  g.globalCompositeOperation = "source-over";
}

let MATS = null;
function materiaux() {
  if (MATS) return MATS;
  const m = (tex, transparent, rang, scan = ["asphalte", null, 0.85]) => matiere({ scan,
    map: tex, rug: rang === 3 ? 0.88 : 0.97, relief: rang === 3 ? 0.003 : 0.02, derive: true, patine: 0.45, eau: rang === 3 ? 2 : 1, transparent, depthWrite: !transparent, polygonOffset: true, polygonOffsetFactor: -1 - rang, polygonOffsetUnits: -2 - rang * 2,
  });
  MATS = {
    goudron0: m(toile(256, 512, enrobe(0)), false, 3), goudron1: m(toile(256, 512, enrobe(1)), false, 3),
    goudron2: m(toile(256, 512, enrobe(2)), false, 3),
    goudronaxe: m(toile(256, 512, entreVoies(false)), false, 2), goudronzebra: m(toile(256, 512, entreVoies(true)), false, 2),
    gravier: m(toile(256, 256, gravier, true), true, 2, ["gravier", null, 0.8]), chemin: m(toile(256, 256, chemin, true), true, 1, ["gravier", null, 0.7]),
    terre: m(toile(256, 256, terre, true), true, 0, ["terre", null, 0.9]), bas: matiere({ color: 0x6e6552, patine: 0.5 }),
  };
  return MATS;
}
const REPETE = { goudron: 13, gravier: 4, chemin: 4, terre: 4 };

// ------------------------------------------------------------------ une chaussée qui a vécu : bombé, tassements, nids-de-poule
// Le même calcul sert au dessin et aux roues. Tout s'annule aux extrémités du ruban : les carrefours restent raccordés.
const hacher = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const bruit = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (hacher(i, j) * (1 - a) + hacher(i + 1, j) * a) * (1 - b) + (hacher(i, j + 1) * (1 - a) + hacher(i + 1, j + 1) * a) * b; };
const doux = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// u : 0 à l'axe, 1 au bord ; demi : demi-largeur ; bout : distance (m) à l'extrémité du ruban ; m : marquage (route entretenue : moins de défauts)
export function reliefChaussee(x, y, u, demi, bout, m) {
  const f = doux(0, 9, bout); if (!f) return 0;
  const v = Math.min(u, 1), usure = m >= 2 ? 0.45 : m === 1 ? 0.75 : 1;
  const bombe = Math.min(0.075, demi * 0.024) * (1 - v * v);                                                       // 2,4 % vers les bords
  const bord = doux(0.5, 1, v) * doux(0.42, 0.8, bruit(x / 9, y / 9)) * 0.04;                                       // affaissement des rives
  const orniere = Math.exp(-(((v - 0.5) / 0.16) ** 2)) * doux(0.45, 0.85, bruit(x / 21 + 7, y / 21)) * 0.018;       // ornières
  return f * (bombe - usure * (bord + orniere) + usure * 0.014 * (bruit(x / 5 + 31, y / 5) - 0.5));
}
// défauts ponctuels d'un ruban, toujours les mêmes : [x, y, rayon, profondeur, genre, angle, longueur]
// genres : 0 à 2 nid-de-poule, 3 rustine, 4 faïençage, 5 fissure en long, 6 fissure en travers, 7 bord mangé
export function defautsChaussee(r) {
  if (r._d) return r._d;
  const D = [], P = r.p; r._d = D;
  if (r.t !== "goudron" || P.length < 2) return D;
  let L = 0; const S = [0]; for (let k = 1; k < P.length; k++) S.push((L += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1])));
  const pas = r.m >= 2 ? 34 : r.m === 1 ? 20 : 11, a0 = Math.round(P[0][0] * 10), b0 = Math.round(P[0][1] * 10); let k = 1;
  for (let c = 0, s = pas * 0.6; s < L - 5; s += pas, c++) {
    const h = (n) => hacher(a0 + c * 17 + n * 101, b0 - c * 29 + n * 53), t = s + (h(0) - 0.5) * pas * 0.8;
    if (t < 5 || t > L - 5 || h(1) < 0.3) continue;
    while (k > 1 && S[k - 1] > t) k--; while (k < P.length - 1 && S[k] < t) k++;
    const A = P[k - 1], B = P[k], l = S[k] - S[k - 1] || 1, q = (t - S[k - 1]) / l, ux = (B[0] - A[0]) / l, uy = (B[1] - A[1]) / l, demi = r.w / 2, g = h(2), cote = h(3) < 0.5 ? -1 : 1, ang = Math.atan2(uy, ux);
    const poser = (lat, rr, p, genre, a, lg) => D.push([A[0] + q * l * ux - uy * lat, A[1] + q * l * uy + ux * lat, rr, p, genre, a, lg]);
    const trous = r.m >= 2 ? 0.05 : r.m === 1 ? 0.14 : 0.3;
    if (g < trous) {                                             // nid-de-poule, souvent accompagné d'un petit
      const lat = cote * demi * (0.35 + 0.5 * h(4)), rr = 0.22 + 0.33 * h(5);
      poser(lat, rr, 0.03 + 0.045 * h(6), Math.floor(h(7) * 3), h(8) * 6.28, rr * (1 + 0.4 * h(9)));
      if (h(10) < 0.5) { const v = lat + (h(11) - 0.5) * 1.4; if (Math.abs(v) < demi - 0.3) D.push([D.at(-1)[0] + ux * (0.8 + h(12)) - uy * (v - lat), D.at(-1)[1] + uy * (0.8 + h(12)) + ux * (v - lat), 0.18, 0.025, 1, h(13) * 6.28, 0.2]); }
    } else if (g < 0.5) poser(cote * demi * 0.5 * h(4), 0.45 + 0.4 * h(5), 0, 3, ang, 0.7 + 1.6 * h(6));
    else if (g < 0.62) poser(cote * demi * 0.55, 0.55 + 0.3 * h(5), 0, 4, ang, 1 + 1.2 * h(6));
    else if (g < 0.78) poser(cote * demi * (0.1 + 0.6 * h(4)), 0.3, 0, 5, ang, 1.6 + 2.2 * h(6));
    else if (g < 0.86) poser(0, 0.3, 0, 6, ang + Math.PI / 2, demi * 0.92);
    else poser(cote * (demi - 0.22), 0.28, 0, 7, ang + (cote > 0 ? 0 : Math.PI), 0.9 + 1.4 * h(6));
  }
  return D;
}
// creux des nids-de-poule sous une roue
export function creuxChaussee(D, x, y) {
  let z = 0;
  for (const [a, b, r, p] of D) if (p) { const d = Math.hypot(x - a, y - b) / r; if (d < 1) z = Math.max(z, p * (1 - d ** 4)); }
  return z;
}

// planche des défauts : 4 x 2 cases de 256 px
function planche() {
  const c = document.createElement("canvas"); c.width = 1024; c.height = 512; const g = c.getContext("2d");
  const case_ = (n, f) => { g.save(); g.beginPath(); g.rect((n % 4) * 256, (n >> 2) * 256, 256, 256); g.clip(); g.translate((n % 4) * 256 + 128, (n >> 2) * 256 + 128); f(); g.restore(); };
  let lobe = 0;                 // contour en lobes, propre à chaque case : un trou de chaussée n'est jamais rond
  const tache = (R, jeu, couleur, ec = 1) => { const n = 26, f = []; for (let k = 0; k < n; k++) f.push(1 - jeu * alea()); g.beginPath(); for (let k = 0; k <= n; k++) { const a = (k % n) / n * 6.2832, r = R * (f[k % n] + f[(k + 1) % n]) / 2 * (0.8 + 0.12 * Math.sin(2 * a + lobe) + 0.08 * Math.sin(3 * a + lobe * 2.7)); g[k ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r * ec); } g.closePath(); g.fillStyle = couleur; g.fill(); };
  const cailloux_ = (n, R, coul) => { for (let k = 0; k < n; k++) { const a = alea() * 6.2832, r = Math.sqrt(alea()) * R; g.fillStyle = coul[Math.floor(alea() * coul.length)]; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 1.5 + alea() * 4, 0, 7); g.fill(); } };
  const fissure = (x, y, a, l, e) => { g.strokeStyle = "rgba(28,27,26,0.8)"; g.lineWidth = e; g.lineCap = "round"; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < l; k += 9) { a += (alea() - 0.5) * 0.55; x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); } g.stroke(); return [x, y, a]; };
  for (let n = 0; n < 3; n++) case_(n, () => {
    lobe = 1 + n * 2.1;
    tache(118, 0.22, "rgba(60,58,56,0.35)"); tache(106, 0.24, "rgba(128,125,119,0.95)"); tache(98, 0.2, "#2b2927");                 // lèvre cassée claire, paroi à l'ombre
    g.save(); g.translate(5, 8); tache(84, 0.2, n === 2 ? "#4b443a" : "#5b5145"); cailloux_(170, 76, ["#8b8071", "#6e6456", "#a39a8b", "#4c443a"]); g.restore();
    if (n === 2) { g.save(); g.translate(8, 14); tache(50, 0.25, "rgba(46,54,60,0.92)"); g.globalAlpha = 0.35; g.translate(-8, -10); tache(26, 0.3, "#8fa0ab", 0.5); g.restore(); }      // un peu d'eau au fond
    for (let k = 0; k < 6; k++) { const a = alea() * 6.28; fissure(Math.cos(a) * 96, Math.sin(a) * 96, a, 24, 2); }
  });
  case_(3, () => { g.fillStyle = "rgba(34,33,33,0.9)"; g.beginPath(); g.moveTo(-119, -112); g.lineTo(116, -118); g.lineTo(120, 113); g.lineTo(-114, 119); g.closePath(); g.fill(); g.fillStyle = "#464647"; g.fillRect(-110, -108, 220, 217); for (let k = 0; k < 2600; k++) { g.fillStyle = ["#3d3d3f", "#515152", "#48484a"][k % 3]; g.fillRect(-110 + alea() * 218, -108 + alea() * 215, 2, 2); } });
  case_(4, () => { for (let k = 0; k < 46; k++) { const a = alea() * 6.28, r = Math.sqrt(alea()) * 95; fissure(Math.cos(a) * r, Math.sin(a) * r, alea() * 6.28, 34, 1.8); } });
  case_(5, () => { let q = [-122, (alea() - 0.5) * 30, 0]; for (let k = 0; k < 4; k++) { q = fissure(q[0], q[1], (alea() - 0.5) * 0.3, 62, 4); if (alea() < 0.8) fissure(q[0], q[1], q[2] + (alea() < 0.5 ? 1 : -1), 40, 2); } });
  case_(6, () => { let q = [-122, 0, 0]; for (let k = 0; k < 4; k++) q = fissure(q[0], q[1], (alea() - 0.5) * 0.25, 62, 3.5); });
  case_(7, () => { g.fillStyle = "#6d6350"; g.beginPath(); g.moveTo(-126, -128); for (let x = -126; x <= 126; x += 14) g.lineTo(x, 128 - 30 - (1 - (x / 126) ** 2) * 150 * (0.6 + 0.4 * alea())); g.lineTo(126, 128); g.lineTo(-126, 128); g.closePath(); g.fill(); g.globalCompositeOperation = "source-atop"; g.translate(0, 40); cailloux_(260, 130, ["#8d8371", "#5d5444", "#a79e8d", "#7c7260"]); g.globalCompositeOperation = "source-over"; });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

// routes : [{ t, w, m, r, p: [[x, y, z], …] }] ; o = coin de la dalle (repère du groupe)
export function* construireRoutes(routes, o = [0, 0]) {
  const M = materiaux();
  M.defauts ||= matiere({ map: planche(), eau: 2, rug: 0.98, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -12 });
  const seaux = new Map();
  const seau = (k) => { if (!seaux.has(k)) seaux.set(k, { p: [], uv: [], i: [] }); return seaux.get(k); };
  let nr = 0;
  for (const r of routes) {
    if (++nr % 12 === 0) yield;
    const gou = r.t === "goudron", P = gou ? resserrer(r.p) : r.p;
    if (P.length < 2) continue;
    let LT = 0, dist = 0; for (let k = 1; k < P.length; k++) LT += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]);
    const cle = r.t === "goudron" ? `goudron${r.m}` : r.t;
    const S = seau(cle), B = r.t === "goudron" ? seau("bas") : null;
    const demi = r.w / 2, dz = 0.03 + r.r * 0.01;
    let v = 0;
    const base = S.p.length / 3, baseB = B ? B.p.length / 3 : 0;
    for (let k = 0; k < P.length; k++) {
      const a = P[Math.max(k - 1, 0)], c = P[Math.min(k + 1, P.length - 1)], b = P[k];
      // normale en onglet (moyenne des segments voisins), bornée dans les virages serrés
      let n1x = 0, n1y = 0, n2x = 0, n2y = 0;
      if (k > 0) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; n1x = -(b[1] - a[1]) / L; n1y = (b[0] - a[0]) / L; }
      if (k < P.length - 1) { const L = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1; n2x = -(c[1] - b[1]) / L; n2y = (c[0] - b[0]) / L; }
      if (k === 0) { n1x = n2x; n1y = n2y; }
      if (k === P.length - 1) { n2x = n1x; n2y = n1y; }
      let nx = n1x + n2x, ny = n1y + n2y;
      const nl = Math.hypot(nx, ny) || 1;
      nx /= nl; ny /= nl;
      const cosd = Math.max(nx * n1x + ny * n1y, 0.5);
      // demi-largeurs gauche / droite par point (rues ajustées au bâti, outils/bourg.py)
      const e = (b.length > 3 ? b[3] : demi) / cosd, e2 = (b.length > 4 ? b[4] : demi) / cosd;
      if (k > 0) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); v += l / REPETE[r.t]; dist += l; }
      const x = b[0] - o[0], y = b[1] - o[1], z = b[2] + dz;
      let zg = z, zd = z;
      if (gou) {                                       // cinq points en travers : bombé et rives tassées, bord un peu irrégulier
        const bout = r.rempli ? 0 : Math.min(dist, LT - dist), f = doux(0, 9, bout);
        TRAVERS.forEach((u, q) => {
          const E = u > 0 ? e : e2, j = Math.abs(u) === 1 ? f * 0.16 * (bruit(b[0] / 2.3 + u * 40, b[1] / 2.3) - 0.5) : 0, l = u * (E + j), zz = z + (r.rempli ? u * b[5] : 0) + reliefChaussee(b[0] + nx * u * E, b[1] + ny * u * E, Math.abs(u), E, bout, r.m);
          S.p.push(x + nx * l, zz, -(y + ny * l)); S.uv.push((1 - u) / 2, v);
          if (q === 0) zg = zz; if (q === 4) zd = zz;
        });
      } else { S.p.push(x + nx * e, z, -(y + ny * e), x - nx * e2, z, -(y - ny * e2)); S.uv.push(0, v, 1, v); }
      if (B) {  // flancs : cachent le jour entre la chaussée et le sol
        const f = e + 0.25, f2 = e2 + 0.25;
        B.p.push(x + nx * (e + 0.08), zg - 0.02, -(y + ny * (e + 0.08)), x + nx * f, z - 0.5, -(y + ny * f),
                 x - nx * (e2 + 0.08), zd - 0.02, -(y - ny * (e2 + 0.08)), x - nx * f2, z - 0.5, -(y - ny * f2));
        B.uv.push(0, 0, 0, 0, 0, 0, 0, 0);
      }
      if (k > 0) {
        if (gou) { const i = base + 5 * k; for (let q = 0; q < 4; q++) S.i.push(i - 5 + q, i - 4 + q, i + q, i - 4 + q, i + 1 + q, i + q); }
        else { const i = base + 2 * k; S.i.push(i - 2, i - 1, i, i - 1, i + 1, i); }
        if (B) {
          const j = baseB + 4 * k;
          B.i.push(j - 4, j, j - 3, j - 3, j, j + 1, j - 2, j - 1, j + 2, j - 1, j + 3, j + 2);
        }
      }
    }
  }
  // défauts : carreaux posés sur la chaussée, à la hauteur exacte du ruban sous chaque point
  yield;
  const DD = { p: [], uv: [], i: [] };
  for (const r of routes) for (const [x, y, rr, , genre, a, lg] of defautsChaussee(r)) {
    const ca = Math.cos(a), sa = Math.sin(a), n0 = DD.p.length / 3, u0 = (genre % 4) / 4, v0 = genre < 4 ? 0.5 : 0, pts = [];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const s = (i - 1) * lg, t = (j - 1) * rr, px = x + s * ca - t * sa, py = y + s * sa + t * ca; pts.push([px, py, surRuban(r, px, py), u0 + 0.004 + (i / 2) * 0.242, v0 + 0.496 - (j / 2) * 0.488]); }
    if (pts.some((p) => Number.isNaN(p[2]))) continue;
    for (const p of pts) { DD.p.push(p[0] - o[0], p[2] + 0.006, -(p[1] - o[1])); DD.uv.push(p[3], p[4]); }
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const k = n0 + 3 * j + i; DD.i.push(k, k + 1, k + 3, k + 1, k + 4, k + 3); }
  }
  if (DD.i.length) seaux.set("defauts", DD);
  const groupe = new THREE.Group();
  for (const [k, S] of seaux) {
    if (!S.i.length) continue;
    yield;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(S.p, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(S.uv, 2));
    g.setIndex(S.i);
    g.computeVertexNormals();
    // normales vers le haut (la face est vue d'en haut, quel que soit le sens du tracé)
    const nrm = g.attributes.normal;
    if (k !== "bas") for (let q = 0; q < nrm.count; q++) if (nrm.getY(q) < 0) nrm.setXYZ(q, -nrm.getX(q), -nrm.getY(q), -nrm.getZ(q));
    const mesh = new THREE.Mesh(g, M[k]);
    mesh.material.side = THREE.DoubleSide;
    mesh.receiveShadow = true;
    mesh.renderOrder = k === "bas" ? 0 : k === "defauts" ? 2 : 1;
    groupe.add(mesh);
  }
  return groupe;
}

const TRAVERS = [1, 0.55, 0, -0.55, -1];
// un point au plus tous les 4 m : le bombé et les tassements ont de quoi se dessiner
function resserrer(P) {
  const R = [P[0]];
  for (let k = 1; k < P.length; k++) {
    const a = P[k - 1], b = P[k], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4);
    for (let q = 1; q < n; q++) R.push(a.map((v, i) => v + ((b[i] ?? v) - v) * (q / n)));
    R.push(b);
  }
  return R;
}
// altitude du ruban (sans les creux) sous un point proche de son axe
function surRuban(r, x, y) {
  const P = r.p; let s = 0, m = null, T = 0;
  for (let k = 1; k < P.length; k++) {
    const [ax, ay, az] = P[k - 1], [bx, by, bz] = P[k], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (L * L))), d = Math.hypot(x - ax - t * dx, y - ay - t * dy);
    if (!m || d < m[0]) m = [d, az + t * (bz - az), T + t * L];
    T += L;
  }
  return m[0] > r.w / 2 + 0.6 ? NaN : m[1] + 0.03 + r.r * 0.01 + reliefChaussee(x, y, m[0] / (r.w / 2), r.w / 2, Math.min(m[2], T - m[2]), r.m);
}
