// Autoradio : une station par entrée de radio/stations.json ([{ nom, titres: [{ titre, fichier, duree }] }]).
// Comme une vraie émission, la station avance même quand on n'écoute pas : on reprend toujours « en direct ».
// Une station « local » ne passe que les chansons du département traversé (toutes, s'il n'en a pas encore).
//   U ou molette au volant : station suivante, puis éteinte
const CLE = "monde-radio-v1", SANS = new Set(["velo", "barque", "plate", "canoe", "voilier", "montgolfiere"]);

export class Radio {
  // pays() -> clé du terroir (terroir.js) : numéro de département, ou 64b pour le Pays basque
  constructor(joueur, toast, pays = () => null) {
    Object.assign(this, { joueur, toast, pays, ici: null, stations: [], i: Number(localStorage.getItem(CLE) ?? 0), auVolant: false });
    this.son = new Audio(); this.son.preload = "none"; this.son.volume = 0;
    this.son.addEventListener("ended", () => this.regler());
    fetch("radio/stations.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : [])).then((s) => { this.stations = s; if (this.auVolant) this.regler(true); }).catch(() => {});
    addEventListener("keydown", (e) => { if (e.code === "KeyU" && !e.repeat) this.changer(1); });
    addEventListener("wheel", (e) => { if (joueur.mode !== "avion" && document.pointerLockElement === document.body && performance.now() > (this.pause || 0)) { this.pause = performance.now() + 350; this.changer(e.deltaY > 0 ? 1 : -1); } }, { passive: true });
  }
  get equipe() { const J = this.joueur; return !J.attente && (J.mode === "voiture" || J.mode === "helico" || (J.mode === "vehicule" && !SANS.has(J.vehicule.type))); }
  changer(sens) {
    if (!this.auVolant || !this.stations.length) return;
    const n = this.stations.length + 1; this.i = (this.i + sens + n) % n;          // la dernière position éteint le poste
    localStorage.setItem(CLE, this.i); this.regler(true);
  }
  regler(annonce = false) {
    const S = this.stations[this.i];
    if (!S || !this.auVolant) { this.titre = null; this.son.pause(); if (annonce && this.auVolant && this.stations.length) this.toast("Radio éteinte"); return; }
    const coin = S.local ? S.titres.filter((q) => q.dep === this.ici) : [], L = coin.length ? coin : S.titres;
    let t = (Date.now() / 1000) % L.reduce((s, q) => s + q.duree, 0), k = 0;
    while (t >= L[k].duree && k < L.length - 1) t -= L[k++].duree;
    const T = L[k];
    if (annonce || this.titre !== T) this.jouer(T, t < T.duree - 1 ? t : 0);
    else { this.son.currentTime = 0; this.son.play().catch(() => {}); }
    if (annonce) this.toast(`♪ ${S.nom} — ${T.titre}`);
  }
  // titre chargé en entier : on peut commencer au milieu, quel que soit le serveur web
  async jouer(T, t) {
    this.titre = T; const debut = performance.now();
    try {
      if (!T.url) T.url = URL.createObjectURL(await (await fetch("radio/" + T.fichier)).blob());
      if (this.titre !== T || !this.auVolant) return;
      if (this.son.src !== T.url) this.son.src = T.url;
      this.son.currentTime = t + (performance.now() - debut) / 1000;
      await this.son.play();
    } catch { /* fichier absent, ou lecture refusée tant que le joueur n'a pas cliqué dans la page */ }
  }
  maj(dt) {
    const v = this.equipe, p = this.pays();
    if (p && p !== this.ici) {            // on change de département : la station locale change de programme
      this.ici = p; const S = this.stations[this.i];
      if (this.auVolant && S && S.local && this.titre && this.titre.dep !== p && S.titres.some((q) => q.dep === p)) this.regler(true);
    }
    if (v !== this.auVolant) { this.auVolant = v; if (v) this.regler(true); }
    const but = v && this.stations[this.i] ? 0.5 : 0;
    this.son.volume = Math.max(0, Math.min(1, this.son.volume + Math.sign(but - this.son.volume) * Math.min(Math.abs(but - this.son.volume), dt * 1.2)));
    if (!v && !this.son.paused && this.son.volume === 0) { this.titre = null; this.son.pause(); }
  }
}
