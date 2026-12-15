// Partida da Arena de Robôs (servidor): montar os programas, batalhar, ajustar e repetir.
const M = require('./public/robos-motor.js');

const BATALHAS = 3, AJUSTE_S = 60, APLAUSO_S = 5;
const MODELOS_BOT = { facil: ['basico', 'torre'], medio: ['girador', 'medroso', 'cacador'], dificil: ['cacador', 'torre'] };
const lista = sala => [...sala.jogadores.values()];

function montar(sala, segundos) {
  sala.fase = 'montar';
  sala.tempo = segundos;
  sala.avisado = '';
  lista(sala).forEach(p => { p.pronto = !!p.nivel; });
}

// m: { montagem: 60|180|300|600 }
function comecar(sala, m) {
  sala.estado = 'jogando';
  sala.batalha = 0;
  sala.ultimo = null;
  lista(sala).forEach((p, i) => {
    if (p.nivel) { const nomes = MODELOS_BOT[p.nivel] || MODELOS_BOT.medio; p.programa = M.PRONTOS[nomes[i % nomes.length]].programa; }
  });
  montar(sala, [60, 180, 300, 600].includes(m.montagem) ? m.montagem : 300);
}

// mensagens do jogador durante a montagem
function mensagem(sala, p, m) {
  if (sala.estado !== 'jogando' || sala.fase !== 'montar') return;
  if (m.t === 'programa') p.programa = M.validar(m.p);
  else if (m.t === 'pronto') p.pronto = !!m.v;
}

function tick(sala, dt, avisar) {
  if (sala.fase === 'montar') {
    sala.tempo -= dt;
    const jogadores = lista(sala);
    if (sala.tempo <= 0 || jogadores.every(p => p.pronto)) {
      sala.mundo = M.criar(jogadores.map(p => ({ id: p.id, nome: p.nome, cor: p.cor, programa: p.programa || M.PRONTOS.basico.programa })));
      sala.fase = 'batalha';
      sala.espera = 3;
      sala.fim = 0;
      return;
    }
    const prontos = jogadores.filter(p => p.pronto).map(p => p.id);
    const chave = `${Math.ceil(sala.tempo)}|${prontos}|${jogadores.length}`;
    if (chave === sala.avisado) return; // só manda quando muda
    sala.avisado = chave;
    return avisar({ t: 'montar', tempo: Math.ceil(sala.tempo), batalha: sala.batalha + 1, total: BATALHAS, prontos, jogadores: jogadores.length, ultimo: sala.ultimo });
  }

  const mundo = sala.mundo;
  if (sala.espera > 0) sala.espera -= dt;
  else if (!sala.fim) {
    M.passo(mundo, dt);
    if (M.terminou(mundo)) {
      sala.ultimo = M.resultado(mundo);
      sala.ultimo.forEach(r => { const p = sala.jogadores.get(r.id); if (p) p.pontos += r.pontos; });
      sala.fim = APLAUSO_S;
      sala.batalha++;
    }
  } else if ((sala.fim -= dt) <= 0) {
    if (sala.batalha < BATALHAS) return montar(sala, AJUSTE_S);
    sala.estado = 'fim';
    return avisar({ t: 'fim', jogadores: lista(sala).map(p => ({ nome: p.nome, cor: p.cor, pontos: p.pontos })) });
  }
  avisar({
    t: 'estado', tempo: Math.floor(mundo.t), espera: Math.max(0, sala.espera), batalha: sala.fim ? sala.batalha : sala.batalha + 1, total: BATALHAS,
    robos: mundo.robos.map(r => [r.id, r.nome, r.cor, r.x | 0, r.y | 0, +r.ang.toFixed(2), Math.ceil(r.energia), r.vivo ? 1 : 0, r.acao]),
    balas: mundo.balas.map(b => [b.x | 0, b.y | 0, b.tipo === 'forte' ? 1 : 0, +Math.atan2(b.vy, b.vx).toFixed(2)]),
    eventos: mundo.eventos.splice(0),
    resultado: sala.fim ? sala.ultimo : null,
  });
}

module.exports = { comecar, mensagem, tick, BATALHAS };
