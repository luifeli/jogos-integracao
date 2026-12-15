// Simula o servidor da Guerra de Tinta sem rede: pega cada poder e armadilha e confere o efeito.
const assert = require('assert');
const { tickTinta, nascer, A } = require('./server.js');

function mesa() {
  const msgs = [];
  const sala = { jogadores: new Map(), tiros: [], disparos: [], itens: [], tempo: 100, espera: 0, extras: {}, estado: 'jogando' };
  const [a, b] = [1, 2].map(id => {
    const p = { id, nome: 'J' + id, cor: '#fff', pontos: 0, recarga: 0, input: { ang: 0 }, som: 'x', frase: 'x',
      ws: { readyState: 1, send: s => id === 1 && msgs.push(JSON.parse(s)) } };
    sala.jogadores.set(id, p);
    nascer(sala, p);
    return p;
  });
  Object.assign(a, { x: 200, y: 700 });
  Object.assign(b, { x: 450, y: 700 });
  const rodar = seg => { for (let t = 0; t < seg; t += 1 / 30) tickTinta(sala, 1 / 30); };
  const pegar = (quem, tipo) => { sala.itens = [{ x: quem.x, y: quem.y, tipo, armadilha: tipo in A.ARMADILHAS, volta: 0 }]; rodar(0.03); };
  return { sala, a, b, msgs, rodar, pegar };
}

{ const m = mesa(); m.pegar(m.a, 'rajada'); m.rodar(1); assert(m.b.vida < 2 || m.b.morto > 0, 'rajada atira sem clicar'); }
{ const m = mesa(); m.pegar(m.b, 'escudo'); m.a.input.tiro = true; m.rodar(0.5); assert.deepStrictEqual([m.b.vida, m.b.escudo], [3, false], 'escudo segura um tiro'); }
{ const m = mesa(); m.pegar(m.a, 'gigante'); m.a.input.tiro = true; m.rodar(0.03); assert.strictEqual(m.sala.tiros[0].r, 15, 'bolinha 3x'); }
{ const m = mesa(); m.pegar(m.a, 'turbo'); m.a.input.s = true; const y = m.a.y; m.rodar(0.5); assert(m.a.y - y > 160, 'turbo corre mais'); }
{ const m = mesa(); m.pegar(m.a, 'drone'); m.rodar(1.5); assert(m.b.vida < 3, 'drone atira sozinho'); }
{ const m = mesa(); Object.assign(m.b, { x: 1000 }); m.pegar(m.a, 'drone'); m.rodar(1.5); assert.strictEqual(m.b.vida, 3, 'drone só atira perto'); }
{ const m = mesa(); m.pegar(m.a, 'ursinho'); m.a.input.tiro = true; m.rodar(1); assert.strictEqual(m.b.vida, 3, 'ursinho não machuca'); assert(m.msgs.some(x => x.t === 'fofo')); }
{ const m = mesa(); m.pegar(m.a, 'urso'); m.a.input.s = true; m.a.input.tiro = true; const y = m.a.y; m.rodar(2); assert.deepStrictEqual([m.a.y, m.sala.tiros.length, m.b.vida], [y, 0, 3], 'urso segura'); m.rodar(3); assert(m.a.y > y, 'urso solta'); }
{ const m = mesa(); m.a.input.s = true; const y = m.a.y; m.pegar(m.a, 'banana'); m.a.input.tiro = true; m.rodar(0.8); const caiu = m.a.y; assert(caiu - y > 100, 'escorrega'); m.rodar(2); assert.deepStrictEqual([m.a.y, m.sala.tiros.length], [caiu, 0], 'fica no chão'); m.rodar(1.5); assert(m.a.y > caiu, 'levanta'); }
{ const m = mesa(); m.pegar(m.a, 'ursinho'); m.a.input.tiro = true; m.rodar(0.03); assert.deepStrictEqual([m.sala.tiros[0].fofo, m.sala.tiros[0].x > m.a.x + 30], [true, true], 'ursinho sai da ponta da arma'); }
{ const m = mesa(); m.sala.itens = [{ x: 900, y: 900, tipo: 'banana', armadilha: true, volta: 0 }]; m.rodar(0.03); assert.strictEqual(m.msgs.filter(x => x.t === 'estado').at(-1).itens.length, 1, 'armadilha visível'); }
{ const m = mesa(); m.sala.espera = 1; m.a.input.tiro = true; m.rodar(0.5); assert.strictEqual(m.sala.tiros.length, 0, 'ninguém atira na contagem'); assert.strictEqual(m.sala.tempo, 100); }
console.log('poderes e armadilhas OK');
process.exit(0);

{ // granada: explode depois do pavio, pinta quem está perto e consome uma
  const { tickTinta, nascer } = require('./server.js');
  const mk = (id, x) => ({ id, nome: 'J' + id, cor: '#f00', pontos: 0, vida: 3, morto: 0, ef: {}, recarga: 0, x, y: 700, input: { ang: 0 }, frase: 'vacilou', ws: { readyState: 0 } });
  const sala = { jogo: 'tinta', jogadores: new Map(), tiros: [], disparos: [], itens: [], espera: 0, tempo: 60, extras: {} };
  const a = mk(1, 1000), b = mk(2, 1250);
  [a, b].forEach(p => { p.gran = 2; p.granT = 0; sala.jogadores.set(p.id, p); });
  a.input = { ang: 0, gr: true, dg: 250 };
  for (let t = 0; t < 2.2; t += 1 / 30) { tickTinta(sala, 1 / 30); a.input.gr = false; }
  assert.strictEqual(a.gran, 1, 'não gastou granada');
  assert(b.vida < 3, 'granada não pintou o alvo');
}
