// Grande carte du territoire (touche M) : plein écran, zoom à la molette (ou + / −), déplacement en glissant
// (ou aux flèches), C = recentrer sur soi, double-clic = s'y rendre.
// Fond : carte_reduite.jpg (250 m/pixel), puis cartes des secteurs de 20 km (~16 m/pixel) ; au zoom fort, photo aérienne de chaque dalle (ortho_bas.jpg, 4 m/pixel),
// chargée à la demande. Étiquettes sans chevauchement : communes par ordre de population, puis lieux remarquables
// et lieux-dits quand on est assez près. Commerces (enseignes.js) : stations-service, puis points par famille, noms au zoom fort,
// détail au survol ; un clic sur la légende masque ou montre une famille.
import { densiteMax } from "./rendu.js";
import { photoDalle, photoSocle, carteSecteur } from "./sources.js";

export class GrandeCarte {
  constructor({ canvas, carte, base, communes, departements, secteurs, joueur, dalles, vus, surAller }) {
    Object.assign(this, { canvas, base, communes, departements, secteurs, joueur, dalles, vus, surAller });
    this.ctx = canvas.getContext("2d");
    this.C = carte;
    this.fonds = new Map();           // secteur -> Image (64 px par km)
    this.fond = new Image(); this.fond.src = base + this.C.img;
    this.fond.onload = () => this.redessiner();
    this.tuiles = new Map();          // clé de dalle -> Image (ortho_bas)
    this.enCours = 0;
    this.parPop = [...communes].sort((a, b) => (b.population || 0) - (a.population || 0));
    this.ouverte = false;
    this.brancher();
  }

  // ------------------------------------------------------------ ouverture, vue
  ouvrir() {
    this.ouverte = true;
    this.cx = this.joueur.x; this.cy = this.joueur.y;
    this.redim();
    if (!this.ech) this.ech = this.canvas.width / 30000;   // ~30 km dans la largeur
    this.redessiner();
  }
  fermer() { this.ouverte = false; }
  redim() {
    const r = densiteMax(9);
    this.r = r;
    this.canvas.width = Math.round(innerWidth * r); this.canvas.height = Math.round(innerHeight * r);
  }
  echMin() { return Math.min(this.canvas.width / this.C.largeur, this.canvas.height / this.C.hauteur) * 0.9; }
  echMax() { return 1.2 * this.r; }                       // ~1 m par pixel d'écran
  versEcran(x, y) { return [(x - this.cx) * this.ech + this.canvas.width / 2, (this.cy - y) * this.ech + this.canvas.height / 2]; }
  versMonde(px, py) { return [this.cx + (px - this.canvas.width / 2) / this.ech, this.cy - (py - this.canvas.height / 2) / this.ech]; }
  zoomer(f, px = this.canvas.width / 2, py = this.canvas.height / 2) {
    const [mx, my] = this.versMonde(px, py);
    this.ech = Math.min(this.echMax(), Math.max(this.echMin(), this.ech * f));
    // le point sous la souris ne bouge pas
    this.cx = mx - (px - this.canvas.width / 2) / this.ech;
    this.cy = my + (py - this.canvas.height / 2) / this.ech;
    this.borner(); this.redessiner();
  }
  deplacer(dxPx, dyPx) { this.cx -= dxPx / this.ech; this.cy += dyPx / this.ech; this.borner(); this.redessiner(); }
  borner() {
    const C = this.C;
    this.cx = Math.min(C.x0 + C.largeur, Math.max(C.x0, this.cx));
    this.cy = Math.min(C.y1, Math.max(C.y1 - C.hauteur, this.cy));
  }
  redessiner() {
    if (!this.ouverte || this.prevu) return;
    this.prevu = requestAnimationFrame(() => { this.prevu = 0; this.dessiner(); });
  }

  // ------------------------------------------------------------ souris et clavier
  brancher() {
    const cv = this.canvas;
    const pos = (e) => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) * this.r, (e.clientY - b.top) * this.r]; };
    cv.addEventListener("wheel", (e) => {
      e.preventDefault();
      const [px, py] = pos(e);
      this.zoomer(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0018)), px, py);
    }, { passive: false });
    let glisse = null;
    cv.addEventListener("pointerdown", (e) => { glisse = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); cv.style.cursor = "grabbing"; });
    cv.addEventListener("pointermove", (e) => {
      const [px, py] = pos(e); this.souris = [px, py]; this.mire = false;
      if (glisse) { this.deplacer((e.clientX - glisse.x) * this.r, (e.clientY - glisse.y) * this.r); glisse = { x: e.clientX, y: e.clientY }; }
      else this.redessiner();
    });
    const fin = () => { glisse = null; cv.style.cursor = "grab"; };
    // légende des commerces : [x0, y0, x1, y1, famille]
    const sousLegende = (e) => { const [px, py] = pos(e); return (this.zones || []).find((z) => px >= z[0] && px <= z[2] && py >= z[1] && py <= z[3]); };
    cv.addEventListener("click", (e) => { const z = sousLegende(e); if (z) { this.commerces.basculer(z[4]); this.redessiner(); } });
    cv.addEventListener("pointerup", fin); cv.addEventListener("pointercancel", fin);
    cv.addEventListener("pointerleave", () => { this.souris = null; this.redessiner(); });
    cv.addEventListener("dblclick", (e) => {
      if (sousLegende(e)) return;
      const [x, y] = this.versMonde(...pos(e));
      this.surAller(x, y);
    });
    addEventListener("resize", () => { if (this.ouverte) { this.redim(); this.redessiner(); } });
    // clavier : capturé avant le jeu tant que la carte est ouverte (sinon les flèches font rouler le joueur)
    addEventListener("keydown", (e) => {
      if (!this.ouverte || e.code === "KeyM" || e.code === "Escape") return;
      const pas = this.canvas.width * 0.15;
      const a = { ArrowLeft: () => this.deplacer(pas, 0), ArrowRight: () => this.deplacer(-pas, 0),
        ArrowUp: () => this.deplacer(0, pas), ArrowDown: () => this.deplacer(0, -pas),
        KeyA: () => this.deplacer(pas, 0), KeyQ: () => this.deplacer(pas, 0), KeyD: () => this.deplacer(-pas, 0),
        KeyW: () => this.deplacer(0, pas), KeyZ: () => this.deplacer(0, pas), KeyS: () => this.deplacer(0, -pas),
        Equal: () => this.zoomer(1.5), NumpadAdd: () => this.zoomer(1.5), Minus: () => this.zoomer(1 / 1.5),
        NumpadSubtract: () => this.zoomer(1 / 1.5),
        KeyC: () => { this.cx = this.joueur.x; this.cy = this.joueur.y; this.redessiner(); } }[e.code];
      if (e.key === "+") this.zoomer(1.5); else if (e.key === "-") this.zoomer(1 / 1.5); else if (a) a();
      e.stopImmediatePropagation(); e.preventDefault();
    }, true);
    addEventListener("keyup", (e) => { if (this.ouverte && e.code !== "KeyM") e.stopImmediatePropagation(); }, true);
  }

  // ------------------------------------------------------------ dessin
  tuile(k, url) {
    let t = this.tuiles.get(k);
    if (t) return t.complete && t.naturalWidth ? t : null;
    if (this.enCours > 12) return null;
    t = new Image(); this.enCours++;
    t.onload = () => { this.enCours--; this.redessiner(); };
    t.onerror = () => { this.enCours--; };
    t.src = url;
    this.tuiles.set(k, t);
    if (this.tuiles.size > 900) {          // on oublie les plus anciennes
      const [k0] = this.tuiles.keys(); this.tuiles.delete(k0);
    }
    return null;
  }

  // fond réduit, puis cartes des secteurs visibles dès qu'elles apportent du détail (aussi pour la mini-carte)
  dessinerFond(g, ver, ech, [x0, y0, x1, y1], detail) {
    const C = this.C, [ix, iy] = ver(C.x0, C.y1);
    if (this.fond.complete && this.fond.naturalWidth) g.drawImage(this.fond, ix, iy, C.largeur * ech, C.hauteur * ech);
    if (!detail) return;
    for (const k of this.secteurs.dans(x0, y0, x1, y1)) {
      let t = this.fonds.get(k);
      if (!t) { t = new Image(); t.onload = () => this.redessiner(); t.src = this.secteurs.avecSocle.has(k) ? photoSocle(k, "carte") : carteSecteur(k); }
      else this.fonds.delete(k);
      this.fonds.set(k, t);                 // les plus récentes à la fin
      if (this.fonds.size > 40) this.fonds.delete(this.fonds.keys().next().value);
      if (!t.complete || !t.naturalWidth) continue;
      const b = this.secteurs.bornes(k), [px, py] = ver(b[0], b[3]), L = (b[2] - b[0]) * ech + 0.6;
      g.drawImage(t, px, py, L, L);
    }
  }

  dessiner() {
    const g = this.ctx, W = this.canvas.width, H = this.canvas.height, r = this.r * (document.body.classList.contains("tele") ? 1.5 : 1), C = this.C, e = this.ech;
    g.fillStyle = "#1d2622"; g.fillRect(0, 0, W, H);
    g.imageSmoothingQuality = "high";
    const [mx0, my1] = this.versMonde(0, 0), [mx1, my0] = this.versMonde(W, H);
    const visibles = this.secteurs.dans(mx0, my0, mx1, my1);
    this.dessinerFond(g, (x, y) => this.versEcran(x, y), e, [mx0, my0, mx1, my1], e * 1000 > 11 && visibles.length <= 36);
    // lieux, lieux-dits et contours fins des secteurs visibles, quand on est assez près pour les voir
    const S = e * 1000 / r > 30 && visibles.length <= 36 ? visibles.map((k) => this.secteurs.leger(k, () => this.redessiner()).v).filter(Boolean) : [];
    this.fins = new Map(S.flatMap((s) => Object.entries(s.contours)));
    // photos des dalles au zoom fort (1 km > 220 px écran)
    if (e * 1000 > 220 * r) {
      const ox = this.dalles.ox, oy = this.dalles.oy, vusCarres = new Set();
      for (let kx = Math.floor((mx0 + ox) / 1000); kx <= Math.floor((mx1 + ox) / 1000); kx++)
        for (let ky = Math.floor((my0 + oy) / 1000); ky <= Math.floor((my1 + oy) / 1000); ky++) {
          const k = `${kx}_${ky}`;
          if (this.secteurs.socle.has(k)) {        // photo du carré de 5 km, dessinée une fois
            const a = Math.floor(kx / 5) * 5, b = Math.floor(ky / 5) * 5, c = `c${a}_${b}`;
            if (vusCarres.has(c)) continue;
            vusCarres.add(c);
            const t = this.tuile(c, this.secteurs.urlPhoto(kx, ky));
            if (t) { const [px, py] = this.versEcran(a * 1000 - ox, b * 1000 + 5000 - oy); g.drawImage(t, px, py, 5000 * e + 0.6, 5000 * e + 0.6); }
            continue;
          }
          if (!this.dalles.existe.has(k)) continue;
          const t = this.tuile(k, photoDalle(k, true));
          if (!t) continue;
          const [px, py] = this.versEcran(kx * 1000 - ox, ky * 1000 + 1000 - oy);
          g.drawImage(t, px, py, 1000 * e + 0.6, 1000 * e + 0.6);
        }
    }
    // départements
    g.lineJoin = "round"; g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 1.6 * r;
    for (const d of this.departements) for (const a of d.contour) {
      g.beginPath(); a.forEach(([x, y], k) => { const [px, py] = this.versEcran(x, y); k ? g.lineTo(px, py) : g.moveTo(px, py); }); g.closePath(); g.stroke();
    }
    // contours des communes (secteurs visibles seulement)
    const vis = this.communes.filter((c) => this.fins.has(c.insee) && c._b[2] > mx0 && c._b[0] < mx1 && c._b[3] > my0 && c._b[1] < my1);
    g.lineJoin = "round";
    for (const c of vis) {
      g.strokeStyle = c.epci.includes("Duras") ? "rgba(255,205,110,.85)" : "rgba(170,220,255,.7)";
      g.lineWidth = (e * 1000 > 60 * r ? 2 : 1) * r;
      g.beginPath();
      for (const a of this.fins.get(c.insee)) {
        let px0 = null, py0 = null;
        a.forEach(([x, y], k) => {
          const [px, py] = this.versEcran(x, y);
          if (k && Math.abs(px - px0) + Math.abs(py - py0) < 1.5 * r) return;   // simplification à l'écran
          k ? g.lineTo(px, py) : g.moveTo(px, py); px0 = px; py0 = py;
        });
        g.closePath();
      }
      g.stroke();
    }
    // étiquettes sans chevauchement
    const pris = [];
    const libre = (b) => !pris.some((p) => b[0] < p[2] && b[2] > p[0] && b[1] < p[3] && b[3] > p[1]);
    const etiquette = (x, y, texte, taille, coul, point, gras = false) => {
      const [px, py] = this.versEcran(x, y);
      if (px < -50 || py < -20 || px > W + 50 || py > H + 20) return false;
      g.font = `${gras ? "600 " : ""}${Math.round(taille * r)}px system-ui, sans-serif`;
      const l = g.measureText(texte).width, h = taille * r;
      const b = [px - 4 * r, py - h * 0.75, px + 8 * r + l, py + h * 0.45];
      if (!libre(b)) return false;
      pris.push(b);
      if (point) { g.fillStyle = point; g.beginPath(); g.arc(px, py, 3.5 * r, 0, 7); g.fill(); g.strokeStyle = "#0008"; g.lineWidth = r; g.stroke(); }
      g.lineWidth = 3.5 * r; g.strokeStyle = "rgba(10,14,12,.85)"; g.strokeText(texte, px + 7 * r, py + h * 0.35);
      g.fillStyle = coul; g.fillText(texte, px + 7 * r, py + h * 0.35);
      return true;
    };
    const kmPx = e * 1000 / r;           // pixels d'écran (CSS) par km
    let n = 0, essais = 0;
    for (const c of this.parPop) {
      const [x, y] = c.mairie;
      if (x < mx0 || x > mx1 || y < my0 || y > my1) continue;
      const p = c.population || 0;
      const taille = Math.min(20, 11 + Math.log10(Math.max(p, 10)) * 1.6 + Math.min(3, kmPx / 60));
      const vu = this.vus.communes.has(c.insee);
      if (etiquette(x, y, c.nom, taille, "#fff", vu ? "#8fa3b0" : "#ffd75a", p > 5000)) n++;
      if (n > 260 || ++essais > 1500) break;          // les plus peuplées d'abord
    }
    if (kmPx > 40) {                     // lieux remarquables
      for (const s of S) for (const l of s.lieux) {
        if (l.x < mx0 || l.x > mx1 || l.y < my0 || l.y > my1) continue;
        etiquette(l.x, l.y, l.nom.replace(/\s*\(.*\)$/, ""), 11, "#ffe9b0", this.vus.lieux.has(l.id) ? "#8fa3b0" : "#f0a030");
      }
    }
    if (kmPx > 120) {                    // lieux-dits
      let m = 0;
      for (const d of S.flatMap((s) => s.lieux_dits)) {
        if (d.x < mx0 || d.x > mx1 || d.y < my0 || d.y > my1) continue;
        if (etiquette(d.x, d.y, d.nom, 10.5, "#dfe8ee", null) && ++m > 400) break;
      }
    }
    let magasins = [];
    if (kmPx > 25 && this.commerces) {   // stations d'abord, tous les commerces ensuite, leurs noms au zoom fort
      magasins = this.commerces.surCarte(g, (x, y) => this.versEcran(x, y), [mx0, my0, mx1, my1], (kmPx > 350 ? 4 : kmPx > 150 ? 3 : 2) * r, kmPx < 80);
      if (kmPx > 350) for (const [, , p] of magasins) etiquette(p.x, p.y, p.nom, 10.5, this.commerces.couleur(p), null);
    }
    if (kmPx > 14 && this.soins) this.soins.dessiner(g, (x, y) => this.versEcran(x, y), [mx0, my0, mx1, my1], (kmPx > 60 ? 7 : 4) * r);
    // joueur
    const [jx, jy] = this.versEcran(this.joueur.x, this.joueur.y);
    g.save(); g.translate(jx, jy); g.rotate(this.joueur.cap); g.scale(r * 1.4, r * 1.4);
    g.fillStyle = "#e33"; g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath(); g.fill();
    g.strokeStyle = "#fff"; g.lineWidth = 1.5; g.stroke(); g.restore();
    // échelle
    const cible = 140 * r / e, p10 = 10 ** Math.floor(Math.log10(cible));
    const pasM = [1, 2, 5, 10].map((k) => k * p10).filter((v) => v <= cible).pop();
    const lpx = pasM * e, bx = 20 * r, by = H - 24 * r;
    g.fillStyle = "rgba(10,14,18,.7)"; g.fillRect(bx - 8 * r, by - 22 * r, lpx + 16 * r + 60 * r, 34 * r);
    g.strokeStyle = "#fff"; g.lineWidth = 2 * r; g.beginPath(); g.moveTo(bx, by - 6 * r); g.lineTo(bx, by); g.lineTo(bx + lpx, by); g.lineTo(bx + lpx, by - 6 * r); g.stroke();
    g.font = `${12 * r}px system-ui`; g.fillStyle = "#fff";
    g.fillText(pasM >= 1000 ? `${pasM / 1000} km` : `${pasM} m`, bx + lpx + 8 * r, by);
    // légende des commerces, au-dessus de l'échelle
    this.zones = [];
    if (kmPx > 25 && this.commerces && this.commerces.familles) {
      const L = this.commerces.legende(), hl = 21 * r, lx = 12 * r, ly = by - 34 * r - hl * L.length;
      g.fillStyle = "rgba(10,14,18,.75)"; g.fillRect(lx, ly - 6 * r, 168 * r, hl * L.length + 10 * r); g.font = `${12.5 * r}px system-ui`;
      L.forEach((f, k) => {
        const y = ly + k * hl, eteint = f.masquee || (kmPx < 80 && k !== 5);
        g.globalAlpha = eteint ? 0.4 : 1; g.fillStyle = f.couleur; g.fillRect(lx + 10 * r, y + 5 * r, 10 * r, 10 * r);
        g.fillStyle = "#fff"; g.fillText(f.nom, lx + 28 * r, y + 14.5 * r);
        if (f.masquee) g.fillRect(lx + 28 * r, y + 10 * r, g.measureText(f.nom).width, 1.5 * r);
        g.globalAlpha = 1; this.zones.push([lx, y, lx + 168 * r, y + hl, k]);
      });
    }
    if (this.enLigne) this.enLigne.dessiner(g, (x, y) => this.versEcran(x, y), [mx0, my0, mx1, my1], 6 * r, true);
    // commerce sous la souris
    if (this.souris && magasins.length) {
      const [sx, sy] = this.souris; let m = null, dm = 9 * r;
      for (const q of magasins) { const d = Math.hypot(q[0] - sx, q[1] - sy); if (d < dm) { dm = d; m = q; } }
      if (m) {
        const nom = m[2].nom, met = this.commerces.metier(m[2]), t = nom === met ? nom : `${nom} — ${met}`; g.font = `600 ${13 * r}px system-ui`;
        const l = g.measureText(t).width + 16 * r, x = Math.min(W - l - 6 * r, sx + 14 * r), y = Math.max(44 * r, sy - 32 * r);
        g.fillStyle = "rgba(10,14,18,.92)"; g.fillRect(x, y, l, 25 * r); g.fillStyle = this.commerces.couleur(m[2]); g.fillRect(x, y, 4 * r, 25 * r); g.fillStyle = "#fff"; g.fillText(t, x + 10 * r, y + 17 * r);
      }
    }
    if (this.mire) {       // manette : viseur au centre de la carte
      const x = W / 2, y = H / 2; g.lineWidth = 3 * r; g.strokeStyle = "#ffd75a"; g.beginPath(); g.arc(x, y, 13 * r, 0, 7);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x + a * 8 * r, y + b * 8 * r); g.lineTo(x + a * 22 * r, y + b * 22 * r); } g.stroke();
    }
    // aide et position sous la souris
    const aide = this.mire ? "stick gauche ou croix : se déplacer · gâchettes ou stick droit : zoom · A : s'y rendre · Y : recentrer · B : fermer" : "molette ou +/− : zoom · glisser ou flèches : se déplacer · C : recentrer · double-clic : s'y rendre · M : fermer";
    g.font = `${13 * r}px system-ui`;
    const la = g.measureText(aide).width;
    g.fillStyle = "rgba(10,14,18,.75)"; g.fillRect(W / 2 - la / 2 - 12 * r, 10 * r, la + 24 * r, 28 * r);
    g.fillStyle = "#fff"; g.textAlign = "center"; g.fillText(aide, W / 2, 29 * r); g.textAlign = "left";
    if (this.souris) {
      const [x, y] = this.versMonde(...this.souris);
      const c = this.communes.find((c) => x >= c._b[0] && x <= c._b[2] && y >= c._b[1] && y <= c._b[3] && this.dedans(c, x, y));
      const k = this.dalles.cle(x, y), detail = this.dalles.existe.has(k), pret = detail || this.secteurs.socle.has(k);
      const t = (c ? c.nom : this.fins.size && !pret ? "hors du territoire" : "") + (detail ? "" : pret ? " (relief et photo)" : " (zone non préparée)");
      g.font = `${13 * r}px system-ui`;
      const lt = g.measureText(t).width;
      g.fillStyle = "rgba(10,14,18,.75)"; g.fillRect(W - lt - 32 * r, H - 40 * r, lt + 20 * r, 26 * r);
      g.fillStyle = pret ? "#fff" : "#f99"; g.fillText(t, W - lt - 22 * r, H - 22 * r);
    }
  }

  dedans(c, x, y) {
    let d = false;
    for (const a of (this.fins && this.fins.get(c.insee)) || [])
      for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
        const [xi, yi] = a[i], [xj, yj] = a[j];
        if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) d = !d;
      }
    return d;
  }
}
