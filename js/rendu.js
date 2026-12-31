// Rendu réaliste : niveaux de qualité, matériaux physiques et micro-relief procédural, ciel, éclairage par
// l'environnement (IBL calculée sur le ciel du jeu), brouillard exponentiel, blocs à détail variable, effets d'image.
import * as THREE from "../vendor/three.module.min.js";

// ------------------------------------------------------------------ qualité
// ?qualite=econome|equilibre|haute (ou touche K) ; sinon d'après la carte graphique
export const NIVEAUX = {
  tele:      { rang: 0, nom: "télé",       pbr: false, relief: false, post: false, ombres: 1024, demiOmbre: 45, ombresToutes: 4, couches: 0.4, herbe: 300, prMin: 0.4, prMax: 1, hauteurMax: 720, feuillu: 25, facteur: 0.5, loin: 3, prDebut: 0.55, photo: 1024, sansAA: true },
  econome:   { rang: 0, nom: "économe",    pbr: false, relief: false, post: false, ombres: 1024, demiOmbre: 55, ombresToutes: 3, couches: 0.55, herbe: 1200, prMin: 0.5, prMax: 1, feuillu: 45, facteur: 0.7 },
  equilibre: { rang: 1, nom: "équilibrée", pbr: true,  relief: true,  post: false, ombres: 2048, demiOmbre: 70, ombresToutes: 2, couches: 0.8,  herbe: 3000, prMin: 0.5, prMax: 1.25, feuillu: 70, facteur: 1 },
  haute:     { rang: 2, nom: "haute",      pbr: true,  relief: true,  post: true,  ombres: 4096, demiOmbre: 90, ombresToutes: 1, couches: 1,    herbe: 7000, prMin: 0.8, prMax: 2, feuillu: 120, facteur: 1.6 },
};
const CLE_Q = "monde-qualite";
function carteGraphique() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2"), e = gl.getExtension("WEBGL_debug_renderer_info");
    const nom = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return nom;
  } catch { return ""; }
}
export const CARTE = carteGraphique();
export const TELE = /Tizen|Web0S|webOS|SMART-?TV|Smart TV|HbbTV|NetCast|VIDAA|BRAVIA|GoogleTV|Google TV|Android TV|AFT[A-Z]|CrKey|PhilipsTV|Philips/i.test(navigator.userAgent);
function choisir() {
  const u = new URLSearchParams(location.search).get("qualite");
  if (NIVEAUX[u]) return u;
  const s = localStorage.getItem(CLE_Q);
  if (NIVEAUX[s]) return s;
  if (TELE) return "tele";
  if (/SwiftShader|llvmpipe|Intel.*(HD|UHD) Graphics|Mali|Adreno/i.test(CARTE)) return "econome";
  if (/NVIDIA|GeForce|RTX|Radeon RX|Arc\b/i.test(CARTE)) return "haute";
  return "equilibre";
}
export const cleQualite = choisir();
export const Q = NIVEAUX[cleQualite];
export function qualiteSuivante() {
  const l = Object.keys(NIVEAUX), k = l[(l.indexOf(cleQualite) + 1) % l.length];
  localStorage.setItem(CLE_Q, k);
  return k;
}

// Brouillard mêlé AVANT la conversion des tons (three le fait après) : l'horizon du sol et celui du ciel se rejoignent
{
  const C = THREE.ShaderChunk;
  // rendu direct : three fournit la couleur du brouillard déjà en sRGB ; dans une cible flottante, en linéaire
  const lin = Q.post ? "fogColor" : "pow(fogColor, vec3(2.2))";
  C.tonemapping_fragment = `#ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    gl_FragColor.rgb = mix(gl_FragColor.rgb, ${lin}, fogFactor);
  #endif
  ` + C.tonemapping_fragment;
  C.fog_fragment = "";
}

// ------------------------------------------------------------------ bruit
let g0 = 12345;
const alea = () => ((g0 = (g0 * 16807) % 2147483647) / 2147483647);
function bruit(n, octaves) {      // bruit de valeur raccordable, 0..1 centré sur 0,5
  const v = new Float32Array(n * n);
  let tot = 0;
  for (const [f, a] of octaves) {
    tot += a;
    const G = Float32Array.from({ length: f * f }, alea);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const gx = (x / n) * f, gy = (y / n) * f, i = Math.floor(gx), j = Math.floor(gy);
      let tx = gx - i, ty = gy - j; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      const i2 = (i + 1) % f, j2 = (j + 1) % f;
      v[y * n + x] += a * ((G[j * f + i] * (1 - tx) + G[j * f + i2] * tx) * (1 - ty) + (G[j2 * f + i] * (1 - tx) + G[j2 * f + i2] * tx) * ty);
    }
  }
  for (let k = 0; k < v.length; k++) v[k] /= tot;
  return v;
}
function texture(n, f) {
  const c = document.createElement("canvas"); c.width = c.height = n;
  const g = c.getContext("2d"), im = g.createImageData(n, n);
  for (let k = 0; k < n * n; k++) { const [r, v, b] = f(k); im.data.set([r * 255, v * 255, b * 255, 255], 4 * k); }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
// R : larges taches ; V : moyennes ; B : nuages (contrastés)
const nA = bruit(256, [[3, 0.5], [7, 0.3], [17, 0.2]]), nB = bruit(256, [[9, 0.4], [31, 0.35], [64, 0.25]]), nC = bruit(256, [[4, 0.5], [8, 0.27], [16, 0.13], [32, 0.07], [64, 0.03]]);
export const TACHES = { value: texture(256, (k) => [nA[k], nB[k], nC[k]]) };
// micro-imperfections : R = hauteur (bump), V = rugosité
const nF = bruit(256, [[32, 0.3], [64, 0.3], [128, 0.4]]);
const micros = new Map();
export function micro(rug = 0.85, force = 0.2, repete = 1) {
  const cle = `${rug}|${force}|${repete}`;
  if (!micros.has(cle)) {
    const t = texture(256, (k) => [nF[k], Math.min(1, Math.max(0.03, rug + (nB[k] - 0.5) * force * 2 + (nF[k] - 0.5) * force)), 0]);
    t.repeat.set(repete, repete);
    micros.set(cle, t);
  }
  return micros.get(cle);
}
// Relief tiré d'une texture dessinée : creux où elle est sombre (joints), grain fin ; vitres lisses et brillantes
export function reliefDe(canvas, rug = 0.9) {
  const L = canvas.width, H = canvas.height, c = document.createElement("canvas");
  c.width = L; c.height = H;
  const s = canvas.getContext("2d").getImageData(0, 0, L, H).data, g = c.getContext("2d"), im = g.createImageData(L, H);
  for (let y = 0; y < H; y++) for (let x = 0; x < L; x++) {
    const k = 4 * (y * L + x), r = s[k], v = s[k + 1], b = s[k + 2], lum = (r + v + b) / 765;
    const n = nF[(y % 256) * 256 + (x % 256)] - 0.5, n2 = nB[(y % 256) * 256 + (x % 256)] - 0.5;
    const vitre = lum < 0.36 && b > r + 6 && b - r < 40;
    im.data[k] = 255 * (vitre ? 0.2 : Math.min(1, lum * 0.8 + n * 0.22));
    im.data[k + 1] = 255 * (vitre ? 0.06 : Math.min(1, Math.max(0.3, rug + n2 * 0.3 + n * 0.12)));
    im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}

// ------------------------------------------------------------------ matériaux
// Matériau du décor. rug : rugosité ; relief : hauteur du micro-relief (m) ; derive : relief tiré de la texture ;
// patine : salissures et variations à grande échelle, dans le repère du monde
export function matiere({ rug = 0.9, metal = 0, relief = 0, derive = false, repete = 1, patine = 0, mur = "", eau = 0, ...p } = {}) {
  let m;
  if (Q.pbr) {
    m = new THREE.MeshStandardMaterial({ ...p, roughness: rug, metalness: metal });
    if (Q.relief && relief > 0 && (p.map || repete)) {
      const t = derive && p.map ? reliefDe(p.map.image, rug) : micro(rug, 0.2, repete);
      if (derive && p.map) { t.wrapS = p.map.wrapS; t.wrapT = p.map.wrapT; }
      m.bumpMap = t; m.bumpScale = relief; m.roughnessMap = t; m.roughness = 1;
    }
  } else m = new THREE.MeshLambertMaterial(p);
  if (patine > 0) patiner(m, patine);
  if (mur) habiter(m, mur);
  if (eau) mouiller(m, eau);
  return m;
}
export function patiner(m, force) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.taches = TACHES;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vMd;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMd = (modelMatrix * vec4(position, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform sampler2D taches;\nvarying vec3 vMd;")
      .replace("#include <color_fragment>", `#include <color_fragment>
        { vec2 q = vec2(vMd.x + vMd.z * 0.83, vMd.y * 1.3 + vMd.z * 0.31);
          float a = texture2D(taches, q / 19.0).r, b = texture2D(taches, q / vec2(2.7, 6.1)).g;
          float t = (a - 0.5) * 1.5 + (b - 0.5) * 0.9;
          diffuseColor.rgb *= 1.0 + t * ${force.toFixed(3)};
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.86, 0.90, 0.78), smoothstep(0.1, 0.6, -t) * ${force.toFixed(3)}); }`);
  };
  m.customProgramCacheKey = () => "patine" + force;
  return m;
}

// surfaces qui brillent sous la pluie (pluie.js) : 1 sol naturel, 2 chaussée, 3 carrosserie
export const MIROIR = { tPrec: { value: null }, zPrec: { value: null }, mPrec: { value: new THREE.Matrix4() }, plansPrec: { value: new THREE.Vector2(0.1, 1000) } };
export function mouiller(m, genre) {
  const avant = m.onBeforeCompile, cle0 = m.customProgramCacheKey ? m.customProgramCacheKey() : "";
  m.defines = { ...(m.defines || {}), MOUILLE: genre }; if (Q.post && genre < 3) m.defines.MIROIR = 1;
  m.onBeforeCompile = (sh, r) => { avant.call(m, sh, r); sh.uniforms.tachesEau = TACHES; if (Q.post) Object.assign(sh.uniforms, MIROIR); };
  m.customProgramCacheKey = () => cle0 + "eau" + genre;
  return m;
}
// murs des maisons : pied de mur assombri (contact avec le sol, pluie) ; la nuit, certaines fenêtres et vitrines sont allumées.
// Les modules de façade ont pour coordonnées de texture des nombres entiers (un module, un étage) : chaque fenêtre a son tirage.
const VITRES = { f: [0.378, 0.622, 0.322, 0.778], p: [0.368, 0.632, 0.63, 0.728], v: [0.105, 0.895, 0.225, 0.82] };
function habiter(m, genre) {
  const avant = m.onBeforeCompile, cle0 = m.customProgramCacheKey ? m.customProgramCacheKey() : "", g = VITRES[genre];
  m.onBeforeCompile = (sh, r) => {
    avant.call(m, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n  diffuseColor.rgb *= mix(0.52, 1.0, smoothstep(-0.12, 0.26, vMapUv.y));");
    if (g) sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      if (uNuit[0].x > 0.02) {
        vec2 q = fract(vMapUv); vec3 id = vec3(floor(vMapUv), floor(vColor.g * 61.0 + 0.5) + floor(vColor.b * 37.0 + 0.5));
        float a = fract(sin(dot(id, vec3(12.9898, 78.233, 37.719))) * 43758.5453), b = fract(a * 57.31), c = fract(a * 911.7);
        float ici = step(${g[0]}, q.x) * step(q.x, ${g[1]}) * step(${g[2]}, q.y) * step(q.y, ${g[3]}) * step(a, ${genre === "v" ? "uNuit[1].y" : "uNuit[1].x"});
        ${genre === "f" ? "ici *= step(0.009, abs(q.x - 0.5)) * step(0.012, abs(q.y - 0.55)); float rideau = mix(0.62, 1.0, step(0.05 + 0.05 * b, abs(q.x - 0.5)));" : genre === "v" ? "ici *= step(0.008, abs(q.x - 0.5)); float rideau = 0.65 + 0.35 * smoothstep(0.25, 0.8, q.y);" : "float rideau = 0.8;"}
        vec3 teinte = b > 0.93 ? vec3(0.55, 0.72, 1.0) : mix(vec3(1.0, 0.46, 0.13), vec3(1.0, 0.66, 0.32), c);
        totalEmissiveRadiance += teinte * (${genre === "v" ? "0.80" : "0.32"} + 0.45 * c) * rideau * ici * uNuit[0].x;
      }`);
  };
  m.customProgramCacheKey = () => cle0 + "mur" + genre;
}

// ombre de contact au pied des bâtiments : bande sombre en fondu posée sur le sol, par blocs de 200 m
let M_PIED = null;
export function* ombresPieds(bats, sol, o, liste) {
  M_PIED ||= new THREE.MeshBasicMaterial({ color: 0x000000, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -12 });
  const S = new Map(), G = new THREE.Group(), L = 1.15, A = 0.50; let n = 0;
  for (const b of bats) {
    if (++n % 40 === 0) yield;
    const r = b.r; if (!r || r.length < 3 || b.zref === undefined || b.halle) continue;
    const c = `${Math.max(0, Math.min(4, Math.floor((r[0][0] - o[0]) / 200)))},${Math.max(0, Math.min(4, Math.floor((r[0][1] - o[1]) / 200)))}`;
    if (!S.has(c)) S.set(c, { p: [], c: [], i: [] }); const s = S.get(c);
    const N = r.map((p, i) => { const q = r[(i + 1) % r.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; });
    const pt = (x, y, a) => { const z = sol(x, y); s.p.push(x - o[0], (z || 0) + 0.06, -(y - o[1])); s.c.push(1, 1, 1, Number.isNaN(z) ? 0 : a); return s.p.length / 3 - 1; };
    for (let i = 0; i < r.length; i++) {
      const p = r[i], q = r[(i + 1) % r.length], m0 = N[(i + r.length - 1) % r.length], m = N[i], m2 = N[(i + 1) % r.length], lg = Math.hypot(q[0] - p[0], q[1] - p[1]); if (lg < 0.3) continue;
      const coin = (u, v) => { const x = u[0] + v[0], y = u[1] + v[1], k = 1 / Math.max(0.6, (x * x + y * y) / 2); return [x * k, y * k]; }, e0 = coin(m0, m), e1 = coin(m, m2), P = Math.max(1, Math.ceil(lg / 6));
      let av = null;
      for (let k = 0; k <= P; k++) {
        const t = k / P, x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t, e = k === 0 ? e0 : k === P ? e1 : m, a = [pt(x - m[0] * 0.05, y - m[1] * 0.05, A), pt(x + e[0] * L * 0.35, y + e[1] * L * 0.35, A * 0.45), pt(x + e[0] * L, y + e[1] * L, 0)];
        if (av) for (const j of [0, 1]) s.i.push(av[j], av[j + 1], a[j], a[j], av[j + 1], a[j + 1]);
        av = a;
      }
    }
  }
  for (const [c, s] of S) {
    if (!s.i.length) continue; const [i, j] = c.split(",").map(Number), g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(s.p, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(s.c, 4)); g.setIndex(s.i); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, M_PIED); m.renderOrder = 2; G.add(m);
    liste.push({ o: m, x: o[0] + i * 200 + 100, y: g.boundingSphere.center.y, z: -(o[1] + j * 200 + 100), min: 0, max: 110 });
  }
  return G;
}

// boîte aux arêtes biseautées (accrochent la lumière)
const boites = new Map();
export function boiteBiseautee(l, h, p) {
  const cle = [l, h, p].map((v) => v.toFixed(3)).join("x");
  if (!boites.has(cle)) {
    const b = Math.min(0.018, Math.min(l, h, p) * 0.22), x = l / 2 - b, y = h / 2 - b;
    const f = new THREE.Shape([new THREE.Vector2(-x, -y), new THREE.Vector2(x, -y), new THREE.Vector2(x, y), new THREE.Vector2(-x, y)]);
    boites.set(cle, new THREE.ExtrudeGeometry(f, { depth: p - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2 }).translate(0, 0, -(p / 2 - b)));
  }
  return boites.get(cle);
}
// peinture vernie : couche de vernis lisse sur une base plus mate, très légèrement ondulée
export function vernis(p) {
  if (!Q.pbr) return new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.1, ...p });
  return new THREE.MeshPhysicalMaterial({ roughness: 0.5, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05, ...p });
}

// ------------------------------------------------------------------ détail variable par blocs
export const BLOC = 200;
const suivis = new Set();      // { liste: [{ o, x, y, z, min, max }] }
export function suivre(liste) { const s = { liste }; suivis.add(s); return s; }
export function oublier(s) { suivis.delete(s); }
export function majDetail(cam) {
  const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, demi = BLOC / 2;
  for (const s of suivis) for (const b of s.liste) {
    const dx = Math.max(Math.abs(b.x - cx) - demi, 0), dz = Math.max(Math.abs(b.z - cz) - demi, 0), dy = Math.max(Math.abs(b.y - cy) - 30, 0);
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz) / Q.facteur;
    b.o.visible = d >= b.min && d < b.max;
  }
}

// ------------------------------------------------------------------ ciel et environnement
export class Ciel {
  constructor(renderer, scene) {
    this.renderer = renderer; this.scene = scene;
    const u = this.u = {
      haut: { value: new THREE.Color() }, bas: { value: new THREE.Color() }, solDir: { value: new THREE.Vector3(0, 1, 0) },
      solCoul: { value: new THREE.Color() }, jour: { value: 1 }, temps: { value: 0 }, couvert: { value: 0 }, taches: TACHES, disque: { value: 1 }, terre: { value: new THREE.Color() },
    };
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u,
      vertexShader: "varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z = gl_Position.w * 0.999999; }",
      fragmentShader: `uniform vec3 haut, bas, solDir, solCoul, terre; uniform float jour, temps, disque, couvert; uniform sampler2D taches; varying vec3 p;
        void main() {
          vec3 d = normalize(p);
          float y = max(d.y, 0.0), mu = max(dot(d, solDir), 0.0);
          vec3 c = mix(bas, haut, pow(y, 0.48));
          // halo du soleil dans la brume
          c += (1.0 - couvert) * solCoul * jour * (0.10 * pow(mu, 6.0) + 0.35 * pow(mu, 60.0)) * (1.0 - 0.6 * y);
          // nuages : deux nappes de bruit projetées sur un plan
          if (d.y > 0.02) {
            vec2 q = d.xz / (d.y + 0.12);
            float n = texture2D(taches, q * 0.085 + temps * 0.0006).b * 0.68 + texture2D(taches, q * 0.31 - temps * 0.0004).b * 0.32;
            float e = smoothstep(0.52 - 0.3 * couvert, 0.70, n);
            vec3 blanc = mix(bas, solCoul * 0.95 + 0.12, 0.72) * (0.25 + 0.75 * jour) * (1.08 - 0.32 * smoothstep(0.60, 0.80, n));
            blanc = mix(blanc, bas * (1.12 - 0.75 * smoothstep(0.40, 0.68, n)), couvert);
            c = mix(c, blanc + solCoul * pow(mu, 12.0) * 0.4 * jour * (1.0 - e), e * 0.85 * smoothstep(0.02, 0.16, d.y));
          }
          if (disque > 0.5) c += (1.0 - couvert) * solCoul * jour * smoothstep(0.99985, 0.99995, mu) * 24.0;
          else {   // pour l'éclairage : ciel moins saturé (brume, sol et façades renvoient une lumière plus neutre)
            float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l) * vec3(1.05, 1.0, 0.94), c, 0.42) * 1.15;
            c = mix(terre, c, smoothstep(-0.10, 0.04, d.y)); }
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(8000, 32, 16), mat);
    this.dome.renderOrder = 10;      // après tout l'opaque : seuls les pixels de ciel visibles sont calculés
    this.dome.matrixAutoUpdate = true; this.dome.frustumCulled = false;
    scene.add(this.dome);
    if (Q.pbr) {
      this.pmrem = new THREE.PMREMGenerator(renderer);
      this.scene2 = new THREE.Scene();
      this.scene2.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), mat));
    }
  }
  // éclairage par l'environnement : le ciel lui-même, sans le disque solaire (déjà donné par la lumière directe)
  environnement() {
    if (!this.pmrem) return;
    this.u.disque.value = 0;
    const cible = this.pmrem.fromScene(this.scene2, 0.02, 0.1, 100);
    this.u.disque.value = 1;
    if (this.cible) this.cible.dispose();
    this.cible = cible;
    this.scene.environment = cible.texture; this.scene.environmentIntensity = 1.7;
  }
}

// ------------------------------------------------------------------ effets d'image (qualité haute)
// Rendu en flottant avec anticrénelage 4x, halo (bloom) des seules sources très lumineuses, puis tons ACES et sRGB.
export class Effets {
  constructor(renderer) {
    this.r = renderer;
    const o = { type: THREE.HalfFloatType, depthBuffer: false };
    // deux images en alternance : la précédente sert de miroir aux sols mouillés
    [this.image, this.avant] = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) }));
    this.vp = new THREE.Matrix4();
    this.o = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }));
    this.b = [0, 1].map(() => [new THREE.WebGLRenderTarget(4, 4, o), new THREE.WebGLRenderTarget(4, 4, o)]);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false;
    this.s = new THREE.Scene(); this.s.add(this.q);
    const vs = "varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }";
    const m = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
    const t = () => ({ value: null });
    this.seuil = m(`uniform sampler2D t; varying vec2 v; void main(){ vec3 c = min(texture2D(t, v).rgb, vec3(12.)); float l = max(c.r, max(c.g, c.b));
      gl_FragColor = vec4(c * smoothstep(2.2, 4.0, l), 1.); }`, { t: t() });
    this.flou = m(`uniform sampler2D t; uniform vec2 d; varying vec2 v; void main(){ vec3 c = texture2D(t, v).rgb * .227;
      c += (texture2D(t, v + d*1.385).rgb + texture2D(t, v - d*1.385).rgb) * .316 + (texture2D(t, v + d*3.231).rgb + texture2D(t, v - d*3.231).rgb) * .0703;
      gl_FragColor = vec4(c, 1.); }`, { t: t(), d: { value: new THREE.Vector2() } });
    // occlusion ambiante : creux et contacts, d'après la profondeur, à demi-résolution, effacée au loin et dans les fortes lumières
    this.ao = m(`uniform sampler2D z; uniform vec2 pas, plans; uniform vec4 proj; varying vec2 v;
      float prof(vec2 q){ float d = texture2D(z, q).r * 2. - 1.; return 2. * plans.x * plans.y / (plans.y + plans.x - d * (plans.y - plans.x)); }
      vec3 pos(vec2 q){ float d = prof(q); return vec3((q * 2. - 1.) * proj.xy * d, -d); }
      void main(){ vec3 p = pos(v); if (-p.z > 160.) { gl_FragColor = vec4(1.); return; }
        vec3 a = pos(v + vec2(pas.x, 0.)) - p, b = p - pos(v - vec2(pas.x, 0.)), c = pos(v + vec2(0., pas.y)) - p, e = p - pos(v - vec2(0., pas.y));
        vec3 n = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(e.z) ? c : e));
        float R = 1.1, ang = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832, s = 0.; vec2 k = R / (proj.xy * max(-p.z, 1.)) * .5; k = min(k, vec2(.12));
        for (int i = 0; i < 12; i++) { float r = sqrt((float(i) + .5) / 12.); ang += 2.39996; vec3 d = pos(v + vec2(cos(ang), sin(ang)) * r * k) - p; float l = length(d) + 1e-4; s += max(dot(n, d) / l - .12, 0.) * (1. - smoothstep(R * .6, R * 1.6, l)); }
        gl_FragColor = vec4(vec3(mix(clamp(1. - s / 12. * 2.3, .25, 1.), 1., smoothstep(90., 160., -p.z))), 1.); }`,
      { z: t(), pas: { value: new THREE.Vector2() }, plans: { value: new THREE.Vector2() }, proj: { value: new THREE.Vector4() } });
    this.fin = m(`uniform sampler2D t, b0, b1, ao; varying vec2 v; void main(){
      vec3 c = texture2D(t, v).rgb; c *= mix(texture2D(ao, v).r, 1., smoothstep(1.2, 3., max(c.r, max(c.g, c.b)))); c += texture2D(b0, v).rgb * .22 + texture2D(b1, v).rgb * .30;
      float g = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      vec2 w = v - .5; gl_FragColor.rgb *= 1. - .42 * smoothstep(.18, .62, dot(w, w) * 1.25);
      gl_FragColor.rgb += g * 3.2 / 255.; }`, { t: t(), b0: t(), b1: t(), ao: t() });
    this.fin.toneMapped = true;
    this.dim = new THREE.Vector2();
  }
  passe(mat, cible) { this.q.material = mat; this.r.setRenderTarget(cible); this.r.render(this.s, this.cam); }
  rendre(scene, camera) {
    const r = this.r, { x: L, y: H } = r.getDrawingBufferSize(this.dim);
    if (this.image.width !== L || this.image.height !== H) {
      this.image.setSize(L, H); this.avant.setSize(L, H); for (const c of this.o) c.setSize(Math.max(2, L >> 1), Math.max(2, H >> 1));
      this.b.forEach((p, k) => p.forEach((c) => c.setSize(Math.max(2, L >> (2 + k)), Math.max(2, H >> (2 + k)))));
    }
    [this.image, this.avant] = [this.avant, this.image];
    camera.updateMatrixWorld(); MIROIR.tPrec.value = this.avant.texture; MIROIR.zPrec.value = this.avant.depthTexture; MIROIR.plansPrec.value.set(camera.near, camera.far);
    MIROIR.mPrec.value.multiplyMatrices(this.vp, camera.matrixWorld);          // du repère de la caméra à l'image précédente
    r.setRenderTarget(this.image); r.render(scene, camera); this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    const w = this.ao.uniforms, [o1, o2] = this.o, h0 = Math.tan((camera.fov * Math.PI) / 360), F = this.flou.uniforms;
    w.z.value = this.image.depthTexture; w.pas.value.set(1 / L, 1 / H); w.plans.value.set(camera.near, camera.far); w.proj.value.set(h0 * camera.aspect, h0, 0, 0); this.passe(this.ao, o1);
    F.t.value = o1.texture; F.d.value.set(0.75 / o1.width, 0); this.passe(this.flou, o2); F.t.value = o2.texture; F.d.value.set(0, 0.75 / o1.height); this.passe(this.flou, o1);
    let source = this.image.texture;
    this.b.forEach(([a, b], k) => {
      if (k === 0) { this.seuil.uniforms.t.value = source; this.passe(this.seuil, a); }
      const f = this.flou.uniforms;
      f.t.value = k === 0 ? a.texture : source; f.d.value.set(1 / a.width, 0); this.passe(this.flou, b);
      f.t.value = b.texture; f.d.value.set(0, 1 / a.height); this.passe(this.flou, a);
      source = a.texture;
    });
    const u = this.fin.uniforms;
    u.t.value = this.image.texture; u.b0.value = this.b[0][0].texture; u.b1.value = this.b[1][0].texture; u.ao.value = this.o[0].texture;
    this.passe(this.fin, null);
    r.shadowMap.autoUpdate = auto;
  }
}

// ------------------------------------------------------------------ résolution ajustée pour viser 60 images/s
// densité maximale : plafond de la qualité, et 720 lignes au plus sur une télévision, quelle que soit la définition qu'elle annonce
export const densiteMax = (max = Q.prMax) => Math.min(devicePixelRatio, max, Q.hauteurMax ? Q.hauteurMax / Math.max(1, innerHeight) : 9);
export class Cadence {
  constructor(renderer) { this.r = renderer; this.max = densiteMax(); this.pr = Math.min(this.max, Q.prDebut || 9); this.t = performance.now(); this.n = 0; this.ips = 0; renderer.setPixelRatio(this.pr); this.fixe = new URLSearchParams(location.search).has("fixe"); }
  image(actif) {
    this.n++;
    const t = performance.now(), dt = t - this.t;
    if (dt < 1500) return;
    this.ips = (this.n * 1000) / dt; this.n = 0; this.t = t;
    if (!actif || this.fixe) return;
    if (this.essai) {            // la baisse précédente a-t-elle servi ? sinon c'est le processeur qui limite : on rend la netteté
      const { pr, ips } = this.essai; this.essai = null;
      if (this.ips < ips * 1.08) { this.regler(pr); this.repos = t + 30000; return; }
    }
    if (t < (this.repos || 0)) return;
    if (this.ips < 50 && this.pr > Q.prMin + 0.01) {
      this.essai = { pr: this.pr, ips: this.ips };
      this.regler(Math.max(Q.prMin, this.pr * Math.max(0.75, Math.sqrt(this.ips / 58))));
    } else if (this.ips > 58 && this.pr < this.max - 0.01) { this.regler(Math.min(this.max, this.pr * 1.12)); this.repos = t + 6000; }
  }
  redimensionner() { this.max = densiteMax(); if (this.pr > this.max) this.regler(this.max); }
  regler(v) { this.pr = v; this.r.setPixelRatio(v); this.t = performance.now(); this.n = 0;
  }
}
