// Cliente de Macacos na Árvore: manda as teclas e desenha a árvore, os macacos e a banana que o servidor calcula.
(() => {
  const BARRA = 62;
  const teclas = { w: false, a: false, s: false, d: false, tiro: false, pega: false };
  const ICONE = { casca: '🍌', coco: '🥥', mola: '🦘', grito: '📢', escudo: '🛡️' }, NOME_PODER = { casca: 'CASCA', coco: 'COCO', mola: 'SUPER PULO', grito: 'GRITO', escudo: 'ESCUDO' };
  let estado = null, ativo = false, timer = null, antes = 0, camY = 0, tremor = 0, suaves = new Map(), camPronta = false, pops = [], faiscas = [], toque = false, ultimaBanana = 0, duracao = 0;
  const analogico = { id: null, ox: 0, oy: 0 };

  const MAPA = { KeyW: 'w', ArrowUp: 'w', Space: 'w', KeyA: 'a', ArrowLeft: 'a', KeyD: 'd', ArrowRight: 'd', KeyS: 's', ArrowDown: 's', KeyJ: 'tiro', KeyK: 'tiro', KeyE: 'pega', ShiftLeft: 'pega', ShiftRight: 'pega', KeyL: 'pega' };
  const tecla = v => e => {
    if (!ativo || !MAPA[e.code] || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    teclas[MAPA[e.code]] = v; e.preventDefault();
  };
  addEventListener('keydown', tecla(true));
  addEventListener('keyup', tecla(false));
  addEventListener('blur', () => Object.keys(teclas).forEach(k => teclas[k] = false));
  tela.addEventListener('contextmenu', e => { if (ativo) e.preventDefault(); });
  addEventListener('mousedown', e => { if (ativo && !toque && e.target === tela) { if (e.button === 0) teclas.tiro = true; else if (e.button === 2) teclas.pega = true; } });
  addEventListener('mouseup', e => { if (!toque) { if (e.button === 0) teclas.tiro = false; else if (e.button === 2) teclas.pega = false; } });

  // celular: lado esquerdo = analógico (anda, pula para cima, desce para baixo); lado direito = toque bate
  tela.addEventListener('pointerdown', e => {
    if (!ativo || e.pointerType !== 'touch') return;
    toque = true;
    try { tela.setPointerCapture(e.pointerId); } catch {}
    if (e.clientX < innerWidth / 2) Object.assign(analogico, { id: e.pointerId, ox: e.clientX, oy: e.clientY });
    else { const k = e.clientY < (tela.height - BARRA) / 2 ? 'pega' : 'tiro'; teclas[k] = true; setTimeout(() => { teclas[k] = false; }, 120); } // lado direito: em cima usa o poder, embaixo bate
  });
  tela.addEventListener('pointermove', e => {
    if (e.pointerId !== analogico.id) return;
    const dx = e.clientX - analogico.ox, dy = e.clientY - analogico.oy;
    Object.assign(teclas, { a: dx < -18, d: dx > 18, w: dy < -28, s: dy > 28 });
  });
  const largar = e => { if (e.pointerId === analogico.id) { analogico.id = null; Object.assign(teclas, { a: false, d: false, w: false, s: false }); } };
  tela.addEventListener('pointerup', largar);
  tela.addEventListener('pointercancel', largar);

  const meu = () => estado?.jogadores.find(j => j.id === eu);
  const suave = (a, b, t) => a + (b - a) * t;
  function escrever(texto, x, y, tam, cor = '#fff', max) {
    ctx.font = `900 ${tam}px system-ui`; ctx.textAlign = 'center';
    ctx.lineWidth = Math.max(3, tam / 6); ctx.strokeStyle = '#2a1608'; ctx.lineJoin = 'round';
    ctx.strokeText(texto, x, y, max); ctx.fillStyle = cor; ctx.fillText(texto, x, y, max);
  }
  const popup = (x, y, texto, cor, tam = 26) => pops.push({ x, y, texto, cor, tam, em: performance.now() });
  function faisca(x, y, cor, n, v) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 7, s = v * (.3 + Math.random()); faiscas.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - v * .3, cor, t: .3 + Math.random() * .3, em: performance.now() }); }
  }

  // ---------- desenhos ----------
  const PELO = '#8a5a2b', PELO2 = '#6b4220', PELE = '#efc99b';
  // macaco com os pés em (x, y). op: andar (0..1), ar, st (tonto), at (batendo), leva (carrega a banana), cor, t
  function macaco(c, x, y, f, op) {
    const { andar = 0, ar = false, st = false, at = false, leva = false, cor = '#fff', t = 0 } = op;
    c.save(); c.translate(x, y); c.scale(f, 1);
    c.lineCap = 'round'; c.lineJoin = 'round';
    if (!ar) { c.fillStyle = '#0003'; c.beginPath(); c.ellipse(0, 1, 16, 4, 0, 0, 7); c.fill(); }
    const ph = Math.sin(t * 14) * andar, ph2 = Math.cos(t * 14) * andar;
    // rabo
    c.strokeStyle = PELO2; c.lineWidth = 5;
    c.beginPath(); c.moveTo(-9, -22); c.quadraticCurveTo(-30 + ph * 4, -24, -26, -44 + Math.sin(t * 6) * 3); c.quadraticCurveTo(-24, -52, -32, -48); c.stroke();
    // pernas
    c.strokeStyle = PELO; c.lineWidth = 7;
    const perna = (hx, fx, fy) => { c.beginPath(); c.moveTo(hx, -20); c.lineTo(fx, fy); c.stroke(); c.fillStyle = PELO2; c.beginPath(); c.ellipse(fx + 3, fy, 6, 3.5, 0, 0, 7); c.fill(); };
    if (ar) { perna(-4, -10, -5); perna(5, 12, -10); }
    else { perna(-4, -4 + ph * 11, -2 - Math.max(0, ph2) * 6); perna(5, 5 - ph * 11, -2 - Math.max(0, -ph2) * 6); }
    // tronco e barriga
    c.fillStyle = PELO; c.beginPath(); c.ellipse(0, -31, 12, 16, 0, 0, 7); c.fill();
    c.fillStyle = PELE; c.beginPath(); c.ellipse(4, -29, 7, 11, 0, 0, 7); c.fill();
    // braços
    c.strokeStyle = PELO; c.lineWidth = 6;
    const braco = (hx, hy) => { c.beginPath(); c.moveTo(3, -42); c.lineTo(hx, hy); c.stroke(); c.fillStyle = PELO2; c.beginPath(); c.arc(hx, hy, 4, 0, 7); c.fill(); };
    if (leva || ar && !at) { braco(10, -68); braco(-2, -68); }
    else if (at) { braco(34, -44); braco(-6, -30); }
    else { braco(11 + ph2 * 8, -28 - ph * 4); braco(-6 - ph2 * 8, -28 + ph * 4); }
    // cabeça
    c.fillStyle = PELO; c.beginPath(); c.arc(5, -55, 13, 0, 7); c.fill();
    c.fillStyle = PELO2; c.beginPath(); c.arc(-6, -57, 6, 0, 7); c.fill(); c.fillStyle = PELE; c.beginPath(); c.arc(-6, -57, 3.4, 0, 7); c.fill(); // orelha
    c.fillStyle = PELE; c.beginPath(); c.ellipse(10, -52, 9, 8, 0, 0, 7); c.fill(); // rosto
    c.strokeStyle = cor; c.lineWidth = 4; c.beginPath(); c.arc(5, -55, 13, Math.PI * 1.08, Math.PI * 1.92); c.stroke(); // faixa da cor do jogador
    if (st) { c.strokeStyle = '#2a1608'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(9, -58); c.lineTo(15, -52); c.moveTo(15, -58); c.lineTo(9, -52); c.stroke(); }
    else { c.fillStyle = '#fff'; c.beginPath(); c.arc(12, -55, 3.2, 0, 7); c.fill(); c.fillStyle = '#1a0a05'; c.beginPath(); c.arc(13, -55, 1.7, 0, 7); c.fill(); }
    c.strokeStyle = '#6b3a20'; c.lineWidth = 1.6; c.beginPath(); c.arc(12, -49, at ? 4 : 3, 0.1, Math.PI - 0.1); c.stroke(); // boca
    c.restore();
    if (st) for (let i = 0; i < 3; i++) { const a = t * 8 + i * 2.1; c.fillStyle = '#ffe14d'; c.beginPath(); c.arc(x + Math.cos(a) * 13, y - 76 + Math.sin(a) * 4, 3, 0, 7); c.fill(); }
  }

  function banana(c, x, y, t, brilho) {
    c.save(); c.translate(x, y);
    if (brilho) { const g = c.createRadialGradient(0, 0, 4, 0, 0, 46 + Math.sin(t * 5) * 6); g.addColorStop(0, '#fff6a8cc'); g.addColorStop(1, '#fff6a800'); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 52, 0, 7); c.fill(); }
    c.rotate(Math.sin(t * 3) * .08 - .2);
    c.strokeStyle = '#7a5a10'; c.lineWidth = 15; c.lineCap = 'round'; c.beginPath(); c.arc(0, -6, 17, 0.35, 2.75); c.stroke();
    c.strokeStyle = '#ffd92e'; c.lineWidth = 11; c.beginPath(); c.arc(0, -6, 17, 0.35, 2.75); c.stroke();
    c.strokeStyle = '#fff3a0'; c.lineWidth = 3; c.beginPath(); c.arc(0, -8, 15, 0.8, 2.2); c.stroke();
    c.fillStyle = '#4a3a10'; c.beginPath(); c.arc(-16, 3, 3.5, 0, 7); c.fill();
    c.restore();
  }

  function caixa(c, x, y, t) {
    c.save(); c.translate(x, y + Math.sin(t * 4 + x) * 3);
    c.fillStyle = '#ffe14d55'; c.beginPath(); c.arc(0, 0, 26, 0, 7); c.fill();
    c.fillStyle = '#b86b1a'; c.beginPath(); c.roundRect(-15, -15, 30, 30, 5); c.fill();
    c.fillStyle = '#ffcf40'; c.beginPath(); c.roundRect(-12, -12, 24, 24, 3); c.fill();
    c.fillStyle = '#7a3d0a'; c.font = '900 20px system-ui'; c.textAlign = 'center'; c.fillText('?', 0, 7);
    c.restore();
  }
  function casca(c, x, y) {
    c.save(); c.translate(x, y); c.fillStyle = '#ffd92e'; c.strokeStyle = '#7a5a10'; c.lineWidth = 2;
    for (const a of [-.7, 0, .7]) { c.save(); c.rotate(a); c.beginPath(); c.ellipse(0, -7, 5, 12, 0, 0, 7); c.fill(); c.stroke(); c.restore(); }
    c.restore();
  }
  function coco(c, x, y, t) {
    c.save(); c.translate(x, y); c.rotate(t * 6);
    c.fillStyle = '#5b3a1a'; c.beginPath(); c.arc(0, 0, 14, 0, 7); c.fill();
    c.fillStyle = '#3a2410'; for (const [dx, dy] of [[-4, -3], [4, -3], [0, 4]]) { c.beginPath(); c.arc(dx, dy, 2.4, 0, 7); c.fill(); }
    c.restore();
  }

  function folha(c, x, y, r, cor) { c.fillStyle = cor; c.beginPath(); c.ellipse(x, y, r * 1.4, r * .75, -.3, 0, 7); c.fill(); }

  function cenario(W, H, cam, z, t, mundo) {
    const g = ctx.createLinearGradient(0, 0, 0, tela.height);
    // o céu muda com a altura: lá em cima é dia claro; embaixo, mata fechada
    const k = cam / Math.max(1, mundo.h - H);
    g.addColorStop(0, `rgb(${110 + k * -50 | 0},${190 + k * -70 | 0},${255 + k * -140 | 0})`);
    g.addColorStop(1, `rgb(${190 + k * -110 | 0},${235 + k * -110 | 0},${190 + k * -110 | 0})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, tela.width, tela.height);
    ctx.save(); ctx.scale(z, z); ctx.translate(0, -cam);
    // nuvens (movem devagar, fica atrás de tudo)
    ctx.fillStyle = '#ffffffb0';
    for (let i = 0; i < 6; i++) { const cx = (i * 260 + t * 8) % 1500 - 150, cy = 60 + i * 55 + (i % 2) * 50; ctx.beginPath(); ctx.ellipse(cx, cy, 90, 26, 0, 0, 7); ctx.ellipse(cx + 50, cy - 14, 60, 24, 0, 0, 7); ctx.fill(); }
    // árvores distantes
    ctx.fillStyle = '#3c7a45aa';
    for (let y = 300; y < mundo.h; y += 420) for (const x of [90, 330, 880, 1100]) { ctx.fillRect(x - 18 + (y % 3) * 6, y, 36, 500); ctx.beginPath(); ctx.arc(x + (y % 3) * 6, y, 70, 0, 7); ctx.fill(); }
    // tronco principal
    const tr = ctx.createLinearGradient(520, 0, 680, 0); tr.addColorStop(0, '#5a3a1c'); tr.addColorStop(.5, '#7a5028'); tr.addColorStop(1, '#4e3118');
    ctx.fillStyle = tr; ctx.fillRect(540, 180, 120, mundo.chao - 150);
    ctx.strokeStyle = '#3b2412'; ctx.lineWidth = 3;
    for (let y = 260; y < mundo.chao; y += 90) { ctx.beginPath(); ctx.moveTo(560, y); ctx.quadraticCurveTo(580, y + 20, 570, y + 50); ctx.moveTo(620, y + 30); ctx.quadraticCurveTo(640, y + 55, 632, y + 80); ctx.stroke(); }
    // copa lá em cima
    for (const [x, y, r] of [[420, 190, 110], [600, 120, 140], [790, 190, 110], [300, 260, 80], [900, 260, 80]]) { ctx.fillStyle = '#2f8a3e'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.fillStyle = '#3fae52'; ctx.beginPath(); ctx.arc(x - 10, y - 14, r * .7, 0, 7); ctx.fill(); }
    ctx.restore();
  }

  function galhos(plat, mundo, t) {
    for (let i = 0; i < plat.length; i++) {
      const [x0, x1, y] = plat[i], topo = i === plat.length - 1, cx = (x0 + x1) / 2;
      // braço ligando ao tronco
      ctx.strokeStyle = '#5a3a1c'; ctx.lineWidth = 22; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(600, y + 50); ctx.quadraticCurveTo((600 + cx) / 2, y + 30, cx, y + 10); ctx.stroke();
      // o galho onde se pisa
      ctx.fillStyle = '#7a5028'; ctx.beginPath(); ctx.roundRect(x0, y, x1 - x0, 18, 9); ctx.fill();
      ctx.fillStyle = '#9a6a38'; ctx.beginPath(); ctx.roundRect(x0, y, x1 - x0, 7, 4); ctx.fill();
      for (let x = x0 + 14; x < x1 - 8; x += 34) folha(ctx, x, y + 20 + (x % 7), 9, (x / 34 | 0) % 2 ? '#3fae52' : '#2f8a3e');
      if (topo) { // o trono da banana
        ctx.fillStyle = '#ffe14d55'; ctx.beginPath(); ctx.ellipse(cx, y, 120, 16, 0, 0, 7); ctx.fill();
      }
    }
    ctx.fillStyle = '#2f6b3a'; ctx.fillRect(-100, mundo.chao, mundo.w + 200, 140);
    ctx.fillStyle = '#4a9a48'; ctx.fillRect(-100, mundo.chao, mundo.w + 200, 12);
  }

  // ---------- desenho principal ----------
  function desenhar(agora) {
    if (!ativo) return;
    requestAnimationFrame(desenhar);
    const dt = Math.min(.05, (agora - antes) / 1000 || 0); antes = agora;
    const t = agora / 1000, TW = tela.width, TH = tela.height;
    if (!estado) { ctx.fillStyle = '#2f6b3a'; ctx.fillRect(0, 0, TW, TH); escrever('Conectando…', TW / 2, TH / 2, 30); return; }
    const mundo = estado.mundo;
    let z = TW / mundo.w; if ((TH - BARRA) / z > mundo.h) z = (TH - BARRA) / mundo.h;
    const H = (TH - BARRA) / z;
    const eu_ = window.CAPA ? [...estado.jogadores].sort((a, b) => a.y - b.y)[0] : estado.jogadores.find(j => j.id === eu), s0 = eu_ && suaves.get(eu_.id); // CAPA: só o gerar-capas.js usa (câmera no macaco mais alto)
    const alvo = Math.max(0, Math.min(mundo.h - H, (s0 ? s0.y : mundo.chao) - H * .62));
    if (!camPronta) { camY = alvo; camPronta = true; } else camY += (alvo - camY) * (1 - Math.exp(-6 * dt));

    cenario(mundo.w, H, camY, z, t, mundo);
    ctx.save();
    ctx.translate((TW - mundo.w * z) / 2 + (tremor > 0 ? (Math.random() - .5) * tremor : 0), (tremor > 0 ? (Math.random() - .5) * tremor : 0));
    ctx.scale(z, z); ctx.translate(0, -camY);
    tremor = Math.max(0, tremor - dt * 60);
    galhos(estado.plat, mundo, t);

    // banana no chão / no topo (quando alguém carrega, é desenhada na mão dele)
    const b = estado.banana;
    if (!b.dono) banana(ctx, b.x, b.y, t, true);

    for (const [x, y] of estado.caixas) caixa(ctx, x, y, t);
    for (const [x, y] of estado.cascas) casca(ctx, x, y);
    // macacos
    const lista = estado.jogadores.slice().sort((a, c) => (a.id === eu) - (c.id === eu));
    for (const j of lista) {
      let s = suaves.get(j.id);
      if (!s) suaves.set(j.id, s = { x: j.x, y: j.y });
      const k = 1 - Math.exp(-30 * dt);
      s.x = suave(s.x, j.x, k); s.y = suave(s.y, j.y, k);
      const leva = b.dono === j.id;
      if (j.es) { ctx.strokeStyle = '#7fe3ffcc'; ctx.fillStyle = '#7fe3ff30'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(s.x, s.y - 28, 40 + Math.sin(t * 8) * 2, 0, 7); ctx.fill(); ctx.stroke(); }
      if (j.mo) { ctx.fillStyle = '#7fe3ff55'; ctx.beginPath(); ctx.ellipse(s.x, s.y + 2, 24 + Math.sin(t * 20) * 3, 7, 0, 0, 7); ctx.fill(); }
      macaco(ctx, s.x, s.y, j.f, { andar: j.ch && Math.abs(j.vx) > 40 ? 1 : 0, ar: !j.ch, st: !!j.st, at: !!j.at, leva, cor: j.cor, t });
      if (leva) banana(ctx, s.x + j.f * 2, s.y - 78, t, false);
      const w = Math.min(120, 20 + j.nome.length * 9);
      ctx.fillStyle = j.id === eu ? '#000c' : '#0008'; ctx.beginPath(); ctx.roundRect(s.x - w / 2, s.y - 100, w, 20, 10); ctx.fill();
      ctx.fillStyle = j.cor; ctx.beginPath(); ctx.arc(s.x - w / 2 + 10, s.y - 90, 4, 0, 7); ctx.fill();
      ctx.fillStyle = j.id === eu ? '#ffe14d' : '#fff'; ctx.font = '700 13px system-ui'; ctx.textAlign = 'center'; ctx.fillText(j.nome, s.x + 4, s.y - 85, w - 24);
      if (j.po) { ctx.font = '20px system-ui'; ctx.fillText(ICONE[j.po], s.x + 4, s.y - 106); }
    }

    // cocos
    for (const [x, y] of estado.cocos) coco(ctx, x, y, t);
    for (const [x, y] of estado.tiros) coco(ctx, x, y, t * 2);

    // faíscas e textos
    faiscas = faiscas.filter(f => (agora - f.em) / 1000 < f.t);
    for (const f of faiscas) { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 900 * dt; ctx.fillStyle = f.cor; ctx.globalAlpha = 1 - (agora - f.em) / 1000 / f.t; ctx.fillRect(f.x - 3, f.y - 3, 6, 6); ctx.globalAlpha = 1; }
    pops = pops.filter(p => agora - p.em < 1300);
    for (const p of pops) { const k = (agora - p.em) / 1300; ctx.globalAlpha = 1 - k * k; escrever(p.texto, p.x, p.y - k * 70, p.tam * Math.min(1.2, .6 + k * 5)); ctx.globalAlpha = 1; }
    ctx.restore();

    interface_(TW, TH, mundo, z, H);
  }

  function interface_(TW, TH, mundo, z, H) {
    const b = estado.banana, j = meu();
    // placar
    const ordem = estado.jogadores.slice().sort((a, c) => c.pontos - a.pontos);
    const lh = 24, bx = TW - 12;
    ctx.fillStyle = '#0008'; ctx.beginPath(); ctx.roundRect(TW - 218, 8, 210, 12 + lh * Math.min(8, ordem.length), 12); ctx.fill();
    ordem.slice(0, 8).forEach((o, i) => {
      const y = 32 + i * lh;
      ctx.fillStyle = o.cor; ctx.beginPath(); ctx.arc(TW - 204, y - 5, 5, 0, 7); ctx.fill();
      ctx.textAlign = 'left'; ctx.fillStyle = o.id === eu ? '#ffe14d' : '#fff'; ctx.font = '700 14px system-ui';
      ctx.fillText(`${i === 0 ? '👑' : ''}${b.dono === o.id ? '🍌' : ''} ${o.nome}`, TW - 194, y, 120);
      ctx.textAlign = 'right'; ctx.fillText(String(o.pontos), bx, y);
    });
    // tempo: relógio grande com barra que esvazia, e quem está ganhando logo abaixo
    duracao = Math.max(duracao, estado.tempo);
    const m = Math.floor(estado.tempo / 60), s = Math.floor(estado.tempo % 60), urgente = estado.tempo < 15, pulso = urgente ? 1 + Math.sin(performance.now() / 120) * .08 : 1;
    const lw = 150, lx = TW / 2 - lw / 2;
    ctx.fillStyle = '#000a'; ctx.beginPath(); ctx.roundRect(lx, 6, lw, 62, 16); ctx.fill();
    ctx.fillStyle = urgente ? '#ff6b5f' : '#ffd23f'; ctx.fillRect(lx + 14, 56, (lw - 28) * Math.max(0, estado.tempo / (duracao || 1)), 5);
    escrever(`${m}:${String(s).padStart(2, '0')}`, TW / 2, 44, 42 * pulso, urgente ? '#ff6b5f' : '#fff');
    const lider = ordem[0], empate = ordem[1] && ordem[1].pontos === lider.pontos;
    if (lider && estado.espera <= 0) {
      const euLider = lider.id === eu && !empate, falta = j ? lider.pontos - j.pontos : 0;
      const msg = empate ? `👑 Empate em ${lider.pontos} pts` : euLider ? `👑 Você está ganhando! (${lider.pontos} pts)` : `👑 ${lider.nome} lidera (${lider.pontos} pts)${j ? ` · faltam ${falta + 1}` : ''}`;
      escrever(msg, TW / 2, 90, 18, euLider ? '#7dff7a' : '#ffe14d', TW - 260);
    }
    // altímetro: onde cada macaco está na árvore e onde está a banana
    const ax = 22, ay = 70, ah = Math.min(300, TH - BARRA - 150), alt = y => ay + ah * (y / mundo.h);
    ctx.fillStyle = '#0007'; ctx.beginPath(); ctx.roundRect(ax - 9, ay - 12, 18, ah + 24, 9); ctx.fill();
    for (const o of estado.jogadores) { ctx.fillStyle = o.cor; ctx.beginPath(); ctx.arc(ax, alt(o.y), o.id === eu ? 6 : 4, 0, 7); ctx.fill(); if (o.id === eu) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); } }
    ctx.font = '16px system-ui'; ctx.textAlign = 'center'; ctx.fillText('🍌', ax + 22, alt(b.y) + 6);
    // seta para a banana quando ela está fora da tela
    const camTopo = camY, camFim = camY + H;
    if (b.y < camTopo - 20 || b.y > camFim + 20) escrever(`🍌 ${b.y < camTopo ? '▲' : '▼'}`, TW / 2, b.y < camTopo ? 125 : TH - BARRA - 20, 26, '#ffe14d');
    // contagem e instruções
    if (estado.espera > 0) {
      const largo = Math.min(TW - 20, 600), alto = 260;
      ctx.fillStyle = '#000b'; ctx.beginPath(); ctx.roundRect(TW / 2 - largo / 2, TH / 2 - 130, largo, alto, 20); ctx.fill();
      escrever(Math.ceil(estado.espera), TW / 2, TH / 2 - 64, 60, '#ffe14d');
      [toque || celular ? 'Esquerdo: arraste para andar, pular (cima) e descer (baixo). Direito: toque para bater.' : 'A/D anda · W ou Espaço pula · S desce do galho · clique (ou J) bate · E usa o poder.',
        'A banana está lá no topo! Quem segura ganha 1 ponto por segundo.',
        'Bata em quem estiver com ela: a banana cai e você ganha +2.',
        'Pegue as caixas ? nos galhos: casca (quem pisa cai), coco, super pulo, grito.',
        'Poder: E, Shift ou botão direito. Cuidado com os cocos do céu!'].forEach((l, i) => escrever(l, TW / 2, TH / 2 - 14 + i * 28, Math.min(16, TW / 40), '#fff', largo - 24));
    }
    if (j && j.po) escrever(`${ICONE[j.po]} ${NOME_PODER[j.po]}  (E, Shift ou botão direito)`, TW / 2, TH - BARRA - 18, 20, '#7fe3ff');
    if (j && estado.espera <= 0 && b.dono === eu) escrever('VOCÊ ESTÁ COM A BANANA! Segure!', TW / 2, 76, 22, '#ffe14d');
    else if (estado.espera <= 0 && !(j && j.po)) escrever('🍌 Segure a banana: 1 ponto por segundo · bata em quem está com ela: +2', TW / 2, TH - BARRA - 18, Math.min(17, TW / 38), '#ffffffcc', TW - 24); // dica fixa
  }

  function parar() {
    ativo = false; clearInterval(timer);
    Object.keys(teclas).forEach(k => teclas[k] = false);
    tela.style.display = 'none'; $('mudo').hidden = true;
  }

  jogos.macaco = {
    iniciar() {
      if (ativo) return;
      ativo = true; estado = null; suaves = new Map(); pops = []; faiscas = []; camY = 0; camPronta = false; tremor = 0; toque = false; duracao = 0;
      tela.style.display = 'block'; $('mudo').hidden = false;
      antes = performance.now();
      timer = setInterval(() => enviar({ t: 'input', ...teclas }), 1000 / 30);
      requestAnimationFrame(desenhar);
    },
    receber(m) {
      if (m.t === 'estado') {
        estado = m;
        for (const ev of m.ev) {
          const [tipo] = ev;
          if (tipo === 'pega') { const q = m.jogadores.find(o => o.id === ev[1]); popup(ev[2], ev[3], `🍌 ${q?.nome || ''}!`, '#ffe14d', 26); faisca(ev[2], ev[3] + 30, '#fff3a0', 14, 300); S.poder?.(); }
          else if (tipo === 'bate') S.pancada?.(.45);
          else if (tipo === 'soco') { faisca(ev[1], ev[2], '#fff', 8, 380); tremor = Math.max(tremor, 8); S.pancada?.(.8); }
          else if (tipo === 'roubo') { tremor = 18; popup(ev[3], ev[4] - 20, 'ROUBOU! +2', '#ff8a1f', 34); S.estouro?.(); }
          else if (tipo === 'coco') { faisca(ev[1], ev[2], '#7a4a22', 18, 420); tremor = 16; popup(ev[1], ev[2] - 30, 'COCO!', '#fff', 28); S.estouro?.(); }
          else if (tipo === 'caixa') { if (ev[1] === eu) popup(ev[3], ev[4], `${ICONE[ev[2]]} ${NOME_PODER[ev[2]]}!`, '#7fe3ff', 26); faisca(ev[3], ev[4] + 30, '#ffe14d', 12, 260); S.poder?.(); }
          else if (tipo === 'poder') { const q = m.jogadores.find(o => o.id === ev[1]); popup(ev[3], ev[4], `${ICONE[ev[2]]} ${NOME_PODER[ev[2]]}`, '#fff', 22); if (ev[2] === 'grito') { tremor = 20; faisca(ev[3], ev[4] + 20, '#fff', 30, 600); S.explosao?.(.8); } else S.sopro?.(.4); }
          else if (tipo === 'bloqueou') { popup(ev[2], ev[3], '🛡️ BLOQUEOU!', '#7fe3ff', 26); S.poder?.(); }
          else if (tipo === 'escorregou') { popup(ev[2], ev[3] - 40, 'ESCORREGOU!', '#ffe14d', 30); faisca(ev[2], ev[3], '#ffd92e', 14, 300); S.queda?.(); }
          else if (tipo === 'volta') popup(600, 330, 'A banana voltou ao topo!', '#ffe14d', 28);
        }
      } else if (m.t === 'fim') {
        parar();
        $('resTitulo').textContent = 'Fim da Corrida da Banana';
        $('resLista').replaceChildren();
        m.jogadores.sort((a, b) => b.pontos - a.pontos).forEach((j, i) => item($('resLista'), `${['🥇', '🥈', '🥉'][i] || `${i + 1}º`} ${j.nome}: ${j.pontos} pts · ${j.segundos}s com a banana · ${j.roubos} roubo(s)`, j.cor));
        $('oficina').hidden = true;
        $('voltar').hidden = false;
        mostrar('resultado');
        S.campeao?.();
      }
    },
  };

  // capa do jogo no menu
  const c = $('arteMacaco').getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, 240); g.addColorStop(0, '#79c6ff'); g.addColorStop(1, '#cfeeb0');
  c.fillStyle = g; c.fillRect(0, 0, 480, 240);
  c.fillStyle = '#6b4a24'; c.fillRect(215, 0, 50, 240);
  for (const [x, y, r] of [[170, 30, 60], [240, 10, 70], [320, 30, 60]]) { c.fillStyle = '#2f8a3e'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  c.fillStyle = '#7a5028'; c.beginPath(); c.roundRect(300, 120, 150, 12, 6); c.fill(); c.beginPath(); c.roundRect(40, 190, 150, 12, 6); c.fill();
  c.fillStyle = '#2f6b3a'; c.fillRect(0, 228, 480, 12);
  macaco(c, 360, 120, -1, { cor: '#4cc9f0', t: 0, leva: false, at: true });
  macaco(c, 100, 190, 1, { cor: '#ff5a5f', t: 1, andar: .8 });
  banana(c, 240, 62, 0, true);
})();
