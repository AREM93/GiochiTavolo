import { test } from "node:test";
import assert from "node:assert/strict";
import { erroreDisposizione, statoIniziale, entra, applica, vistaPer } from "../public/regole.js";

test("regole dei cubi", () => {
  assert.equal(erroreDisposizione([1, 2, 3, 4, 5, 6, 9]), null); // 30
  assert.match(erroreDisposizione([1, 2, 3, 4, 5, 6, 10]), /cifra/);
  assert.match(erroreDisposizione([2, 3, 4, 5, 6, 7, 8]), /somma/); // 35
  assert.match(erroreDisposizione([1, 1, 1, 2, 3, 4, 5]), /solo 2/);
  assert.match(erroreDisposizione([0, 1, 3, 2, 4, 5, 6]), /crescere/);
  assert.match(erroreDisposizione([0, 1, 2]), /7 cubi/);
});

function partitaPronta() {
  const s = statoIniziale();
  entra(s, "a", "Ada");
  entra(s, "b", "Bea");
  applica(s, 0, { t: "disponi", valori: [0, 1, 2, 3, 4, 9, 9] });
  applica(s, 1, { t: "disponi", valori: [2, 3, 3, 4, 4, 5, 5] }, () => 0.1); // moneta: posto 0
  return s;
}

test("lancio di moneta e alternanza di chi apre", () => {
  const s = partitaPronta();
  assert.equal(s.fase, "gioco");
  assert.equal(s.turno, 0);
  assert.throws(() => applica(s, 1, { t: "gioca", tazza: 0 }), /turno/);
  applica(s, 0, { t: "gioca", tazza: 6 }); // 9
  assert.equal(s.turno, 1);
  applica(s, 1, { t: "gioca", tazza: 0 }); // 2
  assert.equal(s.giocatori[0].punti, 1);
  assert.equal(s.turno, 1, "il secondo round lo apre l'altro");
});

test("la vista nasconde i numeri e la posizione dell'avversario", () => {
  const s = partitaPronta();
  applica(s, 0, { t: "gioca", tazza: 6 });
  const v = vistaPer(s, 1);
  assert.deepEqual(v.banco, [{ mia: false, fascia: 0 }]);
  assert.equal(JSON.stringify(v).includes("9,9"), false);
  assert.deepEqual(v.avversario.rimanenti, [1, 2, 2, 1]);
  assert.equal(v.toccaAMe, true);
});

test("partita completa, pareggi nulli, rivincita", () => {
  const s = partitaPronta();
  for (let r = 0; r < 7; r++) {
    const primo = s.turno;
    applica(s, primo, { t: "gioca", tazza: r });
    applica(s, 1 - primo, { t: "gioca", tazza: r });
  }
  // [0,1,2,3,4,9,9] contro [2,3,3,4,4,5,5]: Bea vince i primi 4, il 5° è pari, Ada vince gli ultimi 2
  assert.equal(s.fase, "fine");
  assert.deepEqual(s.giocatori.map((g) => g.punti), [2, 4]);
  assert.equal(s.vincitore, 1);
  assert.equal(vistaPer(s, 1).esito, "vinto");
  assert.equal(vistaPer(s, 0).storico[4].esito, "pari");
  applica(s, 0, { t: "rivincita" });
  assert.equal(s.fase, "fine");
  applica(s, 1, { t: "rivincita" });
  assert.equal(s.fase, "disposizione");
  assert.equal(s.giocatori[1].vittorie, 1);
});

test("terzo giocatore rifiutato, rientro con lo stesso id", () => {
  const s = partitaPronta();
  assert.throws(() => entra(s, "c", "Cleo"), /piena/);
  assert.equal(entra(s, "b", "Bea"), 1);
});

import { scegliDisposizione, scegliTazza } from "../public/cpu.js";
import { erroreDisposizione as err } from "../public/regole.js";

test("la CPU gioca partite valide fino alla fine", () => {
  for (let k = 0; k < 50; k++) {
    const s = statoIniziale();
    entra(s, "a", "A"); entra(s, "c", "CPU");
    for (const p of [0, 1]) {
      const d = scegliDisposizione();
      assert.equal(err(d), null);
      applica(s, p, { t: "disponi", valori: d });
    }
    while (s.fase === "gioco") applica(s, s.turno, { t: "gioca", tazza: scegliTazza(vistaPer(s, s.turno)) });
    assert.equal(s.fase, "fine");
  }
});
