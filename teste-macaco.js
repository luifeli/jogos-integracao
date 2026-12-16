// Corrida da Banana: física dos galhos, banana, porrada, cocos e bots que chegam ao topo.
const assert = require('assert');
const M = require('./macaco.js');

function sala(n, nivel) {
  const s = { jogadores: new Map() };
  for (let id = 1; id <= n; id++) s.jogadores.set(id, { id, nome: 'M' + id, cor: '#fff', pontos: 0, input: {}, ...(nivel ? { nivel } : {}) });
  M.comecar(s, { segundos: 120 });
  s.espera = 0;
  return s;
}
const passar = (s, seg) => { for (let t = 0; t < seg; t += 1 / 30) M.tick(s, 1 / 30, () => {}); };

{ // pula, cai em cima do galho (só desce atravessando com S)
  const s = sala(1); const p = s.jogadores.get(1), m = p.mk, g = M.PLAT[0];
  m.x = (g.x0 + g.x1) / 2; m.y = g.y; passar(s, .1);
  assert(m.chao && m.y === g.y, 'não ficou no galho');
  p.input = { s: true }; passar(s, .2); p.input = {}; passar(s, .6);
  assert(m.y > g.y + 50, 'não atravessou para baixo');
}
{ // bater em quem tem a banana derruba ela, dá 2 pontos e a banana só pode ser pega depois de um tempinho
  const s = sala(2); const [a, b] = [s.jogadores.get(1), s.jogadores.get(2)];
  Object.assign(a.mk, { x: 500, y: 2650, f: 1 }); Object.assign(b.mk, { x: 540, y: 2650 });
  s.banana.dono = 2;
  a.input = { tiro: true }; passar(s, .1);
  assert.strictEqual(s.banana.dono, 0, 'banana não caiu');
  assert.strictEqual(a.roubos, 1);
  assert(b.mk.stun > 0 && b.mk.vx > 200, 'sem empurrão');
}
{ // escudo: bater não derruba a banana nem empurra
  const s = sala(2); const [a, b] = [s.jogadores.get(1), s.jogadores.get(2)];
  Object.assign(a.mk, { x: 500, y: 2650, f: 1 }); Object.assign(b.mk, { x: 540, y: 2650, poder: 'escudo' });
  s.banana.dono = 2;
  b.input = { pega: true }; passar(s, .1); b.input = {};
  assert(b.mk.escudo > 0, 'escudo não ligou');
  a.input = { tiro: true }; passar(s, .1);
  assert.strictEqual(s.banana.dono, 2, 'escudo não protegeu a banana');
  assert.strictEqual(a.roubos, 0);
}
{ // coco derruba quem carrega a banana
  const s = sala(1); const p = s.jogadores.get(1);
  Object.assign(p.mk, { x: 500, y: 2650 }); s.banana.dono = 1;
  s.cocos.push({ x: 500, y: 2600, vy: 300 }); passar(s, .2);
  assert.strictEqual(s.banana.dono, 0, 'coco não derrubou');
}
{ // banana que cai no chão volta ao topo
  const s = sala(1); s.banana.dono = 0; s.banana.x = 100; s.banana.y = 2600; s.banana.vy = 800; s.banana.trava = 0; passar(s, .5);
  assert(s.banana.y < 400, 'não voltou ao topo ' + s.banana.y);
}
{ // casca de banana: quem pisa escorrega e despenca do galho; só vale depois de armada
  const s = sala(2); const [a, b] = [s.jogadores.get(1), s.jogadores.get(2)], g = M.PLAT[0];
  Object.assign(a.mk, { x: g.x0 + 40, y: g.y, f: 1, poder: 'casca' }); Object.assign(b.mk, { x: g.x0 + 90, y: g.y, f: 1 });
  a.input = { pega: true }; passar(s, .1); a.input = {};
  assert.strictEqual(s.cascas.length, 1, 'casca não foi jogada');
  assert.strictEqual(a.mk.poder, '', 'poder não foi gasto');
  s.cascas[0].x = b.mk.x; passar(s, 1);
  assert.strictEqual(s.cascas.length, 0, 'ninguém pisou');
  assert(b.mk.y > g.y + 30, 'não despencou do galho ' + (b.mk.y - g.y));
}
{ // coco arremessado atinge, derruba a banana e dá roubo
  const s = sala(2); const [a, b] = [s.jogadores.get(1), s.jogadores.get(2)];
  Object.assign(a.mk, { x: 300, y: 2650, f: 1, poder: 'coco' }); Object.assign(b.mk, { x: 520, y: 2650 }); s.banana.dono = 2;
  a.input = { pega: true }; passar(s, .6);
  assert.strictEqual(s.banana.dono, 0, 'coco não derrubou a banana');
  assert.strictEqual(a.roubos, 1);
}
{ // grito empurra quem está perto; mola dá pulo bem maior; caixa dá poder
  const s = sala(3); const [a, b, c] = [1, 2, 3].map(i => s.jogadores.get(i));
  Object.assign(a.mk, { x: 500, y: 2650, poder: 'grito' }); Object.assign(b.mk, { x: 600, y: 2650 }); Object.assign(c.mk, { x: 1100, y: 2650 });
  a.input = { pega: true }; passar(s, .1);
  assert(b.mk.vx > 300 || b.mk.x > 640, 'grito não empurrou'); assert.strictEqual(c.mk.stun <= 0, true, 'grito alcançou longe demais');
  const t = sala(1), q = t.jogadores.get(1); q.mk.poder = 'mola'; q.input = { pega: true }; passar(t, .1); q.input = { w: true }; passar(t, .05);
  assert(q.mk.vy < -1100, 'sem super pulo ' + q.mk.vy);
  const u = sala(1), r = u.jogadores.get(1); u.caixas.push({ x: r.mk.x, y: r.mk.y - 20 }); passar(u, .1);
  assert(r.mk.poder, 'caixa não deu poder');
}
{ // bots sobem até o topo, disputam e pontuam
  for (const nivel of ['medio', 'dificil']) {
    const s = sala(4, nivel); let pegou = 0;
    for (let t = 0; t < 120; t += 1 / 30) M.tick(s, 1 / 30, m => { if (m.t === 'estado') pegou += m.ev.filter(e => e[0] === 'pega').length; });
    const total = [...s.jogadores.values()].reduce((x, p) => x + p.pontos, 0);
    console.log('macaco bots', nivel, 'pegadas:', pegou, 'pontos:', [...s.jogadores.values()].map(p => p.pontos).join('/'));
    assert(pegou >= 1 && total >= 10, 'bots não chegaram à banana (' + nivel + ')');
    assert(s.estado === 'fim', 'partida não terminou');
  }
}
console.log('macaco OK');
