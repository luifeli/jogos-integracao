// Jogadores controlados pelo servidor, para treinar. Usam as mesmas regras dos jogadores de verdade.
const F = require('./public/fisica.js');

const NOMES = ['Zeca', 'Bia', 'Tonho', 'Juju', 'Maguila', 'Nina', 'Pipoca'];
// Guerra de Tinta: erro = pontaria (radianos), reacao = segundos até atirar em quem apareceu, alcance = até onde atira
// Morro Acima: vmax = velocidade que o bot se permite, distraido = segura o acelerador no ar (capota)
const NIVEIS = {
  facil:   { erro: 0.28, reacao: 0.9,  alcance: 420, vmax: 260, distraido: 0.3 },
  medio:   { erro: 0.13, reacao: 0.45, alcance: 550, vmax: 360, distraido: 0.1 },
  dificil: { erro: 0.04, reacao: 0.2,  alcance: 700, vmax: 900, distraido: 0 },
};

// ---------- Guerra de Tinta: decide as "teclas" do bot ----------
function pensar(sala, p, dt, { naParede, temVisao, arena }) {
  const n = NIVEIS[p.nivel], c = p.cabeca ||= { mirando: 0, lado: 1, troca: 0, destino: null, pausa: 0 };
  const dist = o => Math.hypot(o.x - p.x, o.y - p.y);
  const alvo = [...sala.jogadores.values()].filter(o => o !== p && o.vida > 0).sort((a, b) => dist(a) - dist(b))
    .find(o => dist(o) < n.alcance && temVisao(p, o));

  if ((c.troca -= dt) <= 0) { // de tempos em tempos muda o lado do desvio e a pontaria erra diferente
    c.troca = 0.5 + Math.random();
    c.lado = Math.random() < 0.5 ? -1 : 1;
    c.desvio = (Math.random() - 0.5) * 2 * n.erro;
  }

  let rumo;
  if (alvo) { // vê alguém: chega perto, anda de lado e atira
    c.mirando += dt;
    const direcao = Math.atan2(alvo.y - p.y, alvo.x - p.x);
    p.input.ang = direcao + c.desvio;
    p.input.tiro = c.mirando >= n.reacao;
    rumo = direcao + (dist(alvo) > 260 ? c.lado * 0.5 : dist(alvo) < 150 ? Math.PI : c.lado * Math.PI / 2);
  } else { // passeia: vai atrás de um poder ou de um ponto qualquer
    c.mirando = 0;
    p.input.tiro = false;
    if (!c.destino || dist(c.destino) < 40 || (c.pausa += dt) > 5) {
      const poderes = sala.itens.filter(i => !i.armadilha && i.volta <= 0);
      const inimigos = [...sala.jogadores.values()].filter(o => o !== p && o.vida > 0);
      const lista = poderes.length && Math.random() < 0.5 ? poderes : inimigos;
      c.destino = lista[Math.random() * lista.length | 0] || { x: Math.random() * arena.w, y: Math.random() * arena.h };
      c.pausa = 0;
    }
    rumo = Math.atan2(c.destino.y - p.y, c.destino.x - p.x);
    p.input.ang = rumo;
  }

  // contorna obstáculos: tenta o rumo desejado e vai abrindo o ângulo até achar caminho livre
  const livre = [0, 0.8, 1.6, 2.4].flatMap(a => [a * c.lado, -a * c.lado]).map(a => rumo + a)
    .find(a => !naParede(p.x + Math.cos(a) * 45, p.y + Math.sin(a) * 45, 17));
  const x = livre === undefined ? 0 : Math.cos(livre), y = livre === undefined ? 0 : Math.sin(livre);
  Object.assign(p.input, { w: y < -0.38, s: y > 0.38, a: x < -0.38, d: x > 0.38 });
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

module.exports = { NOMES, NIVEIS, pensar, largar, dirigir, posicao };
