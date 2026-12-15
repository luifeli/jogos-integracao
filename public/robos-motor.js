// Motor da Arena de Robôs. Roda no servidor (batalha) e no navegador (treino).
// O programa de um robô é só dados: listas de [comando, valor]. Nada de código do jogador é executado.
(function () {
  const ARENA = { w: 1600, h: 1000 };
  const R = 24, VEL = 150, GIRO = Math.PI, VISAO = 700, CONE = Math.PI / 6;
  const DURACAO = 120, APERTO = 60; // depois de APERTO segundos todo mundo perde energia, para a batalha acabar
  const TIROS = { fraco: { custo: 2, dano: 6, vel: 750, recarga: 0.4 }, forte: { custo: 5, dano: 15, vel: 550, recarga: 0.9 } };

  const COMANDOS = {
    frente:    { icone: '⬆', nome: 'Andar para frente', valores: [50, 100, 200, 400] },
    tras:      { icone: '⬇', nome: 'Andar para trás', valores: [50, 100, 200, 400] },
    direita:   { icone: '↻', nome: 'Girar à direita', valores: [15, 30, 45, 90, 135, 180], unidade: '°' },
    esquerda:  { icone: '↺', nome: 'Girar à esquerda', valores: [15, 30, 45, 90, 135, 180], unidade: '°' },
    inimigo:   { icone: '🎯', nome: 'Mirar no inimigo' },
    fugir:     { icone: '🏃', nome: 'Virar de costas para o inimigo' },
    procurar:  { icone: '👀', nome: 'Girar até ver alguém' },
    aleatorio: { icone: '🎲', nome: 'Girar para um lado qualquer' },
    atirar:    { icone: '💥', nome: 'Atirar', valores: ['fraco', 'forte'] },
    esperar:   { icone: '⏸', nome: 'Esperar', valores: [0.5, 1, 2], unidade: 's' },
  };
  // em ordem de prioridade: a de cima interrompe as de baixo
  const EVENTOS = { parede: 'Bati na parede', tiro: 'Levei um tiro', energia: 'Pouca energia', vi: 'Vi um inimigo' };
  const PRIORIDADE = { parede: 4, tiro: 3, energia: 2, vi: 1 };
  const MAX_ROTINA = 16, MAX_REACAO = 6;

  const prog = (rotina, vi = [], tiro = [], parede = [], energia = []) => ({ rotina, vi, tiro, parede, energia });
  const PRONTOS = {
    basico: { nome: 'Básico', programa: prog([['frente', 100], ['direita', 90]], [['atirar', 'fraco']], [], [['tras', 100], ['direita', 135]]) },
    cacador: { nome: 'Caçador', programa: prog([['frente', 200], ['procurar'], ['aleatorio'], ['frente', 200]], [['inimigo'], ['atirar', 'fraco'], ['esperar', 0.5]], [['direita', 90], ['frente', 100]], [['tras', 50], ['direita', 135]]) },
    medroso: { nome: 'Medroso', programa: prog([['frente', 200], ['direita', 90]], [['inimigo'], ['atirar', 'forte'], ['fugir'], ['frente', 200]], [['direita', 45], ['frente', 200]], [['direita', 135]], [['fugir'], ['frente', 400]]) },
    torre: { nome: 'Torre', programa: prog([['direita', 45]], [['inimigo'], ['atirar', 'forte']], [['direita', 90], ['frente', 200], ['procurar']], [['direita', 90], ['frente', 100]]) },
    girador: { nome: 'Girador', programa: prog([['frente', 100], ['direita', 45]], [['inimigo'], ['atirar', 'forte'], ['direita', 45], ['frente', 100]], [['direita', 90], ['frente', 200]], [['tras', 100], ['esquerda', 135]]) },
  };

  // aceita só o que existe; o resto é descartado (o programa vem da internet)
  function validar(entrada) {
    const lista = (l, max) => (Array.isArray(l) ? l : []).slice(0, max).flatMap(passo => {
      if (!Array.isArray(passo) || !Object.hasOwn(COMANDOS, passo[0])) return [];
      const { valores } = COMANDOS[passo[0]];
      if (!valores) return [[passo[0]]];
      return [[passo[0], valores.includes(passo[1]) ? passo[1] : valores[0]]];
    });
    const e = entrada && typeof entrada === 'object' ? entrada : {};
    return prog(lista(e.rotina, MAX_ROTINA), ...['vi', 'tiro', 'parede', 'energia'].map(k => lista(e[k], MAX_REACAO)));
  }

  const dif = a => Math.atan2(Math.sin(a), Math.cos(a)); // diferença de ângulo entre -180° e 180°

  // jogadores: [{ id, nome, cor, programa }]
  function criar(jogadores, sorte = Math.random) {
    const n = jogadores.length, giro = sorte() * 7;
    const robos = jogadores.map((j, i) => { // começam em volta do centro, todos à mesma distância
      const a = giro + i / n * 2 * Math.PI;
      return {
        id: j.id, nome: j.nome, cor: j.cor, prog: validar(j.programa),
        x: ARENA.w / 2 + Math.cos(a) * 620, y: ARENA.h / 2 + Math.sin(a) * 390, ang: sorte() * 7,
        energia: 100, vivo: true, arma: 0, visto: null, dano: 0, abates: 0, sobreviveu: 0,
        rotina: { i: 0, resto: null }, reacao: null, avisos: {}, ultimaEnergia: -9, acao: '',
      };
    });
    return { t: 0, robos, balas: [], eventos: [], sorte };
  }

  function morrer(mundo, r, autor) {
    if (!r.vivo) return;
    r.vivo = false; r.energia = 0;
    r.sobreviveu = mundo.robos.filter(o => !o.vivo && o !== r).length;
    if (autor && autor !== r) autor.abates++;
    mundo.eventos.push(['morreu', r.x | 0, r.y | 0, r.id, autor && autor !== r ? autor.id : 0]);
  }

  // anda dist pixels; devolve false se bateu
  function andar(mundo, r, dist) {
    const x = r.x + Math.cos(r.ang) * dist, y = r.y + Math.sin(r.ang) * dist;
    const fora = x < R || y < R || x > ARENA.w - R || y > ARENA.h - R;
    const outro = mundo.robos.find(o => o !== r && o.vivo && Math.hypot(o.x - x, o.y - y) < 2 * R && Math.hypot(o.x - x, o.y - y) < Math.hypot(o.x - r.x, o.y - r.y));
    if (fora || outro) return false;
    r.x = x; r.y = y;
    return true;
  }

  // gira no máximo o que dá em dt; devolve true quando chega no alvo
  function virar(r, alvo, dt) {
    const falta = dif(alvo - r.ang), passo = GIRO * dt;
    if (Math.abs(falta) <= passo) { r.ang = alvo; return true; }
    r.ang += Math.sign(falta) * passo;
    return false;
  }

  // executa um comando; devolve true quando terminou
  function executar(mundo, r, est, [cmd, v], dt) {
    if (cmd === 'frente' || cmd === 'tras') {
      est.resto ??= v;
      const d = Math.min(VEL * dt, est.resto);
      if (!andar(mundo, r, cmd === 'tras' ? -d : d)) { r.avisos.parede = true; return true; }
      return (est.resto -= d) <= 0;
    }
    if (cmd === 'direita' || cmd === 'esquerda' || cmd === 'aleatorio') {
      est.resto ??= cmd === 'aleatorio' ? (mundo.sorte() * 2 - 1) * Math.PI : (cmd === 'direita' ? 1 : -1) * v * Math.PI / 180;
      const d = Math.sign(est.resto) * Math.min(Math.abs(est.resto), GIRO * dt);
      r.ang += d;
      return Math.abs(est.resto -= d) < 0.001;
    }
    if (cmd === 'inimigo' || cmd === 'fugir') {
      if (!r.visto) return true;
      est.resto = (est.resto ?? 1.5) - dt;
      const alvo = Math.atan2(r.visto.y - r.y, r.visto.x - r.x) + (cmd === 'fugir' ? Math.PI : 0);
      return virar(r, alvo, dt) || est.resto <= 0;
    }
    if (cmd === 'procurar') {
      if (r.enxerga) return true;
      est.resto ??= 2 * Math.PI;
      r.ang += GIRO * dt;
      return (est.resto -= GIRO * dt) <= 0;
    }
    if (cmd === 'atirar') {
      if (r.arma > 0) return false;
      const tiro = TIROS[v];
      if (r.energia > tiro.custo) { // não se mata atirando
        r.energia -= tiro.custo;
        r.arma = tiro.recarga;
        mundo.balas.push({ x: r.x + Math.cos(r.ang) * R, y: r.y + Math.sin(r.ang) * R, vx: Math.cos(r.ang) * tiro.vel, vy: Math.sin(r.ang) * tiro.vel, dono: r.id, tipo: v });
        mundo.eventos.push(['tiro', r.x | 0, r.y | 0, v, +r.ang.toFixed(2)]);
      }
      return true;
    }
    est.resto ??= v; // esperar
    return (est.resto -= dt) <= 0;
  }

  function pensar(mundo, r, dt) {
    r.arma -= dt;
    // o que ele enxerga: o inimigo mais perto dentro do cone à frente
    let perto = VISAO;
    r.enxerga = false;
    for (const o of mundo.robos) {
      if (o === r || !o.vivo) continue;
      const d = Math.hypot(o.x - r.x, o.y - r.y);
      if (d < perto && Math.abs(dif(Math.atan2(o.y - r.y, o.x - r.x) - r.ang)) < CONE) { perto = d; r.visto = { x: o.x, y: o.y }; r.enxerga = true; }
    }
    if (r.enxerga) r.avisos.vi = true;
    if (r.energia < 30 && mundo.t - r.ultimaEnergia > 4) r.avisos.energia = true;

    // uma reação só é interrompida por outra mais importante
    for (const ev of Object.keys(EVENTOS)) {
      if (!r.avisos[ev] || !r.prog[ev].length || PRIORIDADE[ev] <= (r.reacao ? PRIORIDADE[r.reacao.ev] : 0)) continue;
      r.reacao = { ev, i: 0, resto: null };
      if (ev === 'energia') r.ultimaEnergia = mundo.t;
      break;
    }
    r.avisos = {};

    const est = r.reacao || r.rotina, lista = r.reacao ? r.prog[r.reacao.ev] : r.prog.rotina;
    r.acao = r.reacao ? EVENTOS[r.reacao.ev] : '';
    if (!lista.length) return;
    if (executar(mundo, r, est, lista[est.i], dt)) {
      est.resto = null;
      if (++est.i >= lista.length) { if (r.reacao) r.reacao = null; else est.i = 0; }
    }
  }

  function passo(mundo, dt) {
    mundo.t += dt;
    for (const r of mundo.robos) if (r.vivo) pensar(mundo, r, dt);
    mundo.balas = mundo.balas.filter(b => {
      for (let s = 0; s < 3; s++) { // subpassos para não atravessar
        b.x += b.vx * dt / 3; b.y += b.vy * dt / 3;
        const alvo = mundo.robos.find(o => o.vivo && o.id !== b.dono && Math.hypot(o.x - b.x, o.y - b.y) < R);
        if (!alvo) continue;
        const tiro = TIROS[b.tipo], autor = mundo.robos.find(o => o.id === b.dono);
        const dano = Math.min(tiro.dano, alvo.energia);
        alvo.energia -= dano;
        alvo.avisos.tiro = true;
        if (autor) { autor.dano += dano; if (autor.vivo) autor.energia = Math.min(150, autor.energia + tiro.custo * 2); }
        mundo.eventos.push(['acerto', b.x | 0, b.y | 0, b.tipo, Math.round(dano)]);
        if (alvo.energia <= 0) morrer(mundo, alvo, autor);
        return false;
      }
      return b.x > 0 && b.y > 0 && b.x < ARENA.w && b.y < ARENA.h;
    });
    if (mundo.t > APERTO) for (const r of mundo.robos) if (r.vivo && (r.energia -= 2 * dt) <= 0) morrer(mundo, r);
  }

  const vivos = mundo => mundo.robos.filter(r => r.vivo);
  const terminou = mundo => vivos(mundo).length <= 1 || mundo.t >= DURACAO;

  // pontos da batalha: dano causado + 20 por robô destruído + 10 por robô que caiu antes + 30 para o último em pé
  function resultado(mundo) {
    const sobraram = vivos(mundo), caidos = mundo.robos.length - sobraram.length;
    return mundo.robos.map(r => {
      const caiuAntes = r.vivo ? caidos : r.sobreviveu;
      const pontos = Math.round(r.dano) + 20 * r.abates + 10 * caiuAntes + (r.vivo && sobraram.length === 1 ? 30 : 0);
      return { id: r.id, nome: r.nome, cor: r.cor, pontos, dano: Math.round(r.dano), abates: r.abates, vivo: r.vivo, energia: Math.round(r.energia) };
    }).sort((a, b) => b.pontos - a.pontos);
  }

  const M = { ARENA, R, VISAO, CONE, COMANDOS, EVENTOS, PRONTOS, MAX_ROTINA, MAX_REACAO, validar, criar, passo, terminou, resultado };
  if (typeof module !== 'undefined') module.exports = M;
  else window.M = M;
})();
