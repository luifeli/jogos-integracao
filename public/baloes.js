// Cliente do Arco e Balão: mira, solta a flecha e desenha o céu que o servidor manda.
(() => {
  const CORES = ['#e6194b', '#3cb44b', '#4363d8', '#f58231', '#b44ad8', '#ff6fb5'];
  const TIPOS = ['normal', 'dourado', 'bomba', 'relogio'];
  const ARCO_Y = 830, GRAVIDADE = 600, velFlecha = f => 650 + 850 * f; // iguais aos do servidor
  const BARRA = 62; // chão reservado para os botões de baixo não taparem os arqueiros
  let estado = null, textos = [], pedacos = [], rastros = [], ativo = false, apertou = 0, toque = false, recarga = 0, tremor = 0, clarao = 0, antes = 0;
  const mouse = { x: 0, y: 0 };
  const paisagem = document.createElement('canvas'); // céu e morros, redesenhados só quando a tela muda

  // converte entre tela e céu (o céu inteiro sempre cabe na tela)
  const zoom = () => Math.min(tela.width / arena.w, (tela.height - BARRA) / arena.h);
  const origem = () => [(tela.width - arena.w * zoom()) / 2, tela.height - BARRA - arena.h * zoom()];
  const meuArco = () => estado?.jogadores.find(j => j.id === eu);

  // ângulo e força do tiro que está sendo preparado
  function pontaria() {
    const puxada = estilingue.ler();
    if (puxada) return puxada;
    const j = meuArco();
    if (!j) return null;
    const z = zoom(), [ox, oy] = origem();
    window.centroJogador = [ox + j.x * z, oy + ARCO_Y * z]; // o controle mira a partir do arqueiro
    return { ang: Math.atan2(mouse.y - (oy + ARCO_Y * z), mouse.x - (ox + j.x * z)), forca: apertou ? Math.min(1, (performance.now() - apertou) / 800) : 0 };
  }

  tela.addEventListener('pointerdown', e => {
    if (!ativo || e.button !== 0) return;
    toque = e.pointerType === 'touch';
    mouse.x = e.clientX; mouse.y = e.clientY;
    try { tela.setPointerCapture(e.pointerId); } catch {} // o controle manda um ponteiro de mentira
    if (toque || estilingue.ligado()) estilingue.comecar(e); // no celular é sempre puxando, como um arco
    else apertou = performance.now();
  });
  tela.addEventListener('pointermove', e => {
    mouse.x = e.clientX; mouse.y = e.clientY;
    if (ativo && estilingue.de) estilingue.em = [e.clientX, e.clientY];
  });
  function soltar() {
    if (!ativo || (!estilingue.de && !apertou)) return;
    const tiro = pontaria(), puxando = !!estilingue.de;
    estilingue.de = null; apertou = 0;
    if (!tiro || (puxando && !tiro.forca) || estado.espera > 0 || performance.now() < recarga) return;
    recarga = performance.now() + 700;
    enviar({ t: 'flecha', ang: tiro.ang, forca: tiro.forca });
  }
  // andar de lado: A/D ou setas
  const andar = new Set(); let dirEnviada = 0;
  function andou() {
    const dir = (andar.has('d') ? 1 : 0) - (andar.has('e') ? 1 : 0);
    if (dir !== dirEnviada) { dirEnviada = dir; enviar({ t: 'mov', dir }); }
  }
  const LADO = { a: 'e', arrowleft: 'e', d: 'd', arrowright: 'd' };
  addEventListener('keydown', e => { const k = LADO[e.key.toLowerCase()]; if (ativo && k && e.target.tagName !== 'INPUT' && e.target.tagName !== 'SELECT') { e.preventDefault(); andar.add(k); andou(); } });
  addEventListener('keyup', e => { const k = LADO[e.key.toLowerCase()]; if (k) { andar.delete(k); if (ativo) andou(); } });
  addEventListener('blur', () => { andar.clear(); if (ativo) andou(); });
  // celular: dois botões grandes para andar de lado
  const setas = [['◀', 'e', 'left'], ['▶', 'd', 'right']].map(([txt, lado, pos]) => {
    const b = document.createElement('button');
    b.textContent = txt; b.hidden = true;
    b.style.cssText = `position:fixed;bottom:84px;${pos}:14px;width:76px;height:76px;border-radius:50%;font-size:30px;z-index:5;touch-action:none;opacity:.85`;
    const liga = v => e => { e.preventDefault(); v ? andar.add(lado) : andar.delete(lado); andou(); };
    b.addEventListener('pointerdown', liga(true)); b.addEventListener('pointerup', liga(false)); b.addEventListener('pointercancel', liga(false)); b.addEventListener('pointerleave', liga(false));
    document.body.append(b); return b;
  });
  tela.addEventListener('pointerup', soltar);
  tela.addEventListener('pointercancel', () => { estilingue.de = null; apertou = 0; });

  function circulo(c, x, y, r, cor) { c.fillStyle = cor; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  function escrever(texto, x, y, tam, cor = '#fff', max) {
    ctx.font = `900 ${tam}px system-ui`; ctx.textAlign = 'center';
    ctx.lineWidth = Math.max(3, tam / 6); ctx.strokeStyle = '#123a'; ctx.lineJoin = 'round';
    ctx.strokeText(texto, x, y, max); ctx.fillStyle = cor; ctx.fillText(texto, x, y, max);
  }
  function caixa(x, y, w, h, r, cor) {
    ctx.fillStyle = cor;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
  }
  // mistura a cor com branco (f > 0) ou preto (f < 0)
  const tom = (cor, f) => '#' + [1, 3, 5].map(i => { const v = parseInt(cor.slice(i, i + 2), 16); return Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)).toString(16).padStart(2, '0'); }).join('');
  const corDe = (tipo, cor) => ({ normal: CORES[cor], dourado: '#ffc400', bomba: '#33363f', relogio: '#35c8f5' })[tipo];

  function balao(c, x, y, r, tipo, cor, tempo) {
    const base = corDe(tipo, cor), inclina = Math.sin(tempo * 2 + x * 0.05) * 0.07;
    c.save(); c.translate(x, y); c.rotate(inclina);
    c.strokeStyle = '#4447'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, r * 1.3); c.bezierCurveTo(Math.sin(tempo * 3 + x) * 12, r * 1.8, -Math.sin(tempo * 3 + x) * 12, r * 2.3, Math.sin(tempo * 2 + x) * 6, r * 2.8); c.stroke();
    if (tipo === 'dourado') { // brilho em volta
      const aura = c.createRadialGradient(0, 0, r, 0, 0, r * 2);
      aura.addColorStop(0, '#fff3a0aa'); aura.addColorStop(1, '#fff3a000');
      circulo(c, 0, 0, r * 2, aura);
    }
    const luz = c.createRadialGradient(-r * 0.4, -r * 0.5, r * 0.1, 0, 0, r * 1.3);
    luz.addColorStop(0, tom(base, 0.65)); luz.addColorStop(0.45, base); luz.addColorStop(1, tom(base, -0.35));
    c.fillStyle = luz;
    c.beginPath(); c.moveTo(0, r * 1.2); c.bezierCurveTo(-r * 0.6, r * 1.1, -r, r * 0.45, -r, -r * 0.1); c.arc(0, -r * 0.1, r, Math.PI, 0); c.bezierCurveTo(r, r * 0.45, r * 0.6, r * 1.1, 0, r * 1.2); c.fill();
    c.fillStyle = tom(base, -0.3); c.beginPath(); c.moveTo(0, r * 1.14); c.lineTo(-6, r * 1.34); c.lineTo(6, r * 1.34); c.fill();
    c.fillStyle = '#fff9'; c.beginPath(); c.ellipse(-r * 0.42, -r * 0.5, r * 0.17, r * 0.3, 0.6, 0, 7); c.fill();
    const marca = { dourado: '★', bomba: '💣', relogio: '⏳' }[tipo];
    if (marca) { c.font = `bold ${r}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff'; c.fillText(marca, 0, 1); c.textBaseline = 'alphabetic'; }
    c.restore();
    if (tipo === 'dourado') for (let i = 0; i < 3; i++) { // faíscas
      const a = tempo * 2 + i * 2.1, k = (tempo * 1.5 + i / 3) % 1;
      c.globalAlpha = 1 - k; circulo(c, x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r * 1.5, 3 + 2 * (1 - k), '#fff8b0'); c.globalAlpha = 1;
    }
  }

  function flecha(c, x, y, ang, cor) { // (x, y) é a ponta
    c.save(); c.translate(x, y); c.rotate(ang);
    c.strokeStyle = '#3d2a12'; c.lineWidth = 6; c.beginPath(); c.moveTo(-48, 0); c.lineTo(-6, 0); c.stroke();
    c.strokeStyle = '#c99257'; c.lineWidth = 3; c.stroke();
    c.fillStyle = '#e8ecf4'; c.strokeStyle = '#3a3d45'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(9, 0); c.lineTo(-9, -7); c.lineTo(-5, 0); c.lineTo(-9, 7); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = cor;
    for (const d of [-1, 1]) { c.beginPath(); c.moveTo(-38, 0); c.lineTo(-50, d * 10); c.lineTo(-58, d * 9); c.lineTo(-48, 0); c.fill(); }
    c.restore();
  }

  function arqueiro(j, ang, forca, armado, sou) {
    ctx.save(); ctx.translate(j.x, ARCO_Y);
    ctx.fillStyle = '#0003'; ctx.beginPath(); ctx.ellipse(0, 50, 34, 8, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#4a3420'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-8, 30); ctx.lineTo(-13, 48); ctx.moveTo(8, 30); ctx.lineTo(13, 48); ctx.stroke(); // pernas
    caixa(-18, 8, 36, 30, 10, j.cor); caixa(-18, 27, 36, 6, 2, '#4a3420'); // túnica e cinto
    circulo(ctx, 0, -4, 15, '#eab892');
    circulo(ctx, -5 + Math.cos(ang) * 4, -5 + Math.sin(ang) * 3, 2.2, '#222'); circulo(ctx, 5 + Math.cos(ang) * 4, -5 + Math.sin(ang) * 3, 2.2, '#222');
    ctx.fillStyle = tom(j.cor, -0.35); ctx.beginPath(); ctx.moveTo(-18, -11); ctx.quadraticCurveTo(0, -40, 20, -13); ctx.closePath(); ctx.fill(); // chapéu
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(8, -24); ctx.quadraticCurveTo(22, -40, 28, -32); ctx.stroke(); // pena
    ctx.translate(0, 10); ctx.rotate(ang);
    const puxa = 28 - forca * 26, px = 6 + 40 * Math.cos(1.25), py = 40 * Math.sin(1.25);
    ctx.strokeStyle = '#eab892'; ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(44, 0); ctx.moveTo(0, 4); ctx.lineTo(puxa - 8, 2); ctx.stroke(); // braços
    ctx.strokeStyle = '#3d2a12'; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(6, 0, 40, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = '#b07535'; ctx.lineWidth = 5; ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px, -py); ctx.lineTo(puxa - 10, 0); ctx.lineTo(px, py); ctx.stroke();
    if (armado) flecha(ctx, puxa + 44, 0, 0, j.cor);
    ctx.restore();
    if (sou && !armado) { // recarregando
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.arc(j.x, ARCO_Y + 10, 56, -1.57, -1.57 + 6.283 * (1 - Math.max(0, recarga - performance.now()) / 700)); ctx.stroke();
    }
  }

  // céu, sol, morros e árvores: desenhado uma vez por tamanho de tela
  function pintarPaisagem(W, H, chao) {
    paisagem.width = W; paisagem.height = H;
    const c = paisagem.getContext('2d');
    const ceu = c.createLinearGradient(0, 0, 0, chao);
    ceu.addColorStop(0, '#2f7fd4'); ceu.addColorStop(0.6, '#7cc4f2'); ceu.addColorStop(1, '#ffe9c4');
    c.fillStyle = ceu; c.fillRect(0, 0, W, H);
    const sol = c.createRadialGradient(W * 0.84, H * 0.16, 10, W * 0.84, H * 0.16, H * 0.3);
    sol.addColorStop(0, '#fffbe0'); sol.addColorStop(0.12, '#ffe680'); sol.addColorStop(0.16, '#ffe68055'); sol.addColorStop(1, '#ffe68000');
    c.fillStyle = sol; c.fillRect(0, 0, W, H);
    for (const [cor, alto, onda, fase] of [['#8fbfa8', 0.2, 0.004, 1], ['#66a877', 0.13, 0.007, 4], ['#4f9d45', 0.05, 0.012, 2]]) {
      c.fillStyle = cor; c.beginPath(); c.moveTo(0, H);
      for (let x = 0; x <= W + 10; x += 10) c.lineTo(x, chao - H * alto * (0.6 + 0.4 * Math.sin(x * onda + fase)));
      c.lineTo(W, H); c.fill();
    }
    for (let i = 0, x = 30; x < W; i++, x += 70 + (i * 53) % 90) { // árvores e flores
      const y = chao - H * 0.03 - (i * 29) % 20, r = 12 + (i * 17) % 14;
      c.fillStyle = '#6b4a2a'; c.fillRect(x - 3, y, 6, r * 1.5);
      circulo(c, x, y, r, '#2f7d3a'); circulo(c, x - r * 0.3, y - r * 0.3, r * 0.55, '#47a352');
      circulo(c, x + 34, chao + 6 + (i * 11) % 24, 3, ['#fff', '#ffe14d', '#ff8fb8'][i % 3]);
    }
  }

  function nuvem(x, y, s) {
    ctx.fillStyle = '#ffffffc8';
    for (const [dx, dy, r] of [[0, 0, 30], [34, -14, 40], [74, -2, 30], [36, 10, 32]]) circulo(ctx, x + dx * s, y + dy * s, r * s, '#ffffffc8');
  }

  function desenhar() {
    if (!ativo) return;
    requestAnimationFrame(desenhar);
    const W = tela.width, H = tela.height, agora = performance.now(), tempo = agora / 1000, dt = Math.min(0.05, (agora - antes) / 1000 || 0.016);
    antes = agora;
    if (!estado) { ctx.fillStyle = '#7cc4f2'; ctx.fillRect(0, 0, W, H); return; }
    const z = zoom(), [ox, oy] = origem(), meu = meuArco(), chao = oy + 868 * z;
    if (paisagem.width !== W || paisagem.height !== H) pintarPaisagem(W, H, chao);
    tremor = Math.max(0, tremor - dt * 40);
    ctx.save();
    ctx.translate((Math.random() - 0.5) * tremor, (Math.random() - 0.5) * tremor);
    ctx.drawImage(paisagem, 0, 0);

    ctx.save();
    ctx.translate(ox, oy); ctx.scale(z, z);
    for (let i = 0; i < 5; i++) nuvem(((i * 390 + tempo * (6 + i * 3 + estado.vento * 0.35)) % 1900 + 1900) % 1900 - 150, 80 + (i * 137) % 380, 0.7 + (i % 3) * 0.25);
    estado.baloes.forEach(([x, y, r, tipo, cor]) => balao(ctx, x, y, r, TIPOS[tipo], cor, tempo));
    rastros = rastros.filter(p => agora - p.em < 220);
    for (const p of rastros) { ctx.globalAlpha = 0.6 * (1 - (agora - p.em) / 220); circulo(ctx, p.x, p.y, 4, '#fff'); }
    ctx.globalAlpha = 1;
    estado.flechas.forEach(([x, y, ang, cor]) => flecha(ctx, x, y, ang, cor));

    const mira = pontaria();
    for (const j of estado.jogadores) {
      const sou = j.id === eu;
      arqueiro(j, sou && mira ? mira.ang : j.arco, sou && mira ? mira.forca : 0, !sou || agora >= recarga, sou);
    }
    // só o começo da trajetória: o resto é no olho
    if (meu && mira && (apertou || estilingue.de)) {
      const v = velFlecha(mira.forca);
      for (let t = 0.05, i = 0; t < 0.3; t += 0.035, i++) circulo(ctx, meu.x + Math.cos(mira.ang) * (40 + v * t), ARCO_Y + 10 + Math.sin(mira.ang) * (40 + v * t) + GRAVIDADE * t * t / 2, 6 - i * 0.6, '#fffd');
    }
    const largo = Math.min(200, 1500 / (estado.jogadores.length + 1));
    for (const j of estado.jogadores) {
      caixa(j.x - largo / 2, 884, largo, 30, 15, j.id === eu ? '#000c' : '#0008');
      escrever(`${j.nome} · ${j.pontos}`, j.x, 906, 19, j.id === eu ? '#ffe14d' : '#fff', largo - 14);
    }

    // pedaços de borracha e faíscas
    pedacos = pedacos.filter(p => agora - p.em < p.dura);
    for (const p of pedacos) {
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.giro += p.vg * dt;
      ctx.globalAlpha = 1 - (agora - p.em) / p.dura;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.giro); ctx.fillStyle = p.cor; ctx.fillRect(-p.t, -p.t / 2, p.t * 2, p.t); ctx.restore();
    }
    ctx.globalAlpha = 1;
    textos = textos.filter(t => agora - t.em < 900);
    for (const t of textos) {
      const k = (agora - t.em) / 900;
      ctx.globalAlpha = 1 - k * k;
      escrever(t.texto, t.x, t.y - k * 70, t.tam * Math.min(1.25, 0.5 + k * 6), t.cor);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    ctx.restore();

    if (estado.lento) { // câmera lenta: moldura azul
      const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, Math.max(W, H) * 0.65);
      g.addColorStop(0, '#35c8f500'); g.addColorStop(1, '#35c8f566');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    if (clarao > 0) { clarao -= dt * 2; ctx.fillStyle = `rgba(255,140,40,${Math.max(0, clarao)})`; ctx.fillRect(0, 0, W, H); }
    estilingue.desenhar();

    const t = Math.ceil(estado.tempo);
    caixa(W / 2 - 80, 8, 160, 46, 23, '#0009');
    escrever(`${t / 60 | 0}:${String(t % 60).padStart(2, '0')}`, W / 2, 40, 28, t <= 10 ? '#ff6b61' : '#fff');
    if (estado.vento) escrever(`vento ${estado.vento < 0 ? '◀'.repeat(Math.ceil(-estado.vento / 40)) : '▶'.repeat(Math.ceil(estado.vento / 40))}`, W / 2, 78, 17);
    if (estado.lento) escrever('⏳ CÂMERA LENTA', W / 2, 104, 20, '#bff0ff');
    if (t <= 5 && t > 0 && estado.espera <= 0) { ctx.globalAlpha = 0.55; escrever(t, W / 2, H * 0.45, 140, '#fff'); ctx.globalAlpha = 1; }
    const placar = [...estado.jogadores].sort((a, b) => b.pontos - a.pontos).slice(0, 5);
    caixa(8, 8, 190, 14 + placar.length * 24, 12, '#0007');
    ctx.textAlign = 'left'; ctx.font = 'bold 15px system-ui';
    placar.forEach((j, i) => {
      circulo(ctx, 24, 28 + i * 24, 7, j.cor);
      ctx.fillStyle = j.id === eu ? '#ffe14d' : '#fff';
      ctx.fillText(`${['🥇', '🥈', '🥉'][i] || `${i + 1}º`} ${j.nome}`, 38, 33 + i * 24, 116);
      ctx.textAlign = 'right'; ctx.fillText(j.pontos, 188, 33 + i * 24); ctx.textAlign = 'left';
    });
    if (estado.espera > 0) {
      const largo = Math.min(W - 20, 600);
      caixa(W / 2 - largo / 2, H / 2 - 115, largo, 235, 20, '#000b');
      escrever(Math.ceil(estado.espera), W / 2, H / 2 - 45, 64, '#ffe14d');
      [toque || celular ? 'Arraste para trás e solte para atirar.' : estilingue.ligado() ? 'Clique, puxe para trás e solte.' : 'A/D anda de lado. Mire com o mouse, segure para dar força e solte.',
        'A flecha leva um tempo: atire onde o balão vai estar.', '★ vale 5 · 💣 tira 3 · ⏳ deixa tudo lento', 'Dois balões na mesma flecha dão bônus.']
        .forEach((l, i) => escrever(l, W / 2, H / 2 + i * 28, Math.min(18, W / 34), '#fff', W - 30));
    }
  }

  function espalhar(x, y, cor, n, forca, g) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 7, v = forca * (0.4 + Math.random());
      pedacos.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - forca * 0.3, g, giro: a, vg: (Math.random() - 0.5) * 14, t: 4 + Math.random() * 6, cor, em: performance.now(), dura: 500 + Math.random() * 500 });
    }
  }

  jogos.baloes = {
    iniciar() { andar.clear(); dirEnviada = 0;
      if (ativo) return;
      setas.forEach(b => { b.hidden = !celular; });
      ativo = true; estado = null; textos = []; pedacos = []; rastros = []; apertou = 0; recarga = 0; tremor = 0; clarao = 0; paisagem.width = 0;
      tela.style.display = 'block';
      $('mudo').hidden = false;
      desenhar();
    },
    receber(m) {
      if (m.t === 'estado') {
        estado = m;
        const agora = performance.now();
        for (const [x, y, ang] of m.flechas) rastros.push({ x: x - Math.cos(ang) * 50, y: y - Math.sin(ang) * 50, em: agora });
        for (const [som] of m.sons) if (som === 'flecha') S.flecha?.();
        for (const [x, y, pontos, cor, dono] of m.estouros) {
          const tipo = cor >= 0 ? 'normal' : TIPOS[-cor], base = corDe(tipo, cor), sou = dono === eu;
          if (tipo === 'bomba') { espalhar(x, y, '#ff8a1f', 26, 420, 500); espalhar(x, y, '#33363f', 14, 260, 700); tremor = 24; clarao = sou ? 0.5 : 0.2; S.capotar?.(); }
          else { espalhar(x, y, base, 14, 260, 900); espalhar(x, y, '#fff', 5, 200, 300); S.estouro?.(); }
          textos.push({ x, y, texto: pontos > 0 ? `+${pontos}` : String(pontos), cor: pontos < 0 ? '#ff5a4f' : sou ? '#ffe14d' : '#fff', tam: sou ? 42 : 24, em: agora });
          if (sou && tipo === 'normal' && pontos > 1) textos.push({ x, y: y - 46, texto: `COMBO x${pontos}!`, cor: '#ff8a1f', tam: 34, em: agora });
          if (sou && tipo === 'dourado') { espalhar(x, y, '#fff3a0', 18, 320, 400); S.poder?.(); }
        }
      } else if (m.t === 'fim') {
        ativo = false; estilingue.de = null; apertou = 0; setas.forEach(b => { b.hidden = true; });
        tela.style.display = 'none';
        $('mudo').hidden = true;
        $('resTitulo').textContent = 'Fim de partida';
        $('resLista').replaceChildren();
        m.jogadores.sort((a, b) => b.pontos - a.pontos).forEach((j, i) => item($('resLista'), `${['🥇', '🥈', '🥉'][i] || `${i + 1}º`} ${j.nome}: ${j.pontos} pontos (${j.estourados} balões)`, j.cor));
        $('oficina').hidden = true;
        $('voltar').hidden = false;
        mostrar('resultado');
        S.campeao?.();
      }
    },
  };

  // capa do jogo no menu
  const c = $('arteBaloes').getContext('2d');
  const ceu = c.createLinearGradient(0, 0, 0, 240);
  ceu.addColorStop(0, '#2f7fd4'); ceu.addColorStop(1, '#cdeeff');
  c.fillStyle = ceu; c.fillRect(0, 0, 480, 240);
  c.fillStyle = '#4f9d45'; c.beginPath(); c.ellipse(240, 260, 380, 60, 0, 0, 7); c.fill();
  for (const [x, y, r, tipo, cor] of [[95, 80, 36, 'normal', 0], [190, 135, 30, 'normal', 1], [335, 70, 30, 'dourado', 0], [415, 135, 34, 'normal', 4]]) balao(c, x, y, r, tipo, cor, 0.4);
  c.save(); c.translate(285, 105); c.scale(1.7, 1.7); flecha(c, 0, 0, -0.6, '#e6194b'); c.restore();
})();
