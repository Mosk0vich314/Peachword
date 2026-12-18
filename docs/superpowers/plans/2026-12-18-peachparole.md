# PeachPAROLE — piano di costruzione

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** un gioco di parole cooperativo per due (o da soli) in cui si indovina una parola italiana di 5 o 6 lettere in sei righe, giocabile dal telefono come pagina statica.

**Architecture:** un solo `index.html` autosufficiente (CSS, HTML, uno `<script>`, parole e immagini dentro). Il motore è fatto di funzioni pure sullo stato `S`; ogni mossa passa da `commit(fn)`, che incrementa la versione, salva in `localStorage` e pubblica lo stato intero sui relay ntfy, come in `../Peachuno/boom.html`. Due script Python preparano parole e ritagli dei gatti e li iniettano nel file.

**Tech Stack:** HTML/CSS/JavaScript senza librerie né bundler; Python 3 + Pillow per gli strumenti; Node (solo moduli interni) per i test.

**Spec:** `docs/superpowers/specs/2026-12-18-peachparole-design.md`

## Global Constraints

- `index.html` resta un file unico: nessun file esterno a parte i font di Google (Baloo 2, Nunito) con ripiego di sistema.
- Interfaccia e commenti in italiano, dando del tu; l'altra giocatrice è "lei".
- Nessun nome, colore o disegno preso da giochi esistenti. Colori delle lettere: verde `#8fd694`, arancione `#ffb27a`, spenta `rgba(255,255,255,.10)`; fondo `#3b2e4f → #5b4168`, pulsanti `#ffc7de`.
- I file in `words/raw/` non si modificano mai; tutto ciò che se ne ricava va in `words/`.
- Parole: solo `a–z`, niente accenti, lunghezza 5 o 6.
- Messaggio di stato sotto i 3900 byte; nello stato non c'è nessuna scadenza temporale.
- Chiavi `localStorage`: `parole_me`, `parole_game`, `parole_stats`, `parole_daily`, `parole_chat_<gid>`. Topic: `peachparole-<codice>`.
- `const VERSION` in cima allo script, da cambiare a ogni pubblicazione.
- Un commit per task; nessun push.

## Review Focus

1. **Due invii insieme o fuori turno** (tutti e due premono Invio nello stesso istante, o chi non è di turno invia): resta una riga sola, quella di chi era di turno, e i due telefoni finiscono uguali. Test nel Task 4.
2. **Testo sporco** (maiuscole, lettere accentate, spazi, incolla, tasti non lettera dalla tastiera fisica): si normalizza in `a–z`, il resto si ignora, la riga non supera mai la lunghezza. Test nel Task 3.
3. **Tempo scaduto a telefono addormentato**: al risveglio si brucia una riga sola per turno, mai due, anche se entrambi i telefoni ci provano. Test nel Task 7.
4. **Partita riaperta** (ricarica, o parola del giorno riaperta dopo mezzanotte): si riprende la stessa parola e la stessa griglia; la parola del giorno è quella della data salvata nello stato. Test nel Task 6.
5. **Fine partita vista più volte** (lo stato finale ri-arriva dai tre relay, o si ricarica): le statistiche contano la partita una volta. Test nel Task 6.

---

## Mappa dei file

| File | Compito |
|---|---|
| `index.html` | il gioco |
| `words/raw/` | elenchi scaricati, intatti, con `SOURCES.md` (fonte, licenza, data) |
| `words/extra.txt`, `words/banned.txt` | correzioni a mano: parole da aggiungere al dizionario, parole da non usare come soluzione |
| `words/dict5.txt`, `dict6.txt`, `sol5.txt`, `sol6.txt` | elenchi ricavati (rigenerabili) |
| `tools/build_words.py` | `words/raw` → `words/*.txt` |
| `tools/cut_cats.py` | carte sorgente → `assets/cats/*.png` |
| `tools/build.py` | inietta parole e gatti in `index.html` |
| `tools/test_words.py`, `tools/test_game.js` | prove |
| `assets/cards-src/`, `assets/cats/` | le poche carte sorgente copiate da Peachuno; i ritagli tondi |
| `CLAUDE.md` | note del progetto |

Lo stato:

```js
S = { gid, code, v, ts, by,            // identità e versione, come in boom.html
      status: 'lobby'|'playing'|'over',
      mode: 'solo'|'duo',
      players: [{id, name, cat:'peachu'|'gomu', done?:true}],   // 1 o 2
      opts: {len:5|6, hard:false, timer:0|60|90, daily:false},
      daily: 'YYYY-MM-DD'|null,
      word, rows: [{by:0|1, w}],        // w === '' è una riga bruciata dal tempo
      turn, starter, n,                 // n cresce a ogni turno: è l'id per il timer
      result: null|'win'|'lose',
      past: [] }                        // ultime 30 soluzioni
```

---

### Task 1: Le parole

**Files:** Create `tools/build_words.py`, `tools/test_words.py`, `words/extra.txt`, `words/banned.txt`, `words/raw/SOURCES.md`, `.gitattributes` (`words/raw/* -text`); genera `words/{dict,sol}{5,6}.txt`.

**Interfaces — Produces:** quattro file di testo, una parola per riga, ordinati; `sol*` ⊂ `dict*`.

Regole: dizionario = unione degli elenchi di `napolux/paroleitaliane` presenti in `words/raw/` + `extra.txt`, tenendo solo `^[a-z]{5}$` / `^[a-z]{6}$`. Soluzioni = parole fra le prime 10 000 di `it_50k.txt` che stanno nel dizionario, meno `lista_badwords.txt`, meno `banned.txt`.

Misurato il 2026-12-18 sui file scaricati: i due elenchi grandi **non contengono le parole più comuni** ("mondo", "sotto", "lavoro", "figlio" mancano in entrambi), e l'elenco da 280 000 contiene nomi propri e parole straniere ("rimini", "keats", "speech"). Servono quindi anche `60000_parole_italiane.txt` e `1000_parole_italiane_comuni.txt` dello stesso repository (da scaricare con il permesso di Andrea), e una **rilettura a mano** di tutte le soluzioni, che finisce in `banned.txt`: via nomi propri, parole straniere, forme con pronome attaccato ("dammi", "usarlo") e parole volgari.

- [ ] Scrivi `tools/test_words.py` (senza librerie): ogni riga rispetta la regex della sua lunghezza; nessun doppione; `sol ⊂ dict`; nessuna soluzione in `lista_badwords.txt` o `banned.txt`; `mondo, sotto, gatto, amore` ∈ dict5 e `lavoro, figlio, parole, grazie` ∈ dict6; `mondo` ∈ sol5, `lavoro` ∈ sol6; `night, sofia` ∉ sol5; almeno 500 soluzioni per lunghezza. Stampa i quattro conteggi.
- [ ] Eseguilo: fallisce perché i file non esistono.
- [ ] Scrivi `tools/build_words.py` (`python tools/build_words.py`, stampa i conteggi) e `SOURCES.md`.
- [ ] Rileggi `sol5.txt` e `sol6.txt` per intero e riempi `banned.txt`; aggiungi a `extra.txt` le parole comuni rimaste fuori.
- [ ] Rigenera, test verde, commit.

### Task 2: I gatti

**Files:** Create `tools/cut_cats.py`, `assets/cards-src/*.png` (copiate da `../Peachuno/assets/cards/`), `assets/cats/*.png`.

**Interfaces — Produces:** `assets/cats/{peachu,gomu,insieme,vittoria,sconfitta,attesa}.png`, 240×240, tondi con trasparenza fuori dal cerchio.

Sorgenti e inquadrature di partenza (centro x,y e raggio sulla carta 298×464, da stringere finché il bordo bianco dell'ovale non si vede più): `peachu` ← `rev_blue` (149,232,120); `gomu` ← `rev_red` (149,232,120); `insieme` ← `n5_red`; `vittoria` ← `n8_red`; `sconfitta` ← `draw4_c` (149,250,120); `attesa` ← `n9_blue`.

- [ ] Scrivi `cut_cats.py` con la tabella qui sopra; produce anche `assets/cats/provino.png` su fondo `#3b2e4f`.
- [ ] Eseguilo, **guarda il provino**, correggi centri e raggi finché in nessun ritaglio si vedono strisce bianche o gatti tagliati.
- [ ] Commit.

### Task 3: Il motore

**Files:** Create `index.html` (scheletro: `<style>`, schermate vuote, `<script>` con costanti e motore), `tools/build.py`, `tools/test_game.js`.

**Interfaces — Produces** (tutte nello script di `index.html`, pure dove prendono `s`):

```js
const WORDS_RAW = {d5:'…', d6:'…', s5:'…', s6:'…'};   // riga riscritta da build.py: parole concatenate senza separatori
const CATS_RAW = {peachu:'…', …};                       // riga riscritta da build.py: webp base64, 160 px
const DICT = {5:Set, 6:Set}, SOL = {5:[…], 6:[…]};
clean(text, len)            // → stringa a–z minuscola lunga al più len; toglie accenti e tutto il resto
score(guess, word)          // → array di 2 (verde) | 1 (arancione) | 0 (spenta)
hardError(s, w)             // → null, oppure la frase che dice quale lettera manca
pickWord(len, past, rnd)    // → soluzione non in past
dailyWord(date, len)        // → soluzione fissa per quella data (FNV-1a di date+'|'+len, modulo SOL[len].length)
todayRome(now)              // → 'YYYY-MM-DD' nel fuso Europe/Rome
newGame(s, rnd)             // da 'lobby'/'over' a 'playing': sceglie word, azzera rows, alterna starter
submit(s, pi, w)            // → true, oppure una stringa col motivo del rifiuto; chiude la partita se serve
burn(s, n)                  // riga vuota per tempo scaduto; vale solo se n === s.n
```

`tools/test_game.js` carica lo script come fa `../Peachuno/tools/test_boom.js` (`vm`, DOM finto, orologio finto, relay in memoria): copiane l'impalcatura.

- [ ] Prove (falliscono): `score('rosso','sorso')` = `[1,2,1,2,2]`; `score('aaabb','abbba')` = `[2,1,0,2,1]`; `score('gatto','gatto')` tutti 2; `clean(' Città!',5)` = `'citta'`, `clean('abcdefgh',5)` = `'abcde'`, `clean('é1-ß',5)` = `'e'`; `submit` rifiuta: parola corta, parola fuori dizionario, giocatore non di turno, partita finita; dopo un invio valido `turn` passa all'altro e `n` cresce; in `solo` il turno resta 0; la riga giusta dà `result:'win'`, la sesta sbagliata `'lose'`; modalità difficile: con un verde in posizione 2 una parola senza quella lettera lì è rifiutata, e una senza l'arancione già scoperto pure; `pickWord` non restituisce parole in `past`; `dailyWord('2026-12-18',5)` è stabile, sta in `SOL[5]` e differisce da quella del giorno dopo; `todayRome(Date.UTC(2026,11,18,23,30))` = `'2026-12-19'`; `burn` con `n` vecchio non fa niente, con `n` giusto aggiunge `{w:''}` e passa il turno, e sei righe bruciate perdono; `newGame` due volte di fila alterna `starter` e accoda la vecchia parola a `past` (massimo 30).
- [ ] Scrivi `build.py` (inietta `WORDS_RAW` e `CATS_RAW`, stampa il peso del file) e il motore; prove verdi; commit.

### Task 4: Collegamento e schermata iniziale

**Files:** Modify `index.html`, `tools/test_game.js`.

**Interfaces — Consumes:** il motore del Task 3. **Produces:** `Net`, `commit(fn)`, `onRemote(text)`, `ping(now)`, `store`, `ME`, `myIdx()`, `isMine()`, `createGame(mode)`, `joinGame(code)`, `startGame()`, `rematch()`, `leave()`.

Copia da `../Peachuno/boom.html` (righe 314–412 e 663–725, 1006–1140): codice a 4 caratteri, `RELAYS`, `Net`, firme dei doppioni, battito che rallenta, invito, `#g=<codice>`, ripresa da `localStorage`. In `solo` `Net` non parte mai. Nella lobby: nome, scelta del gatto (chi crea sceglie, lei prende l'altro), 5/6 lettere, parola del giorno, modalità difficile, turno a tempo. Prima partita: comincia chi è entrata (`starter = 1`).

- [ ] Prove (falliscono): due telefoni finti, uno crea e l'altro entra col codice, i gatti sono diversi, parte la partita e `S` è identico sui due; partita intera a turni fino a vittoria e fino a sconfitta con stati sempre uguali; **Review Focus 1**: i due inviano nello stesso tick → una riga sola, di chi era di turno, e stati uguali dopo il battito; messaggio perso → il battito ricuce; relay che risponde 429 → pallino rosso e poi verde; messaggio più grande < 3900 byte (stampalo); in `solo` zero messaggi inviati; rivincita: comincia l'altro.
- [ ] Implementa; prove verdi; commit.

### Task 5: La partita sullo schermo

**Files:** Modify `index.html`.

**Interfaces — Consumes:** tutto il precedente. **Produces:** `render()`, `renderLobby()`, `typeKey(k)` (lettera, `'back'`, `'enter'`), `draft` (la riga in scrittura, solo locale).

Schermata di gioco, dall'alto: barra con i due musetti e il pallino di chi tocca; griglia 6×len con accanto a ogni riga il musetto di chi l'ha scritta; riga di stato ("Tocca a te", "Sta scrivendo lei…", il motivo di un rifiuto); tastiera QWERTY a tre file con Invio e ⌫, tasti colorati col miglior esito visto. Le caselle si girano una dopo l'altra alla conferma; la riga trema al rifiuto; `prefers-reduced-motion` spegne le animazioni. Fine partita: foglio con `vittoria` o `sconfitta`, la parola, le statistiche, "Ancora" e "Esci". Tutto deve stare in 360×640 senza scorrere.

- [ ] Prove in `test_game.js` col DOM finto: `typeKey` ignora i tasti quando non è il tuo turno; non supera `len`; `'enter'` con parola non valida lascia `draft` e non cambia `S.v`; tastiera fisica: `keydown` di `'à'` scrive `a`, `'F5'` e `'1'` non scrivono niente (**Review Focus 2**).
- [ ] Implementa; prove verdi.
- [ ] Apri `index.html` nel browser a 360×640 e a 1280×800, gioca una partita da soli fino in fondo, guarda gli screenshot e sistema ciò che non va. Commit.

### Task 6: Parola del giorno e statistiche

**Files:** Modify `index.html`, `tools/test_game.js`.

**Interfaces — Produces:** `dailyDone(date, len)`, `recordResult(s)`, `statsHTML(mode)`; `parole_daily = {date, 5:S|null, 6:S|null}`; `parole_stats = {solo:{played, won, streak, best, dist:[6 numeri]}, duo:{…}, seen:[ultimi 40 gid+n]}`.

Con `opts.daily` la parola è `dailyWord(S.daily, len)` e `S.daily` si fissa a `todayRome()` all'avvio. Chi l'ha già giocata oggi non può avviarla: in `solo` rivede la griglia finita; in `duo` il suo `players[i].done` è vero e la lobby dice chi dei due l'ha già fatta e non lascia partire. Niente rivincita su una parola del giorno.

- [ ] Prove (falliscono): due telefoni con parola del giorno ottengono la stessa parola; **Review Focus 4**: partita del giorno salvata, orologio spostato al giorno dopo, ricarica → stessa parola e stesse righe, e `dailyDone` di ieri non blocca oggi; a fine partita `played` cresce di 1 e `dist` nella casella giusta; serie azzerata dalla sconfitta; **Review Focus 5**: `onRemote` dello stesso stato finale tre volte e una ricarica → `played` resta 1; solo e duo contati separati.
- [ ] Implementa; prove verdi; commit.

### Task 7: Turno a tempo

**Files:** Modify `index.html`, `tools/test_game.js`.

**Interfaces — Consumes:** `burn(s, n)`. **Produces:** `turnSeen = {n, at}`, `timeLeft()`, `tickTimer()`.

Come la finestra del NO! di boom.html (righe 726–747): ogni telefono conta `opts.timer` secondi da quando ha visto `S.n` cambiare. Allo scadere brucia il telefono di chi è di turno; l'altro lo fa 6 secondi dopo se non è successo niente. In alto una barra che si accorcia, arancione negli ultimi 10 secondi.

- [ ] Prove (falliscono): con `timer:60`, dopo 59 s niente, dopo 61 s una riga vuota e turno passato; col telefono di turno spento, l'altro brucia a 66 s; **Review Focus 3**: orologio avanti di 10 minuti in un colpo su entrambi → una riga bruciata per turno visto, mai due nello stesso `n`, stati uguali; con `timer:0` non parte niente; inviare una parola azzera il conto.
- [ ] Implementa; prove verdi; commit.

### Task 8: Chat

**Files:** Modify `index.html`, `tools/test_game.js`.

Copia da `../Peachuno/index.html` (`chatAdd`, `chatClean`, il foglio della chat): messaggi a parte `{gid, chat:1, by, nm, txt, ts}`, doppioni riconosciuti da `by`+`ts`, copia locale in `parole_chat_<gid>` tagliata a 60, testo sempre da `esc()`. Solo in `duo`; pallino sul tasto quando c'è un messaggio non letto.

- [ ] Prove (falliscono): un messaggio arriva una volta sola con tre relay; non entra in `S`; resta in `localStorage`; `<b>ciao` esce come testo; in `solo` il tasto non c'è.
- [ ] Implementa; prove verdi; commit.

### Task 9: Note e verifica finale

**Files:** Create `CLAUDE.md`.

- [ ] Scrivi `CLAUDE.md`: regola del file unico, struttura, come rigenerare parole e gatti, i conteggi finali delle parole e la soglia usata, fonti e licenze (MIT; CC BY-SA 4.0 per `it_50k.txt`), lo stato `S`, le scelte di Claude da confermare con Andrea, come si pubblica.
- [ ] `python tools/test_words.py && node tools/test_game.js`: tutto verde.
- [ ] Nel browser: due schede, una partita in due intera coi relay veri, una parola del giorno, una partita a tempo. Riporta ciò che non funziona invece di dichiararlo finito. Commit.
