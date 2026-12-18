/* Le prove di PeachPAROLE. Non serve niente oltre a Node:

       node tools/test_game.js

   Prende lo <script> di index.html e lo fa girare in "telefoni" finti (contesti
   separati, ognuno col suo localStorage), collegati da un relay in memoria che
   imita i tre ntfy. Il tempo è finto anche lui. L'impalcatura viene da
   tools/test_boom.js di PeachUNO. */
const vm = require('vm'), fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const SRC = html.match(/<script>([\s\S]*)<\/script>/)[1];

/* ── orologio finto ── */
const clock = {now: Date.UTC(2026, 11, 18, 11, 0, 0), timers: [], seq: 0};
const tick = () => new Promise(r => setImmediate(r));
async function advance(ms){
  const end = clock.now + ms;
  for (;;){
    const due = clock.timers.filter(t => t.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
    if (!due) break;
    clock.now = Math.max(clock.now, due.at);
    if (due.rep) due.at = clock.now + due.rep; else clock.timers.splice(clock.timers.indexOf(due), 1);
    try { due.fn() } catch (e){ console.error('!! errore in un timer:', e); process.exitCode = 1 }
    await tick();
  }
  clock.now = end; await tick();
}

/* ── relay finto ── */
const net = {bus: {}, subs: [], dropNext: 0, dropped: new Map(), full: false, down: new Set(), maxLen: 0, sent: 0};
function publish(phone, url, body){
  const m = url.match(/^https:\/\/([^/]+)\/(peachparole-[^/?]+)/);
  if (!m) return Promise.reject(new Error('url strana: ' + url));
  if (net.down.has(phone.name)) return Promise.reject(new Error('offline'));
  if (net.full) return Promise.resolve({ok: false, status: 429});
  net.maxLen = Math.max(net.maxLen, Buffer.byteLength(body)); net.sent++;
  if (net.dropNext > 0 && !net.dropped.has(body)){ net.dropped.set(body, 3); net.dropNext-- }
  const left = net.dropped.get(body) || 0;
  if (left > 0){ net.dropped.set(body, left - 1); return Promise.resolve({ok: true, status: 200}) }
  const key = m[1] + '/' + m[2];
  (net.bus[key] = net.bus[key] || []).push(body);
  net.subs.forEach(ws => { if (ws.key === key && ws.readyState === 1) ws.phone.setT(() => ws.deliver(body), 40) });
  return Promise.resolve({ok: true, status: 200});
}
class FakeWS {
  constructor(phone, url){
    const m = url.match(/\/\/([^/]+)\/([^/]+)\/ws/);
    this.key = m[1] + '/' + m[2]; this.phone = phone; this.readyState = 0;
    net.subs.push(this);
    phone.setT(() => {
      if (this.readyState !== 0) return;
      if (net.down.has(phone.name)){ this.readyState = 3; if (this.onclose) this.onclose(); return }
      this.readyState = 1; if (this.onopen) this.onopen();
      (net.bus[this.key] || []).slice().forEach(b => this.deliver(b));      // since=10h
    }, 30);
  }
  deliver(b){ if (this.readyState === 1 && this.onmessage) this.onmessage({data: JSON.stringify({event: 'message', message: b})}) }
  close(){ if (this.readyState === 3) return; this.readyState = 3; if (this.onclose) this.onclose() }
}

/* ── un telefono ── */
let phoneSeq = 0;
function mkPhone(name, storage, hash){
  const ph = {name, storage: storage || new Map(), alive: true, uid: ++phoneSeq, els: {}};
  ph.setT = (fn, ms, rep) => {
    const t = {id: ++clock.seq, at: clock.now + Math.max(0, ms || 0), rep: rep ? Math.max(1, ms) : 0, owner: ph.uid,
               fn: () => { if (ph.alive && !ph.asleep) fn() }};
    clock.timers.push(t); return t.id;
  };
  const clearT = id => { const i = clock.timers.findIndex(t => t.id === id); if (i >= 0) clock.timers.splice(i, 1) };
  const el = sel => ph.els[sel] || (ph.els[sel] = {
    value: '', innerHTML: '', textContent: '', disabled: false, dataset: {}, scrollTop: 0, scrollHeight: 0, on: new Set(),
    style: {setProperty(){}}, focus(){}, scrollIntoView(){},
    classList: { add(c){ ph.els[sel].on.add(c) }, remove(c){ ph.els[sel].on.delete(c) },
                 toggle(c, v){ if (v === undefined ? !ph.els[sel].on.has(c) : v) ph.els[sel].on.add(c); else ph.els[sel].on.delete(c) },
                 contains(c){ return ph.els[sel].on.has(c) } }
  });
  ph.document = {hidden: false, querySelector: el, querySelectorAll: () => [], addEventListener(ev, fn){ ph['on_' + ev] = fn }};
  const sandbox = {
    console, document: ph.document, navigator: {},
    location: {hash: hash || '', origin: 'https://esempio.test', pathname: '/index.html', replace(){}},
    localStorage: { getItem: k => ph.storage.has(k) ? ph.storage.get(k) : null, setItem: (k, v) => ph.storage.set(k, String(v)), removeItem: k => ph.storage.delete(k),
                    get length(){ return ph.storage.size }, key: i => [...ph.storage.keys()][i] },
    setTimeout: (f, ms) => ph.setT(f, ms), setInterval: (f, ms) => ph.setT(f, ms, true), clearTimeout: clearT, clearInterval: clearT,
    WebSocket: function(url){ return new FakeWS(ph, url) },
    fetch: (url, opt) => publish(ph, url, opt.body)
  };
  ph.ctx = vm.createContext(sandbox);
  vm.runInContext('Date.now = () => __now()', Object.assign(ph.ctx, {__now: () => clock.now}));
  vm.runInContext(SRC, ph.ctx, {filename: 'index.html'});
  ph.ev = code => vm.runInContext(code, ph.ctx);
  ph.S = () => { const t = ph.ev('JSON.stringify(S)'); return t ? JSON.parse(t) : null };
  ph.json = code => JSON.parse(ph.ev('JSON.stringify(' + code + ')'));
  ph.me = () => ph.ev('myIdx()');
  ph.act = (name, ...args) => ph.ev('act.' + name + '(' + args.map(a => JSON.stringify(a)).join(',') + ')');
  ph.type = w => { w.split('').forEach(c => ph.act('key', c)); ph.act('key', 'enter') };
  ph.sheet = id => !!(ph.els['#' + id] && ph.els['#' + id].on.has('on'));
  ph.kill = () => {
    ph.alive = false;
    clock.timers = clock.timers.filter(t => t.owner !== ph.uid);
    net.subs = net.subs.filter(ws => { if (ws.phone === ph){ ws.readyState = 3; return false } return true });
  };
  /* telefono bloccato in tasca: i timer non girano e le socket cadono */
  ph.sleep = () => { ph.asleep = true; ph.document.hidden = true; net.subs.filter(ws => ws.phone === ph).forEach(ws => { ws.readyState = 3; if (ws.onclose) ws.onclose() }) };
  ph.wake = () => { ph.asleep = false; ph.document.hidden = false; ph.on_visibilitychange() };
  ph.offline = () => { net.down.add(name); net.subs.filter(ws => ws.phone === ph).forEach(ws => ws.close()) };
  ph.online = () => { net.down.delete(name); ph.ev('Net.reopen()') };
  return ph;
}

/* ── mini banco di prova ── */
let passed = 0, failed = 0, current = '';
function ok(cond, what){
  if (cond) passed++;
  else { failed++; console.log('   ✗ ' + current + ' — ' + what); process.exitCode = 1 }
}
const eq = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), what + ' (atteso ' + JSON.stringify(b) + ', trovato ' + JSON.stringify(a) + ')');
async function test(name, fn){
  current = name; const before = failed;
  try { await fn() } catch (e){ failed++; process.exitCode = 1; console.log('   ✗ ' + name + ' — eccezione: ' + (e && e.stack || e)) }
  console.log((failed === before ? ' ✓ ' : ' ✗ ') + name);
}
function resetNet(){ net.bus = {}; net.subs = []; net.dropNext = 0; net.dropped.clear(); net.full = false; net.down.clear(); clock.timers = [] }

/* Due telefoni in lobby, o già in partita con la parola che serve alla prova. */
async function pair(opts, word){
  resetNet();
  const A = mkPhone('A');
  A.document.querySelector('#nameIn').value = 'Andrea';
  A.act('create', 'duo'); await advance(1000);
  const code = A.S().code;
  const B = mkPhone('B');
  B.document.querySelector('#nameIn').value = 'Giulia';
  B.act('join', code.toLowerCase().toUpperCase()); await advance(4000);
  const g = {A, B, code, ph: [A, B]};
  for (const k in (opts || {})) A.act('opt', k, opts[k]);
  await advance(300);
  if (word !== undefined){ A.act('start'); await advance(300); if (word) await force(g, word) }
  return g;
}
async function force(g, word){ g.A.ev('commit(s => { s.word = ' + JSON.stringify(word) + ' })'); await advance(300) }
async function solo(opts, word, storage){
  resetNet();
  const A = mkPhone('A', storage);
  A.document.querySelector('#nameIn').value = 'Andrea';
  A.act('create', 'solo');
  for (const k in (opts || {})) A.act('opt', k, opts[k]);
  if (word !== undefined){ A.act('start'); if (word) A.ev('commit(s => { s.word = ' + JSON.stringify(word) + ' })') }
  await advance(100);
  return A;
}
const same = g => JSON.stringify(g.A.S()) === JSON.stringify(g.B.S());
const turnOf = g => g.ph[g.A.S().turn];
const settle = () => advance(300);

(async () => {
  const P = mkPhone('prova');
  const call = code => P.json(code);

  console.log('motore');
  await test('i colori delle lettere', async () => {
    eq(call("score('rosso','sorso')"), [1,2,1,2,2], 'rosso su sorso');
    eq(call("score('aaabb','abbba')"), [2,1,0,2,1], 'lettere ripetute');
    eq(call("score('gatto','gatto')"), [2,2,2,2,2], 'parola giusta');
    eq(call("score('mamma','gatto')"), [0,2,0,0,0], 'nessun arancione in più');
  });
  await test('il testo sporco diventa lettere', async () => {
    eq(call("clean(' Città!', 5)"), 'citta', 'accenti e maiuscole');
    eq(call("clean('abcdefgh', 5)"), 'abcde', 'non supera la lunghezza');
    eq(call("clean('é1-ß', 5)"), 'e', 'il resto sparisce');
    eq(call("clean('', 5)"), '', 'vuoto');
  });
  await test('le parole ci sono', async () => {
    ok(call('DICT[5].size') > 5000 && call('DICT[6].size') > 10000, 'dizionario caricato');
    ok(call('SOL[5].length') >= 500 && call('SOL[6].length') >= 500, 'soluzioni caricate');
    ok(call("DICT[5].has('mondo') && DICT[6].has('lavoro')"), 'parole comuni');
    ok(call('SOL[5].every(w => DICT[5].has(w)) && SOL[6].every(w => DICT[6].has(w))'), 'ogni soluzione è un tentativo valido');
  });
  await test('scelta della parola', async () => {
    eq(call("pickWord(5, SOL[5].slice(1), () => 0)"), call('SOL[5][0]'), 'salta quelle già uscite');
    const d = call("dailyWord('2026-12-18', 5)");
    eq(call("dailyWord('2026-12-18', 5)"), d, 'stabile');
    ok(call("SOL[5].indexOf(dailyWord('2026-12-18', 5)) >= 0"), 'è una soluzione');
    ok(call("dailyWord('2026-12-19', 5)") !== d, 'cambia il giorno dopo');
    eq(call("dailyWord('2026-12-18', 6)").length, 6, 'quella da 6');
    eq(call('todayRome(Date.UTC(2026, 11, 18, 23, 30))'), '2026-12-19', 'mezzanotte italiana');
    eq(call('todayRome(Date.UTC(2026, 5, 18, 21, 30))'), '2026-06-18', "d'estate");
  });
  await test('invio di una riga', async () => {
    const A = await solo({}, 'gatto');
    eq(A.ev("submit(S, 0, 'gat')"), 'Servono 5 lettere', 'corta');
    eq(A.ev("submit(S, 0, 'GATTO')"), 'Servono 5 lettere', 'non pulita');
    eq(A.ev("submit(S, 0, 'zzzzz')"), 'Questa parola non la conosco', 'fuori dizionario');
    eq(A.ev("submit(S, 1, 'mondo')"), 'Non tocca a te', 'fuori turno');
    eq(A.S().rows.length, 0, 'niente è entrato');
    A.type('mondo');
    eq(A.S().rows, [{by: 0, w: 'mondo'}], 'riga entrata');
    eq(A.S().turn, 0, 'da soli il turno resta');
    A.type('gatto');
    eq([A.S().status, A.S().result], ['over', 'win'], 'vittoria');
    eq(A.ev("submit(S, 0, 'mondo')"), 'La partita è finita', 'dopo la fine');
  });
  await test('sei righe sbagliate', async () => {
    const A = await solo({}, 'gatto');
    for (let i = 0; i < 6; i++) A.type('mondo');
    eq([A.S().status, A.S().result, A.S().rows.length], ['over', 'lose', 6], 'sconfitta alla sesta');
  });
  await test('modalità difficile', async () => {
    const A = await solo({hard: 1}, 'gatto');
    A.type('matto');                                   // a, t, t, o verdi
    eq(A.ev("submit(S, 0, 'mondo')"), 'La A deve restare al posto 2', 'verde spostato');
    A.ev("commit(s => { s.rows = [{by:0, w:'tigre'}] })");      // t e g arancioni
    eq(A.ev("submit(S, 0, 'mondo')"), 'Devi usare la T', 'arancione dimenticato');
    eq(A.ev("hardError(S, 'gatto')"), null, 'la parola giusta passa');
    const B = await solo({hard: 0}, 'gatto');
    B.type('matto'); B.type('mondo');
    eq(B.S().rows.length, 2, 'senza difficile tutto passa');
  });
  await test('tastiera e righe sporche', async () => {
    const A = await solo({}, 'gatto');
    'mondoxyz'.split('').forEach(c => A.act('key', c));
    eq(A.ev('draft'), 'mondo', 'non supera la lunghezza');
    A.act('key', 'back'); eq(A.ev('draft'), 'mond', 'cancella');
    const v = A.S().v;
    A.act('key', 'enter');
    eq([A.S().v, A.ev('draft')], [v, 'mond'], 'riga corta: niente parte e la bozza resta');
    A.ev("draft = ''"); 'zzzzz'.split('').forEach(c => A.act('key', c)); A.act('key', 'enter');
    eq([A.S().v, A.ev('draft'), A.ev('msg')], [v, 'zzzzz', 'Questa parola non la conosco'], 'parola inventata');
    A.ev("draft = ''");
    const kd = k => A.on_keydown({key: k, target: {}});
    kd('à'); kd('F5'); kd('1'); kd(' '); kd('Z');
    eq(A.ev('draft'), 'az', 'tastiera fisica: solo lettere');
    kd('Backspace'); eq(A.ev('draft'), 'a', 'backspace');
    A.on_keydown({key: 'x', target: {tagName: 'INPUT'}});
    eq(A.ev('draft'), 'a', 'scrivendo in un campo la griglia non si tocca');
  });
  await test('rivincita', async () => {
    const A = await solo({}, 'gatto');
    A.type('gatto'); const n = A.S().n;
    A.act('rematch'); eq(A.S().status, 'lobby', 'si torna in lobby');
    A.act('start');
    eq([A.S().status, A.S().rows.length, A.S().past], ['playing', 0, ['gatto']], 'nuova partita, vecchia parola messa da parte');
    ok(A.S().n > n && A.S().word !== 'gatto', 'parola nuova');
    A.ev("commit(s => { s.status = 'over'; s.past = Array(40).fill('aaaaa') })"); A.act('rematch'); A.act('start');
    ok(A.S().past.length <= 30, 'al massimo 30 parole da parte');
  });

  console.log('in due');
  await test('creare, entrare, cominciare', async () => {
    const g = await pair();
    eq(g.A.S().players.map(p => p.name), ['Andrea', 'Giulia'], 'due giocatori');
    eq(g.A.S().players.map(p => p.cat), ['peachu', 'gomu'], 'un gatto a testa');
    g.A.act('opt', 'swap', 1); await settle();
    eq(g.B.S().players.map(p => p.cat), ['gomu', 'peachu'], 'gatti scambiati');
    g.B.act('opt', 'len', 6); await settle();
    eq(g.A.S().opts.len, 5, 'le opzioni le tocca solo chi ha creato');
    g.A.act('start'); await settle();
    ok(same(g), 'stesso stato');
    eq([g.A.S().status, g.A.S().turn, g.A.S().starter], ['playing', 1, 1], 'comincia chi è entrata');
    eq(g.A.S().word.length, 5, 'parola scelta');
  });
  await test('una partita intera a turni, vinta', async () => {
    const g = await pair({}, 'gatto');
    g.A.type('mondo'); await settle();
    eq(g.A.S().rows.length, 0, 'chi non è di turno non scrive');
    g.B.type('mondo'); await settle();
    eq([g.A.S().rows, g.A.S().turn], [[{by: 1, w: 'mondo'}], 0], 'la riga arriva e il turno passa');
    g.B.type('lista'); await settle();
    eq(g.A.S().rows.length, 1, 'due righe di fila no');
    g.A.type('lista'); await settle(); g.B.type('gatto'); await settle();
    ok(same(g), 'stesso stato alla fine');
    eq([g.B.S().result, g.A.S().rows.map(r => r.by)], ['win', [1, 0, 1]], 'vinta alternandosi');
    await advance(2000);
    ok(g.A.sheet('sheetEnd') && g.B.sheet('sheetEnd'), 'il foglio di fine partita su tutti e due');
  });
  await test('una partita intera, persa, e la rivincita', async () => {
    const g = await pair({}, 'gatto');
    for (let i = 0; i < 6; i++){ turnOf(g).type('mondo'); await settle() }
    eq([g.A.S().result, g.B.S().result], ['lose', 'lose'], 'persa insieme');
    g.B.act('rematch'); await settle();
    eq(g.A.S().status, 'lobby', 'lobby anche per lui');
    g.A.act('start'); await settle();
    eq([g.B.S().starter, g.B.S().turn], [0, 0], "stavolta comincia l'altro");
    ok(same(g), 'stesso stato');
  });
  await test('due mosse nello stesso istante', async () => {
    const g = await pair({}, 'gatto');
    g.B.type('mondo');                                     // di turno
    g.A.ev("commit(s => { s.past = ['prova'] })");         // l'altro telefono cambia lo stato nello stesso istante
    await advance(30000);
    ok(same(g), 'i due telefoni finiscono uguali');
    ok(g.A.S().rows.length <= 1, 'mai due righe');
  });
  await test('messaggio perso e connessione caduta', async () => {
    const g = await pair({}, 'gatto');
    net.dropNext = 1;
    g.B.type('mondo'); await settle();
    eq(g.A.S().rows.length, 0, 'la mossa si è persa');
    await advance(30000);
    eq(g.A.S().rows.length, 1, 'il battito ricuce');
    g.B.offline(); g.A.type('lista'); await advance(2000);
    eq(g.B.S().rows.length, 1, 'lei è scollegata');
    g.B.online(); await advance(40000);
    ok(same(g) && g.B.S().rows.length === 2, 'tornata, si riallinea');
  });
  await test('relay pieno', async () => {
    const g = await pair({}, 'gatto');
    net.full = true; g.B.type('mondo'); await settle();
    ok(g.B.ev('Net.full'), 'se ne accorge');
    net.full = false; await advance(40000);
    ok(!g.B.ev('Net.full') && same(g), 'riparte da solo');
  });
  await test('riaprire il gioco a metà', async () => {
    const g = await pair({}, 'gatto');
    g.B.type('mondo'); await settle();
    g.A.kill();
    const A2 = mkPhone('A', g.A.storage); await advance(3000);
    eq([A2.S().word, A2.S().rows.length, A2.me()], ['gatto', 1, 0], 'stessa partita');
    A2.type('gatto'); await settle();
    eq(g.B.S().result, 'win', 'e si continua');
  });
  await test('da soli non parte niente in rete', async () => {
    const before = net.sent;
    const A = await solo({}, 'gatto'); A.type('mondo'); A.type('gatto'); await advance(60000);
    eq(net.sent, before, 'zero messaggi');
  });

  console.log('parola del giorno e statistiche');
  await test('stessa parola sui due telefoni', async () => {
    const g = await pair({daily: 1}, '');
    const today = g.A.ev('todayRome(Date.now())');
    eq([g.B.S().daily, g.B.S().word], [today, g.B.ev("dailyWord('" + today + "', 5)")], 'è quella di oggi');
    const X = await solo({daily: 1}, '');
    eq(X.S().word, g.B.S().word, 'anche su un terzo telefono');
  });
  await test('una volta al giorno, e domani di nuovo', async () => {
    const A = await solo({daily: 1}, '');
    const w = A.S().word, day = A.S().daily;
    A.type('mondo' === w ? 'gatto' : 'mondo');
    A.kill(); clock.now += 26 * 3600 * 1000;               // si riapre il giorno dopo, a partita a metà
    const A2 = mkPhone('A', A.storage); await advance(100);
    eq([A2.S().word, A2.S().daily, A2.S().rows.length], [w, day, 1], 'stessa parola e stesse righe');
    A2.type(w);
    ok(A2.ev("dailyDone('" + day + "', 5)"), 'segnata come giocata per quel giorno');
    ok(!A2.ev('dailyDone(todayRome(Date.now()), 5)'), 'ma non per oggi');
    A2.act('rematch'); A2.act('start');
    eq([A2.S().status, A2.S().daily !== day], ['playing', true], 'la parola di oggi si può giocare');
    A2.type(A2.S().word); A2.act('rematch');
    ok(A2.S().players[0].done, 'giocata: la lobby lo sa');
    A2.act('start');
    ok(A2.S().status === 'lobby' && A2.sheet('sheetDaily'), 'non riparte, si rivede la griglia');
    A2.act('opt', 'len', 6);
    ok(!A2.S().players[0].done, 'quella da 6 è ancora da fare');
  });
  await test('in due, se una l\'ha già giocata non si parte', async () => {
    const g = await pair();
    const today = g.B.ev('todayRome(Date.now())');
    g.B.storage.set('parole_daily', JSON.stringify({date: today, 5: {word: 'gatto', rows: [], result: 'win', mode: 'solo'}}));
    g.A.act('opt', 'daily', 1); await settle();
    ok(g.A.S().players[1].done, 'lui lo vede');
    g.A.act('start'); await settle();
    eq(g.A.S().status, 'lobby', 'non parte');
    g.A.act('opt', 'daily', 0); await settle(); g.A.act('start'); await settle();
    eq(g.B.S().status, 'playing', 'tolta la parola del giorno, parte');
  });
  await test('le statistiche contano una volta', async () => {
    const g = await pair({}, 'gatto');
    g.B.type('mondo'); await settle(); g.A.type('gatto'); await settle();
    const last = JSON.stringify(g.A.S());
    for (let i = 0; i < 3; i++) g.B.ev('onRemote(' + JSON.stringify(last) + ')');
    g.B.ev('render()'); g.B.ev('render()');
    g.B.kill(); const B2 = mkPhone('B', g.B.storage); await advance(3000);
    const st = B2.json('getStats()');
    eq([st.duo.played, st.duo.won, st.duo.streak, st.duo.dist], [1, 1, 1, [0,1,0,0,0,0]], 'una partita, vinta alla seconda riga');
    eq(st.solo.played, 0, 'da soli a parte');
    const A = await solo({}, 'gatto', g.A.storage);
    for (let i = 0; i < 6; i++) A.type('mondo');
    const sa = A.json('getStats()');
    eq([sa.solo.played, sa.solo.won, sa.solo.streak, sa.duo.played], [1, 0, 0, 1], 'sconfitta da soli');
  });

  console.log('turno a tempo');
  await test('scaduto il tempo la riga è persa', async () => {
    const g = await pair({timer: 60}, 'gatto');
    await advance(58000);
    eq(g.A.S().rows.length, 0, 'a 59 secondi niente');
    await advance(3500);
    eq([g.A.S().rows, g.A.S().turn], [[{by: 1, w: ''}], 0], 'riga vuota e turno passato');
    ok(same(g), 'stesso stato');
    await advance(30000); g.A.type('mondo'); await settle();
    eq(g.B.S().rows.length, 2, 'si continua a giocare');
    await advance(50000);
    eq(g.B.S().rows.length, 2, 'inviare una parola azzera il conto');
  });
  await test('se il suo telefono è spento ci pensa l\'altro', async () => {
    const g = await pair({timer: 60}, 'gatto');
    g.B.kill();
    await advance(63000); eq(g.A.S().rows.length, 0, 'a 63 secondi aspetta ancora');
    await advance(5000); eq(g.A.S().rows, [{by: 1, w: ''}], 'a 68 la brucia lui');
  });
  await test('telefoni addormentati: una riga per turno, mai due', async () => {
    const g = await pair({timer: 60}, 'gatto');
    clock.now += 600000;                                   // dieci minuti in un colpo, su tutti e due
    await advance(1500);
    ok(g.A.S().rows.length <= 1 && g.B.S().rows.length <= 1, 'non più di una riga subito');
    await advance(20000);
    ok(same(g), 'stesso stato');
    eq(g.A.S().rows.length, 1, 'una riga sola bruciata');
    eq(g.A.ev("burn(S, S.n - 1)"), false, 'un tempo scaduto vecchio non vale');
  });
  await test('sei righe bruciate, e senza timer niente', async () => {
    const A = await solo({timer: 60}, 'gatto');
    await advance(6 * 61000 + 5000);
    eq([A.S().result, A.S().rows.length], ['lose', 6], 'persa a tempo');
    const B = await solo({timer: 0}, 'gatto');
    await advance(600000);
    eq(B.S().rows.length, 0, 'senza timer non succede niente');
  });

  await test('chi si risveglia non cancella la riga dell\'altra', async () => {
    const g = await pair({timer: 60}, 'gatto');
    g.A.sleep(); await advance(40000);
    g.B.type('mondo'); await advance(35000);
    g.A.wake(); g.A.ev('tickTimer()'); await advance(8000);      // il primo giro arriva prima della rete
    eq(g.B.S().rows[0], {by: 1, w: 'mondo'}, 'la sua riga resta');
    ok(same(g), 'stesso stato');
    const h = await pair({timer: 60}, 'gatto');
    h.A.sleep(); await advance(40000);
    h.B.type('gatto'); await advance(35000);
    h.A.wake(); h.A.ev('tickTimer()'); await advance(8000);
    eq([h.B.S().result, h.A.S().result], ['win', 'win'], 'una vittoria non si disfa');
  });
  await test('chi vede il turno in ritardo ha il suo tempo intero', async () => {
    const g = await pair({timer: 60}, 'gatto');
    g.A.sleep(); await advance(40000);
    g.B.type('mondo'); await advance(20000);
    g.A.wake(); await advance(3000);
    eq(g.A.S().rows.length, 1, 'ha ricevuto la riga');
    await advance(50000);
    eq(g.B.S().rows.length, 1, "a 53 secondi dal risveglio l'altro telefono non gliel'ha bruciata");
    await advance(12000);
    eq(g.B.S().rows[1], {by: 0, w: ''}, 'scaduto il suo tempo, la brucia il suo telefono');
    ok(same(g), 'stesso stato');
  });
  await test('rifiniture trovate dalla revisione', async () => {
    const g = await pair({}, 'gatto');
    g.B.type('gatto'); await advance(2500);
    ok(g.A.sheet('sheetEnd'), 'foglio di fine partita aperto');
    g.B.act('rematch'); await settle();
    ok(!g.A.sheet('sheetEnd'), 'tornati in lobby il foglio si chiude');
    const A = await solo({}, 'gatto');
    const today = A.ev('todayRome(Date.now())');
    A.storage.set('parole_daily', JSON.stringify({date: today, 6: {word: 'lavoro', rows: [], result: 'win', mode: 'solo'}}));
    A.ev("commit(s => { s.daily = '2026-01-01' })"); A.type('gatto');
    ok(A.ev("dailyDone('" + today + "', 6)"), 'una vecchia parola del giorno non cancella quella di oggi');
    eq(A.ev("tilesHTML('<b>xy', null, 5)").indexOf('<b>'), -1, 'una riga arrivata da fuori non porta HTML');
  });

  console.log('chat');
  await test('un messaggio arriva una volta sola', async () => {
    const g = await pair({}, 'gatto');
    g.A.act('chat', '<b>ciao'); await settle();
    const list = JSON.parse(g.B.storage.get('parole_chat_' + g.B.S().gid));
    eq(list.map(m => m.txt), ['<b>ciao'], 'una copia, con tre relay');
    ok(g.B.els['#chatList'].innerHTML.indexOf('&lt;b&gt;ciao') >= 0 && g.B.els['#chatList'].innerHTML.indexOf('<b>ciao') < 0, 'esce come testo');
    ok(g.B.els['#chatDot'].on.has('on'), 'pallino acceso');
    ok(JSON.stringify(g.B.S()).indexOf('ciao') < 0, 'non sta nello stato');
    g.B.kill(); const B2 = mkPhone('B', g.B.storage); await advance(3000);
    eq(JSON.parse(B2.storage.get('parole_chat_' + B2.S().gid)).length, 1, 'riaprendo non si sdoppia');
    const h = await pair({}, 'gatto');
    h.A.act('chat', 'uno'); await settle();
    h.B.ev("$('#btnChat').onclick()"); h.B.ev("closeSheet('sheetChat')");
    h.B.kill(); const B3 = mkPhone('B', h.B.storage); await advance(3000);
    ok(!B3.els['#chatDot'].on.has('on'), 'un messaggio già letto non riaccende il pallino');
    const A = await solo({}, 'gatto');
    eq(A.act('chat', 'ciao'), false, 'da soli niente chat');
  });

  console.log('\nmessaggio più grande: ' + net.maxLen + ' byte (tetto 3900)');
  ok(net.maxLen < 3900, 'messaggio sotto il tetto');
  console.log(passed + ' controlli passati, ' + failed + ' falliti');
})();
