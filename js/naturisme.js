// Panneaux des plages naturistes officielles ou réservées (OpenStreetMap, clé « nudism », relevé du 01/01/2027) : un panneau à l'entrée, sur le sable sec.
import * as THREE from "../vendor/three.module.min.js";
import { matiere } from "./rendu.js";
const PLAGES = [[-114529, 84319], [-122566, 28341], [-123295, 24277], [-126439, -5826], [-140304, -75709], [-146993, -101173], [-164228, 231146], [-172384, 242277], [-118643, 128076], [-111634, 117982],
  [-119186, 154265], [215103, -200281], [214095, -214120], [214641, -232074], [221885, -242846]];
let mat = null;
function matieres() {
  const c = document.createElement("canvas"); c.width = 512; c.height = 320; const g = c.getContext("2d");
  g.fillStyle = "#f4f1e6"; g.fillRect(0, 0, 512, 320); g.fillStyle = "#1c5f8f"; g.fillRect(10, 10, 492, 300); g.fillStyle = "#fff"; g.textAlign = "center";
  g.font = "bold 62px sans-serif"; g.fillText("PLAGE", 256, 92); g.fillText("NATURISTE", 256, 162); g.font = "30px sans-serif"; g.fillText("au-delà de ce panneau", 256, 222); g.font = "italic 24px sans-serif"; g.fillText("Merci de respecter la tranquillité de chacun", 256, 274, 470);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { face: matiere({ map: t, rug: 0.6 }), bois: matiere({ color: 0x8a6a45, rug: 0.95 }) };
}
export class Naturisme {
  constructor(vie) { Object.assign(this, { vie, poses: new Map(), acc: 0 }); }
  maj(dt) {
    if ((this.acc += dt) < 1.5) return; this.acc = 0; const J = this.vie.joueur;
    PLAGES.forEach(([x, y], i) => {
      const d = Math.hypot(J.x - x, J.y - y), g = this.poses.get(i);
      if (d > 1100) { if (g) { this.vie.scene.remove(g); this.poses.delete(i); } } else if (!g && d < 900) this.poser(i, x, y);
    });
  }
  // le sable sec le plus proche du point relevé, face à la terre
  poser(i, x, y) {
    const D = this.vie.dalles; let m = null;
    for (let r = 0; r <= 160 && !m; r += 8) for (let a = 0; a < 6.28; a += r ? Math.max(0.2, 8 / r) : 7) {
      const X = x + Math.cos(a) * r, Y = y + Math.sin(a) * r, h = D.hauteur(X, Y);
      if (h > D.mer.niveau + 1.2 && h < D.mer.niveau + 9 && D.sable(X, Y)) { m = [X, Y, h]; break; }
    }
    if (!m) return;
    mat = mat || matieres(); let sx = 0, sy = 0; for (let a = 0; a < 6.28; a += 0.4) if (D.dansMer(m[0] + Math.cos(a) * 120, m[1] + Math.sin(a) * 120)) { sx += Math.cos(a); sy += Math.sin(a); }
    const g = new THREE.Group(), P = new THREE.CylinderGeometry(0.05, 0.05, 2.3, 8);
    for (const s of [-0.7, 0.7]) { const p = new THREE.Mesh(P, mat.bois); p.position.set(s, 1.05, 0); p.castShadow = true; g.add(p); }
    const f = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1, 0.04), [mat.bois, mat.bois, mat.bois, mat.bois, mat.face, mat.face]); f.position.set(0, 1.65, 0.06); f.castShadow = true; g.add(f);
    g.position.set(m[0], m[2], -m[1]); g.rotation.y = Math.atan2(-sx, sy); this.vie.scene.add(g); this.poses.set(i, g);
  }
}
