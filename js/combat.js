// Combats entre joueurs d'un salon. On n'y entre que volontairement, comme pour une course : appel de 25 s, puis assaut dans une arène
// autour de celui qui propose. Chacun pour soi (10 éliminations) ou deux équipes (20). Le serveur tient la vie et les scores ; le jeu du tireur
// annonce ses touches (on touche ce que l'on voit). Personne d'autre ne peut être blessé. Ni police, ni codes, ni aéronef pendant l'assaut.
import * as THREE from "../vendor/three.module.min.js";

const CAMPS = ["#5fb4ff", "#ff6a55"], NOMS = ["Bleus", "Rouges"], ENVOI = 100;
const propre = (s) => String(s).replace(/[<>&"]/g, "").slice(0, 14), r2 = (v) => Math.round(v * 100) / 100;
// boîte d'un joueur au volant, par genre d'état : demi-largeur, demi-longueur, hauteur ; part des balles qui passe
const BOITES = { 1: [0.9, 2, 1.5, 0.45], 2: [0.45, 1.1, 1.7, 0.9], 3: [1.1, 2.6, 1.6, 0.6], 4: [5, 7, 4, 0.5], 5: [1.6, 6, 3.5, 0.5], 6: [1.1, 2.6, 2.2, 0.4] };

export class Combat {
  constructor({ scene, joueur, vie, toast, enLigne }) {
    Object.assign(this, { scene, J: joueur, vie, toast, L: enLigne, etat: null, appel: null, pv: 100, tirs: [], touches: [], booms: [], envoi: 0 });
    const bloc = (id) => { const e = document.createElement("div"); e.id = id; document.body.append(e); return e; };
    this.boite = bloc("combat"); this.boite.className = "panneau"; this.gros = bloc("elimine"); vie.armes.combat = this;
  }
  get id() { return this.L.id; }
  get A() { return this.vie.armes; }
  get actif() { return this.etat === "assaut"; }
  allie(id) { const p = this.j && this.j.get(id), m = this.j && this.j.get(this.id); return !!(this.eq && p && m && p.camp === m.camp); }

  // ---------------------------------------------------------------- messages du serveur
  recevoir(o) {
    const nom = (id) => (id === this.id ? "vous" : propre((this.j && this.j.get(id) || this.L.autres.get(id) || {}).nom || "?"));
    switch (o.t) {
      case "combat": { const neuf = !this.appel; this.appel = { ...o, par: propre(o.par), moi: o.i.includes(this.id), fin: performance.now() + o.fin }; if (neuf && o.id !== this.id) this.toast(`${this.appel.par} propose un combat${o.eq ? " en équipes" : ""}. Touche I pour participer`); return true; }
      case "combatnul": this.appel = null; this.toast("Combat annulé : pas assez de joueurs"); return true;
      case "assaut": this.appel = null; if (o.j.some((p) => p[0] === this.id)) this.entrer(o); else this.toast("Un combat commence dans le salon"); return true;
      case "f": if (this.actif) this.montrer(o); return true;
      case "pv": if (this.actif) { if (o.id === this.id) { this.encaisse(o.pv, o.par); } else { const a = this.L.autres.get(o.id); if (a) a.pv = o.pv; } } return true;
      case "elim": if (this.actif) {
        for (const [id, s, m] of o.s) { const p = this.j.get(id); if (p) { p.s = s; p.morts = m; } }
        const q = this.j.get(o.id); if (q) q.mort = true;
        if (o.par === this.id) { this.pv = o.pv; this.A.sante = o.pv; this.A.marquer(true); this.toast(`Vous éliminez ${nom(o.id)}`); }
        else this.toast(o.id === this.id ? (o.par ? `${nom(o.par)} vous élimine` : "Vous êtes hors combat") : o.par ? `${nom(o.par)} élimine ${nom(o.id)}` : `${nom(o.id)} est hors combat`);
        if (o.id === this.id) this.tomber(o.par ? nom(o.par) : ""); this.afficher();
      } return true;
      case "retour": if (this.actif) { const p = this.j.get(o.id); if (p) p.mort = false; const a = this.L.autres.get(o.id); if (a) a.pv = 100; if (o.id === this.id) this.renaitre(); } return true;
      case "deserte": if (this.j) { this.j.delete(o.id); if (o.id === this.id) { this.toast("Vous quittez le combat"); this.liberer(); } else this.afficher(); } return true;
      case "fincombat": this.fin(o); return true;
    }
    return false;
  }
  coupure() { this.appel = null; if (this.etat) { this.toast("Liaison perdue : combat arrêté"); this.liberer(); } }
  proposer(eq) { const J = this.J; this.L.envoyer({ t: "combat", eq, x: r2(J.x), y: r2(J.y) }); }

  // ---------------------------------------------------------------- assaut
  entrer(o) {
    const J = this.J; this.liberer(); this.vie.codes.actifs.clear(); this.vie.incidents.lever(); if (this.L.ouvert) this.L.fermer();
    this.etat = "assaut"; this.eq = o.eq; this.but = o.but; this.arene = [o.x, o.y, o.r]; this.t1 = performance.now() + o.fin; this.pv = 100;
    this.j = new Map(o.j.map(([id, nom, camp]) => [id, { id, nom: propre(nom), camp, s: 0, morts: 0, mort: false }]));
    for (const a of this.L.autres.values()) { a.pv = 100; const p = this.j.get(a.id); if (p && this.eq) this.L.nommer(a, a.nom, CAMPS[p.camp]); }
    J.enCombat = true; document.body.classList.add("en-combat"); this.mur(); this.renaitre(true);
    const m = this.j.get(this.id); this.toast(this.eq ? `Équipe des ${NOMS[m.camp]} : ${this.but} éliminations pour gagner` : `Chacun pour soi : ${this.but} éliminations pour gagner`); this.afficher();
  }
  // un point au bord d'une route de l'arène, loin des autres combattants
  place() {
    const [cx, cy, r] = this.arene, D = this.vie.dalles, E = [...this.j.values()].filter((p) => p.id !== this.id && !p.mort && !this.allie(p.id)).map((p) => this.L.autres.get(p.id)).filter((a) => a && a.x !== undefined); let m = null;
    for (let k = 0; k < 24; k++) {
      const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r * 0.85; let x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d; const R = D.routePres(x, y, 60); if (R) [x, y] = R;
      if (Math.hypot(x - cx, y - cy) > r * 0.92 || Number.isNaN(D.marche(x, y)) || D.dansEau(x, y)) continue;
      const s = Math.min(150, ...E.map((q) => Math.hypot(q.x - x, q.y - y))) + (R ? 30 : 0); if (!m || s > m[2]) m = [x, y, s];
    }
    return m || [cx, cy, 0];
  }
  renaitre(debut = false) {
    const J = this.J, A = this.A; this.gros.textContent = ""; document.body.classList.remove("mort"); J.fige = false; this.pv = 100; A.sante = 100; A.gilet = 0; A.remplir(); if (debut && A.i < 2) A.choisir(5);
    const [x, y] = this.place(); if (J.mode !== "pied") J.changerMode("pied"); J.allerA(x, y, Math.atan2(this.arene[0] - x, this.arene[1] - y)); this.mort = false; this.abri = performance.now() + (debut ? 8000 : 3000);
  }
  encaisse(pv, par) {
    const n = this.pv - pv; this.pv = pv; this.A.sante = Math.max(1, pv); if (n <= 0) return; this.A.ui.degats.style.opacity = Math.min(1, 0.35 + n / 60);
    const a = this.L.autres.get(par); if (a && a.x !== undefined) this.venu = [a.x, a.y, performance.now() + 1500];
  }
  // dégâts venus du décor, d'une chute ou de ses propres explosions : le serveur les retire
  subir(n) { if (this.actif && !this.mort && n > 0.5) this.L.envoyer({ t: "subir", d: r2(Math.min(100, n)) }); }
  tomber(par) {
    const J = this.J; this.mort = true; this.pv = 0; this.A.tenu = false; this.A.zoom = false; if (J.mode !== "pied") J.changerMode("pied"); J.fige = true; J.touches.clear();
    document.body.classList.add("mort"); this.gros.innerHTML = `ÉLIMINÉ<small>${par ? `par ${par}` : "hors combat"} · retour dans 5 s</small>`;
  }
  liberer() {
    if (this.etat) { this.J.fige = false; document.body.classList.remove("mort", "en-combat"); this.gros.textContent = ""; this.A.sante = 100; for (const a of this.L.autres.values()) { a.g.couche = 0; a.g.vise = false; this.L.nommer(a, a.nom); } }
    this.etat = null; this.J.enCombat = false; this.mort = false; this.j = null; this.boite.style.display = "none"; this.tirs = []; this.touches = []; this.booms = [];
    if (this.cercle) { this.scene.remove(this.cercle); this.cercle.geometry.dispose(); this.cercle.material.dispose(); this.cercle = null; }
  }
  fin(o) {
    const moi = o.l.find((p) => p[0] === this.id), etait = this.actif; if (etait) this.liberer(); if (!moi || !etait) return;
    const L = o.l.map(([id, nom, s, m, c], k) => `<div class="${id === this.id ? "moi" : ""}">${k + 1}. ${o.eq ? `<b style="color:${CAMPS[c]}">●</b> ` : ""}${propre(nom)} <b>${+s}</b> <i>${+m} chute${m > 1 ? "s" : ""}</i></div>`).join("");
    const titre = o.eq ? (o.s[0] === o.s[1] ? "Égalité" : `Victoire des ${NOMS[o.s[0] > o.s[1] ? 0 : 1]} ${Math.max(...o.s)} à ${Math.min(...o.s)}`) : o.l.length > 1 && o.l[0][2] === o.l[1][2] ? "Égalité" : `Victoire de ${propre(o.l[0][1])}`;
    this.boite.innerHTML = `<h3>${titre}</h3>${L}`; this.boite.style.display = "block"; this.efface = performance.now() + 15000;
  }
  // limite de l'arène : un voile de lumière
  mur() {
    const [x, y, r] = this.arene, z = this.vie.dalles.hauteur(x, y) || this.J.z;
    this.cercle = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 120, 72, 1, true), new THREE.MeshBasicMaterial({ color: 0xff5a30, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, fog: false }));
    this.cercle.position.set(x, z + 20, -y); this.scene.add(this.cercle);
  }

  // ---------------------------------------------------------------- cibles, vues par armes.js
  // adversaires que l'on peut toucher (repère du jeu)
  cibles() {
    if (!this.actif || this.mort) return [];
    const l = []; for (const p of this.j.values()) if (p.id !== this.id && !p.mort && !this.allie(p.id)) { const a = this.L.autres.get(p.id); if (a && a.x !== undefined && a.e) l.push(a); } return l;
  }
  // premier adversaire sur une ligne : { t, a, tete }
  ligne(o, d, portee) {
    let m = null;
    for (const a of this.cibles()) {
      const B = BOITES[a.e[0]], c = B ? -a.e[5] : 0, s = Math.sin(c), k = Math.cos(c), [l, L, h] = B || [0.36, 0.36, 1.85], ax = o[0] - a.x, ay = o[1] - a.y;
      const p = [ax * k - ay * s, ax * s + ay * k, o[2] - a.z], q = [d[0] * k - d[1] * s, d[0] * s + d[1] * k, d[2]], mi = [-l, -L, 0], ma = [l, L, h]; let u = 0, v = m ? m.t : portee;
      for (let i = 0; i < 3 && u <= v; i++) { if (Math.abs(q[i]) < 1e-9) { if (p[i] < mi[i] || p[i] > ma[i]) u = Infinity; continue; } const e = (mi[i] - p[i]) / q[i], f = (ma[i] - p[i]) / q[i]; u = Math.max(u, Math.min(e, f)); v = Math.min(v, Math.max(e, f)); }
      if (u <= v) m = { t: u, a, tete: !B && o[2] + d[2] * u > a.z + 1.5 };
    }
    return m;
  }
  toucher(a, degats, arme, balle = true) { const B = BOITES[a.e[0]]; this.touches.push([a.id, r2(degats * (balle && B ? B[3] : 1)), arme]); }
  tir(arme, de, a) { if (this.actif && this.tirs.length < 4) this.tirs.push([arme, ...de.map(r2), ...a.map(r2)]); }
  // explosion de l'un de mes projectiles : dégâts aux adversaires proches, et image pour tous
  boum(p, R, F, feu = false) {
    if (!this.actif) return; if (this.booms.length < 4 && !(feu && feu.vu)) this.booms.push([...p.map(r2), r2(R), feu ? 1 : 0]);
    if (feu) return;
    for (const a of this.cibles()) { const d = Math.hypot(a.x - p[0], a.y - p[1], (a.z + 0.9 - p[2]) * 0.7); if (d < R) this.toucher(a, 20 + (1 - d / R) * 100 * F, 10, false); }
  }
  bruler(p, R) { if (this.actif) for (const a of this.cibles()) if (!BOITES[a.e[0]] && Math.hypot(a.x - p[0], a.y - p[1]) < R) this.toucher(a, 9, 9, false); }
  // tirs et explosions des autres : à voir et à entendre, sans dégât local
  montrer(o) {
    const A = this.A, a = this.L.autres.get(o.id); if (a) { a.tire = performance.now(); a.g.vise = true; }
    for (const [arme, x, y, z, X, Y, Z] of o.s) { A.tracer([x, y, z], [X, Y, Z]); A.impact([X, Y, Z], [0.8, 0.7, 0.5]); A.entendre(arme, Math.hypot(x - this.J.x, y - this.J.y)); }
    for (const [x, y, z, R, feu] of o.b) if (feu) A.feux.push({ p: [x, y, z], t: 12, a: 0, vu: true }); else A.explosion([x, y, z], false, null, R, 1, true);
  }

  // ---------------------------------------------------------------- à chaque image
  maj() {
    const t = performance.now(), J = this.J;
    if (this.appel) { this.boite.style.display = "block"; const n = this.appel; this.boite.innerHTML = `<h3>${Math.max(0, Math.ceil((n.fin - t) / 1000))}</h3>Combat ${n.eq ? "en équipes" : "chacun pour soi"}, proposé par ${n.par}<div>${n.i.length} combattant${n.i.length > 1 ? "s" : ""}${n.moi ? " · vous participez" : " · touche I pour participer"}</div>`; if (t > n.fin + 4000) this.appel = null; return; }
    if (!this.actif) { if (this.efface && t > this.efface) { this.efface = 0; this.boite.style.display = "none"; } else if (!this.efface) this.boite.style.display = "none"; return; }
    if (t - this.envoi > ENVOI && (this.tirs.length || this.touches.length || this.booms.length)) {
      this.envoi = t; const T = new Map(); for (const [id, d, arme] of this.touches) { const q = T.get(id); if (q) q[1] = r2(q[1] + d); else T.set(id, [id, d, arme]); }
      this.L.envoyer({ t: "f", s: this.tirs, h: [...T.values()].slice(0, 8), b: this.booms }); this.tirs = []; this.touches = []; this.booms = [];
    }
    for (const p of this.j.values()) { const a = this.L.autres.get(p.id); if (!a) continue; a.g.couche = p.mort ? 1.5 : 0; a.g.vise = !p.mort && !!a.e && a.e[0] === 0 && (a.e[8] >= 2 || t - (a.tire || 0) < 1500); }
    const d = Math.hypot(J.x - this.arene[0], J.y - this.arene[1]) - this.arene[2];
    if (!J.attente && !this.mort && d > 0 && t > (this.tHors || 0)) { this.tHors = t + 1000; this.toast("Revenez dans l'arène !"); this.subir(10); }
    if (t > (this.tAff || 0)) { this.tAff = t + 500; this.afficher(); }
  }
  afficher() {
    if (!this.actif) return; const s = Math.max(0, Math.round((this.t1 - performance.now()) / 1000)), l = [...this.j.values()].sort((a, b) => b.s - a.s || a.morts - b.morts), E = [0, 0]; for (const p of l) E[p.camp % 2] += p.s;
    this.boite.innerHTML = `<h3>${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}</h3>${this.eq ? `<div><b style="color:${CAMPS[0]}">Bleus ${E[0]}</b> · <b style="color:${CAMPS[1]}">Rouges ${E[1]}</b> · but ${this.but}</div>` : ""}${l.slice(0, 6).map((p) => `<div class="${p.id === this.id ? "moi" : ""}">${this.eq ? `<b style="color:${CAMPS[p.camp]}">●</b> ` : ""}${p.nom} <b>${p.s}</b>${p.mort ? " ✕" : ""}</div>`).join("")}`; this.boite.style.display = "block";
  }
  // cercle de l'arène sur les cartes
  dessiner(g, ver, e) {
    const c = this.actif ? this.arene : this.appel ? [this.appel.x, this.appel.y, this.appel.r] : null; if (!c) return;
    const [x, y] = ver(c[0], c[1]), [X] = ver(c[0] + c[2], c[1]); g.strokeStyle = "#ff5a30"; g.lineWidth = Math.max(2, e / 2.5); g.beginPath(); g.arc(x, y, Math.abs(X - x), 0, 7); g.stroke();
  }
}
