// Motor e partida da Arena de Robôs.
const assert = require('assert');
const M = require('./public/robos-motor.js');
const P = require('./robos.js');

// programa que vem da rede: só sobra o que existe e cabe
const sujo = M.validar({ rotina: [['frente', 999], ['hack', 1], null, ['inimigo', 'x'], ...Array(50).fill(['direita', 90])], vi: 'nada', __proto__: { x: 1 } });
assert.strictEqual(sujo.rotina.length, 14);
assert.deepStrictEqual(sujo.rotina.slice(0, 2), [['frente', 50], ['inimigo']]);
assert.deepStrictEqual(sujo.vi, []);
assert(M.validar(null).rotina.length === 0);

function batalha(programas, sorte) {
  let s = sorte;
  const mundo = M.criar(programas.map((programa, i) => ({ id: i + 1, nome: 'R' + i, cor: '#fff', programa })), () => (s = (s * 48271) % 2147483647) / 2147483647);
  while (!M.terminou(mundo)) {
    M.passo(mundo, 1 / 30);
    mundo.eventos.length = 0;
    for (const r of mundo.robos) assert(Number.isFinite(r.x) && r.x >= 0 && r.x <= M.ARENA.w && r.y >= 0 && r.y <= M.ARENA.h, 'robô fora da arena');
  }
  return mundo;
}

// quem tem estratégia ganha de quem fica parado, e toda batalha termina
const vitorias = {};
const nomes = ['cacador', 'torre', 'girador', 'medroso', 'basico'];
for (let semente = 1; semente <= 40; semente++) {
  const m = batalha(nomes.map(n => M.PRONTOS[n].programa), semente * 977);
  const [campeao] = M.resultado(m);
  vitorias[nomes[campeao.id - 1]] = (vitorias[nomes[campeao.id - 1]] || 0) + 1;
}
console.log('robôs: vitórias em 40 batalhas', JSON.stringify(vitorias));
assert(Math.max(...Object.values(vitorias)) <= 32, 'um modelo pronto ganha quase sempre');
let ganhou = 0;
for (let semente = 1; semente <= 10; semente++) ganhou += M.resultado(batalha([M.PRONTOS.cacador.programa, {}], semente * 31))[0].id === 1;
assert(ganhou >= 7, 'caçador perdeu de robô parado: ' + ganhou);

{ // partida inteira: montagem, 3 batalhas com ajuste, fim
  const jogador = id => ({ id, nome: 'J' + id, cor: '#fff', pontos: 0 });
  const sala = { jogadores: new Map([[1, jogador(1)], [2, { ...jogador(2), nivel: 'medio' }]]) };
  P.comecar(sala, { montagem: 60 });
  const msgs = [];
  P.mensagem(sala, sala.jogadores.get(1), { t: 'programa', p: M.PRONTOS.cacador.programa });
  let t = 0;
  for (; sala.estado === 'jogando' && t < 900; t += 1 / 30) {
    if (sala.fase === 'montar') P.mensagem(sala, sala.jogadores.get(1), { t: 'pronto', v: true });
    P.tick(sala, 1 / 30, m => { if (m.t !== 'estado') msgs.push(m); });
  }
  assert.strictEqual(sala.estado, 'fim');
  assert.strictEqual(sala.batalha, 3);
  assert(msgs.at(-1).t === 'fim' && msgs.at(-1).jogadores.some(j => j.pontos > 0));
}
console.log('robôs OK');
