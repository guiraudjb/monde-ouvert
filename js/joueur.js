// Déplacement : à pied, en voiture ou en vol, sur le sol LiDAR des dalles chargées.
// monde : { marche(x, y) -> altitude (sol ou pont) ou NaN si la dalle n'est pas chargée, batimentsPres(x, y) -> [{ r, faite, minx… }] }
import * as THREE from "../vendor/three.module.min.js";

const FREIN = new Set(["Space"]);      // sur la grille de départ d'une course
const RAYON = 0.35, GRAVITE = 22;
export const MODES = {
  pied: { nom: "à pied", v: 2.8, vite: 7, yeux: 1.65 },
  voiture: { nom: "en voiture", v: 14, vite: 25, yeux: 1.25 },
  vol: { nom: "en vol", v: 25, vite: 90, yeux: 1.65 },
  avion: { nom: "en avion de chasse", v: 0, vite: 0, yeux: 0 },
  helico: { nom: "en hélicoptère", v: 0, vite: 0, yeux: 0 },
  vehicule: { nom: "au volant", v: 0, vite: 0, yeux: 1.5 },      // véhicule emprunté (vie.js), nom mis à jour
};

export class Joueur {
  constructor(camera, monde) {
    this.camera = camera;
    this.monde = monde;
    this.x = 0; this.y = 0; this.z = 0; // z = altitude des pieds
    this.vz = 0; this.auSol = true;
    this.cap = 0; this.tangage = 0;     // cap 0 = nord
    this.mode = "pied";
    this.vitesse = 0;                   // voiture : vitesse courante (inertie)
    this.touches = new Set();
    this.attente = null;                // téléportation en attente du chargement
    addEventListener("keydown", (e) => {
      this.touches.add(e.code);
      if (e.code === "KeyF") this.changerMode(this.mode === "vol" ? "pied" : "vol");
      if (e.code === "KeyV") this.changerMode(this.mode === "voiture" ? "pied" : "voiture");
      if (e.code === "KeyR" && !e.shiftKey && this.avion) this.changerMode(this.mode === "avion" ? "pied" : "avion");
      if (e.code === "KeyH" && this.helico) this.changerMode(this.mode === "helico" ? "pied" : "helico");
      if (this.engin()) this.engin().touche(e.code);
      if (e.code === "Space" && this.mode === "pied" && this.auSol) { this.vz = 6; this.auSol = false; }
      if (this.mode === "voiture" && this.voiture) this.voiture.touche(e.code);
    });
    addEventListener("keyup", (e) => this.touches.delete(e.code));
    addEventListener("wheel", (e) => { if (this.mode === "avion" && this.avion) this.avion.molette(e.deltaY); }, { passive: true });
    addEventListener("blur", () => this.touches.clear());
    addEventListener("mousemove", (e) => {
      if (document.pointerLockElement !== document.body) return;
      const E = this.engin();
      if (E && E.tourelle) {                            // la souris vise, la caisse suit le clavier
        const k = 0.0022 * (this.finesse || 1); E.visAz += e.movementX * k; E.visEl = Math.max(-0.4, Math.min(1.1, E.visEl - e.movementY * k)); return;
      }
      if (this.mode === "voiture" || this.engin()) {   // en voiture ou en vol piloté, la souris fait seulement tourner le regard
        this.regard = Math.max(-2.6, Math.min(2.6, (this.regard || 0) + e.movementX * 0.003));
        this.dernierRegard = performance.now();
        this.tangage = Math.max(-0.6, Math.min(0.6, this.tangage - e.movementY * 0.0022));
        return;
      }
      const k = 0.0022 * (this.finesse || 1);          // plus fin à la lunette
      this.cap += e.movementX * k;
      this.tangage = Math.max(-1.45, Math.min(1.45, this.tangage - e.movementY * k));
    });
  }

  // aéronef piloté (ou null)
  engin() {
    return this.mode === "avion" ? this.avion : this.mode === "helico" ? this.helico : this.mode === "vehicule" ? this.vehicule : null;
  }
  // prendre les commandes d'un véhicule emprunté
  prendre(V) {
    if (this.enCourse) return this.changerMode("vehicule");
    if (this.mode !== "pied") this.changerMode("pied");
    this.vehicule = V; V.allumer(true);
    V.surInfo = (t) => this.onInfo && this.onInfo(t);
    this.regard = 0; this.tangage = 0; this.vz = 0; this.vitesse = 0;
    MODES.vehicule.nom = V.f.nom; this.mode = "vehicule";
    this.onMode && this.onMode("vehicule");
  }

  // altitude du toit le plus haut sous le point (-Infinity hors des bâtiments)
  toit(x, y) {
    let h = -Infinity;
    for (const b of this.monde.batimentsPres(x, y)) {
      if (b.faite <= h || x < b.minx || x > b.maxx || y < b.miny || y > b.maxy) continue;
      const r = b.r; let c = false;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [xi, yi] = r[i], [xj, yj] = r[j];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
      }
      if (c) h = b.faite;
    }
    return h;
  }

  // monde vu par la voiture
  mondeVoiture() {
    return {
      marche: (x, y) => this.monde.marche(x, y),
      aAltitude: (z, faire) => this.monde.aAltitude(z, faire),
      niveauEau: (x, y) => (this.monde.niveauEau ? this.monde.niveauEau(x, y) : NaN),
      dansEau: (x, y) => this.monde.dansEau && this.monde.dansEau(x, y),
      dansMer: (x, y) => this.monde.dansMer(x, y), mer: this.monde.mer,
      surface: (x, y) => this.monde.surface && this.monde.surface(x, y),
      dedansBatiment: (x, y, z) => this.dedans(x, y, 0, z),
      arbresPres: (x, y) => (this.monde.arbresPres ? this.monde.arbresPres(x, y) : []),
      toit: (x, y) => this.toit(x, y),
      horsPiste: (x, y) => this.enCourse && !!this.bornes && this.bornes(x, y),
      info: (t) => this.onInfo && this.onInfo(t),
      routePres: (x, y, r) => this.monde.routePres && this.monde.routePres(x, y, r),
      percuter: (x, y, cap, L, l, v, masse, moi) => {      // vitesse restante ; onCasse(élément, cap, vitesse, le joueur ?)
        const r = this.monde.percuter(x, y, cap, L, l, v, masse);
        for (const el of r.casses) if (this.onCasse) this.onCasse(el, cap, v, moi);
        return r.v;
      },
    };
  }

  changerMode(m) {
    if (this.enCourse && m !== "voiture") { if (this.onInfo) this.onInfo("Course en cours : pour abandonner, touche I"); return; }
    if (this.enCourse) return;
    if (this.enCombat && (m === "avion" || m === "helico" || m === "vol")) { if (this.onInfo) this.onInfo("Combat : à pied ou au volant seulement"); return; }
    // quitter un aéronef : posé, il reste garé ; en vol, on redescend au sol et il disparaît
    const E = this.engin();
    if (E && m !== this.mode) {
      E.allumer(false);
      if (E.auSol && !E.crash) {
        const c = E.cap;
        const [px, py] = E.sortie ? E.sortie() : [E.x - Math.cos(c) * 4, E.y + Math.sin(c) * 4];
        this.placer(px, py, c);
      } else { E.cacher(); this.placer(E.x, E.y, E.cap); }
      this.tangage = 0;
      if (this.mode === "vehicule") { this.vehicule = null; this.mode = "pied"; }
    }
    if (m === "avion" || m === "helico") {
      if (this.mode === "voiture") { this.changerMode("pied"); }
      const A = m === "avion" ? this.avion : this.helico;
      // on reprend l'appareil garé s'il est proche, sinon il vient à nous (l'avion arrive en vol)
      if (!A.objet.visible || Math.hypot(A.x - this.x, A.y - this.y) > 40) A.placer(this.x, this.y, this.cap);
      A.allumer(true);
      A.surInfo = (t) => this.onInfo && this.onInfo(t);
      A.surCrash = (r) => this.onInfo && this.onInfo(`${r} ! L'appareil repart dans 3 s`);
      this.regard = 0; this.tangage = 0;
      this.mode = m; this.vz = 0; this.vitesse = 0;
      this.onMode && this.onMode(m);
      return;
    }
    if (this.voiture && m === "voiture") {
      // on remonte dans la voiture garée si elle est à moins de 15 m, sinon elle vient à nous
      const V = this.voiture;
      if (!V.objet.visible || Math.hypot(V.x - this.x, V.y - this.y) > 15) V.placer(this.x, this.y, this.cap);
      V.allumer(true);
      V.surBoite = (a) => this.onMode && this.onMode(a ? "boite_auto" : "boite_manuelle");
      V.surTransformation = (v) => this.onMode && this.onMode("en_" + v);
      this.regard = 0; this.tangage = 0;
    }
    if (this.voiture && this.mode === "voiture" && m !== "voiture") {
      // on descend à gauche de la voiture, qui reste garée
      const V = this.voiture;
      V.allumer(false); V.u = 0; V.s = 0; V.w = 0;
      this.x = V.x - Math.cos(V.cap) * 1.8; this.y = V.y + Math.sin(V.cap) * 1.8; this.cap = V.cap;
      this.tangage = 0;
    }
    if (m === "vol") this.z += 30;
    if (this.mode === "vol" && m !== "vol") {
      const s = this.monde.marche(this.x, this.y);
      if (!Number.isNaN(s)) this.z = s;
      if (this.dedans(this.x, this.y)) this.placer(this.x, this.y);
    }
    if (m === "pied" && this.dedans(this.x, this.y, RAYON)) this.placer(this.x, this.y);      // jamais descendu dans un mur
    this.mode = m; this.vz = 0; this.vitesse = 0;
    this.onMode && this.onMode(m);
  }

  // téléportation : attend que la dalle soit chargée, puis cherche un point libre
  allerA(x, y, cap = this.cap) {
    if (this.enCourse) return;
    this.attente = { x, y, cap };
    this.x = x; this.y = y;
  }

  // le point est-il enfermé (cour, puits entre des murs) ? On explore à pied, de proche en proche, jusqu'à une voie ou 45 m.
  // vus : cases déjà reconnues comme fermées, partagées entre plusieurs essais
  enferme(x, y, vus = new Set()) {
    const P = 0.8, M = this.monde, i0 = Math.round(x / P), j0 = Math.round(y / P), c0 = i0 + "," + j0;
    if (vus.has(c0)) return true;
    const file = [[i0, j0]], ici = new Set([c0]);
    for (let k = 0; k < file.length && k < 14000; k++) {
      const [i, j] = file[k], px = i * P, py = j * P;
      if (Math.hypot(px - x, py - y) > 45 || (M.chaussee && !Number.isNaN(M.chaussee(px, py)))) return false;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const c = i + a + "," + (j + b);
        if (ici.has(c)) continue;
        ici.add(c);
        if (!this.dedans((i + a) * P, (j + b) * P, RAYON + 0.05)) file.push([i + a, j + b]);
      }
    }
    for (const c of ici) vus.add(c);
    return true;
  }

  placer(x, y, cap = this.cap) {
    const M = this.monde, vus = new Set(), sec = !(M.dansEau && M.dansEau(x, y));
    const libre = (px, py) => !Number.isNaN(M.marche(px, py)) && !this.dedans(px, py, RAYON + 0.3) && !(sec && M.dansEau && M.dansEau(px, py)) && !this.enferme(px, py, vus);
    let trouve = libre(x, y) ? [x, y] : null;
    for (let r = 1; !trouve && r < 200; r += 1)
      for (let a = 0; a < 6.283 && !trouve; a += 0.6 / r)
        if (libre(x + r * Math.cos(a), y + r * Math.sin(a))) trouve = [x + r * Math.cos(a), y + r * Math.sin(a)];
    [this.x, this.y] = trouve || [x, y];
    this.cap = cap;
    const s = M.marche(this.x, this.y);
    this.z = Number.isNaN(s) ? this.z : s;
    this.vz = 0; this.bloque = 0;
  }

  // contrôle permanent à pied : jamais dans un mur ni sous le sol ; bloqué 2,5 s dans un endroit sans issue, on est remis dehors
  controler(dt, veut, ax, ay) {
    if (this.mode !== "pied") return;
    const sol = this.monde.marche(this.x, this.y);
    if (!Number.isFinite(this.x + this.y + this.z) || (!Number.isNaN(sol) && this.z < sol - 3)) { if (!Number.isFinite(this.x + this.y)) { this.x = ax; this.y = ay; } this.placer(this.x, this.y); return; }
    if (this.dedans(this.x, this.y, 0, this.z)) { this.placer(this.x, this.y); return; }
    if (!this.ancre || Math.hypot(this.x - this.ancre[0], this.y - this.ancre[1]) > 6) { this.ancre = [this.x, this.y]; this.bloque = 0; return; }
    if (veut) this.bloque = (this.bloque || 0) + dt;
    if (this.bloque > 2.5) {
      this.bloque = 0;
      if (!this.enferme(this.x, this.y)) return;
      this.placer(this.x, this.y); this.ancre = null;
      if (this.onInfo) this.onInfo("Endroit sans issue : retour dans la rue");
    }
  }

  dedans(x, y, marge = 0, z = -Infinity) {
    for (const b of this.monde.batimentsPres(x, y)) {
      if (z > b.faite + 0.2) continue;
      if (x < b.minx - marge || x > b.maxx + marge || y < b.miny - marge || y > b.maxy + marge) continue;
      const r = b.r;
      let c = false;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [xi, yi] = r[i], [xj, yj] = r[j];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
        if (marge > 0) {
          const dx = xi - xj, dy = yi - yj, L2 = dx * dx + dy * dy || 1;
          const t = Math.max(0, Math.min(1, ((x - xj) * dx + (y - yj) * dy) / L2));
          if (Math.hypot(x - xj - t * dx, y - yj - t * dy) < marge) return true;
        }
      }
      if (c) return true;
    }
    return false;
  }

  // repousse hors des murs proches
  degager(rayon) {
    for (const b of this.monde.batimentsPres(this.x, this.y)) {
      if (this.z > b.faite + 0.2) continue;
      if (this.x < b.minx - rayon || this.x > b.maxx + rayon || this.y < b.miny - rayon || this.y > b.maxy + rayon) continue;
      const r = b.r;
      let meilleur = Infinity, px = 0, py = 0;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [xi, yi] = r[i], [xj, yj] = r[j];
        const dx = xi - xj, dy = yi - yj, L2 = dx * dx + dy * dy || 1;
        const t = Math.max(0, Math.min(1, ((this.x - xj) * dx + (this.y - yj) * dy) / L2));
        const qx = xj + t * dx, qy = yj + t * dy, d = Math.hypot(this.x - qx, this.y - qy);
        if (d < meilleur) { meilleur = d; px = qx; py = qy; }
      }
      if (meilleur < rayon) {
        const nx = this.x - px, ny = this.y - py, L = Math.hypot(nx, ny) || 1;
        this.x = px + (nx / L) * rayon; this.y = py + (ny / L) * rayon;
        if (this.mode === "voiture") this.vitesse *= 0.3; // choc
      }
    }
  }

  maj(dt) {
    if (this.attente) {
      const a = this.attente;
      this.x = a.x; this.y = a.y;
      if (!this.monde.pret(a.x, a.y)) { this.poser(); return; }
      this.attente = null;
      this.monde.aAltitude(undefined, () => {            // on arrive d'ailleurs : l'ancienne altitude ne dit rien
        this.placer(a.x, a.y, a.cap);
        if (this.mode === "voiture" && this.voiture) this.voiture.placer(this.x, this.y, this.cap);
        if (this.engin()) this.engin().placer(this.x, this.y, this.cap);
      });
      return;
    }
    const T = this.fige && this.mode === "pied" ? new Set() : this.touches, M = MODES[this.mode];
    if (this.engin()) {
      const A = this.engin();
      A.maj(dt, T);
      this.x = A.x; this.y = A.y; this.z = A.z; this.cap = A.cap; this.vitesse = A.f && A.auSol ? A.u : A.v.length(); this.dansEau = !!A.surEau;
      if (performance.now() - (this.dernierRegard || 0) > 1500) this.regard = (this.regard || 0) * Math.exp(-dt * 2.5);
      A.camera(this.camera, dt, this.regard || 0, this.tangage);
      return;
    }
    if (this.mode === "voiture" && this.voiture) {
      const V = this.voiture;
      V.maj(dt, this.fige ? FREIN : T);
      this.x = V.x; this.y = V.y; this.z = V.z; this.cap = V.cap; this.vitesse = V.u;
      this.dansEau = V.surf === "eau";
      // le regard revient doucement derrière la voiture
      if (performance.now() - (this.dernierRegard || 0) > 1200) this.regard = (this.regard || 0) * Math.exp(-dt * 2.5);
      V.camera(this.camera, dt, this.regard || 0, this.tangage);
      return;
    }
    const av = (T.has("KeyW") || T.has("KeyZ") || T.has("ArrowUp") ? 1 : 0) - (T.has("KeyS") || T.has("ArrowDown") ? 1 : 0) || T.av || 0;
    const lat = (T.has("KeyD") || T.has("ArrowRight") ? 1 : 0) - (T.has("KeyA") || T.has("KeyQ") || T.has("ArrowLeft") ? 1 : 0) || T.dir || 0;
    const course = T.has("ShiftLeft") || T.has("ShiftRight");
    let dx, dy, v;
    if (this.mode === "voiture") {
      // la voiture tourne avec Q/D (ou la souris) et accélère progressivement
      this.cap += lat * dt * Math.min(1.4, 0.25 + Math.abs(this.vitesse) / 8) * Math.sign(this.vitesse || 1);
      const vmax = course ? M.vite : M.v;
      const cible = av > 0 ? vmax : av < 0 ? -5 : 0;
      this.vitesse += Math.sign(cible - this.vitesse) * Math.min(Math.abs(cible - this.vitesse), (av ? 6 : 9) * dt);
      dx = Math.sin(this.cap); dy = Math.cos(this.cap); v = this.vitesse;
    } else {
      if (T.has("KeyJ")) this.cap -= dt * 1.8;
      if (T.has("KeyL")) this.cap += dt * 1.8;
      v = (course ? M.vite : M.v) * (this.mode === "pied" ? this.rapide || 1 : 1);
      dx = Math.sin(this.cap) * av + Math.cos(this.cap) * lat;
      dy = Math.cos(this.cap) * av - Math.sin(this.cap) * lat;
      const L = Math.hypot(dx, dy);
      if (L > 0) { dx /= L; dy /= L; v *= Math.min(1, L); } else v = 0;       // stick à demi : on marche lentement
    }
    // dans l'eau : on avance moins vite (à pied comme en voiture)
    this.dansEau = this.mode !== "vol" && this.monde.dansEau && this.monde.dansEau(this.x, this.y) &&
      (this.z - this.monde.hauteur(this.x, this.y) < 0.4 || this.monde.dansMer(this.x, this.y));
    if (this.dansEau) v *= this.mode === "voiture" ? 0.4 : 0.5;
    const rayon = this.mode === "voiture" ? 1.0 : RAYON;
    const pas = Math.max(1, Math.ceil(Math.abs(v * dt) / 0.25)), avant = [this.x, this.y];
    for (let s = 0; s < pas; s++) {
      const ax = this.x, ay = this.y;
      this.x += (dx * v * dt) / pas; this.y += (dy * v * dt) / pas;
      if (Number.isNaN(this.monde.marche(this.x, this.y))) { this.x = ax; this.y = ay; this.vitesse = 0; break; }
      this.degager(rayon);
      if (this.dedans(this.x, this.y, 0, this.z)) { this.x = ax; this.y = ay; this.vitesse = 0; }
    }
    this.controler(dt, v !== 0, ...avant);
    const sol = this.monde.marche(this.x, this.y);
    if (this.mode === "vol") {
      const m = (T.has("Space") ? 1 : 0) - (T.has("KeyC") || T.has("ControlLeft") ? 1 : 0);
      this.z = Math.max(Number.isNaN(sol) ? this.z : sol, this.z + m * v * 0.5 * dt);
    } else if (!Number.isNaN(sol)) {
      if (this.mode === "voiture") { this.z += (sol - this.z) * Math.min(1, dt * 12); }
      else {
        this.vz -= GRAVITE * (this.gravite || 1) * dt;
        this.z += this.vz * dt;
        if (this.z <= sol) { if (this.vz < -11 && this.onChute) this.onChute(-this.vz); this.z = sol; this.vz = 0; this.auSol = true; }
      }
    }
    this.poser();
  }

  poser() {
    this.camera.position.set(this.x, this.z + MODES[this.mode].yeux, -this.y);
    this.camera.quaternion.setFromEuler(new THREE.Euler(this.tangage, -this.cap, 0, "YXZ"));
  }
}
