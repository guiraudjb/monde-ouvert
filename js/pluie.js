// Pluie et chaussée mouillée. Le sol se mouille en quelques secondes et sèche en quelques minutes ; les flaques se logent dans les creux
// (bruit commun aux motifs du sol, seulement à plat). Reflets : ciel, lampadaires, phares et feux partout ; façades et
// véhicules en qualité haute (l'image précédente sert de miroir, voir Effets dans rendu.js).
import * as THREE from "../vendor/three.module.min.js";
import { Q } from "./rendu.js";

// uEau[0] = (mouillé, flaques, pluie, temps) ; [1] = (façades autour, 0, 0, 0) ; [2] = ciel à l'horizon ; [3] = ciel au zénith
export const EAUX = new Float32Array(16);
for (const s of ["lambert", "phong", "standard", "physical"]) THREE.ShaderLib[s].uniforms.uEau = { value: EAUX };
const C = THREE.ShaderChunk;
C.lights_pars_begin += `
uniform vec4 uEau[4];
#ifndef MOUILLE
  #define MOUILLE 0
#endif
#define SEC ${Q.pbr ? "0.0" : "0.55"}
#if MOUILLE > 0
uniform sampler2D tachesEau;
#ifdef MIROIR
uniform sampler2D tPrec, zPrec; uniform mat4 mPrec; uniform vec2 plansPrec;
// marche dans l'image précédente : couleur touchée et confiance
vec4 miroir(vec3 P, vec3 R) {
  float g = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), t0 = 0.0, pas = 0.35, t = pas * (0.4 + 0.6 * g);
  for (int i = 0; i < 22; i++) {
    vec4 q = mPrec * vec4(P + R * t, 1.0); if (q.w <= 0.1) break;
    vec2 u = q.xy / q.w * 0.5 + 0.5; if (u.x < 0.0 || u.x > 1.0 || u.y < 0.0 || u.y > 1.0) break;
    float d = textureLod(zPrec, u, 0.0).r * 2.0 - 1.0, z = 2.0 * plansPrec.x * plansPrec.y / (plansPrec.y + plansPrec.x - d * (plansPrec.y - plansPrec.x)), e = q.w - z;
    if (e > 0.0 && e < 0.5 + pas * 1.6) {
      float a = t0, b = t;
      for (int k = 0; k < 4; k++) { float m = 0.5 * (a + b); vec4 w = mPrec * vec4(P + R * m, 1.0); vec2 v = w.xy / w.w * 0.5 + 0.5; float dd = textureLod(zPrec, v, 0.0).r * 2.0 - 1.0; if (w.w > 2.0 * plansPrec.x * plansPrec.y / (plansPrec.y + plansPrec.x - dd * (plansPrec.y - plansPrec.x))) { b = m; u = v; } else a = m; }
      vec2 bord = smoothstep(vec2(0.0), vec2(0.10), u) * smoothstep(vec2(0.0), vec2(0.10), 1.0 - u);
      return vec4(min(textureLod(tPrec, u, 0.0).rgb, vec3(8.0)), bord.x * bord.y);
    }
    t0 = t; pas *= 1.22; t += pas;
  }
  return vec4(0.0);
}
#endif
// traînées des lampes sur le sol mouillé ; k : poli (film d'eau, flaque)
vec3 trainees(vec3 P, vec3 N, vec3 V, float k) {
  vec3 s = vec3(0.0);
  for (int i = 0; i < NB_LAMPES; i++) {
    vec4 L = uLampes[i]; if (L.w <= 0.0) continue;
    vec3 l = normalize(L.xyz - P); s += vec3(1.0, 0.66, 0.33) * (L.w / 112.0) * exp(-k * (1.0 - dot(N, normalize(l + V))));
  }
  for (int i = 0; i < NB_PHARES; i += 2) {
    vec4 L = uPhares[i]; if (L.w <= 0.0) continue; vec3 D = uPhares[i + 1].xyz;
    vec3 l = normalize(L.xyz - P); float f = dot(-l, D);
    if (f > 0.0) s += vec3(1.0, 0.94, 0.82) * 1.3 * f * f * exp(-k * (1.0 - dot(N, normalize(l + V))));
    l = normalize(L.xyz - D * uPhares[i + 1].w - P); f = dot(l, D);
    if (f > 0.0) s += vec3(1.0, 0.05, 0.02) * 0.8 * f * exp(-k * (1.0 - dot(N, normalize(l + V))));
  }
  return s;
}
#endif`;
C.lights_fragment_begin = `
float partEau = 0.0; vec3 refletEau = vec3(0.0);
#if MOUILLE == 3
if (uEau[0].x > 0.01 || SEC > 0.0) {
#else
if (uEau[0].x > 0.01) {
#endif
  vec3 hautV = uNuit[0].yzw;
#if MOUILLE == 0
  material.diffuseColor *= 1.0 - uEau[0].x * (0.10 + 0.22 * smoothstep(0.2, 0.9, dot(normal, hautV)));
#else
  mat3 versMonde = transpose(mat3(viewMatrix)); vec3 V = normalize(vViewPosition), Vw = versMonde * V;
  float flaque = 0.0, film;
  #if MOUILLE == 3
    vec3 Nw = versMonde * normal; film = max(SEC, 0.45 * uEau[0].x);
  #else
    vec3 nG = versMonde * nonPerturbedNormal; if (nG.y < 0.0) nG = -nG;
    vec3 pM = versMonde * (-vViewPosition) + cameraPosition; float loin = length(vViewPosition);
    float b = texture2D(tachesEau, pM.xz / 23.0).b * 0.62 + texture2D(tachesEau, pM.zx / 17.0).r * 0.38, fin = texture2D(tachesEau, pM.xz / 3.0).g;
    #if MOUILLE == 2
      float libre = 1.0, seuil = 0.57; film = uEau[0].x * (0.55 + 0.35 * fin);
      material.diffuseColor *= 1.0 - 0.46 * uEau[0].x;
    #else
      float libre = 1.0 - smoothstep(1.02, 1.12, diffuseColor.g / max(diffuseColor.r, 0.01)), seuil = 0.66; film = uEau[0].x * 0.16 * libre;   // pas de flaque dans l'herbe
      material.diffuseColor *= 1.0 - 0.32 * uEau[0].x;
    #endif
    flaque = smoothstep(seuil, seuil - 0.16 * uEau[0].y + 0.001 > seuil ? seuil + 0.05 : seuil + 0.05, b + 0.16 * uEau[0].y - 0.05 + 0.06 * (fin - 0.5)) * uEau[0].y * libre * smoothstep(0.992, 0.9982, nG.y);
    vec3 Nw = normalize(nG + vec3(fin - 0.5, 0.0, b - 0.5) * 0.07 * (1.0 - flaque));
    if (uEau[0].z > 0.02 && loin < 24.0) {         // ronds des gouttes
      for (int k = 0; k < RONDS; k++) {
        vec2 q = pM.xz * (2.1 + 0.9 * float(k)) + float(k) * 7.3, c = floor(q); float h = fract(sin(dot(mod(c, 289.0), vec2(12.9898, 78.233))) * 43758.5453);
        float t = fract(uEau[0].w * 1.4 + h); vec2 o = q - c - 0.5 - 0.25 * (vec2(fract(h * 57.0), fract(h * 131.0)) - 0.5); float r = length(o), w = r - 0.42 * t;
        Nw.xz += o / (r + 0.01) * sin(w * 48.0) * exp(-abs(w) * 20.0) * (1.0 - t) * step(h, 0.25 + 0.75 * uEau[0].z) * (0.06 + 0.26 * flaque) * (1.0 - loin / 24.0);
      }
      Nw = normalize(Nw);
    }
  #endif
  float nv = clamp(dot(Nw, Vw), 0.0, 1.0), fr = 0.03 + 0.97 * pow(1.0 - nv, 5.0); vec3 R = reflect(-Vw, Nw); R.y = abs(R.y);
  partEau = clamp(fr * mix(film, 0.95, flaque), 0.0, 0.92);
  refletEau = mix(uEau[2].rgb, uEau[3].rgb, pow(R.y, 0.48));
  refletEau *= 1.0 - 0.50 * uEau[1].x * (1.0 - smoothstep(0.08, 0.50, R.y));         // en ville, l'horizon est bouché par les façades
  #if defined(MIROIR) && MOUILLE != 3
    if (partEau > 0.03 && loin < 90.0) { vec4 m = miroir(-vViewPosition, normalize(mat3(viewMatrix) * R)); refletEau = mix(refletEau, m.rgb, m.a); }
  #endif
  if (uNuit[0].x > 0.01) refletEau += trainees(-vViewPosition, normalize(mat3(viewMatrix) * Nw), V, mix(260.0, 1500.0, flaque)) * uNuit[0].x * mix(2.2, 5.0, flaque);
#endif
}
` + C.lights_fragment_begin;
C.lights_fragment_end += `
if (partEau > 0.0) { reflectedLight.directDiffuse = reflectedLight.directDiffuse * (1.0 - partEau) + refletEau * partEau; reflectedLight.indirectDiffuse *= 1.0 - partEau; }`;
C.lights_fragment_begin = C.lights_fragment_begin.replace("RONDS", Q.rang ? "2" : "1").replace("seuil - 0.16 * uEau[0].y + 0.001 > seuil ? seuil + 0.05 : seuil + 0.05", "seuil + 0.05");

const NG = Q.rang === 2 ? 5200 : Q.rang === 1 ? 3400 : 1900, COTE = 26, HAUTB = 16;
export class Pluie {
  // change : appelée quand la lumière du ciel doit être recalculée
  constructor({ scene, camera, dalles, joueur, change }) {
    Object.assign(this, { scene, camera, dalles, joueur, change, voulue: 0, pluie: 0, mouille: 0, flaques: 0, couvert: 0, vu: 0, acc: 0, accV: 9, ville: 0, villeV: 0 });
    const p = new Float32Array(NG * 6), e = new Float32Array(NG * 2);
    for (let i = 0; i < NG; i++) { const a = [Math.random() * COTE, Math.random() * HAUTB, Math.random() * COTE]; p.set([...a, ...a], 6 * i); e[2 * i + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setAttribute("bout", new THREE.BufferAttribute(e, 1));
    this.u = { centre: { value: new THREE.Vector3() }, temps: { value: 0 }, force: { value: 0 }, teinte: { value: new THREE.Color() } };
    this.gouttes = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, toneMapped: !Q.post,
      vertexShader: `attribute float bout; uniform vec3 centre; uniform float temps, force; varying float a;
        void main(){ vec3 b = vec3(${COTE}., ${HAUTB}., ${COTE}.), v = vec3(1.1, -11.5, .6), p = position + v * temps; p = mod(p - centre, b) - b * .5;
          float d = length(p); p -= v * bout * .042; a = (1. - smoothstep(8., 13., d)) * smoothstep(1.0, 2.6, d) * (1. - .8 * bout) * step(fract(position.x * 91.7), force) * ${Q.rang ? "1." : "1.5"};
          gl_Position = projectionMatrix * viewMatrix * vec4(p + centre - vec3(ORX, 0., ORZ), 1.); }`.replace("- vec3(ORX, 0., ORZ)", "+ vec3(modelMatrix[3].x, 0., modelMatrix[3].z)"),
      fragmentShader: `uniform vec3 teinte; varying float a; void main(){ gl_FragColor = vec4(teinte, a * .42);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }));
    this.gouttes.frustumCulled = false; this.gouttes.renderOrder = 14; this.gouttes.visible = false; scene.add(this.gouttes);
    document.addEventListener("visibilitychange", () => { if (this.A) document.hidden ? this.A.suspend() : this.A.resume(); });
    const s = () => { if (this.voulue) this.son(); }; addEventListener("keydown", s); addEventListener("pointerdown", s);
  }
  basculer(v = this.voulue ? 0 : 1) { this.voulue = v; if (v) this.son(); return v; }
  poser() { this.voulue = 1; this.pluie = this.mouille = this.flaques = this.couvert = 1; }     // tout de suite (paramètre d'URL)
  son() {
    if (this.A) return;
    try {
      const A = this.A = new (window.AudioContext || window.webkitAudioContext)(), b = A.createBuffer(1, A.sampleRate * 3, A.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const s = A.createBufferSource(), h = A.createBiquadFilter(), l = A.createBiquadFilter(); this.g = A.createGain(); this.g.gain.value = 0;
      s.buffer = b; s.loop = true; h.type = "highpass"; h.frequency.value = 500; l.type = "lowpass"; l.frequency.value = 4200; s.connect(h).connect(l).connect(this.g).connect(A.destination); s.start();
    } catch { this.A = null; }
  }
  // lumière d'un ciel couvert : appelé par regleHeure
  ciel(jour, soleil, haut, bas) {
    const c = this.couvert; soleil.intensity *= 1 - 0.9 * c; if (c <= 0) return;
    const g = 0.03 + 0.42 * jour; haut.lerp(new THREE.Color(g * 0.72, g * 0.80, g * 0.90), 0.88 * c); bas.lerp(new THREE.Color(g * 1.15, g * 1.20, g * 1.26), 0.85 * c);
  }
  maj(dt, temps, haut, bas) {
    const vers = (a, b, t) => (a < b ? Math.min(b, a + dt / t) : Math.max(b, a - dt / t)), v = this.voulue;
    this.couvert = vers(this.couvert, v, 9); this.pluie = vers(this.pluie, v && this.couvert > 0.4 ? 1 : 0, 7);
    this.mouille = vers(this.mouille, this.pluie > 0.1 ? 1 : 0, this.pluie > 0.1 ? 14 : 170); this.flaques = vers(this.flaques, this.pluie > 0.3 ? 1 : 0, this.pluie > 0.3 ? 30 : 240);
    if ((this.acc += dt) > 0.5 && Math.abs(this.vu - this.couvert) > 0.02 || this.vu !== this.couvert && (this.couvert === 0 || this.couvert === 1)) { this.acc = 0; this.vu = this.couvert; this.change(); }
    const cam = this.camera.position, x = cam.x, y = -cam.z;
    if ((this.accV += dt) > 0.7) {
      this.accV = 0; let n = 0; for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; if (this.dalles.batimentsPres(x + 22 * Math.sin(a), y + 22 * Math.cos(a)).length) n++; }
      const s = this.dalles.hauteur(x, y); this.villeV = Number.isNaN(s) || cam.y - s > 25 ? 0 : n / 6; this.abri = this.pluie > 0 && this.joueur.dedans(x, y, 0, cam.y);
    }
    this.ville = vers(this.ville, this.villeV, 1.5);
    EAUX[0] = this.mouille; EAUX[1] = this.flaques; EAUX[2] = this.pluie; EAUX[3] = temps % 1000; EAUX[4] = this.ville;
    EAUX.set([bas.r, bas.g, bas.b], 8); EAUX.set([haut.r, haut.g, haut.b], 12);
    const G = this.gouttes; G.visible = this.pluie > 0.01 && !this.abri;
    if (G.visible) { this.u.centre.value.copy(cam); this.u.temps.value = temps % 1000; this.u.force.value = this.pluie; this.u.teinte.value.copy(bas).multiplyScalar(0.8).addScalar(0.10); }
    if (this.g) this.g.gain.value = 0.07 * this.pluie * (this.abri ? 0.4 : 1);
  }
}
