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
