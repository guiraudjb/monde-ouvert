// Second fil du jeu : calcule les maisons d'une dalle pendant que le fil principal continue de dessiner.
import { calculerMaisons } from "./maisons_calcul.js";
onmessage = ({ data }) => {
  try {
    const it = calculerMaisons(data.d); let r; do r = it.next(); while (!r.done);
    postMessage({ n: data.n, r: r.value }, r.value.parties.flatMap((q) => [q.p.buffer, q.uv.buffer, q.n.buffer, q.c.buffer]));
  } catch (e) { postMessage({ n: data.n, erreur: String((e && e.stack) || e) }); }
};
postMessage({ pret: true });
