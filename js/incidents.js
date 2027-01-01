// Accidents, secours et forces de l'ordre.
//   accident (piéton renversé, collision, sortie de route violente) -> pompiers de la vraie caserne la plus proche
//   infraction (délit de fuite, vol, dégradations) -> police ou gendarmerie selon la commune (ordre.json : compétence
//   territoriale officielle, outils/secteurs.py). Niveau de recherche 1 à 6 : la violence accumulée fait venir
//   des renforts, puis la gendarmerie mobile (4 et 5), puis l'armée (6 : blindés, char, hélicoptère) ; on s'en défait en semant tout le monde.
// Les secours et les patrouilles viennent par les routes (Reseau) et ne connaissent que les dalles chargées.
import { corpsDe, contacts } from "./chocs.js";
import { Trajet, Reseau, Parcours, Vehicule, ROULABLE } from "./vehicules.js";
import { Q } from "./rendu.js";
import { Armee } from "./armee.js";

const hasard = (l) => l[Math.floor(Math.random() * l.length)];
const SEME = 280, OUBLI_S = 35, FUITE = 70;      // m pour semer, s avant l'abandon des recherches, m d'éloignement = délit de fuite
const REVEIL = ["Aïe aïe aïe… Je crois que ça va.", "J'ai vu passer mes dernières vacances.", "Mon genou ! Et mon pain !"];

// la BD TOPO range aussi foyers et maisons de retraite parmi les établissements hospitaliers
const SOINS = /h[oô]pital|hospitalier|clinique|\bchu?\b/i, PAS_SOINS = /ehpad|u\.s\.l\.d|ancien|psychiatri|foyer|tour de|sevrage|candélie|vauclaire/i;

const J_pied = (J) => J.mode === "pied";

const POLICE = new Set(["police", "crs", "fourgonpolice", "municipale"]);
export class Incidents {
  constructor(vie) {
    this.vie = vie; this.liste = []; this.patrouilles = []; this.niveau = 0; this.casses = []; this.chocs = new Map(); this.passe = null; this.cache = 0; this.pris = 0; this.violence = 0;
    this.ui = document.getElementById("recherche"); this.armee = new Armee(this);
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
    this.vie.foule.habitants.prevoir(type === "vsav" ? "pompier" : POLICE.has(type) ? "police" : type === "blinde" ? "soldat" : "gendarme");
    const v0 = this.vie, R = new Reseau(v0.dalles, x, y); let T, px, py, cap;
    for (let k = 0; ; k++) {
      const P = R.depart(this.J.x, this.J.y, d0, d1); if (!P) return null;
      T = new Trajet(P); [px, py, cap] = T.point(1.2);
      if (!v0.vehicules.some((o) => Math.hypot(o.x - px, o.y - py) < o.f.L + 6)) break;
      if (k > 5) return null;
    }
    const v = new Vehicule(v0.scene, v0.monde, type);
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
    if (a.fuite && d > FUITE) { a.fuite = false; this.crime("délit de fuite", 1); }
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
    if (this.vie.codes && this.vie.codes.a("calme")) return;
    const S = this.service(), avant = this.niveau;
    this.niveau = Math.max(this.niveau, niveau, this.niveau && this.niveau < 3 ? this.niveau + 1 : 0); this.cache = 0; this.motif = motif; this.renfort = Math.min(this.renfort ?? 5, 5);
    if (this.niveau === 6) { if (avant < 6) this.armee.connu = { x: this.J.x, y: this.J.y, z: this.J.z, t: 0 }; }          // annoncée par la première vague
    else if (this.niveau > 3 && this.niveau !== avant) this.vie.infos.toast("La gendarmerie mobile arrive en renfort !");
    else if (this.niveau !== avant) this.vie.infos.toast(`${motif[0].toUpperCase() + motif.slice(1)} : ${S.corps} est prévenue (${S.unite})`);
  }
  // violence accumulée : 5 points amènent la gendarmerie mobile, 10 des renforts en nombre, 16 l'armée
  violer(poids, motif, mini = 3) {
    this.violence += poids; this.cache = 0;
    const n = this.violence >= 16 ? 6 : this.violence >= 10 ? 5 : this.violence >= 5 ? 4 : mini;
    if (n > this.niveau) this.crime(motif, n);
  }
  // prochain véhicule de police ou de gendarmerie ; l'armée a sa propre organisation (armee.js)
  renforcer(S) { return this.niveau >= 4 && Math.random() < 0.7 ? (S.police ? (Math.random() < 0.6 ? "crs" : "fourgonpolice") : "fourgon") : S.type; }
  missile(p, vit, source, virage = 0.7) {
    const J = this.J, w = [J.x - p[0], J.y - p[1], J.z + 0.8 - p[2]], L = Math.hypot(...w);
    this.vie.armes.lancer(p, w.map((q) => q / L), { vit, virage, cible: J, R: 6, F: 0.7, moi: false, source });
  }
  majPoursuite(dt) {
    const vie = this.vie, J = this.J, S = this.service();
    this.patrouilles = this.patrouilles.filter((p) => { if (p.fini || p.v.epave) return false; if (p.v.perdu || !vie.vehicules.includes(p.v) || p.v.actif) { for (const g of p.agents) g.parti = true; return false; } return true; });
    if (!this.niveau) { if (this.patrouilles.length) this.lever(); return; }
    // renforts : autant de patrouilles que le niveau de recherche
    if (this.niveau >= 6) this.armee.maj(dt);
    else if ((this.renfort -= dt) < 0) {
      this.renfort = [9, 9, 9, 8, 6, 4, 4][this.niveau];
      if (this.patrouilles.length < Math.min([0, 1, 2, 3, 5, 7, 8][this.niveau], [5, 7, 8][Q.rang])) {
        const v = this.envoyer(this.renforcer(S), J.x, J.y, 200, 480);
        if (v) { v.cible = J; const p = { v, agents: [], plan: 3, bute: 0 }; v.commande = (dt) => this.conduire(p, dt); this.patrouilles.push(p); }
      }
    }
    let vu = this.niveau >= 6 && this.armee.vu;
    for (const p of this.patrouilles) {
      const d = Math.hypot(p.v.x - J.x, p.v.y - J.y);
      if (!p.armee && d < SEME && Math.abs(J.z - p.v.z) < 60) vu = true;
      p.agents = p.agents.filter((g) => vie.gens.includes(g));
      for (const g of p.agents) if (!g.sol && Math.hypot(g.x - J.x, g.y - J.y) < (J.mode === "pied" ? 1.4 : 3.2) && Math.abs(J.vitesse || 0) < 2 && J.mode !== "vol") this.pris += dt * 2;
    }
    this.pris = Math.max(0, this.pris - dt);
    if (this.pris > 1) return this.arreter(S);
    this.cache = vu ? 0 : this.cache + dt;
    if (this.cache > (this.niveau >= 6 ? 45 : OUBLI_S + (this.niveau > 3 ? 25 : 0))) { vie.infos.toast(`Vous avez semé ${this.niveau >= 6 ? "l'armée" : S.corps}. Recherches abandonnées.`); this.lever(); }
  }
  // conduite d'une patrouille : par les routes, puis droit sur le joueur ; à l'arrêt, les agents descendent
  conduire(p, dt) {
    const v = p.v, J = this.J, d = Math.hypot(v.x - J.x, v.y - J.y), lent = Math.abs(J.vitesse || 0) < 3 || J.mode === "pied", arme = this.vie.armes.menace && J.mode !== "vol";
    if (p.agents.length) {
      const tombe = p.agents.some((g) => g.sol); p.agents = p.agents.filter((g) => !g.sol);
      if (!p.agents.length && tombe) {          // équipage hors de combat : la voiture reste sur place
        p.fini = true; Object.assign(v, { commande: null, occupe: false, urgence: false, mission: false, cible: null, u: 0 });
        return true;
      }
      v.u = 0; v.poser(dt);
      if (d > 45 || (!lent && d > (arme ? 30 : 12))) { for (const g of p.agents) g.parti = true; p.agents = []; }      // on remonte et on repart
      return true;
    }
    const vol = J.mode === "avion" || J.mode === "helico";
    if (arme && lent && d < 30 && Math.abs(v.u) >= 6) { v.majSurface(dt, false, true, 0, true); return true; }
    if (((d < (arme ? 27 : 13) && lent) || (d < 38 && lent && this.collegue(v, 2.5)) || (vol && arme && d < 90 && J.z - v.z < 160)) && Math.abs(v.u) < 6) {
      const S = this.service(), police = POLICE.has(v.type), tenue = { haut: police ? 0x1a2036 : 0x5f86b5, bas: 0x1a2036, coiffe: "casquette", couvre: 0x14182a }, soldat = v.type === "blinde";
      if (soldat) Object.assign(tenue, { haut: 0x5b6142, bas: 0x4a5036, couvre: 0x4a5036 });
      p.agents = (soldat || ["fourgon", "crs", "fourgonpolice"].includes(v.type) ? [[-1, 0], [1, 0], [-1, 1.6], [1, 1.6]] : [[-1, 0], [1, 0]]).map(([c, r]) => this.equipier(v, c, tenue, soldat ? ["soldat", "soldate"] : S.agent, r)).filter(Boolean);
      for (const g of p.agents) g.militaire = soldat;
      for (const g of p.agents) g.ordre = (g, dt) => this.agir(g, dt);
      if (p.agents[0]) this.vie.dire(p.agents[0], soldat ? "Armée française ! À terre, tout de suite !" : arme ? `${police ? "Police" : "Gendarmerie"} nationale ! Lâchez votre arme !` : hasard([`${police ? "Police" : "Gendarmerie"} nationale ! Ne bougez plus !`, "Coupez le contact et descendez !", "Vos papiers, s'il vous plaît. Doucement."]));
      return true;
    }
    return this.rouler(p, dt, J);
  }
  // un seul calcul du réseau routier pour tous les poursuivants, refait quand la cible a bougé ou que d'autres dalles sont arrivées
  reseauVers(x, y) {
    const n = this.vie.dalles.d.size, R = this.reseaux = (this.reseaux || []).filter((r) => r.n === n); let r = R.find((r) => Math.hypot(r.x - x, r.y - y) < 20);
    if (!r) { r = { x, y, n, R: new Reseau(this.vie.dalles, x, y) }; R.push(r); if (R.length > 6) R.shift(); }
    return r.R;
  }
  // un collègue juste devant ? (chaque voiture garde sa place au lieu d'entrer dans la précédente)
  collegue(v, marge) {
    const sx = Math.sin(v.cap), sy = Math.cos(v.cap);
    return this.vie.vehicules.some((o) => { if (o === v || !o.f.service || o.milieu !== "terre") return false; const dx = o.x - v.x, dy = o.y - v.y, a = dx * sx + dy * sy, L = v.f.L + Math.max(o.f.L * Math.abs(Math.cos(o.cap - v.cap)), o.f.l); return a > 0 && a < L + marge && Math.abs(dx * sy - dy * sx) < v.f.l + o.f.l + 0.5; });
  }
  // par les routes, puis droit sur la cible (le joueur, ou l'endroit où on le cherche)
  rouler(p, dt, J) {
    const v = p.v, d = Math.hypot(v.x - J.x, v.y - J.y);
    if ((p.plan += dt) > 2.5) { p.plan = 0; const c = d > 45 && this.reseauVers(J.x, J.y).depuis(v.x, v.y); v.route = c ? new Trajet(c) : null; }
    if (d > 45 && v.route && !v.route.fini) { v.vCroisiere = Math.min(24, v.f.v); return v.suivreRoute(dt, this.vie.gene(v)); }
    // à vue : on vise le joueur ; bloqué, on recule en braquant
    // chaque patrouille vise son propre point autour de la cible : elles l'encadrent
    const k = Math.max(0, this.patrouilles.indexOf(p)), az = Math.atan2(v.x - J.x, v.y - J.y) + [0, 0.7, -0.7, 1.4, -1.4, 2.1, -2.1, 2.8][k % 8] * Math.min(1, 14 / Math.max(d, 1)), rc = d < 40 ? 6.5 : 0;
    const qx = J.x + Math.sin(az) * rc, qy = J.y + Math.cos(az) * rc, b = Math.atan2(qx - v.x, qy - v.y) - v.cap, e = Math.atan2(Math.sin(b), Math.cos(b));
    if (v.u > 0.5 && this.collegue(v, 1.5 + v.u * 0.7)) { p.bute = 0; v.majSurface(dt, false, v.u > 2, Math.max(-1, Math.min(1, e * 2.5 + (k % 2 ? 0.5 : -0.5))), false); return true; }
    p.bute = Math.abs(v.u) < 0.6 ? p.bute + dt : Math.max(0, p.bute - dt);
    if (p.bute > 1.2) p.recule = 1.3;
    if (p.recule > 0) { p.recule -= dt; p.bute = 0; v.majSurface(dt, false, true, -Math.sign(e), false); return true; }
    const vmax = d < 18 ? Math.max(3, Math.abs(J.vitesse || 0) + (d - 9) * 0.5) : 26 / (1 + Math.abs(e) * 2);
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
    this.patrouilles = []; this.armee.lever();
  }
  arreter(S) {
    const J = this.J, lieu = this.proche(S.police ? "polices" : "gendarmeries", J.x, J.y), motif = this.motif;
    const V = J.vehicule; this.vie.armes.i = 0; this.vie.armes.dernierTir = -1e9;
    if (J.mode !== "pied") J.changerMode("pied");
    if (V) V.perdu = true;
    const pres = this.patrouilles.filter((p) => p.v && Math.hypot(p.v.x - J.x, p.v.y - J.y) < 45).map((p) => p.v);
    this.lever(); this.vie.riposte.toutCesser();
    for (const v of pres) v.perdu = true;                   // la scène a sa propre voiture, bien placée
    const but = lieu && Math.hypot(lieu[1] - J.x, lieu[2] - J.y) < 40000 ? lieu : null, partir = () => { if (!but) return null; J.allerA(but[1], but[2]); return [but[1], but[2]]; };
    if (this.vie.cinema) this.vie.cinema.arrestation({ ...S, motif: motif ? motif[0].toUpperCase() + motif.slice(1) : "", lieu: but && but[0] }, partir); else partir();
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
        if (g.moi || (g.sol && g.sol.t < 1.5)) continue;
        const dx = g.x - c.x, dy = g.y - c.y;
        if (Math.abs(dx * s + dy * k) > c.L + 0.2 || Math.abs(dx * k - dy * s) > c.l + 0.2 || Math.abs(g.z + g.saut - c.z) > 1.6) continue;
        this.renverser(g, s * c.u, k * c.u, c === moi, c.masse);
        if (c === moi && c.masse < 300) c.V.u *= 0.4;
      }
      if (c === moi && vie.etal && Math.hypot(vie.etal.objet.position.x - c.x, -vie.etal.objet.position.z - c.y) < c.L + 0.9 && Math.abs(c.u) > 2.5) vie.renverserEtal(c.cap, Math.abs(c.u));
    }
    // à pied, renversé par un véhicule
    if (J_pied(this.J) && t > (this.heurte || 0)) for (const c of roulants) if (Math.abs(c.u) > 3 && Math.abs(c.z - this.J.z) < 1.5 && c.V.repousser(this.J.x, this.J.y, 0.4)) { this.heurte = t + 1200; vie.armes.blesser(Math.abs(c.u) * 4, true); break; }
    this.contacts(moi, t);
  }
  // tous les véhicules se heurtent pour de bon (chocs.js) ; ici, seulement les conséquences pour le jeu
  contacts(moi, t) {
    const vie = this.vie, J = this.J, C = [], mien = moi && moi.V;
    if (moi) C.push(corpsDe(moi.V, true));
    for (const v of vie.vehicules) if (v !== mien && !v.aplati && !v.actif && (v.milieu === "terre" || (v.milieu === "air" && v.u < 1)) && Math.abs(v.x - J.x) < 260 && Math.abs(v.y - J.y) < 260) C.push(corpsDe(v));
    const P = J.voiture; if (P && P !== mien && !P.bateau && P.objet && (P.objet.visible || (P.objetMoto && P.objetMoto.visible))) { const c = corpsDe(P); c.im = c.ii = 0; c.vx = c.vy = c.w = 0; C.push(c); }        // la vôtre, garée
    contacts(C, (a, b, rel, q) => {
      if (a.joueur || b.joueur) this.accrochage(a.joueur ? a : b, a.joueur ? b : a, rel, a.joueur ? 1 : -1, q, t);
      else if (rel > 9) for (const o of [a, b]) if (o.V.f && o.im) vie.armes.abimer(o.V, (rel - 8) * 1.5, false);
    }, (a, b) => {
      const m = a.joueur ? a : b.joueur ? b : null, o = m === a ? b : a, v = o.V;
      // monster truck, char, bulldozer : la voiture finit en crêpe
      if (!m || !m.V.f || !(m.V.f.ecrase >= (o.V.f ? o.m : 1e9)) || m.V.bond || Math.abs(m.u) < 1.5 || v.milieu !== "terre") return false;
      const service = v.f.service; Object.assign(v, { aplati: true, epave: true, u: 0, route: null, commande: null, glisse: null, urgence: false });
      if (v.occupe) { v.occupe = false; const [x, y] = v.sortie(), g = vie.creerPnj(x, y, "promeneur", { pause: 10, cap: v.cap }); if (g && vie.dire) vie.dire(g, "Ma voiture !"); }
      v.objet.scale.set(1.12, 0.3, 1.06); this.crime("véhicule écrasé", service ? 3 : 1); m.V.u *= 0.9; return true;
    });
  }
  accrochage(m, o, rel, sens, q, t) {
    const vie = this.vie, v = o.V; if (!v.f || rel < 1.2 || (this.chocs.get(v) || 0) > t - 700) return;
    this.chocs.set(v, t);
    // en tort : celui des deux qui avançait le plus vers l'autre
    const n = (c, k) => (Math.sin(c.cap) * q.nx + Math.cos(c.cap) * q.ny) * c.u * k, fautif = Math.abs(m.u) > 2.5 && n(m, sens) >= n(o, -sens);
    if (m.voiture) m.V.choc = Math.min(1, rel / 14);
    if (rel > 7) { vie.armes.abimer(v, (rel - 6) * 1.6 * Math.min(1.3, (2 * m.m) / (m.m + o.m)), false); if (v.epave) return; }
    if (v.f.service) { if (fautif && rel > 6 && !this.niveau) this.crime("accrochage avec un véhicule de service", rel > 15 ? 2 : 1); return; }
    if (rel <= 7 || v.milieu !== "terre" || !v.occupe) { if (rel > 2.5 && v.occupe && v.milieu === "terre") vie.infos.toast(fautif ? "Tôle froissée. Rien de grave." : "On vous est rentré dedans !"); return; }
    // accident : le conducteur descend, sonné si le choc est fort
    v.occupe = false; v.route = null;
    const [x, y] = v.sortie(), g = vie.creerPnj(x, y, "promeneur", { pause: 40, garde: true, cap: v.cap }), blesse = rel > 18;
    if (g && blesse) { const a = this.accident(v.x, v.y); g.sol = { vx: 0, vy: 0, vz: 0, h: 0, t: 0 }; g.couche = 0.05; g.compte = true; g.grave = rel > 28; a.victimes.push(g); a.fuite = fautif; vie.infos.toast("Accident ! Restez sur place, les secours arrivent."); }
    else if (g) vie.dire(g, hasard(["Ma voiture ! Elle sortait du garage !", "Vous avez eu le permis dans une pochette-surprise ?", "On fait un constat ? Vous avez un stylo ?"]));
  }
  // choc violent du joueur seul (mur, gros arbre, atterrissage manqué)
  sortieDeRoute() {
    const J = this.J, E = J.engin(), moi = this.corps(), u = moi ? Math.abs(moi.u) : 0, crash = !!(E && E.crash);
    // le conducteur et la voiture encaissent selon la vitesse perdue d'un coup
    const perdu = this.passe && moi && this.passe.V === moi.V ? this.passe.u - u : 0;
    // ceinture et carrosserie absorbent jusqu'à 30 km/h ; un choc seul laisse toujours de quoi repartir, sauf au-delà de 140 km/h
    if (perdu > 7) {
      const nu = moi.V.f && moi.V.f.glisseMur ? 0.15 : moi.masse < 300 ? 1.7 : 1, A = this.vie.armes, n = Math.min(40, (perdu - 8.5) * 1.3 * nu);
      A.blesser(perdu > 39 ? n : Math.min(n, A.sante - 10), true); A.abimerEngin(Math.min(40, (perdu - 7) * 2 * Math.min(1, nu)));
    }
    if (perdu > 16 && !this.chocs.size) { this.accident(J.x, J.y); this.vie.infos.toast("Choc violent ! Un témoin appelle les secours."); }
    if (perdu > 25) this.choc = Math.max(this.choc || 0, this.passe.u * 3.6);
    if (crash && !this.crash) { this.accident(J.x, J.y); this.vie.armes.blesser(65, true); this.choc = 1; }
    if (this.choc) { const c = this.proche("casernes", J.x, J.y); if (this.vie.cinema) this.vie.cinema.accident(this.choc, c && c[0]); this.choc = 0; }
    this.crash = crash; this.passe = moi ? { u, V: moi.V } : null;
    for (const [v, t] of this.chocs) if (t < performance.now() - 1500) this.chocs.delete(v);
  }

  // ---------------------------------------------------------------- à chaque image
  maj(dt) {
    this.heurter(); this.sortieDeRoute();
    this.liste = this.liste.filter((a) => this.majAccident(a, dt));
    if (!this.vie.cinema || !this.vie.cinema.actif) this.majPoursuite(dt);
    this.armee.image(dt);
    this.sirene();
    const t = this.niveau >= 6 ? `★★★★★★ ${this.armee.etat()}` : this.niveau ? `${"★".repeat(this.niveau)} Recherché par ${this.service().corps}${this.cache > 3 ? ` · hors de vue ${Math.round(OUBLI_S - this.cache)} s` : ""}` : "";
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
  vider() { this.armee.lever(); this.liste = []; this.patrouilles = []; this.niveau = 0; this.cache = this.pris = 0; this.sirene(); }
}
