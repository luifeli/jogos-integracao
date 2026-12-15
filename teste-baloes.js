// Regras do Arco e Balão e partidas inteiras de bots.
const assert = require('assert');
const B = require('./baloes.js');

function partida(n, nivel, opcoes = {}) {
  const sala = { jogadores: new Map() };
  for (let id = 1; id <= n; id++) sala.jogadores.set(id, { id, nome: 'J' + id, cor: '#fff', pontos: 0, nivel });
  B.comecar(sala, opcoes);
  sala.espera = 0;
  return sala;
}
const passar = (sala, seg, msgs = []) => { for (let t = 0; t < seg; t += 1 / 30) B.tick(sala, 1 / 30, m => { if (m.t !== 'estado') msgs.push(m); }); return msgs; };

{ // flecha para cima estoura o balão que está em cima do arco, e a recarga segura o segundo tiro
  const sala = partida(1), p = sala.jogadores.get(1);
  sala.proximoBalao = 99;
  const b = B.novoBalao(sala, 500);
  Object.assign(b, { x: 800, x0: 800, vy: 0, balanco: 0 });
  assert(B.atirar(sala, p, -Math.PI / 2, 0.8));
  assert(!B.atirar(sala, p, -Math.PI / 2, 0.8), 'atirou sem recarregar');
  passar(sala, 1);
  assert.strictEqual(p.pontos, 1);
  assert.strictEqual(sala.baloes.length, 0);
}
{ // dois balões na mesma flecha: bônus; bomba tira pontos e acaba com a flecha
  const sala = partida(1), p = sala.jogadores.get(1);
  sala.proximoBalao = 99;
  for (const y of [600, 450]) Object.assign(B.novoBalao(sala, y), { x: 800, x0: 800, vy: 0, balanco: 0 });
  B.atirar(sala, p, -Math.PI / 2, 1);
  passar(sala, 1);
  assert.strictEqual(p.pontos, 3);
  for (const [y, tipo] of [[600, 'bomba'], [450, 'normal']]) Object.assign(B.novoBalao(sala, y), { tipo, x: 800, x0: 800, vy: 0, balanco: 0 });
  p.recarga = 0;
  B.atirar(sala, p, -Math.PI / 2, 1);
  passar(sala, 1);
  assert.strictEqual(p.pontos, 0);
  assert.strictEqual(sala.baloes.length, 1);
}

const media = {};
for (const nivel of ['facil', 'medio', 'dificil']) {
  const sala = partida(1, nivel, { segundos: 90, especiais: true });
  const msgs = passar(sala, 91);
  assert.strictEqual(sala.estado, 'fim');
  assert.strictEqual(msgs[0].t, 'fim');
  media[nivel] = [...sala.jogadores.values()].reduce((s, p) => s + p.pontos, 0);
  console.log('balões', nivel.padEnd(8), 'pontos por bot em 90s:', media[nivel].toFixed(0));
}
assert(media.facil > 3 && media.dificil > media.medio && media.medio > media.facil, 'níveis fora de ordem');

{ // sala cheia com vento: a partida termina sem quebrar
  const sala = partida(16, 'medio', { segundos: 60, especiais: true, vento: true });
  passar(sala, 61);
  assert.strictEqual(sala.estado, 'fim');
}
console.log('balões OK');
