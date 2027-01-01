// D'où viennent les données du territoire.
//   Jeu local : un dossier, un fichier par contenu (dalles/<k>/terrain.bin, ortho.jpg…).
//   Version publiée (outils/depots.py) : monde.json porte « depots » : { adresses: { "33": "../monde-ouvert-33/" }, secteurs: { "18_322": "33" } } ;
//   chaque secteur de 20 km (dalles, socle, lieux, eau) est dans un dépôt, allégé : photos WebP, le reste d'une dalle dans un paquet gzip
//   [longueur de l'entête, u32][entête JSON : nom -> [début, longueur, codage?]][contenus]. Codage « d » : altitudes en différences.
let base = "", depots = null, cote = 20, suites = new Map();      // suites : dalle -> adresse, pour celles qui ne tiennent pas dans le dépôt de leur département
const paquets = new Map(), GARDES = 80;

export function preparerSources(b, monde) { base = b; depots = monde.depots || null; cote = monde.cote; suites = new Map();
  for (const { a, d } of (depots && depots.suites) || []) for (const [x, ...p] of d) for (let i = 0; i < p.length; i += 2) for (let y = p[i]; y <= p[i + 1]; y++) suites.set(`${x}_${y}`, a);
}
const secteurDe = (k) => { const [x, y] = k.split("_"); return `${Math.floor(x / cote)}_${Math.floor(y / cote)}`; };
const racine = (s) => depots.adresses[depots.secteurs[s]], racineDalle = (k) => suites.get(k) || racine(secteurDe(k));
const lire = async (url) => { const r = await fetch(url, depots ? {} : { cache: "no-cache" }); if (!r.ok) throw new Error(`${r.status} ${url}`); return r; };
const degonfler = async (url) => new Response((await lire(url)).body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();

// altitudes 16 bits rangées en différences (ligne et colonne), suivies de base et pas
function redresser(t, w) {
  const n = (t.byteLength - 8) >> 1, r = new Uint16Array(t.slice(0, 2 * n)), q = new Uint8Array(t.byteLength), a = new Uint16Array(q.buffer, 0, n);
  for (let k = 0; k < n; k++) { const i = k % w; a[k] = r[k] + (k >= w ? a[k - w] : 0) + (i ? a[k - 1] : 0) - (k >= w && i ? a[k - w - 1] : 0); }
  q.set(new Uint8Array(t, 2 * n), 2 * n);
  return q.buffer;
}
function paquet(k) {
  let p = paquets.get(k);
  if (p) return p;
  p = degonfler(`${racineDalle(k)}dalles/${k}.paquet`).then((t) => { const n = new DataView(t).getUint32(0, true); return { t, d: 4 + n, e: JSON.parse(new TextDecoder().decode(new Uint8Array(t, 4, n))) }; });
  paquets.set(k, p); p.catch(() => paquets.delete(k));
  if (paquets.size > GARDES) paquets.delete(paquets.keys().next().value);
  return p;
}
// contenu d'un fichier de dalle ; null s'il n'existe pas
export async function lireDalle(k, nom) {
  if (!depots) { const r = await fetch(`${base}dalles/${k}/${nom}`, { cache: "no-cache" }); if (r.ok) return r.arrayBuffer(); if (r.status === 404) return null; throw new Error(`${r.status} ${k}/${nom}`); }
  const { t, d, e } = await paquet(k), f = e[nom];
  if (!f) return null;
  const c = t.slice(d + f[0], d + f[0] + f[1]);
  return f[2] === "d" ? redresser(c, f[3]) : c;
}
export const jsonDalle = async (k, nom) => { const t = await lireDalle(k, nom); return t && JSON.parse(new TextDecoder().decode(t)); };
export const photoDalle = (k, bas = false) => (depots ? `${racineDalle(k)}dalles/${k}${bas ? "_bas" : ""}.webp` : `${base}dalles/${k}/ortho${bas ? "_bas" : ""}.jpg`);

// secteurs : « 18_322 » (lieux) ou « 18_322_eau »
export async function lireSecteur(nom) {
  if (!depots) return (await lire(`${base}secteurs/${nom}.json`)).json();
  return JSON.parse(new TextDecoder().decode(await degonfler(`${racine(nom.replace("_eau", ""))}secteurs/${nom}.paquet`)));
}
export async function lireRelief(s) { return depots ? redresser(await degonfler(`${racine(s)}socle/${s}/relief.paquet`), 1001) : (await lire(`${base}socle/${s}/relief.bin`)).arrayBuffer(); }
export const photoSocle = (s, nom) => (depots ? `${racine(s)}socle/${s}/${nom}.webp` : `${base}socle/${s}/${nom}.jpg`);
export const carteSecteur = (s) => (depots ? `${racine(s)}secteurs/${s}.webp` : `${base}secteurs/${s}.jpg`);
