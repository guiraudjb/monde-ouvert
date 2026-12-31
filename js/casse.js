// Décor cassé par les véhicules : l'élément (panneau, borne, barrière, glissière, arbre) quitte les maillages communs de sa
// dalle, vole ou bascule dans le sens du choc, puis reste couché au sol. Il est de nouveau debout quand la dalle est rechargée.
import * as THREE from "../vendor/three.module.min.js";

const DUREE = 90, MAX = 40;
const NOMS = { panneau: "Panneau arraché", borne: "Borne arrachée", barriere: "Barrière enfoncée", glissiere: "Glissière enfoncée", arbre: "Arbre abattu", lampadaire: "Lampadaire renversé", etal: "Étal renversé" };

// sommets d..f d'un maillage commun : copiés dans un maillage à part, puis réduits à un point dans l'original
function extraire(mesh, d, f, x, y, z) {
  const g = new THREE.BufferGeometry();
  for (const [n, a] of Object.entries(mesh.geometry.attributes)) {
    const t = a.itemSize;
    g.setAttribute(n, new THREE.BufferAttribute(a.array.slice(d * t, f * t), t));
  }
  g.translate(-x, -y, -z);
  const p = mesh.geometry.attributes.position, A = p.array, [a, b, c] = [A[d * 3], A[d * 3 + 1], A[d * 3 + 2]];
  for (let i = d * 3; i < f * 3; i += 3) { A[i] = a; A[i + 1] = b; A[i + 2] = c; }
  p.needsUpdate = true;
  const m = new THREE.Mesh(g, mesh.material);
  m.castShadow = m.receiveShadow = true;
  return m;
}
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

export class Casse {
  constructor(scene, monde) { Object.assign(this, { scene, monde }); this.debris = []; }

  // el : élément de signalisation.js ou de dalles.js ; cap et v : sens et vitesse du choc
  detacher(el, cap, v) {
    if (el.casse) return null;
    el.casse = true;
    const G = new THREE.Group();
    let z = el.z;
    if (el.genre === "arbre") {
      const [feuilles, tronc, r] = el.arbre() || [];
      if (!tronc) return null;
      z = this.monde.marche(el.x, el.y);
      const M = new THREE.Matrix4(), base = new THREE.Matrix4().makeTranslation(-(el.x - el.o[0]), -z, -(el.o[1] - el.y));
      for (const inst of [feuilles, tronc]) {
        const m = new THREE.Mesh(inst.geometry, inst.material); inst.getMatrixAt(r, M);
        m.matrixAutoUpdate = false; m.matrix.copy(base).multiply(M); m.castShadow = true; m.userData.commun = true; G.add(m);
        inst.setMatrixAt(r, ZERO); inst.instanceMatrix.needsUpdate = true;
      }
    } else if (el.objet) G.add(el.objet());
    else for (const { s, d, f } of el.morceaux) if (s.maille) G.add(extraire(s.maille, d / 3, f / 3, el.x - el.o[0], z, el.o[1] - el.y));
    if (Number.isNaN(z)) return null;
    this.basculer(G, el.x, el.y, z, cap, el.genre === "arbre" ? 0 : v, el.genre === "arbre" ? 1.1 : 3.2, el.genre === "glissiere" ? 0.9 : 1.5);
    return NOMS[el.genre] || "Décor cassé";
  }

  // objet posé en (x, y, z) qui part dans le sens du choc et se couche (angle final en radians)
  basculer(objet, x, y, z, cap, v, vitesse, angle = 1.5) {
    this.scene.add(objet);
    const D = { objet, x, y, z, vx: Math.sin(cap) * v * 0.7, vy: Math.cos(cap) * v * 0.7, vz: Math.min(5, v * 0.22), a: 0, va: vitesse, angle, axe: new THREE.Vector3(-Math.cos(cap), 0, -Math.sin(cap)), tour: (Math.random() - 0.5) * v * 0.25, t: 0, lacet: 0 };
    this.debris.push(D); this.poser(D);
    if (this.debris.length > MAX) this.retirer(this.debris.shift());
    return D;
  }
  poser(D) {
    D.objet.position.set(D.x, D.z, -D.y);
    D.objet.quaternion.setFromAxisAngle(D.axe, D.a).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), D.lacet));
  }
  retirer(D) { this.scene.remove(D.objet); D.objet.traverse((o) => { if (o.geometry && !o.userData.commun) o.geometry.dispose(); }); }
  maj(dt) {
    this.debris = this.debris.filter((D) => {
      if ((D.t += dt) > DUREE) { this.retirer(D); return false; }
      if (D.fini) return true;
      const s = this.monde.marche(D.x + D.vx * dt, D.y + D.vy * dt);
      if (Number.isNaN(s)) { this.retirer(D); return false; }
      D.x += D.vx * dt; D.y += D.vy * dt; D.vz -= 9.81 * dt; D.z += D.vz * dt;
      if (D.z <= s + 0.05) { D.z = s + 0.05; D.vz = D.vz < -2 ? -D.vz * 0.25 : 0; const k = Math.exp(-dt * 4); D.vx *= k; D.vy *= k; D.tour *= k; }
      D.va += D.va * 1.5 * dt; D.a = Math.min(D.angle, D.a + D.va * dt); D.lacet += D.tour * dt;
      this.poser(D);
      D.fini = D.a >= D.angle && Math.hypot(D.vx, D.vy) < 0.15 && D.vz === 0;
      return true;
    });
  }
}
