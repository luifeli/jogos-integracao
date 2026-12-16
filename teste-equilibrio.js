// Equilíbrio dos carros: bot difícil corre cada veículo em todos os mapas e sementes.
// Falha se algum veículo for muito melhor/pior que a média, ou se um veículo ganhar quase tudo.
const assert = require('assert');
const F = require('./public/fisica.js');
const BOTS = require('./bots.js');

const SEMENTES = [1, 7, 42, 123, 999, 2024];
const nivel = process.argv[2] || 'dificil';
const veiculos = Object.keys(F.VEICULOS), mapas = Object.keys(F.MAPAS);
const soma = Object.fromEntries(veiculos.map(v => [v, 0])), vitorias = { ...soma }, porMapa = {};
let corridas = 0;
const rand0 = Math.random; let sem = 1; Math.random = () => ((sem = (sem * 16807) % 2147483647) / 2147483647); // bots repetíveis
for (const id of mapas) for (const s of SEMENTES) {
  const t = {};
  for (const veiculo of veiculos) {
    const p = { nivel, veiculo, up: {}, giros: 0, salto: 0, pontos: 0 };
    BOTS.largar({ mapas: [id], fase: 0, semente: s }, p);
    let tempo = 0;
    while (!BOTS.dirigir(p, 1 / 30) && (tempo += 1 / 30) < 170);
    t[veiculo] = tempo; soma[veiculo] += tempo;
  }
  const [melhor] = Object.entries(t).sort((a, b) => a[1] - b[1])[0]; vitorias[melhor]++; corridas++;
  (porMapa[id] ||= {})[melhor] = (porMapa[id][melhor] || 0) + 1;
}
Math.random = rand0;
const media = Object.values(soma).reduce((a, b) => a + b, 0) / veiculos.length / corridas;
console.log(`equilíbrio (${nivel}, ${corridas} corridas) tempo médio ${media.toFixed(1)}s`);
for (const v of veiculos) console.log(v.padEnd(9), (soma[v] / corridas).toFixed(1) + 's', ((soma[v] / corridas / media - 1) * 100).toFixed(1).padStart(6) + '%', 'vitórias', vitorias[v]);
console.log('vencedor por mapa:', JSON.stringify(porMapa));
if (process.argv[3] !== 'so-mostrar') {
  for (const v of veiculos) {
    assert(Math.abs(soma[v] / corridas / media - 1) < 0.15, `${v} fora de ±15% da média`);
    assert(vitorias[v] <= corridas * 0.5, `${v} ganha mais da metade das corridas`);
    assert(vitorias[v] >= 1, `${v} nunca vence`);
  }
  console.log('equilíbrio OK');
}
