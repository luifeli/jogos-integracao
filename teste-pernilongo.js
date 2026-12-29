// Caça ao Pernilongo: papéis justos, salas com portas e visão por sala, gesto único de bater/soltar, picada só em visitantes, prisão, vitórias e bots.
const assert = require('assert');
const G = require('./pernilongo.js');

function sala(n, nivel, cfg = {}) {
  const s = { jogadores: new Map() };
  for (let id = 1; id <= n; id++) s.jogadores.set(id, { id, nome: 'J' + id, cor: '#fff', input: { ang: 0 }, ...(nivel ? { nivel } : {}) });
  G.comecar(s, { rodadas: 5, segundos: 120, ...cfg });
  return s;
}
const enviados = [];
const env = (p, m) => enviados.push([p.id, m]);
const passar = (s, seg, f = () => {}) => { for (let t = 0; t < seg; t += 1 / 30) { if (s.estado !== 'jogando') break; G.tick(s, 1 / 30, m => { if (m.t === 'resumo') s.res = m; f(m); }, env); } };
const por = (s, papel) => [...s.jogadores.values()].filter(p => p.papel === papel);
const pular = s => { passar(s, 5.5); assert.strictEqual(s.fase, 'jogo'); };
const pos = (p, x, y) => { p.e.x = x; p.e.y = y; };
const parados = s => s.gente.forEach(e => { if (!e.p) e.esp = 9999; });
const pm = (x, y, dono, extra = {}) => ({ x, y, a: 0, dono, cd: 9, pica: 0, picadas: 0, alvo: null, giro: 0, ult: null, ...extra });

{ // papéis: 1 soltador até 3 pessoas, 2 com 4-5, 3 com 6+; todos viram soltador de forma parecida
  for (const [n, k] of [[2, 1], [3, 1], [4, 2], [5, 2], [6, 3], [8, 3]]) {
    const s = sala(n, 'medio', { rodadas: 8 });
    assert.strictEqual(por(s, 'vilao').length, k, 'soltadores com ' + n);
    for (let r = 1; r < 8; r++) { G.novaRodada(s); assert.strictEqual(por(s, 'vilao').length, k); }
    const c = [...s.jogadores.values()].map(p => p.vil);
    assert(Math.max(...c) - Math.min(...c) <= 1, `soltadores desiguais com ${n}: ${c}`);
  }
}
{ // casa: 6 salas, parede só passa pela porta, rota contorna pelas portas
  assert.strictEqual(G.quarto(10, 50), 0); assert.strictEqual(G.quarto(450, 100), 1); assert.strictEqual(G.quarto(890, 590), 5); assert.strictEqual(G.quarto(100, 400), 3);
  assert(G.bloqueia(290, 60, 310, 60), 'parede fechada'); assert(!G.bloqueia(290, 130, 310, 130), 'porta aberta');
  assert(G.bloqueia(100, 300, 100, 340), 'parede horizontal fechada'); assert(!G.bloqueia(150, 300, 150, 340), 'porta horizontal');
  for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) { // de qualquer sala dá para chegar em qualquer outra seguindo a rota
    const ax = (a % 3) * 300 + 150, ay = (a < 3 ? 40 : 320) + 140, bx = (b % 3) * 300 + 150, by = (b < 3 ? 40 : 320) + 140, e = { x: ax, y: ay };
    for (let i = 0; i < 4000 && G.quarto(e.x, e.y) !== b; i++) { const w = G.rota(e.x, e.y, bx, by), d = Math.hypot(w.x - e.x, w.y - e.y) || 1, k = Math.min(d, 4) / d, nx = e.x + (w.x - e.x) * k, ny = e.y + (w.y - e.y) * k; assert(!G.bloqueia(e.x, e.y, nx, ny), 'rota atravessou parede'); e.x = nx; e.y = ny; }
    assert.strictEqual(G.quarto(e.x, e.y), b, `rota ${a}->${b}`);
  }
  const s = sala(4); pular(s); const [h] = por(s, 'heroi'); pos(h, 280, 60); h.input = { mx: 1, my: 0 }; passar(s, 3); assert(h.e.x < 300, 'jogador não atravessa a parede');
  pos(h, 280, 130); passar(s, 2); assert(h.e.x > 310, 'mas passa pela porta');
}
{ // cada jogador só recebe quem está na sala dele; nada de papel nem de "doente" nos dados
  enviados.length = 0; const s = { jogadores: new Map() };
  [9, 10, 11, 12].forEach(id => s.jogadores.set(id, { id, nome: 'H' + id, cor: '#f00', input: {} }));
  G.comecar(s, {}); passar(s, 6); parados(s); const rodadas = enviados.filter(([, x]) => x.t === 'rodada');
  const her = [...s.jogadores.values()].find(p => p.papel === 'heroi'), outro = [...s.jogadores.values()].find(p => p.papel === 'heroi' && p !== her);
  pos(her, 100, 100); pos(outro, 800, 500); s.gente.forEach(e => { if (!e.p) e.doente = true; });
  enviados.length = 0; passar(s, .2);
  const m = enviados.filter(([id, x]) => x.t === 'estado' && id === her.id).pop()[1];
  assert(m.g.every(([, x, y]) => G.quarto(x, y) === 0), 'só vê a sala 0'); assert(!m.g.some(([id]) => id === outro.e.id), 'quem está em outra sala some');
  assert(m.g.some(([id]) => id === her.e.id), 'vê a si mesmo');
  assert(m.g.every(g => g.length === 4 && (g[3] & ~(4 | 8)) === 0), 'flags só de batendo/preso: ninguém mostra doença ou alerta');
  assert(!/vilao|heroi|dono|papel/.test(JSON.stringify(m)), 'estado do herói não cita papéis');
  assert(m.doentes > 0 && m.total > 0, 'o contador geral existe');
  const r = rodadas.find(([id]) => id === her.id)[1]; assert.deepStrictEqual(r.amigos, []);
}
{ // gesto único: herói e soltador geram o mesmo evento "tapa"; só o soltador cria pernilongo, só o herói mata
  const s = sala(4); pular(s); parados(s);
  const [v] = por(s, 'vilao'), [h] = por(s, 'heroi');
  pos(v, 450, 150); pos(h, 100, 100); s.ev = []; s.env = -99; // sem envio: os eventos ficam em s.ev
  G.bater(s, v, 450, 150); assert.strictEqual(s.pern.length, 1, 'soltou'); assert.strictEqual(v.estoque, 9); assert(v.e.bate > 0, 'balançou');
  const evV = s.ev.filter(e => e[0] === 'tapa'); assert.strictEqual(evV.length, 1);
  s.pern = [pm(130, 100, v)]; s.ev = []; G.bater(s, h, 130, 100);
  assert.strictEqual(s.pern.length, 0, 'matou'); assert(h.e.bate > 0);
  const evH = s.ev.filter(e => e[0] === 'tapa'); assert.strictEqual(evH.length, 1);
  { // clique/tapa automático: acerta o pernilongo mais perto ao alcance e o boneco vira para ele
    pos(h, 130, 100); h.cdTapa = 0; s.pern = [pm(130 + 40, 100, v), pm(130, 100 + 70, v), pm(500, 100, v)];
    G.mensagem(s, h, { t: 'tapa', auto: 1 }); assert.strictEqual(s.pern.length, 2, 'auto matou 1'); assert(!s.pern.some(m => m.x === 170), 'o mais perto');
    assert(Math.abs(h.e.face - Math.PI / 2) < .01, 'virou para o alvo (leste)'); s.pern = []; s.ev = []; h.cdTapa = 0; v.cdTapa = 0; h.pontos--; h.mortos--; }
  assert.strictEqual(evV[0].length, evH[0].length, 'mesmo formato de evento'); assert.strictEqual(h.pontos, 1);
  assert.strictEqual(G.bater(s, v, 450, 150), 0); assert.strictEqual(s.pern.length, 0, 'recarga do gesto');
  v.cdTapa = 0; G.bater(s, v, 450, 150); assert.strictEqual(s.pern.length, 0, 'intervalo entre frascos');
  v.cdTapa = 0; v.cdSolta = 0; v.estoque = 0; s.ev = []; G.bater(s, v, 450, 150); assert.strictEqual(s.pern.length, 0); assert.strictEqual(s.ev.filter(e => e[0] === 'tapa').length, 1, 'sem frascos o gesto é igual');
  // a tecla de ação (Espaço) faz o mesmo
  v.estoque = 3; v.cdTapa = 0; v.cdSolta = 0; v.input = { tiro: true }; s.env = -99; passar(s, .05); assert.strictEqual(s.pern.length, 1, 'Espaço solta');
}
{ // não há alerta na cabeça de quem solta: nenhum flag de "soltando" vai ao cliente
  const s = sala(4); pular(s); parados(s);
  const [v] = por(s, 'vilao'), [h] = por(s, 'heroi');
  pos(v, 450, 150); pos(h, 480, 150); G.bater(s, v, 450, 150);
  assert.strictEqual(G.ve(h.e, v.e, false) & 1, 0); assert(G.ve(h.e, v.e, false) & 4, 'só o balanço aparece');
}
{ // pernilongo ronda todos; só visitante adoece; herói e soltador nunca
  const s = sala(4); pular(s); parados(s);
  const [v] = por(s, 'vilao'), [h] = por(s, 'heroi');
  const vis = s.gente.filter(e => !e.p); vis.forEach((e, i) => { e.x = 100 + i * 8; e.y = 100 + (i % 3) * 20; });
  pos(v, 120, 150); pos(h, 130, 150);
  for (let k = 0; k < 6; k++) s.pern.push(pm(110 + k * 3, 130, v, { cd: 0 }));
  passar(s, 40);
  assert(s.gente.filter(e => e.doente).length >= 1 && s.gente.filter(e => e.doente).every(e => !e.p), 'só visitantes ficam doentes');
  assert(!v.e.doente && !h.e.doente);
  assert(v.pontos >= 1, 'soltador ganha ponto por picada');
  assert(s.pern.length === 0 || s.pern.every(m => m.picadas < 4), 'no máximo 4 picadas por pernilongo');
}
{ // pernilongo não atravessa parede e herói não bate através dela
  const s = sala(4); pular(s); parados(s); const [h] = por(s, 'heroi'), [v] = por(s, 'vilao');
  s.gente.forEach(e => { e.x = 700; e.y = 500; }); pos(h, 250, 60); pos(v, 800, 550);
  s.pern.push(pm(290, 60, v, { cd: 9 })); h.cdTapa = 0; assert.strictEqual(G.bater(s, h, 285, 60), 1, 'mesma sala: mata'); 
  s.pern.push(pm(320, 60, v, { cd: 9 })); h.cdTapa = 0; pos(h, 280, 60); assert.strictEqual(G.bater(s, h, 320, 60), 0, 'parede no meio: não alcança'); assert.strictEqual(s.pern.length, 1);
  s.pern = [pm(290, 60, v, { cd: 9, a: 0 })]; passar(s, 5); assert(s.pern[0].x < 300.5, 'pernilongo não atravessa a parede');
}
{ // prender soltador: +3 e fica preso; prender inocente: -2, pânico, atordoado; não prende através da parede
  const s = sala(4); pular(s); parados(s);
  const [h, h2] = por(s, 'heroi'), [v] = por(s, 'vilao');
  pos(h, 400, 150); pos(v, 700, 100); assert(!G.prender(s, h, v.e), 'longe');
  pos(v, 420, 150); assert(G.prender(s, h, v.e)); assert.strictEqual(h.pontos, 3); assert(v.e.preso);
  v.input = { d: true }; const x0 = v.e.x; passar(s, 1); assert.strictEqual(v.e.x, x0, 'preso não anda');
  const npc = s.gente.find(e => !e.p); h.cdPr = 0; h.cong = 0; pos(h, 200, 100); npc.x = 210; npc.y = 100;
  assert(G.prender(s, h, npc)); assert.strictEqual(h.pontos, 1); assert(s.panico > 0); assert(h.cong >= 5); assert(npc.fora);
  h.cdPr = 0; h.cong = 0; s.panico = 0; pos(h, 290, 60); pos(h2, 310, 60); assert(!G.prender(s, h, h2.e), 'parede no meio');
  pos(h2, 280, 60); assert(G.prender(s, h, h2.e)); assert(h2.cong > 0, 'herói preso por engano fica atordoado');
}
{ // vitórias
  let s = sala(4); pular(s);
  s.gente.forEach(e => { if (!e.p) e.doente = true; }); passar(s, .1);
  assert.strictEqual(s.res.venc, 'viloes'); por(s, 'vilao').forEach(p => assert(p.pontos >= 4));
  s = sala(4); pular(s); por(s, 'vilao').forEach(p => { p.e.preso = true; }); s.pern = []; passar(s, .1); assert.strictEqual(s.res.venc, 'herois');
  s = sala(4); pular(s); por(s, 'vilao').forEach(p => { p.e.preso = true; }); s.pern.push(pm(5, 50, por(s, 'vilao')[0])); passar(s, .1); assert.strictEqual(s.fase, 'jogo', 'ainda tem pernilongo');
  s = sala(4); pular(s); s.t = 9999; passar(s, .1); assert.strictEqual(s.res.venc, 'herois', 'poucos doentes no tempo');
  s = sala(4); pular(s); s.gente.filter(e => !e.p).forEach((e, i) => { e.doente = i % 3 !== 0; }); s.t = 9999; passar(s, .1); assert.strictEqual(s.res.venc, 'viloes', 'muitos doentes no tempo');
}
{ // partidas só com bots terminam em todos os níveis
  for (const nivel of ['facil', 'medio', 'dificil']) {
    const s = sala(6, nivel, { rodadas: 8, segundos: 120 }); let final = null; const venc = { herois: 0, viloes: 0 };
    for (let t = 0; t < 8000 && s.estado === 'jogando'; t += 1 / 30) G.tick(s, 1 / 30, m => { if (m.t === 'fim') final = m; if (m.t === 'resumo') venc[m.venc]++; }, env);
    assert.strictEqual(s.estado, 'fim', nivel + ' terminou'); assert(final && final.jogadores.length === 6);
    console.log('pernilongo', nivel, JSON.stringify(venc), final.jogadores.map(j => j.pontos).join(' '));
  }
}
console.log('pernilongo OK');
