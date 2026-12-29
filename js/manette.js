// Manette (navigateur d'ordinateur, de console ou de télévision). Aucune souris nécessaire.
// Les boutons rejouent les touches du clavier ; sticks et gâchettes sont transmis en valeurs continues dans joueur.touches (av, dir, gaz, frein).
// Une manette que le navigateur ne reconnaît pas (mapping non « standard », fréquent sur les télévisions) se règle une fois, bouton par bouton.
const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, CARTE: 8, MENU: 9, L3: 10, R3: 11, HAUT: 12, BAS: 13, GAUCHE: 14, DROITE: 15 };
const ETAPES = [["A", "bouton du bas (A ou croix)"], ["B", "bouton de droite (B ou rond)"], ["X", "bouton de gauche (X ou carré)"], ["Y", "bouton du haut (Y ou triangle)"],
  ["LB", "bouton du dessus à gauche (LB, L1)"], ["RB", "bouton du dessus à droite (RB, R1)"], ["LT", "gâchette gauche (LT, L2)"], ["RT", "gâchette droite (RT, R2)"],
  ["CARTE", "petit bouton de gauche (Select, Partage)"], ["MENU", "petit bouton de droite (Start, Options)"], ["L3", "clic du stick gauche"], ["R3", "clic du stick droit"],
  ["HAUT", "croix directionnelle : haut"], ["BAS", "croix directionnelle : bas"], ["GAUCHE", "croix directionnelle : gauche"], ["DROITE", "croix directionnelle : droite"],
  ["x", "stick gauche vers la droite"], ["y", "stick gauche vers le bas"], ["rx", "stick droit vers la droite"], ["ry", "stick droit vers le bas"]];
const CLE = "monde-manette";
const lire = () => { try { return JSON.parse(localStorage.getItem(CLE) || "{}"); } catch { return {}; } };
const zone = (v, m = 0.16) => (Math.abs(v) < m ? 0 : Math.sign(v) * Math.min(1, (Math.abs(v) - m) / (0.96 - m)));

export class Manette {
  constructor({ codes, enLigne, joueur, vie, carte, aide, surCarte, toast }) {
    Object.assign(this, { codes, enLigne, joueur, vie, carte, aide, surCarte, toast, active: false, avant: {}, tenues: new Map(), reglages: lire(), reglage: null });
    this.forcer = new URLSearchParams(location.search).get("manette") === "regler";
    addEventListener("mousemove", () => { if (document.pointerLockElement) this.active = false; });
  }
  pad() {
    let l = [];
    try { l = navigator.getGamepads ? [...navigator.getGamepads()] : []; } catch { /* page non sécurisée */ }
    return l.find((p) => p && p.connected !== false && p.buttons.length > 3) || null;
  }
  // valeur 0..1 d'un bouton, -1..1 d'un axe, d'après le réglage enregistré ou la disposition standard
  valeur(p, nom, R) {
    if (!R) {
      const a = { x: 0, y: 1, rx: 2, ry: 3 }[nom];
      if (a !== undefined) return p.axes[a] || 0;
      const b = p.buttons[B[nom]]; return b ? Math.max(b.value, b.pressed ? 1 : 0) : 0;
    }
    const r = R[nom]; if (!r) return 0;
    if (r.b !== undefined) { const b = p.buttons[r.b]; return b ? Math.max(b.value, b.pressed ? 1 : 0) : 0; }
    const v = p.axes[r.a] || 0;
    if (r.v !== undefined) return Math.abs(v - r.v) < 0.12 ? 1 : 0;                   // croix codée sur un seul axe : une valeur par direction
    const t = (v - r.repos) / (r.fin - r.repos);
    return "xyrxry".includes(nom) ? Math.max(-1, Math.min(1, t)) : Math.max(0, Math.min(1, t));
  }

  // ---------------------------------------------------------------- réglage guidé
  regler(p) {
    let G = this.reglage;
    const lu = () => ({ b: p.buttons.map((b) => b.pressed || b.value > 0.6), a: [...p.axes] });
    if (!G) { G = this.reglage = { n: 0, R: {}, repos: lu().a, t: performance.now(), lache: false }; }
    const e = lu(), t = performance.now(), calme = !e.b.some(Boolean) && e.a.every((v, i) => Math.abs(v - G.repos[i]) < 0.25);
    if (!G.lache) { if (calme) { G.lache = true; G.t = t; } else if (t - G.t > 4000) { G.repos = e.a; G.t = t; } }
    else {
      const nom = ETAPES[G.n][0], ib = e.b.findIndex(Boolean), ia = e.a.findIndex((v, i) => Math.abs(v - G.repos[i]) > 0.6);
      let r = null;
      if (ib >= 0 && !"xyrxry".includes(nom)) r = { b: ib };
      else if (ia >= 0) {
        if (!G.depuis) G.depuis = t;
        if (t - G.depuis > 250) {        // le temps d'arriver en butée
          const v = e.a[ia], croix = ["HAUT", "BAS", "GAUCHE", "DROITE"].includes(nom);
          r = croix && Math.abs(G.repos[ia]) > 1.01 ? { a: ia, v } : { a: ia, repos: G.repos[ia], fin: Math.sign(v - G.repos[ia]) > 0 ? 1 : -1 };
        }
      } else G.depuis = 0;
      if (r || t - G.t > 8000) { if (r) G.R[nom] = r; G.n++; G.lache = false; G.depuis = 0; G.t = t; }
    }
    if (G.n >= ETAPES.length) {
      this.reglages[p.id] = G.R; this.reglage = null; this.forcer = false;
      try { localStorage.setItem(CLE, JSON.stringify(this.reglages)); } catch { /* stockage refusé */ }
      this.message(null); this.toast("Manette réglée"); this.attendre = true; this.aide.classList.add("vu"); return;
    }
    this.message(`Réglage de la manette ${G.n + 1}/${ETAPES.length}<br><b>${ETAPES[G.n][1]}</b><br><small>sans réponse, on passe au suivant après 8 secondes</small>`);
  }
  message(h) {
    if (!this.boite) { this.boite = document.createElement("div"); this.boite.id = "manette"; this.boite.className = "panneau"; document.body.append(this.boite); }
    if (h !== this.dit) { this.dit = h; this.boite.innerHTML = h || ""; this.boite.style.display = h ? "block" : "none"; }
  }

  // ---------------------------------------------------------------- touches rejouées
  touche(code, bas) {
    if (bas === this.tenues.has(code)) return;
    if (bas) this.tenues.set(code, 1); else this.tenues.delete(code);
    dispatchEvent(new KeyboardEvent(bas ? "keydown" : "keyup", { code, bubbles: true, cancelable: true }));
  }
  frapper(code) { this.touche(code, true); this.touche(code, false); }
  relacher() {
    for (const c of [...this.tenues.keys()]) this.touche(c, false);
    Object.assign(this.joueur.touches, { av: 0, dir: 0, gaz: 0, frein: 0 });
    if (this.feu) { this.feu = false; this.vie.armes.tenu = false; } if (this.vise) { this.vise = false; this.vie.armes.zoom = false; }
  }

  maj(dt) {
    const p = this.pad(), J = this.joueur, T = J.touches, A = this.vie.armes;
    if (!p) { if (this.la) { this.la = false; this.relacher(); } return; }
    if (!this.la) { this.la = true; this.toast("Manette détectée"); }
    const R = this.forcer ? null : this.reglages[p.id];
    if (this.forcer || this.reglage || (!R && p.mapping !== "standard")) { this.relacher(); this.active = true; if (J.attente) return; this.aide.classList.remove("vu"); return this.regler(p); }
    const e = {}, neuf = {};
    for (const n in B) { e[n] = this.valeur(p, n, R); neuf[n] = e[n] > 0.5 && !(this.avant[n] > 0.5); }
    const x = zone(this.valeur(p, "x", R)), y = zone(this.valeur(p, "y", R)), rx = zone(this.valeur(p, "rx", R)), ry = zone(this.valeur(p, "ry", R));
    this.avant = e;
    if (this.attendre) { if (!Object.values(e).some((v) => v > 0.5)) this.attendre = false; return; }
    const presse = Object.values(neuf).some(Boolean);
    if ((presse || x || y || rx || ry) && !this.active) { this.active = true; const h = document.querySelector("#aide .manette"); if (h) h.style.display = "block"; }
    if (!this.active) return;

    // menu « en ligne »
    const menu = this.enLigne.ouvert ? this.enLigne : this.codes.ouvert ? this.codes : null;
    if (menu) {
      this.relacher();
      const dir = neuf.HAUT ? "haut" : neuf.BAS ? "bas" : neuf.GAUCHE ? "gauche" : neuf.DROITE ? "droite" : neuf.A ? "valider" : neuf.B || neuf.MENU ? "retour" : null;
      const st = Math.abs(y) > 0.6 ? (y < 0 ? "haut" : "bas") : Math.abs(x) > 0.6 ? (x < 0 ? "gauche" : "droite") : null, t = performance.now();
      if (!st) this.repete = 0; else if (t > (this.repete || 0)) { this.repete = t + (this.repete ? 160 : 400); menu.commande(st); }      // stick maintenu : répétition
      if (dir) menu.commande(dir);
      if (!menu.ouvert) this.attendre = true;
      return;
    }
    // écran d'aide : n'importe quel bouton le ferme, Menu le rouvre
    if (this.aide.classList.contains("vu")) {
      this.relacher();
      if (neuf.X) { this.enLigne.ouvrir(); this.attendre = true; return; }
      if (neuf.Y) { this.codes.ouvrir(); this.attendre = true; return; }
      if (presse) { this.aide.classList.remove("vu"); const f = document.documentElement.requestFullscreen; if (f && !document.fullscreenElement) f.call(document.documentElement).catch(() => {}); }
      return;
    }
    // carte : stick gauche déplacer, gâchettes ou stick droit zoomer, A s'y rendre, Y revenir au joueur
    if (this.carte.ouverte) {
      this.relacher();
      const c = this.carte, W = c.canvas.width;
      const dx = x + (e.DROITE > 0.5) - (e.GAUCHE > 0.5), dy = y + (e.BAS > 0.5) - (e.HAUT > 0.5), z = (e.RT > 0.1 ? e.RT : 0) - (e.LT > 0.1 ? e.LT : 0) - ry;
      if (dx || dy) c.deplacer(-dx * W * 0.55 * dt, -dy * W * 0.55 * dt);
      if (Math.abs(z) > 0.1) c.zoomer(Math.exp(z * dt * 2.2));
      c.mire = true; c.souris = [W / 2, c.canvas.height / 2];
      if (neuf.Y) { c.cx = J.x; c.cy = J.y; c.redessiner(); }
      if (neuf.A) { c.surAller(c.cx, c.cy); this.attendre = true; }
      if (neuf.B || neuf.CARTE) { this.surCarte(); this.attendre = true; }
      return;
    }
    if (neuf.CARTE) { this.relacher(); this.surCarte(); this.attendre = true; return; }
    if (neuf.MENU) { this.relacher(); this.aide.classList.add("vu"); return; }

    // codes de triche : LB + RB tenus, séquence sur la croix
    if (e.LB > 0.5 && e.RB > 0.5) {
      this.relacher();
      for (const [n, s] of [["HAUT", "h"], ["BAS", "b"], ["GAUCHE", "g"], ["DROITE", "d"]]) if (neuf[n]) this.codes.croix(s);
      return;
    }
    this.codes.suite = "";
    const pied = J.mode === "pied" || J.mode === "vol", V = J.mode === "vehicule" ? J.vehicule : null;
    const air = J.mode === "avion" || J.mode === "helico" || (V && V.f.milieu === "air");
    // regard
    const k = (J.finesse || 1) * dt, courbe = (v) => v * (0.35 + 0.65 * Math.abs(v));
    const tir = V && V.tourelle ? V : null;            // char et blindé : stick droit viser, RB tirer, LB fumigènes, clic droit lunette, X arme suivante
    if (tir) { tir.visAz += courbe(rx) * 2.6 * k; tir.visEl = Math.max(-0.4, Math.min(1.1, tir.visEl - courbe(ry) * 1.7 * k)); if (neuf.R3) A.zoom = !A.zoom; if (neuf.LB) A.contre(); }
    else if (pied) { J.cap += courbe(rx) * 3 * k; J.tangage = Math.max(-1.45, Math.min(1.45, J.tangage - courbe(ry) * 2.1 * k)); }
    else if (rx || ry) { J.regard = Math.max(-2.6, Math.min(2.6, (J.regard || 0) + rx * 2.8 * dt)); J.dernierRegard = performance.now(); J.tangage = Math.max(-0.6, Math.min(0.6, J.tangage - ry * 1.4 * dt)); }
    this.bouge = Math.abs(rx) + Math.abs(ry) > 0.05;
    // déplacement
    T.dir = x; T.av = pied || air ? -y : 0; T.gaz = pied || air ? 0 : e.RT > 0.06 ? e.RT : 0; T.frein = pied || air ? 0 : e.LT > 0.06 ? e.LT : 0;
    if (pied) { if (neuf.L3) this.court = !this.court; if (!x && !y) this.court = false; }
    this.touche("ShiftLeft", air ? e.RT > 0.3 : pied && !!this.court);
    this.touche("Space", air ? e.LT > 0.3 : e.A > 0.5);
    this.touche("KeyE", !pied && !tir && e.RB > 0.5); this.touche(air ? "KeyQ" : "KeyC", !pied && !tir && e.LB > 0.5); if (!air) this.touche("KeyQ", false); else this.touche("KeyC", false);
    // tir : gâchette droite à pied, B au volant et en vol
    const feu = pied ? e.RT > 0.4 : e.B > 0.5 || (tir && e.RB > 0.5), vise = pied && e.LT > 0.4;
    if (feu && !this.feu) { A.tenu = true; A.tirer(); } else if (!feu && this.feu) A.tenu = false;
    this.feu = feu;
    if (vise !== !!this.vise) { A.zoom = vise; this.vise = vise; }
    const arme = (s) => { if (A.bord) A.choisir((A.j + s + A.bord.length) % A.bord.length); else A.choisir((A.i + s + A.nombre) % A.nombre); };
    if (pied && neuf.RB) arme(1); if (pied && neuf.LB) arme(-1);
    if (neuf.X && tir) arme(1); else if (neuf.X) { const ar = A.arme; if (pied && ar && ar.chargeur && ar.reste < ar.chargeur) A.recharger(ar); else this.frapper(pied ? "KeyT" : "KeyX"); }      // à pied : recharger, sinon parler
    if (pied && neuf.B) this.frapper("KeyG");
    if (air && neuf.A) this.frapper("KeyG");                             // train d'atterrissage
    if (neuf.Y) this.frapper(J.mode === "voiture" ? "KeyV" : J.mode === "avion" ? "KeyR" : J.mode === "helico" ? "KeyH" : "Enter");
    if (pied) { if (neuf.HAUT) this.frapper("KeyV"); if (neuf.DROITE) this.frapper("KeyH"); if (neuf.GAUCHE) this.frapper("KeyR"); }
    else { if (neuf.HAUT && !air) this.frapper("KeyB"); if (neuf.DROITE) this.frapper("KeyU"); if (air && neuf.HAUT) arme(1); }
    if (neuf.BAS) { if (air && A.bord) A.contre(); else this.frapper("KeyN"); }
  }
}
