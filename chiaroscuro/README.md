# CHIAROSCURO

Duello online a due giocatori, ognuno sul suo telefono. Ogni giocatore riempie 7 tazze (nero → bianco → nero) con cubi numerati e poi le gioca una alla volta.

## Regole
- Ognuno ha 20 cubi (due per cifra da 0 a 9) e 7 tazze: nere agli estremi, poi grigio scuro, grigio chiaro e bianca al centro.
- In ogni tazza va un cubo. I numeri crescono (o restano uguali) da sinistra a destra e la somma non può superare 30.
- Si giocano 7 round, e le tazze si giocano nell'ordine che si preferisce. Chi apre il round gioca una tazza coperta: l'avversario ne vede solo il colore, poi risponde con una delle sue.
- Vince il round il numero più alto; con due numeri uguali il round è nullo. Il primo round lo apre chi vince a testa o croce, poi si alterna.
- Dopo 7 round vince chi ha vinto più round. Si può chiedere la rivincita, e il punteggio delle partite resta.

## Contro la CPU
Dalla schermata iniziale, "Allenati contro la CPU" avvia una partita che gira tutta nel browser, senza server. La CPU (`public/cpu.js`) vede solo quello che vedrebbe un giocatore: i colori delle tazze e i numeri già scoperti. Da queste informazioni stima il numero che hai giocato e risponde con la tazza più bassa che probabilmente vince.

## Come è fatto
- `public/regole.js`: tutta la logica del gioco in funzioni pure, condivisa tra server e pagina.
- `public/index.html`: la pagina di gioco.
- `src/worker.js`: il server su Cloudflare Workers. Ogni stanza è un Durable Object con i WebSocket dei due giocatori. Lo stato completo resta sul server, e ogni giocatore riceve solo ciò che può vedere: i numeri dell'avversario arrivano solo quando vengono svelati, e la posizione delle sue tazze mai.
- Le stanze si cancellano da sole dopo 24 ore senza mosse.

## Comandi
```bash
npm install
npm test          # test delle regole
npm run dev       # server locale su http://localhost:8787 (apri due finestre)
npx wrangler login
npm run deploy    # pubblica su https://chiaroscuro.<tuo-account>.workers.dev
```
Il piano gratuito di Cloudflare basta: i Durable Objects con archivio SQLite sono inclusi.
