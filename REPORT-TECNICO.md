# Lupus in Tabula · Revisione tecnica

Analisi del codice locale, versione 0.2.0. Ho confrontato la guida con il progetto. Le regole discordanti restano decisioni di gioco da chiarire. Nessuna modifica all'app o al servizio online.

## Valutazione

Conserverei il catalogo condiviso, il server che tiene lo stato della partita e il controllo del Game Master. Il problema principale è che per capire cosa fa una carta bisogna ricostruire la regola da più punti. È facile correggere il pulsante sul telefono lasciando invariato quello che accetta il server. La prima misura di qualità è poter ripetere una partita problematica con un test automatico.

## Dove sono le carte

| Informazione | Posizione | Esempio |
|---|---|---|
| Identità e testo | public/roles.js, ROLES | La riga 7 contiene ID, nome Bodyguard, fazione e descrizione. Il quinto campo opzionale indica lupo, conoscenza dei lupi e ripetibilità. |
| Ricerca e bilanciamento | public/roles.js, BY e W | BY[7] restituisce l'oggetto del ruolo. W[7] vale 3. Il peso 0 del Distorto è valido. |
| Grafica | public/carte/7.jpg | index.html e gm.html costruiscono il percorso dall'ID. Cambiare il testo JavaScript non aggiorna eventuali scritte nel JPG. |
| Assegnazione | server.js, deal | Il giocatore riceve roleId. Due giocatori con la stessa carta hanno stati separati. La bacheca conta le copie. |
| Poteri | server.js, POWERS, kindOf, pwOf, /api/action | Il Bodyguard è un caso speciale in kindOf. pwOf prevede un bersaglio di notte. La richiesta esclude se stesso e i morti. |
| Risoluzione | server.js, case "req", nightPlan, planFor, applyPlan, onDeath | Il GM decide sulla richiesta. Gli effetti possono essere immediati, differiti o affidati al GM. |

Il catalogo è distribuito con il codice. Lo stato corrente G comprende giocatori, richieste e voti. save scrive stato.json e, se configurato, programma il salvataggio su Supabase nella tabella kv, chiave stato. boot tenta il ripristino. Gli account seguono un percorso separato. La guida dà per certa la perdita della partita al riavvio, mentre il codice prevede il recupero. Va provato sul servizio con dati di test. Non rinumerare le carte, perché cambierebbe il significato dei salvataggi.

## Priorità e prove di accettazione

1. **Rendere definitiva ogni decisione del GM.** In server.js, righe 472–480, si può riassegnare lo stato di una richiesta già decisa. Il ramo diurno può rieseguire gli effetti. Accettare la prima decisione soltanto, restituire l'esito già registrato ai tentativi identici e segnalare quelli incompatibili. Provare doppio tocco, ritrasmissione e rifiuto dopo approvazione. Verificare un solo effetto e un solo annuncio. Un eventuale annullamento richiede un comando separato.
2. **Correggere il Custode con un test.** La carta 12 vieta lo stesso bersaglio per due notti consecutive. G.day aumenta di uno a ogni nuova notte (riga 434), ma il controllo alla riga 410 considera anche due notti prima. Ho eseguito il controllo isolato con una protezione approvata alla notte 0. Blocca le notti 1 e 2 e consente la 3. Se vale il testo della carta, A → B → A deve riuscire e A → A deve fallire.
3. **Tracciare le richieste che sembrano sparire.** Alle righe 420–424 una nuova scelta del branco sostituisce la precedente in attesa. Anche alcuni poteri individuali sostituiscono le richieste precedenti. Il telefono riceve solo ok. Restituire l'ID, conservare lo stato “sostituita” e mostrare al GM la scelta corrente. Provare due telefoni, disconnessione e rientro. Registrare ID e passaggi senza token o chat. Il problema segnalato su iPhone resta da riprodurre.
4. **Proteggere il recupero della partita.** Il salvataggio remoto viene rinviato di tre secondi a ogni cambiamento. In caso di attività continua può slittare ancora. Gli errori locali vengono ignorati. Se la lettura remota fallisce, boot abilita comunque le scritture, con rischio di sovrascrivere dati più recenti. Distinguere archivio vuoto da lettura fallita, segnalare lo stato al GM, versionare i salvataggi e testare riavvio, rete assente e ripristino.
5. **Separare testo e regole.** IMMUNE cerca frasi nella descrizione (righe 218 e 281). Una riscrittura può cambiare l'esito dello sbrano. Distinguere immunità allo sbrano, immunità notturna ed eccezioni condizionali. Testare che cambiare solo il testo lasci invariata la partita.

## Come modellerei una carta

Userei oggetti semplici con campi espliciti. Una classe è utile se garantisce vincoli comuni. Eviterei una sottoclasse per ruolo. Esempio proposto per il Bodyguard, mantenendo l'ID attuale.

```js
const bodyguard = {
  id: 7, nome: "Bodyguard", fazione: "buono", peso: 3,
  immagine: "carte/7.jpg", ripetibile: false,
  descrizione: "Ogni notte protegge un altro giocatore dallo sbrano.",
  poteri: [{
    tipo: "protezioneSbrano", fase: "notte",
    bersagli: { numero: 1, vivi: true, seStesso: false },
    approvazioneGM: true
  }]
}
```

- **Definizione condivisa**. Nome, grafica, testo e regole comuni. Generare BY e W dal catalogo durante la transizione. Controllare automaticamente ID, immagini, pesi e tipi di potere.
- **Stato del giocatore**. Conservare separatamente ruolo originale, ruolo attuale, reclutamento e usi consumati. Il Distorto ha ruolo reale 14 e vede 33. Il server decide cosa mostrare a ciascuno. Nessuno stato segreto nel catalogo pubblico.
- **Motore sul server**. Una funzione determina le azioni disponibili e valida anche la richiesta ricevuta. Il GM approva, poi il motore applica l'effetto nel momento previsto. Le eccezioni complesse come le due fasi dell'Alchimista possono avere funzioni dedicate. Per gli effetti manuali indicare al GM cosa resta da fare.

## Ordine di lavoro

1. Aggiungere test con node:test e uno script npm test. Partire da Custode, doppia approvazione, bersagli del branco, reclutamento, voto in parità e nuova distribuzione senza residui. Ogni bug corretto deve lasciare una prova ripetibile.
2. Chiarire la precedenza delle regole. La guida limita il branco a una vittima, Baby Lupo e Lupo Omega ne prevedono due in casi speciali. Decidere se sono eccezioni valide prima di cambiare il limite. Per ogni carta distinguere ciò che fa il server da ciò che deve ricordare il GM.
3. Migrare prima Bodyguard, Custode e Distorto. Coprono una regola semplice, una con memoria e una con informazioni nascoste. Conservare gli ID e confrontare le viste di giocatore, GM e spettatore prima di estendere alle altre carte.
4. Estrarre progressivamente da server.js le regole della partita, le votazioni, il salvataggio e gli account. Separare gli script dalle pagine HTML. Mantenere le API compatibili durante il passaggio.

## Verifiche svolte

Controlli di sintassi Node superati per server.js e public/roles.js. Riscontrati 69 ruoli, 69 ID distinti, un JPG presente e un peso definito per ciascuno. Eseguito il controllo isolato del Custode. Nessuna partita completa su dispositivi reali, verifica visiva dei 69 JPG o prova di ripristino su Render e Supabase. Le altre osservazioni derivano dalla lettura del codice.
