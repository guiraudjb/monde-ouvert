// Gestionnaire des dalles d'1 km : chargement à la volée autour du joueur, deux niveaux de détail.
//   niveau 0 (3 x 3 dalles autour du joueur) : sol 4 m, photo 2048 px, routes, bâtiments, toits LiDAR, arbres
//   niveau 1 (jusqu'à RAYON_LOIN dalles)     : sol 16 m, photo 256 px
// Repère du jeu : x = est, y = nord (m, origine = origine_lambert93 de monde.json) ; Three : (x, altitude, -y).
import * as THREE from "../vendor/three.module.min.js";
import { figer } from "./origine.js";
import { ALLEGE, BLOC, Q, matiere, suivre, oublier, ombresPieds } from "./rendu.js";
import { ajouterDetail, masqueRoutes, masqueEau, construireBatiments, construireArbres, construirePonts } from "./monde.js";
import { commanderMaisons, construireMaisons } from "./maisons.js";
import { construireRemarquables } from "./remarquables.js";
import { construireTrottoirs } from "./bourg.js";
import { comblerVoies, nettoyerVoies } from "./voies.js";
import { construireRoutes, reliefChaussee, defautsChaussee, creuxChaussee } from "./routes.js";
import { amenagerSol, degager, degagerPonts, pontsDePiste, construirePiste } from "./piste.js";
import { construireSignalisation } from "./signalisation.js";
import { construireEauDalle } from "./eau.js";
import { Mer } from "./mer.js";
import { lireDalle, jsonDalle, photoDalle } from "./sources.js";
import { construireRegion } from "./region.js";
import { construireLointain, ANNEAUX } from "./lointain.js";
import { construireCampagne, masqueFosses } from "./campagne.js";

// ?lidar : anciens toits tirés directement de la grille LiDAR
const TOITS_LIDAR = new URLSearchParams(location.search).has("lidar");

// La photo aérienne contient déjà de la lumière : ramenée à un albédo plausible (herbe ~0,1, chemin clair ~0,4)
const SOL = new THREE.Color(0.66, 0.62, 0.50);
const N = 251, PAS = 4, CASE = 25;
export const RAYON_LOIN = Q.loin || 5;

// photo réduite pour les appareils à petite mémoire (télévisions) : quatre fois moins de place que l'original
function reduire(tex) {
  const n = Q.photo, im = tex.image;
  if (!n || im.width <= n) return tex;
  const c = document.createElement("canvas"); c.width = c.height = n;
  c.getContext("2d").drawImage(im, 0, 0, n, n); tex.image = c; tex.needsUpdate = true;
  return tex;
}
function teintes(image) {
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(image, 0, 0, 128, 128);
  return g.getImageData(0, 0, 128, 128).data;
}

// altitudes d'une dalle (outils/relief.py) : centimètres sur 16 bits ; base et pas en fin de fichier hors de 0 à 655 m
function decoderTerrain(tampon) {
  const n = N * N, q = new Uint16Array(tampon, 0, n), h = new Float32Array(n);
  const [base, pas] = tampon.byteLength >= 2 * n + 8 ? new Float32Array(tampon.slice(2 * n, 2 * n + 8)) : [0, 0.01];
  for (let k = 0; k < n; k++) h[k] = base + q[k] * pas;
  return h;
}

export class Dalles {
  constructor(scene, secteurs, base, renderer) {
    this.scene = scene;
    this.base = base;
    this.secteurs = secteurs;
    this.ox = secteurs.ox;
    this.oy = secteurs.oy;
    this.existe = secteurs.existe;
    this.mer = new Mer(scene, base);
    this.hydro = new Map();     // dalle -> cours d'eau, surfaces et ponts des secteurs actifs
    this.vieux = new Map();     // secteur -> [[x, y]] ponts anciens classés
    secteurs.surActif = (k, l, eau) => {
      for (const g of ["bourgs", "signalisation", "remarquables"]) for (const c of l[g]) this[g].add(c);
      this.vieux.set(k, eau.vieux); this.poserHydro(eau, k);
    };
    secteurs.surOubli = (k, l) => {
      for (const g of ["bourgs", "signalisation", "remarquables"]) for (const c of l[g]) this[g].delete(c);
      this.vieux.delete(k);
      for (const c of this.hydro.keys()) if (secteurs.cleDalle(c) === k) this.hydro.delete(c);
    };
    this.d = new Map();         // clé -> dalle
    this.file = [];             // constructions en attente (une par image)
    this.enVol = 0;             // téléchargements en cours
    this.loader = new THREE.TextureLoader();
    this.aniso = Math.min(Q.rang ? 8 : 4, renderer.capabilities.getMaxAnisotropy());
    this.centre = null;
    this.stats = { niveau0: 0, niveau1: 0 };
    this.signalisation = new Set(); // dalles avec panneaux, glissières ou barrières (signalisation.json)
    this.remarquables = new Set(); // dalles avec lieux remarquables (remarquables.json)
    this.bourgs = new Set();       // dalles avec trottoirs de bourg (bourg.json)
    this.chaussees = new Map();  // case de 25 m -> [[ax, ay, az, bx, by, bz, demi-largeur, dalle]] (rubans de route)
  }

  cle(x, y) {
    return `${Math.floor((x + this.ox) / 1000)}_${Math.floor((y + this.oy) / 1000)}`;
  }

  // ------------------------------------------------------------ altitude et collisions
  hauteur(x, y) {
    const cle = this.cle(x, y), d = this.d.get(cle);
    if (!d || !d.h) return !d && this.mer.estMer(x, y) && !this.existe.has(cle) && !this.secteurs.socle.has(cle) ? this.mer.niveau - 8 : NaN;       // au large, plus de dalles
    const fi = Math.min(Math.max((x - d.o[0]) / PAS, 0), N - 1.0001);
    const fj = Math.min(Math.max((d.o[1] + 1000 - y) / PAS, 0), N - 1.0001);
    const i = Math.floor(fi), j = Math.floor(fj), tx = fi - i, ty = fj - j, h = d.h;
    const a = h[j * N + i], b = h[j * N + i + 1], c = h[(j + 1) * N + i], e = h[(j + 1) * N + i + 1];
    if (tx + ty <= 1) return a + (b - a) * tx + (c - a) * ty;
    return e + (c - e) * (1 - tx) + (b - e) * (1 - ty);
  }

  // cours d'eau, plans d'eau et ponts d'un secteur, rangés par dalle ; un objet à cheval sur deux secteurs est dans les
  // deux fichiers : chaque secteur ne remplit que ses propres dalles
  poserHydro(h, secteur) {
    const ranger = (o, pts, genre, marge, unique) => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const q of pts) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
      const cles = [];
      for (let kx = Math.floor((x0 - marge + this.ox) / 1000); kx <= Math.floor((x1 + marge + this.ox) / 1000); kx++)
        for (let ky = Math.floor((y0 - marge + this.oy) / 1000); ky <= Math.floor((y1 + marge + this.oy) / 1000); ky++)
          if (this.secteurs.cleDalle(`${kx}_${ky}`) === secteur) cles.push(`${kx}_${ky}`);
      for (const k of cles) {
        if (!this.hydro.has(k)) this.hydro.set(k, { cours: [], surfaces: [], ponts: [], pontsConstruits: [] });
        this.hydro.get(k)[genre].push(o);
      }
      if (unique) {   // le pont est construit par la dalle de son milieu
        const m = pts[pts.length >> 1];
        const k = this.cle(m[0], m[1]);
        if (this.secteurs.cleDalle(k) !== secteur) return;
        if (!this.hydro.has(k)) this.hydro.set(k, { cours: [], surfaces: [], ponts: [], pontsConstruits: [] });
        this.hydro.get(k).pontsConstruits.push(o);
      }
    };
    for (const c of h.cours) ranger(c, c.p, "cours", 10, false);
    for (const sf of h.surfaces) ranger(sf, sf.r, "surfaces", 0, false);
    for (const p of [...degagerPonts(h.ponts), ...pontsDePiste()]) ranger(p, p.p, "ponts", 5, true);
  }

  // altitude où l'on marche ou roule : le sol, ou le tablier d'un pont
  // altitude de la chaussée dessinée (ruban) sous le point, ou NaN hors des routes ; this.revetement = son type
  chaussee(x, y) {
    this.revetement = null;
    const l = this.chaussees.get(Math.floor(x / CASE) + "," + Math.floor(y / CASE));
    if (!l) return NaN;
    let z = NaN, zp = NaN, mp = Infinity;
    for (const [ax, ay, az, bx, by, bz, demi, , type, s0, lg, LT, m, D, V] of l) {
      const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2));
      const lat = Math.hypot(x - ax - t * dx, y - ay - t * dy);
      if (lat > demi) continue;
      let zr = az + t * (bz - az);
      if (V) zr += (((y - ay) * dx - (x - ax) * dy) / Math.sqrt(L2)) * (V[0] + t * (V[1] - V[0]));      // bande entre deux voies de hauteurs différentes
      if (type === "piste") { if (lat < mp) { mp = lat; zp = zr; } continue; }      // piste : le tronçon le plus proche de l'axe, pas le plus haut
      if (type === "goudron") { const s = s0 + t * lg; zr += reliefChaussee(x, y, lat / demi, demi, Math.min(s, LT - s), m); if (D) zr -= creuxChaussee(D, x, y); }
      if (!(zr <= z)) { z = zr; this.revetement = type; }
    }
    if (!Number.isNaN(zp) && !(z > zp + 3)) { z = zp; this.revetement = "goudron"; }
    return z;
  }

  // point de route le plus proche (goudron ou gravier) : [x, y, cap, altitude], ou null
  routePres(x, y, R = 150) {
    let m = null;
    for (let r = 0, n = Math.ceil(R / CASE); r <= n && !(m && m[4] < (r - 1) * CASE); r++)
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
        if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
        for (const [ax, ay, az, bx, by, bz, demi, , type, , , , , , V] of this.chaussees.get((Math.floor(x / CASE) + i) + "," + (Math.floor(y / CASE) + j)) || []) {
          if (V || demi < 1.4 || (type !== "goudron" && type !== "gravier" && type !== "piste")) continue;
          const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)), px = ax + t * dx, py = ay + t * dy, d = Math.hypot(x - px, y - py);
          if (d < R && (!m || d < m[4])) m = [px, py, Math.atan2(dx, dy), az + t * (bz - az), d];
        }
      }
    return m;
  }

  // « ref » : altitude de celui qui demande (voir aAltitude). Un tablier ne porte que celui qui est déjà à sa hauteur :
  // on reste sur un pont haut (Ré, viaducs) et on passe sous un pont bas. Sans altitude connue : tout tablier à moins de 8 m du sol.
  aAltitude(z, faire) { const a = this.ref; this.ref = z; try { return faire(); } finally { this.ref = a; } }
  marche(x, y) {
    const z = this.marcheSol(x, y);
    return z < this.mer.niveau && this.mer.estMer(x, y) ? Math.max(z, this.mer.pied(x, y)) : z;       // en mer, on nage
  }
  // la mer recouvre-t-elle ce point ? (pont compris : l'eau est dessous)
  dansMer(x, y) { return this.mer.estMer(x, y) && this.hauteur(x, y) < this.mer.niveau - 0.05; }

  marcheSol(x, y) {
    let z = this.hauteur(x, y);
    if (Number.isNaN(z)) return z;
    const zc = this.chaussee(x, y);
    if (!Number.isNaN(zc) && Math.abs(zc - z) < 1.5) z = zc;
    if (!this.hydro) return z;
    const h = this.hydro.get(this.cle(x, y));
    if (!h) return z;
    const haut = this.ref === undefined ? NaN : this.ref + 1.5;
    for (const p of h.ponts) {
      const P = p.p, demi = p.l / 2 + 0.2;
      for (let k = 0; k < P.length - 1; k++) {
        const a = P[k], b = P[k + 1], dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2));
        if (Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy) > demi) continue;
        const zp = a[2] + t * (b[2] - a[2]) + 0.03;
        if (zp > z && (haut === haut ? zp < haut : zp < z + 8)) z = zp;
      }
    }
    return z;
  }

  // niveau de la surface de l'eau sous le point (lac : plan d'eau dessiné ; rivière : nappe sur le LiDAR), NaN hors de l'eau
  niveauEau(x, y) {
    if (this.dansMer(x, y)) return this.mer.surface(x, y);
    if (!this.eauSous(x, y)) return NaN;
    const h = this.hydro && this.hydro.get(this.cle(x, y));
    const dedans = (r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = r[i], [xj, yj] = r[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
    if (this._lac && dedans(this._lac.r)) return this._lac.z;
    for (const s of h ? h.surfaces : []) if (s.lac && dedans(s.r)) { this._lac = s; return s.z; }
    return this.hauteur(x, y) + 0.07;
  }

  // eau sous le point, même sous un pont (pour le bateau)
  eauSous(x, y) {
    const d = this.d.get(this.cle(x, y));
    if (!d || !d.masques) return false;
    const u = (x - d.o[0]) / 1000, v = 1 - (y - d.o[1]) / 1000;
    const e = d.masques.eau.getImageData(Math.floor(u * d.masques.T), Math.floor(v * d.masques.T), 1, 1).data;
    return Math.max(e[0], e[2]) >= 140;
  }

  // le point est-il dans l'eau (rivière, ruisseau permanent ou lac), hors chaussée ?
  dansEau(x, y) {
    if (this.dansMer(x, y)) return !(this.marcheSol(x, y) > this.mer.niveau);
    const d = this.d.get(this.cle(x, y));
    if (!d || !d.masques) return false;
    const u = (x - d.o[0]) / 1000, v = 1 - (y - d.o[1]) / 1000;
    const e = d.masques.eau.getImageData(Math.floor(u * d.masques.T), Math.floor(v * d.masques.T), 1, 1).data;
    if (Math.max(e[0], e[2]) < 140) return false;
    const r = d.masques.routes.getImageData(Math.floor(u * d.masques.TR), Math.floor(v * d.masques.TR), 1, 1).data;
    return Math.max(r[0], r[1], r[2]) < 100;
  }

  // revêtement sous un point (masque des routes : R enrobé, V cailloux, B terre), sinon herbe
  surface(x, y) {
    // d'abord le ruban de route réellement dessiné, sinon le masque peint dans le sol
    if (!Number.isNaN(this.chaussee(x, y)) && this.revetement) return this.revetement;
    const d = this.d.get(this.cle(x, y));
    if (!d || !d.masques) return "herbe";
    const u = (x - d.o[0]) / 1000, v = 1 - (y - d.o[1]) / 1000;
    const r = d.masques.routes.getImageData(Math.floor(u * d.masques.TR), Math.floor(v * d.masques.TR), 1, 1).data;
    if (r[0] > 110) return "goudron";
    if (r[1] > 110) return "gravier";
    if (r[2] > 110) return "terre";
    return "herbe";
  }

  pret(x, y) {
    const d = this.d.get(this.cle(x, y));
    return !!(d && d.h && (d.leger ? d.mesh1 : d.niveau === 0 && d.groupe0));
  }

  // bâtiments près de (x, y) : la dalle du point et ses voisines
  batimentsPres(x, y) {
    const kx = Math.floor((x + this.ox) / 1000), ky = Math.floor((y + this.oy) / 1000);
    const cell = Math.floor(x / CASE) + "," + Math.floor(y / CASE);
    const res = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const d = this.d.get(`${kx + dx}_${ky + dy}`);
      const l = d && d.grille && d.grille.get(cell);
      if (l) for (const b of l) if (!(b.el && b.el.casse)) res.push(b);
    }
    return res;
  }

  // troncs [x, y, rayon] dans les cases voisines du point (rayon de recherche ~25 m)
  arbresPres(x, y) {
    const res = [];
    const ci = Math.floor(x / CASE), cj = Math.floor(y / CASE);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      const d = this.d.get(this.cle((i + 0.5) * CASE, (j + 0.5) * CASE));
      const l = d && d.arbresGrille && d.arbresGrille.get(i + "," + j);
      if (l) for (const a of l) if (!(a.el && a.el.casse)) res.push(a);
    }
    return res;
  }

  // véhicule (rectangle L x l en demi-mesures, cap, vitesse m/s, masse kg) contre le décor cassable : ce qui cède
  // (énergie du choc au-dessus du seuil de l'élément) et la vitesse qui reste ; ce qui ne cède pas bloque ensuite comme un mur
  percuter(x, y, cap, L, l, v, masse) {
    const s = Math.sin(cap), c = Math.cos(cap), casses = [];
    const touche = (px, py, r) => { const dx = px - x, dy = py - y; return Math.abs(dx * s + dy * c) < L + r && Math.abs(dx * c - dy * s) < l + r; };
    const choc = (el) => {
      if (!el || el.casse || casses.includes(el) || 0.5 * masse * v * v < el.seuil) return;
      v = Math.sqrt(Math.max(0, v * v - (2 * el.seuil) / masse)); casses.push(el);
    };
    for (const a of this.arbresPres(x, y)) if (a.el && touche(a[0], a[1], a[2] + 0.15)) choc(a.el);
    for (const k of [L, 0, -L]) for (const b of this.batimentsPres(x + s * k, y + c * k)) {
      if (!b.el || casses.includes(b.el)) continue;
      const r = b.r;
      bord: for (let i = 0; i < r.length; i++) {
        const p = r[i], q = r[(i + 1) % r.length], n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.4);
        for (let t = 0; t < n; t++) if (touche(p[0] + (q[0] - p[0]) * t / n, p[1] + (q[1] - p[1]) * t / n, 0.15)) { choc(b.el); break bord; }
      }
    }
    return { v, casses };
  }

  // plage de sable au point, d'après la photo aérienne (dalles du bord de mer)
  sable(x, y) {
    const d = this.d.get(this.cle(x, y));
    if (!d || !d.teintes) return false;
    const k = 4 * (Math.min(127, Math.floor((1 - (y - d.o[1]) / 1000) * 128)) * 128 + Math.min(127, Math.floor(((x - d.o[0]) / 1000) * 128))), [r, v, b] = d.teintes.subarray(k, k + 3);
    return r > v && v > b && r - b < 110 && ((r > 120 && r - b > 22) || (r > 165 && r - b > 11));
  }

  ruesPres(x, y) {
    const d = this.d.get(this.cle(x, y));
    return (d && d.json && d.json.rues) || [];
  }

  // ------------------------------------------------------------ mise à jour autour du joueur
  maj(x, y) {
    const kx = Math.floor((x + this.ox) / 1000), ky = Math.floor((y + this.oy) / 1000);
    const voulu = new Map();
    for (let dx = -RAYON_LOIN; dx <= RAYON_LOIN; dx++) for (let dy = -RAYON_LOIN; dy <= RAYON_LOIN; dy++) {
      if (dx * dx + dy * dy > (RAYON_LOIN + 0.5) ** 2) continue;
      const k = `${kx + dx}_${ky + dy}`;
      if (this.existe.has(k)) voulu.set(k, Math.max(Math.abs(dx), Math.abs(dy)) <= 1 ? 0 : 1);
      else if (this.secteurs.socle.has(k)) voulu.set(k, 1);       // sans détail : relief à 20 m et photo à 4 m
    }
    for (const [k, niveau] of voulu) {
      let d = this.d.get(k);
      if (!d) {
        const [a, b] = k.split("_").map(Number);
        d = { k, kx: a, ky: b, o: [a * 1000 - this.ox, b * 1000 - this.oy], niveau: -1, voulu: niveau, dist: 0, leger: !this.existe.has(k) };
        this.d.set(k, d);
      }
      d.voulu = niveau;
      d.dist = Math.hypot(d.o[0] + 500 - x, d.o[1] + 500 - y);
    }
    for (const [k, d] of this.d) {
      if (voulu.has(k)) continue;
      // hors de portée (+1 dalle de marge) : on libère
      const [a, b] = [d.kx - kx, d.ky - ky];
      if (a * a + b * b > (RAYON_LOIN + 1.5) ** 2) this.liberer(d);
      else d.voulu = 1;
    }
    // lancer les téléchargements nécessaires, les plus proches d'abord
    const attente = [...this.d.values()].filter((d) => !d.charge && d.voulu !== d.niveau).sort((p, q) => p.dist - q.dist);
    for (const d of attente) {
      if (this.enVol >= 4) break;
      this.charger(d);
    }
    this.lointains(kx, ky);
    // Constructions par tranches : quelques millisecondes par image, davantage tant que le joueur attend.
    // Une dalle lointaine (relief et photo) est faite d'un coup, une par image au plus : l'horizon n'attend pas les villes.
    if (this.file.length) {
      this.file.sort((p, q) => p.dist - q.dist);
      const l = this.file.findIndex((d) => !d.parTranches);
      if (l >= 0 && !(this.chantier && this.patient)) this.file.splice(l, 1)[0].construire();
    }
    // Images longues = carte graphique à la peine, processeur disponible pendant ce temps : on lui donne un tiers de l'image.
    const t = performance.now(), dt = Math.min(t - (this.tMaj || t), 120); this.tMaj = t;
    this.rythme = (this.rythme || 16) * 0.8 + dt * 0.2;
    this.avancer(this.patient ? 60 : Math.max(Q.rang ? 4 : 6, Math.min(26, this.rythme * 0.33)));
    this.pomper();
    this.stats.niveau0 = 0; this.stats.niveau1 = 0;
    for (const d of this.d.values()) {
      if (d.niveau === 0) this.stats.niveau0++;
      else if (d.niveau === 1) this.stats.niveau1++;
    }
  }

  // Maisons, routes et arbres simplifiés des dalles proches qui n'ont pas droit au détail : quand il ne reste rien de plus pressé, une à la fois.
  lointains(kx, ky) {
    if (this.filLoin) {
      const { d, it } = this.filLoin, fin = performance.now() + (Q.rang ? 3 : 2); let r;
      try { do r = it.next(); while (!r.done && performance.now() < fin); } catch (e) { console.warn("lointain", d.k, e); this.filLoin = null; d.moyen = 2; return; }
      if (!r.done) return;
      this.filLoin = null;
      if (d.mesh1 && d.niveau === 1) { const g = r.value; d.mesh1.add(g); d.mesh1.matrixWorldAutoUpdate = true; d.mesh1.updateMatrixWorld(true); d.mesh1.matrixWorldAutoUpdate = false; } else this.jeterLointain(r.value);
      return;
    }
    if (this.volLoin || this.enVol > 1 || this.chantier || this.patient) return;
    let m = null;
    for (const d of this.d.values()) if (!d.moyen && !d.leger && d.niveau === 1 && d.voulu === 1 && d.mesh1 && Math.max(Math.abs(d.kx - kx), Math.abs(d.ky - ky)) <= ANNEAUX && (!m || d.dist < m.dist)) m = d;
    if (!m) return;
    m.moyen = 1; this.volLoin = true; const d = m, sol = d.mesh1;
    Promise.all([jsonDalle(d.k, "dalle.json"), jsonDalle(d.k, "maisons.json"), jsonDalle(d.k, "routes.json"), lireDalle(d.k, "arbres.bin")]).then(([json, maisons, routes, arbres]) => {
      if (d.mesh1 !== sol || d.voulu !== 1 || !json) return;
      const h = d.h, c = 8, L = (v) => Math.min(Math.max(v, 0), N - 1.001), H = (i, j) => h[Math.min(j * c, N - 1) * N + Math.min(i * c, N - 1)];
      const Z = (x, y) => { const u = L((x - d.o[0]) / PAS) / c, v = L((1000 - y + d.o[1]) / PAS) / c, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; return a + b < 1 ? H(i, j) + (H(i + 1, j) - H(i, j)) * a + (H(i, j + 1) - H(i, j)) * b : H(i + 1, j + 1) + (H(i, j + 1) - H(i + 1, j + 1)) * (1 - a) + (H(i + 1, j) - H(i + 1, j + 1)) * (1 - b); };
      this.filLoin = { d, it: construireLointain({ json, maisons, routes, arbres: new Float32Array(arbres || 0), Z, o: d.o }) };
    }).catch((e) => { console.warn("lointain", d.k, e); setTimeout(() => { d.moyen = 0; }, 5000); }).finally(() => { this.volLoin = false; });
  }
  jeterLointain(g) { g.traverse((o) => { if (o.isInstancedMesh) o.dispose(); else if (o.geometry) o.geometry.dispose(); }); }

  // avance le chantier en cours pendant ms millisecondes ; faux s'il n'y a rien à faire
  avancer(ms) {
    const fin = performance.now() + ms;
    while (performance.now() < fin) {
      if (!this.chantier) {
        const d = this.file.find((q) => q.parTranches);
        if (!d) break;
        this.chantier = { d, it: d.construire() };                  // la dalle reste dans la file jusqu'à la fin
      }
      const { d, it } = this.chantier;
      let r;
      try { r = it.next(); } catch (e) { console.warn("dalle", d.k, e); r = { done: true }; setTimeout(() => { d.charge = false; }, 3000); }
      if (r.done) { this.file = this.file.filter((q) => q !== d); this.chantier = null; break; }
      if (r.value === "attendre") break;                             // matériaux en cours de compilation
    }
    return !!this.chantier || this.file.some((q) => q.parTranches);
  }
  // Pendant que la carte graphique dessine, le processeur est libre : le navigateur nous prête ce temps entre deux images.
  pomper() {
    if (this.pompe || !globalThis.requestIdleCallback || !(this.chantier || this.file.length)) return;
    this.pompe = true;
    requestIdleCallback((r) => { this.pompe = false; if (r.timeRemaining() > 2 && this.avancer(Math.min(r.timeRemaining() - 1, 14))) this.pomper(); }, { timeout: 1000 });
  }

  // groupes aux matrices figées (origine.js)
  *groupes() { for (const d of this.d.values()) { if (d.groupe0) yield d.groupe0; if (d.mesh1) yield d.mesh1; } }

  liberer(d) {
    this.vider0(d); this.vider1(d);
    d.liberee = true;
    this.d.delete(d.k);
  }

  vider0(d) {
    if (!d.groupe0) return;
    this.scene.remove(d.groupe0);
    if (d.suivi) { oublier(d.suivi); d.suivi = null; }
    d.herbe = null; d.masques = null; d.teintes = null; d.trottoirs = null;
    d.groupe0.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry && !o.geometry.userData.partage) o.geometry.dispose();
      for (const m of [].concat(o.material || [])) if (m.userData && m.userData.dalle) m.dispose();
    });
    for (const t of d.textures0 || []) t.dispose();
    if (d.cellsChaussee) {
      for (const c of d.cellsChaussee) {
        const l = (this.chaussees.get(c) || []).filter((g) => g[7] !== d.k);
        if (l.length) this.chaussees.set(c, l); else this.chaussees.delete(c);
      }
      d.cellsChaussee = null;
    }
    d.groupe0 = null; d.textures0 = null; d.grille = null; d.arbresGrille = null; d.json = null;
  }

  vider1(d) {
    if (!d.mesh1) return;
    this.scene.remove(d.mesh1);
    d.mesh1.geometry.dispose(); d.mesh1.material.dispose();
    if (d.photo) { this.secteurs.rendrePhoto(d.photo); d.photo = null; } else d.mesh1.material.map.dispose();
    for (const g of d.mesh1.children) this.jeterLointain(g);
    d.mesh1 = null; d.moyen = 0;
  }

  async charger(d) {
    d.charge = true;
    this.enVol++;
    await this.mer.charge;
    try {
      if (d.leger) {
        const photo = this.secteurs.urlPhoto(d.kx, d.ky);
        const [h, tex] = await Promise.all([d.h || this.secteurs.reliefDalle(d.kx, d.ky, N), this.secteurs.prendrePhoto(photo, (u) => this.loader.loadAsync(u))
          .catch((e) => { this.secteurs.rendrePhoto(photo); throw e; })]);
        if (d.h !== h) d.mer = this.mer.creuser(h, d.o, N, PAS);
        d.h = h; d.photo = photo;
        d.construire = () => this.construire1(d, tex, 1);
        if (d.liberee) { this.secteurs.rendrePhoto(photo); d.photo = null; } else this.file.push(d);
        return;
      }
      if (!d.h) {
        const r = await lireDalle(d.k, "terrain.bin");
        if (!r) throw new Error("terrain.bin absent");
        d.h = decoderTerrain(r);
        d.mer = this.mer.creuser(d.h, d.o, N, PAS);
        amenagerSol(d.k, d.h, d.o, N, PAS);
      }
      // rien d'affiché encore : d'abord le sol léger, sinon un trou reste ouvert jusqu'à ce que le détail soit prêt (sauf sous les pieds du joueur qui attend)
      const niveau = d.niveau === -1 && !(this.patient && d.dist < 750) ? 1 : d.voulu;
      if (niveau === 1) {
        const tex = await this.loader.loadAsync(photoDalle(d.k, true));
        d.parTranches = false;
        d.construire = () => this.construire1(d, tex, niveau);
      } else {
        await this.secteurs.pourDalle(d.k);     // eau, ponts et options du secteur
        // fichier absent : null (lireDalle) ; téléchargement raté : la dalle entière est reprise, sinon elle resterait sans routes ni champs
        const [ortho, json, maisons, arbres, routes, campagne] = await Promise.all([
          this.loader.loadAsync(photoDalle(d.k)).then(reduire),
          jsonDalle(d.k, "dalle.json"),
          TOITS_LIDAR ? null : jsonDalle(d.k, "maisons.json"),
          lireDalle(d.k, "arbres.bin"),
          jsonDalle(d.k, "routes.json"),
          jsonDalle(d.k, "campagne.json"),
        ]);
        const toits = maisons ? null : new Uint16Array(await lireDalle(d.k, "toits.bin"));
        const remarq = this.remarquables.has(d.k)
          ? await jsonDalle(d.k, "remarquables.json") : null;
        const bourg = this.bourgs.has(d.k)
          ? await jsonDalle(d.k, "bourg.json") : null;
        const signal = this.signalisation.has(d.k)
          ? await jsonDalle(d.k, "signalisation.json") : null;
        d.parTranches = true;
        d.construire = () => this.construire0(d, ortho, json, toits, new Float32Array(arbres), maisons, routes, campagne, remarq, bourg, signal);
      }
      if (!d.liberee) this.file.push(d);
    } catch (e) {
      console.warn("dalle", d.k, e);
      setTimeout(() => { d.charge = false; }, 3000);       // nouvel essai un peu plus tard
    } finally {
      this.enVol--;
    }
  }

  // sol détaillé : sommets de toute la dalle partagés, 25 blocs de 200 m, chacun à quatre finesses (4, 8, 20 ou 40 m) ;
  // une jupe sous chaque bord de bloc cache les raccords entre finesses
  solBlocs(d, mat, groupe, liste) {
    const h = d.h, M = 50, nb = (N - 1) / M, pos = new Float32Array((N * N + 2 * (nb + 1) * N) * 3), uv = new Float32Array((pos.length / 3) * 2), nor = new Float32Array(pos.length);
    const H = (i, j) => h[Math.min(Math.max(j, 0), N - 1) * N + Math.min(Math.max(i, 0), N - 1)];
    const poser = (k, i, j, bas) => {
      const x = i * PAS, y = 1000 - j * PAS;
      pos[3 * k] = x; pos[3 * k + 1] = h[j * N + i] - bas; pos[3 * k + 2] = -y;
      uv[2 * k] = x / 1000; uv[2 * k + 1] = y / 1000;
      const gx = (H(i - 1, j) - H(i + 1, j)) / ((Math.min(i + 1, N - 1) - Math.max(i - 1, 0)) * PAS), gz = (H(i, j - 1) - H(i, j + 1)) / ((Math.min(j + 1, N - 1) - Math.max(j - 1, 0)) * PAS);
      const L = Math.hypot(gx, 1, gz); nor[3 * k] = gx / L; nor[3 * k + 1] = 1 / L; nor[3 * k + 2] = gz / L;
    };
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) poser(j * N + i, i, j, 0);
    const bH = N * N, bV = bH + (nb + 1) * N;      // jupes : lignes horizontales puis verticales de la grille de blocs
    for (let b = 0; b <= nb; b++) for (let k = 0; k < N; k++) { poser(bH + b * N + k, k, b * M, 5); poser(bV + b * N + k, b * M, k, 5); }
    const A = { position: new THREE.BufferAttribute(pos, 3), uv: new THREE.BufferAttribute(uv, 2), normal: new THREE.BufferAttribute(nor, 3) };
    const finesses = [[1, 0, 200], [2, 200, 480], [5, 480, 1000], [10, 1000, Infinity]];
    for (let bj = 0; bj < nb; bj++) for (let bi = 0; bi < nb; bi++) {
      const i0 = bi * M, j0 = bj * M;
      let zmin = Infinity, zmax = -Infinity;
      for (let j = j0; j <= j0 + M; j += 5) for (let i = i0; i <= i0 + M; i += 5) { const z = h[j * N + i]; zmin = Math.min(zmin, z); zmax = Math.max(zmax, z); }
      const cx = (i0 + M / 2) * PAS, cz = -(1000 - (j0 + M / 2) * PAS), zm = (zmin + zmax) / 2;
      const boule = new THREE.Sphere(new THREE.Vector3(cx, zm, cz), Math.hypot(BLOC * 0.72, (zmax - zmin) / 2 + 6));
      for (const [pas, min, max] of finesses) {
        const g = new THREE.BufferGeometry();
        for (const c in A) g.setAttribute(c, A[c]);
        g.setIndex(this.indexBloc(bi, bj, pas, M, bH, bV));
        g.boundingSphere = boule;
        g.addEventListener("dispose", () => { g.index = null; });
        const m = new THREE.Mesh(g, mat);
        m.receiveShadow = pas <= 2; m.visible = false; m.matrixAutoUpdate = false;
        groupe.add(m);
        liste.push({ o: m, x: d.o[0] + cx, y: zm, z: -d.o[1] + cz, min, max });
      }
    }
    return A;
  }
  indexBloc(bi, bj, pas, M, bH, bV) {      // les mêmes pour toutes les dalles
    const cle = `${bi},${bj},${pas}`;
    this.index = this.index || new Map();
    if (this.index.has(cle)) return this.index.get(cle);
    const idx = [], i0 = bi * M, j0 = bj * M;
    for (let j = j0; j < j0 + M; j += pas) for (let i = i0; i < i0 + M; i += pas) {
      const a = j * N + i, b = a + pas, c = a + pas * N, e = c + pas;
      idx.push(a, c, b, c, e, b);
    }
    const jupe = (a, b, a2, b2) => idx.push(a, b, a2, b, b2, a2, a, a2, b, b, a2, b2);
    for (let k = 0; k < M; k += pas) {
      for (const q of [0, 1]) {
        const j = (bj + q) * M, i = i0 + k, l = bH + (bj + q) * N; jupe(j * N + i, j * N + i + pas, l + i, l + i + pas);
        const i2 = (bi + q) * M, j2 = j0 + k, l2 = bV + (bi + q) * N; jupe(j2 * N + i2, (j2 + pas) * N + i2, l2 + j2, l2 + j2 + pas);
      }
    }
    const r = new THREE.BufferAttribute(new Uint32Array(idx), 1);
    this.index.set(cle, r);
    return r;
  }
  indexEntier(pas) {      // tout le sol d'une dalle en un seul objet, pour les dalles proches vues de loin
    const M = 50, nb = (N - 1) / M, bH = N * N, bV = bH + (nb + 1) * N, cle = "tout" + pas;
    if (!this.index || !this.index.has(cle)) {
      const L = []; for (let j = 0; j < nb; j++) for (let i = 0; i < nb; i++) L.push(this.indexBloc(i, j, pas, M, bH, bV).array);
      const t = new Uint32Array(L.reduce((n, a) => n + a.length, 0)); let o = 0; for (const a of L) { t.set(a, o); o += a.length; }
      this.index.set(cle, new THREE.BufferAttribute(t, 1));
    }
    return this.index.get(cle);
  }

  // maillage du sol : pas = 1 (4 m) ou 4 (16 m), avec une jupe sur le pourtour (pas de fissures entre niveaux)
  maillageSol(d, pas, jupe) {
    // nœuds retenus : 0, pas, 2 pas… et toujours le dernier (bord partagé avec la voisine)
    const L = [];
    for (let k = 0; k < N - 1; k += pas) L.push(k);
    L.push(N - 1);
    const n = L.length, h = d.h;
    const pos = [], uv = [], idx = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const gi = L[i], gj = L[j];
      const x = gi * PAS, y = 1000 - gj * PAS;
      pos.push(x, h[gj * N + gi], -y);
      uv.push(x / 1000, y / 1000);
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, c = a + n, e = c + 1;
      idx.push(a, c, b, c, e, b);
    }
    // jupe : copie du pourtour, abaissée
    const bord = [];
    for (let i = 0; i < n; i++) bord.push(i);
    for (let j = 1; j < n; j++) bord.push(j * n + n - 1);
    for (let i = n - 2; i >= 0; i--) bord.push((n - 1) * n + i);
    for (let j = n - 2; j > 0; j--) bord.push(j * n);
    bord.push(0);
    const debut = pos.length / 3;
    for (const v of bord) {
      pos.push(pos[3 * v], pos[3 * v + 1] - jupe, pos[3 * v + 2]);
      uv.push(uv[2 * v], uv[2 * v + 1]);
    }
    for (let k = 0; k < bord.length - 1; k++) {
      const a = bord[k], b = bord[k + 1], c = debut + k, e = debut + k + 1;
      idx.push(a, b, c, b, e, c, a, c, b, b, c, e); // double face
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    // normales de la surface seule ; la jupe (double face : elles s'annuleraient) reprend celles du bord
    g.setIndex(idx.slice(0, 6 * (n - 1) * (n - 1)));
    g.computeVertexNormals();
    const nor = g.attributes.normal;
    bord.forEach((v, k) => nor.setXYZ(debut + k, nor.getX(v), nor.getY(v), nor.getZ(v)));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }

  construire1(d, tex, niveau) {
    d.charge = false;
    if (d.liberee) { if (d.photo) { this.secteurs.rendrePhoto(d.photo); d.photo = null; } else tex.dispose(); return; }
    tex.colorSpace = THREE.SRGBColorSpace;
    const photo = d.photo; d.photo = null;
    this.vider1(d);
    d.photo = photo;
    const g = this.maillageSol(d, d.leger ? 5 : 8, 25), mat = matiere({ map: tex, color: SOL, rug: 1 });
    if (d.leger) {       // la photo couvre 5 km ; grain du sol de près
      const uv = g.attributes.uv, a = ((d.kx % 5) + 5) % 5, b = ((d.ky % 5) + 5) % 5;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (a + uv.getX(k)) / 5, (b + uv.getY(k)) / 5);
      tex.anisotropy = this.aniso;
      ajouterDetail(mat, this.noir || (this.noir = Object.assign(new THREE.DataTexture(new Uint8Array(4), 1, 1), { needsUpdate: true })));
    }
    const m = new THREE.Mesh(g, mat);
    m.position.set(d.o[0], 0, -d.o[1]);
    m.receiveShadow = false;
    d.mesh1 = m;
    this.scene.add(m); figer(m);
    this.vider0(d);
    d.niveau = niveau;
  }

  *construire0(d, ortho, json, toits, arbres, maisons = null, routes = null, campagne = null, remarq = null, bourg = null, signal = null) {
    if (d.liberee || d.voulu !== 0) { d.charge = false; ortho.dispose(); return; }
    ortho.colorSpace = THREE.SRGBColorSpace;
    ortho.anisotropy = this.aniso;
    const groupe = new THREE.Group();
    groupe.position.set(d.o[0], 0, -d.o[1]);
    ({ arbres, routes } = degager({ k: d.k, json, routes, arbres, campagne, signal, remarq }));
    const terrain = { hauteur: (x, y) => { const z = this.hauteur(x, y); return Number.isNaN(z) ? 0 : z; }, zmin: 0 };
    const bandes = yield* comblerVoies(routes, json.rues, json.bat, terrain.hauteur);      // voies séparées par de l'herbe : réunies et marquées
    if (bandes.length) { arbres = nettoyerVoies(bandes, { arbres, signal, campagne }); routes = routes.concat(bandes); }
    yield;
    const commande = maisons && (yield* commanderMaisons(json.bat, maisons, terrain, d.o, json.rues, new Set((remarq && remarq.ha) || [])));      // calculées sur un second fil pendant ce qui suit
    yield;
    // sol + routes peintes
    const masque = masqueRoutes(json.rues.concat(bandes.map((r) => ({ nat: "Route à 1 chaussée", l: r.w, p: r.p }))), d.o, 1024);
    yield;
    const hydro = this.hydro && this.hydro.get(d.k);
    const eau = masqueEau(hydro, d.o, 512);
    if (d.mer) d.teintes = teintes(ortho.image);
    const matSol = matiere({ map: ortho, eau: 1, rug: 0.97, color: SOL }), liste = [];
    matSol.userData.dalle = true;
    yield;
    const fosses = masqueFosses(campagne, d.o, 1024, remarq && remarq.pl);
    ajouterDetail(matSol, masque, eau, fosses);
    yield;
    // « pres » : tout ce qui ne se voit que de près ; au-delà de ALLEGE mètres, « loin » le remplace (plus bas)
    const pres = ALLEGE ? new THREE.Group() : groupe; if (ALLEGE) groupe.add(pres);
    const A = this.solBlocs(d, matSol, pres, liste);
    // bâtiments
    yield;
    const { groupe: bats, collisions } = maisons
      ? yield* construireMaisons(commande)
      : construireBatiments(json.bat, terrain, ortho, toits, d.o, json.zt);
    if (!maisons) bats.traverse((o) => { if (o.material) o.material.userData.dalle = true; });
    pres.add(bats);
    // lieux remarquables : monuments, croix, cimetières, mégalithes
    if (remarq) {
      const Rq = construireRemarquables(remarq, terrain, d.o, json.rues);
      groupe.add(Rq.groupe);
      collisions.push(...Rq.collisions);
    }
    if (bourg) { pres.add(construireTrottoirs(bourg, d.o)); d.trottoirs = bourg.t; }
    // index de collision
    d.grille = new Map();
    const obstacle = (b) => {
      for (let gx = Math.floor(b.minx / CASE); gx <= Math.floor(b.maxx / CASE); gx++)
        for (let gy = Math.floor(b.miny / CASE); gy <= Math.floor(b.maxy / CASE); gy++) {
          const k = gx + "," + gy;
          if (!d.grille.has(k)) d.grille.set(k, []);
          d.grille.get(k).push(b);
        }
    };
    yield;
    collisions.forEach(obstacle);
    yield;
    // arbres
    // pas de tronc dans l'eau : on écarte les arbres dont le pied tombe dans le masque d'eau
    if (hydro && (hydro.surfaces.length || hydro.cours.length)) {
      const T = eau.image.width, pix = eau.image.getContext("2d").getImageData(0, 0, T, T).data;
      const garde = [];
      for (let k = 0; k < arbres.length; k += 3) {
        const i = Math.floor((arbres[k] - d.o[0]) * T / 1000), j = Math.floor((1000 - (arbres[k + 1] - d.o[1])) * T / 1000);
        if (i >= 0 && j >= 0 && i < T && j < T && pix[(j * T + i) * 4] > 200) continue;
        garde.push(arbres[k], arbres[k + 1], arbres[k + 2]);
      }
      d.arbresDansEau = arbres.length / 3 - garde.length / 3;
      arbres = new Float32Array(garde);
    }
    // ni tronc à travers le tablier d'un pont
    if (hydro && hydro.ponts.length) {
      const garde = [];
      for (let k = 0; k < arbres.length; k += 3) {
        const x = arbres[k], y = arbres[k + 1];
        const gene = hydro.ponts.some(({ p, l }) => p.some((b, i) => {
          if (!i) return false;
          const a = p[i - 1], dx = b[0] - a[0], dy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
          return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy) < l / 2 + 1.6;
        }));
        if (!gene) garde.push(x, y, arbres[k + 2]);
      }
      arbres = new Float32Array(garde);
    }
    // ni tronc devant un panneau, ni dans une glissière
    if (signal) {
      const gene = [];
      for (const [, x, y, cap] of signal.p || []) { const a = (cap * Math.PI) / 180; gene.push([x + Math.cos(a) * 1.8, y + Math.sin(a) * 1.8, 2.4]); }
      for (const g of signal.g || []) for (const [x, y] of g) gene.push([x, y, 2]);
      const cases = new Map();
      for (const g of gene) { const c = Math.floor(g[0] / 8) + "," + Math.floor(g[1] / 8); if (!cases.has(c)) cases.set(c, []); cases.get(c).push(g); }
      const garde = [];
      for (let k = 0; k < arbres.length; k += 3) {
        const x = arbres[k], y = arbres[k + 1], i = Math.floor(x / 8), j = Math.floor(y / 8);
        let ok = true;
        for (let a = i - 1; a <= i + 1 && ok; a++) for (let b = j - 1; b <= j + 1 && ok; b++) for (const [gx, gy, r] of cases.get(a + "," + b) || []) if (Math.hypot(x - gx, y - gy) < r) { ok = false; break; }
        if (ok) garde.push(x, y, arbres[k + 2]);
      }
      arbres = new Float32Array(garde);
    }
    yield;
    // le pays : troupeaux et objets typiques du département
    const Pays = yield* construireRegion({ dep: this.pays && this.pays(d.o[0] + 500, d.o[1] + 500), camp: campagne, json, routes, arbres, Z: terrain.hauteur, o: d.o, eau, mer: (x, y) => this.dansMer(x, y), cle: d.k, remarq, signal });
    arbres = Pays.arbres; groupe.add(Pays.groupe); Pays.collisions.forEach(obstacle); collisions.push(...Pays.collisions);
    yield;
    const ab = yield* construireArbres(arbres, terrain, d.o, liste);
    // index des troncs (collisions) : rayon au pied comme le tronc dessiné (0,2 m x (1 + h/15))
    d.arbresGrille = new Map();
    for (let k = 0; k < arbres.length; k += 3) {
      const x = arbres[k], y = arbres[k + 1], c = Math.floor(x / CASE) + "," + Math.floor(y / CASE);
      if (!d.arbresGrille.has(c)) d.arbresGrille.set(c, []);
      const q = [x, y, 0.2 * (1 + arbres[k + 2] / 15)], h = arbres[k + 2];
      q.el = { genre: "arbre", x, y, h, o: d.o, seuil: 60000 * (h / 6) ** 3, arbre: () => ab.userData.arbre(k / 3) };
      d.arbresGrille.get(c).push(q);
    }
    ab.traverse((o) => { if (o.geometry) o.geometry.userData.partage = true; });
    (ab.userData.horizon ? pres : groupe).add(ab);
    yield;
    // eau : lacs, rivières, ruisseaux (nappe animée)
    const E = construireEauDalle(d, hydro, eau, masque, N, PAS, this.mer);
    groupe.add(E.groupe);
    d.masques = { eau: eau.image.getContext("2d"), routes: masque.image.getContext("2d"), T: eau.image.width, TR: masque.image.width, fosses: fosses.image };
    yield;
    // campagne : cultures, vignes, bottes, fossés
    pres.add(yield* construireCampagne(campagne, terrain, d.o, liste));
    yield;
    // voies : rubans lisses (matériaux partagés)
    if (routes) {
      pres.add(yield* construireRoutes(routes, d.o));
      const Pi = construirePiste(d.k, d.o); if (Pi.segs.length) pres.add(Pi.groupe);
      // index des rubans : on roule sur la chaussée dessinée, pas sur la grille du sol
      d.cellsChaussee = new Set();
      yield;
      for (const s of Pi.segs) for (let i = Math.floor((Math.min(s[0], s[3]) - s[6]) / CASE); i <= Math.floor((Math.max(s[0], s[3]) + s[6]) / CASE); i++) for (let j = Math.floor((Math.min(s[1], s[4]) - s[6]) / CASE); j <= Math.floor((Math.max(s[1], s[4]) + s[6]) / CASE); j++) {
        const c = i + "," + j; if (!this.chaussees.has(c)) this.chaussees.set(c, []); this.chaussees.get(c).push(s); d.cellsChaussee.add(c);
      }
      let nr = 0;
      for (const r of routes) {
        if (++nr % 25 === 0) yield;
        let demi = r.w / 2; const dz = 0.03 + (r.r || 0) * 0.01;
        let LT = 0, s0 = 0; for (let k = 1; k < r.p.length; k++) LT += Math.hypot(r.p[k][0] - r.p[k - 1][0], r.p[k][1] - r.p[k - 1][1]);
        if (r.rempli) LT = 0;            // bande entre deux voies : plane, sans bombé ni défaut
        const trous = defautsChaussee(r).filter((q) => q[3]);
        for (let k = 0; k < r.p.length - 1; k++) {
          if (r.rempli) demi = Math.max(r.p[k][3], r.p[k + 1][3]);
          const [ax, ay, az] = r.p[k], [bx, by, bz] = r.p[k + 1], lg = Math.hypot(bx - ax, by - ay);
          const D = trous.filter((q) => { const t = Math.max(0, Math.min(1, ((q[0] - ax) * (bx - ax) + (q[1] - ay) * (by - ay)) / (lg * lg || 1))); return Math.hypot(q[0] - ax - t * (bx - ax), q[1] - ay - t * (by - ay)) < demi + 0.5; });
          const seg = [ax, ay, az + dz, bx, by, bz + dz, demi, d.k, r.t === "chemin" ? "gravier" : r.t, s0, lg, LT, r.m, D.length ? D : null, r.rempli ? [r.p[k][5] / demi, r.p[k + 1][5] / demi] : null];
          s0 += lg;
          for (let i = Math.floor((Math.min(ax, bx) - demi) / CASE); i <= Math.floor((Math.max(ax, bx) + demi) / CASE); i++)
            for (let j = Math.floor((Math.min(ay, by) - demi) / CASE); j <= Math.floor((Math.max(ay, by) + demi) / CASE); j++) {
              const c = i + "," + j;
              if (!this.chaussees.has(c)) this.chaussees.set(c, []);
              this.chaussees.get(c).push(seg);
              d.cellsChaussee.add(c);
            }
        }
      }
    }
    yield;
    pres.add(yield* ombresPieds(collisions, (x, y) => { const c = this.chaussee(x, y), z = terrain.hauteur(x, y); return c > z && c < z + 1.5 ? c : z; }, d.o, liste));
    yield;
    // panneaux, marques au sol, glissières, barrières
    let texSignal = null;
    if (signal) {
      const dansBati = (x, y) => (d.grille.get(Math.floor(x / CASE) + "," + Math.floor(y / CASE)) || []).some(({ r }) => {
        let c = false;
        for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
        return c;
      });
      const Sg = construireSignalisation(signal, d.o, { sol: terrain.hauteur, chaussee: (x, y) => this.chaussee(x, y), bati: dansBati }, liste);
      pres.add(Sg.groupe);
      Sg.collisions.forEach(obstacle);
      for (const p of Sg.poteaux) {
        const c = Math.floor(p[0] / CASE) + "," + Math.floor(p[1] / CASE);
        if (!d.arbresGrille.has(c)) d.arbresGrille.set(c, []);
        d.arbresGrille.get(c).push(p);
      }
      texSignal = Sg.texture;
    }
    // ponts
    if (hydro && hydro.pontsConstruits.length) {
      const pts = yield* construirePonts(hydro.pontsConstruits, d.o, { vieux: [...this.vieux.values()].flat(), sol: (x, y) => this.hauteur(x, y), chaussee: (x, y) => this.chaussee(x, y) });
      groupe.add(pts);
    }
    // la même dalle vue de loin : sol d'un seul tenant, maisons en volumes, rubans de route, arbres en un seul lot
    if (ALLEGE) {
      yield;
      const h = d.h, c = 5, L = (v) => Math.min(Math.max(v / PAS, 0), N - 1.001) / c, H = (i, j) => h[j * c * N + i * c];
      const Z = (x, y) => { const u = L(x - d.o[0]), v = L(1000 - y + d.o[1]), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; return a + b < 1 ? H(i, j) + (H(i + 1, j) - H(i, j)) * a + (H(i, j + 1) - H(i, j)) * b : H(i + 1, j + 1) + (H(i, j + 1) - H(i + 1, j + 1)) * (1 - a) + (H(i + 1, j) - H(i + 1, j + 1)) * (1 - b); };
      const loin = yield* construireLointain({ json, maisons, routes: (routes || []).filter((r) => !r.rempli), arbres: [], Z, o: d.o });
      const g = new THREE.BufferGeometry(); for (const q in A) g.setAttribute(q, A[q]);
      g.setIndex(this.indexEntier(c)); g.addEventListener("dispose", () => { g.index = null; });
      let z0 = Infinity, z1 = -Infinity; for (let k = 0; k < h.length; k += 7) { z0 = Math.min(z0, h[k]); z1 = Math.max(z1, h[k]); }
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(500, (z0 + z1) / 2, -500), Math.hypot(708, (z1 - z0) / 2 + 8));
      const mat = matiere({ map: ortho, rug: 1, color: SOL }); mat.userData.dalle = true; loin.add(new THREE.Mesh(g, mat));
      if (ab.userData.horizon) { ab.userData.horizon.geometry.userData.partage = true; loin.add(ab.userData.horizon); }
      pres.visible = loin.visible = false; groupe.add(loin); const m = ALLEGE / Q.facteur;
      for (const [o, min, max] of [[pres, 0, m], [loin, m, Infinity]]) liste.push({ o, x: d.o[0] + 500, y: (z0 + z1) / 2, z: -d.o[1] - 500, demi: 500, min, max });
      yield;
    }
    // textures envoyées une à une, matériaux compilés en arrière-plan : la dalle n'apparaît qu'une fois prête, sans à-coup
    const textures = [ortho, masque, eau, fosses, ...E.textures]; if (texSignal) textures.push(texSignal);
    if (this.rendu) {
      for (const x of textures) { yield; this.rendu.initTexture(x); }
      yield;
      let pret = false;
      this.rendu.compileAsync(groupe, this.camera, this.scene).catch(() => {}).then(() => { pret = true; });
      for (const t0 = performance.now(); !pret && performance.now() - t0 < 15000;) yield "attendre";
    }
    d.charge = false;
    if (d.liberee || d.voulu !== 0) { d.groupe0 = groupe; d.textures0 = textures; this.vider0(d); return; }      // le joueur est reparti entre-temps
    this.vider0(d);
    d.groupe0 = groupe;
    for (const o of bats.children) if (o.userData.arete) liste.push({ o, x: d.o[0] + o.userData.arete[0], y: o.userData.arete[1], z: -d.o[1] + o.userData.arete[2], min: 0, max: o.userData.arete[3] || 60 });
    d.suivi = suivre(liste);
    d.herbe = null;
    d.textures0 = [ortho, masque, eau, fosses, ...E.textures];
    if (texSignal) d.textures0.push(texSignal);
    d.json = json;
    d.nbBat = json.bat.length;
    this.scene.add(groupe);
    figer(groupe);   // rien n'y bouge : positions calculées une fois pour toutes
    this.vider1(d);
    d.niveau = 0;
  }
}
