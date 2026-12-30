// Courses entre joueurs d'un salon, sur de vrais tracés (circuits.js). Le serveur mène l'appel, la grille, les feux et le classement ;
// ici : mise en grille, portes à franchir, fléchage au sol, affichage. Les voitures des autres se traversent.
//   N ou Retour arrière (croix bas à la manette) : remettre la voiture à la dernière porte. Pas de codes, de police ni de circulation pendant la course.
import * as THREE from "../vendor/three.module.min.js";
import { CIRCUITS } from "./circuits.js";
import { pisteDe, centre, hors, construireBornage } from "./piste.js";

const LARGE = 16, PAS = 5, CLE = "monde-jeton", FLECHES = 14;      // m : demi-largeur d'une porte, pas du tracé rééchantillonné
export const chrono = (ms) => { const c = Math.floor(ms / 10); return `${Math.floor(c / 6000)}:${String(Math.floor(c / 100) % 60).padStart(2, "0")},${String(c % 100).padStart(2, "0")}`; };
const propre = (s) => String(s).replace(/[<>&"]/g, "").slice(0, 14);
export const circuit = (id) => CIRCUITS.find((c) => c.id === id);
export const longueur = (c) => `${((c.portes[c.portes.length - 1] - c.portes[0]) * Math.max(1, c.tours) / 1000).toFixed(1).replace(".", ",")} km${c.tours > 1 ? `, ${c.tours} tours` : ""}`;
// jeton secret de l'appareil : le serveur n'en garde qu'une empreinte, pour les temps et les points
export function jeton() {
  let j = ""; try { j = localStorage.getItem(CLE) || ""; } catch { /* stockage refusé */ }
  if (!/^[0-9a-f]{32}$/.test(j)) { j = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join(""); try { localStorage.setItem(CLE, j); } catch { /* stockage refusé */ } }
  return j;
}

export class Course {
  constructor({ scene, joueur, vie, toast, enLigne }) {
    Object.assign(this, { scene, J: joueur, vie, toast, enLigne, etat: null, appel: null });
    const bloc = (id) => { const e = document.createElement("div"); e.id = id; document.body.append(e); return e; };
    this.boite = bloc("course"); this.boite.className = "panneau"; this.gros = bloc("decompte");
    addEventListener("keydown", (e) => {
      if (this.etat !== "course" || this.enLigne.ouvert || !(e.code === "KeyN" || e.code === "Backspace")) return;
      e.stopImmediatePropagation(); e.preventDefault(); if (!e.repeat) this.remettre();
    }, true);
  }
  get id() { return this.enLigne.id; }

  // ---------------------------------------------------------------- tracé
  preparer(c) {
    this.C = c; const s = [0]; for (let k = 1; k < c.p.length; k++) s.push(s[k - 1] + Math.hypot(c.p[k][0] - c.p[k - 1][0], c.p[k][1] - c.p[k - 1][1]));
    this.L = s[s.length - 1]; this.s = s; this.p = c.p;
    // l'axe suivi (portes, flèches, grille) est le milieu de la piste élargie ; les distances restent celles du tracé
    if (pisteDe(c.id)) { const n = Math.ceil(this.L / 4), S = [], P = []; for (let k = 0; k <= n; k++) { const d = this.L * k / n, [x, y] = this.en(Math.min(d, this.L - 0.01)); S.push(d); P.push(centre(c.id, x, y)); } this.s = S; this.p = P; }
    this.nb = c.portes.length - 1; this.N = this.nb * Math.max(1, c.tours);
  }
  // point du tracé à la distance d : [x, y, cap]
  en(d) {
    const { s, L, C, p } = this; if (C.tours) d = ((d % L) + L) % L; else d = Math.max(0, Math.min(L, d));
    let a = 1, b = s.length - 1; while (a < b) { const m = (a + b) >> 1; if (s[m] < d) a = m + 1; else b = m; }
    const t = (d - s[a - 1]) / (s[a] - s[a - 1] || 1), q = p[a - 1], r = p[a];
    return [q[0] + (r[0] - q[0]) * t, q[1] + (r[1] - q[1]) * t, Math.atan2(r[0] - q[0], r[1] - q[1])];
  }
  // cap lissé : direction de la route quelques mètres avant et après
  cap(d) { const a = this.en(d - 6), b = this.en(d + 6); return Math.hypot(b[0] - a[0], b[1] - a[1]) > 3 ? Math.atan2(b[0] - a[0], b[1] - a[1]) : this.en(d)[2]; }
  distance(n) { return n <= 0 ? this.C.portes[0] : this.C.portes[((n - 1) % this.nb) + 1]; }
  porte(n) { const d = this.distance(n), [x, y] = this.en(d); return [x, y, this.cap(d), d]; }

  // ---------------------------------------------------------------- messages du serveur ; vrai si le message est pour nous
  recevoir(o) {
    const nom = (id) => (id === this.id ? "Vous" : propre((this.enLigne.autres.get(id) || {}).nom || "?"));
    switch (o.t) {
      case "course": {
        const c = circuit(o.c); if (!c) return true; const neuf = !this.appel;
        this.appel = { c, par: propre(o.par), id: o.id, fin: performance.now() + o.fin, i: o.i, moi: o.i.includes(this.id) };
        if (neuf && o.id !== this.id) this.toast(`${this.appel.par} propose une course : ${c.nom}. Touche I pour participer`); return true;
      }
      case "grille": this.appel = null; if (o.ordre.includes(this.id) && circuit(o.c)) this.grille(circuit(o.c), o.ordre); return true;
      case "feux": if (this.etat === "grille") {
        this.etat = "feux"; this.t0 = performance.now() + o.dans; this.bip = 4; this.pilotes = new Map(o.ordre.map((id) => [id, { id, nom: nom(id), n: 0, ms: 0, abandon: false }]));
      } return true;
      case "rang": { const p = this.pilotes && this.pilotes.get(o.id); if (p) { p.n = o.n; p.ms = o.ms; if (o.n === this.N && o.id !== this.id && this.etat) this.toast(`${p.nom} a fini en ${chrono(o.ms)}`); } return true; }
      case "abandon": { const p = this.pilotes && this.pilotes.get(o.id); if (p) p.abandon = true; if (o.id === this.id && this.etat) { this.toast("Vous quittez la course"); this.liberer(); } return true; }
      case "dernier": if (this.etat === "course") this.toast(`Premier arrivé : encore ${Math.round(o.dans / 1000)} s pour finir`); return true;
      case "annulee": this.appel = null; if (this.etat) { this.toast("Course annulée"); this.liberer(); } return true;
      case "resultat": this.resultat(o); return true;
      case "temps": this.temps = o; return true;
      case "pilotes": this.classement = o; return true;
    }
    return false;
  }
  coupure() { this.appel = null; if (this.etat) { this.toast("Liaison perdue : course arrêtée"); this.liberer(); } }

  grille(c, ordre) {
    const J = this.J, k = ordre.indexOf(this.id); this.liberer(); this.preparer(c);
    const d = c.portes[0] - 9 - 8 * Math.floor(k / 2), [x, y] = this.en(d), cap = this.cap(d), e = k % 2 ? 1.6 : -1.6;
    this.place = [x + Math.cos(cap) * e, y - Math.sin(cap) * e, cap]; this.etat = "attente"; document.body.classList.add("en-course"); this.n = 1; this.avant = null; this.pilotes = null; this.fini = 0;
    this.vie.codes.actifs.clear(); this.vie.incidents.lever(); if (this.enLigne.ouvert) this.enLigne.fermer();
    this.toast(`${c.nom} : ${longueur(c)}`); J.fige = true;
  }
  // au bon endroit, dès que rien d'autre n'est en cours (cinématique, chargement)
  installer() {
    const J = this.J; if (this.vie.cinema && this.vie.cinema.actif) return;
    if (this.etat === "attente") { J.enCourse = false; if (J.mode !== "pied") J.changerMode("pied"); J.allerA(...this.place); this.etat = "chargement"; return; }
    if (J.attente) return;
    J.changerMode("voiture"); this.poserVoiture(Infinity, ...this.place);      // la grille peut être sur un pont
    J.voiture.camInit = false; J.enCourse = true; this.vie.vider(); this.zPorte = J.voiture.z; this.monter();
    this.etat = "grille"; this.enLigne.envoyer({ t: "pret" });
  }
  poserVoiture(z, x, y, cap) { const J = this.J, V = J.voiture; this.vie.dalles.aAltitude(z, () => V.placer(x, y, cap)); J.x = x; J.y = y; J.z = V.z; }
  liberer() { this.etat = null; document.body.classList.remove("en-course"); this.J.fige = false; this.J.enCourse = false; this.gros.textContent = ""; this.demonter(); this.boite.style.display = "none"; }
  remettre() {
    const t = performance.now(); if (this.fini || t < (this.repit || 0)) return; this.repit = t + 1500;
    const [x, y, cap] = this.porte(this.n - 1); this.poserVoiture(this.zPorte + 1, x, y, cap); this.avant = null; this.toast("Voiture remise à la dernière porte");
  }
  abandonner() { this.enLigne.envoyer({ t: "abandon" }); if (this.etat) this.liberer(); }

  resultat(o) {
    const c = circuit(o.c); if (!c) return; const moi = o.l.find((p) => p[0] === this.id); if (this.etat || moi) this.liberer(); if (!moi) return;
    const L = o.l.map(([id, nom, ms, gain], k) => `<div class="${id === this.id ? "moi" : ""}">${ms === null ? "–" : k + 1}. ${propre(nom)} <b>${ms === null ? "abandon" : chrono(ms)}</b>${gain === null ? "" : ` <i>${gain >= 0 ? "+" : ""}${+gain} pts</i>`}</div>`).join("");
    this.boite.innerHTML = `<h3>${c.nom}</h3>${L}${moi[4] === 2 ? "<em>Record du circuit !</em>" : moi[4] === 1 ? "<em>Votre meilleur temps</em>" : ""}`; this.boite.style.display = "block"; this.efface = performance.now() + 15000;
  }

  // ---------------------------------------------------------------- portes et flèches
  monter() {
    this.demonter(); if (pisteDe(this.C.id)) { this.bornage = construireBornage(this.C.id); this.scene.add(this.bornage); this.J.bornes = (x, y) => hors(this.C.id, x, y); }
    const G = this.groupe = new THREE.Group(), mat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, toneMapped: false, fog: false, depthWrite: false, side: THREE.DoubleSide });
    const damier = document.createElement("canvas"); damier.width = 128; damier.height = 16; const g = damier.getContext("2d");
    for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? "#111" : "#fff"; g.fillRect(i * 8, j * 8, 8, 8); }
    this.tex = new THREE.CanvasTexture(damier); this.tex.colorSpace = THREE.SRGBColorSpace;
    const poteau = new THREE.CylinderGeometry(0.16, 0.16, 7, 8).translate(0, 3.5, 0), bande = new THREE.PlaneGeometry(12.8, 1.1).translate(0, 6.4, 0);
    this.arches = [["#ffd23a", 0.92], ["#ffffff", 0.4]].map(([c, o]) => {
      const A = new THREE.Group(), m = mat(c, o), f = mat("#ffffff", 1); f.map = this.tex;
      for (const x of [-6.4, 6.4]) { const p = new THREE.Mesh(poteau, m); p.position.x = x; A.add(p); }
      const b = new THREE.Mesh(bande, m); A.add(b); A.userData = { b, m, f }; G.add(A); return A;
    });
    const fl = new THREE.BufferGeometry(); fl.setAttribute("position", new THREE.Float32BufferAttribute([-1.1, 0, 0.5, 0, 0, -0.9, 0, 0, -0.1, 0, 0, -0.9, 1.1, 0, 0.5, 0, 0, -0.1], 3));
    const mf = mat("#ffd23a", 0.75); this.fleches = Array.from({ length: FLECHES }, () => { const f = new THREE.Mesh(fl, mf); f.rotation.order = "YXZ"; G.add(f); return f; });
    this.scene.add(G); this.placerArches();
  }
  demonter() {
    if (this.bornage) { this.scene.remove(this.bornage); this.bornage.traverse((o) => o.geometry && o.geometry.dispose()); this.bornage = null; this.J.bornes = null; }
    const G = this.groupe; if (!G) return; this.scene.remove(G); G.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); for (const A of this.arches) { A.userData.m.dispose(); A.userData.f.dispose(); } this.tex.dispose(); this.groupe = null; }
  placerArches() {
    this.arches.forEach((A, k) => {
      const n = this.n + k; A.visible = n <= this.N; if (!A.visible) return;
      const [x, y, cap] = this.porte(n), z = this.vie.dalles.marche(x, y); A.position.set(x, Number.isNaN(z) ? this.J.z : z, -y); A.rotation.y = -cap; A.userData.b.material = n === this.N ? A.userData.f : A.userData.m;
    });
  }
  // où en est-on sur le tracé, entre la porte passée et la suivante
  avance() {
    const V = this.J.voiture, a = this.n === 1 ? this.C.portes[0] - 80 : this.distance(this.n - 1), b = this.distance(this.n), fin = b > a ? b : b + this.L; let m = a, dm = 1e9;
    for (let d = a - 10; d <= fin + 5; d += PAS) { const [x, y] = this.en(d), e = (x - V.x) ** 2 + (y - V.y) ** 2; if (e < dm) { dm = e; m = d; } }
    return [m, Math.sqrt(dm), Math.max(0, fin - m)];
  }
  flecher() {
    const [s] = this.avance(), D = this.vie.dalles, d0 = Math.ceil((s + 8) / 9) * 9;
    this.fleches.forEach((f, k) => {
      const d = d0 + k * 9, [x, y] = this.en(d), z = D.marche(x, y); f.visible = !Number.isNaN(z) && (this.C.tours > 0 || d < this.L) && !(this.n === this.N && this.C.tours && d > this.distance(this.N) + 5 && s < this.distance(this.N));
      if (!f.visible) return;
      const cap = this.cap(d), z2 = D.marche(x + Math.sin(cap) * 2, y + Math.cos(cap) * 2); f.position.set(x, z + 0.7, -y); f.rotation.set(Number.isNaN(z2) ? 0 : Math.atan2(z2 - z, 2), -cap, 0);
    });
  }

  // ---------------------------------------------------------------- à chaque image, après le joueur
  maj() {
    const t = performance.now();
    if (this.efface && t > this.efface) { this.efface = 0; if (!this.etat) this.boite.style.display = "none"; }
    if (this.appel) { if (t > this.appel.fin + 5000) this.appel = null; else if (!this.etat) return this.dire(`<h3>${this.appel.c.nom}</h3>Départ dans ${Math.max(0, Math.ceil((this.appel.fin - t) / 1000))} s · ${this.appel.i.length} inscrit${this.appel.i.length > 1 ? "s" : ""}<br>${this.appel.moi ? "Vous participez" : "<b>I</b> : participer"}`); }
    else if (!this.etat && !this.efface && this.boite.style.display === "block") this.boite.style.display = "none";
    if (!this.etat) return;
    this.efface = 0;
    if (this.etat === "attente" || this.etat === "chargement") { this.dire(`<h3>${this.C.nom}</h3>Mise en place sur la grille…`); return this.installer(); }
    if (this.etat === "grille") { this.flecher(); return this.dire(`<h3>${this.C.nom}</h3>${longueur(this.C)}<br>On attend les autres pilotes…`); }
    if (this.etat === "feux") {
      const r = Math.ceil((this.t0 - t) / 1000);
      if (r > 0) { if (r < this.bip) { this.bip = r; this.son(440, 0.12); } this.gros.textContent = r <= 3 ? r : ""; this.flecher(); return this.dire(`<h3>${this.C.nom}</h3>${longueur(this.C)}<br><b>N</b> : revenir à la dernière porte`); }
      this.etat = "course"; this.J.fige = false; this.gros.textContent = "Partez !"; this.son(880, 0.4); this.avant = null;
    }
    if (t - this.t0 > 1200 && !this.fini) this.gros.textContent = "";
    const V = this.J.voiture;
    if (!this.fini) { this.passer(V, t); if (!this.fini) this.flecher(); }
    this.avant = [V.x, V.y, t];
    if (t > (this.prochain || 0)) { this.prochain = t + 90; this.tableau(t); }
  }
  passer(V, t) {
    if (!this.avant) return;
    const [x, y, cap] = this.porte(this.n), sx = Math.sin(cap), cy = Math.cos(cap), le = (a, b) => (a - x) * sx + (b - y) * cy, l0 = le(this.avant[0], this.avant[1]), l1 = le(V.x, V.y);
    if (!(l0 < 0 && l1 >= 0) || Math.hypot(V.x - this.avant[0], V.y - this.avant[1]) > 30) return;
    const cote = Math.abs((V.x - x) * cy - (V.y - y) * sx); if (cote > LARGE) { if (cote < 60) this.toast("Porte manquée : N pour revenir en piste"); return; }
    const ms = Math.round(this.avant[2] + (t - this.avant[2]) * (-l0 / (l1 - l0 || 1)) - this.t0);
    this.enLigne.envoyer({ t: "porte", n: this.n, ms }); this.son(this.n === this.N ? 990 : 660, this.n === this.N ? 0.5 : 0.07);
    const moi = this.pilotes.get(this.id); if (moi) { moi.n = this.n; moi.ms = ms; }
    if (this.n === this.N) { this.fini = ms; this.J.enCourse = false; this.gros.textContent = chrono(ms); for (const f of this.fleches) f.visible = false; for (const A of this.arches) A.visible = false; return; }
    if (this.C.tours > 1 && this.n % this.nb === 0) this.toast(this.n / this.nb === this.C.tours - 1 ? "Dernier tour" : `Tour ${this.n / this.nb + 1}`);
    this.zPorte = V.z; this.n++; this.placerArches();
  }
  // classement en direct : portes franchies, puis distance à la porte suivante
  ordre() {
    const reste = (p) => { const V = p.id === this.id ? this.J.voiture : this.enLigne.autres.get(p.id); if (!V || V.x === undefined || p.n >= this.N) return 0; const [x, y] = this.porte(p.n + 1); return Math.hypot(V.x - x, V.y - y); };
    return [...this.pilotes.values()].map((p) => [p, reste(p)]).sort(([a, da], [b, db]) => a.abandon - b.abandon || b.n - a.n || (a.n === this.N ? a.ms - b.ms : da - db)).map(([p]) => p);
  }
  tableau(t) {
    const l = this.ordre(), k = l.findIndex((p) => p.id === this.id) + 1, tour = Math.min(this.C.tours, Math.floor((this.n - 1) / this.nb) + 1);
    const lignes = l.length > 1 ? l.slice(0, 6).map((p, i) => `<div class="${p.id === this.id ? "moi" : ""}">${i + 1}. ${p.nom}${p.abandon ? " · abandon" : p.n === this.N ? ` · ${chrono(p.ms)}` : ""}</div>`).join("") : "";
    this.dire(`<h3>${chrono(this.fini || t - this.t0)}</h3>${l.length > 1 ? `<b>${k}${k === 1 ? "er" : "e"}</b> sur ${l.length} · ` : ""}${this.C.tours > 1 ? `tour ${tour}/${this.C.tours} · ` : ""}porte ${this.fini ? this.N : this.n - 1}/${this.N}${lignes}${this.fini && l.length > 1 ? "On attend les autres…" : ""}`);
  }
  dire(h) { if (h !== this.dit) { this.dit = h; this.boite.innerHTML = h; } this.boite.style.display = "block"; }
  son(f, d) {
    try {
      const A = (this.audio ||= new AudioContext()), o = A.createOscillator(), g = A.createGain(), t = A.currentTime;
      o.frequency.value = f; o.type = "square"; g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + d); o.connect(g).connect(A.destination); o.start(t); o.stop(t + d);
    } catch { /* pas de son */ }
  }
  // tracé sur la mini-carte et la grande carte
  dessiner(g, ver, e) {
    if (!this.etat || !this.C) return;
    g.save(); g.lineJoin = "round"; g.beginPath(); this.C.p.forEach(([x, y], k) => { const q = ver(x, y); k ? g.lineTo(...q) : g.moveTo(...q); });
    g.strokeStyle = "#000a"; g.lineWidth = e; g.stroke(); g.strokeStyle = "#ffd23a"; g.lineWidth = e * 0.55; g.stroke();
    const [x, y] = this.porte(Math.min(this.n, this.N)), [a, b] = ver(x, y); g.fillStyle = "#fff"; g.strokeStyle = "#c22"; g.lineWidth = e / 2; g.beginPath(); g.arc(a, b, e, 0, 7); g.fill(); g.stroke(); g.restore();
  }
}
