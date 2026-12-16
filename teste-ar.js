// Regras da Guerra de Ar: sopro empurra, borda derruba, tabuleiro encolhe, bots terminam partidas.
const assert = require('assert');
const Ar = require('./ar.js');

function sala(n, nivel) {
  const s = { jogadores: new Map() };
  for (let id = 1; id <= n; id++) s.jogadores.set(id, { id, nome: 'J' + id, cor: '#fff', pontos: 0, input: { ang: 0 }, ...(nivel ? { nivel } : {}) });
  Ar.comecar(s, { rodadas: 1 });
  return s;
}
const passar = (s, seg) => { for (let t = 0; t < seg; t += 1 / 30) Ar.tick(s, 1 / 30, () => {}); };
const luta = s => { s.fase = 'luta'; s.espera = 0; };

{ // sopro empurra o adversário na direção da mira, sem tirar vida (não existe vida)
  const s = sala(2); luta(s);
  const [a, b] = [s.jogadores.get(1).ar, s.jogadores.get(2).ar];
  Object.assign(a, { x: 700, y: 500, ang: 0 }); Object.assign(b, { x: 800, y: 500 });
  Ar.soprar(s, s.jogadores.get(1), 1);
  assert(b.vx > 400, 'empurrão fraco ' + b.vx);
  assert(a.vx < 0, 'sem coice');
  const c = sala(2); luta(c);
  Object.assign(c.jogadores.get(1).ar, { x: 700, y: 500, ang: Math.PI }); Object.assign(c.jogadores.get(2).ar, { x: 800, y: 500 });
  Ar.soprar(c, c.jogadores.get(1), 1);
  assert.strictEqual(c.jogadores.get(2).ar.vx, 0, 'empurrou quem estava atrás');
}
{ // empurrado para além da borda: cai, o último que empurrou ganha o ponto e a rodada
  const s = sala(2); luta(s);
  const p1 = s.jogadores.get(1), p2 = s.jogadores.get(2);
  Object.assign(p1.ar, { x: s.raio + 640, y: 500, ang: 0 }); Object.assign(p2.ar, { x: s.raio + 740, y: 500 });
  p1.ar.x = 800 + s.raio - 80; p2.ar.x = 800 + s.raio - 20; p1.ar.y = p2.ar.y = 500;
  p1.input = { ang: 0, tiro: true }; passar(s, 1); p1.input = { ang: 0, tiro: false }; passar(s, 1.5);
  assert(!p2.ar.vivo, 'não caiu');
  assert.strictEqual(p1.pontos, 1 + 3, 'ponto do K.O. + rodada');
  assert.strictEqual(s.fase, 'fimRodada');
}
{ // poderes: pegar 'forte' deixa o próximo sopro mais forte; 'ancora' quase não deixa empurrar
  const s = sala(2); luta(s);
  const [p1, p2] = [s.jogadores.get(1), s.jogadores.get(2)];
  Object.assign(p1.ar, { x: 700, y: 500, ang: 0 }); Object.assign(p2.ar, { x: 800, y: 500 });
  s.itens = [{ x: 700, y: 500, tipo: 'forte' }]; passar(s, .05);
  assert(p1.ar.forte, 'não pegou o poder');
  Ar.soprar(s, p1, 1);
  const forte = p2.ar.vx; assert(forte > 900, 'sopro forte fraco ' + forte);
  assert(!p1.ar.forte, 'poder não acabou');
  p2.ar.vx = 0; p2.ar.ancora = 6; Ar.soprar(s, p1, 1);
  assert(p2.ar.vx < forte / 3, 'âncora não segurou');
}
{ // poderes com tempo: grande alcança mais longe, duplo empurra quem está atrás, rajada sopra sozinha e tudo expira
  const s = sala(2); luta(s);
  const [p1, p2] = [s.jogadores.get(1), s.jogadores.get(2)];
  const pos = (x, y, x1 = 500) => { Object.assign(p1.ar, { x: x1, y: 500, ang: 0, cd: 0 }); Object.assign(p2.ar, { x, y, vx: 0, vy: 0 }); };
  pos(1000, 500); Ar.soprar(s, p1, 1); assert.strictEqual(p2.ar.vx, 0, 'normal não deveria alcançar 500');
  pos(1000, 500); s.itens = [{ x: 500, y: 500, tipo: 'grande' }]; passar(s, .05); pos(1000, 500); Ar.soprar(s, p1, 1);
  assert(p2.ar.vx > 0, 'grande não alcançou');
  p1.ar.po = 'duplo'; pos(600, 500, 800); Ar.soprar(s, p1, 1); assert(p2.ar.vx < 0, 'duplo não soprou atrás');
  p1.ar.po = 'rajada'; pos(780, 500, 700); p1.input = { ang: 0, tiro: true }; p2.ar.vx = 0; p1.ar.poT = 8;
  let sopros = 0; for (let k = 0; k < 15; k++) Ar.tick(s, 1 / 30, m => { sopros += m.ev.filter(e => e[0] === 'sopro').length; });
  assert(sopros >= 3, 'rajada não repetiu: ' + sopros);
  p1.ar.poT = .05; passar(s, .1); assert(!p1.ar.po, 'poder não expirou');
}
{ // o tabuleiro encolhe quando gente cai e não cresce
  assert(Ar.raioPara(8, 0) > Ar.raioPara(3, 0));
  const s = sala(6); luta(s); const r0 = s.raio;
  [...s.jogadores.values()].slice(2).forEach(p => { p.ar.cai = 1; p.ar.vivo = false; });
  passar(s, 5);
  assert(s.raio < r0, 'não encolheu');
}
{ // bots terminam partidas de verdade, de 2 e de 8
  for (const n of [2, 8]) {
    const s = sala(n, 'medio'); let t = 0;
    while (s.estado === 'jogando' && t < 400) { Ar.tick(s, 1 / 30, () => {}); t += 1 / 30; }
    assert.strictEqual(s.estado, 'fim', `partida de ${n} não terminou`);
    console.log(`ar: ${n} bots terminaram em ${t.toFixed(0)}s`);
  }
  const vit = { facil: 0, dificil: 0 };
  for (let i = 0; i < 20; i++) {
    const s = { jogadores: new Map([[1, { id: 1, nome: 'F', cor: '#f', pontos: 0, input: {}, nivel: 'facil' }], [2, { id: 2, nome: 'D', cor: '#f', pontos: 0, input: {}, nivel: 'dificil' }]]) };
    Ar.comecar(s, { rodadas: 1 }); let t = 0;
    while (s.estado === 'jogando' && t < 400) { Ar.tick(s, 1 / 30, () => {}); t += 1 / 30; }
    const [f, d] = [s.jogadores.get(1).pontos, s.jogadores.get(2).pontos];
    if (f !== d) vit[f > d ? 'facil' : 'dificil']++;
  }
  console.log('ar fácil x difícil:', vit);
  assert(vit.dificil > vit.facil, 'difícil deveria vencer mais');
}
console.log('ar OK');
