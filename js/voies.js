// Routes à voies séparées : l'espace entre deux rubans parallèles (herbe, terre-plein étroit) devient de la chaussée marquée en blanc.
// Calculé au chargement d'une dalle à partir de routes.json : rien à refaire dans les données. Rend des rubans « remplis » pour routes.js :
// p = [x, y, z, demi-largeur gauche, demi-largeur droite, dévers : hauteur du bord gauche au-dessus de l'axe], m = "axe" (double ligne) ou "zebra" (hachures).
const CASE = 20, PAS = 3, CHEVAUCHE = 0.35;
// écart comblé au plus, selon la nature des deux voies (terre-plein d'une route à deux chaussées : plus large)
const DOUBLES = new Set(["Route à 2 chaussées", "Type autoroutier"]), ECART = { double: 14, simple: 5, bretelle: 2.5 };

const semer = (P) => { const R = []; for (let k = 1; k < P.length; k++) { const a = P[k - 1], b = P[k], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / PAS)); for (let q = k === 1 ? 0 : 1; q <= n; q++) R.push([a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n, a[2] + (b[2] - a[2]) * q / n, (b[0] - a[0]) / (L || 1), (b[1] - a[1]) / (L || 1), k, q / n]); } return R; };
function grille(segs, marge) {
  const G = new Map();
  for (const s of segs) for (let i = Math.floor((Math.min(s.ax, s.bx) - marge) / CASE); i <= Math.floor((Math.max(s.ax, s.bx) + marge) / CASE); i++) for (let j = Math.floor((Math.min(s.ay, s.by) - marge) / CASE); j <= Math.floor((Math.max(s.ay, s.by) + marge) / CASE); j++) { const c = i + "," + j; if (!G.has(c)) G.set(c, []); G.get(c).push(s); }
  return (x, y) => G.get(Math.floor(x / CASE) + "," + Math.floor(y / CASE)) || [];
}
const demiEn = (p, q, t, cote, demi) => { const k = cote > 0 ? 3 : 4; return p.length > k ? p[k] + ((q[k] ?? p[k]) - p[k]) * t : demi; };

export function* comblerVoies(routes, rues, bat = [], sol = null) {
  const R = (routes || []).filter((r) => r.t === "goudron" && r.p.length > 1 && r.w >= 2.4), segs = [];
  R.forEach((r, n) => { for (let k = 1; k < r.p.length; k++) { const [ax, ay] = r.p[k - 1], [bx, by] = r.p[k], L = Math.hypot(bx - ax, by - ay); if (L > 0.05) segs.push({ r, n, k, ax, ay, bx, by, L, ux: (bx - ax) / L, uy: (by - ay) / L }); } });
  if (segs.length < 2) return [];
  const pres = grille(segs, 2);
  // nature de chaque ruban : celle de la rue dont il suit l'axe
  const sr = []; for (const q of rues || []) if (/chaussée|autorout|Bretelle|Rond/.test(q.nat)) for (let k = 1; k < q.p.length; k++) sr.push({ nat: q.nat, ax: q.p[k - 1][0], ay: q.p[k - 1][1], bx: q.p[k][0], by: q.p[k][1] });
  const rue = grille(sr, 3), nat = R.map((r) => {
    const a = r.p[(r.p.length - 1) >> 1], b = r.p[((r.p.length - 1) >> 1) + 1] || a, x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; let m = 3, n = "";
    for (const s of rue(x, y)) { const dx = s.bx - s.ax, dy = s.by - s.ay, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (y - s.ay) * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(x - s.ax - t * dx, y - s.ay - t * dy); if (d < m) { m = d; n = s.nat; } }
    return n;
  });
  const murs = new Map(); for (const b of bat) { const P = b.r || []; for (let i = 0; i < P.length; i++) for (let a = P[i], z = P[(i + 1) % P.length], n = Math.ceil(Math.hypot(z[0] - a[0], z[1] - a[1]) / 2) || 1, t = 0; t < n; t++) { const q = [a[0] + (z[0] - a[0]) * t / n, a[1] + (z[1] - a[1]) * t / n]; const c = Math.floor(q[0] / 4) + "," + Math.floor(q[1] / 4); if (!murs.has(c)) murs.set(c, []); murs.get(c).push(q); } }
  const mur = (x, y, d) => { for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (const q of murs.get((Math.floor(x / 4) + i) + "," + (Math.floor(y / 4) + j)) || []) if (Math.hypot(q[0] - x, q[1] - y) < d) return true; return false; };
  const suites = [];
  for (let n = 0; n < R.length; n++) {
    const r = R[n]; if (n % 10 === 9) yield;
    if (nat[n] === "Rond-point") continue;
    let c = null; const fin = () => { if (c && c.p.length > 1) suites.push(c); c = null; };
    for (const [x, y, z, ux, uy, k, t] of semer(r.p)) {
      // un seul des deux rubans fait le travail : on ne regarde que vers l'est (ou le nord)
      const s = -uy > 1e-6 || (Math.abs(uy) <= 1e-6 && ux > 0) ? 1 : -1, nx = -uy * s, ny = ux * s, e1 = demiEn(r.p[k - 1], r.p[k], t, s, r.w / 2);
      let m = null;
      for (let d = 1; d < 30 && !m; d += 9.5) for (const q of [...pres(x + nx * d, y + ny * d), ...pres(x + nx * (d + 9), y + ny * (d + 9))]) {
        if (q.n === n) continue; const cr = ux * q.uy - uy * q.ux, co = ux * q.ux + uy * q.uy; if (Math.abs(co) < 0.95) continue;
        const D = ((q.ax - x) * q.uy - (q.ay - y) * q.ux) / (nx * q.uy - ny * q.ux), X = x + nx * D, Y = y + ny * D, tq = ((X - q.ax) * q.ux + (Y - q.ay) * q.uy) / q.L;      // rencontre de la normale et de l'autre axe
        if (!(D > 0.5) || tq < -0.02 || tq > 1.02 || (m && D >= m.D)) continue;
        const P = q.r.p[q.k - 1], Q = q.r.p[q.k], e2 = demiEn(P, Q, tq, co > 0 ? -s : s, q.r.w / 2); m = { D, X, Y, z: P[2] + (Q[2] - P[2]) * tq, e2, n: q.n, cr };
      }
      let ok = false;
      if (m) {
        const g = m.D - e1 - m.e2, a = nat[n], b = nat[m.n], max = a === "Bretelle" || b === "Bretelle" ? ECART.bretelle : DOUBLES.has(a) && DOUBLES.has(b) ? ECART.double : ECART.simple, cx = x + nx * (e1 + g / 2), cy = y + ny * (e1 + g / 2);
        ok = b !== "Rond-point" && g > 0.05 && g <= max && Math.abs(m.z - z) < 0.35 + g * 0.06 && !mur(cx, cy, g / 2 + 0.4);
        const zs = ok && sol ? sol(cx, cy) : NaN; let zc = (z + m.z) / 2; if (zs > zc + 0.45) ok = false; const mont = Math.max(0, zs - zc + 0.02) || 0; zc += Math.min(mont, 0.06);      // sol plus haut entre les voies : talus laissé, bosse légère recouverte
        if (ok) { if (c && c.p.length && Math.hypot(cx - c.p.at(-1)[0], cy - c.p.at(-1)[1]) > PAS * 3) fin(); c ||= { p: [], r: r.r || 0, g: [] }; c.p.push([cx, cy, zc, (s > 0 ? m.z - z : z - m.z) / 2]); c.g.push(g); }
      }
      if (!ok) fin();
    }
    fin();
  }
  yield;
  // bout à bout : une même bande est souvent coupée à chaque carrefour ; trop courte, elle n'est pas comblée
  const long = (S) => { let L = 0; for (let k = 1; k < S.p.length; k++) L += Math.hypot(S.p[k][0] - S.p[k - 1][0], S.p[k][1] - S.p[k - 1][1]); return L; };
  for (const S of suites) { S.L = long(S); S.f = S; }
  const chef = (S) => { while (S.f !== S) S = S.f; return S; }, bouts = suites.flatMap((S) => [[S.p[0], S], [S.p.at(-1), S]]);
  for (let i = 0; i < bouts.length; i++) for (let k = i + 1; k < bouts.length; k++) if (Math.abs(bouts[i][0][0] - bouts[k][0][0]) < 9 && Math.hypot(bouts[i][0][0] - bouts[k][0][0], bouts[i][0][1] - bouts[k][0][1]) < 9) { const a = chef(bouts[i][1]), b = chef(bouts[k][1]); if (a !== b) { b.f = a; a.L += b.L; } }
  const res = [];
  for (const S of suites) {
    if (chef(S).L < 18) continue;
    // largeur lissée, puis découpe selon le marquage
    const g = S.g.map((_, k) => { let s = 0, w = 0; for (let q = -2; q <= 2; q++) if (S.g[k + q] !== undefined) { s += S.g[k + q]; w++; } return Math.max(S.g[k] * 0.9, s / w); });
    let c = null; const genre = (v) => (v > 1.3 ? "zebra" : "axe");
    S.p.forEach((p, k) => {
      const d = g[k] / 2 + CHEVAUCHE, P = [p[0], p[1], p[2] + 0.015, d, d, p[3]];
      if (!c || (c.m !== genre(g[k]) && c.p.length > 3)) { if (c) c.p.push(P); c = { t: "goudron", rempli: true, m: genre(g[k]), r: 0, w: 0, p: [] }; res.push(c); }
      c.p.push(P); c.w = Math.max(c.w, 2 * d);
    });
  }
  return res.filter((r) => r.p.length > 1);
}

// ce qui se trouvait sur la bande : arbres et panneaux (les glissières s'effacent d'elles-mêmes sur une chaussée, signalisation.js)
export function nettoyerVoies(bandes, { arbres, signal, campagne }) {
  if (!bandes.length) return arbres;
  const S = []; for (const r of bandes) for (let k = 1; k < r.p.length; k++) S.push({ ax: r.p[k - 1][0], ay: r.p[k - 1][1], bx: r.p[k][0], by: r.p[k][1], d: Math.max(r.p[k - 1][3], r.p[k][3]) });
  const G = grille(S, 9), dedans = (x, y, m) => G(x, y).some((s) => { const dx = s.bx - s.ax, dy = s.by - s.ay, t = Math.max(0, Math.min(1, ((x - s.ax) * dx + (y - s.ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - s.ax - t * dx, y - s.ay - t * dy) < s.d + m; });
  const garde = []; for (let i = 0; i < arbres.length; i += 3) if (!dedans(arbres[i], arbres[i + 1], 0.4 + Math.min(1.5, arbres[i + 2] * 0.1))) garde.push(arbres[i], arbres[i + 1], arbres[i + 2]);
  if (signal) { for (const g of ["p", "b"]) if (signal[g]) signal[g] = signal[g].filter((q) => !dedans(q[1], q[2], 0)); }
  if (campagne && campagne.b) campagne.b = campagne.b.filter((b) => !(Array.isArray(b) && typeof b[0] === "number" && dedans(b[0], b[1], 1)));
  return new Float32Array(garde);
}
