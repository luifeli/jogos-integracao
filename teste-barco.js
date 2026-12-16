// Batalha Naval: tiro acerta, afundar dá pontos e faz crescer, volta pequeno, barris, tempestade e bots.
const assert = require('assert');
const B = require('./barco.js');

function sala(n, nivel) {
  const s = { jogadores: new Map() };
  for (let id = 1; id <= n; id++) s.jogadores.set(id, { id, nome: 'B' + id, cor: '#fff', pontos: 0, input: {}, ...(nivel ? { nivel } : {}) });
  B.comecar(s, { segundos: 120 });
  s.fase = 'luta'; s.espera = 0;
  return s;
}
const passar = (s, seg, f = () => {}) => { for (let t = 0; t < seg; t += 1 / 30) B.tick(s, 1 / 30, f); };
const par = s => [s.jogadores.get(1), s.jogadores.get(2)];
const por = (p, x, y, ang = 0) => Object.assign(p.bt, { x, y, ang, tor: ang, v: 0, vx: 0, vy: 0, af: 0, esc: 0 });

{ // na contagem regressiva ninguém se mexe, nem os bots
  const s = sala(3, 'medio'); s.fase = 'espera'; s.espera = 5; const antes = [...s.jogadores.values()].map(p => [p.bt.x, p.bt.y]);
  passar(s, 4); [...s.jogadores.values()].forEach((p, i) => assert(p.bt.x === antes[i][0] && p.bt.y === antes[i][1], 'barco andou na contagem'));
  passar(s, 2); assert.strictEqual(s.fase, 'luta');
}
{ // o tiro viaja, acerta e tira vida; o escudo protege
  const s = sala(2); const [a, b] = par(s);
  por(a, 300, 1200); por(b, 600, 1200);
  a.input = { ang: 0, tiro: true }; passar(s, .3);
  a.input = { ang: 0 }; passar(s, 1);
  assert(b.bt.hp < B.stats(0).hp, 'tiro não acertou ' + b.bt.hp);
  const hp = b.bt.hp; b.bt.esc = 3; a.bt.cd = 0; a.input = { ang: 0, tiro: true }; passar(s, 1.2);
  assert.strictEqual(b.bt.hp, hp, 'escudo não protegeu');
}
{ // alcance: tiro longe demais cai na água
  const s = sala(2); const [a, b] = par(s);
  por(a, 200, 1200); por(b, 1200, 1200);
  a.input = { ang: 0, tiro: true }; passar(s, 2);
  assert.strictEqual(b.bt.hp, B.stats(0).hp, 'tiro passou do alcance');
}
{ // ilha bloqueia o tiro
  const s = sala(2); const [a, b] = par(s);
  por(a, 1100 - 250, 700); por(b, 1100 + 250, 700);
  a.input = { ang: 0, tiro: true }; passar(s, 1.5);
  assert.strictEqual(b.bt.hp, B.stats(0).hp, 'tiro atravessou a ilha');
}
{ // afundar: autor ganha 1 + nível da vítima, cresce, vítima volta pequena em 3 s
  const s = sala(2); const [a, b] = par(s);
  por(a, 300, 1200); por(b, 600, 1200);
  b.bt.hp = 5; a.input = { ang: 0, tiro: true }; passar(s, 1);
  assert(b.bt.af > 0, 'não afundou');
  assert.strictEqual(a.pontos, 1); assert.strictEqual(a.bt.n, 1, 'não cresceu');
  assert(B.stats(1).hp > B.stats(0).hp && B.stats(1).raio > B.stats(0).raio && B.stats(1).vmax > B.stats(0).vmax && B.stats(1).giro > B.stats(0).giro && B.stats(1).dano > B.stats(0).dano && B.stats(1).alcance > B.stats(0).alcance, 'evoluir melhora tudo, só o alvo fica maior');
  a.input = { ang: 0 }; passar(s, 3.5);
  assert(!b.bt.af && b.bt.n === 0 && b.bt.hp === B.stats(0).hp, 'não voltou pequena');
  assert(b.bt.esc > 0, 'volta sem proteção');
  // barco grande vale mais
  a.bt.n = 3; por(b, 600, 1200); b.bt.n = 3; b.bt.hp = 5; por(a, 300, 1200); a.pontos = 0; a.input = { ang: 0, tiro: true }; a.bt.cd = 0; passar(s, 1);
  assert.strictEqual(a.pontos, 4, 'afundar nível 3 vale 4: ' + a.pontos);
}
{ // nível máximo não passa de 6
  const s = sala(2); const [a, b] = par(s);
  a.bt.seq = 9; por(a, 300, 1200); por(b, 600, 1200); b.bt.hp = 1; a.input = { ang: 0, tiro: true }; passar(s, 1);
  assert.strictEqual(a.bt.n, 6);
}
{ // andar: W acelera, A/D viram, ilha empurra
  const s = sala(2); const [a, b] = par(s); por(b, 2000, 100);
  por(a, 300, 1200, 0); a.input = { w: true, ang: 0 }; passar(s, 2);
  assert(a.bt.x > 450, 'não andou ' + a.bt.x);
  const ang0 = a.bt.ang; a.input = { w: true, d: true, ang: 0 }; passar(s, 1); assert(a.bt.ang > ang0 + .5, 'não virou');
  por(a, 1100 - 200, 700, 0); a.input = { w: true, ang: 0 }; passar(s, 5);
  assert(Math.hypot(a.bt.x - 1100, a.bt.y - 700) >= 90, 'entrou na ilha');
}
{ // barris: reparo cura, escudo e rápido dão tempo
  const s = sala(2); const [a, b] = par(s); por(b, 2000, 100);
  por(a, 1000, 1000); a.bt.hp = 40;
  s.barris = [{ x: 1000, y: 1000, tipo: 'reparo' }]; passar(s, .1); assert(a.bt.hp > 40, 'reparo');
  s.barris = [{ x: 1000, y: 1000, tipo: 'rapido' }]; passar(s, .1); assert(a.bt.rap > 0, 'rápido');
  s.barris = [{ x: 1000, y: 1000, tipo: 'escudo' }]; passar(s, .1); assert(a.bt.esc > 0, 'escudo');
}
{ // tempestade encolhe e fora dela o barco afunda
  const s = sala(2); const [a, b] = par(s);
  assert(B.raioTempestade({ duracao: 120, t: 0 }) > B.raioTempestade({ duracao: 120, t: 119 }));
  s.t = 118; por(a, 60, 60); por(b, 1100, 700); a.input = {}; a.bt.hp = 5; passar(s, 1.5);
  assert(a.bt.af > 0, 'tempestade não afundou');
}
{ // míssil: pega no barril, persegue a curva, e só erra se passar por outro barco ou ilha
  const s = sala(3); const [a, b] = par(s), c = s.jogadores.get(3);
  por(a, 300, 1300); por(b, 700, 1100); por(c, 2000, 100);
  s.barris = [{ x: 300, y: 1300, tipo: 'missil' }]; passar(s, .1); assert.strictEqual(a.bt.mis, 2, 'não pegou míssil');
  a.bt.cd = 0; a.input = { ang: -Math.PI / 2, tiro: true }; passar(s, .1); a.input = { ang: -Math.PI / 2 };
  assert.strictEqual(a.bt.mis, 1); assert.strictEqual(s.misseis.length, 1, 'míssil não saiu');
  passar(s, 5); assert(b.bt.hp < B.stats(0).hp, 'míssil não perseguiu o alvo: ' + b.bt.hp);
  assert.strictEqual(a.bt.hp, B.stats(0).hp, 'míssil acertou o dono');
  // outro barco no caminho absorve o míssil
  por(a, 300, 700); por(b, 1000, 700); por(c, 700, 700); const hb = b.bt.hp, hc = c.bt.hp; s.misseis = [];
  a.bt.mis = 1; a.bt.cd = 0; a.input = { ang: 0, tiro: true }; passar(s, .1); a.input = { ang: 0 }; passar(s, 4);
  assert(c.bt.hp < hc && b.bt.hp === hb, 'o barco do meio deveria tomar o míssil');
  // ilha também: míssil explode e o alvo escapa
  por(a, 1100 - 300, 700); por(b, 1100 + 300, 700); por(c, 2000, 100); s.misseis = []; const hb2 = b.bt.hp;
  a.bt.mis = 1; a.bt.cd = 0; a.input = { ang: 0, tiro: true }; passar(s, .1); a.input = { ang: 0 }; passar(s, 4);
  assert(b.bt.hp === hb2 && s.misseis.length === 0, 'a ilha deveria parar o míssil');
}
{ // partida só de bots termina, com pontos e sem travar
  for (const n of [2, 6]) {
    const s = sala(n, 'medio'); s.duracao = 60; let fim = null, quedas = 0;
    passar(s, 70, m => { if (m.t === 'fim') fim = m; quedas += (m.ev || []).filter(e => e[0] === "afundou").length; });
    assert(fim, 'não acabou'); assert(quedas > 0, 'bots não afundaram ninguém');
    console.log(`barco: ${n} bots, ${quedas} afundados, pontos`, fim.jogadores.map(j => j.pontos).join('/'));
  }
}
console.log('barco OK');
