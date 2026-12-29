// Toit fermé d'un bâtiment : l'emprise est découpée exactement selon les rectangles de toiture (outils/maisons.py), leurs faîtages
// et l'intersection de leurs pans. Chaque morceau est plan ; le haut des murs est le bord de ces morceaux (mêmes points) et tout
// décrochement entre deux morceaux reçoit une paroi : le volume est fermé par construction.
import * as THREE from "../vendor/three.module.min.js";

const EPS = 1e-9;
export const aireDe = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const u = p[i], v = p[(i + 1) % p.length]; a += u[0] * v[1] - v[0] * u[1]; } return a / 2; };
export const dansPoly = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
// polygone convexe coupé par a x + b y + c = 0 : [côté négatif, côté positif] (null si rien)
function couper(p, [a, b, c]) {
  const d = p.map((q) => a * q[0] + b * q[1] + c);
  let pos = false, neg = false;
  for (const v of d) { if (v > 1e-4) pos = true; else if (v < -1e-4) neg = true; }
  if (!neg) return [null, p]; if (!pos) return [p, null];
  const P = [], M = [];
  for (let i = 0; i < p.length; i++) {
    const j = (i + 1) % p.length, u = p[i], v = p[j], du = d[i], dv = d[j];
    if (du >= -1e-4) P.push(u); if (du <= 1e-4) M.push(u);
    if ((du > 1e-4 && dv < -1e-4) || (du < -1e-4 && dv > 1e-4)) { const t = du / (du - dv), q = [u[0] + t * (v[0] - u[0]), u[1] + t * (v[1] - u[1])]; P.push(q); M.push(q); }
  }
  const ok = (q) => (q.length > 2 && Math.abs(aireDe(q)) > 1e-6 ? q : null);
  return [ok(M), ok(P)];
}
// rectangle -> côtés (demi-plans, intérieur positif) et pans z = A x + B y + C (le toit est le plus bas des pans)
function preparer(q) {
  const [cx, cy, a, L, W, typ, e, k] = q, ca = Math.cos(a), sa = Math.sin(a), m = 0.02;
  const lin = (al, be, g) => { const A = al * ca - be * sa, B = al * sa + be * ca; return [A, B, g - A * cx - B * cy]; };      // al s + be t + g
  const pan = (al, be, g) => { const f = lin(al, be, g); return [k * f[0], k * f[1], e + k * f[2]]; };
  const plans = typ === 1 ? [pan(0, -1, W / 2), pan(0, 1, W / 2)] : typ === 2 ? [pan(0, -1, W / 2), pan(0, 1, W / 2), pan(-1, 0, L / 2), pan(1, 0, L / 2)] : typ === 3 ? [pan(0, 1, W / 2)] : [[0, 0, e]];
  return { q, ray: (L + W) / 2 + 0.1, typ, cx, cy, ca, sa, L, W, plans, cotes: [lin(-1, 0, L / 2 + m), lin(1, 0, L / 2 + m), lin(0, -1, W / 2 + m), lin(0, 1, W / 2 + m)] };
}
const zp = (p, x, y) => p[0] * x + p[1] * y + p[2];
const zq = (Q, x, y) => { let z = Infinity; for (const p of Q.plans) z = Math.min(z, zp(p, x, y)); return z; };
const ecart = (Q, x, y) => { const dx = x - Q.cx, dy = y - Q.cy; return Math.hypot(Math.max(0, Math.abs(dx * Q.ca + dy * Q.sa) - Q.L / 2), Math.max(0, Math.abs(-dx * Q.sa + dy * Q.ca) - Q.W / 2)); };

// morceaux voisins du même pan réunis quand le résultat reste convexe (moins de triangles, moins de coutures)
function fusionner(F) {
  const m = (a, b) => Math.abs(a[0] - b[0]) < 1e-4 && Math.abs(a[1] - b[1]) < 1e-4;
  const convexe = (p) => { for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], c = p[(i + 2) % p.length]; if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) < -1e-5) return false; } return true; };
  const droit = (p) => p.filter((b, i) => { const a = p[(i + p.length - 1) % p.length], c = p[(i + 1) % p.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / l > 1e-4; });
  for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) {
    const A = F[i], B = F[j]; if (A.pl !== B.pl) continue;
    let fait = false;
    for (let a = 0; a < A.p.length && !fait; a++) for (let b = 0; b < B.p.length && !fait; b++) {
      if (!m(A.p[a], B.p[(b + 1) % B.p.length]) || !m(A.p[(a + 1) % A.p.length], B.p[b])) continue;
      const u = []; for (let k = 1; k <= A.p.length; k++) u.push(A.p[(a + k) % A.p.length]); for (let k = 2; k < B.p.length; k++) u.push(B.p[(b + k) % B.p.length]);
      const v = droit(u); if (v.length > 2 && convexe(v) && Math.abs(aireDe(v) - aireDe(A.p) - aireDe(B.p)) < 1e-3) { A.p = v; F.splice(j, 1); fait = true; }
    }
    if (fait) j = i;
  }
}

// r : emprise (sens trigonométrique) ; R : rectangles ; e : égout du bâtiment
export function toitFerme(r, R, e) {
  const Qs = R.map(preparer), plats = [];
  for (const Q of Qs) if (Q.typ === 0 || !Q.q[7]) {          // terrasses à moins de 25 cm d'écart : même niveau
    const p = plats.find((u) => Math.abs(u[2] - Q.q[6]) < 0.25) || (plats.push([0, 0, Q.q[6]]), plats.at(-1)); Q.plans = [p];
  }
  const plat = { typ: 0, plans: [[0, 0, e]], plat: true };
  // morceau sans rectangle : le toit voisin se prolonge jusqu'au mur (1,2 m au plus), sinon toit plat à l'égout
  const voisin = (x, y) => { let b = plat, m = 1.2; for (const Q of Qs) { const d = ecart(Q, x, y); if (d < m) { m = d; b = Q; } } return b; };
  const hauteur = (x, y) => { let z = -Infinity; for (const Q of Qs) if (Math.abs(x - Q.cx) < Q.ray && Math.abs(y - Q.cy) < Q.ray && ecart(Q, x, y) <= 0.02) z = Math.max(z, zq(Q, x, y)); return z === -Infinity ? zq(voisin(x, y), x, y) : z; };
  let convexe = r.length < 9;
  for (let i = 0; i < r.length && convexe; i++) { const a = r[i], b = r[(i + 1) % r.length], c = r[(i + 2) % r.length]; if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) < -1e-6) convexe = false; }
  let morceaux = convexe ? [r] : THREE.ShapeUtils.triangulateShape(r.map(([x, y]) => new THREE.Vector2(x, y)), []).map((t) => t.map((k) => r[k]));
  morceaux = morceaux.map((p) => (aireDe(p) < 0 ? p.slice().reverse() : p)).filter((p) => aireDe(p) > 1e-6).map((p) => ({ p, pl: 0, S: [] }));
  if (morceaux.length > 1) fusionner(morceaux);
  for (const Q of Qs) {
    const suite = [];
    for (const m of morceaux) {
      let reste = m.p;
      for (const c of Q.cotes) { const [dehors, dedans] = couper(reste, c); if (dehors) suite.push({ p: dehors, S: m.S }); reste = dedans; if (!reste) break; }
      if (reste) suite.push({ p: reste, S: [...m.S, Q] });
    }
    morceaux = suite;
  }
  const faces = [];
  for (const m of morceaux) {
    if (!m.S.length) { let x = 0, y = 0; for (const q of m.p) { x += q[0] / m.p.length; y += q[1] / m.p.length; } m.S = [voisin(x, y)]; }
    let cel = [{ p: m.p, l: [] }];
    for (const Q of m.S) {
      const suite = [];
      for (const c of cel) Q.plans.forEach((pl, i) => {
        let p = c.p;
        for (let j = 0; j < Q.plans.length && p; j++) if (j !== i) { const o = Q.plans[j]; p = couper(p, [o[0] - pl[0], o[1] - pl[1], o[2] - pl[2]])[1]; }
        if (p) suite.push({ p, l: [...c.l, { pl, Q }] });
      });
      cel = suite;
    }
    for (const c of cel) {
      const l = c.l.filter((u, i) => !c.l.slice(0, i).some((v) => c.p.every((q) => Math.abs(zp(u.pl, q[0], q[1]) - zp(v.pl, q[0], q[1])) < 2e-3)));
      l.forEach((u, i) => {
        let p = c.p;
        for (let j = 0; j < l.length && p; j++) if (j !== i) { const o = l[j].pl; p = couper(p, [u.pl[0] - o[0], u.pl[1] - o[1], u.pl[2] - o[2]])[1]; }
        if (p) faces.push({ p: p.map(([x, y]) => [x, y, zp(u.pl, x, y)]), pl: u.pl, Q: u.Q });
      });
    }
  }
  fusionner(faces);
  // bords des morceaux : sur l'emprise -> haut des murs ; à l'intérieur -> paroi si le voisin est plus bas
  const n = r.length, bords = r.map(() => []), marches = [], cot = r.map((a, i) => { const b = r[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || EPS; return [a[0], a[1], (b[0] - a[0]) / L, (b[1] - a[1]) / L, L]; });
  for (const f of faces) for (let k = 0; k < f.p.length; k++) {
    const a = f.p[k], b = f.p[(k + 1) % f.p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-4) continue;
    let pris = 0;                                    // un bord de morceau peut couvrir plusieurs côtés alignés
    for (let c = 0; c < n; c++) {
      const [x, y, ux, uy, Lc] = cot[c], da = Math.abs((a[0] - x) * uy - (a[1] - y) * ux), db = Math.abs((b[0] - x) * uy - (b[1] - y) * ux);
      if (da > 2.5e-3 || db > 2.5e-3) continue;
      const ta = ((a[0] - x) * ux + (a[1] - y) * uy) / Lc, tb = ((b[0] - x) * ux + (b[1] - y) * uy) / Lc;
      if (tb <= ta) continue;
      const u = Math.max(0, ta), v = Math.min(1, tb), z = (s) => a[2] + ((s - ta) / (tb - ta)) * (b[2] - a[2]);
      if ((v - u) * Lc < 1e-4) continue;
      pris += (v - u) * Lc; bords[c].push({ t1: u, t2: v, z1: z(u), z2: z(v), f });
    }
    if (pris > L * 0.5) continue;
    const nx = ((b[1] - a[1]) / L) * 0.03, ny = (-(b[0] - a[0]) / L) * 0.03;
    let bas = Infinity, saut = 0;
    for (const t of [0.03, 0.5, 0.97]) { const z = hauteur(a[0] + t * (b[0] - a[0]) + nx, a[1] + t * (b[1] - a[1]) + ny); bas = Math.min(bas, z); saut = Math.max(saut, a[2] + t * (b[2] - a[2]) - z); }
    if (saut > 0.06) marches.push([a, b, Math.min(bas, a[2], b[2]) - 0.05]);
  }
  for (const l of bords) l.sort((p, q) => p.t1 - q.t1);
  return { faces, bords, marches, hauteur };
}
