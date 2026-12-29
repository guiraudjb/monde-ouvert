// Accidents, secours et forces de l'ordre.
//   accident (piéton renversé, collision, sortie de route violente) -> pompiers de la vraie caserne la plus proche
//   infraction (délit de fuite, vol, dégradations) -> police ou gendarmerie selon la commune (ordre.json : compétence
//   territoriale officielle, outils/secteurs.py). Niveau de recherche 1 à 6 : la violence accumulée fait venir
//   des renforts, puis la gendarmerie mobile (4 et 5), puis l'armée (6 : blindés, char, hélicoptère) ; on s'en défait en semant tout le monde.
// Les secours et les patrouilles viennent par les routes (Reseau) et ne connaissent que les dalles chargées.
import { Trajet, Reseau, Parcours, Vehicule, ROULABLE } from "./vehicules.js";
import { Q } from "./rendu.js";

const hasard = (l) => l[Math.floor(Math.random() * l.length)];
const SEME = 280, OUBLI_S = 35, FUITE = 70;      // m pour semer, s avant l'abandon des recherches, m d'éloignement = délit de fuite
const REVEIL = ["Aïe aïe aïe… Je crois que ça va.", "J'ai vu passer mes dernières vacances.", "Mon genou ! Et mon pain !"];

// la BD TOPO range aussi foyers et maisons de retraite parmi les établissements hospitaliers
const SOINS = /h[oô]pital|hospitalier|clinique|\bchu?\b/i, PAS_SOINS = /ehpad|u\.s\.l\.d|ancien|psychiatri|foyer|tour de|sevrage|candélie|vauclaire/i;

const J_pied = (J) => J.mode === "pied";

export class Incidents {
  constructor(vie) {
    this.vie = vie; this.liste = []; this.patrouilles = []; this.niveau = 0; this.casses = []; this.chocs = new Map(); this.passe = null; this.cache = 0; this.pris = 0; this.violence = 0;
    this.ui = document.getElementById("recherche");
    fetch("data/territoire/ordre.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).then((o) => { if (o) o.hopitaux = o.hopitaux.filter(([n]) => SOINS.test(n) && !PAS_SOINS.test(n)); this.ordre = o; if (o) this.vie.soins.services(o); }).catch(() => {});
  }
  get J() { return this.vie.joueur; }

  // ---------------------------------------------------------------- qui est compétent, qui est le plus proche
  service() {
    const o = this.ordre, c = this.vie.commune, s = o && c && o.communes[c.insee] !== undefined ? o.services[o.communes[c.insee]] : ["GN", "Gendarmerie nationale"];
    const police = s[0] === "PN";
    return { police, type: police ? "police" : "gendarmerie", corps: police ? "la police" : "la gendarmerie", unite: s[1].replace(/^Gendarmerie - /, ""), agent: police ? ["policier", "policière"] : ["gendarme", "gendarme"] };
  }
  proche(genre, x, y) {
    let m = null, dm = 60000;
    for (const l of (this.ordre && this.ordre[genre]) || []) { const d = Math.hypot(l[1] - x, l[2] - y); if (d < dm) { dm = d; m = l; } }
    return m;
  }

  // ---------------------------------------------------------------- victimes
  renverser(g, wx, wy, moi, masse) {
    const V = Math.hypot(wx, wy), vie = this.vie;
    g.sol = { vx: wx * 0.55, vy: wy * 0.55, vz: Math.min(4.5, V * 0.25), h: 0, t: 0 }; g.garde = true; g.couche = g.couche || 0.05; g.parcours = null; g.fuite = null;
    if (g.compte) return;
    g.compte = true;
    g.grave = V > 11 || masse > 3000;
    for (const t of vie.gens) if (t !== g && !t.sol && !t.ordre && Math.hypot(t.x - g.x, t.y - g.y) < 18 && t.parcours) t.pause = 12;     // les passants s'arrêtent
    const temoin = vie.gens.find((t) => t !== g && !t.sol && !t.ordre && Math.hypot(t.x - g.x, t.y - g.y) < 30);
    if (temoin) vie.dire(temoin, hasard(["Appelez les secours ! Quelqu'un est blessé !", "Mon Dieu ! J'appelle le 18 !", "Ne le bougez pas, les pompiers arrivent !"]));
    const a = this.accident(g.x, g.y, g);
    if (moi) {
      this.victimes = (this.victimes || []).filter((t) => t > performance.now() - 90000); this.victimes.push(performance.now());
      if (this.victimes.length > 1) this.violer(1, "plusieurs piétons renversés"); else a.fuite = true;           // à surveiller : le conducteur reste-t-il ?
      vie.infos.toast("Vous avez renversé quelqu'un ! Restez sur place, les secours arrivent.");
    }
  }
  majVictime(g, dt, z) {
    const s = g.sol;
    s.t += dt;
    s.vz -= 9.81 * dt; s.h = Math.max(0, s.h + s.vz * dt); if (s.h === 0) { s.vz = 0; const k = Math.exp(-dt * 5); s.vx *= k; s.vy *= k; }
    const nx = g.x + s.vx * dt, ny = g.y + s.vy * dt;
    if (!this.J.dedans(nx, ny, 0.2)) { g.x = nx; g.y = ny; }
    g.couche = Math.min(1.5, g.couche + dt * 6); g.saut = s.h + 0.12; g.z = z; g.u = 0;
    return true;
  }

  // ---------------------------------------------------------------- accident : les pompiers viennent
  accident(x, y, victime = null) {
    const proche = this.liste.find((a) => Math.hypot(a.x - x, a.y - y) < 35 && a.etat !== "retour");
    if (proche) { if (victime) proche.victimes.push(victime); return proche; }
    const c = this.proche("casernes", x, y), a = { x, y, victimes: victime ? [victime] : [], etat: "appel", t: 0, caserne: c ? c[0] : "les pompiers" };
    this.liste.push(a);
    return a;
  }
  envoyer(type, x, y, d0, d1) {
    const v0 = this.vie, P = new Reseau(v0.dalles, x, y).depart(this.J.x, this.J.y, d0, d1);
    if (!P) return null;
    const T = new Trajet(P), [px, py, cap] = T.point(1.2), v = new Vehicule(v0.scene, v0.monde, type);
    v.placer(px, py, cap); v.occupe = true; v.urgence = true; v.mission = true; v.route = T; v.vCroisiere = type === "vsav" ? 17 : 21; v.u = 8;
    v0.vehicules.push(v);
    return v;
  }
  equipier(v, cote, tenue, metier, recul = 0) {
    const c = Math.cos(v.cap), s = Math.sin(v.cap);
    const g = this.vie.creerPnj(v.x + c * cote * (v.f.l + 0.6) - s * recul, v.y - s * cote * (v.f.l + 0.6) - c * recul, "service", { service: true, garde: true, cap: v.cap });
    if (g) { g.metier = metier[g.f] || metier[0]; Object.assign(g.tenue, tenue, { jupe: false }); }
    return g;
  }
  majAccident(a, dt) {
    const vie = this.vie, J = this.J, d = Math.hypot(J.x - a.x, J.y - a.y);
    a.t += dt;
    if (a.fuite && d > FUITE) { a.fuite = false; this.crime("délit de fuite", 2); }
    if (a.etat === "appel" && a.t > 4) {
      a.v = this.envoyer("vsav", a.x, a.y, 220, 520);
      a.etat = "route"; a.t = 0;
      vie.infos.toast(a.v ? `Secours en route : ${a.caserne}` : `Secours prévenus : ${a.caserne}`);
    } else if (a.etat === "route") {
      const v = a.v;
      if (v && Math.abs(v.u) < 0.4 && Math.hypot(v.x - a.x, v.y - a.y) < 40) a.arret = (a.arret || 0) + dt; else a.arret = 0;   // gêné : on finit à pied
      const arrive = !v || v.perdu || v.actif || v.epave ? a.t > 25 : (Math.hypot(v.x - a.x, v.y - a.y) < 14 && Math.hypot(v.x - a.x, v.y - a.y) > 4) || v.route.reste() < 9 || a.arret > 2 || a.t > 75;
      if (arrive) {
        a.etat = "soins"; a.t = 0;
        if (v && !v.actif && !v.epave) {
          v.route = null; v.commande = () => { v.u = 0; v.poser(0.02); return true; };
          const tenue = { haut: 0x1c2438, bas: 0x1c2438, coiffe: "casquette", couvre: 0xc9ced2 };
          a.equipe = [-1, 1].map((c) => this.equipier(v, c, tenue, ["sapeur-pompier", "sapeuse-pompière"])).filter(Boolean);
          a.equipe.forEach((g, k) => { g.ordre = (g, dt) => { const c = a.victimes.find((q) => !q.parti) || a; if (vie.aller(g, c.x + (k ? 0.7 : -0.7), c.y + 0.2, 3.2, dt, 0.5)) { vie.tourner(g, Math.atan2(c.x - g.x, c.y - g.y), dt); g.geste = 0.5; } }; });
        }
      }
    } else if (a.etat === "soins" && a.t > 14) {
      const p = a.equipe && a.equipe[0], graves = a.victimes.filter((g) => g.grave);
      for (const g of a.victimes) {
        if (g.grave) g.parti = true;                                // emmené
        else { g.sol = null; g.couche = 0; g.saut = 0; g.garde = false; g.pause = 6; g.compte = false; }
      }
      if (p) vie.dire(p, graves.length ? hasard(["On l'emmène à l'hôpital. Il va s'en sortir.", "Il est conscient, on part tout de suite."]) + this.hopital(a) : a.victimes.length ? "Plus de peur que de mal. Allez-y doucement, hein." : "Personne de blessé ? Tant mieux. On sécurise et on rentre.");
      else if (a.victimes[0] && !graves.length) vie.dire(a.victimes[0], hasard(REVEIL));
      a.fuite = false; a.etat = "retour"; a.t = 0;
      for (const g of a.equipe || []) g.ordre = (g, dt) => { if (!a.v || vie.aller(g, a.v.x, a.v.y, 2.6, dt, a.v.f.L)) g.parti = true; };
    } else if (a.etat === "retour" && a.t > 7) {
      for (const g of a.equipe || []) g.parti = true;
      if (a.v && !a.v.actif) this.rentrer(a.v, a.victimes.some((g) => g.grave));
      return false;
    }
    if (d > 700) { if (a.v) a.v.perdu = !a.v.actif; for (const g of [...a.victimes, ...(a.equipe || [])]) g.parti = true; return false; }
    return true;
  }
  hopital(a) { const h = this.proche("hopitaux", a.x, a.y); return h ? ` Direction ${h[0]}.` : ""; }
  // reprend la circulation normale et disparaît au loin
  rentrer(v, urgence = false) {
    if (v.epave) return;
    const P = Parcours.hasard(this.vie.dalles, v.x, v.y, 0, 25, (r) => ROULABLE.has(r.nat) && r.p.length > 1);
    v.commande = null; v.cible = null; v.urgence = urgence; v.mission = false; v.occupe = true; v.route = P; v.vCroisiere = urgence ? 17 : 11;
    if (!P) v.perdu = true;
  }

  // ---------------------------------------------------------------- infractions
  degradation(nom, x, y) {
    const t = performance.now();
    this.casses = this.casses.filter((c) => c > t - 60000); this.casses.push(t);
    this.vie.infos.toast(`${nom} !`);
    if (this.casses.length >= 4) { this.casses = []; this.crime("dégradations en série", 1); }
  }
  crime(motif, niveau) {
    const S = this.service(), avant = this.niveau;
    this.niveau = Math.max(this.niveau, niveau, this.niveau && this.niveau < 3 ? this.niveau + 1 : 0); this.cache = 0; this.motif = motif; this.renfort = Math.min(this.renfort ?? 5, 5);
    if (this.niveau === 6 && avant < 6) { this.renfort = 2; this.vie.infos.toast("L'ARMÉE INTERVIENT ! Blindés, char et hélicoptère sont en route"); }
    else if (this.niveau > 3 && this.niveau !== avant) this.vie.infos.toast("La gendarmerie mobile arrive en renfort !");
    else if (this.niveau !== avant) this.vie.infos.toast(`${motif[0].toUpperCase() + motif.slice(1)} : ${S.corps} est prévenue (${S.unite})`);
  }
  // violence accumulée : 5 points amènent la gendarmerie mobile, 10 des renforts en nombre, 16 l'armée
  violer(poids, motif, mini = 3) {
    this.violence += poids; this.cache = 0;
    const n = this.violence >= 16 ? 6 : this.violence >= 10 ? 5 : this.violence >= 5 ? 4 : mini;
    if (n > this.niveau) this.crime(motif, n);
  }
  // prochain véhicule à envoyer
  renforcer(S) {
    if (this.niveau >= 6) {
      const n = (t) => this.patrouilles.filter((p) => p.v.type === t).length;
      return !n("helicombat") ? "helicombat" : !n("char") ? "char" : "blinde";
    }
    return this.niveau >= 4 && Math.random() < 0.7 ? "fourgon" : S.type;
  }
  // hélicoptère de combat : tourne autour du joueur, mitraille et tire des missiles qu'on peut esquiver
  piloter(p, dt) {
    const v = p.v, J = this.J, A = this.vie.armes; p.t = (p.t || 0) + dt;
    if (p.part) { v.z += 9 * dt; v.x += Math.sin(v.cap) * 40 * dt; v.y += Math.cos(v.cap) * 40 * dt; v.appliquer(); return p.t < p.part; }
    const a = p.t * 0.22, haut = J.mode === "avion" ? 60 : 32, s = this.vie.monde.marche(v.x, v.y), bx = J.x + Math.sin(a) * 62, by = J.y + Math.cos(a) * 62, bz = Math.max(J.z + haut, (Number.isNaN(s) ? J.z : s) + 28);
    const dx = bx - v.x, dy = by - v.y, L = Math.hypot(dx, dy) || 1, vit = Math.min(55, L * 0.9);
    p.vx = (p.vx || 0) + ((dx / L) * vit - (p.vx || 0)) * Math.min(1, dt * 1.2); p.vy = (p.vy || 0) + ((dy / L) * vit - (p.vy || 0)) * Math.min(1, dt * 1.2);
    v.x += p.vx * dt; v.y += p.vy * dt; v.z += Math.max(-9, Math.min(9, bz - v.z)) * dt; v.auSol = false;
    const cap = Math.atan2(J.x - v.x, J.y - v.y), e = Math.atan2(Math.sin(cap - v.cap), Math.cos(cap - v.cap)); v.cap += e * Math.min(1, dt * 2);
    v.assiette = -0.12; v.roulis = Math.max(-0.3, Math.min(0.3, (p.vx * Math.cos(v.cap) - p.vy * Math.sin(v.cap)) * 0.015)); v.appliquer();
    const d = Math.hypot(J.x - v.x, J.y - v.y);
    if ((p.guet = (p.guet || 0) - dt) < 0) { p.guet = 0.5; p.voit = d < 260 && J.mode !== "vol" && A.voit(v); }
    if (!p.voit) return true;
    v.militaire = true; if (p.t % 5 < 2.2) A.tirAgent(v, dt, 0.4);
    if ((p.missile = (p.missile ?? 7) - dt) < 0 && d > 25) { p.missile = 11; this.missile([v.x, v.y, v.z + 0.6], J.mode === "avion" ? 300 : J.mode === "helico" ? 90 : 55, v); }
    return true;
  }
  missile(p, vit, source, virage = 0.7) {
    const J = this.J, w = [J.x - p[0], J.y - p[1], J.z + 0.8 - p[2]], L = Math.hypot(...w);
    this.vie.armes.lancer(p, w.map((q) => q / L), { vit, virage, cible: J, R: 6, F: 0.7, moi: false, source });
    if (J.mode !== "pied") this.vie.infos.toast("Missile ! Virez !");
  }
  // char : il s'arrête à vue et tire un obus toutes les cinq secondes
  canonner(p, dt, d) {
    const v = p.v, J = this.J, A = this.vie.armes, c = Math.atan2(J.x - v.x, J.y - v.y), but = v.cap - c, r = v.tourelle.rotation;
    r.y += Math.atan2(Math.sin(but - r.y), Math.cos(but - r.y)) * Math.min(1, dt * 1.8);
    if ((p.guet = (p.guet || 0) - dt) < 0) { p.guet = 0.5; p.voit = d < 160 && J.mode !== "vol" && A.voit(v); }
    p.obus = (p.obus ?? 2.5) - dt;
    if (p.voit && p.obus < 0 && d > 10) {
      p.obus = 5; const e = 2.2 + d * 0.02, o = [v.x + Math.sin(c) * 5.4, v.y + Math.cos(c) * 5.4, v.z + 1.8], w = [J.x + (Math.random() - 0.5) * e * 2 - o[0], J.y + (Math.random() - 0.5) * e * 2 - o[1], J.z + 0.3 - o[2]], L = Math.hypot(...w);
      A.lancer(o, w.map((q) => q / L), { vit: 85, R: 6, F: 0.8, moi: false, source: v }); A.bruit([380, 0.8, 1], d);
    }
    return p.voit && d < 75;
  }
  majPoursuite(dt) {
    const vie = this.vie, J = this.J, S = this.service();
    this.patrouilles = this.patrouilles.filter((p) => { if (p.fini || p.v.epave) return false; if (p.v.perdu || !vie.vehicules.includes(p.v) || p.v.actif) { for (const g of p.agents) g.parti = true; return false; } return true; });
    if (!this.niveau) { if (this.patrouilles.length) this.lever(); return; }
    // renforts : autant de patrouilles que le niveau de recherche
    if ((this.renfort -= dt) < 0) {
      this.renfort = [9, 9, 9, 8, 6, 4, 4][this.niveau];
      if (this.patrouilles.length < Math.min([0, 1, 2, 3, 5, 7, 8][this.niveau], [5, 7, 8][Q.rang])) {
        const type = this.renforcer(S), air = type === "helicombat";
        let v;
        if (air) { const a = Math.random() * 6.283; v = vie.ajouterVehicule(type, J.x + Math.sin(a) * 380, J.y + Math.cos(a) * 380, a + Math.PI); v.z = Math.max(v.z, J.z) + 70; v.occupe = v.mission = true; }
        else v = this.envoyer(type, J.x, J.y, 200, 480);
        if (air) { const p = { v, agents: [], air: true }; v.commande = (dt) => this.piloter(p, dt); this.patrouilles.push(p); }
        else if (v) { v.cible = J; const p = { v, agents: [], plan: 3, bute: 0 }; v.commande = (dt) => this.conduire(p, dt); this.patrouilles.push(p); }
      }
    }
    // chasseur trop rapide pour eux : missiles sol-air
    if (this.niveau >= 6 && J.mode === "avion" && (this.solair = (this.solair ?? 6) - dt) < 0) { this.solair = 12; const a = J.cap + 1.2 * (Math.random() < 0.5 ? -1 : 1), x = J.x + Math.sin(a) * 700, y = J.y + Math.cos(a) * 700, s = vie.monde.marche(x, y); if (!Number.isNaN(s)) this.missile([x, y, s + 3], 310, null, 0.55); }
    let vu = false;
    for (const p of this.patrouilles) {
      const d = Math.hypot(p.v.x - J.x, p.v.y - J.y);
      if (d < SEME && Math.abs(J.z - p.v.z) < (this.niveau >= 6 ? 500 : 60)) vu = true;
      p.agents = p.agents.filter((g) => vie.gens.includes(g));
      for (const g of p.agents) if (!g.sol && Math.hypot(g.x - J.x, g.y - J.y) < (J.mode === "pied" ? 1.4 : 3.2) && Math.abs(J.vitesse || 0) < 2 && J.mode !== "vol") this.pris += dt * 2;
    }
    this.pris = Math.max(0, this.pris - dt);
    if (this.pris > 1) return this.arreter(S);
    this.cache = vu ? 0 : this.cache + dt;
    if (this.cache > OUBLI_S + (this.niveau > 3 ? 25 : 0)) { vie.infos.toast(`Vous avez semé ${S.corps}. Recherches abandonnées.`); this.lever(); }
  }
  // conduite d'une patrouille : par les routes, puis droit sur le joueur ; à l'arrêt, les agents descendent
  conduire(p, dt) {
    const v = p.v, J = this.J, d = Math.hypot(v.x - J.x, v.y - J.y), lent = Math.abs(J.vitesse || 0) < 3 || J.mode === "pied", arme = this.vie.armes.menace && J.mode !== "vol";
    if (p.agents.length) {
      const tombe = p.agents.some((g) => g.sol); p.agents = p.agents.filter((g) => !g.sol);
      if (v.type === "blinde" && arme) { v.militaire = true; if ((p.guet = (p.guet || 0) - dt) < 0) { p.guet = 0.5; p.voit = d < 120 && this.vie.armes.voit(v); } if (p.voit) this.vie.armes.tirAgent(v, dt, 2.5); }
      if (!p.agents.length && tombe) {          // équipage hors de combat : la voiture reste sur place
        p.fini = true; Object.assign(v, { commande: null, occupe: false, urgence: false, mission: false, cible: null, u: 0 });
        return true;
      }
      v.u = 0; v.poser(dt);
      if (d > 45 || (!lent && d > (arme ? 30 : 12))) { for (const g of p.agents) g.parti = true; p.agents = []; }      // on remonte et on repart
      return true;
    }
    if (v.type === "char" && this.canonner(p, dt, d)) { v.majSurface(dt, false, Math.abs(v.u) > 0.5, 0, Math.abs(v.u) > 0.5); return true; }
    const vol = J.mode === "avion" || J.mode === "helico";
    if (arme && lent && d < 30 && Math.abs(v.u) >= 6) { v.majSurface(dt, false, true, 0, true); return true; }
    if (v.type !== "char" && ((d < (arme ? 27 : 13) && lent) || (vol && arme && d < 90 && J.z - v.z < 160)) && Math.abs(v.u) < 6) {
      const S = this.service(), police = v.type === "police", tenue = { haut: police ? 0x1a2036 : 0x5f86b5, bas: 0x1a2036, coiffe: "casquette", couvre: 0x14182a }, soldat = v.type === "blinde";
      if (soldat) Object.assign(tenue, { haut: 0x5b6142, bas: 0x4a5036, couvre: 0x4a5036 });
      p.agents = (soldat || v.type === "fourgon" ? [[-1, 0], [1, 0], [-1, 1.6], [1, 1.6]] : [[-1, 0], [1, 0]]).map(([c, r]) => this.equipier(v, c, tenue, soldat ? ["soldat", "soldate"] : S.agent, r)).filter(Boolean);
      for (const g of p.agents) g.militaire = soldat;
      for (const g of p.agents) g.ordre = (g, dt) => this.agir(g, dt);
      if (p.agents[0]) this.vie.dire(p.agents[0], soldat ? "Armée française ! À terre, tout de suite !" : arme ? `${police ? "Police" : "Gendarmerie"} nationale ! Lâchez votre arme !` : hasard([`${police ? "Police" : "Gendarmerie"} nationale ! Ne bougez plus !`, "Coupez le contact et descendez !", "Vos papiers, s'il vous plaît. Doucement."]));
      return true;
    }
    if ((p.plan += dt) > 2.5) { p.plan = 0; const c = d > 45 && new Reseau(this.vie.dalles, J.x, J.y).depuis(v.x, v.y); v.route = c ? new Trajet(c) : null; }
    if (d > 45 && v.route && !v.route.fini) { v.vCroisiere = 24; return v.suivreRoute(dt, this.vie.gene(v)); }
    // à vue : on vise le joueur ; bloqué, on recule en braquant
    const e = Math.atan2(Math.sin(Math.atan2(J.x - v.x, J.y - v.y) - v.cap), Math.cos(Math.atan2(J.x - v.x, J.y - v.y) - v.cap));
    p.bute = Math.abs(v.u) < 0.6 ? p.bute + dt : Math.max(0, p.bute - dt);
    if (p.bute > 1.2) p.recule = 1.3;
    if (p.recule > 0) { p.recule -= dt; p.bute = 0; v.majSurface(dt, false, true, -Math.sign(e), false); return true; }
    const vmax = d < 18 ? Math.max(4, Math.abs(J.vitesse || 0) + 2) : 26 / (1 + Math.abs(e) * 2);
    v.majSurface(dt, v.u < vmax, v.u > vmax + 3, Math.max(-1, Math.min(1, e * 2.5)), false);
    return !Number.isNaN(this.vie.monde.marche(v.x, v.y));
  }
  // un agent à pied : face à un individu armé, il garde ses distances et ouvre le feu ; arme rangée, il vient interpeller
  agir(g, dt) {
    const J = this.J, A = this.vie.armes, d = Math.hypot(J.x - g.x, J.y - g.y);
    if (!A.menace || J.mode === "vol") {
      g.vise = false; g.recharge = undefined;
      if (this.vie.aller(g, J.x, J.y, 5.6, dt, 1)) this.vie.tourner(g, Math.atan2(J.x - g.x, J.y - g.y), dt);
      return;
    }
    if (g.recharge === undefined) g.recharge = performance.now() - A.dernierTir < 6000 ? 0.8 : 2.8;      // sommation, plus courte s'il a déjà tiré
    g.vise = true;
    if ((g.guet = (g.guet || 0) - dt) < 0) { g.guet = 0.4 + Math.random() * 0.2; g.voit = Math.hypot(d, J.z - g.z) < 170 && A.voit(g); }
    if (!g.voit || d > (g.militaire ? 34 : 24)) { this.vie.aller(g, J.x, J.y, 4.6, dt, 2); if (!g.voit) return; }
    else this.vie.tourner(g, Math.atan2(J.x - g.x, J.y - g.y), dt);
    A.tirAgent(g, dt);
  }
  lever() {
    this.niveau = 0; this.pris = 0; this.cache = 0; this.renfort = 5; this.violence = 0;
    for (const p of this.patrouilles) { for (const g of p.agents) g.parti = true; if (p.air) p.part = (p.t || 0) + 14; else this.rentrer(p.v); }
    this.patrouilles = [];
  }
  arreter(S) {
    const J = this.J, lieu = this.proche(S.police ? "polices" : "gendarmeries", J.x, J.y), motif = this.motif;
    const V = J.vehicule; this.vie.armes.i = 0; this.vie.armes.dernierTir = -1e9;
    if (J.mode !== "pied") J.changerMode("pied");
    if (V) V.perdu = true;
    this.lever();
    this.vie.infos.toast(`Interpellé par ${S.corps} : ${motif}. ${lieu ? `Vous ressortez libre devant : ${lieu[0]}` : "Vous repartez à pied."}`);
    if (lieu && Math.hypot(lieu[1] - J.x, lieu[2] - J.y) < 40000) J.allerA(lieu[1], lieu[2]);
  }

  // ---------------------------------------------------------------- chocs entre véhicules, avec les piétons et contre le décor
  corps() {     // véhicule terrestre du joueur : position, cap, demi-mesures, masse
    const J = this.J;
    if (J.mode === "voiture" && J.voiture && !J.voiture.bateau) { const V = J.voiture; return { x: V.x, y: V.y, z: V.z, cap: V.cap, l: V.moto ? 0.4 : 0.9, L: V.moto ? 1.05 : 1.95, masse: V.moto ? 185 : 960, u: V.u, V }; }
    const E = J.engin();
    if (J.mode === "vehicule" && E && E.milieu !== "eau") return { x: E.x, y: E.y, z: E.z, cap: E.cap, l: E.f.l, L: E.f.L, masse: E.f.masse || 400, u: E.u, V: E };
    return null;
  }
  heurter() {
    const vie = this.vie, moi = this.corps(), t = performance.now();
    const roulants = vie.vehicules.filter((v) => v !== this.J.vehicule && v.milieu === "terre" && Math.abs(v.u) > 2.5).map((v) => ({ x: v.x, y: v.y, z: v.z, cap: v.cap, l: v.f.l, L: v.f.L, masse: v.f.masse, u: v.u, V: v }));
    if (moi && Math.abs(moi.u) > 2) roulants.push(moi);
    for (const c of roulants) {
      const s = Math.sin(c.cap), k = Math.cos(c.cap);
      for (const g of vie.gens) {
        if (g.sol && g.sol.t < 1.5) continue;
        const dx = g.x - c.x, dy = g.y - c.y;
        if (Math.abs(dx * s + dy * k) > c.L + 0.2 || Math.abs(dx * k - dy * s) > c.l + 0.2 || Math.abs(g.z + g.saut - c.z) > 1.6) continue;
        this.renverser(g, s * c.u, k * c.u, c === moi, c.masse);
        if (c === moi && c.masse < 300) c.V.u *= 0.4;
      }
      if (c === moi && vie.etal && Math.hypot(vie.etal.objet.position.x - c.x, -vie.etal.objet.position.z - c.y) < c.L + 0.9 && Math.abs(c.u) > 2.5) vie.renverserEtal(c.cap, Math.abs(c.u));
    }
    // à pied, renversé par un véhicule
    if (J_pied(this.J) && t > (this.heurte || 0)) for (const c of roulants) if (Math.abs(c.u) > 3 && Math.abs(c.z - this.J.z) < 1.5 && c.V.repousser(this.J.x, this.J.y, 0.4)) { this.heurte = t + 1200; vie.armes.blesser(Math.abs(c.u) * 4, true); break; }
    if (!moi) return;
    const ms = Math.sin(moi.cap), mc = Math.cos(moi.cap);
    for (const v of vie.vehicules) {
      if (v === this.J.vehicule || v.milieu === "eau" || Math.abs(v.z - moi.z) > 1.6 || Math.hypot(v.x - moi.x, v.y - moi.y) > moi.L + v.f.L + 1.5) continue;
      let q = null, px = 0, py = 0;
      for (const [a, b] of [[moi.L, 0], [moi.L, moi.l], [moi.L, -moi.l], [-moi.L, 0], [-moi.L, moi.l], [-moi.L, -moi.l], [0, moi.l], [0, -moi.l]]) {
        px = moi.x + ms * a + mc * b; py = moi.y + mc * a - ms * b;
        if ((q = v.repousser(px, py, 0))) break;
      }
      if (!q) continue;
      const rx = ms * moi.u - Math.sin(v.cap) * v.u, ry = mc * moi.u - Math.cos(v.cap) * v.u, rel = Math.hypot(rx, ry), M = v.f.masse || 400, part = moi.masse / (moi.masse + M);
      // on se dégage de l'autre, chacun selon sa masse
      const ex = q[0] - px, ey = q[1] - py;
      if (moi.V.placer) { moi.V.x += ex * (1 - part) * 1.05; moi.V.y += ey * (1 - part) * 1.05; }
      v.x -= ex * part; v.y -= ey * part;
      if (rel < 1.2 || (this.chocs.get(v) || 0) > t - 700) continue;
      this.chocs.set(v, t);
      const fautif = Math.abs(moi.u) > 2.5;         // à l'arrêt, on n'est pas responsable
      if (rel > 4) { this.vie.armes.abimer(v, (rel - 3) * 3.2 * (1.3 - part), fautif && v.f.service); if (v.epave) continue; }
      moi.V.u *= Math.max(-0.2, part * 1.1 - 0.35); if (moi.V.choc !== undefined || moi.V === this.J.voiture) moi.V.choc = Math.min(1, rel / 14);
      if (rel > 2.5 && !v.glisse) v.glisse = { x: rx * part * 0.9, y: ry * part * 0.9, w: (Math.random() - 0.5) * rel * 0.18 };
      if (v.f.service && rel > 2.5 && fautif) this.crime("collision avec un véhicule de service", 2);
      if (rel > 6 && v.milieu === "terre" && v.occupe && !v.f.service) {
        // accident : le conducteur descend, sonné si le choc est fort
        v.occupe = false; v.route = null;
        const [x, y] = v.sortie(), g = vie.creerPnj(x, y, "promeneur", { pause: 40, garde: true, cap: v.cap });
        const a = this.accident(v.x, v.y);
        if (g) { if (rel > 13) { g.sol = { vx: 0, vy: 0, vz: 0, h: 0, t: 0 }; g.couche = 0.05; g.compte = true; g.grave = rel > 20; a.victimes.push(g); } else vie.dire(g, hasard(["Ma voiture ! Elle sortait du garage !", "Vous avez eu le permis dans une pochette-surprise ?", "On fait un constat ? Vous avez un stylo ?"])); }
        a.fuite = fautif;
        vie.infos.toast("Accident ! Restez sur place, les secours arrivent.");
      }
    }
  }
  // choc violent du joueur seul (mur, gros arbre, atterrissage manqué)
  sortieDeRoute() {
    const J = this.J, E = J.engin(), moi = this.corps(), u = moi ? Math.abs(moi.u) : 0, crash = !!(E && E.crash);
    // le conducteur et la voiture encaissent selon la vitesse perdue d'un coup
    const perdu = this.passe && moi && this.passe.V === moi.V ? this.passe.u - u : 0;
    if (perdu > 4) { const nu = moi.masse < 300 ? 2.2 : 1; this.vie.armes.blesser((perdu - 3.5) * 2.8 * nu, true); this.vie.armes.abimerEngin((perdu - 3) * 5); }
    if (this.passe && moi && this.passe.V === moi.V && this.passe.u - u > 10 && !this.chocs.size) { this.accident(J.x, J.y); this.vie.infos.toast("Choc violent ! Un témoin appelle les secours."); }
    if (crash && !this.crash) { this.accident(J.x, J.y); this.vie.armes.blesser(65, true); }
    this.crash = crash; this.passe = moi ? { u, V: moi.V } : null;
    for (const [v, t] of this.chocs) if (t < performance.now() - 1500) this.chocs.delete(v);
  }

  // ---------------------------------------------------------------- à chaque image
  maj(dt) {
    this.heurter(); this.sortieDeRoute();
    this.liste = this.liste.filter((a) => this.majAccident(a, dt));
    this.majPoursuite(dt);
    this.sirene();
    const t = this.niveau ? `${"★".repeat(this.niveau)} Recherché par ${this.service().corps}${this.cache > 3 ? ` · hors de vue ${Math.round(OUBLI_S - this.cache)} s` : ""}` : "";
    if (t !== this.texte) { this.texte = t; this.ui.textContent = t; }
  }
  // sirène deux tons du véhicule en urgence le plus proche (police 435/580 Hz, gendarmerie 435/732, pompiers 435/488)
  sirene() {
    let v = null, dm = 400;
    for (const q of this.vie.vehicules) if (q.urgence && q.f.sirene && !(q.commande && q.u === 0)) { const d = Math.hypot(q.x - this.J.x, q.y - this.J.y); if (d < dm) { dm = d; v = q; } }
    if (!v && !this.son) return;
    if (!this.son) {
      try {
        const A = new (window.AudioContext || window.webkitAudioContext)(), o = A.createOscillator(), f = A.createBiquadFilter(), g = A.createGain();
        o.type = "square"; f.type = "lowpass"; f.frequency.value = 1500; g.gain.value = 0; o.connect(f).connect(g).connect(A.destination); o.start(); this.son = { A, o, g };
      } catch { this.son = { muet: true }; }
    }
    if (this.son.muet) return;
    const S = this.son, T = S.A.currentTime;
    if (v) S.o.frequency.setValueAtTime(v.f.sirene[Math.floor(T / 0.55) % 2], T);
    S.g.gain.setTargetAtTime(v ? 0.05 * (1 - dm / 400) ** 2 : 0, T, 0.1);
  }
  vider() { this.liste = []; this.patrouilles = []; this.niveau = 0; this.cache = this.pris = 0; this.sirene(); }
}
