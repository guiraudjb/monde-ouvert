// Armes du joueur et tirs des forces de l'ordre (jeu d'arcade : ni sang ni blessure montrée, les touchés se couchent et sont secourus).
//   1 à 9, 0 et la touche à droite du 0 (ou la molette, à pied) : choisir ; clic gauche tirer, clic droit viser
//   Rafale et hélicoptère : 1 canon, 2 roquettes, 3 missiles guidés · char pris à l'armée : obus
//   Police et gendarmerie n'ouvrent le feu que si le joueur a l'arme en main ou vient de tirer, après sommation.
import * as THREE from "../vendor/three.module.min.js";
import { Forme } from "./vehicules.js";
import { Poussiere } from "./voiture.js";
import { MainsPeintes } from "./mains_peintes.js";
import { Hostiles, CACHE } from "./hostiles.js";

const N = 0x1b1d20, G = 0x3a3e44, B = 0x4a3524, K = 0x46513a;
const ARMES = [
  // disp : dispersion de base (rad) ; vise : champ en visée ; motif : dérive du recul, coup après coup ; retour : part du recul rendue
  { nom: "Poings", poing: true, melee: 1.7, degats: 7, cadence: 0.36, recul: 0 },
  { nom: "Batte", melee: 2.3, degats: 15, cadence: 0.5, recul: 0 },
  { nom: "Pistolet", chargeur: 12, cadence: 0.16, recharge: 1.45, disp: 0.009, degats: 14, portee: 120, recul: 0.013, vise: 56, fleur: 0.007, motif: [0, 0.3, -0.3, 0.2, -0.4], son: { f: 1700, d: 0.16, v: 0.55, grave: 150, clic: 3200 } },
  { nom: "Fusil à pompe", chargeur: 6, cadence: 0.85, recharge: 0.5, parCartouche: true, plombs: 9, disp: 0.042, serre: 0.7, degats: 7, portee: 45, recul: 0.05, vise: 60, motif: [0.2, -0.2], son: { f: 1000, d: 0.36, v: 0.95, grave: 75, clic: 1600 } },
  { nom: "Mitraillette", chargeur: 32, cadence: 0.075, recharge: 1.9, disp: 0.016, degats: 9, portee: 140, recul: 0.0055, auto: true, vise: 54, fleur: 0.0028, motif: [0, 0.3, 0.6, 0.4, -0.2, -0.7, -0.8, -0.3, 0.4, 0.9], son: { f: 2300, d: 0.1, v: 0.42, grave: 170, clic: 4200 } },
  { nom: "Fusil d'assaut", chargeur: 30, cadence: 0.1, recharge: 2.2, disp: 0.01, degats: 17, portee: 240, recul: 0.0085, auto: true, vise: 48, fleur: 0.0024, motif: [0, 0, 0.15, 0.3, 0.6, 0.8, 0.6, 0.1, -0.5, -0.9, -1, -0.6, 0, 0.6], son: { f: 1500, d: 0.17, v: 0.65, grave: 105, clic: 2600 } },
  { nom: "Fusil de précision", chargeur: 5, cadence: 1.35, recharge: 2.8, disp: 0.03, serre: 0.004, degats: 80, portee: 700, recul: 0.055, lunette: 12, vise: 12, pied: true, motif: [0.3, -0.3], son: { f: 1200, d: 0.55, v: 1, grave: 60, clic: 1300 } },
  { nom: "Mitrailleuse rotative", chargeur: 200, cadence: 0.045, recharge: 4, disp: 0.022, degats: 11, portee: 220, recul: 0.0022, auto: true, rotor: true, pied: true, vise: 60, fleur: 0.0009, serre: 0.6, motif: [0.6, -0.6, 0.4, -0.5], son: { f: 1700, d: 0.08, v: 0.5, grave: 120, clic: 3000 } },
  { nom: "Grenades", chargeur: 5, cadence: 0.95, recharge: 1.2, jet: true, recul: 0 },
  { nom: "Cocktails Molotov", chargeur: 4, cadence: 0.95, recharge: 1.2, jet: true, feu: true, recul: 0 },
  { nom: "Bazooka", chargeur: 1, cadence: 0.5, recharge: 2.6, portee: 400, recul: 0.05, pied: true, vise: 48, fusee: { vit: 48 }, motif: [0.4], son: { f: 600, d: 0.6, v: 0.9, grave: 50, clic: 900 } },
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
  char: [
    { nom: "Obus explosif", chargeur: 1, cadence: 0.4, recharge: 2.6, recul: 0, vise: 20, disp: 0.0012, fusee: { vit: 240, R: 9, F: 1.8, perce: 260 }, son: { f: 420, d: 0.9, v: 1, grave: 36, clic: 700 } },
    { nom: "Mitrailleuse", chargeur: 200, cadence: 0.07, recharge: 4, disp: 0.0045, degats: 15, portee: 500, recul: 0, auto: true, vise: 28, son: { f: 1700, d: 0.12, v: 0.5, grave: 110, clic: 2600 } },
  ],
  blinde: [
    { nom: "Canon de 25 mm", chargeur: 60, cadence: 0.13, recharge: 3.5, disp: 0.003, degats: 38, perce: true, portee: 700, recul: 0, auto: true, vise: 24, son: { f: 1100, d: 0.2, v: 0.75, grave: 70, clic: 1500 } },
    { nom: "Missiles antichars", chargeur: 2, cadence: 1.2, recharge: 9, recul: 0, vise: 24, fusee: { vit: 110, R: 9, F: 1.8, perce: 340, virage: 1.8, guide: 900, cone: 0.16 }, son: { f: 500, d: 0.8, v: 0.8, grave: 50, clic: 900 } },
  ],
  jeeparmee: [
    { nom: "Mitrailleuse lourde", chargeur: 150, cadence: 0.085, recharge: 3.5, disp: 0.005, degats: 24, portee: 600, recul: 0, auto: true, vise: 32, son: { f: 1300, d: 0.16, v: 0.65, grave: 85, clic: 2000 } },
    { nom: "Lance-grenades", chargeur: 24, cadence: 0.28, recharge: 5, disp: 0.008, recul: 0, auto: true, vise: 32, fusee: { vit: 120, R: 6, F: 0.9 }, son: { f: 700, d: 0.25, v: 0.6, grave: 80, clic: 1400 } },
  ],
  vbl: [
    { nom: "Mitrailleuse lourde", chargeur: 200, cadence: 0.08, recharge: 3.5, disp: 0.004, degats: 26, portee: 650, recul: 0, auto: true, vise: 28, son: { f: 1300, d: 0.16, v: 0.65, grave: 85, clic: 2000 } },
    { nom: "Missile antichar", chargeur: 1, cadence: 1, recharge: 6, recul: 0, vise: 24, fusee: { vit: 110, R: 9, F: 1.8, perce: 340, virage: 1.8, guide: 1200, cone: 0.16 }, son: { f: 500, d: 0.8, v: 0.8, grave: 50, clic: 900 } },
  ],
  cuirasse: [
    { nom: "Artillerie lourde", chargeur: 2, cadence: 0.7, recharge: 4, disp: 0.002, recul: 0, vise: 14, fusee: { vit: 300, R: 16, F: 2.6, perce: 420 }, son: { f: 300, d: 1.2, v: 1, grave: 28, clic: 500 } },
    { nom: "Missiles guidés", chargeur: 8, cadence: 1, recharge: 9, recul: 0, vise: 20, fusee: { vit: 230, R: 14, F: 2.4, perce: 360, virage: 1.8, guide: 3000, cone: 0.35 }, son: { f: 450, d: 0.9, v: 0.8, grave: 45, clic: 800 } },
    { nom: "Canon antiaérien", chargeur: 200, cadence: 0.06, recharge: 4, disp: 0.005, degats: 30, perce: true, portee: 1200, recul: 0, auto: true, vise: 24, son: { f: 1000, d: 0.14, v: 0.6, grave: 90, clic: 1800 } },
    { nom: "Torpilles", chargeur: 4, cadence: 1.2, recharge: 9, recul: 0, vise: 24, fusee: { torpille: true, vit: 34, R: 12, F: 2.6, perce: 900, virage: 0.5, guide: 1200, cone: 0.5, vie: 40 }, son: { f: 350, d: 0.7, v: 0.6, grave: 60, clic: 500 } },
  ],
  sousmarin: [
    { nom: "Torpilles", chargeur: 6, cadence: 1, recharge: 8, recul: 0, vise: 20, fusee: { torpille: true, vit: 38, R: 12, F: 2.6, perce: 900, virage: 0.6, guide: 1500, cone: 0.5, vie: 40 }, son: { f: 350, d: 0.7, v: 0.6, grave: 60, clic: 500 } },
    { nom: "Missiles guidés", chargeur: 4, cadence: 1.2, recharge: 10, recul: 0, vise: 20, fusee: { vit: 230, R: 16, F: 2.8, perce: 420, virage: 1.8, guide: 3000, cone: 0.4 }, son: { f: 420, d: 1, v: 0.8, grave: 42, clic: 700 } },
    { nom: "Canon de pont", chargeur: 12, cadence: 0.5, recharge: 4, disp: 0.003, recul: 0, vise: 24, fusee: { vit: 260, R: 7, F: 1.2, perce: 120 }, son: { f: 600, d: 0.5, v: 0.8, grave: 55, clic: 1000 } },
  ],
  chasseurancien: [
    { nom: "Canons d'aile", chargeur: 240, cadence: 0.05, recharge: 4, disp: 0.006, degats: 26, portee: 900, recul: 0, auto: true, cone: 0.06, son: [1000, 0.12, 0.6] },
    { nom: "Roquettes", chargeur: 8, cadence: 0.25, recharge: 7, disp: 0.01, recul: 0, auto: true, fusee: { vit: 260, R: 8 }, son: [600, 0.4, 0.5] },
    { nom: "Bombes", chargeur: 2, cadence: 0.5, recharge: 9, recul: 0, fusee: { chute: true, R: 16, F: 2.8, perce: 400, vie: 40 }, son: [300, 0.2, 0.3] },
  ],
  avionappui: [
    { nom: "Canon rotatif", chargeur: 300, cadence: 0.035, recharge: 5, disp: 0.006, degats: 42, perce: true, portee: 1300, recul: 0, auto: true, cone: 0.06, son: [500, 0.14, 0.8] },
    { nom: "Missiles air-sol", chargeur: 6, cadence: 0.9, recharge: 8, recul: 0, fusee: { vit: 200, R: 12, F: 2.4, perce: 340, virage: 1.8, guide: 2500, cone: 0.4 }, son: [450, 0.9, 0.7] },
    { nom: "Bombes", chargeur: 8, cadence: 0.22, recharge: 10, recul: 0, auto: true, fusee: { chute: true, R: 15, F: 2.6, perce: 400, vie: 40 }, son: [300, 0.2, 0.3] },
  ],
  avionradar: [
    { nom: "Missiles guidés", chargeur: 6, cadence: 0.9, recharge: 8, recul: 0, fusee: { vit: 260, R: 13, F: 2.4, perce: 300, virage: 2.4, guide: 5000, cone: 0.8 }, son: [450, 0.9, 0.7] },
    { nom: "Mitrailleuses", chargeur: 200, cadence: 0.07, recharge: 4, disp: 0.008, degats: 16, portee: 700, recul: 0, auto: true, cone: 0.12, son: [1500, 0.1, 0.5] },
  ],
  intercepteur: [
    { nom: "Canon de 30 mm", chargeur: 160, cadence: 0.045, recharge: 4, disp: 0.004, degats: 38, portee: 1400, recul: 0, auto: true, cone: 0.06, son: [700, 0.12, 0.6] },
    { nom: "Missiles guidés", chargeur: 8, cadence: 0.7, recharge: 8, recul: 0, fusee: { vit: 340, R: 14, F: 2.4, perce: 300, virage: 2, guide: 4000, cone: 0.4 }, son: [450, 0.9, 0.7] },
    { nom: "Roquettes", chargeur: 24, cadence: 0.12, recharge: 7, disp: 0.012, recul: 0, auto: true, fusee: { vit: 300, R: 8 }, son: [600, 0.4, 0.5] },
  ],
  drone: [
    { nom: "Charges largables", chargeur: 6, cadence: 0.5, recharge: 5, recul: 0, fusee: { chute: true, R: 8, F: 1.6, perce: 220, vie: 20 }, son: [900, 0.12, 0.3] },
    { nom: "Mitrailleuse légère", chargeur: 120, cadence: 0.08, recharge: 3, disp: 0.008, degats: 12, portee: 250, recul: 0, auto: true, cone: 0.2, son: [1900, 0.09, 0.4] },
  ],
};
BORD.helicombat = BORD.helico.map((a) => ({ ...a }));
for (const a of [...ARMES, ...Object.values(BORD).flat()]) a.reste = a.chargeur;
const TOUCHES = ["Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0", "Minus"];
const PISTOLET = ARMES[2], FUSIL = ARMES[5];
const HAUTEURS = { jeeparmee: 1.8, camion: 3, vsav: 2.65, van: 2.05, fourgonnette: 1.95, tracteur: 2.6, velo: 1.7, montgolfiere: 18, gabare: 2.5, fourgon: 2.4, crs: 2.4, fourgonpolice: 2.4, quatrelle: 1.8, vbl: 2, blinde: 2.9, char: 2.4, drone: 0.4, helicombat: 4, monstertruck: 3.3, bus: 3.2, moissonneuse: 3.6, bulldozer: 3, grandechelle: 3.3, soucoupe: 2.7, formule1: 1.1, kart: 1 };
const PV = { jeeparmee: 170, cuirasse: 3200, sousmarin: 1800, paquebot: 2600, porteconteneurs: 2600, yacht: 320, remorqueur: 600, troismats: 500, chalutier: 260, chasseurancien: 190, avionappui: 460, avionradar: 260, intercepteur: 260, avionligne: 420, supersonique: 420, velo: 25, camion: 170, tracteur: 150, vsav: 140, police: 110, gendarmerie: 110, fourgon: 170, crs: 170, fourgonpolice: 170, municipale: 110, vbl: 260, blinde: 420, char: 800, helicombat: 260, drone: 22 };
const hasard = (l) => l[Math.floor(Math.random() * l.length)];
const _w = new THREE.Vector3(), _d = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, -1), _v = new THREE.Vector3();
const BRULE = new THREE.MeshLambertMaterial({ color: 0x17140f });

export class Armes {
  constructor(vie, camera) {
    Object.assign(this, { vie, camera, scene: vie.scene, i: 0, attente: 0, rech: 0, sante: 100, gilet: 0, repos: 0, dernierTir: -1e9, vu: 0, tenu: false });
    this.j = 0; this.jets = []; this.feux = []; this.zoom = false;
    this.hostiles = new Hostiles(this);
    this.nuages = []; this.fusees = []; this.boules = []; this.epaves = [];
    this.fumee = new Poussiere(this.scene, 1100);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.mains = new MainsPeintes(() => this.jour ?? 1);
    // trous laissés par les balles : les plus anciens sont repris
    const trou = document.createElement("canvas"); trou.width = trou.height = 64; const gt = trou.getContext("2d");
    for (let k = 0; k < 26; k++) { const a = Math.random() * 6.283, r = 9 + Math.random() * 18; gt.fillStyle = `rgba(${k % 2 ? "225,215,195" : "60,52,44"},${0.12 + Math.random() * 0.2})`; gt.beginPath(); gt.arc(32 + Math.cos(a) * r * 0.6, 32 + Math.sin(a) * r * 0.6, 3 + Math.random() * 7, 0, 7); gt.fill(); }
    { const q = gt.createRadialGradient(32, 32, 0, 32, 32, 13); q.addColorStop(0, "rgba(8,7,6,1)"); q.addColorStop(0.55, "rgba(20,17,14,.95)"); q.addColorStop(1, "rgba(30,26,22,0)"); gt.fillStyle = q; gt.fillRect(0, 0, 64, 64); }
    const matT = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(trou), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), geoT = new THREE.PlaneGeometry(0.16, 0.16);
    this.trous = Array.from({ length: 40 }, () => { const m = new THREE.Mesh(geoT, matT); m.visible = false; this.scene.add(m); return m; }); this.nT = 0;
    this.floraison = 0; this.rafale = 0; this.reste = [0, 0]; this.lances = [];
    const jaune = new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0.8 }), fil = new THREE.BoxGeometry(0.025, 0.025, 1);
    this.traits = Array.from({ length: 16 }, () => { const m = new THREE.Mesh(fil, jaune); m.visible = false; m.frustumCulled = false; this.scene.add(m); return { m, t: 0 }; });
    this.eclair = new THREE.Mesh(new THREE.OctahedronGeometry(0.07), new THREE.MeshBasicMaterial({ color: 0xffd060 })); this.eclair.visible = false; this.scene.add(this.eclair);
    this.geoFusee = new Forme().tube(0.05, 0.05, 0.5, K, { rx: Math.PI / 2 }, 8).geometrie(); this.matFusee = mat;
    this.geoBoule = new THREE.IcosahedronGeometry(1, 2);
    const el = (id) => document.getElementById(id);
    this.ui = { arme: el("arme"), viseur: el("viseur"), degats: el("degats"), vie: el("vie-j"), engin: el("vie-e"), ligneEngin: el("ligne-engin"), gilet: el("vie-g"), ligneGilet: el("ligne-gilet"), trousses: el("trousses") };
    this.vieil = {};
    const R = this.reticule = document.createElement("div"); R.id = "reticule"; R.innerHTML = "<i></i><i></i><i></i><i></i><b></b><svg viewBox='-20 -20 40 40'><path d='M-14-14l8 8M14-14l-8 8M-14 14l8-8M14 14l-8-8'/></svg><span></span>"; document.body.append(R);
    this.traitsR = [...R.querySelectorAll("i")]; this.marque = R.querySelector("svg"); this.metres = R.querySelector("span");
    const libre = () => !el("carte").classList.contains("vu");
    addEventListener("keydown", (e) => { const n = TOUCHES.indexOf(e.code); if (n >= 0 && !e.repeat && libre()) this.choisir(n); });
    addEventListener("keydown", (e) => { if (e.code === "KeyR" && !e.repeat && libre() && this.J.mode === "pied") this.recharger(this.arme); });
    addEventListener("keydown", (e) => { if (e.code === "KeyC" && !e.repeat && libre()) this.contre(); });
    addEventListener("wheel", (e) => { const B = this.J.mode === "vehicule" && this.bord; if (B && libre() && document.pointerLockElement === document.body) this.choisir((this.j + 1) % B.length); }, { passive: true });
    addEventListener("mousedown", (e) => { if (e.button === 2 && document.pointerLockElement === document.body) this.zoom = true;
      if (e.button === 0 && document.pointerLockElement === document.body) { this.tenu = true; this.tirer(); } });
    addEventListener("mouseup", (e) => { if (e.button === 2) this.zoom = false; else this.tenu = false; });
    addEventListener("contextmenu", (e) => { if (document.pointerLockElement === document.body) e.preventDefault(); });
    addEventListener("blur", () => { this.tenu = false; });
    addEventListener("wheel", (e) => { if (this.J.mode === "pied" && libre() && document.pointerLockElement === document.body) this.choisir((this.i + (e.deltaY > 0 ? 1 : ARMES.length - 1)) % ARMES.length); }, { passive: true });
  }
  get J() { return this.vie.joueur; }
  get nombre() { return ARMES.length; }
  // armement de bord du véhicule conduit, s'il en a un
  get bord() { const J = this.J; return J.attente ? null : J.mode === "avion" ? (J.avion.crash ? null : BORD.avion) : J.mode === "helico" ? (J.helico.crash ? null : BORD.helico) : J.mode === "vehicule" ? BORD[J.vehicule.type] || null : null; }
  // engin à tourelle conduit par le joueur
  get tourelle() { const J = this.J; return J.mode === "vehicule" && J.vehicule.tourelle && !J.attente ? J.vehicule : null; }
  // appareil armé pris au garage (chasseur, avion d'appui, hélicoptère de combat, drone…)
  get aile() { const J = this.J; return J.mode === "vehicule" && J.vehicule.f.vol && !J.attente && BORD[J.vehicule.type] ? J.vehicule : null; }
  // axe de tir : le nez de l'avion ; un hélicoptère tire où l'on regarde
  axe(V) {
    if (V.f.vol === "helico") { const J = this.J, c = V.cap + (J.regard || 0), t = (J.tangage || 0) - 0.06; return [Math.sin(c) * Math.cos(t), Math.cos(c) * Math.cos(t), Math.sin(t)]; }
    _d.set(0, 0, -1).applyEuler(V.objet.rotation); return [_d.x, -_d.z, _d.y];
  }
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
    if (B) { if (i >= B.length) return; if (i === this.j) return this.recharger(B[i]); const t = performance.now(), av = B[this.j % B.length], n = B[i]; if (this.rech > 0) av.pret = t + this.rech * 1000;       // l'arme quittée continue de se recharger
      this.j = i; this.rech = n.pret > t ? (n.pret - t) / 1000 : 0; if (n.pret && n.pret <= t) n.reste = n.chargeur; n.pret = 0; this.attente = 0.2; return; }
    if (i === this.i) return this.recharger(ARMES[i]);
    this.i = i; this.rech = 0; this.attente = 0.25;
    if ((ARMES[i].pied || (ARMES[i].melee && i)) && this.J.mode !== "pied") this.vie.infos.toast(`${ARMES[i].nom} : à pied seulement`);
  }
  remplir() { for (const a of ARMES) { a.reste = a.chargeur; a.pret = 0; } this.rech = 0; }
  // coup de feu d'un autre joueur, selon la distance
  entendre(i, d) { const a = i >= 20 ? BORD.char[(i - 20) % 2] : ARMES[i], s = a && a.son; if (s) this.bruit([s.f, s.d, s.v], d); }
  recharger(a) { if (a && a.chargeur && a.reste < a.chargeur && this.rech <= 0) { this.rech = a.recharge; this.finRech = 0; } }

  // contre-mesures (C) : fumigènes pour un blindé, leurres pour un appareil ; trois charges qui se refont
  contre() {
    const J = this.J, V = this.tourelle; if (!this.bord || (this.contres ?? 3) < 1 || this.tContre > 0) return;
    this.contres = (this.contres ?? 3) - 1; this.tContre = 0.8; this.son("culasse");
    if (V) { for (const e of [-0.75, -0.25, 0.25, 0.75, Math.PI]) { const a = V.visAz + e, r = e === Math.PI ? 1 : Math.max(11, V.f.L + 5); this.nuage(J.x + Math.sin(a) * r, J.y + Math.cos(a) * r, J.z + 1.5, 7.5); } }
    else { for (let k = 0; k < 26; k++) { const a = Math.random() * 6.283, E = J.engin().v; this.fumee.emettre(J.x, J.z - 1, -J.y, E.x * 0.6 + Math.cos(a) * 9, -4 - Math.random() * 6, E.z * 0.6 + Math.sin(a) * 9, [1, 0.8, 0.4]); } }
    for (const f of this.fusees) if (!f.moi && f.cible === J && Math.random() < 0.9) f.cible = V ? null : { x: J.x + (Math.random() - 0.5) * 30, y: J.y + (Math.random() - 0.5) * 30, z: J.z - 45 };
  }
  nuage(x, y, z, r) { this.nuages.push({ x, y, z, r, t: 13 }); if (!this.brume) { this.brume = new Poussiere(this.scene, 420); this.brume.points.material.size = 9; this.brume.points.material.opacity = 0.8; } }
  // un nuage coupe-t-il la ligne entre deux points ?
  masque(a, b) {
    for (const n of this.nuages) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1, k = Math.max(0, Math.min(1, ((n.x - a[0]) * d[0] + (n.y - a[1]) * d[1] + (n.z - a[2]) * d[2]) / L)); if (Math.hypot(a[0] + d[0] * k - n.x, a[1] + d[1] * k - n.y, a[2] + d[2] * k - n.z) < n.r * Math.min(1, (13.6 - n.t) * 1.2, n.t * 0.5)) return true; }
    return false;
  }
  // blindage : ce qui passe selon la face touchée (avant épais, arrière mince) ; les balles ordinaires ricochent
  blindage(v, x, y, leger = false) {
    if (v && (v.type === "cuirasse" || v.type === "sousmarin")) return leger ? 0.12 : 1;
    if (v && v.type === "vbl") return leger ? 0.55 : 1;
    const c = v && v.type === "char", b = v && v.type === "blinde"; if (!c && !b) return 1;
    const a = Math.abs(Math.atan2(Math.sin(Math.atan2(x - v.x, y - v.y) - v.cap), Math.cos(Math.atan2(x - v.x, y - v.y) - v.cap)));
    return (a < 0.7 ? (c ? 0.45 : 0.7) : a > 2.35 ? 1.45 : c ? 0.85 : 1) * (leger ? (c ? 0.07 : 0.35) : 1);
  }
  eclat(p, k = 1) { this.eclair.position.set(p[0], p[2], -p[1]); this.eclair.scale.setScalar(0.8 + k * 1.1); this.eclair.visible = true; this.tEclair = 0.06; for (let n = 0; n < 8 * k; n++) { const a = Math.random() * 6.283; this.fumee.emettre(p[0], p[2], -p[1], Math.cos(a) * 3, 0.6 + Math.random(), Math.sin(a) * 3, [0.72, 0.7, 0.66]); } }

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
      const mi = [-v.f.l, -v.f.L, 0], ma = [v.f.l, v.f.L, HAUTEURS[v.type] || v.f.hauteur || 1.5]; let a = 0, b = t;
      for (let k = 0; k < 3 && a <= b; k++) {
        if (Math.abs(q[k]) < 1e-9) { if (p[k] < mi[k] || p[k] > ma[k]) a = Infinity; continue; }
        const u = (mi[k] - p[k]) / q[k], w = (ma[k] - p[k]) / q[k]; a = Math.max(a, Math.min(u, w)); b = Math.min(b, Math.max(u, w));
      }
      if (a <= b) { t = a; quoi = "vehicule"; cible = v; }
    }
    if (!sauf && this.combat && this.combat.actif) { const r = this.combat.ligne(o, d, t); if (r) { t = r.t; quoi = "joueur"; cible = r; } }      // combat en ligne
    const M = vie.monde;
    for (let k = Math.min(0.4, t * 0.5), saut = 0; k < t; k += 0.5 + saut) {
      const x = o[0] + d[0] * k, y = o[1] + d[1] * k, z = o[2] + d[2] * k, s = M.marche(x, y);
      if (Number.isNaN(s)) { t = k; quoi = null; cible = null; break; }
      saut = Math.max(0, (z - s - 27) * 0.7);           // loin au-dessus du relief : on avance plus vite
      if (z < s || (z < s + 25 && M.dedansBatiment(x, y, z)) || (z < s + 3 && M.arbresPres(x, y).some(([ax, ay, r]) => Math.hypot(ax - x, ay - y) < r))) {
        // on resserre entre le dernier point libre et le premier point plein
        let a = Math.max(0, k - 0.5 - saut), b = k; for (let n = 0; n < 7; n++) { const q = (a + b) / 2, X = o[0] + d[0] * q, Y = o[1] + d[1] * q, Z = o[2] + d[2] * q; if (Z < M.marche(X, Y) || M.dedansBatiment(X, Y, Z)) b = q; else a = q; }
        t = Math.min(t, a); quoi = "decor"; cible = null; break;
      }
    }
    return { t, quoi, cible, p: [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t] };
  }

  // cible la plus proche de l'axe de tir, dans un cône
  viser(o, d, cone, portee, flotte = false) {
    let m = cone, c = null;
    for (const v of [...this.vie.gens.filter((g) => (g.service || g.combat) && !g.sol && !g.moi), ...this.vie.vehicules.filter((v) => v !== this.J.vehicule && !v.epave), ...(this.combat ? this.combat.cibles() : [])]) {
      if (flotte && (!v.f || v.f.milieu !== "eau")) continue;
      if (v.immersion > CACHE) continue;
      const x = v.x - o[0], y = v.y - o[1], z = (flotte ? o[2] : v.z + 1) - o[2], L = Math.hypot(x, y, z); if (L < 3 || L > portee) continue;
      let e = Math.acos(Math.min(1, (x * d[0] + y * d[1] + z * d[2]) / L)); if (v.f && v.f.service) e *= 0.6;
      if (e < m) { m = e; c = { v, d: [x / L, y / L, z / L] }; }
    }
    return c;
  }
  visee(a) {
    const J = this.J, c = this.camera.position, V = this.tourelle; let o = [c.x, -c.z, c.y], d;
    if (V) {                                              // si le tube traverse un mur, l'obus part de la tourelle et frappe ce mur
      const b = V.bouche(), q = V.direction(), L = V.f.tourelle.long, r0 = [b[0] - q[0] * L, b[1] - q[1] * L, b[2] - q[2] * L], r = this.ligne(r0, q, L, V), k = r.quoi === "decor" ? Math.max(0, r.t - 0.4) : L;
      return [r0.map((e, i) => e + q[i] * k), this.disperser(q, a.disp)];
    }          // le coup part où le canon pointe vraiment
    const W = this.aile;
    if (W) {
      d = this.axe(W); const L = W.f.L + 1; o = [W.x + d[0] * L, W.y + d[1] * L, W.z + Math.max(0.3, (W.f.hauteur || W.f.haut * 0.5) * 0.3) + d[2] * L];
      const q = a.cone && this.viser(o, d, a.cone, a.portee || 900); if (q) d = q.d;
    } else if (J.mode === "avion" || J.mode === "helico") {
      const E = J.engin(), v = E.axes().av; d = [v.x, -v.z, v.y]; o = [E.x + d[0] * 7, E.y + d[1] * 7, E.z + d[2] * 7 - 0.6];
      const q = a.cone && this.viser(o, d, a.cone, a.portee || 900); if (q) d = q.d;
    } else {
      this.camera.getWorldDirection(_d); d = [_d.x, -_d.z, _d.y];
      if (J.mode !== "pied") {           // par la fenêtre ou de la tourelle : tir à plat, attiré par la cible la plus proche de l'axe
        o = [J.x, J.y, J.z + (this.bord ? 2.1 : 1.3)];
        const n = Math.hypot(d[0], d[1]) || 1; d = [d[0] / n, d[1] / n, 0];
        const q = this.viser(o, d, 0.24, 140); if (q) d = q.d;
      }
    }
    return [o, a.plombs ? d : this.disperser(d, J.mode === "pied" && !this.bord ? this.ecart(a) : a.disp)];
  }
  // dispersion du moment : posture, mouvement, rafale ; divisée par quatre en visant
  ecart(a) {
    const J = this.J, V = this.mains.vise, m = Math.min(1, (this.allure || 0) / 7), s = a.serre ?? 0.22;
    return ((a.disp || 0) * (1 + m * 0.9 + (J.auSol ? 0 : 1.8)) + this.floraison) * (1 - V * (1 - s));
  }
  disperser(d, e = 0) { d = d.map((q) => q + (Math.random() - 0.5) * 2 * e); const L = Math.hypot(...d); return d.map((q) => q / L); }

  tirer() {
    if (this.combat && this.combat.mort) return false;
    const a = this.arme, J = this.J, pied = J.mode === "pied" && !this.bord, M = this.mains;
    if (a && a.fusee && a.fusee.chute && J.vehicule.auSol) { if (!(this.attente > 0)) this.vie.infos.toast("Bombes : décollez d'abord"); this.attente = 0.5; return false; }
    if (a && a.parCartouche && this.rech > 0 && a.reste > 0) { this.rech = 0; this.finRech = 0; this.attente = Math.max(this.attente, 0.12); return false; }      // on interrompt le remplissage
    if (!a || this.attente > 0 || this.rech > 0 || (pied && (M.i !== this.i || M.leve < 0.75))) return false;
    if (a.rotor && M.vTour < 24) return false;                       // les canons doivent d'abord prendre leur élan
    if (a.chargeur && a.reste <= 0) { this.recharger(a); if (pied) this.son("vide"); this.attente = 0.25; return false; }
    const sub = J.mode === "vehicule" && J.vehicule.immersion > 2;      // sous l'eau : torpilles et missiles seulement
    if (sub && a.fusee && !a.fusee.torpille && !a.fusee.guide) { this.vie.infos.toast("Canon de pont : remontez d'abord (Maj)"); this.attente = 0.5; return false; }
    if (a.chargeur) a.reste--;
    // en rafale, le temps en trop est reporté : même cadence à 10 qu'à 60 images par seconde
    this.attente = (a.auto && this.tenu && this.rafale > 0 ? Math.max(this.attente, -0.1) : 0) + a.cadence;
    if (a.jet) { this.lances.push({ a, t: 0 }); return true; }          // le bras s'arme, le projectile part au bout du geste
    const [o, d] = this.visee(a);
    if (pied) M.feu(this.i, a);
    if (a.melee) {
      const r = this.ligne(o, d, a.melee);
      this.son("fouet"); if (r.quoi) this.bruit([a.poing ? 300 : 500, 0.12, 0.5], 0);
      if (r.quoi === "pnj") { this.toucher(r.cible, a.degats, d, true, a.poing ? 0.4 : 0.8); this.marquer(false); }
      else if (r.quoi === "vehicule") this.abimer(r.cible, a.poing ? 1 : 6, true);
      else if (r.quoi === "joueur") { this.combat.toucher(r.cible.a, a.degats * 1.6, this.i); this.marquer(false); }
      return true;
    }
    if (pied) M.bouche(this.camera, _v); else _v.set(o[0] + d[0] * 1.2, o[2], -(o[1] + d[1] * 1.2));
    const b = _v.clone(), de = [b.x, -b.z, b.y];
    this.dernierTir = performance.now(); if (!pied) { this.eclair.position.copy(b); this.eclair.visible = true; this.tEclair = 0.05; const V = this.tourelle; if (V && !(a.fusee && a.fusee.torpille)) { V.reculer(a.fusee ? 1 : a.perce ? 0.12 : 0.02); this.eclat(o, a.fusee ? 1.8 : 0.5); } else { this.eclair.scale.setScalar(1); if (a.fusee && (a.fusee.torpille || a.fusee.chute)) this.eclair.visible = false; } }
    if (a.son.f) this.son("coup", a.son); else this.bruit(a.son, 0);
    // recul : le motif est le même à chaque rafale, il s'apprend et se compense
    const m = a.motif ? a.motif[Math.min(this.rafale, 99) % a.motif.length] : 0, k = pied ? 1 - 0.3 * M.vise : 1, rv = a.recul * k * (this.rafale === 0 ? 1.25 : 1), rl = a.recul * 0.55 * m * k;
    J.tangage = Math.min(1.45, J.tangage + rv); if (pied) { J.cap += rl; this.reste[0] += rv * 0.75; this.reste[1] += rl * 0.75; this.rafale++; this.floraison = Math.min((a.fleur || 0) * 6, this.floraison + (a.fleur || 0)); }
    if (a.fusee) {
      const V = J.mode === "vehicule" ? J.vehicule : null, T = a.fusee.torpille, W = this.aile; let vit = a.fusee.vit, dir = d;
      if (T) {                          // la torpille part de l'étrave, dans la direction visée, et file à la surface
        const n = Math.hypot(d[0], d[1]) || 1, r = V.f.L + 3; dir = [d[0] / n, d[1] / n, 0]; de[0] = V.x + dir[0] * r; de[1] = V.y + dir[1] * r; de[2] = this.vie.monde.niveauEau(de[0], de[1]) + 0.35;
        if (Number.isNaN(de[2])) { a.reste++; this.vie.infos.toast("Pas assez d'eau devant pour une torpille"); return false; }
      } else if (a.fusee.chute) {       // la bombe garde l'élan de l'appareil
        const v = [V.v.x, -V.v.z, V.v.y], n = Math.hypot(...v); vit = Math.max(0.5, n); dir = n > 0.5 ? v.map((q) => q / n) : [0, 0, -1]; de[0] = V.x; de[1] = V.y; de[2] = V.z - 0.8;
      } else if (W) vit += Math.max(0, W.u);
      if (sub && !T) { de[0] = V.x; de[1] = V.y; de[2] = V.z + V.immersion + 2; dir = this.disperser([d[0], d[1], Math.max(d[2], 0.05)]); }      // le missile perce la surface
      const g = a.fusee.guide && this.viser(T ? de : o, dir, a.fusee.cone, a.fusee.guide, !!T);
      if (this.combat) this.combat.tir(this.bord ? 20 + this.j : this.i, de, de.map((q, k) => q + d[k] * 4));
      this.lancer(de, dir, { ...a.fusee, vit, cible: g && g.v, moi: true });
      if (pied) for (let n = 0; n < 14; n++) this.fumee.emettre(b.x - d[0], b.y - d[2], b.z + d[1], -d[0] * 5 + Math.random() - 0.5, Math.random(), d[1] * 5 + Math.random() - 0.5, [0.7, 0.68, 0.65]);
      if (a.fusee.guide) this.vie.infos.toast(g ? `${T ? "Torpille verrouillée" : "Missile verrouillé"} : ${g.v.f ? g.v.f.nom : g.v.metier || g.v.nom}` : T ? "Torpille lancée tout droit" : "Missile tiré sans cible");
    } else {
      let touche = 0;
      for (let n = a.plombs || 1; n--;) {
        const e = a.plombs ? this.disperser(d, pied ? this.ecart(a) : a.disp) : d, r = this.ligne(o, e, a.portee);
        if (!a.plombs || n % 3 === 0) this.tracer(de, r.p);
        if (this.combat && (!a.plombs || n === 0)) this.combat.tir(this.bord ? 20 + this.j : this.i, de, r.p);
        if (r.quoi === "joueur") { this.combat.toucher(r.cible.a, a.degats * (r.cible.tete ? 2 : 1), this.bord ? 20 + this.j : this.i); this.impact(r.p, [1, 0.85, 0.4]); touche = Math.max(touche, 1); }
        if (r.quoi === "pnj") { const g = r.cible, tete = !g.sol && r.p[2] > g.z + g.saut + 1.5 * g.taille, debout = !g.sol; this.toucher(g, a.degats * (tete ? 2 : 1), e, true); if (debout) touche = Math.max(touche, g.sol ? 2 : 1); }
        else if (r.quoi === "vehicule") { const v = r.cible, avant = v.epave; this.abimer(v, a.degats * this.blindage(v, o[0], o[1], !a.perce), true); this.impact(r.p, [1, 0.85, 0.4]); touche = Math.max(touche, v.epave && !avant ? 2 : 1); }
        else if (r.quoi === "decor") { this.impact(r.p, [0.7, 0.66, 0.58]); this.trouer(r.p, e); }
      }
      if (touche) this.marquer(touche === 2);
    }
    this.alerter(J.x, J.y, J.mode === "avion" || this.aile ? 250 : 70);
    return true;
  }
  marquer(fin) { this.tMarque = fin ? 0.32 : 0.16; this.marque.style.stroke = fin ? "#ff4a36" : "#fff"; this.marque.style.transform = `translate(-50%, -50%) scale(${fin ? 1.35 : 1})`; this.son(fin ? "touche2" : "touche"); }
  // marque sur le mur ou au sol, dans le plan de la surface touchée
  trouer(p, d) {
    let n = null, m = 0.6; const [x, y, z] = p;
    for (const b of this.vie.dalles.batimentsPres(x, y)) {
      if (!b.r || (b.faite !== undefined && z > b.faite)) continue;
      for (let i = 0, j = b.r.length - 1; i < b.r.length; j = i++) {
        const [ax, ay] = b.r[j], [bx, by] = b.r[i], L = Math.hypot(bx - ax, by - ay); if (L < 0.05) continue;
        const nx = (by - ay) / L, ny = -(bx - ax) / L, e = (x - ax) * nx + (y - ay) * ny, t = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (L * L);
        if (t > -0.02 && t < 1.02 && Math.abs(e) < m) { m = Math.abs(e); const s = nx * d[0] + ny * d[1] > 0 ? -1 : 1; n = [nx * s, ny * s, 0, x - e * nx, y - e * ny]; }
      }
    }
    const sol = this.vie.monde.marche(x, y); if (!n && Math.abs(z - sol) < 0.35) n = [0, 0, 1, x, y];
    if (!n) return;
    const q = this.trous[this.nT++ % this.trous.length]; q.visible = true; q.position.set(n[3] + n[0] * 0.012, (n[2] ? sol : z) + n[2] * 0.02, -(n[4] + n[1] * 0.012));
    q.quaternion.setFromUnitVectors(_w.set(0, 0, 1), _d.set(n[0], n[2], -n[1])); q.rotateZ(Math.random() * 6.28); q.scale.setScalar(0.75 + Math.random() * 0.6);
  }
  jeter(p, d, a) {
    const m = this.mains.arme(ARMES.indexOf(a)).corps.clone(); m.visible = true; m.traverse((o) => { o.frustumCulled = true; }); this.scene.add(m);
    this.jets.push({ m, p: [...p], v: [d[0] * 17, d[1] * 17, d[2] * 17 + 3.5], t: 0, feu: a.feu, moi: true });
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
      temoin = true; if (this.vie.riposte.coupsDeFeu(g)) continue;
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
    if (g.pv > 0) { g.x += d[0] * 0.15; g.y += d[1] * 0.15; if (moi && this.vie.riposte.agresser(g)) return; if (!g.ordre && !g.panique) { g.panique = { t: 7, x: this.J.x, y: this.J.y }; g.parcours = null; g.avec = null; } return; }
    if (moi && !g.service) this.vie.riposte.temoins(g);
    g.sol = { vx: d[0] * 2, vy: d[1] * 2, vz: 1, h: 0, t: 0 }; g.couche = 0.05; g.parcours = null; g.panique = null; g.garde = true; g.vise = false;
    if (arme) this.vie.soins.laisser(g);
    if (!g.compte) { g.compte = true; g.grave = poids >= 0.5; I.accident(g.x, g.y, g); }
  }
  abimer(v, degats, moi) {
    if (v.epave || (v === this.J.vehicule && this.vie.codes && this.vie.codes.a("immortel"))) return;
    v.pv = (v.pv ?? PV[v.type] ?? 100) - degats;
    if (moi && v.f.service && this.vie.incidents.niveau < 3) this.vie.incidents.violer(0, "attaque d'un véhicule de service");
    if (moi) this.hostiles.provoquer(v);
    if (v.pv <= 0) this.sauter(v, moi);
  }
  sauter(v, moi) {
    if (v.epave) return;
    const vie = this.vie, J = this.J, occupe = v.occupe, [x, y] = v.sortie();
    v.epave = true;
    if (v === J.vehicule) { J.changerMode("pied"); this.blesser(45, true); }
    else if (occupe && v.milieu === "terre") {              // le conducteur est éjecté, sonné
      const g = vie.creerPnj(x, y, v.f.service ? "service" : "promeneur", { garde: true, cap: v.cap, service: !!v.f.service });
      if (g) { if (v.f.service) { g.metier = v.type === "vsav" ? "sapeur-pompier" : ["police", "crs", "fourgonpolice", "municipale"].includes(v.type) ? "policier" : "gendarme"; Object.assign(g.tenue, { haut: 0x1a2036, bas: 0x1a2036, coiffe: "casquette", couvre: 0x14182a, jupe: false }); } this.toucher(g, 999, [Math.random() - 0.5, Math.random() - 0.5, 0], false); }
    }
    Object.assign(v, { occupe: false, route: null, commande: null, urgence: false, mission: false, cible: null, u: 0 });
    if (v.milieu === "terre") {
      v.objet.traverse((o) => { if (o.isMesh) o.material = BRULE; });
      v.objet.updateMatrixWorld(); this.epaves.push({ v, t: 25 });
    } else v.perdu = true;
    this.explosion([v.x, v.y, v.z + 0.6], moi, v);
    if (moi) vie.incidents.violer(v.f.service ? 2 : 1, "véhicule détruit");
  }
  // vue : explosion d'un autre joueur en ligne, seulement à voir et à entendre
  explosion(p, moi, source = null, R = 7.5, F = 1, vue = false) {
    const vie = this.vie, J = this.J, [x, y, z] = p;
    const m = new THREE.Mesh(this.geoBoule, new THREE.MeshBasicMaterial({ color: 0xffa030, transparent: true, depthWrite: false })); m.position.set(x, z, -y); this.scene.add(m); this.boules.push({ m, t: 0, R });
    for (let k = 0; k < 30 + R * 3; k++) { const a = Math.random() * 6.283, u = 2 + Math.random() * 7; this.fumee.emettre(x, z + Math.random(), -y, Math.cos(a) * u, 1 + Math.random() * 6, Math.sin(a) * u, k % 3 ? [0.95, 0.4 + Math.random() * 0.3, 0.1] : [0.16, 0.15, 0.14]); }
    this.bruit([420, 1.1, 1], Math.hypot(x - J.x, y - J.y));
    if (moi && this.combat) this.combat.boum(p, R, F);
    if (vue) return;
    const force = (q) => { const d = Math.hypot(q.x - x, q.y - y, (q.z - z) * 0.7); return d < R ? 1 - d / R : 0; };
    for (const g of [...vie.gens]) { const f = force(g); if (f > 0.05) { const a = Math.atan2(g.x - x, g.y - y); this.toucher(g, 20 + f * 100 * F, [Math.sin(a) * f * 3, Math.cos(a) * f * 3, 0], moi); } }
    for (const v of [...vie.vehicules]) {
      const f = v === source ? 0 : force(v); if (!f) continue;
      const bl = this.blindage(v, x, y);
      if (v === J.vehicule) { this.abimer(v, f * 130 * F * bl, false); continue; }
      if (v.milieu === "terre") { const a = Math.atan2(v.x - x, v.y - y), k = Math.min(11, (f * 9000) / (v.f.masse || 1000)); v.glisse = { x: Math.sin(a) * k, y: Math.cos(a) * k, w: (Math.random() - 0.5) * k * 0.4 }; }
      this.abimer(v, (25 + f * 170 * F) * bl, moi);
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
    const m = new THREE.Mesh(this.geoFusee, this.matFusee); this.scene.add(m); if (o.guide || o.virage || o.chute) m.scale.setScalar(o.torpille ? 4 : o.chute ? 3 : 2.4);
    this.fusees.push({ m, p: [...p], d: [...d], t: 0, ...o });
  }
  majFusee(f, dt) {
    f.t += dt;
    const J = this.J, C = f.cible;
    if (f.virage && C && !(C === J && this.nuages.length && this.masque(f.p, [J.x, J.y, J.z + 1])) && !C.epave && !C.perdu && !C.sol) {         // autoguidage, avec une manœuvrabilité limitée
      const w = [C.x - f.p[0], C.y - f.p[1], C.z + (C === J && J.mode !== "pied" ? 0 : 0.8) - f.p[2]], L = Math.hypot(...w) || 1, a = Math.acos(Math.max(-1, Math.min(1, (w[0] * f.d[0] + w[1] * f.d[1] + w[2] * f.d[2]) / L)));
      const k = a > 1e-3 ? Math.min(1, (f.virage * dt) / a) : 1; f.d = f.d.map((q, i) => q * (1 - k) + (w[i] / L) * k); const n = Math.hypot(...f.d); f.d = f.d.map((q) => q / n);
    }
    if (f.chute) { const v = [f.d[0] * f.vit, f.d[1] * f.vit, f.d[2] * f.vit - 9.81 * dt]; f.vit = Math.hypot(...v); f.d = v.map((q) => q / f.vit); }
    let rive = false;
    if (f.torpille) { const n = this.vie.monde.niveauEau(f.p[0], f.p[1]), k = Math.hypot(f.d[0], f.d[1]) || 1; rive = Number.isNaN(n); if (!rive) f.p[2] = n + 1.1; f.d = [f.d[0] / k, f.d[1] / k, 0]; }
    const pas = f.vit * dt, r = this.ligne(f.p, f.d, pas, f.source || null);
    let fin = rive ? "decor" : r.quoi;
    if (!f.moi && J.mode !== "vol") {             // tir ennemi : passe-t-il au ras du joueur ?
      const w = [J.x - f.p[0], J.y - f.p[1], J.z + 0.9 - f.p[2]], k = Math.max(0, Math.min(r.t, w[0] * f.d[0] + w[1] * f.d[1] + w[2] * f.d[2]));
      if (Math.hypot(w[0] - f.d[0] * k, w[1] - f.d[1] * k, w[2] - f.d[2] * k) < (J.mode === "pied" ? 1 : 4)) { fin = "joueur"; r.p = f.p.map((q, i) => q + f.d[i] * k); }
    }
    f.p = r.p; f.m.position.set(f.p[0], f.p[2] - (f.torpille ? 1 : 0), -f.p[1]); f.m.quaternion.setFromUnitVectors(_z, _v.set(f.d[0], f.d[2], -f.d[1]));
    for (let k = 0; k < (f.vit > 100 ? 2 : 1); k++) this.fumee.emettre(f.p[0] - f.d[0] * pas * k * 0.5, f.p[2] - f.d[2] * pas * k * 0.5, -(f.p[1] - f.d[1] * pas * k * 0.5), 0, 0.2, 0, f.torpille ? [0.95, 0.98, 1] : [0.78, 0.77, 0.75]);
    if (!fin && f.t < (f.vie || 9) && !Number.isNaN(this.vie.monde.marche(f.p[0], f.p[1]))) return true;
    this.scene.remove(f.m); const ox = f.p[0] - f.d[0] * 20, oy = f.p[1] - f.d[1] * 20;
    const perce = f.perce || (r.quoi === "vehicule" && r.cible.f.L > 8 ? 120 * (f.F || 1) : 0);      // grand navire : son centre est trop loin du souffle
    if (perce && r.quoi === "vehicule" && fin !== "joueur") { const v = r.cible, mort = v.epave; this.abimer(v, perce * this.blindage(v, ox, oy), f.moi); if (f.moi) this.marquer(v.epave && !mort); }
    if (f.perce && fin === "joueur" && this.tourelle) { this.abimer(this.tourelle, f.perce * this.blindage(this.tourelle, ox, oy), false); this.vie.incidents.armee.signaler("touche", { x: ox, y: oy }, "", 0.8); }
    this.explosion(f.p, !!f.moi, null, f.R, f.F);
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
    else if (j.moi === false) this.explosion(p, false, null, 7, 0.7); else { this.dernierTir = performance.now(); this.explosion(p, true, null, 8, 1); }
    return false;
  }
  majFeu(f, dt) {
    const [x, y, z] = f.p, J = this.J, R = 3.2;
    for (let k = 0; k < 2; k++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * R; this.fumee.emettre(x + Math.cos(a) * r, z + 0.2, -(y + Math.sin(a) * r), 0, 1.6 + Math.random(), 0, Math.random() < 0.8 ? [1, 0.4 + Math.random() * 0.3, 0.1] : [0.15, 0.14, 0.13]); }
    if ((f.a -= dt) < 0 && !f.vu) {
      f.a = 0.5; if (this.combat) { if (!f.dit) { f.dit = true; this.combat.boum(f.p, R, 1, true); } this.combat.bruler(f.p, R); }
      for (const g of [...this.vie.gens]) if (Math.hypot(g.x - x, g.y - y) < R) this.toucher(g, 9, [0, 0, 0], true);
      for (const v of [...this.vie.vehicules]) if (Math.hypot(v.x - x, v.y - y) < R + v.f.l && Math.abs(v.z - z) < 3) this.abimer(v, 12, true);
      if (J.mode === "pied" && Math.hypot(J.x - x, J.y - y) < R) this.blesser(7);
    }
    return (f.t -= dt) > 0;
  }

  // le véhicule du joueur encaisse ; détruit, il explose
  abimerEngin(n, source = null) {
    const J = this.J; if (J.attente || n <= 0 || (this.vie.codes && this.vie.codes.a("immortel"))) return;
    if (J.mode === "vehicule") return this.abimer(J.vehicule, source ? n * this.blindage(J.vehicule, source.x, source.y, n < 9) : n, false);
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
    if (this.combat && this.combat.actif) return this.combat.subir(n);      // combat en ligne : la vie est tenue par le serveur
    if (this.vie.codes && this.vie.codes.a("immortel")) return;
    const C = this.vie.cinema; if (this.J.attente || n <= 0 || (C && C.actif)) return;
    if (!direct && this.gilet > 0) { const a = Math.min(this.gilet, n * 0.75); this.gilet -= a; n -= a; }
    this.sante -= n; this.repos = 6; this.ui.degats.style.opacity = Math.min(1, 0.35 + n / 60);
    const qui = this.agresseur; this.agresseur = null; if (this.sante > 0) return;
    const J = this.J, h = this.vie.incidents.proche("hopitaux", J.x, J.y), S = this.vie.incidents.niveau ? this.vie.incidents.service().corps : null;
    this.sante = 100; this.gilet = 0; this.i = 0; this.tenu = false; this.dernierTir = -1e9;
    if (J.mode !== "pied") J.changerMode("pied");
    this.vie.riposte.toutCesser();
    const partir = () => { this.vie.incidents.lever(); if (!h) return null; J.allerA(h[1], h[2]); return [h[1], h[2]]; }, cause = qui ? `Mis au tapis par ${qui.nom}, ${qui.metier}` : S ? `Neutralisé par ${S}` : "Blessé";
    const k = this.vie.incidents.proche("casernes", J.x, J.y);
    if (C) C.mort({ cause, hopital: h && `Soigné : ${h[0]}`, caserne: k ? k[0] : "Les pompiers" }, partir); else partir();
  }

  // ---------------------------------------------------------------- tir d'un agent (appelé par incidents.js, toutes les images)
  voit(g) {
    if (this.hostiles.plonge()) return false;      // sous-marin en plongée
    const J = this.J, o = [g.x, g.y, g.z + 1.5], d = [J.x - o[0], J.y - o[1], J.z + 1.2 - o[2]], L = Math.hypot(...d), u = d.map((q) => q / L), M = this.vie.monde; if (this.nuages.length && this.masque(o, [J.x, J.y, J.z + 1.2])) return false;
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
    if (this.vie.incidents.armee) this.vie.incidents.armee.signaler("touche", g, "", 0.45, false);
    if (J.mode !== "pied") this.abimerEngin(7, g);
    if (J.mode === "avion" || J.mode === "helico" || this.tourelle || this.aile) return;
    this.blesser(J.mode === "pied" ? 9 : 4);
  }

  bruit(s, d) {
    const [f, duree, vol] = Array.isArray(s) ? s : [s.f, s.d, s.v];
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

  // sons de l'arme en main : coup = claquement + corps grave + mécanique + écho ; petits bruits de manipulation
  son(quoi, s) {
    if (!this.A) this.bruit([200, 0.01, 0.001], 0);
    const A = this.A; if (!A) return;
    try {
      const T = A.currentTime, alea = 0.94 + Math.random() * 0.12;
      const souffle = (t, f, q, d, v, type = "bandpass") => { const b = A.createBufferSource(), F = A.createBiquadFilter(), g = A.createGain(); b.buffer = this.souffle; F.type = type; F.frequency.value = f * alea; F.Q.value = q; g.gain.setValueAtTime(v, T + t); g.gain.exponentialRampToValueAtTime(0.0004, T + t + d); b.connect(F).connect(g).connect(A.destination); b.start(T + t, Math.random() * 0.4, d); };
      const ton = (t, f0, f1, d, v, type = "sine") => { const o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(f0 * alea, T + t); o.frequency.exponentialRampToValueAtTime(f1, T + t + d); g.gain.setValueAtTime(v, T + t); g.gain.exponentialRampToValueAtTime(0.0004, T + t + d); o.connect(g).connect(A.destination); o.start(T + t); o.stop(T + t + d); };
      if (quoi === "coup") { souffle(0, s.f * 2, 0.4, s.d * 0.35, s.v * 0.5, "highpass"); souffle(0, s.f, 0.6, s.d, s.v * 0.55, "lowpass"); ton(0, s.grave * 2.2, s.grave * 0.45, s.d * 0.9, s.v * 0.6); souffle(0.02, s.clic, 6, 0.04, s.v * 0.14); souffle(0.06, s.f * 0.35, 0.5, 0.35 + s.d * 1.6, s.v * 0.085, "lowpass"); }
      else if (quoi === "touche") ton(0, 1900, 1300, 0.045, 0.09, "triangle"); else if (quoi === "touche2") { ton(0, 1500, 900, 0.06, 0.12, "triangle"); ton(0.06, 2200, 1500, 0.09, 0.12, "triangle"); }
      else if (quoi === "alarme") ton(0, 1250, 1240, 0.05, 0.10, "square"); else if (quoi === "sifflet") ton(0, 2100, 420, 2.8, 0.10, "sine");
      else if (quoi === "fouet") souffle(0, 900, 1.2, 0.16, 0.12);
      else {
        const [f, d, v, n] = { vide: [3600, 0.03, 0.18, 1], sortir: [1400, 0.09, 0.08, 1], chargeur1: [1500, 0.07, 0.16, 1], chargeur: [1000, 0.07, 0.3, 2], culasse: [2300, 0.06, 0.28, 2], cartouche: [1900, 0.05, 0.22, 1], pompe: [900, 0.09, 0.32, 1], pompe2: [1300, 0.08, 0.34, 1], verrou: [2100, 0.06, 0.24, 2], goupille: [4200, 0.05, 0.14, 2] }[quoi] || [1500, 0.05, 0.1, 1];
        for (let k = 0; k < n; k++) souffle(k * 0.045, f * (1 + k * 0.3), 3.5, d, v);
      }
    } catch { /* pas de son disponible */ }
  }

  // ---------------------------------------------------------------- à chaque image
  maj(dt) {
    const J = this.J, a = this.arme, I = this.vie.incidents, duel = !!this.combat && this.combat.actif; if (duel && this.combat.mort) this.tenu = false;
    this.attente -= dt; this.hostiles.maj(dt);
    if (this.finRech > 0) this.finRech -= dt;
    if (this.rech > 0 && (this.rech -= dt) <= 0 && a) {
      if (!a.parCartouche) a.reste = a.chargeur;
      else if (++a.reste < a.chargeur) this.rech = a.recharge; else { this.finRech = 0.3; this.attente = 0.3; this.son("pompe"); }
    }
    if (a && a.chargeur && a.reste <= 0 && this.rech <= 0 && this.attente <= 0 && !this.lances.length) this.recharger(a);
    const B = this.bord; if (B !== this.dernierBord) { this.dernierBord = B; this.j = 0; this.rech = 0; this.tenu = false; }
    if (this.tenu && a && a.auto) for (let n = 0; n < 4 && this.tirer(); n++);
    if ((this.repos -= dt) < 0 && this.sante < 50 && !duel) this.sante = Math.min(50, this.sante + dt * 5);        // au-delà : pharmacie ou trousse
    if (this.ui.degats.style.opacity > 0) this.ui.degats.style.opacity = Math.max(0, this.ui.degats.style.opacity - dt * 1.2);
    // arme en main devant témoin
    if (this.arme_ && J.mode === "pied" && !I.niveau && !duel) {
      const t = this.vie.gens.find((g) => !g.sol && !g.ordre && Math.hypot(g.x - J.x, g.y - J.y) < 18);
      this.vu = t ? this.vu + dt : Math.max(0, this.vu - dt);
      if (this.vu > 4) { this.vu = 0; this.vie.dire(t, "Il a une arme ! Appelez la gendarmerie !".replace("la gendarmerie", I.service().corps)); I.crime("individu armé", 1); }
    }
    const M = this.mains, pied = J.mode === "pied" && !B, manette = this.vie.manette && this.vie.manette.active;
    this.allure = (this.allure || 0) + (Math.hypot(J.x - (this.px ?? J.x), J.y - (this.py ?? J.y)) / Math.max(dt, 0.008) - (this.allure || 0)) * Math.min(1, dt * 10); if (this.allure > 40) this.allure = 0;
    const T = J.touches, lat = (T.has("KeyD") || T.has("ArrowRight") ? 1 : 0) - (T.has("KeyA") || T.has("KeyQ") || T.has("ArrowLeft") ? 1 : 0) || T.dir || 0, maj = T.has("ShiftLeft") || T.has("ShiftRight");
    // le recul se résorbe quand la détente est relâchée
    this.floraison *= Math.exp(-dt * (this.tenu ? 3 : 9)); if (this.attente < -0.12) this.rafale = 0;
    if (!this.tenu || !a || !a.auto) { const k = 1 - Math.exp(-dt * 9), rt = this.reste[0] * k, rc = this.reste[1] * k; J.tangage -= rt; J.cap -= rc; this.reste[0] -= rt; this.reste[1] -= rc; }
    // champ de vision : il suit exactement la montée de l'arme à l'œil
    let but = 70; const TV = this.tourelle; if (TV) { TV.loupe = this.zoom; if (this.zoom || TV.vue === 1) but = this.zoom ? a.vise || 24 : 55; } if (a && !B) { const V = pied ? M.vise * M.vise * (3 - 2 * M.vise) : this.zoom ? 1 : 0; but = 70 + ((a.vise || 60) - 70) * (a.lunette ? Math.max(0, V * 2.2 - 1.2) : V); if (pied && maj && this.allure > 5.5 && !this.zoom) but += 4; }
    const fov = this.camera.fov + (but - this.camera.fov) * Math.min(1, dt * 22);
    if (Math.abs(fov - this.camera.fov) > 0.02) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    // manette : le regard ralentit près d'une cible hostile et la suit doucement en visant
    let frein = 1;
    if (manette && pied && a && !a.melee && !a.jet) {
      this.camera.getWorldDirection(_d); const c = this.camera.position, o = [c.x, -c.z, c.y], q = this.viser(o, [_d.x, -_d.z, _d.y], 0.085, Math.min(a.portee || 200, 160));
      if (q) {
        const dc = Math.atan2(q.d[0], q.d[1]) - J.cap, e = Math.atan2(Math.sin(dc), Math.cos(dc)), h = Math.asin(q.d[2]) - J.tangage, k = this.zoom ? 3.2 : 1.1; frein = this.zoom ? 0.5 : 0.65;
        if (this.vie.manette.bouge || this.allure > 1) { J.cap += e * Math.min(1, dt * k); J.tangage += h * Math.min(1, dt * k * 0.6); }
      }
    }
    J.finesse = (this.camera.fov / 70) * frein;
    // lunette : la visée respire ; Maj (ou clic du stick) retient le souffle quatre secondes
    const lun = !!(a && a.lunette && pied && M.vise > 0.92);
    if (lun) {
      const tient = maj && (this.air_ ?? 4) > 0; this.air_ = Math.max(0, Math.min(4, (this.air_ ?? 4) + (tient ? -dt : dt * 0.8))); const am = (tient ? 0.05 : 1) * 0.0011 * (1 + this.allure), t = performance.now() / 1000;
      J.cap += Math.cos(t * 1.1) * am * dt * 3; J.tangage += Math.cos(t * 1.9 + 1) * am * dt * 3.4;
      if ((this.tMetre = (this.tMetre || 0) - dt) < 0) { this.tMetre = 0.25; this.camera.getWorldDirection(_d); const c = this.camera.position, r = this.ligne([c.x, -c.z, c.y], [_d.x, -_d.z, _d.y], 700); this.metres.textContent = r.quoi ? `${Math.round(Math.hypot(r.p[0] - c.x, r.p[1] + c.z, r.p[2] - c.y))} m` : "—"; }
    }
    // projectiles lancés à la main : ils quittent la main aux trois quarts du geste
    this.lances = this.lances.filter((l) => {
      l.t += dt / 0.62; if (l.t >= 0.74 && !l.parti) { l.parti = true; if (J.mode === "pied" && a === l.a) { const [, d] = this.visee(l.a), c = this.camera.position; this.jeter([c.x + d[0] * 0.5, -c.z + d[1] * 0.5, c.y + 0.08 + d[2] * 0.5], d, l.a); this.son("fouet"); } }
      return l.t < 1 && a === l.a;
    });
    const L0 = this.lances[0];
    M.maj(dt, { i: this.i, visible: pied && !!a && !J.attente && !lun, vise: this.zoom, pas: this.allure, court: maj && this.allure > 4.5, auSol: J.auSol, lateral: lat, dcap: Math.atan2(Math.sin(J.cap - (this.pc ?? J.cap)), Math.cos(J.cap - (this.pc ?? J.cap))), dtang: J.tangage - (this.pt ?? J.tangage),
      rech: a && this.rech > 0 ? 1 - this.rech / a.recharge : -1, finRech: this.finRech || 0, cadence: a ? a.cadence : 1, tenu: this.tenu, vide: !!a && a.reste === 0, lancer: L0 ? L0.t : -1, bruit: (q) => this.son(q) });
    this.px = J.x; this.py = J.y; this.pc = J.cap; this.pt = J.tangage;
    // réticule : l'écart des traits est la dispersion réelle, à l'échelle de l'écran
    const vu = pied && !!a && !a.poing && !lun && M.vise < 0.5 && !J.attente, st = this.reticule.style; st.setProperty("--o", vu ? String(1 - M.vise * 2) : "0");
    if (vu) { const g = Math.round(Math.max(3, (Math.tan(a.melee || a.jet ? 0.006 : this.ecart(a)) / Math.tan((this.camera.fov * Math.PI) / 360)) * innerHeight * 0.5)); if (g !== this.gap) { this.gap = g; st.setProperty("--g", `${g}px`); } }
    this.reticule.className = lun ? "lunette" : ""; this.tMarque = Math.max(0, (this.tMarque || 0) - dt); this.marque.style.opacity = Math.min(1, this.tMarque * 9);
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
    // fumigènes, et recharge des contre-mesures
    if (this.tContre > 0) this.tContre -= dt; if ((this.contres ?? 3) < 3 && (this.tCharge = (this.tCharge ?? 14) - dt) < 0) { this.tCharge = 14; this.contres++; }
    if (this.nuages.length || this.brume) { this.nuages = this.nuages.filter((n) => { n.t -= dt; if (n.t > 1.5) for (let q = dt * 9 + Math.random(); q >= 1; q--) { const b = Math.random() * 6.283, r = Math.sqrt(Math.random()) * n.r * 0.8; this.brume.emettre(n.x + Math.cos(b) * r, n.z + (Math.random() - 0.3) * 3, -(n.y + Math.sin(b) * r), 0.3, 0.25, 0.2, [0.86, 0.86, 0.84]); } return n.t > 0; }); if (this.brume) this.brume.maj(dt * 0.45); }
    // affichage : arme, barres de vie du joueur et de l'engin, viseur dans l'axe de l'appareil
    const U = this.ui, V = this.vieil, poser = (k, v, f) => { if (V[k] !== v) { V[k] = v; f(v); } };
    poser("arme", a ? `${a.nom}${a.chargeur ? ` ${this.rech > 0 ? "recharge…" : `${a.reste}/${a.chargeur}`}` : ""}${B ? ` · ${TV ? "fumigènes" : "leurres"} ${this.contres ?? 3} (C)` : ""}` : "", (t) => { U.arme.textContent = t; });
    poser("vie", Math.ceil(this.sante), (n) => { U.vie.style.width = `${n}%`; U.vie.style.background = n > 55 ? "#5fbf6a" : n > 25 ? "#e0a030" : "#d8402c"; });
    poser("gilet", Math.ceil(this.gilet), (n) => { U.ligneGilet.style.display = n > 0 ? "" : "none"; U.gilet.style.width = `${n}%`; });
    poser("trousses", this.vie.soins.trousses, (n) => { U.trousses.textContent = `Trousses de soins : ${n} (G)`; });
    const e = this.etatEngin; poser("engin", e === null ? -1 : Math.min(100, Math.ceil(e * 100)), (n) => { U.ligneEngin.style.display = n < 0 ? "none" : ""; U.engin.style.width = `${Math.max(0, n)}%`; });
    poser("viseur", TV ? "canon" : lun ? "lunette" : pied ? (a && !a.poing ? "cache" : "") : a ? "arme" : "", (c) => { U.viseur.className = c; });
    let px = 50, py = 50;
    if (J.mode === "avion" || J.mode === "helico") { const E = J.engin(); _v.copy(E.p).addScaledVector(E.axes().av, 500).project(this.camera); if (_v.z < 1) { px = 50 + _v.x * 50; py = 50 - _v.y * 50; } }
    const W = this.aile; if (W) { const d = this.axe(W); _v.set(W.x + d[0] * 500, W.z + 1 + d[2] * 500, -(W.y + d[1] * 500)).project(this.camera); if (_v.z < 1) { px = 50 + _v.x * 50; py = 50 - _v.y * 50; } }
    if (B !== this.bordVu) { this.bordVu = B; J.arme = !!B; if (B && J.mode === "vehicule") { this.j = 0; this.rech = 0; this.vie.infos.toast(`${B.map((q, k) => `${k + 1} ${q.nom}`).join(" · ")} · clic gauche tirer`); } }
    if (TV) {              // croix : ce que l'on regarde ; cercle : là où le canon pointe en ce moment
      const F = TV.f.recul, o = TV.oeil_ || [J.x, J.y, J.z + 3], c = Math.cos(TV.visEl), d = [Math.sin(TV.visAz) * c, Math.cos(TV.visAz) * c, Math.sin(TV.visEl)], av = this.zoom || TV.vue === 1 ? 3 : F + 2;
      if ((this.tRayon = (this.tRayon || 0) - dt) < 0) { this.tRayon = 0.13; const r = this.ligne([o[0] + d[0] * av, o[1] + d[1] * av, o[2] + d[2] * av], d, TV.f.tourelle.portee || 450); this.visDist = av + r.t; this.metres.textContent = r.quoi ? `${Math.round(Math.max(0, r.t + av - F))} m` : "—"; this.metres.style.color = r.quoi === "vehicule" || r.quoi === "pnj" ? "#ff5a40" : "#fff"; }
      TV.visDist += (this.visDist - TV.visDist) * Math.min(1, dt * 9); const b = TV.bouche(), q = TV.direction(), D = Math.max(8, TV.visDist - av * 0.5); _v.set(b[0] + q[0] * D, b[2] + q[2] * D, -(b[1] + q[1] * D)).project(this.camera); if (_v.z < 1) { px = 50 + _v.x * 50; py = 50 - _v.y * 50; }
      st.setProperty("--o", "0.85"); if (this.gap !== 13) { this.gap = 13; st.setProperty("--g", "13px"); } this.reticule.className = "tourelle";
    }
    U.viseur.style.left = `${px}%`; U.viseur.style.top = `${py}%`;
  }
}
