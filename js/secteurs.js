// Territoire découpé en secteurs de 20 km (outils/secteurs.py) : seul monde.json est chargé au départ.
//   secteurs/<i>_<j>.json      lieux, lieux-dits, contours fins des communes, dalles à options
//   secteurs/<i>_<j>_eau.json  cours d'eau, surfaces, ponts (secteurs détaillés)
//   socle/<i>_<j>/             relief à 20 m et photos à 4 m, pour les dalles sans détail (outils/socle.py)
// Les secteurs à moins de PORTEE du joueur sont actifs (tout), ceux que montre la grande carte n'ont que la partie légère.
import { lireSecteur, lireRelief, photoSocle } from "./sources.js";

const PORTEE = 9000, OUBLI = 16000, LEGERS_MAX = 60, RELIEFS_MAX = 9, NR = 1001;

// dalles existantes par plages : [kx, y0, y1, y0, y1…]
class Plages {
  constructor(l) { this.c = new Map(l.map(([x, ...p]) => [x, p])); }
  has(k) {
    const s = k.indexOf("_"), p = this.c.get(+k.slice(0, s)), y = +k.slice(s + 1);
    if (p) for (let i = 0; i < p.length; i += 2) if (y >= p[i] && y <= p[i + 1]) return true;
    return false;
  }
}

export class Secteurs {
  constructor(base, monde) {
    this.cote = monde.cote;
    [this.ox, this.oy] = monde.origine_lambert93;
    this.liste = new Set(monde.secteurs); this.detail = new Set(monde.detail); this.avecSocle = new Set(monde.legers);
    this.existe = new Plages(monde.dalles); this.socle = new Plages(monde.socle);
    this.reliefs = new Map(); this.photos = new Map();
    this.legers = new Map();     // clé -> { p: promesse, v: contenu } ; les plus récents à la fin
    this.actifs = new Map();     // clé -> { p: promesse, l: partie légère, eau, pret }
    this.lieux = []; this.lieuxDits = []; this.contours = new Map();
    this.surActif = this.surOubli = () => {};
  }
  cleDalle(k) { const [x, y] = k.split("_"); return `${Math.floor(x / this.cote)}_${Math.floor(y / this.cote)}`; }
  bornes(k) { const [i, j] = k.split("_"), m = this.cote * 1000; return [i * m - this.ox, j * m - this.oy, (+i + 1) * m - this.ox, (+j + 1) * m - this.oy]; }
  // secteurs qui touchent un rectangle (repère du jeu)
  dans(x0, y0, x1, y1) {
    const m = this.cote * 1000, r = [];
    for (let i = Math.floor((x0 + this.ox) / m); i <= Math.floor((x1 + this.ox) / m); i++)
      for (let j = Math.floor((y0 + this.oy) / m); j <= Math.floor((y1 + this.oy) / m); j++)
        if (this.liste.has(`${i}_${j}`)) r.push(`${i}_${j}`);
    return r;
  }
  async lire(nom) {
    for (let essai = 0; ; essai++) {
      try {
        return await lireSecteur(nom);
      } catch (e) {
        if (essai >= 3) throw e;
        await new Promise((f) => setTimeout(f, 1000 * 2 ** essai));
      }
    }
  }
  // partie légère, gardée en réserve (grande carte et secteurs actifs) ; renvoie son contenu s'il est déjà là
  leger(k, surPret) {
    let e = this.legers.get(k);
    if (e) { this.legers.delete(k); this.legers.set(k, e); return e; }
    e = { v: null };
    e.p = this.lire(k).then((v) => { e.v = v; if (surPret) surPret(); return v; });
    e.p.catch((err) => { console.warn("secteur", k, err); setTimeout(() => this.legers.delete(k), 5000); });
    this.legers.set(k, e);
    for (const [a] of this.legers) { if (this.legers.size <= LEGERS_MAX) break; if (!this.actifs.has(a)) this.legers.delete(a); }
    return e;
  }
  activer(k) {
    let s = this.actifs.get(k);
    if (s) return s.p;
    s = { pret: false };
    this.actifs.set(k, s);
    s.p = Promise.all([this.leger(k).p, this.detail.has(k) ? this.lire(k + "_eau") : { cours: [], surfaces: [], ponts: [], vieux: [] }]).then(([l, eau]) => {
      if (this.actifs.get(k) !== s) return;       // parti entre-temps
      s.l = l; s.eau = eau; s.pret = true;
      this.surActif(k, l, eau); this.assembler();
    });
    s.p.catch(() => setTimeout(() => { if (this.actifs.get(k) === s) this.actifs.delete(k); }, 5000));   // nouvel essai ensuite
    return s.p;
  }
  // altitudes d'une dalle sans détail : 251 x 251 nœuds au pas de 4 m, interpolés dans le relief à 20 m du secteur
  async reliefDalle(kx, ky, N) {
    const i = Math.floor(kx / this.cote), j = Math.floor(ky / this.cote), k = `${i}_${j}`;
    let e = this.reliefs.get(k);
    this.reliefs.delete(k);
    if (!e) {
      e = lireRelief(k)
        .then((b) => ({ q: new Uint16Array(b, 0, NR * NR), zp: new Float32Array(b.slice(NR * NR * 2)) }));
      e.catch(() => this.reliefs.delete(k));
    }
    this.reliefs.set(k, e);
    if (this.reliefs.size > RELIEFS_MAX) this.reliefs.delete(this.reliefs.keys().next().value);
    const { q, zp: [base, pas] } = await e, h = new Float32Array(N * N);
    const c0 = (kx - i * this.cote) * 50, l0 = (this.cote - 1 - (ky - j * this.cote)) * 50;
    for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) {
      const a = Math.min(Math.floor(u / 5), 49), b = Math.min(Math.floor(v / 5), 49), s = u / 5 - a, t = v / 5 - b, o = (l0 + b) * NR + c0 + a;
      h[v * N + u] = base + pas * ((q[o] * (1 - s) + q[o + 1] * s) * (1 - t) + (q[o + NR] * (1 - s) + q[o + NR + 1] * s) * t);
    }
    return h;
  }
  urlPhoto(kx, ky) {       // photo du carré de 5 km qui contient la dalle
    const c = this.cote, i = Math.floor(kx / c), j = Math.floor(ky / c);
    return photoSocle(`${i}_${j}`, `p_${Math.floor((kx - i * c) / 5)}_${Math.floor((ky - j * c) / 5)}`);
  }
  // texture partagée par les 25 dalles du carré, comptée ; charger : url -> promesse de texture
  prendrePhoto(url, charger) {
    let e = this.photos.get(url);
    if (!e) { e = { n: 0, p: charger(url) }; this.photos.set(url, e); e.p.catch(() => this.photos.delete(url)); }
    e.n++;
    return e.p;
  }
  rendrePhoto(url) {
    const e = this.photos.get(url);
    if (e && --e.n <= 0) { this.photos.delete(url); e.p.then((t) => t.dispose(), () => {}); }
  }
  // attendu par une dalle détaillée avant sa construction (eau, ponts, options)
  pourDalle(k) { const s = this.cleDalle(k); return this.liste.has(s) ? this.activer(s) : Promise.resolve(); }
  maj(x, y) {
    for (const k of this.dans(x - PORTEE, y - PORTEE, x + PORTEE, y + PORTEE)) this.activer(k);
    let oublis = false;
    for (const [k, s] of this.actifs) {
      const [x0, y0, x1, y1] = this.bornes(k);
      if (Math.max(x0 - x, x - x1, y0 - y, y - y1) <= OUBLI) continue;
      this.actifs.delete(k);
      if (s.pret) { this.surOubli(k, s.l); oublis = true; }
    }
    if (oublis) this.assembler();
  }
  assembler() {
    const l = [...this.actifs.values()].filter((s) => s.pret).map((s) => s.l);
    this.lieux = l.flatMap((s) => s.lieux); this.lieuxDits = l.flatMap((s) => s.lieux_dits);
    this.contours = new Map(l.flatMap((s) => Object.entries(s.contours)));
  }
}
