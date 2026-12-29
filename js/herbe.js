// Touffes d'herbe autour du joueur : un seul InstancedMesh, recalé quand on avance. Rien sur les voies, les bâtiments,
// l'eau et les parcelles (déjà en coquilles) ; densité et teinte prises sur la photo aérienne.
import * as THREE from "../vendor/three.module.min.js";
import { Q, matiere } from "./rendu.js";
import { TEMPS } from "./monde.js";

const T = 1024, TC = 256;
// carte d'une dalle : interdit (1 octet par mètre environ) et couleur de la photo
function carte(d) {
  if (d.herbe) return d.herbe;
  const c = document.createElement("canvas"); c.width = c.height = T;
  const g = c.getContext("2d", { willReadFrequently: true }), px = T / 1000;
  g.drawImage(d.masques.routes.canvas, 0, 0, T, T);
  g.globalCompositeOperation = "lighter";
  g.drawImage(d.masques.eau.canvas, 0, 0, T, T);
  if (d.masques.fosses) g.drawImage(d.masques.fosses, 0, 0, T, T);
  g.fillStyle = g.strokeStyle = "#fff"; g.lineWidth = 0.8;
  for (const l of d.grille.values()) for (const b of l) {
    if (!b.r) continue;
    g.beginPath(); b.r.forEach(([x, y], k) => (k ? g.lineTo : g.moveTo).call(g, (x - d.o[0]) * px, (1000 - (y - d.o[1])) * px)); g.closePath(); g.fill(); g.stroke();
  }
  if (d.trottoirs) for (let k = 0; k < d.trottoirs.length; k += 9) {
    g.beginPath();
    for (let s = 0; s < 3; s++) (s ? g.lineTo : g.moveTo).call(g, (d.trottoirs[k + 3 * s] - d.o[0]) * px, (1000 - (d.trottoirs[k + 3 * s + 1] - d.o[1])) * px);
    g.fill();
  }
  const s = g.getImageData(0, 0, T, T).data, non = new Uint8Array(T * T);
  for (let k = 0; k < non.length; k++) non[k] = Math.max(s[4 * k], s[4 * k + 1], s[4 * k + 2]) > 30 ? 1 : 0;
  const c2 = document.createElement("canvas"); c2.width = c2.height = TC;
  const g2 = c2.getContext("2d"); g2.drawImage(d.textures0[0].image, 0, 0, TC, TC);
  return (d.herbe = { non, coul: g2.getImageData(0, 0, TC, TC).data });
}
function texture() {
  const c = document.createElement("canvas"); c.width = 128; c.height = 64;
  const g = c.getContext("2d");
  for (let k = 0; k < 95; k++) {
    const x = 6 + Math.random() * 116, h = 12 + Math.pow(Math.random(), 1.6) * 50, p = (Math.random() - 0.5) * 26, v = 125 + Math.random() * 95;
    const sec = Math.random() < 0.2; g.fillStyle = sec ? `rgb(${v * 1.12},${v},${v * 0.66})` : `rgb(${v * 0.9},${v},${v * 0.7})`;
    g.beginPath(); g.moveTo(x - 1.2, 64); g.quadraticCurveTo(x + p * 0.2, 64 - h * 0.6, x + p, 64 - h); g.quadraticCurveTo(x + p * 0.2 + 1.4, 64 - h * 0.5, x + 1.3, 64); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
const VERT = new THREE.Color(0.17, 0.21, 0.075);
export class Herbe {
  constructor(scene, dalles) {
    this.dalles = dalles; this.max = Q.herbe;
    this.rayon = Q.rang === 2 ? 34 : Q.rang === 1 ? 24 : 17;
    this.pas = Math.sqrt((Math.PI * this.rayon ** 2) / this.max);
    const pos = [], uv = [], nor = [], idx = [];
    for (let k = 0; k < 2; k++) {
      const a = (k * Math.PI) / 2, c = Math.cos(a) * 0.42, s = Math.sin(a) * 0.42, b = pos.length / 3;
      pos.push(-c, 0, -s, c, 0, s, c, 0.42, s, -c, 0.42, -s); uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      for (let q = 0; q < 4; q++) nor.push(0, 1, 0);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    const m = matiere({ map: texture(), alphaTest: 0.4, side: THREE.DoubleSide, rug: 0.95 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.temps = TEMPS;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float temps;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>
          vec3 pi = instanceMatrix[3].xyz; pi.xz += modelMatrix[3].xz; float vent = sin(temps * 1.7 + pi.x * 0.35 + pi.z * 0.27) + 0.4 * sin(temps * 4.1 + pi.x * 1.3);
          transformed.xz += position.y * position.y * 0.28 * vent;`);
      // normales vers le haut des deux côtés : l'herbe prend la lumière du sol
      sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;");
    };
    this.m = new THREE.InstancedMesh(g, m, Math.ceil(this.max * 1.4));
    this.m.count = 0; this.m.frustumCulled = false; this.m.receiveShadow = true;
    this.m.setColorAt(0, new THREE.Color());
    scene.add(this.m);
    this.x = this.y = Infinity;
  }
  maj(x, y, visible) {
    this.m.visible = visible;
    if (!visible || Math.hypot(x - this.x, y - this.y) < 4 || !this.dalles.pret(x, y)) return;
    this.x = x; this.y = y;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), axe = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
    const P = this.pas, R = this.rayon, i0 = Math.floor((x - R) / P), i1 = Math.ceil((x + R) / P), j0 = Math.floor((y - R) / P), j1 = Math.ceil((y + R) / P);
    const bx = Math.round(x), by = Math.round(y);      // instances en 32 bits : placées par rapport au joueur
    this.m.position.set(bx, 0, -by);
    let n = 0; const cap = this.m.instanceMatrix.count;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1 && n < cap; i++) {
      let h = Math.imul(i, 374761393) + Math.imul(j, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
      const a = (h & 1023) / 1023, b = ((h >>> 10) & 1023) / 1023, e = ((h >>> 20) & 1023) / 1023;
      const px = (i + a) * P, py = (j + b) * P, dist = Math.hypot(px - x, py - y);
      if (dist > R) continue;
      const d = this.dalles.d.get(this.dalles.cle(px, py));
      if (!d || !d.groupe0 || !d.masques || !d.textures0) continue;
      const k = carte(d), u = (px - d.o[0]) / 1000, v = 1 - (py - d.o[1]) / 1000;
      if (k.non[Math.floor(v * T) * T + Math.floor(u * T)]) continue;
      const o = 4 * (Math.floor(v * TC) * TC + Math.floor(u * TC)), r = k.coul[o], w = k.coul[o + 1], bl = k.coul[o + 2];
      if (w < bl || (w < r * 0.94 && e > 0.35) || r + w + bl > 540) continue;   // toit, dalle ou terre claire
      const bord = 1 - THREE.MathUtils.smoothstep(dist, R * 0.65, R), t = (0.28 + e * e * 0.72) * (0.35 + 0.65 * bord);
      p.set(px - bx, this.dalles.hauteur(px, py) - 0.03, by - py); q.setFromAxisAngle(axe, a * 6.28); s.set((0.8 + b * 0.6) * Math.min(1, 0.35 + t), Math.max(t, 0.24), (0.8 + b * 0.6) * Math.min(1, 0.35 + t));
      this.m.setMatrixAt(n, m4.compose(p, q, s));
      c.setRGB(r / 255, (w / 255) * 1.06, (bl / 255) * 0.66, THREE.SRGBColorSpace).lerp(VERT, 0.45).multiplyScalar(0.8 + e * 0.5);
      this.m.setColorAt(n++, c);
    }
    this.m.count = n; this.m.instanceMatrix.needsUpdate = true; this.m.instanceColor.needsUpdate = true;
  }
}
