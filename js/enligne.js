// Jeu à plusieurs : chacun voit les autres joueurs du salon, à pied ou dans leur véhicule, sur le terrain et sur les cartes.
// Le serveur (serveur/) relaie seulement les positions, dix fois par seconde. Habitants, circulation et dégâts restent propres à chacun.
import * as THREE from "../vendor/three.module.min.js";
import { etiquette } from "./monde.js";
import { Vehicule, FICHES } from "./vehicules.js";
import { construireModele, construireMoto, construireBateau } from "./voiture.js";
import { construireAvion, construireHelico } from "./aeronefs.js";

const SERVEUR = "wss://monde-ouvert-enligne.guiraudjb.workers.dev/ws";
const local = /^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname);
const ADRESSE = local ? `ws://${location.hostname}:8788/ws` : SERVEUR;
const EN_SERVICE = local || false;          // passer à true quand le serveur (serveur/) est déployé
const LETTRES = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", TYPES = Object.keys(FICHES), CLE = "monde-pseudo";
const SURNOMS = ["Palombe", "Cagouille", "Gascon", "Vigneron", "Sardine", "Truffe", "Ostréicole", "Mascaret", "Pruneau", "Garonne", "Dordogne", "Isard", "Chabichou", "Baudet", "Cèpe", "Résinier", "Bécasse", "Tricot", "Cadichon", "Piment"];
const COULEURS = ["#ff7a59", "#5fd0ff", "#ffd75a", "#8be36f", "#d79bff", "#ff8fc2", "#6fe3cf", "#ffb347"];
export const SIGNES = ["Salut !", "Par ici !", "Suivez-moi !", "Merci !", "Bien joué !", "Attendez-moi !", "On y va ?", "À plus tard !"];
const RETARD = 220;            // ms : on affiche un peu dans le passé, entre deux positions reçues
const hasard = (l) => l[Math.floor(Math.random() * l.length)];
const tourner = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
const _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, "YXZ");

export class EnLigne {
  constructor({ scene, joueur, vie, toast }) {
    Object.assign(this, { scene, joueur, vie, toast, autres: new Map(), gens: [], salon: "", etat: "hors ligne", ouvert: false, i: 0, code: "", lieu: 0, envoi: 0 });
    try { this.nom = localStorage.getItem(CLE); } catch { /* stockage refusé */ }
    this.nom ||= `${hasard(SURNOMS)} ${10 + Math.floor(Math.random() * 90)}`;
    this.boite = document.createElement("div"); this.boite.id = "enligne"; this.boite.className = "panneau"; document.body.append(this.boite);
    addEventListener("keydown", (e) => this.clavier(e), true);
    addEventListener("keyup", (e) => { if (this.ouvert) e.stopImmediatePropagation(); }, true);
    document.addEventListener("visibilitychange", () => {     // onglet caché : on quitte le salon après une minute, retour automatique
      clearTimeout(this.cache);
      if (document.hidden) this.cache = setTimeout(() => { if (this.ws) { this.reprendre = this.salon; this.quitter(true); } }, 60000);
      else if (this.reprendre) { const s = this.reprendre; this.reprendre = ""; this.entrer(s); }
    });
    const inv = (new URLSearchParams(location.search).get("salon") || "").toUpperCase();
    document.body.classList.toggle("enligne", EN_SERVICE);
    if (EN_SERVICE && /^(PUBLIC|[A-HJ-NP-Z2-9]{4})$/.test(inv)) this.invite = inv;
  }

  // ---------------------------------------------------------------- liaison
  entrer(salon, essai = 1) {
    this.quitter(true);
    this.salon = salon; this.etat = "connexion…"; this.afficher();
    const vrai = salon === "PUBLIC" && essai > 1 ? `PUBLIC${essai}` : salon;
    let ws; try { ws = new WebSocket(`${ADRESSE}?salon=${vrai}&nom=${encodeURIComponent(this.nom)}`); } catch { this.etat = "serveur injoignable"; this.afficher(); return; }
    this.ws = ws; let recu = false;
    ws.onmessage = (m) => {
      if (this.ws !== ws) return;
      let o; try { o = JSON.parse(m.data); } catch { return; }
      if (o.t === "plein") { recu = true; this.ws = null; ws.close(); if (salon === "PUBLIC" && essai < 9) this.entrer(salon, essai + 1); else { this.etat = "salon complet"; this.salon = ""; this.afficher(); } return; }
      recu = true; this.recevoir(o);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null; this.vider();
      if (recu && (this.essais = (this.essais || 0) + 1) < 6) { this.etat = "liaison coupée, nouvel essai…"; this.rappel = setTimeout(() => this.entrer(salon), 1500 * this.essais); }
      else { this.etat = "serveur injoignable"; this.salon = ""; this.toast("Jeu en ligne : serveur injoignable"); }
      this.afficher();
    };
  }
  quitter(muet) {
    clearTimeout(this.rappel);
    const ws = this.ws; this.ws = null; if (ws) ws.close();
    this.vider(); this.salon = ""; this.etat = "hors ligne"; if (!muet) { this.essais = 0; this.toast("Vous jouez seul"); } this.afficher();
  }
  vider() { for (const a of this.autres.values()) this.effacer(a); this.autres.clear(); this.gens = []; }
  recevoir(o) {
    if (o.t === "la") {
      this.etat = "en ligne"; this.essais = 0; for (const [id, nom, e] of o.j) { this.arrivee(id, nom); if (e) this.position(id, e); }
      this.toast(this.salon === "PUBLIC" ? `Salon public : ${o.j.length + 1} joueur${o.j.length ? "s" : ""}` : `Salon ${this.salon} : ${o.j.length + 1} joueur${o.j.length ? "s" : ""}`);
    } else if (o.t === "arrive") { this.arrivee(o.id, o.nom); this.toast(`${o.nom} arrive`); this.dernier = null; }
    else if (o.t === "part") { const a = this.autres.get(o.id); if (a) { this.effacer(a); this.autres.delete(o.id); this.toast(`${a.nom} est parti`); } }
    else if (o.t === "e") { for (const [id, ...e] of o.l) this.position(id, e); return; }
    else if (o.t === "s") { const a = this.autres.get(o.id); if (a && SIGNES[o.n]) { a.dit = performance.now() + 5000; this.nommer(a, `${a.nom} : ${SIGNES[o.n]}`); if (a.g) a.g.geste = 3; this.toast(`${a.nom} : ${SIGNES[o.n]}`); } }
    this.afficher();
  }
  arrivee(id, nom) {
    nom = String(nom).slice(0, 14); let h = id * 7; for (const c of nom) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const c = COULEURS[id % COULEURS.length], a = { id, nom, couleur: c, h, l: [], modeles: {} };
    a.g = { x: 0, y: 0, z: 0, cap: 0, u: 0, phase: 0, t: 0, saut: 0, geste: 0, taille: 1, tenue: { peau: [0xe3b592, 0xd9a47e, 0xb98058, 0x7a4e32][h % 4], haut: new THREE.Color(c).getHex(), bas: 0x2f3a4d, poil: [0x2a1d14, 0x5a3c22, 0x8a6a3a][h % 3], coiffe: ["beret", "casquette", "paille", ""][h % 4], basque: true } };
    this.autres.set(id, a); this.nommer(a, nom);
  }
  nommer(a, texte) {
    if (a.sp) { this.scene.remove(a.sp); a.sp.material.map.dispose(); a.sp.material.dispose(); }
    a.sp = etiquette(texte, a.couleur, "rgba(10,14,18,.8)", 40); a.base = a.sp.scale.clone(); a.sp.visible = false; this.scene.add(a.sp);
  }
  effacer(a) {
    this.scene.remove(a.sp); a.sp.material.map.dispose(); a.sp.material.dispose();
    for (const m of Object.values(a.modeles)) this.scene.remove(m);
  }
  position(id, e) { const a = this.autres.get(id); if (a) { a.l.push([performance.now(), e]); if (a.l.length > 6) a.l.shift(); } }

  // ---------------------------------------------------------------- état du joueur, envoyé à tous
  // [genre, x, y, z, rx, ry, rz, vitesse, type de véhicule, couleur] : position et orientation de l'objet dessiné
  monEtat() {
    const J = this.joueur, V = J.voiture, E = J.engin();
    let genre = 0, o = null, type = 0, coul = 0;
    if (J.mode === "voiture" && V) { genre = V.bateau ? 3 : V.moto ? 2 : 1; o = V.bateau ? V.objetBateau : V.moto ? V.objetMoto : V.objet; }
    else if (J.mode === "avion") { genre = 4; o = J.avion.objet; } else if (J.mode === "helico") { genre = 5; o = J.helico.objet; }
    else if (J.mode === "vehicule" && E) { genre = 6; o = E.objet; type = Math.max(0, TYPES.indexOf(E.type)); coul = +E.couleur || 0; }
    const r = (v, k = 100) => Math.round(v * k) / k;
    if (!o) return [0, r(J.x), r(J.y), r(J.z), 0, r(-J.cap, 1000), 0, 0, 0, 0];
    _e.setFromQuaternion(o.quaternion, "YXZ");
    return [genre, r(o.position.x), r(-o.position.z), r(o.position.y), r(_e.x, 1000), r(_e.y, 1000), r(_e.z, 1000), r(J.vitesse || 0), type, coul];
  }
  modele(a, e) {
    const cle = e[0] === 6 ? `6:${e[8]}:${e[9]}` : String(e[0]);
    if (!a.modeles[cle]) {
      let o = null;
      if (e[0] === 1) o = construireModele().voiture; else if (e[0] === 2) o = construireMoto().moto; else if (e[0] === 3) o = construireBateau().bateau;
      else if (e[0] === 4) o = construireAvion().avion; else if (e[0] === 5) o = construireHelico().helico;
      else if (e[0] === 6 && TYPES[e[8]]) { const v = new Vehicule(this.scene, this.vie.monde, TYPES[e[8]], e[9] || undefined); o = v.objet; if (v.pilote) v.pilote.visible = true; }
      if (!o) return null;
      const l = Object.keys(a.modeles); if (l.length > 3) { this.scene.remove(a.modeles[l[0]]); delete a.modeles[l[0]]; }
      o.rotation.order = "YXZ"; this.scene.add(o); a.modeles[cle] = o;
    }
    return a.modeles[cle];
  }

  maj(dt) {
    const J = this.joueur, t = performance.now();
    if (this.invite && !J.attente) { const s = this.invite; this.invite = ""; this.entrer(s); }
    if (this.ws && this.ws.readyState === 1 && !J.attente && t - this.envoi > 100) {
      const e = this.monEtat(), s = e.join();
      if (s !== this.dernier || t - this.envoi > 5000) { this.dernier = s; this.envoi = t; this.ws.send(JSON.stringify({ t: "e", e })); }     // immobile : un signe de vie toutes les 5 s
    }
    this.gens = [];
    for (const a of this.autres.values()) {
      if (!a.l.length) continue;
      const T = t - RETARD; let k = a.l.length - 1; while (k > 0 && a.l[k][0] > T) k--;
      const [t0, p] = a.l[k], [t1, q] = a.l[Math.min(k + 1, a.l.length - 1)];
      // entre deux positions ; si l'écart est long (joueur resté immobile), le mouvement n'occupe que les 100 dernières ms
      const d = Math.max(t0, t1 - 150), f = t1 > t0 ? Math.max(0, Math.min(1, (T - d) / (t1 - d))) : 1, saut = Math.hypot(q[1] - p[1], q[2] - p[2]) > 120 || p[0] !== q[0];
      const g = saut ? 1 : f, x = p[1] + (q[1] - p[1]) * g, y = p[2] + (q[2] - p[2]) * g, z = p[3] + (q[3] - p[3]) * g;
      const v = a.x === undefined || saut ? 0 : Math.hypot(x - a.x, y - a.y) / Math.max(dt, 0.005);
      Object.assign(a, { x, y, z, e: q });
      const L = Math.hypot(x - J.x, y - J.y, z - J.z), pres = L < 2500, o = q[0] && pres ? this.modele(a, q) : null;
      for (const m of Object.values(a.modeles)) m.visible = m === o;
      if (o) { o.position.set(x, z, -y); o.rotation.set(tourner(p[4], q[4], g), tourner(p[5], q[5], g), tourner(p[6], q[6], g)); }
      if (!q[0] && L < 400) {
        const G = a.g; G.x = x; G.y = y; G.z = z; G.cap = -tourner(p[5], q[5], g); G.u += (Math.min(v, 7) - G.u) * Math.min(1, dt * 8); G.phase += G.u * dt * 3.2; G.t += dt; G.geste = Math.max(0, G.geste - dt);
        this.gens.push(G);
      }
      if (a.dit && t > a.dit) { a.dit = 0; this.nommer(a, a.nom); }
      a.sp.visible = L > 1.5 && L < 6000;
      if (a.sp.visible) { a.sp.position.set(x, z + (q[0] ? 3.4 : 2.25), -y); a.sp.scale.copy(a.base).multiplyScalar(0.28 * Math.max(1, L / 9)); }
    }
  }
  // points sur la mini-carte et la grande carte
  dessiner(g, ver, [x0, y0, x1, y1], e, noms) {
    for (const a of this.autres.values()) {
      if (a.x === undefined || a.x < x0 || a.x > x1 || a.y < y0 || a.y > y1) continue;
      const [x, y] = ver(a.x, a.y);
      g.fillStyle = a.couleur; g.strokeStyle = "#fff"; g.lineWidth = e / 3; g.beginPath(); g.arc(x, y, e, 0, 7); g.fill(); g.stroke();
      if (noms) { g.font = `700 ${2.4 * e}px system-ui`; g.lineWidth = e / 2; g.strokeStyle = "#000c"; g.strokeText(a.nom, x + 1.6 * e, y + 0.8 * e); g.fillStyle = "#fff"; g.fillText(a.nom, x + 1.6 * e, y + 0.8 * e); }
    }
  }
  signe(n) { if (!this.ws || this.ws.readyState !== 1) { this.toast("Pas de joueur en ligne : ouvrez le menu « En ligne »"); return; } this.ws.send(JSON.stringify({ t: "s", n })); this.toast(`Vous : ${SIGNES[n]}`); }

  // ---------------------------------------------------------------- menu : clavier, souris, manette, télécommande
  lignes() {
    const l = [];
    if (this.salon) {
      l.push([`Salon ${this.salon === "PUBLIC" ? "public" : `<b class="code">${this.salon}</b>`} · ${this.etat} · ${this.autres.size + 1} joueur${this.autres.size ? "s" : ""}`, null]);
      SIGNES.slice(0, 6).forEach((s, n) => l.push([`Dire « ${s} »`, () => { this.signe(n); this.fermer(); }]));
      for (const a of this.autres.values()) l.push([`Rejoindre <span style="color:${a.couleur}">${a.nom.replace(/[<>&]/g, "")}</span>${a.x === undefined ? "" : ` · ${(Math.hypot(a.x - this.joueur.x, a.y - this.joueur.y) / 1000).toFixed(1)} km`}`, () => { if (a.x !== undefined) { if (this.joueur.mode !== "pied") this.joueur.changerMode("pied"); this.joueur.allerA(a.x + 3, a.y + 2); this.fermer(); } }]);
      if (this.salon !== "PUBLIC") l.push(["Copier le lien d'invitation", () => this.copier()]);
      l.push(["Quitter le salon", () => this.quitter()]);
    } else {
      l.push([`État : ${this.etat}`, null]);
      l.push([`Pseudo : ◄ <b>${this.nom.replace(/[<>&]/g, "")}</b> ►`, () => this.renommer(1), "nom"]);
      l.push(["Salon public", () => this.entrer("PUBLIC")]);
      l.push(["Créer un salon privé", () => this.entrer(Array.from({ length: 4 }, () => hasard(LETTRES)).join(""))]);
      l.push([`Rejoindre un salon : ${Array.from({ length: 4 }, (_, k) => `<b class="code${this.edite && k === this.lieu ? " ici" : ""}">${this.code[k] || "·"}</b>`).join(" ")}`, () => { if (/^.{4}$/.test(this.code) && !this.code.includes("·")) { this.edite = false; this.entrer(this.code); } else { this.edite = true; this.code ||= "A···"; this.lieu = 0; } }, "code"]);
    }
    l.push(["Fermer", () => this.fermer()]);
    return l;
  }
  renommer(s) { this.numero = (this.numero || 0) + s; this.nom = `${SURNOMS[((this.numero % SURNOMS.length) + SURNOMS.length) % SURNOMS.length]} ${10 + Math.floor(Math.random() * 90)}`; this.garder(); }
  garder() { try { localStorage.setItem(CLE, this.nom); } catch { /* stockage refusé */ } }
  copier() {
    const u = new URL(location.href); u.search = ""; u.hash = ""; u.searchParams.set("salon", this.salon);
    const p = navigator.clipboard ? navigator.clipboard.writeText(u.href) : Promise.reject();
    p.then(() => this.toast("Lien copié"), () => this.toast(`Code à donner : ${this.salon}`));
  }
  ouvrir() {
    if (!EN_SERVICE) { this.toast("Le jeu en ligne arrive bientôt"); return; } this.ouvert = true; this.edite = false; this.i = 1; this.joueur.touches.clear(); if (document.exitPointerLock) document.exitPointerLock(); document.getElementById("aide").classList.remove("vu"); this.afficher(); }
  fermer() { this.ouvert = false; this.edite = false; this.afficher(); if (this.auFermer) this.auFermer(); }
  afficher() {
    this.boite.style.display = this.ouvert ? "block" : "none";
    if (!this.ouvert) return;
    const l = this.lignes(); this.i = Math.max(1, Math.min(l.length - 1, this.i));
    this.boite.innerHTML = `<h3>Jouer en ligne</h3>${l.map(([t, f], k) => `<div class="${f ? "choix" : "titre"}${f && k === this.i ? " ici" : ""}" data-k="${k}">${t}</div>`).join("")}<small>${this.edite ? "Haut et bas : lettre · gauche et droite : place · valider : rejoindre" : "Haut et bas : choisir · Entrée ou A : valider · Échap ou B : fermer"}</small>`;
    for (const e of this.boite.querySelectorAll(".choix")) e.onclick = () => { this.i = +e.dataset.k; this.commande("valider"); };
  }
  commande(c) {
    const l = this.lignes(), L = l[this.i] || l[1];
    if (this.edite) {
      const m = [...this.code.padEnd(4, "·")], n = LETTRES.indexOf(m[this.lieu]);
      if (c === "haut" || c === "bas") m[this.lieu] = LETTRES[(n + (c === "haut" ? 1 : LETTRES.length - (n < 0 ? 0 : 1))) % LETTRES.length];
      else if (c === "gauche") this.lieu = Math.max(0, this.lieu - 1); else if (c === "droite") this.lieu = Math.min(3, this.lieu + 1);
      else if (c === "retour") this.edite = false;
      this.code = m.join("");
      if (c === "valider") { if (!this.code.includes("·")) { this.edite = false; this.entrer(this.code); } else this.lieu = m.indexOf("·"); }
    } else if (c === "haut" || c === "bas") this.i = 1 + ((this.i - 1 + (c === "bas" ? 1 : l.length - 2)) % (l.length - 1));
    else if (c === "retour") return this.fermer();
    else if (c === "valider") L[1]();
    else if (L[2] === "nom") this.renommer(c === "droite" ? 1 : -1);
    this.afficher();
  }
  clavier(e) {
    if (!this.ouvert) { if (e.code === "KeyI" && !e.repeat && !e.ctrlKey && !document.getElementById("carte").classList.contains("vu")) { e.stopImmediatePropagation(); this.ouvrir(); } return; }
    e.stopImmediatePropagation(); if (e.ctrlKey || e.metaKey || e.key === "F5" || e.key === "F12") return;
    e.preventDefault();
    const L = this.lignes()[this.i] || [], k = e.key || "";
    // au clavier : on tape directement le pseudo ou le code
    if (L[2] === "nom" && (k.length === 1 || k === "Backspace")) {
      if (!this.tape) { this.tape = true; if (k !== "Backspace") this.nom = ""; }
      this.nom = (k === "Backspace" ? this.nom.slice(0, -1) : this.nom + k).replace(/[^\p{L}\p{N} '’-]/gu, "").slice(0, 14); this.garder(); return this.afficher();
    }
    this.tape = false;
    if (L[2] === "code" && (LETTRES.includes(k.toUpperCase()) && k.length === 1 || k === "Backspace")) {
      if (!this.edite) { this.edite = true; this.code = ""; this.lieu = 0; }
      const m = [...this.code.padEnd(4, "·")];
      if (k === "Backspace") { if (m[this.lieu] === "·" && this.lieu) this.lieu--; m[this.lieu] = "·"; } else { m[this.lieu] = k.toUpperCase(); this.lieu = Math.min(3, this.lieu + 1); }
      this.code = m.join(""); return this.afficher();
    }
    const c = { ArrowUp: "haut", ArrowDown: "bas", ArrowLeft: "gauche", ArrowRight: "droite", Enter: "valider", Escape: "retour" }[k] || (e.code === "KeyI" ? "retour" : null);
    if (c) this.commande(c);
  }
}
