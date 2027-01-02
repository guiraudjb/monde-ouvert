// Origine flottante : le jeu garde ses coordonnées (m, repère de Duras) ; la scène entière, caméra comprise, est décalée
// près du joueur. Les shaders, en 32 bits, ne voient que de petites valeurs : à 600 km de Duras l'erreur était de 6 cm.
// Seules les matrices « monde » de Three changent : position d'un objet = repère du jeu, matrixWorld = repère décalé.
import * as THREE from "../vendor/three.module.min.js";

// pas commun aux motifs du sol (1,3, 23, 3 et 17 m, monde.js) : leur dessin ne saute pas quand l'origine change
const PAS = 15249, SEUIL = 11000;
export const ORIGINE = { x: 0, z: 0 };       // point du jeu (x, z de Three) placé en (0, 0) de la scène

export function preparerOrigine(scene, camera) {
  scene.add(camera);
  const m = new THREE.Matrix4();              // lookAt de Three attend un point du repère décalé : ici, du repère du jeu
  camera.lookAt = (x, y, z) => { m.lookAt(camera.position, x.isVector3 ? x : new THREE.Vector3(x, y, z), camera.up); camera.quaternion.setFromRotationMatrix(m); };
}
// vrai si l'origine vient de changer ; figes : groupes dont les matrices ne sont calculées qu'une fois
// Objets qui ne bougent jamais : three recalcule sinon la position de chacun à chaque image (plus de 2 000 par ville).
// Le parcours n'a lieu que lorsque le groupe le permet (matrixWorldAutoUpdate), c'est-à-dire ici et à l'ajout.
export function figer(g) {
  const maj = g.updateMatrixWorld; g.updateMatrixWorld = function (force) { if (this.matrixWorldAutoUpdate) maj.call(this, force); };
  g.matrixWorldAutoUpdate = true; g.updateMatrixWorld(true); g.matrixWorldAutoUpdate = false;
  // surfaces plates transparentes à double face : un seul passage au lieu de deux (three redemande sinon le programme à chaque dessin)
  g.traverse((o) => { for (const m of [].concat(o.material || [])) if (m.transparent && m.side === THREE.DoubleSide) m.forceSinglePass = true; });
}
export function majOrigine(scene, camera, figes) {
  const { x, z } = camera.position;
  if (Math.abs(x - ORIGINE.x) < SEUIL && Math.abs(z - ORIGINE.z) < SEUIL) return false;
  ORIGINE.x = Math.round(x / PAS) * PAS; ORIGINE.z = Math.round(z / PAS) * PAS;
  scene.position.set(-ORIGINE.x, 0, -ORIGINE.z);
  scene.updateMatrix(); scene.matrixWorld.copy(scene.matrix);
  for (const g of figes) {
    g.matrixWorldAutoUpdate = true; g.updateMatrixWorld(true); g.matrixWorldAutoUpdate = false;
  }
  return true;
}
