// Jogadores controlados pelo servidor, para treinar. Usam as mesmas regras dos jogadores de verdade.
const F = require('./public/fisica.js');
const Hum = require('./humano.js');

const NOMES = ['Zeca', 'Bia', 'Tonho', 'Juju', 'Maguila', 'Nina', 'Pipoca'];
// Guerra de Tinta: erro = pontaria (radianos), reacao = segundos até atirar em quem apareceu, alcance = até onde atira
// Morro Acima: vmax = velocidade que o bot se permite, distraido = segura o acelerador no ar (capota)
const NIVEIS = {
  facil:   { granada: 0.05, erro: 0.28, reacao: 0.9,  alcance: 420, vmax: 260, distraido: 0.3 },
  medio:   { granada: 0.12, erro: 0.13, reacao: 0.45, alcance: 550, vmax: 360, distraido: 0.1 },
  dificil: { granada: 0.25, erro: 0.04, reacao: 0.2,  alcance: 700, vmax: 900, distraido: 0 },
};

// ---------- Guerra de Tinta: decide as "teclas" do bot ----------
function pensar(sala, p, dt, { naParede, temVisao, arena }) {
  const n = NIVEIS[p.nivel], h = Hum.nivel(p), c = p.cabeca ||= { mirando: 0, lado: 1, troca: 0, destino: null, pausa: 0 };
  const dist = o => Math.hypot(o.x - p.x, o.y - p.y);
  const alvo = [...sala.jogadores.values()].filter(o => o !== p && o.vida > 0 && !(sala.extras?.times && o.time === p.time)).sort((a, b) => dist(a) - dist(b))
    .find(o => dist(o) < n.alcance * h.alc && temVisao(p, o));
  const bobeando = Hum.distraido(c, dt, h); // de vez em quando para, olha para o lado e não ataca

  if ((c.troca -= dt) <= 0) { // de tempos em tempos muda o lado do desvio e a pontaria erra diferente
    c.troca = 0.5 + Math.random();
    c.lado = Math.random() < 0.5 ? -1 : 1;
    c.desvio = (Math.random() - 0.5) * 2 * n.erro;
  }

  p.input.gr = false;
  let rumo;
  if (alvo) { // vê alguém: chega perto, anda de lado e atira
    c.mirando += dt;
    const direcao = Math.atan2(alvo.y - p.y, alvo.x - p.x);
    p.input.ang = Hum.mirar(c, direcao + c.desvio, dt, h.giro); // a mira gira devagar
    p.input.tiro = c.mirando >= n.reacao && !bobeando && Hum.rajada(c, dt, h.rajada);
    if (p.gran > 0 && dist(alvo) > 200 && dist(alvo) < 480 && Math.random() < dt * n.granada) { p.input.gr = true; p.input.dg = dist(alvo); }
    rumo = direcao + (dist(alvo) > 260 ? c.lado * 0.5 : dist(alvo) < 150 ? Math.PI : c.lado * Math.PI / 2);
  } else { // passeia: vai atrás de um poder ou de um ponto qualquer
    c.mirando = 0;
    p.input.tiro = false;
    if (!c.destino || dist(c.destino) < 40 || (c.pausa += dt) > 5) {
      const poderes = sala.itens.filter(i => !i.armadilha && i.volta <= 0);
      const inimigos = [...sala.jogadores.values()].filter(o => o !== p && o.vida > 0 && !(sala.extras?.times && o.time === p.time));
      const lista = poderes.length && Math.random() < 0.5 ? poderes : inimigos;
      c.destino = lista[Math.random() * lista.length | 0] || { x: Math.random() * arena.w, y: Math.random() * arena.h };
      c.pausa = 0;
    }
    rumo = Math.atan2(c.destino.y - p.y, c.destino.x - p.x);
    p.input.ang = Hum.mirar(c, rumo, dt, h.giro);
  }

  // contorna obstáculos: tenta o rumo desejado e vai abrindo o ângulo até achar caminho livre
  const livre = [0, 0.8, 1.6, 2.4].flatMap(a => [a * c.lado, -a * c.lado]).map(a => rumo + a)
    .find(a => !naParede(p.x + Math.cos(a) * 45, p.y + Math.sin(a) * 45, 17));
  const x = livre === undefined ? 0 : Math.cos(livre), y = livre === undefined ? 0 : Math.sin(livre);
  const anda = !bobeando && Hum.passo(c, dt, h.vel);
  Object.assign(p.input, { w: anda && y < -0.38, s: anda && y > 0.38, a: anda && x < -0.38, d: anda && x > 0.38 });
}

// ---------- Bola Queimada ----------
const AGARRA = { facil: 0.05, medio: 0.15, dificil: 0.35 }; // chance de tentar agarrar em vez de desviar
function queimada(sala, p, dt, quadra) {
  const n = NIVEIS[p.nivel], h = Hum.nivel(p), c = p.cabeca ||= { segurando: 0, alvoForca: 0, visto: '', agarrar: false, destino: null, pausa: 0, desvio: 0 };
  const bobeando = Hum.distraido(c, dt, h);
  const dist = o => Math.hypot(o.x - p.x, o.y - p.y);
  const perto = l => l.sort((a, b) => dist(a) - dist(b))[0];
  const meio = quadra.w / 2;
  const i = p.input;
  i.pega = false;
  let rumo = null;

  // bola inimiga vindo na minha direção?
  const vindo = p.fora ? null : sala.bolas.find(b => {
    if (b.voo <= 0 || b.time === p.time) return false;
    const v2 = b.vx * b.vx + b.vy * b.vy, t = ((p.x - b.x) * b.vx + (p.y - b.y) * b.vy) / v2;
    return t > 0 && t < 0.5 - n.reacao * 0.45 && Math.hypot(b.x + b.vx * t - p.x, b.y + b.vy * t - p.y) < 45; // bot lento percebe a bola tarde
  });

  const minha = sala.bolas.find(b => b.dono === p.id);
  if (vindo) { // decide uma vez por arremesso: agarra ou desvia
    const chave = vindo.id + ':' + vindo.lance;
    if (c.visto !== chave) { c.visto = chave; c.nota = Math.random() < h.esquiva; c.agarrar = !vindo.fogo && !vindo.forte && Math.random() < AGARRA[p.nivel]; c.sobe = Math.random() < 0.5 ? 1 : -1; }
    if (!c.nota) { /* não viu a bola: leva na cara */ }
    else if (c.agarrar) {
      i.ang = Math.atan2(-vindo.vy, -vindo.vx);
      i.pega = dist(vindo) < 140;
    } else {
      const lado = Math.sign(vindo.vx * (p.y - vindo.y) - vindo.vy * (p.x - vindo.x)) || c.sobe;
      rumo = Math.atan2(vindo.vy, vindo.vx) + lado * Math.PI / 2;
    }
  } else if (minha) { // com a bola: mira em quem está na quadra adversária e arremessa
    const alvo = perto([...sala.jogadores.values()].filter(o => o.time !== p.time && !o.fora));
    c.segurando += dt;
    if (!c.alvoForca) { c.alvoForca = 0.6 + Math.random() * 0.4; c.desvio = (Math.random() - 0.5) * 2 * n.erro; c.lado = Math.random() < 0.5 ? -1 : 1; }
    if (alvo) {
      i.ang = Math.atan2(alvo.y - p.y, alvo.x - p.x) + c.desvio;
      if (!p.fora && dist(alvo) > 420) rumo = i.ang; // chega perto da linha
    }
    i.tiro = !!alvo && c.segurando > n.reacao && p.carga < c.alvoForca && !bobeando;
  }
  if (!minha) { c.segurando = 0; c.alvoForca = 0; i.tiro = false; }

  if (!vindo && !minha) { // sem bola: busca a mais próxima que dá para alcançar
    const [a, b] = p.fora ? (p.time ? [0, quadra.fundo] : [quadra.w - quadra.fundo, quadra.w]) : (p.time ? [meio, quadra.w - quadra.fundo] : [quadra.fundo, meio]);
    const bola = perto(sala.bolas.filter(o => !o.dono && o.voo <= 0 && o.x > a - 20 && o.x < b + 20));
    if (!bola && (!c.destino || (c.pausa -= dt) <= 0 || c.destino.x < a || c.destino.x > b)) {
      c.destino = { x: a + 30 + Math.random() * (b - a - 60), y: 60 + Math.random() * (quadra.h - 120) };
      c.pausa = 1 + Math.random() * 2;
    }
    const alvo = bola || c.destino;
    if (dist(alvo) > 14) rumo = Math.atan2(alvo.y - p.y, alvo.x - p.x);
    if (rumo !== null) i.ang = rumo;
  }

  if (Number.isFinite(i.ang)) i.ang = Hum.mirar(c, i.ang, dt, h.giro);
  const x = rumo === null ? 0 : Math.cos(rumo), y = rumo === null ? 0 : Math.sin(rumo), anda = !bobeando && (vindo || Hum.passo(c, dt, h.vel)); // desviar de bola não é lento
  Object.assign(i, { w: anda && y < -0.38, s: anda && y > 0.38, a: anda && x < -0.38, d: anda && x > 0.38 });
}

// ---------- Morro Acima: dirige o carro do bot ----------
function largar(sala, p) {
  p.mapa = F.sortear(F.MAPAS[sala.mapas[sala.fase]], sala.semente);
  p.carro = F.criarCarro(p.mapa, { ...p.up }, 120, p.veiculo);
  p.piloto = { acum: 0, parado: 0, capotado: 0, posto: 0, seco: 0, galao: 0, distraido: false, humor: 0, recorde: 0, semAvanco: 0 };
}

// avança o carro dt segundos. Devolve true quando cruza a chegada.
function dirigir(p, dt) {
  const n = NIVEIS[p.nivel], s = p.piloto, m = p.mapa, galoes = F.galoes(m);
  s.acum += dt;
  for (; s.acum >= F.DT; s.acum -= F.DT) {
    if (s.capotado > 0) { if ((s.capotado -= F.DT) <= 0) p.carro = F.reerguer(m, p.carro); continue; }
    if (s.posto > 0) { if ((s.posto -= F.DT) <= 0) { p.carro = F.abastecer(m, p.carro); s.seco = 0; } continue; }
    const c = p.carro, ang = Math.atan2(c.b.y - c.a.y, c.b.x - c.a.x), vel = (c.b.x - c.b.px) / F.DT;
    if ((s.humor -= F.DT) <= 0) { s.humor = 1; s.distraido = Math.random() < n.distraido; }
    F.passo(m, c, c.noChao ? { gas: ang < 1.2 && vel < n.vmax, freio: false }
      : { gas: s.distraido || ang < -0.2, freio: !s.distraido && ang > 0.3 });
    if (c.premio) {
      p.giros += c.premio.giros;
      const alto = c.premio.altura >= F.SALTO_ALTO ? c.premio.altura : 0;
      p.salto = Math.max(p.salto, alto);
      p.pontos += 2 * c.premio.giros + (alto ? 1 : 0);
    }
    const x = (c.a.x + c.b.x) / 2;
    if (x > galoes[s.galao]) { c.fuel = c.tanque; s.galao++; }
    if (c.capotou) { s.capotado = 2; continue; }
    s.seco = c.fuel <= 0 ? s.seco + F.DT : 0;
    if ((c.noChao && s.seco > 0 && (Math.abs(vel) < 70 || s.seco > 2.5)) || s.seco > 5) s.posto = 6;
    if (x > s.recorde + 50) { s.recorde = x; s.semAvanco = 0; }
    else if ((s.semAvanco += F.DT) > 8) { p.carro = F.reerguer(m, c); s.semAvanco = 0; } // encalhou
    if (x >= m.len) return true;
  }
  return false;
}

const posicao = p => {
  const { a, b } = p.carro;
  return { t: 'pos', id: p.id, x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2), a: +Math.atan2(b.y - a.y, b.x - a.x).toFixed(2), f: p.piloto.posto > 0 };
};

module.exports = { NOMES, NIVEIS, pensar, queimada, largar, dirigir, posicao };
