// Habitants agressés : ils se mettent en garde et ripostent. Chacun a son tempérament, tiré au premier coup reçu :
//   bagarreur (poings), paysan (fourche), chasseur (fusil, seulement à la campagne : vie.js, equiper) ; les autres s'enfuient (armes.js, fuir).
// Un chasseur vise, somme de s'arrêter, puis tire ; il cesse dès que l'agresseur s'éloigne ou range son arme sans insister.
// Se protéger : clic droit (gâchette gauche) à mains nues. Jeu d'arcade : ni sang ni blessure montrée.
const hasard = (l) => l[Math.floor(Math.random() * l.length)];
const DIT = {
  poing: ["Ah, tu veux jouer à ça ? Approche !", "Je t'avertis, j'ai fait du rugby !", "Tu vas le regretter, mon gars !", "En garde ! Je ne me laisserai pas faire !"],
  fourche: ["Recule, ou je te pique comme une botte de foin !", "Ma fourche a vu pire que toi !"],
  fusil: ["Arrête-toi tout de suite, je suis armé !", "Un pas de plus et je tire !", "Laisse les gens tranquilles ! Recule !"],
  secours: ["Hé ! Laissez-le tranquille !", "On se calme, ou je m'en mêle !", "Ça suffit, j'arrive !"],
  assez: ["C'est bon, j'arrête ! J'arrête !", "Aïe ! Vous êtes fou !"], fini: ["Et que je ne t'y reprenne pas !", "Voilà. Et maintenant, on se calme."],
};
export const METIERS_ARMES = { fusil: ["chasseur", "chasseuse"], fourche: ["agriculteur", "agricultrice"] };

export class Riposte {
  constructor(vie) { this.vie = vie; }
  get J() { return this.vie.joueur; }
  get A() { return this.vie.armes; }

  // à la création d'un promeneur : maisons proches et population de la commune décident
  equiper(g, maisons, population) {
    const rural = maisons < 8 && population < 6000, p = Math.random();
    const quoi = p < (rural ? 0.22 : population < 3000 ? 0.04 : 0) ? "fusil" : p < (rural ? 0.4 : 0) ? "fourche" : null;
    if (quoi) this.armer(g, quoi);
  }
  armer(g, quoi) {
    g.outil = quoi; g.metier = METIERS_ARMES[quoi][g.f];
    if (quoi === "fusil") Object.assign(g.tenue, { haut: 0xe8621c, bras: 0x4b5138, bas: 0x4b5138, jupe: false, coiffe: "casquette", couvre: 0xe8621c });
    else Object.assign(g.tenue, { bas: 0x3a4c6a, jupe: false, coiffe: "paille" });
  }

  // g vient d'être frappé ou visé par le joueur ; vrai s'il fait face
  agresser(g) {
    if (g.service || g.moi || g.ordre || g.libre || g.etal) return false;
    if (g.combat) { g.combat.t = 0; return true; }
    if (g.courage === undefined) g.courage = Math.random();
    const arme = this.A.arme_;                                       // contre une arme, seuls les gens armés font face
    if (g.outil !== "fusil" && (arme || g.courage < 0.25)) { this.temoins(g); return false; }
    this.engager(g, DIT[g.outil || "poing"]); this.temoins(g);
    return true;
  }
  engager(g, mots) {
    g.combat = { t: 0, coup: 0.9 + Math.random() * 0.5, geste: 0, cote: 1, tourne: Math.random() < 0.5 ? -1 : 1, balles: 2, sommation: 2.2 };
    g.pv = Math.max(g.pv ?? 0, g.outil === "fusil" ? 30 : 36); g.panique = null; g.parcours = null; g.avec = null; g.garde = true; g.fuite = null; g.saut = 0;
    if (mots) this.vie.dire(g, hasard(mots), 4);
  }
  // autour : les chasseurs s'en mêlent presque toujours, les autres parfois, et jamais plus de quatre à la fois
  temoins(v) {
    let n = this.vie.gens.filter((g) => g.combat).length;
    for (const g of this.vie.gens) {
      if (n >= 4 || g === v || g.combat || g.sol || g.service || g.ordre || g.moi || g.libre || g.etal) continue;
      const d = Math.hypot(g.x - v.x, g.y - v.y), f = g.outil === "fusil";
      if (d > (f ? 45 : 16) || g.solidaire === false) continue;
      if (Math.random() < (f ? 0.8 : this.A.arme_ ? 0 : 0.3)) { this.engager(g, DIT.secours); n++; } else g.solidaire = false;
    }
  }
  // coups de feu : les chasseurs du coin prennent position au lieu de fuir
  coupsDeFeu(g) {
    if (g.combat) return true;
    if (g.outil !== "fusil" || g.sol || g.ordre) return false;
    this.engager(g, performance.now() > (this.cri || 0) ? DIT.fusil : null); this.cri = performance.now() + 4000;
    return true;
  }
  cesser(g, mots) {
    g.combat = null; g.joue = false; g.poings = 0; g.garde = false; g.pause = 5;
    if (mots) this.vie.dire(g, hasard(mots), 4);
  }
  toutCesser() { for (const g of this.vie.gens) if (g.combat) this.cesser(g); }

  maj(g, dt, z) {
    const J = this.J, A = this.A, C = g.combat, d = Math.hypot(J.x - g.x, J.y - g.y), face = Math.atan2(J.x - g.x, J.y - g.y), fusil = g.outil === "fusil";
    C.t += dt; C.geste = Math.max(0, C.geste - dt * 2.6); g.u = 0;
    const loi = this.vie.incidents.patrouilles.some((p) => p.agents.some((a) => Math.hypot(a.x - g.x, a.y - g.y) < 20));
    if (d > (fusil ? 60 : 24) || C.t > 25 || loi || J.mode === "vol") this.cesser(g, d < 25 ? DIT.fini : null);
    else if (g.pv < 10 && !fusil) { this.cesser(g, DIT.assez); g.panique = { t: 7, x: J.x, y: J.y }; g.garde = true; }        // il a son compte
    else if (!fusil && A.arme_) { this.cesser(g); g.panique = { t: 8, x: J.x, y: J.y }; g.garde = true; }
    else if (fusil) this.fusil(g, C, dt, d, face);
    else this.corps(g, C, dt, d, face);
    g.phase += g.u * dt * 4.4; g.z += (z - g.z) * Math.min(1, dt * 12);
    return true;
  }
  // poings ou fourche : il tourne autour, arme son coup (on le voit venir), frappe, recule d'un pas
  corps(g, C, dt, d, face) {
    const J = this.J, A = this.A, fourche = g.outil === "fourche", allonge = fourche ? 2.3 : 1.45, pied = J.mode === "pied";
    g.poings = fourche ? 0 : 1; g.joue = fourche; this.vie.tourner(g, face, dt);
    const but = C.coup < 0.45 ? allonge * 0.75 : allonge * 1.25;      // hors de portée entre deux coups
    if (d > but + 0.25) this.vie.aller(g, J.x, J.y, d > 5 ? 5 : 2.6, dt, 0.7);
    else {
      const c = d < but - 0.25 ? face + Math.PI : face + (Math.PI / 2) * C.tourne, v = d < but - 0.25 ? 1.8 : 0.7, nx = g.x + Math.sin(c) * v * dt, ny = g.y + Math.cos(c) * v * dt;
      if (!J.dedans(nx, ny, 0.3)) { g.x = nx; g.y = ny; g.u = v; } else C.tourne *= -1;
    }
    g.cap = face;
    if (!pied) return;
    if (d < allonge * 1.6) C.coup -= dt;
    if (C.coup <= 0) {
      C.coup = 0.9 + Math.random() * 0.9; C.geste = 1; C.cote *= -1; A.son("fouet");
      if (d < allonge + 0.15) {
        const pare = A.zoom && A.arme && A.arme.poing && Math.cos(face + Math.PI - J.cap) > 0.3;
        A.bruit([pare ? 700 : 300, 0.12, pare ? 0.25 : 0.5], 0); A.agresseur = g; A.blesser((fourche ? 13 : 7) * (pare ? 0.25 : 1)); C.t = 0;
        if (!pare) { J.tangage = Math.max(-1.4, Math.min(1.4, J.tangage + 0.05)); J.cap += 0.06 * C.cote; }
      }
    }
  }
  // fusil de chasse : deux cartouches, puis il recharge ; il garde ses distances
  fusil(g, C, dt, d, face) {
    const J = this.J, A = this.A; g.joue = true; this.vie.tourner(g, face, dt);
    if ((C.guet = (C.guet || 0) - dt) < 0) { C.guet = 0.4; C.voit = A.voit(g); }
    if (!C.voit) { this.vie.aller(g, J.x, J.y, 2.4, dt, 4); return; }
    if (d < 6) { const c = face + Math.PI, nx = g.x + Math.sin(c) * 1.8 * dt, ny = g.y + Math.cos(c) * 1.8 * dt; if (!J.dedans(nx, ny, 0.3)) { g.x = nx; g.y = ny; g.u = 1.8; } }
    if ((C.sommation -= dt) > 0) return;
    if (!A.menace && d > 9) { if ((C.calme = (C.calme || 0) + dt) > 2.5) this.cesser(g, DIT.fini); return; }        // arme rangée et distance prise : on en reste là
    C.calme = 0;
    if ((C.coup -= dt) > 0 || d > 45) return;
    const L = Math.max(1, Math.hypot(J.x - g.x, J.y - g.y, J.z - g.z)), touche = performance.now() > (A.repit || 0) && Math.random() < Math.max(0.1, 0.72 - L * 0.014 - Math.abs(J.vitesse || 0) * 0.02 - (J.touches.has("ShiftLeft") ? 0.15 : 0));
    const s = (touche ? 0 : 0.8 + Math.random()) * (Math.random() < 0.5 ? -1 : 1), o = [g.x + Math.sin(g.cap) * 0.9, g.y + Math.cos(g.cap) * 0.9, g.z + 1.4];
    A.tracer(o, [J.x + (s * (J.y - g.y)) / L, J.y - (s * (J.x - g.x)) / L, J.z + 1.1]); A.eclat(o, 0.4); A.bruit([1000, 0.36, 0.95], L); C.geste = 1;
    C.coup = --C.balles > 0 ? 0.8 + Math.random() * 0.4 : 3; if (C.balles <= 0) C.balles = 2;
    if (!touche) return;
    A.repit = performance.now() + 220; A.agresseur = g; C.t = 0;
    if (J.mode !== "pied") A.abimerEngin(10, g);
    if (J.mode === "avion" || J.mode === "helico" || A.tourelle) return;
    A.blesser(J.mode === "pied" ? Math.max(8, 22 - L * 0.4) : 5);
  }
}
