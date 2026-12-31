// Trottoirs des bourgs (outils/bourg.py → bourg.json) : dallage surélevé de 14 cm entre la chaussée et les façades,
// bordures de granit côté chaussée.
import * as THREE from "../vendor/three.module.min.js";
import { matiere } from "./rendu.js";

let MAT = null;
function materiaux() {
  if (MAT) return MAT;
  // dalles de béton désactivé 0,5 x 0,5 m, joints fins (texture : 2 m x 2 m)
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  let s = 7;
  const alea = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  g.fillStyle = "#8f8a82"; g.fillRect(0, 0, 256, 256);
  for (let j = 0; j < 4; j++)
    for (let i = 0; i < 4; i++) {
      const v = 146 + alea() * 24;
      g.fillStyle = `rgb(${v},${v - 4},${v - 11})`;
      g.fillRect(i * 64 + 1.5, j * 64 + 1.5, 61, 61);
      for (let k = 0; k < 220; k++) {
        const w = v - 25 + alea() * 50;
        g.fillStyle = `rgba(${w},${w - 5},${w - 12},0.5)`;
        g.fillRect(i * 64 + 2 + alea() * 59, j * 64 + 2 + alea() * 59, 1.5, 1.5);
      }
    }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  MAT = {
    dalle: matiere({ map: t, eau: 2, rug: 0.9, relief: 0.01, derive: true, patine: 0.4, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    bordure: matiere({ color: 0xa9a69f, rug: 0.85, patine: 0.4, side: THREE.DoubleSide }),
  };
  return MAT;
}

export function construireTrottoirs(B, o = [0, 0]) {
  const M = materiaux(), groupe = new THREE.Group();
  const [ox, oy] = o;
  // dallage
  const T = B.t, pos = new Float32Array(T.length), uv = new Float32Array((T.length / 3) * 2);
  for (let t = 0; t < T.length; t += 9) {
    // sens trigonométrique vu d'en haut (face avant éclairée)
    const cr = (T[t + 3] - T[t]) * (T[t + 7] - T[t + 1]) - (T[t + 4] - T[t + 1]) * (T[t + 6] - T[t]);
    const ordre = cr >= 0 ? [0, 1, 2] : [0, 2, 1];
    ordre.forEach((s, q) => {
      const i = t + 3 * s, o3 = t + 3 * q, j = ((t + 3 * q) / 3) * 2;
      pos[o3] = T[i] - ox; pos[o3 + 1] = T[i + 2]; pos[o3 + 2] = -(T[i + 1] - oy);
      uv[j] = T[i] / 2; uv[j + 1] = T[i + 1] / 2;
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  const nrm = new Float32Array(pos.length);
  for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
  g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
  const m = new THREE.Mesh(g, M.dalle);
  m.receiveShadow = true;
  groupe.add(m);
  // bordures : dessus de 15 cm de large + face verticale jusque sous la chaussée
  const p = [], idx = [];
  for (const L of B.c) {
    for (let k = 0; k < L.length; k++) {
      const a = L[Math.max(k - 1, 0)], c = L[Math.min(k + 1, L.length - 1)], b = L[k];
      let dx = c[0] - a[0], dy = c[1] - a[1];
      const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
      const nx = -dy * 0.08, ny = dx * 0.08, x = b[0] - ox, y = b[1] - oy, z = b[2] + 0.012;
      const base = p.length / 3;
      p.push(x + nx, z, -(y + ny), x - nx, z, -(y - ny), x - nx, z - 0.24, -(y - ny), x + nx, z - 0.24, -(y + ny));
      if (k) for (let f = 0; f < 4; f++) {
        const a0 = base - 4 + f, a1 = base - 4 + ((f + 1) % 4), b0 = base + f, b1 = base + ((f + 1) % 4);
        idx.push(a0, b0, a1, a1, b0, b1);
      }
    }
  }
  if (idx.length) {
    const gb = new THREE.BufferGeometry();
    gb.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    gb.setIndex(idx);
    gb.computeVertexNormals();
    const mb = new THREE.Mesh(gb, M.bordure);
    mb.receiveShadow = true;
    groupe.add(mb);
  }
  return groupe;
}
