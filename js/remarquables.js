// Lieux remarquables d'une dalle (outils/remarquables.py → remarquables.json) : monuments aux morts, stèles,
// statues, croix et calvaires, oratoires, mégalithes, cimetières (mur, portail, tombes). Géométrie simple,
// couleurs par sommet ; les places sont peintes dans le sol (masqueFosses, canal bleu) et les halles
// dessinées par maisons.js (piliers au lieu des murs).
import * as THREE from "../vendor/three.module.min.js";
import { matiere } from "./rendu.js";

let MAT = null;
function materiau() {
  if (MAT) return MAT;
  // grain de pierre discret commun à tout (la couleur vient des sommets)
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  let s = 11;
  const al = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = "#fff"; g.fillRect(0, 0, 128, 128);
  for (let k = 0; k < 1400; k++) {
    const v = 200 + al() * 55;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(al() * 128, al() * 128, 1 + al() * 3, 1 + al() * 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  MAT = matiere({ map: t, vertexColors: true, rug: 0.88, relief: 0.012, derive: true, patine: 0.5 });
  return MAT;
}

const PIERRE = [0.86, 0.82, 0.73], GRANIT = [0.52, 0.53, 0.55], MARBRE = [0.9, 0.9, 0.88], FER = [0.12, 0.12, 0.13],
  ENDUIT = [0.84, 0.79, 0.69], CHAPERON = [0.62, 0.42, 0.32], BRONZE = [0.33, 0.36, 0.3], MENHIR = [0.55, 0.52, 0.47];

export function construireRemarquables(R, terrain, o, rues = []) {
  const [ox, oy] = o;
  const pos = [], uv = [], col = [];
  const Z = (x, y) => terrain.hauteur(x, y);
  const sommet = (x, y, z, u, v, c) => { pos.push(x - ox, z, oy - y); uv.push(u, v); col.push(c[0], c[1], c[2]); };
  const tri3 = (a, b, c, k) => { sommet(...a, 0, 0, k); sommet(...b, 1, 0, k); sommet(...c, 1, 1, k); };
  // pavé (base lx x ly, hauteur h, sommet réduit de « eff ») posé en (cx, cy, z0), tourné de « a »
  const pave = (cx, cy, z0, lx, ly, h, a, c, eff = 1, dx = 0, dy = 0) => {
    const ca = Math.cos(a), sa = Math.sin(a);
    const P = (s, t, z, k) => [cx + (s * k + dx) * ca - (t * k + dy) * sa, cy + (s * k + dx) * sa + (t * k + dy) * ca, z];
    const b = [P(-lx / 2, -ly / 2, z0, 1), P(lx / 2, -ly / 2, z0, 1), P(lx / 2, ly / 2, z0, 1), P(-lx / 2, ly / 2, z0, 1)];
    const t = [P(-lx / 2, -ly / 2, z0 + h, eff), P(lx / 2, -ly / 2, z0 + h, eff), P(lx / 2, ly / 2, z0 + h, eff), P(-lx / 2, ly / 2, z0 + h, eff)];
    const ombre = c.map((v) => v * 0.86);
    for (let k = 0; k < 4; k++) {
      const m = (k + 1) % 4, cc = k % 2 ? c : ombre;
      tri3(b[k], b[m], t[m], cc); tri3(b[k], t[m], t[k], cc);
    }
    if (eff > 0) { tri3(t[0], t[1], t[2], c); tri3(t[0], t[2], t[3], c); }
  };
  // angle vers la voie la plus proche (le monument lui fait face)
  const versRue = (x, y) => {
    let best = Infinity, ang = 0;
    for (const r of rues) {
      if (r.nat === "Sentier") continue;
      for (let k = 0; k < r.p.length - 1; k++) {
        const [ax, ay] = r.p[k], [bx, by] = r.p[k + 1];
        if (Math.abs(ax - x) > 80 && Math.abs(bx - x) > 80) continue;
        const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-9;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2));
        const px = ax + t * dx, py = ay + t * dy, d = Math.hypot(px - x, py - y);
        if (d < best) { best = d; ang = Math.atan2(py - y, px - x); }
      }
    }
    return { ang, d: best };
  };
  const hash = (x, y) => Math.abs(Math.floor(x * 13.7 + y * 7.3)) % 97;
  const collisions = [];
  const obstacle = (x, y, rr, h) => collisions.push({ r: [[x - rr, y - rr], [x + rr, y - rr], [x + rr, y + rr], [x - rr, y + rr]],
    faite: Z(x, y) + h, minx: x - rr, maxx: x + rr, miny: y - rr, maxy: y + rr });

  // ------------------------------------------------ monuments ponctuels
  for (const [x, y, t] of R.mo || []) {
    const z = Z(x, y), { ang } = versRue(x, y), a = ang - Math.PI / 2;   // la face « t- » regarde la voie
    const h = hash(x, y);
    if (t === "morts") {
      pave(x, y, z - 0.3, 3.4, 3.4, 0.5, a, GRANIT);
      pave(x, y, z + 0.2, 2.6, 2.6, 0.25, a, PIERRE);
      pave(x, y, z + 0.45, 1.5, 1.5, 1.8, a, PIERRE);
      pave(x, y, z + 2.25, 1.7, 1.7, 0.2, a, PIERRE);
      if (h % 3 === 0) {          // poilu en bronze sur le socle
        pave(x, y, z + 2.45, 0.62, 0.42, 0.85, a, BRONZE, 0.9);          // jambes et capote
        pave(x, y, z + 3.3, 0.7, 0.4, 0.75, a, BRONZE, 0.8);             // buste
        pave(x, y, z + 4.05, 0.3, 0.3, 0.32, a, BRONZE, 0.8);            // tête
        pave(x, y, z + 4.37, 0.36, 0.36, 0.12, a, BRONZE, 0.5);          // casque
        pave(x, y, z + 2.6, 0.08, 0.08, 1.9, a, BRONZE, 1, 0.42, 0);     // fusil
      } else {                    // obélisque
        pave(x, y, z + 2.45, 0.85, 0.85, 3.4, a, PIERRE, 0.55);
        pave(x, y, z + 5.85, 0.47, 0.47, 0.55, a, PIERRE, 0.02);
      }
      pave(x, y, z + 0.8, 0.9, 0.04, 0.9, a, FER, 1, 0, -0.77);          // plaque des noms
      for (const [sx, sy] of [[-1.7, -1.7], [1.7, -1.7], [1.7, 1.7], [-1.7, 1.7]]) pave(x, y, z - 0.1, 0.12, 0.12, 0.9, a, FER, 1, sx, sy);
      obstacle(x, y, 1.7, 6);
    } else if (t === "stele" || t === "memorial") {
      pave(x, y, z - 0.2, 1.4, 0.8, 0.45, a, GRANIT);
      pave(x, y, z + 0.25, t === "memorial" ? 1.6 : 1.0, 0.3, t === "memorial" ? 2.2 : 1.5, a, t === "memorial" ? PIERRE : GRANIT, 0.9);
      obstacle(x, y, 0.7, 2);
    } else if (t === "statue" || t === "vierge") {
      pave(x, y, z - 0.2, 1.3, 1.3, 0.5, a, PIERRE);
      pave(x, y, z + 0.3, 0.8, 0.8, t === "vierge" ? 2.2 : 1.6, a, PIERRE);
      const zz = z + (t === "vierge" ? 2.5 : 1.9), c = t === "vierge" ? MARBRE : BRONZE;
      pave(x, y, zz, 0.55, 0.45, 1.3, a, c, 0.55);
      pave(x, y, zz + 1.3, 0.3, 0.3, 0.32, a, c, 0.7);
      obstacle(x, y, 0.7, 3);
    } else if (t === "croix" || t === "calvaire") {
      const grand = t === "calvaire", fer = !grand && h % 2 === 0, c = fer ? FER : PIERRE;
      if (grand) { pave(x, y, z - 0.3, 2.6, 2.6, 0.5, a, PIERRE); pave(x, y, z + 0.2, 1.8, 1.8, 0.4, a, PIERRE); }
      else pave(x, y, z - 0.2, 1.1, 1.1, 0.5, a, PIERRE);
      const z0 = z + (grand ? 0.6 : 0.3), H = grand ? 4.2 : 2.9, e = fer ? 0.1 : 0.2;
      if (!fer) pave(x, y, z0, 0.5, 0.5, 0.9, a, PIERRE, 0.8);
      pave(x, y, z0 + (fer ? 0 : 0.9), e, e, H - (fer ? 0 : 0.9), a, c);
      pave(x, y, z0 + H * 0.72, H * 0.38, e, e, a, c);      // traverse (dans le plan de la face)
      obstacle(x, y, grand ? 1.3 : 0.55, H);
    } else if (t === "oratoire") {
      pave(x, y, z - 0.2, 1.2, 1.0, 2.2, a, ENDUIT);
      pave(x, y, z + 2.0, 1.4, 1.2, 0.6, a, CHAPERON, 0.1);
      pave(x, y, z + 0.9, 0.5, 0.04, 0.8, a, FER, 1, 0, -0.5);
      obstacle(x, y, 0.7, 2.6);
    } else if (t === "menhir") {
      pave(x, y, z - 0.3, 1.1, 0.7, 3.6, a + 0.2, MENHIR, 0.5);
      obstacle(x, y, 0.6, 3.3);
    } else if (t === "dolmen" || t === "allee") {
      const n = t === "allee" ? 3 : 1;
      for (let k = 0; k < n; k++) {
        const s = (k - (n - 1) / 2) * 2.4;
        for (const sy of [-0.9, 0.9]) pave(x, y, z - 0.3, 2.0, 0.35, 1.5, a, MENHIR, 0.9, s, sy);
        pave(x, y, z + 1.2, 2.6, 2.4, 0.45, a + 0.05, MENHIR, 0.9, s, 0);
      }
      if (t === "dolmen") pave(x, y, z - 0.3, 0.35, 1.6, 1.5, a, MENHIR, 0.9, -1.1, 0);
      obstacle(x, y, 1.4 * n, 1.7);
    }
  }

  // ------------------------------------------------ cimetières : mur, portail tourné vers la voie, tombes
  for (const ci of R.ci || []) {
    let r = ci.r;
    let aire = 0;
    for (let i = 0; i < r.length; i++) { const [x1, y1] = r[i], [x2, y2] = r[(i + 1) % r.length]; aire += x1 * y2 - x2 * y1; }
    if (aire < 0) r = r.slice().reverse();
    // portail : milieu du côté le plus proche d'une voie
    let porte = -1, dmin = 30;
    for (let i = 0; i < r.length; i++) {
      const [xa, ya] = r[i], [xb, yb] = r[(i + 1) % r.length];
      if (Math.hypot(xb - xa, yb - ya) < 5) continue;
      const d = versRue((xa + xb) / 2, (ya + yb) / 2).d;
      if (d < dmin) { dmin = d; porte = i; }
    }
    const HM = 1.9, EP = 0.4;
    for (let i = 0; i < r.length; i++) {
      const [xa, ya] = r[i], [xb, yb] = r[(i + 1) % r.length], L = Math.hypot(xb - xa, yb - ya);
      if (L < 0.2) continue;
      const a = Math.atan2(yb - ya, xb - xa);
      const morceaux = i === porte ? [[0, L / 2 - 1.6], [L / 2 + 1.6, L]] : [[0, L]];
      for (const [s0, s1] of morceaux) {
        // tronçons de 3 m qui suivent le terrain
        const n = Math.max(1, Math.ceil((s1 - s0) / 3));
        for (let k = 0; k < n; k++) {
          const sa = s0 + (k / n) * (s1 - s0), sb = s0 + ((k + 1) / n) * (s1 - s0), sm = (sa + sb) / 2;
          const x = xa + (xb - xa) * sm / L, y = ya + (yb - ya) * sm / L, z = Z(x, y);
          pave(x, y, z - 0.5, sb - sa + EP, EP, HM + 0.5, a, ENDUIT);
          pave(x, y, z + HM, sb - sa + EP + 0.1, EP + 0.16, 0.12, a, CHAPERON);
        }
      }
      if (i === porte) for (const s of [L / 2 - 1.7, L / 2 + 1.7]) {
        const x = xa + (xb - xa) * s / L, y = ya + (yb - ya) * s / L, z = Z(x, y);
        pave(x, y, z - 0.3, 0.6, 0.6, HM + 0.9, a, PIERRE);
        pave(x, y, z + HM + 0.6, 0.75, 0.75, 0.3, a, PIERRE, 0.3);
      }
    }
    // tombes : grille alignée sur le plus long côté, allée centrale, dans l'enceinte (marge 1,6 m)
    let best = 0, ang = 0;
    for (let i = 0; i < r.length; i++) {
      const [xa, ya] = r[i], [xb, yb] = r[(i + 1) % r.length], L = Math.hypot(xb - xa, yb - ya);
      if (L > best) { best = L; ang = Math.atan2(yb - ya, xb - xa); }
    }
    const ca = Math.cos(ang), sa = Math.sin(ang);
    let s0 = Infinity, s1 = -Infinity, t0 = Infinity, t1 = -Infinity;
    for (const [x, y] of r) { const s = x * ca + y * sa, t = -x * sa + y * ca; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
    const dedans = (x, y) => {
      let c = false;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [xi, yi] = r[i], [xj, yj] = r[j];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
      }
      if (!c) return false;
      for (let i = 0; i < r.length; i++) {           // distance au mur
        const [xa, ya] = r[i], [xb, yb] = r[(i + 1) % r.length], dx = xb - xa, dy = yb - ya, L2 = dx * dx + dy * dy || 1e-9;
        const t = Math.max(0, Math.min(1, ((x - xa) * dx + (y - ya) * dy) / L2));
        if (Math.hypot(xa + t * dx - x, ya + t * dy - y) < 1.6) return false;
      }
      return true;
    };
    const tm = (s0 + s1) / 2;
    let nb = 0;
    for (let t = t0 + 2; t < t1 - 1.5 && nb < 1500; t += 2.8) {
      for (let s = s0 + 1.5; s < s1 - 1 && nb < 1500; s += 1.45) {
        if (Math.abs(s - tm) < 1.6) continue;                 // allée centrale
        const x = s * ca - t * sa, y = s * sa + t * ca;
        const h = hash(x, y);
        if (h % 11 === 0) continue;                          // places libres
        const cx2 = x - 1.0 * sa, cy2 = y + 1.0 * ca;        // centre de la tombe (2 m de long selon t)
        if (!dedans(x, y) || !dedans(x - 2 * sa, y + 2 * ca)) continue;
        const z = Z(cx2, cy2), c = h % 3 === 0 ? MARBRE : h % 3 === 1 ? GRANIT : [0.72, 0.7, 0.66];
        pave(cx2, cy2, z - 0.2, 0.95, 2.0, 0.55, ang, c);
        if (h % 4 === 0) pave(cx2, cy2, z + 0.35, 0.12, 0.12, 0.9, ang, h % 8 === 0 ? FER : c, 1, 0, 0.75),
          pave(cx2, cy2, z + 0.95, 0.55, 0.1, 0.1, ang, h % 8 === 0 ? FER : c, 1, 0, 0.75);
        else if (h % 4 === 1) pave(cx2, cy2, z + 0.3, 0.85, 0.14, 0.8, ang, c, 0.95, 0, 0.88);
        else if (h % 4 === 2) pave(cx2, cy2, z + 0.3, 0.9, 0.6, 0.25, ang, c, 0.8, 0, 0.55);
        nb++;
      }
    }
  }

  const groupe = new THREE.Group();
  if (pos.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, materiau());
    m.castShadow = true; m.receiveShadow = true;
    groupe.add(m);
  }
  return { groupe, collisions };
}
