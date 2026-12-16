// Cliente da Guerra de Tinta: só envia teclas e desenha o que o servidor manda.
(() => {
  const teclas = { w: false, a: false, s: false, d: false, tiro: false };
  const mouse = { x: 0, y: 0 };
  let estado = null, manchas = [], abates = [], ativo = false, ang = 0, timer = null, grito = null, posicoes = {}, ursos = {}, avisoItem = null, contou = 0, final = null, granada = 0, explosoes = [], tremor = 0, antes = 0; // granada: envios que faltam do pulso de lançar
  const chao = document.createElement('canvas'); // cenário pronto, copiado a cada quadro

  const MAPA_TECLA = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd' };
  const tecla = v => e => { if (ativo && MAPA_TECLA[e.code]) { teclas[MAPA_TECLA[e.code]] = v; e.preventDefault(); } };
  addEventListener('keydown', e => { if (ativo && !e.repeat && ['KeyG', 'KeyE', 'KeyQ'].includes(e.code)) granada = 4; });
  addEventListener('keydown', tecla(true));
  addEventListener('keyup', tecla(false));
  // o celular também dispara eventos de mouse; depois do primeiro toque eles são ignorados
  let toque = false;
  addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
  addEventListener('mousedown', e => { if (ativo && !toque && e.button === 0 && e.target === tela) estilingue.ligado() ? estilingue.comecar(e) : (teclas.tiro = true); if (ativo && !toque && e.button === 2 && e.target === tela) granada = 4; });
  tela.addEventListener('contextmenu', e => { if (ativo) e.preventDefault(); }); // botão direito lança granada
  addEventListener('mouseup', e => {
    if (toque) return;
    teclas.tiro = false;
    const puxada = ativo && e.button === 0 && estilingue.soltar();
    if (puxada && puxada.forca) final = { ang: puxada.ang, vezes: 3 }; // um disparo ao soltar
  });

  // dois analógicos na tela: metade esquerda anda, metade direita mira e atira
  const analogicos = {};
  function aplicar() {
    const m = analogicos.mover, t = analogicos.mirar;
    Object.assign(teclas, { w: !!m && m.dy < -18, s: !!m && m.dy > 18, a: !!m && m.dx < -18, d: !!m && m.dx > 18 });
    teclas.tiro = !!t && Math.hypot(t.dx, t.dy) > 14;
    const rumo = teclas.tiro ? t : m && Math.hypot(m.dx, m.dy) > 14 ? m : null; // sem mirar, olha para onde anda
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

  const nomeTime = i => (sala?.nomesTimes || ['Azul', 'Vermelho'])[i];
  function desenharAnalogicos(W, H) {
    for (const [lado, rotulo, px] of [['mover', 'ANDAR', 90], ['mirar', 'MIRAR', W - 90]]) {
      const a = analogicos[lado], x = a ? a.ox : px, y = a ? a.oy : H - 90;
      ctx.globalAlpha = a ? 0.85 : 0.45;
      circulo(x, y, 58, '#0008');
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 58, 0, 7); ctx.stroke();
      circulo(x + (a ? a.dx : 0), y + (a ? a.dy : 0), 26, lado === 'mirar' ? '#ff5a4f' : '#fff');
      ctx.globalAlpha = 1;
      if (!a) { ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(rotulo, x, y - 68); }
    }
  }
  addEventListener('blur', () => Object.keys(teclas).forEach(k => teclas[k] = false));

  function circulo(x, y, r, cor) {
    ctx.fillStyle = cor;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }

  // durante a contagem regressiva o jogo explica o que está ligado
  function explicar(W, H) {
    const linhas = [['GRANADAS', '#ffd60a'], [`💣 ${toque || celular ? 'Botão 💣' : 'G ou botão direito'} lança até onde você mira`, '#fff'], ['Explode em 1,6 s e pinta quem estiver perto. Parede protege.', '#fff'], ['Cuidado: pinta você também! Ganha 1 a cada 12 s (máx. 3).', '#fff']];
    const bloco = (titulo, lista) => { linhas.push([titulo, '#ffd60a']); Object.values(lista).forEach(d => linhas.push([`${d.icone} ${d.nome}: ${d.desc}`, '#fff'])); };
    if (estado.extras.poderes) bloco('PODERES (pegue no mapa)', A.PODERES);
    if (estado.extras.armadilhas) bloco('ARMADILHAS (círculo vermelho no chão, desvie!)', A.ARMADILHAS);
    const passo = Math.min(28, (H - 190) / Math.max(1, linhas.length)), alto = 130 + linhas.length * passo, topo = (H - alto) / 2;
    ctx.fillStyle = '#000d'; ctx.fillRect(W / 2 - Math.min(W - 20, 560) / 2, topo, Math.min(W - 20, 560), alto);
    ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = 'bold 64px system-ui';
    ctx.fillText(Math.ceil(estado.espera), W / 2, topo + 70);
    ctx.font = `bold ${Math.min(17, passo * 0.62)}px system-ui`;
    linhas.forEach(([t, cor], i) => { ctx.fillStyle = cor; ctx.fillText(t, W / 2, topo + 108 + i * passo, Math.min(W - 30, 540)); });
  }

  // distância do lançamento: até onde o mouse aponta (no celular, fixo)
  const distGranada = meu => toque ? 380 : Math.max(120, Math.min(560, Math.hypot(mouse.x / zoomAtual + camX - meu.x, mouse.y / zoomAtual + camY - meu.y)));
  let zoomAtual = 1, camX = 0, camY = 0;

  function desenharExplosoes(agora, dt) {
    explosoes = explosoes.filter(e => agora - e.em < 900);
    for (const e of explosoes) {
      const t = (agora - e.em) / 900;
      ctx.globalAlpha = Math.max(0, 1 - t * t);
      const g = ctx.createRadialGradient(e.x, e.y, 5, e.x, e.y, 150 * Math.min(1, t * 3 + .2));
      g.addColorStop(0, '#fff'); g.addColorStop(.3, '#ffd60a'); g.addColorStop(.6, e.cor + 'aa'); g.addColorStop(1, e.cor + '00');
      if (t < .6) { ctx.fillStyle = g; ctx.beginPath(); ctx.arc(e.x, e.y, 150, 0, 7); ctx.fill(); }
      ctx.strokeStyle = e.cor; ctx.lineWidth = 8 * (1 - t); ctx.beginPath(); ctx.arc(e.x, e.y, 130 * Math.min(1, t * 2.5), 0, 7); ctx.stroke();
      for (const p of e.gotas) { circulo(e.x + p.dx * Math.min(1, t * 2), e.y + p.dy * Math.min(1, t * 2) + t * t * 60, p.r * (1 - t), e.cor); }
    }
    ctx.globalAlpha = 1;
  }

  function desenhar() {
    if (!ativo) return;
    requestAnimationFrame(desenhar);
    const W = tela.width, H = tela.height;
    ctx.fillStyle = '#11131c'; ctx.fillRect(0, 0, W, H);
    if (!estado) return;
    const meu = estado.jogadores.find(j => j.id === eu);
    if (!meu) return;
    const dt = Math.min(.05, (performance.now() - antes) / 1000 || 0); antes = performance.now();
    const z = Math.max(0.6, Math.min(1, H / 650));
    const sacode = () => tremor > 0 ? (Math.random() - .5) * tremor : 0;
    const cx = meu.x - W / 2 / z + sacode(), cy = meu.y - H / 2 / z + sacode();
    tremor = Math.max(0, tremor - dt * 50);
    zoomAtual = z; camX = cx; camY = cy; window.centroJogador = [W / 2, H / 2];
    if (!toque) ang = Math.atan2(mouse.y / z + cy - meu.y, mouse.x / z + cx - meu.x);

    const puxada = estilingue.ler() || final;
    if (puxada) ang = puxada.ang;

    ctx.save();
    ctx.scale(z, z);
    ctx.translate(-cx, -cy);
    ctx.drawImage(chao, 0, 0);
    ctx.globalAlpha = 0.8;
    manchas.forEach(([x, y, cor]) => A.mancha(ctx, x, y, cor));
    ctx.globalAlpha = 1;
    // linha de mira até a primeira parede
    if (meu.vida > 0) {
      const livre = (x, y) => x > 0 && y > 0 && x < arena.w && y < arena.h && !paredes.some(([px, py, w, h]) => x > px && x < px + w && y > py && y < py + h);
      let d = 40;
      while (d < 420 && livre(meu.x + Math.cos(ang) * (d + 10), meu.y + Math.sin(ang) * (d + 10))) d += 10;
      ctx.setLineDash([6, 10]); ctx.strokeStyle = puxada ? '#ffd60a' : '#fff6'; ctx.lineWidth = puxada ? 4 : 2;
      ctx.beginPath(); ctx.moveTo(meu.x + Math.cos(ang) * 40, meu.y + Math.sin(ang) * 40); ctx.lineTo(meu.x + Math.cos(ang) * d, meu.y + Math.sin(ang) * d); ctx.stroke(); ctx.setLineDash([]);
    }
    const tempo = performance.now() / 1000;
    estado.itens.forEach(([x, y, tipo]) => A.PODERES[tipo] ? A.item(ctx, x, y, A.PODERES[tipo].icone, tempo) : A.armadilha(ctx, x, y, tipo, tempo));
    // alcance da granada (só para mim): onde ela vai parar e o tamanho da explosão
    if (meu.vida > 0 && meu.gran > 0) {
      const d = distGranada(meu), gx = meu.x + Math.cos(ang) * d, gy = meu.y + Math.sin(ang) * d;
      ctx.setLineDash([4, 8]); ctx.strokeStyle = '#ffd60a99'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(gx, gy, 130, 0, 7); ctx.stroke(); ctx.setLineDash([]);
      circulo(gx, gy, 4, '#ffd60acc');
    }
    estado.granadas.forEach(([x, y, cor, pavio]) => {
      circulo(x + 3, y + 5, 11, '#0005');
      circulo(x, y, 11, '#2d3a2a'); circulo(x - 3, y - 3, 4, '#ffffff33');
      ctx.fillStyle = '#9aa39a'; ctx.fillRect(x - 4, y - 16, 8, 6); ctx.strokeStyle = '#9aa39a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x + 8, y - 16, 5, 0, 5); ctx.stroke();
      const pisca = Math.sin(tempo * (6 + 14 * (1.6 - pavio))) > 0;
      circulo(x, y, 11, cor + (pisca ? 'aa' : '33')); // a cor de quem lançou pisca cada vez mais rápido
      if (pavio < 0.5) { ctx.strokeStyle = '#ff3b30'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 130 * (1 - pavio * 2) * .25 + 14, 0, 7); ctx.stroke(); }
    });
    estado.tiros.forEach(([x, y, cor, r, fofo, idade]) => {
      if (fofo) { // o ursinho cresce ao sair do cano e solta corações
        const tam = (r + 8) * Math.min(1, 0.4 + idade * 3);
        for (let i = 0; i < 3; i++) A.coracao(ctx, x + Math.sin(tempo * 9 + i * 2) * 18, y - 14 - ((tempo * 40 + i * 14) % 30), 4);
        return A.pelucia(ctx, x, y, tam);
      }
      circulo(x, y, r + 1, '#0007'); circulo(x, y, r, cor); circulo(x - r * 0.4, y - r * 0.4, r * 0.3, '#fffc');
    });
    ctx.textAlign = 'center'; ctx.font = 'bold 13px system-ui';
    const agora = performance.now();
    estado.jogadores.forEach(j => {
      if (j.vida <= 0) return;
      const p = posicoes[j.id] ||= { x: j.x, y: j.y, andou: 0 };
      if (p.x !== j.x || p.y !== j.y) Object.assign(p, { x: j.x, y: j.y, andou: agora });
      if (j.id === eu) { ctx.strokeStyle = '#fff9'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(j.x, j.y, 27, 0, 7); ctx.stroke(); }
      // banana: gira escorregando, fica estatelado e no fim levanta
      const banana = j.ef.banana, mira = j.id === eu ? ang : j.ang;
      if (banana > 2.9) A.jogador(ctx, { x: j.x, y: j.y, ang: mira + tempo * 18, cor: j.cor, andando: false, tempo });
      else if (banana > 0.6) A.caido(ctx, j.x, j.y, j.cor, tempo);
      else A.jogador(ctx, { x: j.x, y: j.y, ang: mira, cor: j.cor, andando: agora - p.andou < 120, tempo: agora / 1000 });
      if (banana > 0 && banana <= 1.4 && j.id === eu) { ctx.fillStyle = '#ffd60a'; ctx.fillText(banana > 0.6 ? 'Levantando…' : 'Em pé!', j.x, j.y + 46); }
      ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.fillStyle = '#fff';
      ctx.strokeText(j.nome, j.x, j.y - 34); ctx.fillText(j.nome, j.x, j.y - 34);
      for (let i = 0; i < 3; i++) circulo(j.x - 10 + i * 10, j.y - 26, 3.5, i < j.vida ? '#ff3b30' : '#555');
      if (j.escudo) {
        ctx.strokeStyle = '#7fd4ff'; ctx.lineWidth = 4; ctx.fillStyle = '#7fd4ff33';
        ctx.beginPath(); ctx.arc(j.x, j.y, 26 + Math.sin(tempo * 6) * 2, 0, 7); ctx.fill(); ctx.stroke();
      }
      if (j.ef.turbo) for (let i = 1; i < 4; i++) circulo(j.x - Math.cos(j.ang) * i * 14, j.y - Math.sin(j.ang) * i * 14, 7 - i * 1.5, '#ffd60a88');
      if (j.drone) A.drone(ctx, ...j.drone, j.cor, tempo);
      if (j.ef.urso) { // entra correndo pela esquerda e abraça
        const chegou = Math.min(1, (performance.now() - (ursos[j.id] ||= performance.now())) / 700);
        const x = j.x - 40 - (1 - chegou) * 500;
        A.urso(ctx, x, j.y, chegou === 1, tempo);
      } else delete ursos[j.id];
    });
    desenharExplosoes(agora, dt);
    ctx.restore();

    // meus poderes e armadilhas, com o tempo que falta
    const meus = Object.entries(meu.ef).map(([k, v]) => `${(A.PODERES[k] || A.ARMADILHAS[k]).icone} ${Math.ceil(v)}s`);
    if (meu.escudo) meus.push('🛡️');
    ctx.textAlign = 'center'; ctx.font = 'bold 22px system-ui'; ctx.lineWidth = 4; ctx.strokeStyle = '#000'; ctx.fillStyle = '#fff';
    const ym = celular ? 80 : H - 100;
    meus.unshift(`💣 ${meu.gran}`);
    ctx.strokeText(meus.join('   '), W / 2, ym); ctx.fillText(meus.join('   '), W / 2, ym);
    if (avisoItem && avisoItem.ate > agora) { ctx.strokeText(avisoItem.texto, W / 2, H * 0.32); ctx.fillText(avisoItem.texto, W / 2, H * 0.32); }

    if (grito && grito.ate > agora) { // VACILOU! na tela
      ctx.textAlign = 'center'; ctx.font = 'bold 56px system-ui'; ctx.lineWidth = 8; ctx.strokeStyle = '#000';
      ctx.fillStyle = grito.levou ? '#ff3b30' : '#ffd60a';
      ctx.strokeText(grito.texto, W / 2, H * 0.22); ctx.fillText(grito.texto, W / 2, H * 0.22);
    }

    const times = estado.extras?.times, placarTimes = [0, 1].map(t => estado.jogadores.filter(j => j.time === t).reduce((s, j) => s + j.pontos, 0));
    ctx.fillStyle = '#000a'; ctx.fillRect(W - 210, 10, 200, 34 + (times ? 22 : 0) + Math.min(8, estado.jogadores.length) * 20);
    ctx.textAlign = 'left'; ctx.font = 'bold 18px system-ui'; ctx.fillStyle = '#fff';
    const t = Math.ceil(estado.tempo);
    ctx.fillText(`Tempo ${t / 60 | 0}:${String(t % 60).padStart(2, '0')}`, W - 200, 32);
    ctx.font = '14px system-ui';
    const dy = times ? 22 : 0;
    if (times) { ctx.fillStyle = '#6f8cff'; ctx.fillText(`${nomeTime(0)} ${placarTimes[0]}`, W - 200, 52); ctx.fillStyle = '#ff6b7a'; ctx.fillText(`${nomeTime(1)} ${placarTimes[1]}`, W - 120, 52); ctx.fillStyle = '#fff'; }
    [...estado.jogadores].sort((a, b) => b.pontos - a.pontos).slice(0, 8).forEach((j, i) => {
      ctx.fillStyle = j.cor; ctx.fillRect(W - 200, 43 + dy + i * 20, 10, 10);
      ctx.fillStyle = '#fff'; ctx.fillText(`${j.nome}: ${j.pontos}`, W - 184, 53 + dy + i * 20);
    });
    abates = abates.filter(a => a.ate > performance.now());
    abates.forEach((a, i) => ctx.fillText(a.texto, 12, 24 + i * 20));
    estilingue.desenhar();
    if (celular) desenharAnalogicos(W, H);
    if (estado.espera > 0) explicar(W, H);
    if (meu.vida <= 0) {
      ctx.textAlign = 'center'; ctx.font = 'bold 36px system-ui'; ctx.fillStyle = '#fff';
      ctx.fillText('Você foi pintado! Voltando…', W / 2, H / 2);
    }
  }

  function parar() {
    ativo = false;
    delete analogicos.mover; delete analogicos.mirar;
    Object.keys(teclas).forEach(k => teclas[k] = false);
    estilingue.de = final = null;
    clearInterval(timer);
    $('granada').style.display = 'none';
    tela.style.display = 'none';
    $('mudo').hidden = true;
    S.trilha?.(false);
  }

  jogos.tinta = {
    iniciar() {
      if (ativo) return;
      ativo = true; granada = 0; explosoes = []; tremor = 0; manchas = []; abates = [];
      if (celular) $('granada').style.display = 'block'; estado = null; ursos = {}; avisoItem = null;
      tela.style.display = 'block';
      $('mudo').hidden = false;
      S.trilha?.(true);
      chao.width = arena.w; chao.height = arena.h;
      A.fundo(chao.getContext('2d'), arena, paredes);
      timer = setInterval(() => {
        const puxada = estilingue.ler();
        const eu_ = estado?.jogadores.find(j => j.id === eu);
        enviar({ t: 'input', ...teclas, ang: puxada ? puxada.ang : final ? final.ang : ang, tiro: teclas.tiro || !!final, gr: granada > 0, dg: eu_ ? distGranada(eu_) : 400 });
        if (granada > 0) granada--;
        if (final && !--final.vezes) final = null;
      }, 1000 / 30);
      desenhar();
    },
    receber(m) {
      if (m.t === 'estado') {
        estado = m;
        manchas.push(...m.manchas);
        if (manchas.length > 600) manchas.splice(0, manchas.length - 600);
        const meu = m.jogadores.find(j => j.id === eu);
        for (const [x, y, cor] of m.explosoes) {
          explosoes.push({ x, y, cor, em: performance.now(), gotas: Array.from({ length: 14 }, () => { const a = Math.random() * 7, d = 40 + Math.random() * 90; return { dx: Math.cos(a) * d, dy: Math.sin(a) * d, r: 4 + Math.random() * 6 }; }) });
          const volume = meu ? Math.max(0, 1 - Math.hypot(x - meu.x, y - meu.y) / 1100) : 0;
          if (volume > 0.03) { S.explosao?.(volume); tremor = Math.max(tremor, 26 * volume); }
        }
        for (const [som, x, y] of m.sons) if (som === 'lancou' && meu && Math.hypot(x - meu.x, y - meu.y) < 900) S.flecha?.();
        for (const [dono, som, x, y] of m.disparos) { // tiro dos outros: mais baixo quanto mais longe
          const volume = dono === eu ? 1 : meu ? 0.5 * Math.max(0, 1 - Math.hypot(x - meu.x, y - meu.y) / 900) : 0;
          if (volume > 0.03) som === 'fofinho' ? S.fofo?.() : S.disparo?.(som, volume);
        }
      } else if (m.t === 'pegou') {
        const def = (m.armadilha ? A.ARMADILHAS : A.PODERES)[m.tipo], sou = m.id === eu;
        if (m.armadilha || sou) avisoItem = {
          texto: `${def.icone} ${sou ? 'Você' : m.nome} ${m.armadilha ? 'caiu na armadilha' : 'pegou'}: ${def.nome}!`, ate: performance.now() + 2500,
        };
        if (m.tipo === 'urso') S.rugido?.();
        else if (m.tipo === 'banana') S.escorregao?.();
        else if (m.tipo === 'ursinho') S.fofo?.();
        else if (sou) S.poder?.();
      } else if (m.t === 'fofo') {
        S.fofo?.();
      } else if (m.t === 'escudo') {
        S.escudo?.();
      } else if (m.t === 'acerto') {
        tremor = Math.max(tremor, m.levou ? 16 : 6); // balança a tela: mais forte para quem levou o tiro
        grito = { texto: (S.GRITOS[m.frase] || S.GRITOS.vacilou).toUpperCase(), levou: m.levou, ate: performance.now() + 1200 };
        S.grito?.(m.frase);
      } else if (m.t === 'abate') {
        abates.push({ texto: !m.de || m.de === m.em ? `${m.em} se explodiu` : `${m.de} pintou ${m.em}`, ate: performance.now() + 4000 });
      } else if (m.t === 'fim') {
        parar();
        $('resTitulo').textContent = 'Fim de partida';
        $('resLista').replaceChildren();
        if (estado?.extras?.times) {
          const pt = [0, 1].map(t => estado.jogadores.filter(j => j.time === t).reduce((s, j) => s + j.pontos, 0));
          item($('resLista'), pt[0] === pt[1] ? `Empate: ${pt[0]} × ${pt[1]}` : `🏆 Time ${nomeTime(pt[0] > pt[1] ? 0 : 1)} venceu: ${Math.max(...pt)} × ${Math.min(...pt)}`, pt[0] >= pt[1] ? '#4363d8' : '#e6194b');
        }
        [...(estado ? estado.jogadores : [])].sort((a, b) => b.pontos - a.pontos)
          .forEach((j, i) => item($('resLista'), `${i + 1}º ${j.nome}: ${j.pontos} abates`, j.cor));
        $('oficina').hidden = true;
        $('voltar').hidden = false;
        mostrar('resultado');
        S.campeao?.();
      }
    },
  };
})();
