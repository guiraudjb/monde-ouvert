// Maisons probables : volumes géométriques simples tirés de outils/maisons.py (maisons.json).
// Par bâtiment : rectangles R = [cx, cy, angle, L, W, type, égout, pente] (type 0 plat, 1 deux pans,
// 2 quatre pans, 3 appentis), murs selon l'emprise dont le haut suit le toit, débord de toit, rive,
// cheminée ; matériaux m (murs) / tm (toit), teinte du toit c (sRGB, tirée de la photo).
import * as THREE from "../vendor/three.module.min.js";
import { Q, matiere } from "./rendu.js";

const PLAT = 0, DEUX = 1, QUATRE = 2, APPENTIS = 3;
const DEBORD = 0.35, RIVE = 0.18;
const MODULE = 4, ETAGE = 3;   // motif de façade : 4 m de large, 3 m (un étage) de haut

// ------------------------------------------------------------------ textures (canvas, une seule fois)
function toile(l, h, dessin) {
  const c = document.createElement("canvas");
  const E = Q.rang ? 2 : 1;      // dessin vectoriel dans les mêmes unités, deux fois plus fin
  c.width = l * E; c.height = h * E;
  const g = c.getContext("2d", { willReadFrequently: Q.relief }); g.scale(E, E);
  dessin(g, l, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
let graine = 7;
const alea = () => ((graine = (graine * 16807) % 2147483647) / 2147483647);

// pierre irrégulière : contour un peu cassé, face nuancée, arête haute claire et arête basse sombre
function pierreDe(g, x, y, l, h, v, chaud, j = 1.2) {
  const p = (a) => a + (alea() - 0.5) * j * 1.6, c = Math.min(l, h) * 0.18;
  const trace = () => { g.beginPath(); g.moveTo(p(x + c), p(y)); g.lineTo(p(x + l - c), p(y)); g.lineTo(p(x + l), p(y + c)); g.lineTo(p(x + l), p(y + h - c)); g.lineTo(p(x + l - c), p(y + h)); g.lineTo(p(x + c), p(y + h)); g.lineTo(p(x), p(y + h - c)); g.lineTo(p(x), p(y + c)); g.closePath(); g.fill(); };
  const d = g.createLinearGradient(x, y, x + l * 0.3, y + h);
  const t = (k) => `rgb(${Math.min(255, v * k)},${Math.min(255, (v - 7 * chaud) * k)},${Math.min(255, (v - 24 * chaud) * k)})`;
  d.addColorStop(0, t(1.05)); d.addColorStop(0.6, t(0.98)); d.addColorStop(1, t(0.84));
  g.fillStyle = d; trace();
  for (let k = 0; k < (l * h) / 26; k++) {
    g.fillStyle = `rgba(${alea() < 0.6 ? "70,58,40" : "255,250,235"},${alea() * 0.16})`;
    const s = 0.5 + alea() * 1.8; g.fillRect(x + 1 + alea() * (l - 3), y + 1 + alea() * (h - 3), s * 1.6, s);
  }
}
function moellons(g, l, h) {
  g.fillStyle = "#b9b0a0"; g.fillRect(0, 0, l, h);                     // mortier
  for (let k = 0; k < 2600; k++) { const v = 150 + alea() * 70; g.fillStyle = `rgba(${v},${v - 8},${v - 22},0.5)`; g.fillRect(alea() * l, alea() * h, 1, 1); }
  for (let y = 0; y < h - 2;) {
    const hh = Math.min(8 + alea() * 7, h - y), debut = -alea() * 14;
    for (let x = debut; x < l;) {
      let ll = 9 + alea() * 19;
      if (l + debut - x - ll < 9) ll = l + debut - x;                    // dernière pierre : raccord avec la première
      const v = 188 + alea() * 62, chaud = 0.5 + alea() * 1.1, g1 = graine;
      pierreDe(g, x + 0.8, y + 0.8, ll - 1.6, hh - 1.6, v, chaud);
      if (x < 0) { const g2 = graine; graine = g1; pierreDe(g, x + l + 0.8, y + 0.8, ll - 1.6, hh - 1.6, v, chaud); graine = g2; }
      x += ll; if (x >= l + debut - 0.5) break;
    }
    y += hh;
  }
}
function enduit(g, l, h) {
  g.fillStyle = "#f4f0e8"; g.fillRect(0, 0, l, h);
  for (let k = 0; k < 5000; k++) {       // grain de sable taloché
    g.fillStyle = `rgba(${alea() < 0.55 ? "95,80,58" : "255,255,250"},${alea() * 0.13})`;
    const s = 0.4 + alea() * 1.3; g.fillRect(alea() * l, alea() * h, s * (1 + alea() * 2), s);
  }
  for (let k = 0; k < 14; k++) {         // nuances et anciennes reprises
    const x = alea() * l, y = alea() * h, ra = 14 + alea() * 34, d2 = g.createRadialGradient(x, y, 0, x, y, ra);
    const c = alea() < 0.6 ? "120,102,74" : "255,252,244"; d2.addColorStop(0, `rgba(${c},${0.05 + alea() * 0.07})`); d2.addColorStop(1, `rgba(${c},0)`);
    for (const dx of [-l, 0, l]) { g.save(); g.translate(dx, 0); g.fillStyle = d2; g.fillRect(x - ra, y - ra, 2 * ra, 2 * ra); g.restore(); }
  }
  const d = g.createLinearGradient(0, h * 0.75, 0, h);                 // pied du mur un peu sali
  d.addColorStop(0, "rgba(90,80,60,0)"); d.addColorStop(1, "rgba(90,80,60,0.12)");
  g.fillStyle = d; g.fillRect(0, 0, l, h);
}
function briques(g, l, h) {
  g.fillStyle = "#cfc6b8"; g.fillRect(0, 0, l, h);
  const bh = h / 24, bl = l / 9;
  for (let j = 0; j < 24; j++)
    for (let i = -1; i < 10; i++) {
      const v = alea();
      g.fillStyle = `rgb(${190 + v * 40},${105 + v * 35},${80 + v * 25})`;
      g.fillRect(i * bl + (j % 2) * bl / 2 + 1, j * bh + 1, bl - 2, bh - 2);
    }
}
function taille(g, l, h) {
  g.fillStyle = "#d8d0c0"; g.fillRect(0, 0, l, h);
  const bh = h / 8, bl = l / 4;
  for (let j = 0; j < 8; j++)
    for (let i = -1; i < 5; i++) {
      const v = 226 + alea() * 28;
      g.fillStyle = `rgb(${v},${v - 7},${v - 22})`;
      const g1 = graine; pierreDe(g, ((i + 5) % 5) * bl + (j % 2) * bl / 2 + 0.8 - (i < 0 ? 5 * bl : 0), j * bh + 0.8, bl - 1.6, bh - 1.6, v - 6, 0.8, 0.4); if (i < 0) graine = g1;
    }
}
function bardage(g, l, h) {
  for (let x = 0; x < l; x += 8) {
    const gr = g.createLinearGradient(x, 0, x + 8, 0);
    gr.addColorStop(0, "#c8c8c4"); gr.addColorStop(0.5, "#f2f2ee"); gr.addColorStop(1, "#a9a9a4");
    g.fillStyle = gr; g.fillRect(x, 0, 8, h);
  }
}
function bois(g, l, h) {
  for (let x = 0; x < l; x += 16) {
    const v = 200 + alea() * 50;
    g.fillStyle = `rgb(${v},${v * 0.82},${v * 0.62})`; g.fillRect(x, 0, 16, h);
    g.fillStyle = "rgba(40,25,10,0.5)"; g.fillRect(x, 0, 1.5, h);
  }
}
function verre(g, l, h) {
  g.fillStyle = "#e9f2f0"; g.fillRect(0, 0, l, h);
  g.strokeStyle = "#9fb1ad"; g.lineWidth = 3;
  for (let x = 0; x <= l; x += l / 4) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
  for (let y = 0; y <= h; y += h / 3) { g.beginPath(); g.moveTo(0, y); g.lineTo(l, y); g.stroke(); }
}
// fenêtre à volets ouverts au milieu du module (4 m x 3 m -> 256 x 192 px : 64 px / m)
function fenetre(fond, volet) {
  return (g, l, h) => {
    fond(g, l, h);
    const px = l / MODULE, x0 = l / 2 - 0.5 * px, y0 = h - 2.35 * px, lw = 1.0 * px, hw = 1.4 * px;
    g.fillStyle = "#efe9dc"; g.fillRect(x0 - 0.12 * px, y0 - 0.12 * px, lw + 0.24 * px, hw + 0.2 * px); // encadrement
    g.fillStyle = "#2f3a40"; g.fillRect(x0, y0, lw, hw);                                           // vitre
    if (!Q.pbr) { g.fillStyle = "rgba(200,220,230,0.35)"; g.fillRect(x0 + 4, y0 + 4, lw / 2 - 6, hw / 2 - 6); }    // reflet
    g.fillStyle = "#e8e2d6"; g.fillRect(x0 + lw / 2 - 2, y0, 4, hw); g.fillRect(x0, y0 + hw / 2 - 2, lw, 4);
    g.fillStyle = volet;
    for (const vx of [x0 - 0.12 * px - 0.5 * px, x0 + lw + 0.12 * px]) {
      g.fillRect(vx, y0, 0.5 * px, hw);
      g.fillStyle = "rgba(0,0,0,0.18)";
      for (let y = y0 + 6; y < y0 + hw; y += 7) g.fillRect(vx + 2, y, 0.5 * px - 4, 2);
      g.fillStyle = volet;
    }
    g.fillStyle = "#e5dfd2"; g.fillRect(x0 - 0.2 * px, y0 + hw + 0.06 * px, lw + 0.4 * px, 0.12 * px); // appui
  };
}
// porte d'entrée (1,1 m x 2,2 m) au milieu du module, encadrement de pierre, imposte vitrée
function porte(fond, couleur) {
  return (g, l, h) => {
    fond(g, l, h);
    const px = l / MODULE, x0 = l / 2 - 0.55 * px, lw = 1.1 * px, hw = 2.2 * px, y0 = h - hw;
    g.fillStyle = "#efe9dc"; g.fillRect(x0 - 0.15 * px, y0 - 0.15 * px, lw + 0.3 * px, hw + 0.15 * px);
    g.fillStyle = couleur; g.fillRect(x0, y0 + 0.35 * px, lw, hw - 0.35 * px);
    g.fillStyle = "rgba(0,0,0,0.22)";
    for (const [a, b] of [[0.1, 0.45], [0.55, 0.9]]) { g.fillRect(x0 + lw * a, y0 + 0.5 * px, lw * (b - a), 0.7 * px); g.fillRect(x0 + lw * a, y0 + 1.35 * px, lw * (b - a), 0.7 * px); }
    g.fillStyle = "#2f3a40"; g.fillRect(x0, y0, lw, 0.33 * px);                       // imposte
    g.fillStyle = "#c9b48a"; g.fillRect(x0 + lw * 0.8, y0 + 1.25 * px, 5, 5);           // poignée
    g.fillStyle = "#d9d2c3"; g.fillRect(x0 - 0.25 * px, h - 0.12 * px, lw + 0.5 * px, 0.12 * px); // seuil
  };
}
// devanture de commerce (rez-de-chaussée) : grande vitrine, menuiserie peinte, bandeau d'enseigne
function vitrine(fond, couleur) {
  return (g, l, h) => {
    fond(g, l, h);
    const px = l / MODULE, x0 = 0.35 * px, lw = l - 0.7 * px, y0 = h - 2.55 * px, hw = 2.35 * px;
    g.fillStyle = couleur; g.fillRect(x0 - 0.1 * px, y0 - 0.45 * px, lw + 0.2 * px, hw + 0.45 * px);   // menuiserie + bandeau
    g.fillStyle = "rgba(255,255,255,0.10)"; g.fillRect(x0 - 0.1 * px, y0 - 0.45 * px, lw + 0.2 * px, 0.06 * px);
    g.fillStyle = "#26323a"; g.fillRect(x0 + 0.06 * px, y0 + 0.06 * px, lw - 0.12 * px, hw - 0.5 * px); // vitre
    const r = g.createLinearGradient(x0, y0, x0 + lw, y0 + hw);
    r.addColorStop(0, "rgba(190,215,230,0.30)"); r.addColorStop(0.5, "rgba(190,215,230,0.04)"); r.addColorStop(1, "rgba(190,215,230,0.18)");
    g.fillStyle = Q.pbr ? "rgba(0,0,0,0)" : r; g.fillRect(x0 + 0.06 * px, y0 + 0.06 * px, lw - 0.12 * px, hw - 0.5 * px);
    g.fillStyle = couleur; g.fillRect(x0 + lw / 2 - 2, y0, 4, hw - 0.4 * px);                          // meneau
    g.fillStyle = "rgba(0,0,0,0.25)"; g.fillRect(x0, h - 0.44 * px, lw, 0.44 * px);                     // allège
  };
}
function tuiles(g, l, h) {     // tuile canal : colonnes de tuiles rondes, rangs qui se chevauchent (2 m x 2 m)
  g.fillStyle = "#6a6a6a"; g.fillRect(0, 0, l, h);
  const cl = l / 12, rh = h / 5;
  for (let j = 0; j < 5; j++)
    for (let i = 0; i < 12; i++) {
      const v = 0.85 + alea() * 0.3, x = i * cl, y = j * rh;
      const gr = g.createLinearGradient(x, 0, x + cl, 0);
      gr.addColorStop(0, `rgb(${150 * v},${150 * v},${150 * v})`);
      gr.addColorStop(0.45, `rgb(${250 * v},${250 * v},${250 * v})`);
      gr.addColorStop(1, `rgb(${120 * v},${120 * v},${120 * v})`);
      g.fillStyle = gr; g.fillRect(x + 1, y, cl - 2, rh + 3);
      g.fillStyle = "rgba(0,0,0,0.35)"; g.fillRect(x + 1, y + rh - 2, cl - 2, 3);
    }
}
function ardoises(g, l, h) {
  g.fillStyle = "#555"; g.fillRect(0, 0, l, h);
  const bl = l / 10, bh = h / 12;
  for (let j = 0; j < 12; j++)
    for (let i = -1; i < 11; i++) {
      const v = 170 + alea() * 60;
      g.fillStyle = `rgb(${v},${v},${v + 6})`;
      g.fillRect(i * bl + (j % 2) * bl / 2 + 1, j * bh + 1, bl - 2, bh - 2);
    }
}
function tole(g, l, h) {
  for (let x = 0; x < l; x += 12) {
    const gr = g.createLinearGradient(x, 0, x + 12, 0);
    gr.addColorStop(0, "#b8b8b8"); gr.addColorStop(0.5, "#f5f5f5"); gr.addColorStop(1, "#9a9a9a");
    g.fillStyle = gr; g.fillRect(x, 0, 12, h);
  }
}
function beton(g, l, h) {
  g.fillStyle = "#e8e6e0"; g.fillRect(0, 0, l, h);
  for (let k = 0; k < 600; k++) { g.fillStyle = `rgba(0,0,0,${alea() * 0.08})`; g.fillRect(alea() * l, alea() * h, 3, 3); }
}

// les 5 premières : choix au hasard ; toutes : couleur observée sur les photos de rue (outils/styles_facades.py)
const VOLETS = ["#6f8796", "#6b8a6a", "#8a3d36", "#b7b2a6", "#4f6f86", "#e4e0d6", "#6a4a33", "#4b4f52"];
const NOMS_VOLETS = ["bleu_gris", "vert", "bordeaux", "gris_clair", "bleu", "blanc", "marron", "gris_fonce"];
let TEX = null;
function textures() {
  if (TEX) return TEX;
  const t = {};
  const poser = (nom, l, h, f) => Object.defineProperty(t, nom, { configurable: true, enumerable: true,
    get() { const x = toile(l, h, f); Object.defineProperty(t, nom, { value: x, enumerable: true }); return x; } });
  const fonds = { pierre: moellons, enduit, brique: briques, taille, bardage, bois, verre };
  for (const [nom, f] of Object.entries(fonds)) poser(nom, 256, 192, f);
  for (const nom of ["pierre", "enduit", "brique"])
    VOLETS.forEach((v, k) => {
      poser(`${nom}_f${k}`, 256, 192, fenetre(fonds[nom], v));
      poser(`${nom}_p${k}`, 256, 192, porte(fonds[nom], v));
      poser(`${nom}_v${k}`, 256, 192, vitrine(fonds[nom], v));
    });
  for (const [nom, f] of [["tuile", tuiles], ["ardoise", ardoises], ["tole", tole], ["beton", beton], ["toit_verre", verre]]) poser(nom, 256, 256, f);
  return (TEX = t);
}
const BLANC = new THREE.Color(1, 1, 1), SOMBRE = new THREE.Color(0.07, 0.065, 0.06);
const MATS = new Map();
// rugosité, relief (m), salissures, métal
const FINITIONS = {
  pierre: [0.93, 0.05, 0.55, 0], enduit: [0.95, 0.012, 0.5, 0], brique: [0.9, 0.03, 0.45, 0], taille: [0.9, 0.03, 0.5, 0], bardage: [0.5, 0.03, 0.3, 0.35],
  bois: [0.85, 0.02, 0.5, 0], verre: [0.12, 0.004, 0, 0], tuile: [0.88, 0.07, 0.75, 0], ardoise: [0.6, 0.02, 0.5, 0], tole: [0.45, 0.04, 0.45, 0.5], beton: [0.92, 0.008, 0.5, 0], toit_verre: [0.1, 0.004, 0, 0],
};
function materiau(nom) {
  if (!MATS.has(nom)) {
    const f = nom.split("_")[0], [rug, relief, patine, metal] = FINITIONS[nom] || FINITIONS[f] || [0.9, 0.01, 0.4, 0];
    MATS.set(nom, matiere({ map: textures()[nom], vertexColors: true, side: THREE.DoubleSide, rug, relief, patine, metal, derive: true }));
  }
  return MATS.get(nom);
}

const TEINTES_MURS = {
  pierre: [[238, 222, 190], [228, 210, 176], [245, 232, 205], [222, 204, 172], [236, 218, 182]],
  enduit: [[246, 236, 214], [240, 222, 192], [250, 244, 230], [236, 214, 180], [244, 230, 200]],
  brique: [[255, 250, 245], [240, 232, 226]],
  taille: [[236, 224, 196], [228, 214, 184]],
  bardage: [[160, 166, 160], [148, 160, 150], [182, 176, 162]],
  bois: [[200, 170, 135], [175, 145, 110]],
  verre: [[235, 245, 245]],
};

// ------------------------------------------------------------------ géométrie d'un toit
function zRect(r, x, y) {
  const [cx, cy, a, L, W, typ, e, k] = r;
  const dx = x - cx, dy = y - cy, ca = Math.cos(a), sa = Math.sin(a);
  const s = dx * ca + dy * sa, t = -dx * sa + dy * ca;
  const f = typ === DEUX ? W / 2 - Math.abs(t) : typ === QUATRE ? Math.min(W / 2 - Math.abs(t), L / 2 - Math.abs(s))
    : typ === APPENTIS ? t + W / 2 : 0;
  return e + k * f;
}
// étendue du toit dans le repère du rectangle [s0, s1, t0, t1] : débord seulement sur les côtés libres
// (r[8] : bits des côtés adossés à un voisin ou au reste du bâtiment, 1 +s, 2 -s, 4 +t, 8 -t)
function etendue(r) {
  if (r._e) return r._e;
  const [, , , L, W, typ] = r, c = r[8] || 0, o = typ === PLAT ? 0.05 : DEBORD;
  const ob = (bit) => (c & bit ? 0.02 : o);
  return (r._e = [-L / 2 - ob(2), L / 2 + ob(1), -W / 2 - ob(8), W / 2 + ob(4)]);
}
function dansRect(r, x, y, marge) {
  const [cx, cy, a] = r, [s0, s1, t0, t1] = etendue(r);
  const dx = x - cx, dy = y - cy, ca = Math.cos(a), sa = Math.sin(a);
  const s = dx * ca + dy * sa, t = -dx * sa + dy * ca;
  return s >= s0 - marge && s <= s1 + marge && t >= t0 - marge && t <= t1 + marge;
}

// lignes de cassure d'un rectangle, sous la forme (α s + β t = γ) dans son repère
function cassures(r) {
  const [, , , L, W, typ] = r, [s0, s1, t0, t1] = etendue(r);
  const l = [[1, 0, s1 + 0.01], [1, 0, s0 - 0.01], [0, 1, t1 + 0.01], [0, 1, t0 - 0.01]];
  if (typ === DEUX || typ === QUATRE) l.push([0, 1, 0]);
  if (typ === QUATRE) { const d = L / 2 - W / 2; l.push([1, -1, d], [1, 1, d], [-1, -1, d], [-1, 1, d], [1, 0, d], [1, 0, -d]); }
  return l;
}

export function construireMaisons(bat, maisons, terrain, o = [0, 0], rues = [], halles = new Set()) {
  // index des voies (cases de 20 m) : la porte d'entrée donne sur la voie la plus proche
  const CASE = 20, idxRues = new Map();
  for (const r of rues) {
    if (r.nat === "Sentier" || r.nat === "Escalier") continue;
    for (let k = 0; k < r.p.length - 1; k++) {
      const [ax, ay] = r.p[k], [bx, by] = r.p[k + 1];
      for (let i = Math.floor(Math.min(ax, bx) / CASE); i <= Math.floor(Math.max(ax, bx) / CASE); i++)
        for (let j = Math.floor(Math.min(ay, by) / CASE); j <= Math.floor(Math.max(ay, by) / CASE); j++) {
          const c = i + "," + j;
          if (!idxRues.has(c)) idxRues.set(c, []);
          idxRues.get(c).push([ax, ay, bx, by]);
        }
    }
  }
  const distRue = (x, y) => {
    let m = Infinity;
    const ci = Math.floor(x / CASE), cj = Math.floor(y / CASE);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++)
      for (const [ax, ay, bx, by] of idxRues.get(i + "," + j) || []) {
        const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-9;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2));
        m = Math.min(m, Math.hypot(x - ax - t * dx, y - ay - t * dy));
      }
    return m;
  };
  const [ox, oy] = o;
  const seaux = new Map();
  const aretes = new Map();
  const seau = (nom) => { if (!seaux.has(nom)) seaux.set(nom, { p: [], uv: [], c: [] }); return seaux.get(nom); };
  const col = new THREE.Color();
  const collisions = [];

  const tri = (S, pts, uvs, c) => {     // pts : 3 points [x, y, z] (repère du jeu)
    for (let k = 0; k < 3; k++) {
      S.p.push(pts[k][0] - ox, pts[k][2], oy - pts[k][1]);
      S.uv.push(uvs[k][0], uvs[k][1]);
      S.c.push(c.r, c.g, c.b);
    }
  };
  // polygone convexe d'un plan de toit, en éventail, normale vers le haut, UV le long de la pente
  const pan = (S, pts, c) => {
    const [a, b, d] = pts;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;   // (x, y, z) du jeu, z = haut
    if (nz < 0) { pts = pts.slice().reverse(); nx = -nx; ny = -ny; nz = -nz; }
    const nh = Math.hypot(nx, ny);
    // direction de la pente (descendante) et horizontale
    let gx = 1, gy = 0;
    if (nh > 1e-6) { gx = nx / nh; gy = ny / nh; }
    const raideur = nh > 1e-6 ? Math.hypot(nh, nz) / nz : 1;
    const uv = (p) => [(-gy * p[0] + gx * p[1]) / 2, ((gx * p[0] + gy * p[1]) * raideur) / 2];
    for (let k = 1; k < pts.length - 1; k++) tri(S, [pts[0], pts[k], pts[k + 1]], [uv(pts[0]), uv(pts[k]), uv(pts[k + 1])], c);
  };

  for (let n = 0; n < bat.length; n++) {
    const b = bat[n], M = maisons[n];
    if (!M) continue;
    let r = b.r;
    let aire = 0;
    for (let i = 0; i < r.length; i++) { const [x1, y1] = r[i], [x2, y2] = r[(i + 1) % r.length]; aire += x1 * y2 - x2 * y1; }
    if (aire < 0) r = r.slice().reverse();
    const zs = r.map(([x, y]) => terrain.hauteur(x, y));
    const base = Math.min(...zs) - 0.6, zref = Math.max(...zs);
    const h = Math.abs(Math.floor(r[0][0] * 7 + r[0][1] * 13));
    const R = M.R;
    const zToit = (x, y) => {
      let z = -Infinity;
      for (const q of R) if (dansRect(q, x, y, 0.02)) z = Math.max(z, zRect(q, x, y));
      return z === -Infinity ? M.e : z;
    };

    // ---- teintes
    const tm = M.tm === "verre" ? "toit_verre" : M.tm;
    const teinteToit = new THREE.Color().setRGB(M.c[0] / 255, M.c[1] / 255, M.c[2] / 255, THREE.SRGBColorSpace);
    const tl = TEINTES_MURS[M.m] || TEINTES_MURS.pierre;
    let tc = tl[h % tl.length];
    if (M.mc) {  // teinte mesurée sur la photo de rue : éclaircie (ombre de la prise de vue), saturation adoucie
      const mx = Math.max(...M.mc, 1), k = 246 / mx, gris = (M.mc[0] + M.mc[1] + M.mc[2]) / 3 * k;
      tc = M.mc.map((v) => Math.min(255, gris + (v * k - gris) * 0.6));
    }
    const teinteMur = new THREE.Color().setRGB(tc[0] / 255, tc[1] / 255, tc[2] / 255, THREE.SRGBColorSpace);
    const rive = teinteToit.clone().multiplyScalar(0.55);
    const avecFen = !!M.f && (M.m === "pierre" || M.m === "enduit" || M.m === "brique");
    const vol = M.vc && NOMS_VOLETS.includes(M.vc) ? NOMS_VOLETS.indexOf(M.vc) : h % 5;
    const murFen = avecFen ? seau(`${M.m}_f${vol}`) : null, murNu = seau(M.m in TEINTES_MURS ? M.m : "pierre");

    // ---- murs : soubassement, étages de fenêtres (modules entiers), pignon ; haut = toit
    const murPorte = avecFen ? seau(`${M.m}_p${vol}`) : null;
    const murVitrine = avecFen && M.dv ? seau(`${M.m}_v${vol}`) : null;
    const soubassement = teinteMur.clone().multiplyScalar(0.82);
    // façade d'entrée : la plus proche d'une voie (logements)
    let entree = -1;
    if (avecFen) {
      let best = 25;
      for (let i = 0; i < r.length; i++) {
        const [xa, ya] = r[i], [xb, yb] = r[(i + 1) % r.length], Lm = Math.hypot(xb - xa, yb - ya);
        if (Lm < 3) continue;
        const nx = (yb - ya) / Lm, ny = -(xb - xa) / Lm;      // normale extérieure (sens trigonométrique)
        const dm = distRue((xa + xb) / 2 + nx * 1.5, (ya + yb) / 2 + ny * 1.5);
        if (dm < best) { best = dm; entree = i; }
      }
    }
    if (Q.rang > 0 && !halles.has(n)) for (let i = 0; i < r.length; i++) {
      const A = r[(i + r.length - 1) % r.length], B = r[i], C = r[(i + 1) % r.length];
      const la = Math.hypot(A[0] - B[0], A[1] - B[1]), lc = Math.hypot(C[0] - B[0], C[1] - B[1]);
      if (la < 0.4 || lc < 0.4) continue;
      const a = [(A[0] - B[0]) / la, (A[1] - B[1]) / la], c = [(C[0] - B[0]) / lc, (C[1] - B[1]) / lc];
      const vire = -a[0] * c[1] + a[1] * c[0];                       // sens trigonométrique : > 0 = angle saillant
      if (vire < 0.35) continue;
      const n1 = [-a[1], a[0]], n2 = [c[1], -c[0]], nb = [n1[0] + n2[0], n1[1] + n2[1]], ln = Math.hypot(...nb) || 1, mat = M.m in TEINTES_MURS ? M.m : "pierre";
      const cle = `${Math.min(4, Math.max(0, Math.floor((B[0] - o[0]) / 200)))},${Math.min(4, Math.max(0, Math.floor((B[1] - o[1]) / 200)))}|${mat}`;
      if (!aretes.has(cle)) aretes.set(cle, { m: mat, p: [], uv: [], c: [], n: [] });
      const S = aretes.get(cle), z0 = base, z1 = zToit(B[0], B[1]) - 0.02, E = 0.004, W2 = 0.055;
      if (!(z1 > z0)) continue;
      const P = [B[0] + (n1[0] + n2[0]) * E, B[1] + (n1[1] + n2[1]) * E], nn = [nb[0] / ln, nb[1] / ln];
      for (const [dir, nf, sens] of [[a, n1, 1], [c, n2, -1]]) {
        const q2 = [P[0] + dir[0] * W2, P[1] + dir[1] * W2];
        const V = [[P, z0, nn, 0], [P, z1, nn, 0], [q2, z1, nf, 1], [q2, z0, nf, 1]];
        for (const k of sens > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
          const [q, z, nv, u] = V[k];
          S.p.push(q[0] - o[0], z, -(q[1] - o[1])); S.uv.push(0.02 + u * 0.014, (z - zref) / ETAGE); S.n.push(nv[0], 0, -nv[1]); S.c.push(teinteMur.r * 1.06, teinteMur.g * 1.06, teinteMur.b * 1.06);
        }
      }
    }
    // baie sombre en ogive (fenêtre d'église, abat-son, portail) : p1-p2 déjà décalés devant le mur
    const baie = (p1, p2, zb0, h0, arc) => {
      const Sb = seau("beton"), mx = (p1[0] + p2[0]) / 2, my = (p1[1] + p2[1]) / 2, w0 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      tri(Sb, [[...p1, zb0], [...p2, zb0], [...p2, zb0 + h0]], [[0, 0], [0, 0], [0, 0]], SOMBRE);
      tri(Sb, [[...p1, zb0], [...p2, zb0 + h0], [...p1, zb0 + h0]], [[0, 0], [0, 0], [0, 0]], SOMBRE);
      tri(Sb, [[...p1, zb0 + h0], [...p2, zb0 + h0], [mx, my, zb0 + h0 + w0 * arc]], [[0, 0], [0, 0], [0, 0]], SOMBRE);
    };
    // église : portail sur le mur (5 à 16 m) le plus proche d'une voie
    let portail = -1;
    if (M.g === "eglise") {
      let best = 40;
      for (let i = 0; i < r.length; i++) {
        const [xa, ya] = r[i], [xb, yb] = r[(i + 1) % r.length], Lm = Math.hypot(xb - xa, yb - ya);
        if (Lm < 5 || Lm > 16) continue;
        const nx = (yb - ya) / Lm, ny = -(xb - xa) / Lm;
        const dm = distRue((xa + xb) / 2 + nx * 2, (ya + yb) / 2 + ny * 2);
        if (dm < best) { best = dm; portail = i; }
      }
    }
    const quad = (S, p1, p2, zb1, zb2, zh1, zh2, uv, c) =>
      { tri(S, [[p1[0], p1[1], zb1], [p2[0], p2[1], zb2], [p2[0], p2[1], zh2]], [uv[0], uv[1], uv[2]], c);
        tri(S, [[p1[0], p1[1], zb1], [p2[0], p2[1], zh2], [p1[0], p1[1], zh1]], [uv[0], uv[2], uv[3]], c); };
    for (let i = 0; i < r.length; i++) {
      const [xa, ya] = r[i], [xb, yb] = r[(i + 1) % r.length];
      const Lm = Math.hypot(xb - xa, yb - ya);
      if (Lm < 0.05) continue;
      const ts = [0, 1];
      for (const q of R) {
        const [cx, cy, a] = q, ca = Math.cos(a), sa = Math.sin(a);
        const s0 = (xa - cx) * ca + (ya - cy) * sa, t0 = -(xa - cx) * sa + (ya - cy) * ca;
        const ds = (xb - xa) * ca + (yb - ya) * sa, dt = -(xb - xa) * sa + (yb - ya) * ca;
        for (const [al, be, ga] of cassures(q)) {
          const den = al * ds + be * dt;
          if (Math.abs(den) < 1e-9) continue;
          const tau = (ga - al * s0 - be * t0) / den;
          if (tau > 1e-4 && tau < 1 - 1e-4) ts.push(tau);
        }
      }
      ts.sort((p, q) => p - q);
      const pt = (t) => [xa + t * (xb - xa), ya + t * (yb - ya)];
      const hauts = ts.map((t) => { const p = pt(t); return zToit(p[0], p[1]); });
      const hautMin = Math.min(...hauts);
      if (halles.has(n)) {        // halle : ouverte, piliers de pierre sous la charpente (tous les 4 m environ)
        const np = Math.max(1, Math.round(Lm / 4));
        for (let m = 0; m < np; m++) {
          const [px, py] = pt(m / np), zt = zToit(px, py) - 0.05, c = 0.28;
          const cs = [[px - c, py - c], [px + c, py - c], [px + c, py + c], [px - c, py + c]];
          for (let k = 0; k < 4; k++) quad(murNu, cs[k], cs[(k + 1) % 4], base, base, zt, zt, [[0, 0], [0.14, 0], [0.14, (zt - base) / ETAGE], [0, (zt - base) / ETAGE]], teinteMur);
        }
        continue;
      }
      // étages entiers sous l'égout de cette façade
      let nE = avecFen && Lm >= 2.6 ? Math.floor((hautMin - zref - 0.35) / ETAGE) : 0;
      if (M.et > 0) nE = Math.min(nE, Math.max(M.et, 1));
      nE = Math.max(nE, 0);
      const zw = nE > 0 ? zref + nE * ETAGE : -Infinity;
      const uvm = (t, z) => [(t * Lm) / MODULE, (z - zref) / ETAGE];
      const p0 = pt(0), p1 = pt(1);
      if (nE > 0) {
        // soubassement (sous le rez-de-chaussée, quand le terrain descend)
        if (zref - base > 0.02) quad(murNu, p0, p1, base, base, zref, zref, [uvm(0, base), uvm(1, base), uvm(1, zref), uvm(0, zref)], soubassement);
        // modules de façade : nombre entier, fenêtres centrées, porte au milieu du rez-de-chaussée de l'entrée
        const n = Math.max(1, Math.round(Lm / 3.6));
        for (let e = 0; e < nE; e++) for (let m = 0; m < n; m++) {
          const S = e === 0 && i === entree ? (m === Math.floor(n / 2) ? murPorte : murVitrine || murFen) : murFen;
          const za = zref + e * ETAGE, zb = za + ETAGE;
          quad(S, pt(m / n), pt((m + 1) / n), za, za, zb, zb, [[0, 0], [1, 0], [1, 1], [0, 1]], teinteMur);
        }
      }
      // reste du mur jusqu'au toit (pignons compris), recoupé aux cassures du toit
      for (let m = 0; m < ts.length - 1; m++) {
        const t1 = ts[m], t2 = ts[m + 1];
        if (t2 - t1 < 1e-5) continue;
        const q1 = pt(t1), q2 = pt(t2), z1 = hauts[m], z2 = hauts[m + 1];
        const bas = nE > 0 ? zw : base;
        if (Math.max(z1, z2) - bas < 0.01) continue;
        const b1 = Math.min(bas, z1), b2 = Math.min(bas, z2);
        quad(murNu, q1, q2, b1, b2, z1, z2, [uvm(t1, b1), uvm(t2, b2), uvm(t2, z2), uvm(t1, z1)], teinteMur);
      }
      // église : fenêtres hautes en ogive, portail sur la façade tournée vers la voie
      if (M.g === "eglise" && !(M.T && R.length === 1 && R[0][5] === PLAT) && Lm >= 3.5) {
        const Hm = hautMin - zref, nx = (yb - ya) / Lm, ny = -(xb - xa) / Lm, o2 = 0.05;
        const P3 = (t) => [xa + t * (xb - xa) + nx * o2, ya + t * (yb - ya) + ny * o2];
        if (i === portail) baie(P3(0.5 - 1.0 / Lm), P3(0.5 + 1.0 / Lm), zref, Math.min(3.2, Hm * 0.5), 0.55);
        else if (Hm >= 4.5) {
          const nb = Math.max(1, Math.floor(Lm / 4.5)), hb = Math.min(3.6, Hm * 0.42), zb0 = zref + Math.max(2.2, Hm * 0.3);
          for (let m = 0; m < nb; m++) {
            const tc = (m + 0.5) / nb, dw = 0.45 / Lm;
            baie(P3(tc - dw), P3(tc + dw), zb0, hb, 0.9);
          }
        }
      }
    }

    // ---- toits
    const T = seau(tm in textures() ? tm : "tuile"), Rv = seau("beton");
    // ---- tours (clochers, donjons, tours rondes) : outils/maisons.py « T »
    // [cx, cy, angle, L, W, z_murs, z_sommet, forme (0 plat, 1 pointu, 2 clocher-mur), rond]
    for (const Tr of M.T || []) {
      const [cx, cy, a, L, W, zw, zs, forme, rond] = Tr;
      const ca = Math.cos(a), sa = Math.sin(a);
      const P2 = (s, t) => [cx + s * ca - t * sa, cy + s * sa + t * ca];
      const entier = R.length === 1 && R[0][5] === PLAT && Math.abs(R[0][6] - zw) < 0.05;
      const Sm = seau(M.m in TEINTES_MURS ? M.m : "taille");
      const coins = [P2(-L / 2, -W / 2), P2(L / 2, -W / 2), P2(L / 2, W / 2), P2(-L / 2, W / 2)];
      const anneau = entier ? r : coins;
      const murAnneau = (ring, za, zb2, ep = 0) => {
        for (let k = 0; k < ring.length; k++) {
          const A = ring[k], B = ring[(k + 1) % ring.length], Lk = Math.hypot(B[0] - A[0], B[1] - A[1]);
          if (Lk < 0.05) continue;
          quad(Sm, A, B, za, za, zb2, zb2, [[0, za / ETAGE], [Lk / MODULE, za / ETAGE], [Lk / MODULE, zb2 / ETAGE], [0, zb2 / ETAGE]], teinteMur);
        }
      };
      if (!entier && forme !== 2) {           // tour dans un bâtiment plus bas : fût complet + dessus plat
        murAnneau(coins, base, zw);
        tri(Rv, [[...coins[0], zw], [...coins[1], zw], [...coins[2], zw]], [[0, 0], [0, 0], [0, 0]], teinteMur);
        tri(Rv, [[...coins[0], zw], [...coins[2], zw], [...coins[3], zw]], [[0, 0], [0, 0], [0, 0]], teinteMur);
      }
      if (forme === 2) {                       // clocher-mur : mur épais et pignon percé
        const ep = Math.max(W, 1.0);
        const c2 = [P2(-L / 2, -ep / 2), P2(L / 2, -ep / 2), P2(L / 2, ep / 2), P2(-L / 2, ep / 2)];
        murAnneau(c2, base, zw);
        const pic = zs > zw + 0.5 ? zs : zw + L * 0.35;
        for (const t of [-ep / 2, ep / 2]) {
          const g = P2(-L / 2, t), d2 = P2(L / 2, t), m = P2(0, t);
          tri(Sm, [[...g, zw], [...d2, zw], [...m, pic]], [[0, 0], [L / MODULE, 0], [L / MODULE / 2, (pic - zw) / ETAGE]], teinteMur);
        }
        for (const sg of [-1, 1]) {           // rampants
          const A = P2(sg * L / 2, -ep / 2), B = P2(sg * L / 2, ep / 2), C = P2(0, ep / 2), D = P2(0, -ep / 2);
          tri(Rv, [[...A, zw], [...B, zw], [...C, pic]], [[0, 0], [0, 0], [0, 0]], teinteMur);
          tri(Rv, [[...A, zw], [...C, pic], [...D, pic]], [[0, 0], [0, 0], [0, 0]], teinteMur);
        }
        const nb = Math.max(1, Math.round(L / 2.4));
        for (let k = 0; k < nb; k++) {
          const sc = -L / 2 + (k + 0.5) * L / nb;
          for (const t of [-ep / 2 - 0.03, ep / 2 + 0.03]) baie(P2(sc - 0.5, t), P2(sc + 0.5, t), zw - 2.4, 1.7, 0.5);
        }
        continue;
      }
      if (forme === 1) {                       // flèche : pyramide (ou cône pour une tour ronde)
        const S = seau(M.tm === "tuile" ? "tuile" : "ardoise"), teinteF = M.tm === "tuile" ? teinteToit : new THREE.Color(0.42, 0.44, 0.48);
        if (rond) {
          let ax = 0, ay = 0; for (const [x, y] of r) { ax += x / r.length; ay += y / r.length; }
          let rad = 0; for (const [x, y] of r) rad = Math.max(rad, Math.hypot(x - ax, y - ay));
          rad += 0.35;
          const n = 20;
          for (let k = 0; k < n; k++) {
            const a1 = (k / n) * 6.2832, a2 = ((k + 1) / n) * 6.2832;
            tri(S, [[ax + rad * Math.cos(a1), ay + rad * Math.sin(a1), zw - 0.2], [ax + rad * Math.cos(a2), ay + rad * Math.sin(a2), zw - 0.2], [ax, ay, zs]],
              [[k / n * rad * 3, 0], [(k + 1) / n * rad * 3, 0], [(k + 0.5) / n * rad * 3, (zs - zw) / 2]], teinteF);
          }
        } else {
          const d = 0.35, cc = [P2(-L / 2 - d, -W / 2 - d), P2(L / 2 + d, -W / 2 - d), P2(L / 2 + d, W / 2 + d), P2(-L / 2 - d, W / 2 + d)];
          for (let k = 0; k < 4; k++) {
            const A = cc[k], B = cc[(k + 1) % 4], lk = Math.hypot(B[0] - A[0], B[1] - A[1]);
            tri(S, [[...A, zw - 0.2], [...B, zw - 0.2], [cx, cy, zs]], [[0, 0], [lk / 2, 0], [lk / 4, (zs - zw) / 2]], teinteF);
          }
        }
      } else {                                 // sommet plat : créneaux (château) ou parapet et pinacles (église)
        const chateau = M.g === "chateau";
        for (let k = 0; k < anneau.length; k++) {
          const A = anneau[k], B = anneau[(k + 1) % anneau.length], Lk = Math.hypot(B[0] - A[0], B[1] - A[1]);
          if (Lk < 0.2) continue;
          quad(Sm, A, B, zw, zw, zw + 0.45, zw + 0.45, [[0, 0], [Lk / MODULE, 0], [Lk / MODULE, 0.15], [0, 0.15]], teinteMur);
          if (chateau) {
            const n = Math.max(1, Math.round(Lk / 1.6));
            for (let m = 0; m < n; m++) {
              const t1 = (m + 0.15) / n, t2 = (m + 0.6) / n;
              const p1 = [A[0] + (B[0] - A[0]) * t1, A[1] + (B[1] - A[1]) * t1], p2 = [A[0] + (B[0] - A[0]) * t2, A[1] + (B[1] - A[1]) * t2];
              quad(Sm, p1, p2, zw + 0.45, zw + 0.45, zw + 1.3, zw + 1.3, [[0, 0], [0.2, 0], [0.2, 0.3], [0, 0.3]], teinteMur);
            }
          } else quad(Sm, A, B, zw + 0.45, zw + 0.45, zw + 0.9, zw + 0.9, [[0, 0.15], [Lk / MODULE, 0.15], [Lk / MODULE, 0.3], [0, 0.3]], teinteMur);
        }
        if (!chateau) for (const [x, y] of coins) {     // pinacles aux angles
          const c = 0.32, b4 = [[x - c, y - c], [x + c, y - c], [x + c, y + c], [x - c, y + c]];
          for (let k = 0; k < 4; k++) tri(Sm, [[...b4[k], zw + 0.9], [...b4[(k + 1) % 4], zw + 0.9], [x, y, zw + 3.2]], [[0, 0], [0.16, 0], [0.08, 0.8]], teinteMur);
        }
      }
      // baies des cloches (églises) : deux ogives sombres par face, sous le sommet
      if (M.g === "eglise" && zw - base > 9) {
        const faces = [[coins[0], coins[1]], [coins[1], coins[2]], [coins[2], coins[3]], [coins[3], coins[0]]];
        for (const [A, B] of faces) {
          const lk = Math.hypot(B[0] - A[0], B[1] - A[1]);
          const nx = (B[1] - A[1]) / lk, ny = -(B[0] - A[0]) / lk, o2 = 0.05;
          const Ao = [A[0] + nx * o2, A[1] + ny * o2], Bo = [B[0] + nx * o2, B[1] + ny * o2];
          const nb = lk > 4.5 ? 2 : 1;
          for (let m = 0; m < nb; m++) {
            const tc = (m + 0.5) / nb, wb = Math.min(0.9, lk / (nb * 2.6)) / lk;
            const p1 = [Ao[0] + (Bo[0] - Ao[0]) * (tc - wb), Ao[1] + (Bo[1] - Ao[1]) * (tc - wb)];
            const p2 = [Ao[0] + (Bo[0] - Ao[0]) * (tc + wb), Ao[1] + (Bo[1] - Ao[1]) * (tc + wb)];
            baie(p1, p2, zw - 4.2, 2.6, 0.7);
          }
        }
      }
    }


    for (const q of R) {
      const [cx, cy, a, L, W, typ] = q, ca = Math.cos(a), sa = Math.sin(a), [s0, s1, t0, t1] = etendue(q);
      const cv = q[8] || 0;
      const P = (s, t) => { const x = cx + s * ca - t * sa, y = cy + s * sa + t * ca; return [x, y, zRect(q, x, y)]; };
      let pans;
      if (typ === DEUX) pans = [[P(s0, 0), P(s1, 0), P(s1, t1), P(s0, t1)], [P(s0, t0), P(s1, t0), P(s1, 0), P(s0, 0)]];
      else if (typ === QUATRE) {
        const d = Math.max(L / 2 - W / 2, 0);
        pans = [[P(s0, t1), P(-d, 0), P(d, 0), P(s1, t1)], [P(s0, t0), P(s1, t0), P(d, 0), P(-d, 0)],
                [P(s1, t0), P(s1, t1), P(d, 0)], [P(s0, t1), P(s0, t0), P(-d, 0)]];
      } else pans = [[P(s0, t0), P(s1, t0), P(s1, t1), P(s0, t1)]];
      for (const pts of pans) pan(T, pts.filter((p, k) => k === 0 || Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]) > 1e-3), teinteToit);
      // tuiles faîtières : faîtage (deux et quatre pans) et arêtiers (quatre pans)
      if (typ === DEUX || typ === QUATRE) {
        const d = typ === QUATRE ? Math.max(L / 2 - W / 2, 0) : 0;
        const aretes = [typ === QUATRE ? [[-d, 0], [d, 0]] : [[s0, 0], [s1, 0]]];
        if (typ === QUATRE) for (const sx of [-1, 1]) for (const sy of [-1, 1]) aretes.push([[sx * d, 0], [sx > 0 ? s1 : s0, sy > 0 ? t1 : t0]]);
        const faitiere = teinteToit.clone().multiplyScalar(0.8);
        for (const [[s1, t1], [s2, t2]] of aretes) {
          if (Math.hypot(s2 - s1, t2 - t1) < 0.05) continue;
          const A = P(s1, t1), B = P(s2, t2);
          const ex = (B[1] - A[1]), ey = -(B[0] - A[0]), el = Math.hypot(ex, ey) || 1, k = 0.14 / el;
          const lg = Math.hypot(B[0] - A[0], B[1] - A[1]) / 2;
          for (const sg of [1, -1]) {
            const ax = A[0] + sg * ex * k, ay = A[1] + sg * ey * k, bx = B[0] + sg * ex * k, by = B[1] + sg * ey * k;
            tri(T, [[A[0], A[1], A[2] + 0.11], [B[0], B[1], B[2] + 0.11], [bx, by, B[2] - 0.02]], [[0.5, 0], [0.5, lg], [0.6, lg]], faitiere);
            tri(T, [[A[0], A[1], A[2] + 0.11], [bx, by, B[2] - 0.02], [ax, ay, A[2] - 0.02]], [[0.5, 0], [0.6, lg], [0.6, 0]], faitiere);
          }
        }
      }
      // rive : bandeau sous le bord du toit (épaisseur visible)
      if (typ !== PLAT) {
        const bord = [[s0, t0], [s1, t0], [s1, 0], [s1, t1], [s0, t1], [s0, 0]];
        const adosse = [8, 1, 1, 4, 2, 2];          // côté de chaque segment de bordure
        for (let k = 0; k < bord.length; k++) {
          if (cv & adosse[k]) continue;             // mur mitoyen : ni débord ni rive
          const A = P(...bord[k]), B = P(...bord[(k + 1) % bord.length]);
          tri(Rv, [A, B, [B[0], B[1], B[2] - RIVE]], [[0, 0], [1, 0], [1, 0.1]], rive);
          tri(Rv, [A, [B[0], B[1], B[2] - RIVE], [A[0], A[1], A[2] - RIVE]], [[0, 0], [1, 0.1], [0, 0.1]], rive);
        }
      }
    }
    // toits plats des recoins non couverts
    for (const pl of M.pl || []) {
      const tris = THREE.ShapeUtils.triangulateShape(pl.map(([x, y]) => new THREE.Vector2(x, y)), []);
      for (const t of tris) {
        const pts = t.map((k) => [pl[k][0], pl[k][1], M.e]);
        tri(T, pts.reverse(), pts.map((p) => [p[0] / 2, p[1] / 2]), teinteToit);
      }
    }
    // cheminée sur le faîtage du premier rectangle
    if (M.ch && R.length) {
      const q = R[0], [cx, cy, a, L] = q, ca = Math.cos(a), sa = Math.sin(a);
      const s = (h % 2 ? 1 : -1) * L * 0.28, x = cx + s * ca, y = cy + s * sa;
      const zt = zRect(q, x, y), c = 0.32, bas = zt - 0.6, haut = zt + 1.0;
      const coins = [[-c, -c], [c, -c], [c, c], [-c, c]].map(([u, v]) => [x + u * ca - v * sa, y + u * sa + v * ca]);
      const S = seau(M.m === "brique" ? "brique" : "enduit");
      for (let k = 0; k < 4; k++) {
        const [x1, y1] = coins[k], [x2, y2] = coins[(k + 1) % 4];
        tri(S, [[x1, y1, bas], [x2, y2, bas], [x2, y2, haut]], [[0, 0], [0.16, 0], [0.16, 0.5]], teinteMur);
        tri(S, [[x1, y1, bas], [x2, y2, haut], [x1, y1, haut]], [[0, 0], [0.16, 0.5], [0, 0.5]], teinteMur);
      }
      const dessus = coins.map(([u, v]) => [u, v, haut]);
      tri(Rv, [dessus[0], dessus[1], dessus[2]], [[0, 0], [0, 0], [0, 0]], rive);
      tri(Rv, [dessus[0], dessus[2], dessus[3]], [[0, 0], [0, 0], [0, 0]], rive);
    }

    collisions.push({ r, faite: M.z, e: M.e, zref, halle: halles.has(n), hangar: !avecFen && !["pierre", "taille", "enduit", "brique"].includes(M.m), minx: Math.min(...r.map((p) => p[0])), maxx: Math.max(...r.map((p) => p[0])),
      miny: Math.min(...r.map((p) => p[1])), maxy: Math.max(...r.map((p) => p[1])) });
  }

  const groupe = new THREE.Group();
  for (const [cle, d] of aretes) {
    const g = new THREE.BufferGeometry();
    for (const [nom, v, k] of [["position", d.p, 3], ["uv", d.uv, 2], ["color", d.c, 3], ["normal", d.n, 3]]) g.setAttribute(nom, new THREE.Float32BufferAttribute(v, k));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, materiau(d.m)), [i, j] = cle.split("|")[0].split(",").map(Number);
    m.receiveShadow = true; m.visible = false;
    m.userData.arete = [(i + 0.5) * 200, g.boundingSphere.center.y, -(j + 0.5) * 200];
    groupe.add(m);
  }
  for (const [nom, d] of seaux) {
    if (!d.p.length) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(d.p, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(d.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(d.c, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, materiau(nom));
    m.castShadow = true; m.receiveShadow = true;
    groupe.add(m);
  }
  return { groupe, collisions };
}
