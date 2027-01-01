// Effets d'image : occlusion ambiante, lumière volumétrique, halo (bloom), étalonnage. Q.post dit ce que chaque qualité s'offre :
// { ech : anticrénelage, ao, miroir, rais : pas de la marche dans l'ombre du soleil, div : réduction de la lumière volumétrique, halo : étages }
import * as THREE from "../vendor/three.module.min.js";
import { Q, MIROIR } from "./rendu.js";
import { LAMPES } from "./lumieres.js";

const IGN = "fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))";
const PROF = "float prof(vec2 q){ float d = texture2D(z, q).r * 2. - 1.; return 2. * plans.x * plans.y / (plans.y + plans.x - d * (plans.y - plans.x)); }";
export class Effets {
  constructor(renderer) {
    this.r = renderer; const P = this.P = Q.post;
    // 11 + 11 + 10 bits par point quand la carte le permet : deux fois moins de mémoire à remuer qu'en 16 bits flottants
    const leger = P.leger && renderer.extensions.has("EXT_color_buffer_float"), t = () => ({ value: null }), v2 = () => ({ value: new THREE.Vector2() });
    const cible = (o = {}) => { const c = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...o }); if (leger) { c.texture.format = THREE.RGBFormat; c.texture.internalFormat = "R11F_G11F_B10F"; } return c; };
    const image = () => cible({ depthBuffer: true, samples: P.ech, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.image = image(); this.avant = P.miroir ? image() : null;      // la précédente sert de miroir aux sols mouillés
    this.vp = new THREE.Matrix4(); this.o = P.ao ? [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false })) : null;
    this.v = [0, 1].map(() => cible()); this.h = Array.from({ length: P.halo }, () => cible());
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.s = new THREE.Scene(); this.s.add(this.q);
    const vs = "varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }";
    const m = (fragmentShader, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...o });
    this.flou = m(`uniform sampler2D t; uniform vec2 d; varying vec2 v; void main(){ vec3 c = texture2D(t, v).rgb * .227;
      c += (texture2D(t, v + d*1.385).rgb + texture2D(t, v - d*1.385).rgb) * .316 + (texture2D(t, v + d*3.231).rgb + texture2D(t, v - d*3.231).rgb) * .0703; gl_FragColor = vec4(c, 1.); }`, { t: t(), d: v2() });
    // halo : réductions successives (la première ne garde que ce qui éblouit), puis remontée en tente
    this.descend = m(`uniform sampler2D t; uniform vec2 d; uniform float seuil; varying vec2 v; vec3 lire(vec2 o){ vec3 c = min(texture2D(t, v + o * d).rgb, vec3(14.)); return c; }
      void main(){ vec3 c = lire(vec2(0.)) * 4. + lire(vec2(1.,1.)) + lire(vec2(-1.,1.)) + lire(vec2(1.,-1.)) + lire(vec2(-1.,-1.)); c *= .125;
        if (seuil > 0.) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(seuil, seuil * 2.4, l); } gl_FragColor = vec4(c, 1.); }`, { t: t(), d: v2(), seuil: { value: 0 } });
    this.monte = m(`uniform sampler2D t; uniform vec2 d; varying vec2 v; void main(){ vec3 c = vec3(0.);
      for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1. : 1., i == 0 || i == 2 ? -1. : 1.); c += texture2D(t, v + o * d).rgb * 2. + texture2D(t, v + vec2(o.x + o.y, o.y - o.x) * d).rgb; }
      gl_FragColor = vec4(c / 12., 1.); }`, { t: t(), d: v2() }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    if (P.ao) this.ao = m(`uniform sampler2D z; uniform vec2 pas, plans; uniform vec4 proj; varying vec2 v; ${PROF}
      vec3 pos(vec2 q){ float d = prof(q); return vec3((q * 2. - 1.) * proj.xy * d, -d); }
      void main(){ vec3 p = pos(v); if (-p.z > 160.) { gl_FragColor = vec4(1.); return; }
        vec3 a = pos(v + vec2(pas.x, 0.)) - p, b = p - pos(v - vec2(pas.x, 0.)), c = pos(v + vec2(0., pas.y)) - p, e = p - pos(v - vec2(0., pas.y));
        vec3 n = normalize(cross(abs(a.z) < abs(b.z) ? a : b, abs(c.z) < abs(e.z) ? c : e));
        float R = 1.1, ang = ${IGN} * 6.2832, s = 0.; vec2 k = R / (proj.xy * max(-p.z, 1.)) * .5; k = min(k, vec2(.12));
        for (int i = 0; i < 12; i++) { float r = sqrt((float(i) + .5) / 12.); ang += 2.39996; vec3 d = pos(v + vec2(cos(ang), sin(ang)) * r * k) - p; float l = length(d) + 1e-4; s += max(dot(n, d) / l - .12, 0.) * (1. - smoothstep(R * .6, R * 1.6, l)); }
        gl_FragColor = vec4(vec3(mix(clamp(1. - s / 12. * 2.3, .25, 1.), 1., smoothstep(90., 160., -p.z))), 1.); }`, { z: t(), pas: v2(), plans: v2(), proj: { value: new THREE.Vector4() } });
    // lumière volumétrique : l'air éclairé par le soleil, moins ce que l'ombre portée lui cache ; la nuit, l'air autour des lampadaires
    const NL = LAMPES.length / 4;
    this.vol = m(`#include <packing>
      uniform sampler2D z, ombre; uniform vec2 plans; uniform vec4 proj, lampes[${NL}]; uniform mat4 monde, versOmbre; uniform vec3 soleil, coul; uniform float portee, nuit; varying vec2 v; ${PROF}
      void main(){ float d = prof(v); vec3 r = vec3((v * 2. - 1.) * proj.xy, -1.); float L = length(r); r /= L; float fin = d * L; vec3 s = vec3(0.);
        if (coul.r > .001) { float D = min(fin, portee), n = 0.; vec4 a = versOmbre * monde * vec4(0., 0., 0., 1.), b = versOmbre * vec4(mat3(monde) * r, 0.); float g = ${IGN}, hy = (mat3(monde) * r).y;
          for (int i = 0; i < ${P.rais}; i++) { float x = (float(i) + g) / ${P.rais}.; x *= x; float t = x * D, w = 2. * sqrt(x); vec3 p = a.xyz + b.xyz * t; bool dans = all(greaterThan(p, vec3(0.))) && all(lessThan(p, vec3(1.)));
            float o = dans ? step(p.z - .0008, unpackRGBAToDepth(texture2D(ombre, p.xy))) : 1.; n += o * w * exp(-max(hy * t, 0.) * .03); }
          n *= D / ${P.rais}.; float mu = dot(r, soleil), ph = .12 + .16 / pow(1.25 - mu, 1.5); s += coul * ph * n; }
        if (nuit > .01) for (int i = 0; i < ${NL}; i++) { vec4 l = lampes[i]; if (l.w <= 0.) continue; float m = dot(r, l.xyz), q = sqrt(max(dot(l.xyz, l.xyz) - m * m, .04)); s += vec3(1., .66, .34) * l.w * nuit * (atan((fin - m) / q) + atan(m / q)) / q * exp(-q * .22); }
        gl_FragColor = vec4(s, 1.); }`, { z: t(), ombre: t(), plans: v2(), proj: { value: new THREE.Vector4() }, lampes: { value: LAMPES }, monde: { value: new THREE.Matrix4() }, versOmbre: { value: null }, soleil: { value: new THREE.Vector3() }, coul: { value: new THREE.Color() }, portee: { value: Q.demiOmbre * 1.4 }, nuit: { value: 0 } });
    // image finale : halo, air éclairé, tons (ACES), étalonnage selon l'heure et le temps, vignette, grain
    this.fin = m(`uniform sampler2D t, h, vo; ${P.ao ? "uniform sampler2D ao;" : ""} uniform vec3 ombres, clairs; uniform vec2 regl; varying vec2 v; void main(){
      vec3 c = texture2D(t, v).rgb; ${P.ao ? "c *= mix(texture2D(ao, v).r, 1., smoothstep(1.2, 3., max(c.r, max(c.g, c.b))));" : ""} vec3 a = texture2D(vo, v).rgb; c = c * (1. - min(.5, a.g * .35)) + a; c += texture2D(h, v).rgb * ${(0.62 / P.halo).toFixed(3)};
      float g = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5; gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      vec3 k = gl_FragColor.rgb; float l = dot(k, vec3(.2126, .7152, .0722)); k = mix(vec3(l), k, regl.x); k *= mix(ombres, clairs, smoothstep(.08, .75, l)); k = mix(k, k * k * (3. - 2. * k), regl.y);
      vec2 w = v - .5; k *= 1. - .27 * smoothstep(.18, .62, dot(w, w) * 1.25); gl_FragColor.rgb = k + g * 3.2 / 255.; }`,
      { t: t(), h: t(), vo: t(), ao: t(), ombres: { value: new THREE.Vector3(1, 1, 1) }, clairs: { value: new THREE.Vector3(1, 1, 1) }, regl: { value: new THREE.Vector2(1, 0) } }, { toneMapped: true });
    this.dim = new THREE.Vector2(); this.air = 0; this.nuit = 0;
  }
  // étalonnage et densité de l'air : appelé quand l'heure ou le ciel change. jour 0..1, chaud : soleil bas 0..1, couvert 0..1
  regler(heure, jour, chaud, couvert) {
    const m = (a, b, t) => a + (b - a) * t, u = this.fin.uniforms, dore = chaud * jour * (1 - couvert), nuit = 1 - jour, matin = heure > 4 && heure < 10 ? 1 : 0;
    const L = [[1, 1, 1], [0.96, 1.0, 1.04], [0.90, 0.97, 1.14], [0.95, 1.01, 1.03]], C = [[1.01, 1, 0.985], [1.07, 1.0, 0.90], [1.0, 1.0, 1.03], [0.985, 1.0, 1.015]], w = [dore, nuit, couvert * jour];
    for (const [cible, T] of [[u.ombres.value, L], [u.clairs.value, C]]) { const r = [...T[0]]; w.forEach((p, i) => r.forEach((_, k) => { r[k] = m(r[k], T[i + 1][k], p); })); cible.fromArray(r); }
    u.regl.value.set(1 + 0.10 * dore + 0.04 * nuit - 0.12 * couvert, 0.12 + 0.10 * dore + 0.05 * nuit - 0.08 * couvert);
    this.air = (0.0012 + 0.0034 * chaud * (matin ? 1.2 : 1)) * (1 - 0.8 * couvert); this.nuit = nuit * (0.0015 + 0.0015 * couvert);
  }
  passe(mat, cible) { this.q.material = mat; this.r.setRenderTarget(cible); this.r.render(this.s, this.cam); }
  rendre(scene, camera, soleil) {
    const r = this.r, P = this.P, { x: L, y: H } = r.getDrawingBufferSize(this.dim), taille = (c, d) => c.setSize(Math.max(2, Math.ceil(L / d)), Math.max(2, Math.ceil(H / d)));
    if (this.image.width !== L || this.image.height !== H) { this.image.setSize(L, H); if (this.avant) this.avant.setSize(L, H); if (this.o) this.o.forEach((c) => taille(c, 2)); this.v.forEach((c) => taille(c, P.div)); this.h.forEach((c, k) => taille(c, (P.leger ? 4 : 2) << k)); }
    camera.updateMatrixWorld();
    if (this.avant) { [this.image, this.avant] = [this.avant, this.image]; MIROIR.tPrec.value = this.avant.texture; MIROIR.zPrec.value = this.avant.depthTexture; MIROIR.plansPrec.value.set(camera.near, camera.far); MIROIR.mPrec.value.multiplyMatrices(this.vp, camera.matrixWorld); }
    r.setRenderTarget(this.image); r.render(scene, camera); this.vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const om = r.shadowMap.autoUpdate, ef = r.autoClear; r.shadowMap.autoUpdate = false;
    const h0 = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom, F = this.flou.uniforms, u = this.fin.uniforms, z = this.image.depthTexture;
    const flouter = (A, B, k) => { F.t.value = A.texture; F.d.value.set(k / A.width, 0); this.passe(this.flou, B); F.t.value = B.texture; F.d.value.set(0, k / A.height); this.passe(this.flou, A); };
    if (this.ao) { const w = this.ao.uniforms; w.z.value = z; w.pas.value.set(1 / L, 1 / H); w.plans.value.set(camera.near, camera.far); w.proj.value.set(h0 * camera.aspect, h0, 0, 0); this.passe(this.ao, this.o[0]); flouter(this.o[0], this.o[1], 0.75); u.ao.value = this.o[0].texture; }
    { const w = this.vol.uniforms, S = soleil && soleil.shadow.map && r.shadowMap.enabled ? soleil : null; w.z.value = z; w.plans.value.set(camera.near, camera.far); w.proj.value.set(h0 * camera.aspect, h0, 0, 0); w.monde.value.copy(camera.matrixWorld); w.nuit.value = this.nuit;
      if (S) { w.ombre.value = S.shadow.map.texture; w.versOmbre.value = S.shadow.matrix; w.soleil.value.copy(S.userData.dir).transformDirection(camera.matrixWorldInverse); w.coul.value.copy(S.color).multiplyScalar(S.intensity * this.air); } else { w.coul.value.setRGB(0, 0, 0); w.versOmbre.value ||= new THREE.Matrix4(); }
      this.passe(this.vol, this.v[0]); flouter(this.v[0], this.v[1], 1); u.vo.value = this.v[0].texture; }
    const D = this.descend.uniforms, M = this.monte.uniforms; let src = this.image;
    this.h.forEach((c, k) => { D.t.value = src.texture; D.d.value.set((P.leger && !k ? 1.5 : 1) / src.width, (P.leger && !k ? 1.5 : 1) / src.height); D.seuil.value = k ? 0 : 1.25; this.passe(this.descend, c); src = c; });
    r.autoClear = false; for (let k = this.h.length - 1; k > 0; k--) { M.t.value = this.h[k].texture; M.d.value.set(1 / this.h[k].width, 1 / this.h[k].height); this.passe(this.monte, this.h[k - 1]); } r.autoClear = ef;
    u.t.value = this.image.texture; u.h.value = this.h[0].texture; this.passe(this.fin, null); r.shadowMap.autoUpdate = om;
  }
}
