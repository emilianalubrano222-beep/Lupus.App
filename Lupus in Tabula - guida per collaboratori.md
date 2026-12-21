# Lupus in Tabula: guida per chi collabora

Ciao! Questa guida ti dice cos'è l'app, come è fatta, come si lavora senza rovinare le serate di gioco e quali sono le regole che Emiliana ha fissato.

Il nome "Lupus in Tabula" è provvisorio ma resta così.

## 1. Cos'è

Un gioco online del Lupo Mannaro (werewolf) da giocare dal telefono.

- 69 carte, con un Game Master (GM) umano che usa un pannello.
- Fino a 20 giocatori, più gli spettatori.
- Il GM approva a mano i poteri dei giocatori. Non c'è automatismo per i poteri.
- Il GM annuncia le morti a voce. La voce si fa su Discord. L'audio dentro l'app è sospeso.

Indirizzi:

- Gioco: https://lupus-app.onrender.com/
- Pannello GM: https://lupus-app.onrender.com/gm (serve il PIN del GM, che NON è in questa guida: te lo dà Emiliana di persona, se serve).
- Codice: GitHub, repository `emilianalubrano222-beep/Lupus.App`, ramo `main`.

## 2. Regole fisse di Emiliana (non negoziabili)

Sono scritte anche in `CLAUDE.md` nella cartella del progetto.

1. **Prima di qualsiasi modifica all'app o alle pagine, mostra un mockup o un'anteprima e chiedi l'approvazione esplicita ("approvo").** Pubblica solo dopo il suo ok. Vale anche per le modifiche piccole.
2. **Mantieni sempre lo stile delle carte originali:** pergamena, bordo rosso a sinistra e blu a destra, titoli gotici (Cinzel e Cardo), rombi dorati.
3. **La pagina "Come si gioca" resta oscurata** finché le regole non sono riviste (la bozza è in `bozze/`).
4. **Mai chiedere o inserire password, token, chiavi API o dati di pagamento.**

Regole di gioco già decise:

- Niente chat privata tra giocatori durante la partita.
- Ogni potere passa da una richiesta che il GM approva.
- Il GM annuncia le morti a voce.
- Voto finale: votano prima i Fantasmi. Se c'è parità non viene eliminato nessuno.
- Primo voto: votano solo i vivi, uno alla volta. Chi è in arringa non vota nel voto finale.
- L'arringa non ha timer: chi parla preme "Ho finito la mia arringa", oppure il GM passa al successivo.
- I Satanisti reclutati perdono i poteri originali.
- I lupi scelgono una sola vittima per notte e non possono sbranare un lupo.

## 3. Come è fatto il progetto

Server Node senza dipendenze esterne, pagine HTML semplici.

| File | A cosa serve |
|---|---|
| `server.js` | Tutto il server: partita, voti, poteri, chat, account, regali, amicizie. Invia gli aggiornamenti ai telefoni con SSE e riceve le azioni con POST JSON. |
| `public/index.html` | App dei giocatori (stanza, chat, poteri, voto, profilo). |
| `public/gm.html` | Pannello del GM. |
| `public/roles.js` | Le 69 carte e le loro regole di base. |
| `public/*.css` | Stili: `room.css` (stanza giocatori), `gmroom.css` / `gmdesk.css` / `gmpanel.css` (GM), `start.css` (home e accesso). |
| `public/voice.js` | Voce nell'app (oggi sospesa: si usa Discord). |
| `public/img`, `public/audio` | Sfondi, video, monete, suoni. |
| `bozze/` | Bozze non pubblicate (ad esempio le nuove regole). |
| `CLAUDE.md` | Le regole fisse del punto 2. |

Come funziona in breve:

- Il server tiene lo stato della partita in memoria e lo manda a ogni telefono (SSE). Ogni telefono riceve la vista che gli spetta.
- Le azioni dei giocatori vanno a `/api/action`, `/api/vote`, `/api/chat` e così via.
- Il GM agisce con `/api/gm`, con un'azione e il PIN.
- Account, profili, monete, regali e messaggi si salvano su Supabase (tabella `kv`). In locale ripiegano su file.
- Variabili d'ambiente: `PIN` (PIN del GM), `PORT`, `SUPABASE_URL`, `SUPABASE_KEY`, `CF_TURN_ID` e `CF_TURN_TOKEN` (per la voce). I valori sono solo su Render. Non vanno mai nel codice né in chat.

## 4. Provarlo in locale

```
cd Lupus.App
PIN=1234 PORT=4400 node server.js
```

- Giocatori: http://localhost:4400/
- GM: http://localhost:4400/gm con PIN 1234 (il PIN locale è inventato, non è quello vero).
- Se la partita resta in uno stato vecchio, dal GM usa l'azione di reset. Non committare `stato.json` e `accounts.json` modificati dai test.

## 5. Pubblicare, e quando NON farlo

- Il ramo `main` si pubblica da solo su Render. Ogni push **riavvia il server e interrompe le partite in corso**. I giocatori devono riaprire l'app dalla Home.
- Quindi: non fare push durante una serata di gioco, e chiedi prima a Emiliana.
- Lavora su un ramo, prova in locale, manda le anteprime (schermate) a Emiliana, aspetta il suo "approvo". Poi unisci a `main`.
- Se ci sono altre persone o altre sessioni che lavorano, prima di fare push controlla sempre `git fetch` e cosa c'è di nuovo su `origin/main`. Niente `force push`.

## 6. Cosa c'è di recente

- Pannello GM semplificato: un solo pulsante guidato in Stanza (Distribuisci i ruoli, Fai sorgere il giorno, Voto, Prossima arringa, Voto finale, Fai calare la notte). Schede: Stanza, Richieste, Giocatori, Chat, Altro (con le Impostazioni).
- Ruoli riservati in segreto: il GM può dare un ruolo a un giocatore preciso (per esempio se l'ha "comprato").
- La bacheca dei ruoli si pubblica da sola alla distribuzione.
- Fine partita: il GM vede l'avviso quando restano solo i lupi, poi "Racconta la storia" e "Annuncia i vincitori".
- Carta grande di chi sta votando, per tutti e per il GM.
- Notifiche chat e popup richieste per il GM, sigla visibile al GM, chat dei lupi nella stanza.
- Account e profili, monete antiche con cashback sui regali, amicizie e messaggi.

## 7. Cose ancora aperte

- Alcune richieste dei poteri non arrivavano al GM nelle prove con i telefoni veri. Probabile causa: il collegamento in tempo reale che cade su iPhone. Una correzione (ping dal server e riconnessione automatica) è pronta ma può non essere ancora pubblicata: controlla lo stato di `main`.
- Cupido e i suoi innamorati, Strega e bersagli a pulsanti: correzioni preparate, in attesa dell'"approvo".
- La pagina "Come si gioca" è da riscrivere (resta oscurata).
- Voce dentro l'app: sospesa, per ora Discord.
- Il piano gratuito di Render si spegne dopo circa 15 minuti senza uso e a ogni riavvio le partite in corso si perdono. Potrebbe servire un piano a pagamento.
- Nome dell'app: provvisorio.

## 8. Consigli per iniziare

1. Leggi `CLAUDE.md` e questa guida.
2. Apri il gioco con due telefoni (o due schede del browser) e il pannello GM, e fai una partita di prova da sola.
3. Parti da una modifica piccola. Fai prima la schermata di anteprima e mandala a Emiliana.
4. Se qualcosa non ti torna, chiedi: meglio una domanda in più che una pubblicazione sbagliata.

Buon lavoro, e grazie!
