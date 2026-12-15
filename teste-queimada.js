// Regras da queimada e partidas inteiras só de bots.
const assert = require('assert');
const Q = require('./queimada.js');
const BOTS = require('./bots.js');

const jogador = (id, extra) => ({ id, nome: 'J' + id, pontos: 0, frase: 'tomou', input: { ang: 0 }, ...extra });
function partida(n, opcoes = {}) {
  const sala = { jogadores: new Map(), itens: [] };
  for (let i = 1; i <= n; i++) sala.jogadores.set(i, jogador(i, { time: (i - 1) % 2, ...opcoes }));
  Q.comecar(sala, { bolas: 1 });
  sala.espera = 0;
  return sala;
}
const passar = (sala, seg, msgs = []) => { for (let t = 0; t < seg; t += 1 / 30) Q.tick(sala, 1 / 30, m => { if (m.t !== 'estado') msgs.push(m); }); return msgs; };

// duelo 1 x 1 com as posições marcadas: azul (1) arremessa no vermelho (2)
function duelo(preparar, segurar = 0.5) {
  const sala = partida(2), [a, b] = [...sala.jogadores.values()];
  Object.assign(a, { x: 600, y: 450 }); Object.assign(b, { x: 1000, y: 450, input: { ang: Math.PI } });
  sala.bolas = [];
  const bola = Q.novaBola(sala, 600, 450);
  Object.assign(bola, { dono: a.id, time: 0 });
  preparar?.(sala, a, b, bola);
  a.input = { ang: 0, tiro: true };
  passar(sala, segurar);
  a.input = { ang: 0 };
  return { sala, a, b, bola };
}

{ // bola no ar queima e fecha a rodada
  const { sala, a, b } = duelo();
  passar(sala, 1);
  assert(b.fora, 'não queimou');
  assert.strictEqual(a.pontos, 1);
  assert.deepStrictEqual(sala.placar, [1, 0]);
}
{ // agarrando de frente, na hora certa
  const { sala, b, bola } = duelo();
  for (let t = 0; t < 1 && bola.dono !== b.id; t += 1 / 30) {
    b.input = { ang: Math.PI, pega: !bola.dono && bola.voo > 0 && Math.abs(bola.x - b.x) < 150 };
    passar(sala, 1 / 30);
  }
  assert.strictEqual(bola.dono, b.id, 'não agarrou');
  assert(!b.fora);
}
{ // arremesso forte não dá para agarrar
  const { sala, b, bola } = duelo(null, 1);
  for (let t = 0; t < 1; t += 1 / 30) {
    b.input = { ang: Math.PI, pega: bola.voo > 0 && Math.abs(bola.x - b.x) < 150 };
    passar(sala, 1 / 30);
  }
  assert(b.fora, 'agarrou arremesso forte');
}
{ // ajuda de mira acerta quem está correndo
  const { sala, b } = duelo((sala, a, b) => { b.input = { ang: Math.PI, s: true }; b.y -= 130; });
  passar(sala, 1);
  assert(b.fora, 'errou alvo em movimento');
}
{ // de costas não agarra
  const { sala, b, bola } = duelo();
  for (let t = 0; t < 1; t += 1 / 30) {
    b.input = { ang: 0, pega: bola.voo > 0 && Math.abs(bola.x - b.x) < 150 };
    passar(sala, 1 / 30);
  }
  assert(b.fora, 'agarrou de costas');
}
{ // segurou mais de 4 s: a bola vai para o outro time
  const sala = partida(2), [a] = [...sala.jogadores.values()];
  const bola = sala.bolas[0];
  Object.assign(bola, { dono: a.id, time: 0, mao: 0 });
  passar(sala, 4.2);
  assert.notStrictEqual(bola.dono, a.id);
}
{ // todos começam na quadra; queimado que queima do cemitério volta
  const sala = partida(6), time = t => [...sala.jogadores.values()].filter(p => p.time === t);
  assert([...sala.jogadores.values()].every(p => !p.fora), 'alguém começou no cemitério');
  const [vitima] = time(1), [autor] = time(0);
  Q.queimar(sala, vitima, autor, () => {});
  assert(vitima.fora && vitima.x < 160);
  Q.queimar(sala, autor, vitima, () => {});
  assert(!vitima.fora && autor.fora, 'não voltou do cemitério');
}

{ // estilingue: a força vem pronta; puxada cancelada não arremessa
  for (const [forca, jogou] of [[1, true], [0, false]]) {
    const { sala, a, bola } = duelo(null, 1 / 30);
    Object.assign(bola, { dono: a.id, time: 0, voo: 0, x: a.x, y: a.y });
    a.input = { ang: 0, tiro: true, forca };
    passar(sala, 0.1);
    a.input = { ang: 0 };
    passar(sala, 1 / 30);
    assert.strictEqual(bola.dono !== a.id && bola.voo > 0, jogou, 'força ' + forca);
    if (jogou) assert(bola.forte);
  }
}

// uma bola por jogador
{
  const sala = partida(14);
  Q.comecar(sala, { bolas: -1 });
  assert.strictEqual(sala.bolas.length, 14);
}

// bots jogam partidas inteiras: têm de terminar, com queimadas e bolas dentro da quadra
for (const nivel of Object.keys(BOTS.NIVEIS)) {
  let tempo = 0, queimadas = 0, rodadas = 0;
  const N = 4;
  for (let k = 0; k < N; k++) {
    const sala = partida(8, { nivel });
    Q.comecar(sala, { poderes: k % 2 === 1 });
    let t = 0;
    for (; t < 1000 && sala.estado === 'jogando'; t += 1 / 30) {
      passar(sala, 1 / 30);
      for (const b of sala.bolas) assert(Number.isFinite(b.x) && b.x >= 0 && b.x <= Q.QUADRA.w && b.y >= 0 && b.y <= Q.QUADRA.h, 'bola fora da quadra');
    }
    assert.strictEqual(sala.estado, 'fim', nivel + ': partida não terminou');
    tempo += t; rodadas += sala.rodada;
    queimadas += [...sala.jogadores.values()].reduce((s, p) => s + p.pontos, 0);
  }
  console.log('queimada', nivel.padEnd(8), `partida média ${(tempo / N).toFixed(0)}s, ${(rodadas / N).toFixed(1)} rodadas, ${(queimadas / N).toFixed(0)} queimadas`);
  assert(queimadas / N >= 4, nivel + ': quase ninguém é queimado');
}
console.log('queimada OK');
