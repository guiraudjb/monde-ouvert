// Construction du monde de Duras à partir des données IGN préparées (web/data).
// Repère : x = est, y = nord, z = altitude (m). Three.js : X = x, Y = z - zmin, Z = -y.
import * as THREE from "../vendor/three.module.min.js";
import { PBR, SCANS, ENTETE, couche } from "./pbr.js";
import { ALLEGE, Q, BLOC, TACHES, matiere, micro } from "./rendu.js";

export const TAILLE_TRONCON = 250; // m, découpage en tronçons pour le tri par la caméra

export async function chargerDonnees(base = "data/") {
  const [monde, bat, terrainBuf, arbresBuf, toitsBuf] = await Promise.all([
    fetch(base + "monde.json").then((r) => r.json()),
    fetch(base + "batiments.json").then((r) => r.json()),
    fetch(base + "terrain.bin").then((r) => r.arrayBuffer()),
    fetch(base + "arbres.bin").then((r) => r.arrayBuffer()),
    fetch(base + "toits.bin").then((r) => r.arrayBuffer()),
  ]);
  const ortho = await new THREE.TextureLoader().loadAsync(base + "ortho.jpg");
  ortho.colorSpace = THREE.SRGBColorSpace;
  ortho.anisotropy = 8;
  return { monde, bat, terrain: new Uint16Array(terrainBuf), arbres: new Float32Array(arbresBuf), toits: new Uint16Array(toitsBuf), ortho };
}

// ---------------------------------------------------------------- terrain
// Grain de détail (motif de bruit répété tous les 3 m) multiplié à l'orthophoto,
// pour que le sol ne paraisse pas flou à hauteur d'homme ; il s'efface avec la distance.
export function textureDetail() {
  const n = 256, c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d"), img = g.createImageData(n, n);
  const v = new Float32Array(n * n);
  for (const [f, a] of [[4, 0.5], [16, 0.3], [64, 0.2]]) { // bruit de valeur sur 3 octaves, raccordable
    const grille = Array.from({ length: f * f }, () => Math.random());
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const gx = (x / n) * f, gy = (y / n) * f, i = Math.floor(gx), j = Math.floor(gy);
      const tx = gx - i, ty = gy - j, s = (t) => t * t * (3 - 2 * t);
      const G = (a2, b2) => grille[((b2 % f) * f) + (a2 % f)];
      const h = G(i, j) * (1 - s(tx)) + G(i + 1, j) * s(tx), b = G(i, j + 1) * (1 - s(tx)) + G(i + 1, j + 1) * s(tx);
      v[y * n + x] += (h * (1 - s(ty)) + b * s(ty)) * a;
    }
  }
  for (let k = 0; k < n * n; k++) {
    const val = 255 * (0.72 + 0.56 * (v[k] - 0.5) + (Math.random() - 0.5) * 0.12);
    img.data[4 * k] = img.data[4 * k + 1] = img.data[4 * k + 2] = val; img.data[4 * k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Masque des voies, à la résolution de l'orthophoto : R = goudron, G = gravier, B = terre.
// Largeurs : BD TOPO (largeur de chaussée) + accotement ; sinon valeur par nature.
const VOIES = {
  "Route à 1 chaussée": ["goudron", 0], "Route à 2 chaussées": ["goudron", 10], "Rond-point": ["goudron", 0],
  "Bretelle": ["goudron", 5], "Type autoroutier": ["goudron", 12],
  "Route empierrée": ["gravier", 3.2], "Escalier": ["gravier", 1.8],
  "Chemin": ["terre", 2.6], "Sentier": ["terre", 1.3],
};
const CANAL = { goudron: "rgb(255,0,0)", gravier: "rgb(0,255,0)", terre: "rgb(0,0,255)" };

export function masqueRoutes(rues, o, taille = 1024) {
  // o = coin sud-ouest de la dalle (repère du jeu), dalle de 1000 m
  const c = document.createElement("canvas");
  c.width = c.height = taille;
  const g = c.getContext("2d");
  g.fillStyle = "#000"; g.fillRect(0, 0, taille, taille);
  g.globalCompositeOperation = "lighter";
  g.lineCap = "round"; g.lineJoin = "round";
  const px = taille / 1000;
  const stats = {};
  for (const genre of ["terre", "gravier", "goudron"]) {
    for (const r of rues) {
      const v = VOIES[r.nat];
      if (!v || v[0] !== genre) continue;
      const largeur = (r.l || v[1] || 4) + (genre === "goudron" ? 0.6 : 0);
      g.strokeStyle = CANAL[genre];
      g.lineWidth = Math.max(largeur * px, 1.5);
      g.beginPath();
      r.p.forEach(([x, y], k) => (k ? g.lineTo : g.moveTo).call(g, (x - o[0]) * px, (1000 - (y - o[1])) * px));
      g.stroke();
      stats[r.nat] = (stats[r.nat] || 0) + 1;
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  t.userData.stats = stats;
  return t;
}

// Masque de l'eau d'une dalle : R = eau courante (rivières, ruisseaux permanents), G = lit à sec (intermittent), B = lacs.
export function masqueEau(h, o, taille = 512) {
  const c = document.createElement("canvas");
  c.width = c.height = taille;
  const g = c.getContext("2d");
  g.fillStyle = "#000"; g.fillRect(0, 0, taille, taille);
  g.globalCompositeOperation = "lighter";
  g.lineCap = "round"; g.lineJoin = "round";
  const px = taille / 1000;
  const X = (x) => (x - o[0]) * px, Y = (y) => (1000 - (y - o[1])) * px;
  const trace = (pts) => pts.forEach(([x, y], k) => (k ? g.lineTo : g.moveTo).call(g, X(x), Y(y)));
  if (h) {
    const B = [[1, 0, 20 - o[0]], [-1, 0, o[0] + 1020], [0, 1, 20 - o[1]], [0, -1, o[1] + 1020]];
    const decouper = (r) => { for (const [a, b, c] of B) { const s = []; for (let i = 0; i < r.length; i++) { const u = r[i], v = r[(i + 1) % r.length], du = a * u[0] + b * u[1] + c, dv = a * v[0] + b * v[1] + c; if (du >= 0) s.push(u); if (du >= 0 !== dv >= 0) { const t = du / (du - dv); s.push([u[0] + t * (v[0] - u[0]), u[1] + t * (v[1] - u[1])]); } } r = s; if (!r.length) break; } return r; };
    for (const sf of h.surfaces) {
      g.fillStyle = sf.lac ? "rgb(0,0,255)" : "rgb(255,0,0)";
      g.beginPath();
      trace(decouper(sf.r)); g.closePath();
      for (const t of sf.trous) { trace(decouper(t)); g.closePath(); }
      g.fill("evenodd");
    }
    for (const c of h.cours) {
      g.strokeStyle = c.perm ? "rgb(255,0,0)" : "rgb(0,255,0)";
      g.lineWidth = Math.max(c.w * px, 1.2);
      g.beginPath(); trace(c.p); g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}

export const TEMPS = { value: 0 };
let DETAIL = null, NOIR = null;
export function ajouterDetail(mat, masque, eau = null, fosses = null) {
  const detail = DETAIL || (DETAIL = textureDetail());
  if (!eau) eau = NOIR || (NOIR = new THREE.DataTexture(new Uint8Array(4), 1, 1));
  NOIR && (NOIR.needsUpdate = true);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.detail = { value: detail };
    sh.uniforms.masque = { value: masque };
    sh.uniforms.masqueEau = { value: eau };
    sh.uniforms.masqueFosses = { value: fosses || NOIR || (NOIR = new THREE.DataTexture(new Uint8Array(4), 1, 1)) };
    sh.uniforms.temps = TEMPS; sh.uniforms.taches = TACHES;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vMonde;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvMonde = (modelMatrix * vec4(position, 1.0)).xyz;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform sampler2D detail;\nuniform sampler2D masque;\nuniform sampler2D masqueEau;\nuniform sampler2D masqueFosses;\nuniform sampler2D taches;\nuniform float temps;\nvarying vec3 vMonde;")
      .replace("#include <map_fragment>", `#include <map_fragment>
        float dCam = length(vMonde - cameraPosition);
        vec3 mq = texture2D(masque, vMapUv).rgb;
        // fossés : le sol est percé, l'auge (campagne.js) est dessous
        vec3 mf = texture2D(masqueFosses, vMapUv).rgb; if ((mf.r > 0.5 || mf.g > 0.5) && mq.r < 0.3 && mq.g < 0.3) discard;
        float n1 = texture2D(detail, vMonde.xz / 1.3).r, n2 = texture2D(detail, vMonde.xz / 23.0).r;
        #ifdef SCAN
        float quoi = mq.r > 0.5 ? ${couche("asphalte")}.0 : mq.g > 0.5 ? ${couche("gravier")}.0 : mq.b > 0.5 ? ${couche("terre")}.0 : diffuseColor.g * 1.03 - max(diffuseColor.r, diffuseColor.b) > 0.004 ? ${couche("herbe")}.0 : ${couche("terre")}.0;
        vec2 qs = vLs.xz * vec2(0.5, -0.5); vec3 scan = pbrCouleur(qs, quoi); float proche = 1.0 - smoothstep(60.0, 160.0, dCam);
        #endif
        vec3 goudron = vec3(0.122, 0.121, 0.120) * (0.7 + 0.6 * n1) * (0.8 + 0.4 * n2);
        vec3 gravier = vec3(0.52, 0.48, 0.41) * (0.7 + 0.6 * n1);
        vec3 terre = vec3(0.42, 0.34, 0.24) * (0.75 + 0.5 * n1);
        // herbe : là où la photo est verte, teinte et brins de près (la photo seule est floue)
        float verte = smoothstep(-0.01, 0.03, diffuseColor.g * 1.03 - max(diffuseColor.r, diffuseColor.b)) * (1.0 - smoothstep(25.0, 110.0, dCam));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.125, 0.05) * (0.45 + 1.1 * n1), verte * 0.6);
        // ombres déjà présentes dans la photo (ruelles, pied des murs) : de près, sol neutre, sinon l'ombre du jeu s'y ajoute et tout est noir
        float lumPhoto = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        float ombreePhoto = (1.0 - smoothstep(0.03, 0.12, lumPhoto)) * (1.0 - verte) * (1.0 - smoothstep(60.0, 220.0, dCam));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.165, 0.155, 0.135) * (0.7 + 0.6 * n1), ombreePhoto * 0.85);
        // eau : lit à sec (intermittent) puis eau courante / plans d'eau, sous les routes (buses, ponts)
        vec3 me = texture2D(masqueEau, vMapUv).rgb;
        float mouille = max(me.r, me.b);
        float rive = smoothstep(0.05, 0.45, max(mouille, me.g));
        diffuseColor.rgb *= 1.0 - 0.25 * rive;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.19, 0.16, 0.12) * (0.75 + 0.5 * n1), smoothstep(0.3, 0.7, me.g) * 0.75);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.13, 0.09) * (0.7 + 0.6 * n1), smoothstep(0.3, 0.7, mouille) * 0.85);
        float bord = 0.35;
        diffuseColor.rgb = mix(diffuseColor.rgb, terre, smoothstep(bord, 0.8, mq.b) * 0.85);
        diffuseColor.rgb = mix(diffuseColor.rgb, gravier, smoothstep(bord, 0.8, mq.g) * 0.9);
        diffuseColor.rgb = mix(diffuseColor.rgb, goudron, smoothstep(0.42, 0.62, mq.r));
        // places : dallage calcaire (joints en quinconce) sur la teinte de la photo, éclaircie
        float pv = smoothstep(0.3, 0.7, mf.b) * (1.0 - smoothstep(0.42, 0.62, mq.r));
        if (pv > 0.0) {
          vec2 q = vMonde.xz / vec2(0.62, 0.42);
          q.x += 0.5 * mod(floor(q.y), 2.0);
          vec2 f = abs(fract(q) - 0.5);
          float joint = smoothstep(0.43, 0.49, max(f.x * 1.0, f.y * 1.0));
          float pierre = 0.88 + 0.24 * texture2D(detail, floor(q) / 7.3).r;
          vec3 dalle = mix(diffuseColor.rgb, vec3(0.56, 0.52, 0.45), 0.45) * pierre * (1.0 - 0.35 * joint);
          diffuseColor.rgb = mix(diffuseColor.rgb, dalle, pv * (1.0 - smoothstep(60.0, 200.0, dCam) * 0.6));
        }
        float dt = texture2D(detail, vMonde.xz / 3.0).r * texture2D(detail, vMonde.xz / 17.0).r * 1.9;
        diffuseColor.rgb *= mix(dt, 1.0, max(smoothstep(20.0, 160.0, dCam), max(smoothstep(0.42, 0.62, mq.r), ombreePhoto * 0.85)));   // ni le goudron ni le sol ombré : ils ont déjà leur grain
        #ifdef SCAN
        diffuseColor.rgb *= mix(vec3(1.0), scan, 0.85 * proche * (1.0 - pv)); diffuseColor.rgb *= 1.0 + 0.55 * verte * (1.0 - pv);
        #endif
        // taches larges (terre, mousse, herbe sèche) : casse l'uniformité de la photo vue de près
        vec3 tk = texture2D(taches, vMonde.xz / 41.0).rgb - 0.5;
        float nat = 1.0 - max(smoothstep(0.42, 0.62, mq.r), pv);
        diffuseColor.rgb *= 1.0 + nat * vec3(0.30, 0.18, 0.10) * tk.r + 0.22 * tk.g;`);
    if (PBR) {
      Object.assign(sh.uniforms, SCANS);
      sh.vertexShader = sh.vertexShader.replace("varying vec3 vMonde;", "varying vec3 vMonde, vLs, vNs;").replace("vMonde = (", "vLs = position; vNs = normal; vMonde = (");
      sh.fragmentShader = sh.fragmentShader.replace("varying vec3 vMonde;", "varying vec3 vMonde;\n#define SCAN\n" + ENTETE)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, max(0.35, texture(pbrR, vec3(qs, quoi)).b * 1.1), 0.7);")
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n  if (dCam < 60.0) { vec2 ns = (texture(pbrR, vec3(qs, quoi)).rg - 0.502) * 1.6 * (1.0 - smoothstep(25.0, 60.0, dCam)) * (1.0 - rive); normal = normalize(normal + mat3(viewMatrix) * vec3(ns.x, 0.0, -ns.y)); }");
    } else if (Q.relief) sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_maps>", `
        { // micro-relief du sol, effacé avec la distance
          float fr = 1.0 - smoothstep(8.0, 45.0, dCam);
          if (fr > 0.0) {
            vec2 q = vMonde.xz / 1.3; float e = 1.0 / 256.0, z0 = texture2D(detail, q).r;
            vec3 pente = vec3(z0 - texture2D(detail, q + vec2(e, 0.0)).r, 0.0, z0 - texture2D(detail, q + vec2(0.0, e)).r) * 3.2 * fr;
            normal = normalize(normal + (viewMatrix * vec4(pente, 0.0)).xyz);
          }
        }`);
  };
}

export class Terrain {
  constructor(monde, brut, decimation = 2) {
    const t = monde.terrain;
    this.demi = monde.cote / 2;
    this.n0 = t.n;
    this.pas0 = t.pas;
    this.zmin = t.zmin;
    // grille décimée (celle du maillage) : la marche suit exactement le sol affiché
    this.d = decimation;
    this.n = Math.floor((t.n - 1) / decimation) + 1;
    this.pas = t.pas * decimation;
    this.h = new Float32Array(this.n * this.n);
    for (let j = 0; j < this.n; j++)
      for (let i = 0; i < this.n; i++)
        this.h[j * this.n + i] = brut[j * decimation * t.n + i * decimation] * t.echelle; // au-dessus de zmin
    // centre du pixel (0,0) de la grille d'origine
    this.x0 = -this.demi + this.pas0 / 2;
    this.y0 = this.demi - this.pas0 / 2; // ligne 0 = nord
  }

  // hauteur Three (au-dessus de zmin) en (x, y) local, interpolée sur les triangles du maillage
  hauteur(x, y) {
    const fi = Math.min(Math.max((x - this.x0) / this.pas, 0), this.n - 1.0001);
    const fj = Math.min(Math.max((this.y0 - y) / this.pas, 0), this.n - 1.0001);
    const i = Math.floor(fi), j = Math.floor(fj);
    const tx = fi - i, ty = fj - j, n = this.n, h = this.h;
    const a = h[j * n + i], b = h[j * n + i + 1], c = h[(j + 1) * n + i], d = h[(j + 1) * n + i + 1];
    // même découpage que PlaneGeometry : (a, c, b) et (c, d, b)
    if (tx + ty <= 1) return a + (b - a) * tx + (c - a) * ty;
    return d + (c - d) * (1 - tx) + (b - d) * (1 - ty);
  }

  construire(ortho, masque) {
    const groupe = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ map: ortho });
    ajouterDetail(mat, masque);
    const cellsParTroncon = Math.round(TAILLE_TRONCON / this.pas);
    const n = this.n;
    for (let cj = 0; cj < n - 1; cj += cellsParTroncon) {
      for (let ci = 0; ci < n - 1; ci += cellsParTroncon) {
        const ni = Math.min(cellsParTroncon, n - 1 - ci), nj = Math.min(cellsParTroncon, n - 1 - cj);
        const pos = [], uv = [], idx = [];
        for (let j = 0; j <= nj; j++)
          for (let i = 0; i <= ni; i++) {
            const gi = ci + i, gj = cj + j;
            const x = this.x0 + gi * this.pas, y = this.y0 - gj * this.pas;
            pos.push(x, this.h[gj * n + gi], -y);
            uv.push((x + this.demi) / (2 * this.demi), (y + this.demi) / (2 * this.demi));
          }
        const w = ni + 1;
        for (let j = 0; j < nj; j++)
          for (let i = 0; i < ni; i++) {
            const a = j * w + i, b = a + 1, c = a + w, d = c + 1;
            idx.push(a, c, b, c, d, b);
          }
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex(idx);
        g.computeVertexNormals();
        g.computeBoundingSphere();
        const m = new THREE.Mesh(g, mat);
        m.receiveShadow = true;
        groupe.add(m);
      }
    }
    // jupe autour de la zone pour ne pas voir le vide
    const jupe = new THREE.Mesh(
      new THREE.RingGeometry(this.demi * 1.42, this.demi * 6, 4, 1, Math.PI / 4),
      new THREE.MeshLambertMaterial({ color: 0x6f7f4a })
    );
    jupe.rotation.x = -Math.PI / 2;
    jupe.position.y = 20;
    groupe.add(jupe);
    return groupe;
  }
}

// ---------------------------------------------------------------- bâtiments
const TEINTES = {
  maison: [0xe3d3b0, 0xd9c49b, 0xeadcc0, 0xcfb88f, 0xe6d6b8],
  chateau: [0xcdb68c],
  eglise: [0xc9b48c],
  annexe: [0xb9a27e, 0xc8b48f],
  hangar: [0xa9a9a2, 0xb5b0a0],
  serre: [0xdfe8e8],
};

function texturesMurs() {
  // façade : enduit + fenêtres à volets, motif de 3 m x 3 m (un étage)
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 128, 128);
  for (let k = 0; k < 400; k++) { // grain de l'enduit
    g.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`;
    g.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
  }
  g.fillStyle = "#5c6a73"; g.fillRect(48, 30, 32, 52);      // vitre
  g.fillStyle = "#6f8f84"; g.fillRect(34, 30, 14, 52); g.fillRect(80, 30, 14, 52); // volets
  g.fillStyle = "#d8d2c4"; g.fillRect(44, 82, 40, 6);       // appui
  const fen = new THREE.CanvasTexture(c);
  fen.wrapS = fen.wrapT = THREE.RepeatWrapping;
  fen.colorSpace = THREE.SRGBColorSpace;

  const p = document.createElement("canvas");
  p.width = p.height = 128;
  const q = p.getContext("2d");
  q.fillStyle = "#ffffff"; q.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 16) // pierres de taille
    for (let x = (y / 16) % 2 ? -16 : 0; x < 128; x += 32) {
      const v = 200 + Math.random() * 55;
      q.fillStyle = `rgb(${v},${v - 8},${v - 25})`;
      q.fillRect(x + 1, y + 1, 30, 14);
    }
  const pierre = new THREE.CanvasTexture(p);
  pierre.wrapS = pierre.wrapT = THREE.RepeatWrapping;
  pierre.colorSpace = THREE.SRGBColorSpace;
  return { fen, pierre };
}

function aireSignee(r) {
  let a = 0;
  for (let i = 0; i < r.length; i++) {
    const [x1, y1] = r[i], [x2, y2] = r[(i + 1) % r.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

let TEX_MURS = null;
// bat : bâtiments d'une dalle (repère du jeu) ; terrain : { hauteur(x, y), zmin } ; o : coin sud-ouest de la dalle.
// La géométrie est relative au coin de la dalle (précision des flottants) : placer le groupe en (o[0], 0, -o[1]).
export function construireBatiments(bat, terrain, ortho, toits, o = [0, 0], [zBase, zPas] = [0, 0.01]) {
  const tex = TEX_MURS || (TEX_MURS = texturesMurs());
  const [ox, oy] = o;
  const matFen = new THREE.MeshLambertMaterial({ map: tex.fen, vertexColors: true, side: THREE.DoubleSide });
  const matPierre = new THREE.MeshLambertMaterial({ map: tex.pierre, vertexColors: true, side: THREE.DoubleSide });
  const matToit = new THREE.MeshLambertMaterial({ map: ortho, side: THREE.DoubleSide });
  const tronc = new Map(); // clé -> {fen, pierre, toit} : tableaux de sommets
  const col = new THREE.Color();
  const pour = (cle) => {
    if (!tronc.has(cle)) tronc.set(cle, {
      fen: { p: [], uv: [], c: [] }, pierre: { p: [], uv: [], c: [] }, toit: { p: [], uv: [] } });
    return tronc.get(cle);
  };
  const collisions = [];

  for (const b of bat) {
    let r = b.r;
    if (aireSignee(r) < 0) r = r.slice().reverse(); // sens trigonométrique : murs vers l'extérieur
    const zs = r.map(([x, y]) => terrain.hauteur(x, y));
    const base = Math.min(b.b - terrain.zmin, ...zs) - 0.6;
    const egout = b.e - terrain.zmin, faite = b.t - terrain.zmin;
    let cx = 0, cy = 0;
    for (const [x, y] of r) { cx += x; cy += y; }
    cx /= r.length; cy /= r.length;
    const T = pour("dalle");
    const pierre = b.g === "chateau" || b.g === "eglise";
    const M = pierre ? T.pierre : (b.g === "maison" ? T.fen : T.pierre);
    const teintes = TEINTES[b.g] || TEINTES.maison;
    col.setHex(teintes[Math.floor(Math.abs(cx * 7 + cy * 13)) % teintes.length]);
    if (b.g === "hangar" || b.g === "annexe") col.multiplyScalar(0.95);

    const toit = (x, z, y) => { T.toit.p.push(x - ox, z, oy - y); T.toit.uv.push((x - ox) / 1000, (y - oy) / 1000); };
    const mur = (x1, y1, z1, x2, y2, z2, u0, u1) => {
      // quadrilatère du pied (base) au haut du mur, haut variable (suit le toit)
      const v0 = base / 3;
      x1 -= ox; x2 -= ox; y1 -= oy; y2 -= oy;
      M.p.push(x1, base, -y1, x2, base, -y2, x2, z2, -y2, x1, base, -y1, x2, z2, -y2, x1, z1, -y1);
      M.uv.push(u0, v0, u1, v0, u1, z2 / 3, u0, v0, u1, z2 / 3, u0, z1 / 3);
      for (let k = 0; k < 6; k++) M.c.push(col.r, col.g, col.b);
    };
    let faiteMax = faite;

    if (b.h && toits) {
      // ---- toit réel : grille LiDAR (MNS) découpée exactement selon l'emprise
      const [off, gx0, gy0, nx, ny] = b.h;
      const G = 1.0;
      const H = (i, j) => zBase + toits[off + j * nx + i] * zPas;
      const zToit = (x, y) => {
        const fi = Math.min(Math.max((x - gx0) / G, 0), nx - 1.0001), fj = Math.min(Math.max((y - gy0) / G, 0), ny - 1.0001);
        const i = Math.floor(fi), j = Math.floor(fj), tx = fi - i, ty = fj - j;
        return (H(i, j) * (1 - tx) + H(i + 1, j) * tx) * (1 - ty) + (H(i, j + 1) * (1 - tx) + H(i + 1, j + 1) * tx) * ty;
      };
      // nœuds dans l'emprise, et cases contenant un sommet de l'emprise
      const dansNoeud = new Uint8Array(nx * ny);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const x = gx0 + i * G, y = gy0 + j * G;
        let c = false;
        for (let a = 0, bb = r.length - 1; a < r.length; bb = a++) {
          const [xa, ya] = r[a], [xb, yb] = r[bb];
          if ((ya > y) !== (yb > y) && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) c = !c;
        }
        dansNoeud[j * nx + i] = c ? 1 : 0;
      }
      const caseSommet = new Set(r.map(([x, y]) => Math.floor((x - gx0) / G) + "," + Math.floor((y - gy0) / G)));
      for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
        const x0 = gx0 + i * G, y0 = gy0 + j * G, x1 = x0 + G, y1 = y0 + G;
        const n4 = dansNoeud[j * nx + i] + dansNoeud[j * nx + i + 1] + dansNoeud[(j + 1) * nx + i] + dansNoeud[(j + 1) * nx + i + 1];
        if (n4 === 4 && !caseSommet.has(i + "," + j)) {
          const a = H(i, j), bq = H(i + 1, j), c = H(i, j + 1), d = H(i + 1, j + 1);
          toit(x0, a, y0); toit(x1, bq, y0); toit(x1, d, y1);
          toit(x0, a, y0); toit(x1, d, y1); toit(x0, c, y1);
          continue;
        }
        // découpe de l'emprise par la case (Sutherland-Hodgman, la case est convexe)
        let poly = r;
        for (const [ax, lim, sgn] of [[0, x0, 1], [0, x1, -1], [1, y0, 1], [1, y1, -1]]) {
          if (poly.length === 0) break;
          const garde = (p) => sgn * (p[ax] - lim) >= 0;
          const sortie = [];
          for (let k = 0; k < poly.length; k++) {
            const P = poly[k], Q = poly[(k + 1) % poly.length];
            const gp = garde(P), gq = garde(Q);
            if (gp) sortie.push(P);
            if (gp !== gq) {
              const t = (lim - P[ax]) / (Q[ax] - P[ax]);
              sortie.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1])]);
            }
          }
          poly = sortie;
        }
        if (poly.length < 3) continue;
        const tris = THREE.ShapeUtils.triangulateShape(poly.map(([x, y]) => new THREE.Vector2(x, y)), []);
        for (const t of tris) for (const q of t) { const [x, y] = poly[q]; toit(x, zToit(x, y), y); }
      }
      // murs : arêtes recoupées sur les lignes de la grille, haut = toit
      for (let k = 0; k < r.length; k++) {
        const [xa, ya] = r[k], [xb, yb] = r[(k + 1) % r.length];
        const L = Math.hypot(xb - xa, yb - ya);
        if (L < 0.02) continue;
        const ts = [0, 1];
        for (const [a0, a1, g0] of [[xa, xb, gx0], [ya, yb, gy0]]) {
          if (Math.abs(a1 - a0) < 1e-9) continue;
          const lo = Math.min(a0, a1), hi = Math.max(a0, a1);
          for (let v = Math.ceil((lo - g0) / G) * G + g0; v < hi; v += G) {
            const t = (v - a0) / (a1 - a0);
            if (t > 1e-6 && t < 1 - 1e-6) ts.push(t);
          }
        }
        ts.sort((p, q) => p - q);
        for (let m = 0; m < ts.length - 1; m++) {
          const t1 = ts[m], t2 = ts[m + 1];
          const p1x = xa + t1 * (xb - xa), p1y = ya + t1 * (yb - ya), p2x = xa + t2 * (xb - xa), p2y = ya + t2 * (yb - ya);
          mur(p1x, p1y, zToit(p1x, p1y), p2x, p2y, zToit(p2x, p2y), (t1 * L) / 3.2, (t2 * L) / 3.2);
        }
      }
      faiteMax = b.t - terrain.zmin;
    } else {
      // ---- repli : croupe approchée (égout -> anneau réduit au faîtage)
      for (let i = 0; i < r.length; i++) {
        const [x1, y1] = r[i], [x2, y2] = r[(i + 1) % r.length];
        const L = Math.hypot(x2 - x1, y2 - y1);
        if (L >= 0.05) mur(x1, y1, egout, x2, y2, egout, 0, L / 3.2);
      }
      const k = 0.35;
      const inner = r.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
      for (let i = 0; i < r.length; i++) {
        const j = (i + 1) % r.length;
        const [ax, ay] = r[i], [bx, by] = r[j], [cx2, cy2] = inner[j], [dx, dy] = inner[i];
        toit(ax, egout, ay); toit(bx, egout, by); toit(cx2, faite, cy2);
        toit(ax, egout, ay); toit(cx2, faite, cy2); toit(dx, faite, dy);
      }
      const tri = THREE.ShapeUtils.triangulateShape(inner.map(([x, y]) => new THREE.Vector2(x, y)), []);
      for (const [a, bb, c] of tri) for (const q of [a, bb, c]) toit(inner[q][0], faite, inner[q][1]);
    }

    collisions.push({ r, faite: faiteMax, minx: Math.min(...r.map((p) => p[0])), maxx: Math.max(...r.map((p) => p[0])),
      miny: Math.min(...r.map((p) => p[1])), maxy: Math.max(...r.map((p) => p[1])) });
  }

  const groupe = new THREE.Group();
  const maille = (d, mat, couleurs) => {
    if (!d.p.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(d.p, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(d.uv, 2));
    if (couleurs) g.setAttribute("color", new THREE.Float32BufferAttribute(d.c, 3));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat);
    m.castShadow = true; m.receiveShadow = true;
    groupe.add(m);
  };
  for (const T of tronc.values()) {
    maille(T.fen, matFen, true);
    maille(T.pierre, matPierre, true);
    maille(T.toit, matToit, false);
  }
  return { groupe, collisions };
}

// ---------------------------------------------------------------- arbres
// Trois finesses par bloc de 200 m : feuillage en cartes ajourées de près, boule bosselée à mi-distance, icosaèdre au loin.
let gA = 4321;
const hasard = () => ((gA = (gA * 16807) % 2147483647) / 2147483647);
// atlas 512 x 256 : à gauche un bouquet de feuilles ajouré, à droite un feuillage plein raccordable
function texFeuillage() {
  const c = document.createElement("canvas"); c.width = 512; c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "rgb(120,120,112)"; g.fillRect(256, 0, 256, 256);
  const feuille = (x, y, l, v) => {
    g.save(); g.translate(x, y); g.rotate(hasard() * 6.28);
    g.fillStyle = `rgb(${v * (0.9 + hasard() * 0.14)},${v},${v * (0.72 + hasard() * 0.12)})`;
    g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * 0.62, l, 0); g.quadraticCurveTo(0, l * 0.62, -l, 0); g.fill();
    g.restore();
  };
  for (let k = 0; k < 520; k++) {
    const a = hasard() * 6.28, r = Math.pow(hasard(), 0.62) * 112 * (0.78 + 0.22 * Math.sin(a * 5 + 1));
    feuille(128 + Math.cos(a) * r, 128 + Math.sin(a) * r, 6 + hasard() * 6, 90 + (k / 520) * 130 + hasard() * 35);
  }
  g.save(); g.beginPath(); g.rect(256, 0, 256, 256); g.clip();
  for (let k = 0; k < 2200; k++) feuille(256 + hasard() * 256, hasard() * 256, 5 + hasard() * 5, 60 + (k / 2200) * 140 + hasard() * 45);
  g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function bossuer(g, force) {       // bosses douces, identiques pour les sommets confondus ; normales lissées
  const p = g.attributes.position, uv = [], col = [], nor = [];
  for (let k = 0; k < p.count; k++) {
    const x = p.getX(k), y = p.getY(k), z = p.getZ(k), L = Math.hypot(x, y, z);
    const f = 1 + force * (Math.sin(x * 5.1 + 1) * Math.sin(y * 4.3 + 2) * Math.sin(z * 4.7) + 0.55 * Math.sin(x * 9 + z * 7) * Math.sin(y * 8.3));
    p.setXYZ(k, x * f, y * f, z * f);
    const pli = (v) => Math.abs((((v % 2) + 2) % 2) - 1);
    uv.push(0.52 + 0.46 * pli(x * 0.9 + z * 0.75), 0.02 + 0.96 * pli(y * 0.9 + z * 0.4 - x * 0.3));
    const o = 0.55 + 0.45 * Math.min(1, (y / L + 1) * 0.62) + (f - 1) * 1.2; col.push(o, o, o);
    nor.push(x / L, y / L * 0.85 + 0.25, z / L);
  }
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
// Un houppier = plusieurs masses de feuillage décalées (jamais une boule) : [x, y, z, rayon], dans la sphère unité
const LOBES = [[0, 0.30, 0, 0.66], [0.46, -0.12, 0.10, 0.50], [-0.36, -0.02, 0.36, 0.52], [-0.18, -0.20, -0.46, 0.50], [0.26, 0.10, -0.38, 0.44], [0.10, -0.42, 0.42, 0.40]];
function reunir(geos) {
  const g = new THREE.BufferGeometry();
  for (const [nom, k] of [["position", 3], ["uv", 2], ["color", 3], ["normal", 3]]) {
    const v = []; for (const x of geos) for (const a of x.attributes[nom].array) v.push(a);
    g.setAttribute(nom, new THREE.Float32BufferAttribute(v, k));
  }
  return g;
}
function masses(detail, nb, force, echelle = 1) {
  return reunir(LOBES.slice(0, nb).map(([x, y, z, r], k) => {
    const g = bossuer(new THREE.IcosahedronGeometry(1, detail).rotateY(k * 1.7), force), P = g.attributes.position, C = g.attributes.color, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) {
      P.setXYZ(i, x + P.getX(i) * r * echelle, y + P.getY(i) * r * echelle, z + P.getZ(i) * r * echelle);
      const o = C.getX(i) * (0.72 + 0.28 * Math.min(1, Math.max(0, P.getY(i) + 0.75))); C.setXYZ(i, o, o, o);
      const v = new THREE.Vector3(N.getX(i) + P.getX(i) * 0.6, N.getY(i) + P.getY(i) * 0.4, N.getZ(i) + P.getZ(i) * 0.6).normalize(); N.setXYZ(i, v.x, v.y, v.z);
    }
    return g;
  }));
}
function houppierFeuillu(cartes) {
  const coeur = masses(0, LOBES.length, 0.08, 0.80);
  for (let i = 0; i < coeur.attributes.color.count; i++) { const o = coeur.attributes.color.getX(i) * 0.5; coeur.attributes.color.setXYZ(i, o, o, o); }
  const P = [], U = [], C = [], N3 = [], v = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
  const tot = LOBES.reduce((s, l) => s + l[3] ** 2, 0);
  for (const [lx, ly, lz, lr] of LOBES) {
    const nb = Math.max(4, Math.round((cartes * lr * lr) / tot));
    for (let k = 0; k < nb; k++) {
      const y = 1 - (2 * (k + 0.5)) / nb, a = k * 2.39996 + lx * 9, r = Math.sqrt(1 - y * y), d = lr * (0.80 + hasard() * 0.24);
      v.set(Math.cos(a) * r, y, Math.sin(a) * r);
      const px = lx + v.x * d, py = ly + v.y * d, pz = lz + v.z * d;
      if (LOBES.some(([x, y2, z, r2]) => r2 !== lr && Math.hypot(px - x, py - y2, pz - z) < r2 * 0.62)) continue;      // carte noyée dans une autre masse
      n.copy(v).add(t.set(hasard() - 0.5, hasard() - 0.5, hasard() - 0.5).multiplyScalar(1.3)).normalize();
      t.set(hasard() - 0.5, hasard() - 0.5, hasard() - 0.5).cross(n).normalize(); b.crossVectors(n, t);
      const e = 0.26 + hasard() * 0.13, o = Math.max(0.35, 0.60 + 0.42 * py) * (0.82 + hasard() * 0.36);
      const nx = v.x + px * 0.6, ny = v.y + py * 0.4, nz = v.z + pz * 0.6, L = Math.hypot(nx, ny, nz);
      for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
        P.push(px + (t.x * i + b.x * j) * e, py + (t.y * i + b.y * j) * e, pz + (t.z * i + b.z * j) * e);
        U.push((0.5 + i * 0.49) * 0.5, 0.5 + j * 0.49); C.push(o, o, o); N3.push(nx / L, ny / L, nz / L);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [nom, d, k] of [["position", P, 3], ["uv", U, 2], ["color", C, 3], ["normal", N3, 3]]) g.setAttribute(nom, new THREE.Float32BufferAttribute(d, k));
  return reunir([coeur, g]);
}
let ARBRE = null;
function modeleArbre() {
  if (ARBRE) return ARBRE;
  const map = texFeuillage();
  const mat = matiere({ map, vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide, rug: 0.92 });
  // des deux côtés d'une feuille, la normale reste celle du houppier : ombrage doux, sans facettes ; un peu de lumière traverse
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.temps = TEMPS;
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float temps;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vec3 pi = instanceMatrix[3].xyz;
          transformed.xz += 0.018 * (0.5 + 0.5 * position.y) * vec2(sin(temps * 1.3 + pi.x + position.y * 3.0), cos(temps * 1.1 + pi.z + position.x * 3.0));
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_begin>", "vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;");
  };
  // écorce : cannelures verticales
  const c = document.createElement("canvas"); c.width = 64; c.height = 128;
  const g = c.getContext("2d"); g.fillStyle = "#6b5a48"; g.fillRect(0, 0, 64, 128);
  for (let k = 0; k < 260; k++) { const v = 45 + hasard() * 95; g.fillStyle = `rgba(${v},${v * 0.86},${v * 0.7},0.6)`; g.fillRect(hasard() * 64, hasard() * 128, 1 + hasard() * 3, 8 + hasard() * 26); }
  const ec = new THREE.CanvasTexture(c); ec.wrapS = ec.wrapT = THREE.RepeatWrapping; ec.colorSpace = THREE.SRGBColorSpace; ec.repeat.set(2, 3);
  const partage = (x) => { x.userData.partage = true; return x; };
  ARBRE = {
    mat, matLoin: Object.assign(mat.clone(), { onBeforeCompile: mat.onBeforeCompile }), tronc: matiere({ map: ec, rug: 0.95, relief: 0.03, derive: true }),
    pres: partage(houppierFeuillu([46, 90, 170][Q.rang])),
    moyen: partage(masses(Q.rang ? 1 : 0, Q.rang ? 6 : 4, 0.10)), loin: partage(masses(0, 3, 0.06, 1.08)), horizon: partage(bossuer(new THREE.IcosahedronGeometry(0.92, 0), 0)),
    fut: partage(new THREE.CylinderGeometry(0.11, 0.21, 1, 8, 1, true).translate(0, 0.5, 0)),
  };
  return ARBRE;
}
// arbres : Float32 (x, y, hauteur) * n, repère du jeu ; géométrie relative au coin o de la dalle
export function* construireArbres(arbres, terrain, o = [0, 0], liste = []) {
  const n = arbres.length / 3, groupe = new THREE.Group();
  if (!n) return groupe;
  const M = modeleArbre(), blocs = new Map();
  for (let k = 0; k < n; k++) {
    const c = Math.min(4, Math.floor((arbres[3 * k] - o[0]) / BLOC)) + "," + Math.min(4, Math.floor((arbres[3 * k + 1] - o[1]) / BLOC));
    if (!blocs.has(c)) blocs.set(c, []);
    blocs.get(c).push(k);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const col = new THREE.Color(), axe = new THREE.Vector3(0, 1, 0);
  let graine = Math.abs(Math.floor(o[0] * 7 + o[1] * 13)) + 1;
  const alea = () => ((graine = (graine * 16807) % 2147483647) / 2147483647);
  const place = new Map();       // arbre -> [feuillage, tronc, rang] (arbres abattus, casse.js)
  groupe.userData.arbre = (k) => place.get(k);
  for (const [cle, ks] of blocs) {
    const [bi, bj] = cle.split(",").map(Number), pres = new THREE.InstancedMesh(M.pres, M.mat, ks.length), fut = new THREE.InstancedMesh(M.fut, M.tronc, ks.length);
    let zs = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    yield;
    ks.forEach((k, r) => {
      const x = arbres[3 * k], y = arbres[3 * k + 1], h = arbres[3 * k + 2], sol = terrain.hauteur(x, y);
      zs += sol / ks.length; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); z0 = Math.min(z0, sol); z1 = Math.max(z1, sol + h);
      const rayon = Math.min(Math.max(0.24 * h + 1.0, 1.5), 6), hh = Math.max(h * 0.34, rayon * 0.8);
      q.setFromAxisAngle(axe, alea() * 6.28);
      p.set(x - o[0], sol + h - hh, o[1] - y); s.set(rayon * (0.95 + alea() * 0.3), hh * 1.08, rayon * (0.95 + alea() * 0.3));
      pres.setMatrixAt(r, m4.compose(p, q, s));
      { const e = alea(); col.setHSL(0.185 + e * 0.085, 0.34 + alea() * 0.2, 0.24 + alea() * 0.13 + (e < 0.12 ? 0.05 : 0)); }
      pres.setColorAt(r, col);
      p.set(x - o[0], sol - 0.2, o[1] - y); s.set(1 + h / 15, h - hh + 0.5, 1 + h / 15);
      fut.setMatrixAt(r, m4.compose(p, q, s)); place.set(k, [pres, fut, r]);
    });
    const autre = (geo) => { const m = new THREE.InstancedMesh(geo, M.matLoin, ks.length); m.instanceMatrix = pres.instanceMatrix; m.instanceColor = pres.instanceColor; return m; };
    const moyen = autre(M.moyen), loin = autre(M.loin), horizon = autre(M.horizon);
    pres.castShadow = moyen.castShadow = fut.castShadow = true;
    pres.receiveShadow = fut.receiveShadow = true;
    const F = Q.feuillu / Q.facteur, X = o[0] + (bi + 0.5) * BLOC, Zc = -(o[1] + (bj + 0.5) * BLOC);
    const boule = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2 - o[0], (z0 + z1) / 2, o[1] - (y0 + y1) / 2), Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 9);
    for (const [m, min, max] of [[pres, 0, F], [moyen, F, 260], [loin, 260, 620], [horizon, 620, Infinity], [fut, 0, 260]]) {
      m.visible = false; m.boundingSphere = boule; groupe.add(m);
      liste.push({ o: m, x: X, y: zs, z: Zc, min, max });
    }
  }
  // tous les arbres de la dalle en un seul lot, pour les dalles vues de loin (une grande forêt garde ses blocs, triés par le regard)
  if (ALLEGE && n <= 9000) {
    yield;
    const t = new THREE.InstancedMesh(M.horizon, M.matLoin, n), C = new Float32Array(n * 3); let r = 0;
    for (const m of groupe.children) if (m.geometry === M.pres) { t.instanceMatrix.array.set(m.instanceMatrix.array, r * 16); C.set(m.instanceColor.array, r * 3); r += m.count; }
    t.instanceColor = new THREE.InstancedBufferAttribute(C, 3); t.computeBoundingSphere(); groupe.userData.horizon = t;
  }
  return groupe;
}

// ---------------------------------------------------------------- eau
export function construireEau(eau, terrain) {
  const groupe = new THREE.Group();
  const mat = new THREE.MeshPhongMaterial({ color: 0x4f6f6a, transparent: true, opacity: 0.85, shininess: 80 });
  for (const e of eau) {
    const forme = new THREE.Shape(e.r.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ShapeGeometry(forme);
    g.rotateX(-Math.PI / 2); // (x, y) -> (x, 0, -y)
    const m = new THREE.Mesh(g, mat);
    m.position.y = e.z - terrain.zmin;
    groupe.add(m);
  }
  return groupe;
}

// ---------------------------------------------------------------- ponts
// ponts : [{ l, nat, p: [[x, y, z], …] }] (z = tablier, absolu) ; o = coin de la dalle (repère du groupe)
const MAT_PIERRE = matiere({ color: 0xa39582, rug: 0.92, patine: 0.5 });
const MAT_TABLIER = { goudron: matiere({ color: 0x4a4b4e, eau: 2, rug: 0.9, patine: 0.3 }),
                      autre: matiere({ color: 0x8a7d68, rug: 0.95, patine: 0.4 }) };
function tube(pos, idx, pts, g, d, haut, bas) {
  // prisme le long de pts : bande latérale [g, d] (m, + = à gauche), de bas à haut (relatifs au tablier)
  const n = pts.length, b = pos.length / 3;
  for (let k = 0; k < n; k++) {
    const a = pts[Math.max(k - 1, 0)], c = pts[Math.min(k + 1, n - 1)];
    let tx = c[0] - a[0], ty = c[1] - a[1];
    const L = Math.hypot(tx, ty) || 1; tx /= L; ty /= L;
    const nx = -ty, ny = tx, [x, y, z] = pts[k];
    for (const [s, h] of [[g, haut], [d, haut], [d, bas], [g, bas]]) pos.push(x + nx * s, z + h, -(y + ny * s));
  }
  for (let k = 0; k < n - 1; k++) {
    const i = b + 4 * k, j = i + 4;
    for (let f = 0; f < 4; f++) {
      const f2 = (f + 1) % 4;
      idx.push(i + f, j + f, j + f2, i + f, j + f2, i + f2);
    }
  }
  for (const [i, sens] of [[b, 1], [b + 4 * (n - 1), -1]])
    sens > 0 ? idx.push(i, i + 2, i + 1, i, i + 3, i + 2) : idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
}
// voûtes en pierre sous un pont ancien : arches brisées de 6 à 8 m, piles jusqu'au lit (sol = hauteur du terrain)
function voutes(pos, idx, pts, w, sol, o) {
  const n = pts.length, S = [0];
  for (let k = 1; k < n; k++) S.push(S[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  const Lt = S[n - 1];
  if (Lt < 4) return;
  const at = (s) => {
    let k = 0; while (k < n - 2 && S[k + 1] < s) k++;
    const t = Math.min(1, Math.max(0, (s - S[k]) / ((S[k + 1] - S[k]) || 1))), a = pts[k], b = pts[k + 1];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, (b[0] - a[0]) / L, (b[1] - a[1]) / L];
  };
  const quad = (A, B, C, D) => {    // deux faces (on voit la voûte d'en dessous comme d'au-dessus)
    const b = pos.length / 3;
    // sommets propres à chaque face : partagés, leurs normales s'annuleraient (faces noires)
    for (let f = 0; f < 2; f++) for (const [x, y, z] of [A, B, C, D]) pos.push(x, z, -y);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3, b + 4, b + 6, b + 5, b + 4, b + 7, b + 6);
  };
  const nA = Math.max(1, Math.round(Lt / 7)), pas = Lt / nA, pile = Math.min(1.8, pas * 0.25), M = 12;
  for (let a = 0; a < nA; a++) {
    const sA = a * pas + pile / 2, sB = (a + 1) * pas - pile / 2, port = sB - sA;
    const zc = at((sA + sB) / 2)[2] - 0.95, zs = zc - port * 0.55;
    const P = [];
    for (let m = 0; m <= M; m++) {
      const t = m / M, [x, y, zd, tx, ty] = at(sA + t * port);
      P.push([x, y, zd - 0.75, zs + (zc - zs) * Math.pow(Math.sin(Math.PI * t), 0.55), -ty, tx]);
    }
    for (let m = 0; m < M; m++) {
      const [x1, y1, h1, a1, nx1, ny1] = P[m], [x2, y2, h2, a2, nx2, ny2] = P[m + 1];
      for (const sg of [-1, 1]) {
        const e = sg * (w + 0.35);
        quad([x1 + nx1 * e, y1 + ny1 * e, a1], [x2 + nx2 * e, y2 + ny2 * e, a2], [x2 + nx2 * e, y2 + ny2 * e, h2], [x1 + nx1 * e, y1 + ny1 * e, h1]);
      }
      quad([x1 - nx1 * (w + 0.35), y1 - ny1 * (w + 0.35), a1], [x2 - nx2 * (w + 0.35), y2 - ny2 * (w + 0.35), a2],
           [x2 + nx2 * (w + 0.35), y2 + ny2 * (w + 0.35), a2], [x1 + nx1 * (w + 0.35), y1 + ny1 * (w + 0.35), a1]);
    }
    // pile (et avant-bec en amont/aval) entre cette arche et la suivante
    if (a < nA) {
      const sp = a === 0 ? 0 : a * pas, [x, y, zd, tx, ty] = at(sp + (a === 0 ? pile / 4 : 0));
      const nx = -ty, ny = tx, e = w + 0.35, h0 = Math.min(sol(x + o[0], y + o[1]), zd - 3) - 1.5, h1 = zs + 0.1;
      const c = (ds, dn) => [x + tx * ds + nx * dn, y + ty * ds + ny * dn];
      const d = a === 0 ? pile / 4 : pile / 2;
      const cs = [c(-d, -e), c(d, -e), c(d, e), c(-d, e)];
      for (let k = 0; k < 4; k++) { const A = cs[k], B = cs[(k + 1) % 4]; quad([...A, h0], [...B, h0], [...B, zd - 0.75], [...A, zd - 0.75]); }
      for (const sg of [-1, 1]) {     // avant-becs triangulaires
        const bec = c(0, sg * (e + d * 1.6)), A = c(-d, sg * e), B = c(d, sg * e);
        quad([...A, h0], [...bec, h0], [...bec, h1], [...A, h1]); quad([...bec, h0], [...B, h0], [...B, h1], [...bec, h1]);
        quad([...A, h1], [...bec, h1], [...B, h1], [...A, h1]);
      }
    }
  }
}

export function* construirePonts(ponts, o = [0, 0], opts = {}) {
  const groupe = new THREE.Group();
  const pierre = { pos: [], idx: [] }, goudron = { pos: [], idx: [] }, autre = { pos: [], idx: [] };
  const vieux = opts.vieux || [];
  for (const p of ponts) {
    yield;
    const pts = p.p.map(([x, y, z]) => [x - o[0], y - o[1], z]);
    if (pts.length < 2) continue;
    const l = p.l / 2;
    // pont ancien (monument historique) : voûtes de pierre sous le tablier
    if (opts.sol && vieux.some(([vx, vy]) => p.p.some(([x, y]) => Math.hypot(x - vx, y - vy) < 70))) voutes(pierre.pos, pierre.idx, pts, l, opts.sol, o);
    else if (opts.sol) {      // pont courant : une pile tous les 17 m environ, jamais sur une route
      const S = [0];
      for (let k = 1; k < pts.length; k++) S.push(S[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
      const Lt = S[S.length - 1], nb = Math.round(Lt / 17);
      for (let a = 1; a < nb; a++) {
        const s = (Lt * a) / nb;
        let k = 1; while (k < S.length - 1 && S[k] < s) k++;
        const A = pts[k - 1], B = pts[k], L = S[k] - S[k - 1] || 1, t = (s - S[k - 1]) / L, d = [(B[0] - A[0]) / L * 0.45, (B[1] - A[1]) / L * 0.45];
        const c = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t], z = opts.sol(c[0] + o[0], c[1] + o[1]);
        if (Number.isNaN(z) || c[2] - z < 1.6 || (opts.chaussee && !Number.isNaN(opts.chaussee(c[0] + o[0], c[1] + o[1])))) continue;
        tube(pierre.pos, pierre.idx, [[c[0] - d[0], c[1] - d[1], c[2]], [c[0] + d[0], c[1] + d[1], c[2]]], l - 0.3, 0.3 - l, -0.7, z - c[2] - 1.5);
      }
    }
    tube(pierre.pos, pierre.idx, pts, l + 0.35, -l - 0.35, -0.02, -0.75);         // voûte / tablier
    const route = p.nat && p.nat.startsWith("Route") && !p.nat.includes("empierr") ? goudron : autre;
    tube(route.pos, route.idx, pts, l, -l, 0.03, -0.02);                          // chaussée
    tube(pierre.pos, pierre.idx, pts, l + 0.35, l, 0.85, -0.02);                  // parapets
    tube(pierre.pos, pierre.idx, pts, -l, -l - 0.35, 0.85, -0.02);
  }
  for (const [m, mat] of [[pierre, MAT_PIERRE], [goudron, MAT_TABLIER.goudron], [autre, MAT_TABLIER.autre]]) {
    if (!m.idx.length) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(m.pos, 3));
    geo.setIndex(m.idx);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = mesh.receiveShadow = true;
    groupe.add(mesh);
  }
  return groupe;
}

// ---------------------------------------------------------------- étiquettes
export function etiquette(texte, couleur = "#fff", fond = "rgba(20,30,40,0.72)", taille = 40) {
  const c = document.createElement("canvas");
  const g = c.getContext("2d");
  g.font = `600 ${taille}px system-ui, sans-serif`;
  const w = Math.ceil(g.measureText(texte).width) + 28;
  c.width = w; c.height = taille + 22;
  g.font = `600 ${taille}px system-ui, sans-serif`;
  g.fillStyle = fond;
  g.beginPath(); g.roundRect(0, 0, w, c.height, 14); g.fill();
  g.fillStyle = couleur; g.textBaseline = "middle";
  g.fillText(texte, 14, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, transparent: true, toneMapped: false, fog: false }));
  const echelle = 0.05;
  sp.scale.set(w * echelle, c.height * echelle, 1);
  return sp;
}
