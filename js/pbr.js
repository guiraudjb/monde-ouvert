// Matières numérisées (Poly Haven, CC0 ; outils/matieres/emballer.py) : couleur, relief et rugosité, dans deux textures à couches partagées par tout le décor.
// Posées dans le repère de la dalle (le long des murs, dans la pente des toits, à plat au sol) : aucune coordonnée à ajouter aux objets.
import * as THREE from "../vendor/three.module.min.js";
const N = 512, NOMS = ["pierre", "enduit", "brique", "tuile", "ardoise", "asphalte", "gravier", "herbe", "terre", "beton"];
// côté couvert par une image (m) : diviseur de 1000, pour se raccorder d'une dalle à l'autre
const COTE = { pierre: 2, enduit: 2, brique: 2.5, tuile: 2.5, ardoise: 2.5, asphalte: 2.5, gravier: 2, herbe: 2, terre: 2, beton: 2.5 };
const FORCE = { pierre: 1, enduit: 0.6, brique: 1, tuile: 1.1, ardoise: 0.8, asphalte: 0.7, gravier: 1, herbe: 0.9, terre: 0.9, beton: 0.6 };
export const PBR = !new URLSearchParams(location.search).has("sanspbr");
export const couche = (n) => NOMS.indexOf(n);
// neutre tant que les images ne sont pas là : couleur 1, normale droite
function couches() {
  const t = new THREE.DataArrayTexture(new Uint8Array(N * N * 4 * NOMS.length).fill(128), N, N, NOMS.length);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return { value: t };
}
export const REGLAGE = { relief: true };      // rendu.js l'enlève aux petites cartes
export const SCANS = PBR ? { pbrC: couches(), pbrR: couches() } : {};
async function lire(nom, u) {
  const r = await fetch(new URL(nom, import.meta.url)); if (!r.ok) throw new Error(r.status + " " + nom);
  const im = await createImageBitmap(await r.blob(), { colorSpaceConversion: "none" }), c = document.createElement("canvas"); c.width = N; c.height = N;
  const g = c.getContext("2d", { willReadFrequently: true });
  for (let k = 0; k < NOMS.length; k++) {      // une case à la fois, retournée : la première ligne est en bas
    g.setTransform(1, 0, 0, -1, 0, N); g.drawImage(im, 0, k * N, N, N, 0, 0, N, N);
    u.value.image.data.set(g.getImageData(0, 0, N, N).data, k * N * N * 4); await new Promise((f) => setTimeout(f));
  }
  im.close(); u.value.needsUpdate = true;
}
if (PBR) Promise.all([lire("pbr_couleur.webp", SCANS.pbrC), lire("pbr_relief.webp", SCANS.pbrR)]).catch((e) => console.warn("matières", e));

export const ENTETE = "uniform highp sampler2DArray pbrC, pbrR; varying vec3 vLs, vNs; vec3 pbrCouleur(vec2 q, float k) { vec3 c = texture(pbrC, vec3(q, k)).rgb; return 4.0 * c * c; }";
export const SOMMET = (s) => s.replace("#include <common>", "#include <common>\nvarying vec3 vLs, vNs;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvLs = position; vNs = normal;");
// nom : matière ; couleur : teinte moyenne du fond (là où le dessin est transparent) ; sans couleur, la matière module le dessin existant
export function scanner(m, nom, couleur = null, part = 1) {
  if (!PBR) return m;
  const avant = m.onBeforeCompile, cle0 = m.customProgramCacheKey ? m.customProgramCacheKey() : "", k = couche(nom).toFixed(1), L = (1 / COTE[nom]).toFixed(4), c = couleur && new THREE.Color(couleur), v = (x) => x.toFixed(4);
  m.onBeforeCompile = (sh, r) => {
    avant.call(m, sh, r); Object.assign(sh.uniforms, SCANS); sh.vertexShader = SOMMET(sh.vertexShader);
    if (REGLAGE.relief || m.isMeshStandardMaterial) sh.fragmentShader = sh.fragmentShader.replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
  { vec2 ns = (${m.isMeshStandardMaterial ? "rs" : `texture(pbrR, vec3(qs, ${k}))`}.rg - 0.502) * ${v(2 * FORCE[nom])} * ps; normal = normalize(normal + mat3(viewMatrix) * (Ts * ns.x + Bs * ns.y) * faceDirection); }`);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + ENTETE)
      .replace("#include <color_fragment>", `
  vec3 Ns = normalize(vNs), Ts = abs(Ns.y) > 0.94 ? vec3(1.0, 0.0, 0.0) : normalize(vec3(Ns.z, 0.0, -Ns.x)), Bs = cross(Ns, Ts); vec2 qs = vec2(dot(vLs, Ts), dot(vLs, Bs)) * ${L};
  vec3 cs = pbrCouleur(qs, ${k}); float ps = ${couleur ? "1.0 - diffuseColor.a" : v(part)};
  ${couleur ? `diffuseColor.rgb += diffuse * vec3(${v(c.r)}, ${v(c.g)}, ${v(c.b)}) * cs * ps; diffuseColor.a = opacity;` : `diffuseColor.rgb *= mix(vec3(1.0), cs, ps);`}
  #include <color_fragment>`)
      .replace("#include <roughnessmap_fragment>", `vec4 rs = texture(pbrR, vec3(qs, ${k}));\n  #include <roughnessmap_fragment>\n  roughnessFactor = mix(roughnessFactor, clamp(rs.b * 1.05, 0.05, 1.0), ps);`);
  };
  m.customProgramCacheKey = () => `${cle0}scan${nom}${couleur || part}`;
  return m;
}
