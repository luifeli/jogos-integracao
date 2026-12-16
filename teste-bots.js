// Bots jogam sozinhos: têm de acertar no paintball e terminar a corrida em qualquer mapa e nível.
const assert = require('assert');
const F = require('./public/fisica.js');
const BOTS = require('./bots.js');
const { tickTinta, comecar } = require('./server.js');

for (const nivel of Object.keys(BOTS.NIVEIS)) {
  const sala = { jogo: 'tinta', jogadores: new Map(), dono: 0 };
  comecar(sala, { bots: 6, nivel, minutos: 3, poderes: true, armadilhas: true });
  for (let t = 0; t < 120; t += 1 / 30) tickTinta(sala, 1 / 30);
  const abates = [...sala.jogadores.values()].reduce((s, p) => s + p.pontos, 0);
  console.log('tinta', nivel.padEnd(8), 'abates em 2 min:', abates);
  assert(abates >= 5, nivel + ': bots não se acertam');
}

{ // times: tiro passa pelo colega e bots ainda acertam os adversários
  const sala = { jogo: 'tinta', jogadores: new Map(), dono: 0 };
  comecar(sala, { bots: 6, nivel: 'medio', minutos: 3, poderes: false, armadilhas: false, times: true });
  const jog = [...sala.jogadores.values()];
  assert(jog.every(p => p.time === 0 || p.time === 1) && jog.filter(p => p.time === 0).length === 3, 'times não foram divididos');
  const [a, b] = jog.filter(p => p.time === 0), vida = b.vida;
  Object.assign(a, { x: 300, y: 300 }); Object.assign(b, { x: 340, y: 300 });
  sala.espera = 0; sala.tiros.push({ x: 310, y: 300, vx: 600, vy: 0, cor: a.cor, r: 6, dono: a.id, idade: 0 });
  tickTinta(sala, 1 / 30);
  assert.strictEqual(b.vida, vida, 'tiro machucou o colega de time');
  for (let t = 0; t < 120; t += 1 / 30) tickTinta(sala, 1 / 30);
  const abates = jog.reduce((s, p) => s + p.pontos, 0);
  console.log('tinta times abates em 2 min:', abates);
  assert(abates >= 3, 'bots de times não se acertam');
}

const tempos = {};
for (const nivel of Object.keys(BOTS.NIVEIS)) {
  let soma = 0, n = 0;
  for (const veiculo of Object.keys(F.VEICULOS)) for (const id of Object.keys(F.MAPAS)) {
    const p = { nivel, veiculo, up: {}, giros: 0, salto: 0, pontos: 0 };
    BOTS.largar({ mapas: [id], fase: 0, semente: 12345 }, p);
    let t = 0;
    while (!BOTS.dirigir(p, 1 / 30) && (t += 1 / 30) < 170);
    assert(t < 170, `${nivel} ${veiculo} ${id}: bot não terminou`);
    soma += t; n++;
  }
  tempos[nivel] = soma / n;
  console.log('corrida', nivel.padEnd(8), 'tempo médio:', tempos[nivel].toFixed(0) + 's');
}
assert(tempos.dificil < tempos.medio && tempos.medio < tempos.facil, 'níveis fora de ordem');
console.log('bots OK');
process.exit(0);
