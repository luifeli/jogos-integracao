// Ranking: guarda o melhor de cada nome, ordena, ignora bots e avisa a sala no fim da partida.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
process.env.DADOS_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'rank-'));
const Ranking = require('./ranking.js');
const { fechar } = require('./server.js');

assert.deepStrictEqual(Ranking.registrar('luta', 'Ana', 10), { pos: 1, melhorou: true });
assert.deepStrictEqual(Ranking.registrar('luta', 'Bia', 15), { pos: 1, melhorou: true });
assert.deepStrictEqual(Ranking.registrar('luta', 'ana', 7), { pos: 2, melhorou: false }, 'mesmo nome não duplica nem piora');
assert.deepStrictEqual(Ranking.registrar('luta', 'Ana', 20), { pos: 1, melhorou: true });
assert.deepStrictEqual(Ranking.top('luta').map(r => r.nome), ['Ana', 'Bia']);
assert.deepStrictEqual(Ranking.top('ar'), [], 'cada jogo tem o seu');
for (let i = 0; i < 12; i++) Ranking.registrar('ar', 'J' + i, i + 1);
assert.strictEqual(Ranking.top('ar').length, 10, 'guarda só o top 10');
assert(JSON.parse(fs.readFileSync(Ranking.ARQUIVO, 'utf8')).luta.length === 2, 'não salvou em arquivo');

{ // fim de partida: bots e quem não pontuou ficam de fora; os humanos recebem o top
  const recebidas = [];
  const ws = { readyState: 1, send: m => recebidas.push(JSON.parse(m)) };
  const sala = { jogo: 'baloes', jogadores: new Map([
    [1, { id: 1, nome: 'Caio', pontos: 30, ws }], [2, { id: 2, nome: 'Bot', pontos: 99, nivel: 'medio', ws }], [3, { id: 3, nome: 'Zero', pontos: 0, ws }],
  ]) };
  fechar(sala);
  assert(sala.registrado);
  assert.deepStrictEqual(Ranking.top('baloes').map(r => r.nome), ['Caio']);
  const m = recebidas.find(x => x.t === 'ranking');
  assert(m && m.meus.length === 1 && m.meus[0].pos === 1 && m.antes === null, 'mensagem de ranking errada');
}
fs.rmSync(process.env.DADOS_DIR, { recursive: true });
console.log('ranking OK');
