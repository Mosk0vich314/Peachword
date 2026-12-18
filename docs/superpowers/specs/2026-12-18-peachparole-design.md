# PeachPAROLE — progetto

Data: 2026-12-18. Stato: in attesa di approvazione.

## Cosa e perché

Un gioco a sé, in un repository suo (PeachUNO è solo l'ispirazione per lo
stile): indovinare insieme una parola segreta di 5 o 6
lettere. È **cooperativo**: una griglia sola, condivisa fra i due telefoni; una
riga la scrive lei, la successiva lui, e così via. Si vince o si perde in due.

## Come si gioca

- Nella lobby chi crea la partita sceglie 5 o 6 lettere. Il gioco sceglie la
  parola segreta a caso fra quelle comuni.
- Sei righe in tutto, tre a testa, a turni alterni. Nella prima partita comincia
  chi è entrata con il codice; a ogni rivincita comincia l'altro.
- Dopo ogni riga ogni lettera prende un colore: **verde** se è al posto giusto,
  **arancione** se c'è ma altrove, **spenta** se non c'è. Toni pastello, non una tavolozza presa da altri giochi.
- Lettere ripetute: prima si assegnano i verdi, poi gli arancioni fino a
  esaurire le copie di quella lettera nella parola segreta.
- Un tentativo deve essere una parola del dizionario; se non lo è la riga trema
  e non si perde il turno.
- La riga che l'altra sta scrivendo non si vede finché non la conferma.
- Tastiera a schermo (con i tasti che prendono il colore migliore visto finora)
  e tastiera fisica.
- Alla fine si mostra la parola e c'è il tasto per rigiocare. Le ultime 30
  soluzioni restano nello stato, per non ripescarle subito.

## Aspetto

Stile ispirato a PeachUNO: fondo viola notturno, pulsanti rosa cipria, caratteri
tondi (Baloo 2 e Nunito), tutto morbido e pastello. **Niente carte**: dei gatti
si usano solo dei ritagli tondi (il gatto dentro un cerchio pastello), salvati
in `assets/cats/` come file propri.

- Peachu e Gomu insieme in cima alla lobby;
- ognuno dei due è un gatto, Peachu (bianco) o Gomu (grigio): lo sceglie chi
  crea la partita, l'altra prende quello rimasto. Accanto a ogni riga c'è il
  musetto di chi l'ha scritta, e in alto si vede a chi tocca;
- un ritaglio dei due insieme per la vittoria, uno imbronciato per la sconfitta.

## Strade considerate

1. **Elenco di soluzioni scritto a mano, qualunque sequenza accettata come
   tentativo.** Semplice, ma permette tentativi inventati.
2. **Soluzioni comuni + dizionario completo per controllare i tentativi.**
   Scelta da Andrea. Costa un file più pesante e qualche rifiuto ingiusto, a cui
   si rimedia con un elenco di parole aggiunte a mano.

Per il resto c'è una strada sola: una pagina statica senza server, che copia da
PeachBOOM il modo in cui i due telefoni si parlano (relay ntfy pubblici).

## Come è fatto

- `index.html`, file unico autosufficiente (parole e immagini dentro), con la
  sua `const VERSION`. Collegamento, battito,
  relay, lobby e ripresa da `localStorage` copiati da `boom.html`; topic
  `peachparole-<codice>`, chiavi `parole_me` e `parole_game`.
- Stato: `{gid, v, ts, players, cats, len, word, rows:[{by, w}], turn, starter,
  over, past}`. I colori non stanno nello stato: si ricalcolano da `word` e
  `rows`. La parola segreta viaggia nello stato, con la stessa fiducia del mazzo
  di PeachBOOM.
- Parole: i file scaricati restano intatti in `words/raw/`;
  `tools/build_words.py` ne ricava `words/dict5.txt`, `dict6.txt` (tentativi
  validi) e `sol5.txt`, `sol6.txt` (soluzioni: parole del dizionario che sono
  anche fra le più frequenti). Solo lettere a–z, niente accenti, niente nomi
  propri, niente parolacce fra le soluzioni. `words/extra.txt` e
  `words/banned.txt` sono le correzioni a mano.
- `tools/build.py` mette in `index.html` le parole e i ritagli dei gatti.
- `tools/test_parole.js`, solo Node, sul modello di `test_boom.js` di PeachUNO: colori
  (anche con lettere ripetute), turni, parola non valida, vittoria, sconfitta,
  rivincita, e partite intere fra due telefoni finti tenuti allineati.
- Un `CLAUDE.md` con le note del progetto.

## Modi di gioco e aggiunte

Chieste da Andrea il 2026-12-18; i dettagli qui sotto sono proposte di Claude.

- **Da soli.** Dalla schermata iniziale si può giocare senza collegarsi a
  nessuno: stessa griglia, sei righe tutte tue.
- **Parola del giorno.** Ogni giorno una parola da 5 e una da 6, uguali per
  tutti: si ricavano dalla data (ora italiana) con un calcolo fisso, quindi i
  due telefoni le trovano identiche senza parlarsi. Si gioca da soli o in due,
  una volta sola al giorno per lunghezza; riaprendola si rivede la griglia
  finita. Le partite libere restano illimitate.
- **Statistiche.** Sul telefono, in `localStorage`: partite giocate, vinte,
  serie di vittorie in corso e migliore, e in quante righe si è indovinato.
  Tenute separate per "da soli" e "in due". Si vedono a fine partita e dal menu.
- **Chat.** Solo in due, copiata da PeachUNO: i messaggi viaggiano a parte, non
  dentro lo stato della partita.
- **Turno a tempo** (opzione, spenta in partenza): 60 o 90 secondi per riga. Se
  scadono la riga è persa, resta vuota, e tocca all'altro. Nello stato non c'è
  nessuna scadenza: ogni telefono conta da quando ha visto cominciare il turno,
  e la riga la brucia il telefono di chi doveva giocare (se è spento, l'altro
  qualche secondo dopo), come la finestra del NO! in PeachBOOM.
- **Modalità difficile** (opzione): ogni nuovo tentativo deve tenere le lettere
  verdi al loro posto e contenere quelle arancioni già scoperte.

Le opzioni si scelgono nella schermata iniziale e vivono in `S.opts`; lo stato
guadagna `mode` (`'solo'|'duo'`), `daily` (la data, o `null`) e `opts`.
I test coprono anche: parola del giorno uguale sui due telefoni, riga bruciata
dal tempo una volta sola, rifiuto in modalità difficile, conteggio delle
statistiche, chat consegnata una volta sola.

## Fuori dal progetto

Classifiche in rete, account, più di due giocatori, suoni.

## Da decidere costruendo

Il numero di soluzioni e la soglia di frequenza si fissano dopo aver misurato
gli elenchi; i numeri finali vanno scritti in `CLAUDE.md`.
