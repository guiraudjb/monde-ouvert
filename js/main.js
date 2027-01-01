// Territoire continu (départements d'outils/territoire.py), chargé par secteurs de 20 km et par dalles d’1 km.
import { preparerSources } from "./sources.js";
import * as THREE from "../vendor/three.module.min.js";
import { etiquette, TEMPS } from "./monde.js";
import { EAU, SimEau } from "./eau.js";
import { Effets } from "./effets.js";
import { Q, cleQualite, qualiteSuivante, Ciel, Cadence, majDetail, TELE } from "./rendu.js";
import { Lumieres } from "./lumieres.js";
import { Pluie } from "./pluie.js";
import { Herbe } from "./herbe.js";
import { Dalles } from "./dalles.js";
import { Secteurs } from "./secteurs.js";
import { Vie } from "./vie.js";
import { cleTerroir } from "./terroir.js";
import { Radio } from "./radio.js";
import { ORIGINE, preparerOrigine, majOrigine } from "./origine.js";
import { Joueur, MODES } from "./joueur.js";
import { Voiture } from "./voiture.js";
import { Avion, Helico } from "./aeronefs.js";
import { GrandeCarte } from "./carte.js";
import { Manette } from "./manette.js";
import { EnLigne } from "./enligne.js";
import { Codes } from "./codes.js";
import { Cinema } from "./cinema.js";

const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
const statut = (t) => { const e = $("chargement-texte"); if (e) e.textContent = t; };
const BASE = "data/territoire/";

const renderer = new THREE.WebGLRenderer({ antialias: !Q.post && !Q.sansAA && !params.has("sansaa"), powerPreference: "high-performance" });
renderer.debug.checkShaderErrors = params.has("shaders");      // la vérification fait attendre la carte graphique : ?shaders pour la remettre
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
const cadence = new Cadence(renderer);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = !params.has("sansombre");
renderer.shadowMap.type = Q.rang ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;       // recalculées toutes les 1 à 3 images selon la qualité
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.3, 9000);
preparerOrigine(scene, camera);
addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  cadence.redimensionner();
  renderer.setSize(innerWidth, innerHeight);
});

// ---------------------------------------------------------------- ciel et lumière
const ciel = new Ciel(renderer, scene);
const effets = Q.post ? new Effets(renderer) : null;
scene.fog = new THREE.FogExp2(0xcfd9e0, Q.loin ? 0.00056 : 0.00034);
const hemi = new THREE.HemisphereLight(0xdfe9f3, 0x5a5a40, 1.1);
scene.add(hemi);
const soleil = new THREE.DirectionalLight(0xfff1d6, 2.2);
soleil.castShadow = true;
soleil.shadow.mapSize.set(Q.ombres, Q.ombres);
Object.assign(soleil.shadow.camera, { left: -Q.demiOmbre, right: Q.demiOmbre, top: Q.demiOmbre, bottom: -Q.demiOmbre, near: 100, far: 700 });
soleil.shadow.bias = -0.0003;
soleil.shadow.normalBias = (2.2 * Q.demiOmbre) / Q.ombres;       // un peu plus d'un texel : ni acné, ni ombre décollée
// L'ombre suit le regard, calée sur la grille de ses texels (pas de scintillement en marchant)
const _d = new THREE.Vector3(), _u = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Vector3();
let imageOmbre = 0;
function majOmbres() {
  if (imageOmbre++ % Q.ombresToutes) return;
  if (soleil.intensity < 0.01) return;        // la nuit, le soleil n'éclaire rien : ses ombres non plus
  const dir = soleil.userData.dir;
  camera.getWorldDirection(_d); _d.y = 0; _d.normalize();
  _c.copy(camera.position).addScaledVector(_d, Q.demiOmbre * 0.55);
  _u.set(0, 1, 0).cross(dir).normalize(); _v.crossVectors(dir, _u);
  const pas = (2 * Q.demiOmbre) / Q.ombres, cu = _c.dot(_u), cv = _c.dot(_v);
  _c.addScaledVector(_u, Math.round(cu / pas) * pas - cu).addScaledVector(_v, Math.round(cv / pas) * pas - cv);
  soleil.target.position.copy(_c); soleil.position.copy(_c).addScaledVector(dir, 400);
  renderer.shadowMap.needsUpdate = true;
}
scene.add(soleil, soleil.target);

let heure = Number(params.get("heure") || 14), lumieres = null, pluie = null;
let heureJour = 1;
function regleHeure() {
  const a = ((heure - 6) / 12) * Math.PI;
  const haut = Math.sin(a);
  const jour = THREE.MathUtils.clamp(haut * 3 + 0.2, 0, 1);
  soleil.userData.dir = new THREE.Vector3(-Math.cos(a), Math.max(haut, -0.2) * 1.1, 0.45).normalize();
  const chaud = 1 - THREE.MathUtils.clamp(haut * 2.2, 0, 1);
  // soleil franc et légèrement chaud ; la lumière du ciel vient de l'environnement (IBL) quand il est calculé
  // qualité économe : pas d'éclairage par l'environnement, donc ciel et sol renvoient davantage (ruelles à l'ombre)
  soleil.intensity = (Q.pbr ? 3.6 : 3.1) * jour * (1 - 0.35 * chaud);
  soleil.color.setRGB(1, 0.93 - 0.32 * chaud, 0.82 - 0.55 * chaud);
  hemi.intensity = Q.pbr ? 0.22 * jour + 0.1 : 0.3 + 2.6 * jour;
  const h1 = new THREE.Color(0x3f74b4).lerp(new THREE.Color(0x070d1d), 1 - jour);
  const b1 = new THREE.Color(0xc3d5e6).lerp(new THREE.Color(0xe9a066), chaud * jour * 0.75).lerp(new THREE.Color(0x232436), 1 - jour);
  if (pluie) pluie.ciel(jour, soleil, h1, b1);
  const U = ciel.u; U.couvert.value = pluie ? pluie.couvert : 0;
  U.haut.value.copy(h1); U.bas.value.copy(b1); U.solDir.value.copy(soleil.userData.dir); U.solCoul.value.copy(soleil.color); U.jour.value = jour;
  U.terre.value.setRGB(0.20, 0.18, 0.12).multiplyScalar(0.15 + 0.85 * jour);
  hemi.color.copy(b1); hemi.groundColor.setRGB(0.20, 0.18, 0.11);
  if (!Q.pbr) hemi.groundColor.lerp(new THREE.Color(0.40, 0.36, 0.28), jour);
  scene.fog.color.copy(b1);
  // nuit : clair de lune bleuté, et l'œil s'habitue (exposition plus forte)
  hemi.color.lerp(new THREE.Color(0x7088bb), 1 - jour); hemi.intensity += 0.95 * (1 - jour);
  renderer.toneMappingExposure = 0.95 + 0.75 * (1 - jour);
  ciel.environnement(); if (effets) effets.regler(heure, jour, chaud, pluie ? pluie.couvert : 0);
  if (lumieres) lumieres.regler(heure, jour); else heureJour = jour;
  EAU.soleilDir.value.copy(soleil.userData.dir); EAU.soleilCouleur.value.copy(soleil.color).multiplyScalar(jour);
  EAU.cielHaut.value.copy(h1); EAU.cielBas.value.copy(b1);
  $("heure").textContent = `${String(Math.floor(heure)).padStart(2, "0")} h ${String(Math.floor((heure % 1) * 60)).padStart(2, "0")}`;
}

// ---------------------------------------------------------------- données communes
statut("Chargement du territoire…");
const monde = await fetch(BASE + "monde.json", { cache: "no-cache" }).then((r) => r.json());
// tout le reste (eau, ponts, lieux, contours fins) arrive par secteurs de 20 km autour du joueur
preparerSources(BASE, monde);
const secteurs = new Secteurs(BASE, monde);
const dalles = new Dalles(scene, secteurs, BASE, renderer);
const communes = monde.communes.map(([nom, insee, e, population, x, y, x0, y0, x1, y1, nb, mh]) => (
  { nom, insee, dep: insee.slice(0, 2), epci: monde.epci[e], population, mairie: [x, y], _b: [x0, y0, x1, y1], nb, mh }));
const departements = new Map(monde.departements.map((d) => [d.code, d]));
$("nb-communes").textContent = communes.length.toLocaleString("fr-FR");
const nbLieux = communes.reduce((n, c) => n + c.nb, 0);
const communeMH = new Map(communes.flatMap((c) => (c.mh || []).map((r) => ["mh:" + r, c.insee])));   // lieux du carnet sans code commune
const contourDe = (c) => secteurs.contours.get(c.insee) || [];
let proches = [];       // communes à moins de 6 km, tenues à jour deux fois par seconde

// ---------------------------------------------------------------- carnet
const CLE = "pays-duras-lauzun-carnet-v1";
const carnet = JSON.parse(localStorage.getItem(CLE) || '{"communes":[],"lieux":[]}');
const communesVues = new Set(carnet.communes), lieuxVus = new Set(carnet.lieux);
const sauver = () => localStorage.setItem(CLE, JSON.stringify({ communes: [...communesVues], lieux: [...lieuxVus] }));

let depCarnet = "47";
function majCarnet() {
  $("compteur").textContent = `${communesVues.size} / ${communes.length} communes · ${lieuxVus.size} / ${nbLieux} lieux`;
  const vusPar = new Map();
  for (const id of lieuxVus) { const i = communeMH.get(id) || id.split(":")[0]; vusPar.set(i, (vusPar.get(i) || 0) + 1); }
  // liste du département où l'on est (35 000 communes en tout)
  const dep = departements.get(depCarnet), duDep = communes.filter((c) => c.dep === depCarnet);
  const tri = duDep.sort((a, b) => a.epci.localeCompare(b.epci) || a.nom.localeCompare(b.nom));
  let epci = "";
  $("liste").innerHTML = (dep ? `<li class="epci">${dep.nom} : ${duDep.filter((c) => communesVues.has(c.insee)).length} / ${duDep.length} communes</li>` : "") + tri.map((c) => {
    const v = vusPar.get(c.insee) || 0;
    const titre = c.epci !== epci ? `<li class="epci">${(epci = c.epci)}</li>` : "";
    return `${titre}<li class="${communesVues.has(c.insee) ? "ok" : ""}">${communesVues.has(c.insee) ? "✔" : "·"} ${c.nom} <span>${v}/${c.nb}</span></li>`;
  }).join("");
}
majCarnet();

let toastFin = 0;
function toast(t) { $("toast").textContent = t; $("toast").classList.add("vu"); toastFin = performance.now() + 3500; }

// ---------------------------------------------------------------- étiquettes (créées à proximité seulement)
const reperes = new THREE.Group();
scene.add(reperes);
const etiquettes = new Map(); // objet -> sprite
const objCommunes = new Map(communes.map((c) => [c.insee, { x: c.mairie[0], y: c.mairie[1] }]));
function majEtiquettes(x, y) {
  const voulus = new Set();
  const ajoute = (obj, texte, couleur, fond, taille, haut, portee) => {
    if (Math.abs(obj.x - x) > portee || Math.abs(obj.y - y) > portee) return;
    const z = dalles.hauteur(obj.x, obj.y);
    if (Number.isNaN(z)) return;
    voulus.add(obj);
    let sp = etiquettes.get(obj);
    if (!sp || sp.userData.couleur !== couleur) {
      if (sp) { reperes.remove(sp); sp.material.map.dispose(); sp.material.dispose(); }
      sp = etiquette(texte, couleur, fond, taille);
      sp.userData.couleur = couleur;
      sp.userData.loin = taille > 45;
      if (taille >= 90) sp.scale.multiplyScalar(2.2);
      etiquettes.set(obj, sp);
      reperes.add(sp);
    }
    sp.position.set(obj.x, z + haut, -obj.y);
  };
  for (const l of secteurs.lieux) ajoute(l, l.mh ? `${l.nom} · MH ${l.mh}` : l.nom, lieuxVus.has(l.id) ? "#bcd" : l.mh ? "#ffc8a0" : "#ffd75a", undefined, 40,
    l.type === "Culte chrétien" || l.mh ? 30 : 16, 700);
  for (const c of proches) ajoute(objCommunes.get(c.insee), c.nom, communesVues.has(c.insee) ? "#dfe8ee" : "#ffe9a0", "rgba(60,30,20,0.7)", 90, 80, 4500);
  for (const d of secteurs.lieuxDits) ajoute(d, d.nom, "#e8eef2", "rgba(40,50,40,0.55)", 56, 40, 1800);
  for (const [obj, sp] of etiquettes) if (!voulus.has(obj)) {
    reperes.remove(sp); sp.material.map.dispose(); sp.material.dispose(); etiquettes.delete(obj);
  }
}

// ---------------------------------------------------------------- commune et rue sous les pieds
function dansAnneau(x, y, r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
const communeEn = (x, y) => communes.find((c) => x > c._b[0] && x < c._b[2] && y > c._b[1] && y < c._b[3] && contourDe(c).some((a) => dansAnneau(x, y, a)));
// pays d'une dalle : commune qui la contient, sinon mairie la plus proche
dalles.pays = (x, y) => { let c = communeEn(x, y); if (!c) { let m = 1e12; for (const q of communes) { const d = (q.mairie[0] - x) ** 2 + (q.mairie[1] - y) ** 2; if (d < m) { m = d; c = q; } } } return c && c.dep === "64" && x + secteurs.ox < 388000 ? "64b" : c && (c.insee.startsWith("2A") || c.insee.startsWith("2B") ? c.insee.slice(0, 2) : c.dep); };
const PETITS = new Set(["de", "du", "des", "la", "le", "les", "et", "à", "au", "aux", "sur", "en"]);
const capitale = (s) => s.toLowerCase().split(" ").map((m, i) => {
  if (i > 0 && PETITS.has(m)) return m;
  const e = m.match(/^([dl]')(.*)$/);
  if (e) return (i === 0 ? e[1].toUpperCase() : e[1]) + e[2].charAt(0).toUpperCase() + e[2].slice(1);
  return m.charAt(0).toUpperCase() + m.slice(1);
}).join(" ");
function rueProche(x, y) {
  let meilleur = 18, nom = "";
  for (const r of dalles.ruesPres(x, y)) {
    if (!r.n) continue;
    for (let i = 0; i < r.p.length - 1; i++) {
      const [x1, y1] = r.p[i], [x2, y2] = r.p[i + 1];
      const dx = x2 - x1, dy = y2 - y1, L2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / L2));
      const d = Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
      if (d < meilleur) { meilleur = d; nom = r.n; }
    }
  }
  return nom;
}

// ---------------------------------------------------------------- joueur et départ
const joueur = new Joueur(camera, dalles);
Object.assign(dalles, { rendu: renderer, camera });
joueur.voiture = new Voiture(scene, joueur.mondeVoiture());
joueur.avion = new Avion(scene, joueur.mondeVoiture());
joueur.helico = new Helico(scene, joueur.mondeVoiture());
joueur.onInfo = (t) => toast(t);
const AIDES = { sousmarin: "Z/S/Q/D naviguer · Espace plonger, Maj remonter · clic tirer · molette arme · C fumigènes · X vue", avion: "Maj plus de gaz, Espace moins · S cabrer, Z piquer · Q/D virer", helico: "Z/S avancer, reculer · Q/D tourner · Maj monter, Espace descendre", tir: " · clic tirer · molette arme · C leurres", navire: "Z/S avancer, reculer · Q/D barre · souris viser · clic tirer · clic droit lunette · molette arme · C fumigènes · X vue", char: "Z/S avancer, reculer · Q/D pivoter · souris viser · clic tirer · clic droit lunette · molette arme · C fumigènes · X vue", blinde: "Z/S avancer, reculer · Q/D tourner · souris viser · clic tirer · clic droit lunette · molette arme · C fumigènes · X vue", terre: "Z/S avancer, reculer · Q/D tourner · Espace freiner · X vue", surf: "Z ramer, Q/D diriger · dos à la vague, elle vous emporte · X vue", eau: "Z/S avancer, reculer · Q/D barre · X vue", ulm: "Maj gaz, Espace moins · S cabrer, Z piquer · Q/D virer · X vue", montgolfiere: "Maj chauffer, Espace descendre · le vent tourne avec l'altitude · X vue" };
joueur.onMode = (m) => toast(m === "vehicule" ? `Vous prenez ${MODES.vehicule.nom}` : m.startsWith("en_chute:") ? m.slice(9) : m === "en_bateau" ? "À l'eau : bateau de course !" : m === "en_moto" ? "Hors piste : moto de cross !" : m === "en_voiture" ? "Sur la route : voiture"
  : m === "boite_auto" ? "Boîte automatique" : m === "boite_manuelle" ? "Boîte manuelle"
  : `Mode : ${MODES[m].nom}${m === "voiture" ? (joueur.voiture.auto ? " (boîte auto, B)" : " (boîte manuelle, B)")
    : m === "avion" ? " — Maj/Espace gaz, G train" : m === "helico" ? " — Maj monter, Espace descendre" : ""}`);
// départ : plage centrale de Lacanau-Océan, face aux surfeurs (à l'ouest)
const depart = { x: -119988, y: 44420 };
const departX = Number(params.get("x") ?? depart.x), departY = Number(params.get("y") ?? depart.y);
joueur.allerA(departX, departY, Number(params.get("cap") ?? -Math.PI / 2));

// ---------------------------------------------------------------- cartes
const C = monde.carte;
function dessinerMini(ctx, taille, rayonM) {
  ctx.save();
  ctx.fillStyle = "#26302a"; ctx.fillRect(0, 0, taille, taille);
  const cx = joueur.x, cy = joueur.y, ech = taille / (2 * rayonM);
  const ver = (x, y) => [(x - cx) * ech + taille / 2, (cy - y) * ech + taille / 2];
  const X0 = cx - rayonM, X1 = cx + rayonM, Y0 = cy - rayonM, Y1 = cy + rayonM;
  grandeCarte.dessinerFond(ctx, ver, ech, [X0, Y0, X1, Y1], true);
  ctx.lineWidth = 1;
  for (const c of communes) {
    if (c._b[2] < X0 || c._b[0] > X1 || c._b[3] < Y0 || c._b[1] > Y1) continue;
    ctx.strokeStyle = c.epci.includes("Duras") ? "rgba(255,210,120,.8)" : "rgba(150,210,255,.8)";
    for (const a of contourDe(c)) {
      ctx.beginPath();
      a.forEach(([x, y], k) => { const [px, py] = ver(x, y); k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
      ctx.closePath(); ctx.stroke();
    }
    const [px, py] = ver(c.mairie[0], c.mairie[1]);
    ctx.fillStyle = communesVues.has(c.insee) ? "#9ab" : "#ffd75a";
    ctx.beginPath(); ctx.arc(px, py, 3.5, 0, 7); ctx.fill();
  }
  for (const l of secteurs.lieux) {
    if (l.x < X0 || l.x > X1 || l.y < Y0 || l.y > Y1) continue;
    const [px, py] = ver(l.x, l.y);
    ctx.fillStyle = lieuxVus.has(l.id) ? "#9ab" : "#ffd75a";
    ctx.beginPath(); ctx.arc(px, py, 2.5, 0, 7); ctx.fill();
  }
  if (grandeCarte.soins) grandeCarte.soins.dessiner(ctx, ver, [X0, Y0, X1, Y1], 5);
  if (grandeCarte.enLigne) grandeCarte.enLigne.dessiner(ctx, ver, [X0, Y0, X1, Y1], 5);
  if (vie.incidents) vie.incidents.armee.dessiner(ctx, ver, 4);
  const [jx, jy] = ver(joueur.x, joueur.y);
  ctx.translate(jx, jy); ctx.rotate(joueur.cap);
  ctx.fillStyle = "#e33"; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 1; ctx.stroke();
  ctx.restore();
}
const mini = $("mini").getContext("2d");
const grandeCarte = new GrandeCarte({
  canvas: $("grande"), carte: C, base: BASE, communes, departements: monde.departements, secteurs, joueur, dalles,
  vus: { communes: communesVues, lieux: lieuxVus },
  surAller: (x, y) => {
    const k = dalles.cle(x, y), detail = dalles.existe.has(k);
    if (!detail && !secteurs.socle.has(k)) { toast("Cette zone n'est pas encore préparée (ou hors du territoire)"); return; }
    if (!detail) toast("Zone sans détail pour l'instant : relief et photo seulement");
    joueur.allerA(x, y);
    fermerCarte();
    capturer();
  },
});
function fermerCarte() { $("carte").classList.remove("vu"); grandeCarte.fermer(); }

// ---------------------------------------------------------------- interface
const aide = $("aide");
if (TELE || params.has("tele")) document.body.classList.add("tele");
// capture de la souris : inutile à la manette, et absente de certains navigateurs de télévision
function capturer() {
  if (manette.active) return;
  if (!document.body.requestPointerLock) { aide.classList.remove("vu"); return; }
  const r = document.body.requestPointerLock(); if (r && r.catch) r.catch(() => {});
}
aide.addEventListener("click", capturer);
document.addEventListener("pointerlockchange", () => {
  aide.classList.toggle("vu", document.pointerLockElement !== document.body && !$("carte").classList.contains("vu") && !(vie.enLigne && vie.enLigne.ouvert) && !(vie.codes && vie.codes.ouvert));
});
addEventListener("keydown", (e) => {
  if ((e.code === "Enter" || e.keyCode === 13) && aide.classList.contains("vu") && !joueur.attente) { aide.classList.remove("vu"); capturer(); }      // touche OK d'une télécommande
  if (e.code === "KeyM") {
    const vu = $("carte").classList.toggle("vu");
    if (vu) { joueur.touches && joueur.touches.clear(); if (document.exitPointerLock) document.exitPointerLock(); grandeCarte.ouvrir(); }
    else { grandeCarte.fermer(); capturer(); }
  }
  if (e.code === "KeyP" && e.shiftKey) toast(pluie.basculer() ? "La pluie arrive" : "La pluie s'arrête, la route sèche peu à peu"); else if (e.code === "KeyP") { heure = (heure + 0.5) % 24; regleHeure(); }
  if (e.code === "KeyO") { heure = (heure + 23.5) % 24; regleHeure(); }
  if (e.code === "KeyK") {        // niveau de qualité suivant : le jeu se recharge à la même place
    qualiteSuivante();
    const u = new URL(location.href);
    u.searchParams.delete("qualite"); u.searchParams.set("x", joueur.x.toFixed(1)); u.searchParams.set("y", joueur.y.toFixed(1)); u.searchParams.set("cap", joueur.cap.toFixed(2)); u.searchParams.set("heure", heure);
    location.href = u;
  }
  if (e.code === "Backspace" && !joueur.enCourse && !enLigne.ouvert) {      // véhicule coincé ou retourné : retour sur la route la plus proche
    e.preventDefault(); if (joueur.mode === "voiture") joueur.voiture.remettreSurRoute(); else if (joueur.mode === "vehicule" && joueur.vehicule.f.milieu !== "eau") joueur.vehicule.sortirDuMur(true);
  }
  if (e.code === "KeyN") {
    const reste = communes.filter((c) => !communesVues.has(c.insee));
    if (reste.length) {
      const d = (c) => Math.hypot(c.mairie[0] - joueur.x, c.mairie[1] - joueur.y);
      const c = reste.sort((a, b) => d(a) - d(b))[0];
      const cap = (Math.atan2(c.mairie[0] - joueur.x, c.mairie[1] - joueur.y) * 180) / Math.PI;
      const dir = ["nord", "nord-est", "est", "sud-est", "sud", "sud-ouest", "ouest", "nord-ouest"][Math.round(((cap + 360) % 360) / 45) % 8];
      toast(`À découvrir : ${c.nom}, ${(d(c) / 1000).toFixed(1)} km au ${dir}`);
    }
  }
});
regleHeure();

// ---------------------------------------------------------------- boucle
// simulation d'ondes autour du joueur : sillage quand on avance dans l'eau, quelques gobages de poissons
const simEau = new SimEau(128, 32);
let gobage = 0, ancien = null;
function majEau(dt) {
  const x = joueur.x, y = joueur.y;
  if (joueur.dansEau && ancien) {
    const v = Math.hypot(x - ancien[0], y - ancien[1]) / Math.max(dt, 1e-3);
    if (v > 0.2) simEau.impulsion(x, -y, Math.min(v, 8) * 0.09, joueur.mode === "voiture" ? 1.4 : 0.6);
  }
  ancien = [x, y];
  gobage -= dt;
  if (gobage < 0) {
    gobage = 0.4 + Math.random() * 1.2;
    const a = Math.random() * 6.283, r = 3 + Math.random() * 11;
    if (dalles.dansEau(x + Math.cos(a) * r, y + Math.sin(a) * r)) simEau.impulsion(x + Math.cos(a) * r, -(y + Math.sin(a) * r), 0.3, 0.35);
  }
  simEau.maj(dt, x, -y);
}
window.__simEau = simEau;

const horloge = new THREE.Clock(), tailleVue = new THREE.Vector2();
const herbe = new Herbe(scene, dalles);
const vie = new Vie({ scene, dalles, secteurs, joueur, camera, infos: { communeEn, communes: () => communes, proches: () => proches, rue: (x, y) => capitale(rueProche(x, y)), toast, heure: () => heure } });
grandeCarte.soins = vie.soins; grandeCarte.commerces = vie.enseignes;
const enLigne = new EnLigne({ scene, joueur, vie, toast });
grandeCarte.enLigne = vie.enLigne = enLigne;
const codes = new Codes({ joueur, vie, toast });
vie.codes = codes; codes.viderCarnet = () => { communesVues.clear(); lieuxVus.clear(); sauver(); majCarnet(); toast("Carnet remis à zéro"); };
codes.auFermer = () => capturer();
const manette = new Manette({ codes, enLigne, joueur, vie, carte: grandeCarte, aide: $("aide"), toast, surCarte: () => dispatchEvent(new KeyboardEvent("keydown", { code: "KeyM" })) });
vie.manette = manette;
const cinema = vie.cinema = new Cinema({ joueur, vie, camera, avant: () => { if ($("carte").classList.contains("vu")) { fermerCarte(); capturer(); } manette.relacher(); } });
let boutonA = true;
function manetteCinema() {       // pendant une cinématique, la manette ne sert qu'à passer
  const p = manette.pad(), a = !!p && manette.valeur(p, "A", manette.reglages[p.id]) > 0.5;
  if (a && !boutonA) cinema.passer(); boutonA = a; manette.attendre = true;
}
const radio = new Radio(joueur, toast, () => vie.terroir && cleTerroir(vie.terroir));
pluie = new Pluie({ scene, camera, dalles, joueur, change: regleHeure }); const BRUME = scene.fog.density; if (params.has("pluie")) pluie.poser();
lumieres = new Lumieres({ scene, camera, dalles, joueur, vie }); lumieres.rendu = renderer; lumieres.regler(heure, heureJour);
let acc = 0, premier = true;
function boucle() {
  const reel = horloge.getDelta(), dt = Math.min(reel, 0.05) * cinema.vitesse;
  TEMPS.value += dt;
  EAU.temps.value += dt;
  majEau(dt);
  secteurs.maj(joueur.x, joueur.y);
  dalles.patient = !!joueur.attente;
  dalles.maj(joueur.x, joueur.y);
  dalles.mer.maj(dt, camera.position.x, -camera.position.z, camera.position.y);
  if (cinema.actif) manetteCinema(); else { boutonA = true; manette.maj(dt); }
  codes.maj(dt);
  dalles.aAltitude(joueur.z, () => joueur.maj(dt));
  if (joueur.vehicule) joueur.vehicule.aide = ((V) => AIDES[V.type] || (V.tourelle ? (V.f.milieu === "eau" ? AIDES.navire : AIDES.blinde) : V.f.vol ? AIDES[V.f.vol] + (joueur.arme ? AIDES.tir : "") + " · X vue" : AIDES[V.milieu]))(joueur.vehicule);
  dalles.aAltitude(joueur.z + 3, () => enLigne.maj(dt));
  dalles.aAltitude(joueur.z, () => vie.maj(dt));
  radio.maj(dt);
  cinema.maj(reel);
  // vue imposée (contrôle visuel) : window.__vue = { x, y, z, cx, cy, cz } dans le repère du jeu
  if (window.__vue) { const v = window.__vue; camera.position.set(v.x, v.z, -v.y); camera.lookAt(v.cx, v.cz, -v.cy); }
  if (premier && !joueur.attente) {
    premier = false;
    $("chargement").remove();
    aide.classList.add("vu");
  }
  if (majOrigine(scene, camera, dalles.groupes())) imageOmbre = 0;      // ombres refaites dans la même image
  EAU.simZone.value.x = simEau.cx - ORIGINE.x; EAU.simZone.value.y = simEau.cz - ORIGINE.z;
  majOmbres();
  ciel.dome.position.copy(camera.position); ciel.u.temps.value = TEMPS.value;
  if (imageOmbre % 6 === 1) majDetail(camera);
  herbe.maj(camera.position.x, -camera.position.z, camera.position.y - (dalles.hauteur(camera.position.x, -camera.position.z) || 0) < 25 && joueur.mode !== "avion");
  // découvertes (pas en vol)
  if (joueur.mode !== "vol" && joueur.mode !== "avion" && !joueur.attente) {
    for (const c of proches) {
      if (!communesVues.has(c.insee) && Math.hypot(c.mairie[0] - joueur.x, c.mairie[1] - joueur.y) < 150) {
        communesVues.add(c.insee); sauver(); majCarnet();
        toast(`Bienvenue à ${c.nom} ! (${communesVues.size}/${communes.length})`);
      }
    }
    for (const l of secteurs.lieux) {
      if (lieuxVus.has(l.id)) continue;
      if (Math.hypot(l.x - joueur.x, l.y - joueur.y) < (l.type === "Stade" ? 45 : 25)) {
        lieuxVus.add(l.id); sauver(); majCarnet();
        toast(`Découvert : ${l.nom}`);
      }
    }
  }
  for (const sp of reperes.children) {
    const d = sp.position.distanceTo(camera.position);
    sp.visible = sp.userData.loin ? d > 200 : d < 450;
  }
  pluie.maj(dt, TEMPS.value, ciel.u.haut.value, ciel.u.bas.value); scene.fog.density = BRUME * (1 + 2.2 * pluie.couvert);
  lumieres.maj(dt);
  if (performance.now() > toastFin) $("toast").classList.remove("vu");
  if (effets) effets.rendre(scene, camera, soleil); else renderer.render(scene, camera);
  vie.armes.jour = ciel.u.jour.value;
  vie.armes.mains.cacher = !!window.__vue || !!cinema.actif; vie.armes.mains.dessiner(renderer, renderer.getSize(tailleVue));
  cadence.image(!joueur.attente && document.visibilityState === "visible" && !dalles.file.length);
  acc += dt;
  if (acc > 0.5) {
    proches = communes.filter((c) => Math.abs(c.mairie[0] - joueur.x) < 6000 && Math.abs(c.mairie[1] - joueur.y) < 6000);
    majEtiquettes(joueur.x, joueur.y);
    const c = communeEn(joueur.x, joueur.y);
    $("commune").textContent = c ? c.nom : "hors du territoire";
    if (c && c.dep !== depCarnet) { depCarnet = c.dep; majCarnet(); toast(`Département : ${departements.get(c.dep).nom}`); }
    const rue = capitale(rueProche(joueur.x, joueur.y));
    const eng = joueur.engin();
    $("rue").textContent = eng && eng.f && eng.milieu !== "air" ? `${rue || eng.f.nom} — ${Math.round(Math.abs(eng.u) * 3.6)} km/h` : eng ? `${MODES[joueur.mode].nom} — ${Math.round(eng.v.length() * 3.6)} km/h, ${Math.max(0, Math.round(eng.hauteurSol() || 0))} m sol`
      : joueur.mode === "vol"
      ? `en vol — ${Math.round(joueur.z - (dalles.hauteur(joueur.x, joueur.y) || 0))} m au-dessus du sol`
      : joueur.mode === "voiture" ? `${rue || "hors des routes"} — ${Math.round(Math.abs(joueur.vitesse) * 3.6)} km/h`
      : rue || "hors des rues";
    $("ips").textContent = `${Math.round(cadence.ips)} i/s · qualité ${Q.nom} (K) · alt. ${Math.round(joueur.z)} m · dalles ${dalles.stats.niveau0}+${dalles.stats.niveau1}${joueur.attente ? " · chargement…" : ""}`;
    acc = 0;
    dessinerMini(mini, 180, 1200);
  }
  requestAnimationFrame(boucle);
}
boucle();
enLigne.auFermer = () => capturer();
window.__jeu = { lumieres, pluie, cinema, codes, enLigne, manette, vie, radio, ORIGINE, effets, cadence, ciel, soleil, herbe, qualite: cleQualite, joueur, dalles, scene, camera, renderer, communes, secteurs, grandeCarte };
