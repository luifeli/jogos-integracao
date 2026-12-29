const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { WebSocketServer } = require('ws');
const F = require('./public/fisica.js');
const A = require('./public/arena.js');
const BOTS = require('./bots.js');
const Q = require('./queimada.js');
const B = require('./baloes.js');
const Luta = require('./luta.js');
const Ar = require('./ar.js');
const Macaco = require('./macaco.js');
const Barco = require('./barco.js');
const Guerra = require('./guerra.js');
const Pernilongo = require('./pernilongo.js');
const Canhao = require('./canhao.js');
const Mundo = require('./mundo.js');
const Ranking = require('./ranking.js');
const Robos = require('./robos.js');
const M = require('./public/robos-motor.js');
const REGRAS = { queimada: Q, baloes: B, robos: Robos, luta: Luta, ar: Ar, macaco: Macaco, barco: Barco, guerra: Guerra, pernilongo: Pernilongo, mundo: Mundo, canhao: Canhao }; // jogos com regras em módulo próprio

const PORT = process.env.PORT || 3000;
const OFICINA_S = Number(process.env.OFICINA_S) || 30; // tempo para upgrade entre fases
const ARQUIVOS = { '/': 'index.html', '/fisica.js': 'fisica.js', '/desenho.js': 'desenho.js', '/som.js': 'som.js', '/arena.js': 'arena.js', '/paintball.js': 'paintball.js', '/corrida.js': 'corrida.js', '/queimada.js': 'queimada.js', '/baloes.js': 'baloes.js', '/robos.js': 'robos.js', '/robos-motor.js': 'robos-motor.js', '/luta.js': 'luta.js', '/controle.js': 'controle.js', '/ar.js': 'ar.js', '/macaco.js': 'macaco.js', '/barco.js': 'barco.js', '/guerra.js': 'guerra.js', '/pernilongo.js': 'pernilongo.js', '/mundo.js': 'mundo.js', '/canhao.js': 'canhao.js', '/three.min.js': 'three.min.js', '/m3d.js': 'm3d.js', '/terra.js': 'terra.js' };

// cada jogo tem seu endereço (/luta, /macaco...). JOGOS=luta,macaco liga só esses jogos neste servidor
const TODOS = ['tinta', 'queimada', 'baloes', 'luta', 'ar', 'robos', 'corrida', 'macaco', 'barco', 'guerra', 'pernilongo', 'mundo', 'canhao'];
const ATIVOS = process.env.JOGOS ? process.env.JOGOS.split(',').map(x => x.trim()).filter(x => TODOS.includes(x)) : TODOS;

// HUB=1: este servidor só mostra a página com o link de cada jogo (cada um roda em seu próprio servidor).
// Endereço padrão: https://jogos-<jogo>.onrender.com; troque com JOGO_URLS='{"luta":"https://..."}'
const URLS = Object.fromEntries(TODOS.map(j => [j, `https://jogos-${j}.onrender.com`]));
try { Object.assign(URLS, JSON.parse(process.env.JOGO_URLS || '{}')); } catch { console.log('JOGO_URLS inválido'); }

const server = http.createServer((req, res) => {
  const [caminho, busca = ''] = req.url.split('?');
  if (/^\/capas\/[a-z]+(-larga)?\.jpg$/.test(caminho)) { // fotos dos jogos (gerar-capas.js)
    return fs.createReadStream(path.join(__dirname, 'public', caminho)).on('error', () => { res.writeHead(404); res.end('404'); }).once('open', () => res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=3600' })).pipe(res);
  }
  if (process.env.HUB) {
    if (caminho === '/jogos.json') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ urls: URLS })); }
    if (caminho !== '/') { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return fs.createReadStream(path.join(__dirname, 'public', 'hub.html')).pipe(res);
  }
  const slug = caminho.replace(/^\/|\/$/g, '');
  if (caminho === '/jogos.json') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ ativos: ATIVOS })); }
  if (ATIVOS.includes(slug) && caminho !== '/' + slug) { res.writeHead(301, { Location: '/' + slug + (busca ? '?' + busca : '') }); return res.end(); } // /luta/ vira /luta (os scripts são relativos)
  if (ATIVOS.includes(slug)) { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return fs.createReadStream(path.join(__dirname, 'public', 'index.html')).pipe(res); }
  if (req.url === '/ranking') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(Ranking.tudo())); }
  if (req.url === '/salas') {
    const abertas = [...salas.values()].filter(s => s.publica && s.jogadores.size < 32).map(s => ({ codigo: s.codigo, jogo: s.jogo, estado: s.estado, n: s.jogadores.size, dono: s.jogadores.get(s.dono)?.nome || '' }));
    res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(abertas));
  }
  const nome = ARQUIVOS[req.url.split('?')[0]];
  if (!nome) { res.writeHead(404); return res.end('404'); }
  res.writeHead(200, { 'Content-Type': (nome.endsWith('.js') ? 'text/javascript' : 'text/html') + '; charset=utf-8' });
  fs.createReadStream(path.join(__dirname, 'public', nome)).pipe(res);
});

const CORES = ['#e6194b', '#3cb44b', '#4363d8', '#f58231', '#911eb4', '#42d4f4', '#f032e6', '#bfef45',
  '#ffe119', '#469990', '#9a6324', '#800000', '#808000', '#000075', '#fabed4', '#aaffc3'];
const salas = new Map();
const enviar = (p, msg) => { if (p.ws.readyState === 1) p.ws.send(JSON.stringify(msg)); };
const todos = (sala, msg) => sala.jogadores.forEach(p => enviar(p, msg));
const publico = p => ({ bot: !!p.nivel, id: p.id, nome: p.nome, cor: p.cor, veiculo: p.veiculo, time: p.time, pontos: p.pontos, up: p.up, creditos: p.creditos, pronto: !!p.pronto });
const lobby = sala => todos(sala, {
  t: 'sala', nomesTimes: sala.nomesTimes || ['Azul', 'Vermelho'], codigo: sala.codigo, publica: sala.publica, jogo: sala.jogo, fixo: sala.fixo, estado: sala.estado, dono: sala.dono,
  jogadores: [...sala.jogadores.values()].map(publico),
});

// ---------- Guerra de Tinta ----------
const ARENA = { w: 2000, h: 1400 };
const PAREDES = [ // x, y, w, h
  [300, 250, 260, 60], [300, 310, 60, 180], [1440, 250, 260, 60], [1640, 310, 60, 180],
  [300, 1090, 260, 60], [300, 910, 60, 180], [1440, 1090, 260, 60], [1640, 910, 60, 180],
  [880, 620, 240, 160], [700, 180, 60, 240], [1240, 980, 60, 240], [940, 330, 120, 60], [940, 1010, 120, 60],
  [560, 660, 160, 60], [1280, 660, 160, 60],
];
const naParede = (x, y, r) => x < r || y < r || x > ARENA.w - r || y > ARENA.h - r ||
  PAREDES.some(([px, py, w, h]) => Math.hypot(x - Math.max(px, Math.min(x, px + w)), y - Math.max(py, Math.min(y, py + h))) < r);

function nascer(sala, p) {
  // ponto livre mais distante dos inimigos entre alguns sorteios
  let melhor = null, dist = -1;
  for (let i = 0; i < 20; i++) {
    const x = 50 + Math.random() * (ARENA.w - 100), y = 50 + Math.random() * (ARENA.h - 100);
    if (naParede(x, y, 30)) continue;
    let d = 1e9;
    sala.jogadores.forEach(o => { if (o !== p && o.vida > 0) d = Math.min(d, Math.hypot(o.x - x, o.y - y)); });
    if (d > dist) { dist = d; melhor = [x, y]; }
  }
  [p.x, p.y] = melhor || [100, 100];
  p.vida = 3; p.morto = 0;
  p.gran ??= 2; p.granT ??= 0; // granadas: começa com 2 e ganha mais com o tempo
  p.ef = {}; p.pulo = 0; p.puloEspera = 0; p.escudo = false; // ef: segundos que faltam de cada poder ou armadilha
}

// lugar livre para um poder ou armadilha, longe dos jogadores e dos outros itens
function lugarLivre(sala) {
  for (let i = 0; i < 200; i++) {
    const x = 60 + Math.random() * (ARENA.w - 120), y = 60 + Math.random() * (ARENA.h - 120);
    if (naParede(x, y, 34)) continue;
    if ([...sala.jogadores.values(), ...sala.itens].some(o => Math.hypot(o.x - x, o.y - y) < 150)) continue;
    return { x, y };
  }
  return { x: ARENA.w / 2, y: 100 };
}

function espalhar(sala, poderes, armadilhas) {
  sala.itens = [];
  const criar = (tipos, quantos, armadilha) => {
    const nomes = Object.keys(tipos);
    for (let i = 0; i < quantos; i++) sala.itens.push({ ...lugarLivre(sala), tipo: nomes[i % nomes.length], armadilha, volta: 0 });
  };
  if (poderes) criar(A.PODERES, 6, false);
  if (armadilhas) criar(A.ARMADILHAS, 6, true);
}

function atirar(sala, p, x, y, ang, som) {
  const fofo = !!p.ef.ursinho, vel = fofo ? 380 : 700; // ursinho sai da ponta da arma, mais devagar para dar para ver
  if (fofo) { x += Math.cos(ang) * 40; y += Math.sin(ang) * 40; }
  sala.disparos.push([p.id, fofo ? 'fofinho' : som, x | 0, y | 0]);
  sala.tiros.push({ x, y, vx: Math.cos(ang) * vel, vy: Math.sin(ang) * vel, dono: p.id, cor: p.cor, r: p.ef.gigante ? 15 : 5, fofo, idade: 0 });
}

// granada: voa e desacelera, quica nas paredes e explode depois do pavio; a explosão pinta quem está perto e não atrás de parede
const GRANADA = { pavio: 1.6, raio: 130, volta: 12, max: 3 };
function lancarGranada(sala, p, ang, dist) {
  if (p.gran <= 0 || p.vida <= 0) return;
  p.gran--;
  const v = Math.max(120, Math.min(560, dist)) / 0.44; // com o atrito abaixo, percorre ~0.44 * v
  sala.granadas.push({ x: p.x, y: p.y, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, dono: p.id, cor: p.cor, pavio: GRANADA.pavio });
  sala.sons.push(['lancou', p.x | 0, p.y | 0]);
}

function explodir(sala, g, manchas) {
  sala.explosoes.push([g.x | 0, g.y | 0, g.cor]);
  for (let i = 0; i < 16; i++) { const a = Math.random() * 7, d = Math.random() * GRANADA.raio; manchas.push([(g.x + Math.cos(a) * d) | 0, (g.y + Math.sin(a) * d) | 0, g.cor]); }
  const autor = sala.jogadores.get(g.dono);
  for (const p of sala.jogadores.values()) {
    const d = Math.hypot(p.x - g.x, p.y - g.y);
    if (p.vida <= 0 || d > GRANADA.raio || !temVisao(g, p)) continue;
    if (sala.extras?.times && autor && p !== autor && p.time === autor.time) continue; // time não se machuca
    if (p.escudo) { p.escudo = false; enviar(p, { t: 'escudo' }); continue; }
    manchas.push([p.x | 0, p.y | 0, g.cor]);
    if (autor) for (const q of new Set([autor, p])) enviar(q, { t: 'acerto', frase: autor.frase, levou: q === p });
    p.vida = Math.max(0, p.vida - (d < 60 ? 2 : 1)); // bem no meio, leva dois
    if (p.vida > 0) continue;
    p.morto = 2;
    if (autor && p !== autor) autor.pontos++;
    else if (autor) autor.pontos = Math.max(0, autor.pontos - 1); // se explodiu sozinho
    todos(sala, { t: 'abate', de: autor ? autor.nome : '', em: p.nome });
  }
}

function moverGranadas(sala, dt, manchas) {
  sala.granadas = sala.granadas.filter(g => {
    for (let i = 0; i < 3; i++) {
      const h = dt / 3;
      if (naParede(g.x + g.vx * h, g.y, 8)) g.vx *= -0.5; else g.x += g.vx * h;
      if (naParede(g.x, g.y + g.vy * h, 8)) g.vy *= -0.5; else g.y += g.vy * h;
    }
    const atrito = Math.exp(-2.2 * dt);
    g.vx *= atrito; g.vy *= atrito;
    if ((g.pavio -= dt) > 0) return true;
    explodir(sala, g, manchas);
    return false;
  });
}

const temVisao = (a, b) => {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 20);
  for (let i = 1; i < n; i++) if (naParede(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n, 5)) return false;
  return true;
};

// drone gira em volta do dono e atira no inimigo mais próximo que ele enxergar
function voarDrone(sala, p, dt) {
  p.giroDrone = (p.giroDrone || 0) + dt * 3;
  const d = { x: p.x + Math.cos(p.giroDrone) * 46, y: p.y + Math.sin(p.giroDrone) * 46 };
  p.drone = d;
  if ((p.recargaDrone = (p.recargaDrone || 0) - dt) > 0) return;
  const alvo = [...sala.jogadores.values()]
    .filter(o => o !== p && o.vida > 0 && Math.hypot(o.x - p.x, o.y - p.y) < 320 && temVisao(d, o))
    .sort((a, b) => Math.hypot(a.x - d.x, a.y - d.y) - Math.hypot(b.x - d.x, b.y - d.y))[0];
  if (!alvo) return;
  p.recargaDrone = 0.7;
  atirar(sala, p, d.x, d.y, Math.atan2(alvo.y - d.y, alvo.x - d.x), 'estalo');
}

function pegarItens(sala, dt) {
  for (const it of sala.itens) {
    if (it.volta > 0) {
      if ((it.volta -= dt) <= 0) Object.assign(it, lugarLivre(sala));
      continue;
    }
    for (const p of sala.jogadores.values()) {
      if (p.vida <= 0 || p.ef.urso || p.ef.banana || Math.hypot(p.x - it.x, p.y - it.y) > (it.armadilha ? 30 : 34)) continue;
      const def = (it.armadilha ? A.ARMADILHAS : A.PODERES)[it.tipo];
      if (it.tipo === 'escudo') p.escudo = true;
      else p.ef[it.tipo] = def.seg;
      if (it.tipo === 'banana') { // escorrega na direção em que vinha
        const i = p.input, dx = (i.d ? 1 : 0) - (i.a ? 1 : 0), dy = (i.s ? 1 : 0) - (i.w ? 1 : 0);
        p.escorrega = dx || dy ? Math.atan2(dy, dx) : i.ang;
      }
      it.volta = it.armadilha ? 12 : 8;
      todos(sala, { t: 'pegou', tipo: it.tipo, armadilha: it.armadilha, id: p.id, nome: p.nome });
      break;
    }
  }
}


const PULO_T = .7; // segundos de um pulo
function tickTinta(sala, dt) {
  sala.granadas ??= []; sala.explosoes ??= []; sala.sons ??= [];
  const contando = sala.espera > 0; // contagem regressiva: ninguém se mexe
  if (contando) sala.espera -= dt;
  else {
    sala.tempo -= dt;
    sala.jogadores.forEach(p => {
      if (p.vida <= 0) { if ((p.morto -= dt) <= 0) nascer(sala, p); return; }
      for (const k in p.ef) if ((p.ef[k] -= dt) <= 0) delete p.ef[k];
      p.recarga -= dt;
      if (p.pulo > 0) { if ((p.pulo += dt) >= PULO_T) { p.pulo = 0; p.puloEspera = .6; } } // pulo: no ar, tiro não acerta
      else { p.puloEspera = Math.max(0, (p.puloEspera || 0) - dt); if (p.input.pulo && p.puloEspera <= 0 && !p.ef.banana && !p.ef.urso) p.pulo = 1e-4; }
      if (p.gran < GRANADA.max && (p.granT += dt) >= GRANADA.volta) { p.gran++; p.granT = 0; }
      if (p.gran >= GRANADA.max) p.granT = 0;
      if (p.ef.drone) voarDrone(sala, p, dt);
      if (p.ef.urso) return; // abraçado: não anda nem atira
      if (p.ef.banana) { // desliza um instante, depois fica no chão até levantar
        if (p.ef.banana > A.ARMADILHAS.banana.seg - 0.6) {
          const x = p.x + Math.cos(p.escorrega) * 260 * dt, y = p.y + Math.sin(p.escorrega) * 260 * dt;
          if (!naParede(x, y, 16)) { p.x = x; p.y = y; }
        }
        return;
      }
      if (p.nivel) BOTS.pensar(sala, p, dt, { naParede, temVisao, arena: ARENA });
      const i = p.input, passo = (p.ef.turbo ? 390 : 240) * dt;
      let dx = (i.d ? 1 : 0) - (i.a ? 1 : 0), dy = (i.s ? 1 : 0) - (i.w ? 1 : 0);
      const n = Math.hypot(dx, dy) || 1;
      dx = dx / n * passo; dy = dy / n * passo;
      if (!naParede(p.x + dx, p.y, 16)) p.x += dx;
      if (!naParede(p.x, p.y + dy, 16)) p.y += dy;
      if (i.gr && !p.grAntes) lancarGranada(sala, p, i.ang, i.dg);
      p.grAntes = i.gr;
      if ((i.tiro || p.ef.rajada) && p.recarga <= 0) {
        p.recarga = p.ef.rajada ? 0.14 : 0.35;
        atirar(sala, p, p.x, p.y, i.ang, p.som);
      }
    });
    pegarItens(sala, dt);
  }

  const manchas = [], disparos = sala.disparos.splice(0);
  if (!contando) moverGranadas(sala, dt, manchas);
  sala.tiros = sala.tiros.filter(t => {
    for (let s = 0; s < 3; s++) { // subpassos para não atravessar
      t.x += t.vx * dt / 3; t.y += t.vy * dt / 3;
      if (naParede(t.x, t.y, 5)) { if (!t.fofo) manchas.push([t.x | 0, t.y | 0, t.cor]); return false; }
      for (const p of sala.jogadores.values()) {
        const autor = sala.jogadores.get(t.dono);
        if (p.id === t.dono || p.vida <= 0 || (p.pulo > PULO_T * .2 && p.pulo < PULO_T * .8) || Math.hypot(p.x - t.x, p.y - t.y) > 16 + t.r) continue;
        if (sala.extras?.times && autor && p.time === autor.time) continue; // o tiro passa pelo colega
        const envolvidos = autor ? [autor, p] : [p];
        if (t.fofo) { envolvidos.forEach(q => enviar(q, { t: 'fofo' })); return false; }
        if (p.escudo) { p.escudo = false; envolvidos.forEach(q => enviar(q, { t: 'escudo' })); return false; }
        manchas.push([t.x | 0, t.y | 0, t.cor]);
        // quem acertou e quem levou ouvem o grito escolhido pelo atirador
        if (autor) for (const q of envolvidos) enviar(q, { t: 'acerto', frase: autor.frase, levou: q === p });
        if (--p.vida === 0) {
          p.morto = 2;
          if (autor) { autor.pontos++; todos(sala, { t: 'abate', de: autor.nome, em: p.nome }); }
        }
        return false;
      }
    }
    return true;
  });

  const decimo = v => Math.ceil(v * 10) / 10;
  todos(sala, {
    t: 'estado', tempo: Math.max(0, sala.tempo), manchas, disparos, sons: sala.sons.splice(0), explosoes: sala.explosoes.splice(0),
    granadas: sala.granadas.map(g => [g.x | 0, g.y | 0, g.cor, +g.pavio.toFixed(2)]),
    espera: Math.max(0, sala.espera), extras: sala.extras,
    itens: sala.itens.filter(i => i.volta <= 0).map(i => [i.x | 0, i.y | 0, i.tipo]),
    tiros: sala.tiros.map(t => [t.x | 0, t.y | 0, t.cor, t.r, t.fofo ? 1 : 0, decimo(t.idade += dt)]),
    jogadores: [...sala.jogadores.values()].map(p => ({
      id: p.id, nome: p.nome, cor: p.cor, time: p.time, x: p.x | 0, y: p.y | 0, ang: p.input.ang, vida: p.vida, pontos: p.pontos,
      gran: p.gran, escudo: p.escudo, ef: Object.fromEntries(Object.entries(p.ef).map(([k, v]) => [k, decimo(v)])),
      drone: p.ef.drone && p.drone ? [p.drone.x | 0, p.drone.y | 0] : null,
      pz: p.pulo > 0 ? +Math.sin(Math.PI * p.pulo / PULO_T).toFixed(2) : 0,
    })),
  });
  if (sala.tempo <= 0) { sala.estado = 'fim'; todos(sala, { t: 'fim' }); lobby(sala); }
}

// ---------- Morro Acima ----------
function proximaFase(sala) {
  sala.fase++;
  sala.semente = Math.random() * 2 ** 32 >>> 0; // morros novos a cada fase
  sala.estado = 'correndo';
  sala.folga = 0;
  sala.inicio = Date.now() + 3000; // contagem regressiva
  sala.limite = sala.inicio + 180000;
  sala.chegadas = [];
  sala.jogadores.forEach(p => { p.fim = false; p.giros = 0; p.salto = 0; });
  lobby(sala);
  sala.jogadores.forEach(p => enviar(p, msgFase(sala)));
  sala.jogadores.forEach(p => { if (p.nivel) BOTS.largar(sala, p); });
}
const msgFase = sala => ({ t: 'fase', i: sala.fase, total: sala.mapas.length, mapa: sala.mapas[sala.fase], semente: sala.semente, espera: Math.max(0, sala.inicio - Date.now()) });

function encerrarFase(sala) {
  const ranking = sala.chegadas.map((c, i) => {
    const p = sala.jogadores.get(c.id);
    if (p) { p.pontos += Math.max(1, 10 - i * 2); p.creditos += i === 0 ? 2 : 1; }
    return c;
  });
  sala.jogadores.forEach(p => { if (!sala.chegadas.some(c => c.id === p.id)) ranking.push({ id: p.id, nome: p.nome, tempo: null }); });
  // prêmios de manobra: quem mais girou e quem saltou mais alto ganham 1 upgrade extra
  const premios = [];
  const premiar = (campo, texto) => {
    const [p] = [...sala.jogadores.values()].filter(j => j[campo] > 0).sort((a, b) => b[campo] - a[campo]);
    if (p) { p.creditos++; premios.push(texto(p)); }
  };
  premiar('giros', p => `🌀 Rei do giro: ${p.nome} (${p.giros})`);
  premiar('salto', p => `🚀 Salto mais alto: ${p.nome} (${p.salto.toFixed(1)} m)`);
  sala.estado = sala.fase + 1 >= sala.mapas.length ? 'fim' : 'resultado';
  sala.oficinaAte = Date.now() + OFICINA_S * 1000;
  sala.jogadores.forEach(p => {
    p.pronto = !!p.nivel; // bots estão sempre prontos e já gastam os upgrades
    const itens = Object.keys(F.UPGRADES);
    while (p.nivel && p.creditos > 0) { const k = itens[Math.random() * itens.length | 0]; p.creditos--; p.up[k] = Math.min(F.MAX_NIVEL, (p.up[k] || 0) + 1); }
  });
  todos(sala, { t: 'resultado', ranking, premios, oficina: OFICINA_S });
  lobby(sala);
}

function checarFase(sala) {
  // próxima fase quando todos estão prontos ou o tempo acaba (quem entrou agora não trava: pronto indefinido)
  if (sala.estado === 'resultado' && (Date.now() >= sala.oficinaAte || [...sala.jogadores.values()].every(p => p.pronto !== false))) return proximaFase(sala);
  if (sala.estado !== 'correndo') return;
  if (Date.now() > sala.limite || [...sala.jogadores.values()].every(p => p.fim)) encerrarFase(sala);
}

function chegar(sala, p) {
  p.fim = true;
  sala.chegadas.push({ id: p.id, nome: p.nome, tempo: (Date.now() - sala.inicio) / 1000, hora: Date.now() });
  if (sala.chegadas.length === 1) sala.limite = Math.min(sala.limite, Date.now() + 75000);
  todos(sala, { t: 'chegada', lista: sala.chegadas, resta: (sala.limite - Date.now()) / 1000 });
}

function correrBots(sala, dt) {
  if (sala.estado !== 'correndo' || Date.now() < sala.inicio) return;
  const todosJogadores = [...sala.jogadores.values()];
  // quem treina não precisa esperar os bots: 15s depois do último humano a fase fecha
  if (todosJogadores.every(p => p.nivel || p.fim)) sala.limite = Math.min(sala.limite, sala.folga ||= Date.now() + 15000);
  for (const p of todosJogadores) {
    if (!p.nivel || p.fim) continue;
    const chegou = BOTS.dirigir(p, dt);
    todos(sala, BOTS.posicao(p));
    if (chegou) chegar(sala, p);
  }
}

// troca os bots da sala pelos pedidos pelo dono
function montarBots(sala, quantos, nivel) {
  sala.jogadores.forEach(p => { if (p.nivel) sala.jogadores.delete(p.id); });
  const n = Number.isInteger(quantos) ? Math.max(0, Math.min(BOTS.NOMES.length, quantos)) : 0;
  const veiculos = Object.keys(F.VEICULOS);
  for (let i = 0; i < n; i++) {
    const p = novoJogador({ readyState: 0 });
    p.nivel = Object.hasOwn(BOTS.NIVEIS, nivel) ? nivel : 'medio';
    p.nome = '🤖 ' + BOTS.NOMES[i];
    p.cor = corLivre(sala);
    p.veiculo = sala.fixo || veiculos[Math.random() * veiculos.length | 0];
    p.input = { ang: 0 };
    sala.jogadores.set(p.id, p);
  }
}

// endereço na rede local, para o convite funcionar mesmo se o dono abriu por "localhost"
function enderecoRede() {
  const ips = Object.values(os.networkInterfaces()).flat().filter(i => i.family === 'IPv4' && !i.internal).map(i => i.address);
  const ip = ips.find(i => i.startsWith('192.168.')) || ips.find(i => i.startsWith('10.')) || ips[0];
  return ip ? `http://${ip}:${PORT}` : '';
}

// ---------- conexões ----------
// fim de partida: cada pessoa (bots não) entra no ranking do jogo com os pontos que fez
function fechar(sala) {
  sala.registrado = true;
  if (sala.semRanking) return; // partida em equipe não entra no top
  const antes = Ranking.top(sala.jogo)[0] || null, meus = [];
  sala.jogadores.forEach(p => {
    if (p.nivel || !(p.pontos > 0)) return;
    meus.push({ id: p.id, nome: p.nome, pontos: p.pontos, ...Ranking.registrar(sala.jogo, p.nome, p.pontos) });
  });
  if (meus.length) todos(sala, { t: 'ranking', jogo: sala.jogo, top: Ranking.top(sala.jogo), antes, meus });
}

function comecar(sala, m) {
  sala.registrado = false;
  montarBots(sala, m.bots, m.nivel);
  sala.jogadores.forEach(p => { p.pontos = 0; p.creditos = 0; p.up = {}; p.gran = 2; p.granT = 0; });
  if (sala.jogo === 'tinta') {
    sala.estado = 'jogando';
    sala.tempo = [2, 3, 5].includes(m.minutos) ? m.minutos * 60 : 180;
    sala.tiros = [];
    sala.disparos = []; sala.granadas = []; sala.explosoes = []; sala.sons = [];
    sala.itens = [];
    sala.extras = { poderes: !!m.poderes, armadilhas: !!m.armadilhas, times: !!m.times };
    [...sala.jogadores.values()].forEach((p, i) => { // times: azul e vermelho, em ordem alternada
      p.corSolo ||= p.cor;
      if (sala.extras.times) { p.time = i % 2; p.cor = p.time ? '#e6194b' : '#4363d8'; } else p.cor = p.corSolo;
    });
    sala.espera = m.poderes || m.armadilhas ? 12 : 3; // tempo maior para ler a explicação
    sala.jogadores.forEach(p => nascer(sala, p));
    espalhar(sala, sala.extras.poderes, sala.extras.armadilhas);
    lobby(sala);
  } else if (sala.jogo === 'queimada') {
    if (sala.jogadores.size < 2) montarBots(sala, 1, m.nivel); // sozinho não tem jogo
    Q.comecar(sala, m);
    lobby(sala);
  } else if (sala.jogo === 'baloes') {
    B.comecar(sala, m);
    lobby(sala);
  } else if (sala.jogo === 'ar') {
    if (sala.jogadores.size < 2) montarBots(sala, 1, m.nivel);
    Ar.comecar(sala, m);
    lobby(sala);
  } else if (sala.jogo === 'barco') {
    if (sala.jogadores.size < 2) montarBots(sala, 1, m.nivel);
    Barco.comecar(sala, m);
    lobby(sala);
  } else if (sala.jogo === 'pernilongo') {
    const humanos = [...sala.jogadores.values()].filter(p => !p.nivel).length;
    montarBots(sala, Math.max(m.bots | 0, 4 - humanos), m.nivel); // precisa de pelo menos 4 pessoas para ter ladrões e seguranças
    Pernilongo.comecar(sala, m);
    lobby(sala);
  } else if (sala.jogo === 'canhao') {
    if (sala.jogadores.size < 2) montarBots(sala, 2, m.nivel);
    Canhao.comecar(sala, m);
    lobby(sala);
  } else if (sala.jogo === 'mundo') {
    const humanos = [...sala.jogadores.values()].filter(p => !p.nivel).length;
    montarBots(sala, Math.max(m.bots | 0, 4 - humanos), m.nivel); // corrida com menos de 4 fica sem graça
    Mundo.comecar(sala, m);
    lobby(sala);
  } else if (sala.jogo === 'guerra') {
    if (sala.jogadores.size < 2) montarBots(sala, 2, m.nivel);
    Guerra.comecar(sala, m);
    lobby(sala);
  } else if (sala.jogo === 'macaco') {
    if (sala.jogadores.size < 2) montarBots(sala, 1, m.nivel);
    Macaco.comecar(sala, m);
    lobby(sala);
  } else if (sala.jogo === 'luta') {
    if (sala.jogadores.size < 2) montarBots(sala, 1, m.nivel);
    Luta.comecar(sala, m);
    lobby(sala);
  } else if (sala.jogo === 'robos') {
    if (sala.jogadores.size < 2) montarBots(sala, 1, m.nivel); // batalha precisa de adversário
    Robos.comecar(sala, m);
    lobby(sala);
  } else {
    const mapas = Array.isArray(m.mapas) ? m.mapas.filter(k => Object.hasOwn(F.MAPAS, k)).slice(0, 12) : [];
    if (!mapas.length) return;
    sala.mapas = mapas;
    sala.fase = -1;
    proximaFase(sala);
  }
}

let proximoId = 1;
const novoJogador = ws => ({ ws, id: proximoId++, pontos: 0, creditos: 0, up: {}, veiculo: 'jipe', som: 'classico', frase: 'vacilou', giros: 0, salto: 0, ultimaManobra: 0, vida: 0, morto: 0, ef: {}, recarga: 0, x: 0, y: 0, input: { ang: 0 } });
function corLivre(sala) {
  const usadas = new Set([...sala.jogadores.values()].map(o => o.cor));
  return CORES.find(c => !usadas.has(c)) || CORES[sala.jogadores.size % CORES.length];
}
const wss = new WebSocketServer({ server, maxPayload: 2048 });
wss.on('connection', ws => {
  const p = novoJogador(ws);
  let sala = null;

  ws.on('message', data => {
    let m;
    try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m !== 'object') return;

    if (!sala) {
      if (m.t !== 'criar' && m.t !== 'entrar') return;
      if (!String(m.nome || '').trim()) return enviar(p, { t: 'erro', msg: 'Escolha um nome antes de jogar' });
      let s;
      if (m.t === 'criar') {
        let codigo;
        do codigo = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random() * 24 | 0]).join('');
        while (salas.has(codigo));
        const jogo = TODOS.includes(m.jogo) ? m.jogo : 'tinta';
        if (!ATIVOS.includes(jogo)) return enviar(p, { t: 'erro', msg: 'Esse jogo não está disponível neste servidor' });
        s = { codigo, jogo, estado: 'lobby', publica: m.publica === true, dono: p.id, jogadores: new Map(), tiros: [], disparos: [], itens: [] };
        salas.set(codigo, s);
      } else {
        s = salas.get(String(m.codigo || '').toUpperCase());
        if (!s) return enviar(p, { t: 'erro', msg: 'Sala não encontrada' });
        if (s.jogadores.size >= 32) return enviar(p, { t: 'erro', msg: 'Sala cheia' });
      }
      sala = s;
      p.nome = String(m.nome).trim().slice(0, 14);
      p.cor = corLivre(sala);
      p.time = Q.menorTime(sala);
      sala.jogadores.set(p.id, p);
      enviar(p, { t: 'oi', id: p.id, arena: { queimada: Q.QUADRA, baloes: B.CEU, robos: M.ARENA, luta: Luta.ARENA, ar: Ar.ARENA, barco: Barco.ARENA, guerra: Guerra.ARENA, pernilongo: Pernilongo.ARENA, mundo: Mundo.ARENA, canhao: Canhao.ARENA }[sala.jogo] || ARENA, paredes: PAREDES, rede: enderecoRede() });
      if (sala.jogo === 'queimada' && sala.estado === 'jogando') Q.entrar(sala, p);
      if (sala.jogo === 'tinta' && sala.estado === 'jogando') nascer(sala, p);
      lobby(sala);
      if (sala.estado === 'correndo') enviar(p, msgFase(sala));
      return;
    }

    const dono = sala.dono === p.id;
    if (m.t === 'nomesTimes' && dono && Array.isArray(m.v)) { // dono escolhe o nome dos dois times (queimada e tinta em times)
      sala.nomesTimes = [0, 1].map(i => String(m.v[i] || '').trim().slice(0, 14) || ['Azul', 'Vermelho'][i]);
      lobby(sala);
    } else if (m.t === 'comecar' && dono && (sala.estado === 'lobby' || sala.estado === 'fim')) comecar(sala, m);
    else if (m.t === 'input' && sala.estado === 'jogando') {
      p.input = { w: !!m.w, a: !!m.a, s: !!m.s, d: !!m.d, pulo: !!m.pulo, tiro: !!m.tiro, pega: !!m.pega, freio: !!m.freio, voa: !!m.voa, gr: !!m.gr, dg: Number.isFinite(m.dg) ? m.dg : 400, mx: Number.isFinite(m.mx) ? Math.max(-1, Math.min(1, m.mx)) : undefined, my: Number.isFinite(m.my) ? Math.max(-1, Math.min(1, m.my)) : undefined, forca: Number.isFinite(m.forca) ? Math.max(0, Math.min(1, m.forca)) : null, ang: Number.isFinite(m.ang) ? m.ang : 0 };
    } else if (m.t === 'estilo') {
      const nome = v => typeof v === 'string' && /^[a-z]{1,12}$/.test(v); // o cliente ignora nomes que não conhece
      if (nome(m.som)) p.som = m.som;
      if (nome(m.frase)) p.frase = m.frase;
    } else if (sala.jogo === 'canhao') {
      Canhao.mensagem(sala, p, m);
    } else if (sala.jogo === 'pernilongo') {
      Pernilongo.mensagem(sala, p, m);
    } else if (sala.jogo === 'guerra') {
      Guerra.mensagem(sala, p, m, msg => todos(sala, msg));
    } else if (sala.jogo === 'robos') {
      Robos.mensagem(sala, p, m);
    } else if (sala.jogo === 'luta') {
      if (m.t === 'tec') Luta.tecla(sala, p, m.k, m.v);
      else if (m.t === 'torcida') Luta.torcer(sala, p, m.e);
      else if (m.t === 'aposta') Luta.apostar(sala, p, m.em);
    } else if (sala.jogo === 'baloes') {
      if (m.t === 'flecha' && Number.isFinite(m.ang) && Number.isFinite(m.forca)) B.atirar(sala, p, m.ang, m.forca);
      else if (m.t === 'mov' && (m.dir === -1 || m.dir === 0 || m.dir === 1)) p.dir = m.dir;
    } else if (sala.jogo === 'queimada' && sala.estado !== 'jogando') {
      if (m.t === 'time' && (m.v === 0 || m.v === 1)) { p.time = m.v; lobby(sala); }
      else if (m.t === 'sortear' && dono) {
        [...sala.jogadores.values()].filter(o => !o.nivel).map(o => [Math.random(), o]).sort((a, b) => a[0] - b[0]).forEach(([, o], i) => { o.time = i % 2; });
        lobby(sala);
      }
    } else if (sala.jogo === 'corrida') {
      if (m.t === 'pos' && sala.estado === 'correndo' && [m.x, m.y, m.a].every(Number.isFinite)) {
        sala.jogadores.forEach(o => { if (o !== p) enviar(o, { t: 'pos', id: p.id, x: m.x, y: m.y, a: m.a, f: !!m.f }); });
      } else if ((m.t === 'chegou' || m.t === 'parou') && sala.estado === 'correndo' && !p.fim && Date.now() > sala.inicio) {
        if (m.t === 'chegou') chegar(sala, p);
        else p.fim = true;
        checarFase(sala);
      } else if (m.t === 'up' && Object.hasOwn(F.UPGRADES, m.item) && p.creditos > 0 && (p.up[m.item] || 0) < F.MAX_NIVEL) {
        p.creditos--;
        p.up[m.item] = (p.up[m.item] || 0) + 1;
        lobby(sala);
      } else if (m.t === 'pronto' && sala.estado === 'resultado') {
        p.pronto = true;
        lobby(sala);
        checarFase(sala);
      } else if (m.t === 'fixar' && dono && sala.estado !== 'correndo' && (m.v === '' || Object.hasOwn(F.VEICULOS, m.v))) {
        sala.fixo = m.v;
        if (m.v) sala.jogadores.forEach(o => { o.veiculo = m.v; });
        lobby(sala);
      } else if (m.t === 'veiculo' && !sala.fixo && Object.hasOwn(F.VEICULOS, m.v) && sala.estado !== 'correndo') {
        p.veiculo = m.v;
        lobby(sala);
      } else if (m.t === 'manobra' && sala.estado === 'correndo' && !p.fim && Date.now() - p.ultimaManobra > 500) {
        const giros = Number.isInteger(m.giros) ? Math.max(0, Math.min(3, m.giros)) : 0;
        const alto = Number.isFinite(m.altura) && m.altura >= F.SALTO_ALTO ? Math.min(50, m.altura) : 0;
        p.ultimaManobra = Date.now();
        p.giros += giros;
        p.salto = Math.max(p.salto, alto);
        p.pontos += 2 * giros + (alto ? 1 : 0);
      }
    }
  });

  ws.on('close', () => {
    if (!sala) return;
    sala.jogadores.delete(p.id);
    const humano = [...sala.jogadores.values()].find(o => !o.nivel);
    if (!humano) return salas.delete(sala.codigo); // só sobraram bots
    if (sala.dono === p.id) sala.dono = humano.id;
    lobby(sala);
    checarFase(sala);
  });
});

let antes = Date.now();
if (require.main === module) setInterval(() => {
  const agora = Date.now(), dt = Math.min(0.1, (agora - antes) / 1000);
  antes = agora;
  salas.forEach(sala => {
    if (sala.estado === 'fim' && !sala.registrado) fechar(sala);
    if (sala.jogo === 'tinta' && sala.estado === 'jogando') tickTinta(sala, dt);
    else if (REGRAS[sala.jogo] && sala.estado === 'jogando') {
      REGRAS[sala.jogo].tick(sala, dt, msg => todos(sala, msg), enviar);
      if (sala.estado === 'fim') lobby(sala);
    } else { correrBots(sala, dt); checarFase(sala); }
  });
}, 1000 / 30);

if (require.main !== module) module.exports = { tickTinta, nascer, comecar, fechar, ARENA, A };
else server.listen(PORT, () => {
  console.log(`Aberto em http://localhost:${PORT}`);
  Object.values(os.networkInterfaces()).flat()
    .filter(i => i.family === 'IPv4' && !i.internal)
    .forEach(i => console.log(`Na rede:  http://${i.address}:${PORT}`));
});
