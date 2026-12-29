// Enseignes des commerces (commerces.json, outils/commerces.py : OpenStreetMap, Insee, prix des carburants).
//   Chaque commerce est rattaché au mur de son bâtiment tourné vers la rue : devanture, bandeau à son nom, petite enseigne
//   perpendiculaire avec son métier. Grandes surfaces en hangar : bandeau large et haut. Station-service, ou aucun bâtiment à côté : panneau sur mât.
//   Noms écrits en toutes lettres, sans logo ; un commerce sans nom (Insee) porte celui de son métier.
//   Coût : PAGES textures de 32 bandeaux et une texture commune, deux dessins par page, une seule page refaite par image.
import * as THREE from "../vendor/three.module.min.js";
import { matiere, Q } from "./rendu.js";

const VU = Q.rang ? 190 : 140, GARDE = 40, PAGES = 4, PAR_PAGE = 32, SL = 512, SH = 64, PORTEE = 22;
// métier : [nom affiché, teinte (rang dans TEINTES)]
const TEINTES = ["#7a2230", "#1f4d3a", "#1d3a5f", "#5a3a22", "#2b2b2e", "#8a5a14", "#2f6f73", "#6b2f5c"];
const METIERS = {
  "agence de voyage": ["Agence de voyages", 6], "alimentation spécialisée": ["Épicerie fine", 5], "banque": ["Banque", 2], "beauté": ["Institut de beauté", 7],
  "bijouterie": ["Bijouterie", 4], "boucherie-charcuterie": ["Boucherie", 0], "boulangerie-pâtisserie": ["Boulangerie", 5], "bricolage": ["Bricolage", 5],
  "café-bar": ["Café Bar", 3], "caviste": ["Cave à vins", 0], "chaussures": ["Chaussures", 3], "coiffeur": ["Coiffure", 4], "fleuriste": ["Fleurs", 1],
  "garage-automobile": ["Garage", 2], "glacier": ["Glaces", 6], "hypermarché/supermarché": ["Supermarché", 0], "jardinerie-animalerie": ["Jardinerie", 1],
  "laverie-pressing": ["Laverie Pressing", 6], "librairie": ["Librairie", 1], "meubles-maison": ["Meubles", 3], "occasion-antiquités": ["Antiquités", 3],
  "opticien": ["Opticien", 2], "poissonnerie": ["Poissonnerie", 6], "primeur": ["Fruits et légumes", 1], "restaurant": ["Restaurant", 0],
  "restauration rapide": ["Vente à emporter", 5], "souvenirs-cadeaux": ["Cadeaux", 7], "sport-loisirs": ["Sports et loisirs", 2], "station-service": ["Station-service", 2],
  "tabac-presse": ["Tabac Presse", 0], "vêtements": ["Vêtements", 7], "électroménager-téléphone": ["Électroménager", 4], "épicerie": ["Épicerie", 1],
};
// familles de la carte : nom, couleur, métiers
const FAMILLES = [
  ["Restaurants, cafés", "#ff6b5e", ["restaurant", "café-bar", "restauration rapide", "glacier"]],
  ["Alimentation", "#7ddc6b", ["boulangerie-pâtisserie", "boucherie-charcuterie", "poissonnerie", "primeur", "alimentation spécialisée", "caviste", "épicerie", "hypermarché/supermarché"]],
  ["Boutiques", "#d58cff", ["vêtements", "chaussures", "bijouterie", "fleuriste", "librairie", "souvenirs-cadeaux", "occasion-antiquités", "sport-loisirs", "tabac-presse", "opticien"]],
  ["Maison, jardin", "#ffb648", ["bricolage", "meubles-maison", "jardinerie-animalerie", "électroménager-téléphone"]],
  ["Services", "#7cc4ff", ["banque", "coiffeur", "beauté", "laverie-pressing", "agence de voyage", "garage-automobile"]],
  ["Stations-service", "#ffffff", ["station-service"]],
];
const CLE_CARTE = "monde-carte-commerces-v1";
const GRANDS = new Set(["hypermarché/supermarché", "bricolage", "jardinerie-animalerie", "meubles-maison", "garage-automobile", "sport-loisirs", "vêtements", "électroménager-téléphone", "chaussures"]);

const toile = (l, h) => { const c = document.createElement("canvas"); c.width = l; c.height = h; return c; };
function texture(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
// texte centré, réduit pour tenir dans la largeur
function ecrire(g, t, x, y, l, h, gras = 600) {
  let k = h * 0.62;
  g.font = `${gras} ${k}px Georgia, "Times New Roman", serif`;
  const m = g.measureText(t).width; if (m > l * 0.9) { k = Math.max(h * 0.3, (k * l * 0.9) / m); g.font = `${gras} ${k}px Georgia, "Times New Roman", serif`; }
  g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(t, x + l / 2, y + h / 2 + k * 0.04, l * 0.94);
}
// texture commune 1024 x 1024 : huit devantures (256 x 192) puis un petit panneau par métier (256 x 64)
function commune(genres) {
  const c = toile(1024, 1024), g = c.getContext("2d");
  TEINTES.forEach((t, k) => {
    g.save(); g.translate((k % 4) * 256, Math.floor(k / 4) * 192); g.beginPath(); g.rect(0, 0, 256, 192); g.clip();
    g.fillStyle = t; g.fillRect(0, 0, 256, 192);
    for (const [x, l, bas] of [[10, 88, 150], [104, 48, 180], [158, 88, 150]]) {        // vitrine, porte vitrée, vitrine
      const r = g.createLinearGradient(x, 8, x + l, bas); r.addColorStop(0, "#5d7078"); r.addColorStop(0.45, "#2a363c"); r.addColorStop(1, "#46565d");
      g.fillStyle = r; g.fillRect(x, 10, l, bas - 10); g.strokeStyle = "rgba(255,255,255,0.25)"; g.strokeRect(x + 0.5, 10.5, l - 1, bas - 11);
    }
    g.fillStyle = "#c9b48a"; g.fillRect(143, 96, 4, 16);
    g.fillStyle = "rgba(0,0,0,0.22)"; g.fillRect(10, 156, 88, 26); g.fillRect(158, 156, 88, 26);
    g.fillStyle = "#b9b2a4"; g.fillRect(0, 186, 256, 6); g.restore();
  });
  genres.forEach((m, k) => {
    const x = (k % 4) * 256, y = 384 + Math.floor(k / 4) * 64, [nom, t] = METIERS[m] || [m, 4];
    g.fillStyle = "#f4efe2"; g.fillRect(x, y, 256, 64); g.fillStyle = TEINTES[t]; g.fillRect(x + 5, y + 5, 246, 54); g.fillStyle = "#f8f3e6"; ecrire(g, nom, x + 8, y + 5, 240, 54);
  });
  return texture(c);
}
class Faces {
  constructor() { this.p = []; this.uv = []; }
  // quatre coins [x, y, z] du jeu (bas gauche, bas droit, haut droit, haut gauche) ; uv = [u0, v0, u1, v1]
  quad(a, b, c, d, [u0, v0, u1, v1]) {
    for (const [q, u, v] of [[a, u0, v0], [b, u1, v0], [c, u1, v1], [a, u0, v0], [c, u1, v1], [d, u0, v1]]) { this.p.push(q[0], q[2], -q[1]); this.uv.push(u, v); }
  }
  vers(mesh) {
    mesh.geometry.dispose(); const g = new THREE.BufferGeometry(); mesh.visible = this.p.length > 0; mesh.geometry = g; if (!mesh.visible) return;
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals(); g.computeBoundingSphere();
  }
}
const contient = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
const versSegment = (x, y, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1e-9))); return Math.hypot(x - ax - t * dx, y - ay - t * dy); };

export class Enseignes {
  constructor(vie) {
    Object.assign(this, { vie, cases: new Map(), genres: [], poses: new Map(), acc: 0, t: 0, sans: 0, masquees: new Set(JSON.parse(localStorage.getItem(CLE_CARTE) || "[]")) });
    fetch("data/territoire/commerces.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d) this.preparer(d); }).catch((e) => console.warn("commerces", e));
  }
  preparer({ genres, c }) {
    this.genres = genres; const S = genres.indexOf("station-service"), stations = [];
    for (const [g, x, y, nom] of c) {
      if (g === S) { if (stations.some(([a, b]) => Math.abs(a - x) < 80 && Math.abs(b - y) < 80)) continue; stations.push([x, y]); }      // piste relevée deux fois : un seul panneau
      const k = `${Math.floor(x / 200)},${Math.floor(y / 200)}`; let l = this.cases.get(k); if (!l) this.cases.set(k, (l = []));
      l.push({ g, x, y, nom: nom || (METIERS[genres[g]] || [genres[g]])[0], essai: 0 });
    }
    this.familles = genres.map((g) => FAMILLES.findIndex((f) => f[2].includes(g)));
    this.mat = matiere({ map: commune(genres), rug: 0.6 });
    this.pages = Array.from({ length: PAGES }, () => {
      const c = toile(SL * 2, (SH * PAR_PAGE) / 2), t = texture(c), G = new THREE.Group();
      const textes = new THREE.Mesh(new THREE.BufferGeometry(), matiere({ map: t, rug: 0.6 })), fonds = new THREE.Mesh(new THREE.BufferGeometry(), this.mat);
      textes.visible = fonds.visible = false; textes.receiveShadow = fonds.receiveShadow = true; G.add(textes, fonds); this.vie.scene.add(G);
      return { c, g: c.getContext("2d"), t, G, textes, fonds, places: Array(PAR_PAGE).fill(null), sale: false };
    });
  }

  // mur du commerce : { b, i, xa, ya, ux, uy (le long), nx, ny (dehors), s (milieu), w, z, haut, grand }, false si rien ne convient
  mur(p) {
    const D = this.vie.dalles, bats = new Set(), genre = this.genres[p.g];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const q of D.batimentsPres(p.x + a * PORTEE, p.y + b * PORTEE)) if (q.zref !== undefined && !q.halle) bats.add(q);
    const rues = []; for (const r of D.ruesPres(p.x, p.y)) for (let i = 0; i < r.p.length - 1; i++) { const [ax, ay] = r.p[i], [bx, by] = r.p[i + 1]; if (versSegment(p.x, p.y, ax, ay, bx, by) < 70) rues.push([ax, ay, bx, by]); }
    const aRue = (x, y) => { let m = 40; for (const s of rues) m = Math.min(m, versSegment(x, y, ...s)); return m; };
    const choix = [];
    for (const b of bats) {
      if (p.x < b.minx - PORTEE || p.x > b.maxx + PORTEE || p.y < b.miny - PORTEE || p.y > b.maxy + PORTEE || b.e - b.zref < 2.3) continue;
      const dans = contient(b.r, p.x, p.y), grand = GRANDS.has(genre) && b.hangar && (b.maxx - b.minx) * (b.maxy - b.miny) > 500;
      for (let i = 0; i < b.r.length; i++) {
        const [xa, ya] = b.r[i], [xb, yb] = b.r[(i + 1) % b.r.length], L = Math.hypot(xb - xa, yb - ya); if (L < 2.2) continue;
        const ux = (xb - xa) / L, uy = (yb - ya) / L, nx = uy, ny = -ux, large = grand && L >= 10, w = Math.min(large ? 8 : 4, L - 0.2);
        const s = Math.max(w / 2 + 0.1, Math.min(L - w / 2 - 0.1, (p.x - xa) * ux + (p.y - ya) * uy)), x = xa + ux * s, y = ya + uy * s, d = Math.hypot(p.x - x, p.y - y);
        if (d > PORTEE + (dans ? 40 : 0)) continue;
        const dehors = aRue(x + nx * 3, y + ny * 3), ici = aRue(x, y);
        choix.push({ b, i, xa, ya, ux, uy, nx, ny, s, w, L, z: b.zref, haut: b.e - b.zref, grand: large, note: d + 1.2 * dehors + (dans ? 0 : 5) + (dehors > ici ? 8 : 0) });
      }
    }
    choix.sort((a, b) => a.note - b.note);
    for (const m of choix.slice(0, 6)) {
      const pris = [...this.poses.values()].filter((q) => q.m && q.m.b === m.b && q.m.i === m.i).map((q) => q.m), s0 = m.s;
      for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4]) {
        const s = s0 + k * (m.w + 0.15), x = m.xa + m.ux * s, y = m.ya + m.uy * s;
        if (s < m.w / 2 || s > m.L - m.w / 2 || pris.some((q) => Math.abs(q.s - s) < (q.w + m.w) / 2)) continue;
        // mur mitoyen : un autre bâtiment est juste devant
        if ([-0.3, 0, 0.3].some((t) => { const px = x + m.ux * m.w * t + m.nx * 0.9, py = y + m.uy * m.w * t + m.ny * 0.9; return D.batimentsPres(px, py).some((b) => contient(b.r, px, py)); })) continue;
        return { ...m, s, x, y };
      }
    }
    return choix.length ? null : false;           // null : bâtiment trouvé, mais plus de place sur ses murs
  }
  poser(p) {
    const station = this.genres[p.g] === "station-service", m = station ? false : this.mur(p);
    if (m) return { m, x: m.x, y: m.y };
    if (m === null) return null;
    const l = this.vie.soins.placer(p);
    return l && { mat: l, x: l.x, y: l.y, station };
  }

  // bandeau écrit dans sa case ; largeur utile en proportion du bandeau réel (hauteur = 1/8 de la largeur pleine)
  peindre(P, k, p, q) {
    const x = (k % 2) * SL, y = Math.floor(k / 2) * SH, l = Math.round(SL * q.part), g = P.g, H = P.c.height;
    g.fillStyle = TEINTES[(METIERS[this.genres[p.g]] || [0, 4])[1]]; g.fillRect(x, y, SL, SH);
    g.strokeStyle = "rgba(248,243,230,0.55)"; g.lineWidth = 2; g.strokeRect(x + 5, y + 5, l - 10, SH - 10); g.fillStyle = "#f8f3e6"; ecrire(g, p.nom, x + 6, y, l - 12, SH);
    q.uv = [(x + 1) / (2 * SL), 1 - (y + SH - 1) / H, (x + l - 1) / (2 * SL), 1 - (y + 1) / H];
  }
  refaire(P) {
    const T = new Faces(), F = new Faces(), [p0] = P.places.filter(Boolean); P.sale = false;
    if (p0) {
      const q0 = this.poses.get(p0), ox = Math.round(q0.x), oy = Math.round(q0.y); P.G.position.set(ox, 0, -oy);
      for (const p of P.places) if (p) this.batir(T, F, p, this.poses.get(p), ox, oy);
    }
    T.vers(P.textes); F.vers(P.fonds); P.t.needsUpdate = true;
  }
  batir(T, F, p, q, ox, oy) {
    const v = (k) => [((k % 4) * 256 + 1) / 1024, 1 - (384 + Math.floor(k / 4) * 64 + 63) / 1024, ((k % 4) * 256 + 255) / 1024, 1 - (384 + Math.floor(k / 4) * 64 + 1) / 1024], metier = v(p.g);
    const teinte = (METIERS[this.genres[p.g]] || [0, 4])[1], fx = (teinte % 4) * 256, fy = Math.floor(teinte / 4) * 192;
    const devant = [(fx + 1) / 1024, 1 - (fy + 191) / 1024, (fx + 255) / 1024, 1 - (fy + 1) / 1024], uni = [(fx + 2) / 1024, 1 - (fy + 6) / 1024, (fx + 6) / 1024, 1 - (fy + 2) / 1024];
    if (q.m) {
      const m = q.m, X = (s, e, z) => [m.xa + m.ux * s + m.nx * e - ox, m.ya + m.uy * s + m.ny * e - oy, m.z + z], a = m.s - m.w / 2, b = m.s + m.w / 2;
      const h = m.grand ? 1 : 0.5, haut = m.grand ? Math.max(3.4, Math.min(m.haut - 0.3, 5.5)) : Math.min(3.05, m.haut - 0.05), bas = haut - h, e = 0.16;
      if (!m.grand) F.quad(X(a, 0.05, 0), X(b, 0.05, 0), X(b, 0.05, bas), X(a, 0.05, bas), devant);
      T.quad(X(a, e, bas), X(b, e, bas), X(b, e, haut), X(a, e, haut), q.uv);
      F.quad(X(a, 0, haut), X(a, e, haut), X(b, e, haut), X(b, 0, haut), uni); F.quad(X(a, e, bas), X(a, 0, bas), X(b, 0, bas), X(b, e, bas), uni);
      F.quad(X(a, 0, bas), X(a, e, bas), X(a, e, haut), X(a, 0, haut), uni); F.quad(X(b, e, bas), X(b, 0, bas), X(b, 0, haut), X(b, e, haut), uni);
      if (!m.grand && m.haut > 3.7) {             // petite enseigne perpendiculaire, lisible des deux côtés
        const s = a + 0.15, z0 = 3.2, z1 = z0 + 0.32;
        F.quad(X(s, 0.15, z0), X(s, 1.35, z0), X(s, 1.35, z1), X(s, 0.15, z1), metier); F.quad(X(s + 0.05, 1.35, z0), X(s + 0.05, 0.15, z0), X(s + 0.05, 0.15, z1), X(s + 0.05, 1.35, z1), metier);
      }
      return;
    }
    // panneau sur mât, perpendiculaire à la rue
    const { x, y, z, cap } = q.mat, s = Math.sin(cap), c = Math.cos(cap), H = q.station ? 4.6 : 2.9, w = q.station ? 3.2 : 2.2, h = w / 8, X = (l, e, k) => [x + s * l + c * e - ox, y + c * l - s * e - oy, z + k];
    for (const [l, e, l2, e2] of [[-0.06, -0.06, 0.06, -0.06], [0.06, -0.06, 0.06, 0.06], [0.06, 0.06, -0.06, 0.06], [-0.06, 0.06, -0.06, -0.06]])
      for (const o of q.station ? [-w / 2 + 0.1, w / 2 - 0.1] : [0]) { F.quad(X(l2 + o, e2, 0), X(l + o, e, 0), X(l + o, e, H), X(l2 + o, e2, H), uni); F.quad(X(l + o, e, 0), X(l2 + o, e2, 0), X(l2 + o, e2, H), X(l + o, e, H), uni); }
    for (const [g, uv, z0, hh] of [[T, q.uv, H - h, h], [F, metier, H - h - w / 4 - 0.05, w / 4]]) for (const k of [1, -1]) g.quad(X((-k * w) / 2, -k * 0.08, z0), X((k * w) / 2, -k * 0.08, z0), X((k * w) / 2, -k * 0.08, z0 + hh), X((-k * w) / 2, -k * 0.08, z0 + hh), uv);
  }
  // ---------------------------------------------------------------- grande carte (carte.js)
  // points par famille dans la zone [x0, y0, x1, y1] ; rend les commerces dessinés, sous la forme [x écran, y écran, commerce]
  surCarte(g, ver, [x0, y0, x1, y1], taille, stationsSeules) {
    const vus = []; if (!this.familles) return vus;
    const par = FAMILLES.map(() => []);
    for (let i = Math.floor(x0 / 200); i <= Math.floor(x1 / 200); i++) for (let j = Math.floor(y0 / 200); j <= Math.floor(y1 / 200); j++) for (const p of this.cases.get(`${i},${j}`) || []) {
      const f = this.familles[p.g]; if (f < 0 || this.masquees.has(f) || (stationsSeules && f !== 5)) continue;
      const [x, y] = ver(p.x, p.y); par[f].push(x, y); vus.push([x, y, p]);
    }
    par.forEach((l, f) => {
      const t = f === 5 ? taille * 1.5 : taille;
      g.fillStyle = "rgba(10,14,12,.8)"; for (let k = 0; k < l.length; k += 2) g.fillRect(l[k] - t - 1, l[k + 1] - t - 1, 2 * t + 2, 2 * t + 2);
      g.fillStyle = FAMILLES[f][1]; for (let k = 0; k < l.length; k += 2) g.fillRect(l[k] - t, l[k + 1] - t, 2 * t, 2 * t);
      if (f === 5 && t > 5) { g.fillStyle = "#1d3a5f"; g.font = `700 ${1.7 * t}px system-ui`; g.textAlign = "center"; for (let k = 0; k < l.length; k += 2) g.fillText("S", l[k], l[k + 1] + 0.62 * t); g.textAlign = "left"; }
    });
    return vus;
  }
  metier(p) { return (METIERS[this.genres[p.g]] || [this.genres[p.g]])[0]; }
  couleur(p) { return FAMILLES[this.familles[p.g]][1]; }
  legende() { return FAMILLES.map(([nom, couleur], k) => ({ nom, couleur, masquee: this.masquees.has(k) })); }
  basculer(k) { this.masquees.has(k) ? this.masquees.delete(k) : this.masquees.add(k); localStorage.setItem(CLE_CARTE, JSON.stringify([...this.masquees])); }

  retirer(p) { const q = this.poses.get(p); if (!q) return; this.poses.delete(p); q.P.places[q.k] = null; q.P.sale = true; }

  maj(dt) {
    if (!this.pages) return;
    this.t += dt;
    const sale = this.pages.find((P) => P.sale); if (sale) this.refaire(sale);
    if ((this.acc += dt) < 0.3) return;
    this.acc = 0;
    const J = this.vie.joueur, D = this.vie.dalles, haut = J.z - (D.hauteur(J.x, J.y) || 0) > 90, voulus = [];
    for (const [p, q] of this.poses) if (haut || Math.hypot(p.x - J.x, p.y - J.y) > VU + GARDE || !D.pret(q.x, q.y) || (q.m && (q.m.b.el?.casse || !D.batimentsPres(q.m.xa, q.m.ya).includes(q.m.b)))) this.retirer(p);
    if (haut) return;
    const [i0, j0] = [J.x - VU, J.y - VU].map((v) => Math.floor(v / 200)), [i1, j1] = [J.x + VU, J.y + VU].map((v) => Math.floor(v / 200));
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const p of this.cases.get(`${i},${j}`) || []) {
      const d = Math.hypot(p.x - J.x, p.y - J.y); if (d < VU && !this.poses.has(p) && p.essai <= this.t) voulus.push([d, p]);
    }
    voulus.sort((a, b) => a[0] - b[0]);
    for (const [d, p] of voulus.slice(0, 10)) {
      let P = this.pages.find((P) => P.places.includes(null));
      if (!P) {                                  // tout est pris : le plus lointain cède sa place s'il est nettement plus loin
        let loin = null, dl = d + 25; for (const q of this.poses.keys()) { const e = Math.hypot(q.x - J.x, q.y - J.y); if (e > dl) { dl = e; loin = q; } }
        if (!loin) break;
        P = this.poses.get(loin).P; this.retirer(loin);
      }
      if (!D.pret(p.x, p.y)) continue;
      if (!D.d.get(D.cle(p.x, p.y)).groupe0) { p.essai = this.t + 20; continue; }      // relief et photo seulement : pas de mâts dans le vide
      const q = this.poser(p); if (!q) { p.essai = this.t + 30; this.sans++; continue; }
      const k = P.places.indexOf(null); q.P = P; q.k = k; q.part = q.m && !q.m.grand ? Math.min(1, q.m.w / 4) : q.m ? Math.min(1, q.m.w / 8) : 1;
      P.places[k] = p; this.poses.set(p, q); this.peindre(P, k, p, q); P.sale = true;
    }
  }
}
