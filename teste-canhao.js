// Testa Canhões nas Montanhas: terreno, tiro, comemoração/tristeza, bloqueio entre tiros, fim de partida com bots.
const assert = require('assert');
const C = require('./canhao.js');
const sala = (n, nivel) => { const s = { jogadores: new Map(), ev: [] }; for (let id = 1; id <= n; id++) s.jogadores.set(id, { id, nome: 'J' + id, cor: '#4cc9f0', pontos: 0, ...(nivel ? { nivel } : {}) }); return s; };
const passar = (s, seg) => { for (let t = 0; t < seg; t += 1 / 30) C.tick(s, 1 / 30, () => {}); };

{ // terreno e nascimento: dentro da arena, em cima do chão, com distância entre canhões
  const s = sala(6); C.comecar(s, { segundos: 120 });
  assert.strictEqual(s.ter.length, C.ARENA.w / C.PASSO + 1);
  const xs = [...s.jogadores.values()].map(p => p.cn.x).sort((a, b) => a - b);
  xs.forEach((x, i) => { assert(x >= 90 && x <= C.ARENA.w - 90); if (i) assert(x - xs[i - 1] >= 100, 'canhões muito juntos'); });
  [...s.jogadores.values()].forEach(p => assert(Math.abs(p.cn.y - C.altura(s.ter, p.cn.x)) < 1));
  const antes = s.ter.slice(); C.cratera(s.ter, 900, s.ter[150], 52);
  assert(s.ter.some((y, i) => y > antes[i]), 'cratera não mexeu no chão');
}
{ // tiro que acerta: quem atirou comemora, não atira de novo até acabar; quem errou fica triste
  const s = sala(2); C.comecar(s, { segundos: 120 }); passar(s, 5);
  const [a, b] = [...s.jogadores.values()];
  a.cn.x = 500; b.cn.x = 1000; a.cn.y = C.altura(s.ter, 500); b.cn.y = C.altura(s.ter, 1000);
  s.ter.fill(700); a.cn.y = b.cn.y = 700; s.vento = 0;
  // acha por força bruta um tiro que acerta b (a física é do servidor)
  let achou = null;
  for (let g = 15; g < 80 && !achou; g += 1) for (let f = .2; f <= 1 && !achou; f += .01) {
    const t = JSON.parse(JSON.stringify({ ter: s.ter })); const x0 = 500 + Math.cos(-g * Math.PI / 180) * 46, y0 = 666 + Math.sin(-g * Math.PI / 180) * 46, v = 200 + 800 * f;
    let x = x0, y = y0, vx = Math.cos(-g * Math.PI / 180) * v, vy = Math.sin(-g * Math.PI / 180) * v;
    for (let i = 0; i < 900; i++) { vy += 10; x += vx / 60; y += vy / 60; if (Math.hypot(x - 1000, y - 674) < 20) { achou = [-g * Math.PI / 180, f]; break; } if (y > 700) break; }
  }
  assert(achou, 'não achei tiro que acerta');
  assert(C.atirar(s, a, achou[0], achou[1]), 'tiro não saiu');
  assert(!C.atirar(s, a, achou[0], achou[1]), 'atirou de novo com o tiro no ar');
  passar(s, 3);
  assert(b.cn.hp < 100, 'não feriu');
  assert.strictEqual(a.cn.est, 'cel', 'quem acertou deveria comemorar');
  assert(!C.atirar(s, a, -1, .5), 'atirou comemorando');
  passar(s, 3);
  assert.strictEqual(a.cn.est, 'normal');
  // errou: tiro fraco no chão
  assert(C.atirar(s, a, -Math.PI / 2, .1)); passar(s, 6);
  assert(a.cn.vivo);
}
{ // errar deixa triste e depois libera
  const s = sala(2); C.comecar(s, { segundos: 120 }); passar(s, 5);
  const a = s.jogadores.get(1); s.jogadores.get(2).cn.x = a.cn.x < 900 ? 1700 : 100; s.jogadores.get(2).cn.y = C.altura(s.ter, s.jogadores.get(2).cn.x);
  assert(C.atirar(s, a, a.cn.x < 900 ? -Math.PI + .5 : -.5, .3)); // para o lado errado
  let triste = false; for (let t = 0; t < 8; t += 1 / 30) { C.tick(s, 1 / 30, () => {}); if (a.cn.est === 'triste') triste = true; }
  assert(triste, 'não ficou triste'); assert.strictEqual(a.cn.est, 'normal');
}
{ // bots de cada nível terminam a partida
  for (const nivel of ['facil', 'medio', 'dificil']) {
    const s = sala(4, nivel); C.comecar(s, { segundos: 300 });
    let t = 0; while (s.estado !== 'fim' && t < 400) { passar(s, 1); t++; }
    assert.strictEqual(s.estado, 'fim', nivel + ': partida não terminou');
    const total = [...s.jogadores.values()].reduce((q, p) => q + p.pontos, 0);
    console.log('canhão', nivel, 'terminou em', t, 's, pontos totais', total);
  }
}
console.log('canhão OK');
{ // o chão sob o canhão de quem atirou não cede, mesmo com a explosão colada nele
  const s = sala(2); C.comecar(s, { segundos: 120 }); passar(s, 5);
  const a = s.jogadores.get(1), antes = s.ter.slice();
  a.cn.x = 600; a.cn.y = C.altura(s.ter, 600); s.vento = 0;
  C.cratera(s.ter, 600, a.cn.y, 52, 600);
  for (let x = 570; x <= 630; x += 6) assert.strictEqual(s.ter[x / 6], antes[x / 6], 'cedeu embaixo do canhão em ' + x);
  assert(s.ter.some((y, i) => y > antes[i]), 'nem a borda cedeu');
}
console.log('canhão chão firme OK');
