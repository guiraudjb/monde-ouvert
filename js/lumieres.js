// Lumières de la nuit, ombres de contact et étalonnage des couleurs, pour toutes les qualités.
// Une seule lumière « maison » ajoutée à tous les matériaux éclairés de Three (morceaux de shader communs) : quelques lampadaires et
// quelques phares, les plus proches ; de jour, un seul test la saute. Les valeurs sont des Float32Array, que Three partage
// par référence entre tous les matériaux : une seule mise à jour par image.
import * as THREE from "../vendor/three.module.min.js";
import { Q } from "./rendu.js";
import { pres } from "./piste.js";
import { EAUX } from "./pluie.js";
import { eclairerFeux } from "./modeles3d.js";

const NL = Q.rang === 2 ? 12 : Q.rang === 1 ? 8 : 5, NP = Q.rang === 2 ? 5 : Q.rang === 1 ? 3 : 2;       // lampadaires, faisceaux
export const LAMPES = new Float32Array(NL * 4); const PHARES = new Float32Array(NP * 8), NUIT = new Float32Array(8);
for (const s of ["lambert", "phong", "standard", "physical"]) Object.assign(THREE.ShaderLib[s].uniforms, { uLampes: { value: LAMPES }, uPhares: { value: PHARES }, uNuit: { value: NUIT } });

const C = THREE.ShaderChunk;
// uNuit[0] = (nuit 0..1, haut du monde dans le repère de la caméra) ; uNuit[1] = (part de fenêtres allumées, vitrines, 0, 0)
// placé devant : les reflets de pluie.js s'en servent
C.lights_pars_begin = `
#define NB_LAMPES ${NL}
#define NB_PHARES ${NP * 2}
uniform vec4 uLampes[${NL}]; uniform vec4 uPhares[${NP * 2}]; uniform vec4 uNuit[2];
vec3 lumiereNuit(vec3 P, vec3 N) {
  vec3 s = vec3(0.0);
  for (int i = 0; i < ${NL}; i++) {
    vec4 L = uLampes[i]; if (L.w <= 0.0) continue;
    vec3 d = L.xyz - P; float r2 = dot(d, d); if (r2 > 784.0) continue;
    vec3 l = d * inversesqrt(r2); float f = 1.0 - r2 / 784.0;
    s += vec3(1.0, 0.69, 0.36) * (1.4 * L.w * f * f * smoothstep(-0.05, 0.35, dot(l, uNuit[0].yzw)) * (0.18 + 0.82 * max(dot(N, l), 0.0)) / (r2 + 16.0));
  }
  s *= 1.25 / (1.0 + s.r * 0.27);      // ruelles : les murs tout proches ne brûlent plus
  for (int i = 0; i < ${NP * 2}; i += 2) {
    vec4 L = uPhares[i]; if (L.w <= 0.0) continue;
    vec3 d = L.xyz - P; float r2 = dot(d, d); if (r2 > 4900.0) continue;
    vec3 l = d * inversesqrt(r2); float c = dot(-l, uPhares[i + 1].xyz); if (c < 0.80) continue;
    float f = 1.0 - r2 / 4900.0;
    s += vec3(1.0, 0.93, 0.78) * (L.w * f * (0.25 * smoothstep(0.80, 0.93, c) + 0.75 * smoothstep(0.93, 0.992, c)) * (0.55 + 0.45 * max(dot(N, l), 0.0)) / (r2 + 60.0));
  }
  return s;
}` + C.lights_pars_begin;
C.lights_fragment_end += `
if (uNuit[0].x > 0.01) reflectedLight.directDiffuse += lumiereNuit(geometryPosition, geometryNormal) * uNuit[0].x * RECIPROCAL_PI * material.diffuseColor;`;

// ------------------------------------------------------------------ étalonnage : après la conversion des tons
// teintes retenues, ombres froides et lumières chaudes, contraste ; la nuit (exposition plus forte) reste un peu plus colorée
export const ETALON = !new URLSearchParams(location.search).has("sansetalon");
if (ETALON) {
  C.tonemapping_pars_fragment += `
vec3 etalonner(vec3 c) {
  float nuit = clamp((toneMappingExposure - 0.95) / 0.75, 0.0, 1.0), l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, mix(0.74, 0.90, nuit));
  float k = smoothstep(0.0, 0.55, l);
  c *= mix(vec3(0.90, 0.99, 1.07), vec3(1.05, 1.0, 0.91), k);
  c *= 0.62 + 0.72 * l / (l + 0.17);        // courbe de contraste, sans puissance (petites cartes)
  return clamp(c, 0.0, 1.0);
}`;
  C.tonemapping_fragment += `
#if defined( TONE_MAPPING )
  gl_FragColor.rgb = etalonner(gl_FragColor.rgb);
#endif`;
}

// ------------------------------------------------------------------ lampadaires, halos, faisceaux, ombres de contact
const PORTEE = 260, PAS = 30, MAXL = 220, HAUT = 5.3;
const hacher = (a, b) => { let h = Math.imul(Math.round(a * 10), 374761393) + Math.imul(Math.round(b * 10), 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function fondre(...L) {        // petites géométries réunies (positions et normales)
  const p = [], n = [];
  for (const g0 of L) { const g = g0.index ? g0.toNonIndexed() : g0; p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); return g;
}
function tache(f) {
  const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), im = g.createImageData(64, 64);
  for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { const v = f((i - 31.5) / 32, (j - 31.5) / 32); im.data.set([255, 255, 255, 255 * v], 4 * (j * 64 + i)); }
  g.putImageData(im, 0, 0); return new THREE.CanvasTexture(c);
}
const doux = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const M = new THREE.Matrix4(), Mv = new THREE.Matrix4(), V = new THREE.Vector3(), W = new THREE.Vector3(), E = new THREE.Vector3(1, 1, 1), Z = new THREE.Vector3(0, 0, 1), QT = new THREE.Quaternion(), COUL = new THREE.Color();

export class Lumieres {
  constructor({ scene, camera, dalles, joueur, vie }) {
    Object.assign(this, { scene, camera, dalles, joueur, vie, nuit: 0, heure: 14, lampes: [], ici: null, acc: 9 });
    const inst = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); o.count = 0; o.frustumCulled = false; scene.add(o); return o; };
    // mât, crosse vers la rue (+z), lanterne
    const mat = fondre(new THREE.CylinderGeometry(0.045, 0.08, HAUT, 7).translate(0, HAUT / 2, 0), new THREE.CylinderGeometry(0.11, 0.13, 0.7, 8).translate(0, 0.35, 0),
      new THREE.BoxGeometry(0.05, 0.05, 0.95).translate(0, HAUT - 0.06, 0.42), new THREE.BoxGeometry(0.24, 0.10, 0.52).translate(0, HAUT - 0.03, 0.98));
    this.mats = inst(mat, new THREE.MeshLambertMaterial({ color: 0x2c3431 }), MAXL); this.mats.castShadow = Q.rang > 0;
    this.verres = inst(new THREE.BoxGeometry(0.19, 0.03, 0.42).translate(0, HAUT - 0.095, 0.98), (this.mVerre = new THREE.MeshBasicMaterial({ color: 0x8f948f })), MAXL);
    // flaques de lumière des lampadaires trop loin pour éclairer vraiment
    this.flaques = inst(new THREE.PlaneGeometry(17, 17), new THREE.MeshBasicMaterial({ map: tache((x, y) => Math.max(0, 1 - Math.hypot(x, y)) ** 1.8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: true, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -14 }), MAXL);
    this.flaques.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXL * 3), 3); this.flaques.renderOrder = 4;
    // ombres de contact : tache douce sous chaque véhicule et chaque passant proches
    const t = tache((x, y) => { const d = Math.hypot(Math.max(Math.abs(x) - 0.55, 0), Math.max(Math.abs(y) - 0.72, 0) * 1.6) / 0.44; return (1 - doux(0, 1, d)); });
    this.contacts = inst(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, map: t, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -16 }), 96);
    this.contacts.renderOrder = 3;
    // halos : points lumineux (lampadaires, phares, feux arrière)
    const g = new THREE.BufferGeometry(); this.nH = MAXL + 90;
    for (const [n, k] of [["position", 3], ["couleur", 3], ["taille", 1]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(this.nH * k), k).setUsage(THREE.DynamicDrawUsage));
    this.uH = { ech: { value: 500 }, brume: { value: 0.0004 } };
    this.halos = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.uH, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      vertexShader: "attribute vec3 couleur; attribute float taille; uniform float ech, brume; varying vec3 c; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_Position.z -= .0004 * gl_Position.w; float d = -p.z; c = couleur * exp(-brume * brume * d * d); gl_PointSize = clamp(taille * ech / max(d, .5), 1.5, 140.); }",
      fragmentShader: `varying vec3 c; void main(){ float r = length(gl_PointCoord - .5) * 2.; float a = pow(max(0., 1. - r), 2.6) * .55 + smoothstep(.22, .05, r); vec3 k = c * a; gl_FragColor = vec4(k, 1.); ${Q.post ? "" : "\n#include <colorspace_fragment>\n"} }` }));
    this.halos.frustumCulled = false; this.halos.renderOrder = 12; this.halos.visible = false; scene.add(this.halos);
  }

  regler(heure, jour) {            // jour : 0 à 1 (hauteur du soleil)
    this.heure = heure; this.nuit = 1 - doux(0.08, 0.55, jour); NUIT[0] = this.nuit; eclairerFeux(this.nuit);
    const h = (heure + 24) % 24, soir = h >= 12 ? 1 - 0.85 * doux(21.5, 24, h) : h < 5 ? 0.06 : 0.06 + 0.34 * doux(5, 7, h);
    NUIT[4] = this.nuit > 0.05 ? 0.52 * soir : 0; NUIT[5] = this.nuit > 0.05 ? (h >= 6 && h < 22.5 ? 0.85 : 0.25) : 0;
    const n = this.nuit; this.mVerre.color.setRGB(0.28 + 5.0 * n, 0.30 + 3.4 * n, 0.28 + 1.7 * n);
  }

  // lampadaires d'une dalle : le long des rues nommées et goudronnées, là où il y a des maisons
  deLaDalle(d) {
    const L = [], D = this.dalles, G = new Map(); if (!d.json || !d.arbresGrille) return L;
    const libre = (x, y) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of G.get(`${Math.floor(x / 20) + i},${Math.floor(y / 20) + j}`) || []) if (Math.hypot(q[0] - x, q[1] - y) < 19) return false; return true; };
    for (const r of d.json.rues || []) {
      const l = r.l || 4; if (!r.n || l < 3 || r.p.length < 2) continue;
      let s = PAS * (0.3 + 0.5 * hacher(r.p[0][0], r.p[0][1])), cote = 1;
      for (let k = 1; k < r.p.length; k++) {
        const [ax, ay] = r.p[k - 1], [bx, by] = r.p[k], lg = Math.hypot(bx - ax, by - ay); if (lg < 0.01) continue;
        const ux = (bx - ax) / lg, uy = (by - ay) / lg;
        for (; s < lg; s += PAS) {
          cote = -cote; if (L.length > 900) return L;
          for (const c of [cote, -cote]) {
            const px = ax + ux * s, py = ay + uy * s; let e = l / 2 + 0.55, x = 0, y = 0, ok = false;
            for (let t = 0; t < 4 && !ok; t++, e += 0.35) { x = px - uy * c * e; y = py + ux * c * e; ok = Number.isNaN(D.chaussee(x, y)); }       // au-delà du ruban dessiné
            if (!ok || x < d.o[0] || y < d.o[1] || x >= d.o[0] + 1000 || y >= d.o[1] + 1000 || !libre(x, y)) continue;
            const pi = pres(x, y); if (pi && pi.bord < 4) continue;                    // jamais sur un circuit
            const B = D.batimentsPres(x, y); if (!B.length && !D.batimentsPres(px + uy * c * 18, py - ux * c * 18).length) continue;         // rase campagne : pas d'éclairage
            if (B.some((b) => b.r && x > b.minx - 0.4 && x < b.maxx + 0.4 && y > b.miny - 0.4 && y < b.maxy + 0.4 && proche(b.r, x, y))) continue;
            if (D.arbresPres(x, y).some((a) => Math.hypot(a[0] - x, a[1] - y) < 1.2)) continue;
            const z = D.hauteur(x, y); if (Number.isNaN(z)) continue;
            const q = [x, y, z, 0, uy * c, -ux * c]; L.push(q); this.planter(d, q);       // dernier couple : direction de la rue
            const g = `${Math.floor(x / 20)},${Math.floor(y / 20)}`; if (!G.has(g)) G.set(g, []); G.get(g).push(q); break;
          }
        }
        s -= lg;
      }
    }
    return L;
  }
  // solide, et renversable comme un panneau (casse.js) ; q[3] : à terre
  planter(d, q) {
    const c = `${Math.floor(q[0] / 25)},${Math.floor(q[1] / 25)}`, p = [q[0], q[1], 0.12];
    p.el = { genre: "lampadaire", seuil: 45000, x: q[0], y: q[1], z: q[2], o: d.o, morceaux: [], objet: () => {
      q[3] = 1; this.acc = 9; const m = new THREE.Mesh(this.mats.geometry, this.mats.material); m.rotation.y = Math.atan2(q[4], -q[5]); m.castShadow = true; m.userData.commun = true; return m;
    } };
    if (!d.arbresGrille.has(c)) d.arbresGrille.set(c, []); d.arbresGrille.get(c).push(p);
  }
  choisir(x, y) {                  // lampadaires des dalles voisines, les plus proches d'abord
    const T = [];
    for (const d of this.dalles.d.values()) {
      if (d.niveau !== 0 || !d.json || !d.arbresGrille || x < d.o[0] - PORTEE || y < d.o[1] - PORTEE || x > d.o[0] + 1000 + PORTEE || y > d.o[1] + 1000 + PORTEE) continue;
      if (!d.lampes || d.lampes.json !== d.json) { d.lampes = this.deLaDalle(d); d.lampes.json = d.json; }
      for (const q of d.lampes) { if (q[3]) continue; const e = Math.hypot(q[0] - x, q[1] - y); if (e < PORTEE) T.push([e, q]); }
    }
    this.lampes = T.sort((a, b) => a[0] - b[0]).slice(0, MAXL).map((t) => t[1]);
    this.lampes.forEach((q, k) => {
      M.makeRotationY(Math.atan2(q[4], -q[5])).setPosition(q[0], q[2] - 0.05, -q[1]); this.mats.setMatrixAt(k, M); this.verres.setMatrixAt(k, M);
      const a = this.dalles.hauteur(q[0] + 3, q[1]) - this.dalles.hauteur(q[0] - 3, q[1]), b = this.dalles.hauteur(q[0], q[1] + 3) - this.dalles.hauteur(q[0], q[1] - 3);
      V.set(-(a || 0) / 6, 1, (b || 0) / 6).normalize(); QT.setFromUnitVectors(Z, V);
      M.compose(W.set(q[0] + q[4], q[2] + 0.16, -(q[1] + q[5])), QT, E); this.flaques.setMatrixAt(k, M);
    });
    this.mats.count = this.verres.count = this.flaques.count = this.lampes.length;
    this.mats.instanceMatrix.needsUpdate = this.verres.instanceMatrix.needsUpdate = this.flaques.instanceMatrix.needsUpdate = true;
  }

  // à appeler juste avant le rendu (caméra en place)
  maj(dt) {
    const cam = this.camera, J = this.joueur, x = cam.position.x, y = -cam.position.z, haut = J.z - (this.dalles.hauteur(J.x, J.y) || J.z) > 150;
    this.acc += dt;
    if (this.acc > 1 || !this.ici || Math.hypot(x - this.ici[0], y - this.ici[1]) > 40) { this.acc = 0; this.ici = [x, y]; if (haut) this.lampes = [], this.mats.count = this.verres.count = this.flaques.count = 0; else this.choisir(x, y); }
    this.ombres(x, y);
    const n = this.nuit; this.halos.visible = this.flaques.visible = n > 0.02; if (n <= 0.02 && EAUX[0] <= 0.01) return;
    cam.updateMatrixWorld(); Mv.copy(cam.matrixWorld).invert().multiply(this.scene.matrixWorld);
    V.set(0, 1, 0).transformDirection(Mv); NUIT[1] = V.x; NUIT[2] = V.y; NUIT[3] = V.z; if (n <= 0.02) return;
    // lampadaires réels : les plus proches d'un point un peu devant la caméra ; leur force s'éteint avant de céder la place
    cam.getWorldDirection(W); const fx = x + W.x * 14, fy = y - W.z * 14, R = [];
    this.lampes.forEach((q, k) => { const e = Math.hypot(q[0] - fx, q[1] - fy); if (e < 90) R.push([e, k]); });
    R.sort((a, b) => a[0] - b[0]); const lim = R.length > NL ? R[NL][0] : 90, vrai = new Map();
    LAMPES.fill(0);
    R.slice(0, NL).forEach(([e, k], i) => {
      const q = this.lampes[k], f = 1 - doux(0.72, 1, e / lim); vrai.set(k, f);
      V.set(q[0] + q[4], q[2] + HAUT - 0.3, -(q[1] + q[5])).applyMatrix4(Mv); LAMPES.set([V.x, V.y, V.z, 112 * f], 4 * i);
    });
    // halos et flaques
    const A = this.halos.geometry.attributes, P = A.position.array, K = A.couleur.array, T = A.taille.array; let h = 0;
    const halo = (px, py, pz, r, v, b, t) => { if (h >= this.nH) return; P[3 * h] = px; P[3 * h + 1] = pz; P[3 * h + 2] = -py; K[3 * h] = r; K[3 * h + 1] = v; K[3 * h + 2] = b; T[h++] = t; };
    const c = this.flaques.instanceColor;
    this.lampes.forEach((q, k) => { const f = (1 - (vrai.get(k) || 0)) * n * 0.11; c.setXYZ(k, f, f * 0.66, f * 0.33); halo(q[0] + q[4], q[1] + q[5], q[2] + HAUT - 0.12, n * 0.75, n * 0.50, n * 0.24, 1.7); });
    c.needsUpdate = true;
    // phares : le véhicule du joueur, puis les plus proches qui roulent
    const L = [], mien = J.mode === "voiture" ? J.voiture : J.mode === "vehicule" ? J.vehicule : null;
    if (mien && (!mien.f || mien.f.milieu === "terre")) L.push([-1, mien]);
    for (const v of this.vie.vehicules) if (v !== mien && v.f.milieu === "terre" && v.occupe && v.type !== "velo" && v.type !== "velo_course" && !v.type.startsWith("mobylette")) { const e = Math.hypot(v.x - x, v.y - y); if (e < 260) L.push([e, v]); }
    L.sort((a, b) => a[0] - b[0]); PHARES.fill(0);
    L.slice(0, 24).forEach(([e, v], i) => {
      const s = Math.sin(v.cap), co = Math.cos(v.cap), g = v.f ? v.f.L : 2.0, l = (v.f ? v.f.l : 0.8) * 0.68, zf = v.z + Math.min(1.1, v.f ? 0.62 + 0.12 * (v.f.L - 1.9) : 0.6);
      const ax = v.x + s * g, ay = v.y + co * g, d = this.dalles, pente = ((d.hauteur(v.x + s * 9, v.y + co * 9) || v.z) - (d.hauteur(v.x, v.y) || v.z)) / 9;
      if (i < NP && (e < 0 || e < 110)) {
        V.set(ax, zf + 0.25, -ay).applyMatrix4(Mv); PHARES.set([V.x, V.y, V.z, e < 0 ? 1500 : 1150], 8 * i);
        V.set(s, Math.max(-0.3, Math.min(0.3, pente)) - 0.045, -co).normalize().transformDirection(Mv); PHARES.set([V.x, V.y, V.z, 2 * g], 8 * i + 4);
      }
      const vx = x - v.x, vy = y - v.y, dv = Math.hypot(vx, vy) || 1, face = (vx * s + vy * co) / dv;       // phares vus de face, feux vus de dos
      for (const c2 of [-1, 1]) {
        if (face > 0) { const f = n * (0.25 + 1.1 * face * face); halo(ax + co * c2 * l + s * 0.06, ay - s * c2 * l + co * 0.06, zf, f, f * 0.92, f * 0.76, 0.9 + 0.7 * face); }
        else { const f = n * (0.35 + 0.35 * face * face); halo(v.x - s * (g + 0.06) + co * c2 * l, v.y - co * (g + 0.06) - s * c2 * l, zf + 0.05, f, f * 0.012, f * 0.006, 0.55); }
      }
    });
    this.halos.geometry.setDrawRange(0, h); for (const a of [A.position, A.couleur, A.taille]) a.needsUpdate = true;
    this.uH.ech.value = innerHeight * this.dpr() * 0.5 / Math.tan((cam.fov * Math.PI) / 360) ; this.uH.brume.value = this.scene.fog ? this.scene.fog.density : 0;
  }
  dpr() { return this.rendu ? this.rendu.getPixelRatio() : 1; }

  ombres(x, y) {
    const O = this.contacts, J = this.joueur, D = this.dalles; let k = 0;
    const poser = (px, py, pz, cap, l, L, objet) => {
      if (k >= 96) return;
      if (objet) QT.copy(objet.quaternion); else QT.setFromAxisAngle(W.set(0, 1, 0), -cap);
      O.setMatrixAt(k++, M.compose(V.set(px, pz + 0.045, -py), QT, W.set(l, 1, L)));
    };
    const Vm = J.voiture; if (Vm && Vm.objet.visible && J.mode === "voiture" && !Vm.enLair) poser(Vm.x, Vm.y, Vm.z, Vm.cap, 2.5, 5.0);
    for (const v of this.vie.vehicules) if (v.f.milieu === "terre" && v.auSol && v.objet.visible && Math.hypot(v.x - x, v.y - y) < 90) poser(v.x, v.y, v.z, v.cap, v.f.l * 2 + 0.75, v.f.L * 2 + 0.9, v.objet);
    for (const g of this.vie.gens) { if (g.sol || g.couche || ["baigneur", "surfeur", "kite"].includes(g.jeu) || Math.hypot(g.x - x, g.y - y) > 38) continue; const z = g.z ?? D.marche(g.x, g.y); if (!Number.isNaN(z)) poser(g.x, g.y, z, 0, 0.85, 0.85); }
    O.count = k; O.instanceMatrix.needsUpdate = true;
  }
}
// point dans le contour d'un bâtiment, ou à moins de 40 cm
function proche(r, x, y) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    const dx = xj - xi, dy = yj - yi, t = Math.max(0, Math.min(1, ((x - xi) * dx + (y - yi) * dy) / (dx * dx + dy * dy || 1))); if (Math.hypot(x - xi - t * dx, y - yi - t * dy) < 0.4) return true;
  }
  return c;
}
