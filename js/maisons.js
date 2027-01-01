// Maisons probables : volumes géométriques simples tirés de outils/maisons.py (maisons.json).
// Par bâtiment : rectangles R = [cx, cy, angle, L, W, type, égout, pente] (type 0 plat, 1 deux pans,
// 2 quatre pans, 3 appentis), murs selon l'emprise dont le haut suit le toit, débord de toit, rive,
// cheminée ; matériaux m (murs) / tm (toit), teinte du toit c (sRGB, tirée de la photo).
import * as THREE from "../vendor/three.module.min.js";
import { Q, matiere } from "./rendu.js";
import { PBR } from "./pbr.js";
import { calculerMaisons, solsMaisons, MODULE, ETAGE } from "./maisons_calcul.js";

const VUE_DETAIL = 230;       // m : au-delà, ni rives, ni débords, ni faîtières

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
  const rien = () => {}, F = (f) => (PBR ? rien : f), dessins = { pierre: moellons, enduit, brique: briques, taille, bardage, bois, verre };
  const fonds = Object.fromEntries(Object.entries(dessins).map(([n, f]) => [n, SCAN[n] ? F(f) : f]));
  for (const [nom, f] of Object.entries(fonds)) poser(nom, f === rien ? 8 : 256, f === rien ? 8 : 192, f);
  for (const nom of ["pierre", "enduit", "brique"])
    VOLETS.forEach((v, k) => {
      poser(`${nom}_f${k}`, 256, 192, fenetre(fonds[nom], v));
      poser(`${nom}_p${k}`, 256, 192, porte(fonds[nom], v));
      poser(`${nom}_v${k}`, 256, 192, vitrine(fonds[nom], v));
    });
  for (const [nom, f] of [["tuile", tuiles], ["ardoise", ardoises], ["tole", tole], ["beton", beton], ["toit_verre", verre]]) { const v = PBR && SCAN[nom]; poser(nom, v ? 8 : 256, v ? 8 : 256, v ? rien : f); }
  return (TEX = t);
}
// matière numérisée et teinte moyenne du fond (multipliée par la couleur de chaque maison)
const SCAN = { pierre: ["pierre", "#d0c8b8"], enduit: ["enduit", "#f1ece3"], brique: ["brique", "#cc8a72"], tuile: ["tuile", "#b4b4b4"], ardoise: ["ardoise", "#bdbdc2"], beton: ["beton", "#e2e0da"] };
const MATS = new Map();
// rugosité, relief (m), salissures, métal
const FINITIONS = {
  pierre: [0.93, 0.05, 0.55, 0], enduit: [0.95, 0.012, 0.5, 0], brique: [0.9, 0.03, 0.45, 0], taille: [0.9, 0.03, 0.5, 0], bardage: [0.5, 0.03, 0.3, 0.35],
  bois: [0.85, 0.02, 0.5, 0], verre: [0.12, 0.004, 0, 0], tuile: [0.88, 0.07, 0.75, 0], ardoise: [0.6, 0.02, 0.5, 0], tole: [0.45, 0.04, 0.45, 0.5], beton: [0.92, 0.008, 0.5, 0], toit_verre: [0.1, 0.004, 0, 0],
};
const MURS = new Set(["pierre", "enduit", "brique", "taille", "bardage", "bois"]);
function materiau(nom) {
  if (!MATS.has(nom)) {
    const f = nom.split("_")[0], [rug, relief, patine, metal] = FINITIONS[nom] || FINITIONS[f] || [0.9, 0.01, 0.4, 0];
    MATS.set(nom, matiere({ map: textures()[nom], vertexColors: true, side: THREE.DoubleSide, rug, relief: PBR && SCAN[nom] ? 0 : relief, patine, metal, derive: true, scan: SCAN[f] || null, mur: MURS.has(f) ? (/_([fpv])\d/.exec(nom) || [, "m"])[1] : "" }));
  }
  return MATS.get(nom);
}

// ------------------------------------------------------------------ second fil : le calcul ne ralentit plus l'affichage
let FIL = null, numero = 0; const ATTENTES = new Map();
function fil() {
  if (FIL !== null) return FIL;
  FIL = false; if (typeof Worker === "undefined" || new URLSearchParams(location.search).has("unfil")) return FIL;
  try {
    const w = new Worker(new URL("./maisons_fil.js", import.meta.url), { type: "module" });
    const perdu = (e) => { console.warn("second fil indisponible", (e && e.message) || ""); FIL = false; w.terminate(); for (const f of ATTENTES.values()) f(null); ATTENTES.clear(); };
    w.onerror = perdu; w.pret = false; FIL = w;
    setTimeout(() => { if (!w.pret && FIL === w) perdu({ message: "pas de réponse" }); }, 15000);
    w.onmessage = ({ data }) => { if (data.pret) { w.pret = true; return; } const f = ATTENTES.get(data.n); ATTENTES.delete(data.n); if (data.erreur) console.warn("maisons", data.erreur); if (f) f(data.r || null); };
  } catch { FIL = false; }
  return FIL;
}
// lance le calcul des maisons d'une dalle ; à donner ensuite à construireMaisons
export function* commanderMaisons(bat, maisons, terrain, o, rues, halles) {
  const d = { bat, maisons, sols: yield* solsMaisons(bat, maisons, terrain.hauteur), o, rues: rues.map(({ nat, p }) => ({ nat, p })), halles, noms: Object.fromEntries(Object.keys(textures()).map((k) => [k, 1])), rang: Q.rang };
  const C = { d, fini: false, r: null }, w = fil();
  if (!w) C.fini = true; else { const n = ++numero; ATTENTES.set(n, (r) => { C.r = r; C.fini = true; }); yield; w.postMessage({ n, d }); }
  return C;
}
// générateur : attend le second fil (ou calcule par tranches sans lui), puis crée les objets à dessiner ; valeur finale { groupe, collisions }
export function* construireMaisons(C) {
  while (!C.fini) yield "attendre";
  const { parties, collisions } = C.r || (yield* calculerMaisons(C.d));
  const groupe = new THREE.Group();
  for (const q of parties) {
    if (!q.arete) yield;
    const g = new THREE.BufferGeometry(), entier = !q.arete;
    g.setAttribute("position", new THREE.BufferAttribute(q.p, 3)); g.setAttribute("uv", new THREE.BufferAttribute(q.uv, 2));
    g.setAttribute("normal", new THREE.BufferAttribute(q.n, 3, entier)); g.setAttribute("color", new THREE.BufferAttribute(q.c, 3, entier));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(q.s[0], q.s[1], q.s[2]), q.s[3]);
    const m = new THREE.Mesh(g, materiau(q.nom)); m.castShadow = !q.arete; m.receiveShadow = true;
    if (q.arete || q.fin) { const [i, j] = q.cle.split("|")[0].split(",").map(Number); m.visible = false; m.userData.arete = [(i + 0.5) * 200, q.s[1], -(j + 0.5) * 200]; if (q.fin) m.userData.arete.push(VUE_DETAIL); }
    groupe.add(m);
  }
  return { groupe, collisions };
}
