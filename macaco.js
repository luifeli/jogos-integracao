// Regras da Corrida da Banana (roda no servidor): todos os macacos sobem a árvore atrás de uma banana lá no topo.
// Quem está com a banana ganha 1 ponto por segundo. Os outros dão porrada nele (a banana cai e a briga recomeça).
// Cocos caem do céu, mais atrás de quem está com a banana. Ninguém morre: cair só faz perder tempo.
const W = 1200, N_PLAT = 16, ESP = 150, TOPO = 250;
const CHAO_Y = TOPO + N_PLAT * ESP, H = CHAO_Y + 80;
const G = 2200, VEL = 280, PULO = 920, PULO_COM_BANANA = 860, ESPERA_S = 4;
const PODERES = ['casca', 'coco', 'mola', 'grito', 'escudo'];
const ESCUDO_S = 5;
const MOLA_S = 6, PULO_MOLA = 1300;
const Hum = require('./humano.js');
const NIVEIS = { facil: { cada: .6, erra: .38 }, medio: { cada: .32, erra: .14 }, dificil: { cada: .12, erra: .02 } };
const ACERTA = { facil: .45, medio: .8, dificil: 1 }; // chance de dar a porrada quando está ao alcance do dono

// a árvore é sempre a mesma (gerador fixo), assim todo mundo vê o mesmo caminho
const PLAT = (() => {
  let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const l = []; let cx = 600;
  for (let k = 0; k < N_PLAT; k++) {
    const topo = k === N_PLAT - 1, w = topo ? 380 : 200 + rnd() * 70;
    cx = topo ? 600 : Math.max(w / 2 + 20, Math.min(W - w / 2 - 20, cx + (rnd() * 2 - 1) * 300));
    l.push({ x0: cx - w / 2, x1: cx + w / 2, y: CHAO_Y - (k + 1) * ESP });
  }
  return l;
})();
const SOLO = { x0: -60, x1: W + 60, y: CHAO_Y };
const TODAS = [SOLO, ...PLAT];

// m: { segundos: 45|60|90|120|180 }
function comecar(sala, m) {
  sala.estado = 'jogando';
  sala.duracao = [45, 60, 90, 120, 180].includes(m.segundos) ? m.segundos : 120;
  sala.tempo = sala.duracao; sala.espera = ESPERA_S;
  sala.banana = { x: 600, y: TOPO - 34, vx: 0, vy: 0, dono: 0, trava: 0 };
  sala.cocos = []; sala.proximoCoco = 5; sala.ev = [];
  sala.caixas = []; sala.cascas = []; sala.tiros = []; sala.proximaCaixa = 3;
  const lista = [...sala.jogadores.values()];
  lista.forEach((p, i) => {
    p.pontos = 0; p.seg = 0; p.roubos = 0; p.input = {};
    p.mk = { x: W * (i + 1) / (lista.length + 1), y: CHAO_Y, vx: 0, vy: 0, f: 1, chao: true, stun: 0, cd: 0, atq: 0, dropT: 0, tiroAnt: false, pegaAnt: false, poder: '', mola: 0, escudo: 0 };
  });
}

const dono = sala => sala.banana.dono && sala.jogadores.get(sala.banana.dono);

function soltarBanana(sala, p, f) {
  const b = sala.banana;
  b.dono = 0; b.x = p.mk.x; b.y = p.mk.y - 50; b.vx = f * 200; b.vy = -520; b.trava = .8;
}

// derruba a banana de quem foi atingido (se for o dono dela) e dá os 2 pontos de roubo ao autor
function atingir(sala, autor, o, vx, vy, stun) {
  const m = o.mk;
  if (m.escudo > 0) { sala.ev.push(['bloqueou', o.id, m.x | 0, m.y - 50 | 0]); return; } // escudo: nada acontece
  m.vx = vx; m.vy = vy; m.chao = false; m.stun = stun;
  if (sala.banana.dono === o.id) { soltarBanana(sala, o, vx > 0 ? 1 : -1); if (autor && autor !== o) { autor.roubos++; sala.ev.push(['roubo', autor.id, o.id, m.x | 0, m.y - 50 | 0]); } }
}

function usarPoder(sala, p) {
  const m = p.mk, que = m.poder;
  m.poder = '';
  sala.ev.push(['poder', p.id, que, m.x | 0, m.y - 40 | 0]);
  if (que === 'casca') sala.cascas.push({ x: m.x - m.f * 24, y: m.y, dono: p.id, arma: .6, vida: 25 });
  else if (que === 'coco') sala.tiros.push({ x: m.x + m.f * 30, y: m.y - 26, vx: m.f * 700, dono: p.id, vida: 1.1 });
  else if (que === 'mola') m.mola = MOLA_S;
  else if (que === 'escudo') m.escudo = ESCUDO_S;
  else if (que === 'grito') {
    for (const o of sala.jogadores.values()) {
      if (o === p || !o.mk) continue;
      const dx = o.mk.x - m.x, dy = o.mk.y - m.y;
      if (Math.hypot(dx, dy) > 280) continue;
      atingir(sala, p, o, (dx >= 0 ? 1 : -1) * 640, -520, .6);
    }
  }
}

function bater(sala, p) {
  const m = p.mk;
  m.cd = .55; m.atq = .22;
  sala.ev.push(['bate', p.id]);
  for (const o of sala.jogadores.values()) {
    if (o === p || !o.mk) continue;
    const dx = (o.mk.x - m.x) * m.f;
    if (dx < -14 || dx > 85 || Math.abs(o.mk.y - m.y) > 60) continue;
    sala.ev.push(['soco', o.mk.x | 0, o.mk.y - 24 | 0]);
    atingir(sala, p, o, m.f * 560, -430, .65);
  }
}

function moverMacaco(sala, p, dt) {
  const m = p.mk, i = p.input || {}, leva = sala.banana.dono === p.id;
  m.stun -= dt; m.cd -= dt; m.atq -= dt; m.dropT -= dt; m.mola -= dt; m.escudo -= dt;
  if (m.stun <= 0) {
    const dir = (i.d ? 1 : 0) - (i.a ? 1 : 0);
    m.vx += (dir * VEL - m.vx) * Math.min(1, dt * 14);
    if (dir) m.f = dir;
    if (i.w && m.chao) { m.vy = -(m.mola > 0 ? PULO_MOLA : leva ? PULO_COM_BANANA : PULO); m.chao = false; }
    if (i.s && m.chao) m.dropT = .25; // desce atravessando o galho
    if (i.tiro && !m.tiroAnt && m.cd <= 0) bater(sala, p);
    if (i.pega && !m.pegaAnt && m.poder) usarPoder(sala, p);
  } else m.vx -= m.vx * Math.min(1, 3 * dt);
  m.tiroAnt = !!i.tiro; m.pegaAnt = !!i.pega;
  m.vy = Math.min(1100, m.vy + G * dt);
  const yAntes = m.y;
  m.x = Math.max(20, Math.min(W - 20, m.x + m.vx * dt)); m.y += m.vy * dt;
  m.chao = false;
  if (m.vy >= 0 && m.dropT <= 0) {
    for (const pl of TODAS) if (yAntes <= pl.y + 1 && m.y >= pl.y && m.x >= pl.x0 - 8 && m.x <= pl.x1 + 8) { m.y = pl.y; m.vy = 0; m.chao = true; break; }
  }
}

function moverBanana(sala, dt) {
  const b = sala.banana;
  b.trava -= dt;
  const d = dono(sala);
  if (d) { b.x = d.mk.x; b.y = d.mk.y - 52; return; }
  b.vy += G * .7 * dt; b.vx -= b.vx * Math.min(1, 1.5 * dt);
  const yAntes = b.y;
  b.x = Math.max(20, Math.min(W - 20, b.x + b.vx * dt)); b.y += b.vy * dt;
  if (b.vy >= 0) for (const pl of TODAS) if (yAntes <= pl.y - 10 && b.y >= pl.y - 10 && b.x >= pl.x0 && b.x <= pl.x1) { b.y = pl.y - 10; b.vy = 0; b.vx = 0; break; }
  if (b.y >= CHAO_Y - 12 && b.trava <= 0) { Object.assign(b, { x: 600, y: TOPO - 34, vx: 0, vy: 0, trava: 0 }); sala.ev.push(['volta']); } // caiu no chão: volta para o topo
  if (b.trava <= 0) {
    for (const p of sala.jogadores.values()) {
      if (!p.mk || p.mk.stun > 0) continue;
      if (Math.hypot(p.mk.x - b.x, p.mk.y - 22 - b.y) < 38) { b.dono = p.id; sala.ev.push(['pega', p.id, p.mk.x | 0, p.mk.y - 60 | 0]); break; }
    }
  }
}

function itens(sala, dt) {
  if ((sala.proximaCaixa -= dt) <= 0) {
    sala.proximaCaixa = 5;
    if (sala.caixas.length < 4) { const g = PLAT[Math.random() * PLAT.length | 0]; sala.caixas.push({ x: g.x0 + 30 + Math.random() * (g.x1 - g.x0 - 60), y: g.y - 20 }); }
  }
  for (const p of sala.jogadores.values()) {
    const m = p.mk;
    if (!m || m.stun > 0) continue;
    // caixa surpresa: um poder por vez
    if (!m.poder) {
      const i = sala.caixas.findIndex(c => Math.hypot(c.x - m.x, c.y - (m.y - 22)) < 36);
      if (i >= 0) { sala.caixas.splice(i, 1); m.poder = PODERES[Math.random() * PODERES.length | 0]; sala.ev.push(['caixa', p.id, m.poder, m.x | 0, m.y - 60 | 0]); }
    }
    // casca de banana: quem pisa escorrega e despenca do galho
    const c = sala.cascas.findIndex(c => c.arma <= 0 && m.chao && Math.abs(c.x - m.x) < 24 && Math.abs(c.y - m.y) < 14);
    if (c >= 0) {
      const dono = sala.jogadores.get(sala.cascas[c].dono);
      sala.cascas.splice(c, 1);
      m.dropT = .7; atingir(sala, dono, p, m.f * 380, -140, 1.1);
      sala.ev.push(['escorregou', p.id, m.x | 0, m.y | 0]);
    }
  }
  for (const c of sala.cascas) { c.arma -= dt; c.vida -= dt; }
  sala.cascas = sala.cascas.filter(c => c.vida > 0);
  sala.tiros = sala.tiros.filter(t => {
    t.x += t.vx * dt; t.vida -= dt;
    if (t.x < 0 || t.x > W || t.vida <= 0) return false;
    for (const p of sala.jogadores.values()) {
      const m = p.mk;
      if (!m || p.id === t.dono || m.stun > 0 || Math.abs(t.x - m.x) > 26 || Math.abs(t.y - (m.y - 24)) > 36) continue;
      atingir(sala, sala.jogadores.get(t.dono), p, Math.sign(t.vx) * 520, -380, 1);
      sala.ev.push(['coco', t.x | 0, t.y | 0, p.id]);
      return false;
    }
    return true;
  });
}

function cocos(sala, dt) {
  if ((sala.proximoCoco -= dt) <= 0) {
    sala.proximoCoco = Math.max(1.4, 3.2 - sala.jogadores.size * .15);
    const jogadores = [...sala.jogadores.values()].filter(p => p.mk);
    const alvo = (dono(sala) && Math.random() < .5 ? dono(sala) : jogadores[Math.random() * jogadores.length | 0]);
    if (alvo) sala.cocos.push({ x: alvo.mk.x + (Math.random() - .5) * 200, y: alvo.mk.y - 800, vy: 450 });
  }
  sala.cocos = sala.cocos.filter(c => {
    c.vy += G * .5 * dt; c.y += c.vy * dt;
    for (const p of sala.jogadores.values()) {
      const m = p.mk;
      if (!m || m.stun > 0 || Math.abs(c.x - m.x) > 28 || Math.abs(c.y - (m.y - 22)) > 36) continue;
      if (m.escudo > 0) { sala.ev.push(['bloqueou', p.id, m.x | 0, m.y - 50 | 0]); continue; }
      m.stun = 1; m.vy = -320; m.vx = (Math.random() - .5) * 300; m.chao = false;
      if (sala.banana.dono === p.id) soltarBanana(sala, p, m.vx > 0 ? 1 : -1);
      sala.ev.push(['coco', c.x | 0, c.y | 0, p.id]);
      return false;
    }
    return c.y < H;
  });
}

// ---------- bots ----------
function pensar(sala, p, dt) {
  const n = NIVEIS[p.nivel] || NIVEIS.medio, m = p.mk, b = sala.banana;
  if ((p.pensa = (p.pensa ?? Math.random() * n.cada) - dt) > 0) { p.input = p.dec || {}; return; }
  p.pensa = n.cada * (.7 + Math.random() * .6);
  const d = { w: false, a: false, s: false, d: false, tiro: false, pega: false };
  p.dec = d; p.input = d;
  if (m.poder) { // usa o poder quando faz sentido
    const perto = [...sala.jogadores.values()].filter(q => q !== p && q.mk && Math.abs(q.mk.y - m.y) < 60).sort((a, c) => Math.abs(a.mk.x - m.x) - Math.abs(c.mk.x - m.x))[0];
    const dist = perto ? Math.abs(perto.mk.x - m.x) : 9999;
    if ((m.poder === 'coco' && dist < 450 && (perto.mk.x - m.x) * m.f > 0) || (m.poder === 'grito' && dist < 200) || (m.poder === 'casca' && dist < 350 && Math.random() < .5) || (m.poder === 'mola' && sala.banana.y < m.y - 100) || (m.poder === 'escudo' && (sala.banana.dono === p.id || dist < 120))) d.pega = true;
  }
  if (Math.random() < n.erra) return; // distraído
  const dd = dono(sala), eu = dd === p;
  const meta = dd && !eu ? dd.mk : eu ? null : { x: b.x, y: b.y + 40 };
  if (eu) { // com a banana: foge de quem está mais perto
    const o = [...sala.jogadores.values()].filter(q => q !== p && q.mk).sort((a, c) => Math.abs(a.mk.x - m.x) - Math.abs(c.mk.x - m.x))[0];
    if (o) { const dx = m.x - o.mk.x; if (Math.abs(dx) < 220) { d[dx > 0 ? 'd' : 'a'] = true; if (m.chao && Math.random() < .3) d.w = true; } }
    return;
  }
  const h = Hum.nivel(p), hc = p.hum ||= {};
  if (dd && !Hum.percebe(hc, dd.id, n.cada, h.reacao)) return; // acabou de trocar o dono da banana: demora a perceber
  const dx = meta.x - m.x, dy = meta.y - m.y;
  if (dd && Math.abs(dy) < 50 && dx * m.f >= -10 && dx * m.f < 80 && Math.abs(dx) < 80 && Math.random() < (ACERTA[p.nivel] ?? .8)) d.tiro = true; // perto do dono: porrada
  if (Math.abs(dy) < 50) { if (Math.abs(dx) > 30) d[dx > 0 ? 'd' : 'a'] = true; return; }
  if (dy > 0) { // meta embaixo: anda para o lado dela e desce
    d.s = m.chao; if (Math.abs(dx) > 30) d[dx > 0 ? 'd' : 'a'] = true; return;
  }
  // meta em cima: acha o galho logo acima e vai até ele
  const k = PLAT.findIndex(pl => Math.abs(pl.y - m.y) < 4 && m.x >= pl.x0 - 8 && m.x <= pl.x1 + 8);
  if (!m.chao) { const t = PLAT.find(pl => pl.y < m.y && pl.y > m.y - ESP - 20); if (t) { const tx = Math.max(t.x0 + 25, Math.min(t.x1 - 25, m.x)); if (Math.abs(tx - m.x) > 10) d[tx > m.x ? 'd' : 'a'] = true; } return; }
  const t = PLAT[k + 1];
  if (!t) return;
  const tx = Math.max(t.x0 + 25, Math.min(t.x1 - 25, m.x)), dist = Math.abs(tx - m.x);
  if (dist > 12) d[tx > m.x ? 'd' : 'a'] = true;
  if (dist < 110) d.w = true;
}

function tick(sala, dt, avisar) {
  const lista = [...sala.jogadores.values()].filter(p => p.mk);
  if (sala.espera > 0) sala.espera -= dt;
  else {
    sala.tempo -= dt;
    lista.forEach(p => { if (p.nivel) pensar(sala, p, dt); moverMacaco(sala, p, dt); });
    moverBanana(sala, dt);
    cocos(sala, dt);
    itens(sala, dt);
    const d = dono(sala);
    if (d) { d.seg += dt; d.pontos = Math.floor(d.seg) + 2 * d.roubos; }
    lista.forEach(p => { p.pontos = Math.floor(p.seg) + 2 * p.roubos; });
  }
  const b = sala.banana;
  avisar({
    t: 'estado', tempo: Math.max(0, sala.tempo), espera: Math.max(0, sala.espera), ev: sala.ev.splice(0),
    plat: PLAT.map(p => [p.x0 | 0, p.x1 | 0, p.y]), mundo: { w: W, h: H, chao: CHAO_Y },
    banana: { x: b.x | 0, y: b.y | 0, dono: b.dono },
    cocos: sala.cocos.map(c => [c.x | 0, c.y | 0]),
    caixas: sala.caixas.map(c => [c.x | 0, c.y | 0]), cascas: sala.cascas.map(c => [c.x | 0, c.y | 0]), tiros: sala.tiros.map(t => [t.x | 0, t.y | 0]),
    jogadores: lista.map(p => ({ id: p.id, nome: p.nome, cor: p.cor, x: p.mk.x | 0, y: p.mk.y | 0, vx: p.mk.vx | 0, f: p.mk.f, ch: p.mk.chao ? 1 : 0, st: p.mk.stun > 0 ? 1 : 0, at: p.mk.atq > 0 ? 1 : 0, po: p.mk.poder, mo: p.mk.mola > 0 ? 1 : 0, es: p.mk.escudo > 0 ? 1 : 0, pontos: p.pontos, roubos: p.roubos })),
  });
  if (sala.tempo <= 0) {
    sala.estado = 'fim';
    avisar({ t: 'fim', jogadores: lista.map(p => ({ nome: p.nome, cor: p.cor, pontos: p.pontos, roubos: p.roubos, segundos: Math.floor(p.seg) })) });
  }
}

module.exports = { W, H, CHAO_Y, PLAT, comecar, tick };
