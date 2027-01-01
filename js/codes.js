// Garage et codes : tous les engins (voiture, avion, hélicoptère…) et les effets. Au clavier : Y ouvre la liste, on tape le code. À la manette : LB + RB maintenus, puis quatre appuis sur la croix ;
// ou la liste depuis la page d'aide (Start, puis Y).
import { FICHES, ROULABLE } from "./vehicules.js";

const F = { h: "↑", b: "↓", g: "←", d: "→" };
// code, séquence sur la croix, intitulé, véhicule ou effet
const CODES = [
  ["RALLYE", "hgdb", "Voiture de rallye (touche V)", "@voiture"], ["AVION", "hddh", "Avion de chasse", "@avion"], ["HELICO", "hggh", "Hélicoptère", "@helico"],
  ["CHAR", "hhbb", "Char d'assaut (tourelle et canon)", "char"], ["MONSTRE", "hbhb", "Monster truck (saute et écrase les voitures)", "monstertruck"],
  ["BOLIDE", "ddhh", "Formule 1", "formule1"], ["HOTROD", "ddhb", "Hot rod", "hotrod"], ["LIMO", "ggdd", "Limousine", "limousine"], ["BUS", "gdgd", "Bus", "bus"],
  ["QUAD", "hhdd", "Quad", "quad"], ["KART", "bbdd", "Kart", "kart"], ["BULL", "bbhh", "Bulldozer", "bulldozer"], ["MOISSON", "bgbd", "Moissonneuse-batteuse", "moissonneuse"],
  ["ECHELLE", "hghd", "Grande échelle des pompiers", "grandechelle"], ["BLINDE", "hhgg", "Blindé de l'armée", "blinde"], ["OVNI", "hdbg", "Soucoupe volante", "soucoupe"], ["BALLON", "hgbd", "Montgolfière", "montgolfiere"], ["VOLER", "bhhb", "Voler comme un oiseau", "@vol"],
  ["VIGNES", "dhgb", "Enjambeur des vignes", "enjambeur"], ["BETAIL", "dbgh", "Bétaillère", "betaillere"], ["GRUMES", "ghdb", "Grumier", "grumier"], ["LAIT", "gbdh", "Camion de ramassage du lait", "laitier"],
  ["VACANCES", "dhdb", "Camping-car", "campingcar"], ["MOB", "gbgh", "Mobylette", "mobylette"], ["NEIGE", "bhdg", "Chasse-neige", "chasseneige"],
  ["ARSENAL", "gghh", "Munitions sans fin", "arsenal"], ["IMMORTEL", "bhbh", "Invincible", "immortel"], ["SANTE", "dgdg", "Vie et gilet au maximum", "sante"],
  ["CALME", "bbgg", "Plus de police", "calme"], ["CHAOS", "ddbb", "L'armée à vos trousses", "chaos"], ["TURBO", "dddd", "Véhicules deux fois plus rapides", "turbo"],
  ["LUNE", "hhhh", "Pesanteur lunaire", "lune"], ["FUSEE", "gggg", "Courir trois fois plus vite", "fusee"], ["FETE", "gdhb", "Tout le monde danse", "fete"], ["STOP", "bbbb", "Annuler tous les effets", "stop"],
  ["CARNET", "bddb", "Remettre le carnet à zéro (à valider deux fois)", "carnet"],
];
const ENGINS = CODES.findIndex((c) => c[3] === "arsenal");      // avant : les engins ; après : les effets
const DUREES = new Set(["arsenal", "immortel", "calme", "turbo", "lune", "fusee", "fete"]);

export class Codes {
  constructor({ joueur, vie, toast }) {
    Object.assign(this, { joueur, vie, toast, actifs: new Set(), ouvert: false, i: 0, tape: "", suite: "" });
    this.boite = document.createElement("div"); this.boite.id = "codes"; this.boite.className = "panneau"; document.body.append(this.boite);
    addEventListener("keydown", (e) => this.clavier(e), true);
    addEventListener("keyup", (e) => { if (this.ouvert) e.stopImmediatePropagation(); }, true);
  }
  a(effet) { if (this.joueur.enCombat) return effet === "calme"; return this.joueur.enCourse ? effet === "calme" || effet === "immortel" : this.actifs.has(effet); }      // en course : ni police, ni dégâts, ni triche

  lancer([code, , nom, quoi]) {
    const J = this.joueur, A = this.vie.armes, I = this.vie.incidents;
    if (J.attente) return;
    if (J.enCourse || J.fige || J.enCombat) { this.toast(J.enCourse ? "Pas de code pendant une course" : "Pas de code pendant un combat"); return; }
    if (quoi[0] === "@") return this.engin(quoi.slice(1));
    if (FICHES[quoi]) return this.vehicule(quoi);
    if (quoi === "carnet") { const t = performance.now(); if (t - (this.tCarnet ?? -1e9) < 15000) { this.tCarnet = -1e9; this.viderCarnet(); } else { this.tCarnet = t; this.toast("Toutes vos découvertes seront effacées : validez une seconde fois pour confirmer"); } return; }
    if (DUREES.has(quoi)) {
      const on = !this.actifs.has(quoi); if (on) this.actifs.add(quoi); else this.actifs.delete(quoi);
      if (quoi === "calme" && on && I.niveau) I.lever();
      this.toast(`${code} : ${nom.toLowerCase()}${on ? "" : " — désactivé"}`);
    } else if (quoi === "sante") { A.sante = 100; A.gilet = 100; this.toast("Vie et gilet au maximum"); }
    else if (quoi === "chaos") { this.actifs.delete("calme"); I.crime("menace majeure", 6); }
    else { this.actifs.clear(); this.toast("Tous les effets sont annulés"); }
  }
  engin(m) { const J = this.joueur; if (!J.attente) J.changerMode(J.mode === m ? "pied" : m); }
  // l'engin arrive sur la chaussée la plus proche, dans son axe : un bus ou un char ne tient pas dans une cour
  vehicule(type) {
    const J = this.joueur; if (J.mode !== "pied") J.changerMode("pied");
    let m = null, dm = 90;
    for (const [dx, dy] of [[0, 0], [90, 0], [-90, 0], [0, 90], [0, -90]]) for (const r of this.vie.dalles.ruesPres(J.x + dx, J.y + dy)) {
      if (!ROULABLE.has(r.nat)) continue;
      for (let k = 1; k < r.p.length; k++) {
        const a = r.p[k - 1], b = r.p[k], L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2; if (L2 < 1) continue;
        const t = Math.max(0, Math.min(1, ((J.x - a[0]) * (b[0] - a[0]) + (J.y - a[1]) * (b[1] - a[1])) / L2)), x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, d = Math.hypot(x - J.x, y - J.y);
        if (d < dm) { dm = d; let c = Math.atan2(b[0] - a[0], b[1] - a[1]); if (Math.cos(c - J.cap) < 0) c += Math.PI; m = [x, y, c]; }
      }
    }
    const [x, y, cap] = m || [J.x, J.y, J.cap];
    for (const v of this.vie.vehicules) if (Math.hypot(v.x - x, v.y - y) < v.f.L + FICHES[type].L + 1) v.perdu = true;      // place nette
    J.prendre(this.vie.ajouterVehicule(type, x, y, cap));
    this.toast(`${FICHES[type].nom[0].toUpperCase()}${FICHES[type].nom.slice(1)} !`);
  }

  maj(dt) {
    const J = this.joueur, A = this.vie.armes, V = J.mode === "vehicule" ? J.vehicule : null;
    J.gravite = this.a("lune") ? 0.16 : 1; J.rapide = this.a("fusee") ? 3 : 1;
    if (this.a("arsenal")) { const a = A.arme; if (a && a.chargeur) { a.reste = a.chargeur; A.rech = 0; } }
    if (this.a("immortel")) A.sante = Math.max(A.sante, 100);
    if (V && !!V.dope !== this.a("turbo")) { V.dope = this.a("turbo"); V.f = V.dope ? { ...FICHES[V.type], v: FICHES[V.type].v * 2, acc: (FICHES[V.type].acc || 0) * 2 } : FICHES[V.type]; }
    const T = J.touches, R = J.mode === "voiture" && J.voiture;
    if (R && this.a("turbo") && R.u > 3 && R.u < 95 && (T.gaz > 0.3 || T.has("KeyW") || T.has("KeyZ") || T.has("ArrowUp"))) R.u += 9 * dt;
    if (this.a("fete")) for (const g of this.vie.gens) { g.geste = 1; g.cap += dt * 2.4; g.saut = Math.max(g.saut, Math.abs(Math.sin(performance.now() / 180 + g.phase)) * 0.25); }
  }

  // séquence à la manette (LB + RB tenus) ; vrai si un code vient de partir
  croix(s) {
    this.suite = (this.suite + s).slice(-4);
    const c = CODES.find((q) => q[1] === this.suite);
    if (c) { this.suite = ""; this.lancer(c); } else this.toast([...this.suite].map((q) => F[q]).join(" "));
  }

  // ---------------------------------------------------------------- liste
  ouvrir() { this.ouvert = true; this.tape = ""; this.i = 0; this.joueur.touches.clear(); if (document.exitPointerLock) document.exitPointerLock(); document.getElementById("aide").classList.remove("vu"); this.afficher(); }
  fermer() { this.ouvert = false; this.afficher(); if (this.auFermer) this.auFermer(); }
  afficher() {
    this.boite.style.display = this.ouvert ? "block" : "none";
    if (!this.ouvert) return;
    this.boite.innerHTML = `<h3>Garage et codes <b class="code">${this.tape || "…"}</b></h3><h4>Engins</h4><div class="grille">${CODES.map(([c, s, n, q], k) => `${k === ENGINS ? "</div><h4>Effets</h4><div class=\"grille\">" : ""}<div class="choix${k === this.i ? " ici" : ""}${this.actifs.has(q) ? " actif" : ""}" data-k="${k}"><b>${c}</b> <i>${[...s].map((x) => F[x]).join("")}</i><br>${n}${this.actifs.has(q) ? " · actif" : ""}</div>`).join("")}</div>
      <small>Choisissez à la souris ou avec les flèches et Entrée, ou tapez le nom · Entrée, en jeu : descendre · à la manette, en jeu : LB + RB maintenus, puis la séquence sur la croix</small>`;
    for (const e of this.boite.querySelectorAll(".choix")) e.onclick = () => { this.i = +e.dataset.k; this.commande("valider"); };
    const ici = this.boite.querySelector(".ici"); if (ici && ici.scrollIntoView) ici.scrollIntoView({ block: "nearest" });
  }
  commande(c) {
    const n = CODES.length, col = 3;
    if (c === "retour") return this.fermer();
    if (c === "valider") { const q = CODES[this.i]; this.fermer(); return this.lancer(q); }
    this.i = (this.i + { haut: -col, bas: col, gauche: -1, droite: 1 }[c] + n) % n; this.afficher();
  }
  clavier(e) {
    if (!this.ouvert) { if (e.code === "KeyY" && !e.repeat && !e.ctrlKey && !document.getElementById("carte").classList.contains("vu")) { e.stopImmediatePropagation(); e.preventDefault(); this.ouvrir(); } return; }
    e.stopImmediatePropagation(); if (e.ctrlKey || e.metaKey || e.key === "F5" || e.key === "F12") return;
    e.preventDefault();
    const k = (e.key || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
    if (/^[A-Z]$/.test(k)) {
      this.tape = (this.tape + k).slice(-9);
      const c = CODES.find(([q]) => this.tape.endsWith(q)); if (c) { this.fermer(); this.lancer(c); return; }
      const j = CODES.findIndex(([q]) => q.startsWith(this.tape)); if (j >= 0) this.i = j;
      return this.afficher();
    }
    if (k === "BACKSPACE") { this.tape = this.tape.slice(0, -1); return this.afficher(); }
    const c = { ARROWUP: "haut", ARROWDOWN: "bas", ARROWLEFT: "gauche", ARROWRIGHT: "droite", ENTER: "valider", ESCAPE: "retour" }[k]; if (c) this.commande(c);
  }
}
