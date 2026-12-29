// Volta ao Mundo: pista em países, acelerador e freio, curvas, paredões da Rota Aérea, socos, fronteiras, chegada e partidas só de bots.
const assert = require('assert');
const G = require('./mundo.js');

function sala(n, nivel = 'medio') {
  const s = { jogadores: new Map() };
  for (let id = 1; id <= n; id++) s.jogadores.set(id, { id, nome: 'J' + id, cor: '#fff', input: {}, ...(nivel ? { nivel } : {}) });
  G.comecar(s, { nivel });
  return s;
}
const enviar = () => {};
const passar = (s, seg, f = () => {}) => { for (let t = 0; t < seg; t += 1 / 30) { if (s.estado !== 'jogando') break; f(); G.tick(s, 1 / 30, () => {}, enviar); } };
const lista = s => [...s.jogadores.values()];

{ // rota e pista
  assert(G.PAISES.length >= 25 && G.PAISES[0].id === 'br'); assert.strictEqual(G.COMPRIMENTO, G.PAISES.reduce((a, p) => a + p.len, 0));
  G.PAISES.forEach((p, i) => { assert.strictEqual(p.ini, i ? G.PAISES[i - 1].ini + G.PAISES[i - 1].len : 0); assert.strictEqual(G.segDe(p.ini), i); assert(i === 0 || p.bioma !== 'mar' || G.PAISES[i - 1].bioma !== 'mar', 'dois mares seguidos'); });
  assert(G.PAISES.some(p => p.bioma === 'mar') && G.PAISES.at(-1).bioma === 'mar', 'tem trechos de oceano e fecha a volta no mar');
  const a = G.gerarObstaculos(5), b = G.gerarObstaculos(5);
  assert.deepStrictEqual(a, b, 'mesma semente, mesma pista'); assert(a.length > 60);
  assert(a.every((o, i) => i === 0 || o[0] >= a[i - 1][0]), 'obstáculos em ordem');
  assert(a.every(o => Math.abs(o[1]) - o[3] > G.METADE), 'marcos ficam AO LADO da pista, nunca nela');
  assert(G.PAISES.at(-1).id === 'ceu' && G.PAISES.at(-1).len >= 10000, 'pista longa final'); assert(G.CURVAS.length >= 10 && G.CURVAS.every(([s0, L]) => G.PAISES[G.segDe(s0)].bioma !== 'mar' && G.segDe(s0 + L) === G.segDe(s0)), 'curvas só em terra, dentro de um país');
  assert(Math.abs(G.curvaX(0)) < 1e-9 && Math.abs(G.curvaX(G.COMPRIMENTO)) < 1e-9, 'pista volta ao centro'); const pw = G.gerarParedoes(3); assert(pw.length >= 4 && pw.length <= 9 && pw.every(w => w > G.PAISES.at(-1).ini), 'poucos paredões, só na Rota Aérea');
}
{ // contagem, largada, acelerar, soltar e frear
  const s = sala(2, null); const [p, q] = lista(s); s.obst = []; s.caixas = [];
  assert.strictEqual(s.fase, 'prep'); passar(s, 3); assert.strictEqual(p.s, 0, 'parado na contagem');
  passar(s, 2); assert.strictEqual(s.fase, 'corrida'); passar(s, 2); assert.strictEqual(p.s, 0, 'sem acelerar não sai do lugar');
  p.input = { pega: true }; passar(s, 5); assert(p.s > 450 && p.s < 800, 'acelerando a pé: ' + p.s); const vTop = p.v; assert(vTop > 120);
  p.input = {}; passar(s, 2); assert(p.v < vTop * .7 && p.v > 0, 'soltar o acelerador perde ritmo aos poucos: ' + p.v);
  p.input = { pega: true }; passar(s, 3); const v2 = p.v; p.input = { freio: true }; passar(s, 1.2); assert(p.v < 1, 'freio para rápido (' + v2 + ' -> ' + p.v + ')');
  p.input = { pega: true, freio: true }; passar(s, 1); assert(p.v < 1, 'freio vence o acelerador');
  q.t = 0; q.input = { mx: 1 }; passar(s, 1); assert(q.t > 100, 'vira para o lado'); passar(s, 3); assert(q.t <= G.METADE, 'não sai da pista');
}
{ // curvas: rápido demais joga para fora e raspa; com freio dá para fazer
  const [s0, L] = G.CURVAS[0], vc = (s, v, freia) => { const s1 = sala(1, null); const [p] = lista(s1); passar(s1, 4.1); s1.obst = []; s1.caixas = []; p.veic = 5; p.s = s0 - 60; p.t = 0; p.v = v; p.input = {}; let raspou = 0, tmax = 0, vmin = v;
    for (let k = 0; k < 90; k++) { const ant = p.cdTrop; if (freia && p.s < s0 + 10 && p.v > 190) p.input = { freio: true, mx: 0, pega: false }; else { p.input = { pega: p.v < 190, mx: Math.max(-1, Math.min(1, G.K_CURVA * G.curvatura(p.s) * p.v * p.v / (150 * 1.3))) }; } G.tick(s1, 1 / 30, () => {}, enviar); if (p.cdTrop > .3) raspou++; tmax = Math.max(tmax, Math.abs(p.t)); vmin = Math.min(vmin, p.v); if (p.s > s0 + L + 40) break; } return { raspou, tmax, v: p.v, vmin }; };
  const rapido = (() => { const s1 = sala(1, null); const [p] = lista(s1); passar(s1, 4.1); s1.obst = []; s1.caixas = []; p.veic = 5; p.s = s0 - 60; p.t = 0; p.v = 520; let raspou = 0, t = 0; for (let k = 0; k < 80; k++) { p.input = { pega: true, mx: 0 }; G.tick(s1, 1 / 30, () => {}, enviar); if (p.cdTrop > .3) raspou++; t = Math.max(t, Math.abs(p.t)); if (p.s > s0 + L) break; } return { raspou, v: p.v, t }; })();
  assert(rapido.raspou > 0 && rapido.t >= G.METADE - 1, 'a 520 sem freio e sem volante joga para fora: ' + JSON.stringify(rapido));
  const lento = vc(s0 - 60, 230, true); assert(lento.raspou === 0 && lento.tmax < G.METADE - 5, 'devagar e corrigindo o volante, passa limpo: ' + JSON.stringify(lento));
  const a = sala(1, null); const [p] = lista(a); passar(a, 4.1); a.caixas = []; p.s = 1; assert.strictEqual(G.curvatura(1), 0, 'reta no começo');
}
{ // Rota Aérea: todo mundo vira jato, segura o pulo para subir, paredão fecha a pista inteira
  const ceu = G.PAISES.at(-1), s = sala(2, null); const [p, q] = lista(s); passar(s, 4.1); s.obst = []; s.caixas = [];
  p.s = ceu.ini - 5; p.veic = 0; p.v = 300; p.input = { pega: true }; passar(s, .3); assert.strictEqual(p.veic, G.VEICULOS.length - 1, 'embarca no jato ao entrar na Rota Aérea');
  const w = s.paredoes[0]; assert(w > ceu.ini);
  p.s = w - 300; p.t = 0; p.v = 400; p.alt = 0; p.input = { pega: true }; let bateu = false; for (let k = 0; k < 40; k++) { G.tick(s, 1 / 30, () => {}, enviar); if (p.atordoado > 0) bateu = true; }
  assert(bateu && p.s < w, 'sem subir, bate no paredão e volta: ' + p.s + ' ' + w);
  q.veic = 6; q.s = w - 300; q.t = 0; q.v = 400; q.alt = 0; q.atordoado = 0; q.input = { pega: true, pulo: true }; let max = 0; for (let k = 0; k < 40; k++) { G.tick(s, 1 / 30, () => {}, enviar); max = Math.max(max, q.alt); }
  assert(q.s > w + 20 && max >= G.ALT_PAREDE && q.atordoado <= 0, 'subindo, passa por cima: s ' + q.s + ' alt ' + max);
  q.input = { pega: true }; passar(s, 1.5); assert.strictEqual(q.alt, 0, 'solta o pulo e desce');
}
{ // socos: acerta quem está perto, atordoa, pontua, não acerta longe e tem espera
  const s = sala(3, null); const [a, b, c] = lista(s); passar(s, 4.1); s.obst = []; s.caixas = [];
  a.s = 500; a.t = 0; b.s = 510; b.t = 10; c.s = 600; c.t = 0;
  assert.strictEqual(G.soco(s, a), 1, 'um acerto'); assert(b.atordoado > .5); assert.strictEqual(a.pontos, 2); assert(c.atordoado <= 0, 'o longe não leva');
  assert(a.cdSoco > 0, 'espera entre socos');
  a.cdSoco = 0; a.input = { tiro: true }; b.atordoado = 0; b.t = 10; G.mover(s, a, 1 / 30); assert(a.bate > 0, 'tiro vira soco');
}
{ // fronteiras e chegada: pontos, ordem e fim da corrida
  const s = sala(3, null); const [a, b, c] = lista(s); passar(s, 4.1); s.obst = []; s.caixas = [];
  for (const q of [a, b, c]) { q.v = 200; q.input = { pega: true }; } const L0 = G.PAISES[0].len; a.s = L0 - 5; b.s = L0 - 20; c.s = 10; passar(s, .5);
  assert.strictEqual(a.pais, 1); assert.strictEqual(b.pais, 1); assert(a.pontos >= 2 && b.pontos >= 1, 'pontos da fronteira'); assert.strictEqual(s.fronteira[0][0], a.id, 'a primeira a cruzar');
  a.s = G.COMPRIMENTO - 3; b.s = G.COMPRIMENTO - 50; c.s = G.COMPRIMENTO - 99; const pa = a.pontos;
  passar(s, 3); assert(a.fim && b.fim && c.fim, 'todos chegaram'); assert.deepStrictEqual(s.chegada, [a.id, b.id, c.id]); assert(a.pontos - pa >= 10, 'bônus de chegada');
  assert.strictEqual(s.estado, 'fim');
}
{ // pontos viram upgrade, em ordem, e veículo mais rápido atropela o lento
  const s = sala(2, null); const [a, b] = lista(s); passar(s, 4.1); s.obst = []; s.caixas = [];
  assert.strictEqual(a.veic, 0); a.pontos = 10; passar(s, .1); assert.strictEqual(a.veic, 1, 'patins aos 10 pts');
  a.pontos = 500; passar(s, .1); assert.strictEqual(a.veic, G.VEICULOS.length - 1, 'sobe até o jato'); assert(G.VEICULOS.every((v, i) => !i || v.mult > G.VEICULOS[i - 1].mult), 'sempre do mais lento ao mais rápido');
  a.s = 1000; a.t = 0; a.v = 400; b.s = 1008; b.t = 0; b.v = 100; b.veic = 0; b.atordoado = 0; a.cdBate = 0; const pa = a.pontos; passar(s, .1);
  assert(b.atordoado > 0 && a.pontos > pa, 'trombada atordoa e pontua');
  const v = G.VEICULOS; a.input = { pega: true }; a.veic = v.length - 1; a.v = 0; a.s = G.PAISES.at(-1).ini + 10; a.t = 0; b.s = 0; passar(s, 4); assert(a.v > 300, 'jato anda bem mais que a pé: ' + a.v);
}
{ // voadeira: pula para a frente, derruba o da frente e cai na frente dele já correndo
  const s = sala(2, null); const [a, b] = lista(s); passar(s, 4.1); s.obst = []; s.caixas = [];
  a.s = 1000; a.t = 0; a.v = 150; b.s = 1040; b.t = 0; b.v = 100; b.atordoado = 0; a.input = { voa: true }; const pa = a.pontos; passar(s, .5);
  assert(b.atordoado > 0 && a.s > b.s && a.pontos > pa && a.v > b.v, 'voadeira acerta: ' + a.s + ' ' + b.s); a.input = {}; a.cdVoa = 2; a.s = 2000; passar(s, .2); assert(!(a.voando > 0), 'recarga impede nova voadeira');
}
{ // poderes: caixa dá item, quem está atrás sorteia melhor, escudo protege, míssil/raio/portal/turbo funcionam
  const cx = G.gerarCaixas(7); assert(cx.length > 60 && cx.every((c, i) => !i || c[0] > cx[i - 1][0]) && cx.every(c => Math.abs(c[1]) < 150), 'caixas em ordem e dentro da pista');
  const conta = pos => { const r = { }; for (let i = 0; i < 4000; i++) { const k = G.sortearItem(pos, 8); r[k] = (r[k] || 0) + 1; } return r; };
  const lider = conta(1), ultimo = conta(8);
  assert(!lider.raio && !lider.portal, 'líder não ganha raio nem portal'); assert(ultimo.raio > 100 && ultimo.portal > 400 && ultimo.foguete > 600, 'último ganha poderes fortes'); assert((lider.escudo || 0) > (ultimo.escudo || 0), 'escudo é coisa de líder');
  const s = sala(3, null); const [a, b, c] = lista(s); passar(s, 4.1); s.obst = []; s.caixas = [[200, 0]]; a.s = 190; a.t = 0; b.s = 700; b.t = 0; c.s = 900; c.t = 0;
  passar(s, .3); assert(a.pegas.size === 1, 'pegou a caixa'); passar(s, .5); assert(a.pegas.size === 1, 'caixa só vale uma vez');
  G.usarItem(s, a, 'turbo'); assert(a.turbo > 0); const v0 = a.v; passar(s, 1); assert(a.v > v0, 'turbo acelera');
  G.usarItem(s, a, 'portal'); assert(a.s > 600, 'portal joga para frente');
  a.s = 100; b.s = 300; G.usarItem(s, a, 'foguete'); assert(b.atordoado > 0 && a.pontos >= 2, 'míssil acerta o da frente');
  b.atordoado = 0; b.escudo = 5; a.s = 100; G.usarItem(s, a, 'foguete'); assert(b.atordoado <= 0, 'escudo bloqueia míssil'); G.usarItem(s, a, 'raio'); assert(c.atordoado > 0 && b.atordoado <= 0, 'raio pega quem não tem escudo');
  b.s = 105; b.t = 0; a.t = 0; a.s = 100; a.cdSoco = 0; assert.strictEqual(G.soco(s, a), 0, 'escudo bloqueia soco');
}
{ // equipe: dois times, termina quando a média de um chega na metade da volta, bônus ao vencedor
  const s = { jogadores: new Map() }; for (let id = 1; id <= 6; id++) s.jogadores.set(id, { id, nome: 'J' + id, cor: '#fff', input: {}, nivel: 'medio' });
  G.comecar(s, { nivel: 'medio', modo: 'equipe' }); const ps = lista(s);
  assert(s.semRanking, 'equipe fora do top'); assert.deepStrictEqual(ps.map(p => p.time), [0, 1, 0, 1, 0, 1]);
  let fim = null; const av = m => { if (m.t === 'fim') fim = m; };
  for (let t = 0; t < 600 && s.estado === 'jogando'; t += 1 / 30) G.tick(s, 1 / 30, av, enviar);
  assert(fim && fim.equipe, 'terminou com equipe vencedora'); const v = fim.equipe.vencedor;
  assert(fim.equipe.medias[v] >= .5, 'vencedora cumpriu a meta'); assert(lista(s).every(p => !p.fim), 'ninguém precisou completar a volta');
  assert(fim.jogadores.filter(j => j.time === v).every(j => j.pontos >= 10), 'bônus para a equipe vencedora');
  const so = sala(4, 'medio'); assert(!so.semRanking && so.modo === 'aberto' && lista(so).every(p => p.time === -1), 'aberto: sem times, vale para o top');
}
{ // só bots: terminam em tempo razoável nos três níveis e dão socos
  for (const n of ['facil', 'medio', 'dificil']) {
    const s = sala(6, n); let socos = 0, tropecos = 0; const ev = []; 
    for (let t = 0; t < 420 && s.estado === 'jogando'; t += 1 / 30) G.tick(s, 1 / 30, () => {}, enviar), s.ev.forEach(e => e[0] === 'soco' && socos++, e => e[0] === 'tropeco' && tropecos++), (s.ev = []);
    const fim = lista(s).filter(p => p.fim).length; assert.strictEqual(s.estado, 'fim', n + ' terminou'); assert(fim >= 4, `${n}: ${fim} chegaram`);
    console.log('mundo', n.padEnd(7), `${fim}/6 chegaram, ${socos} socos, tempo ${s.t.toFixed(0)} s, veículos`, lista(s).map(p => p.veic).join(''));
  }
}
console.log('mundo OK');
