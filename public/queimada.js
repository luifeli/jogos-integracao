// Cliente da Bola Queimada: só envia teclas e desenha o que o servidor manda.
(() => {
  const CORES = ['#2f6fed', '#e0393e'], NOMES = ['Azul', 'Vermelho'];
  const PODERES = {
    fogo:   { icone: '🔥', nome: 'Bola de fogo', desc: 'seu próximo arremesso não dá para agarrar' },
    tripla: { icone: '🎯', nome: 'Bola tripla', desc: 'seu próximo arremesso sai em três' },
    escudo: { icone: '🛡️', nome: 'Escudo', desc: 'segura uma queimada' },
    turbo:  { icone: '⚡', nome: 'Turbo', desc: 'você corre mais' },
  };
  const teclas = { w: false, a: false, s: false, d: false, tiro: false };
  const mouse = { x: 0, y: 0 };
  let cliqueRapido = false, agarrar = false; // toques curtos não podem se perder entre um envio e outro
  let final = null; // puxada solta: vai em alguns envios para não se perder
  let estado = null, avisos = [], destaque = null, ativo = false, ang = 0, timer = null, toque = false, posicoes = {};

  const MAPA = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd' };
  const tecla = v => e => {
    if (!ativo) return;
    if (MAPA[e.code]) { teclas[MAPA[e.code]] = v; e.preventDefault(); }
    if (e.code === 'Space') { if (v && !e.repeat) agarrar = true; e.preventDefault(); }
  };
  addEventListener('keydown', tecla(true));
  addEventListener('keyup', tecla(false));
  addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
  addEventListener('mousedown', e => {
    if (!ativo || toque || e.target !== tela) return;
    if (e.button === 0) estilingue.ligado() ? estilingue.comecar(e) : (teclas.tiro = cliqueRapido = true);
    if (e.button === 2) agarrar = true;
  });
  addEventListener('mouseup', e => {
    if (toque || e.button !== 0) return;
    teclas.tiro = false;
    const puxada = ativo && estilingue.soltar();
    if (puxada) final = { ...puxada, vezes: 3 };
  });
  addEventListener('blur', () => Object.keys(teclas).forEach(k => teclas[k] = false));

  // celular: analógico esquerdo anda, direito mira (arraste) e arremessa (solte)
  const analogicos = {};
  function aplicar() {
    const m = analogicos.mover, t = analogicos.mirar;
    Object.assign(teclas, { w: !!m && m.dy < -18, s: !!m && m.dy > 18, a: !!m && m.dx < -18, d: !!m && m.dx > 18 });
    teclas.tiro = !!t && Math.hypot(t.dx, t.dy) > 14;
    const rumo = teclas.tiro ? t : m && Math.hypot(m.dx, m.dy) > 14 ? m : null;
    if (rumo) ang = Math.atan2(rumo.dy, rumo.dx);
  }
  tela.addEventListener('pointerdown', e => {
    if (!ativo || e.pointerType !== 'touch') return;
    toque = true;
    const lado = e.clientX < innerWidth / 2 ? 'mover' : 'mirar';
    analogicos[lado] ||= { id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 };
    tela.setPointerCapture(e.pointerId);
  });
  tela.addEventListener('pointermove', e => {
    const a = Object.values(analogicos).find(a => a.id === e.pointerId);
    if (!a) return;
    const dx = e.clientX - a.ox, dy = e.clientY - a.oy, k = Math.min(1, 55 / (Math.hypot(dx, dy) || 1));
    a.dx = dx * k; a.dy = dy * k;
    aplicar();
  });
  const soltar = e => {
    for (const lado in analogicos) if (analogicos[lado].id === e.pointerId) delete analogicos[lado];
    if (toque && ativo) aplicar();
  };
  tela.addEventListener('pointerup', soltar);
  tela.addEventListener('pointercancel', soltar);
  $('agarra').addEventListener('pointerdown', e => {
    e.preventDefault();
    toque = true;
    // no celular o personagem se vira sozinho para a bola que vem
    const meu = estado?.jogadores.find(j => j.id === eu);
    if (meu) {
      const [b] = estado.bolas.filter(b => b[2] && b[3] !== meu.time).sort((a, b) => Math.hypot(a[0] - meu.x, a[1] - meu.y) - Math.hypot(b[0] - meu.x, b[1] - meu.y));
      if (b) ang = Math.atan2(-b[6], -b[5]);
    }
    agarrar = true;
  });

  function circulo(x, y, r, cor) { ctx.fillStyle = cor; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); }
  function escrever(texto, x, y, tam, cor = '#fff', max) {
    ctx.font = `bold ${tam}px system-ui`; ctx.textAlign = 'center';
    ctx.lineWidth = Math.max(3, tam / 8); ctx.strokeStyle = '#000'; ctx.lineJoin = 'round';
    ctx.strokeText(texto, x, y, max); ctx.fillStyle = cor; ctx.fillText(texto, x, y, max);
  }

  function quadra() {
    const { w, h, fundo } = arena, meio = w / 2;
    ctx.fillStyle = '#c98a4b'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#0000000d';
    for (let y = 0; y < h; y += 60) ctx.fillRect(0, y, w, 30); // tábuas
    ctx.fillStyle = '#2f6fed26'; ctx.fillRect(fundo, 0, meio - fundo, h);
    ctx.fillStyle = '#e0393e26'; ctx.fillRect(meio, 0, meio - fundo, h);
    ctx.fillStyle = '#e0393e66'; ctx.fillRect(0, 0, fundo, h);       // cemitério do vermelho
    ctx.fillStyle = '#2f6fed66'; ctx.fillRect(w - fundo, 0, fundo, h); // cemitério do azul
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, w - 6, h - 6);
    for (const x of [fundo, meio, w - fundo]) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    ctx.beginPath(); ctx.arc(meio, h / 2, 90, 0, 7); ctx.stroke();
    ctx.fillStyle = '#ffffff88'; ctx.font = 'bold 30px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('CEMITÉRIO', fundo / 2, h / 2, fundo - 10);
    ctx.fillText('CEMITÉRIO', w - fundo / 2, h / 2, fundo - 10);
  }

  function bola(x, y, fogo, viva, vx, vy) {
    if (viva) for (let i = 1; i < 4; i++) circulo(x - vx * i * 0.018, y - vy * i * 0.018, 11 - i * 2, fogo === 2 ? '#ff2d2d99' : fogo ? '#ff7a0077' : '#fff5');
    circulo(x + 3, y + 5, 11, '#0004');
    circulo(x, y, 11, fogo && fogo !== 2 ? '#ff5a1f' : '#ffd60a');
    ctx.strokeStyle = fogo && fogo !== 2 ? '#ffd60a' : '#d97706'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(x - 8, y, 10, -0.8, 0.8); ctx.stroke();
    circulo(x - 3, y - 4, 3, '#fffc');
  }

  function explicar(W, H) {
    const linhas = estado.rodada === 1 ? [
      'Bola no ar queima. Depois de bater na parede ou no chão, não.',
      toque || celular ? 'Arraste o dedo direito para mirar e solte para arremessar.' : estilingue.ligado() ? 'Clique, puxe para trás e solte. Puxou mais, mais forte. Espaço agarra.' : 'Segure o clique para dar força e solte. Espaço agarra.',
      'Barra cheia (vermelha): arremesso forte, não dá para agarrar.',
      'Agarre de frente, na hora certa. Com bola na mão, você rebate.',
      'Queimado joga do cemitério. Queimou alguém de lá, volta!',
      'No máximo 4 segundos com a bola na mão.',
      ...(estado.poderes ? Object.values(PODERES).map(p => `${p.icone} ${p.nome}: ${p.desc}`) : []),
    ] : [];
    const meu = estado.jogadores.find(j => j.id === eu);
    const passo = Math.min(28, (H - 180) / Math.max(1, linhas.length)), largo = Math.min(W - 20, 600), alto = 140 + linhas.length * passo, topo = (H - alto) / 2;
    ctx.fillStyle = '#000c'; ctx.fillRect(W / 2 - largo / 2, topo, largo, alto);
    escrever(Math.ceil(estado.espera), W / 2, topo + 66, 60);
    escrever(`Rodada ${estado.rodada} · você é do time ${NOMES[meu.time]}`, W / 2, topo + 100, 18, meu.time ? '#ff8a8e' : '#8cb4ff', largo - 20);
    linhas.forEach((t, i) => escrever(t, W / 2, topo + 132 + i * passo, Math.min(16, passo * 0.62), '#fff', largo - 24));
  }

  function desenharAnalogicos(W, H) {
    for (const [lado, rotulo, px] of [['mover', 'ANDAR', 90], ['mirar', 'ARREMESSAR', W - 100]]) {
      const a = analogicos[lado], x = a ? a.ox : px, y = a ? a.oy : H - 90;
      ctx.globalAlpha = a ? 0.85 : 0.45;
      circulo(x, y, 58, '#0008');
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 58, 0, 7); ctx.stroke();
      circulo(x + (a ? a.dx : 0), y + (a ? a.dy : 0), 26, lado === 'mirar' ? '#ffd60a' : '#fff');
      ctx.globalAlpha = 1;
      if (!a) escrever(rotulo, x, y - 68, 12);
    }
  }

  function desenhar() {
    if (!ativo) return;
    requestAnimationFrame(desenhar);
    const W = tela.width, H = tela.height;
    ctx.fillStyle = '#1b1410'; ctx.fillRect(0, 0, W, H);
    const meu = estado?.jogadores.find(j => j.id === eu);
    if (!meu) return;
    const z = Math.max(0.5, Math.min(1.2, W / 1100, H / 700));
    // câmera segue o jogador sem sair da quadra; se couber inteira, fica centralizada
    const eixo = (pos, tamTela, tam) => tam * z <= tamTela ? (tam - tamTela / z) / 2 : Math.max(-20, Math.min(tam + 20 - tamTela / z, pos - tamTela / 2 / z));
    const cx = eixo(meu.x, W, arena.w), cy = eixo(meu.y, H, arena.h);
    if (!toque) ang = Math.atan2(mouse.y / z + cy - meu.y, mouse.x / z + cx - meu.x);
    const puxada = estilingue.ler() || final;
    if (puxada) ang = puxada.ang;
    const agora = performance.now(), tempo = agora / 1000;

    ctx.save();
    ctx.scale(z, z);
    ctx.translate(-cx, -cy);
    quadra();
    estado.itens.forEach(([x, y, tipo]) => A.item(ctx, x, y, PODERES[tipo].icone, tempo));
    for (const j of estado.jogadores) {
      const p = posicoes[j.id] ||= { x: j.x, y: j.y, andou: 0 };
      if (p.x !== j.x || p.y !== j.y) Object.assign(p, { x: j.x, y: j.y, andou: agora });
      const mira = j.id === eu ? ang : j.ang;
      if (j.id === eu) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(j.x, j.y, 27, 0, 7); ctx.stroke(); }
      if (j.agarra) { ctx.strokeStyle = '#7dff9b'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(j.x, j.y, 30, mira - 1.35, mira + 1.35); ctx.stroke(); }
      ctx.globalAlpha = j.fora ? 0.7 : 1;
      A.jogador(ctx, { x: j.x, y: j.y, ang: mira, cor: CORES[j.time], andando: agora - p.andou < 120, tempo, queimada: true });
      ctx.globalAlpha = 1;
      if (j.mao) {
        bola(j.x + Math.cos(mira) * 22, j.y + Math.sin(mira) * 22, j.prox === 'fogo');
        if (j.mao < 1.5) escrever(Math.ceil(j.mao), j.x + 30, j.y - 24, 18, '#ffd60a');
      }
      if (j.escudo) { ctx.strokeStyle = '#7fd4ff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(j.x, j.y, 25, 0, 7); ctx.stroke(); }
      if (j.carga > 0) { // força do arremesso
        ctx.fillStyle = '#000a'; ctx.fillRect(j.x - 22, j.y + 28, 44, 8);
        ctx.fillStyle = j.carga >= 1 ? '#ff5a4f' : '#ffd60a'; ctx.fillRect(j.x - 21, j.y + 29, 42 * j.carga, 6);
        if (j.carga >= 1 && j.id === eu) escrever('FORTE!', j.x, j.y + 52, 14, '#ff5a4f');
        if (j.id === eu) { ctx.setLineDash([8, 8]); ctx.strokeStyle = '#fff7'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(j.x + Math.cos(mira) * 36, j.y + Math.sin(mira) * 36); ctx.lineTo(j.x + Math.cos(mira) * (150 + 450 * j.carga), j.y + Math.sin(mira) * (150 + 450 * j.carga)); ctx.stroke(); ctx.setLineDash([]); }
      }
      escrever((j.prox ? PODERES[j.prox].icone : '') + (j.turbo ? '⚡' : '') + j.nome, j.x, j.y - 28, 13);
    }
    estado.bolas.forEach(([x, y, viva, , fogo, vx, vy]) => bola(x, y, fogo, viva, vx, vy));
    ctx.restore();

    const vivos = t => estado.jogadores.filter(j => j.time === t && !j.fora).length;
    const t = Math.ceil(estado.tempo);
    ctx.fillStyle = '#000b'; ctx.fillRect(W / 2 - 170, 8, 340, 54);
    escrever(`${estado.placar[0]}  x  ${estado.placar[1]}`, W / 2, 34, 24);
    escrever(`rodadas · ${t / 60 | 0}:${String(t % 60).padStart(2, '0')}`, W / 2, 55, 13);
    escrever('Queime todos da outra quadra. No fim do tempo, vence quem tiver mais gente.', W / 2, 78, 13, '#fff', W - 20);
    escrever(`Azul · ${vivos(0)}`, W / 2 - 112, 42, 18, '#8cb4ff');
    escrever(`${vivos(1)} · Vermelho`, W / 2 + 108, 42, 18, '#ff8a8e');
    avisos = avisos.filter(a => a.ate > agora);
    ctx.textAlign = 'left'; ctx.font = 'bold 14px system-ui'; ctx.fillStyle = '#fff';
    avisos.forEach((a, i) => ctx.fillText(a.texto, 12, 104 + i * 20));
    if (destaque && destaque.ate > agora) escrever(destaque.texto, W / 2, H * 0.24, Math.min(46, W / 16), destaque.cor, W - 20);
    if (meu.fora && estado.espera <= 0 && !estado.pausa) escrever('No cemitério: queime alguém para voltar!', W / 2, celular ? 86 : H - 70, 18, '#ffd60a', W - 20);
    estilingue.desenhar();
    if (celular || toque) desenharAnalogicos(W, H);
    if (estado.espera > 0) explicar(W, H);
    else if (estado.pausa > 0) escrever(estado.venceu === null ? 'Rodada empatada!' : `Time ${NOMES[estado.venceu]} venceu a rodada!`, W / 2, H / 2, Math.min(44, W / 16), '#ffd60a', W - 20);
  }

  function parar() {
    ativo = false;
    delete analogicos.mover; delete analogicos.mirar;
    Object.keys(teclas).forEach(k => teclas[k] = false);
    estilingue.de = final = null;
    clearInterval(timer);
    tela.style.display = 'none';
    $('agarra').style.display = 'none';
    $('mudo').hidden = true;
    S.trilha?.(false);
  }

  jogos.queimada = {
    iniciar() {
      if (ativo) return;
      ativo = true; estado = null; avisos = []; destaque = null; posicoes = {}; agarrar = cliqueRapido = false;
      tela.style.display = 'block';
      if (celular) $('agarra').style.display = 'block';
      $('mudo').hidden = false;
      S.trilha?.(true);
      timer = setInterval(() => {
        const puxada = estilingue.ler() || final;
        enviar({ t: 'input', ...teclas, tiro: teclas.tiro || cliqueRapido, pega: agarrar, ang, ...(puxada && { tiro: true, ang: puxada.ang, forca: puxada.forca }) });
        if (final && !--final.vezes) final = null;
        cliqueRapido = agarrar = false;
      }, 1000 / 30);
      desenhar();
    },
    receber(m) {
      const agora = performance.now();
      if (m.t === 'estado') {
        estado = m;
        const meu = m.jogadores.find(j => j.id === eu);
        for (const [som, x, y] of m.sons) { // mais baixo quanto mais longe
          const volume = meu ? Math.max(0, 1 - Math.hypot(x - meu.x, y - meu.y) / 1400) : 0;
          if (volume < 0.05) continue;
          if (som === 'agarrou') S.poder?.();
          else if (som === 'rebateu') S.escudo?.();
          else S.disparo?.(som === 'fogo' ? 'canhao' : 'bolha', volume);
        }
      } else if (m.t === 'queimou') {
        avisos.push({ texto: m.de ? `${m.de} queimou ${m.em}${m.voltou ? ' e voltou!' : ''}` : `${m.em} foi queimado`, ate: agora + 4000 });
        if (m.emId === eu || m.deId === eu) {
          destaque = m.emId === eu
            ? { texto: 'QUEIMADO! Vá para o cemitério', cor: '#ff3b30', ate: agora + 1800 }
            : { texto: (S.GRITOS[m.frase] || S.GRITOS.vacilou).toUpperCase() + (m.voltou ? ' Você voltou!' : ''), cor: '#ffd60a', ate: agora + 1500 };
          S.grito?.(m.frase);
        }
      } else if (m.t === 'pegou') {
        if (m.id === eu) { destaque = { texto: `${PODERES[m.tipo].icone} ${PODERES[m.tipo].nome}!`, cor: '#fff', ate: agora + 1500 }; S.poder?.(); }
      } else if (m.t === 'fim') {
        parar();
        $('resTitulo').textContent = `${m.venceu === null ? 'Empate' : `Time ${NOMES[m.venceu]} venceu`} · ${m.placar[0]} x ${m.placar[1]}`;
        $('resLista').replaceChildren();
        m.jogadores.sort((a, b) => b.pontos - a.pontos).forEach((j, i) => item($('resLista'), `${i + 1}º ${j.nome}: ${j.pontos} ${j.pontos === 1 ? 'queimada' : 'queimadas'}`, CORES[j.time]));
        $('oficina').hidden = true;
        $('voltar').hidden = false;
        mostrar('resultado');
        S.campeao?.();
      }
    },
  };
})();
