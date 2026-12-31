// Jeu à plusieurs : chacun voit les autres joueurs du salon, à pied ou dans leur véhicule, sur le terrain et sur les cartes.
// Même principe que Neo Pétanque HD : un accueil (partie rapide, salons privés par code ou lien, salons publics listés en direct),
// puis le serveur (serveur/) relaie seulement les positions, dix fois par seconde. Habitants, circulation et dégâts restent propres à chacun.
import * as THREE from "../vendor/three.module.min.js";
import { etiquette } from "./monde.js";
import { Vehicule, FICHES } from "./vehicules.js";
import { construireModele, construireMoto, construireBateau } from "./voiture.js";
import { construireAvion, construireHelico } from "./aeronefs.js";
import { Course, chrono, jeton, longueur } from "./course.js";
import { CIRCUITS } from "./circuits.js";
import { Combat } from "./combat.js";

const SERVEUR = "wss://monde-ouvert-enligne.guiraudjb.workers.dev/ws";
const local = /^(localhost|127\.|192\.168\.|10\.)/.test(location.hostname);
const ADRESSE = local && !/[?&]serveur=reel/.test(location.search) ? `ws://${location.hostname}:8788/ws` : SERVEUR;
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
    Object.assign(this, { scene, joueur, vie, toast, autres: new Map(), gens: [], salon: "", public: false, salons: [], enligne: 0, ping: 0, etat: "hors ligne", ouvert: false, i: 0, code: "", lieu: 0, envoi: 0 });
    this.course = new Course({ scene, joueur, vie, toast, enLigne: this }); this.combat = new Combat({ scene, joueur, vie, toast, enLigne: this }); this.page = "";
    try { this.nom = localStorage.getItem(CLE); } catch { /* stockage refusé */ }
    this.nom ||= `${hasard(SURNOMS)} ${10 + Math.floor(Math.random() * 90)}`;
    this.boite = document.createElement("div"); this.boite.id = "enligne"; this.boite.className = "panneau"; document.body.append(this.boite);
    addEventListener("keydown", (e) => this.clavier(e), true);
    addEventListener("keyup", (e) => { if (this.ouvert) e.stopImmediatePropagation(); }, true);
    document.addEventListener("visibilitychange", () => {     // onglet caché : on quitte le salon après une minute, retour automatique
      clearTimeout(this.cache);
      if (document.hidden) this.cache = setTimeout(() => { if (this.ws) { this.reprendre = this.salon && { code: this.salon, public: this.public }; this.couper(); } }, 60000);
      else if (this.reprendre) { const s = this.reprendre; this.reprendre = null; this.demander({ t: "rejoindre", reprise: true, ...s }); }
    });
    const inv = (new URLSearchParams(location.search).get("salon") || "").toUpperCase();
    document.body.classList.add("enligne");
    if (/^[A-HJ-NP-Z2-9]{4}$/.test(inv)) this.invite = inv;
  }

  // ---------------------------------------------------------------- liaison
  // La liaison ne vit que menu ouvert ou dans un salon. « demande » : ce qu'on enverra dès qu'elle est établie.
  demander(o) { this.demande = o; if (this.ws && this.ws.readyState === 1) this.saluer(); else if (!this.ws) this.lier(); this.afficher(); }
  saluer() { this.envoyer({ t: "nom", nom: this.nom }); this.envoyer({ t: "jeton", j: jeton() }); if (this.demande) { this.envoyer(this.demande); this.demande = null; } }
  envoyer(o) { if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }
  lier() {
    clearTimeout(this.rappel); this.etat = "connexion…";
    let ws; try { ws = new WebSocket(ADRESSE); } catch { this.etat = "serveur injoignable"; return; }
    this.ws = ws; const pouls = setInterval(() => { if (this.ouvert && this.ws === ws) this.envoyer({ t: "ping", h: Math.round(performance.now()) }); }, 4000);
    ws.onopen = () => { if (this.ws !== ws) return; this.etat = "connecté"; this.saluer(); this.envoyer({ t: "ping", h: Math.round(performance.now()) }); this.afficher(); };
    ws.onmessage = (m) => { if (this.ws !== ws) return; let o; try { o = JSON.parse(m.data); } catch { return; } this.recevoir(o); };
    ws.onclose = () => {
      clearInterval(pouls); if (this.ws !== ws) return;
      this.ws = null; this.salons = []; this.vider();
      if (this.salon) { this.demande = { t: "rejoindre", code: this.salon, public: this.public, reprise: true }; this.salon = ""; }
      const but = this.demande && this.demande.t === "rejoindre" && this.demande.reprise;
      if ((but || this.ouvert) && (this.essais = (this.essais || 0) + 1) < 6) { this.etat = "liaison coupée, nouvel essai…"; this.rappel = setTimeout(() => this.lier(), 1500 * this.essais); }
      else { if (this.demande || this.ouvert) this.toast("Jeu en ligne : serveur injoignable"); this.demande = null; this.essais = 0; this.etat = "serveur injoignable"; }
      this.afficher();
    };
  }
  couper() { clearTimeout(this.rappel); const ws = this.ws; this.ws = null; if (ws) ws.close(); this.vider(); this.demande = null; this.apres = null; this.salon = ""; this.salons = []; this.essais = 0; this.etat = "hors ligne"; this.afficher(); }
  quitter() { this.envoyer({ t: "quitter" }); }
  vider() { if (this.course) this.course.coupure(); if (this.combat) this.combat.coupure(); for (const a of this.autres.values()) this.effacer(a); this.autres.clear(); this.gens = []; }
  recevoir(o) {
    if (o.t === "hall") { this.enligne = o.enligne; this.salons = o.salons; }
    else if (o.t === "pong") { this.enligne = o.enligne; this.ping = Math.max(1, Math.round((performance.now() - o.h) / 2)); }
    else if (o.t === "erreur") { this.toast(o.m); if (!this.ouvert && !this.salon) this.couper(); }
    else if (this.course.recevoir(o) || this.combat.recevoir(o)) { if (o.t === "f" || o.t === "pv") return; }
    else if (o.t === "seul") { this.vider(); this.salon = ""; this.toast("Vous jouez seul"); }
    else if (o.t === "la") {
      this.vider(); this.id = o.id; this.salon = o.code; this.public = o.public; this.dernier = null; this.essais = 0; this.i = 1;
      for (const [id, nom, e] of o.j) { this.arrivee(id, nom); if (e) this.position(id, e); }
      const n = o.j.length; this.toast(`Salon ${o.code} : ${n ? `${n + 1} joueurs. Touche I : en rejoindre un` : "vous êtes le premier"}`);
      if (this.apres) { this.envoyer(this.apres); this.apres = null; }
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
  nommer(a, texte, couleur = a.couleur) {
    if (a.sp) { this.scene.remove(a.sp); a.sp.material.map.dispose(); a.sp.material.dispose(); }
    a.sp = etiquette(texte, couleur, "rgba(10,14,18,.8)", 40); a.base = a.sp.scale.clone(); a.sp.visible = false; this.scene.add(a.sp);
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
    if (!o) return [0, r(J.x), r(J.y), r(J.z), 0, r(-J.cap, 1000), 0, 0, this.combat.actif ? this.vie.armes.i : 0, 0];      // en combat : l'arme en main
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
    this.course.maj(); this.combat.maj();
    const J = this.joueur, t = performance.now();
    if (this.invite && !J.attente) { const s = this.invite; this.invite = ""; this.demander({ t: "rejoindre", code: s }); }
    if (this.salon && this.ws && this.ws.readyState === 1 && !J.attente && t - this.envoi > 100) {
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
      if (a.sp.visible) { a.sp.position.set(x, z + (q[0] ? 3.4 : 2.25), -y); a.sp.scale.copy(a.base).multiplyScalar(0.28 * Math.max(0.3, L / 9)); }
    }
  }
  // points sur la mini-carte et la grande carte
  dessiner(g, ver, [x0, y0, x1, y1], e, noms) {
    this.course.dessiner(g, ver, e); this.combat.dessiner(g, ver, e);
    for (const a of this.autres.values()) {
      if (a.x === undefined || a.x < x0 || a.x > x1 || a.y < y0 || a.y > y1) continue;
      const [x, y] = ver(a.x, a.y);
      g.fillStyle = a.couleur; g.strokeStyle = "#fff"; g.lineWidth = e / 3; g.beginPath(); g.arc(x, y, e, 0, 7); g.fill(); g.stroke();
      if (noms) { g.font = `700 ${2.4 * e}px system-ui`; g.lineWidth = e / 2; g.strokeStyle = "#000c"; g.strokeText(a.nom, x + 1.6 * e, y + 0.8 * e); g.fillStyle = "#fff"; g.fillText(a.nom, x + 1.6 * e, y + 0.8 * e); }
    }
  }
  signe(n) { if (!this.salon || !this.ws || this.ws.readyState !== 1) { this.toast("Pas de joueur en ligne : ouvrez le menu « En ligne »"); return; } this.ws.send(JSON.stringify({ t: "s", n })); this.toast(`Vous : ${SIGNES[n]}`); }

  // ---------------------------------------------------------------- menu : clavier, souris, manette, télécommande
  // pages des courses : liste des circuits, puis meilleurs temps d'un circuit ; classement des pilotes
  lignesCourses() {
    const K = this.course, l = [], c = CIRCUITS.find((q) => q.id === this.page), P = K.classement, T = K.temps, sur = (s) => String(s).replace(/[<>&]/g, "");
    if (this.page === "circuits") {
      l.push(["Courses : choisissez un circuit", null]);
      for (const q of CIRCUITS) l.push([`${q.nom} <small>${longueur(q)}</small>`, () => this.ouvrirPage(q.id)]);
      l.push(["Classement des pilotes", () => this.ouvrirPage("pilotes")]);
    } else if (this.page === "pilotes") {
      l.push(["Classement des pilotes (points gagnés à plusieurs)", null]);
      if (P) { P.top.forEach(([n, e, k, v], i) => l.push([`${i + 1}. ${sur(n)} · <b>${+e}</b> pts · ${+v} victoire${v > 1 ? "s" : ""} en ${+k}`, null])); l.push([P.top.length ? (P.moi ? `Vous : ${P.moi[0]}${P.moi[0] === 1 ? "er" : "e"}, ${P.moi[1]} pts` : "Vous n'êtes pas encore classé") : "Aucune course à plusieurs pour l'instant", null]); }
    } else {
      l.push([`${c.nom} · ${longueur(c)}`, null]);
      l.push([this.salon && this.autres.size ? "Proposer la course au salon" : "Courir contre la montre", () => this.courir(c.id)]);
      if (T && T.c === c.id) { T.top.forEach(([n, ms], i) => l.push([`${i + 1}. ${sur(n)} · <b>${chrono(ms)}</b>`, null])); l.push([T.top.length ? (T.moi ? `Vous : ${T.moi[0]}${T.moi[0] === 1 ? "er" : "e"}, ${chrono(T.moi[1])}` : "Vous n'avez pas encore de temps") : "Aucun temps : à vous d'ouvrir", null]); }
    }
    l.push(["Retour", () => this.reculer()]);
    return l;
  }
  ouvrirPage(p) { this.page = p; this.i = 1; if (p === "pilotes") this.envoyer({ t: "pilotes" }); else if (p !== "circuits") this.envoyer({ t: "temps", c: p }); this.afficher(); }
  reculer() { this.page = this.page === "circuits" ? "" : "circuits"; this.i = 1; this.afficher(); }
  courir(c) {
    if (this.combat.etat || this.combat.appel) { this.toast("Un combat est en cours"); return; }
    if (this.course.etat || this.course.appel) { this.toast("Une course est déjà en cours"); return; }
    if (this.salon) this.envoyer({ t: "course", c }); else { this.apres = { t: "course", c }; this.demander({ t: "creer", public: false }); }
    this.fermer();
  }
  lignes() {
    if (this.page) return this.lignesCourses();
    const l = [], K = this.course, B = this.combat;
    if (this.salon) {
      l.push([`Salon ${this.public ? "public" : "privé"} <b class="code">${this.salon}</b>${this.ping ? ` · ${this.ping} ms` : ""} · ${this.autres.size + 1} joueur${this.autres.size ? "s" : ""}`, null]);
      if (K.etat) l.push(["Abandonner la course", () => { K.abandonner(); this.fermer(); }]);
      else if (K.appel) {
        if (!K.appel.moi) l.push([`Participer : ${K.appel.c.nom}`, () => { this.envoyer({ t: "inscrire" }); this.fermer(); }]);
        else if (K.appel.id === this.id) l.push(["Donner le départ maintenant", () => { this.envoyer({ t: "partir" }); this.fermer(); }]);
        if (K.appel.moi) l.push(["Ne plus participer", () => { this.envoyer({ t: "abandon" }); this.fermer(); }]);
      } else if (!B.etat && !B.appel) l.push(["Courses et meilleurs temps", () => this.ouvrirPage("circuits")]);
      if (B.etat) l.push(["Quitter le combat", () => { this.envoyer({ t: "deserter" }); this.fermer(); }]);
      else if (B.appel) {
        if (!B.appel.moi) l.push([`Participer au combat${B.appel.eq ? " en équipes" : ""}`, () => { this.envoyer({ t: "engager" }); this.fermer(); }]);
        else { if (B.appel.id === this.id) l.push(["Lancer le combat maintenant", () => { this.envoyer({ t: "lancer" }); this.fermer(); }]); l.push(["Ne plus participer au combat", () => { this.envoyer({ t: "deserter" }); this.fermer(); }]); }
      } else if (!K.etat && !K.appel && this.autres.size) for (const eq of [false, true]) l.push([`Proposer un combat : ${eq ? "deux équipes" : "chacun pour soi"}`, () => { B.proposer(eq); this.fermer(); }]);
      if (!K.etat && !B.etat) for (const a of this.autres.values()) l.push([`Rejoindre <span style="color:${a.couleur}">${a.nom.replace(/[<>&]/g, "")}</span>${a.x === undefined ? "" : ` · ${(Math.hypot(a.x - this.joueur.x, a.y - this.joueur.y) / 1000).toFixed(1)} km`}`, () => { if (a.x !== undefined) { if (this.joueur.mode !== "pied") this.joueur.changerMode("pied"); this.joueur.allerA(a.x + 3, a.y + 2); this.fermer(); } }]);
      SIGNES.slice(0, 6).forEach((s, n) => l.push([`Dire « ${s} »`, () => { this.signe(n); this.fermer(); }]));
      l.push(["Copier le lien d'invitation", () => this.copier()]);
      l.push(["Quitter le salon", () => this.quitter()]);
    } else {
      l.push([this.ws && this.ws.readyState === 1 ? `Connecté · ${this.enligne} joueur${this.enligne > 1 ? "s" : ""} en ligne${this.ping ? ` · ${this.ping} ms` : ""}` : `État : ${this.etat}`, null]);
      l.push([`Pseudo : ◄ <b>${this.nom.replace(/[<>&]/g, "")}</b> ►`, () => this.renommer(1), "nom"]);
      l.push(["Partie rapide", () => this.demander({ t: "rapide" })]);
      l.push(["Courses et meilleurs temps", () => this.ouvrirPage("circuits")]);
      l.push(["Créer un salon privé", () => this.demander({ t: "creer", public: false })]);
      l.push(["Créer un salon public", () => this.demander({ t: "creer", public: true })]);
      l.push([`Rejoindre avec un code : ${Array.from({ length: 4 }, (_, k) => `<b class="code${this.edite && k === this.lieu ? " ici" : ""}">${this.code[k] || "·"}</b>`).join(" ")}`, () => { if (/^.{4}$/.test(this.code) && !this.code.includes("·")) { this.edite = false; this.demander({ t: "rejoindre", code: this.code }); } else { this.edite = true; this.code ||= "A···"; this.lieu = 0; } }, "code"]);
      for (const s of this.salons) l.push([`Salon public de ${String(s.hote).replace(/[<>&]/g, "")} · ${+s.n} joueur${s.n > 1 ? "s" : ""}`, () => this.demander({ t: "rejoindre", code: s.code })]);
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
    this.ouvert = true; this.page = ""; if (!this.ws) { this.essais = 0; this.lier(); } this.edite = false; this.i = 1; this.joueur.touches.clear(); if (document.exitPointerLock) document.exitPointerLock(); document.getElementById("aide").classList.remove("vu"); this.afficher(); }
  fermer() { this.ouvert = false; this.edite = false; if (!this.salon && !this.demande && !this.apres) this.couper(); this.afficher(); if (this.auFermer) this.auFermer(); }
  afficher() {
    this.boite.style.display = this.ouvert ? "block" : "none";
    if (!this.ouvert) return;
    const l = this.lignes(); this.i = Math.max(1, Math.min(l.length - 1, this.i)); while (!l[this.i][1]) this.i = this.i + 1 < l.length ? this.i + 1 : 1;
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
      if (c === "valider") { if (!this.code.includes("·")) { this.edite = false; this.demander({ t: "rejoindre", code: this.code }); } else this.lieu = m.indexOf("·"); }
    } else if (c === "haut" || c === "bas") { do this.i = (this.i + (c === "bas" ? 1 : l.length - 1)) % l.length; while (!l[this.i][1]); }
    else if (c === "retour") return this.page ? this.reculer() : this.fermer();
    else if (c === "valider") L[1]();
    else if (L[2] === "nom") this.renommer(c === "droite" ? 1 : -1);
    this.afficher();
  }
  clavier(e) {
    if (!this.ouvert) { if (this.vie.codes && this.vie.codes.ouvert) return; if (e.code === "KeyI" && !e.repeat && !e.ctrlKey && !document.getElementById("carte").classList.contains("vu")) { e.stopImmediatePropagation(); this.ouvrir(); } return; }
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
