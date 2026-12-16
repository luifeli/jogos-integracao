// Regras da Batalha Naval (roda no servidor): todo mundo num mar com ilhas, canhão contra canhão.
// Cada barco afundado dá pontos a quem acertou e faz o autor EVOLUIR até galeão pirata: mais casco, velocidade, manobra, bombas maiores e mais alcance.
// A única desvantagem de crescer é ficar um alvo maior (e mais valioso: afundar um navio grande rende mais pontos).
// Quem afunda volta pequeno em 3 s, então ninguém fica de fora. Uma tempestade fecha o mar no fim da partida.
const ARENA = { w: 2200, h: 1400 }, CX = 1100, CY = 700;
const ILHAS = [{ x: 1100, y: 700, r: 90 }, { x: 600, y: 380, r: 70 }, { x: 1600, y: 1020, r: 70 }, { x: 600, y: 1020, r: 60 }, { x: 1600, y: 380, r: 60 }];
const NIVEL_MAX = 6, VOLTA_S = 3, PODER_S = 6, BALA_V = 560;
const BORDA = 40; // margem do mar até o limite do mundo

// o que cada tamanho (nível) muda no barco
const stats = n => ({
  hp: 100 + 25 * n, dano: 14 + 4 * n, alcance: 500 + 30 * n, vmax: 190 + 12 * n, giro: 2 + 0.15 * n, raio: 22 * (1 + 0.1 * n), cd: 0.9 - 0.04 * n,
});
const Hum = require('./humano.js');
const NIVEIS = { // erro: pontaria (rad); cada: segundos entre tiros
  facil:   { erro: .30, cada: 1.8 },
  medio:   { erro: .14, cada: 1.2 },
  dificil: { erro: .04, cada: 0.9 },
};
const PODERES = ['reparo', 'escudo', 'rapido', 'missil'];
const MIS_V = 300, MIS_GIRO = 1.7, MIS_VIDA = 7, MIS_N = 2; // míssil: lento, persegue o barco mais perto, dura 7 s

const vivos = sala => [...sala.jogadores.values()].filter(p => p.bt && !p.bt.af);
const dentro = (x, y, r) => ILHAS.some(i => Math.hypot(x - i.x, y - i.y) < i.r + r);

function nascer(sala, p, ultima) {
  let x, y, t = 0;
  do { x = 160 + Math.random() * (ARENA.w - 320); y = 160 + Math.random() * (ARENA.h - 320); }
  while ((dentro(x, y, 90) || Math.hypot(x - CX, y - CY) > raioTempestade(sala) - 120) && ++t < 60);
  const prev = p.bt;
  p.bt = { x, y, ang: Math.random() * 2 * Math.PI, tor: 0, v: 0, vx: 0, vy: 0, n: 0, seq: 0, hp: stats(0).hp, cd: 0, af: 0, esc: ultima ? 2 : 0, rap: 0, mis: 0, ult: 0, ultT: 0, afundou: prev ? prev.afundou : 0 };
  p.bt.tor = p.bt.ang;
}

// m: { segundos: 60|90|120|180 }
function comecar(sala, m) {
  sala.estado = 'jogando';
  sala.duracao = [60, 90, 120, 180].includes(m.segundos) ? m.segundos : 120;
  sala.t = 0; sala.fase = 'espera'; sala.espera = 5;
  sala.balas = []; sala.misseis = []; sala.barris = []; sala.barrilT = 6; sala.ev = [];
  sala.jogadores.forEach(p => { p.pontos = 0; p.kos = 0; p.bt = null; nascer(sala, p); p.bt.esc = 0; });
}

// a tempestade só começa na metade da partida e vai fechando o mar até o fim
function raioTempestade(sala) {
  const d = sala.duracao || 120, k = Math.max(0, Math.min(1, ((sala.t || 0) - d * .45) / (d * .55)));
  return 1250 - (1250 - 360) * k;
}

function atirar(sala, p) {
  const a = p.bt, s = stats(a.n);
  a.cd = a.rap > 0 ? s.cd / 3 : s.cd;
  if (a.mis > 0) { // com míssil na mão, o tiro sai teleguiado
    a.mis--;
    sala.misseis.push({ x: a.x + Math.cos(a.tor) * s.raio, y: a.y + Math.sin(a.tor) * s.raio, ang: a.tor, dono: p.id, dano: s.dano * 1.6, vida: MIS_VIDA });
    sala.ev.push(['missil', a.x | 0, a.y | 0, +a.tor.toFixed(2), p.id]);
    return;
  }
  sala.balas.push({ x: a.x + Math.cos(a.tor) * s.raio, y: a.y + Math.sin(a.tor) * s.raio, vx: Math.cos(a.tor) * BALA_V, vy: Math.sin(a.tor) * BALA_V, dono: p.id, dano: s.dano, resta: s.alcance + s.raio, n: a.n });
  sala.ev.push(['tiro', a.x | 0, a.y | 0, +a.tor.toFixed(2), p.id, a.n]);
}

function afundar(sala, p, autor) {
  const a = p.bt;
  a.af = 0.0001; a.hp = 0; a.afundou++;
  sala.ev.push(['afundou', a.x | 0, a.y | 0, p.id, autor ? autor.id : 0, a.n]);
  if (autor && autor !== p && autor.bt) {
    autor.pontos += 1 + a.n; autor.kos++; // afundar um barco grande vale mais
    const b = autor.bt;
    if (!b.af) {
      b.seq++; const antes = b.n; b.n = Math.min(NIVEL_MAX, b.seq);
      b.hp = Math.min(stats(b.n).hp, b.hp + 0.4 * stats(b.n).hp); // cresce e se cura um pouco
      if (b.n > antes) sala.ev.push(['cresceu', b.x | 0, b.y | 0, autor.id, b.n]);
    }
  }
}

function ferir(sala, alvo, dano, autor) {
  const a = alvo.bt;
  if (a.af || a.esc > 0) return false;
  a.hp -= dano;
  a.ult = autor ? autor.id : 0; a.ultT = 6;
  if (a.hp <= 0) afundar(sala, alvo, autor);
  return true;
}

// ---------- bots ----------
function pensar(sala, p, dt) {
  const a = p.bt, n = NIVEIS[p.nivel] || NIVEIS.medio, i = p.input, b = p.bot ||= { jit: 0, jitT: 0, espera: 1 };
  Object.assign(i, { w: false, a: false, s: false, d: false, tiro: false });
  const s = stats(a.n), h = Hum.nivel(p);
  const inimigos = vivos(sala).filter(o => o !== p);
  const bobeando = Hum.distraido(b, dt, h); // bobeou: segue reto, sem atirar
  if ((b.jitT -= dt) <= 0) { b.jitT = .6; b.jit = (Math.random() - .5) * 2 * n.erro; }
  const alvo = inimigos.sort((x, y) => Math.hypot(x.bt.x - a.x, x.bt.y - a.y) - Math.hypot(y.bt.x - a.x, y.bt.y - a.y))[0];
  // rumo: perto de alvo, gira em volta (lado do canhão); sem alvo, vai ao centro
  let gx = CX - a.x, gy = CY - a.y;
  if (alvo) {
    const dx = alvo.bt.x - a.x, dy = alvo.bt.y - a.y, d = Math.hypot(dx, dy) || 1, quer = s.alcance * .6;
    const k = d > quer ? 1 : -.2; // longe: aproxima; muito perto: afasta um pouco
    gx = dx / d * k + (-dy / d) * .8; gy = dy / d * k + (dx / d) * .8;
    const t = d / BALA_V; // mira na frente: onde o alvo vai estar
    const px = alvo.bt.x + alvo.bt.vx * t * h.preve, py = alvo.bt.y + alvo.bt.vy * t * h.preve; // fácil mira onde você está, difícil onde vai estar
    i.ang = Hum.mirar(b, Math.atan2(py - a.y, px - a.x) + b.jit, dt, h.giro);
    const ve = Hum.percebe(b, alvo.id, dt, h.reacao), apontado = Math.abs(Hum.dif(a.tor, i.ang)) < .3;
    b.espera -= dt;
    if (d < s.alcance * .95 * h.alc && a.cd <= 0 && ve && apontado && b.espera <= 0 && !bobeando) { i.tiro = true; b.espera = n.cada * (.6 + Math.random() * .8); }
  } else { Hum.semAlvo(b); i.ang = a.ang; }
  // evita ilhas, bordas e a tempestade
  for (const il of ILHAS) {
    const dx = a.x - il.x, dy = a.y - il.y, d = Math.hypot(dx, dy), lim = il.r + s.raio + 110;
    if (d < lim) { gx += dx / d * 3 * (1 - d / lim) * 2; gy += dy / d * 3 * (1 - d / lim) * 2; }
  }
  if (a.x < 200) gx += 2; if (a.x > ARENA.w - 200) gx -= 2; if (a.y < 200) gy += 2; if (a.y > ARENA.h - 200) gy -= 2;
  if (Math.hypot(a.x - CX, a.y - CY) > raioTempestade(sala) - 100) { gx = CX - a.x; gy = CY - a.y; }
  const rumo = Math.atan2(gy, gx), dif = Math.atan2(Math.sin(rumo - a.ang), Math.cos(rumo - a.ang));
  if (dif > .12) i.d = true; else if (dif < -.12) i.a = true;
  if (Math.abs(dif) < 1.3 && Hum.passo(b, dt, h.vel)) i.w = true;
}

// ---------- passo ----------
function mover(sala, p, dt) {
  const a = p.bt, i = p.input || {}, s = stats(a.n);
  a.cd -= dt; a.ultT -= dt;
  if (a.esc > 0) a.esc -= dt;
  if (a.rap > 0) a.rap -= dt;
  if (a.af) { // afundando: vira, encolhe e some; depois volta pequeno
    a.af += dt;
    if (a.af >= VOLTA_S) nascer(sala, p, true);
    return;
  }
  const dir = (i.w ? 1 : 0) - (i.s ? 1 : 0), giro = (i.d ? 1 : 0) - (i.a ? 1 : 0);
  a.v += dir * s.vmax * 1.1 * dt; // vento nas velas
  a.v *= Math.exp(-(dir ? .5 : 1.3) * dt); // a água segura
  a.v = Math.max(-s.vmax * .35, Math.min(s.vmax, a.v));
  a.ang += giro * s.giro * Math.max(.3, Math.min(1, Math.abs(a.v) / 60)) * Math.sign(a.v || 1) * dt;
  a.vx = Math.cos(a.ang) * a.v; a.vy = Math.sin(a.ang) * a.v;
  a.x += a.vx * dt; a.y += a.vy * dt;
  if (Number.isFinite(i.ang)) { // a torre gira rápido, mas não instantâneo
    const dif = Math.atan2(Math.sin(i.ang - a.tor), Math.cos(i.ang - a.tor));
    a.tor += Math.max(-5 * dt, Math.min(5 * dt, dif));
  }
  if (i.tiro && a.cd <= 0 && sala.fase === 'luta') atirar(sala, p);
  // ilhas e bordas: encalhou, o barco é empurrado e perde velocidade
  for (const il of ILHAS) {
    const dx = a.x - il.x, dy = a.y - il.y, d = Math.hypot(dx, dy) || 1, min = il.r + s.raio * .8;
    if (d < min) { a.x = il.x + dx / d * min; a.y = il.y + dy / d * min; a.v *= .6; }
  }
  const pa = s.raio + BORDA;
  if (a.x < pa) { a.x = pa; a.v *= .7; } if (a.x > ARENA.w - pa) { a.x = ARENA.w - pa; a.v *= .7; }
  if (a.y < pa) { a.y = pa; a.v *= .7; } if (a.y > ARENA.h - pa) { a.y = ARENA.h - pa; a.v *= .7; }
  // tempestade: fora do círculo seguro, o casco rói
  if (sala.fase === 'luta' && Math.hypot(a.x - CX, a.y - CY) > raioTempestade(sala)) {
    a.hp -= 7 * dt;
    if (a.hp <= 0) afundar(sala, p, a.ultT > 0 ? sala.jogadores.get(a.ult) : null);
  }
}

function balas(sala, dt) {
  const lista = vivos(sala);
  sala.balas = sala.balas.filter(b => {
    const passo = BALA_V * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.resta -= passo;
    if (b.resta <= 0) { sala.ev.push(['agua', b.x | 0, b.y | 0]); return false; }
    if (ILHAS.some(i => Math.hypot(b.x - i.x, b.y - i.y) < i.r)) { sala.ev.push(['terra', b.x | 0, b.y | 0]); return false; }
    for (const o of lista) {
      if (o.id === b.dono || o.bt.af) continue;
      if (Math.hypot(b.x - o.bt.x, b.y - o.bt.y) > stats(o.bt.n).raio + 6) continue;
      const protegido = o.bt.esc > 0;
      ferir(sala, o, b.dano, sala.jogadores.get(b.dono));
      sala.ev.push(['acerto', b.x | 0, b.y | 0, o.id, protegido ? 0 : b.dano, b.dono]);
      return false;
    }
    return true;
  });
}

// o míssil persegue o barco mais perto (que não seja o dele). Só se livra quem arrasta ele para outro barco ou para uma ilha:
// o míssil explode no PRIMEIRO barco ou ilha que tocar, e quem escolhe o alvo de novo a cada instante é ele.
function misseis(sala, dt) {
  const lista = vivos(sala);
  sala.misseis = sala.misseis.filter(m => {
    m.vida -= dt;
    if (m.vida <= 0) { sala.ev.push(['agua', m.x | 0, m.y | 0]); return false; }
    const alvo = lista.filter(o => o.id !== m.dono && !o.bt.af).sort((x, y) => Math.hypot(x.bt.x - m.x, x.bt.y - m.y) - Math.hypot(y.bt.x - m.x, y.bt.y - m.y))[0];
    if (alvo) {
      const q = Math.atan2(alvo.bt.y - m.y, alvo.bt.x - m.x), dif = Math.atan2(Math.sin(q - m.ang), Math.cos(q - m.ang));
      m.ang += Math.max(-MIS_GIRO * dt, Math.min(MIS_GIRO * dt, dif));
    }
    m.x += Math.cos(m.ang) * MIS_V * dt; m.y += Math.sin(m.ang) * MIS_V * dt;
    if (ILHAS.some(i => Math.hypot(m.x - i.x, m.y - i.y) < i.r)) { sala.ev.push(['terra', m.x | 0, m.y | 0]); return false; }
    for (const o of lista) {
      if (o.id === m.dono || o.bt.af) continue;
      if (Math.hypot(m.x - o.bt.x, m.y - o.bt.y) > stats(o.bt.n).raio + 8) continue;
      const protegido = o.bt.esc > 0;
      ferir(sala, o, m.dano, sala.jogadores.get(m.dono));
      sala.ev.push(['acerto', m.x | 0, m.y | 0, o.id, protegido ? 0 : m.dano | 0, m.dono]);
      return false;
    }
    return true;
  });
}

// barris na água: 'reparo' (cura 40%), 'escudo' (6 s sem dano), 'rapido' (6 s tiros 3x mais rápidos), 'missil' (próximos 2 tiros teleguiados)
function barris(sala, dt) {
  if ((sala.barrilT -= dt) <= 0 && sala.barris.length < 3) {
    const r = raioTempestade(sala) * 0.8, a = Math.random() * 2 * Math.PI, d = Math.sqrt(Math.random()) * r;
    const x = CX + Math.cos(a) * d, y = CY + Math.sin(a) * d * (ARENA.h / ARENA.w);
    if (!dentro(x, y, 40)) sala.barris.push({ x, y, tipo: PODERES[Math.random() * PODERES.length | 0] });
    sala.barrilT = 6;
  }
  sala.barris = sala.barris.filter(br => {
    if (Math.hypot(br.x - CX, br.y - CY) > raioTempestade(sala) - 20) return false;
    for (const p of vivos(sala)) {
      if (Math.hypot(p.bt.x - br.x, p.bt.y - br.y) > stats(p.bt.n).raio + 22) continue;
      if (br.tipo === 'reparo') p.bt.hp = Math.min(stats(p.bt.n).hp, p.bt.hp + .4 * stats(p.bt.n).hp);
      else if (br.tipo === 'escudo') p.bt.esc = PODER_S; else if (br.tipo === 'missil') p.bt.mis = MIS_N; else p.bt.rap = PODER_S;
      sala.ev.push(['barril', br.x | 0, br.y | 0, br.tipo, p.id]);
      return false;
    }
    return true;
  });
}

function separar(sala) { // barcos não se atravessam (só empurram)
  const l = vivos(sala);
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const A = l[i].bt, B = l[j].bt, dx = B.x - A.x, dy = B.y - A.y, d = Math.hypot(dx, dy) || .01, min = stats(A.n).raio + stats(B.n).raio, f = min - d;
    if (f <= 0) continue;
    const ux = dx / d, uy = dy / d;
    A.x -= ux * f / 2; A.y -= uy * f / 2; B.x += ux * f / 2; B.y += uy * f / 2;
  }
}

function tick(sala, dt, avisar) {
  const lista = [...sala.jogadores.values()].filter(p => p.bt);
  if (sala.fase === 'espera') { if ((sala.espera -= dt) <= 0) sala.fase = 'luta'; }
  if (sala.fase === 'luta') { // na contagem todo mundo (bots também) fica parado
    sala.t += dt;
    lista.forEach(p => p.nivel && !p.bt.af && pensar(sala, p, dt));
    lista.forEach(p => mover(sala, p, dt));
    balas(sala, dt); misseis(sala, dt); barris(sala, dt);
    separar(sala);
    if (sala.t >= sala.duracao) sala.estado = 'fim';
  }
  const cima = lista.slice().sort((a, b) => b.pontos - a.pontos)[0];
  avisar({
    t: 'estado', fase: sala.fase, espera: Math.max(0, sala.espera), tempo: Math.max(0, sala.duracao - sala.t), raio: +raioTempestade(sala).toFixed(0), ev: sala.ev.splice(0),
    ilhas: ILHAS.map(i => [i.x, i.y, i.r]), balas: sala.balas.map(b => [b.x | 0, b.y | 0, +Math.atan2(b.vy, b.vx).toFixed(2), b.n]),
    misseis: sala.misseis.map(m => [m.x | 0, m.y | 0, +m.ang.toFixed(2), m.dono]), barris: sala.barris.map(b => [b.x | 0, b.y | 0, b.tipo]), lider: cima && cima.pontos > 0 ? cima.id : 0,
    jogadores: lista.map(p => ({
      id: p.id, nome: p.nome, cor: p.cor, x: p.bt.x | 0, y: p.bt.y | 0, ang: +p.bt.ang.toFixed(2), tor: +p.bt.tor.toFixed(2),
      hp: Math.max(0, p.bt.hp | 0), pm: stats(p.bt.n).hp, n: p.bt.n, af: +p.bt.af.toFixed(2), mi: p.bt.mis, es: p.bt.esc > 0 ? 1 : 0, ra: p.bt.rap > 0 ? 1 : 0,
      v: p.bt.v | 0, pontos: p.pontos, kos: p.kos,
    })),
  });
  if (sala.estado === 'fim') avisar({ t: 'fim', jogadores: lista.map(p => ({ nome: p.nome, cor: p.cor, pontos: p.pontos, kos: p.kos, tamanho: p.bt.n, afundou: p.bt.afundou })) });
}

module.exports = { ARENA, CX, CY, ILHAS, comecar, tick, stats, atirar, afundar, ferir, raioTempestade };
