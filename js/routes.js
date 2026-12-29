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
  const m = (tex, transparent, rang) => matiere({
    map: tex, rug: rang === 3 ? 0.88 : 0.97, relief: rang === 3 ? 0.003 : 0.02, derive: true, patine: 0.45, transparent, depthWrite: !transparent, polygonOffset: true, polygonOffsetFactor: -1 - rang, polygonOffsetUnits: -2 - rang * 2,
  });
  MATS = {
    goudron0: m(toile(256, 512, enrobe(0)), false, 3), goudron1: m(toile(256, 512, enrobe(1)), false, 3),
    goudron2: m(toile(256, 512, enrobe(2)), false, 3),
    gravier: m(toile(256, 256, gravier, true), true, 2), chemin: m(toile(256, 256, chemin, true), true, 1),
    terre: m(toile(256, 256, terre, true), true, 0), bas: matiere({ color: 0x6e6552, patine: 0.5 }),
  };
  return MATS;
}
const REPETE = { goudron: 13, gravier: 4, chemin: 4, terre: 4 };

// routes : [{ t, w, m, r, p: [[x, y, z], …] }] ; o = coin de la dalle (repère du groupe)
export function construireRoutes(routes, o = [0, 0]) {
  const M = materiaux();
  const seaux = new Map();
  const seau = (k) => { if (!seaux.has(k)) seaux.set(k, { p: [], uv: [], i: [] }); return seaux.get(k); };
  for (const r of routes) {
    const P = r.p;
    if (P.length < 2) continue;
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
      if (k > 0) v += Math.hypot(b[0] - a[0], b[1] - a[1]) / REPETE[r.t];
      const x = b[0] - o[0], y = b[1] - o[1], z = b[2] + dz;
      S.p.push(x + nx * e, z, -(y + ny * e), x - nx * e2, z, -(y - ny * e2));
      S.uv.push(0, v, 1, v);
      if (B) {  // flancs : cachent le jour entre la chaussée et le sol
        const f = e + 0.25, f2 = e2 + 0.25;
        B.p.push(x + nx * e, z - 0.005, -(y + ny * e), x + nx * f, z - 0.5, -(y + ny * f),
                 x - nx * e2, z - 0.005, -(y - ny * e2), x - nx * f2, z - 0.5, -(y - ny * f2));
        B.uv.push(0, 0, 0, 0, 0, 0, 0, 0);
      }
      if (k > 0) {
        const i = base + 2 * k;
        S.i.push(i - 2, i - 1, i, i - 1, i + 1, i);
        if (B) {
          const j = baseB + 4 * k;
          B.i.push(j - 4, j, j - 3, j - 3, j, j + 1, j - 2, j - 1, j + 2, j - 1, j + 3, j + 2);
        }
      }
    }
  }
  const groupe = new THREE.Group();
  for (const [k, S] of seaux) {
    if (!S.i.length) continue;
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
    mesh.renderOrder = k === "bas" ? 0 : 1;
    groupe.add(mesh);
  }
  return groupe;
}
