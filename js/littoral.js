// Le peuple du bord de mer, autour du joueur : surfeurs, baigneurs, bronzeurs, cerfs-volants, kitesurfeurs, enfants et châteaux de sable,
// promeneurs, pêcheurs, sauveteurs, marchand de chichis ; et sur l'eau jet-skis, zodiacs, voiliers, planches à voile, chalutiers, pinasses.
// Chaque personne est un habitant ordinaire (vie.js) avec un « loisir » : fonction appelée à chaque pas, qui la place et l'anime.
import * as THREE from "../vendor/three.module.min.js";
import { Q, matiere } from "./rendu.js";
import { Forme } from "./vehicules.js";

const VUE = 270, hasard = (l) => l[Math.floor(Math.random() * l.length)], entre = (a, b) => a + Math.random() * (b - a), signe = () => (Math.random() < 0.5 ? -1 : 1);
const ecart = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// combien de chaque, au plus, sur une plage de station (le reste de la côte en a moins de la moitié)
const EFFECTIFS = { surfeur: 4, baigneur: 5, bronzeur: 7, enfant: 2, promeneur: 3, cerfvolant: 2, kite: 2, sauveteur: 1, chichis: 1, pecheur: 1 };
const PART = [0.6, 0.85, 1][Q.rang];
const METIER = { surfeur: ["surfeur", "surfeuse"], baigneur: ["baigneur", "baigneuse"], bronzeur: ["vacancier", "vacancière"], enfant: ["architecte de châteaux de sable", "architecte de châteaux de sable"], promeneur: ["promeneur", "promeneuse"], cerfvolant: ["cerf-voliste", "cerf-voliste"], kite: ["kitesurfeur", "kitesurfeuse"], sauveteur: ["maître-nageur sauveteur", "maître-nageuse sauveteuse"], chichis: ["marchand de chichis", "marchande de chichis"], pecheur: ["pêcheur au surfcasting", "pêcheuse au surfcasting"] };
const PAROLES = {
  surfeur: ["Fallait venir ce matin, c'était parfait. C'est toujours parfait avant que t'arrives.", "Deux heures à attendre la vague. Huit secondes debout. Meilleur métier du monde.", "Le spot ? Quel spot ? Y a pas de spot ici. Va voir plus au nord.", "L'eau est bonne ! Enfin, avec cinq millimètres de néoprène."],
  baigneur: ["Elle est bonne une fois qu'on est dedans ! Et le plus dur, c'est d'y être.", "Je ne sens plus mes orteils, mais mentalement je suis aux Antilles.", "Attention aux baïnes : si ça vous emporte, on se laisse porter et on fait signe.", "J'ai de l'eau dans l'oreille depuis 1998."],
  bronzeur: ["J'ai mis l'indice cinquante. À midi, je serai quand même homard.", "Vous pourriez vous décaler ? Vous êtes sur mon soleil.", "Le secret, c'est de se retourner toutes les vingt minutes. Comme un magret.", "Il y a du sable dans mon sandwich. C'est ça, la gastronomie de plage."],
  enfant: ["C'est un château fort ! Là c'est les douves, là c'est l'ennemi, et l'ennemi c'est la mer.", "Papa a dit qu'on rentre dans cinq minutes. Il l'a dit il y a deux heures.", "Faut pas marcher sur le donjon !"],
  promeneur: ["On marche jusqu'au blockhaus et on revient. On dit ça depuis ce matin.", "J'ai ramassé quarante coquillages. Quarante de trop, d'après ma femme.", "L'air iodé, ça creuse. On a déjà mangé deux fois."],
  cerfvolant: ["Le vent d'ouest, c'est gratuit et ça tient la ficelle. Que demande le peuple ?", "Il est tombé trois fois sur la même dame. On commence à se connaître.", "Le secret, c'est de ne pas courir. Enfin, moi, je ne cours plus."],
  kite: ["Vingt nœuds établis ! Je ne sais pas m'arrêter, mais je sais partir !"],
  sauveteur: ["On se baigne entre les drapeaux ! Les drapeaux, là. Non, là.", "Baïne à gauche, rouleaux de bord à droite. Et au milieu, des gens avec une bouée licorne.", "Le sifflet, c'est quatre-vingt-dix pour cent du métier."],
  chichis: ["Chichis ! Beignets ! Chouchous ! Ils sont chauds, le sable est offert !"],
  pecheur: ["Le bar, il mord à l'étale. Le reste du temps, c'est moi qui mords.", "Chut… Vous lui faites peur. Oui, à quatre-vingts mètres.", "J'ai une touche ! Ah non, c'est une algue. Encore une."],
};
const NEOPRENE = 0x17191d, MAILLOTS = [0xc8322b, 0x1f5fa8, 0x1d8a6a, 0xe0a52a, 0x20242c, 0xc2417c, 0x5a3f8a, 0xe8e4da], VIVES = [0xe23a2e, 0xf0b429, 0x2a8fd0, 0x35a860, 0xe8e6e0, 0xd85a9a];

// ------------------------------------------------------------------ accessoires : une géométrie colorée par modèle et par couleur
const geos = new Map();
let MATIERE = null;
function objet(nom, ...c) {
  const cle = nom + c.join();
  if (!geos.has(cle)) { const g = DESSINS[nom](new Forme(), ...c).geometrie(); g.userData.partage = true; geos.set(cle, g); }
  const m = new THREE.Mesh(geos.get(cle), MATIERE || (MATIERE = matiere({ vertexColors: true, side: THREE.DoubleSide, rug: 0.7 })));
  m.castShadow = true; return m;
}
const ogive = (f, L, l, e, c, o) => { const s = new THREE.Shape(); s.moveTo(0, L / 2); s.bezierCurveTo(l * 0.62, L * 0.28, l * 0.56, -L * 0.3, l * 0.22, -L / 2); s.lineTo(-l * 0.22, -L / 2); s.bezierCurveTo(-l * 0.56, -L * 0.3, -l * 0.62, L * 0.28, 0, L / 2); const g = new THREE.ExtrudeGeometry(s, { depth: e, bevelEnabled: false, curveSegments: 6 }); g.rotateX(-Math.PI / 2); return f.ajouter(g, c, o); };
const voileArc = (f, L, h, r, c1, c2) => {      // aile de kite : arc de tuiles, bords d'attaque vers -z
  for (let k = 0; k < 9; k++) { const a = ((k - 4) / 4) * 1.15, w = h * (1 - Math.abs(k - 4) * 0.12); f.boite((L / 9) * 1.12, 0.05, w, k % 2 ? c2 : c1, { x: Math.sin(a) * r, y: (Math.cos(a) - 1) * r, rz: -a }); }
  return f;
};
const DESSINS = {
  planche: (f, c, d) => ogive(f, 1.95, 0.52, 0.06, c).boite(0.05, 0.012, 1.7, d, { y: 0.067 }).boite(0.02, 0.16, 0.14, d, { y: -0.08, z: 0.78 }),
  twintip: (f, c) => ogive(f, 1.4, 0.42, 0.03, c),
  serviette: (f, c, d) => { f.boite(0.9, 0.02, 1.85, c, { y: 0.02 }); for (let k = -3; k < 4; k++) f.boite(0.905, 0.021, 0.1, d, { y: 0.021, z: k * 0.26 }); return f; },
  parasol: (f, c, d) => { f.tube(0.02, 0.02, 2.1, 0xe8e6e0, { y: 1.05 }, 6); for (let k = 0; k < 8; k++) { const g = new THREE.ConeGeometry(1.15, 0.42, 1, 1, true, (k * Math.PI) / 4, Math.PI / 4); f.ajouter(g, k % 2 ? c : d, { y: 2.05 }); } return f; },
  chateau: (f) => { const S = 0xc9ab74; f.boite(0.9, 0.16, 0.9, S, { y: 0.08 }); for (const x of [-0.36, 0.36]) for (const z of [-0.36, 0.36]) f.tube(0.1, 0.13, 0.36, S, { x, y: 0.26, z }).ajouter(new THREE.ConeGeometry(0.12, 0.14, 8), S, { x, y: 0.5, z }); return f.tube(0.13, 0.17, 0.5, S, { y: 0.35 }).boite(0.12, 0.08, 0.01, 0xe23a2e, { x: 0.07, y: 0.74 }).tube(0.006, 0.006, 0.2, 0x8a6236, { y: 0.68 }, 5).tube(0.11, 0.08, 0.2, 0x2a8fd0, { x: 0.75, y: 0.1, z: 0.2 }); },
  losange: (f, c, d) => { const s = new THREE.Shape([new THREE.Vector2(0, 0.95), new THREE.Vector2(0.62, 0.25), new THREE.Vector2(0, -0.85), new THREE.Vector2(-0.62, 0.25)]); f.ajouter(new THREE.ShapeGeometry(s), c); f.boite(1.2, 0.03, 0.03, 0x6f5232, { y: 0.25 }).boite(0.03, 1.8, 0.03, 0x6f5232, { y: 0.05 }); for (let k = 0; k < 6; k++) f.boite(0.24, 0.09, 0.02, k % 2 ? c : d, { x: Math.sin(k * 0.9) * 0.14, y: -1.15 - k * 0.36, rz: Math.sin(k) * 0.4 }); return f; },
  aile: (f, c, d) => voileArc(f, 7.5, 1.7, 3.3, c, d),
  chaise: (f) => { const B = 0xd9d4c4; for (const x of [-0.55, 0.55]) for (const z of [-0.5, 0.5]) f.boite(0.09, 2.0, 0.09, B, { x, y: 1.0, z }); for (let k = 0; k < 5; k++) f.boite(1.05, 0.06, 0.06, B, { y: 0.3 + k * 0.36, z: -0.52 }); return f.boite(1.25, 0.08, 1.15, B, { y: 2.0 }).boite(1.2, 0.8, 0.06, 0xc8322b, { y: 2.5, z: 0.5 }).boite(1.3, 0.05, 1.3, 0xf0b429, { y: 3.9 }).boite(0.05, 1.9, 0.05, B, { x: 0.58, y: 2.95, z: 0.5 }).boite(0.05, 1.9, 0.05, B, { x: -0.58, y: 2.95, z: 0.5 }).ajouter(new THREE.TorusGeometry(0.3, 0.07, 6, 16), 0xe23a2e, { x: 0.68, y: 1.4, ry: Math.PI / 2, lisse: true }); },
  drapeau: (f) => f.tube(0.03, 0.03, 3.2, 0xe8e6e0, { y: 1.6 }, 6).boite(1.0, 0.36, 0.015, 0xd42a22, { x: 0.52, y: 2.95 }).boite(1.0, 0.36, 0.015, 0xf2c21c, { x: 0.52, y: 2.59 }),
  chariot: (f) => f.boite(0.9, 0.6, 0.6, 0xf2ead2, { y: 0.75 }).boite(0.92, 0.14, 0.62, 0xd42a22, { y: 0.9 }).boite(0.95, 0.05, 0.65, 0x9a7446, { y: 1.07 }).tube(0.02, 0.02, 1.2, 0xe8e6e0, { y: 1.65 }, 6).ajouter(new THREE.ConeGeometry(0.85, 0.32, 8), 0xf0b429, { y: 2.3 }).roues([[-0.48, 0.05], [0.48, 0.05]], 0.3, 0.08).tube(0.07, 0.07, 0.3, 0xc98a3c, { x: -0.2, y: 1.2 }).tube(0.07, 0.07, 0.3, 0xc98a3c, { x: 0.15, y: 1.2 }),
  canne: (f) => f.tube(0.008, 0.02, 4.2, 0x23262b, { x: 0.22, y: 2.7, z: -1.35, rx: -0.85 }, 6).tube(0.05, 0.05, 0.08, 0xb8bcc0, { x: 0.22, y: 1.35, z: -0.12, rz: 1.57 }).tube(0.16, 0.13, 0.3, 0x2f6b46, { x: 0.8, y: 0.15, z: 0.3 }),
};
const FIL = new THREE.LineBasicMaterial({ color: 0xf4f4f4, transparent: true, opacity: 0.65 }), geoFil = new THREE.BufferGeometry();
geoFil.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 1], 3));
const _a = new THREE.Vector3(), _d = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1);

export class Littoral {
  constructor(vie) { Object.assign(this, { vie, l: [], acc: 0, mer: vie.dalles.mer, fixes: [] }); }
  get actif() { return this.mer.presente; }

  // direction du large au point (unité), ou null loin du rivage
  large(x, y, r = 45) {
    let sx = 0, sy = 0, n = 0;
    for (let a = 0; a < 6.28; a += 0.5236) if (this.vie.dalles.dansMer(x + Math.cos(a) * r, y + Math.sin(a) * r)) { sx += Math.cos(a); sy += Math.sin(a); n++; }
    const L = Math.hypot(sx, sy);
    return n && L > 0.8 ? [sx / L, sy / L] : null;
  }
  prof(x, y) { const h = this.vie.dalles.hauteur(x, y); return Number.isNaN(h) || !this.mer.estMer(x, y) ? NaN : this.mer.niveau - h; }

  // un endroit au hasard qui convient : à terre (sable sec et dégagé, à moins de 60 m de l'eau) ou en mer, entre deux profondeurs
  trouver(terre, p0 = 0, p1 = 0) {
    const { vie } = this, J = vie.joueur;
    for (let k = 0; k < 14; k++) {
      const a = Math.random() * 6.283, r = vie.premier ? entre(12, 200) : entre(45, 220), x = J.x + Math.cos(a) * r, y = J.y + Math.sin(a) * r;
      if (terre) {
        const h = vie.dalles.hauteur(x, y);
        if (!(h > this.mer.niveau + p0 && h < this.mer.niveau + p1) || !vie.dalles.sable(x, y) || J.dedans(x, y, 1.5)) continue;
        if (vie.monde.arbresPres(x, y).some(([ax, ay]) => Math.hypot(ax - x, ay - y) < 2.5)) continue;
        const n = this.large(x, y); if (n) return { x, y, n };
      } else { const p = this.prof(x, y); if (p > p0 && p < p1) { const n = this.large(x, y, 90) || [-1, 0]; return { x, y, n }; } }
    }
    return null;
  }

  peupler() {
    const { vie } = this, J = vie.joueur, h = vie.infos.heure();
    if (h < 7.5 || h > 21 || !vie.terroir) return;
    if (this.station === undefined || Math.hypot(J.x - this.sx, J.y - this.sy) > 150) { this.sx = J.x; this.sy = J.y; this.station = [[0, 0], [600, 0], [-600, 0], [0, 600], [0, -600]].some(([a, b]) => vie.dalles.ruesPres(J.x + a, J.y + b).length > 25); }
    const n = {}; for (const g of this.l) n[g.jeu] = (n[g.jeu] || 0) + 1;
    const manque = Object.keys(EFFECTIFS).filter((k) => (n[k] || 0) < Math.ceil(EFFECTIFS[k] * PART * (this.station ? 1 : 0.4)));
    if (manque.length) this.creer(hasard(manque));
  }
  creer(jeu) {
    const enMer = jeu === "surfeur" ? [2, 5] : jeu === "baigneur" ? [0.7, 1.5] : jeu === "kite" ? [2.5, 7] : null;
    const haut = { pecheur: [0.05, 0.9], enfant: [0.2, 1.6], promeneur: [0.2, 2], sauveteur: [0.8, 3], cerfvolant: [0.4, 4] }[jeu] || [0.6, 5];
    const p = this.trouver(!enMer, ...(enMer || haut));
    if (!p) return null;
    if (jeu === "surfeur" && this.mer.exposition(p.x, p.y) < 0.6) return null;
    if (["bronzeur", "sauveteur", "cerfvolant", "enfant"].includes(jeu) && this.l.some((g) => Math.hypot(g.x - p.x, g.y - p.y) < (jeu === "cerfvolant" ? 25 : 4))) return null;
    const g = this.vie.creerPnj(p.x, p.y, jeu === "chichis" ? "marchand" : "plage", { jeu, ...(["sauveteur", "surfeur", "kite"].includes(jeu) ? { f: 0 } : {}), cap: Math.atan2(p.n[0], p.n[1]), n: p.n, loisir: (g, dt, z) => this[jeu](g, dt, z) });
    if (!g) return null;
    const T = g.tenue, M = hasard(MAILLOTS);
    T.jupe = false; T.coiffe = "aucune"; g.metier = METIER[jeu][g.f]; g.cliches = [...PAROLES[jeu]].sort(() => Math.random() - 0.5); g.groupe = new THREE.Group(); g.x0 = g.x; g.y0 = g.y;
    if (jeu === "surfeur" || jeu === "kite") Object.assign(T, { haut: NEOPRENE, bas: NEOPRENE });
    else if (["baigneur", "bronzeur", "enfant", "promeneur"].includes(jeu)) Object.assign(T, { maillot: M, bas: T.peau, haut: g.f || Math.random() < 0.25 ? M : T.peau, bras: T.peau });
    else if (jeu === "sauveteur") Object.assign(T, { haut: 0xf2c21c, bas: T.peau, maillot: 0xd42a22, bras: T.peau, coiffe: "casquette", couvre: 0xd42a22 });
    else if (jeu === "chichis") Object.assign(T, { haut: 0xf4f2ea, coiffe: "paille" });
    else if (jeu === "pecheur") Object.assign(T, { bas: 0x3a4a34, coiffe: "casquette" });
    if (["bronzeur", "promeneur"].includes(jeu) && Math.random() < 0.3) T.coiffe = "paille";
    this["poser_" + jeu]?.(g);
    this.vie.scene.add(g.groupe); this.l.push(g);
    return g;
  }
  ranger(g) { this.vie.scene.remove(g.groupe); g.groupe.traverse((o) => { if (o.isLine) o.geometry = null; }); g.groupe.clear(); g.loisir = null; g.libre = g.assis = false; g.bras = undefined; }
  // position libre (en mer, sur une planche) : z = altitude des pieds
  tenir(g, z) { g.z = z; g.libre = true; }
  fil(g) { const l = new THREE.Line(geoFil, FIL); l.frustumCulled = false; g.groupe.add(l); return l; }
  tendre(l, ax, ay, az, b) { l.position.set(ax, ay, az); _d.copy(b).sub(l.position); const L = _d.length(); l.scale.set(1, 1, L); l.quaternion.setFromUnitVectors(_z, _d.divideScalar(L)); }

  // ---------------------------------------------------------------- en mer
  poser_surfeur(g) { g.planche = objet("planche", hasard(VIVES), hasard([0x20242c, 0xc8322b, 0x1f5fa8])); g.groupe.add(g.planche); g.etat = "attend"; g.te = entre(0, 10); g.derive = signe(); }
  surfeur(g, dt) {
    const M = this.mer, s = M.surface(g.x, g.y), P = g.planche, ph = M.phase(0, g.x, g.y);
    g.te -= dt; g.assis = false; g.couche = 0; g.bras = undefined;
    if (g.etat === "attend") {                                        // assis sur la planche, face au large
      this.vie.tourner(g, Math.atan2(g.n[0], g.n[1]), dt); g.assis = true; g.bras = 0.7; g.prevu = g.cap;
      if (g.te < 0 && ph > 1.9 && ph < 2.4) { g.etat = "glisse"; g.derive = signe(); g.duree = 0; }
      this.tenir(g, s - 0.6);
    } else if (g.etat === "glisse") {                                 // debout, juste devant la crête : la phase de la houle reste constante
      g.duree += dt; const vx = M.vitesseHoule + ecart(1.95 - ph) * -9, vy = g.derive * (1.6 + Math.sin(g.duree * 1.7) * 1.8);
      g.x += Math.max(0, vx) * dt; g.y += vy * dt; g.prevu = Math.atan2(vx, vy);
      g.cap = g.prevu - g.derive * 1.15; g.bras = 1.1 + Math.sin(g.duree * 3) * 0.35;
      if (!(this.prof(g.x, g.y) > 0.9) || M.distance(g.x, g.y) < 125) { g.etat = "rame"; g.te = 60; }
      this.tenir(g, s + 0.2);
    } else {                                                          // à plat ventre, retour au large
      const [nx, ny] = g.n; g.x += (nx * 2.4 + 0) * dt; g.y += ny * 2.4 * dt + (g.y0 - g.y) * 0.02 * dt; this.vie.tourner(g, Math.atan2(nx, ny), dt); g.prevu = g.cap;
      g.couche = -1.45; g.bras = 2.6 + Math.sin(g.t * 4) * 0.6; this.tenir(g, s + 0.27);
      if (this.prof(g.x, g.y) > 3 || g.te < 0) { g.etat = "attend"; g.te = entre(3, 14); }
    }
    const a = g.prevu, pente = Math.atan((M.surface(g.x + Math.sin(a) * 0.8, g.y + Math.cos(a) * 0.8) - M.surface(g.x - Math.sin(a) * 0.8, g.y - Math.cos(a) * 0.8)) / 1.6), av = g.etat === "rame" ? 0.85 : 0;
    P.position.set(g.x + Math.sin(a) * av, s + 0.13, -(g.y + Math.cos(a) * av)); P.rotation.set(pente, -a, g.etat === "glisse" ? g.derive * 0.18 : 0, "YXZ");
    return true;
  }
  baigneur(g, dt) {
    const s = this.mer.surface(g.x, g.y), h = this.vie.dalles.hauteur(g.x, g.y), p = this.mer.niveau - h;
    if ((g.te = (g.te || 0) - dt) < 0) { g.te = entre(3, 9); const a = Math.random() * 6.283; g.vx = Math.cos(a) * 0.35; g.vy = Math.sin(a) * 0.35; if (Math.random() < 0.3) g.geste = 1.3; g.nage = Math.random() < 0.3; }
    const nx = g.x + g.vx * dt, ny = g.y + g.vy * dt, q = this.prof(nx, ny);
    if (q > 0.55 && q < 1.8) { g.x = nx; g.y = ny; g.u = 0.35; } else { g.vx = -g.vx; g.vy = -g.vy; if (!(p > 0.3)) return false; }
    this.vie.tourner(g, Math.atan2(g.vx, g.vy), dt); g.couche = 0; g.bras = undefined;
    if (g.nage) { g.couche = -1.53; g.bras = 2.4 + Math.sin(g.t * 5) * 1.0; this.tenir(g, s - 0.27); } else this.tenir(g, Math.max(h, s - 1.25 * g.taille));
    return true;
  }
  poser_kite(g) { const c = hasard(VIVES), d = hasard(VIVES); g.planche = objet("twintip", c); g.voile = objet("aile", c, d); g.fils = [this.fil(g), this.fil(g)]; g.groupe.add(g.planche, g.voile); g.sens = signe(); g.tb = entre(8, 16); g.v = 0; g.saute = 0; g.vz = 0; }
  kite(g, dt) {
    const M = this.mer, [nx, ny] = g.n, tx = ny * g.sens, ty = -nx * g.sens, p = this.prof(g.x, g.y);
    g.v += (8.5 - g.v) * Math.min(1, dt * 0.8);
    const vers = p < 2.4 ? 0.45 : p > 6.5 ? -0.45 : 0, dx = tx + nx * vers, dy = ty + ny * vers, L = Math.hypot(dx, dy), qx = g.x + (dx / L) * g.v * dt, qy = g.y + (dy / L) * g.v * dt;
    if (!(this.prof(g.x + dx * 12, g.y + dy * 12) > 1) || (g.tb -= dt) < 0) { g.sens *= -1; g.v = 1.5; g.tb = entre(10, 18); } else { g.x = qx; g.y = qy; }
    if (g.saute <= 0 && Math.random() < dt * 0.05 && g.v > 7) g.vz = 6.5;
    g.saute = Math.max(0, g.saute + g.vz * dt); g.vz = g.saute > 0 ? g.vz - 4.2 * dt : 0;
    const a = Math.atan2(dx, dy), s = M.surface(g.x, g.y) + 0.06 + g.saute; this.vie.tourner(g, a - g.sens * 0.9, dt); g.bras = 1.7; g.couche = 0.32; this.tenir(g, s);
    g.planche.position.set(g.x, s - 0.04, -g.y); g.planche.rotation.set(0.1, -a, 0, "YXZ");
    // l'aile vole devant, sous le vent (vers la terre)
    const vx = g.x + tx * 9 - nx * 11, vy = g.y + ty * 9 - ny * 11, vz = s + 15 + Math.sin(g.t * 0.9) * 2.5 + (g.saute > 0 ? 3 : 0);
    g.voile.position.set(vx, vz, -vy); g.voile.rotation.set(0.35, -a, -g.sens * 0.5 + Math.sin(g.t) * 0.12, "YXZ");
    [-1, 1].forEach((c, k) => this.tendre(g.fils[k], g.x + Math.sin(g.cap) * 0.5, s + 1.3, -(g.y + Math.cos(g.cap) * 0.5), _a.set(vx + tx * c * 0 - nx * c * 2.4, vz - 1.4, -(vy - ny * c * 2.4))));
    return true;
  }

  // ---------------------------------------------------------------- sur le sable
  poser_bronzeur(g) {
    const s = objet("serviette", hasard(VIVES), hasard(VIVES)), z = g.z; s.position.set(g.x + Math.sin(g.cap) * 0.0, z, -g.y); s.rotation.y = -g.cap; g.groupe.add(s);
    if (Math.random() < 0.55) { const p = objet("parasol", hasard(VIVES), 0xf4f2ea), a = g.cap + 2.3; p.position.set(g.x + Math.sin(a) * 1.1, z - 0.1, -(g.y + Math.cos(a) * 1.1)); p.rotation.z = 0.12; g.groupe.add(p); }
    g.allonge = Math.random() < 0.6; g.serviette = true;
  }
  bronzeur(g, dt, z) {
    const J = this.vie.joueur, pres = J.mode === "pied" && Math.hypot(J.x - g.x0, J.y - g.y0) < 3, k = g.allonge && !pres;      // on se redresse pour causer
    g.couche = k ? 1.5 : 0; g.assis = !k; g.bras = k ? 0.1 : -0.35;
    const r = k ? 0.85 : -0.3; g.x = g.x0 + Math.sin(g.cap) * r; g.y = g.y0 + Math.cos(g.cap) * r; this.tenir(g, k ? z + 0.16 : z - 0.72);
    return true;
  }
  poser_enfant(g) { g.taille = 0.62; const c = objet("chateau"), x = g.x + Math.sin(g.cap) * 0.95, y = g.y + Math.cos(g.cap) * 0.95; c.position.set(x, this.vie.monde.marche(x, y) || g.z, -y); g.groupe.add(c); g.nom = g.nom.split(" ")[0]; }
  enfant(g, dt, z) { g.assis = true; g.bras = 0.9 + Math.sin(g.t * 3.2) * 0.35; this.tenir(g, z - 0.45); return true; }
  poser_cerfvolant(g) { g.voile = objet("losange", hasard(VIVES), hasard(VIVES)); g.fils = [this.fil(g)]; g.groupe.add(g.voile); g.portee = entre(17, 30); g.cap += Math.PI; }
  cerfvolant(g, dt, z) {
    // vent d'ouest : le cerf-volant tire vers la terre et dessine des huit
    const [nx, ny] = g.n, w = Math.sin(g.t * 0.7) * 6, x = g.x - nx * g.portee * 0.75 + ny * w, y = g.y - ny * g.portee * 0.75 - nx * w, h = z + g.portee * 0.75 + Math.sin(g.t * 1.4) * 2.2;
    this.vie.tourner(g, Math.atan2(x - g.x, y - g.y), dt); g.bras = 2.05 + Math.sin(g.t * 1.4) * 0.12; g.z = z;
    g.voile.position.set(x, h, -y); g.voile.rotation.set(-0.45, Math.atan2(-nx, ny), Math.cos(g.t * 0.7) * 0.55, "YXZ");
    this.tendre(g.fils[0], g.x + Math.sin(g.cap) * 0.45, z + 1.75, -(g.y + Math.cos(g.cap) * 0.45), g.voile.position);
    return true;
  }
  promeneur(g, dt, z) { return this.longer(g, dt, z, (g.allureP ||= Math.random() < 0.25 ? 2.7 : entre(0.9, 1.3)), 0.25, 2.2); }
  // suit le rivage, dans une bande d'altitude ; fait demi-tour devant un obstacle
  longer(g, dt, z, v, bas, haut) {
    if (J_pres(this.vie.joueur, g)) { this.vie.tourner(g, Math.atan2(this.vie.joueur.x - g.x, this.vie.joueur.y - g.y), dt); return true; }
    if ((g.te = (g.te || 0) - dt) < 0) { g.te = 1; g.n = this.large(g.x, g.y) || g.n; g.sens ||= signe(); }
    const h = z - this.mer.niveau, k = h < bas ? -0.6 : h > haut ? 0.6 : 0, [nx, ny] = g.n, a = Math.atan2(ny * g.sens + nx * k, -nx * g.sens + ny * k), x = g.x + Math.sin(a) * v * dt, y = g.y + Math.cos(a) * v * dt, zz = this.vie.monde.marche(x, y);
    if (Number.isNaN(zz) || this.vie.joueur.dedans(x + Math.sin(a), y + Math.cos(a), 0.4) || this.prof(x, y) > 0.7 || Math.abs(zz - z) > 0.6) { g.sens *= -1; if ((g.demi = (g.demi || 0) + 1) > 40) return false; }
    else { g.x = x; g.y = y; g.u = v; g.demi = 0; }
    this.vie.tourner(g, a, dt); return true;
  }
  poser_chichis(g) { g.chariot = objet("chariot"); g.groupe.add(g.chariot); }
  chichis(g, dt, z) {
    const ok = this.longer(g, dt, z, 0.7, 0.7, 3), x = g.x + Math.sin(g.cap) * 0.95, y = g.y + Math.cos(g.cap) * 0.95, h = this.vie.monde.marche(x, y);
    g.bras = 1.1; g.chariot.position.set(x, Number.isNaN(h) ? z : h, -y); g.chariot.rotation.y = -g.cap; return ok;
  }
  poser_sauveteur(g) {
    const c = objet("chaise"); c.position.set(g.x, g.z, -g.y); c.rotation.y = -g.cap; g.groupe.add(c);
    for (const s of [-1, 1]) for (let r = 0; r < 30; r += 2) {       // drapeaux de part et d'autre, au plus près de l'eau
      const x = g.x - g.n[1] * s * 22 + g.n[0] * r, y = g.y + g.n[0] * s * 22 + g.n[1] * r, h = this.vie.dalles.hauteur(x, y);
      if (h < this.mer.niveau + 0.7 || r === 28) { if (h > this.mer.niveau) { const d = objet("drapeau"); d.position.set(x, h - 0.1, -y); d.rotation.y = 0.4; g.groupe.add(d); } break; }
    }
  }
  sauveteur(g, dt, z) {
    const J = this.vie.joueur, pres = J.mode === "pied" && Math.hypot(J.x - g.x0, J.y - g.y0) < 5; g.assis = !pres; g.bras = pres ? undefined : 0.75 + (Math.sin(g.t * 0.35) > 0.8 ? 0.9 : 0);
    if (pres) { g.x = g.x0 + g.n[0] * 1.3; g.y = g.y0 + g.n[1] * 1.3; g.libre = false; g.z = z; this.vie.tourner(g, Math.atan2(J.x - g.x, J.y - g.y), dt); }
    else { g.x = g.x0; g.y = g.y0; g.cap = Math.atan2(g.n[0], g.n[1]) + Math.sin(g.t * 0.3) * 0.5; this.tenir(g, this.vie.dalles.hauteur(g.x0, g.y0) + 2.04 - 0.8); }
    return true;
  }
  poser_pecheur(g) { const c = objet("canne"); c.position.set(g.x, g.z, -g.y); c.rotation.y = -g.cap; g.groupe.add(c); }
  pecheur(g, dt, z) { g.bras = 1.25 + Math.sin(g.t * 0.8) * 0.05; g.z = z; return true; }

  // ---------------------------------------------------------------- engins : appelé par vie.circuler pour un point en mer ; vrai si un engin est mis à l'eau
  bateau(x, y, n) {
    const p = this.prof(x, y), D = this.mer.distance(x, y), bassin = this.mer.exposition(x, y) < 0.35, vie = this.vie;
    if (!(p > 0.6) || vie.vehicules.some((v) => Math.hypot(v.x - x, v.y - y) < 14)) return false;
    const libres = vie.vehicules.filter((v) => v.milieu === "eau" && !v.occupe).length;
    if (p < 1.6) {                                                     // au bord : un engin qui n'attend que vous
      if (libres >= 3) return false;
      vie.ajouterVehicule(hasard(bassin ? ["jetski", "zodiac", "canoe"] : ["surf", "surf", "jetski", "zodiac"]), x, y, Math.random() * 6.283); return true;
    }
    if (p < 3.5 || D < 260 || n.eau - libres >= [4, 6, 8][Q.rang]) return false;
    const loin = Math.hypot(x - vie.joueur.x, y - vie.joueur.y) > 60;
    if (!loin && !vie.premier) return false;
    const type = hasard(bassin ? [...(vie.terroir?.bassin || ["barque"]), "voilier", "catamaran", "jetski", "zodiac"] : p > 6 ? ["voilier", "croiseur", "croiseur", "chalutier", "jetski", "zodiac", "windsurf", "horsbord", "canotsauvetage"] : ["jetski", "windsurf", "zodiac", "catamaran"]);
    const v = vie.ajouterVehicule(type, x, y, Math.random() * 6.283); v.occupe = true; v.u = v.f.flane || 2; return true;
  }

  maj(dt) {
    const { vie } = this;
    this.l = this.l.filter((g) => { if (vie.gens.includes(g) && g.loisir && !g.sol && !g.panique) return true; this.ranger(g); return false; });
    if (!this.mer.presente || (this.acc += dt) < 0.25) return;
    this.acc = 0;
    const J = vie.joueur, d = this.mer.distance(J.x, J.y);
    if (d > 0 || this.large(J.x, J.y, 120) || this.large(J.x, J.y, 220)) for (let k = 0; k < (this.l.length < 6 ? 4 : 1); k++) this.peupler();
  }
  vider() { for (const g of this.l) this.ranger(g); this.l = []; this.station = undefined; }
}
const J_pres = (J, g) => J.mode === "pied" && Math.hypot(J.x - g.x, J.y - g.y) < 2.6;
export const VUE_LITTORAL = VUE;
