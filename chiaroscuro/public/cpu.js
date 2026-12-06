/* CHIAROSCURO – avversario CPU.
   Usa solo la vista del suo posto (come un giocatore vero): colori delle tazze
   e numeri già scoperti, mai la disposizione dell'avversario. */
import { NUM_TAZZE, SOMMA_MAX, COPIE_PER_CIFRA, FASCE } from "./regole.js";

/* Tutte le disposizioni valide (7 cifre non decrescenti, max 2 per cifra, somma ≤ 30). */
const TUTTE = (() => {
  const out = [];
  const giro = (pref, da, somma) => {
    if (pref.length === NUM_TAZZE) { out.push(pref.slice()); return; }
    for (let v = da; v <= 9; v++) {
      if (somma + v * (NUM_TAZZE - pref.length) > SOMMA_MAX) break;
      const copie = pref.filter((x) => x === v).length;
      if (copie >= COPIE_PER_CIFRA) continue;
      pref.push(v); giro(pref, v, somma + v); pref.pop();
    }
  };
  giro([], 0, 0);
  return out;
})();

const somma = (t) => t.reduce((a, b) => a + b, 0);
const caso = (arr, rnd) => arr[Math.floor(rnd() * arr.length)];

/* Disposizione della CPU: una a caso tra quelle che usano quasi tutti i 30 punti. */
export function scegliDisposizione(rnd = Math.random) {
  const buone = TUTTE.filter((t) => somma(t) >= SOMMA_MAX - 1);
  return caso(buone, rnd).slice();
}

/* Una disposizione è compatibile se per ogni fascia i valori già scoperti
   stanno nelle tazze di quella fascia (non si sa se a destra o a sinistra). */
function compatibile(t, scoperti) {
  for (let f = 0; f < 4; f++) {
    const posti = f === 3 ? [3] : [f, 6 - f];
    const valori = posti.map((p) => t[p]);
    for (const v of scoperti[f]) {
      const i = valori.indexOf(v);
      if (i < 0) return false;
      valori.splice(i, 1);
    }
  }
  return true;
}

/* Distribuzione probabile del numero nella tazza (di fascia f) appena giocata dall'avversario. */
function stimaValore(vista, f) {
  const scoperti = [[], [], [], []];
  for (const r of vista.storico) scoperti[r.sua.fascia].push(r.sua.valore);
  // Peso maggiore alle disposizioni "piene" (vicine a 30): è quello che fa quasi chiunque.
  const conta = new Array(10).fill(0);
  let tot = 0;
  for (const t of TUTTE) {
    if (!compatibile(t, scoperti)) continue;
    const peso = 1 + Math.max(0, somma(t) - 20) ** 2;
    const posti = f === 3 ? [3] : [f, 6 - f];
    const restanti = posti.map((p) => t[p]);
    for (const v of scoperti[f]) restanti.splice(restanti.indexOf(v), 1);
    for (const v of restanti) { conta[v] += peso / restanti.length; tot += peso / restanti.length; }
  }
  return conta.map((c) => (tot ? c / tot : 0.1));
}

/* Quale tazza giocare (indice 0–6). */
export function scegliTazza(vista, rnd = Math.random) {
  const mie = vista.io.tazze;
  const libere = mie.map((_, i) => i).filter((i) => !vista.io.giocate[i]);
  const sua = vista.banco.find((b) => !b.mia);

  if (!sua) {
    // Apro io: una tazza a caso, con una leggera preferenza per i numeri medi.
    const pesi = libere.map((i) => 1 + (mie[i] >= 3 && mie[i] <= 6 ? 1 : 0));
    let x = rnd() * pesi.reduce((a, b) => a + b, 0);
    for (let k = 0; k < libere.length; k++) { x -= pesi[k]; if (x <= 0) return libere[k]; }
    return libere.at(-1);
  }

  // Rispondo: la tazza più bassa che vince con buona probabilità; altrimenti sacrifico la più bassa.
  const p = stimaValore(vista, sua.fascia);
  const pVince = (v) => p.slice(0, v).reduce((a, b) => a + b, 0);
  const ordinate = [...libere].sort((a, b) => mie[a] - mie[b]);
  const soglia = 0.6 + rnd() * 0.2;
  const vincente = ordinate.find((i) => pVince(mie[i]) >= soglia);
  if (vincente !== undefined) return vincente;
  const migliore = ordinate.at(-1);
  return pVince(mie[migliore]) >= 0.4 ? migliore : ordinate[0];
}
