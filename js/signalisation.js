// Panneaux, balises, bornes, marques au sol, glissières et barrières (outils/signalisation.py → signalisation.json).
// Tout est dessiné par le code ; une seule planche commune pour les symboles, une petite par dalle pour les noms.
// Par bloc de 200 m : quelques maillages fusionnés, masqués au-delà d'une certaine distance.
import * as THREE from "../vendor/three.module.min.js";
import { Q, BLOC, matiere } from "./rendu.js";

const ROUGE = "#c1121c", BLEU = "#1d4f9c", BLANC = "#f3f3ee", JAUNE = "#f2c21a", NOIR = "#15161a", GRIS = "#8d9295";
const POLICE = "'Arial Narrow','Liberation Sans Narrow','DejaVu Sans Condensed',Arial,sans-serif";

// ------------------------------------------------------------------ planche des symboles (cases de 256)
const polygone = (g, pts, r) => {      // coins arrondis
  g.beginPath();
  pts.forEach((p, k) => { const a = pts[(k + pts.length - 1) % pts.length], m = [(a[0] + p[0]) / 2, (a[1] + p[1]) / 2], n = pts[(k + 1) % pts.length]; if (!k) g.moveTo(...m); g.arcTo(p[0], p[1], n[0], n[1], r); });
  g.closePath(); g.fill();
};
const TRI = [[128, 14], [250, 226], [6, 226]], INV = TRI.map(([x, y]) => [x, 240 - y]);
const homothetie = (P, k) => { const c = P.reduce((s, p) => [s[0] + p[0] / P.length, s[1] + p[1] / P.length], [0, 0]); return P.map(([x, y]) => [c[0] + (x - c[0]) * k, c[1] + (y - c[1]) * k]); };
const triangle = (P) => (g) => { g.fillStyle = BLANC; polygone(g, P, 18); g.fillStyle = ROUGE; polygone(g, homothetie(P, 0.95), 16); g.fillStyle = BLANC; polygone(g, homothetie(P, 0.64), 6); g.fillStyle = g.strokeStyle = NOIR; };
const disque = (c) => (g) => { g.fillStyle = BLANC; g.beginPath(); g.arc(128, 128, 122, 0, 7); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(128, 128, 115, 0, 7); g.fill(); };
const carre = (c) => (g) => { g.fillStyle = BLANC; polygone(g, [[8, 8], [248, 8], [248, 248], [8, 248]], 16); g.fillStyle = c; polygone(g, [[16, 16], [240, 16], [240, 240], [16, 240]], 12); };
const OCTO = Array.from({ length: 8 }, (_, k) => { const a = (k + 0.5) * Math.PI / 4; return [128 + 130 * Math.cos(a), 128 + 130 * Math.sin(a)]; });
const trait = (g, l, ...P) => { g.lineWidth = l; g.lineJoin = g.lineCap = "round"; g.beginPath(); P.forEach((p, k) => (k ? g.lineTo(...p) : g.moveTo(...p))); g.stroke(); };
const fleche = (g, x, y, a, t) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(t, 0); g.lineTo(-t * 0.7, -t); g.lineTo(-t * 0.7, t); g.fill(); g.restore(); };
const pieton = (g, x, y, e) => {
  g.save(); g.translate(x, y); g.scale(e, e); g.beginPath(); g.arc(0, -40, 9, 0, 7); g.fill();
  trait(g, 13, [0, -24], [-2, 6]); trait(g, 9, [-2, 6], [14, 24], [18, 44]); trait(g, 9, [-2, 6], [-12, 26], [-24, 42]); trait(g, 7, [0, -22], [16, -8], [24, 2]); trait(g, 7, [0, -22], [-14, -8], [-18, 6]);
  g.restore();
};
const miroir = (f) => (g) => { g.save(); g.translate(256, 0); g.scale(-1, 1); f(g); g.restore(); };
const danger = triangle(TRI);
const virage = (g) => { danger(g); trait(g, 17, [112, 206], [112, 166], [138, 146]); fleche(g, 150, 137, -0.65, 19); };
const lacets = (g) => { danger(g); trait(g, 15, [114, 208], [114, 186], [142, 166], [142, 146], [128, 134]); fleche(g, 122, 126, -2.3, 14); };
const chevron = (g) => { g.fillStyle = BLANC; g.fillRect(6, 6, 244, 244); g.fillStyle = BLEU; g.fillRect(14, 14, 228, 228); g.fillStyle = BLANC; g.beginPath(); g.moveTo(70, 28); g.lineTo(122, 28); g.lineTo(198, 128); g.lineTo(122, 228); g.lineTo(70, 228); g.lineTo(146, 128); g.fill(); };
const CASES = {
  AB3a: triangle(INV),
  AB4: (g) => { g.fillStyle = BLANC; polygone(g, OCTO, 4); g.fillStyle = ROUGE; polygone(g, homothetie(OCTO, 0.94), 4); g.fillStyle = BLANC; g.font = `bold 92px ${POLICE}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("STOP", 128, 133, 204); },
  AB2: (g) => { danger(g); g.fillRect(119, 100, 18, 106); trait(g, 9, [92, 162], [164, 162]); fleche(g, 128, 98, -Math.PI / 2, 19); },
  AB25: (g) => { danger(g); for (let k = 0; k < 3; k++) { const a = k * 2.094 - 1.2; g.lineWidth = 12; g.beginPath(); g.arc(128, 162, 28, a, a + 1.35); g.stroke(); fleche(g, 128 + 28 * Math.cos(a - 0.12), 162 + 28 * Math.sin(a - 0.12), a - Math.PI / 2 - 0.1, 13); } },
  "B21-1": (g) => { disque(BLEU)(g); g.fillStyle = BLANC; g.fillRect(44, 112, 100, 32); fleche(g, 168, 128, 0, 50); },
  B1: (g) => { disque(ROUGE)(g); g.fillStyle = BLANC; g.fillRect(42, 106, 172, 44); },
  C12: (g) => { carre(BLEU)(g); g.fillStyle = BLANC; g.fillRect(110, 92, 36, 128); fleche(g, 128, 82, -Math.PI / 2, 46); },
  C20a: (g) => { carre(BLEU)(g); g.fillStyle = BLANC; polygone(g, homothetie(TRI, 0.86), 6); g.fillStyle = g.strokeStyle = NOIR; pieton(g, 128, 150, 1.12); for (let k = 0; k < 5; k++) g.fillRect(62 + k * 28, 199, 16, 10); },
  A13a: (g) => { danger(g); pieton(g, 108, 164, 0.86); pieton(g, 148, 170, 0.72); },
  A1a: virage, A1b: miroir(virage), A1c: miroir(lacets), A1d: lacets, J4d: chevron, J4g: miroir(chevron),
  dosTri: (g) => { g.fillStyle = GRIS; polygone(g, TRI, 18); }, dosInv: (g) => { g.fillStyle = GRIS; polygone(g, INV, 18); },
  dosRond: (g) => { g.fillStyle = GRIS; g.beginPath(); g.arc(128, 128, 122, 0, 7); g.fill(); }, dosOcto: (g) => { g.fillStyle = GRIS; polygone(g, OCTO, 4); }, dosCarre: (g) => { g.fillStyle = GRIS; polygone(g, [[6, 6], [250, 6], [250, 250], [6, 250]], 14); },
};
const NOMS = Object.keys(CASES), COL = 8, RANGS = 4;
// code : [dos, taille en m]
const FORMES = { AB3a: ["dosInv", 1], AB4: ["dosOcto", 0.8], AB2: ["dosTri", 1], AB25: ["dosTri", 1], "B21-1": ["dosRond", 0.65], B1: ["dosRond", 0.85], C12: ["dosCarre", 0.7], C20a: ["dosCarre", 0.7], A13a: ["dosTri", 1], A1a: ["dosTri", 1], A1b: ["dosTri", 1], A1c: ["dosTri", 1], A1d: ["dosTri", 1] };

function toile(l, h) { const c = document.createElement("canvas"); c.width = l; c.height = h; return c; }
function texture(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
// retour de lumière des films rétroréfléchissants : le panneau reste lisible la nuit
const panneau = (t) => matiere({ map: t, alphaTest: 0.5, rug: 0.42, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.07 });
let MATS = null;
function materiaux() {
  if (MATS) return MATS;
  const e = Q.rang ? 1 : 0.5, c = toile(256 * COL * e, 256 * RANGS * e), g = c.getContext("2d");
  NOMS.forEach((n, k) => { g.save(); g.scale(e, e); g.translate((k % COL) * 256, Math.floor(k / COL) * 256); g.beginPath(); g.rect(0, 0, 256, 256); g.clip(); CASES[n](g); g.restore(); });
  return (MATS = {
    gen: panneau(texture(c)),
    metal: matiere({ vertexColors: true, side: THREE.DoubleSide, rug: 0.5, metal: 0.55, patine: 0.35 }),
    peint: matiere({ vertexColors: true, side: THREE.DoubleSide, rug: 0.62, patine: 0.25 }),
    marque: matiere({ color: 0xd4d3ca, eau: 2, rug: 0.75, patine: 0.5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -14 }),
  });
}
const uvCase = (n) => { const k = NOMS.indexOf(n), x = k % COL, y = Math.floor(k / COL), m = 0.004; return [(x + m) / COL, 1 - (y + 1 - m) / RANGS, (x + 1 - m) / COL, 1 - (y + m) / RANGS]; };

// ------------------------------------------------------------------ planche des noms d'une dalle
class Noms {
  constructor() { this.l = []; this.cles = new Map(); }
  poser(cle, dessin) {                 // une demi-case de 512 x 128
    if (!this.cles.has(cle)) { this.cles.set(cle, this.l.length); this.l.push(dessin); }
    return this.cles.get(cle);
  }
  finir() {
    this.rangs = Math.max(1, Math.ceil(this.l.length / 2));
    const e = Q.rang ? 1 : 0.5, c = toile(1024 * e, 128 * this.rangs * e), g = c.getContext("2d");
    g.textBaseline = "middle";
    this.l.forEach((f, k) => { g.save(); g.scale(e, e); g.translate((k % 2) * 512, (k >> 1) * 128); g.beginPath(); g.rect(0, 0, 512, 128); g.clip(); f(g); g.restore(); });
    return texture(c);
  }
  uv(k) { const x = k % 2, y = k >> 1; return [x / 2 + 0.001, 1 - (y + 0.99) / this.rangs, x / 2 + 0.499, 1 - (y + 0.01) / this.rangs]; }
}
const cadre = (g, fond, bord, e = 9) => { g.fillStyle = bord; polygone(g, [[2, 2], [510, 2], [510, 126], [2, 126]], 14); g.fillStyle = fond; polygone(g, [[2 + e, 2 + e], [510 - e, 2 + e], [510 - e, 126 - e], [2 + e, 126 - e]], 8); };
const ecrire = (g, t, x, y, taille, max, align = "center", gras = "bold") => { g.font = `${gras} ${taille}px ${POLICE}`; g.textAlign = align; g.fillText(t, x, y, max); };
const DESSINS = {
  EB10: (n) => (g) => { cadre(g, BLANC, ROUGE, 13); g.fillStyle = NOIR; ecrire(g, n, 256, 67, 66, 456); },
  EB20: (n) => (g) => { cadre(g, BLANC, NOIR, 6); g.fillStyle = NOIR; ecrire(g, n, 256, 67, 66, 456); g.strokeStyle = ROUGE; g.lineCap = "butt"; g.lineWidth = 15; g.beginPath(); g.moveTo(8, 122); g.lineTo(504, 6); g.stroke(); },
  route: (n) => (g) => { const N = n[0] === "N" || n[0] === "A"; cadre(g, N ? ROUGE : JAUNE, N ? BLANC : NOIR, 8); g.fillStyle = N ? BLANC : NOIR; ecrire(g, n, 256, 68, 92, 440); },
  dos: () => (g) => { g.fillStyle = GRIS; polygone(g, [[2, 2], [510, 2], [510, 126], [2, 126]], 14); },
  D21: (n, km, num, droite) => (g) => {
    const P = droite ? [[3, 3], [452, 3], [509, 64], [452, 125], [3, 125]] : [[509, 3], [60, 3], [3, 64], [60, 125], [509, 125]];
    g.fillStyle = NOIR; polygone(g, P, 8); g.fillStyle = BLANC; polygone(g, homothetie(P, 0.965), 7);
    const x = droite ? 16 : 76, N = num[0] === "N";
    g.fillStyle = N ? ROUGE : JAUNE; g.fillRect(x, 14, 104, 34); g.fillStyle = N ? BLANC : NOIR; ecrire(g, num, x + 52, 32, 30, 96);
    g.fillStyle = NOIR; ecrire(g, n, x + 2, 84, 52, 330, "left"); ecrire(g, String(km), x + 418, 84, 50, 80, "right");
  },
};

// ------------------------------------------------------------------ géométrie (repère de la dalle : x est, y haut, z sud)
class Seau {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; }
  face(A, B, C, D, uv, col) {          // quadrilatère, normale (B-A) x (D-A)
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [D[0] - A[0], D[1] - A[1], D[2] - A[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], L = Math.hypot(...n) || 1;
    for (const q of [A, B, C, A, C, D]) { this.p.push(...q); this.n.push(n[0] / L, n[1] / L, n[2] / L); if (col) this.c.push(col.r, col.g, col.b); }
    const [a, b, c, d] = uv || [0, 0, 1, 1];
    this.uv.push(a, b, c, b, c, d, a, b, c, d, a, d);
  }
  // pavé : centre du bas c, axes horizontaux e (unitaire, le long) et sa perpendiculaire ; pente = dénivelé le long de e
  pave(c, e, l, h, p, col, pente = 0) {
    const a = [e[0] * l / 2, pente / 2, e[2] * l / 2], b = [-e[2] * p / 2, 0, e[0] * p / 2];
    const P = (i, j, k) => [c[0] + a[0] * i + b[0] * j, c[1] + a[1] * i + k * h, c[2] + a[2] * i + b[2] * j];
    this.face(P(-1, 1, 0), P(1, 1, 0), P(1, 1, 1), P(-1, 1, 1), null, col); this.face(P(1, -1, 0), P(-1, -1, 0), P(-1, -1, 1), P(1, -1, 1), null, col);
    this.face(P(1, 1, 0), P(1, -1, 0), P(1, -1, 1), P(1, 1, 1), null, col); this.face(P(-1, -1, 0), P(-1, 1, 0), P(-1, 1, 1), P(-1, -1, 1), null, col);
    this.face(P(-1, 1, 1), P(1, 1, 1), P(1, -1, 1), P(-1, -1, 1), null, col);
  }
  maillage(mat, couleur) {
    const g = new THREE.BufferGeometry(), A = (v, k) => new THREE.Float32BufferAttribute(v, k);
    g.setAttribute("position", A(this.p, 3)); g.setAttribute("normal", A(this.n, 3)); g.setAttribute("uv", A(this.uv, 2));
    if (couleur) g.setAttribute("color", A(this.c, 3));
    g.computeBoundingSphere();
    return new THREE.Mesh(g, mat);
  }
}
const C = (h) => new THREE.Color(h);
const ZINC = C(0x9da2a4), RAIL = C(0xaeb3b5), CBLANC = C(0xe6e5de), CROUGE = C(0xb0141d), CJAUNE = C(0xe2b01c), VILLE = C(0x33413a);
// profil en W d'une glissière : [écart vers la route, hauteur]
const PROFIL = [[0.00, 0.44], [0.075, 0.48], [0.075, 0.53], [0.01, 0.575], [0.01, 0.615], [0.075, 0.66], [0.075, 0.71], [0.00, 0.75]];
const DISTANCES = { gen: 280, txt: 280, metal: 240, peint: 200, marque: 170, rail: 420 };

// S : données de la dalle ; o : coin ; sol(x, y) : altitude ; chaussee(x, y) : altitude du ruban ou NaN ; bati(x, y) : dans un bâtiment ?
export function construireSignalisation(S, o, { sol, chaussee, bati }, liste) {
  const M = materiaux(), groupe = new THREE.Group(), blocs = new Map(), noms = new Noms(), collisions = [], poteaux = [], enAttente = [];
  const seau = (x, y, genre) => {
    const i = Math.min(4, Math.max(0, Math.floor((x - o[0]) / BLOC))), j = Math.min(4, Math.max(0, Math.floor((y - o[1]) / BLOC))), k = `${genre}|${i}|${j}`;
    if (!blocs.has(k)) blocs.set(k, new Seau());
    const s = blocs.get(k);
    if (morceaux && !morceaux.has(s)) morceaux.set(s, s.p.length);
    return s;
  };
  // élément cassable (casse.js) : ses sommets dans chaque maillage commun, l'énergie (J) qui l'arrache
  let elc = null, morceaux = null;
  const ouvrir = (genre, x, y, seuil) => { elc = { genre, x, y, z: sol(x, y), o, seuil, morceaux: [] }; morceaux = new Map(); };
  const fermer = () => { for (const [s, d] of morceaux) if (s.p.length > d) elc.morceaux.push({ s, d, f: s.p.length }); elc = morceaux = null; };
  const planter = (x, y, r) => { const q = [x, y, r]; q.el = elc; poteaux.push(q); };
  const L = (x, y, z) => [x - o[0], z, o[1] - y];
  // plaque verticale : centre, face tournée vers f, largeur, hauteur
  const plaque = (s, x, y, z, f, l, h, uv) => { const u = [-f[1] * l / 2, f[0] * l / 2]; s.face(L(x - u[0], y - u[1], z - h / 2), L(x + u[0], y + u[1], z - h / 2), L(x + u[0], y + u[1], z + h / 2), L(x - u[0], y - u[1], z + h / 2), uv); };
  const nom = (x, y, z, f, l, h, genre, ...a) => { const k = noms.poser(genre + "|" + a.join("|"), DESSINS[genre](...a)); const el = elc; enAttente.push(() => { elc = el; morceaux = new Map(); plaque(seau(x, y, "txt"), x, y, z, f, l, h, noms.uv(k)); fermer(); }); };
  const symbole = (x, y, z, f, t, code, dos) => {
    plaque(seau(x, y, "gen"), x, y, z, f, t, t, uvCase(code));
    plaque(seau(x, y, "gen"), x - f[0] * 0.02, y - f[1] * 0.02, z, [-f[0], -f[1]], t, t, uvCase(dos));
  };
  const poteau = (x, y, z, h, f) => seau(x, y, "metal").pave(L(x, y, z - 0.3), [-f[1], 0, -f[0]], 0.08, h + 0.3, 0.04, ZINC);
  const boite = (x, y, e, l, p, faite) => {      // obstacle rectangulaire
    const a = [e[0] * l / 2, e[1] * l / 2], b = [-e[1] * p / 2, e[0] * p / 2];
    const r = [[x - a[0] - b[0], y - a[1] - b[1]], [x + a[0] - b[0], y + a[1] - b[1]], [x + a[0] + b[0], y + a[1] + b[1]], [x - a[0] + b[0], y - a[1] + b[1]]];
    const X = r.map((q) => q[0]), Y = r.map((q) => q[1]);
    collisions.push({ r, faite, el: elc, minx: Math.min(...X), maxx: Math.max(...X), miny: Math.min(...Y), maxy: Math.max(...Y) });
  };
  const libre = (x, y) => Number.isNaN(chaussee(x, y)) && !bati(x, y);

  for (const [code, x0, y0, cap, ville, ...txt] of S.p || []) {
    const a = (cap * Math.PI) / 180, f = [Math.cos(a), Math.sin(a)], u = [-f[1], f[0]];
    // place libre la plus proche, en travers de la route (rues élargies ou resserrées, murs)
    let x, y, ok = false;
    for (const e of [0, 0.35, -0.35, 0.7, -0.6, 1.1, 1.5, 2, 2.6]) { x = x0 + u[0] * e; y = y0 + u[1] * e; if (code === "B21-1" || libre(x, y)) { ok = true; break; } }
    if (!ok) continue;
    const z = sol(x, y), bas = ville ? 2.2 : 1.15;
    ouvrir(code === "borne" ? "borne" : "panneau", x, y, code === "borne" ? 9000 : code === "J3" || code === "J4" || code === "B21-1" ? 500 : 1500);
    if (code === "EB10" || code === "EB20") {
      const zc = z + (ville ? 1.9 : 1.5);
      nom(x, y, zc, f, 1.9, 0.48, code, txt[0]);
      nom(x - f[0] * 0.02, y - f[1] * 0.02, zc, [-f[0], -f[1]], 1.9, 0.48, "dos");
      if (txt[1]) { nom(x, y, zc + 0.39, f, 0.72, 0.24, "route", txt[1]); nom(x - f[0] * 0.02, y - f[1] * 0.02, zc + 0.39, [-f[0], -f[1]], 0.72, 0.24, "dos"); }
      for (const q of [-0.62, 0.62]) { const px = x + u[0] * q - f[0] * 0.05, py = y + u[1] * q - f[1] * 0.05; poteau(px, py, z, zc - z + 0.22, f); planter(px, py, 0.05); }
    } else if (code === "D21") {
      const n = Math.floor(txt.length / 4), zb = z + (ville ? 2.25 : 1.5);
      for (let k = 0; k < n; k++) {
        const [t, km, c, num] = txt.slice(4 * k, 4 * k + 4), b = (c * Math.PI) / 180, d = [Math.cos(b), Math.sin(b)], g = [d[1], -d[0]];
        const cx = x + d[0] * 0.62, cy = y + d[1] * 0.62, zc = zb + (n - 1 - k) * 0.44;
        nom(cx + g[0] * 0.05, cy + g[1] * 0.05, zc, g, 1.64, 0.41, "D21", t, km, num, true);
        nom(cx - g[0] * 0.05, cy - g[1] * 0.05, zc, [-g[0], -g[1]], 1.64, 0.41, "D21", t, km, num, false);
      }
      seau(x, y, "metal").pave(L(x, y, z - 0.3), [1, 0, 0], 0.08, zb - z + n * 0.44 + 0.12, 0.08, ZINC); planter(x, y, 0.06);
    } else if (code === "J4") {
      const zc = z + 1.0;
      symbole(x, y, zc, f, 0.62, "J4" + txt[0], "J4" + (txt[0] === "g" ? "d" : "g"));
      poteau(x - f[0] * 0.01, y - f[1] * 0.01, z, 0.75, f); planter(x, y, 0.05);
    } else if (code === "J3") {
      const s = seau(x, y, "peint"), e = [u[0], 0, -u[1]];
      s.pave(L(x, y, z - 0.1), e, 0.12, 0.8, 0.12, CBLANC); s.pave(L(x, y, z + 0.7), e, 0.125, 0.16, 0.125, CROUGE); s.pave(L(x, y, z + 0.86), e, 0.12, 0.14, 0.12, CBLANC); planter(x, y, 0.06);
    } else if (code === "borne") {     // face vers la route (à gauche de qui roule)
      const s = seau(x, y, "peint"), e = [u[0], 0, -u[1]], col = txt[0][0] === "N" ? CROUGE : CJAUNE;
      s.pave(L(x, y, z - 0.1), e, 0.24, 0.6, 0.42, CBLANC);
      for (const [l, zz, h] of [[0.42, 0.5, 0.09], [0.36, 0.59, 0.07], [0.24, 0.66, 0.045]]) s.pave(L(x, y, z + zz), e, 0.24, h, l, col);
      for (const q of [1, -1]) nom(x + f[0] * q * 0.215, y + f[1] * q * 0.215, z + 0.32, [f[0] * q, f[1] * q], 0.2, 0.09, "route", txt[0]);
      boite(x, y, [u[0], u[1]], 0.24, 0.42, z + 0.7);
    } else if (FORMES[code]) {
      const [dos, t] = FORMES[code], h = code === "B21-1" ? 0.75 : bas;
      symbole(x, y, z + h + t / 2, f, t, code, dos);
      poteau(x - f[0] * 0.05, y - f[1] * 0.05, z, h + t * 0.85, f);
      planter(x, y, 0.05);
    }
    fermer();
  }

  for (const [genre, x, y, cap, w] of S.m || []) {
    const a = (cap * Math.PI) / 180, d = [Math.cos(a), Math.sin(a)], u = [-d[1], d[0]], s = seau(x, y, "marque");
    const rect = (lat, larg, prof) => {    // lat : vers la droite de qui arrive
      const P = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const px = x + u[0] * (lat + i * larg / 2) + d[0] * j * prof / 2, py = y + u[1] * (lat + i * larg / 2) + d[1] * j * prof / 2; return [px, py, chaussee(px, py)]; });
      if (P.some((q) => Number.isNaN(q[2]))) return;
      s.face(...P.map(([px, py, z]) => L(px, py, z + 0.012)));
    };
    if (genre === "stop") { const n = Math.max(1, Math.round((w / 2 - 0.3) / 0.6)), l = (w / 2 - 0.3) / n; for (let k = 0; k < n; k++) rect(0.1 + l * (k + 0.5), l, 0.5); }
    else if (genre === "cedez") for (let e = 0.3; e < w / 2 - 0.15; e += 1) rect(e + 0.05, 0.5, 0.5);
    else for (let e = -w / 2 + 0.5; e < w / 2 - 0.2; e += 1.05) rect(e, 0.5, 2.6);
  }

  for (const [genre, x, y, cap, l] of S.b || []) {
    const a = (cap * Math.PI) / 180, d = [Math.cos(a), Math.sin(a)], z = sol(x, y);
    if (genre === "ville") {               // croix de Saint-André, le long du trottoir
      if (!libre(x, y)) continue;
      ouvrir("barriere", x, y, 3000);
      const s = seau(x, y, "metal"), e = [d[0], 0, -d[1]], P = (t, h) => L(x + d[0] * t, y + d[1] * t, z + h);
      for (const t of [-l / 2, l / 2]) s.pave(P(t, -0.1), e, 0.06, 1.12, 0.06, VILLE);
      s.pave(P(0, 0.93), e, l, 0.05, 0.05, VILLE); s.pave(P(0, 0.16), e, l, 0.04, 0.04, VILLE);
      for (const q of [1, -1]) s.pave(P(0, 0.54), e, l, 0.035, 0.03, VILLE, q * 0.74);
      boite(x, y, d, l, 0.12, z + 1); fermer();
    } else {                               // barrière tournante d'un chemin fermé aux voitures
      ouvrir("barriere", x, y, 5000);
      const u = [-d[1], d[0]], e = [u[0], 0, -u[1]], s = seau(x, y, "peint"), P = (t, h) => L(x + u[0] * t, y + u[1] * t, h);
      const z1 = sol(x - u[0] * l / 2, y - u[1] * l / 2), z2 = sol(x + u[0] * l / 2, y + u[1] * l / 2), n = Math.max(4, Math.round(l / 0.5));
      for (const [t, zz] of [[-l / 2, z1], [l / 2, z2]]) s.pave(P(t, zz - 0.2), e, 0.13, 1.3, 0.13, CBLANC);
      for (let k = 0; k < n; k++) { const t = (k + 0.5) / n; s.pave(P((t - 0.5) * l, z1 + (z2 - z1) * t + 0.88), e, l / n, 0.09, 0.09, k % 2 ? CBLANC : CROUGE, (z2 - z1) / n); }
      boite(x, y, u, l, 0.2, Math.max(z1, z2) + 1); fermer();
    }
  }

  // glissières : la route est à gauche du tracé
  for (const G of S.g || []) {
    const P = G.map(([x, y]) => [x, y, sol(x, y)]);
    const N = P.map((_, k) => { const a = P[Math.max(k - 1, 0)], b = P[Math.min(k + 1, P.length - 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
    for (let k = 0; k < P.length - 1; k++) {
      const A = P[k], B = P[k + 1], mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2, l = Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (l > 14 || bati(mx, my) || !Number.isNaN(chaussee(mx, my))) continue;
      ouvrir("glissiere", mx, my, 250000);
      const s = seau(mx, my, "rail"), d = [(B[0] - A[0]) / l, (B[1] - A[1]) / l];
      for (let q = 0; q < PROFIL.length - 1; q++) {
        const [e0, h0] = PROFIL[q], [e1, h1] = PROFIL[q + 1];
        s.face(L(A[0] + N[k][0] * e0, A[1] + N[k][1] * e0, A[2] + h0), L(B[0] + N[k + 1][0] * e0, B[1] + N[k + 1][1] * e0, B[2] + h0),
          L(B[0] + N[k + 1][0] * e1, B[1] + N[k + 1][1] * e1, B[2] + h1), L(A[0] + N[k][0] * e1, A[1] + N[k][1] * e1, A[2] + h1), null, RAIL);
      }
      const n = Math.max(1, Math.round(l / 4));
      for (let q = 0; q < n; q++) { const t = (q + 0.25) / n, x = A[0] + (B[0] - A[0]) * t - N[k][0] * 0.05, y = A[1] + (B[1] - A[1]) * t - N[k][1] * 0.05; s.pave(L(x, y, A[2] + (B[2] - A[2]) * t - 0.4), [d[0], 0, -d[1]], 0.06, 1.1, 0.1, ZINC); }
      boite(mx, my, d, l, 0.16, (A[2] + B[2]) / 2 + 0.75); fermer();
    }
  }

  let tex = null, matTxt = null;
  if (enAttente.length) { tex = noms.finir(); enAttente.forEach((f) => f()); matTxt = panneau(tex); matTxt.userData.dalle = true; }
  for (const [k, s] of blocs) {
    if (!s.p.length) continue;
    const [genre, i, j] = k.split("|"), m = s.maillage(genre === "txt" ? matTxt : M[genre === "rail" ? "metal" : genre], ["metal", "peint", "rail"].includes(genre));
    s.maille = m; s.p = s.n = s.uv = s.c = null;      // les éléments cassables retrouvent leurs sommets par s.maille
    m.castShadow = genre !== "marque"; m.receiveShadow = true; m.visible = false; m.matrixAutoUpdate = false;
    if (genre === "marque") m.renderOrder = 2;
    groupe.add(m);
    liste.push({ o: m, x: o[0] + (+i + 0.5) * BLOC, y: m.geometry.boundingSphere.center.y, z: -(o[1] + (+j + 0.5) * BLOC), min: 0, max: DISTANCES[genre] });
  }
  return { groupe, collisions, poteaux, texture: tex };
}
