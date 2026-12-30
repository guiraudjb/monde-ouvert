// Cinématiques : décès, accident, arrestation, puis retour en jeu. Sans IA ni vidéo : la scène est jouée sur place par les personnages du jeu.
//   Espace, Entrée, clic ou bouton A : passer. Une cinématique n'arrête pas le monde : le temps ralentit (vitesse), le joueur ne reçoit plus de coups.
// Une scène est une suite de plans { d durée (s), v vitesse du monde, debut(), image(k 0..1, t, dt) }, puis un fondu au noir pendant lequel on se déplace.
import * as THREE from "../vendor/three.module.min.js";

const DOUX = (k) => k * k * (3 - 2 * k), borne = (v, a, b) => Math.max(a, Math.min(b, v));
const MOI = { peau: 0xe3b592, haut: 0x2c6e8f, bas: 0x2f3a4d, poil: 0x5a3c22, jupe: false, coiffe: "aucune" };
const POMPIER = { haut: 0x1c2438, bas: 0x1c2438, coiffe: "casquette", couvre: 0xc9ced2, jupe: false };
const REPOS = 20000;           // ms entre deux cinématiques d'accident
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _o = new THREE.Vector3(), _H = new THREE.Vector3(0, 1, 0);

export class Cinema {
  constructor({ joueur, vie, camera, avant }) {
    Object.assign(this, { J: joueur, vie, camera, avant, plans: [], actif: null, vitesse: 1, acteurs: [], autos: [], dernier: -1e9 });
    const b = this.boite = document.createElement("div"); b.id = "cinema";
    b.innerHTML = "<i class='haut'></i><i class='bas'></i><div class='voile'></div><div class='titre'><b></b><span></span></div><small>Espace : passer</small>";
    document.body.append(b);
    this.voile = b.querySelector(".voile"); this.titreB = b.querySelector("b"); this.titreS = b.querySelector("span");
    // pendant une scène, rien ne parvient au reste du jeu, sauf les touches relâchées et la pause
    const bloquer = (e) => {
      if (!this.actif) return;
      if (e.type === "keydown" && e.code === "Escape") return;
      e.stopImmediatePropagation(); if (e.code === "Space") e.preventDefault();
      if ((e.type === "keydown" && !e.repeat && ["Space", "Enter", "NumpadEnter"].includes(e.code)) || (e.type === "mousedown" && document.pointerLockElement)) this.passer();
    };
    for (const t of ["keydown", "mousedown", "mousemove", "wheel"]) addEventListener(t, bloquer, { capture: true, passive: false });
  }

  // ---------------------------------------------------------------- déroulement
  lancer(nom, plans, fin = null) {
    this.actif = nom; this.plans = plans; this.fin = fin; this.n = -1; this.debutScene = performance.now();
    this.avant && this.avant();                                    // carte fermée
    this.J.touches.clear(); Object.assign(this.J.touches, { av: 0, dir: 0, gaz: 0, frein: 0 }); this.vie.armes.tenu = this.vie.armes.zoom = false;
    document.body.classList.add("cine"); this.vie.ui.dialogue.classList.remove("vu"); this.vie.armes.ui.degats.style.opacity = 0; this.suivant();
  }
  suivant() {
    this.n++; this.t = 0; const p = this.plans[this.n];
    if (!p) return this.terminer();
    this.vitesse = p.v ?? 1; if (p.debut) p.debut();
  }
  passer() {
    if (performance.now() - this.debutScene < 700) return;
    const k = this.plans.findIndex((p, i) => i >= this.n && p.noir);            // jusqu'au fondu, ou jusqu'à la fin
    if (k === this.n) return;
    if (k < 0) return this.terminer(); this.n = k - 1; this.suivant();
  }
  terminer() {
    this.actif = null; this.vitesse = 1; this.plans = []; this.nettoyer(); this.noir(false); this.titre();
    document.body.classList.remove("cine"); this.J.touches.clear(); const f = this.fin; this.fin = null; if (f) f();
  }
  nettoyer() { for (const g of this.acteurs) g.parti = true; for (const v of this.autos) v.perdu = true; this.acteurs = []; this.autos = []; }
  noir(oui) { this.voile.style.opacity = oui ? 1 : 0; }
  titre(b = "", s = "", couleur = "#fff") { this.titreB.textContent = b; this.titreB.style.color = couleur; this.titreS.textContent = s; this.titreB.parentNode.classList.toggle("vu", !!b); }

  // appelé après le joueur et la vie : la caméra du jeu est déjà placée (sert de point d'arrivée)
  maj(reel) {
    if (!this.actif) return;
    const p = this.plans[this.n], dt = Math.min(reel, 0.25); this.t += dt;
    if (p.attendre && p.attendre()) { this.t = Math.min(this.t, p.d); return; }
    const k = Math.min(1, this.t / p.d);
    if (p.image) p.image(k, this.t, dt);
    if (this.t >= p.d) this.suivant();
  }

  // ---------------------------------------------------------------- caméra
  cadrer(x, y, z, cx, cy, cz, tremble = 0) {
    const s = this.vie.monde.marche(x, y); if (!Number.isNaN(s)) z = Math.max(z, s + 0.35);
    const r = () => (Math.random() - 0.5) * tremble;
    this.camera.position.set(x + r(), z + r(), -y + r()); this.camera.up.copy(_H); this.camera.lookAt(cx, cz, -cy);
  }
  degage(x, y, z, cx, cy, cz) {       // part de la ligne caméra-sujet sans mur, arbre ni relief
    const M = this.vie.monde, L = Math.hypot(x - cx, y - cy, z - cz), autos = this.vie.vehicules.filter((v) => Math.hypot(v.x - x, v.y - y) < L + 5 && Math.hypot(v.x - cx, v.y - cy) > v.f.L + 0.5), n = Math.max(3, Math.ceil(L / 0.7)); let ok = 0;
    for (let k = 1; k <= n; k++) {
      const f = k / n, X = cx + (x - cx) * f, Y = cy + (y - cy) * f, Z = cz + (z - cz) * f;
      if (Z < M.marche(X, Y) + 0.1 || M.dedansBatiment(X, Y, Z) || (L < 20 && M.arbresPres(X, Y).some(([a, b, r]) => Math.hypot(a - X, b - Y) < r + (Z > M.marche(X, Y) + 1.1 ? 1.9 : 0.4)))) break;       // feuillage compris
      if (autos.some((v) => Z < v.z + (v.f.haut || 2.2) + 0.3 && Z > v.z - 1 && v.repousser(X, Y, 0.5))) break;
      ok++;
    }
    return ok / n;
  }
  // meilleur départ d'un arc de caméra (azimut) : celui où le sujet reste visible du début à la fin
  azimut(c, r, h, arc = 0, voulu = 0) {
    let m = -1, a0 = voulu;
    for (let k = 0; k < 12; k++) {
      const a = voulu + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5236; let s = 0;
      for (const f of [0, 0.5, 1]) { const b = a + arc * f; s += this.degage(c[0] + Math.sin(b) * r, c[1] + Math.cos(b) * r, c[2] + h, ...c); }
      if (s > m + 0.05) { m = s; a0 = a; }
    }
    return a0;
  }
  arc(c, a, r, h, tremble = 0) {     // si un mur gêne, la caméra se rapproche du sujet
    const x = c[0] + Math.sin(a) * r, y = c[1] + Math.cos(a) * r, z = c[2] + h, f = Math.max(0.3, this.degage(x, y, z, ...c) - 0.05);
    this.cadrer(c[0] + (x - c[0]) * f, c[1] + (y - c[1]) * f, c[2] + (z - c[2]) * f, ...c, tremble);
  }

  // ---------------------------------------------------------------- acteurs
  acteur(x, y, tenue, options = {}) {
    const g = this.vie.creerPnj(x, y, "acteur", { f: 0, taille: 1, garde: true, service: true, moi: true, nom: "Vous", metier: "", ordre: () => {}, ...options });
    if (g) { Object.assign(g.tenue, { maillot: undefined }, tenue); this.acteurs.push(g); }
    return g;
  }
  // place libre et plate pour une voiture, de préférence sur la chaussée ; elle présente son flanc
  place(x, y, L) {
    const M = this.vie.monde, z0 = M.marche(x, y); let m = null, sm = 0;
    for (const r of [L + 2.2, L + 4, L + 7]) for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 6, px = x + Math.sin(a) * r, py = y + Math.cos(a) * r, z = M.marche(px, py);
      if (!(Math.abs(z - z0) < 1.2) || M.dansEau(px, py) || this.J.dedans(px, py, L * 0.8) || M.arbresPres(px, py).some(([ax, ay]) => Math.hypot(ax - px, ay - py) < L)) continue;
      const s = (M.surface(px, py) === "goudron" ? 3 : 1) - r * 0.08; if (s > sm) { sm = s; m = [px, py, a + Math.PI / 2]; }
    }
    return m;
  }
  auto(type, x, y) {
    const p = this.place(x, y, type === "vsav" ? 2.8 : 2); if (!p) return null;
    for (const v of this.vie.vehicules) if (v !== this.J.vehicule && Math.hypot(v.x - p[0], v.y - p[1]) < v.f.L + 3.2) v.perdu = true;
    const v = this.vie.ajouterVehicule(type, ...p); Object.assign(v, { occupe: true, mission: true, urgence: true, commande: () => { v.u = 0; v.poser(0.02); return true; } });
    this.autos.push(v); return v;
  }
  son(f0, f1, d, v, type = "sine") {
    const A = this.vie.armes; A.bruit([200, 0.01, 0.001], 0); if (!A.A) return;
    try { const o = A.A.createOscillator(), g = A.A.createGain(), T = A.A.currentTime; o.type = type; o.frequency.setValueAtTime(f0, T); o.frequency.exponentialRampToValueAtTime(f1, T + d); g.gain.setValueAtTime(v, T); g.gain.exponentialRampToValueAtTime(0.0004, T + d); o.connect(g).connect(A.A.destination); o.start(T); o.stop(T + d); } catch { /* pas de son disponible */ }
  }

  // ---------------------------------------------------------------- fondu, déplacement, puis descente vers le joueur
  retour(texte, sous, deplacer) {
    const J = this.J; let moi = null, a = 0, c = null, de = null, r0 = 0, h0 = 0;
    return [
      { d: 0.7, noir: true, debut: () => this.noir(true) },
      { d: 1.6, noir: true, debut: () => { this.nettoyer(); this.titre(texte, sous); de = deplacer(); }, attendre: () => !!J.attente },
      { d: 4.2, debut: () => {
        // dos au bâtiment d'où l'on sort
        if (de && Math.hypot(J.x - de[0], J.y - de[1]) > 1.5) J.cap = Math.atan2(J.x - de[0], J.y - de[1]);
        J.tangage = 0; moi = this.acteur(J.x, J.y, MOI, { cap: J.cap }); if (moi) moi.ordre = (g) => { g.cap = J.cap; };
        c = [J.x, J.y, J.z + 1.5]; r0 = 26; h0 = 20; a = this.azimut(c, r0, h0, 0, J.cap + Math.PI); this.noir(false);
      }, image: (k) => {
        const e = DOUX(k), q = 1 - e; _p.copy(this.camera.position); _q.copy(this.camera.quaternion);         // vue du joueur : arrivée
        const b = a + Math.atan2(Math.sin(J.cap + Math.PI - a), Math.cos(J.cap + Math.PI - a)) * e;
        this.arc(c, b, 1 + r0 * q * q, 0.25 + h0 * q * q);
        if (k > 0.8) { const f = DOUX((k - 0.8) / 0.2); this.camera.position.lerp(_p, f); this.camera.quaternion.slerp(_q, f); if (moi && f > 0.35) { moi.parti = true; moi = null; } }
        if (k > 0.75) this.titre();
      } },
    ];
  }

  // ---------------------------------------------------------------- décès : la chute, les pompiers, puis l'hôpital
  mort({ cause, hopital, caserne }, deplacer) {
    const J = this.J, x = J.x, y = J.y, M = this.vie.monde, eau = M.dansEau(x, y); let moi = null, a = 0, c = [x, y, J.z + 0.4], v = null;
    const plans = [{ d: 3.6, v: 0.35, debut: () => {
      this.titre("À TERRE", cause, "#ff5a40"); this.son(150, 32, 1.6, 0.5); document.body.classList.add("mort");
      moi = eau ? null : this.acteur(x, y, MOI, { cap: J.cap });
      if (moi) { moi.sol = { vx: 0, vy: 0, vz: 1.5, h: 0, t: 0 }; moi.couche = 0.05; c = [x - Math.sin(J.cap) * 0.8, y - Math.cos(J.cap) * 0.8, J.z + 0.35]; }
      a = this.azimut(c, 4.5, 2.2, 1.1, J.cap + 1.2);
    }, image: (k) => this.arc(c, a + DOUX(k) * 1.1, 3 + k * 2.2, 1 + k * 2.6) }];
    if (!eau) plans.push({ d: 4, debut: () => {
      this.titre("LES SECOURS", caserne); document.body.classList.remove("mort");
      v = this.auto("vsav", c[0], c[1]);
      const s = J.cap; for (const k of [-1, 1]) {
        const px = c[0] + Math.cos(s) * 0.75 * k, py = c[1] - Math.sin(s) * 0.75 * k, g = this.acteur(px, py, POMPIER, { cap: Math.atan2(c[0] - px, c[1] - py), nom: "Les secours", saut: -0.42, genoux: true });
        if (g) g.ordre = (q) => { q.geste = 0.5; };
      }
      this.son(435, 435, 0.5, 0.05, "square"); setTimeout(() => this.actif && this.son(488, 488, 0.5, 0.05, "square"), 550);
      a = this.azimut(c, 8, 2.6, -0.5, v ? Math.atan2(c[0] - v.x, c[1] - v.y) : a);          // l'ambulance reste derrière eux
    }, image: (k) => this.arc(c, a - DOUX(k) * 0.5, 9 - k * 2.5, 2.8 - k * 0.9) });
    plans.push(...this.retour("Plus tard…", hopital || "Les secours vous remettent sur pied", () => { document.body.classList.remove("mort"); return deplacer(); }));
    this.lancer("mort", plans);
  }

  // ---------------------------------------------------------------- arrestation : mains en l'air, menottes, départ, puis la sortie
  arrestation({ type, corps, agent, motif, lieu }, deplacer) {
    const J = this.J, x = J.x, y = J.y, cap = J.cap, z = J.z, M = this.vie.monde, eau = M.dansEau(x, y), av = [Math.sin(cap), Math.cos(cap)], police = type === "police";
    const T = { haut: police ? 0x1a2036 : 0x5f86b5, bas: 0x1a2036, coiffe: "casquette", couvre: 0x14182a, jupe: false }, c = [x, y, z + 1.25];
    let moi = null, g1 = null, g2 = null, v = null, a = 0;
    const plans = [];
    if (!eau) {
      plans.push({ d: 3.4, debut: () => {
        this.titre("INTERPELLÉ", motif, "#6fb4ff"); this.son(110, 55, 0.9, 0.35);
        moi = this.acteur(x, y, MOI, { cap, brasL: [2.85, 2.85] }); v = this.auto(type, x, y);
        [g1, g2] = [-1, 1].map((s) => {
          const libre = [3, 2.2, 1.4].find((r) => !J.dedans(x + av[0] * r + av[1] * s * 1.3, y + av[1] * r - av[0] * s * 1.3, 0.3)) || 1, px = x + av[0] * libre + av[1] * s * 1.3, py = y + av[1] * libre - av[0] * s * 1.3, f = Math.random() < 0.5 ? 1 : 0;
          const g = this.acteur(px, py, T, { f, cap: Math.atan2(x - px, y - py), vise: true, nom: police ? "Police" : "Gendarmerie", metier: agent[f] }); if (g) g.ordre = () => {}; return g;
        });
        a = this.azimut(c, 5.4, 0.9, 0.6, cap + 1.5);
        if (g1) this.vie.dire(g1, `${police ? "Police" : "Gendarmerie"} nationale ! Les mains en l'air !`, 3.2);
      }, image: (k) => this.arc([x + av[0], y + av[1], c[2]], a + DOUX(k) * 0.6, 5.8 - k * 1.2, 0.7 + k * 0.6) });
      plans.push({ d: 4.2, debut: () => {
        this.titre(); this.son(2600, 1700, 0.07, 0.12, "triangle"); setTimeout(() => this.actif && this.son(2900, 1900, 0.07, 0.12, "triangle"), 160);
        if (moi) moi.brasL = [-0.55, -0.55];
        const but = v ? v.sortie() : [x + av[0] * 6, y + av[1] * 6], p = (g, dx, dy) => { if (g) { g.vise = false; g.geste = 0; g.ordre = (q, dt) => { if (this.vie.aller(q, but[0] + dx, but[1] + dy, 1.25, dt, 0.5)) q.u = 0; }; } };
        const w = Math.atan2(but[0] - x, but[1] - y); p(moi, 0, 0);
        if (g1) { g1.x = x - Math.sin(w) * 0.75; g1.y = y - Math.cos(w) * 0.75; p(g1, -Math.sin(w) * 0.75, -Math.cos(w) * 0.75); g1.brasL = [1.1, 1.1]; }
        if (g2) { g2.x = x + Math.cos(w) * 0.9; g2.y = y - Math.sin(w) * 0.9; p(g2, Math.cos(w) * 0.9, -Math.sin(w) * 0.9); }
        a = this.azimut(c, 6, 1, 0, w + 1.4); if (g1) this.vie.dire(g1, "Vous avez le droit de garder le silence. Et d'écouter la radio.", 4);
      }, image: (k) => { const s = moi || { x, y, z }; this.arc([s.x, s.y, s.z + 1.2], a + k * 0.25, 5.4, 0.9); } });
      plans.push({ d: 3.2, debut: () => {
        if (!v) { this.t = 9; return; }
        for (const g of [moi, g1, g2]) if (g) g.parti = true;
        this.titre("", ""); this.vie.incidents.rentrer(v, true); v.perdu = false; v.mission = true; a = this.azimut([v.x, v.y, v.z + 1], 8, 2.4, 0, v.cap + 2.2); c.splice(0, 3, v.x + Math.sin(a) * 8, v.y + Math.cos(a) * 8, v.z + 3.4);
      }, image: () => { if (v) this.cadrer(...c, v.x, v.y, v.z + 0.8); } });
    } else plans.push({ d: 2.5, v: 0.4, debut: () => { this.titre("INTERPELLÉ", motif, "#6fb4ff"); a = this.azimut(c, 7, 3); }, image: (k) => this.arc(c, a + k * 0.5, 7, 3) });
    plans.push(...this.retour("Plus tard…", lieu ? `Libre, devant : ${lieu}` : `Relâché par ${corps}`, deplacer));
    this.lancer("arrestation", plans);
  }

  // ---------------------------------------------------------------- accident : ralenti autour du choc, puis on reprend la main
  accident(kmh, caserne) {
    if (this.actif || this.J.enCourse || performance.now() - this.dernier < REPOS) return false;
    this.dernier = performance.now(); const J = this.J, pied = J.mode === "pied"; let a = 0, moi = null;
    const c = () => [J.x, J.y, J.z + 0.9], r = J.mode === "avion" || J.mode === "helico" ? 24 : pied ? 5 : 8.5, h = r * 0.32;
    this.lancer("accident", [{ d: 3.2, v: 0.22, debut: () => {
      this.titre("ACCIDENT", [kmh > 5 ? `Choc à ${Math.round(kmh)} km/h` : "", caserne ? `secours prévenus : ${caserne}` : ""].filter(Boolean).join(" · "), "#ffbe3c"); this.son(90, 28, 1.4, 0.5); this.vie.armes.bruit([900, 0.5, 0.8], 0);
      if (pied && !this.vie.monde.dansEau(J.x, J.y)) { moi = this.acteur(J.x, J.y, MOI, { cap: J.cap }); if (moi) { moi.sol = { vx: 0, vy: 0, vz: 2.5, h: 0.3, t: 0 }; moi.couche = 0.3; } }
      a = this.azimut(c(), r, h, 1.2, J.cap + 0.8);
    }, image: (k) => {
      this.arc(c(), a + DOUX(k) * 1.2, r * (1 - 0.18 * k), h * (0.7 + 0.6 * k), Math.max(0, 0.25 - k) * r * 0.05);
      if (moi && k > 0.75 && moi.sol) { moi.sol = null; moi.couche = 0; moi.saut = 0; }
    } }]);
    return true;
  }
}
