// L'armée (niveau de recherche 6). Elle arrive par vagues, partage ce que voit chacun de ses éléments, cherche le joueur
// là où il a été vu pour la dernière fois, déborde, barre les routes et appelle l'artillerie. Tout ce qui peut faire très
// mal est annoncé avant de partir : flèche autour du viseur, cercle au sol, sifflement. On peut toujours réagir.
import * as THREE from "../vendor/three.module.min.js";
import { Reseau } from "./vehicules.js";
import { construireAvion } from "./aeronefs.js";
import { Q } from "./rendu.js";

const hasard = (l) => l[Math.floor(Math.random() * l.length)], borne = (v, a, b) => Math.max(a, Math.min(b, v));
const ecart = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const TENUE = { haut: 0x5b6142, bas: 0x4a5036, coiffe: "casquette", couvre: 0x4a5036 };
const PORTEE = { char: 190, blinde: 170, helicombat: 330, drone: 170 };
// composition des vagues ; la dernière se répète
const VAGUES = [
  { nom: "Blindés et hélicoptère", engins: ["blinde", "helicombat", "blinde"] },
  { nom: "Un char et un drone d'observation, routes barrées", engins: ["drone", "char", "blinde"], barrage: true },
  { nom: "Chars et artillerie", engins: ["char", "blinde", "helicombat", "char"], obusiers: true },
  { nom: "Assaut général, avions compris", engins: ["drone", "char", "helicombat", "blinde", "char", "helicombat"], obusiers: true, avions: true, barrage: true },
];

export class Armee {
  constructor(incidents) {
    this.I = incidents; this.vie = incidents.vie; this.soldats = []; this.frappes = []; this.menaces = new Map(); this.zero();
    const d = this.ui = document.createElement("div"); d.id = "militaire"; d.innerHTML = "<b></b>" + "<i><u></u></i>".repeat(6); document.body.append(d);
    this.texte = d.querySelector("b"); this.fleches = [...d.querySelectorAll("i")];
    this.matCercle = new THREE.MeshBasicMaterial({ color: 0xff3a20, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
    this.geoCercle = new THREE.RingGeometry(0.86, 1, 40); this.geoCercle.rotateX(-Math.PI / 2);
  }
  zero() { this.heure = 0; this.jetons = []; this.vague = 0; this.file = []; this.tVague = 0; this.arrivee = 0; this.vu = false; this.connu = null; this.tObus = 14; this.tAvion = 24; this.tBarrage = 6; this.tSolair = 6; this.vit = [0, 0]; this.perdus = 0; }
  get J() { return this.vie.joueur; }
  get A() { return this.vie.armes; }
  get miens() { return this.I.patrouilles.filter((p) => p.armee); }

  // ---------------------------------------------------------------- menaces affichées : flèche vers l'origine, texte
  signaler(cle, o, texte, duree = 0.25, grave = true) { this.menaces.set(cle, { o, texte, t: duree, grave }); }
  afficher(dt) {
    const J = this.J, C = this.A.camera; C.getWorldDirection(_v); const cap = Math.atan2(_v.x, -_v.z); let k = 0; const mots = new Set();
    for (const [cle, m] of this.menaces) {
      if ((m.t -= dt) <= 0) { this.menaces.delete(cle); continue; }
      if (m.texte) mots.add(m.texte);
      if (k < this.fleches.length) { const e = this.fleches[k++], a = Math.atan2(m.o.x - J.x, m.o.y - J.y) - cap; e.style.transform = `rotate(${a}rad)`; e.className = m.grave ? "vu grave" : "vu"; }
    }
    for (; k < this.fleches.length; k++) if (this.fleches[k].className) this.fleches[k].className = "";
    const t = [...mots].slice(0, 2).join(" · "); if (t !== this.dit) { this.dit = t; this.texte.textContent = t; }
    // autodirecteur accroché : bip qui s'accélère à l'approche
    const f = this.A.fusees.find((f) => !f.moi && f.virage && f.cible === J);
    if (f) { const d = Math.hypot(f.p[0] - J.x, f.p[1] - J.y, f.p[2] - J.z); this.signaler(f, { x: f.p[0], y: f.p[1] }, J.mode === "pied" ? "MISSILE" : "MISSILE — leurres ou fumigènes : C", 0.1); if ((this.bip = (this.bip || 0) - dt) < 0) { this.bip = borne(d / 700, 0.08, 0.4); this.A.son("alarme"); } }
  }

  // ---------------------------------------------------------------- ce que l'armée sait
  // position visée par tous : le joueur s'il est vu, sinon un point de recherche autour de l'endroit où il a disparu
  cible(p, i = 0) {
    const J = this.J; if (this.vu || !this.connu) return J;
    const c = this.connu, r = Math.min(140, 10 + c.t * 4.5), a = i * 2.4 + Math.floor(c.t / 8) * 1.1; return { x: c.x + Math.sin(a) * r, y: c.y + Math.cos(a) * r, z: c.z, vitesse: 0 };
  }
  observer(dt) {
    const J = this.J; let vu = false;
    if (J.mode !== "vol") {
      for (const p of this.miens) {
        const v = p.v, d = Math.hypot(v.x - J.x, v.y - J.y);
        if ((p.guet = (p.guet ?? Math.random() * 0.5) - dt) < 0) { p.guet = 0.45 + Math.random() * 0.15; p.voit = d < (PORTEE[v.type] || 150) * (J.mode === "avion" ? 3 : 1) && this.A.voit({ x: v.x, y: v.y, z: v.z + (p.air ? 0 : 0.9) }); }
        vu ||= p.voit;
      }
      for (const g of this.soldats) if (!g.sol && g.voit) vu = true;
    }
    if (vu) { this.connu = { x: J.x, y: J.y, z: J.z, t: 0 }; } else if (this.connu) this.connu.t += dt;
    if (this.vu && !vu) this.vie.infos.toast("L'armée vous a perdu de vue. Éloignez-vous.");
    this.vu = vu;
    const e = Math.min(1, dt * 4); if (dt > 0.001 && this.px !== undefined) { const vx = (J.x - this.px) / dt, vy = (J.y - this.py) / dt; if (Math.hypot(vx, vy) < 400) { this.vit[0] += (vx - this.vit[0]) * e; this.vit[1] += (vy - this.vit[1]) * e; } }
    this.px = J.x; this.py = J.y;
  }
  // point à viser pour qu'un projectile de cette vitesse rencontre un joueur en mouvement (justesse : 0 à 1)
  devancer(o, vit, justesse = 0.8) { const J = this.J, t = Math.min(4, Math.hypot(J.x - o[0], J.y - o[1], J.z - o[2]) / vit) * justesse; return [J.x + this.vit[0] * t, J.y + this.vit[1] * t, J.z + 0.7]; }

  // ---------------------------------------------------------------- vagues
  maj(dt) {
    const J = this.J, I = this.I; this.heure += dt; this.observer(dt);
    this.soldats = this.soldats.filter((g) => this.vie.gens.includes(g) && !g.parti);
    const n = this.miens.length, W = VAGUES[Math.min(this.vague, VAGUES.length) - 1];
    this.tVague += dt;
    if (!this.vague || (!this.file.length && ((n === 0 && this.tVague > 14) || this.tVague > 70))) this.suivante();
    if ((this.arrivee -= dt) < 0 && this.file.length && n < [6, 8, 10][Q.rang]) { this.arrivee = 3.5; if (this.engager(this.file[0])) this.file.shift(); }
    if (W && W.barrage && (J.mode === "voiture" || J.mode === "vehicule") && Math.hypot(...this.vit) > 9 && (this.tBarrage -= dt) < 0) this.tBarrage = this.barrer() ? 40 : 5;
    // appuis : jamais sur un joueur perdu depuis longtemps, jamais deux à la fois
    if (W && !this.frappes.length && this.connu && this.connu.t < 9 && !["avion", "helico", "vol"].includes(J.mode)) {
      if (W.obusiers && (this.tObus -= dt) < 0) { this.tObus = 26; this.artillerie(); }
      else if (W.avions && (this.tAvion -= dt) < 0) { this.tAvion = 45; this.bombarder(); }
    }
    if (J.mode === "avion" && (this.tSolair -= dt) < 0) { this.tSolair = Math.max(6, 13 - this.vague * 2); const a = J.cap + 1.2 * (Math.random() < 0.5 ? -1 : 1), x = J.x + Math.sin(a) * 700, y = J.y + Math.cos(a) * 700, s = this.vie.monde.marche(x, y); if (!Number.isNaN(s)) I.missile([x, y, s + 3], 310, null, 0.55); }
    this.frappes = this.frappes.filter((f) => this.majFrappe(f, dt));
  }
  suivante() {
    this.vague++; this.tVague = 0; const W = VAGUES[Math.min(this.vague, VAGUES.length) - 1], m = this.J.mode;
    this.file = [...W.engins];
    if (m === "avion" || m === "helico") this.file = this.file.map((t) => (t === "char" ? "helicombat" : t)).filter((t) => t !== "drone");      // contre un appareil, les chars ne servent à rien
    if (m === "vehicule" && this.J.vehicule.type === "char" && this.vague > 1) this.file.push("char");
    let h = [1, 2, 2][Q.rang]; this.file = this.file.filter((t) => t !== "helicombat" || h-- > 0);
    this.vie.infos.toast(`${this.vague === 1 ? "L'ARMÉE INTERVIENT !" : `Vague ${this.vague} !`} ${W.nom}`);
  }
  engager(type) {
    const J = this.J, I = this.I, vie = this.vie, air = type === "helicombat" || type === "drone"; let v;
    if (air) { const a = Math.random() * 6.283, r = type === "drone" ? 160 : 380, x = J.x + Math.sin(a) * r, y = J.y + Math.cos(a) * r; if (Number.isNaN(vie.monde.marche(x, y))) return false; v = vie.ajouterVehicule(type, x, y, a + Math.PI); v.z = Math.max(v.z, J.z) + (type === "drone" ? 40 : 70); v.occupe = v.mission = true; }
    else v = I.envoyer(type, J.x, J.y, 190, 460);
    if (!v) return false;
    const p = { v, agents: [], air, armee: true, plan: 3, bute: 0, t: Math.random() * 6, rang: this.perdus++ };
    if (!air) v.cible = J;
    v.commande = type === "drone" ? (dt) => this.drone(p, dt) : air ? (dt) => this.helico(p, dt) : type === "char" ? (dt) => this.char(p, dt) : (dt) => this.blinde(p, dt);
    I.patrouilles.push(p); return true;
  }

  // ---------------------------------------------------------------- engins au sol
  // le tir n'est permis qu'à deux engins à la fois : la pression reste lisible
  jeton(p, duree) { const t = this.heure; this.jetons = (this.jetons || []).filter((j) => j.t > t && j.p !== p); if (this.jetons.length >= 2) return false; this.jetons.push({ p, t: t + duree }); return true; }
  // char : il approche par la route, s'arrête à vue, vise une seconde (annoncée), tire en devançant, puis change de place
  char(p, dt) {
    const v = p.v, J = this.J, A = this.A, C = this.cible(p, p.rang), d = Math.hypot(C.x - v.x, C.y - v.y), o = v.bouche(); p.obus = (p.obus ?? 2) - dt;
    const but = p.voit ? this.devancer(o, 190, 0.75) : [C.x, C.y, C.z + 0.7], e = v.pointer(dt, but, 0.85);
    if (p.voit && J.mode !== "avion") {
      if (p.arme === undefined && p.obus < 0 && d > 9 && e < 0.12 && this.jeton(p, 3)) p.arme = 1.15;
      if (p.arme !== undefined) {
        this.signaler(p, v, "CHAR EN VISÉE", 0.15);
        if ((p.arme -= dt) < 0) {
          p.arme = undefined; p.obus = 5.2 + Math.random() * 1.6; p.bouge = 2.6; p.sens = d > 60 ? 1 : d < 28 ? -1 : hasard([-1, 1]);
          const q = v.direction(), s = 0.006 + 0.0001 * d; A.lancer(o, A.disperser(q, s), { vit: 190, R: 6, F: 0.85, perce: 170, moi: false, source: v }); v.reculer(); A.bruit([380, 0.8, 1], d); A.eclat(o, 1.6);
        }
      }
      if ((p.bouge = (p.bouge || 0) - dt) > 0) { v.majSurface(dt, p.sens > 0, p.sens < 0, Math.sin(p.rang + p.t) * 0.5, false); return true; }
      if (d < 95) { const f = ecart(Math.atan2(C.x - v.x, C.y - v.y), v.cap); v.majSurface(dt, false, Math.abs(v.u) > 0.5, Math.abs(f) > 0.4 ? borne(f, -0.6, 0.6) : 0, Math.abs(v.u) > 0.5); return true; }      // il présente son blindage avant
    } else p.arme = undefined;
    return this.I.rouler(p, dt, C);
  }
  // blindé d'infanterie : canon de 25 mm par rafales ; il dépose son groupe à vue, puis l'appuie en restant mobile
  blinde(p, dt) {
    const v = p.v, J = this.J, A = this.A, C = this.cible(p, p.rang), d = Math.hypot(C.x - v.x, C.y - v.y), o = v.bouche(), aile = J.mode === "avion";
    p.t += dt; const e = v.pointer(dt, p.voit ? this.devancer(o, 500, 0.7) : [C.x, C.y, C.z + 0.8], 1.7);
    if (p.voit && d < 150 && p.t % 4.2 < 1.1 && e < 0.09 && !aile) { if (p.t % 4.2 < 0.1) this.signaler(p, v, "", 1.2, false); if ((p.coup = (p.coup || 0) - dt) < 0) { p.coup = 0.19; this.rafale(v, o, 9, 0.013 + (Math.hypot(...this.vit) > 6 ? 0.012 : 0)); } }
    p.depose = (p.depose ?? 0) - dt; const vivants = this.soldats.filter((g) => !g.sol && g.engin === v).length;
    if (p.barrage) { v.u = 0; v.poser(dt); if (d > 420) p.v.perdu = true; if (!p.deposes && d < 170) this.deposer(p); return true; }
    p.fige = Math.abs(v.u) < 1 ? (p.fige || 0) + dt : 0;              // arrêté par une ruelle ou un mur : le groupe finit à pied
    if (!aile && (d < (J.mode === "pied" ? 48 : 34) || (p.fige > 2.5 && d < 110)) && (p.voit || !this.vu || p.fige > 2.5) && !vivants && p.depose < 0 && this.soldats.length < [5, 8, 10][Q.rang]) {
      if (Math.abs(v.u) > 1.2) { v.majSurface(dt, false, true, 0, true); return true; }
      this.deposer(p);
    }
    if (p.voit && d < 55 && d > 16) { v.majSurface(dt, v.u < 4 && p.t % 9 > 5, v.u > 5, Math.sin(p.t * 0.4 + p.rang) * 0.6, false); return true; }
    if (p.voit && d <= 16) { v.majSurface(dt, false, v.u > -5, 0.3, false); return true; }
    return this.I.rouler(p, dt, C);
  }
  // rafale réelle : la balle part dans l'axe du canon et s'arrête sur le premier obstacle
  rafale(v, o, degats, disp) {
    const J = this.J, A = this.A, q = A.disperser(v.direction(), disp), L = Math.hypot(J.x - o[0], J.y - o[1], J.z + 0.9 - o[2]), r = A.ligne(o, q, 260, v), w = [J.x - o[0], J.y - o[1], J.z + 0.9 - o[2]], k = w[0] * q[0] + w[1] * q[1] + w[2] * q[2];
    const pres = Math.hypot(w[0] - q[0] * k, w[1] - q[1] * k, w[2] - q[2] * k), touche = k > 0 && k < r.t + 1.5 && pres < (J.mode === "pied" ? 0.55 : 2.2);
    A.tracer(o, touche ? [o[0] + q[0] * k, o[1] + q[1] * k, o[2] + q[2] * k] : r.p); A.bruit([1100, 0.14, 0.6], L); v.reculer(0.25);
    if (!touche) { if (r.quoi === "decor") A.impact(r.p, [0.7, 0.66, 0.58]); return; }
    this.signaler("touche", v, "", 0.5); if (J.mode === "pied") A.blesser(degats); else A.abimerEngin(degats, v);
  }
  deposer(p) {
    p.deposes = true; p.depose = 24; const v = p.v, roles = ["fusil", "roquette", "fusil", "grenade"];
    [[-1, 0], [1, 0], [-1, 1.8], [1, 1.8]].forEach(([c, r], i) => {
      if (this.soldats.length >= [5, 8, 10][Q.rang]) return;
      const g = this.I.equipier(v, c, TENUE, ["soldat", "soldate"], r); if (!g) return;
      Object.assign(g, { militaire: true, role_: roles[i], engin: v, n: i, t0: Math.random() * 3, delai: 4 + i * 2, vise: false }); g.ordre = (g, dt) => this.soldat(g, dt); this.soldats.push(g);
      if (!i && this.vague < 3) this.vie.dire(g, hasard(["Armée française ! À terre, tout de suite !", "Contact ! On déborde par les côtés !", "Dispersez-vous, je couvre !"]));
    });
  }
  // barrage : un blindé en travers de la route, devant le joueur, hors de sa vue
  barrer() {
    const J = this.J, V = Math.hypot(...this.vit) || 1, R = new Reseau(this.vie.dalles, J.x, J.y);
    if (this.miens.length >= [6, 8, 10][Q.rang]) return false;
    for (let k = 0; k < 4; k++) {
      const P = R.depart(J.x, J.y, 150, 330); if (!P) return false;
      const [x, y, cap] = P.point(0), dx = x - J.x, dy = y - J.y, d = Math.hypot(dx, dy);
      if ((dx * this.vit[0] + dy * this.vit[1]) / (d * V) < 0.6 || Number.isNaN(this.vie.monde.marche(x, y))) continue;
      const v = this.vie.ajouterVehicule("blinde", x, y, cap + Math.PI / 2); v.occupe = v.mission = v.urgence = true;
      const p = { v, agents: [], armee: true, barrage: true, plan: 3, bute: 0, t: 0, rang: this.perdus++ }; v.commande = (dt) => this.blinde(p, dt); this.I.patrouilles.push(p);
      this.vie.infos.toast("Barrage de l'armée devant vous !"); return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- fantassins : l'un avance pendant que l'autre tire
  soldat(g, dt) {
    const J = this.J, A = this.A, C = this.cible(null, g.n + 3), d = Math.hypot(C.x - g.x, C.y - g.y), vers = Math.atan2(C.x - g.x, C.y - g.y); g.t0 += dt; g.delai -= dt;
    if ((g.guet = (g.guet ?? Math.random() * 0.5) - dt) < 0) { g.guet = 0.5 + Math.random() * 0.2; g.voit = J.mode !== "vol" && Math.hypot(J.x - g.x, J.y - g.y, J.z - g.z) < 130 && A.voit(g); }
    // grenade à ses pieds : on s'écarte
    const jet = A.jets.find((j) => j.moi && Math.hypot(j.p[0] - g.x, j.p[1] - g.y) < 7);
    if (jet) { const a = Math.atan2(g.x - jet.p[0], g.y - jet.p[1]); this.vie.aller(g, g.x + Math.sin(a) * 9, g.y + Math.cos(a) * 9, 6, dt); g.vise = false; return; }
    // tir préparé : roquette contre un engin, grenade contre un joueur caché ou immobile
    if (g.arme !== undefined) {
      this.vie.tourner(g, vers, dt * 2); g.vise = true; if (g.role_ === "roquette") this.signaler(g, g, "LANCE-ROQUETTES", 0.15);
      if ((g.arme -= dt) < 0) { g.arme = undefined; g.delai = 9 + Math.random() * 4; g.role_ === "roquette" ? this.roquette(g) : this.grenade(g, C); } return;
    }
    if (g.delai < 0 && this.connu) {
      if (g.role_ === "roquette" && J.mode !== "pied" && J.mode !== "avion" && g.voit && d > 12 && d < 110 && this.jeton(g, 2)) { g.arme = 1.2; return; }
      if (g.role_ === "grenade" && J.mode === "pied" && d > 9 && d < 30 && this.connu.t < 8 && (!g.voit || Math.hypot(...this.vit) < 1) && this.jeton(g, 3)) { g.arme = 0.7; return; }
    }
    // poste de tir : autour de la cible, chacun son côté, de préférence à un angle de mur
    if ((g.poste_ = (g.poste_ ?? 0) - dt) < 0 || !g.poste) { g.poste_ = 4 + Math.random() * 3; g.poste = this.poste(g, C); }
    const appui = (g.t0 + (g.n % 2) * 1.7) % 3.4 < 1.7, loin = Math.hypot(g.poste[0] - g.x, g.poste[1] - g.y);
    if (loin > 1.5 && (!g.voit || !appui || d > 60)) { g.vise = false; if (!this.vie.aller(g, g.poste[0], g.poste[1], d > 60 ? 5.8 : 4.8, dt, 1.4) && g.u === 0) g.poste_ = 0; return; }
    if (g.voit) { this.vie.tourner(g, vers, dt * 1.6); g.vise = true; if (appui || loin <= 1.5) A.tirAgent(g, dt); } else { g.vise = false; this.vie.tourner(g, vers + Math.sin(g.t0) * 0.7, dt); }
  }
  poste(g, C) {
    const J = this.J, A = this.A, base = Math.atan2(g.x - C.x, g.y - C.y), r0 = J.mode === "pied" ? 19 : 28; let m = null, dm = -1e9;
    for (let k = 0; k < 6; k++) {
      const a = base + (g.n % 2 ? 1 : -1) * (0.25 + Math.random() * 1.1), r = r0 + Math.random() * 12, x = C.x + Math.sin(a) * r, y = C.y + Math.cos(a) * r, z = this.vie.monde.marche(x, y);
      if (Number.isNaN(z) || J.dedans(x, y, 0.5)) continue;
      const vue = C === J ? A.voit({ x, y, z }) : true, abri = [-1.6, 1.6].some((e) => J.dedans(x + Math.cos(a) * e, y - Math.sin(a) * e, 0.2));
      const s = (vue ? 6 : 0) + (abri ? 4 : 0) - Math.hypot(x - g.x, y - g.y) * 0.08 - this.soldats.filter((q) => q !== g && q.poste && Math.hypot(q.poste[0] - x, q.poste[1] - y) < 5).length * 4;
      if (s > dm) { dm = s; m = [x, y]; }
    }
    return m || [g.x, g.y];
  }
  roquette(g) {
    const A = this.A, o = [g.x + Math.sin(g.cap) * 0.9, g.y + Math.cos(g.cap) * 0.9, g.z + 1.5], b = this.devancer(o, 75, 0.7), w = b.map((q, i) => q - o[i]), L = Math.hypot(...w);
    A.lancer(o, A.disperser(w.map((q) => q / L), 0.012), { vit: 75, R: 5, F: 0.7, perce: 120, moi: false, source: g }); A.bruit([600, 0.5, 0.8], L);
  }
  grenade(g, C) {
    const A = this.A, t = 1.35, o = [g.x, g.y, g.z + 1.7], e = () => (Math.random() - 0.5) * 3.5, m = A.mains.arme(8).corps.clone(); m.visible = true; this.vie.scene.add(m);
    A.jets.push({ m, p: o, v: [(C.x + e() - o[0]) / t, (C.y + e() - o[1]) / t, (C.z - o[2]) / t + 4.9 * t], t: -0.5, moi: false }); g.geste = 0.8;
  }

  // ---------------------------------------------------------------- hélicoptère : il tourne au canon, puis fait une passe de roquettes ; touché, il se dégage
  helico(p, dt) {
    const v = p.v, J = this.J, A = this.A, M = this.vie.monde; p.t += dt;
    if (p.part) { v.z += 9 * dt; v.x += Math.sin(v.cap) * 40 * dt; v.y += Math.cos(v.cap) * 40 * dt; v.appliquer(); return p.t < p.part; }
    const C = this.cible(p, p.rang), s = M.marche(v.x, v.y), sol = Number.isNaN(s) ? C.z : s, d = Math.hypot(C.x - v.x, C.y - v.y), engin = J.mode !== "pied";
    p.phase = p.phase || "tour"; p.tp = (p.tp ?? 0) + dt; const change = (f) => { p.phase = f; p.tp = 0; p.tirs = 0; };
    if (v.pv < 90 && !p.blesse) { p.blesse = true; change("repli"); this.vie.infos.toast("L'hélicoptère est touché, il se dégage !"); }
    let bx, by, bz = Math.max(C.z + (J.mode === "avion" ? 60 : 30), sol + 26), vm = 34, regard = Math.atan2(C.x - v.x, C.y - v.y), pique = -0.1;
    if (p.phase === "tour") {
      const a = p.t * 0.24 * (p.rang % 2 ? 1 : -1) + p.rang * 2.6; bx = C.x + Math.sin(a) * 62; by = C.y + Math.cos(a) * 62;
      if (p.voit && p.t % 4.5 < 1.5 && d < 150) { v.militaire = true; if (p.t % 4.5 < 0.1) this.signaler(p, v, "", 1.4, false); A.tirAgent(v, dt, 0.4); }
      if (p.tp > 10 && p.voit) change(engin && Math.random() < 0.5 ? "missile" : "eloigne");
    } else if (p.phase === "missile") {
      bx = v.x; by = v.y; this.signaler(p, v, "VERROUILLAGE", 0.15);
      if (p.tp > 1.6) { if (p.voit) this.I.missile([v.x, v.y, v.z + 0.6], J.mode === "avion" ? 300 : J.mode === "helico" ? 90 : 58, v); change("tour"); }
    } else if (p.phase === "eloigne") {
      const a = Math.atan2(v.x - C.x, v.y - C.y); bx = C.x + Math.sin(a) * 170; by = C.y + Math.cos(a) * 170; vm = 48; if (d > 145 || p.tp > 6) { change("passe"); p.axe = [C.x, C.y]; }
    } else if (p.phase === "passe") {
      const a = Math.atan2(p.axe[0] - v.x, p.axe[1] - v.y), da = Math.hypot(p.axe[0] - v.x, p.axe[1] - v.y); bx = v.x + Math.sin(a) * 60; by = v.y + Math.cos(a) * 60; bz -= 6; vm = 44; regard = a; pique = -0.26; this.signaler(p, v, "PASSE DE ROQUETTES", 0.15);
      if (p.tp > 1.3 && p.tirs < 7 && da < 135 && (p.cad = (p.cad || 0) - dt) < 0) {      // les roquettes remontent la ligne vers le point visé : on sort de l'axe
        p.cad = 0.2; const f = p.tirs++ * 5 - 18, o = [v.x + Math.cos(v.cap) * (p.tirs % 2 ? 2 : -2), v.y - Math.sin(v.cap) * (p.tirs % 2 ? 2 : -2), v.z + 0.4], w = [p.axe[0] + Math.sin(a) * f - o[0], p.axe[1] + Math.cos(a) * f - o[1], C.z - o[2]], L = Math.hypot(...w);
        A.lancer(o, A.disperser(w.map((q) => q / L), 0.015), { vit: 120, R: 5, F: 0.55, perce: 40, moi: false, source: v }); A.bruit([600, 0.35, 0.6], d);
      }
      if (da < 30 || p.tp > 7) { p.sortie = a; change("repli"); }
    } else { const a = p.sortie ?? Math.atan2(v.x - C.x, v.y - C.y); bx = v.x + Math.sin(a) * 80; by = v.y + Math.cos(a) * 80; bz += 18; vm = 46; regard = a; if (p.tp > (p.blesse && !p.revenu ? 9 : 3)) { if (p.blesse) p.revenu = true; p.sortie = undefined; change("tour"); } }
    // esquive : une roquette du joueur arrive
    const f = A.fusees.find((f) => f.moi && Math.hypot(f.p[0] - v.x, f.p[1] - v.y, f.p[2] - v.z) < 70); if (f) { bx += f.d[1] * 45; by -= f.d[0] * 45; bz += 10; vm = 50; }
    const dx = bx - v.x, dy = by - v.y, L = Math.hypot(dx, dy) || 1, vit = Math.min(vm, L * 0.9), k = Math.min(1, dt * 1.1);
    p.vx = (p.vx || 0) + ((dx / L) * vit - (p.vx || 0)) * k; p.vy = (p.vy || 0) + ((dy / L) * vit - (p.vy || 0)) * k;
    v.x += p.vx * dt; v.y += p.vy * dt; v.z += borne(bz - v.z, -9, 10) * dt; v.auSol = false; v.cap += ecart(regard, v.cap) * Math.min(1, dt * 2);
    const av = p.vx * Math.sin(v.cap) + p.vy * Math.cos(v.cap), cote = p.vx * Math.cos(v.cap) - p.vy * Math.sin(v.cap), l = Math.min(1, dt * 3);
    v.assiette += (borne(pique - av * 0.004, -0.36, 0.2) - v.assiette) * l; v.roulis += (borne(cote * 0.015, -0.4, 0.4) - v.roulis) * l; v.appliquer();
    return true;
  }
  // drone : pas d'arme, mais tant qu'il voit le joueur, toute l'armée le voit
  drone(p, dt) {
    const v = p.v, C = this.cible(p, p.rang); p.t += dt;
    if (p.part) { v.z += 14 * dt; v.appliquer(); return p.t < p.part; }
    const a = p.t * 0.35, bx = C.x + Math.sin(a) * 26, by = C.y + Math.cos(a) * 26, k = Math.min(1, dt * 0.9), L = Math.hypot(bx - v.x, by - v.y) || 1, w = Math.min(24, L);
    v.x += ((bx - v.x) / L) * w * k; v.y += ((by - v.y) / L) * w * k; const s = this.vie.monde.marche(v.x, v.y); v.z += (Math.max(C.z + 26, (Number.isNaN(s) ? C.z : s) + 20) + Math.sin(p.t * 1.7) * 0.6 - v.z) * k;
    v.cap = Math.atan2(C.x - v.x, C.y - v.y); v.roulis = Math.sin(p.t * 2.1) * 0.08; v.auSol = false; v.appliquer();
    if (p.voit) this.signaler(p, v, "DRONE : ABATTEZ-LE", 0.2, false);
    return true;
  }

  // ---------------------------------------------------------------- appuis : cercle au sol, sifflement, puis l'impact
  impact(x, y, t, R = 8) {
    const s = this.vie.monde.marche(x, y); if (Number.isNaN(s)) return;
    const m = new THREE.Mesh(this.geoCercle, this.matCercle); m.position.set(x, s + 0.25, -y); m.scale.setScalar(R); m.renderOrder = 3; this.vie.scene.add(m); this.frappes.push({ x, y, z: s, R, t, m });
  }
  artillerie() {
    const c = this.connu, n = Math.min(7, 3 + this.vague), J = this.J; this.vie.infos.toast("Tir d'artillerie ! Sortez des cercles !"); this.A.son("sifflet");
    for (let k = 0; k < n; k++) { const a = Math.random() * 6.283, r = k ? 5 + Math.random() * 20 : 0; this.impact(c.x + this.vit[0] * 1.4 + Math.sin(a) * r, c.y + this.vit[1] * 1.4 + Math.cos(a) * r, 3 + k * 0.45); }
    this.signaler("obus", J, "TIR D'ARTILLERIE", 3.2);
  }
  // passage d'un avion : chapelet de bombes en ligne droite
  bombarder() {
    const c = this.connu, a = Math.random() * 6.283, dx = Math.sin(a), dy = Math.cos(a);
    if (!this.avion) { this.avion = construireAvion(); this.avion = this.avion.avion || this.avion; }
    this.vie.infos.toast("Frappe aérienne ! Quittez la ligne !"); this.A.son("sifflet");
    for (let k = -3; k <= 3; k++) this.impact(c.x + dx * k * 13, c.y + dy * k * 13, 4 + (k + 3) * 0.12, 9);
    this.vie.scene.add(this.avion); this.passage = { t: -4.3, c: { ...c }, dx, dy, a }; this.signaler("avion", { x: c.x - dx * 500, y: c.y - dy * 500 }, "FRAPPE AÉRIENNE", 4);
  }
  majFrappe(f, dt) {
    f.t -= dt; f.m.visible = f.t > 1.2 || Math.floor(f.t * 12) % 2 === 0; f.m.scale.setScalar(f.R * (1 + Math.max(0, f.t - 2.5) * 0.25));
    if (f.t > 0) return true;
    this.vie.scene.remove(f.m); this.A.explosion([f.x, f.y, f.z + 0.4], false, null, f.R, 0.8); return false;
  }
  majPassage(dt) {
    const P = this.passage; if (!P) return; P.t += dt; const s = P.t * 190, h = P.c.z + 95 + Math.abs(P.t) * 12;
    this.avion.position.set(P.c.x + P.dx * s, h, -(P.c.y + P.dy * s)); this.avion.rotation.set(0, -P.a, 0);
    if (P.t > -0.9 && !P.bruit) { P.bruit = true; this.A.bruit([500, 1.1, 1], 20); } if (P.t > 5) { this.vie.scene.remove(this.avion); this.passage = null; }
  }

  // ---------------------------------------------------------------- à chaque image, même hors poursuite
  image(dt) { this.majPassage(dt); if (this.I.niveau < 6 && this.frappes.length) this.frappes = this.frappes.filter((f) => this.majFrappe(f, dt)); this.afficher(dt); }
  etat() { const s = this.soldats.filter((g) => !g.sol).length, n = this.miens.length; return `Armée, vague ${this.vague} · ${n} engin${n > 1 ? "s" : ""}, ${s} soldat${s > 1 ? "s" : ""}${this.vu || !this.connu ? "" : ` · perdu de vue ${Math.max(0, Math.round(45 - this.connu.t))} s`}`; }
  // mini-carte : forces repérées, et zone de recherche quand elles vous ont perdu
  dessiner(g, ver, r) {
    if (this.I.niveau < 6) return;
    if (!this.vu && this.connu) { const [x, y] = ver(this.connu.x, this.connu.y), [x2] = ver(this.connu.x + Math.min(150, 20 + this.connu.t * 4.5), this.connu.y); g.fillStyle = "rgba(255,190,60,.22)"; g.strokeStyle = "#ffbe3c"; g.beginPath(); g.arc(x, y, Math.max(3, x2 - x), 0, 7); g.fill(); g.stroke(); }
    for (const p of this.miens) { const [x, y] = ver(p.v.x, p.v.y); g.fillStyle = p.v.type === "drone" ? "#ffbe3c" : "#ff4a36"; g.strokeStyle = "#fff"; g.beginPath(); if (p.air) g.arc(x, y, r, 0, 7); else g.rect(x - r, y - r, 2 * r, 2 * r); g.fill(); g.stroke(); }
    g.fillStyle = "#ff8a70"; for (const s of this.soldats) if (!s.sol) { const [x, y] = ver(s.x, s.y); g.beginPath(); g.arc(x, y, r * 0.5, 0, 7); g.fill(); }
  }
  lever() { for (const g of this.soldats) g.parti = true; this.soldats = []; for (const f of this.frappes) this.vie.scene.remove(f.m); this.frappes = []; this.zero(); }
}
const _v = new THREE.Vector3();
