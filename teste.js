// node teste.js — carro sem upgrade termina todos os mapas, e o servidor roda os dois jogos.
const assert = require('assert');
const { spawn } = require('child_process');
const WebSocket = require('ws');
const F = require('./public/fisica.js');

// dois pilotos sem upgrade: o afobado só acelera, o cuidadoso nivela no ar
function correr(id, m, piloto, tipo) {
  let c = F.criarCarro(m, {}, 120, tipo), t = 0, capotes = 0, giros = 0, saltos = 0, maior = 0, secas = 0, seco = 0;
  let proximo = 0;
  const galoes = F.galoes(m), meio = () => (c.a.x + c.b.x) / 2;
  while (meio() < m.len && t < 180) {
    F.passo(m, c, piloto(c, Math.atan2(c.b.y - c.a.y, c.b.x - c.a.x)));
    t += F.DT;
    if (c.premio) { giros += c.premio.giros; if (c.premio.altura >= F.SALTO_ALTO) saltos++; maior = Math.max(maior, c.premio.altura); }
    if (meio() > galoes[proximo]) { c.fuel = c.tanque; proximo++; }
    if (c.capotou) { capotes++; c = F.reerguer(m, c); t += 2; }
    assert(Number.isFinite(meio()), id + ': física explodiu');
    seco = c.fuel <= 0 ? seco + F.DT : 0; // mesma regra do frentista no jogo
    if ((c.noChao && seco > 0 && (Math.abs(c.a.x - c.a.px) < 0.6 || seco > 2.5)) || seco > 5) { c = F.abastecer(m, c); secas++; seco = 0; t += 6; }
  }
  return { fim: meio() >= m.len, x: meio() | 0, t: t | 0, capotes, fuel: c.fuel | 0, giros, saltos, maior, secas };
}
const afobado = () => ({ gas: true, freio: false });
const cuidadoso = (c, ang) => c.noChao ? { gas: ang < 1.2, freio: false } : { gas: ang < -0.2, freio: ang > 0.3 };

// cada veículo em cada mapa, 15 sorteios: nenhum pode ficar impossível
for (const tipo of Object.keys(F.VEICULOS)) {
  let capA = 0, capB = 0, giros = 0, saltos = 0, maior = 0, secaA = 0, secaB = 0;
  const travadas = [], N = 15;
  for (const [id, base] of Object.entries(F.MAPAS)) {
    for (let semente = 1; semente <= N; semente++) {
      const m = F.sortear(base, semente * 7919);
      const a = correr(id, m, afobado, tipo), b = correr(id, m, cuidadoso, tipo);
      capA += a.capotes; capB += b.capotes; secaA += a.secas; secaB += b.secas;
      giros += a.giros + b.giros; saltos += a.saltos + b.saltos; maior = Math.max(maior, a.maior, b.maior);
      if (!a.fim && !b.fim) travadas.push(`${id}#${semente} x=${Math.max(a.x, b.x)}`);
    }
  }
  const n = N * Object.keys(F.MAPAS).length;
  console.log(tipo.padEnd(9), `capotagens ${(capA / n).toFixed(1)}/${(capB / n).toFixed(1)}  giros ${(giros / n / 2).toFixed(2)}  saltos altos ${(saltos / n / 2).toFixed(1)}  maior ${maior.toFixed(1)}m  sem gasolina ${(secaA / n).toFixed(1)}/${(secaB / n).toFixed(1)}  travadas ${travadas.length}`, travadas.slice(0, 4).join(' '));
  assert.strictEqual(travadas.length, 0, tipo + ': há pista impossível');
}
const h = s => F.altura(F.sortear(F.MAPAS.lua, s), 5000);
assert.strictEqual(h(1), h(1));
assert.notStrictEqual(h(1), h(2));

// cada poder e armadilha é pego e faz efeito
{
  const { spawnSync } = require('child_process');
  const r = spawnSync(process.execPath, ['teste-poderes.js'], { cwd: __dirname, stdio: 'inherit' });
  assert.strictEqual(r.status, 0, 'poderes falharam');
}

{
  const { spawnSync } = require('child_process');
  const r = spawnSync(process.execPath, ['teste-bots.js'], { cwd: __dirname, stdio: 'inherit' });
  assert.strictEqual(r.status, 0, 'bots falharam');
}

{
  const { spawnSync } = require('child_process');
  const r = spawnSync(process.execPath, ['teste-queimada.js'], { cwd: __dirname, stdio: 'inherit' });
  assert.strictEqual(r.status, 0, 'queimada falhou');
}

{
  const { spawnSync } = require('child_process');
  const r = spawnSync(process.execPath, ['teste-baloes.js'], { cwd: __dirname, stdio: 'inherit' });
  assert.strictEqual(r.status, 0, 'balões falharam');
}

{
  const { spawnSync } = require('child_process');
  const r = spawnSync(process.execPath, ['teste-robos.js'], { cwd: __dirname, stdio: 'inherit' });
  assert.strictEqual(r.status, 0, 'robôs falharam');
}

{
  const { spawnSync } = require('child_process');
  const r = spawnSync(process.execPath, ['teste-luta.js'], { cwd: __dirname, stdio: 'inherit' });
  assert.strictEqual(r.status, 0, 'luta falhou');
}

{
  const { spawnSync } = require('child_process');
  const r = spawnSync(process.execPath, ['teste-ar.js'], { cwd: __dirname, stdio: 'inherit' });
  assert.strictEqual(r.status, 0, 'ar falhou');
}

{
  const { spawnSync } = require('child_process');
  const r = spawnSync(process.execPath, ['teste-ranking.js'], { cwd: __dirname, stdio: 'inherit' });
  assert.strictEqual(r.status, 0, 'ranking falhou');
}

{
  const { spawnSync } = require('child_process');
  const r = spawnSync(process.execPath, ['teste-macaco.js'], { cwd: __dirname, stdio: 'inherit' });
  assert.strictEqual(r.status, 0, 'macaco falhou');
  assert.strictEqual(spawnSync(process.execPath, ['teste-barco.js'], { cwd: __dirname, stdio: 'inherit' }).status, 0, 'barco falhou');
  assert.strictEqual(spawnSync(process.execPath, ['teste-pernilongo.js'], { cwd: __dirname, stdio: 'inherit' }).status, 0, 'pernilongo falhou');
  assert.strictEqual(spawnSync(process.execPath, ['teste-canhao.js'], { cwd: __dirname, stdio: 'inherit' }).status, 0, 'canhao falhou');
  assert.strictEqual(spawnSync(process.execPath, ['teste-mundo.js'], { cwd: __dirname, stdio: 'inherit' }).status, 0, 'mundo falhou');
  assert.strictEqual(spawnSync(process.execPath, ['teste-guerra.js'], { cwd: __dirname, stdio: 'inherit' }).status, 0, 'guerra falhou');
  assert.strictEqual(spawnSync(process.execPath, ['teste-equilibrio.js'], { cwd: __dirname, stdio: 'inherit' }).status, 0, 'equilíbrio dos carros falhou');
}

const PORT = 3457;
const srv = spawn(process.execPath, ['server.js'], { cwd: __dirname, env: { ...process.env, PORT, OFICINA_S: 60 } });
const cliente = () => new Promise(ok => {
  const ws = new WebSocket('ws://localhost:' + PORT), fila = [];
  ws.on('message', d => fila.push(JSON.parse(d)));
  ws.envia = m => ws.send(JSON.stringify(m));
  ws.espera = async tipo => {
    for (let i = 0; i < 500; i++) {
      const k = fila.findIndex(m => m.t === tipo);
      if (k >= 0) return fila.splice(0, k + 1).pop();
      await new Promise(r => setTimeout(r, 10));
    }
    throw new Error('sem mensagem ' + tipo);
  };
  ws.on('open', () => ok(ws));
});

srv.stdout.once('data', async () => {
  try {
    { // sem nome não entra; dono escolhe o nome dos times, convidado não
      const c = await cliente();
      c.envia({ t: 'criar', jogo: 'queimada', nome: '   ' });
      assert((await c.espera('erro')).msg.includes('nome'), 'aceitou entrar sem nome');
      const a = await cliente(), b = await cliente();
      a.envia({ t: 'criar', jogo: 'queimada', nome: 'Ana' });
      const { codigo } = await a.espera('sala');
      b.envia({ t: 'entrar', codigo, nome: 'Beto' }); await b.espera('sala');
      a.envia({ t: 'nomesTimes', v: ['Tigres', '  '] });
      let r; do r = await b.espera('sala'); while (r.nomesTimes[0] !== 'Tigres');
      assert.deepStrictEqual(r.nomesTimes, ['Tigres', 'Vermelho']);
      b.envia({ t: 'nomesTimes', v: ['Hacker', 'X'] }); a.envia({ t: 'sortear' });
      r = await b.espera('sala'); assert.strictEqual(r.nomesTimes[0], 'Tigres', 'convidado mudou o nome do time');
      [a, b, c].forEach(w => w.close());
    }
    for (const jogo of ['tinta', 'corrida']) {
      const a = await cliente(), b = await cliente();
      a.envia({ t: 'criar', jogo, nome: 'Ana' });
      const { codigo } = await a.espera('sala');
      b.envia({ t: 'entrar', codigo: codigo.toLowerCase(), nome: 'Beto' });
      assert.strictEqual((await b.espera('sala')).jogadores.length, 2);
      if (jogo === 'corrida') { // só o dono fixa o veículo, e fixado ninguém troca
        b.envia({ t: 'fixar', v: 'monster' });
        a.envia({ t: 'fixar', v: 'esporte' });
        let s;
        do s = await b.espera('sala'); while (!s.fixo);
        b.envia({ t: 'veiculo', v: 'moto' });
        a.envia({ t: 'fixar', v: '' });
        do s = await b.espera('sala'); while (s.fixo);
        assert.deepStrictEqual(s.jogadores.map(j => j.veiculo), ['esporte', 'esporte']);
      }
      b.envia({ t: 'veiculo', v: 'moto' });
      a.envia({ t: 'comecar', minutos: 2, mapas: ['lua', 'invalido', 'neve'] });
      if (jogo === 'tinta') {
        assert.strictEqual((await b.espera('estado')).jogadores.length, 2);
        a.envia({ t: 'estilo', som: 'laser', frase: 'tomou' });
        a.envia({ t: 'input', tiro: true, ang: 0 });
        let e;
        do e = await b.espera('estado'); while (!e.disparos.length);
        assert.strictEqual(e.disparos[0][1], 'laser');
      } else {
        const f = await b.espera('fase');
        assert.deepStrictEqual([f.mapa, f.total], ['lua', 2]);
        await new Promise(r => setTimeout(r, f.espera + 100));
        b.envia({ t: 'manobra', giros: 1, altura: 5 });
        a.envia({ t: 'chegou' });
        b.envia({ t: 'parou' });
        const r = await b.espera('resultado');
        assert.strictEqual(r.ranking[0].nome, 'Ana');
        assert.strictEqual(r.ranking[1].tempo, null);
        assert.strictEqual(r.premios.length, 2);
        b.envia({ t: 'up', item: 'motor' });
        let s;
        do s = await b.espera('sala'); while (!s.jogadores[1].up.motor);
        assert.deepStrictEqual([s.jogadores[1].veiculo, s.jogadores[1].pontos], ['moto', 3]);
        assert.strictEqual((await a.espera('fase')).mapa, 'lua'); // fase 1, já lida por b
        a.envia({ t: 'pronto' });
        b.envia({ t: 'pronto' });
        assert.strictEqual((await a.espera('fase')).mapa, 'neve'); // todos prontos: não espera o relógio
      }
      a.close(); b.close();
    }
    { // queimada: troca de time e partida com bots
      const a = await cliente();
      a.envia({ t: 'criar', jogo: 'queimada', nome: 'Ana' });
      await a.espera('sala');
      a.envia({ t: 'time', v: 1 });
      assert.strictEqual((await a.espera('sala')).jogadores[0].time, 1);
      a.envia({ t: 'comecar', bots: 3, nivel: 'facil' });
      const e = await a.espera('estado');
      assert.strictEqual(e.jogadores.length, 4);
      assert.strictEqual(e.jogadores.filter(j => j.time === 0).length, 2);
      assert.strictEqual(e.jogadores.find(j => j.nome === 'Ana').time, 1);
      a.close();
    }
    { // arco e balão: flecha pela rede
      const a = await cliente();
      a.envia({ t: 'criar', jogo: 'baloes', nome: 'Ana' });
      await a.espera('sala');
      a.envia({ t: 'comecar', segundos: 60, bots: 2 });
      assert.strictEqual((await a.espera('estado')).jogadores.length, 3);
      await new Promise(r => setTimeout(r, 4300));
      a.envia({ t: 'flecha', ang: -1.5, forca: 0.8 });
      let e;
      do e = await a.espera('estado'); while (!e.flechas.length);
      a.close();
    }
    { // arena de robôs: programa pela rede e batalha
      const a = await cliente();
      a.envia({ t: 'criar', jogo: 'robos', nome: 'Ana' });
      await a.espera('sala');
      a.envia({ t: 'comecar', montagem: 60 });
      assert.strictEqual((await a.espera('montar')).jogadores, 2);
      a.envia({ t: 'programa', p: require('./public/robos-motor.js').PRONTOS.cacador.programa });
      a.envia({ t: 'pronto', v: true });
      assert.strictEqual((await a.espera('estado')).robos.length, 2);
      a.close();
    }
    console.log('OK');
  } catch (e) { console.error(e); process.exitCode = 1; }
  srv.kill();
});
