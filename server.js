const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { WebSocketServer } = require('ws');
const F = require('./public/fisica.js');

const PORT = process.env.PORT || 3000;
const OFICINA_S = Number(process.env.OFICINA_S) || 30; // tempo para upgrade entre fases
const ARQUIVOS = { '/': 'index.html', '/fisica.js': 'fisica.js', '/paintball.js': 'paintball.js', '/corrida.js': 'corrida.js' };

const server = http.createServer((req, res) => {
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
const publico = p => ({ id: p.id, nome: p.nome, cor: p.cor, veiculo: p.veiculo, pontos: p.pontos, up: p.up, creditos: p.creditos });
const lobby = sala => todos(sala, {
  t: 'sala', codigo: sala.codigo, jogo: sala.jogo, estado: sala.estado, dono: sala.dono,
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
}

function tickTinta(sala, dt) {
  sala.tempo -= dt;
  sala.jogadores.forEach(p => {
    if (p.vida <= 0) { if ((p.morto -= dt) <= 0) nascer(sala, p); return; }
    const i = p.input;
    let dx = (i.d ? 1 : 0) - (i.a ? 1 : 0), dy = (i.s ? 1 : 0) - (i.w ? 1 : 0);
    const n = Math.hypot(dx, dy) || 1;
    dx = dx / n * 240 * dt; dy = dy / n * 240 * dt;
    if (!naParede(p.x + dx, p.y, 16)) p.x += dx;
    if (!naParede(p.x, p.y + dy, 16)) p.y += dy;
    p.recarga -= dt;
    if (i.tiro && p.recarga <= 0) {
      p.recarga = 0.35;
      sala.tiros.push({ x: p.x, y: p.y, vx: Math.cos(i.ang) * 700, vy: Math.sin(i.ang) * 700, dono: p.id, cor: p.cor });
    }
  });

  const manchas = [];
  sala.tiros = sala.tiros.filter(t => {
    for (let s = 0; s < 3; s++) { // subpassos para não atravessar
      t.x += t.vx * dt / 3; t.y += t.vy * dt / 3;
      if (naParede(t.x, t.y, 5)) { manchas.push([t.x | 0, t.y | 0, t.cor]); return false; }
      for (const p of sala.jogadores.values()) {
        if (p.id === t.dono || p.vida <= 0 || Math.hypot(p.x - t.x, p.y - t.y) > 21) continue;
        manchas.push([t.x | 0, t.y | 0, t.cor]);
        if (--p.vida === 0) {
          p.morto = 2;
          const autor = sala.jogadores.get(t.dono);
          if (autor) { autor.pontos++; todos(sala, { t: 'abate', de: autor.nome, em: p.nome }); }
        }
        return false;
      }
    }
    return true;
  });

  todos(sala, {
    t: 'estado', tempo: Math.max(0, sala.tempo), manchas,
    tiros: sala.tiros.map(t => [t.x | 0, t.y | 0, t.cor]),
    jogadores: [...sala.jogadores.values()].map(p => ({ id: p.id, nome: p.nome, cor: p.cor, x: p.x | 0, y: p.y | 0, ang: p.input.ang, vida: p.vida, pontos: p.pontos })),
  });
  if (sala.tempo <= 0) { sala.estado = 'fim'; todos(sala, { t: 'fim' }); lobby(sala); }
}

// ---------- Morro Acima ----------
function proximaFase(sala) {
  sala.fase++;
  sala.semente = Math.random() * 2 ** 32 >>> 0; // morros novos a cada fase
  sala.estado = 'correndo';
  sala.inicio = Date.now() + 3000; // contagem regressiva
  sala.limite = sala.inicio + 150000;
  sala.chegadas = [];
  sala.jogadores.forEach(p => { p.fim = false; p.giros = 0; p.salto = 0; });
  lobby(sala);
  sala.jogadores.forEach(p => enviar(p, msgFase(sala)));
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
  todos(sala, { t: 'resultado', ranking, premios, oficina: OFICINA_S });
  lobby(sala);
}

function checarFase(sala) {
  if (sala.estado === 'resultado' && Date.now() >= sala.oficinaAte) return proximaFase(sala);
  if (sala.estado !== 'correndo') return;
  if (Date.now() > sala.limite || [...sala.jogadores.values()].every(p => p.fim)) encerrarFase(sala);
}

// ---------- conexões ----------
function comecar(sala, m) {
  sala.jogadores.forEach(p => { p.pontos = 0; p.creditos = 0; p.up = {}; });
  if (sala.jogo === 'tinta') {
    sala.estado = 'jogando';
    sala.tempo = [2, 3, 5].includes(m.minutos) ? m.minutos * 60 : 180;
    sala.tiros = [];
    sala.jogadores.forEach(p => nascer(sala, p));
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
const wss = new WebSocketServer({ server, maxPayload: 2048 });
wss.on('connection', ws => {
  const p = { ws, id: proximoId++, pontos: 0, creditos: 0, up: {}, veiculo: 'jipe', giros: 0, salto: 0, ultimaManobra: 0, vida: 0, morto: 0, recarga: 0, x: 0, y: 0, input: { ang: 0 } };
  let sala = null;

  ws.on('message', data => {
    let m;
    try { m = JSON.parse(data); } catch { return; }
    if (!m || typeof m !== 'object') return;

    if (!sala) {
      if (m.t !== 'criar' && m.t !== 'entrar') return;
      let s;
      if (m.t === 'criar') {
        let codigo;
        do codigo = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.random() * 24 | 0]).join('');
        while (salas.has(codigo));
        s = { codigo, jogo: m.jogo === 'corrida' ? 'corrida' : 'tinta', estado: 'lobby', dono: p.id, jogadores: new Map(), tiros: [] };
        salas.set(codigo, s);
      } else {
        s = salas.get(String(m.codigo || '').toUpperCase());
        if (!s) return enviar(p, { t: 'erro', msg: 'Sala não encontrada' });
        if (s.jogadores.size >= 32) return enviar(p, { t: 'erro', msg: 'Sala cheia' });
      }
      sala = s;
      p.nome = String(m.nome || '').trim().slice(0, 14) || 'Jogador ' + p.id;
      const usadas = new Set([...sala.jogadores.values()].map(o => o.cor));
      p.cor = CORES.find(c => !usadas.has(c)) || CORES[p.id % CORES.length];
      sala.jogadores.set(p.id, p);
      enviar(p, { t: 'oi', id: p.id, arena: ARENA, paredes: PAREDES });
      if (sala.jogo === 'tinta' && sala.estado === 'jogando') nascer(sala, p);
      lobby(sala);
      if (sala.estado === 'correndo') enviar(p, msgFase(sala));
      return;
    }

    const dono = sala.dono === p.id;
    if (m.t === 'comecar' && dono && (sala.estado === 'lobby' || sala.estado === 'fim')) comecar(sala, m);
    else if (m.t === 'input' && sala.estado === 'jogando') {
      p.input = { w: !!m.w, a: !!m.a, s: !!m.s, d: !!m.d, tiro: !!m.tiro, ang: Number.isFinite(m.ang) ? m.ang : 0 };
    } else if (sala.jogo === 'corrida') {
      if (m.t === 'pos' && sala.estado === 'correndo' && [m.x, m.y, m.a].every(Number.isFinite)) {
        sala.jogadores.forEach(o => { if (o !== p) enviar(o, { t: 'pos', id: p.id, x: m.x, y: m.y, a: m.a }); });
      } else if ((m.t === 'chegou' || m.t === 'parou') && sala.estado === 'correndo' && !p.fim && Date.now() > sala.inicio) {
        p.fim = true;
        if (m.t === 'chegou') {
          sala.chegadas.push({ id: p.id, nome: p.nome, tempo: (Date.now() - sala.inicio) / 1000, hora: Date.now() });
          if (sala.chegadas.length === 1) sala.limite = Math.min(sala.limite, Date.now() + 60000);
          todos(sala, { t: 'chegada', lista: sala.chegadas, resta: (sala.limite - Date.now()) / 1000 });
        }
        checarFase(sala);
      } else if (m.t === 'up' && Object.hasOwn(F.UPGRADES, m.item) && p.creditos > 0 && (p.up[m.item] || 0) < F.MAX_NIVEL) {
        p.creditos--;
        p.up[m.item] = (p.up[m.item] || 0) + 1;
        lobby(sala);
      } else if (m.t === 'veiculo' && Object.hasOwn(F.VEICULOS, m.v) && sala.estado !== 'correndo') {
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
    if (!sala.jogadores.size) return salas.delete(sala.codigo);
    if (sala.dono === p.id) sala.dono = sala.jogadores.keys().next().value;
    lobby(sala);
    checarFase(sala);
  });
});

let antes = Date.now();
setInterval(() => {
  const agora = Date.now(), dt = Math.min(0.1, (agora - antes) / 1000);
  antes = agora;
  salas.forEach(sala => {
    if (sala.jogo === 'tinta' && sala.estado === 'jogando') tickTinta(sala, dt);
    else checarFase(sala);
  });
}, 1000 / 30);

server.listen(PORT, () => {
  console.log(`Aberto em http://localhost:${PORT}`);
  Object.values(os.networkInterfaces()).flat()
    .filter(i => i.family === 'IPv4' && !i.internal)
    .forEach(i => console.log(`Na rede:  http://${i.address}:${PORT}`));
});
