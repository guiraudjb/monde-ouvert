// Armes du joueur et tirs des forces de l'ordre (jeu d'arcade : ni sang ni blessure montrée, les touchés se couchent et sont secourus).
//   1 à 9, 0 et la touche à droite du 0 (ou la molette, à pied) : choisir ; clic gauche tirer, clic droit viser
//   Rafale et hélicoptère : 1 canon, 2 roquettes, 3 missiles guidés · char pris à l'armée : obus
//   Police et gendarmerie n'ouvrent le feu que si le joueur a l'arme en main ou vient de tirer, après sommation.
import * as THREE from "../vendor/three.module.min.js";
import { Forme } from "./vehicules.js";
import { Poussiere } from "./voiture.js";

const N = 0x1b1d20, G = 0x3a3e44, B = 0x4a3524, K = 0x46513a;
const canonLong = (f, L, z) => f.tube(0.013, 0.013, L, G, { y: 0.03, z, rx: Math.PI / 2 }, 8);
const ARMES = [
  { nom: "Poings", poing: true, melee: 1.7, degats: 7, cadence: 0.45, recul: 0 },
  { nom: "Batte", melee: 2.3, degats: 15, cadence: 0.6, recul: 0, forme: (f) => f.tube(0.018, 0.034, 0.72, 0xa9793f, { y: 0.2, z: -0.1, rx: -0.5 }, 10), pos: [0.26, -0.24, -0.6] },
  { nom: "Pistolet", chargeur: 12, cadence: 0.28, recharge: 1.3, disp: 0.008, degats: 14, portee: 120, recul: 0.014, son: [1500, 0.16, 0.5],
    forme: (f) => f.boite(0.035, 0.045, 0.2, G, { y: 0.02, z: -0.06 }).boite(0.032, 0.12, 0.045, N, { y: -0.05, z: 0.02, rx: 0.2 }), pos: [0.17, -0.16, -0.5], bouche: -0.17 },
  { nom: "Fusil à pompe", chargeur: 6, cadence: 0.8, recharge: 2.6, plombs: 8, disp: 0.045, degats: 7, portee: 45, recul: 0.045, son: [900, 0.32, 0.8],
    forme: (f) => canonLong(f, 0.5, -0.28).boite(0.04, 0.05, 0.22, B, { y: 0, z: -0.24 }).boite(0.042, 0.065, 0.2, N, { y: 0.01, z: -0.03 }).boite(0.036, 0.08, 0.2, B, { y: -0.03, z: 0.16, rx: 0.15 }), pos: [0.18, -0.18, -0.62], bouche: -0.54 },
  { nom: "Mitraillette", chargeur: 32, cadence: 0.09, recharge: 1.9, disp: 0.022, degats: 9, portee: 140, recul: 0.006, auto: true, son: [1900, 0.1, 0.4],
    forme: (f) => canonLong(f.boite(0.045, 0.07, 0.34, N, { y: 0.02, z: -0.08 }), 0.16, -0.32).boite(0.03, 0.2, 0.05, G, { y: -0.1, z: -0.14, rx: -0.12 }).boite(0.032, 0.11, 0.045, N, { y: -0.06, z: 0.04, rx: 0.2 }).boite(0.03, 0.05, 0.2, N, { y: 0.01, z: 0.18 }), pos: [0.18, -0.18, -0.64], bouche: -0.41 },
  { nom: "Fusil d'assaut", chargeur: 30, cadence: 0.11, recharge: 2.1, disp: 0.011, degats: 17, portee: 240, recul: 0.008, auto: true, son: [1300, 0.15, 0.55],
    forme: (f) => canonLong(f.boite(0.048, 0.08, 0.4, G, { y: 0.02, z: -0.1 }), 0.3, -0.42).boite(0.05, 0.05, 0.2, N, { y: 0.02, z: -0.3 }).boite(0.03, 0.17, 0.065, N, { y: -0.1, z: -0.1, rx: -0.25 }).boite(0.034, 0.1, 0.045, N, { y: -0.06, z: 0.05, rx: 0.2 }).boite(0.036, 0.09, 0.16, G, { y: -0.01, z: 0.17 }).boite(0.02, 0.03, 0.1, N, { y: 0.085, z: -0.06 }), pos: [0.18, -0.19, -0.64], bouche: -0.58 },
  { nom: "Fusil de précision", chargeur: 5, cadence: 1.3, recharge: 2.8, disp: 0.0004, degats: 80, portee: 700, recul: 0.05, lunette: 12, pied: true, son: [1000, 0.5, 0.9],
    forme: (f) => canonLong(f.boite(0.042, 0.06, 0.34, 0x3d4732, { y: 0.01, z: -0.08 }), 0.55, -0.5).tube(0.022, 0.022, 0.2, N, { y: 0.09, z: -0.08, rx: Math.PI / 2 }, 10).boite(0.036, 0.09, 0.2, 0x3d4732, { y: -0.02, z: 0.16 }), pos: [0.18, -0.19, -0.66], bouche: -0.78 },
  { nom: "Mitrailleuse rotative", chargeur: 200, cadence: 0.045, recharge: 4, disp: 0.03, degats: 11, portee: 220, recul: 0.003, auto: true, pied: true, son: [1500, 0.09, 0.45],
    forme: (f) => { for (let k = 0; k < 6; k++) f.tube(0.011, 0.011, 0.5, G, { x: Math.cos(k * 1.047) * 0.035, y: Math.sin(k * 1.047) * 0.035, z: -0.3, rx: Math.PI / 2 }, 6); return f.tube(0.065, 0.065, 0.22, N, { z: 0.05, rx: Math.PI / 2 }, 12).boite(0.12, 0.13, 0.14, K, { x: -0.09, y: -0.06, z: 0.06 }); }, pos: [0.22, -0.22, -0.66], bouche: -0.55 },
  { nom: "Grenades", chargeur: 5, cadence: 0.9, recharge: 2.5, jet: true, recul: 0, forme: (f) => f.boule(0.045, K).boite(0.02, 0.05, 0.02, G, { y: 0.05 }), pos: [0.2, -0.17, -0.5] },
  { nom: "Cocktails Molotov", chargeur: 4, cadence: 0.9, recharge: 2.5, jet: true, feu: true, recul: 0, forme: (f) => f.tube(0.035, 0.035, 0.15, 0x3f6b3a, {}, 10).tube(0.013, 0.03, 0.07, 0x3f6b3a, { y: 0.1 }, 10).boite(0.02, 0.05, 0.02, 0xe8d9b0, { y: 0.16 }), pos: [0.2, -0.2, -0.52] },
  { nom: "Bazooka", chargeur: 1, cadence: 0.5, recharge: 2.4, portee: 400, recul: 0.05, pied: true, fusee: { vit: 48 }, son: [500, 0.5, 0.7],
    forme: (f) => f.tube(0.055, 0.055, 0.6, K, { rx: Math.PI / 2 }, 14).tube(0.075, 0.06, 0.12, N, { z: -0.32, rx: Math.PI / 2 }, 14).tube(0.06, 0.08, 0.12, N, { z: 0.3, rx: Math.PI / 2 }, 14).boite(0.03, 0.12, 0.04, B, { y: -0.1, z: -0.1 }).boite(0.03, 0.05, 0.08, N, { x: -0.07, y: 0.06, z: -0.12 }), pos: [0.24, -0.17, -0.74], bouche: -0.4 },
];
// armement de bord : Rafale, hélicoptère, char
const BORD = {
  avion: [
    { nom: "Canon de 30 mm", chargeur: 125, cadence: 0.05, recharge: 4, disp: 0.004, degats: 40, portee: 1400, recul: 0, auto: true, cone: 0.05, son: [700, 0.12, 0.6] },
    { nom: "Roquettes", chargeur: 38, cadence: 0.14, recharge: 7, disp: 0.012, recul: 0, auto: true, fusee: { vit: 420, R: 8 }, son: [600, 0.4, 0.5] },
    { nom: "Missiles guidés", chargeur: 6, cadence: 1, recharge: 8, recul: 0, fusee: { vit: 380, R: 14, F: 2.4, virage: 1.6, guide: 3000, cone: 0.35 }, son: [450, 0.9, 0.7] },
  ],
  helico: [
    { nom: "Canon de nez", chargeur: 150, cadence: 0.08, recharge: 4, disp: 0.008, degats: 26, portee: 700, recul: 0, auto: true, cone: 0.35, son: [800, 0.12, 0.6] },
    { nom: "Roquettes", chargeur: 24, cadence: 0.18, recharge: 7, disp: 0.014, recul: 0, auto: true, cone: 0.12, fusee: { vit: 150, R: 8 }, son: [600, 0.4, 0.5] },
    { nom: "Missiles guidés", chargeur: 8, cadence: 1, recharge: 8, recul: 0, fusee: { vit: 170, R: 12, F: 2.4, virage: 2, guide: 1500, cone: 0.6 }, son: [450, 0.9, 0.7] },
  ],
  char: [{ nom: "Canon du char", chargeur: 1, cadence: 0.5, recharge: 2.2, recul: 0, fusee: { vit: 160, R: 9, F: 2 }, son: [380, 0.8, 1] }],
};
for (const a of [...ARMES, ...Object.values(BORD).flat()]) a.reste = a.chargeur;
const TOUCHES = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0", "Minus"];
const PISTOLET = ARMES[2], FUSIL = ARMES[5];
const HAUTEURS = { camion: 3, vsav: 2.65, van: 2.05, fourgonnette: 1.95, tracteur: 2.6, velo: 1.7, montgolfiere: 18, gabare: 2.5, fourgon: 2.4, blinde: 2.5, char: 2.4, helicombat: 4 };
const PV = { velo: 25, camion: 170, tracteur: 150, vsav: 140, police: 110, gendarmerie: 110, fourgon: 170, blinde: 420, char: 800, helicombat: 260 };
const hasard = (l) => l[Math.floor(Math.random() * l.length)];
const _d = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, -1), _v = new THREE.Vector3();
const BRULE = new THREE.MeshLambertMaterial({ color: 0x17140f });

export class Armes {
  constructor(vie, camera) {
    Object.assign(this, { vie, camera, scene: vie.scene, i: 0, attente: 0, rech: 0, sante: 100, gilet: 0, repos: 0, dernierTir: -1e9, vu: 0, tenu: false });
    this.j = 0; this.jets = []; this.feux = []; this.zoom = false;
    this.fusees = []; this.boules = []; this.epaves = [];
    this.fumee = new Poussiere(this.scene, 1100);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.main = new THREE.Group(); this.scene.add(this.main);
    this.vues = ARMES.map((a) => { if (!a.forme) return null; const m = new THREE.Mesh(a.forme(new Forme()).geometrie(), mat); m.position.set(...a.pos); m.visible = false; this.main.add(m); return m; });
    const jaune = new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.8 }), fil = new THREE.BoxGeometry(0.025, 0.025, 1);
    this.traits = Array.from({ length: 16 }, () => { const m = new THREE.Mesh(fil, jaune); m.visible = false; m.frustumCulled = false; this.scene.add(m); return { m, t: 0 }; });
    this.eclair = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), new THREE.MeshBasicMaterial({ color: 0xffd060 })); this.eclair.visible = false; this.scene.add(this.eclair);
    this.geoFusee = new Forme().tube(0.05, 0.05, 0.5, K, { rx: Math.PI / 2 }, 8).geometrie(); this.matFusee = mat;
    this.geoBoule = new THREE.IcosahedronGeometry(1, 2);
    const el = (id) => document.getElementById(id);
    this.ui = { arme: el("arme"), viseur: el("viseur"), degats: el("degats"), vie: el("vie-j"), engin: el("vie-e"), ligneEngin: el("ligne-engin"), gilet: el("vie-g"), ligneGilet: el("ligne-gilet"), trousses: el("trousses") };
    this.vieil = {};
    const libre = () => !el("carte").classList.contains("vu");
    addEventListener("keydown", (e) => { const n = TOUCHES.indexOf(e.code); if (n >= 0 && !e.repeat && libre()) this.choisir(n); });
    addEventListener("mousedown", (e) => { if (e.button === 2 && document.pointerLockElement === document.body) this.zoom = true;
      if (e.button === 0 && document.pointerLockElement === document.body) { this.tenu = true; this.tirer(); } });
    addEventListener("mouseup", (e) => { if (e.button === 2) this.zoom = false; else this.tenu = false; });
    addEventListener("contextmenu", (e) => { if (document.pointerLockElement === document.body) e.preventDefault(); });
    addEventListener("blur", () => { this.tenu = false; });
    addEventListener("wheel", (e) => { if (this.J.mode === "pied" && libre() && document.pointerLockElement === document.body) this.choisir((this.i + (e.deltaY > 0 ? 1 : ARMES.length - 1)) % ARMES.length); }, { passive: true });
  }
  get J() { return this.vie.joueur; }
  // armement de bord du véhicule conduit, s'il en a un
  get bord() { const J = this.J; return J.attente ? null : J.mode === "avion" ? (J.avion.crash ? null : BORD.avion) : J.mode === "helico" ? (J.helico.crash ? null : BORD.helico) : J.mode === "vehicule" && J.vehicule.type === "char" ? BORD.char : null; }
  // arme utilisable ici : à pied, par la fenêtre d'un véhicule (armes légères), ou celle de l'appareil
  get arme() {
    if (this.bord) return this.bord[this.j % this.bord.length];
    const a = ARMES[this.i], m = this.J.mode;
    return !this.J.attente && (m === "pied" || (!a.pied && !a.melee && (m === "voiture" || m === "vehicule"))) ? a : null;
  }
  get arme_() { const a = this.arme; return !!a && !a.poing && !["avion", "helico"].includes(this.J.mode); }       // arme visible
  get menace() { return this.arme_ || performance.now() - this.dernierTir < 6000 || this.vie.incidents.niveau >= 6; }

  choisir(i) {
    const B = this.bord;
    if (B) { if (i >= B.length) return; if (i === this.j) return this.recharger(B[i]); this.j = i; this.rech = 0; this.attente = 0.2; return; }
    if (i === this.i) return this.recharger(ARMES[i]);
    this.i = i; this.rech = 0; this.attente = 0.25;
    if ((ARMES[i].pied || (ARMES[i].melee && i)) && this.J.mode !== "pied") this.vie.infos.toast(`${ARMES[i].nom} : à pied seulement`);
  }
  recharger(a) { if (a.chargeur && a.reste < a.chargeur && this.rech <= 0) this.rech = a.recharge; }

  // ---------------------------------------------------------------- balistique : premier obstacle sur la ligne (repère du jeu, z = altitude)
  ligne(o, d, portee, sauf = null, moi = false) {
    const vie = this.vie; let t = portee, quoi = null, cible = null;
    for (const g of vie.gens) {
      if (g === sauf || g.parti) continue;
      const bas = g.z + g.saut, h = g.sol ? 0.45 : 1.8 * g.taille, r = g.sol ? 0.6 : 0.33;
      const ax = g.x - o[0], ay = g.y - o[1], n2 = d[0] * d[0] + d[1] * d[1];
      if (n2 < 1e-6) continue;
      const k = (ax * d[0] + ay * d[1]) / n2;
      if (k < 0 || k > t || Math.hypot(ax - d[0] * k, ay - d[1] * k) > r) continue;
      const z = o[2] + d[2] * k; if (z > bas && z < bas + h) { t = k; quoi = "pnj"; cible = g; }
    }
    for (const v of vie.vehicules) {
      if (v === this.J.vehicule || v === sauf || Math.hypot(v.x - o[0], v.y - o[1]) > t + 12) continue;
      const s = Math.sin(v.cap), c = Math.cos(v.cap), ax = o[0] - v.x, ay = o[1] - v.y;
      const p = [ax * c - ay * s, ax * s + ay * c, o[2] - v.z], q = [d[0] * c - d[1] * s, d[0] * s + d[1] * c, d[2]];
      const mi = [-v.f.l, -v.f.L, 0], ma = [v.f.l, v.f.L, HAUTEURS[v.type] || 1.5]; let a = 0, b = t;
      for (let k = 0; k < 3 && a <= b; k++) {
        if (Math.abs(q[k]) < 1e-9) { if (p[k] < mi[k] || p[k] > ma[k]) a = Infinity; continue; }
        const u = (mi[k] - p[k]) / q[k], w = (ma[k] - p[k]) / q[k]; a = Math.max(a, Math.min(u, w)); b = Math.min(b, Math.max(u, w));
      }
      if (a <= b) { t = a; quoi = "vehicule"; cible = v; }
    }
    const M = vie.monde;
    for (let k = Math.min(0.4, t * 0.5), saut = 0; k < t; k += 0.5 + saut) {
      const x = o[0] + d[0] * k, y = o[1] + d[1] * k, z = o[2] + d[2] * k, s = M.marche(x, y);
      if (Number.isNaN(s)) { t = k; quoi = null; cible = null; break; }
      saut = Math.max(0, (z - s - 27) * 0.7);           // loin au-dessus du relief : on avance plus vite
      if (z < s || (z < s + 25 && M.dedansBatiment(x, y, z)) || (z < s + 3 && M.arbresPres(x, y).some(([ax, ay, r]) => Math.hypot(ax - x, ay - y) < r))) { t = k; quoi = "decor"; cible = null; break; }
    }
    return { t, quoi, cible, p: [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t] };
  }

  // cible la plus proche de l'axe de tir, dans un cône
  viser(o, d, cone, portee) {
    let m = cone, c = null;
    for (const v of [...this.vie.gens.filter((g) => g.service && !g.sol), ...this.vie.vehicules.filter((v) => v !== this.J.vehicule && !v.epave)]) {
      const x = v.x - o[0], y = v.y - o[1], z = v.z + 1 - o[2], L = Math.hypot(x, y, z); if (L < 3 || L > portee) continue;
      let e = Math.acos(Math.min(1, (x * d[0] + y * d[1] + z * d[2]) / L)); if (v.f && v.f.service) e *= 0.6;
      if (e < m) { m = e; c = { v, d: [x / L, y / L, z / L] }; }
    }
    return c;
  }
  visee(a) {
    const J = this.J, c = this.camera.position; let o = [c.x, -c.z, c.y], d;
    if (J.mode === "avion" || J.mode === "helico") {
      const E = J.engin(), v = E.axes().av; d = [v.x, -v.z, v.y]; o = [E.x + d[0] * 7, E.y + d[1] * 7, E.z + d[2] * 7 - 0.6];
      const q = a.cone && this.viser(o, d, a.cone, a.portee || 900); if (q) d = q.d;
    } else {
      this.camera.getWorldDirection(_d); d = [_d.x, -_d.z, _d.y];
      if (J.mode !== "pied") {           // par la fenêtre ou de la tourelle : tir à plat, attiré par la cible la plus proche de l'axe
        o = [J.x, J.y, J.z + (this.bord ? 2.1 : 1.3)];
        const n = Math.hypot(d[0], d[1]) || 1; d = [d[0] / n, d[1] / n, 0];
        const q = this.viser(o, d, 0.24, 140); if (q) d = q.d;
        if (J.vehicule && J.vehicule.tourelle) { J.vehicule.tourelle.rotation.y = J.vehicule.cap - Math.atan2(d[0], d[1]); o = [o[0] + d[0] * 4.6, o[1] + d[1] * 4.6, o[2]]; }
      }
    }
    return [o, this.disperser(d, a.disp)];
  }
  disperser(d, e = 0) { d = d.map((q) => q + (Math.random() - 0.5) * 2 * e); const L = Math.hypot(...d); return d.map((q) => q / L); }

  tirer() {
    const a = this.arme, J = this.J;
    if (!a || this.attente > 0 || this.rech > 0) return false;
    if (a.chargeur) { if (a.reste <= 0) { this.rech = a.recharge; return false; } if (--a.reste === 0) this.rech = a.recharge; }
    this.attente = a.cadence; this.secousse = 1;
    const [o, d] = this.visee(a);
    if (a.melee) {
      const r = this.ligne(o, d, a.melee);
      if (r.quoi) this.bruit([a.poing ? 300 : 500, 0.12, 0.5], 0);
      if (r.quoi === "pnj") this.toucher(r.cible, a.degats, d, true, a.poing ? 0.4 : 0.8);
      else if (r.quoi === "vehicule") this.abimer(r.cible, a.poing ? 1 : 6, true);
      return true;
    }
    // bouche du canon, pour le dessin seulement
    const b = J.mode === "pied" ? _v.set(a.pos[0], a.pos[1] + 0.02, a.pos[2] + (a.bouche || 0)).applyQuaternion(this.camera.quaternion).add(this.camera.position) : _v.set(o[0] + d[0] * 1.2, o[2], -(o[1] + d[1] * 1.2));
    const de = [b.x, -b.z, b.y];
    if (a.jet) { this.jeter(de, d, a); return true; }
    this.dernierTir = performance.now();
    this.eclair.position.copy(b); this.eclair.visible = true; this.tEclair = 0.05;
    this.bruit(a.son, 0); J.tangage = Math.min(1.45, J.tangage + a.recul);
    if (a.fusee) {
      const g = a.fusee.guide && this.viser(o, d, a.fusee.cone, a.fusee.guide);
      this.lancer(de, d, { ...a.fusee, cible: g && g.v, moi: true });
      if (a.fusee.guide) this.vie.infos.toast(g ? `Missile verrouillé : ${g.v.f ? g.v.f.nom : g.v.metier}` : "Missile tiré sans cible");
    } else for (let n = a.plombs || 1; n--;) {
      const e = a.plombs ? this.disperser(d, a.disp) : d, r = this.ligne(o, e, a.portee);
      this.tracer(de, r.p);
      if (r.quoi === "pnj") this.toucher(r.cible, a.degats, e, true);
      else if (r.quoi === "vehicule") { this.abimer(r.cible, a.degats, true); this.impact(r.p, [1, 0.85, 0.4]); }
      else if (r.quoi === "decor") this.impact(r.p, [0.7, 0.66, 0.58]);
    }
    this.alerter(J.x, J.y, J.mode === "avion" ? 250 : 70);
    return true;
  }
  jeter(p, d, a) {
    const m = new THREE.Mesh(this.vues[ARMES.indexOf(a)].geometry, this.matFusee); this.scene.add(m);
    this.jets.push({ m, p: [...p], v: [d[0] * 17, d[1] * 17, d[2] * 17 + 3.5], t: 0, feu: a.feu });
  }
  tracer(a, b) {
    const s = this.traits.find((q) => q.t <= 0) || this.traits[0], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (L < 0.5) return;
    s.t = 0.06; s.m.visible = true; s.m.position.set((a[0] + b[0]) / 2, (a[2] + b[2]) / 2, -(a[1] + b[1]) / 2); s.m.scale.z = L;
    s.m.quaternion.setFromUnitVectors(_z, new THREE.Vector3((b[0] - a[0]) / L, (b[2] - a[2]) / L, -(b[1] - a[1]) / L));
  }
  impact(p, c) { for (let k = 0; k < 4; k++) this.fumee.emettre(p[0], p[2], -p[1], (Math.random() - 0.5) * 1.5, Math.random() * 1.5, (Math.random() - 0.5) * 1.5, c); }

  // coups de feu entendus : passants en fuite, conducteurs qui accélèrent, appel aux forces de l'ordre
  alerter(x, y, rayon = 70) {
    let temoin = false;
    for (const g of this.vie.gens) if (!g.sol && !g.ordre && Math.hypot(g.x - x, g.y - y) < rayon) {
      temoin = true;
      if (!g.panique && performance.now() > (this.cri || 0)) { this.cri = performance.now() + 5000; this.vie.dire(g, hasard(["Ça tire ! Couchez-vous !", "Au secours ! Il est armé !", "Tous aux abris !"])); }
      g.panique = { t: 9, x, y }; g.parcours = null; g.avec = null; g.garde = true;
    }
    for (const v of this.vie.vehicules) if (v !== this.J.vehicule && v.occupe && v.route && !v.mission && !v.affole && Math.hypot(v.x - x, v.y - y) < rayon) { v.affole = temoin = true; v.vCroisiere = Math.min(v.f.v * 0.9, v.vCroisiere * 1.8); }
    const I = this.vie.incidents;
    if ((temoin || I.niveau) && I.niveau < 2) I.crime("coups de feu", 2);
  }
  fuir(g, dt, z) {
    const p = g.panique, a = Math.atan2(g.x - p.x, g.y - p.y) + Math.sin(g.t * 0.7) * 0.4;
    g.u = 0; this.vie.aller(g, g.x + Math.sin(a) * 20, g.y + Math.cos(a) * 20, 4.8, dt);
    g.phase += g.u * dt * 3.2; g.z += (z - g.z) * Math.min(1, dt * 12); g.saut = 0;
    if ((p.t -= dt) <= 0) { g.panique = null; g.garde = false; g.pause = 0; }
    return true;
  }

  // ---------------------------------------------------------------- dégâts
  toucher(g, degats, d, moi, poids = 1) {
    if (g.sol) return;
    g.pv = (g.pv ?? (g.militaire ? 60 : g.service ? 40 : 14)) - degats;
    const I = this.vie.incidents, arme = g.service && g.vise !== undefined;
    if (moi && (g.pv <= 0 || !I.niveau)) I.violer(arme ? poids * 1.5 : poids, arme ? "tirs sur les forces de l'ordre" : poids < 0.5 ? "bagarre" : "agression", poids < 0.5 ? 1 : 3);
    if (g.pv > 0) { g.x += d[0] * 0.15; g.y += d[1] * 0.15; if (!g.ordre && !g.panique) { g.panique = { t: 7, x: this.J.x, y: this.J.y }; g.parcours = null; g.avec = null; } return; }
    g.sol = { vx: d[0] * 2, vy: d[1] * 2, vz: 1, h: 0, t: 0 }; g.couche = 0.05; g.parcours = null; g.panique = null; g.garde = true; g.vise = false;
    if (arme) this.vie.soins.laisser(g);
    if (!g.compte) { g.compte = true; g.grave = poids >= 0.5; I.accident(g.x, g.y, g); }
  }
  abimer(v, degats, moi) {
    if (v.epave) return;
    v.pv = (v.pv ?? PV[v.type] ?? 100) - degats;
    if (moi && v.f.service && this.vie.incidents.niveau < 3) this.vie.incidents.violer(0, "attaque d'un véhicule de service");
    if (v.pv <= 0) this.sauter(v, moi);
  }
  sauter(v, moi) {
    if (v.epave) return;
    const vie = this.vie, J = this.J, occupe = v.occupe, [x, y] = v.sortie();
    v.epave = true;
    if (v === J.vehicule) { J.changerMode("pied"); this.blesser(45, true); }
    else if (occupe && v.milieu === "terre") {              // le conducteur est éjecté, sonné
      const g = vie.creerPnj(x, y, v.f.service ? "service" : "promeneur", { garde: true, cap: v.cap, service: !!v.f.service });
      if (g) { if (v.f.service) { g.metier = v.type === "vsav" ? "sapeur-pompier" : v.type === "police" ? "policier" : "gendarme"; Object.assign(g.tenue, { haut: 0x1a2036, bas: 0x1a2036, coiffe: "casquette", couvre: 0x14182a, jupe: false }); } this.toucher(g, 999, [Math.random() - 0.5, Math.random() - 0.5, 0], false); }
    }
    Object.assign(v, { occupe: false, route: null, commande: null, urgence: false, mission: false, cible: null, u: 0 });
    if (v.milieu === "terre") {
      v.objet.traverse((o) => { if (o.isMesh) o.material = BRULE; });
      v.objet.updateMatrixWorld(); this.epaves.push({ v, t: 25 });
    } else v.perdu = true;
    this.explosion([v.x, v.y, v.z + 0.6], moi, v);
    if (moi) vie.incidents.violer(v.f.service ? 2 : 1, "véhicule détruit");
  }
  explosion(p, moi, source = null, R = 7.5, F = 1) {
    const vie = this.vie, J = this.J, [x, y, z] = p;
    const m = new THREE.Mesh(this.geoBoule, new THREE.MeshBasicMaterial({ color: 0xffa030, transparent: true, depthWrite: false })); m.position.set(x, z, -y); this.scene.add(m); this.boules.push({ m, t: 0, R });
    for (let k = 0; k < 30 + R * 3; k++) { const a = Math.random() * 6.283, u = 2 + Math.random() * 7; this.fumee.emettre(x, z + Math.random(), -y, Math.cos(a) * u, 1 + Math.random() * 6, Math.sin(a) * u, k % 3 ? [0.95, 0.4 + Math.random() * 0.3, 0.1] : [0.16, 0.15, 0.14]); }
    this.bruit([420, 1.1, 1], Math.hypot(x - J.x, y - J.y));
    const force = (q) => { const d = Math.hypot(q.x - x, q.y - y, (q.z - z) * 0.7); return d < R ? 1 - d / R : 0; };
    for (const g of [...vie.gens]) { const f = force(g); if (f > 0.05) { const a = Math.atan2(g.x - x, g.y - y); this.toucher(g, 20 + f * 100 * F, [Math.sin(a) * f * 3, Math.cos(a) * f * 3, 0], moi); } }
    for (const v of [...vie.vehicules]) {
      const f = v === source ? 0 : force(v); if (!f) continue;
      if (v === J.vehicule) { this.abimer(v, f * 130 * F, false); continue; }
      if (v.milieu === "terre") { const a = Math.atan2(v.x - x, v.y - y), k = Math.min(11, (f * 9000) / (v.f.masse || 1000)); v.glisse = { x: Math.sin(a) * k, y: Math.cos(a) * k, w: (Math.random() - 0.5) * k * 0.4 }; }
      this.abimer(v, 25 + f * 170 * F, moi);
    }
    // panneaux, barrières, bornes et arbres proches
    const vus = new Set(), pres = [];
    for (const a of vie.monde.arbresPres(x, y)) if (a.el) pres.push([a.el, Math.hypot(a[0] - x, a[1] - y)]);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const b of this.vie.dalles.batimentsPres(x + i * 4, y + j * 4)) if (b.el) pres.push([b.el, Math.min(...b.r.map((q) => Math.hypot(q[0] - x, q[1] - y)))]);
    for (const [el, d] of pres) if (!vus.has(el) && !el.casse && d < 5 && el.seuil < 400000) { vus.add(el); vie.casse.detacher(el, Math.atan2(el.x - x, el.y - y), 9); }
    if (vie.etal) { const e = vie.etal.objet.position; if (Math.hypot(e.x - x, -e.z - y) < 5) vie.renverserEtal(Math.atan2(e.x - x, -e.z - y), 8); }
    const f = J.mode === "vol" || J.attente ? 0 : force(J); if (f) { if (J.mode === "pied") this.blesser(f * 110); else if (J.mode !== "vehicule") this.abimerEngin(f * 130 * F); }
    if (moi) this.alerter(x, y, 90);
  }
  // o : { vit, R rayon, F force, virage (rad/s), cible, moi, source }
  lancer(p, d, o) {
    const m = new THREE.Mesh(this.geoFusee, this.matFusee); this.scene.add(m); if (o.guide || o.virage) m.scale.setScalar(2.4);
    this.fusees.push({ m, p: [...p], d: [...d], t: 0, ...o });
  }
  majFusee(f, dt) {
    f.t += dt;
    const J = this.J, C = f.cible;
    if (f.virage && C && !C.epave && !C.perdu && !C.sol) {         // autoguidage, avec une manœuvrabilité limitée
      const w = [C.x - f.p[0], C.y - f.p[1], C.z + (C === J && J.mode !== "pied" ? 0 : 0.8) - f.p[2]], L = Math.hypot(...w) || 1, a = Math.acos(Math.max(-1, Math.min(1, (w[0] * f.d[0] + w[1] * f.d[1] + w[2] * f.d[2]) / L)));
      const k = a > 1e-3 ? Math.min(1, (f.virage * dt) / a) : 1; f.d = f.d.map((q, i) => q * (1 - k) + (w[i] / L) * k); const n = Math.hypot(...f.d); f.d = f.d.map((q) => q / n);
    }
    const pas = f.vit * dt, r = this.ligne(f.p, f.d, pas, f.source || null);
    let fin = r.quoi;
    if (!f.moi && J.mode !== "vol") {             // tir ennemi : passe-t-il au ras du joueur ?
      const w = [J.x - f.p[0], J.y - f.p[1], J.z + 0.9 - f.p[2]], k = Math.max(0, Math.min(r.t, w[0] * f.d[0] + w[1] * f.d[1] + w[2] * f.d[2]));
      if (Math.hypot(w[0] - f.d[0] * k, w[1] - f.d[1] * k, w[2] - f.d[2] * k) < (J.mode === "pied" ? 1 : 4)) { fin = "joueur"; r.p = f.p.map((q, i) => q + f.d[i] * k); }
    }
    f.p = r.p; f.m.position.set(f.p[0], f.p[2], -f.p[1]); f.m.quaternion.setFromUnitVectors(_z, _v.set(f.d[0], f.d[2], -f.d[1]));
    for (let k = 0; k < (f.vit > 100 ? 2 : 1); k++) this.fumee.emettre(f.p[0] - f.d[0] * pas * k * 0.5, f.p[2] - f.d[2] * pas * k * 0.5, -(f.p[1] - f.d[1] * pas * k * 0.5), 0, 0.2, 0, [0.78, 0.77, 0.75]);
    if (!fin && f.t < 9 && !Number.isNaN(this.vie.monde.marche(f.p[0], f.p[1]))) return true;
    this.scene.remove(f.m); this.explosion(f.p, !!f.moi, null, f.R, f.F);
    return false;
  }
  majJet(j, dt) {
    j.t += dt; const M = this.vie.monde, p = j.p, v = j.v;
    v[2] -= 9.81 * dt; const nx = p[0] + v[0] * dt, ny = p[1] + v[1] * dt, nz = p[2] + v[2] * dt, s = M.marche(nx, ny);
    let choc = false;
    if (Number.isNaN(s)) { this.scene.remove(j.m); return false; }
    if (nz < s + 25 && M.dedansBatiment(nx, ny, nz)) { v[0] *= -0.3; v[1] *= -0.3; choc = true; } else { p[0] = nx; p[1] = ny; p[2] = nz; }
    if (p[2] < s + 0.06) { p[2] = s + 0.06; v[2] = Math.abs(v[2]) > 1 ? -v[2] * 0.35 : 0; v[0] *= 0.6; v[1] *= 0.6; choc = true; }
    if (j.feu && this.vie.vehicules.some((q) => q.repousser(p[0], p[1], 0.1) && p[2] < q.z + 2)) choc = true;
    j.m.position.set(p[0], p[2], -p[1]); j.m.rotation.x += dt * 9;
    if (j.feu) this.fumee.emettre(p[0], p[2] + 0.1, -p[1], 0, 0.5, 0, [1, 0.6, 0.15]);
    if (!(j.feu ? choc : j.t > 2.4)) return true;
    this.scene.remove(j.m);
    if (j.feu) { this.feux.push({ p: [...p], t: 12, a: 0 }); this.bruit([900, 0.5, 0.6], Math.hypot(p[0] - this.J.x, p[1] - this.J.y)); this.dernierTir = performance.now(); this.alerter(p[0], p[1], 50); }
    else { this.dernierTir = performance.now(); this.explosion(p, true, null, 8, 1); }
    return false;
  }
  majFeu(f, dt) {
    const [x, y, z] = f.p, J = this.J, R = 3.2;
    for (let k = 0; k < 2; k++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * R; this.fumee.emettre(x + Math.cos(a) * r, z + 0.2, -(y + Math.sin(a) * r), 0, 1.6 + Math.random(), 0, Math.random() < 0.8 ? [1, 0.4 + Math.random() * 0.3, 0.1] : [0.15, 0.14, 0.13]); }
    if ((f.a -= dt) < 0) {
      f.a = 0.5;
      for (const g of [...this.vie.gens]) if (Math.hypot(g.x - x, g.y - y) < R) this.toucher(g, 9, [0, 0, 0], true);
      for (const v of [...this.vie.vehicules]) if (Math.hypot(v.x - x, v.y - y) < R + v.f.l && Math.abs(v.z - z) < 3) this.abimer(v, 12, true);
      if (J.mode === "pied" && Math.hypot(J.x - x, J.y - y) < R) this.blesser(7);
    }
    return (f.t -= dt) > 0;
  }

  // le véhicule du joueur encaisse ; détruit, il explose
  abimerEngin(n) {
    const J = this.J; if (J.attente || n <= 0) return;
    if (J.mode === "vehicule") return this.abimer(J.vehicule, n, false);
    const V = J.mode === "voiture" ? J.voiture : J.engin(); if (!V || V.crash) return;
    V.pv = (V.pv ?? 150) - n; if (V.pv > 0) return;
    const p = [V.x, V.y, V.z + 0.6], air = J.mode !== "voiture"; V.pv = undefined;
    J.changerMode("pied"); V.objet.visible = false; if (V.objetBateau) V.objetBateau.visible = false;
    this.explosion(p, false); this.blesser(air ? 999 : 45, true);
  }
  get etatEngin() {
    const J = this.J, V = J.mode === "vehicule" ? J.vehicule : J.mode === "voiture" ? J.voiture : J.engin();
    return V ? Math.max(0, (V.pv ?? 1e9) / (J.mode === "vehicule" ? PV[V.type] ?? 100 : 150)) : null;
  }
  // direct : chute, choc… que le gilet n'arrête pas
  blesser(n, direct = false) {
    if (this.J.attente || n <= 0) return;
    if (!direct && this.gilet > 0) { const a = Math.min(this.gilet, n * 0.75); this.gilet -= a; n -= a; }
    this.sante -= n; this.repos = 6; this.ui.degats.style.opacity = Math.min(1, 0.35 + n / 60);
    if (this.sante > 0) return;
    const J = this.J, h = this.vie.incidents.proche("hopitaux", J.x, J.y), S = this.vie.incidents.niveau ? this.vie.incidents.service().corps : null;
    this.sante = 100; this.gilet = 0; this.i = 0; this.tenu = false; this.dernierTir = -1e9;
    if (J.mode !== "pied") J.changerMode("pied");
    this.vie.incidents.lever();
    this.vie.infos.toast(`Vous êtes à terre${S ? `, neutralisé par ${S}` : ""}. ${h ? `Soigné : ${h[0]}` : "Les secours vous remettent sur pied."}`);
    if (h) J.allerA(h[1], h[2]);
  }

  // ---------------------------------------------------------------- tir d'un agent (appelé par incidents.js, toutes les images)
  voit(g) {
    const J = this.J, o = [g.x, g.y, g.z + 1.5], d = [J.x - o[0], J.y - o[1], J.z + 1.2 - o[2]], L = Math.hypot(...d), u = d.map((q) => q / L), M = this.vie.monde;
    for (let k = 0.8; k < L - 0.8; k += 0.8) { const x = o[0] + u[0] * k, y = o[1] + u[1] * k, z = o[2] + u[2] * k; if (z < M.marche(x, y) || M.dedansBatiment(x, y, z)) return false; }
    return true;
  }
  tirAgent(g, dt, haut = 1.4) {
    if ((g.recharge = (g.recharge ?? 1) - dt) > 0) return;
    g.recharge = g.militaire ? 0.25 + Math.random() * 0.45 : 0.7 + Math.random() * 0.7;
    const J = this.J, L = Math.hypot(J.x - g.x, J.y - g.y, J.z - g.z), touche = performance.now() > (this.repit || 0) && Math.random() < Math.max(0.08, 0.6 - L * 0.014 - Math.abs(J.vitesse || 0) * 0.02 - (J.touches.has("ShiftLeft") ? 0.15 : 0));
    const e = touche ? 0 : 0.7 + Math.random(), s = Math.random() < 0.5 ? -1 : 1, but = [J.x + (e * s * (J.y - g.y)) / L, J.y - (e * s * (J.x - g.x)) / L, J.z + 1.1];
    this.tracer([g.x + Math.sin(g.cap) * 0.6, g.y + Math.cos(g.cap) * 0.6, g.z + haut], but);
    this.bruit((g.militaire ? FUSIL : PISTOLET).son, L);
    if (!touche) return;
    this.repit = performance.now() + 220;            // même face à dix tireurs, on garde le temps de réagir
    if (J.mode !== "pied") this.abimerEngin(7);
    if (J.mode === "avion" || J.mode === "helico") return;
    this.blesser(J.mode === "pied" ? 9 : 4);
  }

  bruit([f, duree, vol], d) {
    try {
      if (!this.A) {
        this.A = new (window.AudioContext || window.webkitAudioContext)();
        const n = this.A.sampleRate * 1.2, b = this.A.createBuffer(1, n, this.A.sampleRate), c = b.getChannelData(0); for (let k = 0; k < n; k++) c[k] = Math.random() * 2 - 1; this.souffle = b;
      }
      const A = this.A, s = A.createBufferSource(), F = A.createBiquadFilter(), g = A.createGain(), T = A.currentTime, v = vol * 0.35 / (1 + d / 25);
      s.buffer = this.souffle; F.type = "lowpass"; F.frequency.setValueAtTime(f * 2, T); F.frequency.exponentialRampToValueAtTime(f * 0.25, T + duree);
      g.gain.setValueAtTime(v, T); g.gain.exponentialRampToValueAtTime(0.0005, T + duree); s.connect(F).connect(g).connect(A.destination); s.start(T, Math.random() * 0.05, duree);
    } catch { /* pas de son disponible */ }
  }

  // ---------------------------------------------------------------- à chaque image
  maj(dt) {
    const J = this.J, a = this.arme, I = this.vie.incidents;
    this.attente -= dt;
    if (this.rech > 0 && (this.rech -= dt) <= 0 && a) a.reste = a.chargeur;
    const B = this.bord; if (B !== this.dernierBord) { this.dernierBord = B; this.j = 0; this.rech = 0; this.tenu = false; }
    if (this.tenu && a && a.auto) this.tirer();
    if ((this.repos -= dt) < 0 && this.sante < 50) this.sante = Math.min(50, this.sante + dt * 5);        // au-delà : pharmacie ou trousse
    if (this.ui.degats.style.opacity > 0) this.ui.degats.style.opacity = Math.max(0, this.ui.degats.style.opacity - dt * 1.2);
    // arme en main devant témoin
    if (this.arme_ && J.mode === "pied" && !I.niveau) {
      const t = this.vie.gens.find((g) => !g.sol && !g.ordre && Math.hypot(g.x - J.x, g.y - J.y) < 18);
      this.vu = t ? this.vu + dt : Math.max(0, this.vu - dt);
      if (this.vu > 4) { this.vu = 0; this.vie.dire(t, "Il a une arme ! Appelez la gendarmerie !".replace("la gendarmerie", I.service().corps)); I.crime("individu armé", 1); }
    }
    // lunette (clic droit)
    const but = this.zoom && a && !B ? a.lunette || 48 : 70, fov = this.camera.fov + (but - this.camera.fov) * Math.min(1, dt * 14);
    if (Math.abs(fov - this.camera.fov) > 0.02) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); J.finesse = fov / 70; }
    this.main.visible = !(a && a.lunette && fov < 35);
    // vue à la première personne
    this.secousse = Math.max(0, (this.secousse || 0) - dt * 7);
    this.main.position.copy(this.camera.position); this.main.quaternion.copy(this.camera.quaternion);
    this.vues.forEach((m, k) => { if (!m) return; m.visible = k === this.i && J.mode === "pied" && !!a; if (m.visible) { const p = ARMES[k].pos; const c = ARMES[k].melee ? -0.25 : 0.05; m.position.set(p[0], p[1] - (this.rech > 0 ? 0.14 : 0), p[2] + this.secousse * c); m.rotation.x = this.secousse * (ARMES[k].melee ? -1.2 : 0.12) - (this.rech > 0 ? 0.5 : 0); } });
    if ((this.tEclair -= dt) <= 0) this.eclair.visible = false;
    for (const s of this.traits) if (s.t > 0 && (s.t -= dt) <= 0) s.m.visible = false;
    // roquettes
    this.fusees = this.fusees.filter((f) => this.majFusee(f, dt));
    this.jets = this.jets.filter((j) => this.majJet(j, dt));
    this.feux = this.feux.filter((f) => this.majFeu(f, dt));
    this.boules = this.boules.filter((b) => { b.t += dt; const k = b.t / 0.45; if (k >= 1) { this.scene.remove(b.m); b.m.material.dispose(); return false; } b.m.scale.setScalar(0.8 + b.R * 0.68 * Math.sqrt(k)); b.m.material.opacity = 0.85 * (1 - k); return true; });
    // fumée des véhicules abîmés, feu des épaves
    this.epaves = this.epaves.filter((e) => { if ((e.t -= dt) < 0 || !this.vie.vehicules.includes(e.v)) return false; if (Math.random() < dt * 14) this.fumee.emettre(e.v.x, e.v.z + 1, -e.v.y, 0.3, 1.8, 0.2, Math.random() < 0.4 ? [0.95, 0.45, 0.1] : [0.12, 0.12, 0.12]); return true; });
    for (const v of this.vie.vehicules) if (v.pv < 45 && !v.epave && Math.random() < dt * 7) this.fumee.emettre(v.x + Math.sin(v.cap) * v.f.L * 0.7, v.z + 1, -(v.y + Math.cos(v.cap) * v.f.L * 0.7), 0.2, 1.4, 0.1, [0.4, 0.4, 0.4]);
    this.fumee.maj(dt);
    // affichage : arme, barres de vie du joueur et de l'engin, viseur dans l'axe de l'appareil
    const U = this.ui, V = this.vieil, poser = (k, v, f) => { if (V[k] !== v) { V[k] = v; f(v); } };
    poser("arme", a ? `${a.nom}${a.chargeur ? ` ${this.rech > 0 ? "recharge…" : `${a.reste}/${a.chargeur}`}` : ""}` : "", (t) => { U.arme.textContent = t; });
    poser("vie", Math.ceil(this.sante), (n) => { U.vie.style.width = `${n}%`; U.vie.style.background = n > 55 ? "#5fbf6a" : n > 25 ? "#e0a030" : "#d8402c"; });
    poser("gilet", Math.ceil(this.gilet), (n) => { U.ligneGilet.style.display = n > 0 ? "" : "none"; U.gilet.style.width = `${n}%`; });
    poser("trousses", this.vie.soins.trousses, (n) => { U.trousses.textContent = `Trousses de soins : ${n} (G)`; });
    const e = this.etatEngin; poser("engin", e === null ? -1 : Math.min(100, Math.ceil(e * 100)), (n) => { U.ligneEngin.style.display = n < 0 ? "none" : ""; U.engin.style.width = `${Math.max(0, n)}%`; });
    poser("viseur", a && !a.poing ? (a.lunette && fov < 35 ? "lunette" : "arme") : "", (c) => { U.viseur.className = c; });
    let px = 50, py = 50;
    if (J.mode === "avion" || J.mode === "helico") { const E = J.engin(); _v.copy(E.p).addScaledVector(E.axes().av, 500).project(this.camera); if (_v.z < 1) { px = 50 + _v.x * 50; py = 50 - _v.y * 50; } }
    U.viseur.style.left = `${px}%`; U.viseur.style.top = `${py}%`;
  }
}
