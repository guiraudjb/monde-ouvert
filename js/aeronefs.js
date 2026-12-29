// Aéronefs : avion de chasse (delta-canard bimoteur, silhouette inspirée du Rafale) et hélicoptère de manœuvre
// (biturbine à rotor quadripale, silhouette inspirée du Puma). Formes simplifiées, sans cocarde ni marquage.
//
// Avion (touche R) : commandes de vol électriques simplifiées — le manche commande des vitesses de rotation,
//   facteur de charge limité à 9 g, incidence limitée à 29° ; portance/traînée d'une aile delta, décrochage,
//   traînée d'onde vers Mach 1, postcombustion au-delà de 90 % de poussée, train d'atterrissage, freins au sol.
//   Z/S piquer/cabrer · Q/D roulis · A/E lacet · Maj plus de gaz · Espace moins de gaz (freins au sol) ·
//   molette : gaz · G train · X vue (poursuite / cockpit)
// Hélicoptère (touche H) : cyclique en commande d'assiette avec stabilisation (lâché = vol stationnaire),
//   collectif en commande de vitesse verticale (lâché = altitude tenue), palonnier, virages coordonnés en vol.
//   Z/S avancer/reculer · Q/D pencher · A/E pivoter · Maj monter · Espace descendre · X vue
// Repère three.js : X est, Y haut, Z sud (y du jeu = -Z). Avant des modèles vers -Z.
import * as THREE from "../vendor/three.module.min.js";
import { boiteBiseautee, vernis, micro, Q } from "./rendu.js";
import { Poussiere } from "./voiture.js";

const G = 9.81;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ------------------------------------------------------------------ outils de modélisation
// fuselage par couples : [z, demi-largeur, haut, bas] ; section en super-ellipse (e < 1 : plus carrée)
function fuselage(couples, e = 0.6, n = 14) {
  const pos = [];
  const anneau = ([z, w, t, b]) => {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const x = w * Math.sign(c) * Math.abs(c) ** e;
      const y = s >= 0 ? t * Math.abs(s) ** e : b * Math.abs(s) ** e;
      pts.push([x, y, z]);
    }
    return pts;
  };
  const A = couples.map(anneau);
  for (let k = 0; k < A.length - 1; k++)
    for (let i = 0; i < n; i++) {
      const a = A[k][i], b = A[k][(i + 1) % n], c = A[k + 1][i], d = A[k + 1][(i + 1) % n];
      pos.push(...a, ...c, ...b, ...b, ...c, ...d);
    }
  // fonds (avant et arrière)
  for (const [k, sens] of [[0, 1], [A.length - 1, -1]]) {
    const cz = couples[k][0], cy = (couples[k][2] + couples[k][3]) / 2;
    for (let i = 0; i < n; i++) {
      const a = A[k][i], b = A[k][(i + 1) % n];
      if (sens > 0) pos.push(0, cy, cz, ...a, ...b); else pos.push(0, cy, cz, ...b, ...a);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
// plaque horizontale (aile) : contour [[x, z], ...] dans le plan, épaisseur ep
function plaque(contour, ep) {
  const s = new THREE.Shape(contour.map(([x, z]) => new THREE.Vector2(x, -z)));
  const g = new THREE.ExtrudeGeometry(s, { depth: ep, bevelEnabled: false });
  g.rotateX(-Math.PI / 2); g.translate(0, -ep / 2, 0);
  return g;
}
// plaque verticale (dérive) : contour [[z, y], ...], épaisseur ep
function derive(contour, ep) {
  const s = new THREE.Shape(contour.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: ep, bevelEnabled: false });
  g.rotateY(-Math.PI / 2); g.translate(ep / 2, 0, 0);
  return g;
}
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.25, flatShading: true, side: THREE.DoubleSide, ...o });

// ------------------------------------------------------------------ modèle : avion de chasse delta-canard
export function construireAvion() {
  const avion = new THREE.Group();
  const gris = mat(0x7b828a, { roughness: 0.6 }), fonce = mat(0x555b62), noir = mat(0x1a1c1f, { roughness: 0.8 });
  const vitre = mat(0x2a3a3a, { roughness: 0.05, metalness: 0.7, transparent: true, opacity: 0.8 });
  const tuyere = mat(0x3a3530, { metalness: 0.8, roughness: 0.4 });
  const blanc = mat(0xe8e8e4);
  const m = (g, mt) => { const o = new THREE.Mesh(g, mt); avion.add(o); return o; };
  // fuselage (15,3 m)
  m(fuselage([[-7.7, 0.04, 0.04, -0.04], [-6.6, 0.34, 0.34, -0.34], [-5.0, 0.55, 0.62, -0.55], [-3.6, 0.62, 0.72, -0.62],
    [-2.0, 0.78, 0.76, -0.78], [0, 1.25, 0.72, -0.82], [3.0, 1.30, 0.66, -0.78], [5.6, 1.12, 0.6, -0.66], [7.3, 1.0, 0.55, -0.56]]), gris);
  const radome = m(fuselage([[-7.75, 0.03, 0.03, -0.03], [-6.6, 0.345, 0.345, -0.345], [-6.5, 0.35, 0.35, -0.35]]), fonce); radome.scale.set(1.01, 1.01, 1);
  // verrière
  // verrière vue de l'extérieur seulement (du poste de pilotage, on voit au travers)
  const verr = m(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), vitre.clone());
  verr.material.side = THREE.FrontSide;
  verr.scale.set(0.46, 0.5, 1.7); verr.position.set(0, 0.6, -3.7);
  // aile delta (11 m d'envergure) et plans canard
  for (const s of [-1, 1]) {
    m(plaque([[s * 0.9, -1.6], [s * 5.45, 3.7], [s * 5.45, 5.0], [s * 0.9, 6.5]], 0.14), gris).position.y = -0.35;
    m(plaque([[s * 0.7, -3.3], [s * 2.3, -2.25], [s * 2.3, -1.9], [s * 0.7, -1.9]], 0.08), gris).position.y = 0.15;
    // entrées d'air sous les flancs
    const e = m(boiteBiseautee(0.55, 0.75, 2.6), noir); e.position.set(s * 0.95, -0.45, -0.9);
    // missiles en bout d'aile
    const mi = m(new THREE.CylinderGeometry(0.09, 0.09, 2.9, 8), blanc); mi.rotation.x = Math.PI / 2; mi.position.set(s * 5.5, -0.35, 4.0);
    // tuyères
    const t = m(new THREE.CylinderGeometry(0.48, 0.42, 1.0, 14, 1, true), tuyere); t.rotation.x = Math.PI / 2; t.position.set(s * 0.55, -0.05, 7.6);
  }
  // dérive
  m(derive([[2.8, 0.55], [5.9, 3.5], [6.8, 3.5], [7.1, 0.55]], 0.14), gris);
  // flammes de postcombustion
  const flammes = new THREE.Group(); avion.add(flammes);
  const fmat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false });
  for (const s of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.4, 3.2, 12, 1, true), fmat);
    f.rotation.x = Math.PI / 2; f.position.set(s * 0.55, -0.05, 9.7); flammes.add(f);
  }
  // train d'atterrissage
  const train = new THREE.Group(); avion.add(train);
  const roue = (x, z, r) => {
    const j = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.3, 6), fonce); j.position.set(x, -1.05, z); train.add(j);
    const w = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.25, 12), noir); w.rotation.z = Math.PI / 2; w.position.set(x, -1.75 + r, z); train.add(w);
  };
  roue(0, -4.6, 0.25); roue(-1.35, 1.6, 0.35); roue(1.35, 1.6, 0.35);
  avion.traverse((o) => { if (o.isMesh && o.material !== fmat) { o.castShadow = true; o.receiveShadow = true; } });
  return { avion, train, flammes };
}

// ------------------------------------------------------------------ modèle : hélicoptère de manœuvre
export function construireHelico() {
  const helico = new THREE.Group();
  const kaki = mat(0x4d573a, { roughness: 0.75, metalness: 0.1 }), fonce = mat(0x2e3424, { roughness: 0.8 });
  const noir = mat(0x18191a, { roughness: 0.8 }), vitre = mat(0x22302e, { roughness: 0.05, metalness: 0.7 });
  const pale = mat(0x262626, { roughness: 0.6 });
  const m = (g, mt, p = helico) => { const o = new THREE.Mesh(g, mt); p.add(o); return o; };
  // fuselage, poutre de queue relevée
  m(fuselage([[-5.0, 0.45, 0.35, -0.85], [-4.4, 0.95, 0.95, -1.15], [-3.4, 1.05, 1.25, -1.2], [0, 1.1, 1.3, -1.2], [2.2, 1.05, 1.25, -1.1],
    [3.6, 0.6, 1.1, -0.2], [8.5, 0.3, 0.92, 0.35], [9.9, 0.25, 0.85, 0.5]], 0.35), kaki);
  // capot des turbines et mât
  const capot = m(boiteBiseautee(1.3, 0.7, 4.6), kaki); capot.position.set(0, 1.55, -0.6);
  for (const s of [-1, 1]) { const ec = m(new THREE.CylinderGeometry(0.22, 0.22, 0.3, 10), noir); ec.rotation.z = Math.PI / 2; ec.position.set(s * 0.68, 1.6, 0.9); }
  const mat_ = m(new THREE.CylinderGeometry(0.16, 0.22, 0.7, 10), fonce); mat_.position.set(0, 2.15, -0.3);
  // vitrages : pare-brise et vitres latérales
  const pb = m(boiteBiseautee(1.7, 0.75, 0.06), vitre); pb.position.set(0, 0.55, -4.62); pb.rotation.x = -0.55;
  for (const s of [-1, 1]) {
    const v = m(boiteBiseautee(0.06, 0.6, 1.1), vitre); v.position.set(s * 1.0, 0.55, -3.6);
    for (const z of [-1.2, 0.2, 1.4]) { const h = m(boiteBiseautee(0.06, 0.45, 0.55), vitre); h.position.set(s * 1.11, 0.45, z); }
    // porte coulissante (cadre sombre)
    const p = m(boiteBiseautee(0.04, 1.6, 1.8), fonce); p.position.set(s * 1.1, -0.15, -0.2);
    // nacelles du train et roues
    const n = m(boiteBiseautee(0.5, 0.5, 2.4), kaki); n.position.set(s * 1.3, -0.85, 0.8);
    const r = m(new THREE.CylinderGeometry(0.38, 0.38, 0.28, 12), noir); r.rotation.z = Math.PI / 2; r.position.set(s * 1.35, -1.37, 1.0);
  }
  const rn = m(new THREE.CylinderGeometry(0.3, 0.3, 0.25, 12), noir); rn.rotation.z = Math.PI / 2; rn.position.set(0, -1.45, -3.6);
  // dérive, plan horizontal, rotor anticouple
  m(derive([[8.8, 0.85], [10.1, 3.0], [10.8, 3.0], [10.5, 0.6]], 0.16), kaki);
  const ph = m(boiteBiseautee(2.4, 0.06, 0.6), kaki); ph.position.set(0, 0.75, 8.9);
  const anticouple = new THREE.Group(); anticouple.position.set(0.32, 2.45, 10.35); helico.add(anticouple);
  for (let i = 0; i < 5; i++) { const b = m(boiteBiseautee(0.04, 1.5, 0.16), pale, anticouple); b.geometry = b.geometry.clone().translate(0, 0.75, 0); b.rotation.x = (i / 5) * Math.PI * 2; }
  // rotor principal quadripale (15 m) et disque flou
  const rotor = new THREE.Group(); rotor.position.set(0, 2.55, -0.3); helico.add(rotor);
  m(new THREE.CylinderGeometry(0.35, 0.35, 0.25, 12), fonce, rotor);
  for (let i = 0; i < 4; i++) { const b = m(boiteBiseautee(0.55, 0.06, 7.4), pale, rotor); b.geometry = b.geometry.clone().translate(0, 0, -3.9); b.rotation.y = (i / 4) * Math.PI * 2; }
  const disque = new THREE.Mesh(new THREE.CircleGeometry(7.6, 40), new THREE.MeshBasicMaterial({ color: 0x202020, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  disque.rotation.x = -Math.PI / 2; disque.position.set(0, 2.57, -0.3); helico.add(disque);
  helico.traverse((o) => { if (o.isMesh && o !== disque) { o.castShadow = true; o.receiveShadow = true; } });
  return { helico, rotor, anticouple, disque };
}

// ------------------------------------------------------------------ son : turbines, réacteurs, rotor
class SonAero {
  constructor() {
    const A = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
    const buf = A.createBuffer(1, A.sampleRate * 2, A.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const bruit = () => { const s = A.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };
    const filtre = (type, f, Q = 1) => { const b = A.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = Q; return b; };
    const gain = (v = 0) => { const g = A.createGain(); g.gain.value = v; return g; };
    this.maitre = gain(0.5); this.maitre.connect(A.destination);
    // sifflement de turbine
    this.oT = A.createOscillator(); this.oT.type = "sine"; this.oT2 = A.createOscillator(); this.oT2.type = "triangle";
    this.gT = gain(); this.oT.connect(this.gT); const g2 = gain(0.4); this.oT2.connect(g2).connect(this.gT); this.gT.connect(this.maitre);
    this.oT.start(); this.oT2.start();
    // grondement (jet) et postcombustion
    this.fR = filtre("lowpass", 600); this.gR = gain(); bruit().connect(this.fR).connect(this.gR).connect(this.maitre);
    this.fPC = filtre("lowpass", 160, 0.8); this.gPC = gain(); bruit().connect(this.fPC).connect(this.gPC).connect(this.maitre);
    // claquement des pales : bruit grave modulé à la fréquence de passage des pales
    this.fP = filtre("bandpass", 110, 0.8); this.gP = gain(); this.mod = gain(0);
    bruit().connect(this.fP).connect(this.mod).connect(this.gP).connect(this.maitre);
    this.lfo = A.createOscillator(); this.lfo.type = "sawtooth"; this.gLfo = gain(0.5);
    this.lfo.connect(this.gLfo).connect(this.mod.gain); this.lfo.start();
    // vent
    this.fV = filtre("bandpass", 700, 0.6); this.gV = gain(); bruit().connect(this.fV).connect(this.gV).connect(this.maitre);
    // explosion
    this.fX = filtre("lowpass", 300); this.gX = gain(); bruit().connect(this.fX).connect(this.gX).connect(this.maitre);
  }
  maj(e) {
    const A = this.ctx, t = A.currentTime, l = 0.06;
    if (A.state === "suspended") A.resume();
    const on = e.actif ? 1 : 0;
    this.oT.frequency.setTargetAtTime(e.fTurbine, t, l); this.oT2.frequency.setTargetAtTime(e.fTurbine * 0.5, t, l);
    this.gT.gain.setTargetAtTime(on * e.turbine * 0.05, t, l);
    this.fR.frequency.setTargetAtTime(300 + e.grondement * 1500, t, l);
    this.gR.gain.setTargetAtTime(on * e.grondement * 0.35, t, l);
    this.gPC.gain.setTargetAtTime(on * e.pc * 0.9, t, 0.15);
    this.lfo.frequency.setTargetAtTime(Math.max(e.pales, 0.1), t, l);
    this.mod.gain.value = 0.5;
    this.gP.gain.setTargetAtTime(on * e.rotor * 0.9, t, l);
    this.gV.gain.setTargetAtTime(on * Math.min(e.vent, 1) * 0.12, t, l);
  }
  explosion() {
    const t = this.ctx.currentTime;
    this.gX.gain.cancelScheduledValues(t); this.gX.gain.setValueAtTime(1.6, t); this.gX.gain.setTargetAtTime(0, t + 0.1, 0.7);
  }
  couper() { for (const g of [this.gT, this.gR, this.gPC, this.gP, this.gV]) g.gain.value = 0; }
}

// ------------------------------------------------------------------ tête haute (commune aux deux)
function creerHud() {
  const c = document.createElement("canvas");
  c.style.cssText = "position:fixed;left:0;top:0;width:100%;height:100%;pointer-events:none;display:none;";
  document.body.appendChild(c);
  return c;
}
function dessinerHud(c, e) {
  if (c.width !== innerWidth || c.height !== innerHeight) { c.width = innerWidth; c.height = innerHeight; }
  const g = c.getContext("2d"), W = c.width, H = c.height, cx = W / 2, cy = H / 2;
  g.clearRect(0, 0, W, H);
  const vert = "#7dff8a";
  g.strokeStyle = vert; g.fillStyle = vert; g.lineWidth = 2; g.font = "bold 15px system-ui"; g.textAlign = "center"; g.textBaseline = "middle";
  g.shadowColor = "rgba(0,0,0,0.8)"; g.shadowBlur = 3;
  const ppr = (H / 2) / Math.tan((70 / 2) * Math.PI / 180);       // pixels par radian (champ de 70°)
  // échelle d'assiette (au poste de pilotage seulement : en vue extérieure, elle ne serait pas alignée sur l'horizon)
  if (e.echelle) {
  g.save(); g.translate(cx, cy); g.rotate(-e.roulis);
  g.beginPath(); g.rect(-W * 0.22, -H * 0.32, W * 0.44, H * 0.64); g.clip();
  for (let d = -90; d <= 90; d += 10) {
    const y = (e.assiette - (d * Math.PI) / 180) * ppr;
    if (Math.abs(y) > H * 0.4) continue;
    const L = d === 0 ? W * 0.2 : 70;
    g.setLineDash(d < 0 ? [8, 6] : []);
    g.beginPath(); g.moveTo(-L, y); g.lineTo(-28, y); g.moveTo(28, y); g.lineTo(L, y); g.stroke();
    if (d) { g.fillText(String(Math.abs(d)), -L - 18, y); g.fillText(String(Math.abs(d)), L + 18, y); }
  }
  g.setLineDash([]); g.restore();
  // maquette (repère de l'appareil)
  g.beginPath(); g.moveTo(cx - 40, cy); g.lineTo(cx - 14, cy); g.lineTo(cx, cy + 10); g.lineTo(cx + 14, cy); g.lineTo(cx + 40, cy); g.stroke();
  } else {
    // vue extérieure : petit horizon artificiel
    const R = 46, hx = W - 280, hy = H - 70;
    g.save(); g.beginPath(); g.arc(hx, hy, R, 0, 6.3); g.clip();
    g.translate(hx, hy); g.rotate(-e.roulis);
    const dy = e.assiette * R * 1.6;
    g.fillStyle = "rgba(60,120,200,0.55)"; g.fillRect(-R * 2, -R * 3 + dy, R * 4, R * 3);
    g.fillStyle = "rgba(120,80,40,0.6)"; g.fillRect(-R * 2, dy, R * 4, R * 3);
    g.restore();
    g.beginPath(); g.arc(hx, hy, R, 0, 6.3); g.stroke();
    g.beginPath(); g.moveTo(hx - 26, hy); g.lineTo(hx - 8, hy); g.lineTo(hx, hy + 6); g.lineTo(hx + 8, hy); g.lineTo(hx + 26, hy); g.stroke();
    g.fillStyle = vert;
  }
  // cap
  const cap = ((e.cap * 180) / Math.PI + 360) % 360;
  g.save(); g.beginPath(); g.rect(cx - 160, 20, 320, 40); g.clip();
  for (let d = Math.floor(cap / 10) * 10 - 30; d <= cap + 30; d += 5) {
    const x = cx + (d - cap) * 5.2;
    g.beginPath(); g.moveTo(x, 50); g.lineTo(x, d % 10 ? 44 : 38); g.stroke();
    if (!(d % 10)) { const v = ((d % 360) + 360) % 360; g.fillText(v === 0 ? "N" : v === 90 ? "E" : v === 180 ? "S" : v === 270 ? "O" : String(v / 10).padStart(2, "0"), x, 28); }
  }
  g.restore();
  g.beginPath(); g.moveTo(cx, 54); g.lineTo(cx - 6, 62); g.lineTo(cx + 6, 62); g.closePath(); g.fill();
  // vitesse (gauche) et altitude (droite)
  const boite = (x, y, txt, sous) => {
    g.strokeRect(x - 62, y - 18, 124, 36); g.font = "bold 20px system-ui"; g.fillText(txt, x, y);
    if (sous) { g.font = "13px system-ui"; g.fillText(sous, x, y + 32); }
  };
  boite(cx - W * 0.27, cy, `${Math.round(e.vitesse * 3.6)}`, "km/h" + (e.mach !== undefined ? `  M ${e.mach.toFixed(2)}` : ""));
  boite(cx + W * 0.27, cy, `${Math.round(e.altitude)}`, `m — sol ${Math.max(0, Math.round(e.hauteur))} m`);
  g.font = "bold 14px system-ui"; g.textAlign = "left";
  let y = H - 170;
  for (const l of e.lignes) { g.fillStyle = l.c || vert; g.fillText(l.t, 24, y); y += 22; }
  if (e.alerte) { g.fillStyle = "#ff5a4a"; g.textAlign = "center"; g.font = "bold 22px system-ui"; g.fillText(e.alerte, cx, cy + H * 0.22); }
}

// ------------------------------------------------------------------ base commune
class Aeronef {
  constructor(scene, monde) {
    this.monde = monde; this.scene = scene;
    this.p = V3(); this.v = V3(); this.q = new THREE.Quaternion();
    this.vue = 0; this.camPos = V3(); this.camInit = false; this.camHaut = V3(0, 1, 0);
    this.fumee = new Poussiere(scene, 700);
    this.hud = creerHud();
    this.son = null; this.actif = false; this.auSol = true; this.crash = 0;
  }
  // repère de l'appareil
  axes() {
    return { av: V3(0, 0, -1).applyQuaternion(this.q), haut: V3(0, 1, 0).applyQuaternion(this.q), dr: V3(1, 0, 0).applyQuaternion(this.q) };
  }
  // sol sous l'appareil : terrain, ou toit si l'on est au-dessus d'un bâtiment ; NaN si la dalle n'est pas chargée
  sol(x, y) {
    let s = this.monde.marche(x, y);
    const t = this.monde.toit ? this.monde.toit(x, y) : -Infinity;
    if (!Number.isNaN(s) && t > s) s = t;
    return s;
  }
  // arbre touché : tronc à moins de r horizontalement et appareil sous la cime
  dansArbre(x, y, z, r) {
    if (!this.monde.arbresPres) return false;
    for (const [ax, ay, rt] of this.monde.arbresPres(x, y)) {
      if ((ax - x) ** 2 + (ay - y) ** 2 > r * r) continue;
      const h = (rt / 0.2 - 1) * 15, s = this.monde.marche(ax, ay);
      if (!Number.isNaN(s) && z < s + h * 0.9) return true;
    }
    return false;
  }
  allumer(actif) {
    this.actif = actif;
    this.objet.visible = true;
    this.hud.style.display = actif ? "block" : "none";
    if (actif && !this.son) { try { this.son = new SonAero(); } catch (e) { this.son = null; } }
    if (!actif && this.son) this.son.couper();
  }
  cacher() { this.objet.visible = false; this.actif = false; this.hud.style.display = "none"; if (this.son) this.son.couper(); }
  get x() { return this.p.x; }
  get y() { return -this.p.z; }
  get z() { return this.p.y; }
  get cap() { const a = this.axes().av; return Math.atan2(a.x, -a.z); }
  orienter(cap, assiette = 0, roulis = 0) { this.q.setFromEuler(new THREE.Euler(assiette, -cap, -roulis, "YXZ")); }
  angles() {
    const { av, dr, haut } = this.axes();
    return { assiette: Math.asin(THREE.MathUtils.clamp(av.y, -1, 1)), roulis: Math.atan2(-dr.y, haut.y), cap: Math.atan2(av.x, -av.z) };
  }
  // accident : boule de feu, fumée, puis l'appareil repart
  ecraser(raison) {
    if (this.crash) return;
    this.crash = 3; this.raison = raison;
    this.objet.visible = false;
    for (let i = 0; i < 260; i++) {
      const a = Math.random() * 6.283, b = Math.random() * 1.4, v = 4 + Math.random() * 18;
      const feu = Math.random() < 0.55;
      this.fumee.emettre(this.p.x, this.p.y + 1, this.p.z, Math.cos(a) * Math.cos(b) * v, Math.sin(b) * v + 2, Math.sin(a) * Math.cos(b) * v,
        feu ? [1, 0.45 + Math.random() * 0.3, 0.1] : [0.25, 0.24, 0.22]);
    }
    if (this.son) this.son.explosion();
    if (this.surCrash) this.surCrash(raison);
  }
  // fumée qui monte du lieu de l'accident ; renvoie true tant que l'appareil est hors service
  majCrash(dt) {
    if (!this.crash) return false;
    this.crash -= dt;
    if (Math.random() < 0.6) this.fumee.emettre(this.p.x + (Math.random() - 0.5) * 4, this.p.y + 1, this.p.z + (Math.random() - 0.5) * 4, 0, 3 + Math.random() * 3, 0, [0.2, 0.2, 0.2]);
    this.fumee.maj(dt);
    if (this.son) this.son.maj({ actif: this.actif, turbine: 0, fTurbine: 100, grondement: 0, pc: 0, rotor: 0, pales: 1, vent: 0 });
    if (this.crash <= 0) { this.crash = 0; this.objet.visible = true; this.relancer(); }
    return true;
  }
  // caméra : poursuite ou poste de pilotage
  camera(cam, dt, regard = 0, tangage = 0) {
    const { av, haut } = this.axes();
    if (this.vue === 0 || this.crash) {
      const off = this.decalage().clone();
      const qv = this.suiviCamera().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-tangage * 0.8, regard, 0, "YXZ")));
      const cible = this.p.clone().add(off.applyQuaternion(qv));
      const s = this.monde.marche(cible.x, -cible.z);
      if (!Number.isNaN(s)) cible.y = Math.max(cible.y, s + 1.5);
      const k = this.camInit ? 1 - Math.exp(-dt * 9) : 1;
      this.camPos.lerp(cible, k); this.camInit = true;
      this.camHaut.lerp(this.hautCamera(haut), 1 - Math.exp(-dt * 4)).normalize();
      cam.position.copy(this.camPos);
      cam.up.copy(this.camHaut);
      cam.lookAt(this.p.clone().addScaledVector(av, this.viseeAvant));
      cam.up.set(0, 1, 0);
    } else {
      cam.position.copy(this.p).add(this.oeil().applyQuaternion(this.q));
      cam.quaternion.copy(this.q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(tangage * 0.6, regard, 0, "YXZ")));
    }
  }
  touche(code) {
    if (code === "KeyX") { this.vue = (this.vue + 1) % 2; this.camInit = false; }
  }
  hauteurSol() { const s = this.monde.marche(this.p.x, -this.p.z); return Number.isNaN(s) ? NaN : this.p.y - s; }
}

// ------------------------------------------------------------------ avion de chasse
const AVION = { masse: 14000, S: 45.7, secMax: 100000, pcMax: 150000, train: 1.75 };

export class Avion extends Aeronef {
  constructor(scene, monde) {
    super(scene, monde);
    const M = construireAvion();
    this.objet = M.avion; this.train = M.train; this.flammes = M.flammes;
    this.objet.visible = false; scene.add(this.objet);
    this.viseeAvant = 40;
    this.gaz = 0.6; this.regime = 0.6; this.trainSorti = false; this.trainAnim = 0;
    this.w = V3();          // vitesses de rotation (tangage, lacet, roulis) dans le repère de l'avion
    this.nz = 1;
  }
  decalage() { return V3(0, 3.6, 19); }
  suiviCamera() { return this.q.clone(); }
  hautCamera(haut) { return haut.clone().lerp(V3(0, 1, 0), 0.3); }
  oeil() { return V3(0, 1.0, -3.9); }

  // départ : en vol à 500 m au-dessus du sol, 600 km/h, ou posé (train sorti) si auSol
  placer(x, y, cap, auSol = false) {
    let s = this.monde.marche(x, y); if (Number.isNaN(s)) s = 50;
    this.orienter(cap);
    this.w.set(0, 0, 0); this.crash = 0; this.nz = 1; this.gammaRef = undefined;
    if (auSol) {
      this.p.set(x, s + AVION.train, -y); this.v.set(0, 0, 0); this.auSol = true; this.trainSorti = true; this.trainAnim = 1; this.gaz = 0; this.regime = 0.1;
    } else {
      this.p.set(x, s + 500, -y); this.v.copy(this.axes().av).multiplyScalar(165); this.auSol = false; this.trainSorti = false; this.trainAnim = 0; this.gaz = 0.6; this.regime = 0.6;
    }
    this.depart = { x, y, cap };
    this.camInit = false;
  }
  relancer() { const a = this.angles(); this.placer(this.x, this.y, a.cap, false); }
  touche(code) {
    super.touche(code);
    if (code === "KeyG" && !this.auSol) { this.trainSorti = !this.trainSorti; if (this.surInfo) this.surInfo(this.trainSorti ? "Train sorti" : "Train rentré"); }
  }
  molette(d) { this.gaz = THREE.MathUtils.clamp(this.gaz - d * 0.0006, 0, 1); }

  maj(dt, T) {
    if (this.majCrash(dt)) return this.dessiner(dt);
    const A = AVION, m = A.masse;
    const pull = (T.has("KeyS") || T.has("ArrowDown") ? 1 : 0) - (T.has("KeyW") || T.has("KeyZ") || T.has("ArrowUp") ? 1 : 0) || -(T.av || 0);
    const roul = (T.has("KeyD") || T.has("ArrowRight") ? 1 : 0) - (T.has("KeyA") || T.has("ArrowLeft") ? 1 : 0) || T.dir || 0;
    const lac = (T.has("KeyE") ? 1 : 0) - (T.has("KeyQ") ? 1 : 0);
    const plus = T.has("ShiftLeft") || T.has("ShiftRight"), moins = T.has("Space");
    this.gaz = THREE.MathUtils.clamp(this.gaz + ((plus ? 1 : 0) - (moins ? 1 : 0)) * dt * 0.45, 0, 1);
    this.regime += (this.gaz - this.regime) * (1 - Math.exp(-dt / (this.gaz > this.regime ? 1.1 : 0.7)));
    const pc = this.regime > 0.9 ? (this.regime - 0.9) / 0.1 : 0;
    const poussee = this.regime <= 0.9 ? (A.secMax * this.regime) / 0.9 : A.secMax + (A.pcMax - A.secMax) * pc;
    this.trainAnim = THREE.MathUtils.clamp(this.trainAnim + (this.trainSorti ? dt : -dt) / 2.5, 0, 1);
    const N = 4, h = dt / N;
    let alpha = 0, nzMax = 0;
    for (let i = 0; i < N; i++) {
      const { av, haut, dr } = this.axes();
      const V = this.v.length(), rho = 1.225 * Math.exp(-Math.max(this.p.y, 0) / 9000), qd = 0.5 * rho * V * V;
      const vf = this.v.dot(av), vu = this.v.dot(haut), vr = this.v.dot(dr);
      alpha = Math.atan2(-vu, Math.max(vf, 1)); const beta = Math.atan2(vr, Math.max(vf, 1));
      const a = Math.abs(alpha);
      let cl = a < 0.52 ? 3.1 * a : Math.max(0.35, 1.61 - (a - 0.52) * 2.2);
      cl *= Math.sign(alpha);
      const M = V / 340;
      const onde = M < 0.9 ? 0 : M < 1.1 ? 0.045 * (M - 0.9) / 0.2 : 0.045 * Math.max(0.5, 1 - (M - 1.1) * 0.5);
      const cd = 0.021 + 0.17 * cl * cl + onde + 0.03 * this.trainAnim + (this.auSol && moins && this.gaz === 0 ? 0.08 : 0);
      const F = av.clone().multiplyScalar(poussee);
      if (V > 1) {
        const vn = this.v.clone().divideScalar(V);
        const ld = new THREE.Vector3().crossVectors(dr, vn).normalize();
        F.addScaledVector(ld, qd * A.S * cl);
        F.addScaledVector(vn, -qd * A.S * cd);
        F.addScaledVector(dr, -qd * A.S * 0.5 * Math.sin(beta));
        nzMax = Math.max(nzMax, (qd * A.S * cl) / (m * G));
      }
      F.y -= m * G;
      // au sol : réaction, roulement, freins, pas de glissement latéral
      let portee = false;
      if (this.auSol) {
        portee = F.y > 0.05 * m * G;          // la portance dépasse le poids : on peut décoller
        if (F.y < 0) F.y = 0;
        const frein = (moins && this.gaz === 0 ? 7 : 0.25) * m;
        const vh = this.v.dot(av);
        if (Math.abs(vh) > 0.05) F.addScaledVector(av, -Math.sign(vh) * Math.min(frein, (Math.abs(vh) * m) / h));
        this.v.addScaledVector(dr, -this.v.dot(dr) * Math.min(1, h * 12));
      }
      this.v.addScaledVector(F, h / m);
      if (this.auSol && this.v.y < 0) this.v.y = 0;
      this.p.addScaledVector(this.v, h);
      // commandes de vol électriques : vitesses de rotation visées, limites de g et d'incidence
      const eff = THREE.MathUtils.clamp(qd / 9000, 0.06, 1);
      const wMax = Math.min(0.6, (9 * G) / Math.max(V, 30));
      let cmd = pull;
      if (alpha > 0.5 && cmd > 0) cmd *= Math.max(0, 1 - (alpha - 0.5) * 8);
      let wp = cmd > 0 ? cmd * wMax : cmd * wMax * 0.5;
      // manche au neutre : les commandes de vol tiennent la pente de la trajectoire (vol à 1 g corrigé)
      const gamma = Math.asin(THREE.MathUtils.clamp(this.v.y / Math.max(V, 1), -1, 1));
      if (cmd || this.auSol || this.gammaRef === undefined) this.gammaRef = gamma;
      else wp += THREE.MathUtils.clamp(2.5 * (this.gammaRef - gamma), -0.35, 0.35) * (Math.abs(haut.y) < 0.2 ? 0 : haut.y) * eff;
      wp += -alpha * (1 - eff) * 1.2;                      // décroché : le nez retombe vers la trajectoire
      let wy = lac * 0.3 + beta * 2.5 * eff;              // effet girouette
      let wr = roul * 4.0;
      if (this.auSol) {
        const vSol = Math.abs(this.v.dot(av));
        wy = (lac + roul) * Math.min(vSol, 20) / 20 * 0.5; wr = 0;
        if (vSol < 55) wp = Math.min(wp, 0);
      }
      const k = Math.min(1, h * (2 + 10 * eff));
      this.w.x += (wp - this.w.x) * k; this.w.y += (-wy - this.w.y) * k; this.w.z += (-wr - this.w.z) * Math.min(1, h * (3 + 12 * eff));
      this.q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(this.w.x * h, this.w.y * h, this.w.z * h, "XYZ"))).normalize();
      // contact avec le sol
      const s = this.sol(this.p.x, -this.p.z);
      if (!Number.isNaN(s)) {
        const roues = this.p.y - A.train;
        const ang = this.angles();
        if (this.auSol) {
          if (s - roues > 1.2) { this.ecraser("Collision"); return this.dessiner(dt); }
          this.p.y = s + A.train;
          if (ang.assiette < 0) this.orienter(ang.cap, 0, 0);
          else this.orienter(ang.cap, Math.min(ang.assiette, 0.24), 0);
          if (portee && this.v.length() > 55) { this.auSol = false; this.v.y = Math.max(this.v.y, 1); }    // décollage
          else this.v.y = 0;
        } else if (roues < s) {
          const posable = this.trainAnim > 0.95 && this.v.y > -5 && Math.abs(ang.roulis) < 0.3 && ang.assiette > -0.08 && ang.assiette < 0.38 && s - roues < 1.2;
          if (!posable) { this.ecraser(this.trainAnim < 0.95 ? "Atterrissage train rentré" : "Crash"); return this.dessiner(dt); }
          this.auSol = true; this.p.y = s + A.train; this.v.y = 0; this.w.set(0, 0, 0);
          if (this.surInfo) this.surInfo("Posé !");
        }
      }
    }
    this.nz = nzMax; this.alpha = alpha; this.pc = pc;
    if (this.monde.dedansBatiment(this.x, this.y, this.p.y - 1) || this.dansArbre(this.x, this.y, this.p.y - 1, 3.5)) this.ecraser("Collision");
    // traînées de condensation en bout d'aile sous forte charge
    if (nzMax > 5 && !this.auSol) {
      const { dr, av } = this.axes();
      for (const s of [-1, 1]) { const b = this.p.clone().addScaledVector(dr, s * 5.4).addScaledVector(av, -4); this.fumee.emettre(b.x, b.y, b.z, 0, 0, 0, [0.95, 0.96, 1]); }
    }
    this.fumee.maj(dt);
    const V = this.v.length();
    if (this.son) this.son.maj({
      actif: this.actif, turbine: 0.3 + 0.7 * this.regime, fTurbine: 900 + this.regime * 3600, grondement: 0.15 + this.regime * 0.6 + Math.min(V / 500, 0.3),
      pc, rotor: 0, pales: 1, vent: V / 280,
    });
    this.dessiner(dt);
  }

  dessiner(dt) {
    this.objet.position.copy(this.p);
    this.objet.quaternion.copy(this.q);
    this.train.visible = this.trainAnim > 0.02;
    this.train.scale.y = Math.max(0.05, this.trainAnim);
    this.train.position.y = (1 - this.trainAnim) * 0.9;
    const f = this.crash ? 0 : this.pc || 0;
    this.flammes.visible = f > 0.02;
    this.flammes.scale.set(0.7 + 0.3 * f, 0.4 + 0.8 * f * (0.9 + 0.2 * Math.random()), 0.7 + 0.3 * f);
    if (!this.actif) return;
    const a = this.angles(), V = this.v.length(), hs = this.hauteurSol();
    const lignes = [
      { t: `Poussée ${Math.round(this.regime * 100)} %${this.pc > 0 ? "  POSTCOMBUSTION" : ""}`, c: this.pc > 0 ? "#ffb050" : undefined },
      { t: `Facteur de charge ${(this.nz || 1).toFixed(1)} g   Incidence ${Math.round(((this.alpha || 0) * 180) / Math.PI)}°` },
      { t: `Train ${this.trainAnim > 0.95 ? "SORTI" : this.trainAnim > 0.02 ? "en mouvement" : "rentré"}${this.auSol ? " — au sol" : ""}` },
      { t: "Z/S piquer/cabrer · Q/D roulis · A/E lacet · Maj/Espace gaz · G train · X vue", c: "#bfe8c4" },
    ];
    let alerte = this.crash ? `${this.raison} !` : null;
    if (!alerte && !this.auSol && V < 70) alerte = "DÉCROCHAGE";
    else if (!alerte && !this.auSol && hs < 120 && this.v.y < -12 && this.trainAnim < 0.95) alerte = "TRAIN ! — SOL";
    else if (!alerte && !this.auSol && hs < 60 && this.v.y < -15) alerte = "REDRESSEZ";
    dessinerHud(this.hud, { assiette: a.assiette, roulis: a.roulis, cap: a.cap, vitesse: V, mach: V / 340, altitude: this.p.y, hauteur: hs, lignes, alerte, echelle: this.vue === 1 });
  }
}

// ------------------------------------------------------------------ hélicoptère
const HELICO = { masse: 7000, train: 1.75 };

export class Helico extends Aeronef {
  constructor(scene, monde) {
    super(scene, monde);
    const M = construireHelico();
    this.objet = M.helico; this.rotor = M.rotor; this.anticouple = M.anticouple; this.disque = M.disque;
    this.objet.visible = false; scene.add(this.objet);
    this.viseeAvant = 6;
    this.th = 0; this.ph = 0; this.lacet = 0; this.tours = 0; this.effort = 0;
  }
  decalage() { return V3(0, 5.5, 22); }
  suiviCamera() { return new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -this.lacet, 0)); }
  hautCamera() { return V3(0, 1, 0); }
  oeil() { return V3(0.5, 0.75, -3.7); }
  get cap() { return this.lacet; }

  placer(x, y, cap) {
    // posé au sol sur un point libre
    let s = this.sol(x, y); if (Number.isNaN(s)) s = 50;
    this.p.set(x, s + HELICO.train, -y); this.v.set(0, 0, 0);
    this.lacet = cap; this.th = 0; this.ph = 0; this.auSol = true; this.crash = 0;
    this.orienter(cap);
    this.camInit = false;
  }
  relancer() { this.placer(this.x, this.y, this.lacet); this.p.y += 150; this.auSol = false; }

  maj(dt, T) {
    if (this.majCrash(dt)) return this.dessiner(dt);
    const m = HELICO.masse;
    const avant = (T.has("KeyW") || T.has("KeyZ") || T.has("ArrowUp") ? 1 : 0) - (T.has("KeyS") || T.has("ArrowDown") ? 1 : 0) || T.av || 0;
    const cote = (T.has("KeyD") || T.has("ArrowRight") ? 1 : 0) - (T.has("KeyA") || T.has("ArrowLeft") ? 1 : 0) || T.dir || 0;
    const pal = (T.has("KeyE") ? 1 : 0) - (T.has("KeyQ") ? 1 : 0);
    const monte = T.has("ShiftLeft") || T.has("ShiftRight") ? 1 : 0, descend = T.has("Space") ? 1 : 0;
    // rotor : régime de vol dès que le pilote est à bord
    this.tours += ((this.actif ? 1 : 0) - this.tours) * (1 - Math.exp(-dt / 2.5));
    // vitesses dans le repère horizontal de l'appareil
    const fx = Math.sin(this.lacet), fz = -Math.cos(this.lacet);       // avant (three)
    const rx = Math.cos(this.lacet), rz = Math.sin(this.lacet);        // droite (three)
    const vAv = this.v.x * fx + this.v.z * fz, vDr = this.v.x * rx + this.v.z * rz;
    // cyclique : assiette visée ; lâché, l'appareil cabre pour freiner et revient au stationnaire
    let thC = -avant * 0.36, phC = cote * 0.42;
    if (!avant) thC = THREE.MathUtils.clamp(vAv * 0.025, -0.2, 0.25);
    if (!cote) phC = THREE.MathUtils.clamp(-vDr * 0.035, -0.25, 0.25);
    if (this.auSol) { thC = 0; phC = 0; }
    this.th += (thC - this.th) * (1 - Math.exp(-dt / 0.45));
    this.ph += (phC - this.ph) * (1 - Math.exp(-dt / 0.4));
    // palonnier, et virage coordonné en translation
    const V = Math.hypot(this.v.x, this.v.z);
    let wl = pal * 0.9;
    if (V > 12 && !this.auSol) wl += THREE.MathUtils.clamp((G * Math.tan(this.ph)) / V, -0.5, 0.5);
    if (this.auSol) wl *= 0.5;
    this.lacet += wl * dt;
    this.orienter(this.lacet, this.th, this.ph);
    // collectif : vitesse verticale visée (Maj monte, Espace descend, lâché = altitude tenue)
    const vzC = monte * 8 - descend * 6;
    const incl = Math.max(0.5, Math.cos(this.th) * Math.cos(this.ph));
    let T_ = (m * (G + 1.8 * (vzC - this.v.y))) / incl;
    if (this.auSol && !monte) T_ = 0.3 * m * G;
    T_ = THREE.MathUtils.clamp(T_, 0, 1.6 * m * G) * this.tours;
    this.effort = T_ / (m * G);
    const { haut } = this.axes();
    const F = haut.multiplyScalar(T_);
    F.x -= 4.8 * V * this.v.x; F.z -= 4.8 * V * this.v.z;
    F.y -= 60 * this.v.y * Math.abs(this.v.y) + m * G;
    F.addScaledVector(this.v, -m * 0.012);
    this.v.addScaledVector(F, dt / m);
    this.p.addScaledVector(this.v, dt);
    // sol, toits, arbres
    const s = this.sol(this.p.x, -this.p.z);
    if (!Number.isNaN(s)) {
      const roues = this.p.y - HELICO.train;
      if (roues < s) {
        if (s - roues > 1.0 && Math.hypot(this.v.x, this.v.z) > 3) { this.ecraser("Collision"); return this.dessiner(dt); }
        if (this.v.y < -6 || Math.abs(this.th) > 0.35 || Math.abs(this.ph) > 0.35) { this.ecraser("Atterrissage trop dur"); return this.dessiner(dt); }
        if (!this.auSol && this.surInfo) this.surInfo("Posé");
        this.p.y = s + HELICO.train; this.v.y = Math.max(this.v.y, 0); this.auSol = true;
        this.v.x *= Math.exp(-dt * 4); this.v.z *= Math.exp(-dt * 4);
      } else if (roues > s + 0.08) this.auSol = false;
    }
    if (this.dansArbre(this.x, this.y, this.p.y - 0.5, 4.5)) this.ecraser("Rotor dans les arbres");
    // souffle du rotor sur le sol
    const hs = this.hauteurSol();
    if (this.tours > 0.6 && hs < 25 && this.effort > 0.5) {
      const n = Math.ceil(3 * (1 - hs / 25));
      const col = this.monde.dansEau && this.monde.dansEau(this.x, this.y) ? [0.85, 0.9, 0.95] : [0.6, 0.55, 0.42];
      for (let i = 0; i < n; i++) {
        const a = Math.random() * 6.283, r = 3 + Math.random() * 6;
        this.fumee.emettre(this.p.x + Math.cos(a) * r, this.p.y - hs + 0.4, this.p.z + Math.sin(a) * r, Math.cos(a) * 9, 0.6, Math.sin(a) * 9, col);
      }
    }
    this.fumee.maj(dt);
    if (this.son) this.son.maj({
      actif: this.actif, turbine: 0.5 + 0.3 * this.tours, fTurbine: 2400 + this.tours * 1800 + this.effort * 300,
      grondement: 0.08 + 0.1 * this.effort, pc: 0, rotor: this.tours * (0.35 + 0.35 * Math.min(this.effort, 1.4)), pales: (this.tours * 265 * 4) / 60, vent: V / 90,
    });
    this.dessiner(dt);
  }

  dessiner(dt) {
    this.objet.position.copy(this.p);
    this.objet.quaternion.copy(this.q);
    this.rotor.rotation.y -= this.tours * 27.7 * dt * 0.35;     // tourne vite : on ralentit l'affichage pour éviter le stroboscope
    this.anticouple.rotation.x += this.tours * 30 * dt;
    this.disque.material.opacity = 0.18 * this.tours;
    if (!this.actif) return;
    const a = this.angles(), V = this.v.length(), hs = this.hauteurSol();
    const lignes = [
      { t: `Collectif ${Math.round(this.effort * 100)} %   Vario ${this.v.y >= 0 ? "+" : ""}${this.v.y.toFixed(1)} m/s` },
      { t: `Rotor ${Math.round(this.tours * 100)} %${this.auSol ? " — au sol" : ""}` },
      { t: "Z/S avancer/reculer · Q/D pencher · A/E pivoter · Maj monter · Espace descendre · X vue", c: "#bfe8c4" },
    ];
    let alerte = this.crash ? `${this.raison} !` : null;
    if (!alerte && !this.auSol && hs < 15 && this.v.y < -5) alerte = "VARIO — SOL";
    dessinerHud(this.hud, { assiette: a.assiette, roulis: a.roulis, cap: this.lacet, vitesse: V, altitude: this.p.y, hauteur: hs, lignes, alerte, echelle: this.vue === 1 });
  }
}
