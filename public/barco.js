// Cliente da Batalha Naval: WASD navega, o mouse mira o canhão, clique atira. Câmera segue o seu barco.
(() => {
  const CX = 1100, CY = 700, BARRA = 62, VOLTA_S = 3, NIVEL_MAX = 6;
  const MUNDO = { w: 2200, h: 1400 };
  const teclas = { w: false, a: false, s: false, d: false, tiro: false };
  const mouse = { x: 0, y: 0 };
  let estado = null, ativo = false, ang = 0, timer = null, toque = false, suaves = new Map(), efeitos = [], avisos = [], antes = 0, cam = { x: CX, y: CY }, espumaT = 0;

  const MAPA = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd' };
  const tecla = v => e => { if (ativo && MAPA[e.code]) { teclas[MAPA[e.code]] = v; e.preventDefault(); } };
  addEventListener('keydown', tecla(true));
  addEventListener('keyup', tecla(false));
  addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
  addEventListener('mousedown', e => { if (ativo && !toque && e.button === 0 && e.target === tela) teclas.tiro = true; });
  addEventListener('mouseup', e => { if (!toque && e.button === 0) teclas.tiro = false; });
  addEventListener('blur', () => Object.keys(teclas).forEach(k => teclas[k] = false));
  tela.addEventListener('contextmenu', e => { if (ativo) e.preventDefault(); });

  // celular: esquerdo navega (cima acelera, lados viram); direito mira e, enquanto segura, atira
  const analogicos = {};
  function aplicar() {
    const m = analogicos.mover, t = analogicos.mirar;
    Object.assign(teclas, { w: !!m && m.dy < -18, s: !!m && m.dy > 18, a: !!m && m.dx < -18, d: !!m && m.dx > 18 });
    teclas.tiro = !!t && Math.hypot(t.dx, t.dy) > 14;
    if (teclas.tiro) ang = Math.atan2(t.dy, t.dx);
  }
  tela.addEventListener('pointerdown', e => {
    if (!ativo || e.pointerType !== 'touch') return;
    toque = true;
    analogicos[e.clientX < innerWidth / 2 ? 'mover' : 'mirar'] ||= { id: e.pointerId, ox: e.clientX, oy: e.clientY, dx: 0, dy: 0 };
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

  const meu = () => estado?.jogadores.find(j => j.id === eu);
  const tom = (cor, f) => '#' + [1, 3, 5].map(i => { const v = parseInt(cor.slice(i, i + 2), 16); return Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)).toString(16).padStart(2, '0'); }).join('');
  const suave = (a, b, t) => a + (b - a) * t;
  const suaveAng = (a, b, t) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;
  const tam = n => 1 + .1 * n; // o desenho cresce junto com o nível
  function escrever(texto, x, y, t, cor = '#fff', max) {
    ctx.font = `900 ${t}px system-ui`; ctx.textAlign = 'center';
    ctx.lineWidth = Math.max(3, t / 6); ctx.strokeStyle = '#06142e'; ctx.lineJoin = 'round';
    ctx.strokeText(texto, x, y, max); ctx.fillStyle = cor; ctx.fillText(texto, x, y, max);
  }
  const PODER = { reparo: ['🔧', '#7dff7a'], escudo: ['🛡️', '#6ee3ff'], rapido: ['⚡', '#ffe14d'], missil: ['🚀', '#ff4fa3'] };

  // ---------- cenário ----------
  function mar(W, H, z, t) {
    ctx.fillStyle = '#04122b'; ctx.fillRect(0, 0, W, H); // fora do mundo: abismo escuro
    ctx.save(); ctx.translate(W / 2, (H - BARRA) / 2); ctx.scale(z, z); ctx.translate(-cam.x, -cam.y);
    const g = ctx.createLinearGradient(0, 0, 0, MUNDO.h); g.addColorStop(0, '#1b7fc4'); g.addColorStop(1, '#0c4a86');
    ctx.fillStyle = g; ctx.fillRect(0, 0, MUNDO.w, MUNDO.h);
    ctx.strokeStyle = '#ffffff22'; ctx.lineWidth = 2; // ondas
    for (let y = 60; y < MUNDO.h; y += 110) for (let x = (y / 110 % 2) * 90; x < MUNDO.w; x += 180) {
      const o = Math.sin(t * 1.4 + x * .01 + y * .02) * 6;
      ctx.beginPath(); ctx.moveTo(x, y + o); ctx.quadraticCurveTo(x + 22, y - 9 + o, x + 44, y + o); ctx.quadraticCurveTo(x + 66, y + 9 + o, x + 88, y + o); ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff55'; ctx.lineWidth = 6; ctx.strokeRect(0, 0, MUNDO.w, MUNDO.h);
    ctx.restore();
  }
  function ilhas(lista, t) {
    for (const [x, y, r] of lista) {
      ctx.fillStyle = '#7fe6e0'; ctx.globalAlpha = .35 + Math.sin(t * 2 + x) * .06; ctx.beginPath(); ctx.arc(x, y, r + 20, 0, 7); ctx.fill(); ctx.globalAlpha = 1; // águas rasas
      ctx.fillStyle = '#e6d6a2'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      ctx.fillStyle = '#4fa84a'; ctx.beginPath(); ctx.arc(x, y, r * .68, 0, 7); ctx.fill();
      ctx.fillStyle = '#3b8c3a'; ctx.beginPath(); ctx.arc(x - r * .12, y - r * .1, r * .4, 0, 7); ctx.fill();
      ctx.font = `${r * .55}px system-ui`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
      ctx.fillText('🌴', x - r * .22, y + r * .12); ctx.fillText('🌴', x + r * .3, y + r * .28);
    }
  }
  function tempestade(raio, t) {
    ctx.save();
    ctx.fillStyle = 'rgba(54,20,96,.5)'; ctx.beginPath(); ctx.rect(-400, -400, MUNDO.w + 800, MUNDO.h + 800); ctx.arc(CX, CY, raio, 0, 7); ctx.fill('evenodd');
    ctx.strokeStyle = `rgba(190,120,255,${.6 + Math.sin(t * 4) * .2})`; ctx.lineWidth = 8; ctx.setLineDash([30, 18]); ctx.beginPath(); ctx.arc(CX, CY, raio, 0, 7); ctx.stroke();
    ctx.restore();
  }

  // ---------- navio: evolui de barquinho a galeão pirata conforme o nível (0 a 6) ----------
  const NOMES = ['Barquinho', 'Bote', 'Veleiro', 'Caravela', 'Galeão', 'Fragata', 'Galeão Pirata'];
  function navio(g, n, cor, t) {
    const casco = () => { g.beginPath(); g.moveTo(36, 0); g.quadraticCurveTo(28, -17, -6, -17); g.lineTo(-30, -13); g.lineTo(-30, 13); g.lineTo(-6, 17); g.quadraticCurveTo(28, 17, 36, 0); g.closePath(); };
    casco(); g.fillStyle = n >= 6 ? '#3a2412' : '#5e3a1b'; g.fill(); // casco de madeira
    if (n >= 6) { g.strokeStyle = '#ffd23f'; g.lineWidth = 2.5; g.stroke(); }
    g.save(); g.scale(.88, .78); casco(); g.fillStyle = n >= 3 ? '#b58450' : '#a77a47'; g.fill(); g.restore(); // convés
    g.fillStyle = cor; g.fillRect(-27, -2, 54, 4); // faixa da cor do jogador
    if (n >= 3) { g.fillStyle = '#3d2610'; g.fillRect(-32, -9, 8, 18); g.fillStyle = '#e3c27d'; g.fillRect(-31, -7, 5, 14); } // castelo de popa
    if (n >= 4) { g.fillStyle = '#17110a'; for (let x = -14; x <= 16; x += 8) { g.beginPath(); g.arc(x, -15.2, 2, 0, 7); g.arc(x, 15.2, 2, 0, 7); g.fill(); } } // canhoneiras
    const mastros = n >= 5 ? [18, 0, -17] : n >= 3 ? [12, -10] : n >= 1 ? [4] : [];
    const sopro = Math.sin(t * 2) * 1.5;
    mastros.forEach((mx, i) => { // velas vistas de cima: enchem para fora do casco
      const w = (13 + 2.6 * n) * (i === 0 ? 1 : .86), ond = 11 + sopro;
      g.fillStyle = '#f7f0dc'; g.strokeStyle = '#c9b88a'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(mx - 2, -w); g.quadraticCurveTo(mx + ond, 0, mx - 2, w); g.lineTo(mx - 9, w - 3); g.quadraticCurveTo(mx + ond - 9, 0, mx - 9, -w + 3); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = cor; g.fillRect(mx - 1, -w + 2, 3, 6); g.fillRect(mx - 1, w - 8, 3, 6); // pontas da vela com a cor do jogador
      g.fillStyle = '#2a1a0c'; g.beginPath(); g.arc(mx, 0, 2.8, 0, 7); g.fill(); // mastro
    });
    if (n >= 2) { g.fillStyle = '#f7f0dc'; g.strokeStyle = '#c9b88a'; g.beginPath(); g.moveTo(46, 0); g.lineTo(30, -5); g.lineTo(30, 5); g.closePath(); g.fill(); g.stroke(); g.strokeStyle = '#2a1a0c'; g.lineWidth = 2; g.beginPath(); g.moveTo(34, 0); g.lineTo(46, 0); g.stroke(); } // gurupés e vela de proa
    if (mastros.length) { // bandeira no mastro de trás (pirata, preta com caveira, a partir do nível 4)
      const fx = mastros[mastros.length - 1], v = Math.sin(t * 6) * 2;
      g.fillStyle = n >= 4 ? '#15151c' : cor; g.beginPath(); g.moveTo(fx, 0); g.lineTo(fx - 15, -5 + v); g.lineTo(fx - 15, 5 + v); g.closePath(); g.fill();
      if (n >= 4) { g.fillStyle = '#fff'; g.beginPath(); g.arc(fx - 9, v * .6, 1.8, 0, 7); g.fill(); }
    }
  }

  // ---------- barco ----------
  function barco(j, x, y, a, tor, t, euSou, lider) {
    const s = tam(j.n), af = j.af > 0 ? j.af / VOLTA_S : 0;
    ctx.save(); ctx.translate(x, y); ctx.globalAlpha = 1 - af * .8;
    if (j.es) { ctx.strokeStyle = `rgba(110,227,255,${.6 + Math.sin(t * 8) * .3})`; ctx.lineWidth = 4; ctx.fillStyle = 'rgba(110,227,255,.15)'; ctx.beginPath(); ctx.arc(0, 0, 30 * s, 0, 7); ctx.fill(); ctx.stroke(); }
    ctx.rotate(a + af * 1.6); ctx.scale(s * .8 * (1 - af * .5), s * .8 * (1 - af * .5));
    ctx.fillStyle = '#00000030'; ctx.beginPath(); ctx.ellipse(3, 4, 34, 18, 0, 0, 7); ctx.fill(); // sombra na água
    navio(ctx, j.n, j.cor, t);
    ctx.rotate(-a - af * 1.6); // a torre gira por conta própria
    ctx.rotate(tor);
    ctx.fillStyle = '#2b2f3a'; ctx.fillRect(0, -3.5, 30, 7); ctx.fillStyle = j.ra ? '#ffe14d' : '#3d4352'; ctx.fillRect(26, -4.5, 6, 9);
    ctx.beginPath(); ctx.arc(0, 0, 8, 0, 7); ctx.fillStyle = '#4a5063'; ctx.fill(); ctx.strokeStyle = '#1b1f29'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
    if (euSou && !af) { ctx.strokeStyle = '#ffe14dcc'; ctx.lineWidth = 3; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.arc(x, y, 34 * s, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
  }
  function nomeEBarra(j, x, y) {
    const s = tam(j.n), w = 46 * s, h = 6, topo = y - 34 * s - 8, f = Math.max(0, j.hp / j.pm);
    ctx.fillStyle = '#000a'; ctx.fillRect(x - w / 2 - 1, topo - 1, w + 2, h + 2);
    ctx.fillStyle = f > .5 ? '#4cd964' : f > .25 ? '#ffcc00' : '#ff453a'; ctx.fillRect(x - w / 2, topo, w * f, h);
    escrever((j.id === estado.lider ? '👑 ' : '') + j.nome + (j.n ? ` ·${j.n}` : ''), x, topo - 8, 15, j.id === eu ? '#ffe14d' : '#fff', 150);
  }

  // ---------- efeitos ----------
  const add = e => efeitos.push(e);
  function boom(x, y, agora, grande) {
    add({ k: 'onda', x, y, em: agora, dura: 450, r: grande ? 70 : 38, cor: '#ffb347' });
    for (let i = 0; i < (grande ? 22 : 12); i++) { const a = Math.random() * 7, v = 80 + Math.random() * 260; add({ k: 'p', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 3 + Math.random() * 5, cor: Math.random() < .5 ? '#ffd23f' : '#ff7a2e', em: agora, dura: 350 + Math.random() * 350 }); }
  }
  function agua(x, y, agora) {
    add({ k: 'onda', x, y, em: agora, dura: 600, r: 34, cor: '#ffffff' });
    for (let i = 0; i < 8; i++) { const a = Math.random() * 7, v = 40 + Math.random() * 120; add({ k: 'p', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 2 + Math.random() * 3, cor: '#e8f6ff', em: agora, dura: 400 }); }
  }
  function desenharEfeitos(agora, dt) {
    efeitos = efeitos.filter(e => agora - e.em < e.dura);
    for (const e of efeitos) {
      const t = (agora - e.em) / e.dura; ctx.globalAlpha = Math.max(0, 1 - t);
      if (e.k === 'p') { e.x += e.vx * dt; e.y += e.vy * dt; e.vx *= .93; e.vy *= .93; ctx.fillStyle = e.cor; ctx.beginPath(); ctx.arc(e.x, e.y, e.r * (1 - t * .4), 0, 7); ctx.fill(); }
      else if (e.k === 'onda') { ctx.strokeStyle = e.cor; ctx.lineWidth = 5 * (1 - t) + 1; ctx.beginPath(); ctx.arc(e.x, e.y, e.r * t + 4, 0, 7); ctx.stroke(); }
      else if (e.k === 'espuma') { ctx.fillStyle = '#ffffffcc'; ctx.beginPath(); ctx.arc(e.x, e.y, e.r * (1 + t), 0, 7); ctx.fill(); }
      else if (e.k === 'fumaca') { ctx.fillStyle = '#d8dde6'; ctx.beginPath(); ctx.arc(e.x + e.vx * t, e.y + e.vy * t, e.r * (1 + t * 1.5), 0, 7); ctx.fill(); }
      else if (e.k === 'texto') escrever(e.texto, e.x, e.y - t * 60, e.tam, e.cor);
    }
    ctx.globalAlpha = 1;
  }

  // ---------- quadro ----------
  function desenhar(agora) {
    if (!ativo) return;
    requestAnimationFrame(desenhar);
    const dt = Math.min(.05, (agora - antes) / 1000 || 0); antes = agora;
    const W = tela.width, H = tela.height, t = agora / 1000;
    if (!estado) { ctx.fillStyle = '#0c4a86'; ctx.fillRect(0, 0, W, H); escrever('Conectando…', W / 2, H / 2, 30); return; }
    const j0 = meu(), z = Math.min(1, Math.min(W, H - BARRA) / 760) * (1 - .035 * (j0?.n || 0)) * (window.CAPA ? 1.5 : 1);
    const foco = window.CAPA ? estado.jogadores.reduce((a, b) => (b.n > a.n ? b : a)) : j0; // a foto de capa segue o maior barco
    const k = 1 - Math.pow(.0005, dt);
    for (const j of estado.jogadores) {
      let s = suaves.get(j.id);
      if (!s) suaves.set(j.id, s = { x: j.x, y: j.y, ang: j.ang, tor: j.tor });
      s.x = suave(s.x, j.x, k); s.y = suave(s.y, j.y, k); s.ang = suaveAng(s.ang, j.ang, k); s.tor = suaveAng(s.tor, j.tor, k);
    }
    const s0 = j0 && suaves.get(j0.id), sf = foco && suaves.get(foco.id);
    if (sf) { cam.x = suave(cam.x, sf.x, 1 - Math.exp(-6 * dt)); cam.y = suave(cam.y, sf.y, 1 - Math.exp(-6 * dt)); }
    const ox = W / 2, oy = (H - BARRA) / 2;
    if (s0) {
      window.centroJogador = [ox + (s0.x - cam.x) * z, oy + (s0.y - cam.y) * z]; // o controle mira a partir daqui
      if (!toque) ang = Math.atan2(mouse.y - window.centroJogador[1], mouse.x - window.centroJogador[0]);
    }
    mar(W, H, z, t);
    ctx.save(); ctx.translate(ox, oy); ctx.scale(z, z); ctx.translate(-cam.x, -cam.y);
    ilhas(estado.ilhas, t);
    for (const [x, y, tipo] of estado.barris) { // barris boiando
      const b = Math.sin(t * 3 + x) * 3;
      ctx.fillStyle = '#7a4a22'; ctx.strokeStyle = PODER[tipo][1]; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y + b, 22, 0, 7); ctx.fill(); ctx.stroke();
      escrever(PODER[tipo][0], x, y + b + 8, 24);
    }
    // espuma atrás dos barcos em movimento
    if ((espumaT -= dt) <= 0) { espumaT = .06; for (const j of estado.jogadores) { const s = suaves.get(j.id); if (Math.abs(j.v) > 40 && !j.af) add({ k: 'espuma', x: s.x - Math.cos(s.ang) * 22 * tam(j.n), y: s.y - Math.sin(s.ang) * 22 * tam(j.n), r: 5 * tam(j.n), em: agora, dura: 700 }); } }
    const lista = estado.jogadores.slice().sort((a, b) => (a.id === eu) - (b.id === eu));
    for (const j of lista) { const s = suaves.get(j.id); barco(j, s.x, s.y, s.ang, j.id === eu ? ang : s.tor, t, j.id === eu, j.id === estado.lider); }
    desenharEfeitos(agora, dt);
    for (const [x, y, a, n] of estado.balas) { // balas de canhão: crescem com o nível de quem atirou
      const rb = 6 + n * 1.6;
      ctx.strokeStyle = '#ffffff88'; ctx.lineWidth = 3 + n; ctx.beginPath(); ctx.moveTo(x - Math.cos(a) * (22 + n * 3), y - Math.sin(a) * (22 + n * 3)); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = n >= 5 ? '#3a2412' : '#1c1f26'; ctx.beginPath(); ctx.arc(x, y, rb, 0, 7); ctx.fill(); ctx.fillStyle = '#ffffff66'; ctx.beginPath(); ctx.arc(x - rb * .3, y - rb * .3, rb * .35, 0, 7); ctx.fill();
      if (n >= 3) { ctx.strokeStyle = '#ff9a2e'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, rb + 2, 0, 7); ctx.stroke(); }
    }
    for (const [x, y, a] of estado.misseis) { // mísseis teleguiados, com chama atrás
      if ((espumaT < .03) && Math.random() < .7) add({ k: 'fumaca', x: x - Math.cos(a) * 14, y: y - Math.sin(a) * 14, vx: 0, vy: 0, r: 5, em: agora, dura: 450 });
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.fillStyle = '#ff9a2e'; ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-22 - Math.random() * 8, -4); ctx.lineTo(-22 - Math.random() * 8, 4); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8ecf4'; ctx.beginPath(); ctx.roundRect(-10, -4.5, 22, 9, 4); ctx.fill();
      ctx.fillStyle = '#ff4fa3'; ctx.beginPath(); ctx.moveTo(12, -4.5); ctx.lineTo(19, 0); ctx.lineTo(12, 4.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ff4fa3'; ctx.fillRect(-10, -8, 6, 16);
      ctx.restore();
    }
    tempestade(estado.raio, t);
    for (const j of lista) { if (j.af) continue; const s = suaves.get(j.id); nomeEBarra(j, s.x, s.y); }
    ctx.restore();
    interface_(W, H, j0, s0);
  }

  function interface_(W, H, j0, s0) {
    // tempo
    const m = Math.floor(estado.tempo / 60), s = Math.floor(estado.tempo % 60), urgente = estado.tempo < 15;
    ctx.fillStyle = '#000a'; ctx.beginPath(); ctx.roundRect(W / 2 - 75, 6, 150, 52, 16); ctx.fill();
    escrever(`${m}:${String(s).padStart(2, '0')}`, W / 2, 44, 38 * (urgente ? 1 + Math.sin(performance.now() / 120) * .08 : 1), urgente ? '#ff6b5f' : '#fff');
    // placar
    const ordem = estado.jogadores.slice().sort((a, c) => c.pontos - a.pontos), lh = 24;
    ctx.fillStyle = '#0008'; ctx.beginPath(); ctx.roundRect(W - 218, 8, 210, 12 + lh * Math.min(8, ordem.length), 12); ctx.fill();
    ordem.slice(0, 8).forEach((o, i) => {
      const y = 32 + i * lh;
      ctx.fillStyle = o.cor; ctx.beginPath(); ctx.arc(W - 204, y - 5, 5, 0, 7); ctx.fill();
      ctx.textAlign = 'left'; ctx.fillStyle = o.id === eu ? '#ffe14d' : '#fff'; ctx.font = '700 14px system-ui';
      ctx.fillText(`${i === 0 && o.pontos > 0 ? '👑 ' : ''}${o.nome}`, W - 194, y, 120);
      ctx.textAlign = 'right'; ctx.fillText(String(o.pontos), W - 12, y);
    });
    if (j0) { // meu tamanho: barra que enche a cada barco afundado
      const bx = 14, by = H - BARRA - 46;
      ctx.fillStyle = '#000a'; ctx.beginPath(); ctx.roundRect(bx, by, 190, 38, 12); ctx.fill();
      for (let i = 0; i < NIVEL_MAX; i++) { ctx.fillStyle = i < j0.n ? '#ffd23f' : '#ffffff30'; ctx.fillRect(bx + 12 + i * 28, by + 24, 24, 7); }
      ctx.textAlign = 'left'; ctx.font = '700 13px system-ui'; ctx.fillStyle = '#fff'; ctx.fillText(`${NOMES[j0.n]}${j0.es ? '  🛡️' : ''}${j0.ra ? '  ⚡' : ''}${j0.mi ? '  🚀×' + j0.mi : ''}`, bx + 12, by + 18);
      if (s0 && Math.hypot(s0.x - CX, s0.y - CY) > estado.raio && !j0.af) escrever('⚠ Fora da área! Volte para o centro', W / 2, 100, 24, '#ff6bff', W - 40);
      if (!j0.af && s0 && estado.misseis.some(([x, y, , dono]) => dono !== eu && Math.hypot(x - s0.x, y - s0.y) < 520)) escrever('🚀 MÍSSIL! Passe perto de outro barco ou de uma ilha', W / 2, 160, 22, '#ff6b9a', W - 30);
      if (j0.af) escrever('Você afundou! Voltando pequeno…', W / 2, H / 2 - 40, 34, '#ff5a4f', W - 30);
    }
    // avisos
    const agora = performance.now(); avisos = avisos.filter(a => a.ate > agora);
    avisos.slice(-3).forEach((a, i) => escrever(a.texto, W / 2, 130 + i * 24, 16, '#ffe14d', W - 40));
    if (estado.fase === 'espera') {
      const largo = Math.min(W - 20, 600);
      ctx.fillStyle = '#000b'; ctx.beginPath(); ctx.roundRect(W / 2 - largo / 2, H / 2 - 140, largo, 310, 20); ctx.fill();
      escrever(Math.ceil(estado.espera), W / 2, H / 2 - 74, 60, '#ffe14d');
      [toque || celular ? 'Esquerdo navega: para cima acelera, para os lados vira. Direito mira e atira.' : 'W acelera · S ré · A/D viram. Mire com o mouse e clique para atirar.',
        'Cada barco afundado EVOLUI o seu: de barquinho a galeão pirata, com velas e tudo!',
        'Mais casco, mais velocidade, vira melhor, bombas maiores. Navio grande é alvo fácil, mas afundá-lo vale mais pontos.',
        'Barris: 🔧 conserta · 🛡️ escudo · ⚡ tiros rápidos · 🚀 2 mísseis que perseguem o barco mais perto.',
        'Ilhas barram tiros. Contra míssil: arraste-o para outro barco ou para uma ilha!',
        'Se você afundar, volta pequeno em 3 s. No fim, a tempestade ☠ fecha o mar.'].forEach((l, i) => escrever(l, W / 2, H / 2 - 14 + i * 28, Math.min(16, W / 38), '#fff', largo - 24));
    }
  }

  function parar() {
    ativo = false;
    for (const l in analogicos) delete analogicos[l];
    Object.keys(teclas).forEach(k => teclas[k] = false);
    clearInterval(timer);
    tela.style.display = 'none';
    $('mudo').hidden = true;
  }

  jogos.barco = {
    iniciar() {
      if (ativo) return;
      ativo = true; estado = null; suaves = new Map(); efeitos = []; avisos = []; cam = { x: CX, y: CY };
      tela.style.display = 'block';
      $('mudo').hidden = false;
      antes = performance.now();
      timer = setInterval(() => enviar({ t: 'input', ...teclas, ang }), 1000 / 30);
      requestAnimationFrame(desenhar);
    },
    receber(m) {
      const agora = performance.now();
      if (m.t === 'estado') {
        estado = m;
        for (const ev of m.ev) {
          const [tipo, x, y] = ev;
          if (tipo === 'tiro') {
            S.sopro?.(.5); add({ k: 'fumaca', x: x + Math.cos(ev[3]) * 40, y: y + Math.sin(ev[3]) * 40, vx: Math.cos(ev[3]) * 30, vy: Math.sin(ev[3]) * 30 - 10, r: 8 + ev[5] * 2, em: agora, dura: 500 });
          } else if (tipo === 'agua') agua(x, y, agora);
          else if (tipo === 'terra') add({ k: 'onda', x, y, em: agora, dura: 300, r: 20, cor: '#e6d6a2' });
          else if (tipo === 'acerto') {
            const dn = m.jogadores.find(j => j.id === ev[5])?.n || 0; boom(x, y, agora, dn >= 3);
            if (ev[4]) add({ k: 'texto', x, y: y - 20, texto: `-${ev[4]}`, cor: ev[3] === eu ? '#ff6b5f' : '#ffe14d', tam: ev[5] === eu || ev[3] === eu ? 26 : 18, em: agora, dura: 800 });
            else add({ k: 'texto', x, y: y - 20, texto: 'BLOQUEOU', cor: '#6ee3ff', tam: 18, em: agora, dura: 800 });
          } else if (tipo === 'afundou') {
            const v = m.jogadores.find(j => j.id === ev[3]), a = m.jogadores.find(j => j.id === ev[4]);
            S.queda?.(); boom(x, y, agora, true);
            avisos.push({ texto: a ? `${a.nome} afundou ${v?.nome}` : `${v?.nome} afundou na tempestade`, ate: agora + 4500 });
            add({ k: 'texto', x, y: y - 30, texto: ev[3] === eu ? 'VOCÊ AFUNDOU!' : ev[4] === eu ? `+${1 + ev[5]} AFUNDADO!` : 'GLUB!', cor: ev[3] === eu ? '#ff5a4f' : '#ffe14d', tam: ev[3] === eu || ev[4] === eu ? 34 : 22, em: agora, dura: 1200 });
          } else if (tipo === 'cresceu') add({ k: 'texto', x, y: y - 50, texto: ev[3] === eu ? `EVOLUIU: ${NOMES[ev[4]]}!` : '⬆', cor: '#7dff7a', tam: ev[3] === eu ? 30 : 20, em: agora, dura: 1300 });
          else if (tipo === 'missil') { S.sopro?.(.9); add({ k: 'fumaca', x: x + Math.cos(ev[3]) * 40, y: y + Math.sin(ev[3]) * 40, vx: Math.cos(ev[3]) * 30, vy: Math.sin(ev[3]) * 30, r: 12, em: agora, dura: 600 }); }
          else if (tipo === 'barril') add({ k: 'texto', x, y: y - 20, texto: PODER[ev[3]][0], cor: '#fff', tam: 30, em: agora, dura: 900 });
        }
      } else if (m.t === 'fim') {
        parar();
        $('resTitulo').textContent = 'Fim da Batalha Naval';
        $('resLista').replaceChildren();
        m.jogadores.sort((a, b) => b.pontos - a.pontos).forEach((j, i) => item($('resLista'), `${['🥇', '🥈', '🥉'][i] || `${i + 1}º`} ${j.nome}: ${j.pontos} pts · ${j.kos} afundado(s) · afundou ${j.afundou}x`, j.cor));
        $('oficina').hidden = true;
        $('voltar').hidden = false;
        mostrar('resultado');
        S.campeao?.();
      }
    },
  };

  // capa do jogo no menu
  const c = $('arteBarco').getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, 240); g.addColorStop(0, '#2a8fd6'); g.addColorStop(1, '#0b3f78');
  c.fillStyle = g; c.fillRect(0, 0, 480, 240);
  c.strokeStyle = '#ffffff30'; c.lineWidth = 2; for (let y = 20; y < 240; y += 34) for (let x = (y / 34 % 2) * 40; x < 480; x += 80) { c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 10, y - 6, x + 20, y); c.quadraticCurveTo(x + 30, y + 6, x + 40, y); c.stroke(); }
  c.fillStyle = '#7fe6e0'; c.globalAlpha = .4; c.beginPath(); c.arc(240, 130, 58, 0, 7); c.fill(); c.globalAlpha = 1;
  c.fillStyle = '#e6d6a2'; c.beginPath(); c.arc(240, 130, 42, 0, 7); c.fill(); c.fillStyle = '#4fa84a'; c.beginPath(); c.arc(240, 130, 28, 0, 7); c.fill();
  c.font = '30px system-ui'; c.textAlign = 'center'; c.fillText('🌴', 240, 140);
  const peq = (x, y, a, cor, e, n) => { c.save(); c.translate(x, y); c.rotate(a); c.scale(e, e); navio(c, n, cor, 0); c.restore(); };
  peq(110, 165, -.15, '#4cc9f0', 1.9, 6); peq(375, 90, Math.PI + .2, '#ff5a5f', 1.1, 2); peq(395, 190, Math.PI - .3, '#7dff7a', .8, 0);
  c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(190, 138, 14, 0, 7); c.fill(); c.fillStyle = '#ff7a2e'; c.beginPath(); c.arc(190, 138, 8, 0, 7); c.fill();
  c.fillStyle = '#1c1f26'; c.beginPath(); c.arc(300, 121, 6, 0, 7); c.fill();
})();
