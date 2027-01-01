// Habitants réalistes : portraits de Krea 2 mis en volume (outils/habitants), chargés à la demande depuis pnj/.
// Un InstancedMesh par personnage et par niveau de détail ; 11 os par instance, rangés dans une texture lue par le nuanceur.
// Tant qu'un personnage n'est pas chargé (ou si pnj/ manque), vie.js garde l'ancien corps.
import * as THREE from "../vendor/three.module.min.js";
import { matiere, Q } from "./rendu.js";

const NB = 11, MAX = 12, PRES = [9, 16, 26][Q.rang];        // PRES : distance du modèle détaillé
const EN_MEMOIRE = [8, 14, 24][Q.rang];
const [BASSIN, TORSE, TETE, BRAS_G, AVANT_G, BRAS_D, AVANT_D, CUISSE_G, TIBIA_G, CUISSE_D, TIBIA_D] = Array.from({ length: NB }, (_, i) => i);
const NOMS = ["bassin", "torse", "tete", "brasG", "avantG", "brasD", "avantD", "cuisseG", "tibiaG", "cuisseD", "tibiaD"];
const PARENT = [-1, BASSIN, TORSE, TORSE, BRAS_G, TORSE, BRAS_D, BASSIN, CUISSE_G, BASSIN, CUISSE_D];

// le nuanceur : os de l'instance -> position et normale ; même chose pour l'ombre portée
const OUTILS = `
attribute vec4 os; attribute vec4 poids; attribute float rang;
uniform highp sampler2D texOs;
mat4 osDe(float i) { int x = int(i + 0.5) * 3, y = int(rang + 0.5);
  vec4 a = texelFetch(texOs, ivec2(x, y), 0), b = texelFetch(texOs, ivec2(x + 1, y), 0), c = texelFetch(texOs, ivec2(x + 2, y), 0);
  return mat4(a.x, b.x, c.x, 0.0, a.y, b.y, c.y, 0.0, a.z, b.z, c.z, 0.0, a.w, b.w, c.w, 1.0); }
mat4 chair() { return osDe(os.x) * poids.x + osDe(os.y) * poids.y + osDe(os.z) * poids.z + osDe(os.w) * poids.w; }`;
function animer(m, tex, normale) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.texOs = { value: tex };
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\n" + OUTILS)
      .replace("#include <begin_vertex>", "vec3 transformed = (chair() * vec4(position, 1.0)).xyz;");
    if (normale) sh.vertexShader = sh.vertexShader.replace("#include <beginnormal_vertex>", "vec3 objectNormal = mat3(chair()) * normal;");
  };
  m.customProgramCacheKey = () => "habitant" + (normale ? 1 : 0);
  return m;
}

class Personnage {
  constructor(nom, tampon, groupe) {
    const dv = new DataView(tampon), n = dv.getUint32(4, true), T = this.fiche = JSON.parse(new TextDecoder().decode(new Uint8Array(tampon, 8, n))), base = 8 + n;
    this.nom = nom; this.vu = 0; this.pivots = NOMS.map((k) => new THREE.Vector3(...T.pivots[k]));
    this.haut = T.haut; this.mains = ["mainG", "mainD"].map((k) => new THREE.Vector3(...T.pivots[k]));
    // écart des bras dans la pose d'origine : l'angle à retirer pour les laisser pendre
    this.ecart = [BRAS_G, BRAS_D].map((b, i) => { const a = this.pivots[b], m = this.mains[i]; return Math.atan2(m.x - a.x, a.y - m.y); });
    this.jambes = [[CUISSE_G, "piedG"], [CUISSE_D, "piedD"]].map(([c, q]) => { const a = this.pivots[c], m = T.pivots[q]; return -0.85 * Math.atan2(m[0] - a.x, a.y - m[1]); });      // jambes écartées du portrait, ramenées sous le corps
    this.avance = [BRAS_G, BRAS_D].map((b, i) => { const a = this.pivots[b], m = this.mains[i]; return Math.atan2(m.z - a.z, Math.hypot(a.y - m.y, m.x - a.x)); });
    this.carte = new THREE.Texture(); this.carte.colorSpace = THREE.SRGBColorSpace; this.carte.flipY = false; this.carte.anisotropy = Q.rang ? 4 : 2; this.pret = false;
    createImageBitmap(new Blob([new Uint8Array(tampon, base + T.image[0], T.image[1])], { type: "image/webp" })).then((i) => { this.carte.image = i; this.carte.needsUpdate = true; this.pret = true; }).catch(() => {});
    this.niveaux = T.parties.map((p, niv) => {
      let o = base + p.debut; const nv = p.sommets, g = new THREE.InstancedBufferGeometry(), prendre = (C, k) => { const a = new C(tampon, o, nv * k); o += a.byteLength; return a; };
      const pos = prendre(Int16Array, 3); o += (4 - (nv * 6) % 4) % 4;
      const nor = prendre(Int8Array, 4), uv = prendre(Uint16Array, 2), os = prendre(Uint8Array, 4), po = prendre(Uint8Array, 4), ix = new Uint16Array(tampon, o, p.indices);
      const f = new Float32Array(nv * 3); for (let i = 0; i < f.length; i++) f[i] = pos[i] / 8192;
      g.setAttribute("position", new THREE.BufferAttribute(f, 3)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 4, true)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2, true));
      g.setAttribute("os", new THREE.BufferAttribute(os, 4)); g.setAttribute("poids", new THREE.BufferAttribute(po, 4, true)); g.setIndex(new THREE.BufferAttribute(ix, 1));
      g.setAttribute("rang", new THREE.InstancedBufferAttribute(Float32Array.from({ length: MAX }, (_, i) => i), 1));
      const don = new Float32Array(MAX * NB * 12), tex = new THREE.DataTexture(don, NB * 3, MAX, THREE.RGBAFormat, THREE.FloatType);
      const mat = animer(matiere({ map: this.carte, rug: 0.82 }), tex, true), m = new THREE.InstancedMesh(g, mat, MAX);
      m.customDepthMaterial = animer(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), tex, false);
      m.frustumCulled = false; m.castShadow = true; m.count = 0; m.visible = false; groupe.add(m);
      return { m, don, tex };
    });
  }
  jeter() { this.carte.dispose(); if (this.carte.image) this.carte.image.close?.(); for (const { m, tex } of this.niveaux) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); m.customDepthMaterial.dispose(); tex.dispose(); m.dispose(); } }
}

const _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, "YXZ"), _v = new THREE.Vector3(), _un = new THREE.Vector3(1, 1, 1), L = Array.from({ length: NB }, () => new THREE.Matrix4()), _x = new THREE.Matrix4();

// gens du pays : métier annoncé et phrases à eux, accordés à leur tenue
const GENS = {
  berger: ["berger", "Là-haut, j'ai deux cents brebis et un chien. C'est le chien qui commande.", "Le réseau, en estive, c'est une cloche par bête.", "Si le brouillard descend, asseyez-vous. Si l'orage arrive, courez."],
  pelotari: ["pelotari", "La pelote, ça se joue à main nue. Ou à la pala, si on tient à ses doigts.", "Le fronton, c'est la place du village. Le reste est autour.", "Cinquante points, et après on mange."],
  ostreicultrice: ["ostréicultrice", "Trois ans pour faire une huître, trois secondes pour la gober.", "On travaille à l'heure de la marée. Elle ne fait pas les trente-cinq heures.", "Du citron ? Si vous voulez cacher le goût, oui."],
  pecheur: ["pêcheur", "La mer était belle ce matin. Elle a changé d'avis à dix heures.", "Le poisson, je ne vous dirai pas où. Mais il y en a.", "Ce qui brille à la criée, c'est la fraîcheur, pas le prix."],
  vigneron: ["vigneron", "Un bon vin, c'est du soleil, du schiste ou du calcaire, et beaucoup de patience.", "La grêle, c'est dix minutes. L'année, c'est douze mois.", "Goûtez d'abord, vous parlerez du prix après."],
  vendangeuse: ["vendangeuse", "Le premier jour, on a mal au dos. Le deuxième, on ne sait plus où c'est.", "On se lève à six heures, mais on chante à neuf.", "Attention aux sécateurs, ils ne font pas la différence."],
  surfeur: ["moniteur de surf", "La houle rentre ce soir, l'eau est à quinze. C'est parfait.", "Le vent de terre, c'est la vie. Le vent de mer, c'est le café.", "On ne se bat pas contre la vague. On négocie."],
  rugbyman: ["rugbyman", "Dimanche, on reçoit. Enfin… on les reçoit bien, surtout.", "Je joue pilier. Le ballon, on m'en a parlé.", "La troisième mi-temps, c'est là qu'on soigne les deux premières."],
  eleveur: ["éleveur", "Chacune a son nom et son caractère. Comme à la mairie.", "Une vache qui a de l'herbe et de l'eau ne demande pas l'heure.", "Le fromage, il faut lui parler. Et le retourner."],
  eleveuse: ["éleveuse", "La traite, c'est matin et soir, Noël compris.", "Elles me reconnaissent au bruit du quad.", "Fermez la barrière derrière vous, et on restera amis."],
  randonneuse: ["randonneuse", "Encore six cents mètres de dénivelé. On m'avait dit « une promenade ».", "Le refuge est complet, mais le sol a l'air confortable.", "Les marques rouges et blanches, c'est le chemin. Les croix, c'est l'erreur."],
  truffier: ["trufficulteur", "Où je les trouve ? Dans la terre.", "Mon chien a un meilleur nez que le vôtre, sans vous vexer.", "Une belle truffe, ça se sent avant de se voir, et ça se paie avant de se sentir."],
  forestier: ["bûcheron", "Cet arbre-là, mon grand-père l'a planté. Le suivant, c'est moi.", "Quand je crie, on ne regarde pas en l'air : on recule.", "Le grumier passe à seize heures, rangez-vous bien à droite."],
  paludiere: ["saunière", "La fleur de sel se cueille le soir, quand le vent d'est a soufflé.", "Ici, on prie pour qu'il ne pleuve pas. Les voisins maraîchers, l'inverse.", "Le marais, c'est un jardin où il ne pousse que du sel."],
};
const PLAGE = { baigneur: "baigneur", bronzeur: "baigneur", promeneur: "baigneur", volley: "baigneur", petanque: "baigneur", sauveteur: "sauveteur", surfeur: "neoprene", kite: "neoprene", cerfvolant: "plage", chichis: "marchand", pecheur: "civil" };
export class Habitants {
  constructor(groupe) { this.groupe = groupe; this.liste = null; this.table = new Map(); this.enCours = 0; this.file = []; fetch("pnj/liste.json").then((r) => (r.ok ? r.json() : null)).then((l) => { this.liste = l; }).catch(() => {}); }
  // quel personnage pour cet habitant ? d'après son rôle, son sexe, puis au hasard mais toujours le même
  choisir(g) {
    if (g.modele !== undefined && g.modelePour === g.tenue.haut) return g.modele;
    g.modelePour = g.tenue.haut;
    const m = (g.metier || "").toLowerCase(), T = g.tenue;
    let role = /pompi/.test(m) ? "pompier" : /gendarme/.test(m) ? "gendarme" : /polic|crs|agent/.test(m) ? "police" : /soldat/.test(m) ? "soldat" : g.outil === "fusil" ? "chasseur" : g.outil === "fourche" ? "agriculteur" : g.role === "marchand" ? "marchand" : "civil";
    if (g.loisir) { role = PLAGE[g.jeu]; if (!role) return (g.modele = null); }       // gens de plage (littoral.js) ; enfants : ancien corps
    else if (T.maillot !== undefined) return (g.modele = null);
    // gens du pays : ailleurs on ne les voit jamais, chez eux ils font la moitié des rencontres
    const du = (p) => !p.deps || p.deps.includes(this.pays), tous = this.liste.filter((p) => p.roles.includes(role) && du(p)), vus = new Set((this.gens || []).filter((o) => o !== g).map((o) => o.modele)), ici = tous.filter((p) => p.deps && p.sexe === (g.f ? "f" : "h") && !vus.has(p.nom)), l = ici.length && Math.random() < (role === "agriculteur" ? 0.85 : 0.5) ? ici : tous, s = l.filter((p) => p.sexe === (g.f ? "f" : "h")), c_ = s.length ? s : l, seuls = c_.filter((p) => !p.prenom || !(this.gens || []).some((o) => o !== g && o.modele === p.nom)), c = seuls.length ? seuls : c_;      // un personnage nommé n'est jamais là deux fois
    if (!c.length) return (g.modele = null);
    // de préférence un personnage qu'on ne voit pas déjà
    const pris = new Map(); for (const o of this.gens || []) if (o !== g && o.modele) pris.set(o.modele, (pris.get(o.modele) || 0) + 1);
    const min = Math.min(...c.map((p) => pris.get(p.nom) || 0)), k = c.filter((p) => (pris.get(p.nom) || 0) === min);
    const nommer = (q) => { const G = q.dit ? [q.metier, ...q.dit] : GENS[q.nom]; if (G && !g.service && !g.loisir) { if (q.prenom) g.nom = q.prenom; g.metier = G[0]; g.cliches = [...G.slice(1)].sort(() => Math.random() - 0.5); } return (g.modele = q.nom); };
    const pret = k.filter((p) => this.table.get(p.nom)), q = pret.length && Math.random() < 0.5 ? pret : k; return nommer(q[Math.floor(Math.random() * q.length)]);
  }
  charger(nom) {
    if (this.enCours >= 2) return;
    this.enCours++; this.table.set(nom, null);
    fetch(`pnj/${nom}.bin`).then((r) => { if (!r.ok) throw r.status; return r.arrayBuffer(); }).then((t) => { this.table.set(nom, new Personnage(nom, t, this.groupe)); }).catch(() => { this.table.set(nom, false); }).finally(() => { this.enCours--; });
  }
  prevoir(role) { for (const p of this.liste || []) if (p.roles.includes(role) && !this.table.has(p.nom) && !this.file.includes(p.nom)) this.file.push(p.nom); }      // uniformes chargés avant l'arrivée
  debut(gens) { while (this.file.length && this.enCours < 2) { const n = this.file.shift(); if (!this.table.has(n)) this.charger(n); }
    this.dessin(gens); }
  dessin(gens) { this.gens = gens; this.t = performance.now(); for (const p of this.table.values()) if (p) for (const n of p.niveaux) n.m.count = 0; }
  // rend vrai si l'habitant est dessiné ici ; mat : sa place ; d : distance au joueur ; tenir(mat) : pose l'outil ou l'arme dans la main droite
  poser(g, mat, d, tenir) {
    if (!this.liste) return false;
    const nom = this.choisir(g); if (!nom) return false;
    const p = this.table.get(nom); if (p === undefined) { this.charger(nom); return false; }
    if (!p || !p.pret) return false;
    p.vu = this.t; const N = p.niveaux[d < PRES ? 0 : 1]; if (N.m.count >= MAX) return false;
    this.pose(g, p); const i = N.m.count++; N.m.setMatrixAt(i, mat);
    for (let b = 0; b < NB; b++) { const e = L[b].elements, o = (i * NB + b) * 12, D = N.don; for (let r = 0; r < 3; r++) { D[o + r * 4] = e[r]; D[o + r * 4 + 1] = e[4 + r]; D[o + r * 4 + 2] = e[8 + r]; D[o + r * 4 + 3] = e[12 + r]; } }
    if (tenir) { _v.copy(p.mains[1]).applyMatrix4(L[AVANT_D]); tenir(_v); }
    return true;
  }
  tourner(p, b, x, y = 0, z = 0) {      // rotation de l'os autour de son pivot, puis celle du parent
    const c = p.pivots[b]; _q.setFromEuler(_e.set(x, y, z)); _v.copy(c).negate().applyQuaternion(_q).add(c); L[b].compose(_v, _q, _un);
    if (PARENT[b] >= 0) L[b].premultiply(L[PARENT[b]]);
  }
  pose(g, p) {
    const amp = Math.min(1, g.u / 1.5), course = Math.max(0, Math.min(1, (g.u - 2.2) / 2.5)), s = Math.sin(g.phase), c = Math.cos(g.phase), t = g.t || 0, calme = 1 - amp, souffle = Math.sin(t * 1.6) * 0.012;
    const fige = g.couche || g.assis || g.genoux, coup = g.combat ? g.combat.geste : 0, tenu = g.outil && g.joue;
    this.tourner(p, BASSIN, 0, fige ? 0 : -s * 0.07 * amp, fige ? 0 : c * 0.025 * amp + Math.sin(t * 0.45) * 0.012 * calme);
    this.tourner(p, TORSE, -0.03 * amp - course * 0.16 + souffle, fige ? 0 : s * 0.13 * amp, 0);
    this.tourner(p, TETE, course * 0.1, fige ? 0 : -s * 0.06 * amp + Math.sin(t * 0.37 + g.taille * 40) * 0.22 * calme, 0);
    for (const [k, cote] of [[0, -1], [1, 1]]) {
      const cu = k ? CUISSE_D : CUISSE_G, ti = k ? TIBIA_D : TIBIA_G, br = k ? BRAS_D : BRAS_G, av = k ? AVANT_D : AVANT_G, S = s * cote, C = c * cote;
      // jambe : elle balance, le genou plie quand elle revient vers l'avant
      if (g.assis && g.serviette) { this.tourner(p, cu, k ? 1.5 : 1.75, 0, cote * 0.08); this.tourner(p, ti, k ? -0.12 : -0.95); }      // assis par terre, une jambe repliée
      else if (g.assis) { this.tourner(p, cu, 1.45, 0, cote * 0.06); this.tourner(p, ti, -1.4); }
      else if (g.genoux) { this.tourner(p, cu, 0.15, 0, p.jambes[k]); this.tourner(p, ti, -1.65); }
      else { this.tourner(p, cu, S * (0.42 + course * 0.3) * amp + 0.05 * amp + course * 0.12, 0, p.jambes[k]); this.tourner(p, ti, -(0.08 + Math.max(0, C) * (0.85 + course * 0.6)) * amp); }
      // bras : angle vers l'avant (rx), resserré le long du corps (rz), coude plié
      const pend = -p.ecart[k] + cote * 0.1, dev = -p.avance[k]; let rx = -S * (0.4 + course * 0.35) * amp + 0.04, rz = pend, pli = 0.14 + amp * 0.1 + course * 1.05, ry = 0, tors = 0.55;
      if (g.brasL) { rx = g.brasL[k]; pli = 0.12; }
      else if (tenu) { rx = k ? 0.62 : 1.02; pli = k ? 1.3 : 0.45; tors = 0.3; ry = k ? 0 : -0.45; rz = pend + (k ? 0.1 : 0.15); }
      else if (g.poings) { const f = g.combat && g.combat.cote === cote ? coup : 0; rx = 0.5 + f * 0.9; pli = 1.7 - f * 1.6; tors = 1.3; ry = cote * 0.25; }
      else if (g.vise) { rx = k ? 1.36 : 1.16; pli = k ? 0.05 : 0.35; ry = k ? 0.12 : -0.5; }
      else if (k && g.geste > 0) { rx = 0.5; pli = 1.2 + Math.sin(t * 7) * 0.35; ry = -0.2; tors = 0.4; }
      else if (g.bras !== undefined) { rx = g.bras; pli = 0.15; }
      else if (g.outil === "fusil") { rx = 0.35; pli = 1.15; ry = cote * 0.35; }
      this.bras(p, br, rx + dev, ry, rz); this.tourner(p, av, 0); this.plier(p, av, br, pli, k, tors);
    }
  }
  bras(p, b, rx, ry, rz) {     // d'abord ramené le long du corps, puis levé vers l'avant
    const c = p.pivots[b]; _x.makeRotationFromEuler(_e.set(rx, ry, 0)); L[b].makeRotationZ(rz).premultiply(_x);
    _v.copy(c).negate().applyMatrix4(L[b]).add(c); L[b].setPosition(_v); L[b].premultiply(L[TORSE]);
  }
  plier(p, a, b, angle, k, tors) {   // coude : autour de l'axe horizontal du bras, dans la pose d'origine en A
    const c = p.pivots[a], m = p.ecart[k]; _x.makeRotationAxis(_v.set(Math.cos(m), Math.sin(m), 0), angle);
    L[a].makeRotationAxis(_v.set(Math.sin(m), -Math.cos(m), 0), k ? -tors : tors); _x.multiply(L[a]);      // paume vers la cuisse
    _v.copy(c).negate().applyMatrix4(_x).add(c); L[a].copy(_x).setPosition(_v).premultiply(L[b]);
  }
  fin() {
    let n = 0;
    for (const [nom, p] of this.table) { if (!p) continue; n++; for (const N of p.niveaux) { N.m.visible = N.m.count > 0; if (N.m.count) { N.m.instanceMatrix.needsUpdate = true; N.tex.needsUpdate = true; } } }
    if (n > EN_MEMOIRE) { let v = null; for (const [nom, p] of this.table) if (p && this.t - p.vu > 20000 && (!v || p.vu < v.vu)) v = p; if (v) { v.jeter(); this.table.delete(v.nom); } }
  }
}
