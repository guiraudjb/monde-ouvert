// Contacts entre véhicules : boîtes orientées, impulsion au point de contact selon les masses et l'inertie, frottement, puis séparation.
// Repères : x vers l'est, y vers le nord, cap horaire (0 = nord) ; w : vitesse de cap. Aucune conséquence de jeu ici (voir incidents.js).
const REBOND = 0.12, FROTTE = 0.35;
const enRoute = (v) => v.occupe && !v.glisse && v.route && !v.route.fini && Math.abs(v.u) > 0.3;

export function corpsDe(v, joueur = false) {
  const F = v.f, s = Math.sin(v.cap), c = Math.cos(v.cap), voiture = !F;            // sans fiche : la voiture ou la moto du joueur
  const l = voiture ? (v.moto ? 0.4 : 0.9) : F.l, L = voiture ? (v.moto ? 1.05 : 1.95) : F.L, m = voiture ? (v.moto ? 185 : 960) : F.masse || 400, g = v.glisse;
  const vx = g ? g.x : s * v.u + (voiture ? c * v.s : 0), vy = g ? g.y : c * v.u - (voiture ? s * v.s : 0);
  return { V: v, joueur, voiture, x: v.x, y: v.y, z: v.z, cap: v.cap, s, c, l, L, m, im: 1 / m, ii: 3 / (m * (l * l + L * L)), vx, vy, w: g ? g.w : voiture ? v.w : 0, u: v.u };
}
const coins = (b) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([i, j]) => [b.x + b.s * b.L * i + b.c * b.l * j, b.y + b.c * b.L * i - b.s * b.l * j]);
const dedans = (b, x, y) => { const dx = x - b.x, dy = y - b.y; return Math.abs(dx * b.s + dy * b.c) <= b.L + 0.02 && Math.abs(dx * b.c - dy * b.s) <= b.l + 0.02; };
// chevauchement de deux boîtes : direction de a vers b, profondeur, point de contact ; null si elles ne se touchent pas
export function toucher(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y; let p = Infinity, nx = 0, ny = 0;
  for (const [x, y] of [[a.s, a.c], [a.c, -a.s], [b.s, b.c], [b.c, -b.s]]) {
    const r = (q) => q.L * Math.abs(x * q.s + y * q.c) + q.l * Math.abs(x * q.c - y * q.s), d = dx * x + dy * y, e = r(a) + r(b) - Math.abs(d);
    if (e <= 0) return null;
    if (e < p) { p = e; const k = d < 0 ? -1 : 1; nx = x * k; ny = y * k; }
  }
  let X = 0, Y = 0, n = 0;
  for (const [x, y] of coins(a)) if (dedans(b, x, y)) { X += x; Y += y; n++; }
  for (const [x, y] of coins(b)) if (dedans(a, x, y)) { X += x; Y += y; n++; }
  return { nx, ny, p, x: n ? X / n : (a.x + b.x) / 2, y: n ? Y / n : (a.y + b.y) / 2 };
}
// impulsion : rend la vitesse de rapprochement (m/s), ou 0 si les deux s'écartent déjà
export function impulsion(a, b, q) {
  const ax = q.x - a.x, ay = q.y - a.y, bx = q.x - b.x, by = q.y - b.y;
  const rel = () => [b.vx + b.w * by - a.vx - a.w * ay, b.vy - b.w * bx - a.vy + a.w * ax];
  const pousser = (x, y) => {          // applique (x, y) à b et l'opposé à a
    a.vx -= x * a.im; a.vy -= y * a.im; a.w -= (x * ay - y * ax) * a.ii; b.vx += x * b.im; b.vy += y * b.im; b.w += (x * by - y * bx) * b.ii;
  };
  const inertie = (x, y) => a.im + b.im + (x * ay - y * ax) ** 2 * a.ii + (x * by - y * bx) ** 2 * b.ii;
  let [rx, ry] = rel(); const vn = rx * q.nx + ry * q.ny;
  if (vn >= 0) return 0;
  const j = (-(1 + (vn < -2 ? REBOND : 0)) * vn) / inertie(q.nx, q.ny); pousser(q.nx * j, q.ny * j);
  [rx, ry] = rel(); const tx = -q.ny, ty = q.nx, vt = rx * tx + ry * ty, f = Math.max(-FROTTE * j, Math.min(FROTTE * j, -vt / inertie(tx, ty))); pousser(tx * f, ty * f);
  return -vn;
}
function rendre(b, x, y) {
  const V = b.V, w = Math.max(-2.5, Math.min(2.5, b.w)); if (!b.im) return;
  V.x = b.x; V.y = b.y;
  const u = b.vx * b.s + b.vy * b.c, s = b.vx * b.c - b.vy * b.s;
  if (b.voiture) { V.u = u; V.s = s; V.w = w; return; }
  if (b.joueur) { V.u = u; const c = V.cap; V.cap += w * 0.06; if (V.coince(V.x, V.y)) V.cap = c; return; }
  if (V.glisse || Math.hypot(b.vx - x, b.vy - y) > 0.9) V.glisse = { x: b.vx, y: b.vy, w }; else V.u = u;       // petit contact : il roule encore
}

// tous les contacts d'une image ; surChoc(a, b, vitesse de rapprochement, contact) ; ignorer(a, b) : paire traitée ailleurs
export function contacts(corps, surChoc, ignorer) {
  for (let i = 0; i < corps.length; i++) for (let k = i + 1; k < corps.length; k++) {
    const a = corps[i], b = corps[k], R = a.L + b.L + 1;
    if (Math.abs(a.x - b.x) > R || Math.abs(a.y - b.y) > R || Math.abs(a.z - b.z) > 1.6 || (!a.im && !b.im)) continue;
    // deux véhicules qui suivent leur voie se croisent sans se toucher, même sur une route étroite
    if (!a.joueur && !b.joueur && enRoute(a.V) && enRoute(b.V) && (a.s * b.s + a.c * b.c < 0.3 || !(a.V.f.service && b.V.f.service))) continue;
    const q = toucher(a, b); if (!q || (ignorer && ignorer(a, b))) continue;
    const [ax, ay, bx, by] = [a.vx, a.vy, b.vx, b.vy], v = impulsion(a, b, q);
    // séparation selon les masses ; celui qui est contre un mur ne bouge pas, l'autre fait tout le chemin
    let pa = a.im / (a.im + b.im), pb = 1 - pa; const e = Math.max(0, q.p - 0.02) * 0.6, libre = (o, k) => !o.im || !o.V.bloque || !o.V.bloque(o.x + q.nx * k + Math.sign(q.nx) * o.l * 0.8, o.y + q.ny * k + Math.sign(q.ny) * o.l * 0.8);
    if (!libre(a, -e * pa)) { pb = b.im ? 1 : 0; pa = 0; } else if (!libre(b, e * pb)) { pa = a.im ? 1 : 0; pb = 0; }
    a.x -= q.nx * e * pa; a.y -= q.ny * e * pa; b.x += q.nx * e * pb; b.y += q.ny * e * pb;
    rendre(a, ax, ay); rendre(b, bx, by); surChoc(a, b, v, q);
  }
}
