// Cliente de Canhões nas Montanhas: mira (ângulo) + força, desenha morros que desmancham, canhões e soldadinhos que comemoram ou ficam tristes.
(() => {
  const AW = 1800, AH = 900, PASSO = 6, N = AW / PASSO, FUNDO = AH - 30, R_CRATERA = 52; // iguais aos do servidor
  const G = 600, VMIN = 200, VMAX = 1000, CARGA_S = 1.1, BARRA = 62;
  let estado = null, ter = null, ativo = false, antes = 0, apertou = 0, puxa = null, usaMouse = true, angTec = -Math.PI / 4, ultMira = 0, ultAng = 0, tremor = 0;
  let parts = [], textos = [], aneis = [], rastro = [];
  const mouse = { x: 0, y: 0 }, recuo = new Map(), teclas = new Set();
  const paisagem = document.createElement('canvas');

  const zoom = () => Math.min(tela.width / AW, (tela.height - BARRA) / AH);
  const origem = () => [(tela.width - AW * zoom()) / 2, tela.height - BARRA - AH * zoom()];
  const meu = () => estado?.jogadores.find(j => j.id === eu);
  const altura = x => { const f = Math.max(0, Math.min(N, x / PASSO)), i = Math.min(N - 1, f | 0); return ter[i] + (ter[i + 1] - ter[i]) * (f - i); };
  function cratera(cx, cy, r, pad = -1e9) { // mesma conta do servidor (o chão sob o canhão de quem atirou não cede)
    for (let i = Math.max(0, Math.floor((cx - r) / PASSO)); i <= Math.min(N, Math.ceil((cx + r) / PASSO)); i++) {
      const dx = i * PASSO - cx; if (Math.abs(dx) >= r || Math.abs(i * PASSO - pad) <= 36) continue;
      const s = Math.sqrt(r * r - dx * dx);
      if (cy - s <= ter[i] && cy + s > ter[i]) ter[i] = Math.min(FUNDO, cy + s);
    }
  }
  const clampAng = a => Math.atan2(Math.min(.3, Math.sin(a)), Math.cos(a));
  const tom = (cor, f) => '#' + [1, 3, 5].map(i => { const v = parseInt(cor.slice(i, i + 2), 16); return Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)).toString(16).padStart(2, '0'); }).join('');
  function escrever(c, texto, x, y, tam, cor = '#fff', max) {
    c.font = `900 ${tam}px system-ui`; c.textAlign = 'center';
    c.lineWidth = Math.max(3, tam / 6); c.strokeStyle = '#1a0d08'; c.lineJoin = 'round';
    c.strokeText(texto, x, y, max); c.fillStyle = cor; c.fillText(texto, x, y, max);
  }
  const disco = (c, x, y, r, cor) => { c.fillStyle = cor; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };

  // ---------- entrada ----------
  const pronto = () => estado?.fase === 'luta' && meu()?.pronto === 1;
  function mira() {
    const j = meu(); if (!j) return null;
    if (puxa) { const dx = puxa.de[0] - puxa.em[0], dy = puxa.de[1] - puxa.em[1]; return { ang: clampAng(Math.atan2(dy, dx)), forca: Math.min(1, Math.hypot(dx, dy) / 200) }; }
    let ang = angTec;
    if (usaMouse) { const z = zoom(), [ox, oy] = origem(); ang = clampAng(Math.atan2(mouse.y - (oy + (j.y - 34) * z), mouse.x - (ox + j.x * z))); }
    return { ang, forca: apertou ? Math.min(1, (performance.now() - apertou) / (CARGA_S * 1000)) : 0 };
  }
  function soltar() {
    const m = mira(), tinha = apertou || puxa, p = puxa;
    apertou = 0; puxa = null;
    if (!ativo || !tinha || !m || !pronto() || (p && m.forca < .08)) return;
    enviar({ t: 'tiro', ang: m.ang, forca: Math.max(.05, m.forca) });
    recuo.set(eu, 1);
  }
  tela.addEventListener('pointerdown', e => {
    if (!ativo || e.button !== 0) return;
    mouse.x = e.clientX; mouse.y = e.clientY;
    try { tela.setPointerCapture(e.pointerId); } catch {}
    if (!pronto()) return;
    if (e.pointerType === 'touch') puxa = { de: [e.clientX, e.clientY], em: [e.clientX, e.clientY] };
    else { usaMouse = true; apertou = performance.now(); }
  });
  tela.addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; if (puxa) puxa.em = [e.clientX, e.clientY]; else if (ativo) usaMouse = true; });
  tela.addEventListener('pointerup', soltar);
  tela.addEventListener('pointercancel', () => { apertou = 0; puxa = null; });
  addEventListener('keydown', e => {
    if (!ativo || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    const k = e.key.toLowerCase();
    if (['arrowleft', 'arrowright', 'a', 'd'].includes(k)) { e.preventDefault(); if (usaMouse) { angTec = mira()?.ang ?? angTec; usaMouse = false; } teclas.add(k); }
    else if (k === ' ' && !e.repeat) { e.preventDefault(); if (pronto()) apertou = performance.now(); }
  });
  addEventListener('keyup', e => { const k = e.key.toLowerCase(); teclas.delete(k); if (ativo && k === ' ') soltar(); });
  addEventListener('blur', () => { teclas.clear(); apertou = 0; puxa = null; });

  // ---------- desenho ----------
  function pintarPaisagem(W, H) {
    paisagem.width = W; paisagem.height = H;
    const c = paisagem.getContext('2d'), z = zoom(), [ox, oy] = origem();
    const ceu = c.createLinearGradient(0, 0, 0, H);
    ceu.addColorStop(0, '#2b1d5a'); ceu.addColorStop(.35, '#a8467a'); ceu.addColorStop(.7, '#ff9a5a'); ceu.addColorStop(1, '#ffd8a0');
    c.fillStyle = ceu; c.fillRect(0, 0, W, H);
    for (let i = 0, q = 7; i < 60; i++) { q = q * 16807 % 2147483647; const x = q % W; q = q * 16807 % 2147483647; const y = q % (H * .4); c.fillStyle = 'rgba(255,255,255,' + (.15 + (i % 4) * .1) + ')'; c.fillRect(x, y, 1.5, 1.5); }
    const sol = c.createRadialGradient(W * .78, oy + 300 * z, 8, W * .78, oy + 300 * z, 220 * z);
    sol.addColorStop(0, '#fff6d0'); sol.addColorStop(.18, '#ffe08a'); sol.addColorStop(.22, '#ffcf6a66'); sol.addColorStop(1, '#ff9a5a00');
    c.fillStyle = sol; c.fillRect(0, 0, W, H);
    for (const [cor, base, alto, onda, fase] of [['#8a5a86', 430, 160, .004, 1], ['#6a4778', 520, 150, .006, 4], ['#4a3868', 600, 110, .009, 2]]) { // morros distantes
      c.fillStyle = cor; c.beginPath(); c.moveTo(0, H);
      for (let x = 0; x <= W + 8; x += 8) { const wx = (x - ox) / z; c.lineTo(x, oy + (base - alto * (.55 + .45 * Math.sin(wx * onda * 2 + fase)) * (.7 + .3 * Math.sin(wx * onda * 5 + fase * 2))) * z); }
      c.lineTo(W, H); c.fill();
    }
  }
  function desenharTerreno(c) {
    const g = c.createLinearGradient(0, 150, 0, AH);
    g.addColorStop(0, '#9c8a76'); g.addColorStop(.45, '#745c4a'); g.addColorStop(1, '#3a2a24');
    c.fillStyle = g; c.beginPath(); c.moveTo(0, AH + 60);
    for (let i = 0; i <= N; i++) c.lineTo(i * PASSO, ter[i]);
    c.lineTo(AW, AH + 60); c.closePath(); c.fill();
    c.fillStyle = '#0000002a'; c.beginPath(); c.moveTo(0, AH + 60); // sombra de estratos
    for (let i = 0; i <= N; i++) c.lineTo(i * PASSO, ter[i] + 40 + Math.sin(i * .4) * 6);
    c.lineTo(AW, AH + 60); c.closePath(); c.fill();
    c.lineCap = 'round';
    for (const [lim, cor, lw] of [[1e9, '#62b84f', 9], [400, '#9bb892', 9], [290, '#f6f9ff', 11]]) { // grama, rocha clara e neve no alto
      c.strokeStyle = cor; c.lineWidth = lw; c.beginPath();
      for (let i = 0; i < N; i++) {
        const y = ter[i], ok = lim === 1e9 ? y >= 400 : lim === 400 ? y < 400 && y >= 290 : y < 290;
        if (ok) { c.moveTo(i * PASSO, y); c.lineTo((i + 1) * PASSO + .5, ter[i + 1]); }
      }
      c.stroke();
    }
  }

  // soldadinho com canhão de mão: o cano gira no ombro (ang); a pose muda com o estado (normal, cel, triste, morto)
  function soldado(c, j, t, ang, destaque) {
    const est = j.est, cor = j.cor, cel = est === 'cel', tri = est === 'triste', morto = est === 'morto';
    const f = Math.cos(ang) >= 0 ? 1 : -1, r = recuo.get(j.id) || 0;
    const pulo = cel ? -Math.abs(Math.sin(t * 9)) * 16 : 0, resp = Math.sin(t * 3) * .8;
    c.save(); c.translate(j.x - f * r * 5, j.y + pulo);
    c.lineCap = 'round'; c.lineJoin = 'round';
    if (morto) c.rotate(-f * 1.35), c.translate(0, 8);
    c.fillStyle = '#0003'; if (!morto) { c.save(); c.translate(0, -pulo); c.beginPath(); c.ellipse(0, 1, 22, 5, 0, 0, 7); c.fill(); c.restore(); }
    c.strokeStyle = '#2a1a14'; c.lineWidth = 6; c.beginPath(); c.moveTo(-5, -16); c.lineTo(-7, 0); c.moveTo(5, -16); c.lineTo(7, 0); c.stroke(); // pernas
    c.fillStyle = '#1a1a1a'; c.fillRect(-11, -3, 9, 4); c.fillRect(2, -3, 9, 4);
    const caida = tri ? 3 : 0;
    c.fillStyle = cor; c.beginPath(); c.roundRect(-11, -46 + caida, 22, 32, 8); c.fill(); // corpo
    c.fillStyle = '#ffffff55'; c.fillRect(-8, -42 + caida, 4, 20); c.fillStyle = '#00000033'; c.fillRect(-11, -24, 22, 4); // cinto
    // cabeça
    const hx = tri ? f * 5 : f * 2, hy = -58 + resp + (tri ? 6 : 0);
    // ombro e mãos
    const ombro = [0, -40 + caida], P = [0, -34];
    let ang2 = ang;
    if (cel) ang2 = -Math.PI / 2 + f * .5; else if (tri) ang2 = f > 0 ? 1.1 : Math.PI - 1.1; else if (morto) ang2 = f > 0 ? .3 : Math.PI - .3;
    const dx = Math.cos(ang2), dy = Math.sin(ang2);
    const mao1 = [P[0] + dx * (cel ? 12 : 22), P[1] + dy * (cel ? 12 : 22) + (cel ? -12 : 0)], mao2 = [P[0] - dx * 2, P[1] - dy * 2 + 7];
    const Pc = cel ? [mao1[0] - dx * 18, mao1[1] - dy * 18] : tri ? [P[0] + dx * 6, P[1] + dy * 6 + 10] : P; // canhão: apoiado, erguido (cel) ou arrastando (triste)
    // cano de mão
    const cano = () => {
      c.save(); c.translate(Pc[0] - dx * 0, Pc[1]); c.rotate(ang2); c.scale(1, f);
      const gc = c.createLinearGradient(0, -8, 0, 8); gc.addColorStop(0, '#7a8090'); gc.addColorStop(.5, '#2c303a'); gc.addColorStop(1, '#14161c');
      c.fillStyle = gc; c.beginPath(); c.roundRect(-14 - r * 7, -7, 62, 14, 4); c.fill();
      c.fillStyle = morto ? '#555' : cor; c.fillRect(36 - r * 7, -9, 7, 18); c.fillRect(-9 - r * 7, -9, 5, 18); // aros coloridos
      c.fillStyle = '#0a0a0a'; c.fillRect(46 - r * 7, -6, 3, 12);
      c.fillStyle = '#3a2a1a'; c.beginPath(); c.roundRect(4 - r * 7, 6, 8, 14, 2); c.fill(); // empunhadura
      c.fillStyle = '#d9c9a0'; c.fillRect(24 - r * 7, -10, 6, 3); // mira
      c.restore();
    };
    c.strokeStyle = '#eab892'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(ombro[0] - 8, ombro[1] + 2); c.lineTo(...mao2); c.stroke(); // braço de trás
    if (cel) { const w = Math.sin(t * 14) * 8; c.beginPath(); c.moveTo(ombro[0] - f * 8, ombro[1] + 2); c.lineTo(-f * (16 + w), -66); c.stroke(); disco(c, -f * (16 + w), -66, 4, '#eab892'); }
    cano();
    c.beginPath(); c.moveTo(ombro[0] + 8, ombro[1] + 2); c.lineTo(...mao1); c.stroke(); // braço da frente
    disco(c, mao1[0], mao1[1], 4.2, '#eab892'); if (!cel) disco(c, mao2[0], mao2[1], 4, '#eab892');
    // cabeça por cima
    disco(c, hx, hy, 11, '#eab892');
    c.fillStyle = tom(cor, -.35); c.beginPath(); c.arc(hx, hy - 1, 12, Math.PI, 0); c.fill(); c.fillRect(hx - 12, hy - 2, 24, 3); // capacete
    c.fillStyle = '#1a0d08'; c.strokeStyle = '#1a0d08'; c.lineWidth = 2;
    const e = f * 4;
    if (morto) { c.beginPath(); c.moveTo(hx - 6, hy); c.lineTo(hx - 1, hy + 5); c.moveTo(hx - 1, hy); c.lineTo(hx - 6, hy + 5); c.moveTo(hx + 2, hy); c.lineTo(hx + 7, hy + 5); c.moveTo(hx + 7, hy); c.lineTo(hx + 2, hy + 5); c.stroke(); }
    else if (cel) { c.beginPath(); c.arc(hx - 4, hy + 2, 2.4, Math.PI * 1.1, Math.PI * 1.9); c.arc(hx + 5, hy + 2, 2.4, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); c.fillStyle = '#7a1f1f'; c.beginPath(); c.arc(hx + 1, hy + 6, 4, 0, Math.PI); c.fill(); }
    else if (tri) { c.beginPath(); c.moveTo(hx - 7, hy + 1); c.lineTo(hx - 2, hy + 3); c.moveTo(hx + 8, hy + 1); c.lineTo(hx + 3, hy + 3); c.moveTo(hx - 3, hy + 9); c.quadraticCurveTo(hx + 1, hy + 5, hx + 5, hy + 9); c.stroke();
      const k = (t * 1.6) % 1; c.fillStyle = '#7fd0ff'; c.beginPath(); c.ellipse(hx + 6, hy + 5 + k * 22, 1.8, 3, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(hx - 4, hy + 5 + ((k + .5) % 1) * 22, 1.8, 3, 0, 0, 7); c.fill(); }
    else { disco(c, hx + e, hy + 1, 1.8, '#1a0d08'); disco(c, hx + e - 7, hy + 1, 1.8, '#1a0d08'); c.fillRect(hx + e * .3 - 2, hy + 6, 6, 1.5); }
    c.restore();
    if (tri) { // nuvenzinha de chuva em cima
      for (const [ddx, ddy, rr] of [[-12, 0, 11], [2, -5, 14], [16, 0, 11]]) disco(c, j.x + ddx, j.y - 100 + ddy, rr, '#7d8aa0');
      c.strokeStyle = '#9fd8ff'; c.lineWidth = 2; c.beginPath();
      for (let i = 0; i < 4; i++) { const k = (t * 2.2 + i * .27) % 1; c.moveTo(j.x - 14 + i * 9, j.y - 92 + k * 40); c.lineTo(j.x - 14 + i * 9, j.y - 86 + k * 40); }
      c.stroke();
    }
    if (morto) { c.fillStyle = '#44444488'; for (let i = 0; i < 4; i++) { const k = (t * .6 + i * .25) % 1; disco(c, j.x + Math.sin(t * 2 + i) * 8, j.y - 30 - k * 70, 8 + k * 14, '#555a'); } }
    if (destaque && !morto) { c.strokeStyle = '#ffe14d'; c.lineWidth = 3; c.setLineDash([6, 6]); c.beginPath(); c.arc(j.x, j.y - 34, 44 + Math.sin(t * 6) * 2, 0, 7); c.stroke(); c.setLineDash([]); }
  }

  function barras(c, j, sou) {
    if (j.est === 'morto') return;
    const y = j.y - 124;
    c.fillStyle = '#000a'; c.beginPath(); c.roundRect(j.x - 31, y, 62, 9, 4); c.fill();
    c.fillStyle = j.hp > 50 ? '#52d273' : j.hp > 25 ? '#ffd23f' : '#ff4d4d'; c.beginPath(); c.roundRect(j.x - 29, y + 2, 58 * j.hp / 100, 5, 3); c.fill();
    escrever(c, j.nome, j.x, y - 6, 16, sou ? '#ffe14d' : '#fff', 130);
  }

  function balaDesenho(c, x, y) { disco(c, x, y, 8, '#15171c'); disco(c, x - 2, y - 2, 3, '#7b8190'); }

  function efeito(x, y, n, v, cores, g = 700) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 7, s = v * (.3 + Math.random()); parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - v * .3, g, t: .5 + Math.random() * .7, em: performance.now(), cor: cores[i % cores.length], r: 2 + Math.random() * 4 }); }
  }
  const texto = (x, y, t, cor, tam = 26) => textos.push({ x, y, t, cor, tam, em: performance.now() });

  function desenhar(agora) {
    if (!ativo) return;
    requestAnimationFrame(desenhar);
    const W = tela.width, H = tela.height, dt = Math.min(.05, (agora - antes) / 1000 || .016), tempo = agora / 1000; antes = agora;
    if (!estado || !ter) { ctx.fillStyle = '#2b1d5a'; ctx.fillRect(0, 0, W, H); return; }
    if (paisagem.width !== W || paisagem.height !== H) pintarPaisagem(W, H);
    const z = zoom(), [ox, oy] = origem(), j = meu(), m = mira();
    if (teclas.size && !usaMouse) angTec = clampAng(angTec + ((teclas.has('arrowright') || teclas.has('d') ? 1 : 0) - (teclas.has('arrowleft') || teclas.has('a') ? 1 : 0)) * 1.3 * dt);
    if (j && m && pronto() && agora - ultMira > 100 && Math.abs(m.ang - ultAng) > .03) { ultMira = agora; ultAng = m.ang; enviar({ t: 'mira', ang: m.ang }); }
    for (const [k, v] of recuo) recuo.set(k, Math.max(0, v - dt * 5));
    tremor = Math.max(0, tremor - dt * 40);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(paisagem, 0, 0);
    // nuvens
    ctx.fillStyle = '#ffffff30';
    for (let i = 0; i < 4; i++) { const x = ((i * 520 + tempo * (5 + i * 2)) % (W + 300)) - 150, y = oy + (90 + i * 70) * z; for (const [dx, dy, r] of [[0, 0, 30], [32, -12, 38], [70, 0, 28]]) { ctx.beginPath(); ctx.arc(x + dx * z, y + dy * z, r * z, 0, 7); ctx.fill(); } }
    ctx.save();
    ctx.translate(ox + (Math.random() - .5) * tremor, oy + (Math.random() - .5) * tremor); ctx.scale(z, z);
    desenharTerreno(ctx);
    for (const p of estado.jogadores) { const sou = p.id === eu; ctx.save(); ctx.translate(p.x, p.y); ctx.scale(1.25, 1.25); ctx.translate(-p.x, -p.y); soldado(ctx, p, tempo, sou && m && pronto() ? m.ang : p.ang, sou && pronto()); ctx.restore(); }
    for (const p of estado.jogadores) barras(ctx, p, p.id === eu);
    // mira: pontilhado do começo da trajetória e medidor de força
    if (j && m && pronto() && (m.forca > 0 || puxa)) {
      const v = VMIN + (VMAX - VMIN) * Math.max(.05, m.forca), x0 = j.x + Math.cos(m.ang) * 46, y0 = j.y - 34 + Math.sin(m.ang) * 46;
      for (let t = .06, i = 0; i < 6; t += .06, i++) disco(ctx, x0 + Math.cos(m.ang) * v * t + estado.vento * t * t / 2, y0 + Math.sin(m.ang) * v * t + G * t * t / 2, 5 - i * .5, '#ffffffcc');
      ctx.strokeStyle = '#0006'; ctx.lineWidth = 9; ctx.beginPath(); ctx.arc(j.x, j.y - 34, 56, -Math.PI * 1.25, Math.PI * .25); ctx.stroke();
      ctx.strokeStyle = `hsl(${120 - m.forca * 120},90%,55%)`; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(j.x, j.y - 34, 56, -Math.PI * 1.25, -Math.PI * 1.25 + Math.PI * 1.5 * m.forca); ctx.stroke();
    }
    // tiros no ar com rastro
    for (const [x, y] of estado.balas) { rastro.push({ x, y, em: agora }); balaDesenho(ctx, x, y); }
    rastro = rastro.filter(r => agora - r.em < 450);
    for (const r of rastro) { ctx.globalAlpha = .5 * (1 - (agora - r.em) / 450); disco(ctx, r.x, r.y, 4, '#fff'); }
    ctx.globalAlpha = 1;
    parts = parts.filter(p => (agora - p.em) / 1000 < p.t);
    for (const p of parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; ctx.globalAlpha = Math.max(0, 1 - (agora - p.em) / 1000 / p.t); disco(ctx, p.x, p.y, p.r, p.cor); }
    ctx.globalAlpha = 1;
    aneis = aneis.filter(a => agora - a.em < 350);
    for (const a of aneis) { const k = (agora - a.em) / 350; ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#fff3c0'; ctx.lineWidth = 8 * (1 - k) + 1; ctx.beginPath(); ctx.arc(a.x, a.y, 10 + a.r * k, 0, 7); ctx.stroke(); }
    ctx.globalAlpha = 1;
    textos = textos.filter(t => agora - t.em < 1100);
    for (const t of textos) { const k = (agora - t.em) / 1100; ctx.globalAlpha = 1 - k * k; escrever(ctx, t.t, t.x, t.y - k * 60, t.tam * (1 + (1 - k) * .3), t.cor); }
    ctx.globalAlpha = 1;
    ctx.restore();
    hud(W, H, j, m, tempo);
  }

  function hud(W, H, j, m, tempo) {
    const t = Math.ceil(estado.tempo);
    ctx.fillStyle = '#000a'; ctx.beginPath(); ctx.roundRect(W / 2 - 80, 8, 160, 46, 23); ctx.fill();
    escrever(ctx, `${t / 60 | 0}:${String(t % 60).padStart(2, '0')}`, W / 2, 40, 28, t <= 10 ? '#ff6b61' : '#fff');
    const v = estado.vento, seta = v === 0 ? 'sem vento' : v < 0 ? '◀'.repeat(Math.ceil(-v / 14)) + ' vento' : 'vento ' + '▶'.repeat(Math.ceil(v / 14));
    escrever(ctx, seta, W / 2, 78, 16, '#ffe9c0');
    const lista = estado.jogadores.slice().sort((a, b) => b.hp - a.hp || b.pontos - a.pontos).slice(0, 6);
    ctx.fillStyle = '#0008'; ctx.beginPath(); ctx.roundRect(8, 8, 200, 14 + lista.length * 24, 12); ctx.fill();
    ctx.font = '700 14px system-ui';
    lista.forEach((p, i) => {
      disco(ctx, 24, 28 + i * 24, 7, p.cor); ctx.textAlign = 'left'; ctx.fillStyle = p.est === 'morto' ? '#ffffff66' : p.id === eu ? '#ffe14d' : '#fff';
      ctx.fillText((p.est === 'morto' ? '💀 ' : '') + p.nome, 38, 33 + i * 24, 110); ctx.textAlign = 'right'; ctx.fillText(p.est === 'morto' ? '' : p.hp + '%', 198, 33 + i * 24);
    });
    if (j && estado.fase === 'luta') {
      const msg = j.est === 'morto' ? 'Você foi destruído. Assista!' : j.est === 'cel' ? '🎉 Acertou! Comemorando...' : j.est === 'triste' ? '😢 Errou... aguarde' : j.pronto ? (celular ? 'Arraste para trás e solte' : apertou ? 'Solte para atirar!' : 'Mire e segure o clique') : 'Tiro no ar...';
      escrever(ctx, msg, W / 2, H - BARRA - 18, 22, j.est === 'cel' ? '#7dff9a' : j.est === 'triste' ? '#9fd8ff' : j.pronto ? '#ffe14d' : '#fff', W - 30);
    }
    if (estado.fase === 'espera') {
      ctx.fillStyle = '#000b'; ctx.beginPath(); ctx.roundRect(W / 2 - 280, H / 2 - 120, 560, 220, 20); ctx.fill();
      escrever(ctx, Math.ceil(estado.espera), W / 2, H / 2 - 50, 64, '#ffe14d');
      for (const [i, l] of [celular ? 'Arraste para trás e solte: direção e força.' : 'Mire com o mouse, segure o clique (força) e solte.', 'Acertou? Comemora e fica parado. Errou? Fica triste.', 'Só depois da animação dá para atirar de novo.', 'O vento empurra o tiro. O chão desmancha. Sobra um só!'].entries()) escrever(ctx, l, W / 2, H / 2 + i * 28, 18, '#fff', 530);
    }
    if (estado.fase === 'fim') escrever(ctx, 'FIM!', W / 2, H / 2, 80, '#ffd23f');
  }

  jogos.canhao = {
    iniciar() {
      if (ativo) return;
      ativo = true; estado = null; ter = null; parts = []; textos = []; aneis = []; rastro = []; apertou = 0; puxa = null; usaMouse = true; tremor = 0; recuo.clear(); teclas.clear(); paisagem.width = 0;
      tela.style.display = 'block';
      $('mudo').hidden = false;
      antes = performance.now();
      requestAnimationFrame(desenhar);
    },
    receber(m) {
      if (m.t === 'estado') {
        if (m.ter) ter = m.ter.slice();
        estado = m;
        for (const ev of m.ev) {
          const [tipo] = ev, de = id => m.jogadores.find(p => p.id === id);
          if (tipo === 'tiro') {
            recuo.set(ev[4], 1); const a = ev[3]; efeito(ev[1] + Math.cos(a) * 50, ev[2] - 34 + Math.sin(a) * 50, 10, 260, ['#ffe08a', '#ff9a3a', '#777']); S.pancada?.(.5);
          } else if (tipo === 'boom') {
            if (ter) cratera(ev[1], ev[2], R_CRATERA, de(ev[3])?.x);
            efeito(ev[1], ev[2], 26, 460, ['#ff7a1f', '#ffd23f', '#e84a2a']); efeito(ev[1], ev[2], 22, 300, ['#6b5646', '#8a7260', '#3a2a24'], 900); efeito(ev[1], ev[2], 8, 160, ['#555', '#777'], -80);
            aneis.push({ x: ev[1], y: ev[2], r: 90, em: performance.now() }); tremor = Math.max(tremor, 14); S.estouro?.();
          } else if (tipo === 'dano') texto(ev[3], ev[4], '-' + ev[2], ev[1] === eu ? '#ff4d4d' : '#ffe14d', 28);
          else if (tipo === 'acertou') { const p = de(ev[1]); if (p) { texto(p.x, p.y - 120, 'ACERTOU!', '#7dff9a', 30); efeito(p.x, p.y - 80, 36, 420, ['#ff4d6d', '#ffd23f', '#4fe3ff', '#7dff9a', '#fff'], 500); } if (ev[1] === eu) S.poder?.(); }
          else if (tipo === 'errou') { const p = de(ev[1]); if (p) texto(p.x, p.y - 120, 'errou...', '#9fd8ff', 24); }
          else if (tipo === 'morreu') { const p = de(ev[1]); if (p) { efeito(p.x, p.y - 20, 40, 520, ['#ff7a1f', '#ffd23f', '#555'], 500); texto(p.x, p.y - 100, 'K.O.!', '#ff4d4d', 44); tremor = 26; S.capotar?.(); } }
        }
      } else if (m.t === 'fim') {
        ativo = false; apertou = 0; puxa = null;
        tela.style.display = 'none';
        $('mudo').hidden = true;
        $('resTitulo').textContent = m.campeao ? `🏆 ${m.campeao} venceu!` : 'Fim de partida';
        $('resLista').replaceChildren();
        m.jogadores.sort((a, b) => b.pontos - a.pontos).forEach((j, i) => item($('resLista'), `${['🥇', '🥈', '🥉'][i] || `${i + 1}º`} ${j.nome}: ${j.pontos} pts · ${j.kos} abates${j.hp > 0 ? ' · sobreviveu' : ''}`, j.cor));
        $('oficina').hidden = true;
        $('voltar').hidden = false;
        mostrar('resultado');
        S.campeao?.();
      }
    },
  };

  // capa do jogo no menu
  const c = $('arteCanhao').getContext('2d');
  const ceu = c.createLinearGradient(0, 0, 0, 240);
  ceu.addColorStop(0, '#2b1d5a'); ceu.addColorStop(.5, '#c8567a'); ceu.addColorStop(1, '#ffb066');
  c.fillStyle = ceu; c.fillRect(0, 0, 480, 240);
  c.fillStyle = '#ffe9b0'; c.beginPath(); c.arc(380, 70, 30, 0, 7); c.fill();
  const alto = x => 200 - 70 * Math.exp(-(((x - 90) / 60) ** 2)) - 95 * Math.exp(-(((x - 250) / 70) ** 2)) - 60 * Math.exp(-(((x - 410) / 55) ** 2));
  c.fillStyle = '#6b5646'; c.beginPath(); c.moveTo(0, 240); for (let x = 0; x <= 480; x += 4) c.lineTo(x, alto(x)); c.lineTo(480, 240); c.fill();
  c.strokeStyle = '#62b84f'; c.lineWidth = 5; c.beginPath(); for (let x = 0; x <= 480; x += 4) x ? c.lineTo(x, alto(x)) : c.moveTo(x, alto(x)); c.stroke();
  for (const [x, cor, ang] of [[90, '#4cc9f0', -.9], [410, '#ff5a5f', -2.3]]) { const y = alto(x); c.save(); c.translate(x, y); c.scale(1.1, 1.1); c.translate(-x, -y); soldado(c, { x, y, cor, est: 'normal', id: 0 }, 0.4, ang, false); c.restore(); }
  c.strokeStyle = '#fff'; c.lineWidth = 3; c.setLineDash([2, 8]); c.beginPath(); c.moveTo(130, 120); c.quadraticCurveTo(250, -10, 370, 130); c.stroke(); c.setLineDash([]);
  c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(240, 60, 10, 0, 7); c.fill(); c.fillStyle = '#ff7a1f88'; c.beginPath(); c.arc(240, 60, 20, 0, 7); c.fill();
})();
