// Regras da Guerra de Ar (roda no servidor): todo mundo num tabuleiro redondo com uma arma de ar.
// O sopro não machuca, só empurra. Quem passa da borda cai. O tabuleiro encolhe conforme a turma diminui.
const ARENA = { w: 1600, h: 1000 }, CX = 800, CY = 500;
const RAIO_MAX = 640, RAIO_MIN = 300, R_JOGADOR = 22;
const VEL = 250, CARGA_S = 0.9, QUEDA_S = 0.8, ESPERA_S = 3.5, FIM_RODADA_S = 3.5, LIMITE_S = 150;

const raioPara = (emJogo, t) => {
  const base = Math.min(RAIO_MAX, Math.max(RAIO_MIN, 200 + 60 * emJogo));
  return base * Math.max(0.5, 1 - Math.max(0, t - 40) / 90); // passados 40 s, o tabuleiro aperta mesmo sem ninguém cair
};
const NIVEIS = { // erro: pontaria (rad); carga: força máxima que ele junta; cada: segundos entre sopros
  facil:   { erro: .35, carga: .4, cada: 1.6 },
  medio:   { erro: .18, carga: .7, cada: 1.1 },
  dificil: { erro: .06, carga: 1,  cada: .7 },
};

const emJogo = sala => [...sala.jogadores.values()].filter(p => p.ar && !p.ar.cai && p.ar.vivo);
const novo = (x, y, ang) => ({ x, y, mx: 0, my: 0, vx: 0, vy: 0, ang, carga: 0, cd: 0, cai: 0, vivo: true, ult: 0, ultT: 0 });

// m: { rodadas: 1|3|5 }
function comecar(sala, m) {
  sala.estado = 'jogando';
  sala.total = [1, 3, 5].includes(m.rodadas) ? m.rodadas : 3;
  sala.rodada = 0;
  sala.jogadores.forEach(p => { p.pontos = 0; p.kos = 0; p.vitorias = 0; });
  novaRodada(sala);
}

function novaRodada(sala) {
  sala.rodada++;
  sala.fase = 'espera'; sala.espera = ESPERA_S;
  sala.t = 0; sala.vencedor = ''; sala.ev = [];
  sala.itens = []; sala.itemT = 8;
  const lista = [...sala.jogadores.values()];
  sala.raio = raioPara(lista.length, 0);
  lista.forEach((p, i) => {
    p.kos ||= 0; p.vitorias ||= 0;
    const a = i / lista.length * 2 * Math.PI - Math.PI / 2, r = sala.raio * 0.6;
    p.ar = novo(CX + Math.cos(a) * r, CY + Math.sin(a) * r, a + Math.PI); // todos olham para o centro
  });
}

const angDif = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// o sopro: um cone na frente da arma. Quanto mais carregado, mais longe, mais fino e mais forte
function soprar(sala, p, forca) {
  const a = p.ar;
  forca = Math.max(0.12, Math.min(1, forca));
  const alcance = 180 + 260 * forca, meio = 0.5 - 0.25 * forca, impulso = (240 + 680 * forca) * (a.forte ? 1.7 : 1);
  a.forte = false;
  for (const o of emJogo(sala)) {
    if (o === p) continue;
    const dx = o.ar.x - a.x, dy = o.ar.y - a.y, d = Math.hypot(dx, dy);
    if (d > alcance + R_JOGADOR) continue;
    const tolera = Math.asin(Math.min(1, R_JOGADOR / Math.max(d, R_JOGADOR)));
    if (angDif(Math.atan2(dy, dx), a.ang) > meio + tolera) continue;
    const f = 1 - 0.55 * Math.min(1, d / alcance); // de perto empurra mais
    const pesado = o.ar.ancora > 0 ? 0.35 : 1; // âncora: quase não sai do lugar
    o.ar.vx += Math.cos(a.ang) * impulso * f * pesado; o.ar.vy += Math.sin(a.ang) * impulso * f * pesado;
    o.ar.ult = p.id; o.ar.ultT = 3;
  }
  a.vx -= Math.cos(a.ang) * 150 * forca; a.vy -= Math.sin(a.ang) * 150 * forca; // coice
  a.cd = 0.4;
  sala.ev.push(['sopro', a.x | 0, a.y | 0, +a.ang.toFixed(2), +forca.toFixed(2), p.id]);
}

// ---------- bots ----------
function pensar(sala, p, dt) {
  const a = p.ar, n = NIVEIS[p.nivel] || NIVEIS.medio, i = p.input, b = p.bot ||= { carregando: false, alvo: .5, espera: .5, jit: 0, jitT: 0 };
  Object.assign(i, { w: false, a: false, s: false, d: false, tiro: false });
  const inimigos = emJogo(sala).filter(o => o !== p);
  if (!inimigos.length) return;
  const dc = o => Math.hypot(o.ar.x - CX, o.ar.y - CY), dm = o => Math.hypot(o.ar.x - a.x, o.ar.y - a.y);
  const alvo = inimigos.sort((x, y) => (dc(y) - dm(y) * .3) - (dc(x) - dm(x) * .3))[0]; // quem está perto da borda e de mim
  if ((b.jitT -= dt) <= 0) { b.jitT = .5; b.jit = (Math.random() - .5) * 2 * n.erro; }
  // posição boa: entre o centro e o alvo, para empurrá-lo para fora; se estou perto da borda, volto
  let gx, gy;
  if (dc(p) > sala.raio * .68) { gx = CX; gy = CY; }
  else {
    const ux = alvo.ar.x - CX, uy = alvo.ar.y - CY, u = Math.hypot(ux, uy) || 1;
    gx = alvo.ar.x - ux / u * 130; gy = alvo.ar.y - uy / u * 130;
  }
  const mx = gx - a.x, my = gy - a.y;
  if (Math.hypot(mx, my) > 30) Object.assign(i, { a: mx < -12, d: mx > 12, w: my < -12, s: my > 12 });
  i.ang = Math.atan2(alvo.ar.y - a.y, alvo.ar.x - a.x) + b.jit;
  if (!b.carregando) {
    if ((b.espera -= dt) <= 0 && dm(alvo) < 360) { b.carregando = true; b.alvo = .25 + Math.random() * .75 * n.carga; }
  } else if (a.carga >= b.alvo) { b.carregando = false; b.espera = n.cada * (.6 + Math.random() * .8); }
  else i.tiro = true;
}

// ---------- passo ----------
function mover(sala, p, dt) {
  const a = p.ar, i = p.input || {};
  a.ultT -= dt; a.cd -= dt; if (a.ancora > 0) a.ancora -= dt;
  if (a.cai) { // caindo: segue o embalo, encolhe e some
    a.cai += dt;
    a.x += a.vx * dt; a.y += a.vy * dt;
    a.vx *= Math.exp(-1.2 * dt); a.vy *= Math.exp(-1.2 * dt);
    if (a.cai >= QUEDA_S) a.vivo = false;
    return;
  }
  if (Number.isFinite(i.ang)) a.ang = i.ang;
  const dx = (i.d ? 1 : 0) - (i.a ? 1 : 0), dy = (i.s ? 1 : 0) - (i.w ? 1 : 0), n = Math.hypot(dx, dy) || 1;
  const v = VEL * (i.tiro ? 0.6 : 1); // carregando o sopro, anda devagar
  a.mx += (dx / n * v - a.mx) * Math.min(1, 10 * dt); a.my += (dy / n * v - a.my) * Math.min(1, 10 * dt);
  a.vx *= Math.exp(-2.6 * dt); a.vy *= Math.exp(-2.6 * dt);
  a.x += (a.mx + a.vx) * dt; a.y += (a.my + a.vy) * dt;
  if (i.tiro) a.carga = Math.min(1, a.carga + dt / CARGA_S);
  else if (a.carga > 0) { if (a.cd <= 0) soprar(sala, p, a.carga); a.carga = 0; } // soltou: sopra
  if (Math.hypot(a.x - CX, a.y - CY) > sala.raio + 6) { // passou da borda
    a.cai = 0.0001; a.carga = 0;
    const autor = a.ultT > 0 ? sala.jogadores.get(a.ult) : null;
    if (autor && autor !== p) { autor.pontos++; autor.kos++; }
    sala.ev.push(['queda', a.x | 0, a.y | 0, p.id, autor ? autor.id : 0]);
  }
}

// poderes no tabuleiro: 'forte' (próximo sopro 70% mais forte) e 'ancora' (6 s quase imóvel)
function itens(sala, dt) {
  if ((sala.itemT -= dt) <= 0 && sala.itens.length < 2) {
    const a = Math.random() * 2 * Math.PI, r = sala.raio * (0.25 + Math.random() * 0.4);
    sala.itens.push({ x: CX + Math.cos(a) * r, y: CY + Math.sin(a) * r, tipo: Math.random() < 0.5 ? 'forte' : 'ancora' });
    sala.itemT = 7;
  }
  sala.itens = sala.itens.filter(it => {
    if (Math.hypot(it.x - CX, it.y - CY) > sala.raio - 20) return false; // o tabuleiro encolheu e deixou o item de fora
    for (const p of emJogo(sala)) {
      if (p.ar.cai || Math.hypot(p.ar.x - it.x, p.ar.y - it.y) > 36) continue;
      if (it.tipo === 'forte') p.ar.forte = true; else p.ar.ancora = 6;
      sala.ev.push(['item', it.x | 0, it.y | 0, it.tipo, p.id]);
      return false;
    }
    return true;
  });
}

function separar(sala) { // dois jogadores não ficam um dentro do outro
  const l = emJogo(sala).map(p => p.ar);
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const dx = l[j].x - l[i].x, dy = l[j].y - l[i].y, d = Math.hypot(dx, dy) || 0.01, f = 2 * R_JOGADOR - d;
    if (f <= 0) continue;
    const ux = dx / d, uy = dy / d;
    l[i].x -= ux * f / 2; l[i].y -= uy * f / 2; l[j].x += ux * f / 2; l[j].y += uy * f / 2;
  }
}

function fimDaRodada(sala) {
  const vivos = emJogo(sala).sort((a, b) => Math.hypot(a.ar.x - CX, a.ar.y - CY) - Math.hypot(b.ar.x - CX, b.ar.y - CY));
  const v = vivos[0]; // no limite de tempo, ganha quem está mais perto do centro
  if (v) { v.pontos += 3; v.vitorias++; sala.vencedor = v.nome; } else sala.vencedor = '—';
  sala.fase = 'fimRodada'; sala.espera = FIM_RODADA_S;
}

function tick(sala, dt, avisar) {
  const lista = [...sala.jogadores.values()].filter(p => p.ar);
  if (sala.fase === 'espera') { if ((sala.espera -= dt) <= 0) sala.fase = 'luta'; }
  else if (sala.fase === 'luta') {
    sala.t += dt;
    lista.forEach(p => p.nivel && p.ar.vivo && !p.ar.cai && pensar(sala, p, dt));
    lista.forEach(p => p.ar.vivo && mover(sala, p, dt));
    itens(sala, dt);
    separar(sala);
    const alvo = raioPara(Math.max(2, emJogo(sala).length), sala.t);
    sala.raio += Math.max(-70 * dt, Math.min(0, alvo - sala.raio)); // só encolhe, e devagar
    if (emJogo(sala).length <= 1 || sala.t >= LIMITE_S) fimDaRodada(sala);
  } else if (sala.fase === 'fimRodada') {
    lista.forEach(p => p.ar.vivo && mover(sala, p, dt));
    if ((sala.espera -= dt) <= 0) { if (sala.rodada >= sala.total) sala.estado = 'fim'; else novaRodada(sala); }
  }
  avisar({
    t: 'estado', fase: sala.fase, espera: Math.max(0, sala.espera), rodada: sala.rodada, total: sala.total, vencedor: sala.vencedor,
    itens: (sala.itens || []).map(i => [i.x | 0, i.y | 0, i.tipo]), raio: +sala.raio.toFixed(1), tempo: Math.max(0, LIMITE_S - sala.t), ev: sala.ev.splice(0),
    jogadores: lista.map(p => ({
      id: p.id, nome: p.nome, cor: p.cor, x: p.ar.x | 0, y: p.ar.y | 0, ang: +p.ar.ang.toFixed(2), carga: +p.ar.carga.toFixed(2),
      cai: +p.ar.cai.toFixed(2), vivo: p.ar.vivo ? 1 : 0, pontos: p.pontos, kos: p.kos, fo: p.ar.forte ? 1 : 0, an: p.ar.ancora > 0 ? 1 : 0,
    })),
  });
  if (sala.estado === 'fim') avisar({ t: 'fim', jogadores: lista.map(p => ({ nome: p.nome, cor: p.cor, pontos: p.pontos, kos: p.kos, vitorias: p.vitorias })) });
}

module.exports = { ARENA, CX, CY, comecar, tick, soprar, raioPara };
