// Regras da Luta de Palitos: golpes, combos, especiais, bloqueio e partidas de bots.
const assert = require('assert');
const L = require('./luta.js');

function sala(n, nivel) {
  const s = { jogadores: new Map() };
  for (let id = 1; id <= n; id++) s.jogadores.set(id, { id, nome: 'J' + id, cor: '#fff', pontos: 0, ...(nivel ? { nivel } : {}) });
  L.comecar(s, { rodadas: 1, segundos: 60 });
  return s;
}
const passar = (s, seg) => { for (let t = 0; t < seg; t += 1 / 30) L.tick(s, 1 / 30, () => {}); };
const comecarLuta = s => { s.fase = 'luta'; s.espera = 0; };
const perto = (s, dist = 60) => { const [a, b] = [s.jogadores.get(1).l, s.jogadores.get(2).l]; a.x = 700; b.x = 700 + dist; a.face = 1; b.face = -1; };
const tec = (s, id, ...ks) => ks.forEach(k => { L.tecla(s, s.jogadores.get(id), k, 1); L.tecla(s, s.jogadores.get(id), k, 0); });

{ // soco acerta e tira vida; defesa quase anula
  const s = sala(2); comecarLuta(s); perto(s);
  tec(s, 1, 'soco'); passar(s, .5);
  const v = s.jogadores.get(2).l.vida;
  assert(v < 100 && v >= 94, 'soco: ' + v);
  const e = s.jogadores.get(2).l; passar(s, 1);
  L.tecla(s, s.jogadores.get(2), 'def', 1);
  tec(s, 1, 'soco'); passar(s, .5);
  assert(e.vida > v - 1.5, 'defesa não protegeu');
}
{ // combo: soco → chute emendado causa mais dano total que dois golpes isolados e conta o combo
  const s = sala(2); comecarLuta(s); perto(s);
  tec(s, 1, 'soco'); passar(s, .14); tec(s, 1, 'chute'); passar(s, .8);
  const p = s.jogadores.get(1);
  assert.strictEqual(p.maiorCombo, 2, 'combo ' + p.maiorCombo);
  assert(s.jogadores.get(2).l.vida < 100 - 5 - 8, 'bônus de combo faltou');
}
{ // mesmo golpe 3x seguidas não emenda
  const s = sala(2); comecarLuta(s); perto(s);
  for (let i = 0; i < 4; i++) { tec(s, 1, 'soco'); passar(s, .12); }
  assert(s.jogadores.get(1).maiorCombo <= 3);
}
{ // especiais pelas sequências (frente = para o adversário) e custo de chi
  const s = sala(2); comecarLuta(s); perto(s, 300);
  const p = s.jogadores.get(1), l = p.l;
  l.chi = 100;
  tec(s, 1, 'b', 'd', 'soco'); assert.strictEqual(l.atq?.nome, 'onda'); assert.strictEqual(l.chi, 80);
  passar(s, 1);
  tec(s, 1, 'd', 'b', 'd', 'soco'); assert.strictEqual(l.atq?.nome, 'dragao');
  passar(s, 1);
  l.x = 700; l.face = 1; tec(s, 1, 'b', 'e', 'chute'); assert.strictEqual(l.atq?.nome, 'giro');
  passar(s, 1);
  l.x = 700; l.face = 1; l.chi = 100; tec(s, 1, 'b', 'b', 'soco'); assert.strictEqual(l.atq?.nome, 'furia'); assert.strictEqual(l.chi, 0);
  passar(s, 2); l.x = 700; l.face = 1; l.chi = 100; tec(s, 1, 'b', 'c', 'chute'); assert.strictEqual(l.atq?.nome, 'mortal'); passar(s, 2); l.chi = 5;
  tec(s, 1, 'b', 'd', 'soco'); assert.notStrictEqual(l.atq?.nome, 'onda', 'sem chi não faz especial');
}
{ // toque duplo na seta faz arrancada; não existe pulo duplo (nada de voar)
  const s = sala(2); comecarLuta(s); perto(s, 500);
  const l = s.jogadores.get(1).l, x0 = l.x;
  tec(s, 1, 'd', 'd'); passar(s, .15);
  assert(l.x - x0 > 100, 'arrancada ' + (l.x - x0));
  passar(s, 1); tec(s, 1, 'c'); passar(s, .3);
  const vy = l.vy;
  L.tecla(s, s.jogadores.get(1), 'c', 1); L.tecla(s, s.jogadores.get(1), 'c', 0); passar(s, .05);
  assert(l.vy > vy, 'pulo no ar deve ser ignorado ' + l.vy + ' vs ' + vy);
}
{ // pulo + seta = mortal; no mortal, J e K viram golpes giratórios; para trás gira ao contrário
  const s = sala(2); comecarLuta(s); perto(s, 70);
  const p = s.jogadores.get(1), l = p.l;
  tec(s, 1, 'c'); passar(s, .12); tec(s, 1, 'd');
  assert(l.flip && l.flip.dir === 1, 'sem mortal para frente');
  tec(s, 1, 'chute'); assert.strictEqual(l.atq?.nome, 'flipChute');
  passar(s, 1.5);
  assert(s.jogadores.get(2).l.vida < 95, 'chute giratório não acertou');
  l.x = 600; l.face = 1; passar(s, .3); l.x = 600; l.face = 1;
  tec(s, 1, 'c'); passar(s, .12); tec(s, 1, 'e');
  assert(l.flip && l.flip.dir === -1, 'sem mortal para trás');
  tec(s, 1, 'soco'); assert.strictEqual(l.atq?.nome, 'flipSoco');
}
{ // onda de chi acerta de longe
  const s = sala(2); comecarLuta(s); perto(s, 400);
  s.jogadores.get(1).l.chi = 50;
  tec(s, 1, 'b', 'd', 'soco'); passar(s, 1.2);
  assert(s.jogadores.get(2).l.vida < 95, 'onda não acertou');
}
{ // rodada acaba com K.O. e fim de partida soma pontos
  const s = sala(2); comecarLuta(s); perto(s);
  s.jogadores.get(2).l.vida = 3;
  tec(s, 1, 'soco'); passar(s, 1);
  assert.strictEqual(s.fase, 'fimRodada');
  assert.strictEqual(s.jogadores.get(1).pontos, 7); // 5 da rodada + 2 do K.O.
  passar(s, 10);
  assert.strictEqual(s.estado, 'fim');
}
{ // bots de cada nível terminam partidas e quem é melhor vence mais
  const vit = { facil: 0, dificil: 0 };
  for (let i = 0; i < 20; i++) {
    const s = { jogadores: new Map() };
    s.jogadores.set(1, { id: 1, nome: 'F', cor: '#fff', pontos: 0, nivel: 'facil' });
    s.jogadores.set(2, { id: 2, nome: 'D', cor: '#fff', pontos: 0, nivel: 'dificil' });
    L.comecar(s, { rodadas: 1, segundos: 60 });
    let t = 0;
    while (s.estado === 'jogando' && t < 120) { L.tick(s, 1 / 30, () => {}); t += 1 / 30; }
    assert.strictEqual(s.estado, 'fim', 'partida não terminou');
    vit[s.jogadores.get(1).pontos > s.jogadores.get(2).pontos ? 'facil' : 'dificil']++;
  }
  console.log('luta bots (fácil x difícil, 20 lutas):', vit);
  assert(vit.dificil > vit.facil, 'difícil deveria vencer mais');
}
{ // sete bots numa arena só
  const s = sala(7, 'medio'); let t = 0;
  while (s.estado === 'jogando' && t < 120) { L.tick(s, 1 / 30, () => {}); t += 1 / 30; }
  assert.strictEqual(s.estado, 'fim');
}
{ // torneio: 3 e 4 pessoas (folga na chave), espectadores torcem e apostam, sai um campeão
  for (const n of [3, 4, 5]) {
    const s = { jogadores: new Map() };
    for (let id = 1; id <= n; id++) s.jogadores.set(id, { id, nome: 'J' + id, cor: '#fff', pontos: 0, nivel: 'dificil' });
    L.comecar(s, { rodadas: 1, segundos: 60, torneio: true });
    assert(s.torneio && s.fase === 'chave', 'não entrou em modo torneio');
    const [a, b] = [s.atual.a, s.atual.b], fora = [...s.jogadores.keys()].find(id => id !== a && id !== b && id !== 0);
    assert(fora && !s.jogadores.get(fora).l, 'espectador não deveria lutar');
    // espectador aposta em quem vai ganhar e torce; lutador não pode
    L.apostar(s, s.jogadores.get(fora), a); L.apostar(s, s.jogadores.get(a), b);
    assert.strictEqual(s.jogadores.get(fora).aposta?.em, a); assert(!s.jogadores.get(a).aposta, 'lutador apostou');
    L.torcer(s, s.jogadores.get(fora), 1); assert(s.ev.some(e => e[0] === 'torce'), 'torcida não apareceu'); L.torcer(s, s.jogadores.get(a), 1);
    assert.strictEqual(s.ev.filter(e => e[0] === 'torce').length, 1, 'lutador torceu');
    let t = 0, lutas = 0, ultimo = s.atual;
    while (s.estado !== 'fim' && t < 4000) { passar(s, 1); t++; if (s.atual !== ultimo) { lutas++; ultimo = s.atual; } }
    assert.strictEqual(s.estado, 'fim', n + ' pessoas: torneio não terminou');
    assert(s.campeao > 0 && s.jogadores.has(s.campeao), 'sem campeão');
    assert(s.jogadores.get(s.campeao).pontos >= 15, 'campeão sem pontos de luta e título');
    console.log(`luta torneio ${n} pessoas: ${lutas + 1} lutas, campeão J${s.campeao}`);
  }
  // quem sai no meio: o adversário passa direto
  const s = { jogadores: new Map() };
  for (let id = 1; id <= 3; id++) s.jogadores.set(id, { id, nome: 'J' + id, cor: '#fff', pontos: 0, nivel: 'dificil' });
  L.comecar(s, { rodadas: 1, segundos: 60, torneio: true });
  const sai = s.atual.a || s.atual.b; s.jogadores.delete(sai);
  let t = 0; while (s.estado !== 'fim' && t++ < 4000) passar(s, 1);
  assert.strictEqual(s.estado, 'fim'); assert(s.campeao !== sai, 'saiu mas foi campeão');
}
console.log('luta OK');
