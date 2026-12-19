# Peachword

Il nome e' Peachword (come "password"), scelto da Andrea il 19 dicembre 2026:
scritto cosi', con "word" minuscolo e in terracotta nel titolo. Repository,
indirizzo, topic dei relay (`peachparole-`) e chiavi `parole_*` tengono il nome
vecchio apposta: cambiarli romperebbe link, partite e statistiche salvate.

Gioco di parole cooperativo: si indovina una parola italiana di 5 o 6 lettere in
sei righe. In due si scrive una riga a testa sulla stessa griglia, da due
telefoni; si può giocare anche da soli. È un gioco e un repository a sé.

Sito statico, nessun backend, nessun account.

## Regola numero uno

**`index.html` resta un unico file autosufficiente**: HTML, CSS, JavaScript,
dizionario e immagini stanno lì dentro. Niente bundler, niente file esterni; le
uniche risorse esterne sono i font di Google, con ripiego di sistema.

L'unica eccezione sono `manifest.webmanifest` e la cartella `icons/`: servono
perche' il telefono proponga "Installa app", e il browser li vuole come file
veri (un manifest scritto dentro la pagina non viene accettato). Il gioco
funziona anche senza. Le icone si rifanno con `python tools/make_icons.py`.
Non c'e' un service worker, apposta: terrebbe in cache le versioni vecchie.

## Struttura

```
index.html              il gioco: unico file da pubblicare
words/raw/              elenchi scaricati, MAI modificati (fonti e licenze in SOURCES.md)
words/extra.txt         parole vere che mancano negli elenchi: si aggiungono qui a mano
words/banned.txt        parole valide come tentativo ma mai scelte come segrete
words/dict5|6.txt       tentativi accettati (rigenerabili)
words/sol5|6.txt        parole segrete possibili (rigenerabili)
assets/cards-src/       le otto carte da cui si ritagliano i gatti
assets/src/             immagini date da Andrea, gia' senza cornice (insieme.png: i due gatti coi joystick; vittoria.jpg: il gatto bianco sul grigio col portatile; sconfitta.jpg: l'idrante)
assets/cats/            i ritagli tondi, piu' provino.png per controllarli
tools/build_words.py    words/raw + extra + banned -> dict e sol
tools/cut_cats.py       assets/cards-src -> assets/cats
tools/build.py          mette parole e gatti dentro index.html
tools/test_words.py     controlli sugli elenchi
tools/test_game.js      regole e partite intere fra telefoni finti (solo Node)
```

Dopo aver toccato parole o gatti:

```
python tools/build_words.py && python tools/test_words.py
python tools/cut_cats.py          # e guarda assets/cats/provino.png
python tools/build.py
node tools/test_game.js
```

`build.py` riscrive solo le due righe `const WORDS_RAW` e `const CATS_RAW`.
Serve Pillow per `cut_cats.py` e `build.py`, e numpy per `cut_cats.py`.

Nella sconfitta viene bagnato il gatto di chi ha scritto (o lasciato scadere)
l'ultima riga: `cut_cats.py` fa due immagini da `sconfitta.jpg`,
`sconfitta_gomu` com'e' e `sconfitta_peachu` coi colori dei due gatti
scambiati, e `renderEnd` sceglie.

## Le parole

Misurato il 19 dicembre 2026: dizionario 8726 parole da 5 lettere e 19108 da 6;
parole segrete 659 e 765.

- Dizionario = unione di quattro elenchi di `napolux/paroleitaliane` piu'
  `extra.txt`, tenendo solo le parole fatte di `a-z` (niente accenti).
- **Quegli elenchi hanno dei buchi**: mancavano "mondo", "sotto", "lavoro" e molte
  parole comuni in -o. `extra.txt` contiene quelle trovate rileggendo a mano le
  20 000 parole piu' frequenti, piu' quelle trovate confrontando il dizionario
  con tutte le 50 000 di `it_50k.txt` (cosi' e' saltato fuori "cedro", e anche
  plurali comuni come "carni", "forni", "paste": i buchi non sono solo in -o).
  Le parole fuori da `it_50k.txt` non si possono controllare cosi': altre mancheranno. Quando il gioco rifiuta una
  parola giusta, si aggiunge li'.
- Parole segrete = parole del dizionario fra le prime 7000 (`TOP` in
  `build_words.py`) di `it_50k.txt`, meno `lista_badwords.txt`, meno `banned.txt`.
  `banned.txt` e' una rilettura a mano: nomi propri, parole straniere, forme col
  pronome attaccato ("dammi"), preposizioni articolate, verbi coniugati e gerundi
  ("dando": Andrea non l'ha riconosciuta come parola da indovinare; restano
  infiniti, participi e le forme che sono anche nomi), parole sgradevoli. E' un giudizio, non una regola: si corregge.
- Licenze: `paroleitaliane` e' MIT; `it_50k.txt` (hermitdave/FrequencyWords) e'
  CC BY-SA 4.0 secondo il README del suo repository, quindi gli elenchi `sol*`
  che ne derivano vanno ridistribuiti citando la fonte e con la stessa licenza.

## Le regole, e le scelte da confermare con Andrea

- Sei righe; in due si alternano. Nella prima partita comincia chi e' entrata col
  codice, poi ci si alterna a ogni partita.
- Verde (quadrato) = posto giusto, arancione (tondo) = c'e' ma altrove. La forma
  diversa serve a chi non distingue bene i colori.
- La riga che l'altra sta scrivendo non si vede finche' non la invia.
- **Ancora** riporta nella lobby, dove si possono cambiare le opzioni.
- **Parola del giorno**: ricavata dalla data italiana con un calcolo fisso
  (`dailyWord`), una per lunghezza. Chi l'ha gia' giocata ha `done` nella lobby e
  la partita non parte. Dipende dall'elenco `sol*`: **cambiare le parole segrete
  cambia le parole del giorno**, e due telefoni con versioni diverse da soli
  vedrebbero parole diverse (in due no, perche' la parola viaggia nello stato).
- **Turno a tempo**: nello stato non c'e' nessuna scadenza. Ogni telefono conta da
  quando ha visto cambiare `S.n`; brucia la riga il telefono di chi e' di turno,
  l'altro sei secondi dopo, e solo se e' collegato. `burn(s, n)` vale solo per
  quel turno, cosi' non si bruciano due righe. Due cose da non togliere: chi e'
  di turno manda `{seen:n}` quando vede il turno, e l'altro riparte a contare da
  li'; e un telefono che si risveglia (piu' di 3 s fra due giri di `tickTimer`)
  e non e' di turno riparte a contare invece di bruciare da uno stato vecchio,
  che cancellerebbe la riga scritta dall'altra nel frattempo. Ricaricare la pagina fa ripartire il conto: e' un limite
  noto.
- **Statistiche** e parola del giorno stanno solo in `localStorage`, separate per
  "da soli" e "in due". Uscire da una parola del giorno a meta' non la segna come
  giocata.
- La parola segreta viaggia nello stato: con gli strumenti del browser si legge.

## Lo stato

```js
S = { gid, code, v, ts, by, status:'lobby'|'playing'|'over', mode:'solo'|'duo',
      players:[{id, name, cat:'peachu'|'gomu', done?}],
      opts:{len, hard, timer, daily}, daily, word,
      rows:[{by, w}],          // w === '' e' una riga bruciata dal tempo
      turn, starter, n, result, past }
```

I colori non stanno nello stato: si ricalcolano con `score(riga, parola)`.
Ogni modifica passa da `commit(fn)`; se `fn` ritorna `false` non parte niente.
La chat viaggia in messaggi a parte (`{gid, chat:1, ...}`), non dentro `S`.
Topic `peachparole-<codice>`, chiavi `parole_*`.

## Come si parlano i due telefoni

Non c'e' un server: si usano relay **ntfy** pubblici, che non chiedono
registrazione. Si pubblica con una `fetch` POST e si ascolta con una WebSocket
(`wss://<host>/<topic>/ws?since=10h`). Ogni messaggio e' lo stato completo
della partita; vince sempre la versione piu' alta, quindi una mossa persa si
ricuce da sola. Il codice ha 4 caratteri, che sono pochi: per questo dentro ogni
messaggio c'e' anche `gid`, e una vecchia partita rimasta sullo stesso codice
non disturba.

- **I relay sono tre e si usano tutti insieme** (`RELAYS`): ogni messaggio esce
  su tutti e si ascoltano tutti. Con il solo `ntfy.sh` non funzionava, perche'
  la sua quota e' contata per indirizzo IP e sui dati mobili l'indirizzo e'
  condiviso con molti sconosciuti. Se un relay e' pieno o giu' gli altri portano
  avanti la partita; il pallino diventa rosso solo se nessuno accetta. Sono
  istanze tenute su da volontari: se una muore si toglie dalla lista.
- **Le copie vanno buttate.** Lo stesso messaggio arriva una volta per relay:
  `onRemote` tiene la firma delle ultime 24 (`seenSig`) e scarta i doppioni,
  altrimenti ogni ricucitura partirebbe in triplice copia.
- **Battito**: se per 9 secondi non passa niente si manda il solo numero di
  versione, e chi e' avanti rimanda la partita intera. Il battito rallenta da
  solo (`BEAT` 9→20→45→90→180 s, `INVITE` 15→30→60→120 s) e si azzera con una
  mossa vera, uno stato nuovo o un topic nuovo. Un battito con la stessa
  versione non deve azzerare `beatStep`, se no i due telefoni si tengono
  svegli a vicenda e consumano la quota.
- **Tetto di 3900 byte per messaggio** (`Net.send` rifiuta oltre; i relay ne
  accettano 4096). `test_game.js` stampa il messaggio piu' grande: se aggiungi
  campi allo stato, controllalo.
- **La chat non sta nello stato apposta**: ci verrebbe rispedita intera a ogni
  mossa e farebbe superare il tetto. Con `since=10h` i messaggi delle ultime
  ore ritornano da soli riaprendo il gioco, quindi `chatAdd` riconosce i
  doppioni da `by` + `ts`.

## Pubblicare

E' pubblicato con GitHub Pages su
https://mosk0vich314.github.io/Peachword/ (repository `Mosk0vich314/Peachword`,
ramo `main`, cartella principale). **Un push su `main` e' la pubblicazione**: va
online in circa un minuto, quindi si fa solo quando Andrea lo chiede.
**`const VERSION` va cambiata a ogni pubblicazione**; il tasto "Aggiorna il
gioco" scavalca la cache.

## Convenzioni

Interfaccia e commenti in italiano, dando del tu. Nell'interfaccia chi gioca con
te non ha genere (niente "lei", "scrivile"): giocano Andrea e la sua ragazza, e
la stessa frase la leggono tutti e due. Nei commenti del codice "lei" e' rimasto.
Nessun nome, colore o disegno preso da giochi esistenti.

Palette (scelta da Andrea il 19 dicembre 2026): pastello sul giallo ocra, fondo
chiaro `--bg1`/`--bg2`, testo marrone `--ink`, pulsanti ocra `--accent`. Le
lettere "altrove" sono arancione vivo (`--near`): Andrea ha scartato il corallo
perche' il rosso sembra "sbagliato". Deve restare piu' carico dell'ocra dei
pulsanti, altrimenti non si stacca. `color-scheme: only light` impedisce al browser
di scurire la pagina da solo (Brave lo faceva, e anneriva campi e pulsanti).
