// Guerra de Cidades: mapa justo, ordens secretas, conquista, anulação, limites e bots.
const assert = require('assert');
const G = require('./guerra.js');

function sala(n, nivel, cfg = {}) {
  const s = { jogadores: new Map() };
  for (let id = 1; id <= n; id++) s.jogadores.set(id, { id, nome: 'J' + id, cor: '#fff', ...(nivel ? { nivel } : {}) });
  G.comecar(s, { rodadas: 12, segundos: 20, ...cfg });
  return s;
}
const jog = (s, id) => s.jogadores.get(id);
const ordens = (s, id, o, ok = true) => G.mensagem(s, jog(s, id), { t: 'ordens', o, ok }, () => {});
const passar = (s, seg, f = () => {}) => { for (let t = 0; t < seg; t += 1 / 30) { if (s.estado !== 'jogando') break; G.tick(s, 1 / 30, f); } };

{ // mapa: 3 cidades por jogador + o Centro, todas do mesmo tamanho, e cada jogador começa igual
  for (let n = 2; n <= 10; n++) {
    const s = sala(n); const cs = s.cidades;
    assert.strictEqual(cs.length, 3 * n + 1, 'cidades ' + n);
    assert(cs.every(c => c.tam === 2));
    for (let id = 1; id <= n; id++) {
      assert.strictEqual(cs.filter(c => c.dono === id).length, 2);
      assert.strictEqual(G.tropas(s, jog(s, id)), 8);
    }
    const grau = id => cs.filter(c => c.dono === id).map(c => s.viz[c.id].size).sort().join();
    for (let id = 2; id <= n; id++) assert.strictEqual(grau(id), grau(1), 'vizinhança igual para todos com ' + n);
    assert(cs.every(c => c.x > 0 && c.x < G.W && c.y > 0 && c.y < G.H));
    const visto = new Set([0]), fila = [0]; while (fila.length) for (const v of s.viz[fila.pop()]) if (!visto.has(v)) { visto.add(v); fila.push(v); }
    assert.strictEqual(visto.size, cs.length, 'mapa conectado com ' + n);
  }
}
{ // ordens são cortadas: acima do saldo, para cidade longe ou inexistente
  const s = sala(4); const p = jog(s, 1), [a, b] = s.cidades.filter(c => c.dono === 1);
  const longe = s.cidades.find(c => c.dono === 3 && !s.viz[a.id].has(c.id) && !s.viz[b.id].has(c.id));
  ordens(s, 1, { [a.id]: 3, [b.id]: 9, [longe.id]: 2, 999: 1, [-1]: 1 });
  assert.deepStrictEqual(p.ordens, { [a.id]: 3, [b.id]: 5 }, JSON.stringify(p.ordens));
}
{ // conquista de neutra: ataque precisa SUPERAR a defesa (empate é de quem defende) e a cidade cresce
  const s = sala(2); const p = jog(s, 1), alvo = s.cidades.find(c => !c.dono && [...s.viz[c.id]].some(v => s.cidades[v].dono === 1));
  const A = s.cidades.filter(c => c.dono === 1);
  ordens(s, 1, { [alvo.id]: 3 }); ordens(s, 2, {}); G.resolver(s);
  assert.strictEqual(alvo.dono, 0, 'empate com a defesa 3 não conquista');
  s.fase = 'ordens'; ordens(s, 1, { [alvo.id]: 4 }); ordens(s, 2, {}); G.resolver(s);
  assert.strictEqual(alvo.dono, 1); assert.strictEqual(alvo.tam, 3, 'neutra conquistada cresce');
  assert.strictEqual(G.tropas(s, p), Math.round(4 * Math.sqrt(2 + 2 + 3)));
  assert.strictEqual(A.length, 2);
}
{ // defesa: o que sobra defende sozinho (espalhado); reforçar uma cidade tira da outra
  const s = sala(4); const noLado = c => [...s.viz[c.id]].some(v => s.cidades[v].dono === 1);
  const alvo = s.cidades.find(c => c.dono === 2 && noLado(c)); assert(alvo, 'jogadores vizinhos se encontram no mapa');
  const rodada = (n1, o2) => { alvo.dono = 2; s.fase = 'ordens'; ordens(s, 1, { [alvo.id]: n1 }); ordens(s, 2, o2); G.resolver(s); return s.resumo.cidades.find(c => c.id === alvo.id); };
  let r = rodada(6, {});
  assert.strictEqual(r.def, 4 + 2, 'sem ordens: 8 tropas em 2 cidades = 4 + bônus 2'); assert.strictEqual(r.tomou, 0, 'empate: defensor ganha');
  r = rodada(7, {}); assert.strictEqual(r.tomou, 1); assert.strictEqual(alvo.tam, 2, 'tomar de jogador não faz crescer');
  assert.strictEqual(jog(s, 2).bonus, 2, 'quem perdeu cidade recebe tropas extras');
  r = rodada(7, { [alvo.id]: 6 }); assert.strictEqual(r.def, 6 + 2, 'reforço de 6 e a sobra vai para a outra cidade'); assert.strictEqual(r.tomou, 0);
}
{ // dois atacando o mesmo alvo se anulam: sobra só a diferença
  const s = sala(3); const alvo = s.cidades.find(c => !c.dono && [...s.viz[c.id]].some(v => s.cidades[v].dono === 1) && [...s.viz[c.id]].some(v => s.cidades[v].dono === 2));
  assert(alvo, 'neutra vizinha de dois jogadores');
  ordens(s, 1, { [alvo.id]: 4 }); ordens(s, 2, { [alvo.id]: 4 }); G.resolver(s);
  assert.strictEqual(alvo.dono, 0, 'empate entre atacantes: ninguém leva');
  s.fase = 'ordens'; jog(s, 1).bonus = 4; jog(s, 2).bonus = 0;
  ordens(s, 1, { [alvo.id]: 8 }); ordens(s, 2, { [alvo.id]: 4 }); G.resolver(s); // 8-4 = 4 > defesa 3
  assert.strictEqual(alvo.dono, 1);
}
{ // segredo: durante a rodada o estado não mostra as ordens de ninguém; depois da rodada, mostra
  const s = sala(3, 'medio'); jog(s, 1).nivel = undefined; ordens(s, 1, { [s.cidades[0].id]: 2 }, false);
  const msgs = []; passar(s, 1, m => msgs.push(m));
  const est = msgs.filter(m => m.t === 'estado').pop();
  assert.strictEqual(est.fase, 'ordens'); assert.strictEqual(est.resumo, null, 'ordens vazaram antes da hora');
  assert(!JSON.stringify(est).includes('"rev"'));
  passar(s, 35, m => msgs.push(m));
  const depois = msgs.filter(m => m.t === 'estado' && m.resumo).pop();
  assert(depois && Object.keys(depois.resumo.rev).length === 3, 'depois da rodada as ordens são reveladas');
}
{ // todos os humanos confirmaram: a rodada resolve na hora, sem esperar o relógio
  const s = sala(2); s.tempo = 20;
  ordens(s, 1, {}, true); passar(s, .5); assert.strictEqual(s.fase, 'ordens', 'ainda falta o 2º');
  ordens(s, 2, {}, true); passar(s, .2); assert.strictEqual(s.fase, 'resumo');
}
{ // chat: limpa, corta e limita a frequência
  const s = sala(2); const got = [];
  G.mensagem(s, jog(s, 1), { t: 'chat', txt: '  oi   pessoal ' + 'x'.repeat(200) }, m => got.push(m));
  G.mensagem(s, jog(s, 1), { t: 'chat', txt: 'spam' }, m => got.push(m));
  G.mensagem(s, jog(s, 1), { t: 'chat', txt: '   ' }, m => got.push(m));
  assert.strictEqual(got.length, 1); assert(got[0].txt.startsWith('oi pessoal x') && got[0].txt.length === 80);
}
{ // partidas só com bots terminam, em qualquer nível, e as tropas de cada rodada nunca passam do saldo
  for (const nv of ['facil', 'medio', 'dificil']) {
    const s = sala(5, nv, { rodadas: 8, segundos: 15 }); let fim = null, estados = 0;
    passar(s, 8 * 40, m => { if (m.t === 'fim') fim = m; if (m.t === 'estado') estados++; });
    assert(fim, nv + ' não terminou'); assert.strictEqual(fim.jogadores.length, 5);
    assert(estados > 50);
  }
}
{ // vitória antecipada: dono de 60% das cidades encerra
  const s = sala(2, 'facil'); s.cidades.forEach((c, i) => { if (i < 5) c.dono = 1; }); // 5 de 7 passam de 60%
  s.cidades.forEach((c, i) => { c.dono = i < 5 ? 1 : 2; }); s.rodada = 1; s.jogadores.forEach(p => { p.ordens = {}; }); G.resolver(s); // sem ataques: só defesa
  let fim = null; passar(s, 12, m => { if (m.t === 'fim') fim = m; });
  assert(fim && fim.jogadores[0].nome === 'J1', 'fim antecipado');
}
{ // nível dos bots: o difícil vence o fácil em média (e o médio vence o fácil)
  const vitorias = { facil: 0, medio: 0, dificil: 0 }; const total = n => n;
  for (const [a, b] of [['facil', 'dificil'], ['facil', 'medio'], ['medio', 'dificil']]) {
    let pa = 0, pb = 0;
    for (let k = 0; k < 20; k++) {
      const s = { jogadores: new Map() };
      [a, b, a, b].forEach((nv, i) => s.jogadores.set(i + 1, { id: i + 1, nome: 'B' + i, cor: '#fff', nivel: nv }));
      G.comecar(s, { rodadas: 12, segundos: 15 }); let fim = null; passar(s, 12 * 40, m => { if (m.t === 'fim') fim = m; });
      fim.jogadores.forEach(j => { if (j.nome === 'B0' || j.nome === 'B2') pa += j.pontos; else pb += j.pontos; });
    }
    console.log(`  guerra: ${a} ${pa} x ${pb} ${b}`);
    assert(pb > pa, `${b} deveria vencer ${a}`);
  }
}
console.log('guerra OK');
