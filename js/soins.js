// Se soigner et se protéger.
//   Pharmacies : les vraies officines (pharmacies.json, FINESS), signalées par une croix verte au bord de leur rue : on y passe à pied,
//   vie complète et trois trousses à emporter (G : +50). Gilets pare-balles : devant les gendarmeries et commissariats, ou laissés par
//   les agents et soldats mis à terre ; ils encaissent les trois quarts des tirs et des explosions, pas les chutes ni les chocs.
import * as THREE from "../vendor/three.module.min.js";
import { Forme, ROULABLE } from "./vehicules.js";

const VU = 220, TROUSSES = 3, REPOS = 120;        // m d'affichage ; s avant qu'un gilet soit de nouveau disponible
let geoMat, geoCroix, geoPied, geoGilet;
const VERT = new THREE.MeshBasicMaterial({ color: 0x20e060 }), VERT2 = new THREE.MeshBasicMaterial({ color: 0x0c7a34 }), PEINT = new THREE.MeshLambertMaterial({ vertexColors: true });
function modele(genre) {
  geoMat ||= new Forme().tube(0.05, 0.05, 2.5, 0x5a5f63, { y: 1.25 }, 8).boite(0.36, 0.06, 0.36, 0x5a5f63, { y: 0.03 }).geometrie();
  geoCroix ||= new Forme().boite(1.0, 0.34, 0.16, 0xffffff).boite(0.34, 1.0, 0.162, 0xffffff).geometrie();
  geoPied ||= new Forme().boite(0.7, 0.85, 0.45, 0x2b3a55, { y: 0.42 }).boite(0.72, 0.08, 0.47, 0xeef0f2, { y: 0.6 }).geometrie();
  geoGilet ||= new Forme().boite(0.46, 0.5, 0.2, 0x1c2a4a, { y: 0.27 }).boite(0.1, 0.14, 0.2, 0x1c2a4a, { x: -0.15, y: 0.58 }).boite(0.1, 0.14, 0.2, 0x1c2a4a, { x: 0.15, y: 0.58 }).boite(0.3, 0.1, 0.22, 0xe8eaec, { y: 0.38 }).boite(0.14, 0.12, 0.24, 0x101828, { x: -0.12, y: 0.14 }).boite(0.14, 0.12, 0.24, 0x101828, { x: 0.12, y: 0.14 }).geometrie();
  const G = new THREE.Group();
  if (genre === "pharmacie") { const c = new THREE.Mesh(geoCroix, VERT); c.position.y = 2.9; G.add(new THREE.Mesh(geoMat, PEINT), c); G.userData.croix = c; }
  else { const g = new THREE.Mesh(geoGilet, PEINT); g.position.y = genre === "gilet" ? 0.9 : 0.1; if (genre === "gilet") G.add(new THREE.Mesh(geoPied, PEINT)); G.add(g); G.userData.gilet = g; }
  G.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return G;
}

export class Soins {
  constructor(vie) {
    Object.assign(this, { vie, points: [], poses: new Map(), laisses: [], trousses: 1, acc: 0, t: 0 });
    fetch("data/territoire/pharmacies.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : [])).then((l) => { this.points.push(...l.map(([nom, x, y]) => ({ genre: "pharmacie", nom, x, y }))); }).catch(() => {});
    addEventListener("keydown", (e) => { if (e.code === "KeyG" && !e.repeat && vie.joueur.mode !== "avion" && !document.getElementById("carte").classList.contains("vu")) this.panser(); });
  }
  // appelé quand ordre.json est lu : un gilet devant chaque gendarmerie et commissariat
  services(o) { for (const g of ["gendarmeries", "polices"]) for (const [nom, x, y] of o[g]) this.points.push({ genre: "gilet", nom, x, y }); }
  proche(genre) {
    const J = this.vie.joueur; let m = null, dm = Infinity;
    for (const p of this.points) if (p.genre === genre) { const d = Math.hypot(p.x - J.x, p.y - J.y); if (d < dm) { dm = d; m = p; } }
    return m && [m, dm];
  }
  direction(genre) {
    const q = this.proche(genre), J = this.vie.joueur; if (!q) return "";
    const [p, d] = q, a = (Math.atan2(p.x - J.x, p.y - J.y) * 180) / Math.PI + 360;
    return `${p.nom}, ${d < 1000 ? `${Math.max(10, Math.round(d / 10) * 10)} m` : `${(d / 1000).toFixed(1).replace(".", ",")} km`} ${["au nord", "au nord-est", "à l'est", "au sud-est", "au sud", "au sud-ouest", "à l'ouest", "au nord-ouest"][Math.round(a / 45) % 8]}`;
  }
  panser() {
    const A = this.vie.armes, dire = this.vie.infos.toast;
    if (this.vie.joueur.enCombat) return dire("Pas de trousse pendant un combat : une élimination rend 25 points de vie");
    if (A.sante >= 99.5) return dire("Vous êtes en pleine forme");
    if (!this.trousses) return dire(`Plus de trousse de soins. La plus proche : ${this.direction("pharmacie")}`);
    this.trousses--; A.sante = Math.min(100, A.sante + 50); dire(`Trousse de soins utilisée (${this.trousses} restante${this.trousses > 1 ? "s" : ""})`);
  }

  // au bord de la rue la plus proche, du côté de l'adresse ; à défaut, le premier point libre
  placer(p) {
    const vie = this.vie, M = vie.monde, essais = []; let dm = 60;
    for (const r of vie.dalles.ruesPres(p.x, p.y)) {
      if (!ROULABLE.has(r.nat)) continue;
      for (let i = 0; i < r.p.length - 1; i++) {
        const [ax, ay] = r.p[i], dx = r.p[i + 1][0] - ax, dy = r.p[i + 1][1] - ay, L = Math.hypot(dx, dy); if (L < 0.1) continue;
        const t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.y - ay) * dy) / (L * L))), qx = ax + dx * t, qy = ay + dy * t, d = Math.hypot(p.x - qx, p.y - qy);
        if (d >= dm) continue;
        dm = d; const s = Math.sign((p.x - qx) * dy - (p.y - qy) * dx) || 1, nx = (dy / L) * s, ny = (-dx / L) * s;
        essais.length = 0; for (const e of [0.9, 0.5, 1.4, 2.2]) for (const g of [0, 3, -3, 7, -7]) essais.push([qx + nx * ((r.l || 4) / 2 + e) + (dx / L) * g, qy + ny * ((r.l || 4) / 2 + e) + (dy / L) * g, Math.atan2(-nx, -ny)]);
      }
    }
    for (let r = 0; r < 25; r += 1.5) for (let a = 0; a < 6.28; a += 0.7) essais.push([p.x + Math.sin(a) * r, p.y + Math.cos(a) * r, a]);
    for (const [x, y, cap] of essais) {
      const z = M.marche(x, y);
      if (Number.isNaN(z)) return null;
      if (vie.joueur.dedans(x, y, 0.4) || M.dansEau(x, y) || M.arbresPres(x, y).some(([ax, ay]) => Math.hypot(ax - x, ay - y) < 0.8)) continue;
      return { x, y, z, cap };
    }
    return null;
  }
  // la croix est perpendiculaire à la façade, pour être vue de la rue
  poser(genre, x, y, z, cap) { const o = modele(genre); o.position.set(x, z, -y); o.rotation.y = -cap + (genre === "pharmacie" ? Math.PI / 2 : 0); this.vie.scene.add(o); return { objet: o, x, y, z }; }
  // gilet laissé par un agent à terre
  laisser(g) { if (this.laisses.length < 8 && (g.militaire || Math.random() < 0.5)) this.laisses.push({ ...this.poser("laisse", g.x + 0.7, g.y, g.z, g.cap), t: 90 }); }
  equiper(d) {
    const A = this.vie.armes; if (A.gilet >= 99) return false;
    A.gilet = 100; this.vie.infos.toast(`Gilet pare-balles enfilé${d ? ` — ${d}` : ""}`); return true;
  }

  maj(dt) {
    const vie = this.vie, J = vie.joueur, A = vie.armes, pied = J.mode === "pied", pres = (q) => pied && Math.hypot(q.x - J.x, q.y - J.y) < 1.8 && Math.abs(q.z - J.z) < 2;
    this.t += dt;
    if ((this.acc += dt) > 0.5) {
      this.acc = 0;
      for (const p of this.points) {
        const d = Math.hypot(p.x - J.x, p.y - J.y), q = this.poses.get(p);
        if (q && d > VU + 60) { vie.scene.remove(q.objet); this.poses.delete(p); }
        else if (!q && d < VU && vie.dalles.pret(p.x, p.y)) { const l = this.placer(p); if (l) this.poses.set(p, this.poser(p.genre, l.x, l.y, l.z, l.cap)); }
      }
      if (A.sante < 35 && !this.alerte) { this.alerte = true; vie.infos.toast(this.trousses ? "Vous êtes gravement blessé : G pour une trousse de soins" : `Vous êtes gravement blessé. Allez à : ${this.direction("pharmacie")}`); }
      if (A.sante > 60) this.alerte = false;
    }
    for (const [p, q] of this.poses) {
      if (p.genre === "pharmacie") {
        q.objet.userData.croix.material = Math.floor(this.t * 1.6) % 3 ? VERT : VERT2;
        if (pres(q) && (A.sante < 99.5 || this.trousses < TROUSSES)) { A.sante = 100; this.trousses = TROUSSES; vie.infos.toast(`${p.nom} : vous êtes soigné, ${TROUSSES} trousses emportées (G)`); }
      } else {
        const libre = !(p.vide > this.t); q.objet.userData.gilet.visible = libre;
        if (libre && pres(q) && this.equiper(p.nom)) p.vide = this.t + REPOS;
      }
    }
    this.laisses = this.laisses.filter((l) => { l.objet.userData.gilet.rotation.y = this.t * 1.5; if ((l.t -= dt) > 0 && !(pres(l) && this.equiper())) return true; vie.scene.remove(l.objet); return false; });
  }
  // croix vertes et gilets sur la carte (g : contexte, ver : monde -> écran, borne : [x0, y0, x1, y1], e : taille)
  dessiner(g, ver, [x0, y0, x1, y1], e) {
    for (const p of this.points) {
      if (p.x < x0 || p.x > x1 || p.y < y0 || p.y > y1) continue;
      const [x, y] = ver(p.x, p.y);
      g.fillStyle = "#fff"; g.fillRect(x - e, y - e, 2 * e, 2 * e);
      if (p.genre === "pharmacie") { g.fillStyle = "#14a04a"; g.fillRect(x - e * 0.8, y - e * 0.28, e * 1.6, e * 0.56); g.fillRect(x - e * 0.28, y - e * 0.8, e * 0.56, e * 1.6); }
      else { g.fillStyle = "#1c3a7a"; g.fillRect(x - e * 0.7, y - e * 0.7, e * 1.4, e * 1.4); }
    }
  }
}
