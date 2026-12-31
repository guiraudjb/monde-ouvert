// L'océan : nappe animée (houle d'ouest, mousse des rouleaux, eaux calmes des bassins), fond en pente et bruit des vagues.
// Emprise : mer.json (outils/mer.py), cases de 50 m qui débordent sous la plage ; c'est le relief qui dessine le rivage.
// La même houle est calculée dans le shader et ici (surface) : bateaux, nageurs et surfeurs suivent les vagues vues à l'écran.
import * as THREE from "../vendor/three.module.min.js";
import { EAU, texVagues } from "./eau.js";

const FEN = 512, SOUS = 1.25;                 // cases de la fenêtre autour du joueur (25,6 km) ; m sous la surface où marche un nageur
// [kx, ky, pulsation] : longue houle (55 m, 8 s), houle croisée, clapot, et la lente modulation des séries
const lam = (l, a, T) => [(2 * Math.PI / l) * Math.cos(a), (2 * Math.PI / l) * Math.sin(a), 2 * Math.PI / T];
const ONDES = [lam(55, 0.05, 8), lam(38, -0.3, 6.4), lam(9, 0.7, 2.6), lam(310, 1.25, 60)];
const cap01 = (v) => Math.max(0, Math.min(1, v)), TOUR = Math.PI * 2;
const crete = (p) => 1.5 * (0.5 + 0.5 * Math.sin(p)) ** 2.5 - 0.45;

const VS = `
  #include <common>
  #include <fog_pars_vertex>
  uniform vec3 ondes[4]; uniform vec4 phases; uniform sampler2D cote; uniform vec3 decal; uniform float niveau;
  varying vec3 vMonde; varying vec2 vCote; varying float vCrete, vSerie; varying vec2 vPente;
  float crete(float p) { return 1.5 * pow(0.5 + 0.5 * sin(p), 2.5) - 0.45; }
  float houle(vec2 p, vec2 q) {
    float a = clamp((q.r * 1275.0 - 60.0) / 110.0, 0.12, 1.0) * (0.08 + 0.92 * q.g);
    float m = 0.65 + 0.35 * sin(dot(ondes[3].xy, p) + phases.w);
    return a * (0.8 * m * crete(dot(ondes[0].xy, p) + phases.x) + 0.32 * (1.3 - m) * crete(dot(ondes[1].xy, p) + phases.y)) + 0.04 * sin(dot(ondes[2].xy, p) + phases.z);
  }
  void main() {
    vec2 p = vec2(position.x, -position.z);
    vCote = (p + decal.xy) / decal.z;
    vec2 q = texture2D(cote, vCote).rg;
    float loin = 1.0 - smoothstep(500.0, 1600.0, length(p)), h = houle(p, q);
    vPente = vec2(houle(p + vec2(1.5, 0.0), q) - h, houle(p + vec2(0.0, 1.5), q) - h) / 1.5 * loin;
    vCrete = 0.5 + 0.5 * sin(dot(ondes[0].xy, p) + phases.x - 0.35);
    vSerie = 0.65 + 0.35 * sin(dot(ondes[3].xy, p) + phases.w);
    vec4 mvPosition = modelViewMatrix * vec4(position.x, niveau + h * loin, position.z, 1.0);
    vMonde = (modelMatrix * vec4(position.x, niveau + h * loin, position.z, 1.0)).xyz;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const FS = `
  uniform float temps; uniform sampler2D cote, vagues; uniform vec3 soleilDir, soleilCouleur, cielHaut, cielBas;
  #include <common>
  #include <fog_pars_fragment>
  varying vec3 vMonde; varying vec2 vCote; varying float vCrete, vSerie; varying vec2 vPente;
  vec2 vg(vec2 p) { return texture2D(vagues, p).rg * 2.0 - 1.0; }
  void main() {
    if (vCote.x < 0.0 || vCote.y < 0.0 || vCote.x > 1.0 || vCote.y > 1.0) discard;
    vec2 q = texture2D(cote, vCote).rg;
    if (q.r < 0.012) discard;
    float D = q.r * 1275.0, d = length(cameraPosition - vMonde), pres = 1.0 - smoothstep(300.0, 2500.0, d);
    vec2 p = vMonde.xz;
    vec2 rides = vg(p / 23.0 + temps * vec2(0.02, 0.006)) * 0.20 + vg(p / 7.0 - temps * vec2(0.012, 0.02)) * 0.17 * pres + vg(p / 2.1 + temps * vec2(0.05, -0.02)) * 0.09 * pres;
    vec3 N = normalize(vec3(-vPente.x - rides.x, 1.0, vPente.y - rides.y));
    vec3 V = normalize(cameraPosition - vMonde), R = reflect(-V, N); R.y = abs(R.y);
    float fres = 0.02 + 0.65 * pow(1.0 - max(dot(N, V), 0.0), 5.0), jour = clamp(soleilDir.y * 3.0 + 0.3, 0.12, 1.0);
    vec3 ciel = mix(cielBas, cielHaut, pow(clamp(R.y, 0.0, 1.0), 0.5)) * 0.9;
    float large = smoothstep(90.0, 420.0, D);
    vec3 fond = mix(vec3(0.045, 0.165, 0.150), vec3(0.010, 0.062, 0.088), large) * jour + cielHaut * 0.03;
    fond += vec3(0.02, 0.10, 0.08) * jour * smoothstep(0.75, 1.0, vCrete) * q.g * pres;            // lumière à travers la crête
    vec3 c = mix(fond, ciel, fres) + soleilCouleur * pow(max(dot(R, soleilDir), 0.0), 260.0) * 5.0 * jour;
    // mousse : rouleaux près du bord, traîne derrière eux, moutons au large
    float grain = 0.5 + 0.45 * (vg(p / 5.0 + temps * 0.01).x + vg(p / 1.7 - temps * 0.013).y + vg(p / 13.0).y), taches = 0.5 + 0.9 * vg(p / 61.0 + temps * 0.004).x;
    float deferle = (1.0 - smoothstep(230.0, 400.0, D)) * q.g * smoothstep(0.35, 0.8, vSerie + 0.25 * taches);
    float m = deferle * smoothstep(0.80, 0.97, vCrete) * (0.35 + 0.65 * smoothstep(0.25, 0.62, grain));
    m += deferle * smoothstep(0.35, 0.8, vCrete) * smoothstep(0.55, 0.75, grain) * 0.45;
    m += (1.0 - smoothstep(110.0, 190.0, D)) * (0.25 + 0.75 * q.g) * smoothstep(0.52, 0.8, grain) * 0.65;
    m += q.g * large * smoothstep(0.96, 1.0, vCrete) * smoothstep(0.62, 0.8, grain) * smoothstep(0.75, 1.0, taches) * 0.6 * pres;
    m = clamp(m, 0.0, 1.0);
    c = mix(c, vec3(0.72, 0.76, 0.78) * (0.15 + 0.85 * jour), m);
    gl_FragColor = vec4(c, max(m * 0.95, mix(0.55, 0.985, smoothstep(70.0, 210.0, D))));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class Mer {
  constructor(scene, base) {
    Object.assign(this, { scene, lignes: null, niveau: 1.9, niveau0: 1.9, D: new Uint8Array(FEN * FEN), E: new Uint8Array(FEN * FEN), cx: Infinity, cy: Infinity, presente: false, volume: 0, acc: 0 });
    this.charge = fetch(base + "mer.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).then((o) => { if (o) Object.assign(this, o, { niveau0: o.niveau }); }).catch(() => {});
    addEventListener("keydown", () => this.preparerSon(), { once: true });
  }
  // niveau de l'eau au repos : 1,90 m, sauf dans les bassins de « niveaux » (Méditerranée)
  niveauEn(x, y) { for (const [a, b, c, d, v] of this.niveaux || []) if (x >= a && y >= b && x < c && y < d) return v; return this.niveau0; }
  // case de mer ? (i vers l'est, j vers le nord) ; à l'ouest de la grille, tout est mer
  caseMer(i, j) {
    const l = this.lignes && this.lignes[j];
    if (!l) return false;
    if (i < 0) return l[0] === 0;
    for (let k = 0; k < l.length; k += 2) if (i < l[k + 1]) return i >= l[k];
    return false;
  }
  estMer(x, y) { return this.caseMer(Math.floor((x - this.x0) / this.pas), Math.floor((y - this.y0) / this.pas)); }

  // distance (m) des cases à la terre, bornée ; m : 1 = mer
  distances(m, n, max) {
    const d = new Float32Array(n * n), p = this.pas, r = p * 1.414;
    for (let k = 0; k < d.length; k++) d[k] = m[k] ? max : 0;
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const k = j * n + i; if (d[k]) d[k] = Math.min(d[k], d[k - 1] + p, d[k - n] + p, d[k - n - 1] + r, d[k - n + 1] + r); }
    for (let j = n - 2; j > 0; j--) for (let i = n - 2; i > 0; i--) { const k = j * n + i; if (d[k]) d[k] = Math.min(d[k], d[k + 1] + p, d[k + n] + p, d[k + n + 1] + r, d[k + n - 1] + r); }
    return d;
  }
  // le relevé s'arrête à la surface de l'eau : on creuse un fond en pente douce sous la mer d'une dalle (n x n nœuds, nord en haut)
  creuser(h, o, n, pasH) {
    if (!this.lignes) return false;
    const M = 12, c = Math.round(1000 / this.pas), T = c + 2 * M, i0 = Math.round((o[0] - this.x0) / this.pas) - M, j0 = Math.round((o[1] - this.y0) / this.pas) - M, m = new Uint8Array(T * T);
    let n0 = 0;
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) if (this.caseMer(i0 + i, j0 + j)) { m[j * T + i] = 1; if (i >= M - 1 && i <= M + c && j >= M - 1 && j <= M + c) n0++; }
    if (!n0) return false;
    const d = this.distances(m, T, 600), niveau = this.niveauEn(o[0] + 500, o[1] + 500);
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) {
      const k = b * n + a;
      if (h[k] >= niveau + 0.25) continue;
      const u = M - 0.5 + (a * pasH) / this.pas, v = M - 0.5 + (1000 - b * pasH) / this.pas, i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j, q = j * T + i;
      const D = (d[q] * (1 - s) + d[q + 1] * s) * (1 - t) + (d[q + T] * (1 - s) + d[q + T + 1] * s) * t;
      // rive d'estuaire plus basse que la nappe (marais, relevé à marée basse) : une berge retient l'eau
      if (this.berges && D > 1 && D < 45 && o[1] >= this.berges[0] && o[1] < this.berges[1]) h[k] = Math.max(h[k], niveau + 0.25);
      if (h[k] >= niveau) continue;
      if (D > 125) h[k] = Math.min(h[k], niveau - Math.min(8, (D - 125) * 0.025));
    }
    return true;
  }

  // ---------------------------------------------------------------- fenêtre autour du joueur : distance à la terre et exposition à la houle
  recentrer(x, y) {
    const p = this.pas, i0 = Math.round((x - this.x0) / p) - FEN / 2, j0 = Math.round((y - this.y0) / p) - FEN / 2, n = FEN, m = new Uint8Array(n * n), e = new Float32Array(n * n), s = new Float32Array(n * n);
    let nb = 0;
    for (let j = 0; j < n; j++) {
      const l = this.lignes[j0 + j];
      if (!l) continue;
      for (let k = 0; k < l.length; k += 2) {
        const a = Math.max(0, (l[k] || -1e9) - i0), b = Math.min(n, l[k + 1] - i0);
        for (let i = a; i < b; i++) { m[j * n + i] = 1; s[j * n + i] = 1; e[j * n + i] = l[k] === 0 ? 1 : 0; nb++; }
      }
    }
    Object.assign(this, { cx: x, cy: y, wx: this.x0 + i0 * p, wy: this.y0 + j0 * p, presente: nb > 0, niveau: this.niveauEn(x, y) });
    if (this.u) this.u.niveau.value = this.niveau;
    if (!nb) return;
    const flou = (t, pas) => { const R = 5, u = new Float32Array(t.length); for (let a = 0; a < n; a++) { let v = 0; const o = pas === 1 ? a * n : a; for (let k = 0; k < n + R; k++) { if (k < n) v += t[o + k * pas]; if (k > 2 * R) v -= t[o + (k - 2 * R - 1) * pas]; if (k >= R) u[o + (k - R) * pas] = v; } } return u; };
    const fe = flou(flou(e, 1), n), fs = flou(flou(s, 1), n), d = this.distances(m, n, 1270), O = (this.octets ||= new Uint8Array(n * n * 4));
    for (let k = 0; k < d.length; k++) { this.D[k] = d[k] / 5; this.E[k] = m[k] ? 255 * cap01(fe[k] / Math.max(1, fs[k])) : 0; }
    // au bord, l'exposition des cases de terre voisines reste celle de la mer (filtrage de la texture)
    for (let k = 0; k < d.length; k++) { O[4 * k] = this.D[k]; O[4 * k + 1] = 255 * cap01(fe[k] / Math.max(1, fs[k])); this.E[k] = O[4 * k + 1]; O[4 * k + 3] = 255; }
    if (!this.objet) this.construire();
    this.tex.needsUpdate = true;
  }
  construire() {
    this.tex = new THREE.DataTexture(this.octets, FEN, FEN, THREE.RGBAFormat);
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter;
    // mailles serrées près du joueur, de plus en plus larges jusqu'à 7 km
    const axe = (pas, n0, n1, q) => { const l = [0]; for (let k = 1, s = pas; k <= n0 + n1; k++) { if (k > n0) s *= q; l.push(l[k - 1] + s); } return [...l.slice(1).reverse().map((v) => -v), ...l]; };
    const X = axe(4, 75, 50, 1.115), Y = axe(7, 40, 40, 1.13), pos = [], idx = [], n = X.length;
    for (const y of Y) for (const x of X) pos.push(x, 0, -y);
    for (let j = 0; j < Y.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    this.u = {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), temps: EAU.temps, soleilDir: EAU.soleilDir, soleilCouleur: EAU.soleilCouleur, cielHaut: EAU.cielHaut, cielBas: EAU.cielBas,
      cote: { value: this.tex }, vagues: { value: texVagues() }, decal: { value: new THREE.Vector3() }, niveau: { value: this.niveau }, phases: { value: new THREE.Vector4() }, ondes: { value: ONDES.map((o) => new THREE.Vector3(...o)) },
    };
    this.objet = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: true, vertexShader: VS, fragmentShader: FS, uniforms: this.u }));
    this.objet.frustumCulled = false; this.objet.renderOrder = 1;
    this.scene.add(this.objet);
  }
  // valeur interpolée d'une carte de la fenêtre
  lire(t, x, y) {
    const u = (x - this.wx) / this.pas - 0.5, v = (y - this.wy) / this.pas - 0.5, i = Math.floor(u), j = Math.floor(v);
    if (!(i >= 0 && j >= 0 && i < FEN - 1 && j < FEN - 1)) return 0;
    const s = u - i, r = v - j, k = j * FEN + i;
    return (t[k] * (1 - s) + t[k + 1] * s) * (1 - r) + (t[k + FEN] * (1 - s) + t[k + FEN + 1] * s) * r;
  }
  distance(x, y) { return this.lire(this.D, x, y) * 5; }              // m jusqu'au bord de l'emprise (le rivage est 50 à 100 m plus au large)
  exposition(x, y) { return this.lire(this.E, x, y) / 255; }           // 0 bassin abrité, 1 plein océan
  phase(k, x, y) { const [a, b, w] = ONDES[k]; return (((a * x + b * y - w * EAU.temps.value) % TOUR) + TOUR) % TOUR; }
  get vitesseHoule() { return ONDES[0][2] / ONDES[0][0]; }
  // altitude de l'eau au point, houle comprise
  surface(x, y) {
    if (!this.presente) return this.niveau;
    const a = Math.max(0.12, cap01((this.distance(x, y) - 60) / 110)) * (0.08 + 0.92 * this.exposition(x, y)), m = 0.65 + 0.35 * Math.sin(this.phase(3, x, y));
    return this.niveau + a * (0.8 * m * crete(this.phase(0, x, y)) + 0.32 * (1.3 - m) * crete(this.phase(1, x, y))) + 0.04 * Math.sin(this.phase(2, x, y));
  }
  pied(x, y) { return this.surface(x, y) - SOUS; }                     // où se tiennent les pieds d'un nageur

  // ---------------------------------------------------------------- bruit des vagues (calculé, sans fichier)
  preparerSon() {
    try {
      const A = new (window.AudioContext || window.webkitAudioContext)(), n = A.sampleRate * 4, b = A.createBuffer(1, n, A.sampleRate), t = b.getChannelData(0);
      let v = 0; for (let k = 0; k < n; k++) { v = v * 0.97 + (Math.random() * 2 - 1) * 0.08; t[k] = v * Math.min(1, k / 4000, (n - k) / 4000); }
      const s = A.createBufferSource(), f = A.createBiquadFilter(), g = A.createGain(); s.buffer = b; s.loop = true; f.type = "lowpass"; f.frequency.value = 900; g.gain.value = 0;
      s.connect(f).connect(g).connect(A.destination); s.start(); this.son = { A, f, g };
    } catch { this.son = null; }
  }

  maj(dt, x, y, z) {
    if (!this.lignes) return;
    if (Math.max(Math.abs(x - this.cx), Math.abs(y - this.cy)) > 4000) this.recentrer(x, y);
    if (this.objet) this.objet.visible = this.presente;
    if (!this.presente) { if (this.son) this.son.g.gain.value = 0; return; }
    const mx = Math.round(x / 4) * 4, my = Math.round(y / 7) * 7, P = this.u.phases.value;
    this.objet.position.set(mx, 0, -my);
    this.u.decal.value.set(mx - this.wx, my - this.wy, FEN * this.pas);
    P.set(this.phase(0, mx, my), this.phase(1, mx, my), this.phase(2, mx, my), this.phase(3, mx, my));
    if (!this.son || (this.acc -= dt) > 0) return;
    this.acc = 0.2;
    let pres = 0, expo = 0;
    for (const r of [0, 60, 130, 220, 340]) for (let a = 0; a < 6.28; a += r ? 1.05 : 7) { const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (this.distance(px, py) > 110) { const f = 1 - r / 420; if (f > pres) { pres = f; expo = this.exposition(px, py); } } }
    const S = this.son, h = Math.max(0, z - 30), v = pres * (0.25 + 0.75 * expo) * Math.exp(-h / 60) * (0.55 + 0.45 * Math.sin(this.phase(0, x, y)));
    S.g.gain.setTargetAtTime(v * 0.5, S.A.currentTime, 0.5); S.f.frequency.setTargetAtTime(500 + 900 * v, S.A.currentTime, 0.5);
  }
}
