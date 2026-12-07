/* CHIAROSCURO – regole del gioco (funzioni pure, usate sia dal server sia dalla pagina).
   Lo stato completo vive solo sul server; ai giocatori arriva vistaPer(stato, posto),
   che nasconde i numeri dell'avversario finché non vengono svelati. */

export const NUM_TAZZE = 7;
export const SOMMA_MAX = 30;
export const COPIE_PER_CIFRA = 2;

/* Fascia di colore di ogni tazza: 0 nero (estremi), 1 grigio scuro, 2 grigio chiaro, 3 bianco (centro). */
export const FASCE = [0, 1, 2, 3, 2, 1, 0];
export const NOMI_FASCE = ["nera", "grigio scuro", "grigio chiaro", "bianca"];

/* Controlla una disposizione: 7 cifre 0–9, al massimo 2 per cifra,
   in ordine non decrescente da sinistra a destra, somma ≤ 30. Restituisce un messaggio d'errore o null. */
export function erroreDisposizione(valori) {
  if (!Array.isArray(valori) || valori.length !== NUM_TAZZE) return `Servono ${NUM_TAZZE} cubi, uno per tazza.`;
  const conta = new Array(10).fill(0);
  for (const v of valori) {
    if (!Number.isInteger(v) || v < 0 || v > 9) return "Ogni cubo deve essere una cifra da 0 a 9.";
    if (++conta[v] > COPIE_PER_CIFRA) return `Hai solo ${COPIE_PER_CIFRA} cubi con il ${v}.`;
  }
  for (let i = 1; i < valori.length; i++) {
    if (valori[i] < valori[i - 1]) return "I numeri devono crescere (o restare uguali) da sinistra a destra.";
  }
  const somma = valori.reduce((a, b) => a + b, 0);
  if (somma > SOMMA_MAX) return `La somma è ${somma}: non può superare ${SOMMA_MAX}.`;
  return null;
}

function nuovoGiocatore(id, nome) {
  return { id, nome, tazze: null, giocate: new Array(NUM_TAZZE).fill(false), punti: 0, vittorie: 0, rivincita: false };
}

export function statoIniziale() {
  return { fase: "attesa", giocatori: [], partita: 0, moneta: null, round: 0, turno: null, banco: [], storico: [], vincitore: null };
}

/* Chi apre il round r: il vincitore del lancio di moneta apre il primo, poi si alterna. */
export function primoDelRound(stato, r) {
  return (stato.moneta + r) % 2;
}

function iniziaDisposizione(stato) {
  stato.partita += 1;
  stato.fase = "disposizione";
  stato.round = 0;
  stato.banco = [];
  stato.storico = [];
  stato.vincitore = null;
  stato.turno = null;
  stato.moneta = null;
  for (const g of stato.giocatori) {
    g.tazze = null;
    g.giocate = new Array(NUM_TAZZE).fill(false);
    g.punti = 0;
    g.rivincita = false;
  }
}

/* Entra (o rientra) nella stanza. Restituisce il posto (0 o 1). */
export function entra(stato, id, nome) {
  nome = String(nome || "").trim().slice(0, 20) || "Giocatore";
  const esistente = stato.giocatori.findIndex((g) => g.id === id);
  if (esistente >= 0) {
    stato.giocatori[esistente].nome = nome;
    return esistente;
  }
  if (stato.giocatori.length >= 2) throw new Error("La stanza è piena: ci sono già due giocatori.");
  stato.giocatori.push(nuovoGiocatore(id, nome));
  if (stato.giocatori.length === 2) iniziaDisposizione(stato);
  return stato.giocatori.length - 1;
}

/* Applica l'azione di un giocatore. `casuale` restituisce un numero in [0,1) (per il lancio della moneta). */
export function applica(stato, posto, azione, casuale = Math.random) {
  const io = stato.giocatori[posto];
  if (!io) throw new Error("Non sei seduto al tavolo.");

  switch (azione.t) {
    case "disponi": {
      if (stato.fase !== "disposizione") throw new Error("Non è il momento di disporre i cubi.");
      if (io.tazze) throw new Error("Hai già confermato la tua disposizione.");
      const errore = erroreDisposizione(azione.valori);
      if (errore) throw new Error(errore);
      io.tazze = [...azione.valori];
      if (stato.giocatori.every((g) => g.tazze)) {
        stato.fase = "gioco";
        stato.moneta = casuale() < 0.5 ? 0 : 1;
        stato.turno = primoDelRound(stato, 0);
      }
      return;
    }

    case "gioca": {
      if (stato.fase !== "gioco") throw new Error("La partita non è in corso.");
      if (stato.turno !== posto) throw new Error("Non è il tuo turno.");
      const t = azione.tazza;
      if (!Number.isInteger(t) || t < 0 || t >= NUM_TAZZE) throw new Error("Tazza non valida.");
      if (io.giocate[t]) throw new Error("Hai già giocato quella tazza.");
      io.giocate[t] = true;
      stato.banco.push({ posto, tazza: t });
      if (stato.banco.length === 1) {
        stato.turno = 1 - posto;
        return;
      }
      chiudiRound(stato);
      return;
    }

    case "rivincita": {
      if (stato.fase !== "fine") throw new Error("La partita non è ancora finita.");
      io.rivincita = true;
      if (stato.giocatori.every((g) => g.rivincita)) iniziaDisposizione(stato);
      return;
    }

    default:
      throw new Error("Azione sconosciuta.");
  }
}

function chiudiRound(stato) {
  const giocate = stato.banco.map(({ posto, tazza }) => ({
    posto, tazza, fascia: FASCE[tazza], valore: stato.giocatori[posto].tazze[tazza],
  }));
  const [a, b] = giocate;
  let vincitore = null; // pareggio: nessun punto
  if (a.valore !== b.valore) vincitore = a.valore > b.valore ? a.posto : b.posto;
  if (vincitore !== null) stato.giocatori[vincitore].punti += 1;
  stato.storico.push({ round: stato.round, primo: a.posto, giocate, vincitore });
  stato.banco = [];
  stato.round += 1;

  if (stato.round >= NUM_TAZZE) {
    stato.fase = "fine";
    stato.turno = null;
    const [p0, p1] = stato.giocatori.map((g) => g.punti);
    stato.vincitore = p0 === p1 ? null : p0 > p1 ? 0 : 1;
    if (stato.vincitore !== null) stato.giocatori[stato.vincitore].vittorie += 1;
  } else {
    stato.turno = primoDelRound(stato, stato.round);
  }
}

/* Quello che il giocatore `posto` può vedere. Dell'avversario si conoscono solo
   il colore (fascia) delle tazze giocate e i valori già svelati, mai la posizione. */
export function vistaPer(stato, posto) {
  const io = stato.giocatori[posto];
  const lui = stato.giocatori[1 - posto] || null;

  const rimanentiAvversario = [0, 0, 0, 0];
  if (lui) FASCE.forEach((f, i) => { if (!lui.giocate[i]) rimanentiAvversario[f] += 1; });

  return {
    fase: stato.fase,
    partita: stato.partita,
    io: io && {
      posto, nome: io.nome, tazze: io.tazze, giocate: io.giocate,
      punti: io.punti, vittorie: io.vittorie, rivincita: io.rivincita,
    },
    avversario: lui && {
      nome: lui.nome, pronto: !!lui.tazze, punti: lui.punti, vittorie: lui.vittorie,
      rivincita: lui.rivincita, rimanenti: rimanentiAvversario,
    },
    moneta: stato.moneta === null ? null : stato.moneta === posto ? "io" : "lui",
    round: stato.round,
    toccaAMe: stato.turno === posto,
    banco: stato.banco.map(({ posto: p, tazza }) =>
      p === posto ? { mia: true, tazza, fascia: FASCE[tazza], valore: io.tazze[tazza] }
                  : { mia: false, fascia: FASCE[tazza] }),
    storico: stato.storico.map((r) => ({
      round: r.round,
      aprivoIo: r.primo === posto,
      esito: r.vincitore === null ? "pari" : r.vincitore === posto ? "vinto" : "perso",
      mia: r.giocate.find((g) => g.posto === posto),
      sua: (({ fascia, valore }) => ({ fascia, valore }))(r.giocate.find((g) => g.posto !== posto)),
    })),
    esito: stato.fase !== "fine" ? null : stato.vincitore === null ? "pari" : stato.vincitore === posto ? "vinto" : "perso",
  };
}
