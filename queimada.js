// Regras da Bola Queimada (roda no servidor).
// Quadra: [cemitério do Vermelho | metade do Azul | metade do Vermelho | cemitério do Azul]
const BOTS = require('./bots.js');

const QUADRA = { w: 1600, h: 900, fundo: 160 };
const MEIO = QUADRA.w / 2;
const R = 16, RB = 11; // raio do jogador e da bola
const SEG_MAO = 4, SEG_PARADA = 3;
const PODERES = ['fogo', 'tripla', 'escudo', 'turbo'];

// faixa de x onde o jogador pode andar
const limites = p => p.fora
  ? (p.time ? [0, QUADRA.fundo] : [QUADRA.w - QUADRA.fundo, QUADRA.w])
  : (p.time ? [MEIO, QUADRA.w - QUADRA.fundo] : [QUADRA.fundo, MEIO]);
const prender = (v, a, b) => Math.max(a, Math.min(b, v));
const lista = sala => [...sala.jogadores.values()];
const doTime = (sala, t) => lista(sala).filter(p => p.time === t);
const menorTime = (sala, fora) => [0, 1].map(t => doTime(sala, t).filter(p => p !== fora).length).reduce((a, b) => (b < a ? 1 : 0));

function posicionar(p) {
  const [a, b] = limites(p);
  p.x = a + R + Math.random() * (b - a - 2 * R);
  p.y = 60 + Math.random() * (QUADRA.h - 120);
}

const PULO_T = .7; // segundos de um pulo: no ar, a bola passa por baixo
function zerar(p) {
  Object.assign(p, { pulo: 0, puloEspera: 0, fora: false, carga: 0, agarra: 0, espera: 0, pegaAntes: false, escudo: false, turbo: 0, prox: null, mira: 0, cabeca: null });
}

const novaBola = (sala, x, y, extra = false) => {
  const b = { id: ++sala.idBola, x, y, vx: 0, vy: 0, dono: 0, de: 0, time: -1, voo: 0, parada: 0, mao: 0, fogo: false, extra, lance: 0 };
  sala.bolas.push(b);
  return b;
};
const bolaDe = (sala, p) => sala.bolas.find(b => b.dono === p.id);

function pegar(b, p) {
  Object.assign(b, { dono: p.id, voo: 0, vx: 0, vy: 0, mao: 0, parada: 0, fogo: false, time: p.time });
  p.carga = 0;
}

// rola a bola até um ponto (o atrito de 2.5/s para ela perto de lá)
function rolar(b, x, y) {
  Object.assign(b, { dono: 0, voo: 0, fogo: false, parada: 0, vx: (x - b.x) * 2.5, vy: (y - b.y) * 2.5 });
}
const meioDoTime = t => (t ? MEIO + 320 : MEIO - 320);

function lugarItem(lado) {
  const a = lado ? MEIO : QUADRA.fundo;
  return { x: a + 60 + Math.random() * (MEIO - QUADRA.fundo - 120), y: 60 + Math.random() * (QUADRA.h - 120) };
}

function novaRodada(sala, espera) {
  sala.rodada++;
  sala.tempo = sala.segRodada;
  sala.espera = espera;
  sala.pausa = 0;
  sala.venceu = null;
  lista(sala).forEach(p => { zerar(p); posicionar(p); });
  // bolas: divididas entre os dois lados, o resto na linha do meio
  sala.bolas = [];
  const n = sala.nBolas, porLado = Math.floor(n / 3) || (n > 1 ? 1 : 0);
  for (const t of [0, 1]) for (let i = 0; i < porLado; i++) novaBola(sala, meioDoTime(t), QUADRA.h * (i + 1) / (porLado + 1));
  const resto = n - 2 * porLado;
  for (let i = 0; i < resto; i++) novaBola(sala, MEIO, QUADRA.h * (i + 1) / (resto + 1));
  sala.itens = sala.poderes ? [0, 1, 2, 3].map(i => ({ ...lugarItem(i % 2), lado: i % 2, tipo: PODERES[i], volta: 0 })) : [];
}

// m: { bolas: 0 (automático), -1 (uma por jogador) ou 1..8, poderes }
function comecar(sala, m) {
  // bots e sobras vão para o time menor até ficar equilibrado
  const todos = lista(sala);
  todos.filter(p => p.nivel).forEach(p => { p.time = -1; });
  for (const p of todos) if (p.time !== 0 && p.time !== 1) p.time = menorTime(sala, p);
  for (const t of [0, 1]) if (!doTime(sala, t).length && doTime(sala, 1 - t).length > 1) doTime(sala, 1 - t).pop().time = t;
  sala.estado = 'jogando';
  sala.poderes = !!m.poderes;
  sala.segRodada = [60, 120, 180].includes(m.segundos) ? m.segundos : 120;
  sala.nBolas = m.bolas === -1 ? sala.jogadores.size : Number.isInteger(m.bolas) && m.bolas >= 1 && m.bolas <= 8 ? m.bolas : prender(Math.round(sala.jogadores.size / 2), 3, 6);
  sala.idBola = 0;
  sala.rodada = 0;
  sala.placar = [0, 0];
  sala.sons = [];
  novaRodada(sala, sala.poderes ? 12 : 8); // primeira rodada dá tempo de ler as regras
}

// quem chega no meio da partida espera no cemitério
function entrar(sala, p) {
  zerar(p);
  p.fora = true;
  posicionar(p);
}

function queimar(sala, p, autor, avisar) {
  const b = bolaDe(sala, p);
  if (b) rolar(b, p.x, p.y);
  p.fora = true; p.carga = 0; p.escudo = false; p.prox = null; p.turbo = 0;
  posicionar(p);
  let voltou = false;
  if (autor) {
    autor.pontos++;
    if (autor.fora) { autor.fora = false; posicionar(autor); voltou = true; } // queimou do cemitério: volta
  }
  avisar({ t: 'queimou', em: p.nome, emId: p.id, de: autor ? autor.nome : '', deId: autor ? autor.id : 0, frase: autor ? autor.frase : '', voltou });
}

// ajuda de mira: se mirou perto de um adversário, corrige para onde ele vai estar
function mirar(sala, p, vel) {
  let melhor = p.mira, folga = 0.22; // cerca de 12 graus para cada lado
  for (const o of sala.jogadores.values()) {
    if (o.time === p.time || o.fora) continue;
    const i = o.input, dx = (i.d ? 1 : 0) - (i.a ? 1 : 0), dy = (i.s ? 1 : 0) - (i.w ? 1 : 0), n = Math.hypot(dx, dy) || 1;
    const t = Math.hypot(o.x - p.x, o.y - p.y) / vel; // tempo até a bola chegar
    const [a, b] = limites(o);
    const rumo = Math.atan2(prender(o.y + dy / n * 260 * t, R, QUADRA.h - R) - p.y, prender(o.x + dx / n * 260 * t, a + R, b - R) - p.x);
    const erro = l => Math.abs(Math.atan2(Math.sin(l - p.mira), Math.cos(l - p.mira)));
    const d = Math.min(erro(rumo), erro(Math.atan2(o.y - p.y, o.x - p.x))); // vale mirar nele ou na frente dele
    if (d < folga) { folga = d; melhor = rumo; }
  }
  return melhor;
}

function arremessar(sala, p, b, forca) {
  const vel = 560 + 640 * forca, forte = forca >= 1;
  const mira = p.nivel ? p.mira : mirar(sala, p, vel);
  const lancar = (bola, ang) => Object.assign(bola, {
    dono: 0, de: p.id, time: p.time, x: p.x + Math.cos(ang) * 24, y: p.y + Math.sin(ang) * 24,
    vx: Math.cos(ang) * vel, vy: Math.sin(ang) * vel, voo: 0.5 + forca, forte, fogo: p.prox === 'fogo', parada: 0, lance: bola.lance + 1,
  });
  lancar(b, mira);
  if (p.prox === 'tripla') for (const d of [-0.22, 0.22]) lancar(novaBola(sala, p.x, p.y, true), mira + d);
  sala.sons.push([p.prox === 'fogo' ? 'fogo' : 'arremesso', p.x | 0, p.y | 0]);
  p.prox = null;
}

// está virado para a bola que vem?
const deFrente = (p, b) => Math.cos(p.input.ang - Math.atan2(-b.vy, -b.vx)) > Math.cos(1.35);

function acertar(sala, b, avisar) {
  for (const p of sala.jogadores.values()) {
    if (p.id === b.de || Math.hypot(p.x - b.x, p.y - b.y) > R + RB + 5) continue;
    const maoLivre = !bolaDe(sala, p);
    if (p.time === b.time) { // passe: colega de mão livre recebe
      if (maoLivre) return pegar(b, p);
      continue;
    }
    const agarrou = p.agarra > 0 && !b.fogo && deFrente(p, b);
    if (agarrou && maoLivre && !b.forte) { sala.sons.push(['agarrou', p.x | 0, p.y | 0]); p.agarra = 0; return pegar(b, p); }
    if (p.fora) continue; // cemitério não é queimado
    if (p.pulo > PULO_T * .2 && p.pulo < PULO_T * .8) continue; // pulou: a bola passa
    const autor = sala.jogadores.get(b.de);
    if (agarrou && !maoLivre) sala.sons.push(['rebateu', p.x | 0, p.y | 0]); // de mão cheia, rebate com a própria bola
    else if (p.escudo) { p.escudo = false; sala.sons.push(['rebateu', p.x | 0, p.y | 0]); }
    else queimar(sala, p, autor, avisar);
    Object.assign(b, { voo: 0, fogo: false, vx: -b.vx * 0.25, vy: -b.vy * 0.25 });
    return;
  }
}

function moverBolas(sala, dt, avisar) {
  for (const b of [...sala.bolas]) {
    if (b.dono) {
      const p = sala.jogadores.get(b.dono);
      if (!p) { b.dono = 0; continue; } // saiu da sala
      b.x = p.x + Math.cos(p.input.ang) * 22; b.y = p.y + Math.sin(p.input.ang) * 22;
      if ((b.mao += dt) > SEG_MAO) { p.carga = 0; rolar(b, meioDoTime(1 - p.time), p.y); } // segurou demais: vai para o outro time
      continue;
    }
    for (let s = 0; s < 4 && !b.dono; s++) { // subpassos para não atravessar ninguém
      b.x += b.vx * dt / 4; b.y += b.vy * dt / 4;
      let bateu = false;
      if (b.x < RB || b.x > QUADRA.w - RB) { b.vx *= -1; b.x = prender(b.x, RB, QUADRA.w - RB); bateu = true; }
      if (b.y < RB || b.y > QUADRA.h - RB) { b.vy *= -1; b.y = prender(b.y, RB, QUADRA.h - RB); bateu = true; }
      if (bateu) { b.voo = 0; b.fogo = false; b.vx *= 0.5; b.vy *= 0.5; } // na parede já não queima
      if (b.voo > 0) acertar(sala, b, avisar);
    }
    if (b.dono) continue;
    if (b.voo > 0) {
      if ((b.voo -= dt) <= 0) { b.fogo = false; b.vx *= 0.4; b.vy *= 0.4; } // caiu no chão
      continue;
    }
    if (b.extra) { sala.bolas.splice(sala.bolas.indexOf(b), 1); continue; }
    const freio = Math.exp(-2.5 * dt);
    b.vx *= freio; b.vy *= freio;
    const p = lista(sala).find(p => !bolaDe(sala, p) && Math.hypot(p.x - b.x, p.y - b.y) < R + RB + 8);
    if (p) { pegar(b, p); continue; }
    if (Math.hypot(b.vx, b.vy) < 30 && (b.parada += dt) > SEG_PARADA) { // esquecida: rola para quem tem menos bolas
      const lado = [0, 0];
      sala.bolas.forEach(o => { lado[o.dono ? o.time : o.x < MEIO ? 0 : 1]++; });
      rolar(b, meioDoTime(lado[0] <= lado[1] ? 0 : 1), 100 + Math.random() * (QUADRA.h - 200));
    }
  }
}

function itens(sala, dt, avisar) {
  for (const it of sala.itens) {
    if (it.volta > 0) { if ((it.volta -= dt) <= 0) Object.assign(it, lugarItem(it.lado), { tipo: PODERES[Math.random() * PODERES.length | 0] }); continue; }
    const p = lista(sala).find(p => !p.fora && Math.hypot(p.x - it.x, p.y - it.y) < 34);
    if (!p) continue;
    if (it.tipo === 'escudo') p.escudo = true;
    else if (it.tipo === 'turbo') p.turbo = 8;
    else p.prox = it.tipo;
    it.volta = 10;
    avisar({ t: 'pegou', tipo: it.tipo, id: p.id, nome: p.nome });
  }
}

function jogar(sala, dt, avisar) {
  for (const p of sala.jogadores.values()) {
    p.agarra -= dt; p.espera -= dt; p.turbo -= dt;
    if (p.nivel) BOTS.queimada(sala, p, dt, QUADRA);
    const i = p.input;
    if (p.pulo > 0) { if ((p.pulo += dt) >= PULO_T) { p.pulo = 0; p.puloEspera = .6; } }
    else { p.puloEspera = Math.max(0, (p.puloEspera || 0) - dt); if (i.pulo && p.puloEspera <= 0) p.pulo = 1e-4; }
    const dx = (i.d ? 1 : 0) - (i.a ? 1 : 0), dy = (i.s ? 1 : 0) - (i.w ? 1 : 0), n = Math.hypot(dx, dy) || 1;
    const vel = (p.turbo > 0 ? 370 : 260) * dt, [a, b] = limites(p);
    p.x = prender(p.x + dx / n * vel, a + R, b - R);
    p.y = prender(p.y + dy / n * vel, R, QUADRA.h - R);
    if (i.pega && !p.pegaAntes && p.espera <= 0) { p.agarra = 0.35; p.espera = 1.4; } // errou: demora para tentar de novo
    p.pegaAntes = i.pega;
    // segurar o botão carrega a força; soltar arremessa
    const bola = bolaDe(sala, p);
    if (!bola) p.carga = 0;
    else if (i.tiro) { p.carga = i.forca ?? Math.min(1, p.carga + dt / 0.8); p.mira = i.ang; }
    else if (p.carga > 0) { arremessar(sala, p, bola, p.carga); p.carga = 0; }
  }
  moverBolas(sala, dt, avisar);
  itens(sala, dt, avisar);
}

function tick(sala, dt, avisar) {
  const vivos = t => doTime(sala, t).filter(p => !p.fora).length;
  const acabar = venceu => {
    sala.estado = 'fim';
    avisar({ t: 'fim', venceu, placar: sala.placar, jogadores: lista(sala).map(p => ({ nome: p.nome, time: p.time, pontos: p.pontos })) });
  };
  // um time ficou sem ninguém (saíram da sala)
  for (const t of [0, 1]) if (!doTime(sala, t).length) return acabar(1 - t);

  if (sala.espera > 0) sala.espera -= dt;
  else if (sala.pausa > 0) {
    if ((sala.pausa -= dt) <= 0) {
      const [a, v] = sala.placar;
      if (Math.max(a, v) >= 2 || sala.rodada >= 5) return acabar(a === v ? null : a > v ? 0 : 1);
      novaRodada(sala, 3);
    }
  } else {
    sala.tempo -= dt;
    jogar(sala, dt, avisar);
    const a = vivos(0), v = vivos(1);
    if (!a || !v || sala.tempo <= 0) {
      sala.venceu = a === v ? null : a > v ? 0 : 1;
      if (sala.venceu !== null) sala.placar[sala.venceu]++;
      sala.pausa = 4;
    }
  }

  const d = v => Math.round(v * 10) / 10;
  avisar({
    t: 'estado', tempo: Math.max(0, sala.tempo), espera: Math.max(0, sala.espera), pausa: Math.max(0, sala.pausa),
    venceu: sala.venceu, placar: sala.placar, rodada: sala.rodada, poderes: sala.poderes, sons: sala.sons.splice(0),
    bolas: sala.bolas.filter(b => !b.dono).map(b => [b.x | 0, b.y | 0, b.voo > 0 ? 1 : 0, b.time, b.voo > 0 && b.fogo ? 1 : b.voo > 0 && b.forte ? 2 : 0, b.vx | 0, b.vy | 0]),
    itens: sala.itens.filter(i => i.volta <= 0).map(i => [i.x | 0, i.y | 0, i.tipo]),
    jogadores: lista(sala).map(p => {
      const b = bolaDe(sala, p);
      return {
        id: p.id, nome: p.nome, time: p.time, x: p.x | 0, y: p.y | 0, ang: p.input.ang, fora: p.fora,
        pz: p.pulo > 0 ? d(Math.sin(Math.PI * p.pulo / PULO_T)) : 0, mao: b ? d(Math.max(0, SEG_MAO - b.mao)) : 0, carga: d(p.carga), agarra: p.agarra > 0, escudo: p.escudo, prox: p.prox, turbo: p.turbo > 0, pontos: p.pontos,
      };
    }),
  });
}

module.exports = { QUADRA, comecar, entrar, tick, menorTime, bolaDe, novaBola, queimar, arremessar };
