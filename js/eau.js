// Eau : lacs (plan d'eau à niveau constant), rivières et ruisseaux (nappe posée sur le LiDAR, qui est plat sur
// l'eau et suit la pente des rivières), courant de l'amont vers l'aval (carte de flux), vaguelettes de vent,
// reflet du ciel (Fresnel), reflet du soleil, et simulation d'ondes (équation des ondes, 32 m autour du joueur).
import * as THREE from "../vendor/three.module.min.js";

export const EAU = {
  temps: { value: 0 },
  soleilDir: { value: new THREE.Vector3(0, 1, 0) },
  soleilCouleur: { value: new THREE.Color(1, 0.95, 0.85) },
  cielHaut: { value: new THREE.Color(0x3b78c4) },
  cielBas: { value: new THREE.Color(0xdce6ee) },
  simZone: { value: new THREE.Vector4(0, 0, 32, 0) },
  sim: { value: null },
};

// ------------------------------------------------------------------ carte de normales des vagues (raccordable)
export function texVagues() {
  const n = 256, h = new Float32Array(n * n);
  let g = 5;
  const al = () => ((g = (g * 16807) % 2147483647) / 2147483647);
  const ondes = [];
  for (let k = 0; k < 28; k++) {
    const fx = Math.round((al() - 0.5) * 2 * (2 + k * 0.6)), fy = Math.round((al() - 0.5) * 2 * (2 + k * 0.6));
    if (!fx && !fy) continue;
    ondes.push([fx, fy, al() * 6.283, 1 / Math.hypot(fx, fy) ** 1.2]);
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let s = 0;
    for (const [fx, fy, ph, a] of ondes) s += a * Math.sin(6.2832 * (fx * i + fy * j) / n + ph);
    h[j * n + i] = s;
  }
  const d = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const hx = h[j * n + ((i + 1) % n)] - h[j * n + ((i - 1 + n) % n)];
    const hy = h[((j + 1) % n) * n + i] - h[((j - 1 + n) % n) * n + i];
    const k = 4 * (j * n + i);
    d[k] = Math.max(0, Math.min(255, 128 + hx * 90));
    d[k + 1] = Math.max(0, Math.min(255, 128 + hy * 90));
    d[k + 2] = 255; d[k + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// ------------------------------------------------------------------ simulation d'ondes autour du joueur
export class SimEau {
  constructor(n = 128, taille = 32) {
    this.n = n; this.taille = taille; this.cel = taille / n;
    this.h = new Float32Array(n * n); this.p = new Float32Array(n * n);
    this.cx = 0; this.cz = 0;
    this.octets = new Uint8Array(n * n);
    this.tex = new THREE.DataTexture(this.octets, n, n, THREE.RedFormat, THREE.UnsignedByteType);
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter;
    this.tex.needsUpdate = true;
    EAU.sim.value = this.tex;
    this.acc = 0;
  }
  // recentre la grille sur (x, z) monde, par pas entiers de cellule (les ondes restent en place)
  centrer(x, z) {
    const n = this.n, c = this.cel;
    const di = Math.round((x - this.cx) / c), dj = Math.round((z - this.cz) / c);
    if (!di && !dj) return;
    if (Math.abs(di) >= n || Math.abs(dj) >= n) { this.h.fill(0); this.p.fill(0); }
    else for (const A of [this.h, this.p]) {
      const B = new Float32Array(n * n);
      for (let j = 0; j < n; j++) {
        const sj = j + dj;
        if (sj < 0 || sj >= n) continue;
        for (let i = 0; i < n; i++) { const si = i + di; if (si >= 0 && si < n) B[j * n + i] = A[sj * n + si]; }
      }
      A.set(B);
    }
    this.cx += di * c; this.cz += dj * c;
  }
  impulsion(x, z, force, rayon = 0.6) {
    const n = this.n, c = this.cel;
    const ic = (x - this.cx) / c + n / 2, jc = (z - this.cz) / c + n / 2, r = rayon / c;
    for (let j = Math.max(1, Math.floor(jc - r)); j <= Math.min(n - 2, Math.ceil(jc + r)); j++)
      for (let i = Math.max(1, Math.floor(ic - r)); i <= Math.min(n - 2, Math.ceil(ic + r)); i++) {
        const d = Math.hypot(i - ic, j - jc) / r;
        if (d < 1) this.h[j * n + i] -= force * (1 - d * d);
      }
  }
  pas() {
    const n = this.n, h = this.h, p = this.p;
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) {
      const k = j * n + i;
      p[k] = ((h[k - 1] + h[k + 1] + h[k - n] + h[k + n]) * 0.5 - p[k]) * 0.986;
    }
    this.h = p; this.p = h;
  }
  maj(dt, x, z) {
    this.centrer(x, z);
    this.acc = Math.min(this.acc + dt, 0.1);
    while (this.acc >= 1 / 60) { this.pas(); this.acc -= 1 / 60; }
    const h = this.h, o = this.octets;
    for (let k = 0; k < h.length; k++) o[k] = Math.max(0, Math.min(255, 128 + h[k] * 420));
    this.tex.needsUpdate = true;
    EAU.simZone.value.set(this.cx, this.cz, this.taille, 1);
  }
}

// ------------------------------------------------------------------ matériau
const VS = `
      #include <common>
      #include <fog_pars_vertex>
      attribute float aLac;
      varying vec3 vMonde; varying vec2 vUv; varying float vLac;
      void main() {
        vUv = uv; vLac = aLac;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vMonde = (modelMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`;
const FS = `
      uniform float temps; uniform sampler2D masqueEau, masqueRoutes, flux, vagues, sim;
      uniform vec3 soleilDir, soleilCouleur, cielHaut, cielBas; uniform vec4 simZone;
      #include <common>
      #include <fog_pars_fragment>
      varying vec3 vMonde; varying vec2 vUv; varying float vLac;
      vec2 vg(vec2 p) { return texture2D(vagues, p).rg * 2.0 - 1.0; }
      void main() {
        float a = vLac > 0.5 ? 1.0 : smoothstep(0.25, 0.6, texture2D(masqueEau, vUv).r);
        vec3 mr = texture2D(masqueRoutes, vUv).rgb;
        a *= 1.0 - smoothstep(0.3, 0.6, max(mr.r, max(mr.g, mr.b))) * (1.0 - vLac);
        if (a < 0.01) discard;
        vec2 p = vMonde.xz;
        // courant : deux phases décalées (carte de flux), plus lent sur les lacs (sans courant)
        vec3 fl = texture2D(flux, vUv).rgb;
        vec2 f = (fl.rg * 2.0 - 1.0) * fl.b * (1.0 - vLac);
        f = vec2(f.x, -f.y) * 2.2;
        float ph0 = fract(temps * 0.25), ph1 = fract(temps * 0.25 + 0.5);
        float w0 = 1.0 - abs(1.0 - 2.0 * ph0);
        vec2 c0 = vg(p / 6.0 - f * ph0 * 0.6), c1 = vg(p / 6.0 - f * ph1 * 0.6 + 0.37);
        vec2 pente = mix(c1, c0, w0) * 0.35 * length(f) / max(length(f), 0.3);
        // vent : vaguelettes qui glissent
        pente += vg(p / 11.0 + temps * vec2(0.013, 0.009)) * 0.22 + vg(p / 3.7 - temps * vec2(0.011, 0.02)) * 0.16 + vg(p / 1.3 + temps * vec2(0.03, -0.02)) * 0.06;
        // ondes simulées autour du joueur
        vec2 su = (p - simZone.xy) / simZone.z + 0.5;
        if (simZone.w > 0.5 && su.x > 0.0 && su.y > 0.0 && su.x < 1.0 && su.y < 1.0) {
          float e = 1.0 / 128.0;
          float hx = texture2D(sim, su + vec2(e, 0.0)).r - texture2D(sim, su - vec2(e, 0.0)).r;
          float hz = texture2D(sim, su + vec2(0.0, e)).r - texture2D(sim, su - vec2(0.0, e)).r;
          float bord = smoothstep(0.0, 0.1, min(min(su.x, su.y), min(1.0 - su.x, 1.0 - su.y)));
          pente += vec2(hx, hz) * 9.0 * bord;
        }
        vec3 N = normalize(vec3(-pente.x, 1.0, -pente.y));
        vec3 V = normalize(cameraPosition - vMonde);
        vec3 R = reflect(-V, N);
        float fres = 0.02 + 0.80 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
        vec3 ciel = mix(cielBas, cielHaut, pow(clamp(R.y, 0.0, 1.0), 0.5)) * mix(0.55, 0.95, smoothstep(0.02, 0.35, R.y));   // en rasant : berges et arbres
        float jour = clamp(soleilDir.y * 3.0 + 0.3, 0.15, 1.0);
        vec3 fond = (vLac > 0.5 ? vec3(0.030, 0.062, 0.058) : vec3(0.058, 0.072, 0.036)) * jour + cielHaut * 0.03;
        float spec = pow(max(dot(R, soleilDir), 0.0), 420.0) * 9.0 * jour;
        vec3 c = mix(fond, ciel, fres) + soleilCouleur * spec;
        gl_FragColor = vec4(c, a * (0.82 + 0.18 * fres));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`;
let VAGUES = null;
function creerMateriau(masqueEau, masqueRoutes, flux) {
  VAGUES = VAGUES || texVagues();
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    vertexShader: VS, fragmentShader: FS,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      temps: EAU.temps, soleilDir: EAU.soleilDir, soleilCouleur: EAU.soleilCouleur, cielHaut: EAU.cielHaut,
      cielBas: EAU.cielBas, simZone: EAU.simZone, sim: EAU.sim, vagues: { value: VAGUES },
      masqueEau: { value: masqueEau }, masqueRoutes: { value: masqueRoutes }, flux: { value: flux },
    },
  });
  m.userData.dalle = true;
  return m;
}

// ------------------------------------------------------------------ carte de flux d'une dalle
// R, G = direction du courant (0,5 = nul), B = vitesse ; dessinée le long des cours d'eau permanents
function carteFlux(h, o, taille = 256) {
  const c = document.createElement("canvas");
  c.width = c.height = taille;
  const g = c.getContext("2d");
  g.fillStyle = "rgb(128,128,0)"; g.fillRect(0, 0, taille, taille);
  g.lineCap = "round"; g.lineJoin = "round";
  const px = taille / 1000;
  const X = (x) => (x - o[0]) * px, Y = (y) => (1000 - (y - o[1])) * px;
  const cours = (h ? h.cours : []).filter((c) => c.perm).sort((a, b) => b.w - a.w);
  for (const k of cours) {
    const large = k.w >= 14 ? 70 : Math.max(k.w * 3, 8), vitesse = k.w >= 14 ? 120 : 200;
    g.lineWidth = large * px;
    for (let i = 0; i < k.p.length - 1; i++) {
      const [x1, y1] = k.p[i], [x2, y2] = k.p[i + 1], L = Math.hypot(x2 - x1, y2 - y1) || 1;
      g.strokeStyle = `rgb(${Math.round(128 + 127 * (x2 - x1) / L)},${Math.round(128 + 127 * (y2 - y1) / L)},${vitesse})`;
      g.beginPath(); g.moveTo(X(x1), Y(y1)); g.lineTo(X(x2), Y(y2)); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
  return t;
}

// ------------------------------------------------------------------ maillages d'une dalle
// d : dalle (d.h grille 251 x 251 au pas de 4 m, d.o coin) ; h : hydro de la dalle ; eau, routes : masques.
// Renvoie { groupe, textures } (textures à libérer avec la dalle).
export function construireEauDalle(d, h, eau, routes, N = 251, PAS = 4, mer = null) {
  const groupe = new THREE.Group();
  const flux = carteFlux(h, d.o);
  const mat = creerMateriau(eau, routes, flux);
  const pos = [], uv = [], lac = [], idx = [];
  const o = d.o;
  // 1. lacs : plan d'eau à niveau constant (construit par la dalle de son premier sommet)
  for (const s of h ? h.surfaces : []) {
    if (!s.lac) continue;
    const [x0, y0] = s.r[0];
    if (x0 < o[0] || x0 >= o[0] + 1000 || y0 < o[1] || y0 >= o[1] + 1000) continue;
    const contour = s.r.map(([x, y]) => new THREE.Vector2(x, y));
    const trous = s.trous.map((t) => t.map(([x, y]) => new THREE.Vector2(x, y)));
    const tris = THREE.ShapeUtils.triangulateShape(contour, trous);
    const tous = [...s.r, ...s.trous.flat()];
    const base = pos.length / 3;
    for (const [x, y] of tous) { pos.push(x - o[0], s.z, -(y - o[1])); uv.push((x - o[0]) / 1000, (y - o[1]) / 1000); lac.push(1); }
    for (const [a, b, c] of tris) idx.push(base + a, base + c, base + b);
  }
  // 2. rivières et ruisseaux : nappe sur le sol LiDAR, mailles qui touchent de l'eau courante (canal R du masque)
  const T = eau.image.width, pix = eau.image.getContext("2d").getImageData(0, 0, T, T).data;
  const r = T / 1000 * PAS;          // pixels par maille
  const M = N - 1, garde = new Uint8Array(M * M);
  // sous la nappe de la mer (océan, estuaire), pas de seconde nappe posée sur le fond
  const sousMer = (i, j) => { const k = j * N + i; return Math.max(d.h[k], d.h[k + 1], d.h[k + N], d.h[k + N + 1]) < mer.niveau && mer.estMer(o[0] + (i + 0.5) * PAS, o[1] + 1000 - (j + 0.5) * PAS); };
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    let v = 0;
    if (d.mer && sousMer(i, j)) continue;
    for (let jj = Math.floor(j * r) - 1; jj <= Math.ceil((j + 1) * r) && !v; jj++)
      for (let ii = Math.floor(i * r) - 1; ii <= Math.ceil((i + 1) * r); ii++) {
        if (ii < 0 || jj < 0 || ii >= T || jj >= T) continue;
        if (pix[4 * (jj * T + ii)] > 40) { v = 1; break; }
      }
    garde[j * M + i] = v;
  }
  const num = new Int32Array(N * N).fill(-1);
  const sommet = (i, j) => {
    const k = j * N + i;
    if (num[k] < 0) {
      num[k] = pos.length / 3;
      const x = i * PAS, y = 1000 - j * PAS;
      pos.push(x, d.h[k] + 0.07, -y); uv.push(x / 1000, y / 1000); lac.push(0);
    }
    return num[k];
  };
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    if (!garde[j * M + i]) continue;
    const a = sommet(i, j), b = sommet(i + 1, j), c = sommet(i, j + 1), e = sommet(i + 1, j + 1);
    idx.push(a, c, b, b, c, e);
  }
  if (idx.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute("aLac", new THREE.Float32BufferAttribute(lac, 1));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.renderOrder = 2;
    groupe.add(m);
  }
  return { groupe, textures: [flux], materiau: mat };
}
