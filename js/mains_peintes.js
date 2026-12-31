// Vues subjectives peintes (outils/vues_fps : Krea 2, Qwen Edit, Lucida) : les mains et l'arme sont des images détourées, une par pose.
// Les minutages, les ressorts, la visée et les bruits viennent de mains.js ; ici, seulement ce qui se voit.
import * as THREE from "../vendor/three.module.min.js";
import { Mains } from "./mains.js";

const NOMS = ["poings", "batte", "pistolet", "pompe", "mitraillette", "assaut", "precision", "rotative", "grenade", "molotov", "bazooka"];
// e : taille ; x : décalage vers la droite ; bas : enfoncement ; b, bv : bouche du canon au repos et en visée ; o : point de visée ; ev : taille en visée ; f : flamme
// a : direction du canon dans l'image (de la culasse vers la bouche) ; k : distance de la bouche au réticule. L'arme est posée pour que son axe passe par le réticule
// (positions en hauteurs d'image : x depuis le milieu, y depuis le bas)
export const REGLAGES = {
  poings: { centre: 1, e: 0.86 }, batte: { e: 0.95, x: 0.2 },
  pistolet: { e: 0.95, a: [-0.75, 0.66], k: 0.1, x: 0.2, f: 0.2, b: [0.081, 0.65], c: [0.13, 0.64], ev: 1, o: [-0.002, 0.792], bv: [-0.002, 0.77] },
  pompe: { e: 0.95, a: [-0.78, 0.67], k: 0.14, f: 0.42, b: [-0.043, 0.69], c: [0.16, 0.51], ev: 1, o: [-0.004, 0.815], bv: [-0.004, 0.8] },
  mitraillette: { e: 0.95, a: [-0.88, 0.48], k: 0.14, f: 0.17, b: [-0.017, 0.63], c: [0.24, 0.56], ev: 1, o: [0.024, 0.71], bv: [0.024, 0.69] },
  assaut: { e: 0.95, a: [-0.78, 0.625], k: 0.14, f: 0.26, b: [-0.054, 0.67], c: [0.1, 0.5], ev: 1.05, o: [0.001, 0.589], bv: [0, 0.56] },
  precision: { e: 0.95, a: [-0.7, 0.72], k: 0.14, f: 0.4, b: [-0.109, 0.776], c: [0.25, 0.42] },
  rotative: { centre: 1, e: 0.9, a: [0, 1], k: 0.12, f: 0.3, b: [-0.002, 0.57], c: [0.17, 0.3] }, grenade: { centre: 1, e: 0.85 }, molotov: { centre: 1, e: 0.85, meche: { repos: [(788 - 475) / 475 * 1.3125 - 0.656, 1 - 108 / 361], arme: [317 / 475 * 1.3455 - 0.673, 1 - 38 / 353] } }, bazooka: { e: 1.12, a: [-0.95, 0.31], k: 0.2, f: 0.6, b: [0.026, 0.655] },
};
const doux = (t) => t * t * (3 - 2 * t), borne = (v, a, b) => Math.min(b, Math.max(a, v)), melange = (a, b, t) => a + (b - a) * t;
let VUES = null, demande = null;
const lireVues = () => demande || (demande = fetch("fps/vues.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : Promise.reject(r.status))).then((v) => { VUES = v; }).catch(() => { VUES = false; }));

export class MainsPeintes extends Mains {
  constructor(jour) {
    super(jour); lireVues(); this.images = new Map(); this.scene2 = new THREE.Scene(); this.cam2 = new THREE.OrthographicCamera(-1, 1, 0.5, -0.5, 0, 2); this.cam2.position.z = 1;
    this.u = { image: { value: null }, teinte: { value: new THREE.Color(1, 1, 1) }, elan: { value: new THREE.Vector2() }, eclair: { value: 0 } };
    this.carton = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).translate(0.5, 0.5, 0), new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      // quelques prises le long du mouvement : l'arme file quand elle bouge vite
      fragmentShader: `varying vec2 vUv; uniform sampler2D image; uniform vec3 teinte; uniform vec2 elan; uniform float eclair;
        vec4 lire(vec2 p) { vec4 c = texture2D(image, clamp(p, 0.002, 0.998)); c.a *= step(0.0, p.x) * step(p.x, 1.0) * step(p.y, 1.0); return vec4(c.rgb * c.a, c.a); }
        void main() { vec4 c = vec4(0.0); if (dot(elan, elan) > 1e-5) { float g = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584)))); for (int k = 0; k < 9; k++) c += lire(vUv + elan * ((float(k) + g) / 9.0 - 0.5)); c /= 9.0; } else c = lire(vUv);
          if (c.a < 0.004) discard; vec3 q = c.rgb / c.a; q = q * teinte + q * vec3(1.0, 0.75, 0.42) * eclair * smoothstep(0.1, 1.0, vUv.y);
          gl_FragColor = vec4(min(q, 1.0), c.a); }` }));
    this.carton.frustumCulled = false; this.scene2.add(this.carton);
    const add = (map) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, toneMapped: false })); m.visible = false; m.renderOrder = -1; this.scene2.add(m); return m; };
    this.feu2 = add(this.eclat());
    const c = document.createElement("canvas"); c.width = 48; c.height = 16; const g = c.getContext("2d"), d = g.createLinearGradient(0, 0, 0, 16); [[0, "#5a3a10"], [0.3, "#f6d98a"], [0.5, "#d9a441"], [1, "#4a2f0c"]].forEach(([k, v]) => d.addColorStop(k, v)); g.fillStyle = d; g.beginPath(); g.roundRect(1, 2, 46, 12, 3); g.fill();
    const laiton = new THREE.CanvasTexture(c); laiton.colorSpace = THREE.NoColorSpace;
    this.etuis = Array.from({ length: 12 }, () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.33), new THREE.MeshBasicMaterial({ map: laiton, transparent: true, depthTest: false, depthWrite: false, toneMapped: false })); m.visible = false; m.renderOrder = 2; this.scene2.add(m); return { m, t: 0 }; }); this.nE = 0;
    const cf = document.createElement("canvas"); cf.width = cf.height = 64; const gf = cf.getContext("2d"), df = gf.createRadialGradient(32, 38, 0, 32, 34, 30); [[0, "rgba(255,240,190,1)"], [0.3, "rgba(255,180,70,.85)"], [0.65, "rgba(240,90,20,.4)"], [1, "rgba(180,30,0,0)"]].forEach(([k, v]) => df.addColorStop(k, v)); gf.fillStyle = df; gf.fillRect(0, 0, 64, 64);
    const tf = new THREE.CanvasTexture(cf); tf.colorSpace = THREE.NoColorSpace; this.flammes = Array.from({ length: 7 }, () => { const m = add(tf); m.renderOrder = 1; return m; });
    this.pt = [0.1, -0.1];
  }
  image(nom, pose) {
    const cle = nom + "_" + pose; if (this.images.has(cle)) return this.images.get(cle);
    const T = { t: null }; this.images.set(cle, T);
    new THREE.TextureLoader().load(`fps/${cle}.webp`, (t) => { t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 2; T.t = t; this.neuves = [...(this.neuves || []), t]; }, undefined, () => { T.perdue = true; });
    return T;
  }
  ejecter(A, i) {
    if (!VUES) return super.ejecter(A, i);
    const E = this.etuis[this.nE++ % this.etuis.length], h = Math.random, [x, y] = this.culot || this.pt; E.t = 0.7; E.x = x; E.y = y; E.vx = 0.55 + h() * 0.5; E.vy = 0.7 + h() * 0.5; E.w = 12 + h() * 20; E.k = i === 3 ? 0.055 : i === 6 ? 0.05 : i === 5 || i === 7 ? 0.036 : 0.026; if (i === 3) E.m.material.color.set(0xff6a50); else E.m.material.color.set(0xffffff);
  }
  maj(dt, e) { this.e = e; super.maj(dt, e); this.dt = Math.min(dt, 0.05); }
  // pose à montrer et mouvement propre à la pose : [nom, dx, dy, rotation, taille]
  pose(nom) {
    const P = VUES[nom], e = this.e, R = e.rech, t = this.tir, a = (k) => (P[k] ? k : "repos"), i = this.i, arc = (u) => Math.sin(Math.PI * borne(u, 0, 1));
    if (i === 0) { const u = t / 0.34; if (u < 1) { const c = this.coup % 2 ? "droite" : "gauche", s = c === "droite" ? 1 : -1; return u < 0.16 ? ["repos", s * 0.03 * u / 0.16, -0.04 * u / 0.16, 0, 1] : u < 0.62 ? [a(c), 0, -0.05 + 0.05 * arc((u - 0.16) / 0.46), s * 0.03, 0.9 + 0.16 * arc((u - 0.16) / 0.46)] : ["repos", s * 0.04 * (1 - u) / 0.38, -0.08 * (1 - u) / 0.38, 0, 1]; } return ["repos", 0, 0, 0, 1]; }
    if (i === 1) {        // la batte s'arme en arrière puis balaie l'écran, un coup de chaque côté
      const u = t / 0.42, s = this.coup % 2 ? 1 : -1; if (u >= 1) return ["repos", 0, 0, 0, 1];
      const k = (l) => { for (let n = 1; n < l.length; n++) if (u <= l[n][0]) { const w = doux((u - l[n - 1][0]) / (l[n][0] - l[n - 1][0])); return l[n][1].map((b, m) => melange(l[n - 1][1][m], b, w)); } return l.at(-1)[1]; };
      return ["repos", ...k(s > 0 ? [[0, [0, 0, 0, 1]], [0.2, [0.1, 0.02, -0.4, 1]], [0.55, [-0.5, -0.24, 0.34, 1.15]], [0.68, [-0.55, -0.4, 0.4, 1.12]], [1, [0, 0, 0, 1]]] : [[0, [0, 0, 0, 1]], [0.2, [-0.45, -0.2, 0.35, 1]], [0.55, [0.2, -0.1, -0.7, 1.15]], [0.68, [0.35, -0.25, -0.9, 1.1]], [1, [0, 0, 0, 1]]])];
    }
    if (i === 8 || i === 9) {
      const l = e.lancer; if (l >= 0) return l < 0.32 && P.goupille ? ["goupille", -0.03 * arc(l / 0.32), 0.02 * arc(l / 0.32), 0, 1] : l < 0.62 ? [a("arme"), (i === 9 ? -0.14 : 0) + 0.05 * doux(borne((l - 0.32) / 0.3, 0, 1)), i === 9 ? -0.03 : 0.02, -0.1 * doux(borne((l - 0.32) / 0.3, 0, 1)), 1] : [a("lance"), 0, 0.06 * arc((l - 0.55) / 0.5) - 0.7 * doux(borne((l - 0.78) / 0.22, 0, 1)), 0.05, 1.02];
      return e.vide ? null : ["repos", 0, 0, 0, 1];
    }
    if (R >= 0) {
      if (i === 3) return [a("recharge1"), 0.012 * Math.sin(R * 6.28), -0.03 + 0.045 * doux(borne(R / 0.65, 0, 1)) - 0.03 * doux(borne((R - 0.72) / 0.28, 0, 1)), 0.03, 1];
      const bas = -0.26 * (1 - doux(borne(R / 0.12, 0, 1))), va = (s, l) => doux(borne((R - s) / l, 0, 1));
      if (R < 0.08) return ["repos", 0, -0.25 * doux(R / 0.08), 0.12 * R / 0.08, 1];
      if (R > 0.92) return ["repos", 0, -0.22 * (1 - va(0.92, 0.08)), 0.06 * (1 - va(0.92, 0.08)), 1];
      if (P.recharge2 && R > 0.62) return ["recharge2", 0, -0.05 + 0.05 * va(0.62, 0.05) - 0.17 * va(0.86, 0.06), i === 2 ? -0.04 * arc((R - 0.72) / 0.14) : 0, 1 + 0.03 * arc((R - 0.62) / 0.12)];
      return [a("recharge1"), 0, bas - 0.16 * arc((R - 0.2) / 0.3) + 0.03 * va(0.55, 0.06) - (P.recharge2 ? 0 : 0.18 * va(0.84, 0.08)), 0.02, 1];
    }
    if (i === 3 && t < e.cadence) { const u = t / e.cadence; if (u > 0.3 && u < 0.74 && this.vise < 0.5) return [a("pompe"), 0.01, -0.03 * arc((u - 0.3) / 0.44), 0.05 * arc((u - 0.3) / 0.44), 1]; }
    if (i === 6 && P.culasse) { const u = t / Math.min(1.1, e.cadence); if (u > 0.24 && u < 0.88 && this.vise < 0.5) { const h = doux(borne((u - 0.24) / 0.1, 0, 1)) * (1 - doux(borne((u - 0.76) / 0.12, 0, 1))), tire = arc((u - 0.4) / 0.3); return ["culasse", 0.06 * h + 0.02 * tire, 0.2 * h - 0.025 * tire, -0.05 * h, 1]; } }
    return [this.vise > 0.55 && P.vise ? "vise" : "repos", 0, 0, 0, 1];
  }
  dessiner(rendu, taille) {
    if (VUES === false) return super.dessiner(rendu, taille);
    if (!VUES || !this.racine.visible || this.cacher || this.i < 0 || (this.i === 6 && this.vise > 0.92)) return;      // à la lunette, plus d'arme à l'écran
    const nom = NOMS[this.i], P = VUES[nom], G = REGLAGES[nom]; if (!P) return super.dessiner(rendu, taille);
    for (const k in P) this.image(nom, k);
    // les autres armes se chargent d'avance, une image à la fois : aucune attente en changeant d'arme
    if (!(this.tAvance > performance.now()) && ![...this.images.values()].some((T) => !T.t && !T.perdue)) { this.tAvance = performance.now() + 700; const c = NOMS.flatMap((n) => Object.keys(VUES[n] || {}).map((k) => [n, k])).find(([n, k]) => !this.images.has(n + "_" + k)); if (c) this.image(...c); }
    if (this.neuves) { for (const t of this.neuves) rendu.initTexture(t); this.neuves = null; }
    const q = this.pose(nom), asp = taille.x / Math.max(1, taille.y), V = doux(this.vise), L = 1 - V, C = this.carton; C.visible = false;
    if (q) {
      const [pose, dx, dy, rz, ta] = q, T = this.image(nom, pose).t || this.image(nom, "repos").t, v = this.image(nom, pose).t ? P[pose] : P.repos, vise = pose === "vise";
      if (!T) return;
      const e = (vise ? G.ev || 1 : G.e) * ta, course = this.elan || 0, sp = Math.sin(this.pas), cp = Math.abs(Math.cos(this.pas)), el = course * (0.15 + 0.85 * L), K = (this.cours || 0) * L;
      const I = this.inertie.x, S = this.sol.x, X = this.pos.x, Q = this.rot.x, leve = 1 - doux(this.leve), appui = vise ? 0.55 : 1;
      let bx, by;
      if (vise) { const o = G.o || [0, 0.5]; bx = -o[0] * e; by = -o[1] * e; }          // le point de visée tombe au milieu de l'écran
      else {
        const milieu = G.centre && pose !== "lance" && pose !== "arme"; bx = milieu ? 0 : Math.max(G.x || 0, asp / 2 - (v.w * e) / 2); by = -0.5 - (G.bas || 0) - 0.03 - Math.max(v.g, milieu ? v.d : 0) * e * 0.92;
        if (G.a && (pose === "repos" || pose === "pompe" || pose === "culasse")) { const n = Math.hypot(...G.a); bx = (-G.a[0] / n) * G.k - G.b[0] * e; by = (-G.a[1] / n) * G.k - G.b[1] * e; }
        // vers la visée : l'arme gagne le milieu, en montant
        if (P.vise) { bx = melange(bx, 0, V * 0.8); by += 0.12 * V; } else by -= 0 * V;
      }
      const x = bx + dx + (I[0] * 1.3 + sp * 0.016 * el + X[0] * 0.03) * appui - 0.04 * K, y = by + dy + (I[1] * 1.2 + S[0] * 0.6 - cp * 0.018 * el - 0.004) * appui + Math.sin(this.t * 1.7) * 0.0035 * (0.2 + 0.8 * L) + Q[0] * (vise ? 0.004 : 0.012) - X[2] * 0.018 - leve * 0.75 - 0.13 * K;
      const r = rz + (I[2] * 0.8 + sp * 0.012 * el) * appui + Q[2] * 0.008 + leve * 0.25 + 0.16 * K, z = e * (1 + X[2] * (vise ? 0.045 : 0.03));
      C.visible = true; this.u.image.value = T; C.scale.set(v.l * z, v.t * z, 1);
      // on tourne autour du bas de l'image, au milieu
      const cr = Math.cos(r), sr = Math.sin(r), px = v.x * z; C.rotation.z = r; const py = -v.b * z; C.position.set(x + px * cr - py * sr, y + px * sr + py * cr, 0);
      const c = this.u.elan.value; if (this.av && this.av.p === pose && this.av.i === this.i) c.set(borne((x - this.av.x) / (v.l * z) * 0.6, -0.08, 0.08), borne((y - this.av.y) / (v.t * z) * 0.6, -0.08, 0.08)); else c.set(0, 0); this.av = { x, y, p: pose, i: this.i };
      const b = (G.meche && G.meche[pose]) || (vise ? G.bv : G.b) || [v.x + v.l * 0.3, v.t * 0.95], pt = (w) => [x + (w[0] * cr - w[1] * sr) * z, y + (w[0] * sr + w[1] * cr) * z];
      this.pt = pt(b); this.culot = G.c && !vise ? pt(G.c) : [this.pt[0] + 0.03, this.pt[1] - 0.06];
    }
    const j = borne(0.36 + 0.64 * this.jour(), 0.36, 1), meche = C.visible && G.meche && G.meche[this.av.p], f = this.tFlamme > 0 && this.i > 1 && this.i !== 8 && this.i !== 9; this.u.teinte.value.setRGB(j * (0.9 + 0.1 * j), j * (0.94 + 0.06 * j), j); this.u.eclair.value = f ? 0.55 : meche ? 0.22 + 0.06 * Math.sin(this.t * 19) * Math.sin(this.t * 7.3) : 0;
    const F = this.feu2; F.visible = !!f && C.visible; if (f) { const s = (G.f || 0.2) * (0.85 + Math.random() * 0.4) * (V > 0.5 ? 0.75 : 1); F.scale.set(s, s, 1); F.position.set(this.pt[0], this.pt[1], 0); F.rotation.z = Math.random() * 6.28; }
    // cocktail Molotov : la mèche brûle, la flamme se couche quand le bras bouge
    for (const [k, m] of this.flammes.entries()) { m.visible = !!meche; if (!meche) continue; const [cx, cy] = this.pt, t = this.t * (2.1 + k * 0.7) + k * 0.33, a = t % 1, h = 0.012 + 0.12 * a, w = 0.1 * (1 - a * 0.75) * (0.85 + 0.15 * Math.sin(this.t * 23 + k)); m.scale.set(w, w * 1.7, 1); m.position.set(cx + Math.sin(this.t * 9 + k * 2) * 0.012 * a - this.u.elan.value.x * a * 0.8, cy + h, 0); m.material.opacity = 0.75 * Math.min(1, a * 6) * (1 - a); }
    for (const E of this.etuis) { E.m.visible = E.t > 0; if (E.t <= 0) continue; const d = this.dt || 0.016; E.t -= d; E.vy -= 3.4 * d; E.x += E.vx * d; E.y += E.vy * d; E.m.position.set(E.x, E.y, 0); E.m.rotation.z += E.w * d; E.m.scale.set(E.k, E.k, 1); }
    this.cam2.left = -asp / 2; this.cam2.right = asp / 2; this.cam2.updateProjectionMatrix();
    const auto = rendu.autoClear; rendu.autoClear = false; rendu.render(this.scene2, this.cam2); rendu.autoClear = auto; this.asp = asp;
  }
  bouche(camera, sortie) {
    if (!VUES) return super.bouche(camera, sortie);
    const h = Math.tan((camera.fov * Math.PI) / 360) * 2 * 0.9; return sortie.set(this.pt[0] * h, this.pt[1] * h, -0.9).applyQuaternion(camera.quaternion).add(camera.position);
  }
}
