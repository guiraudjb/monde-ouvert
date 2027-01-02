// Dalles un peu éloignées (au-delà des neuf dalles détaillées) : sur le relief et la photo, maisons en volumes simples,
// routes en rubans et arbres en boules, pour que villages, routes et forêts ne disparaissent pas à un kilomètre du joueur.
import * as THREE from "../vendor/three.module.min.js";
import { Q, matiere } from "./rendu.js";

export const ANNEAUX = [2, 2, 3][Q.rang] || 2, ARBRES = [700, 1300, 2200][Q.rang] || 700;      // distance en dalles ; arbres par dalle au plus
const VOIE = { goudron: [0.2, 0.2, 0.21], gravier: [0.5, 0.45, 0.37], chemin: [0.42, 0.36, 0.27] };
const TOIT = { tuile: [0.52, 0.27, 0.17], ardoise: [0.2, 0.22, 0.26], tole: [0.45, 0.46, 0.47] }, MUR = { pierre: [0.55, 0.48, 0.37], bardage: [0.47, 0.47, 0.45], brique: [0.5, 0.27, 0.19] };
let mats = null, boule = null;
// la nuit, quelques fenêtres allumées sur les murs des volumes simples (comme « habiter » de rendu.js, en plus sommaire)
function fenetres(m) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vPl, vNl;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvPl = position; vNl = normal;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vPl, vNl;").replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      if (uNuit[0].x > 0.02 && abs(vNl.y) < 0.2) {
        vec2 q = vec2(dot(vPl.xz, normalize(vec2(-vNl.z, vNl.x))) / 3.4, vPl.y / 2.9), f = fract(q); float a = fract(sin(dot(floor(q), vec2(12.9898, 78.233))) * 43758.5453);
        totalEmissiveRadiance += mix(vec3(1.0, 0.46, 0.13), vec3(1.0, 0.66, 0.32), fract(a * 91.7)) * 0.5 * step(0.35, f.x) * step(f.x, 0.65) * step(0.3, f.y) * step(f.y, 0.75) * step(a, uNuit[1].x) * uNuit[0].x;
      }`);
  };
  m.customProgramCacheKey = () => "volume-nuit"; return m;
}

// Z(x, y) : altitude du sol tel qu'il est dessiné au loin ; rend un groupe au coin de la dalle
export function* construireLointain({ json, maisons, routes, arbres, Z, o }) {
  mats = mats || { volume: fenetres(matiere({ vertexColors: true, rug: 0.95, side: THREE.DoubleSide })), voie: matiere({ vertexColors: true, rug: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), arbre: matiere({ rug: 1 }) };
  const groupe = new THREE.Group(), pos = [], col = [], idx = [];
  const maille = (mat) => {
    if (!idx.length) return;
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx.slice());
    g.computeVertexNormals(); g.computeBoundingSphere(); groupe.add(new THREE.Mesh(g, mat)); pos.length = col.length = idx.length = 0;
  };
  const pt = (x, y, z, c) => { pos.push(x - o[0], z, o[1] - y); col.push(c[0], c[1], c[2]); return pos.length / 3 - 1; };
  // maisons : murs, puis toit en pointe douce (le faîte est à l'altitude relevée)
  const B = json.bat || [];
  for (let b = 0; b < B.length; b++) {
    const { r, b: bas, e, t } = B[b], m = (maisons && maisons[b]) || {}; if (!r || r.length < 3) continue;
    const mur = MUR[m.m] || [0.66, 0.6, 0.5], toit = TOIT[m.tm] || (m.tm ? TOIT.tole : TOIT.tuile); let cx = 0, cy = 0, n = r.length;
    if (r[0][0] === r[n - 1][0] && r[0][1] === r[n - 1][1]) n--;
    for (let k = 0; k < n; k++) { cx += r[k][0] / n; cy += r[k][1] / n; }
    const pointe = pt(cx, cy, Math.max(t, e + 0.3), toit);
    for (let k = 0; k < n; k++) {
      const p = r[k], q = r[(k + 1) % n], a = pt(p[0], p[1], bas - 2, mur), c = pt(q[0], q[1], bas - 2, mur), d = pt(q[0], q[1], e, mur), f = pt(p[0], p[1], e, mur);
      idx.push(a, c, d, a, d, f); idx.push(pt(p[0], p[1], e, toit), pt(q[0], q[1], e, toit), pointe);
    }
    if (b % 60 === 59) yield;
  }
  maille(mats.volume); yield;
  for (const v of routes || []) {
    const P = v.p, n = P.length; if (n < 2 || (v.w < 2.4 && v.t === "chemin")) continue; const c = VOIE[v.t] || VOIE.chemin, l = Math.max(v.w, 3) / 2; let g0 = -1;
    for (let k = 0; k < n; k++) {
      const a = P[Math.max(k - 1, 0)], b = P[Math.min(k + 1, n - 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L * l, ny = (b[0] - a[0]) / L * l, [x, y, z] = P[k];
      const h = Math.max(z, Z(x, y), Z(x + nx, y + ny), Z(x - nx, y - ny)) + 0.35, g = pt(x + nx, y + ny, h, c); pt(x - nx, y - ny, h, c);
      if (k) idx.push(g0, g0 + 1, g, g0 + 1, g + 1, g); g0 = g;
    }
  }
  maille(mats.voie); yield;
  const N = arbres.length / 3, n = Math.min(N, ARBRES);
  if (n) {
    boule = boule || new THREE.IcosahedronGeometry(1, 0);
    const im = new THREE.InstancedMesh(boule, mats.arbre, n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), saut = N / n, gros = Math.min(Math.sqrt(saut), 1.7);
    for (let k = 0; k < n; k++) {
      const i = Math.floor(k * saut) * 3, x = arbres[i], y = arbres[i + 1], h = arbres[i + 2], r = Math.min(Math.max(0.24 * h + 1, 1.5), 6) * gros, hh = h * 0.46, e = ((i * 7919) % 97) / 97;
      p.set(x - o[0], Z(x, y) + h - hh, o[1] - y); s.set(r, hh, r); im.setMatrixAt(k, m.compose(p, q, s)); im.setColorAt(k, c.setHSL(0.2 + e * 0.07, 0.36, 0.2 + ((i * 31) % 89) / 89 * 0.1));
      if (k % 400 === 399) yield;
    }
    im.computeBoundingSphere(); groupe.add(im);
  }
  return groupe;
}
