/* CHIAROSCURO – server su Cloudflare Workers.
   - Le pagine statiche (public/) sono servite direttamente da Cloudflare.
   - /ws/<CODICE> apre un WebSocket verso la stanza (un Durable Object per codice). */
import { DurableObject } from "cloudflare:workers";
import { statoIniziale, entra, applica, vistaPer } from "../public/regole.js";

const CODICE_VALIDO = /^[A-Z0-9]{4,8}$/;
const SCADENZA_STANZA_MS = 24 * 60 * 60 * 1000; // stanza cancellata dopo 24 ore senza mosse

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/ws\/([^/]+)$/);
    if (m) {
      const codice = m[1].toUpperCase();
      if (!CODICE_VALIDO.test(codice)) return new Response("Codice stanza non valido", { status: 400 });
      if (request.headers.get("Upgrade") !== "websocket") return new Response("Serve un WebSocket", { status: 426 });
      return env.STANZE.get(env.STANZE.idFromName(codice)).fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};

export class Stanza extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.stato = null;
    ctx.blockConcurrencyWhile(async () => {
      this.stato = (await ctx.storage.get("stato")) || statoIniziale();
    });
  }

  async fetch() {
    const { 0: client, 1: server } = new WebSocketPair();
    // API "hibernation": la stanza può dormire tra una mossa e l'altra senza perdere le connessioni.
    this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, dati) {
    let msg;
    try { msg = JSON.parse(dati); } catch { return this.errore(ws, "Messaggio non valido."); }

    try {
      if (msg.t === "entra") {
        const id = String(msg.id || "").slice(0, 64);
        if (!id) throw new Error("Manca l'identificativo del giocatore.");
        const posto = entra(this.stato, id, msg.nome);
        ws.serializeAttachment({ posto });
      } else {
        const { posto } = ws.deserializeAttachment() || {};
        if (posto === undefined) throw new Error("Prima entra nella stanza.");
        applica(this.stato, posto, msg);
      }
    } catch (e) {
      return this.errore(ws, e.message);
    }

    await this.ctx.storage.put("stato", this.stato);
    await this.ctx.storage.setAlarm(Date.now() + SCADENZA_STANZA_MS);
    this.trasmetti();
  }

  async webSocketClose(ws) {
    try { ws.close(1000, "Chiusa"); } catch {}
    this.trasmetti();
  }
  async webSocketError() { this.trasmetti(); }

  /* Manda a ogni connessione solo la vista del suo giocatore. */
  trasmetti() {
    const connessi = new Set();
    const sockets = this.ctx.getWebSockets().filter((ws) => ws.readyState === WebSocket.OPEN);
    for (const ws of sockets) {
      const a = ws.deserializeAttachment();
      if (a) connessi.add(a.posto);
    }
    for (const ws of sockets) {
      const a = ws.deserializeAttachment();
      if (!a) continue;
      const vista = vistaPer(this.stato, a.posto);
      if (vista.avversario) vista.avversario.connesso = connessi.has(1 - a.posto);
      ws.send(JSON.stringify({ t: "stato", vista }));
    }
  }

  errore(ws, testo) {
    ws.send(JSON.stringify({ t: "errore", testo }));
  }

  async alarm() {
    for (const ws of this.ctx.getWebSockets()) ws.close(1000, "Stanza scaduta");
    await this.ctx.storage.deleteAll();
    this.stato = statoIniziale();
  }
}
