// Vie locale autour du joueur : habitants (terroir.js) et véhicules (vehicules.js). Rien n'existe hors du périmètre :
// les habitants apparaissent à moins de PNJ_NAIT m et disparaissent au-delà de PNJ_MEURT ; idem pour les véhicules (OUBLI).
//   T : parler à l'habitant proche (encore T : la suite) · Entrée : monter dans un véhicule proche / en descendre
import { varier } from "./modeles3d.js";
import { AU_LARGE } from "./vehicules_monde.js";
import * as THREE from "../vendor/three.module.min.js";
import { matiere, Q } from "./rendu.js";
import { Habitants } from "./habitants.js";
import { Forme, FICHES, Vehicule, Parcours, ROULABLE, OUBLI } from "./vehicules.js";
import { Casse } from "./casse.js";
import { Incidents } from "./incidents.js";
import { Armes } from "./armes.js";
import { Riposte } from "./riposte.js";
import { Soins } from "./soins.js";
import { Enseignes } from "./enseignes.js";
import { Littoral, VUE_LITTORAL } from "./littoral.js";
import { Naturisme } from "./naturisme.js";
import { terroirDe, cleTerroir, PRENOMS, METIERS, CEDE, ECART, NB_SPECIALITES } from "./terroir.js";

const PNJ_NAIT = 85, PNJ_MEURT = 115, PNJ_CALME = 160;    // PNJ_CALME : au-dessus de cette hauteur, plus personne en bas
const MAX_PNJ = [20, 34, 48][Q.rang], MAX_TERRE = [6, 10, 14][Q.rang], MAX_EAU = [2, 4, 5][Q.rang], MAX_AIR = [2, 3, 3][Q.rang];
const CLE = "monde-specialites-v1";
const hasard = (l) => l[Math.floor(Math.random() * l.length)];
const VOL = ["Au voleur ! Ma voiture ! J'appelle les gendarmes !", "Hé ! Descendez de là ! Au voleur !"];
const PIETON = (r) => ROULABLE.has(r.nat) || r.nat === "Chemin" || r.nat === "Sentier" || r.nat === "Escalier";
const ROUTE = (r) => ROULABLE.has(r.nat) && r.p.length > 1;

// ------------------------------------------------------------------ corps des habitants : un InstancedMesh par pièce (10 dessins en tout)
const PIECES = {
  tronc: () => new Forme().boite(0.42, 0.6, 0.24, 0xffffff, { y: 1.12 }),
  tete: () => new Forme().boule(0.125, 0xffffff, { y: 1.58 }).boite(0.1, 0.12, 0.1, 0xffffff, { y: 1.44 }),
  jambe: () => new Forme().boite(0.15, 0.8, 0.17, 0xffffff, { y: -0.4 }).boite(0.15, 0.09, 0.27, 0x55504a, { y: -0.78, z: -0.05 }),
  maillot: () => new Forme().boite(0.43, 0.24, 0.25, 0xffffff, { y: 0.87 }),
  bras: () => new Forme().boite(0.1, 0.56, 0.12, 0xffffff, { y: -0.26 }),
  arme: () => new Forme().boite(0.045, 0.2, 0.05, 0x1b1d20, { y: -0.7, z: -0.01 }).boite(0.04, 0.05, 0.11, 0x1b1d20, { y: -0.6, z: 0.06 }),
  main: () => new Forme().boule(0.06, 0xffffff, { y: -0.58 }),
  fusil: () => new Forme().boite(0.045, 0.035, 0.78, 0x23262b, { z: -0.47, y: 0.01 }).boite(0.05, 0.06, 0.26, 0x6b4326, { z: -0.2, y: -0.02 }).boite(0.045, 0.1, 0.34, 0x6b4326, { z: 0.16, y: -0.045 }),
  fourche: () => new Forme().boite(0.035, 0.035, 1.35, 0x9a7446, { z: 0.1 }).boite(0.26, 0.03, 0.03, 0x6d7278, { z: -0.58 }).boite(0.02, 0.02, 0.3, 0x6d7278, { x: -0.12, z: -0.72 }).boite(0.02, 0.02, 0.3, 0x6d7278, { z: -0.72 }).boite(0.02, 0.02, 0.3, 0x6d7278, { x: 0.12, z: -0.72 }),
  jupe: () => new Forme().tube(0.2, 0.34, 0.55, 0xffffff, { y: 0.62 }, 10),
  cheveux: () => new Forme().boule(0.138, 0xffffff, { y: 1.62, z: 0.025 }),
  beret: () => new Forme().tube(0.19, 0.15, 0.06, 0xffffff, { y: 1.71, z: 0.02, rz: 0.12 }, 14),
  paille: () => new Forme().tube(0.29, 0.29, 0.02, 0xffffff, { y: 1.67 }, 14).tube(0.12, 0.14, 0.12, 0xffffff, { y: 1.73 }, 12),
  casquette: () => new Forme().tube(0.13, 0.145, 0.1, 0xffffff, { y: 1.69 }, 12).boite(0.19, 0.02, 0.15, 0xffffff, { y: 1.66, z: -0.17 }),
};
const PAR = { jambe: 2, bras: 2, main: 2 };
const PEAUX = [0xe3b592, 0xd9a47e, 0xefc6a6, 0xb98058, 0x7a4e32], HAUTS = [0x3f5f8a, 0x8c3b30, 0xe6e2d6, 0x4f6b45, 0xc9a13b, 0x6a5a7a, 0x2f3338, 0xb8c4cc];
const BAS = [0x2f3a4d, 0x4a4238, 0x24262a, 0x6b6250, 0x5a3f33], POILS = [0x2a1d14, 0x5a3c22, 0x9a9a98, 0xd8d6d0, 0x8a6a3a, 0x151313];

const _m = new THREE.Matrix4(), _b = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, "YXZ"), _s = new THREE.Vector3(), _c = new THREE.Color(), _q2 = new THREE.Quaternion();

class Foule {
  constructor(scene) {
    // les matrices des instances sont relatives à ce groupe, recalé près du joueur : pas de perte de précision au loin
    this.groupe = new THREE.Group(); scene.add(this.groupe); this.habitants = new Habitants(this.groupe);
    const mat = matiere({ vertexColors: true, rug: 0.85 });
    this.pieces = {};
    for (const [k, f] of Object.entries(PIECES)) {
      const m = new THREE.InstancedMesh(f().geometrie(), mat, (MAX_PNJ + 64) * (PAR[k] || 1));
      m.frustumCulled = false; m.castShadow = k === "tronc" || k === "jambe" || k === "jupe" || k === "tete"; m.count = 0;
      m.setColorAt(0, _c.set(0xffffff));
      this.groupe.add(m); this.pieces[k] = m;
    }
  }
  dessiner(gens, ax, ay, jx = ax, jy = ay) {
    this.groupe.position.set(ax, 0, -ay); this.habitants.debut(gens);
    for (const m of Object.values(this.pieces)) m.count = 0;
    const mettre = (k, coul, x, y, z, rx, rz = 0) => {
      const m = this.pieces[k];
      if (m.count >= m.instanceMatrix.count) return;
      _q.setFromEuler(_e.set(rx, 0, rz)); _b.compose(_p.set(x, y, z), _q, _s.set(1, 1, 1)).premultiply(_m);
      m.setMatrixAt(m.count, _b); m.setColorAt(m.count++, _c.set(coul));
    };
    for (const g of gens) {
      const pas = Math.sin(g.phase) * Math.min(0.65, g.u * 0.42), T = g.tenue, geste = g.vise ? 1.5 : g.geste > 0 ? Math.sin(g.t * 7) * 0.35 + 1.5 : 0;
      _q.setFromEuler(_e.set(0, -g.cap, 0));
      if (g.couche) _q.multiply(_q2.setFromEuler(_e.set(g.couche, 0, 0)));
      _m.compose(_p.set(g.x - ax, g.z + Math.abs(Math.cos(g.phase)) * 0.025 * Math.min(1, g.u) + g.saut, -(g.y - ay)), _q, _s.setScalar(g.taille));
      if (this.habitants.poser(g, _m, Math.hypot(g.x - jx, g.y - jy), (main) => {
        const f = g.outil === "fusil";
        if (g.vise) mettre("arme", 0xffffff, main.x, main.y + 0.7, main.z - 0.04, 0);
        if (g.outil && !g.sol) { if (g.joue) mettre(g.outil, 0xffffff, main.x - 0.02, main.y + 0.05, main.z - 0.1, 0); else if (f) mettre("fusil", 0xffffff, main.x - 0.05, main.y + 0.03, main.z, 0.9, 0.3); else mettre("fourche", 0xffffff, main.x, main.y, main.z, 1.5); }
      })) continue;
      mettre("tronc", T.haut, 0, 0, 0, 0); mettre("tete", T.peau, 0, 0, 0, 0);
      if (T.maillot !== undefined) mettre("maillot", T.maillot, 0, 0, 0, 0);
      if (T.jupe) mettre("jupe", T.bas, 0, 0, 0, 0);
      for (const s of [-1, 1]) {
        mettre("jambe", T.jupe ? T.peau : T.bas, s * 0.1, 0.83, 0, g.assis ? 1.42 : g.genoux ? -1.02 : pas * s);
        // mise en garde, arme à l'épaule (riposte.js) ou position imposée (cinema.js)
        const coup = g.combat ? g.combat.geste : 0, tenu = g.outil && g.joue, garde = g.poings || tenu, ici = g.poings && g.combat && g.combat.cote === s ? coup : 0;
        const bras = g.brasL ? g.brasL[s > 0 ? 1 : 0] : garde ? (tenu ? 1.42 - (s < 0 ? 0 : 0.25) : 1.72 - ici * 0.2) : s > 0 && geste ? geste : g.bras !== undefined ? g.bras : -pas * s * 0.8 + 0.05, rz = garde ? -s * (tenu ? 0.3 : 0.22) : s * 0.08, bz = -ici * 0.32;
        mettre("bras", T.bras ?? T.haut, s * 0.26, 1.38, bz, bras, rz); mettre("main", T.peau, s * 0.26, 1.38, bz, bras, rz);
      }
      if (g.outil && !g.sol) {
        const f = g.outil === "fusil", c = g.combat ? g.combat.geste : 0;
        if (g.joue) mettre(g.outil, 0xffffff, 0.1, f ? 1.43 : 1.2, f ? -0.24 + c * 0.07 : -0.45 - c * 0.55, f ? c * 0.12 : 0);
        else if (f) mettre("fusil", 0xffffff, -0.04, 1.12, 0.19, 1.45, 0.4); else mettre("fourche", 0xffffff, 0.34, 0.86, -0.06, 1.5);
      }
      if (g.vise) mettre("arme", 0xffffff, 0.26, 1.38, 0, 1.5, 0.08);
      mettre("cheveux", T.poil, 0, 0, 0, 0);
      if (T.coiffe === "beret") mettre("beret", T.basque ? 0x15161a : 0x20242c, 0, 0, 0, 0);
      else if (T.coiffe === "paille") mettre("paille", 0xd9bf7c, 0, 0, 0, 0);
      else if (T.coiffe === "casquette" || T.coiffe === "marin") mettre("casquette", T.couvre ?? (T.coiffe === "marin" ? 0x1f2f4a : T.bas), 0, 0, 0, 0);
    }
    this.habitants.fin();
    for (const m of Object.values(this.pieces)) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }
}

// étal du marché, devant la mairie : tréteaux, cageots et parasol
function construireEtal() {
  const f = new Forme().boite(2.4, 0.06, 0.9, 0x9a7446, { y: 0.85 }).boite(2.42, 0.5, 0.03, 0xe6e0cc, { y: 0.6, z: -0.45 });
  for (const x of [-1.05, 1.05]) f.boite(0.06, 0.85, 0.7, 0x6f5232, { x, y: 0.42 });
  [0xb3261e, 0x5a2f4a, 0x6f8f3a, 0xe0a030].forEach((c, i) => {
    const x = -0.87 + i * 0.58;
    f.boite(0.5, 0.12, 0.6, 0xb58d58, { x, y: 0.94 });
    for (let k = 0; k < 6; k++) f.boule(0.08, c, { x: x - 0.15 + (k % 3) * 0.15, y: 1.02, z: -0.13 + Math.floor(k / 3) * 0.24 });
  });
  f.tube(0.03, 0.03, 2.5, 0xdddddd, { y: 1.25, z: 0.3 }, 6).ajouter(new THREE.ConeGeometry(1.75, 0.55, 8), 0xc8472f, { y: 2.6, z: 0.3 });
  const m = new THREE.Mesh(f.geometrie(), matiere({ vertexColors: true, side: THREE.DoubleSide, rug: 0.8 }));
  m.castShadow = m.receiveShadow = true;
  return m;
}

// ------------------------------------------------------------------ orchestration
export class Vie {
  // infos : { communeEn(x, y), proches() -> communes voisines, rue(x, y), toast(t), heure() }
  constructor({ scene, dalles, secteurs, joueur, infos, camera }) {
    Object.assign(this, { scene, dalles, secteurs, joueur, infos });
    this.monde = joueur.mondeVoiture();
    this.foule = new Foule(scene); this.gens = []; this.vehicules = []; this.etal = null;
    this.acc = 0; this.accLent = 0; this.commune = null; this.terroir = null;
    this.casse = new Casse(scene, this.monde); this.soins = new Soins(this); this.enseignes = new Enseignes(this); this.littoral = new Littoral(this); this.naturisme = new Naturisme(this); this.incidents = new Incidents(this); this.riposte = new Riposte(this); this.armes = new Armes(this, camera);
    joueur.onChute = (v) => { this.armes.blesser((v - 10) * 6, true); };
    joueur.onCasse = (el, cap, v, moi) => { const n = this.casse.detacher(el, cap, v); if (n && moi) this.incidents.degradation(n, el.x, el.y); };
    this.goutes = new Set(JSON.parse(localStorage.getItem(CLE) || "[]"));
    const el = (id) => document.getElementById(id);
    this.ui = { dialogue: el("dialogue"), qui: el("dialogue-qui"), texte: el("dialogue-texte"), invite: el("invite"), specialites: el("specialites") };
    this.majSpecialites();
    addEventListener("keydown", (e) => {
      if (e.repeat || el("carte").classList.contains("vu")) return;
      if (e.code === "KeyT") this.parler();
      if (e.code === "Enter" || e.code === "NumpadEnter") this.monter();
    });
  }
  majSpecialites() { this.ui.specialites.textContent = `${this.goutes.size} / ${NB_SPECIALITES} spécialités goûtées`; }

  // ---------------------------------------------------------------- habitants
  creerPnj(x, y, role, options = {}) {
    const z = this.monde.marche(x, y);
    if (Number.isNaN(z) || !this.terroir) return null;
    const T = this.terroir, f = options.f ?? (Math.random() < (role === "promeneur" || role === "causeur" ? 0.62 : 0.5) ? 1 : 0), noms = T.prenoms && Math.random() < 0.7 ? T.prenoms : PRENOMS;
    const g = {
      x, y, z, cap: Math.random() * 6.283, u: 0, phase: Math.random() * 6, t: Math.random() * 9, saut: 0, vs: 0, geste: 0, f, role, terroir: T, taille: (f ? 0.94 : 1) * (0.94 + Math.random() * 0.12),
      nom: hasard(noms[f]), metier: role === "marchand" ? (f ? "productrice au marché" : "producteur au marché") : hasard(METIERS)[f], allure: 1 + Math.random() * 0.5, dit: 0,
      tenue: { peau: hasard(PEAUX), haut: hasard(HAUTS), bas: hasard(BAS), poil: hasard(POILS), jupe: f && Math.random() < 0.35, coiffe: hasard(T.coiffes), basque: T.nom === "Pays basque" },
      cliches: [...T.cliches].sort(() => Math.random() - 0.5), ...options,
    };
    this.gens.push(g);
    return g;
  }
  peupler() {
    if (this.joueur.enCourse) return;
    const { x, y } = this.joueur, nuit = this.infos.heure() < 7 || this.infos.heure() > 20.5;
    // densité : maisons à moins de 60 m, population de la commune
    const vues = new Set();
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const b of this.dalles.batimentsPres(x + i * 25, y + j * 25)) vues.add(b);
    const pop = this.commune ? Math.min(1.6, 0.7 + Math.log10(Math.max(50, this.commune.population)) * 0.18) : 1;
    this.voulus = Math.min(MAX_PNJ, Math.round((2 + vues.size * 0.5) * pop * (nuit ? 0.4 : 1)));
    const ici = this.gens.length - this.littoral.l.length;
    if (ici >= this.voulus) return;
    const loin = this.premier ? 12 : 30, P = Parcours.hasard(this.dalles, x, y, loin, PNJ_NAIT, PIETON);
    if (!P) return;
    const [px, py, cap] = P.point((P.rue.l || 3) / 2 + 0.7);
    if (this.joueur.dedans(px, py, 0.4) || this.monde.dansEau(px, py)) return;
    if (Math.random() < 0.3 && ici + 2 <= this.voulus) {       // deux qui causent
      const a = this.creerPnj(px, py, "causeur", { cap }), b = this.creerPnj(px + Math.sin(cap) * 1.1, py + Math.cos(cap) * 1.1, "causeur", { cap: cap + Math.PI });
      if (a && b) { a.avec = b; b.avec = a; }
    } else { const g = this.creerPnj(px, py, "promeneur", { parcours: P, cap }); if (g) this.riposte.equiper(g, vues.size, this.commune ? this.commune.population : 500); }
  }
  majPnj(g, dt) {
    const J = this.joueur, dx = J.x - g.x, dy = J.y - g.y, d = Math.hypot(dx, dy);
    g.t += dt; g.geste -= dt;
    if (d > (g.garde ? 380 : g.loisir ? VUE_LITTORAL : PNJ_MEURT) || g.parti) return false;
    const z = this.monde.marche(g.x, g.y);
    if (Number.isNaN(z)) return false;
    if (g.sol) { g.combat = null; g.joue = false; g.poings = 0; return this.incidents.majVictime(g, dt, z); }
    if (g.ordre) { g.u = 0; g.ordre(g, dt); g.phase += g.u * dt * 4.4; g.z += (z - g.z) * Math.min(1, dt * 12); return true; }
    if (g.combat) { if (g.couche) g.couche = 0; return this.riposte.maj(g, dt, z); }
    if (g.panique) { if (g.couche) g.couche = 0; return this.armes.fuir(g, dt, z); }
    if (g.loisir) { g.u = 0; if (!g.loisir(g, dt, z)) return false; g.phase += g.u * dt * 4.4; if (!g.libre) g.z += (z - g.z) * Math.min(1, dt * 12); return true; }
    // un véhicule arrive vite : on saute de côté, si on l'a vu venir
    for (const [vx, vy, wx, wy, qui] of this.menaces) {
      if (g.vigilant?.[0] !== qui) g.vigilant = [qui, Math.random() < 0.6];
      if (!g.vigilant[1]) continue;
      const ax = g.x - vx, ay = g.y - vy, V = Math.hypot(wx, wy), le = (ax * wx + ay * wy) / V, cote = (ax * wy - ay * wx) / V;
      if (le > -1 && le < V * 0.9 + 2 && Math.abs(cote) < 1.9 && !g.fuite) {
        const s = Math.sign(cote) || 1; g.fuite = { t: 0.7, x: (wy / V) * s * 3.4, y: (-wx / V) * s * 3.4 }; g.vs = 2.6;
        if (d < 25 && J.mode !== "pied" && (!this.crie || this.crie < performance.now())) { this.crie = performance.now() + 6000; this.dire(g, hasard(ECART)); }
      }
    }
    g.saut = Math.max(0, g.saut + g.vs * dt); g.vs = g.saut > 0 ? g.vs - 9.81 * dt : 0;
    if (g.fuite) {
      const nx = g.x + g.fuite.x * dt, ny = g.y + g.fuite.y * dt;
      if (!J.dedans(nx, ny, 0.25)) { g.x = nx; g.y = ny; }
      if ((g.fuite.t -= dt) <= 0) g.fuite = null;
      g.u = 3; g.phase += dt * 12; g.z = z;
      return true;
    }
    const face = J.mode === "pied" && d < 2.8;
    if (face) { this.tourner(g, Math.atan2(dx, dy), dt); if (d < 0.55 && d > 0.01) { g.x -= (dx / d) * (0.55 - d); g.y -= (dy / d) * (0.55 - d); } }
    let u = 0;
    if (!face && g.parcours && !(g.pause > 0)) {
      const P = g.parcours;
      P.avancer(g.allure * dt); u = g.allure;
      const [tx, ty] = P.point(((P.rue.l || 3) / 2 + 0.7) * (g.serre ? 0.35 : 1)), ex = tx - g.x, ey = ty - g.y, e = Math.hypot(ex, ey);
      if ((g.verif = (g.verif || 0) - dt) < 0) { g.verif = 0.8; g.serre = J.dedans(tx, ty, 0.3); if (Math.random() < 0.015) { g.pause = 3 + Math.random() * 6; } }
      if (e > 12) return false;                                   // parcours perdu (dalle relâchée)
      const p = Math.min(e, g.allure * 1.6 * dt);
      if (e > 0.02) { g.x += (ex / e) * p; g.y += (ey / e) * p; }
      this.tourner(g, P.point(0)[2], dt);
    }
    if (g.pause > 0) g.pause -= dt;
    for (const v of this.vehicules) { const q = v.milieu !== "eau" && v.z < g.z + 2 && v.repousser(g.x, g.y, 0.3); if (q) [g.x, g.y] = q; }
    if (g.role === "causeur" && !face && g.avec && Math.random() < dt * 0.15) g.geste = 1.2;
    g.u += (u - g.u) * Math.min(1, dt * 6); g.phase += g.u * dt * 4.4;
    g.z += (z - g.z) * Math.min(1, dt * 12);
    return true;
  }
  // marche ou course droit vers un point, en contournant les murs ; vrai une fois arrivé
  aller(g, x, y, v, dt, pres = 0.8) {
    const dx = x - g.x, dy = y - g.y, d = Math.hypot(dx, dy);
    if (d < pres) return true;
    const but = Math.atan2(dx, dy);
    for (const e of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
      const c = but + e, nx = g.x + Math.sin(c) * v * dt, ny = g.y + Math.cos(c) * v * dt;
      if (this.joueur.dedans(nx + Math.sin(c) * 0.3, ny + Math.cos(c) * 0.3, 0.2)) continue;
      g.x = nx; g.y = ny; this.tourner(g, c, dt); g.u = v; break;
    }
    return false;
  }
  tourner(g, cap, dt) { g.cap += Math.atan2(Math.sin(cap - g.cap), Math.cos(cap - g.cap)) * Math.min(1, dt * 6); }

  // ---------------------------------------------------------------- dialogue
  dire(g, texte, duree = 9) {
    this.ui.qui.textContent = g.service ? `${g.nom}, ${g.metier}` : `${g.nom}, ${g.metier} (${g.terroir.gens[g.f]})`; this.ui.texte.textContent = texte;
    this.ui.dialogue.classList.add("vu"); this.locuteur = g; this.finDialogue = performance.now() + duree * 1000; g.geste = 1.6;
  }
  gensProche() {
    if (this.joueur.mode !== "pied") return null;
    let m = null, dm = 3.2;
    for (const g of this.gens) { if (g.sol || g.ordre || g.panique || g.combat) continue; const d = Math.hypot(g.x - this.joueur.x, g.y - this.joueur.y); if (d < dm) { dm = d; m = g; } }
    return m;
  }
  parler() {
    const g = this.gensProche();
    if (!g) return;
    const n = g.dit++, T = g.terroir, marchand = g.role === "marchand";
    if (n === 0 && !marchand) {
      const h = this.infos.heure(), salut = h >= 19 ? hasard(["Bonsoir !", hasard(T.salut)]) : hasard(T.salut), rue = this.infos.rue(g.x, g.y);
      return this.dire(g, `${salut} Moi, c'est ${g.nom}.${this.commune ? ` Bienvenue à ${this.commune.nom}${rue ? `, ${rue}` : ""}.` : ""}`);
    }
    const tour = marchand ? n % 2 : n % 3;
    if (tour === (marchand ? 0 : 2)) return this.gouter(g, marchand);
    if (tour === 0 && Math.random() < 0.8) { const l = this.indication(g); if (l) return this.dire(g, l); }
    this.dire(g, g.cliches[Math.floor(n / 2) % g.cliches.length]);
  }
  gouter(g, marchand) {
    const S = g.terroir.specialites, cle = cleTerroir(g.terroir), id = (s) => `${cle}:${s[0]}`;
    const s = hasard(S.filter((s) => !this.goutes.has(id(s))).length ? S.filter((s) => !this.goutes.has(id(s))) : S), neuf = !this.goutes.has(id(s));
    this.dire(g, `${marchand ? "Approchez, goûtez-moi ça" : "Tenez, goûtez"} : ${s[0]} ! ${s[1]}`, 11);
    if (!neuf) return;
    this.goutes.add(id(s)); localStorage.setItem(CLE, JSON.stringify([...this.goutes])); this.majSpecialites();
    this.infos.toast(`Spécialité goûtée : ${s[0]} (${S.filter((v) => this.goutes.has(id(v))).length}/${S.length} — ${g.terroir.nom})`);
  }
  // un vrai lieu du carnet, avec sa direction
  indication(g) {
    const l = this.secteurs.lieux.map((l) => [l, Math.hypot(l.x - g.x, l.y - g.y)]).filter(([, d]) => d > 60 && d < 5000).sort((a, b) => a[1] - b[1]).slice(0, 8);
    if (!l.length) return null;
    const [o, d] = hasard(l), a = (Math.atan2(o.x - g.x, o.y - g.y) * 180) / Math.PI + 360;
    const dir = ["au nord", "au nord-est", "à l'est", "au sud-est", "au sud", "au sud-ouest", "à l'ouest", "au nord-ouest"][Math.round(a / 45) % 8];
    const dist = d < 1000 ? `à ${Math.round(d / 50) * 50} mètres` : `à ${(d / 1000).toFixed(1).replace(".", ",")} kilomètres`;
    return `Vous avez vu « ${o.nom} » ? C'est ${dist}, ${dir}. ${hasard(["Ça vaut le détour.", "Dites que vous venez de ma part.", "On passe devant sans le voir, c'est dommage.", "Mon grand-père m'y emmenait."])}`;
  }

  // ---------------------------------------------------------------- véhicules
  vehiculeProche() {
    if (this.joueur.mode !== "pied") return null;
    let m = null, dm = 2.6;
    for (const v of this.vehicules) {
      if (v.epave || v.type === "helicombat" || v.type === "drone" || Math.abs(v.z - this.joueur.z) > 3.5) continue;
      const d = Math.hypot(v.x - this.joueur.x, v.y - this.joueur.y) - (v.milieu === "eau" ? v.f.L + 3 : Math.min(3.5, v.f.L)); if (d < dm) { dm = d; m = v; }
    }
    return m;
  }
  // engin du joueur laissé à côté : voiture de rallye, avion ou hélicoptère
  enginGare() {
    const J = this.joueur; if (J.mode !== "pied") return null;
    for (const [m, A, d] of [["voiture", J.voiture, 5], ["helico", J.helico, 9], ["avion", J.avion, 11]]) if (A && A.objet.visible && !A.crash && Math.hypot(A.x - J.x, A.y - J.y) < d && Math.abs((A.z ?? J.z) - J.z) < 4) return m;
    return null;
  }
  monter() {
    const J = this.joueur;
    if (J.attente || document.getElementById("aide").classList.contains("vu")) return;
    if (J.mode !== "pied") return J.changerMode("pied");             // Entrée : la même touche pour descendre de tout
    const v = this.vehiculeProche();
    if (!v) { const m = this.enginGare(); if (m) J.changerMode(m); return; }
    const conducteur = v.occupe && !v.f.service, service = v.f.service;
    v.commande = null; v.glisse = null; v.urgence = false;
    J.prendre(v);
    if (service) this.incidents.crime("vol d'un véhicule de service", 2);
    if (conducteur) {
      const [x, y] = v.sortie(), g = this.creerPnj(x - Math.cos(v.cap) * 0.8, y + Math.sin(v.cap) * 0.8, "promeneur", { pause: 8, cap: v.cap + 1.2 });
      // le plus souvent on prête volontiers ; un conducteur sur quatre crie au vol
      const vol = Math.random() < 0.25;
      if (g) this.dire(g, vol ? hasard(VOL) : hasard(CEDE));
      if (vol) this.incidents.crime("vol de véhicule", 1);
    }
  }
  ajouterVehicule(type, x, y, cap) {
    const v = new Vehicule(this.scene, this.monde, type);
    v.placer(x, y, cap); this.vehicules.push(v);
    return v;
  }
  circuler() {
    if (this.joueur.enCourse) return;
    const { x, y } = this.joueur, T = this.terroir, n = { terre: 0, eau: 0, air: 0, gare: 0, pose: 0, eau0: 0 };
    if (!T) return;
    for (const v of this.vehicules) { if (v === this.joueur.vehicule || v.mission) continue; n[v.milieu]++; if (!v.occupe) n[v.milieu === "terre" ? "gare" : v.milieu === "air" ? "pose" : "eau0"]++; }
    const nuit = this.infos.heure() < 7 || this.infos.heure() > 20.5, r0 = this.premier ? 25 : 110;
    if (n.terre < (nuit ? Math.ceil(MAX_TERRE / 3) : MAX_TERRE)) {
      const gare = n.gare < 2, large = this.joueur.engin() && !this.joueur.engin().auSol ? 2.4 : 1, P = Parcours.hasard(this.dalles, x, y, gare ? 25 : r0, (gare ? 120 : 260) * large, ROUTE);
      if (P) {
        const type = varier(hasard(T.routiers)), l = P.rue.l || 4, [px, py, cap] = P.point(gare ? l / 2 + 1.3 : Math.max(1, l / 4));
        const libre = !this.joueur.dedans(px, py, 1.4) && !this.monde.dansEau(px, py) && this.vehicules.every((v) => Math.hypot(v.x - px, v.y - py) > 12) && this.monde.arbresPres(px, py).every(([ax, ay]) => Math.hypot(ax - px, ay - py) > 2);
        if (libre && !Number.isNaN(this.monde.marche(px, py))) {
          const v = this.ajouterVehicule(type, px, py, cap);
          if (!gare) {
            v.occupe = true; v.route = P; v.vCroisiere = Math.min(v.f.v * 0.8, (l >= 6 ? 17 : l >= 4 ? 12 : 7) * (0.8 + Math.random() * 0.4)); v.u = v.vCroisiere * 0.7;
          }
        }
      }
    }
    const mer = this.dalles.mer.presente;
    if (n.eau < MAX_EAU + (mer ? 7 : 0)) for (let k = 0; k < (mer ? 10 : 5); k++) {
      const a = Math.random() * 6.283, r = 15 + Math.random() * (mer ? 300 : 230), px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
      if (Number.isNaN(this.monde.niveauEau(px, py))) continue;
      if (this.monde.dansMer(px, py)) { if (this.littoral.bateau(px, py, n)) break; continue; }
      if (n.eau >= MAX_EAU) continue;
      // assez d'eau autour pour le plus gros des bateaux d'ici qui passe
      const large = (R) => { for (let i = 0; i < 8; i++) if (Number.isNaN(this.monde.niveauEau(px + Math.cos(i * 0.785) * R, py + Math.sin(i * 0.785) * R))) return false; return true; };
      // un grand bateau ne va pas sur un étang : il lui faut 200 m d'eau d'affilée (rivière ou vrai lac)
      const longue = () => { for (let i = 0; i < 24; i++) { const c = Math.cos(i * 0.1309), q = Math.sin(i * 0.1309); let t = 0; for (const e of [1, -1]) for (let d = 10; d <= 200 && !Number.isNaN(this.monde.niveauEau(px + c * d * e, py + q * d * e)); d += 10) t += 10; if (t >= 200) return true; } return false; };
      const type = [hasard(T.bateaux), "barque", "canoe"].find((b) => large(FICHES[b].L + 1.5) && (FICHES[b].L < 3 || longue()));
      if (!type) continue;
      const v = this.ajouterVehicule(type, px, py, Math.random() * 6.283); v.occupe = !!n.eau; break;       // le premier attend, libre
    }
    // au large : un gros bateau de temps en temps, à plusieurs centaines de mètres, là où la mer est profonde
    if (mer && Math.random() < 0.3 && !this.vehicules.some((v) => v.auLarge && v !== this.joueur.vehicule)) for (let k = 0; k < 6; k++) {
      const a = Math.random() * 6.283, r = 350 + Math.random() * 850, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r, type = hasard(AU_LARGE), L = FICHES[type].L;
      if (!this.monde.dansMer(px, py) || !(this.littoral.prof(px, py) > 6) || this.dalles.mer.distance(px, py) < 250 + L) continue;
      const v = this.ajouterVehicule(type, px, py, Math.random() * 6.283); v.auLarge = v.occupe = true; v.u = v.f.flane; break;
    }
    const haut = this.infos.heure();
    if (haut > 7 && haut < 20.5 && n.air < MAX_AIR && Math.random() < 0.5) {
      const pose = n.pose < 1, h_ = Math.random(), type = h_ < 0.34 ? "ulm" : h_ < 0.6 ? "montgolfiere" : h_ < 0.74 ? "avionbrousse" : h_ < 0.88 ? "helicoleger" : pose ? "ulm" : h_ < 0.94 ? "avionligne" : h_ < 0.97 ? "chasseurancien" : hasard(["avionappui", "intercepteur", "avionradar"]), a = Math.random() * 6.283, ciel = FICHES[type].ciel, r = pose ? 50 + Math.random() * 130 : ciel ? 1700 : 350 + Math.random() * 700;
      const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r, s = this.monde.marche(px, py);
      if (Number.isNaN(s)) return;
      if (pose) {       // garé dans un pré dégagé et presque plat
        for (let i = 0; i < 8; i++) {
          const qx = px + Math.cos(i * 0.785) * 9, qy = py + Math.sin(i * 0.785) * 9;
          if (this.monde.surface(qx, qy) !== "herbe" || this.joueur.dedans(qx, qy, 1) || this.monde.dansEau(qx, qy) || !(Math.abs(this.monde.marche(qx, qy) - s) < 1.1)) return;
        }
        if (this.monde.arbresPres(px, py).some(([ax, ay]) => Math.hypot(ax - px, ay - py) < 11)) return;
        this.ajouterVehicule(type, px, py, a);
      } else {
        const v = this.ajouterVehicule(type, px, py, Math.random() * 6.283); v.occupe = true;
        v.altitude = (ciel || 130) + Math.random() * 170; v.tour = ciel ? 0 : (Math.random() < 0.5 ? -1 : 1) * (0.05 + Math.random() * 0.05); if (ciel) v.cap = Math.atan2(x - px, y - py) + (Math.random() - 0.5) * 0.5; v.z = s + v.altitude;
      }
    }
  }
  // chacun occupe sa place : ni deux personnes l'une dans l'autre, ni quelqu'un dans le joueur
  ecarter() {
    const l = this.gens.filter((g) => !g.sol && !g.assis && !g.loisir && !g.moi && Math.abs(g.x - this.joueur.x) + Math.abs(g.y - this.joueur.y) < 90), J = this.joueur, D = 0.62;
    const pousser = (g, x, y) => { if (!J.dedans(g.x + x, g.y + y, 0.25)) { g.x += x; g.y += y; } };
    for (let i = 0; i < l.length; i++) {
      const a = l[i];
      for (let k = i + 1; k < l.length; k++) {
        const b = l[k]; let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); if (d >= D || Math.abs(a.z - b.z) > 1.5) continue;
        if (d < 0.01) { dx = Math.cos(i * 2.4); dy = Math.sin(i * 2.4); d = 1; } const e = (D - Math.min(d, D)) * 0.3 + 0.004; pousser(a, (-dx / d) * e, (-dy / d) * e); pousser(b, (dx / d) * e, (dy / d) * e);
      }
      if (J.mode === "pied" && Math.abs(a.z - J.z) < 1.5) { const dx = a.x - J.x, dy = a.y - J.y, d = Math.hypot(dx, dy); if (d > 0.01 && d < 0.75) { const e = (0.75 - d) * 0.5; pousser(a, (dx / d) * e, (dy / d) * e); } }
    }
  }
  // quelqu'un devant ? (joueur à pied ou en véhicule, habitant, autre véhicule dans le même sens)
  gene(v) {
    if (v.milieu === "air") return false;
    const sx = Math.sin(v.cap), sy = Math.cos(v.cap), portee = v.f.L + 3.5 + v.u * 1.3;
    const devant = (x, y, l) => { const dx = x - v.x, dy = y - v.y, le = dx * sx + dy * sy; return le > 0 && le < portee && Math.abs(dx * sy - dy * sx) < l; };
    if (!v.f.service) v.serre = this.vehicules.some((o) => o.urgence && Math.hypot(o.x - v.x, o.y - v.y) < 45);
    const J = this.joueur;
    if (J.mode !== "vol" && Math.abs(J.z - v.z) < 4 && v.cible !== J && devant(J.x, J.y, v.f.l + 1)) return true;
    for (const g of this.gens) if (!(g.service && v.f.service) && devant(g.x, g.y, v.f.l + 0.25)) return true;
    for (const o of this.vehicules) if (o !== v && o.milieu === v.milieu && (Math.cos(o.cap - v.cap) > 0.3 || !o.occupe) && devant(o.x, o.y, v.urgence && o.occupe ? 0.6 : v.f.l + o.f.l * 0.6)) {
      if (v.urgence && !o.occupe && !o.glisse && !o.f.service) { const s = Math.sign((o.x - v.x) * sy - (o.y - v.y) * sx) || 1; o.glisse = { x: sy * s * 5, y: -sx * s * 5, w: 0 }; }     // les secours écartent un véhicule abandonné
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- étal près de la mairie
  marche() {
    const { x, y } = this.joueur, c = this.infos.proches().find((c) => Math.hypot(c.mairie[0] - x, c.mairie[1] - y) < 170);
    if (this.etal && (!c || this.etal.insee !== c.insee)) { this.scene.remove(this.etal.objet); this.gens = this.gens.filter((g) => !g.etal); this.etal = null; }
    if (!c || this.etal || !this.terroir || performance.now() - (this.etalCasse || -1e9) < 120000) return;
    for (let r = 9; r < 60; r += 3) for (let a = 0; a < 6.28; a += 0.5) {
      const px = c.mairie[0] + Math.cos(a) * r, py = c.mairie[1] + Math.sin(a) * r, z = this.monde.marche(px, py);
      if (Number.isNaN(z)) return;
      if (this.joueur.dedans(px, py, 2.6) || this.monde.surface(px, py) === "goudron" || this.monde.dansEau(px, py)) continue;
      if (this.monde.arbresPres(px, py).some(([ax, ay]) => Math.hypot(ax - px, ay - py) < 2.5)) continue;
      const cap = Math.atan2(c.mairie[0] - px, c.mairie[1] - py) + Math.PI, objet = this.objetEtal || (this.objetEtal = construireEtal());
      objet.position.set(px, z, -py); objet.rotation.y = -cap; this.scene.add(objet);
      this.etal = { insee: c.insee, objet };
      this.creerPnj(px - Math.sin(cap) * 0.95, py - Math.cos(cap) * 0.95, "marchand", { cap, etal: true });
      this.creerPnj(px + Math.sin(cap) * 1.5, py + Math.cos(cap) * 1.5, "causeur", { cap: cap + Math.PI, etal: true });
      return;
    }
  }

  renverserEtal(cap, v) {
    const { objet } = this.etal, p = objet.position;
    this.scene.remove(objet); this.objetEtal = null;
    this.casse.basculer(objet, p.x, -p.z, p.y, cap, v, 2.5, 1.35);
    this.gens.forEach((g) => { if (g.etal) { g.etal = false; if (g.role === "marchand") this.dire(g, "Mon étal ! Mes cageots ! Vandale !"); } });
    this.etal = null; this.etalCasse = performance.now();
    this.incidents.degradation("Étal renversé", p.x, -p.z);
  }

  // ---------------------------------------------------------------- à chaque image
  maj(dt) {
    const J = this.joueur;
    if (J.attente) { if (this.gens.length || this.vehicules.length) this.vider(); this.premier = true; this.incidents.passe = null; return; }
    const sol = this.monde.marche(J.x, J.y), hauteur = Number.isNaN(sol) ? 0 : J.z - sol, enBas = hauteur < PNJ_CALME;
    if ((this.accLent += dt) > 1) {
      this.accLent = 0;
      this.commune = this.infos.communeEn(J.x, J.y) || null;
      if (!this.commune && this.dalles.mer.presente) {                       // plage et mer : hors des limites communales
        const e = (c) => Math.hypot(Math.max(c._b[0] - J.x, 0, J.x - c._b[2]), Math.max(c._b[1] - J.y, 0, J.y - c._b[3]));
        this.commune = this.infos.communes().reduce((m, c) => (!m || e(c) < e(m) ? c : m), null);
      }
      if (this.commune) this.terroir = terroirDe(this.commune.dep, J.x + this.secteurs.ox); this.foule.habitants.pays = this.terroir ? cleTerroir(this.terroir) : null;
      if (enBas) this.marche();
    }
    if ((this.acc += dt) > 0.25) {
      this.acc = 0;
      if (this.terroir && this.dalles.pret(J.x, J.y)) {
        if (this.premier) { for (let k = 0; k < 20; k++) this.peupler(); for (let k = 0; k < 6; k++) this.circuler(); this.premier = false; }
        else { if (enBas) this.peupler(); if (hauteur < 400) this.circuler(); }
      }
      this.inviter();
    }
    // véhicules rapides près des gens (celui du joueur compris)
    this.menaces = [];
    const E = J.engin();
    if ((J.mode === "voiture" || (E && E.auSol)) && Math.abs(J.vitesse) > 3) { this.menaces.push([J.x, J.y, Math.sin(J.cap) * J.vitesse, Math.cos(J.cap) * J.vitesse, J]); }
    for (const v of this.vehicules) if (v !== J.vehicule && v.milieu === "terre" && v.u > 4) this.menaces.push([v.x, v.y, Math.sin(v.cap) * v.u, Math.cos(v.cap) * v.u, v]);
    this.incidents.maj(dt); this.ecarter();
    this.casse.maj(dt); this.armes.maj(dt); this.soins.maj(dt); this.enseignes.maj(dt); this.littoral.maj(dt); this.naturisme.maj(dt);
    this.vehicules = this.vehicules.filter((v) => {
      if (v === J.vehicule) return true;
      const garde = !v.perdu && Math.hypot(v.x - J.x, v.y - J.y) < (v.mission ? 900 : v.milieu !== "air" && E && !E.auSol ? 800 : v.hostile ? 2500 : v.auLarge ? 1500 : OUBLI[v.milieu]) && v.majSeul(dt, v.occupe && this.gene(v));
      if (!garde) v.retirer();
      return garde;
    });
    if (J.mode === "pied") for (const v of this.vehicules) { const q = v.milieu !== "eau" && Math.abs(v.z - J.z) < 1.4 && v.repousser(J.x, J.y, 0.35); if (q && !J.dedans(q[0], q[1], 0.1)) [J.x, J.y] = q; }
    this.gens = enBas ? this.gens.filter((g) => this.majPnj(g, dt)) : [];
    if (!enBas && this.etal) { this.scene.remove(this.etal.objet); this.etal = null; }
    const autres = this.enLigne ? this.enLigne.gens : []; this.foule.dessiner(autres.length ? this.gens.concat(autres) : this.gens, Math.round(J.x / 50) * 50, Math.round(J.y / 50) * 50, J.x, J.y);
    const L = this.locuteur;
    if (L && (performance.now() > this.finDialogue || Math.hypot(L.x - J.x, L.y - J.y) > 30)) { this.ui.dialogue.classList.remove("vu"); this.locuteur = null; }
  }
  inviter() {
    const g = this.gensProche(), v = this.vehiculeProche(), l = [];
    if (g) l.push(`T : ${g.dit ? "continuer avec" : "parler à"} ${g.nom}`);
    if (v) l.push(`Entrée : prendre ${v.f.nom}`);
    const gare = !v && this.enginGare(); if (gare) l.push(`Entrée : reprendre ${{ voiture: "la voiture de rallye", helico: "l'hélicoptère", avion: "l'avion" }[gare]}`);
    if (this.joueur.mode === "vehicule") l.push(this.joueur.vehicule.aide || "", "Entrée : descendre");
    const t = l.filter(Boolean).join("  ·  ");
    if (t !== this.dernier) { this.dernier = t; this.ui.invite.textContent = t; this.ui.invite.classList.toggle("vu", !!t); }
  }
  vider() {
    this.incidents.vider(); this.littoral.vider();
    const mien = this.joueur.vehicule;
    for (const v of this.vehicules) if (v !== mien) v.retirer();
    this.vehicules = mien ? [mien] : []; this.gens = [];
    if (this.etal) { this.scene.remove(this.etal.objet); this.etal = null; }
    this.foule.dessiner([], 0, 0);
  }
}
