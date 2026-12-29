// Armes tenues en main : modèles détaillés à pièces mobiles, mains, animations (ressorts + images clés), visée par les organes de visée.
// Dessinées dans leur propre passe, après le décor : elles ne traversent jamais un mur et gardent leur champ de vision (52°).
import * as THREE from "../vendor/three.module.min.js";
import { Forme } from "./vehicules.js";
import { Q } from "./rendu.js";

const PI = Math.PI, DEMI = PI / 2;
const ACIER = 0xaab1ba, BRUNI = 0x6a717b, NOIR = 0x43474e, POLY = 0x575c64, NOYER = 0xa5683a, HETRE = 0xd2a263, OLIVE = 0x818c60, SABLE = 0xbfad82, LAITON = 0xd8a53c, ROUGE = 0xd23a2c, GANT = 0x6b6055, PEAU = 0xeab48c, MANCHE = 0x5f748e, CUIR = 0x8a6748;

// ------------------------------------------------------------------ matières : reflets de studio précalculés, très légers à dessiner
function reflet(fond, bords, taches) {
  const n = 256, c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d");
  const d = g.createRadialGradient(n * 0.42, n * 0.34, n * 0.05, n / 2, n / 2, n * 0.52); fond.forEach(([k, v]) => d.addColorStop(k, v)); g.fillStyle = d; g.fillRect(0, 0, n, n);
  for (const [x, y, rx, ry, a, v] of taches) { g.save(); g.translate(x * n, y * n); g.rotate(a); g.scale(rx * n, ry * n); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, v); q.addColorStop(1, v.replace(/[\d.]+\)$/, "0)")); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); }
  g.strokeStyle = bords; g.lineWidth = n * 0.05; g.beginPath(); g.arc(n / 2, n / 2, n * 0.475, -2.6, -0.2); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// matières photographiques (outils/matieres.py) projetées selon les trois axes de l'objet : aucune couture, et un relief tiré de l'image
const COUCHES = { value: new THREE.DataArrayTexture(new Uint8Array(8 * 4).fill(128), 1, 1, 8) }; COUCHES.value.needsUpdate = true;
let lues = false;
function lireMatieres() {
  if (lues) return; lues = true;
  const im = new Image(); im.onload = () => {
    const n = 512, c = document.createElement("canvas"); c.width = n; c.height = n * 8; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0);
    const T = new THREE.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, n, n * 8).data.buffer), n, n, 8); T.wrapS = T.wrapT = THREE.RepeatWrapping; T.minFilter = THREE.LinearMipmapLinearFilter; T.magFilter = THREE.LinearFilter; T.generateMipmaps = true; T.anisotropy = 4; T.needsUpdate = true; COUCHES.value = T;
  }; im.src = new URL("./matieres.webp", import.meta.url).href;
}
// genre : 0 métal, 1 polymère, bois ou peinture, 2 mains et manches, 3 bois debout (batte)
function detailler(m, genre) {
  m.onBeforeCompile = (s) => {
    s.uniforms.couches = COUCHES;
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vO, vNo;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvO = position; vNo = normal;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
      precision highp sampler2DArray; varying vec3 vO, vNo; uniform sampler2DArray couches;
      vec3 trois(float c, float ech, vec3 q, vec3 n) { vec3 w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z; q /= ech;
        return w.x * texture(couches, vec3(q.yz, c)).rgb + w.y * texture(couches, vec3(q.xz, c)).rgb + w.z * texture(couches, vec3(q.xy, c)).rgb; }
      vec3 un(float c, float ech, vec3 q, vec3 n) { n = abs(n); q /= ech; return texture(couches, vec3(n.x > n.y && n.x > n.z ? q.yz : n.y > n.z ? q.xz : q.xy, c)).rgb; }
      vec3 bosse(vec3 N, float h) { vec3 p = -vViewPosition, dx = dFdx(p), dy = dFdy(p), a = cross(dy, N), b = cross(N, dx); float d = dot(dx, a); return normalize(abs(d) * N - sign(d) * (dFdx(h) * a + dFdy(h) * b)); }`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
      { vec3 q = ${genre === 3 ? "vO.xzy" : "vO"} + 3.0, n = ${genre === 3 ? "vNo.xzy" : "vNo"}, t; float h, clair = dot(vColor, vec3(0.333));
      ${genre === 0 ? `t = clair > 0.22 ? un(1.0, 0.09, q, n) : un(0.0, 0.13, q, n); h = 0.00006;
        float arete = clamp(length(fwidth(vNormal)) * 1.5, 0.0, 1.0) * smoothstep(0.40, 0.62, t.g); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.60, 0.62, 0.65), arete * 0.7);`
      : genre === 1 ? `if (vColor.r > vColor.b * 2.6) { t = un(3.0, 0.11, q, n); h = 0.00010; } else if (vColor.g > vColor.b * 1.35) { t = un(4.0, 0.10, q, n); h = 0.00012; } else { t = un(2.0, 0.035, q, n); h = 0.00022; }`
      : genre === 3 ? "t = trois(3.0, 0.14, q, n); h = 0.00005;"
      : `if (vColor.b > vColor.r * 1.25) { t = trois(6.0, 0.055, q, n); h = 0.00020; } else if (vColor.r > vColor.b * 1.9 && clair > 0.16) { t = trois(7.0, 0.050, q, n); h = 0.00016; } else { t = trois(5.0, 0.042, q, n); h = 0.00030; }`}
      diffuseColor.rgb *= t * 2.0; normal = bosse(normal, dot(t, vec3(0.333)) * h); }`);
  };
  m.customProgramCacheKey = () => "main" + genre; lireMatieres(); return m;
}
let MATS = null;
function matieres() {
  return MATS || (MATS = {
    metal: detailler(new THREE.MeshMatcapMaterial({ vertexColors: true, side: THREE.DoubleSide, matcap: reflet([[0, "#ffffff"], [0.28, "#b9bfc7"], [0.6, "#5d646d"], [0.85, "#2a2e34"], [1, "#6d7a88"]], "rgba(190,215,240,.75)", [[0.34, 0.2, 0.26, 0.07, -0.5, "rgba(255,255,255,1)"], [0.7, 0.78, 0.2, 0.06, -0.6, "rgba(255,205,150,.55)"]]) }), 0),
    mat: detailler(new THREE.MeshMatcapMaterial({ vertexColors: true, side: THREE.DoubleSide, matcap: reflet([[0, "#f2f2f0"], [0.45, "#bdbdbd"], [0.8, "#6f7278"], [1, "#4a4e56"]], "rgba(170,195,220,.5)", [[0.36, 0.24, 0.3, 0.16, -0.5, "rgba(255,255,255,.4)"]]) }), 1),
    batte: detailler(new THREE.MeshMatcapMaterial({ vertexColors: true, matcap: reflet([[0, "#ffffff"], [0.45, "#c9c5bd"], [0.8, "#77726c"], [1, "#4a4e56"]], "rgba(190,205,220,.5)", [[0.36, 0.2, 0.3, 0.1, -0.5, "rgba(255,255,255,.75)"]]) }), 3),
    peau: detailler(new THREE.MeshMatcapMaterial({ vertexColors: true, matcap: reflet([[0, "#ffffff"], [0.4, "#d6d2cc"], [0.75, "#8b8783"], [1, "#4f5058"]], "rgba(175,195,220,.55)", [[0.36, 0.24, 0.3, 0.16, -0.5, "rgba(255,250,240,.45)"]]) }), 2),
    lueur: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    verre: new THREE.MeshBasicMaterial({ color: 0x7fb4d8, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }),
  });
}

// ------------------------------------------------------------------ atelier : une pièce = métal + matière mate + lueur, réunis en trois maillages au plus
class Piece {
  constructor() { this.m = new Forme(); this.p = new Forme(); this.l = new Forme(); }
  // bloc aux arêtes chanfreinées : ce sont elles qui accrochent la lumière
  bloc(q, l, h, p, c, o = {}) {
    const b = Math.min(o.b ?? 0.004, l * 0.3, h * 0.3, p * 0.3), s = new THREE.Shape(), x = l / 2 - b, y = h / 2 - b;
    s.moveTo(-x, -y); s.lineTo(x, -y); s.lineTo(x, y); s.lineTo(-x, y); s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: p - 2 * b, bevelSize: b, bevelThickness: b, bevelSegments: 1 }); g.translate(0, 0, b - p / 2);
    this[q].ajouter(g, c, o); return this;
  }
  // profil de côté [[z, y], …], chanfreiné
  profil(q, pts, l, c, o = {}) {
    const b = o.b ?? 0.003, g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))), { depth: l - 2 * b, bevelSize: b, bevelThickness: b, bevelOffset: -b, bevelSegments: 1 });
    g.rotateY(-DEMI); g.translate(l / 2 - b, 0, 0); this[q].ajouter(g, c, o); return this;
  }
  // tube dans l'axe du canon, de z0 (arrière) à z1 (avant) ; creux si r2
  canon(q, r, z0, z1, c, o = {}, n = 16) {
    if (o.creux) { const g = new THREE.LatheGeometry([[o.creux, 0], [r, 0], [r, z0 - z1], [o.creux, z0 - z1], [o.creux, 0]].map(([a, b]) => new THREE.Vector2(a, b)), n); g.rotateX(-DEMI); g.translate(0, 0, z0); this[q].ajouter(g, c, { x: o.x, y: o.y, lisse: true }); return this; }
    this[q].ajouter(new THREE.CylinderGeometry(o.r2 ?? r, r, z0 - z1, n), c, { x: o.x, y: o.y, z: (z0 + z1) / 2, rx: -DEMI, lisse: true }); return this;
  }
  capsule(q, r, L, c, o) { this[q].ajouter(new THREE.CapsuleGeometry(r, L, 3, 8), c, { lisse: true, ...o }); return this; }
  rail(z0, z1, y, l = 0.02) { this.bloc("m", l, 0.006, z0 - z1, BRUNI, { y, z: (z0 + z1) / 2, b: 0.001 }); for (let z = z1 + 0.006; z < z0; z += 0.012) this.bloc("m", l + 0.003, 0.005, 0.0065, BRUNI, { y: y + 0.005, z, b: 0.001 }); return this; }
  stries(x, y, z, n, pas, h, c = NOIR) { for (let k = 0; k < n; k++) this.bloc("p", x * 2 + 0.001, h, pas * 0.45, c, { y, z: z + k * pas, b: 0.0005 }); return this; }
  vis(x, y, z) { this.m.tube(0.0035, 0.0035, 0.003, ACIER, { x, y, z, rz: DEMI }, 8); return this; }
  objet() {
    const g = new THREE.Group(), M = matieres();
    for (const [k, mat] of [["m", M.metal], ["p", M.mat], ["l", M.lueur]]) if (this[k].p.length) { const o = new THREE.Mesh(this[k].geometrie(), mat); o.frustumCulled = false; g.add(o); }
    return g;
  }
}

// mains modélisées (outils/mains.py) : une géométrie par prise, la gauche est le miroir de la droite
let CHARGE = null; const GEOS = new Map();
function lireMains() {
  return CHARGE || (CHARGE = fetch(new URL("./mains.bin", import.meta.url)).then((r) => r.arrayBuffer()).then((b) => {
    const n = new DataView(b).getUint32(0, true), E = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), D = 4 + n;
    for (const [nom, e] of Object.entries(E)) for (const cote of [1, -1]) {
      const miroir = (cote < 0) !== !!e.gauche, q = new Uint16Array(b.slice(D + e.o, D + e.o + e.v * 6)), N = new Int8Array(b.slice(D + e.o + e.l[0], D + e.o + e.l[0] + e.v * 3)), C = new Uint8Array(b.slice(D + e.o + e.l[0] + e.l[1], D + e.o + e.l[0] + e.l[1] + e.v * 3));
      const p = new Float32Array(e.v * 3), I = new Uint16Array(b.slice(D + e.o + e.l[0] + e.l[1] + e.l[2], D + e.o + e.l[0] + e.l[1] + e.l[2] + e.t * 6));
      for (let k = 0; k < p.length; k++) p[k] = e.min[k % 3] + (q[k] / 65535) * e.ech;
      if (miroir) { for (let k = 0; k < p.length; k += 3) { p[k] = -p[k]; N[k] = -N[k]; } for (let k = 0; k < I.length; k += 3) { const a = I[k]; I[k] = I[k + 1]; I[k + 1] = a; } }
      const g = new THREE.BufferGeometry(), c = new Float32Array(C.length); for (let k = 0; k < c.length; k++) c[k] = (C[k] / 255) ** 2.2;
      g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 3, true)); g.setAttribute("color", new THREE.BufferAttribute(c, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); GEOS.set(nom + cote, g);
    }
  }));
}
// prise : poing, manche (barre ronde), poignee (index sur la détente), objet (7 cm), fut (par-dessous)
function main(cote, prise) {
  const g = new THREE.Group(); lireMains().then(() => { const o = new THREE.Mesh(GEOS.get(prise + cote), matieres().peau); o.frustumCulled = false; g.add(o); }).catch(() => {}); return g;
}
// inscription gravée sur le flanc gauche, celui que voit le tireur
function graver(texte, x, y, z, h, couleur = "rgba(225,228,232,.82)") {
  const c = document.createElement("canvas"), g = c.getContext("2d"), f = "600 44px 'DIN Condensed','Arial Narrow',sans-serif"; g.font = f; c.width = Math.ceil(g.measureText(texte).width) + 12; c.height = 56; g.font = f; g.fillStyle = couleur; g.textBaseline = "middle"; g.fillText(texte, 6, 30);
  const T = new THREE.CanvasTexture(c); T.colorSpace = THREE.SRGBColorSpace; T.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry((h * c.width) / c.height, h), new THREE.MeshBasicMaterial({ map: T, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.set(x, y, z); m.rotation.y = -DEMI; return m;
}

// ------------------------------------------------------------------ modèles. Repère : canon vers -z, origine au creux de la main droite
const point = (P, x, y, z, r = 0.0022, c = 0x7dff6a) => { P.l.boule(r, c, { x, y, z }); return P; };
function viseurPointRouge(P, y, z) {          // boîtier ouvert ; le point lui-même est ajouté à part (il s'allume)
  return P.bloc("m", 0.034, 0.012, 0.05, BRUNI, { y: y - 0.026, z }).bloc("m", 0.005, 0.044, 0.03, NOIR, { x: -0.021, y, z, b: 0.0015 }).bloc("m", 0.005, 0.044, 0.03, NOIR, { x: 0.021, y, z, b: 0.0015 }).bloc("m", 0.047, 0.005, 0.03, NOIR, { y: y + 0.023, z, b: 0.0015 }).bloc("m", 0.012, 0.012, 0.012, ACIER, { x: 0.028, y: y - 0.02, z });
}
const poignee = (P, c = POLY, z = 0.012) => { P.profil("p", [[z - 0.026, 0.005], [z + 0.026, 0.005], [z + 0.052, -0.1], [z + 0.044, -0.112], [z + 0.002, -0.108], [z - 0.016, -0.04]], 0.031, c, { b: 0.006 }); for (let k = 0; k < 5; k++) P.bloc("p", 0.0325, 0.0045, 0.03, NOIR, { y: -0.035 - k * 0.013, z: z + 0.018 + k * 0.0055, b: 0.001 }); return P; };
const pontet = (P, z = -0.045) => P.bloc("m", 0.009, 0.004, 0.06, BRUNI, { y: -0.036, z, b: 0.001 }).bloc("m", 0.009, 0.036, 0.004, BRUNI, { y: -0.018, z: z - 0.03, b: 0.001 }).profil("m", [[z + 0.006, 0.0], [z + 0.012, 0.0], [z + 0.004, -0.026], [z - 0.002, -0.025]], 0.007, ACIER, { b: 0.001 });

// chaque arme : pièces nommées (corps, culasse, chargeur…), mire = hauteur et recul de l'œil, main gauche, bouche, fenêtre d'éjection
const MODELES = {
  1: () => { const P = new Piece();      // batte : bois tourné, ruban, clous de cuivre
    const pr = [[0.001, -0.12], [0.021, -0.12], [0.022, -0.108], [0.0135, -0.098], [0.013, 0.08], [0.018, 0.25], [0.029, 0.42], [0.034, 0.56], [0.033, 0.66], [0.024, 0.695], [0.001, 0.705]];
    P.p.ajouter(new THREE.LatheGeometry(pr.map(([a, b]) => new THREE.Vector2(a, b)), 20), HETRE, { lisse: true });
    for (let k = 0; k < 11; k++) P.p.ajouter(new THREE.TorusGeometry(0.0145, 0.0032, 5, 14), k % 2 ? 0x23252a : 0x2f3238, { y: -0.085 + k * 0.0135, rx: DEMI + 0.18, lisse: true });
    for (const y of [0.33, 0.6]) P.p.ajouter(new THREE.CylinderGeometry(y > 0.5 ? 0.0345 : 0.0245, y > 0.5 ? 0.0345 : 0.0225, 0.012, 20, 1, true), 0x8c2f22, { y, lisse: true });
    const B = P.objet(); B.children[0].material = matieres().batte; return { corps: B, droite: [0, -0.052, 0, 0, 0, 0, "manche"], gauche: [0, 0.036, 0, 0, 0, 0, "manche"], repos: [0.2, -0.24, -0.46], incline: [-0.5, 0.25, 0.32] }; },
  2: () => { const P = new Piece(), C = new Piece(), G = new Piece();      // pistolet : glissière striée, chien, carcasse polymère
    P.bloc("p", 0.028, 0.022, 0.165, POLY, { y: 0.004, z: -0.06 }).rail(-0.085, -0.135, -0.012, 0.016); poignee(P, POLY, 0.008); pontet(P, -0.05); petites(P, 0.014, 0.008, -0.012, 0.08); P.vis(0.0145, 0.002, -0.02).vis(0.0145, 0.004, -0.09).bloc("m", 0.031, 0.006, 0.022, BRUNI, { y: 0.008, z: -0.028, b: 0.001 }).canon("m", 0.0075, -0.12, -0.152, ACIER, { y: 0.03, creux: 0.0045 });
    C.profil("m", [[0.03, 0.017], [0.03, 0.044], [0.022, 0.049], [-0.138, 0.049], [-0.146, 0.04], [-0.146, 0.017]], 0.027, BRUNI, { b: 0.0035 }).stries(0.0136, 0.034, -0.002, 6, 0.0055, 0.024).stries(0.0136, 0.034, -0.128, 4, 0.0055, 0.022).bloc("m", 0.029, 0.012, 0.034, ACIER, { x: 0.001, y: 0.042, z: -0.06, b: 0.002 })
      .bloc("m", 0.006, 0.009, 0.006, NOIR, { x: -0.0075, y: 0.053, z: 0.022, b: 0.001 }).bloc("m", 0.006, 0.009, 0.006, NOIR, { x: 0.0075, y: 0.053, z: 0.022, b: 0.001 }).bloc("m", 0.004, 0.009, 0.006, NOIR, { y: 0.053, z: -0.137, b: 0.001 });
    point(C, -0.0075, 0.0545, 0.0254, 0.0014); point(C, 0.0075, 0.0545, 0.0254, 0.0014); point(C, 0, 0.0545, -0.1335, 0.0016, 0xffb030);
    G.bloc("m", 0.022, 0.1, 0.034, ACIER, { y: -0.055, z: 0.022, rx: -0.24, b: 0.003 }).bloc("p", 0.029, 0.009, 0.05, NOIR, { y: -0.114, z: 0.036, rx: -0.12, b: 0.003 });
    return { corps: P.objet(), culasse: C.objet(), chargeur: G.objet(), course: 0.036, droite: [0, -0.052, 0.021, -0.24, 0, 0, "poignee"], gauche: [0.002, -0.062, 0.016, -0.24, 0, 0, "objet"], repos: [0.13, -0.125, -0.4], mire: [0.0555, -0.42], bouche: [0, 0.03, -0.155], ejecte: [0.016, 0.046, -0.06] }; },
  3: () => { const P = new Piece(), D = new Piece(), H = new Piece();      // fusil à pompe : noyer, magasin tubulaire, bandeau ventilé
    P.profil("m", [[0.03, -0.012], [0.03, 0.034], [0.012, 0.05], [-0.2, 0.05], [-0.21, 0.03], [-0.21, -0.012]], 0.036, BRUNI, { b: 0.004 }).bloc("m", 0.038, 0.02, 0.075, NOIR, { x: 0.0005, y: 0.026, z: -0.1, b: 0.002 }).canon("m", 0.0125, -0.2, -0.64, BRUNI, { y: 0.034, creux: 0.0095 }).canon("m", 0.0135, -0.2, -0.57, BRUNI, { y: 0.004 }).canon("m", 0.0148, -0.565, -0.585, ACIER, { y: 0.004 }).bloc("m", 0.008, 0.003, 0.42, BRUNI, { y: 0.052, z: -0.42, b: 0.001 });
    for (let k = 0; k < 8; k++) P.bloc("m", 0.006, 0.008, 0.012, BRUNI, { y: 0.048, z: -0.24 - k * 0.052, b: 0.001 });
    P.l.boule(0.0034, 0xffa040, { y: 0.057, z: -0.625 }); pontet(P, -0.03); petites(P, 0.018, -0.002, -0.02, 0.15); P.vis(0.0185, 0.012, -0.02).vis(0.0185, 0.012, -0.15).bloc("m", 0.032, 0.02, 0.012, BRUNI, { y: 0.02, z: -0.545, b: 0.002 });
    P.profil("p", [[0.02, 0.03], [0.1, 0.012], [0.36, -0.018], [0.36, -0.135], [0.34, -0.14], [0.13, -0.066], [0.06, -0.075], [0.03, -0.05], [-0.005, -0.012]], 0.036, NOYER, { b: 0.009 }).bloc("p", 0.036, 0.125, 0.018, 0x2a1512, { y: -0.077, z: 0.368, b: 0.004 });
    for (let k = 0; k < 4; k++) P.p.tube(0.0098, 0.0098, 0.044, ROUGE, { x: -0.029, y: 0.016, z: -0.05 - k * 0.026 }, 10), P.m.tube(0.0102, 0.0102, 0.012, LAITON, { x: -0.029, y: -0.008, z: -0.05 - k * 0.026 }, 10);
    D.canon("p", 0.026, -0.3, -0.455, NOYER, { y: 0.004 }, 14); for (let k = 0; k < 9; k++) D.p.ajouter(new THREE.TorusGeometry(0.0258, 0.0022, 4, 16), 0x4e2d17, { y: 0.004, z: -0.312 - k * 0.0165 });
    H.canon("p", 0.0098, 0.022, -0.02, ROUGE, {}, 10).canon("m", 0.0102, 0.026, 0.012, LAITON, {}, 10);
    return { corps: P.objet(), pompe: D.objet(), douille: H.objet(), droite: [0, -0.034, 0.068, -0.62, 0, 0, "poignee"], gauche: [0, 0.004, -0.375, 0, 0, 0, "fut"], repos: [0.15, -0.155, -0.36], mire: [0.066, -0.3], bouche: [0, 0.034, -0.645], ejecte: [0.02, 0.026, -0.1], cartouche: 0.0098 }; },
  4: () => { const P = new Piece(), C = new Piece(), G = new Piece();      // pistolet-mitrailleur : carcasse compacte, silencieux court, point rouge
    P.profil("p", [[0.085, -0.004], [0.085, 0.046], [-0.2, 0.046], [-0.21, 0.03], [-0.21, -0.006], [-0.06, -0.014]], 0.04, POLY, { b: 0.006 }).rail(0.07, -0.2, 0.05).canon("m", 0.017, -0.2, -0.32, NOIR, { y: 0.02, creux: 0.007 }).canon("m", 0.0185, -0.205, -0.225, BRUNI, { y: 0.02 }); poignee(P); pontet(P); petites(P, 0.02, 0.004, 0.0, 0.14);
    P.bloc("p", 0.034, 0.05, 0.05, POLY, { y: -0.03, z: -0.1, b: 0.004 }).bloc("m", 0.042, 0.016, 0.055, BRUNI, { y: 0.028, z: -0.09, b: 0.002 }).vis(0.0208, 0.008, 0.03).vis(0.0208, 0.008, -0.05).vis(0.0208, 0.03, -0.17).stries(0.0205, 0.012, -0.195, 6, 0.011, 0.018);
    P.bloc("m", 0.006, 0.006, 0.2, ACIER, { x: -0.014, y: 0.024, z: 0.18, b: 0.002 }).bloc("m", 0.006, 0.006, 0.2, ACIER, { x: 0.014, y: 0.024, z: 0.18, b: 0.002 }).bloc("p", 0.036, 0.1, 0.018, NOIR, { y: -0.012, z: 0.285, b: 0.005 }); viseurPointRouge(P, 0.088, -0.05);
    C.bloc("m", 0.018, 0.012, 0.02, ACIER, { x: -0.027, y: 0.034, z: -0.15 }); C.m.boule(0.008, BRUNI, { x: -0.038, y: 0.034, z: -0.15 });
    G.profil("m", [[-0.082, -0.03], [-0.118, -0.03], [-0.13, -0.13], [-0.148, -0.215], [-0.112, -0.222], [-0.096, -0.13]], 0.024, BRUNI, { b: 0.003 }); for (let k = 0; k < 6; k++) G.bloc("m", 0.0255, 0.003, 0.026, ACIER, { y: -0.075 - k * 0.022, z: -0.104 - k * 0.0045, b: 0.0008 });
    return { corps: P.objet(), culasse: C.objet(), chargeur: G.objet(), course: 0.05, droite: [0, -0.052, 0.029, -0.24, 0, 0, "poignee"], gauche: [0, 0.012, -0.165, 0, 0, 0, "fut"], repos: [0.14, -0.14, -0.38], mire: [0.088, -0.28], point: [0.088, -0.05], bouche: [0, 0.02, -0.325], ejecte: [0.022, 0.03, -0.09] }; },
  5: () => { const P = new Piece(), C = new Piece(), G = new Piece();      // fusil d'assaut : garde-main ajouré, crosse réglable, viseur à point rouge
    P.profil("m", [[0.095, 0.0], [0.095, 0.05], [-0.17, 0.05], [-0.17, 0.0], [-0.13, -0.022], [-0.07, -0.022], [-0.05, -0.008]], 0.034, BRUNI, { b: 0.004 }).rail(0.085, -0.43, 0.054); poignee(P, POLY, 0.02); pontet(P, -0.038); petites(P, 0.017, 0.006, 0.02, 0.13);
    P.bloc("m", 0.036, 0.022, 0.058, NOIR, { x: 0.0004, y: 0.028, z: -0.085, b: 0.002 }).vis(0.0178, 0.004, 0.05).vis(0.0178, 0.004, -0.02).vis(0.0178, -0.01, -0.12).bloc("m", 0.04, 0.01, 0.012, ACIER, { y: 0.008, z: 0.012, b: 0.002 });
    P.bloc("p", 0.044, 0.05, 0.262, 0x33373d, { y: 0.026, z: -0.302, b: 0.008 }); for (let k = 0; k < 7; k++) for (const s of [-1, 1]) P.bloc("p", 0.002, 0.018, 0.022, 0x0c0d0f, { x: s * 0.0222, y: 0.026, z: -0.2 - k * 0.034, b: 0.0006 });
    P.canon("m", 0.009, -0.43, -0.56, BRUNI, { y: 0.026 }).canon("m", 0.0135, -0.555, -0.615, NOIR, { y: 0.026, creux: 0.006 }); for (let k = 0; k < 3; k++) P.bloc("m", 0.029, 0.004, 0.007, 0x08090a, { y: 0.026, z: -0.57 - k * 0.015, b: 0.0005 });
    P.canon("m", 0.0145, 0.26, 0.09, BRUNI, { y: 0.028 }).profil("p", [[0.17, 0.05], [0.31, 0.05], [0.318, -0.085], [0.296, -0.09], [0.26, -0.02], [0.17, 0.0]], 0.036, POLY, { b: 0.007 }).bloc("p", 0.037, 0.13, 0.012, NOIR, { y: -0.018, z: 0.32, b: 0.004 }); viseurPointRouge(P, 0.098, -0.03);
    P.bloc("m", 0.026, 0.026, 0.05, NOIR, { x: -0.032, y: 0.03, z: -0.39, b: 0.004 }); P.l.boule(0.007, 0xd8f0ff, { x: -0.032, y: 0.03, z: -0.413 });
    C.bloc("m", 0.034, 0.007, 0.014, NOIR, { y: 0.046, z: 0.1, b: 0.002 }).bloc("m", 0.004, 0.014, 0.05, ACIER, { x: 0.017, y: 0.028, z: -0.085, b: 0.001 });
    G.profil("p", [[-0.078, -0.018], [-0.142, -0.018], [-0.152, -0.09], [-0.178, -0.17], [-0.12, -0.186], [-0.092, -0.1]], 0.026, SABLE, { b: 0.004 }); for (let k = 0; k < 4; k++) G.bloc("p", 0.0275, 0.004, 0.044, 0x7d6f50, { y: -0.07 - k * 0.024, z: -0.118 - k * 0.0075, rx: 0.25, b: 0.001 }); G.m.tube(0.004, 0.002, 0.03, LAITON, { y: -0.012, z: -0.112, rx: -DEMI }, 8);
    return { corps: P.objet(), culasse: C.objet(), chargeur: G.objet(), course: 0.06, droite: [0, -0.052, 0.037, -0.24, 0, 0, "poignee"], gauche: [0, 0.022, -0.31, 0, 0, 0, "fut"], repos: [0.14, -0.15, -0.36], mire: [0.098, -0.26], point: [0.098, -0.03], bouche: [0, 0.026, -0.62], ejecte: [0.02, 0.028, -0.085] }; },
  6: () => { const P = new Piece(), C = new Piece(), G = new Piece();      // fusil de précision : fût olive, canon flûté, lunette, verrou
    P.profil("p", [[0.36, 0.022], [0.36, -0.12], [0.335, -0.125], [0.2, -0.05], [0.09, -0.052], [0.066, -0.115], [0.022, -0.11], [0.012, -0.03], [-0.06, -0.028], [-0.36, -0.018], [-0.37, 0.016], [0.1, 0.016], [0.17, 0.045], [0.32, 0.045]], 0.042, OLIVE, { b: 0.009 }).bloc("p", 0.042, 0.135, 0.018, NOIR, { y: -0.05, z: 0.368, b: 0.005 });
    P.canon("m", 0.0185, 0.05, -0.2, BRUNI, { y: 0.034 }).canon("m", 0.0135, -0.2, -0.74, BRUNI, { y: 0.034, r2: 0.0105 }).canon("m", 0.018, -0.735, -0.8, NOIR, { y: 0.034, creux: 0.007 }); for (let k = 0; k < 3; k++) P.bloc("m", 0.038, 0.007, 0.009, 0x08090a, { y: 0.034, z: -0.75 - k * 0.017, b: 0.001 });
    P.canon("m", 0.0155, 0.09, -0.16, NOIR, { y: 0.088 }).canon("m", 0.0215, 0.14, 0.085, NOIR, { y: 0.088, creux: 0.0165 }).canon("m", 0.0265, -0.155, -0.235, NOIR, { y: 0.088, creux: 0.022 }).bloc("m", 0.026, 0.022, 0.03, BRUNI, { y: 0.11, z: -0.03 }).bloc("m", 0.022, 0.026, 0.03, BRUNI, { x: 0.02, y: 0.088, z: -0.03 }).bloc("m", 0.022, 0.034, 0.022, ACIER, { y: 0.064, z: 0.04 }).bloc("m", 0.022, 0.034, 0.022, ACIER, { y: 0.064, z: -0.11 }); P.l.ajouter(new THREE.CircleGeometry(0.0225, 20), 0x5a7fc0, { y: 0.088, z: -0.225, ry: PI });
    pontet(P, -0.012); for (const s of [-1, 1]) P.m.tube(0.0045, 0.0045, 0.17, ACIER, { x: s * 0.022, y: -0.032, z: -0.4, rx: DEMI }, 8);
    C.canon("m", 0.011, 0.1, 0.0, ACIER, { y: 0.034 }); C.m.tube(0.0045, 0.0045, 0.05, ACIER, { x: 0.03, y: 0.022, z: 0.06, rz: -1.1 }, 8).boule(0.011, NOIR, { x: 0.054, y: 0.01, z: 0.06 });
    G.bloc("m", 0.024, 0.05, 0.08, BRUNI, { y: -0.045, z: -0.075, b: 0.004 });
    return { corps: P.objet(), culasse: C.objet(), chargeur: G.objet(), course: 0.075, verrou: true, droite: [0, -0.064, 0.046, -0.12, 0, 0, "poignee"], gauche: [0, -0.002, -0.27, 0, 0, 0, "fut"], repos: [0.15, -0.16, -0.36], mire: [0.088, -0.2], bouche: [0, 0.034, -0.81], ejecte: [0.02, 0.036, -0.05] }; },
  7: () => { const P = new Piece(), R = new Piece(), G = new Piece();      // mitrailleuse rotative
    P.canon("m", 0.068, 0.17, 0.02, BRUNI, {}, 20).canon("m", 0.075, 0.03, 0.005, ACIER, {}, 20).canon("m", 0.052, 0.27, 0.17, NOIR, { r2: 0.062 }, 20).bloc("p", 0.03, 0.026, 0.2, POLY, { y: 0.115, z: 0.06, b: 0.006 }).bloc("m", 0.02, 0.06, 0.02, ACIER, { y: 0.085, z: -0.02 }).bloc("m", 0.02, 0.06, 0.02, ACIER, { y: 0.085, z: 0.14 }).bloc("p", 0.032, 0.1, 0.04, POLY, { y: -0.045, z: 0.31, rx: -0.2, b: 0.008 }).bloc("m", 0.05, 0.03, 0.09, BRUNI, { x: -0.07, y: 0.01, z: 0.09 });
    for (let k = 0; k < 8; k++) P.m.tube(0.005, 0.005, 0.006, LAITON, { x: Math.cos(k * 0.785) * 0.06, y: Math.sin(k * 0.785) * 0.06, z: 0.004, rx: DEMI }, 6);
    for (let k = 0; k < 6; k++) R.canon("m", 0.0105, 0.01, -0.56, k % 2 ? ACIER : BRUNI, { x: Math.cos(k * 1.0472) * 0.037, y: Math.sin(k * 1.0472) * 0.037, creux: 0.006 }, 10); for (const z of [-0.12, -0.3, -0.52]) R.canon("m", 0.055, z, z - 0.018, BRUNI, {}, 18); R.canon("m", 0.012, 0.01, -0.5, NOIR, {}, 8);
    G.bloc("p", 0.13, 0.16, 0.15, OLIVE, { x: -0.13, y: -0.1, z: 0.09, b: 0.01 }).bloc("m", 0.134, 0.012, 0.154, ACIER, { x: -0.13, y: -0.03, z: 0.09, b: 0.003 }); for (let k = 0; k < 7; k++) { const a = k / 6; G.m.tube(0.006, 0.006, 0.05, LAITON, { x: -0.12 + a * 0.045, y: -0.02 + Math.sin(a * PI) * 0.045 + a * 0.02, z: 0.09, rx: DEMI }, 8); }
    return { corps: P.objet(), rotor: R.objet(), chargeur: G.objet(), droite: [0, -0.045, 0.31, -0.2, 0, 0, "manche"], gauche: [0, 0.115, 0.06, -DEMI, -1.88, 0, "manche"], repos: [0.19, -0.23, -0.44], appui: [0.13, -0.2, -0.4], bouche: [0, 0.037, -0.575], ejecte: [0.07, -0.02, 0.06] }; },
  8: () => { const P = new Piece(), G = new Piece();      // grenade quadrillée, cuillère et goupille
    P.p.ajouter(new THREE.SphereGeometry(0.036, 16, 12), OLIVE, { lisse: true }); for (let k = -2; k <= 2; k++) P.p.ajouter(new THREE.TorusGeometry(Math.sqrt(0.0375 ** 2 - (k * 0.0125) ** 2), 0.0022, 4, 20), 0x3b4329, { y: k * 0.0125, rx: DEMI }); for (let k = 0; k < 4; k++) P.p.ajouter(new THREE.TorusGeometry(0.0367, 0.002, 4, 24), 0x3b4329, { ry: k * 0.785 });
    P.m.tube(0.012, 0.014, 0.022, ACIER, { y: 0.044 }, 12); P.profil("m", [[-0.005, 0.055], [0.012, 0.06], [0.036, 0.03], [0.042, -0.02], [0.037, -0.02], [0.031, 0.026], [0.01, 0.052]], 0.012, ACIER, { b: 0.001 });
    G.m.ajouter(new THREE.TorusGeometry(0.012, 0.0018, 6, 18), LAITON, { x: -0.026, y: 0.05, ry: DEMI * 0.4 }).tube(0.0016, 0.0016, 0.03, ACIER, { y: 0.05, rz: DEMI }, 6);
    return { corps: P.objet(), goupille: G.objet(), jet: true, droite: [0, -0.004, 0, 0, 0, 0, "objet"], gauche: [-0.16, -0.12, 0.05, 0.3, -0.7, 0.4, "poing"], repos: [0.14, -0.15, -0.4] }; },
  9: () => { const P = new Piece(), G = new Piece();      // cocktail Molotov : verre, étiquette, chiffon qui brûle
    const pr = [[0.001, -0.09], [0.034, -0.088], [0.035, 0.03], [0.028, 0.055], [0.0135, 0.075], [0.0125, 0.115], [0.0155, 0.118], [0.0155, 0.126], [0.001, 0.127]];
    P.m.ajouter(new THREE.LatheGeometry(pr.map(([a, b]) => new THREE.Vector2(a, b)), 20), 0x4f8a48, { lisse: true }); P.p.ajouter(new THREE.CylinderGeometry(0.0356, 0.0356, 0.06, 20, 1, true), 0xe6dcc0, { y: -0.025, lisse: true }); P.p.boite(0.03, 0.02, 0.002, ROUGE, { y: -0.02, z: 0.0357 }); P.capsule("p", 0.011, 0.03, 0xe8d9b0, { y: 0.14, rx: 0.4 });
    return { corps: P.objet(), jet: true, flamme: [0, 0.17, 0.0], droite: [0, -0.012, 0, 0, 0, 0, "objet"], gauche: [-0.25, -0.25, 0.1, 0.3, -0.7, 0.4, "poing"], repos: [0.15, -0.17, -0.42] }; },
  10: () => { const P = new Piece(), G = new Piece();      // lance-roquettes : tube, bouclier thermique, viseur rabattable, roquette
    P.canon("p", 0.048, 0.34, -0.36, OLIVE, { creux: 0.041 }, 22).canon("p", 0.053, 0.02, -0.18, NOYER, {}, 22).canon("m", 0.056, 0.42, 0.33, BRUNI, { r2: 0.049, creux: 0.041 }, 22).canon("m", 0.054, -0.35, -0.385, BRUNI, { creux: 0.041 }, 22); for (const z of [0.03, -0.185, 0.25]) P.canon("m", 0.0555, z, z - 0.012, ACIER, {}, 22);
    poignee(P, POLY, -0.02); P.bloc("m", 0.02, 0.05, 0.05, BRUNI, { y: -0.035, z: -0.015 }); pontet(P, -0.075); P.bloc("p", 0.026, 0.085, 0.034, NOYER, { y: -0.095, z: -0.24, rx: -0.1, b: 0.008 }); P.bloc("m", 0.004, 0.06, 0.03, BRUNI, { x: -0.056, y: 0.05, z: -0.05, b: 0.001 }); P.canon("m", 0.017, 0.0, -0.09, NOIR, { x: -0.066, y: 0.085, creux: 0.0135 });
    G.canon("m", 0.036, -0.2, -0.46, OLIVE, {}, 16).canon("m", 0.036, -0.46, -0.56, 0x7a8458, { r2: 0.004 }, 16).canon("m", 0.037, -0.44, -0.452, LAITON, {}, 16);
    return { corps: P.objet(), chargeur: G.objet(), roquette: true, droite: [0, -0.056, -0.006, -0.24, 0, 0, "poignee"], gauche: [0, -0.098, -0.24, 0, 0, 0, "manche"], repos: [0.18, -0.12, -0.42], mire: [0.085, -0.24, -0.066], bouche: [0, 0, -0.4] }; },
};

// texte, x, y, z, hauteur, (couleur), pièce qui le porte
const GRAVURES = {
  2: [["ARDUCIBLE  M9-F", -0.0138, 0.036, -0.07, 0.0075, 0, "culasse"], ["CAL. 9 MM", -0.0138, 0.026, -0.085, 0.005, 0, "culasse"], ["N° 47-0306", -0.0143, 0.004, -0.105, 0.0045]],
  3: [["ARDUCIBLE  CAL. 12", -0.0183, 0.024, -0.165, 0.008], ["N° 33-1212", -0.0183, 0.012, -0.175, 0.005]],
  4: [["ARDUCIBLE  PM-7", -0.0203, 0.03, 0.03, 0.008], ["9 MM", -0.0203, 0.02, 0.045, 0.005], ["SÛR · 1 · AUTO", -0.0203, 0.006, 0.02, 0.0045]],
  5: [["ARDUCIBLE  FA-47", -0.0173, 0.036, 0.045, 0.0085], ["CAL. 5,56 MM   N° 24-5560", -0.0173, 0.025, 0.045, 0.005], ["SÛR · 1 · AUTO", -0.0173, 0.012, 0.045, 0.0045]],
  6: [["ARDUCIBLE  FR-700", -0.0213, -0.002, -0.08, 0.0085], ["7,62 MM", -0.0213, -0.013, -0.08, 0.0055]],
  7: [["ARDUCIBLE  G-6 TOURNANTE", -0.0705, 0.0, 0.1, 0.012], ["DANGER — PIÈCES EN ROTATION", -0.1955, -0.08, 0.09, 0.009, 0, "chargeur"]],
  10: [["ARDUCIBLE  LR-84", -0.0488, 0.012, 0.14, 0.013], ["ARRIÈRE : SOUFFLE DANGEREUX", -0.0488, -0.008, 0.16, 0.0085]],
};
// petites pièces du flanc gauche : sélecteur, arrêtoir, goupilles, anneau de bretelle
const petites = (P, x, y, z, long) => { P.bloc("m", 0.004, 0.006, 0.02, ACIER, { x: -x - 0.002, y, z, rx: 0.5, b: 0.001 }).bloc("m", 0.003, 0.014, 0.008, BRUNI, { x: -x - 0.0015, y: y + 0.008, z: z - long * 0.5, b: 0.001 }); P.m.tube(0.0055, 0.0055, 0.004, ACIER, { x: -x - 0.001, y, z, rz: DEMI }, 12); for (const q of [0.35, 0.7, 1]) P.vis(-x - 0.0005, y - 0.004, z - long * q); return P; };

// ------------------------------------------------------------------ mouvement
const doux = (t) => t * t * (3 - 2 * t), borne = (v, a, b) => Math.max(a, Math.min(b, v));
// images clés [[t, valeur], …], valeur nombre ou liste ; passage adouci
function cles(t, K) {
  if (t <= K[0][0]) return K[0][1];
  for (let k = 1; k < K.length; k++) if (t <= K[k][0]) { const f = doux((t - K[k - 1][0]) / (K[k][0] - K[k - 1][0])), a = K[k - 1][1], b = K[k][1]; return Array.isArray(a) ? a.map((q, i) => q + (b[i] - q) * f) : a + (b - a) * f; }
  return K[K.length - 1][1];
}
// ressort amorti à trois axes : tout ce qui bouge « tout seul » passe par lui (recul, inertie, réception d'un saut)
class Ressort {
  constructor(raideur, amorti) { this.k = raideur; this.c = amorti; this.x = [0, 0, 0]; this.v = [0, 0, 0]; }
  pousser(a, b, c) { this.v[0] += a; this.v[1] += b; this.v[2] += c; }
  maj(dt, but = [0, 0, 0]) { for (let n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n; n--;) for (let i = 0; i < 3; i++) { this.v[i] += ((but[i] - this.x[i]) * this.k - this.v[i] * this.c) * h; this.x[i] += this.v[i] * h; } return this.x; }
}
// recul de chaque arme : [arrière, relèvement, roulis, tremblement de la vue]
const COUP = { 0: [0, 0, 0, 0], 2: [1.5, 9, 3, 0.4], 3: [3.4, 11, 4, 1.4], 4: [0.85, 2.0, 2.4, 0.22], 5: [1.15, 2.6, 2.2, 0.32], 6: [4.2, 10, 3, 1.8], 7: [0.5, 0.8, 1.6, 0.25], 10: [4.5, 9, 6, 2.2] };

// l'arme est dessinée à part, puis posée sur l'image avec un flou d'objectif (ce qui est tout près de l'œil) et un flou de mouvement
class Flou {
  constructor() {
    this.cible = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: Q.rang ? 4 : 2, depthTexture: new THREE.DepthTexture(4, 4) });
    this.u = { image: { value: this.cible.texture }, fond: { value: this.cible.depthTexture }, elan: { value: new THREE.Vector2() }, pres: { value: new THREE.Vector3() }, aspect: { value: 1 }, zz: { value: new THREE.Vector2(0.01, 6) } };
    const N = Q.rang ? 14 : 7, P = []; for (let k = 0; k < N; k++) { const r = Math.sqrt((k + 0.5) / N), a = k * 2.39996; P.push(`vec2(${(Math.cos(a) * r).toFixed(4)}, ${(Math.sin(a) * r).toFixed(4)})`); }
    this.scene = new THREE.Scene(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: `varying vec2 vUv; uniform sampler2D image, fond; uniform vec2 elan, zz; uniform vec3 pres; uniform float aspect;
        const vec2 D[${N}] = vec2[${N}](${P.join(", ")});
        float rayon(vec2 p) { float d = texture2D(fond, p).r; if (d >= 0.99999) return 0.0; float z = zz.x * zz.y / (zz.y - d * (zz.y - zz.x)); return pres.z * smoothstep(0.0, 1.0, (pres.x - z) / pres.y); }
        void main() {
          float r0 = rayon(vUv), R = r0, trame = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) ;
          for (int k = 1; k < ${N}; k += ${Q.rang ? 3 : 2}) R = max(R, rayon(vUv + D[k] * vec2(1.0, aspect) * pres.z));
          vec4 c = texture2D(image, vUv); float n = 1.0; bool file = dot(elan, elan) > 6e-6;
          if (R > 0.0004 || file) for (int k = 0; k < ${N}; k++) {
            vec2 o = D[k] * R; float t = (float(k) + trame) / ${N}.0 - 0.5; vec2 p = vUv + o * vec2(1.0, aspect) + elan * t; float r = rayon(p), l = length(o); vec4 q = texture2D(image, p);
            float w = q.a < 0.01 ? 1.0 : smoothstep(l - 0.0012, l + 0.0004, max(r, file ? l * 0.6 : 0.0)); if (R <= 0.0004) w = 1.0;
            c += q * w; n += w;
          }
          c /= n; if (c.a < 0.002 && max(c.r, max(c.g, c.b)) < 0.002) discard;
          float a = max(c.a, 0.001); gl_FragColor = vec4(c.rgb / a, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor = vec4(gl_FragColor.rgb * min(a, 1.0), min(c.a, 1.0));
        }` })); m.frustumCulled = false; this.scene.add(m);
  }
  // B : fenêtre utile [x0, y0, x1, y1] entre 0 et 1, origine en bas à gauche
  rendre(rendu, scene, cam, d, B) {
    const C = this.cible; if (C.width !== d.x || C.height !== d.y) C.setSize(d.x, d.y);
    const x = Math.floor(B[0] * d.x), y = Math.floor(B[1] * d.y), l = Math.ceil(B[2] * d.x) - x, h = Math.ceil(B[3] * d.y) - y; if (l < 2 || h < 2) return;
    this.u.aspect.value = d.x / Math.max(1, d.y); const avant = rendu.getRenderTarget(), c = rendu.getClearColor(_c).clone(), a = rendu.getClearAlpha();
    C.scissorTest = true; C.scissor.set(x, y, l, h);
    rendu.setRenderTarget(C); rendu.setClearColor(0, 0); rendu.clear(true, true, false); rendu.render(scene, cam); rendu.setRenderTarget(avant); rendu.setClearColor(c, a);
    // la pose finale ne touche que cette fenêtre : le rectangle dessiné y est réduit
    const g = this.scene.children[0].geometry, p = g.attributes.position, u = g.attributes.uv; [[0, 3], [2, 3], [0, 1], [2, 1]].forEach(([i, j], k) => { p.setXY(k, B[i] * 2 - 1, B[j] * 2 - 1); u.setXY(k, B[i], B[j]); }); p.needsUpdate = u.needsUpdate = true;
    rendu.render(this.scene, this.cam);
  }
}
const _m = new THREE.Matrix4(), _t = new THREE.Vector2(), _p = new THREE.Vector3(), _c = new THREE.Color();

export class Mains {
  constructor(jour) {
    this.jour = jour; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(52, 1, 0.01, 6);
    this.racine = new THREE.Group(); this.scene.add(this.racine); this.armes = new Map();
    this.pos = new Ressort(190, 19); this.rot = new Ressort(170, 16); this.inertie = new Ressort(120, 15); this.sol = new Ressort(150, 14);
    this.i = -1; this.leve = 0; this.vise = 0; this.t = 0; this.pas = 0; this.tir = 9; this.coup = 0; this.tour = 0; this.vTour = 0; this.jour_ = -1;
    const f = this.flamme = new THREE.Group(), T = this.eclat(), m = new THREE.MeshBasicMaterial({ map: T, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    f.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m)); for (const a of [0, DEMI]) { const g = new THREE.PlaneGeometry(1.7, 0.55); g.rotateY(DEMI); g.rotateZ(a); g.translate(0, 0, -0.55); f.add(new THREE.Mesh(g, m)); } f.visible = false; this.scene.add(f);
    this.point = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.pointRouge(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })); this.point.scale.setScalar(0.011);
    this.douilles = Array.from({ length: 14 }, () => { const q = new Piece(); q.canon("m", 0.0042, 0.012, -0.012, LAITON, {}, 8); const o = q.objet(); o.visible = false; this.scene.add(o); return { o, t: 0, v: [0, 0, 0], w: [0, 0, 0] }; });
    this.nD = 0;
  }
  eclat() {        // flamme de bouche : étoile irrégulière à cœur blanc
    const n = 128, c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d"); g.translate(n / 2, n / 2);
    for (let k = 0; k < 11; k++) { const a = k * 0.571 + Math.sin(k * 7) * 0.2, L = n * (0.27 + 0.2 * Math.abs(Math.sin(k * 3.7))); const d = g.createLinearGradient(0, 0, Math.cos(a) * L, Math.sin(a) * L); d.addColorStop(0, "rgba(255,240,190,.95)"); d.addColorStop(0.5, "rgba(255,160,50,.6)"); d.addColorStop(1, "rgba(255,70,0,0)"); g.fillStyle = d; g.beginPath(); g.moveTo(Math.cos(a + 1.3) * n * 0.06, Math.sin(a + 1.3) * n * 0.06); g.lineTo(Math.cos(a) * L, Math.sin(a) * L); g.lineTo(Math.cos(a - 1.3) * n * 0.06, Math.sin(a - 1.3) * n * 0.06); g.fill(); }
    const d = g.createRadialGradient(0, 0, 0, 0, 0, n * 0.22); d.addColorStop(0, "rgba(255,255,245,1)"); d.addColorStop(0.5, "rgba(255,210,110,.8)"); d.addColorStop(1, "rgba(255,120,20,0)"); g.fillStyle = d; g.fillRect(-n / 2, -n / 2, n, n);
    return new THREE.CanvasTexture(c);
  }
  pointRouge() { const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"), d = g.createRadialGradient(32, 32, 0, 32, 32, 32); d.addColorStop(0, "rgba(255,120,90,1)"); d.addColorStop(0.17, "rgba(255,40,20,1)"); d.addColorStop(0.3, "rgba(255,20,10,.3)"); d.addColorStop(1, "rgba(255,0,0,0)"); g.fillStyle = d; g.fillRect(0, 0, 64, 64); g.strokeStyle = "rgba(255,50,30,.75)"; g.lineWidth = 2; g.beginPath(); g.arc(32, 32, 24, 0, 7); g.stroke(); return new THREE.CanvasTexture(c); }

  // construite à la première prise en main
  arme(i) {
    if (this.armes.has(i)) return this.armes.get(i);
    const g = new THREE.Group(); let A;
    if (i === 0) A = { poings: true, repos: [0, 0, 0], d: main(1, "poing"), g: main(-1, "poing") };
    else {
      A = MODELES[i](); for (const k of ["corps", "culasse", "chargeur", "pompe", "rotor", "goupille", "douille"]) if (A[k]) g.add(A[k]);
      A.d = main(1, A.droite[6]); A.g = main(-1, A.gauche[6]); for (const m of GRAVURES[i] || []) (m[6] ? A[m[6]] : A.corps).add(graver(...m.slice(0, 5)));
      if (A.douille) A.douille.visible = false;
    }
    g.add(A.d, A.g); g.visible = false; this.racine.add(g); A.o = g; this.armes.set(i, A); return A;
  }
  poser(o, p, k = [0, 0, 0, 0, 0, 0]) { o.position.set(p[0] + k[0], p[1] + k[1], p[2] + k[2]); o.rotation.set(p[3] + k[3], p[4] + k[4], p[5] + k[5]); }

  feu(i, a) {       // un coup part
    const c = COUP[i] || COUP[0], s = 1 - 0.45 * this.vise, h = () => Math.random() - 0.5, A = this.arme(i);
    this.tir = 0; this.coup++; this.pos.pousser(h() * 0.25 * c[0], c[0] * 0.12 * s, c[0] * s); this.rot.pousser(c[1] * s, h() * c[2] * s, h() * c[2] * 1.6 * s);
    if (A.bouche) { this.tFlamme = 0.045; this.flamme.rotation.z = Math.random() * 6.28; this.flamme.scale.setScalar({ 2: 0.13, 3: 0.24, 4: 0.09, 5: 0.17, 6: 0.26, 7: 0.17, 10: 0.42 }[i] * (0.8 + Math.random() * 0.45)); }
    if (A.ejecte && ![3, 6].includes(i)) this.ejecter(A, i);
  }
  ejecter(A, i) {
    const D = this.douilles[this.nD++ % this.douilles.length], h = Math.random, gros = i === 3 ? 2.3 : i === 6 ? 1.7 : 1;
    A.o.updateMatrixWorld(true); D.o.position.set(...A.ejecte).applyMatrix4(A.o.matrixWorld); D.o.visible = true; D.o.scale.setScalar(gros); D.t = 0.8; D.v = [0.9 + h() * 0.7, 1.1 + h() * 0.6, 0.15 + h() * 0.4]; D.w = [h() * 30, h() * 30, h() * 30];
  }

  // e : { i arme, visible, vise 0/1, pas (m/s), auSol, dcap, dtang, lateral, rech 0..1 ou -1, cadence, tenu, lancer 0..1 ou -1, bruit(nom) }
  maj(dt, e) {
    dt = Math.min(dt, 0.05); this.t += dt; this.tir += dt;
    if (e.i !== this.veut) this.veut = e.i;
    // changer d'arme : l'une descend, l'autre monte
    if (this.i !== this.veut) { this.leve -= dt / 0.14; if (this.leve <= 0 || this.i < 0) { this.leve = 0; if (this.i >= 0) this.arme(this.i).o.visible = false; this.i = this.veut; this.vise = 0; this.tir = 9; if (this.i > 1) e.bruit("sortir"); } }
    else this.leve = Math.min(1, this.leve + dt / 0.26);
    const i = Math.max(0, this.i), A = this.arme(i); A.o.visible = e.visible; this.racine.visible = e.visible;
    if (!e.visible) { this.flamme.visible = false; return; }
    const R = e.rech, enRecharge = R >= 0, but = e.vise && (A.mire || A.appui) && !enRecharge && this.leve > 0.9 ? 1 : 0;
    this.vise += Math.sign(but - this.vise) * Math.min(Math.abs(but - this.vise), dt / (i === 6 || i === 7 || i === 10 ? 0.26 : 0.17)); const V = doux(this.vise), L = 1 - V;
    // balancement de la marche (deux appuis par cycle), respiration, inertie du regard, réception des sauts
    const course = borne(e.pas / 7, 0, 1.25); this.pas += dt * (e.auSol ? 5.2 + course * 6.5 : 0) * (course > 0.05 ? 1 : 0); this.elan = (this.elan || 0) + ((e.auSol ? course : 0) - (this.elan || 0)) * Math.min(1, dt * 9);
    const el = this.elan * (0.12 + 0.88 * L), sp = Math.sin(this.pas), cp = Math.abs(Math.cos(this.pas)), resp = Math.sin(this.t * 1.7) * (0.0022 * L + 0.0003);
    if (e.auSol && this.air) this.sol.pousser(-0.55, 1.6, 0); this.air = !e.auSol;
    const I = this.inertie.maj(dt, [borne(-e.dcap / Math.max(dt, 0.008) * 0.0075, -0.05, 0.05) * (0.2 + 0.8 * L), borne(e.dtang / Math.max(dt, 0.008) * -0.0065, -0.04, 0.04) * (0.2 + 0.8 * L), e.lateral * -0.05 * L]), S = this.sol.maj(dt, [this.air ? 0.012 : 0, 0, 0]), P = this.pos.maj(dt), Q = this.rot.maj(dt);
    const m = A.mire, r = A.repos, vis = m ? [-(m[2] || 0), -m[0], m[1]] : A.appui || r, base = r.map((v, k) => v * L + vis[k] * V), inc = A.incline || [0, 0, 0], bas = 1 - doux(this.leve);
    const p = [base[0] + I[0] + sp * 0.013 * el + P[0] * 0.02, base[1] + I[1] + resp + S[0] * L - cp * 0.013 * el + P[1] * 0.02 * L - bas * 0.26, base[2] + P[2] * 0.03 + bas * 0.05];
    const q = [inc[0] + Q[0] * 0.012 * (0.35 + 0.65 * L) + S[1] * 0.02 - I[1] * 1.6 - bas * 0.9, inc[1] + Q[1] * 0.012 - I[0] * 1.8 + 0.03 * L * (A.poings ? 0 : 1), inc[2] + Q[2] * 0.01 + I[2] * 1.5 + sp * 0.022 * el + bas * 0.4];
    // course : l'arme se baisse et se met en travers
    const co = (e.court ? 1 : 0) * (enRecharge || this.tir < 0.4 || A.poings || A.jet ? 0 : 1); this.cours = (this.cours || 0) + (co - (this.cours || 0)) * Math.min(1, dt * 9); const K = this.cours * L; p[0] -= 0.05 * K; p[1] -= 0.045 * K; q[0] -= 0.28 * K; q[1] += 0.75 * K; q[2] += 0.18 * K;
    let mg = null, md = null; const nul = [0, 0, 0, 0, 0, 0];
    if (A.poings) this.poings(A, e, p, q, sp, el);
    else {
      if (i === 1) { const t = this.tir / 0.42, s = this.coup % 2 ? 1 : -1; if (t < 1) { const w = cles(t, s > 0 ? [[0, nul], [0.16, [0.1, 0.1, 0.06, 0.5, -0.5, -0.3]], [0.42, [-0.22, 0.04, -0.16, -1.35, 0.9, 1.15]], [0.6, [-0.26, -0.08, -0.08, -1.2, 1.0, 1.3]], [1, nul]] : [[0, nul], [0.16, [-0.3, 0.08, 0, 0.3, 0.5, 1.0]], [0.42, [-0.05, 0.04, -0.16, -1.3, -0.2, -0.6]], [0.6, [0.08, -0.04, -0.1, -1.2, -0.6, -1.1]], [1, nul]]); for (let k = 0; k < 3; k++) { p[k] += w[k]; q[k] += w[k + 3]; } } }
      if (A.culasse) {      // glissière, levier ou verrou
        let z = 0, rz = 0;
        if (A.verrou) { const t = this.tir / Math.min(1.1, e.cadence); z = A.course * cles(t, [[0.32, 0], [0.48, 1], [0.6, 1], [0.76, 0]]); rz = cles(t, [[0.22, 0], [0.32, 1], [0.76, 1], [0.86, 0]]) * 1.0; if (t > 0.2 && t < 0.95) { md = cles(t, [[0.2, nul], [0.3, [0.05, 0.07, 0.0, -0.2, 0, -0.5]], [0.48, [0.05, 0.07, 0.075, -0.2, 0, -0.3]], [0.6, [0.05, 0.07, 0.075, -0.2, 0, -0.3]], [0.76, [0.05, 0.07, 0, -0.2, 0, -0.5]], [0.95, nul]]); q[2] += 0.12 * Math.sin(PI * (t - 0.2) / 0.75); this.jouer(e, "v1", t > 0.34, "verrou"); if (this.jouer(e, "v2", t > 0.5, "verrou")) this.ejecter(A, i); } else if (t < 0.2) this.faits = {}; }
        else { z = this.tir < 0.1 ? A.course * Math.sin(PI * Math.min(1, this.tir / 0.075)) : 0; if (i === 2 && e.vide) z = A.course; }
        if (enRecharge && !A.verrou) { z = Math.max(i === 2 && R < 0.84 ? A.course * (e.vide ? 1 : 0) : 0, A.course * cles(R, [[0.72, 0], [0.8, 1], [0.84, 1], [0.87, 0]])); }
        A.culasse.position.z = Math.max(0, z); A.culasse.rotation.z = rz; if (A.verrou) A.culasse.position.y = 0;
      }
      if (A.pompe) {        // va-et-vient de la pompe, la main la suit
        const t = this.tir / e.cadence, z = 0.085 * cles(t, [[0.28, 0], [0.48, 1], [0.55, 1], [0.75, 0]]) + (e.finRech > 0 ? 0.085 * Math.sin(PI * borne(1 - e.finRech / 0.3, 0, 1)) : 0);
        A.pompe.position.z = z; if (z > 0) { mg = [0, 0, z, 0, 0, 0]; q[0] += z * 0.7; q[2] -= z * 0.6; } if (t < 0.25) this.faits = {}; if (t < 1) { this.jouer(e, "p1", t > 0.32, "pompe"); if (this.jouer(e, "p2", t > 0.46, null)) this.ejecter(A, i); this.jouer(e, "p3", t > 0.62, "pompe2"); }
      }
      if (A.rotor) { const vb = e.tenu && !enRecharge ? 34 : 0; this.vTour += (vb - this.vTour) * Math.min(1, dt * (vb ? 7 : 1.6)); this.tour += this.vTour * dt; A.rotor.rotation.z = this.tour; if (this.vTour > 3) { p[0] += (Math.random() - 0.5) * 0.0012; p[1] += (Math.random() - 0.5) * 0.0012; } }
      if (enRecharge) [mg, md] = this.recharger(A, i, R, p, q, e) || [mg, md];
      else { if (A.chargeur) { A.chargeur.position.set(0, 0, 0); A.chargeur.rotation.set(0, 0, 0); A.chargeur.visible = !(A.roquette && e.vide); } if (A.douille) A.douille.visible = false; if (this.R !== -1) this.faitsR = {}; }
      this.R = R;
      if (A.jet) {          // dégoupiller, armer le bras, lancer
        const t = e.lancer; if (t >= 0) { const w = cles(t, [[0, nul], [0.3, [-0.04, 0.03, 0.02, 0.1, 0, 0.1]], [0.62, [0.1, 0.12, 0.2, 0.9, -0.2, -0.3]], [0.78, [-0.03, 0.1, -0.28, -1.2, 0.1, 0.2]], [1, [0, -0.35, -0.1, -0.8, 0, 0]]]); for (let k = 0; k < 3; k++) { p[k] += w[k]; q[k] += w[k + 3]; } mg = cles(t, [[0, nul], [0.18, [0.12, 0.15, -0.05, 0.1, 0.3, 0]], [0.32, [0.02, 0.1, 0.02, 0, 0, 0]], [0.6, nul]]); A.corps.visible = t < 0.76; if (A.goupille) { A.goupille.visible = t < 0.5; A.goupille.position.x = -0.12 * cles(t, [[0.18, 0], [0.34, 1]]); } this.jouer(e, "g", t > 0.18, "goupille"); }
        else { this.faits = {}; if (!A.corps.visible) { A.corps.visible = !e.vide; this.leve = Math.min(this.leve, 0.05); } if (e.vide) A.corps.visible = false; if (A.goupille) { A.goupille.visible = A.corps.visible; A.goupille.position.x = 0; } }
      }
      this.poser(A.d, A.droite, md || nul); this.poser(A.g, A.gauche, mg || nul);
    }
    A.o.position.set(...p); A.o.rotation.set(q[0], q[1], q[2]);
    // point rouge : seulement quand l'œil est dans l'axe, projeté loin devant comme sur un vrai viseur
    if (A.point && this.point.parent !== A.o) A.o.add(this.point);
    if (A.point) { this.point.position.set(0, A.point[0], A.point[1] - 0.004); this.point.material.opacity = 0.35 + 0.65 * V; }
    // flamme de bouche
    this.tFlamme = (this.tFlamme || 0) - dt; const fl = A.flamme && A.corps.visible;
    this.flamme.visible = (this.tFlamme > 0 && !!A.bouche) || !!fl;
    if (this.flamme.visible) { A.o.updateMatrixWorld(true); this.flamme.position.set(...(fl ? A.flamme : A.bouche)).applyMatrix4(A.o.matrixWorld); this.flamme.rotation.x = q[0]; if (fl) { this.flamme.scale.set(0.07, 0.1 + Math.sin(this.t * 31) * 0.02, 0.02); this.flamme.rotation.set(0, 0, Math.sin(this.t * 23) * 0.3); } }
    for (const D of this.douilles) if (D.t > 0) { D.t -= dt; D.v[1] -= 6.5 * dt; D.o.position.x += D.v[0] * dt; D.o.position.y += D.v[1] * dt; D.o.position.z += D.v[2] * dt; D.o.rotation.x += D.w[0] * dt; D.o.rotation.y += D.w[1] * dt; if (D.t <= 0) D.o.visible = false; }
    // les armes s'assombrissent la nuit, s'éclairent au départ du coup
    const j = 1.25 * borne(0.25 + 0.75 * this.jour(), 0.25, 1) + (this.tFlamme > 0 && A.bouche ? 0.5 : 0); if (Math.abs(j - this.jour_) > 0.02) { this.jour_ = j; const M = matieres(); M.metal.color.setScalar(j); M.mat.color.setScalar(j); M.peau.color.setScalar(j); M.batte.color.setScalar(j); }
  }
  jouer(e, cle, cond, son) { this.faits = this.faits || {}; if (!cond || this.faits[cle]) return false; this.faits[cle] = 1; if (son) e.bruit(son); return true; }
  poings(A, e, p, q, sp, el) {
    const t = this.tir / 0.34, s = this.coup % 2 ? 1 : -1;
    for (const c of [1, -1]) {
      const o = c > 0 ? A.d : A.g, w = t < 1 && c === s ? cles(t, [[0, [0, 0, 0, 0, 0]], [0.14, [0.03, -0.01, 0.07, 0.05, 0.15]], [0.38, [-0.13, 0.075, -0.3, -0.05, 0.35]], [0.5, [-0.13, 0.07, -0.28, -0.05, 0.35]], [1, [0, 0, 0, 0, 0]]]) : t < 1 ? [0.02, -0.01, 0.05 * Math.sin(PI * t), 0, 0] : [0, 0, 0, 0, 0];
      o.position.set(c * (0.135 + w[0]), -0.135 + w[1] + c * sp * 0.02 * el, -0.4 + w[2] + (c < 0 ? -0.05 : 0)); o.rotation.set(0.30 + w[3], c * (0.30 + w[4]), c * (-0.18 + (t < 1 && c === s ? cles(t, [[0, 0], [0.38, -0.9], [1, 0]]) : 0)));
    }
    p[0] *= 0.6;
  }
  // rechargements : retourne [main gauche, main droite]
  recharger(A, i, R, p, q, e) {
    const J = (c, k, s) => { this.faitsR = this.faitsR || {}; if (c && !this.faitsR[k]) { this.faitsR[k] = 1; if (s) e.bruit(s); return true; } return false; };
    if (this.R < 0 || R < this.R - 0.3) this.faitsR = {};
    const pencher = (w) => { for (let k = 0; k < 3; k++) { p[k] += w[k]; q[k] += w[k + 3]; } }, nul = [0, 0, 0, 0, 0, 0];
    if (A.pompe) {          // cartouche par cartouche
      pencher([0.0, 0.035 + 0.008 * Math.sin(R * 6.28), 0.03, 0.34, 0.2, 0.62]);
      const g = [0.012, -0.055, 0.27, 0.35, 0, -0.25], w = cles(R, [[0, [g[0] - 0.05, g[1] - 0.2, g[2] + 0.06, 0.6, 0, 0]], [0.45, [g[0], g[1] - 0.02, g[2] + 0.03, g[3], 0, g[5]]], [0.72, g], [1, [g[0] - 0.05, g[1] - 0.2, g[2] + 0.06, 0.6, 0, 0]]]);
      A.douille.visible = R < 0.72; A.douille.position.set(0, -0.045 + cles(R, [[0, -0.2], [0.45, 0.0], [0.72, 0.032]]), -0.1 + cles(R, [[0, 0.06], [0.45, 0.02], [0.72, -0.03]])); J(R > 0.62, "c", "cartouche"); return [w, null];
    }
    if (A.jet) { return null; }
    if (A.roquette) {
      pencher(cles(R, [[0, nul], [0.18, [-0.05, -0.05, 0.06, 0.25, 0.42, 0.12]], [0.8, [-0.05, -0.05, 0.06, 0.25, 0.42, 0.12]], [1, nul]])); const z = cles(R, [[0.3, -0.75], [0.52, -0.42], [0.72, 0]]); A.chargeur.visible = R > 0.28; A.chargeur.position.set(0, cles(R, [[0.3, -0.35], [0.5, 0]]), z); J(R > 0.68, "r", "chargeur");
      return [cles(R, [[0, nul], [0.25, [0, -0.35, -0.3, 0, 0, 0]], [0.52, [0.0, 0.035, -0.55, 0, 0, 0.6]], [0.72, [0.0, 0.035, -0.18, 0, 0, 0.6]], [0.86, nul]]), null];
    }
    const lourd = i === 7, pied = A.chargeur ? (lourd ? [-0.13, -0.16, 0.09] : i === 2 ? [0, -0.12, 0.036] : i === 6 ? [0, -0.075, -0.075] : [0, -0.17, -0.12]) : [0, 0, 0], G = A.gauche, vers = [pied[0] - G[0] - 0.012, pied[1] - G[1], pied[2] - G[2] + 0.02, 0.1, 0, -G[5] + 0.15];
    pencher(cles(R, [[0, nul], [0.13, lourd ? [0, 0.05, 0.02, 0.12, 0.15, -0.35] : [-0.035, 0.03, 0.03, 0.3, 0.22, -0.42]], [0.3, lourd ? [0, 0.06, 0.02, 0.1, 0.15, -0.3] : [-0.04, 0.04, 0.03, 0.36, 0.26, -0.5]], [0.62, lourd ? [0, 0.05, 0.02, 0.12, 0.15, -0.35] : [-0.035, 0.035, 0.03, 0.3, 0.22, -0.4]], [0.66, lourd ? [0, 0.07, 0.02, 0.16, 0.15, -0.35] : [-0.035, 0.055, 0.03, 0.36, 0.22, -0.4]], [0.76, [-0.02, 0.02, 0.03, 0.12, 0.05, 0.22]], [0.86, [-0.02, 0.018, 0.045, 0.16, 0.05, 0.24]], [1, nul]]));
    const c = cles(R, [[0.14, 0], [0.32, 1], [0.4, 1], [0.62, 0]]); A.chargeur.position.set(-0.04 * c, -0.32 * c, 0.05 * c); A.chargeur.rotation.set(0.5 * c, 0, 0.25 * c); A.chargeur.visible = true;
    J(R > 0.15, "a", "chargeur1"); J(R > 0.61, "b", "chargeur"); if (!lourd) J(R > 0.83, "c", "culasse");
    const suit = [vers[0] - 0.04 * c, vers[1] - 0.32 * c, vers[2] + 0.05 * c, vers[3], vers[4], vers[5]], C = i === 2 ? [-0.012 - G[0], 0.040 - G[1], 0.034 - G[2], 0.24, -0.15, -1.15] : i === 6 || lourd ? nul : [(i === 4 ? -0.04 : -0.012) - G[0], 0.05 - G[1], (i === 4 ? -0.13 : 0.12) - G[2], 0, 0, -G[5] - 0.6];
    const t1 = cles(R, [[0, 0], [0.13, 1], [0.64, 1], [0.74, 0]]), t2 = lourd || i === 6 ? 0 : cles(R, [[0.66, 0], [0.74, 1], [0.86, 1], [0.97, 0]]), zc = (A.course || 0) * cles(R, [[0.72, 0], [0.8, 1], [0.84, 1], [0.87, 0]]);
    return [suit.map((v, k) => v * t1 + (C[k] + (k === 2 ? zc : 0)) * t2), null];
  }

  dessiner(rendu, taille) {
    if (!this.racine.visible || this.cacher) return;
    const a = taille.x / Math.max(1, taille.y); if (this.cam.aspect !== a) { this.cam.aspect = a; this.cam.updateProjectionMatrix(); }
    const auto = rendu.autoClear, d = rendu.getDrawingBufferSize(_t), F = this.flou || (this.flou = new Flou()); rendu.autoClear = false;
    // élan de l'arme à l'écran depuis l'image d'avant : c'est lui qui étire le flou
    const A = this.arme(Math.max(0, this.i)); A.o.updateMatrixWorld(true); _p.set(0, 0, -0.12).applyMatrix4(A.o.matrixWorld).project(this.cam);
    const v = F.u.elan.value; if (this.avant && this.avant.i === this.i) v.set(borne((_p.x - this.avant.x) * 0.3, -0.035, 0.035), borne((_p.y - this.avant.y) * 0.3, -0.035, 0.035)); else v.set(0, 0); this.avant = { x: _p.x, y: _p.y, i: this.i };
    const V = doux(this.vise); F.u.pres.value.set(0.40 - 0.17 * V, 0.30 - 0.10 * V, 0.0085 + 0.0045 * V);      // net au-delà de la première distance, tout à fait flou avant (première - seconde)
    F.rendre(rendu, this.scene, this.cam, d, this.fenetre(A)); rendu.autoClear = auto;
  }
  // rectangle de l'écran qui contient l'arme, les mains, la flamme et les douilles
  fenetre(A) {
    const B = [1, 1, 0, 0], plus = (o) => {
      if (!o.visible) return; if (o.isMesh) {
        const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox; _m.multiplyMatrices(this.cam.matrixWorldInverse, o.matrixWorld);
        for (let k = 0; k < 8; k++) { _p.set(k & 1 ? b.max.x : b.min.x, k & 2 ? b.max.y : b.min.y, k & 4 ? b.max.z : b.min.z).applyMatrix4(_m); _p.z = Math.min(_p.z, -0.05); _p.applyMatrix4(this.cam.projectionMatrix); const x = _p.x * 0.5 + 0.5, y = _p.y * 0.5 + 0.5; B[0] = Math.min(B[0], x); B[1] = Math.min(B[1], y); B[2] = Math.max(B[2], x); B[3] = Math.max(B[3], y); }
      } for (const e of o.children) plus(e);
    };
    this.scene.updateMatrixWorld(); for (const o of this.scene.children) plus(o);
    const e = this.flou.u.elan.value, m = 0.014; return [borne(B[0] - m - Math.abs(e.x), 0, 1), borne(B[1] - m * 2 - Math.abs(e.y), 0, 1), borne(B[2] + m + Math.abs(e.x), 0, 1), borne(B[3] + m * 2 + Math.abs(e.y), 0, 1)];
  }
  // bouche du canon dans le repère du monde (les deux champs de vision diffèrent : on corrige l'écart à l'écran)
  bouche(camera, sortie) {
    const A = this.arme(Math.max(0, this.i)), b = A.bouche || [0, 0, -0.3]; A.o.updateMatrixWorld(true); sortie.set(...b).applyMatrix4(A.o.matrixWorld);
    const k = Math.tan((camera.fov * PI) / 360) / Math.tan((52 * PI) / 360); sortie.x *= k; sortie.y *= k; return sortie.applyQuaternion(camera.quaternion).add(camera.position);
  }
}
