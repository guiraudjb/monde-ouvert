// Campagne : cultures en relief (blé, maïs, tournesol, soja, colza, vigne), bottes de foin et fossés.
// Données : dalles/<k>/campagne.json (outils/campagne.py : RPG 2024 recoupé avec la photo aérienne, MNT LiDAR 1 m).
//  - cultures : « coquilles » empilées (la même nappe répétée en hauteur, chaque couche ne garde que les
//    tiges, feuilles ou épis qui l'atteignent) + bordure verticale vue de côté ; au loin, la couche du dessus seule.
//  - vigne : rangs (murs de feuillage) le long de la direction relevée sur la photo.
//  - bottes rondes et meules (bottes empilées) ; fossés : le sol est percé (masque) au-dessus d'une auge en V.
import * as THREE from "../vendor/three.module.min.js";
import { Q, BLOC, matiere } from "./rendu.js";

const LOIN = 45;       // au-delà : seule la couche du dessus des cultures
const CELLULE = 8;     // pavage des parcelles (m)

// ------------------------------------------------------------------ textures procédurales
let graine = 12345;
const alea = () => ((graine = (graine * 16807) % 2147483647) / 2147483647);

// texture « dessus » : rgb + bande de hauteur [bas, haut] (0..1) où chaque pixel existe
function texturesDessus(T, peindre) {
  const rgb = new Uint8Array(T * T * 4), bande = new Uint8Array(T * T * 4);
  const pose = (x, y, r, c, bas, haut) => {
    for (let j = Math.floor(y - r); j <= Math.ceil(y + r); j++) for (let i = Math.floor(x - r); i <= Math.ceil(x + r); i++) {
      if ((i - x) ** 2 + (j - y) ** 2 > r * r) continue;
      const k = (((j % T) + T) % T) * T + (((i % T) + T) % T);
      if (bande[4 * k + 3] && bande[4 * k + 1] / 255 >= haut) continue;    // garde l'élément le plus haut
      rgb.set([c[0], c[1], c[2], 255], 4 * k);
      bande.set([Math.round(bas * 255), Math.round(haut * 255), 0, 255], 4 * k);
    }
  };
  const fond = peindre(pose);
  for (let k = 0; k < T * T; k++) if (!bande[4 * k + 3]) rgb.set([fond[0], fond[1], fond[2], 255], 4 * k);
  const t1 = new THREE.DataTexture(rgb, T, T), t2 = new THREE.DataTexture(bande, T, T);
  for (const t of [t1, t2]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestMipmapNearestFilter;
    t.generateMipmaps = true; t.needsUpdate = true;
  }
  t1.colorSpace = THREE.SRGBColorSpace;
  return [t1, t2];
}

const varie = (c, v) => c.map((x) => Math.max(0, Math.min(255, Math.round(x * (1 - v / 2 + alea() * v)))));

// profils des cultures : hauteur (m), taille du motif (m), couches, dessin du dessus, dessin de côté
const CULTURES = {
  ble: {
    h: 0.9, motif: 1.0, couches: 9,
    dessus: (pose) => {
      for (let n = 0; n < 1600; n++) {
        const x = alea() * 128, y = alea() * 128, haut = 0.75 + alea() * 0.25;
        pose(x, y, 0.9, varie([150, 120, 60], 0.3), 0, haut - 0.12);                // tige
        pose(x + 0.5, y, 1.5, varie([222, 186, 105], 0.25), haut - 0.18, haut);      // épi
      }
      for (let n = 0; n < 500; n++) pose(alea() * 128, alea() * 128, 1.2, varie([120, 112, 52], 0.3), 0, 0.35 + alea() * 0.3); // feuilles
      return [92, 76, 40];
    },
    cote: (g, W, H) => {
      for (let n = 0; n < 420; n++) {
        const x = alea() * W, h = H * (0.75 + alea() * 0.25);
        g.strokeStyle = `rgb(${varie([170, 140, 70], 0.3)})`; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(x, H); g.lineTo(x + (alea() - 0.5) * 6, H - h); g.stroke();
        g.fillStyle = `rgb(${varie([226, 190, 110], 0.2)})`;
        g.fillRect(x - 1.6, H - h - 4, 3.2, 14);
      }
    },
    teintes: { mur: [1, 1, 1], vert: [0.62, 0.95, 0.5], chaume: [1.1, 1.05, 0.95] },
  },
  mais: {
    h: 2.4, motif: 1.5, couches: 14, rangs: 0.75,
    dessus: (pose) => {
      // deux rangs de 0,75 m dans un motif de 1,5 m ; un pied tous les 15 cm
      for (const ry of [32, 96]) for (let x = 0; x < 128; x += 12.8) {
        const px = x + (alea() - 0.5) * 3, py = ry + (alea() - 0.5) * 3;
        for (let f = 0; f < 6; f++) {
          const a = alea() * 6.283, L = 14 + alea() * 22, b = 0.15 + alea() * 0.7;
          const c = varie([70, 118, 42], 0.3);
          for (let s = 2; s < L; s += 1) pose(px + Math.cos(a) * s, py + Math.sin(a) * s, 1.6 * (1 - s / L / 2), c, b - 0.04 - s / L * 0.08, b + 0.04);
        }
        pose(px, py, 1.6, [88, 110, 50], 0, 0.9);                                  // tige
        pose(px, py, 2.4, varie([205, 180, 120], 0.2), 0.9, 1.0);                  // panicule
      }
      return [48, 52, 30];
    },
    cote: (g, W, H) => {
      for (let x = 4; x < W; x += W / 14) {
        const px = x + (alea() - 0.5) * 6;
        g.strokeStyle = "rgb(90,120,52)"; g.lineWidth = 3;
        g.beginPath(); g.moveTo(px, H); g.lineTo(px, H * 0.08); g.stroke();
        for (let f = 0; f < 9; f++) {
          const y = H * (0.2 + alea() * 0.7), s = alea() < 0.5 ? -1 : 1, L = 18 + alea() * 26;
          g.strokeStyle = `rgb(${varie([72, 122, 44], 0.3)})`; g.lineWidth = 4;
          g.beginPath(); g.moveTo(px, y); g.quadraticCurveTo(px + s * L * 0.6, y - 14, px + s * L, y + 6); g.stroke();
        }
        g.strokeStyle = "rgb(210,186,120)"; g.lineWidth = 2;
        g.beginPath(); g.moveTo(px, H * 0.1); g.lineTo(px, 0); g.stroke();
      }
    },
    teintes: { "": [1, 1, 1], jeune: [1, 1, 1] },
  },
  tournesol: {
    h: 1.7, motif: 1.2, couches: 12, rangs: 0.6,
    dessus: (pose) => {
      for (const ry of [32, 96]) for (let x = 0; x < 128; x += 18) {
        const px = x + (alea() - 0.5) * 4, py = ry + (alea() - 0.5) * 4;
        for (let f = 0; f < 5; f++) {
          const a = alea() * 6.283, b = 0.2 + alea() * 0.55;
          pose(px + Math.cos(a) * 9, py + Math.sin(a) * 9, 7, varie([58, 100, 36], 0.25), b - 0.05, b + 0.04);
        }
        pose(px, py, 1.5, [80, 110, 45], 0, 0.85);
        pose(px + 2, py, 9, varie([238, 190, 30], 0.15), 0.85, 0.95);              // fleur
        pose(px + 2, py, 4.5, [80, 55, 25], 0.86, 0.97);                           // cœur
      }
      return [52, 50, 30];
    },
    cote: (g, W, H) => {
      for (let x = 6; x < W; x += W / 10) {
        const px = x + (alea() - 0.5) * 8, top = H * 0.12;
        g.strokeStyle = "rgb(84,112,48)"; g.lineWidth = 4;
        g.beginPath(); g.moveTo(px, H); g.lineTo(px, top); g.stroke();
        for (let f = 0; f < 5; f++) {
          g.fillStyle = `rgb(${varie([60, 104, 38], 0.25)})`;
          g.beginPath(); g.ellipse(px + (f % 2 ? 12 : -12), H * (0.3 + f * 0.12), 13, 7, 0, 0, 6.3); g.fill();
        }
        g.fillStyle = "rgb(236,186,32)"; g.beginPath(); g.ellipse(px + 3, top, 8, 16, 0, 0, 6.3); g.fill();
        g.fillStyle = "rgb(84,58,26)"; g.beginPath(); g.ellipse(px + 5, top, 3.5, 9, 0, 0, 6.3); g.fill();
      }
    },
    teintes: { "": [1, 1, 1], jeune: [1, 1, 1] },
  },
  soja: {
    h: 0.7, motif: 1.0, couches: 7, rangs: 0.5,
    dessus: (pose) => {
      for (const ry of [32, 96]) for (let x = 0; x < 128; x += 5) for (let f = 0; f < 3; f++)
        pose(x + (alea() - 0.5) * 6, ry + (alea() - 0.5) * 26, 3.5, varie([84, 120, 46], 0.3), 0, 0.5 + alea() * 0.5);
      return [56, 54, 34];
    },
    cote: (g, W, H) => {
      for (let n = 0; n < 140; n++) {
        g.fillStyle = `rgb(${varie([80, 118, 44], 0.3)})`;
        g.beginPath(); g.ellipse(alea() * W, H * (0.15 + alea() * 0.85), 7, 5, alea() * 3, 0, 6.3); g.fill();
      }
    },
    teintes: { "": [1, 1, 1], jeune: [1, 1, 1] },
  },
  chaume: {      // blé moissonné : éteules courtes et andains de paille
    h: 0.16, motif: 1.0, couches: 4,
    dessus: (pose) => {
      for (let n = 0; n < 2200; n++) pose(alea() * 128, alea() * 128, 0.9, varie([200, 176, 112], 0.25), 0, 0.5 + alea() * 0.5);
      for (let n = 0; n < 900; n++) {
        const y = 40 + (alea() - 0.5) * 30, x = alea() * 128;
        pose(x, y, 1.3, varie([214, 190, 130], 0.2), 0, 0.3);                     // paille couchée (andain)
      }
      return [150, 128, 80];
    },
    cote: (g, W, H) => {
      for (let n = 0; n < 500; n++) {
        const x = alea() * W;
        g.strokeStyle = `rgb(${varie([196, 170, 104], 0.3)})`; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(x, H); g.lineTo(x + (alea() - 0.5) * 4, H * (0.1 + alea() * 0.4)); g.stroke();
      }
    },
    teintes: { chaume: [1, 1, 1] },
  },
  prairie: {     // herbe courte de prairie pâturée : brins serrés, trèfle, quelques fleurs
    h: 0.13, motif: 0.5, couches: 5,
    dessus: (pose) => {
      for (let n = 0; n < 5200; n++) {
        const x = alea() * 128, y = alea() * 128, haut = 0.45 + alea() * 0.55;
        pose(x, y, 0.7, varie(alea() < 0.5 ? [86, 122, 46] : [104, 136, 58], 0.3), 0, haut);
      }
      for (let n = 0; n < 260; n++) pose(alea() * 128, alea() * 128, 1.6, varie([70, 112, 44], 0.2), 0, 0.3);      // trèfle
      for (let n = 0; n < 40; n++) pose(alea() * 128, alea() * 128, 0.9, alea() < 0.6 ? [235, 232, 220] : [230, 200, 60], 0.7, 0.95);   // pâquerettes, boutons d'or
      return [72, 96, 40];
    },
    cote: (g, W, H) => {
      for (let n = 0; n < 900; n++) {
        const x = alea() * W;
        g.strokeStyle = `rgb(${varie([92, 128, 50], 0.3)})`; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(x, H); g.lineTo(x + (alea() - 0.5) * 8, H * (alea() * 0.5)); g.stroke();
      }
    },
    teintes: { "": [1, 1, 1], jachere: [1.08, 1.02, 0.8] },
  },
  fauchee: {     // prairie fauchée : herbe rase et andains de foin
    h: 0.07, motif: 1.0, couches: 3,
    dessus: (pose) => {
      for (let n = 0; n < 3600; n++) pose(alea() * 128, alea() * 128, 0.7, varie([128, 140, 70], 0.3), 0, 0.4 + alea() * 0.6);
      for (let n = 0; n < 900; n++) pose(alea() * 128, 64 + (alea() - 0.5) * 26, 1.3, varie([178, 170, 100], 0.2), 0, 0.5);   // andain
      return [100, 108, 56];
    },
    cote: (g, W, H) => {
      for (let n = 0; n < 600; n++) {
        const x = alea() * W;
        g.strokeStyle = `rgb(${varie([130, 140, 72], 0.3)})`; g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(x, H); g.lineTo(x + (alea() - 0.5) * 6, H * (0.2 + alea() * 0.5)); g.stroke();
      }
    },
    teintes: { fauche: [1, 1, 1] },
  },
  colza: {
    h: 1.3, motif: 1.0, couches: 9,
    dessus: (pose) => {
      for (let n = 0; n < 900; n++) {
        const x = alea() * 128, y = alea() * 128, b = alea();
        pose(x, y, 1.0, varie([96, 92, 50], 0.3), 0, 0.85);
        pose(x + (alea() - 0.5) * 6, y + (alea() - 0.5) * 6, 1.6, varie([132, 128, 70], 0.25), b * 0.4 + 0.55, b * 0.4 + 0.62);
      }
      return [60, 58, 36];
    },
    cote: (g, W, H) => {
      for (let n = 0; n < 200; n++) {
        const x = alea() * W;
        g.strokeStyle = `rgb(${varie([110, 104, 58], 0.3)})`; g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(x, H); g.lineTo(x + (alea() - 0.5) * 20, H * (0.05 + alea() * 0.2)); g.stroke();
      }
    },
    teintes: { "": [1, 1, 1] },
  },
};

const cacheTex = new Map();
function texCulture(nom) {
  if (cacheTex.has(nom)) return cacheTex.get(nom);
  graine = 777 + nom.length * 31;
  const C = CULTURES[nom];
  const [rgb, bande] = texturesDessus(128, C.dessus);
  // vue de côté
  const W = 256, H = 256, c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  C.cote(g, W, H);
  const cote = new THREE.CanvasTexture(c);
  cote.colorSpace = THREE.SRGBColorSpace; cote.wrapS = THREE.RepeatWrapping; cote.anisotropy = 4;
  const r = { rgb, bande, cote };
  cacheTex.set(nom, r);
  return r;
}

// matériau des coquilles (partagé par culture)
const cacheMat = new Map();
const nbCouches = (nom) => Math.max(3, Math.round(CULTURES[nom].couches * Q.couches));
// loin : la seule couche du dessus, pleine ; sinon toutes les couches ajourées
function materiauCoquilles(nom, loin = false) {
  const cle = nom + (loin ? "_loin" : "");
  if (cacheMat.has(cle)) return cacheMat.get(cle);
  const C = CULTURES[nom], T = texCulture(nom), nc = nbCouches(nom);
  const m = matiere({ map: T.rgb, vertexColors: true, side: THREE.DoubleSide, rug: 0.95 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.bande = { value: T.bande };
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\nvarying float vCouche;\nvarying float vLoin;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>
        float fC = ${loin ? (C.h > 0.5 ? "float(gl_InstanceID)" : "1.0") : `float(gl_InstanceID) / ${(nc - 1).toFixed(1)}`};
        vLoin = ${loin ? "1.0" : "0.0"};
        transformed.y += 0.06 + fC * ${(loin && C.h <= 0.5 ? 0 : C.h).toFixed(2)};   // basse et lointaine : posée au sol (ses flancs sont masqués)
        vCouche = fC;`)
      .replace("#include <project_vertex>", `vec4 mvPosition = vec4(transformed, 1.0);
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform sampler2D bande;\nvarying float vCouche;\nvarying float vLoin;`)
      .replace("#include <map_fragment>", `
        vec4 tx = texture2D(map, vMapUv);
        vec2 bd = texture2D(bande, vMapUv).rg;
        if (vCouche > 0.001 && vLoin < 0.5 && (vCouche < bd.x - 0.02 || vCouche > bd.y + 0.02)) discard;
        diffuseColor.rgb *= tx.rgb * mix(0.55, 1.05, vLoin > 0.5 ? 0.25 + 0.6 * vCouche : vCouche);`);
  };
  m.customProgramCacheKey = () => "coquilles_" + cle;
  cacheMat.set(cle, m);
  return m;
}
function materiauCote(nom) {
  const k = "cote_" + nom;
  if (cacheMat.has(k)) return cacheMat.get(k);
  const m = matiere({ rug: 0.95, map: texCulture(nom).cote, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true });
  cacheMat.set(k, m);
  return m;
}

// ------------------------------------------------------------------ découpage des parcelles
// polygone (non convexe) coupé par un demi-plan a*x + b*y <= c (Sutherland-Hodgman)
function couper(P, a, b, c) {
  const R = [];
  for (let i = 0; i < P.length; i++) {
    const p = P[i], q = P[(i + 1) % P.length];
    const dp = a * p[0] + b * p[1] - c, dq = a * q[0] + b * q[1] - c;
    if (dp <= 0) R.push(p);
    if ((dp < 0 && dq > 0) || (dp > 0 && dq < 0)) {
      const t = dp / (dp - dq);
      R.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    }
  }
  return R;
}
const aire = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; };

// triangles d'une parcelle (avec trous) pavée en cellules de CELLULE m : la nappe suit le relief
function paver(contour, trous) {
  const xs = contour.map((p) => p[0]), ys = contour.map((p) => p[1]);
  const x0 = Math.floor(Math.min(...xs) / CELLULE) * CELLULE, y0 = Math.floor(Math.min(...ys) / CELLULE) * CELLULE;
  const x1 = Math.max(...xs), y1 = Math.max(...ys);
  const tris = [];
  for (let y = y0; y < y1; y += CELLULE) {
    const bandeC = couper(couper(contour, 0, -1, -y), 0, 1, y + CELLULE);
    if (bandeC.length < 3) continue;
    const bandeT = trous.map((t) => couper(couper(t, 0, -1, -y), 0, 1, y + CELLULE)).filter((t) => t.length >= 3);
    for (let x = x0; x < x1; x += CELLULE) {
      const C = couper(couper(bandeC, -1, 0, -x), 1, 0, x + CELLULE);
      if (C.length < 3 || Math.abs(aire(C)) < 0.05) continue;
      const H = bandeT.map((t) => couper(couper(t, -1, 0, -x), 1, 0, x + CELLULE)).filter((t) => t.length >= 3 && Math.abs(aire(t)) > 0.05);
      const v = C.map(([a, b]) => new THREE.Vector2(a, b)), hv = H.map((t) => t.map(([a, b]) => new THREE.Vector2(a, b)));
      const tout = v.concat(...hv);
      for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(v, hv)) tris.push(tout[i], tout[j], tout[k]);
    }
  }
  return tris;
}

// ------------------------------------------------------------------ construction d'une dalle
export function* construireCampagne(camp, terrain, o, liste = []) {
  const groupe = new THREE.Group();
  if (!camp) return groupe;
  const [ox, oy] = o;
  const Z = (x, y) => terrain.hauteur(x, y);
  const parCulture = new Map(), cotes = new Map();   // clé « culture|bloc »
  const bloc = (x, y) => Math.min(4, Math.max(0, Math.floor((x - ox) / BLOC))) + "," + Math.min(4, Math.max(0, Math.floor((y - oy) / BLOC)));
  const place = (m, cle, min, max) => {
    const [i, j] = cle.split("|")[1].split(",").map(Number), x = ox + (i + 0.5) * BLOC, y = oy + (j + 0.5) * BLOC;
    m.visible = false; groupe.add(m); liste.push({ o: m, x, y: Z(x, y), z: -y, min, max });
  };
  const col = new THREE.Color();
  const vignes = [];
  for (const p of camp.p) {
    if (p.c === "vigne") { vignes.push(p); continue; }
    if (p.c === "ble" && p.e === "chaume") p.c = "chaume";
    if (p.c === "prairie" && p.e === "fauche") p.c = "fauchee";
    if (p.c === "jachere") { p.c = "prairie"; p.e = "jachere"; }
    const C = CULTURES[p.c];
    if (!C) continue;
    yield;
    const ca = Math.cos(p.r), sa = Math.sin(p.r);
    const tnt = C.teintes[p.e] || [1, 1, 1];
    // légère variation par parcelle
    const v = 0.92 + ((Math.abs(Math.floor(p.p[0][0] * 3 + p.p[0][1])) % 17) / 17) * 0.16;
    col.setRGB(tnt[0] * v, tnt[1] * v, tnt[2] * v);
    const tris = paver(p.p, p.t || []);
    let S = null;
    for (let n = 0; n < tris.length; n++) {
      const q = tris[n];
      if (n % 3 === 0) {
        const k = `${p.c}|${bloc((q.x + tris[n + 1].x + tris[n + 2].x) / 3, (q.y + tris[n + 1].y + tris[n + 2].y) / 3)}`;
        if (!parCulture.has(k)) parCulture.set(k, { pos: [], uv: [], c: [] });
        S = parCulture.get(k);
      }
      S.pos.push(q.x - ox, Z(q.x, q.y), oy - q.y);
      // motif orienté le long des rangs
      S.uv.push((q.x * ca + q.y * sa) / C.motif, (-q.x * sa + q.y * ca) / C.motif);
      S.c.push(col.r, col.g, col.b);
    }
    // bordure vue de côté (contour extérieur et trous)
    for (const anneau of [p.p, ...(p.t || [])]) {
      const pts = [];
      for (let i = 0; i <= anneau.length; i++) {
        const a = anneau[i % anneau.length], b = anneau[(i + 1) % anneau.length];
        pts.push(a);
        if (i === anneau.length) break;
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.floor(L / CELLULE);
        for (let k = 1; k <= n; k++) pts.push([a[0] + (b[0] - a[0]) * k / (n + 1), a[1] + (b[1] - a[1]) * k / (n + 1)]);
      }
      let s = 0;
      for (let i = 1; i < pts.length; i++) {
        const k = `${p.c}|${bloc((pts[i][0] + pts[i - 1][0]) / 2, (pts[i][1] + pts[i - 1][1]) / 2)}`;
        if (!cotes.has(k)) cotes.set(k, { pos: [], uv: [], c: [], idx: [] });
        const B = cotes.get(k), base = B.pos.length / 3, s0 = s;
        s += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
        for (const [[x, y], u] of [[pts[i - 1], s0], [pts[i], s]]) {
          const z = Z(x, y);
          B.pos.push(x - ox, z - 0.1, oy - y, x - ox, z + 0.06 + C.h, oy - y);
          B.uv.push(u / 2, 0, u / 2, 1);
          B.c.push(col.r, col.g, col.b, col.r, col.g, col.b);
        }
        B.idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      }
    }
  }
  for (const [cle, S] of parCulture) {
    const nom = cle.split("|")[0];
    if (!S.pos.length) continue;
    yield;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(S.pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(S.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(S.c, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(S.pos.length).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.computeBoundingSphere();
    g.boundingSphere.radius += CULTURES[nom].h;
    const nc = nbCouches(nom), m = new THREE.InstancedMesh(g, materiauCoquilles(nom), nc), id = new THREE.Matrix4();
    for (let k = 0; k < nc; k++) m.setMatrixAt(k, id);
    m.boundingSphere = g.boundingSphere.clone();   // décalage en hauteur fait dans le shader (sphère déjà agrandie)
    m.receiveShadow = true;
    place(m, cle, 0, LOIN);
    // au loin : le dessus, plus le sol sous les hautes cultures (sinon on voit à travers en rasant)
    const nl = CULTURES[nom].h > 0.5 ? 2 : 1, l = new THREE.InstancedMesh(g, materiauCoquilles(nom, true), nl);
    for (let k = 0; k < nl; k++) l.setMatrixAt(k, id);
    l.boundingSphere = m.boundingSphere;
    place(l, cle, LOIN, Infinity);
  }
  for (const [cle, B] of cotes) {
    const nom = cle.split("|")[0];
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(B.pos, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(B.uv, 2));
    g.setAttribute("color", new THREE.Float32BufferAttribute(B.c, 3));
    g.setIndex(B.idx);
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, materiauCote(nom));
    m.receiveShadow = true;
    place(m, cle, 0, CULTURES[nom].h > 0.5 ? Infinity : 90);
  }
  yield;
  if (vignes.length) groupe.add(construireVignes(vignes, Z, o));
  yield;
  if (camp.b && camp.b.length) groupe.add(construireBottes(camp.b, Z, o));
  yield;
  if (camp.f && camp.f.length) groupe.add(construireFosses(camp.f, Z, o));
  return groupe;
}

// ------------------------------------------------------------------ vigne : rangs palissés
let MAT_VIGNE = null;
function materiauVigne() {
  if (MAT_VIGNE) return MAT_VIGNE;
  graine = 4242;
  const W = 256, H = 128, c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  // ceps et piquets
  for (let x = 10; x < W; x += 64) {
    g.fillStyle = "rgb(90,70,48)"; g.fillRect(x, H * 0.55, 5, H * 0.45);
  }
  g.fillStyle = "rgb(120,110,96)"; g.fillRect(0, H * 0.97, W, 3);
  for (let n = 0; n < 900; n++) {
    const x = alea() * W, y = H * (0.04 + alea() * 0.62);
    g.fillStyle = `rgb(${varie([66, 104, 40], 0.4)})`;
    g.beginPath(); g.ellipse(x, y, 5 + alea() * 4, 4 + alea() * 3, alea() * 3, 0, 6.3); g.fill();
  }
  for (let n = 0; n < 40; n++) {       // grappes
    g.fillStyle = "rgb(70,40,70)";
    g.beginPath(); g.ellipse(alea() * W, H * (0.5 + alea() * 0.12), 2.5, 5, 0, 0, 6.3); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  MAT_VIGNE = matiere({ rug: 0.92, map: t, alphaTest: 0.5, side: THREE.DoubleSide });
  return MAT_VIGNE;
}
function construireVignes(vignes, Z, o) {
  const [ox, oy] = o, pos = [], uv = [], idx = [];
  const ECART = 2.2, HB = 0.25, HH = 1.75;
  for (const p of vignes) {
    const ca = Math.cos(p.r), sa = Math.sin(p.r);
    const anneaux = [p.p, ...(p.t || [])];
    // coordonnées (s le long des rangs, t en travers)
    const loc = anneaux.map((a) => a.map(([x, y]) => [x * ca + y * sa, -x * sa + y * ca]));
    const ts = loc[0].map((q) => q[1]);
    for (let t = Math.ceil(Math.min(...ts) / ECART) * ECART; t < Math.max(...ts); t += ECART) {
      const S = [];
      for (const A of loc) for (let i = 0; i < A.length; i++) {
        const a = A[i], b = A[(i + 1) % A.length];
        if ((a[1] - t) * (b[1] - t) < 0) S.push(a[0] + (b[0] - a[0]) * (t - a[1]) / (b[1] - a[1]));
      }
      S.sort((u, v) => u - v);
      for (let k = 0; k + 1 < S.length; k += 2) {
        const s0 = S[k] + 0.6, s1 = S[k + 1] - 0.6, L = s1 - s0;
        if (L < 2) continue;
        const n = Math.max(1, Math.ceil(L / CELLULE));
        for (let m = 0; m <= n; m++) {
          const s = s0 + (L * m) / n, x = s * ca - t * sa, y = s * sa + t * ca, z = Z(x, y), b = pos.length / 3;
          pos.push(x - ox, z + HB, oy - y, x - ox, z + HH, oy - y);
          uv.push(s / 4, 0, s / 4, 1);
          if (m) idx.push(b - 2, b, b - 1, b - 1, b, b + 1);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, materiauVigne());
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

// ------------------------------------------------------------------ bottes de foin
let BOTTE = null;
function modeleBotte() {
  if (BOTTE) return BOTTE;
  graine = 99;
  // flanc : paille en long ; bout : spirale
  const flanc = document.createElement("canvas"), bout = document.createElement("canvas");
  flanc.width = 256; flanc.height = 128; bout.width = bout.height = 128;
  let g = flanc.getContext("2d");
  g.fillStyle = "rgb(196,168,98)"; g.fillRect(0, 0, 256, 128);
  for (let n = 0; n < 900; n++) {
    g.strokeStyle = `rgba(${varie([150, 122, 62], 0.5)},0.7)`; g.lineWidth = 1;
    const x = alea() * 256, y = alea() * 128;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + 10 + alea() * 20, y + (alea() - 0.5) * 3); g.stroke();
  }
  for (let y = 10; y < 128; y += 22) { g.strokeStyle = "rgba(80,70,40,0.5)"; g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  g = bout.getContext("2d");
  g.fillStyle = "rgb(182,152,86)"; g.fillRect(0, 0, 128, 128);
  for (let r = 4; r < 64; r += 3.2) {
    g.strokeStyle = `rgba(${varie([130, 104, 52], 0.4)},0.8)`; g.lineWidth = 1.4;
    g.beginPath(); g.arc(64, 64, r, alea(), alea() + 5.5); g.stroke();
  }
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const mFlanc = matiere({ map: tex(flanc), rug: 0.97, relief: 0.03, derive: true }), mBout = matiere({ map: tex(bout), rug: 0.97, relief: 0.03, derive: true });
  const mBlancF = matiere({ color: 0xd9ddd6, rug: 0.45, relief: 0.01, repete: 2 }), mBlancB = matiere({ color: 0xccd0c9, rug: 0.5 });
  const geo = new THREE.CylinderGeometry(0.75, 0.75, 1.2, 18, 1);
  geo.rotateZ(Math.PI / 2);                // couchée, axe selon x
  BOTTE = { geo, paille: [mFlanc, mBout, mBout], enrubannee: [mBlancF, mBlancB, mBlancB] };
  return BOTTE;
}
function construireBottes(b, Z, o) {
  const [ox, oy] = o, M = modeleBotte(), groupe = new THREE.Group();
  const paille = [], blanches = [];
  for (const [x, y, a, t] of b) {
    if (t === 2) {        // meule : 3 + 2 + 1 bottes empilées
      const ca = Math.cos(a), sa = Math.sin(a);
      for (const [n, rangee] of [[3, 0], [2, 1], [1, 2]]) for (let k = 0; k < n; k++) {
        const t2 = (k - (n - 1) / 2) * 1.52;
        const px = x - t2 * sa, py = y + t2 * ca;
        paille.push([px, py, Z(x, y) + 0.72 + rangee * 1.3, a]);
      }
    } else (t === 1 ? blanches : paille).push([x, y, Z(x, y) + 0.72, a]);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), ax = new THREE.Vector3(0, 1, 0);
  for (const [liste, mats] of [[paille, M.paille], [blanches, M.enrubannee]]) {
    if (!liste.length) continue;
    const im = new THREE.InstancedMesh(M.geo, mats, liste.length);
    liste.forEach(([x, y, z, a], k) => {
      q.setFromAxisAngle(ax, a);
      p.set(x - ox, z, oy - y);
      im.setMatrixAt(k, m4.compose(p, q, s));
    });
    im.castShadow = true; im.receiveShadow = true;
    im.computeBoundingSphere();
    groupe.add(im);
  }
  groupe.traverse((x) => { if (x.geometry) x.geometry.userData.partage = true; });
  return groupe;
}

// ------------------------------------------------------------------ fossés
// masque (R) : le sol est percé là où passe un fossé ; une auge en V est posée dessous
export function masqueFosses(camp, o, T = 1024, places = null) {
  const c = document.createElement("canvas");
  c.width = c.height = T;
  const g = c.getContext("2d");
  g.fillStyle = "#000"; g.fillRect(0, 0, T, T);
  const px = T / 1000;
  // parcelles cultivées (canal vert) : le sol y est masqué, la couche basse des cultures le remplace
  // (évite que le relief, plus fin que le pavage des parcelles, ne perce à travers l'herbe courte)
  if (camp && camp.p) {
    const trace = (anneau) => anneau.forEach(([x, y], k) => { const X = (x - o[0]) * px, Y = (1000 - (y - o[1])) * px; k ? g.lineTo(X, Y) : g.moveTo(X, Y); });
    const parcelles = camp.p.filter((p) => p.c !== "vigne" && (CULTURES[p.c] || p.c === "jachere"));
    g.fillStyle = "#0f0";
    for (const p of parcelles) { g.beginPath(); for (const a of [p.p, ...(p.t || [])]) { trace(a); g.closePath(); } g.fill("evenodd"); }
    // marge de 1 m le long des bords (le sol reste visible sous le muret de la bordure)
    g.strokeStyle = "#000"; g.lineWidth = 2 * px;
    for (const p of parcelles) { g.beginPath(); for (const a of [p.p, ...(p.t || [])]) { trace(a); g.closePath(); } g.stroke(); }
  }
  // places de village (canal bleu) : dallage calcaire sur la couleur de la photo aérienne (monde.js)
  if (places && places.length) {
    g.globalCompositeOperation = "lighter";
    g.fillStyle = "#00f";
    for (const p of places) {
      g.beginPath();
      p.r.forEach(([x, y], k) => { const X = (x - o[0]) * px, Y = (1000 - (y - o[1])) * px; k ? g.lineTo(X, Y) : g.moveTo(X, Y); });
      g.closePath(); g.fill();
    }
    g.globalCompositeOperation = "source-over";
  }
  if (camp && camp.f) {
    g.strokeStyle = "#f00"; g.lineCap = "butt"; g.lineJoin = "round";
    for (const f of camp.f) {
      g.lineWidth = f.l * px;
      g.beginPath();
      f.p.forEach(([x, y], k) => { const X = (x - o[0]) * px, Y = (1000 - (y - o[1])) * px; k ? g.lineTo(X, Y) : g.moveTo(X, Y); });
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
  return t;
}
let MAT_FOSSE = null;
function construireFosses(F, Z, o) {
  const [ox, oy] = o, pos = [], col = [], idx = [];
  if (!MAT_FOSSE) MAT_FOSSE = matiere({ patine: 0.6, vertexColors: true, side: THREE.DoubleSide });
  const herbe = [0.26, 0.30, 0.15], fond = [0.21, 0.19, 0.12], eau = [0.16, 0.19, 0.16];
  for (const f of F) {
    // densifie la ligne (pas de 2 m) pour suivre le relief
    const P = [];
    for (let i = 0; i < f.p.length - 1; i++) {
      const a = f.p[i], b = f.p[i + 1], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2));
      for (let k = 0; k < n; k++) P.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
    }
    P.push(f.p[f.p.length - 1]);
    if (P.length < 2) continue;
    // l'auge dépasse un peu les bouts du trou (raccord sans jour)
    for (const [i, j] of [[0, 1], [P.length - 1, P.length - 2]]) {
      const dx = P[i][0] - P[j][0], dy = P[i][1] - P[j][1], L = Math.hypot(dx, dy) || 1, e = f.l / 2 + 0.8;
      const q = [P[i][0] + dx / L * e, P[i][1] + dy / L * e];
      if (i === 0) P.unshift(q); else P.push(q);
    }
    const w = f.l / 2, prof = [[-(w + 0.6), -0.08, herbe], [-w * 0.3, -f.h, fond], [w * 0.3, -f.h, fond], [w + 0.6, -0.08, herbe]];
    // profondeur ramenée à zéro aux deux bouts
    const Ltot = P.reduce((s, q, i) => s + (i ? Math.hypot(q[0] - P[i - 1][0], q[1] - P[i - 1][1]) : 0), 0);
    let s = 0;
    for (let i = 0; i < P.length; i++) {
      if (i) s += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      const a = P[Math.max(i - 1, 0)], b = P[Math.min(i + 1, P.length - 1)];
      let dx = b[0] - a[0], dy = b[1] - a[1];
      const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
      const nx = -dy, ny = dx, fin = Math.min(1, s / (f.l / 2 + 1.5), (Ltot - s) / (f.l / 2 + 1.5));
      const base = pos.length / 3;
      for (const [d, z, c] of prof) {
        const x = P[i][0] + nx * d, y = P[i][1] + ny * d;
        pos.push(x - ox, Z(x, y) + z * Math.max(fin, 0.1), oy - y);
        const cc = z < -0.5 && f.h > 0.7 ? eau : c;
        col.push(cc[0], cc[1], cc[2]);
      }
      if (i) for (let k = 0; k < 3; k++) idx.push(base - 4 + k, base + k, base - 4 + k + 1, base - 4 + k + 1, base + k, base + k + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, MAT_FOSSE);
  m.receiveShadow = true;
  return m;
}
