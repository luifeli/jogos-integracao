// Regras de Canhões nas Montanhas (roda no servidor): todos contra todos, cada soldado com um canhão de mão num morro.
// Mire (ângulo) e escolha a força; o tiro faz parábola, sofre vento e abre uma cratera no chão.
// Depois de cada tiro o canhão fica parado: se acertou alguém comemora (CEL_S), se errou fica triste (TRISTE_S).
// Só então dá para atirar de novo. Vence quem sobrar de pé (ou quem tiver mais vida quando o tempo acaba).
const ARENA = { w: 1800, h: 900 };
const PASSO = 6, N = ARENA.w / PASSO, FUNDO = ARENA.h - 30; // o chão guarda uma altura a cada 6 px
const G = 600, VMIN = 200, VMAX = 1000, HP = 100;
const PIVO = 34, CENTRO = 26, R_ALVO = 26; // canhão de mão: sai à altura do ombro (PIVO); o corpo do soldado é um círculo no CENTRO
const R_DANO = 84, R_CRATERA = 52, DANO_MIN = 15, DANO_MAX = 50;
const CEL_S = 2.5, TRISTE_S = 1.6, ESPERA_S = 4, FIM_S = 3.5;
const NIVEIS = { // erro: desvio de mira (rad) e de força; cada: segundos entre tiros
  facil:   { ang: .22, forca: .14, min: 3.5, max: 5.5 },
  medio:   { ang: .08, forca: .06, min: 2.5, max: 4 },
  dificil: { ang: .025, forca: .02, min: 1.8, max: 3 },
};

const altura = (ter, x) => {
  const f = Math.max(0, Math.min(N, x / PASSO)), i = Math.min(N - 1, f | 0);
  return ter[i] + (ter[i + 1] - ter[i]) * (f - i);
};
// abre um buraco redondo: o chão desce até a base do círculo. 'pad' = x do canhão de quem atirou: o chão embaixo dele não cede
// (senão um tiro curto cavava o próprio buraco e o canhão ficava no fundo, sem conseguir mirar)
const PAD = 36;
function cratera(ter, cx, cy, r, pad = -1e9) {
  for (let i = Math.max(0, Math.floor((cx - r) / PASSO)); i <= Math.min(N, Math.ceil((cx + r) / PASSO)); i++) {
    const dx = i * PASSO - cx; if (Math.abs(dx) >= r || Math.abs(i * PASSO - pad) <= PAD) continue;
    const s = Math.sqrt(r * r - dx * dx);
    if (cy - s <= ter[i] && cy + s > ter[i]) ter[i] = Math.min(FUNDO, cy + s);
  }
}
function gerarTerreno() {
  const n = 5 + Math.random() * 3 | 0, picos = Array.from({ length: n }, (_, i) => ({ cx: ARENA.w * (i + .5) / n + (Math.random() - .5) * 120, h: 200 + Math.random() * 200, l: 110 + Math.random() * 110 }));
  const fase = Math.random() * 9;
  return Array.from({ length: N + 1 }, (_, i) => {
    const x = i * PASSO;
    let y = 730 + Math.sin(x * .012 + fase) * 20;
    for (const p of picos) y -= p.h * Math.exp(-(((x - p.cx) / p.l) ** 2));
    return Math.max(150, Math.min(820, y + Math.sin(x * .07 + fase) * 5));
  });
}

const vivos = sala => [...sala.jogadores.values()].filter(p => p.cn && p.cn.vivo);

function nascer(sala, p) {
  let x, t = 0;
  const outros = [...sala.jogadores.values()].filter(o => o.cn && o !== p);
  do x = 90 + Math.random() * (ARENA.w - 180); while (outros.some(o => Math.abs(o.cn.x - x) < 150) && ++t < 80);
  p.cn = { x, y: altura(sala.ter, x), vy: 0, hp: HP, vivo: true, ang: x < ARENA.w / 2 ? -Math.PI / 4 : -3 * Math.PI / 4, est: 'normal', estT: 0, tiro: false, pensa: 1 + Math.random() * 2 };
}

// m: { segundos: 120|180|300 }
function comecar(sala, m) {
  sala.estado = 'jogando';
  sala.duracao = [120, 180, 300].includes(m.segundos) ? m.segundos : 180;
  sala.t = 0; sala.fase = 'espera'; sala.espera = ESPERA_S; sala.fimT = 0; sala.vencedor = 0;
  sala.ter = gerarTerreno(); sala.terT = 0;
  sala.vento = Math.round((Math.random() * 2 - 1) * 40);
  sala.balas = []; sala.ev = [];
  sala.jogadores.forEach(p => { p.pontos = 0; p.kos = 0; p.cn = null; nascer(sala, p); });
}

// quem pode atirar agora: vivo, sem tiro no ar e sem estar comemorando ou triste
const pronto = (sala, p) => sala.fase === 'luta' && p.cn?.vivo && p.cn.est === 'normal' && !p.cn.tiro;

function atirar(sala, p, ang, forca) {
  if (!pronto(sala, p) || !Number.isFinite(ang) || !Number.isFinite(forca)) return false;
  const c = p.cn, dx = Math.cos(ang), dy = Math.min(.3, Math.sin(ang)); // não dá para atirar para baixo
  const a = Math.atan2(dy, dx), f = Math.max(.05, Math.min(1, forca)), v = VMIN + (VMAX - VMIN) * f;
  c.ang = a; c.tiro = true;
  sala.balas.push({ x: c.x + Math.cos(a) * 46, y: c.y - PIVO + Math.sin(a) * 46, vx: Math.cos(a) * v, vy: Math.sin(a) * v, dono: p.id, t: 0 });
  sala.ev.push(['tiro', c.x | 0, c.y | 0, +a.toFixed(2), p.id, +f.toFixed(2)]);
  return true;
}

function mensagem(sala, p, m) {
  if (sala.estado !== 'jogando' || !p.cn) return;
  if (m.t === 'tiro') atirar(sala, p, m.ang, m.forca);
  else if (m.t === 'mira' && Number.isFinite(m.ang) && p.cn.vivo) p.cn.ang = Math.atan2(Math.min(.3, Math.sin(m.ang)), Math.cos(m.ang));
}

// o tiro terminou: quem atirou comemora se feriu alguém, senão fica triste
function resolver(sala, dono, acertou) {
  const c = dono?.cn; if (!c) return;
  c.tiro = false;
  if (!c.vivo) return;
  c.est = acertou ? 'cel' : 'triste'; c.estT = acertou ? CEL_S : TRISTE_S;
  sala.ev.push([acertou ? 'acertou' : 'errou', dono.id]);
}

function explodir(sala, b) {
  const dono = sala.jogadores.get(b.dono);
  let acertou = false;
  for (const o of vivos(sala)) {
    const d = Math.hypot(o.cn.x - b.x, o.cn.y - CENTRO - b.y);
    if (d >= R_DANO) continue;
    const dano = Math.round(DANO_MIN + (DANO_MAX - DANO_MIN) * (1 - d / R_DANO));
    o.cn.hp = Math.max(0, o.cn.hp - dano);
    sala.ev.push(['dano', o.id, dano, o.cn.x | 0, o.cn.y - 40 | 0]);
    if (o !== dono) { acertou = true; if (dono) dono.pontos += 1; }
    if (o.cn.hp <= 0) {
      o.cn.vivo = false; o.cn.est = 'morto'; o.cn.estT = 0; o.cn.tiro = false;
      if (o !== dono && dono) { dono.kos++; dono.pontos += 3; }
      sala.ev.push(['morreu', o.id, dono ? dono.id : 0]);
    }
  }
  cratera(sala.ter, b.x, b.y, R_CRATERA, dono?.cn ? dono.cn.x : undefined);
  sala.ev.push(['boom', b.x | 0, b.y | 0, dono ? dono.id : 0]);
  resolver(sala, dono, acertou);
}

function balas(sala, dt) {
  sala.balas = sala.balas.filter(b => {
    const h = dt / 3;
    for (let s = 0; s < 3; s++) {
      b.vx += sala.vento * h; b.vy += G * h; b.x += b.vx * h; b.y += b.vy * h; b.t += h;
      if (b.x < -200 || b.x > ARENA.w + 200 || b.y > ARENA.h + 80) { resolver(sala, sala.jogadores.get(b.dono), false); sala.ev.push(['sumiu', b.x | 0, Math.min(b.y, ARENA.h) | 0]); return false; }
      const noChao = b.x >= 0 && b.x <= ARENA.w && b.y >= altura(sala.ter, b.x);
      const naPessoa = vivos(sala).some(o => !(o.id === b.dono && b.t < .35) && Math.hypot(o.cn.x - b.x, o.cn.y - CENTRO - b.y) < R_ALVO);
      if (noChao || naPessoa) { explodir(sala, b); return false; }
    }
    return true;
  });
}

// ---------- bots ----------
// simula o tiro sem alterar nada e devolve o quanto ele chega perto do alvo
function simular(sala, x0, y0, ang, forca, alvo) {
  const v = VMIN + (VMAX - VMIN) * forca;
  let x = x0 + Math.cos(ang) * 46, y = y0 - PIVO + Math.sin(ang) * 46, vx = Math.cos(ang) * v, vy = Math.sin(ang) * v, melhor = 1e9;
  for (let i = 0; i < 700; i++) {
    vx += sala.vento / 60; vy += G / 60; x += vx / 60; y += vy / 60;
    melhor = Math.min(melhor, Math.hypot(x - alvo.x, y - alvo.y));
    if (x < -200 || x > ARENA.w + 200 || y > ARENA.h + 80) break;
    if (i > 6 && x >= 0 && x <= ARENA.w && y >= altura(sala.ter, x)) { melhor = Math.min(melhor, Math.hypot(x - alvo.x, y - alvo.y)); break; }
  }
  return melhor;
}
function pensar(sala, p, dt) {
  const c = p.cn, n = NIVEIS[p.nivel] || NIVEIS.medio;
  if (!pronto(sala, p) || (c.pensa -= dt) > 0) return;
  c.pensa = n.min + Math.random() * (n.max - n.min);
  const alvos = vivos(sala).filter(o => o !== p).sort((a, b) => Math.abs(a.cn.x - c.x) - Math.abs(b.cn.x - c.x));
  const alvo = alvos[Math.random() < .6 ? 0 : Math.random() * alvos.length | 0]; // normalmente o mais perto
  if (!alvo) return;
  const ponto = { x: alvo.cn.x, y: alvo.cn.y - CENTRO }, lado = ponto.x >= c.x ? 1 : -1;
  let melhor = { d: 1e9, a: -1, f: .6 };
  for (let g = 20; g <= 80; g += 5) for (let f = .2; f <= 1.001; f += .04) {
    const a = lado > 0 ? -g * Math.PI / 180 : -Math.PI + g * Math.PI / 180, d = simular(sala, c.x, c.y, a, f, ponto);
    if (d < melhor.d) melhor = { d, a, f };
  }
  const a = melhor.a + (Math.random() * 2 - 1) * n.ang, f = Math.max(.1, Math.min(1, melhor.f + (Math.random() * 2 - 1) * n.forca));
  atirar(sala, p, a, f);
}

function tick(sala, dt, avisar) {
  const lista = [...sala.jogadores.values()].filter(p => p.cn);
  if (sala.fase === 'espera') { if ((sala.espera -= dt) <= 0) sala.fase = 'luta'; }
  else if (sala.fase === 'luta') {
    sala.t += dt;
    lista.forEach(p => p.nivel && pensar(sala, p, dt));
    balas(sala, dt);
    const v = vivos(sala);
    if (v.length <= 1 || sala.t >= sala.duracao) { // acabou: o melhor de pé (ou com mais vida) comemora
      const venc = v.sort((a, b) => b.cn.hp - a.cn.hp || b.kos - a.kos)[0];
      if (venc) { venc.pontos += 5; venc.cn.est = 'cel'; venc.cn.estT = 99; sala.vencedor = venc.id; }
      sala.fase = 'fim'; sala.fimT = FIM_S;
    }
  } else if (sala.fase === 'fim') { sala.balas = []; if ((sala.fimT -= dt) <= 0) sala.estado = 'fim'; }
  for (const p of lista) { // animações e queda do canhão quando o chão some embaixo
    const c = p.cn;
    if (c.estT > 0 && (c.estT -= dt) <= 0 && c.est !== 'morto') c.est = 'normal';
    const gy = altura(sala.ter, c.x);
    if (c.y < gy - .5) { c.vy += 900 * dt; c.y = Math.min(gy, c.y + c.vy * dt); } else { c.y = gy; c.vy = 0; }
  }
  const mandaTerreno = (sala.terT -= dt) <= 0; if (mandaTerreno) sala.terT = 3;
  avisar({
    t: 'estado', fase: sala.fase, espera: Math.max(0, sala.espera), tempo: Math.max(0, sala.duracao - sala.t), vento: sala.vento, ev: sala.ev.splice(0),
    ter: mandaTerreno ? sala.ter.map(Math.round) : undefined,
    balas: sala.balas.map(b => [b.x | 0, b.y | 0, b.dono]),
    jogadores: lista.map(p => ({ id: p.id, nome: p.nome, cor: p.cor, x: p.cn.x | 0, y: p.cn.y | 0, hp: p.cn.hp, ang: +p.cn.ang.toFixed(2), est: p.cn.est, pronto: pronto(sala, p) ? 1 : 0, pontos: p.pontos, kos: p.kos })),
  });
  if (sala.estado === 'fim') avisar({ t: 'fim', campeao: sala.jogadores.get(sala.vencedor)?.nome || '', jogadores: lista.map(p => ({ nome: p.nome, cor: p.cor, pontos: p.pontos, kos: p.kos, hp: p.cn.hp })) });
}

module.exports = { ARENA, PASSO, comecar, tick, mensagem, atirar, altura, cratera, gerarTerreno };
