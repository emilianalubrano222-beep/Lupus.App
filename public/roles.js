// Catalogo condiviso. I dati della partita restano sul server.
// Gli ID sono persistenti. Un potere nullo indica che non esiste una richiesta individuale.
// I poteri escludono chi li usa salvo allowSelf esplicito. Lo sbrano segue regole separate.
const ROLES = [
  {
    "id": 1,
    "name": "Agnello",
    "fac": "buono",
    "desc": "Se sbranato fa risorgere 3 Buoni in 3 turni diversi. Se linciato, fa risorgere 2 Cattivi in 2 turni.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 3,
    "image": "carte/1.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": null
  },
  {
    "id": 2,
    "name": "Alchimista",
    "fac": "buono",
    "desc": "Una volta: sceglie 2 giocatori che rispondono Sì/No con verità. Dopo le arringhe sceglie chi eliminare.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 4,
    "image": "carte/2.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "both",
      "targets": 2,
      "effects": [
        "none",
        "kill"
      ],
      "kind": "power",
      "reply": "pair"
    }
  },
  {
    "id": 3,
    "name": "Angelo Custode",
    "fac": "buono",
    "desc": "Dopo la morte protegge ogni notte un giocatore a scelta.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 3,
    "image": "carte/3.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "protect"
      ],
      "kind": "power",
      "allowDead": true,
      "onlyDead": true
    }
  },
  {
    "id": 4,
    "name": "Apollo",
    "fac": "buono",
    "desc": "Alla morte, annunciata: quella notte nessun Buono può morire. Riporta in vita 2 Buoni a caso tra i morti.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 4,
    "image": "carte/4.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": null
  },
  {
    "id": 5,
    "name": "Artigliere",
    "fac": "buono",
    "desc": "2 colpi: il primo segreto (detto al GM), il secondo dichiarato pubblicamente.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 4,
    "image": "carte/5.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "both",
      "targets": 1,
      "effects": [
        "kill"
      ],
      "kind": "power",
      "uses": 2
    }
  },
  {
    "id": 6,
    "name": "Atena",
    "fac": "buono",
    "desc": "Una volta rivela pubblicamente con quale fazione vince un giocatore. Non alterabile.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 5,
    "image": "carte/6.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "day",
      "targets": 1,
      "effects": [
        "ann"
      ],
      "kind": "power",
      "uses": 1
    }
  },
  {
    "id": 7,
    "name": "Bodyguard",
    "fac": "buono",
    "desc": "Ogni notte protegge un altro giocatore dallo sbrano.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 3,
    "image": "carte/7.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "protect"
      ],
      "kind": "protect"
    }
  },
  {
    "id": 8,
    "name": "Colibrì",
    "fac": "buono",
    "desc": "Ogni notte sceglie 2 giocatori: il GM dice se sono visti allo stesso modo.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 3,
    "image": "carte/8.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 2,
      "effects": [
        "none"
      ],
      "kind": "power",
      "reply": "comparison"
    }
  },
  {
    "id": 9,
    "name": "Contadino",
    "fac": "buono",
    "desc": "Nessun potere. Vince quando tutti i Lupi sono eliminati.",
    "wolf": false,
    "knows": false,
    "rep": true,
    "weight": 1,
    "image": "carte/9.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": null
  },
  {
    "id": 10,
    "name": "Corvo",
    "fac": "buono",
    "desc": "Ogni notte invia, tramite GM, una frase anonima di massimo 10 parole a un giocatore.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 2,
    "image": "carte/10.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "msg"
      ],
      "kind": "power"
    }
  },
  {
    "id": 11,
    "name": "Criceto Mannaro",
    "fac": "buono",
    "desc": "Immune allo sbrano. Se visto dalla Veggente muore.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 1,
    "image": "carte/11.jpg",
    "immuneBite": true,
    "seenGood": false,
    "power": null
  },
  {
    "id": 12,
    "name": "Custode",
    "fac": "buono",
    "desc": "Ogni notte protegge l'anima di un giocatore: se muore, torna in vita la notte dopo. Mai lo stesso due notti di fila.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 4,
    "image": "carte/12.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "soul"
      ],
      "kind": "power"
    }
  },
  {
    "id": 13,
    "name": "Devoto",
    "fac": "buono",
    "desc": "Sceglie un giocatore a inizio partita. Se muore, il Devoto guadagna una vita extra o torna in vita.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 2,
    "image": "carte/13.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "none"
      ],
      "kind": "power",
      "uses": 1
    }
  },
  {
    "id": 14,
    "name": "Distorto",
    "fac": "buono",
    "desc": "Crede di essere il Veggente, ma le sue visioni sono distorte.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 0,
    "image": "carte/14.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "none"
      ],
      "kind": "power",
      "reply": "vision"
    }
  },
  {
    "id": 15,
    "name": "Eroe",
    "fac": "buono",
    "desc": "Se resta l'ultimo villico vivo insieme a un solo Lupo, i Buoni vincono.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 2,
    "image": "carte/15.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": null
  },
  {
    "id": 16,
    "name": "Fenice",
    "fac": "buono",
    "desc": "Se mandata al rogo, risorge il giorno dopo con uno tra 3 ruoli Buoni dichiarati dal GM.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 3,
    "image": "carte/16.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": null
  },
  {
    "id": 17,
    "name": "Gatto Nero",
    "fac": "buono",
    "desc": "Se sbranato porta con sé un Cattivo. Se linciato porta con sé un Buono.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 3,
    "image": "carte/17.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": null
  },
  {
    "id": 18,
    "name": "Giocatore d'Azzardo",
    "fac": "buono",
    "desc": "Ogni notte raddoppia il potere di un giocatore. Se sceglie un Lupo, il branco fa 2 uccisioni.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 2,
    "image": "carte/18.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "double",
        "mark"
      ],
      "kind": "power"
    }
  },
  {
    "id": 19,
    "name": "Giratempo",
    "fac": "buono",
    "desc": "Una volta riporta indietro di 24 ore: risorgono i morti del periodo e si annullano le resurrezioni.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 5,
    "image": "carte/19.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "both",
      "targets": 0,
      "effects": [
        "rewind",
        "none"
      ],
      "kind": "power",
      "uses": 1
    }
  },
  {
    "id": 20,
    "name": "Leone",
    "fac": "buono",
    "desc": "Quando eliminato, blocca tutti i poteri dei Cattivi la notte successiva.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 3,
    "image": "carte/20.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": null
  },
  {
    "id": 21,
    "name": "Maddalena",
    "fac": "buono",
    "desc": "Se linciata genera un Lupo. Non può rivelarsi. Chi la nomina: se Buono lei muore e nasce un Lupo, se Cattivo muore un Lupo, se Solitario muore lui.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 1,
    "image": "carte/21.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": null
  },
  {
    "id": 22,
    "name": "Martire",
    "fac": "buono",
    "desc": "Può sacrificare la propria vita per riportare in vita un morto.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 3,
    "image": "carte/22.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "both",
      "targets": 1,
      "effects": [
        "sac"
      ],
      "kind": "power",
      "deadTarget": true,
      "uses": 1
    }
  },
  {
    "id": 23,
    "name": "Medium",
    "fac": "buono",
    "desc": "Ogni notte chiede al GM se un giocatore morto era Buono o Cattivo.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 3,
    "image": "carte/23.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "none"
      ],
      "kind": "medium",
      "deadTarget": true,
      "reply": "vision"
    }
  },
  {
    "id": 24,
    "name": "Mika'el",
    "fac": "buono",
    "desc": "Ogni 2 notti giudica un giocatore: se Satanista è eliminato. Non rivela Satana, non reclutabile, immune ai Lupi.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 4,
    "image": "carte/24.jpg",
    "immuneBite": true,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "judge"
      ],
      "kind": "power",
      "interval": 2
    }
  },
  {
    "id": 25,
    "name": "Morfeo",
    "fac": "buono",
    "desc": "Una volta addormenta il villaggio: quella notte nessuno usa poteri.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 2,
    "image": "carte/25.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 0,
      "effects": [
        "sleep",
        "none"
      ],
      "kind": "power",
      "uses": 1
    }
  },
  {
    "id": 26,
    "name": "Necromante",
    "fac": "buono",
    "desc": "Una volta evoca un morto e gli pone una domanda Sì/No.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 3,
    "image": "carte/26.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "none"
      ],
      "kind": "power",
      "deadTarget": true,
      "uses": 1,
      "reply": "yesNo"
    }
  },
  {
    "id": 27,
    "name": "Prostituta",
    "fac": "buono",
    "desc": "Ogni notte visita un giocatore. Se finisce a contatto con i Lupi muore.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 2,
    "image": "carte/27.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "mark"
      ],
      "kind": "power"
    }
  },
  {
    "id": 28,
    "name": "Regina",
    "fac": "buono",
    "desc": "Sopravvive ai primi 2 tentativi di eliminazione notturna. Muore al terzo.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 3,
    "image": "carte/28.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": null
  },
  {
    "id": 29,
    "name": "Saggio Pazzo",
    "fac": "buono",
    "desc": "Vale 2 nel conteggio dei Buoni. Una volta voto doppio: se manda al rogo un Cattivo scopre il ruolo di un Buono, se un Buono perde il potere.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 4,
    "image": "carte/29.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "day",
      "targets": 1,
      "effects": [
        "none"
      ],
      "kind": "power",
      "uses": 1
    }
  },
  {
    "id": 30,
    "name": "Segugio",
    "fac": "buono",
    "desc": "Una volta uccide un giocatore di notte. Poi muore per il rimorso.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 3,
    "image": "carte/30.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "killself"
      ],
      "kind": "power",
      "uses": 1
    }
  },
  {
    "id": 31,
    "name": "Sensitivo",
    "fac": "buono",
    "desc": "Una volta scopre il ruolo esatto di un giocatore.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 4,
    "image": "carte/31.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "none"
      ],
      "kind": "power",
      "uses": 1,
      "reply": "role"
    }
  },
  {
    "id": 32,
    "name": "Strega",
    "fac": "buono",
    "desc": "Ha una pozione di resurrezione e una di morte, ciascuna usabile una volta.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 5,
    "image": "carte/32.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "kill",
        "revive"
      ],
      "kind": "power",
      "potion": 1
    }
  },
  {
    "id": 33,
    "name": "Veggente",
    "fac": "buono",
    "desc": "Ogni notte chiede al GM se un giocatore è Buono o Cattivo. Uccide il Criceto Mannaro.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 7,
    "image": "carte/33.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "none"
      ],
      "kind": "seer",
      "reply": "vision"
    }
  },
  {
    "id": 34,
    "name": "Zeus",
    "fac": "buono",
    "desc": "Una notte, Giudizio Divino: tra i bersagli della notte muoiono i Cattivi e i Buoni sono salvati. Immune allo sbrano.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": 6,
    "image": "carte/34.jpg",
    "immuneBite": true,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 0,
      "effects": [
        "judgment",
        "none"
      ],
      "kind": "power",
      "uses": 1
    }
  },
  {
    "id": 35,
    "name": "Agnello Nero",
    "fac": "cattivo",
    "desc": "Ogni notte annulla la protezione su un giocatore. Una volta, se sbranato, sopravvive e la morte ricade su un altro.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": -4,
    "image": "carte/35.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "none"
      ],
      "kind": "power"
    }
  },
  {
    "id": 36,
    "name": "Ares",
    "fac": "cattivo",
    "desc": "Finché è vivo, ogni volta che muore un Cattivo il GM elimina anche un Buono a caso.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": -5,
    "image": "carte/36.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": null
  },
  {
    "id": 37,
    "name": "Artemide",
    "fac": "cattivo",
    "desc": "Vista Buona, immune ai Lupi. Una volta riporta in vita un Lupo.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": -4,
    "image": "carte/37.jpg",
    "immuneBite": true,
    "seenGood": true,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "revive"
      ],
      "kind": "power",
      "deadTarget": true,
      "uses": 1
    }
  },
  {
    "id": 38,
    "name": "Baby Lupo",
    "fac": "cattivo",
    "desc": "Lupo a tutti gli effetti. Se linciato, la notte dopo il branco sbrana 2 persone.",
    "wolf": true,
    "knows": false,
    "rep": false,
    "weight": -6,
    "image": "carte/38.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": null
  },
  {
    "id": 39,
    "name": "Bacco",
    "fac": "cattivo",
    "desc": "Visto Buono, immune allo sbrano, conosce i Lupi. Ogni notte ubriaca un giocatore e ne blocca il potere.",
    "wolf": false,
    "knows": true,
    "rep": false,
    "weight": -5,
    "image": "carte/39.jpg",
    "immuneBite": true,
    "seenGood": true,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "none"
      ],
      "kind": "power"
    }
  },
  {
    "id": 40,
    "name": "Cerbero",
    "fac": "cattivo",
    "desc": "È un Lupo, visto Buono. Ogni notte una testa: Fame (ignora protezioni), Furia (immune), Inferi (una volta resuscita un morto come Indemoniato).",
    "wolf": true,
    "knows": false,
    "rep": false,
    "weight": -8,
    "image": "carte/40.jpg",
    "immuneBite": false,
    "seenGood": true,
    "power": {
      "phase": "night",
      "targets": 0,
      "effects": [
        "none"
      ],
      "kind": "power",
      "options": [
        "Fame",
        "Furia",
        "Inferi"
      ],
      "allowSelf": true
    }
  },
  {
    "id": 41,
    "name": "Circe",
    "fac": "cattivo",
    "desc": "Conosce i Lupi. Ogni notte muta un giocatore: può solo grugnire, se parla muore.",
    "wolf": false,
    "knows": true,
    "rep": false,
    "weight": -4,
    "image": "carte/41.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "none"
      ],
      "kind": "power",
      "allowSelf": true
    }
  },
  {
    "id": 42,
    "name": "Cobra",
    "fac": "cattivo",
    "desc": "Ogni 2 notti avvelena un giocatore. Quando il Cobra muore, muoiono tutti gli avvelenati.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": -5,
    "image": "carte/42.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "mark"
      ],
      "kind": "power",
      "interval": 2
    }
  },
  {
    "id": 43,
    "name": "Indemoniato",
    "fac": "cattivo",
    "desc": "Visto Buono. Non conosce i Lupi e deve confondere il villaggio.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": -3,
    "image": "carte/43.jpg",
    "immuneBite": false,
    "seenGood": true,
    "power": null
  },
  {
    "id": 44,
    "name": "Lupo Alfa",
    "fac": "cattivo",
    "desc": "Capobranco: decide l'azione finale del branco e conta come 2 Lupi.",
    "wolf": true,
    "knows": false,
    "rep": false,
    "weight": -9,
    "image": "carte/44.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": null
  },
  {
    "id": 45,
    "name": "Lupo Mannaro",
    "fac": "cattivo",
    "desc": "I Lupi si conoscono e ogni notte sbranano una vittima. Vincono se sono pari o più dei Buoni.",
    "wolf": true,
    "knows": false,
    "rep": true,
    "weight": -6,
    "image": "carte/45.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": null
  },
  {
    "id": 46,
    "name": "Lupo Omega",
    "fac": "cattivo",
    "desc": "Se resta l'ultimo Lupo entra in furia: la notte dopo fa 2 sbrani.",
    "wolf": true,
    "knows": false,
    "rep": false,
    "weight": -6,
    "image": "carte/46.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": null
  },
  {
    "id": 47,
    "name": "Lupo Storpio",
    "fac": "cattivo",
    "desc": "La prima volta che viene eliminato rinasce la notte successiva.",
    "wolf": true,
    "knows": false,
    "rep": false,
    "weight": -7,
    "image": "carte/47.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": null
  },
  {
    "id": 48,
    "name": "Lupa",
    "fac": "cattivo",
    "desc": "Ogni notte protegge un Lupo (anche sé) da ogni danno, e le informazioni su di lui risultano false.",
    "wolf": true,
    "knows": false,
    "rep": false,
    "weight": -7,
    "image": "carte/48.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "protect"
      ],
      "kind": "power",
      "allowSelf": true
    }
  },
  {
    "id": 49,
    "name": "Mantide",
    "fac": "cattivo",
    "desc": "Conosce i Lupi, immune allo sbrano, vista Buona. Da morta, una volta elimina un vivo.",
    "wolf": false,
    "knows": true,
    "rep": false,
    "weight": -5,
    "image": "carte/49.jpg",
    "immuneBite": true,
    "seenGood": true,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "kill"
      ],
      "kind": "power",
      "allowDead": true,
      "onlyDead": true,
      "uses": 1
    }
  },
  {
    "id": 50,
    "name": "Mascherato",
    "fac": "cattivo",
    "desc": "Un Lupo che appare Buono a Veggente e Medium.",
    "wolf": true,
    "knows": false,
    "rep": false,
    "weight": -7,
    "image": "carte/50.jpg",
    "immuneBite": false,
    "seenGood": true,
    "power": null
  },
  {
    "id": 51,
    "name": "Minotauro",
    "fac": "cattivo",
    "desc": "Considerato un Lupo. Quando un Lupo viene eliminato, sceglie chi sbranare la notte dopo.",
    "wolf": true,
    "knows": false,
    "rep": false,
    "weight": -6,
    "image": "carte/51.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": null
  },
  {
    "id": 52,
    "name": "Mitomane",
    "fac": "cattivo",
    "desc": "Ogni notte chiede la natura di un giocatore. Se scopre un Lupo, diventa Lupo.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": -2,
    "image": "carte/52.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "none"
      ],
      "kind": "power",
      "reply": "vision"
    }
  },
  {
    "id": 53,
    "name": "Scienziato Pazzo",
    "fac": "cattivo",
    "desc": "Conosce i Lupi, immune allo sbrano. Una notte trasforma un vivo in Lupo senza poteri; quella notte i Lupi non attaccano.",
    "wolf": false,
    "knows": true,
    "rep": false,
    "weight": -5,
    "image": "carte/53.jpg",
    "immuneBite": true,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "none"
      ],
      "kind": "power",
      "uses": 1
    }
  },
  {
    "id": 54,
    "name": "Traditore",
    "fac": "cattivo",
    "desc": "Non conosce i Lupi. Una volta indica un giocatore: se è Lupo entra nel branco. Immune allo sbrano, visto Buono.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": -3,
    "image": "carte/54.jpg",
    "immuneBite": true,
    "seenGood": true,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "none",
        "mark"
      ],
      "kind": "power",
      "uses": 1
    }
  },
  {
    "id": 55,
    "name": "Barbone",
    "fac": "solitario",
    "desc": "Immune allo sbrano, visto Buono. Dalla 2ª notte il GM lancia una moneta: testa muore un Buono, croce un Cattivo.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": -2,
    "image": "carte/55.jpg",
    "immuneBite": true,
    "seenGood": true,
    "power": {
      "phase": "night",
      "targets": 0,
      "effects": [
        "none"
      ],
      "kind": "power"
    }
  },
  {
    "id": 56,
    "name": "Camaleonte",
    "fac": "solitario",
    "desc": "Una volta sceglie un vivo: se muore prima di lui, ne assimila ruolo e fazione.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": -1,
    "image": "carte/56.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "none"
      ],
      "kind": "power",
      "uses": 1
    }
  },
  {
    "id": 57,
    "name": "Cupido",
    "fac": "solitario",
    "desc": "Ogni notte fa innamorare di sé un giocatore. Immuni di notte; vincono se restano gli ultimi 2.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": -3,
    "image": "carte/57.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "none"
      ],
      "kind": "power"
    }
  },
  {
    "id": 58,
    "name": "Gatto Mannaro",
    "fac": "solitario",
    "desc": "Immune allo sbrano. Se è vivo a fine partita ruba la vittoria.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": -3,
    "image": "carte/58.jpg",
    "immuneBite": true,
    "seenGood": false,
    "power": null
  },
  {
    "id": 59,
    "name": "Mediatore",
    "fac": "solitario",
    "desc": "Vince se si raggiunge un equilibrio perfetto tra Buoni e Cattivi mentre è vivo.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": -1,
    "image": "carte/59.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": null
  },
  {
    "id": 60,
    "name": "Medusa",
    "fac": "solitario",
    "desc": "Immune di notte; chi la visita muore. Se attaccata dai Lupi ne muore uno a caso. Vince con soli Buoni rimasti o da ultima.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": -2,
    "image": "carte/60.jpg",
    "immuneBite": true,
    "seenGood": false,
    "power": null
  },
  {
    "id": 61,
    "name": "Piromane",
    "fac": "solitario",
    "desc": "Ogni notte cosparge una casa di kerosene; poi le incendia tutte. Visto Buono finché non incendia.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": -5,
    "image": "carte/61.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "mark"
      ],
      "kind": "power",
      "options": [
        "Prepara",
        "Incendia"
      ]
    }
  },
  {
    "id": 62,
    "name": "Serial Killer",
    "fac": "solitario",
    "desc": "Ogni notte uccide un giocatore, senza che le protezioni lo fermino. Immune allo sbrano, visto Buono.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": -5,
    "image": "carte/62.jpg",
    "immuneBite": true,
    "seenGood": true,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "kill"
      ],
      "kind": "power"
    }
  },
  {
    "id": 63,
    "name": "Usignolo",
    "fac": "solitario",
    "desc": "Ogni notte incanta un giocatore. Vince se tutti i vivi sono incantati.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": -3,
    "image": "carte/63.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "none"
      ],
      "kind": "power"
    }
  },
  {
    "id": 64,
    "name": "Vespa",
    "fac": "solitario",
    "desc": "Ogni notte lo sciame: muoiono da 0 a 2 giocatori a caso. Immune allo sbrano. Vince da ultima.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": -4,
    "image": "carte/64.jpg",
    "immuneBite": true,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 0,
      "effects": [
        "swarm",
        "none"
      ],
      "kind": "power"
    }
  },
  {
    "id": 65,
    "name": "Zingara",
    "fac": "solitario",
    "desc": "Poteri della Veggente, immune allo sbrano. Se controllata dalla Veggente perde i poteri.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": -3,
    "image": "carte/65.jpg",
    "immuneBite": true,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "none"
      ],
      "kind": "power",
      "reply": "vision"
    }
  },
  {
    "id": 66,
    "name": "Lilith",
    "fac": "variabile",
    "desc": "Sceglie la fazione la prima notte. Vista Buona, immune di notte. Un potere supremo diverso per fazione.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": -3,
    "image": "carte/66.jpg",
    "immuneBite": true,
    "seenGood": true,
    "power": {
      "phase": "night",
      "targets": 0,
      "effects": [
        "none"
      ],
      "kind": "power",
      "options": [
        "buono",
        "cattivo",
        "solitario",
        "satanista"
      ]
    }
  },
  {
    "id": 67,
    "name": "Maledetto",
    "fac": "variabile",
    "desc": "Inizia come Contadino. Se i Lupi lo sbranano non muore e diventa Lupo.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": -2,
    "image": "carte/67.jpg",
    "immuneBite": false,
    "seenGood": true,
    "power": null
  },
  {
    "id": 68,
    "name": "Satana",
    "fac": "satanista",
    "desc": "Conosce i Satanisti e non muore di notte. Se eliminato di giorno, muoiono tutti i Satanisti.",
    "wolf": false,
    "knows": false,
    "rep": false,
    "weight": -6,
    "image": "carte/68.jpg",
    "immuneBite": true,
    "seenGood": false,
    "power": null
  },
  {
    "id": 69,
    "name": "Satanista",
    "fac": "satanista",
    "desc": "Ogni notte può reclutare un vivo (non Lupi né Solitari), che entra nei Satanisti.",
    "wolf": false,
    "knows": false,
    "rep": true,
    "weight": -5,
    "image": "carte/69.jpg",
    "immuneBite": false,
    "seenGood": false,
    "power": {
      "phase": "night",
      "targets": 1,
      "effects": [
        "sat"
      ],
      "kind": "power"
    }
  }
];
const BY=Object.fromEntries(ROLES.map(r=>[r.id,r]));
const W=Object.fromEntries(ROLES.map(r=>[r.id,r.weight]));
if(typeof module!=="undefined")module.exports={ROLES,BY,W};
