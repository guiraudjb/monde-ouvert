// Navires et avions de guerre qui ripostent : on tire sur l'un d'eux, ou l'armée recherche le joueur, et ils attaquent.
// Chaque attaque est annoncée par la flèche de menace ; C lance les leurres, et un sous-marin en plongée n'est plus vu.
const ecart = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b)), borne = (v, a, b) => Math.max(a, Math.min(b, v));
const NAVIRES = new Set(["cuirasse", "sousmarin"]), AVIONS = new Set(["chasseurancien", "avionappui", "intercepteur", "avionradar"]);
export const PROFOND = 11, CACHE = 6;      // m : plongée complète, et à partir de quand on n'est plus vu
const DUREE = 90, ALERTE = 1500;

export class Hostiles {
  constructor(armes) { this.A = armes; this.J = armes.J; this.guet = 0; }
  get vie() { return this.A.vie; }
  guerre(v) { return (NAVIRES.has(v.type) || AVIONS.has(v.type)) && v.occupe && !v.epave && v !== this.J.vehicule; }
  // le joueur a touché v : lui et ses voisins ripostent
  provoquer(v) {
    if (!this.guerre(v)) return;
    if (!v.hostile) this.vie.infos.toast(`${v.f.nom[0].toUpperCase()}${v.f.nom.slice(1)} riposte !`);
    for (const o of this.vie.vehicules) if (this.guerre(o) && (o === v || Math.hypot(o.x - v.x, o.y - v.y) < ALERTE)) this.armer(o);
  }
  armer(v) {
    if (v.hostile) { v.hostile.t = DUREE; return; }
    v.hostile = { t: DUREE, tir: 3, missile: 6 + Math.random() * 5, torpille: 4, cap: 0, cycle: 0, phase: "attaque", tp: 0 };
    v.commande = (dt) => (v.f.milieu === "eau" ? this.navire(v, dt) : this.avion(v, dt));
  }
  calmer(v) { v.hostile = null; v.commande = null; if (v.f.milieu === "air") { v.altitude = Math.max(120, v.altitude || 0); v.tour = v.tour || 0.05; } }
  maj(dt) {
    if ((this.guet -= dt) > 0) return; this.guet = 1;
    if (this.vie.incidents.niveau >= 5 && !this.J.attente) for (const v of this.vie.vehicules) if (this.guerre(v) && Math.hypot(v.x - this.J.x, v.y - this.J.y) < ALERTE) this.armer(v);
  }
  plonge() { const V = this.J.mode === "vehicule" && this.J.vehicule; return !!V && (V.immersion || 0) > CACHE; }
  signaler(cle, v, texte, t = 0.2) { const a = this.vie.incidents.armee; if (a) a.signaler(cle, v, texte, t); }
  // faut-il s'arrêter ? (temps écoulé, joueur parti, mort ou en vol libre)
  fini(v, dt) { const J = this.J; return (v.hostile.t -= dt) < 0 || J.attente || J.mode === "vol" || Math.hypot(J.x - v.x, J.y - v.y) > 2400; }
  tir(v, de, d, o) { this.A.lancer(de, d, { moi: false, source: v, ...o }); this.A.bruit([300, 1, 0.9], Math.hypot(de[0] - this.J.x, de[1] - this.J.y)); }

  navire(v, dt) {
    if (this.fini(v, dt)) { this.calmer(v); return v.flaner(dt, false); }
    const h = v.hostile, J = this.J, A = this.A, dx = J.x - v.x, dy = J.y - v.y, d = Math.hypot(dx, dy), az = Math.atan2(dx, dy), vu = !this.plonge(), sm = v.type === "sousmarin", enMer = J.mode === "vehicule" && J.vehicule.f.milieu === "eau";
    // route : il s'approche, s'écarte s'il est trop près, sinon présente le flanc
    if ((h.cap -= dt) < 0) { h.cap = 4; v.but = d > 500 ? az : d < 220 ? az + Math.PI : az + (ecart(v.cap, az) > 0 ? 1.5 : -1.5); }
    if (sm) { h.cycle = (h.cycle + dt) % 32; v.immersion = borne((v.immersion || 0) + (h.cycle > 17 ? 2.2 : -2.2) * dt, 0, PROFOND); }
    const surface = !(v.immersion > 1);
    if (vu) {
      const e = v.pointer(dt, [J.x, J.y, J.z + 1], 0.7);
      h.tir -= dt; h.missile -= dt; h.torpille -= dt;
      if (surface && d < 1300 && h.tir < 1.4) {
        this.signaler(v, v, "ARTILLERIE");
        if (h.tir < 0 && e < 0.15) {
          h.tir = 4.5 + Math.random() * 3; const b = v.bouche(), w = [J.x - b[0], J.y - b[1], J.z + 1 - b[2]], L = Math.hypot(...w);
          this.tir(v, b, A.disperser(w.map((q) => q / L), 0.012), { vit: 210, R: 9, F: sm ? 0.8 : 1.2, perce: sm ? 90 : 190, vie: 12 }); v.reculer();
        }
      }
      if (enMer && d < 1200 && h.torpille < 1.4) {
        this.signaler(v, v, "TORPILLE");
        if (h.torpille < 0) {
          h.torpille = 11 + Math.random() * 5; const r = v.f.L + 3, x = v.x + Math.sin(az) * r, y = v.y + Math.cos(az) * r, n = this.vie.monde.niveauEau(x, y);
          if (!Number.isNaN(n)) this.tir(v, [x, y, n + 0.35], [Math.sin(az), Math.cos(az), 0], { torpille: true, vit: 28, R: 10, F: 1.4, perce: 380, virage: 0.22, cible: J, vie: 45 });
        }
      }
      if (J.mode !== "pied" && d > 130 && h.missile < 1.6) {
        this.signaler(v, v, "VERROUILLAGE");
        if (h.missile < 0) { h.missile = 13 + Math.random() * 6; this.vie.incidents.missile([v.x, v.y, v.z + Math.max(14, (v.immersion || 0) + 3)], J.mode === "avion" ? 300 : 130, v); }
      }
      if (!sm && d < 700 && J.z > v.z + 25) { v.militaire = true; A.tirAgent(v, dt, 14); }
    }
    return v.flaner(dt, false);
  }

  avion(v, dt) {
    if (this.fini(v, dt)) { this.calmer(v); return v.planer(dt); }
    const h = v.hostile, J = this.J, A = this.A, M = this.vie.monde, dx = J.x - v.x, dy = J.y - v.y, d = Math.hypot(dx, dy), s = M.marche(v.x, v.y);
    if (Number.isNaN(s)) return false;
    const vu = !this.plonge(), V = borne(v.f.passe || 80, 70, 105); h.tp += dt;
    const phase = (p) => { h.phase = p; h.tp = 0; };
    let e = ecart(Math.atan2(dx, dy), v.cap), haut;
    const devant = M.marche(v.x + Math.sin(v.cap) * 160, v.y + Math.cos(v.cap) * 160), sol = Math.max(s, Number.isNaN(devant) ? s : devant), vole = J.z > sol + 40;
    if (h.phase === "attaque") {
      haut = Math.max(sol + 38, J.z + (vole ? 4 : d * 0.16));
      if (d < 120 || (d < 260 && Math.abs(e) > 1.2)) { phase("degage"); h.biais = Math.random() < 0.5 ? -0.25 : 0.25; }
    } else { e = h.biais; haut = Math.max(sol + 110, J.z + 60); if (h.tp > 2) e = 0; if (d > 800 || h.tp > 8) phase("attaque"); }
    if (h.phase === "attaque" && vu) {
      h.missile -= dt;
      if (Math.abs(e) < 0.14 && d < 600) { v.militaire = true; this.signaler(v, v, "PASSE DE TIR"); A.tirAgent(v, dt, 0); }
      if (v.type !== "avionradar" && Math.abs(e) < 0.3 && d > 200 && d < 1100 && h.missile < 1.6) {
        const guide = v.type !== "chasseurancien" && J.mode !== "pied"; this.signaler(v, v, guide ? "VERROUILLAGE" : "ROQUETTES");
        if (h.missile < 0) {
          h.missile = 11 + Math.random() * 6; const o = [v.x + Math.sin(v.cap) * (v.f.L + 2), v.y + Math.cos(v.cap) * (v.f.L + 2), v.z - 0.8];
          if (guide) this.vie.incidents.missile(o, 190, v, 0.55);
          else for (let k = 0; k < 4; k++) { const w = [J.x + Math.sin(v.cap) * (k * 9 - 14) - o[0], J.y + Math.cos(v.cap) * (k * 9 - 14) - o[1], J.z - o[2]], L = Math.hypot(...w); this.tir(v, [...o], A.disperser(w.map((q) => q / L), 0.012), { vit: 170 + k * 12, R: 6, F: 0.6, perce: 50 }); }
        }
      } else if (h.missile < 0) h.missile = 0.5;
    }
    const w = borne(e * 1.3, -0.5, 0.5); v.cap += w * dt; v.u = V; v.gaz = 0.9; v.auSol = false;
    const vz = borne((haut - v.z) * 0.6, -24, 24); h.vz = (h.vz || 0) + (vz - (h.vz || 0)) * Math.min(1, dt * 1.5);
    v.x += Math.sin(v.cap) * V * dt; v.y += Math.cos(v.cap) * V * dt; v.z = Math.max(s + 15, v.z + h.vz * dt);
    v.roulis += (borne(Math.atan((w * V) / 9.81), -1.2, 1.2) - v.roulis) * Math.min(1, dt * 2.5); v.assiette += (Math.atan(h.vz / V) - v.assiette) * Math.min(1, dt * 3);
    v.appliquer(); return true;
  }
}
