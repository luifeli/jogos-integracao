// Cliente da Caça ao Pernilongo: WASD anda, Shift corre, Espaço age, clique num pernilongo para bater e numa pessoa (perto) para prender.
(() => {
  const W = 900, H = 600, BARRA = 62, TOPO = 64, ARR = 56, ALC = 80;
  const teclas = { w: false, a: false, s: false, d: false, pega: false, tiro: false };
  let info = null, estado = null, resumo = null, ativo = false, timer = null, toque = false, suaves = new Map(), mosq = [], efeitos = [], avisos = [], antes = 0, mouse = null, marcas = new Set(), fundo = null;
  const stick = { id: null, ox: 0, oy: 0, mx: 0, my: 0 }, botoes = {};

  const MAPA = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd', ShiftLeft: 'pega', ShiftRight: 'pega', Space: 'tiro', KeyE: 'tiro' };
  const tecla = v => e => { if (ativo && MAPA[e.code]) { teclas[MAPA[e.code]] = v; e.preventDefault(); } };
  addEventListener('keydown', tecla(true));
  addEventListener('keyup', tecla(false));
  addEventListener('blur', () => Object.keys(teclas).forEach(k => teclas[k] = false));
  const sou = papel => info && info.papel === papel;

  // ---------- tela e entrada (3D: todo clique é em pixels da tela; o mundo vem da câmera) ----------
  const posBotoes = () => { const w = tela.width, h = tela.height - BARRA; return { tiro: { x: w - 70, y: h - 80, r: 44, em: '✋' }, pega: { x: w - 170, y: h - 50, r: 34, em: '🏃' } }; };
  const aviso = texto => avisos.push({ texto, ate: performance.now() + 1600 });
  const ponto = e => { const r = tela.getBoundingClientRect(), k = tela.width / r.width; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; };
  const raioPick = () => Math.max(28, tela.height * .05);
  const proj = (x, h, z) => { // ponto do mundo (x, altura, y) -> pixel da tela
    return R && R.cam ? M3.proj(R, x, h, z) : [1e9, 1e9, 0];
  };
  const chao = (px, py) => { // ponto do chão (x,y do jogo) sob o pixel
    return R ? M3.chao(R, px, py) : null;
  };

  function pessoaPerto(px, py, raio) { // pessoa mais perto do pixel (centro do corpo ~24 acima dos pés)
    let melhor = -1, md = raio;
    if (!estado) return -1;
    estado.g.forEach(([i, gx, gy, f]) => { if (i === info.eu || f & 8) return; const s = suaves.get(i) || { x: gx, y: gy }, p = proj(s.x, 24, s.y), d = Math.hypot(p[0] - px, p[1] - py); if (d < md) { md = d; melhor = i; } });
    return melhor;
  }
  function mosquitoPerto(px, py, raio) { let m = null, md = raio; for (const q of mosq) { const p = proj(q.x, 34, q.y), d = Math.hypot(p[0] - px, p[1] - py); if (d < md) { md = d; m = q; } } return m; }
  function clicar(px, py) {
    if (!estado || estado.fase !== 'jogo' || !info || info.papel === 'obs') return;
    const eu0 = suaves.get(info.eu); if (!eu0) return;
    if (sou('heroi') && !mosquitoPerto(px, py, raioPick())) { // clicar numa pessoa (sem pernilongo no clique) é prender
      const i = pessoaPerto(px, py, raioPick());
      if (i >= 0) { const s = suaves.get(i); if (Math.hypot(s.x - eu0.x, s.y - eu0.y) > ARR + 4) return aviso('Chegue mais perto para prender'); return enviar({ t: 'prender', id: i }); }
    }
    enviar({ t: 'tapa', auto: 1 }); // qualquer outro clique: o boneco vira e acerta o pernilongo mais perto ao alcance (igual ao Espaço)
  }
  tela.addEventListener('pointermove', e => {
    if (!ativo) return;
    if (e.pointerType === 'mouse') mouse = ponto(e);
    else if (stick.id === e.pointerId) { const dx = e.clientX - stick.ox, dy = e.clientY - stick.oy, k = Math.min(1, 55 / (Math.hypot(dx, dy) || 1)); stick.mx = dx * k / 55; stick.my = dy * k / 55; }
  });
  tela.addEventListener('pointerdown', e => {
    if (!ativo) return;
    const [px, py] = ponto(e);
    if (e.pointerType === 'mouse') {
      if (e.button === 0) clicar(px, py);
      else if (e.button === 2 && estado) { const i = pessoaPerto(px, py, raioPick()); if (i >= 0) marcas.has(i) ? marcas.delete(i) : marcas.add(i); } // bandeirinha: sua suspeita (só você vê)
      return;
    }
    toque = true;
    const b = Object.entries(posBotoes()).find(([, c]) => Math.hypot(px - c.x, py - c.y) < c.r + 10);
    if (b) { botoes[e.pointerId] = b[0]; teclas[b[0]] = true; tela.setPointerCapture(e.pointerId); return; }
    if (px < tela.width * .45 && stick.id === null) { stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; tela.setPointerCapture(e.pointerId); return; }
    clicar(px, py);
  });
  const soltar = e => {
    if (botoes[e.pointerId]) { teclas[botoes[e.pointerId]] = false; delete botoes[e.pointerId]; }
    if (stick.id === e.pointerId) { stick.id = null; stick.mx = stick.my = 0; }
  };
  tela.addEventListener('pointerup', soltar);
  tela.addEventListener('pointercancel', soltar);
  tela.addEventListener('contextmenu', e => { if (ativo) e.preventDefault(); });


  // ---------- desenho ----------
  const PELE = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'], CABELO = ['#2b1b0e', '#6b4423', '#d9a441', '#151515', '#b5651d', '#cfcfcf'];
  const CAMISA = ['#e5484d', '#f5a524', '#30a46c', '#7c8cf8', '#ab4aba', '#12a594', '#ef5da8', '#a1887f', '#f2d22e'];
  const escrever = (g, texto, x, y, t, cor = '#fff', max) => {
    g.font = `900 ${t}px system-ui`; g.textAlign = 'center'; g.lineWidth = Math.max(3, t / 6); g.strokeStyle = '#0d2412'; g.lineJoin = 'round';
    g.strokeText(texto, x, y, max); g.fillStyle = cor; g.fillText(texto, x, y, max);
  };
  // ---------- visual em 2,5D: luz vem de cima à esquerda; tudo tem topo, frente e sombra ----------
  const esc = (c, f) => { // clareia (f>0) ou escurece (f<0) uma cor #rrggbb
    const n = parseInt(c.slice(1), 16), r = n >> 16, gg = n >> 8 & 255, b = n & 255, m = f > 0 ? 255 : 0, k = Math.abs(f);
    return `rgb(${Math.round(r + (m - r) * k)},${Math.round(gg + (m - gg) * k)},${Math.round(b + (m - b) * k)})`;
  };
  const CALCA = ['#34405c', '#4b3b32', '#2f3b3a', '#40374f'];
  // o: { ph, dir, fx, fy, mov, bate, eu, amigo, marca, t }. Vira de frente, de costas ou de lado conforme anda.
  function pessoa(g, x, y, look, o) {
    const [ci, ha, pe, ac] = look, bal = o.mov ? Math.sin(o.ph) : 0, bob = o.mov ? Math.abs(Math.sin(o.ph)) * 1.8 : 0;
    const pele = PELE[pe], cam = CAMISA[ci], cab = CABELO[ha], calca = CALCA[(ci + ha) % 4], S = 1.35;
    const vista = !o.mov ? 'f' : (Math.abs(o.fy || 0) > Math.abs(o.fx || 0) * 1.15 ? ((o.fy || 0) < 0 ? 'b' : 'f') : 's');
    const lado = (x0, x1, c) => { const gr = g.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, esc(c, .28)); gr.addColorStop(.55, c); gr.addColorStop(1, esc(c, -.3)); return gr; };
    const bola = (cx, cy, r, c) => { const gr = g.createRadialGradient(cx - r * .35, cy - r * .4, r * .1, cx, cy, r * 1.05); gr.addColorStop(0, esc(c, .35)); gr.addColorStop(.6, c); gr.addColorStop(1, esc(c, -.3)); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); };
    const sh = g.createRadialGradient(x, y + 2, 1, x, y + 2, 17 * S); sh.addColorStop(0, 'rgba(0,0,0,.38)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = sh; g.save(); g.translate(x, y + 2); g.scale(1, .38); g.beginPath(); g.arc(0, 0, 17 * S, 0, 7); g.fill(); g.restore();
    g.save(); g.translate(x, y); g.scale(S * (vista === 's' ? (o.dir || 1) : 1), S);
    g.lineJoin = 'round'; g.strokeStyle = '#0000003a'; g.lineWidth = .8;
    const cabeloLongo = ha % 3 === 1, hy = -31 - bob;
    if (vista === 's') {
      if (cabeloLongo) { g.fillStyle = lado(-8, 0, cab); g.beginPath(); g.roundRect(-8.4, hy - 6, 8, 16, 3); g.fill(); }
      g.fillStyle = lado(-4, 4, calca); g.beginPath(); g.roundRect(-2.2 - bal * 3.2, -10 - bob / 2, 4.6, 10 + Math.abs(bal) * -1, 2); g.roundRect(-2.2 + bal * 3.2, -10 - bob / 2, 4.6, 10 - Math.abs(bal), 2); g.fill();
      g.fillStyle = '#1e1e26'; g.beginPath(); g.ellipse(.6 - bal * 3.2, -.6, 3.6, 1.9, 0, 0, 7); g.ellipse(.6 + bal * 3.2, -.6, 3.6, 1.9, 0, 0, 7); g.fill();
      g.fillStyle = lado(-5.5, 5.5, cam); g.beginPath(); g.roundRect(-5.2, -23 - bob, 10.4, 15, 4); g.fill(); g.stroke();
      g.fillStyle = esc(cam, -.18); g.beginPath(); g.roundRect(-1.6 + bal * 3.4, -22 - bob, 3.8, 8, 2); g.fill(); bola(.3 + bal * 3.4, -13 - bob, 2.1, pele);
      g.fillStyle = pele; g.fillRect(-1.6, -25 - bob, 3.4, 3);
      bola(0, hy, 7, pele); bola(-1.4, hy + .3, 1.5, esc(pele, -.12));
      g.fillStyle = lado(-8, 8, cab); g.beginPath(); g.arc(-.8, hy - .8, 7.4, Math.PI * .85, Math.PI * 2.05); g.quadraticCurveTo(5.4, hy - 3.5, 1, hy - 4.2); g.quadraticCurveTo(-3, hy - 3, -6.4, hy + 3); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(3.1, hy - .4, 1.5, 2, 0, 0, 7); g.fill(); g.fillStyle = '#1b1b1b'; g.beginPath(); g.arc(3.6, hy - .2, 1, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(3.6, hy - .9, .5, .5);
      g.fillStyle = esc(pele, -.12); g.beginPath(); g.ellipse(7, hy + 1.2, 1.2, 1, 0, 0, 7); g.fill(); // nariz
      g.strokeStyle = '#a3453b'; g.lineWidth = .8; g.beginPath(); g.arc(3.8, hy + 3, 1.6, .2, 1.9); g.stroke();
    } else {
      const costas = vista === 'b';
      if (cabeloLongo) { g.fillStyle = lado(-8, 8, cab); g.beginPath(); g.roundRect(-7.8, hy - 5, 15.6, costas ? 18 : 14, 4); g.fill(); }
      g.fillStyle = lado(-5, 5, calca); g.beginPath(); g.roundRect(-5.2, -10 - bob / 2, 4.5, 10 + bal * 2.2, 2); g.roundRect(.7, -10 - bob / 2, 4.5, 10 - bal * 2.2, 2); g.fill();
      g.fillStyle = '#1e1e26'; g.beginPath(); g.ellipse(-2.9, -.4 + bal * 2.2 - bob / 2, 3.2, 1.9, 0, 0, 7); g.ellipse(2.9, -.4 - bal * 2.2 - bob / 2, 3.2, 1.9, 0, 0, 7); g.fill();
      g.fillStyle = esc(cam, -.18); g.beginPath(); g.roundRect(-10.6, -22 - bob + bal * 1.2, 3.8, 9, 2); g.roundRect(6.8, -22 - bob - bal * 1.2, 3.8, 9, 2); g.fill();
      bola(-8.7, -12 - bob + bal * 1.6, 2.1, pele); bola(8.7, -12 - bob - bal * 1.6, 2.1, pele);
      g.fillStyle = lado(-7.5, 7.5, cam); g.beginPath(); g.roundRect(-7.4, -23 - bob, 14.8, 15, 4.5); g.fill(); g.stroke();
      g.fillStyle = esc(cam, -.25); g.fillRect(-7.2, -10 - bob, 14.4, 1.6);
      if (!costas) { g.fillStyle = esc(cam, .4); g.beginPath(); g.moveTo(-3, -23 - bob); g.lineTo(0, -19.5 - bob); g.lineTo(3, -23 - bob); g.fill(); }
      g.fillStyle = pele; g.fillRect(-2, -25.5 - bob, 4, 3.5);
      if (!costas) { bola(-7.2, hy + 1, 1.6, esc(pele, -.05)); bola(7.2, hy + 1, 1.6, esc(pele, -.05)); }
      bola(0, hy, 7.3, costas ? cab : pele);
      if (costas) { g.fillStyle = lado(-7, 7, cab); g.beginPath(); g.arc(0, hy, 7.3, 0, 7); g.fill(); }
      else {
        g.fillStyle = lado(-8, 8, cab); g.beginPath(); g.arc(0, hy - .8, 7.7, Math.PI * 1.02, Math.PI * 1.98); g.quadraticCurveTo(4.2, hy - 4.2, 0, hy - 2.8); g.quadraticCurveTo(-4.2, hy - 4.2, -7.6, hy - .8); g.fill();
        [-2.8, 2.8].forEach(ex => { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(ex, hy + .6, 1.7, 2.2, 0, 0, 7); g.fill(); g.fillStyle = '#1b1b1b'; g.beginPath(); g.arc(ex + .2, hy + .9, 1.1, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(ex + .2, hy + .1, .6, .6); g.fillStyle = '#ff7a7a44'; g.beginPath(); g.arc(ex * 1.55, hy + 3.4, 1.5, 0, 7); g.fill(); });
        g.fillStyle = esc(pele, -.1); g.beginPath(); g.ellipse(0, hy + 2.4, 1, .8, 0, 0, 7); g.fill();
        g.strokeStyle = '#a3453b'; g.lineWidth = .9; g.beginPath(); g.arc(0, hy + 3.3, 2, .25, Math.PI - .25); g.stroke();
      }
    }
    if (ac === 1 && vista !== 'b') { g.strokeStyle = '#111'; g.lineWidth = .8; g.beginPath(); if (vista === 's') g.arc(3.3, hy - .2, 2.3, 0, 7); else { g.arc(-2.8, hy + .5, 2.4, 0, 7); g.moveTo(.4, hy + .5); g.arc(2.8, hy + .5, 2.4, Math.PI, Math.PI * 3); } g.stroke(); }
    if (ac === 2) { const hc = ['#b23a48', '#2a9d8f', '#e9c46a'][ci % 3]; g.fillStyle = esc(hc, -.2); g.beginPath(); g.ellipse(0, hy - 5.4, 10.2, 3, 0, 0, 7); g.fill(); g.fillStyle = lado(-6, 6, hc); g.beginPath(); g.roundRect(-5.8, hy - 11.6, 11.6, 7, 3); g.fill(); g.fillStyle = esc(hc, -.35); g.fillRect(-5.8, hy - 6.4, 11.6, 1.4); }
    if (ac === 3) { g.fillStyle = lado(0, 6, '#8a5a30'); g.beginPath(); g.roundRect(vista === 's' ? -2.6 : 5.4, -17 - bob, 6.2, 8, 1.8); g.fill(); g.stroke(); g.strokeStyle = '#6b4423'; g.lineWidth = 1; g.beginPath(); g.moveTo(vista === 's' ? 1 : -5, -23 - bob); g.lineTo(vista === 's' ? 0 : 8, -16 - bob); g.stroke(); }
    if (o.bate) { g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(8, -26 - bob); g.lineTo(11.5, -33 - bob); g.stroke(); bola(11.8, -34 - bob, 2.3, pele); [[-.5, 5], [.15, 6.5], [.8, 5]].forEach(([a, r]) => { g.beginPath(); g.moveTo(11.8 + Math.cos(a - 1.5) * 4, -34 - bob + Math.sin(a - 1.5) * 4); g.lineTo(11.8 + Math.cos(a - 1.5) * (4 + r), -34 - bob + Math.sin(a - 1.5) * (4 + r)); g.stroke(); }); } // o mesmo balanço de braço para bater e para soltar
    g.restore();
    if (o.eu) { g.strokeStyle = '#ffe14d'; g.lineWidth = 2.5; g.setLineDash([5, 4]); g.beginPath(); g.ellipse(x, y + 2, 20, 8, 0, 0, 7); g.stroke(); g.setLineDash([]); escrever(g, '▼', x, y - 66 + Math.sin(o.t * 6) * 2, 14, '#ffe14d'); }
    if (o.amigo) escrever(g, '◆', x, y - 60, 14, '#ff8a8a');
    if (o.marca) escrever(g, '🚩', x, y - 74, 16);
  }
  function pernilongo(g, x, y, t, k = 1) {
    const b = Math.sin(t * 70 + x) > 0 ? 1 : .35;
    g.save(); g.translate(x, y); g.scale(k, k);
    g.fillStyle = '#00000038'; g.beginPath(); g.ellipse(2, 11, 4.6, 1.8, 0, 0, 7); g.fill(); // sombra no chão: mostra a altura
    g.fillStyle = '#ffffffcc'; g.strokeStyle = '#9aa'; g.lineWidth = .6; g.beginPath(); g.ellipse(-2, -3, 1.8, 4.6 * b, -.5, 0, 7); g.ellipse(2.4, -3, 1.8, 4.6 * b, .5, 0, 7); g.fill(); g.stroke();
    g.strokeStyle = '#111'; g.lineWidth = .8; g.beginPath(); g.moveTo(-2, 1); g.lineTo(-4.5, 4.5); g.moveTo(0, 1.5); g.lineTo(0, 5.5); g.moveTo(2, 1); g.lineTo(4.5, 4.5); g.moveTo(4.2, -.5); g.lineTo(8, -1.6); g.stroke();
    const gr = g.createRadialGradient(-1, -1, .3, 0, 0, 4.6); gr.addColorStop(0, '#6a6a6a'); gr.addColorStop(1, '#141414'); g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0, 4.4, 2.3, 0, 0, 7); g.fill(); g.fillStyle = '#d33'; g.beginPath(); g.arc(2.4, -.2, .8, 0, 7); g.fill();
    g.restore();
  }

  // ---------- mundo em 3D (base em m3d.js): x do jogo = X, y do jogo = Z, altura = Y ----------
  const SALAS = ['Sala', 'Cozinha', 'Quarto', 'Jardim', 'Banheiro', 'Escritório'], PISO = ['#c9a06b', '#dfe5e8', '#cf9fb8', '#7fc482', '#a9d6e5', '#d8c9a2'], HP = 56;
  let R = null; // criado no primeiro quadro, depois que three.min.js carregou
  const { mat, basico, G: G3 } = M3;

  function pisoTextura(G) { // o chão da casa inteira numa imagem só (2 px por unidade)
    const cv = document.createElement('canvas'); cv.width = W * 2; cv.height = H * 2;
    const g = cv.getContext('2d'), { LW, TOPO, RH } = G, Y = TOPO + RH;
    g.scale(2, 2); g.fillStyle = '#2a1d14'; g.fillRect(0, 0, W, H);
    let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
    for (let q = 0; q < 6; q++) {
      const x0 = (q % 3) * LW, y0 = q < 3 ? TOPO : Y, cx = x0 + LW / 2, cy = y0 + RH / 2;
      g.fillStyle = PISO[q]; g.fillRect(x0, y0, LW, RH); g.strokeStyle = '#0000001f'; g.lineWidth = 1;
      if (q === 0 || q === 5) for (let y = y0 + 8, i = 0; y < y0 + RH; y += 14, i++) { g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + LW, y); g.stroke(); for (let x = x0 + (i % 2) * 40 + 30; x < x0 + LW; x += 90) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 14); g.stroke(); } }
      if (q === 1 || q === 4) { for (let x = x0; x < x0 + LW; x += 30) { g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y0 + RH); g.stroke(); } for (let y = y0; y < y0 + RH; y += 30) { g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + LW, y); g.stroke(); } g.fillStyle = '#ffffff18'; for (let x = x0; x < x0 + LW; x += 60) for (let y = y0; y < y0 + RH; y += 60) g.fillRect(x + 1, y + 1, 29, 29); }
      if (q === 2) { g.fillStyle = '#ffffff12'; for (let i = 0; i < 260; i++) g.fillRect(x0 + rnd() * LW, y0 + rnd() * RH, 2, 1); }
      if (q === 3) { for (let i = 0; i < 300; i++) { const x = x0 + rnd() * LW, y = y0 + rnd() * RH; g.strokeStyle = rnd() < .5 ? '#4f9a58' : '#a3ee9f'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 2, y - 6); g.stroke(); } for (let i = 0; i < 16; i++) { g.fillStyle = ['#ff7aa8', '#ffd23f', '#fff', '#b78cff'][i % 4]; g.beginPath(); g.arc(x0 + 20 + rnd() * (LW - 40), y0 + 20 + rnd() * (RH - 40), 2.6, 0, 7); g.fill(); } }
      const tapete = (rx, ry, c, dy = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(cx, cy + dy, rx, ry, 0, 0, 7); g.fill(); g.strokeStyle = '#ffffff66'; g.lineWidth = 2; g.beginPath(); g.ellipse(cx, cy + dy, rx - 10, ry - 7, 0, 0, 7); g.stroke(); };
      if (q === 0) tapete(100, 58, '#a8445a', 14);
      if (q === 1) tapete(110, 50, '#6f9ea0', 20);
      if (q === 2) tapete(86, 44, '#b86a8a', 52);
      if (q === 5) tapete(90, 44, '#5a6fa0', 40);
      if (q === 4) { g.fillStyle = '#fff'; g.beginPath(); g.ellipse(cx + 20, cy + 52, 56, 28, 0, 0, 7); g.fill(); g.fillStyle = '#7fc4e0'; g.beginPath(); g.ellipse(cx + 20, cy + 52, 50, 22, 0, 0, 7); g.fill(); }
      g.save(); g.globalAlpha = .45; g.font = '900 13px system-ui'; g.textAlign = 'left'; g.fillStyle = '#2b1d17'; g.fillText(SALAS[q].toUpperCase(), x0 + 12, y0 + RH - 8); g.restore();
    }
    const c = info.cadeia; g.fillStyle = '#4a4a58'; g.fillRect(c.x, c.y, c.w, c.h); g.strokeStyle = '#2f2f3a'; g.lineWidth = 1; for (let x = c.x; x < c.x + c.w; x += 16) { g.beginPath(); g.moveTo(x, c.y); g.lineTo(x, c.y + c.h); g.stroke(); }
    const t = new THREE.CanvasTexture(cv); t.anisotropy = 4; return t;
  }

  function montar3d() { // a casa: chão, paredes com altura, janelas, móveis, árvores, fonte e cela. Tudo que é caixa vira UM objeto só.
    const G = info.geo, { LW, TOPO, RH, DW, PV, PH } = G, Y = TOPO + RH, cena = R.cena, caixas = [];
    const piso = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshLambertMaterial({ map: pisoTextura(G) }));
    piso.rotation.x = -Math.PI / 2; piso.position.set(W / 2, 0, H / 2); piso.receiveShadow = true; cena.add(piso);
    const K = (x, y, w, d, alt, c, el = 0, topo) => caixas.push({ x: x + w / 2, y: el + alt / 2, z: y + d / 2, w, h: alt, d, cor: c, topo });
    const cil = (x, y, rt, rb, alt, c, el = 0, seg = 16) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, alt, seg), mat(c)); m.position.set(x, el + alt / 2, y); m.castShadow = m.receiveShadow = true; cena.add(m); return m; };
    const parede = (xa, ya, xb, yb, alt = HP) => { // reta vertical (xa = xb) ou horizontal (ya = yb), com 10 de espessura
      if (xa === xb ? yb <= ya : xb <= xa) return;
      xa === xb ? K(xa - 5, ya, 10, yb - ya, alt, '#efe3cf', 0, '#fff7e6') : K(xa, ya - 5, xb - xa, 10, alt, '#efe3cf', 0, '#fff7e6');
    };
    for (const X of [300, 600]) { parede(X, TOPO, X, PV[X][0] - DW); parede(X, PV[X][0] + DW, X, Y); parede(X, Y, X, PV[X][1] - DW); parede(X, PV[X][1] + DW, X, H); }
    let ult = 0; PH.forEach(px => { parede(ult, Y, px - DW, Y); ult = px + DW; }); parede(ult, Y, W, Y);
    parede(0, TOPO, W, TOPO); parede(0, TOPO, 0, H); parede(W, TOPO, W, H); parede(0, H, W, H, 18);
    for (const X of [300, 600]) PV[X].forEach(py => [-DW - 3, DW + 3].forEach(d => K(X - 6, py + d - 3, 12, 6, HP + 3, '#e0b46a')));
    PH.forEach(px => [-DW - 3, DW + 3].forEach(d => K(px + d - 3, Y - 6, 6, 12, HP + 3, '#e0b46a')));
    // janela e quadro na parede do fundo de cada sala (voltados para o sul, onde a câmera olha): caixas bem finas
    const quadros = [['#ff7b54', '#ffd6a5'], ['#457b9d', '#a8dadc'], ['#e07a5f', '#fbc4ab'], ['#5fa86a', '#cdeac0'], ['#7b2cbf', '#e0aaff'], ['#e09f3e', '#fff3b0']];
    for (let q = 0; q < 6; q++) {
      const x0 = (q % 3) * LW, z = (q < 3 ? TOPO : Y) + 5;
      const pl = (x, yy, w, h, c, dz = 0) => K(x - w / 2, z + dz, w, .4, h, c, yy - h / 2);
      pl(x0 + 65, 34, 58, 34, '#5b3f2a'); pl(x0 + 65, 34, 50, 26, '#9fd8ff', .4); pl(x0 + 65, 34, 2, 26, '#5b3f2a', .8); pl(x0 + 65, 34, 50, 2, '#5b3f2a', .8);
      pl(x0 + LW - 67, 34, 30, 22, '#d9a441'); pl(x0 + LW - 67, 34, 24, 16, quadros[q][1], .4); pl(x0 + LW - 70, 32, 10, 8, quadros[q][0], .8);
    }
    // móveis: mesmas posições de antes, agora em blocos de verdade
    for (let q = 0; q < 6; q++) {
      const x0 = (q % 3) * LW, y0 = q < 3 ? TOPO : Y, cx = x0 + LW / 2, cy = y0 + RH / 2;
      if (q === 0) { K(cx - 66, y0 + 36, 132, 26, 20, '#5b6bb0'); K(cx - 66, y0 + 22, 132, 12, 42, '#4a5a9e'); [-44, 0, 44].forEach(dx => K(cx + dx - 18, y0 + 38, 36, 20, 7, '#7b8bd0', 20)); K(cx - 34, cy + 6, 68, 30, 12, '#7a5a3a'); K(x0 + 22, y0 + RH - 66, 30, 30, 28, '#4f9a5f'); K(x0 + LW - 70, y0 + RH - 70, 44, 34, 26, '#8a5a30'); }
      if (q === 1) { K(x0 + 14, y0 + 20, LW - 28, 24, 24, '#9aa5ad'); [0, 1, 2, 3].forEach(i => { const bx = x0 + 52 + i * 52; cil(bx, y0 + 32, 10, 10, .8, '#2a2a2a', 24); cil(bx, y0 + 32, 5, 5, .9, '#ff6a3a', 24); }); K(cx - 56, cy - 2, 112, 54, 24, '#a8743a'); [[-36, 62], [36, 62], [0, -24]].forEach(([dx, dy]) => K(cx + dx - 10, cy + dy - 4, 20, 14, 14, '#7a4b2a')); }
      if (q === 2) { K(x0 + 22, y0 + 30, 126, 100, 18, '#e8e0f0'); K(x0 + 22, y0 + 20, 126, 14, 46, '#8a6fb0'); K(x0 + 32, y0 + 38, 40, 22, 7, '#ffffff', 18); K(x0 + 82, y0 + 38, 40, 22, 7, '#ffffff', 18); K(x0 + 22, y0 + 76, 126, 54, 3, '#8a6fb0', 18); K(x0 + LW - 76, y0 + 30, 50, 34, 50, '#7a4b2a'); K(x0 + LW - 66, y0 + RH - 66, 36, 36, 18, '#c97a4a'); }
      if (q === 3) {
        cil(cx, cy + 6, 78, 80, 10, '#c9c9d4', 0, 40); cil(cx, cy + 6, 68, 68, .6, '#3aa9d8', 10, 40); cil(cx, cy + 6, 8, 8, 34, '#c9c9d4'); cil(cx, cy + 6, 18, 14, 6, '#c9c9d4', 34);
        [[x0 + 44, y0 + 70], [x0 + LW - 46, y0 + 78], [x0 + 58, y0 + RH - 30], [x0 + LW - 52, y0 + RH - 26]].forEach(([x, y]) => { cil(x, y, 4, 5, 22, '#6b4423'); [[0, 40, 15], [-9, 32, 11], [9, 33, 11]].forEach(([dx, h, rr]) => { const s = new THREE.Mesh(G3('copa' + rr, () => new THREE.SphereGeometry(rr, 12, 8)), mat('#2f9a49')); s.position.set(x + dx, h, y); s.castShadow = true; cena.add(s); }); });
      }
      if (q === 4) { K(x0 + 18, y0 + 34, 126, 56, 22, '#ffffff'); K(x0 + 28, y0 + 42, 106, 36, 2, '#9fd6f0', 22); K(x0 + LW - 74, y0 + 30, 54, 36, 34, '#f4f4f4'); K(x0 + LW - 64, y0 + RH - 68, 32, 34, 24, '#f4f4f4'); }
      if (q === 5) { K(cx - 74, y0 + 40, 148, 54, 24, '#7a4b2a'); K(cx - 28, y0 + 104, 56, 28, 22, '#3d3d4a'); [0, 1, 2].forEach(i => { const bx = x0 + 16 + i * 38; K(bx, y0 + RH - 92, 32, 22, 54, '#5a3a1b'); [0, 1, 2].forEach(j => K(bx + 4, y0 + RH - 70, 24, .4, 11, ['#c0392b', '#2980b9', '#f1c40f', '#27ae60'][(i + j) % 4], 6 + j * 16)); }); K(x0 + LW - 70, y0 + RH - 64, 36, 36, 28, '#4f9a5f'); }
    }
    // cela: grades em volta (você vê através); o piso escuro já está na textura
    const c = info.cadeia;
    const grade = (xa, ya, xb, yb) => { const n = Math.max(1, Math.round(Math.hypot(xb - xa, yb - ya) / 14)); for (let i = 0; i <= n; i++) K(xa + (xb - xa) * i / n - 1.4, ya + (yb - ya) * i / n - 1.4, 2.8, 2.8, 44, '#c9cde0'); K(Math.min(xa, xb) - 1.5, Math.min(ya, yb) - 1.5, Math.abs(xb - xa) + 3, Math.abs(yb - ya) + 3, 3, '#6a6f80', 44); };
    grade(c.x, c.y, c.x + c.w, c.y); grade(c.x, c.y + c.h, c.x + c.w, c.y + c.h); grade(c.x, c.y, c.x, c.y + c.h); grade(c.x + c.w, c.y, c.x + c.w, c.y + c.h);
    M3.fundir(cena, caixas);
    // fumaça: as salas onde você não está ficam escuras (você não vê quem está lá)
    R.fumaca = [];
    for (let q = 0; q < 6; q++) { const m = new THREE.Mesh(new THREE.BoxGeometry(LW, HP + 6, RH), basico('#080e0a', { transparent: true, opacity: .96, depthWrite: false })); m.position.set((q % 3) * LW + LW / 2, (HP + 6) / 2, (q < 3 ? TOPO : Y) + RH / 2); m.renderOrder = 10; m.visible = false; cena.add(m); R.fumaca.push(m); }
  }

  // ---------- gente e pernilongos em 3D ----------
  function pessoa3d(look) {
    const [ci, ha, pe, ac] = look;
    const P = M3.boneco({ camisa: CAMISA[ci], calca: CALCA[(ci + ha) % 4], pele: PELE[pe], cabelo: CABELO[ha], longo: ha % 3 === 1, acess: ac, chapeu: ['#b23a48', '#2a9d8f', '#e9c46a'][ci % 3] });
    // raquete elétrica de matar mosquito: aparece na mão de quem está dando o tapa (o gesto é igual para todos)
    const raq = new THREE.Group(); raq.position.y = -12; raq.scale.setScalar(1.35); raq.visible = false; P.braD.add(raq); P.raq = raq;
    const add = (geom, m, y) => { const q = new THREE.Mesh(geom, m); q.position.y = y; raq.add(q); return q; };
    add(G3('rcabo', () => new THREE.CylinderGeometry(1.1, 1.3, 9, 8).translate(0, -4.5, 0)), mat('#222222'), 0);
    add(G3('raro', () => new THREE.TorusGeometry(6.2, 1, 6, 20)), mat('#e8c92b'), -20).scale.set(1, 1.45, 1);
    G3('rrede', () => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'); g.fillStyle = '#fff6a0'; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#ffb000'; g.lineWidth = 3; for (let i = 0; i <= 64; i += 10) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 64); g.moveTo(0, i); g.lineTo(64, i); g.stroke(); } return new THREE.CanvasTexture(cv); });
    add(G3('rredeG', () => new THREE.CircleGeometry(5.6, 18)), G3('rredeM', () => new THREE.MeshBasicMaterial({ map: G3('rrede'), transparent: true, opacity: .8, side: THREE.DoubleSide })), -20).scale.set(1, 1.45, 1);
    return P;
  }
  function mosquito3d() {
    const g = new THREE.Group(), corpo = new THREE.Mesh(G3('mcorpo', () => new THREE.SphereGeometry(1, 8, 6)), mat('#222222')); corpo.scale.set(3.6, 1.7, 1.7); corpo.castShadow = true; g.add(corpo);
    const asa = G3('masa', () => new THREE.PlaneGeometry(5, 2.4)), am = G3('masaM', () => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .75, side: THREE.DoubleSide }));
    const asas = [-1, 1].map(s => { const p = new THREE.Group(); p.position.set(0, 1.4, s * 1.2); const a = new THREE.Mesh(asa, am); a.position.z = s * 2.4; a.rotation.x = Math.PI / 2; p.add(a); g.add(p); return p; });
    const pat = G3('mpata', () => new THREE.CylinderGeometry(.18, .18, 4, 4));
    [-1, 0, 1].forEach(i => [-1, 1].forEach(s => { const p = new THREE.Mesh(pat, mat('#222222')); p.position.set(i * 1.8, -2, s); p.rotation.x = s * .5; g.add(p); }));
    const fer = new THREE.Mesh(G3('mferr', () => new THREE.ConeGeometry(.3, 4, 4)), mat('#222222')); fer.rotation.z = -Math.PI / 2; fer.position.set(5, -.4, 0); g.add(fer);
    const sombra = new THREE.Mesh(G3('msombra', () => new THREE.CircleGeometry(4, 12)), basico('#000000', { transparent: true, opacity: .28 })); sombra.rotation.x = -Math.PI / 2;
    g.scale.setScalar(2); return { g, asas, sombra, ang: 0 };
  }
  function iniciar3d() {
    R = M3.criar(tela, { cx: W / 2, cz: H / 2 });
    Object.assign(R, { gente: new Map(), mosqs: [], alvo: new THREE.Vector3(W / 2, 0, H / 2), fumaca: [] });
  }
  const anel = (g, x, z, r) => M3.anel(R, g, x, z, r);

  function atualizar3d(dt, t) {
    const { ren, cam } = R, cw = tela.width, ch = tela.height, eu0 = info.eu >= 0 && suaves.get(info.eu), G = info.geo;
    M3.quadro(R, dt);
    let tx = W / 2, tz = H / 2, f = .8;
    if (window.CAPA && eu0) { const q = (eu0.x / G.LW | 0) + (eu0.y < G.TOPO + G.RH ? 0 : 3); tx = (q % 3) * G.LW + G.LW / 2; tz = (q < 3 ? G.TOPO : G.TOPO + G.RH) + G.RH / 2 + (q < 3 ? 40 : -20); f = .78; }
    else if (eu0) { tx = Math.max(180, Math.min(W - 180, eu0.x)); tz = Math.max(110, Math.min(H - 110, eu0.y)); }
    else f = 1.9; // sem corpo (plateia): a casa inteira
    const asp = cw / ch; f *= asp < 1.4 ? Math.min(2.2, 1.4 / asp) : 1;
    const kc = window.CAPA ? 1 : 1 - Math.exp(-6 * dt); R.alvo.x += (tx - R.alvo.x) * kc; R.alvo.z += (tz - R.alvo.z) * kc;
    cam.position.set(R.alvo.x, 340 * f, R.alvo.z + 270 * f); cam.lookAt(R.alvo.x, 8, R.alvo.z); cam.updateMatrixWorld();
    const sala = estado.sala; R.fumaca.forEach((m, q) => m.visible = sala >= 0 && q !== sala && !window.CAPA);
    const vistos = new Set();
    estado.g.forEach(([i, , , fl, fa]) => {
      const s = suaves.get(i); if (!s) return; vistos.add(i);
      let p = R.gente.get(i); if (!p) { p = pessoa3d(info.looks[i]); R.gente.set(i, p); R.cena.add(p.raiz); }
      M3.andar(p, s.x, s.y, s, dt, t, i);
      const bate = fl & 4;
      if (bate) { if (fa !== undefined) p.ang = fa; p.raiz.rotation.y = p.ang; p.braD.rotation.x = -1.7 + Math.sin(t * 26) * .8; p.braD.rotation.z = -.25; } // virou para o alvo e bate
      p.raq.visible = !!bate;
    });
    for (const [i, p] of R.gente) if (!vistos.has(i)) { R.cena.remove(p.raiz); R.gente.delete(i); }
    while (R.mosqs.length < mosq.length) { const m = mosquito3d(); R.mosqs.push(m); R.cena.add(m.g, m.sombra); }
    R.mosqs.forEach((m, n) => {
      const q = mosq[n]; m.g.visible = m.sombra.visible = !!q; if (!q) return;
      const y = 34 + Math.sin(t * 6 + q.x) * 3; m.g.position.set(q.x + Math.sin(t * 9 + q.y) * 2, y, q.y + Math.cos(t * 11 + q.x) * 2);
      if (Math.hypot(q.vx, q.vy) > .3) m.ang = M3.virar(m.ang, Math.atan2(-q.vy, q.vx), dt * 10); m.g.rotation.y = m.ang;
      m.asas[0].rotation.x = Math.sin(t * 90 + n) * .9; m.asas[1].rotation.x = -Math.sin(t * 90 + n) * .9;
      m.sombra.position.set(q.x, .3, q.y); m.sombra.scale.setScalar(1.6);
    });
    ren.render(R.cena, cam);
  }

  // efeitos e marcas em 2D, por cima do 3D
  const add = e => efeitos.push(e);
  function desenharEfeitos(g, agora) {
    efeitos = efeitos.filter(e => agora - e.em < e.dura);
    for (const e of efeitos) {
      const t = (agora - e.em) / e.dura; g.globalAlpha = Math.max(0, 1 - t);
      if (e.k === 'onda') { g.strokeStyle = e.cor; g.lineWidth = 5 * (1 - t) + 1; anel(g, e.x, e.y, e.r * t + 4); g.stroke(); }
      else if (e.k === 'mancha') { g.fillStyle = '#3b2a1a'; anel(g, e.x, e.y, 6); g.fill(); }
      else if (e.k === 'texto') { const p = proj(e.x, 40, e.y); escrever(g, e.texto, p[0], p[1] - t * 40, e.tam, e.cor); }
    }
    g.globalAlpha = 1;
  }

  function desenhar(agora) {
    if (!ativo) return;
    requestAnimationFrame(desenhar);
    const dt = Math.min(.05, (agora - antes) / 1000 || 0); antes = agora;
    const cw = tela.width, ch = tela.height, t = agora / 1000;
    ctx.clearRect(0, 0, cw, ch);
    const fundoTxt = txt => { ctx.fillStyle = '#0f2415'; ctx.fillRect(0, 0, cw, ch); escrever(ctx, txt, cw / 2, ch / 2, 30); };
    if (!window.THREE) return fundoTxt('Carregando 3D…');
    if (!R) { try { iniciar3d(); } catch (err) { ativo = false; alert('Seu navegador não conseguiu ligar o 3D (WebGL).'); return; } }
    R.canvas.style.display = 'block';
    if (!estado || !info) return fundoTxt('Conectando…');
    if (!R.montado) { montar3d(); R.montado = true; }
    const k = 1 - Math.exp(-16 * dt);
    const vistos = new Set(estado.g.map(g => g[0]));
    for (const i of suaves.keys()) if (!vistos.has(i)) suaves.delete(i); // saiu da sala: some (e volta do ponto certo)
    estado.g.forEach(([i, x, y]) => {
      let s = suaves.get(i); if (!s) suaves.set(i, s = { x, y, ph: Math.random() * 6, mov: false, v: 0, fx: 0, fy: 1 });
      const ox = s.x, oy = s.y; s.x += (x - s.x) * k; s.y += (y - s.y) * k;
      const d = Math.hypot(s.x - ox, s.y - oy); s.v += (d / Math.max(dt, .001) - s.v) * Math.min(1, dt * 8);
      s.mov = s.v > 8; if (s.mov) s.ph += d * .33;
      s.fx = s.fx * .8 + (s.x - ox) * .2; s.fy = s.fy * .8 + (s.y - oy) * .2; // para onde está virado
    });
    mosq.forEach(q => { q.vx = q.tx - q.x; q.vy = q.ty - q.y; q.x += q.vx * k; q.y += q.vy * k; });
    atualizar3d(dt, t);
    const eu0 = info.eu >= 0 && suaves.get(info.eu);
    if (eu0 && !window.CAPA && info.papel !== 'obs' && estado.fase === 'jogo' && !(estado.meu && estado.meu.preso)) { // alcance do tapa (e da prisão, para heróis)
      ctx.strokeStyle = '#ffffff77'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]); anel(ctx, eu0.x, eu0.y, ALC); ctx.stroke(); ctx.setLineDash([]);
      if (sou('heroi')) { ctx.strokeStyle = '#7bd88faa'; anel(ctx, eu0.x, eu0.y, ARR); ctx.stroke(); }
    }
    let alvoP = -1, alvoM = null;
    if (mouse && eu0 && info.papel !== 'obs') { alvoM = mosquitoPerto(mouse[0], mouse[1], raioPick()); if (!alvoM && sou('heroi')) alvoP = pessoaPerto(mouse[0], mouse[1], raioPick()); }
    const a = proj(450, 0, 300), b = proj(460, 0, 300), pu = Math.max(.5, Math.abs(b[0] - a[0]) / 10) / 1.6; // tamanho das marcas acompanha o zoom da câmera
    for (const [i, s] of suaves) {
      const topo = proj(s.x, 58, s.y);
      if (i === info.eu) { ctx.strokeStyle = '#ffe14d'; ctx.lineWidth = 2.5; ctx.setLineDash([5, 4]); anel(ctx, s.x, s.y, 18); ctx.stroke(); ctx.setLineDash([]); escrever(ctx, '▼', topo[0], topo[1] - 6 + Math.sin(t * 6) * 2, Math.max(14, 20 * pu), '#ffe14d'); }
      if (info.amigos.includes(i)) escrever(ctx, '◆', topo[0], topo[1] - 4, Math.max(12, 14 * pu), '#ff8a8a');
      if (marcas.has(i)) escrever(ctx, '🚩', topo[0], topo[1] - 18, Math.max(14, 16 * pu));
      if (i === alvoP) { const p = proj(s.x, 24, s.y), perto = eu0 && Math.hypot(s.x - eu0.x, s.y - eu0.y) <= ARR + 4; ctx.strokeStyle = perto ? '#7dffb0' : '#ffffffaa'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(p[0], p[1], 27 * pu, 0, 7); ctx.stroke(); }
    }
    if (alvoM) { const p = proj(alvoM.x, 34, alvoM.y), perto = eu0 && Math.hypot(alvoM.x - eu0.x, alvoM.y - eu0.y) <= ALC; ctx.strokeStyle = perto ? '#ffe14d' : '#ffffff99'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(p[0], p[1], 16 * pu, 0, 7); ctx.stroke(); }
    const cd = info.cadeia, pc = proj(cd.x + cd.w / 2, 52, cd.y + cd.h / 2); if (estado.sala === 3 || estado.sala < 0) escrever(ctx, 'CADEIA', pc[0], pc[1], 13, '#ffb0b0');
    desenharEfeitos(ctx, agora);
    if (estado.panico > 0) { ctx.fillStyle = `rgba(255,40,40,${.12 + Math.sin(t * 10) * .05})`; ctx.fillRect(0, 0, cw, ch); }
    if (!window.CAPA) interface_(cw, ch, null, eu0);
  }


  function interface_(cw, ch, v, eu0) {
    const m = estado.meu, e = estado, vil = sou('vilao'), cor = vil ? '#ff8a8a' : '#7bd88f';
    const tx = cw < 600 ? cw - 96 : cw / 2;
    ctx.fillStyle = '#000b'; ctx.beginPath(); ctx.roundRect(tx - 90, 6, 180, 54, 16); ctx.fill();
    const min = Math.floor(e.tempo / 60), seg = Math.floor(e.tempo % 60);
    escrever(ctx, e.fase === 'jogo' || e.fase === 'resumo' ? `${min}:${String(seg).padStart(2, '0')}` : '▶', tx, 40, 34, e.tempo < 15 && e.fase === 'jogo' ? '#ff6b5f' : '#fff');
    escrever(ctx, `Rodada ${info.rodada}/${info.rodadas}`, tx, 18, 12, '#cfe8c8');
    if (cw >= 600) {
      const pl = e.placar.slice().sort((a, b) => b[2] - a[2]), lh = 22;
      ctx.fillStyle = '#0009'; ctx.beginPath(); ctx.roundRect(cw - 188, 8, 180, 14 + lh * Math.min(8, pl.length), 12); ctx.fill();
      pl.slice(0, 8).forEach(([nome, c, pts, id], i) => { const y = 32 + i * lh; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(cw - 174, y - 5, 5, 0, 7); ctx.fill(); ctx.textAlign = 'left'; ctx.fillStyle = id === eu ? '#ffe14d' : '#fff'; ctx.font = '700 13px system-ui'; ctx.fillText(`${i === 0 && pts > 0 ? '👑 ' : ''}${nome}`, cw - 164, y, 100); ctx.textAlign = 'right'; ctx.fillText(String(pts), cw - 16, y); });
    }
    // faixa de situação: doentes, pernilongos no ar e soltadores soltos
    const yb = ch - BARRA - 34, lb = Math.min(cw - 16, 440), xb = cw / 2 - lb / 2;
    ctx.fillStyle = '#000b'; ctx.beginPath(); ctx.roundRect(xb, yb, lb, 28, 10); ctx.fill();
    ctx.fillStyle = '#ffffff22'; ctx.fillRect(xb + 8, yb + 17, lb - 16, 6); ctx.fillStyle = e.doentes * 5 >= e.total * 2 ? '#ff6b5f' : '#7bd88f'; ctx.fillRect(xb + 8, yb + 17, (lb - 16) * Math.min(1, e.doentes / Math.max(1, e.total)), 6);
    ctx.fillStyle = '#ffffff99'; ctx.fillRect(xb + 8 + (lb - 16) * .4, yb + 15, 2, 10); // linha dos 40%
    ctx.textAlign = 'left'; ctx.font = '700 12px system-ui'; ctx.fillStyle = '#fff'; ctx.fillText(`🤢 ${e.doentes}/${e.total}   🦟 ${e.nm} voando   🕵️ ${e.soltos} solto${e.soltos === 1 ? '' : 's'}`, xb + 10, yb + 13);
    if (vil && m) { ctx.textAlign = 'right'; ctx.fillStyle = '#ffd36e'; ctx.fillText(`🫙 ${m.estoque}`, xb + lb - 10, yb + 13); }
    if (e.fase === 'jogo' && info.papel !== 'obs' && !(m && m.preso)) {
      const txt = 'Bata nos pernilongos 🦟 (clique ou Espaço) · prenda quem viu soltando (clique na pessoa perto)';
      escrever(ctx, txt, cw / 2, yb - 8, Math.min(15, cw / 40), '#fff', cw - 24);
    }
    const agora = performance.now(); avisos = avisos.filter(a => a.ate > agora);
    avisos.slice(-4).forEach((a, i) => escrever(ctx, a.texto, cw / 2, 96 + i * 24, Math.min(17, cw / 38), '#ffe14d', cw - 30));
    if (e.panico > 0) escrever(ctx, '😱 PÂNICO NO PARQUE!', cw / 2, 82, 22, '#ff8a8a');
    if (m && m.preso) { ctx.fillStyle = '#000c'; ctx.beginPath(); ctx.roundRect(cw / 2 - 210, ch / 2 - 60, 420, 110, 18); ctx.fill(); escrever(ctx, '🔒 VOCÊ FOI PRESO!', cw / 2, ch / 2 - 18, 28, '#ff8a8a'); escrever(ctx, 'Seus pernilongos continuam voando. Torça!', cw / 2, ch / 2 + 20, 16, '#fff', 400); }
    else if (m && m.cong > 0 && e.fase === 'jogo') escrever(ctx, `💫 Atordoado ${Math.ceil(m.cong)} s`, cw / 2, ch / 2 - 40, 26, '#ffd36e');
    if (e.fase === 'prep' && !vil) { // soltador não ganha cartaz: o texto grande entregaria o papel a quem olhar a tela
      const largo = Math.min(cw - 20, 640), alto = 250, x0 = cw / 2 - largo / 2, y0 = ch / 2 - alto / 2 - 20;
      ctx.fillStyle = '#000d'; ctx.beginPath(); ctx.roundRect(x0, y0, largo, alto, 22); ctx.fill(); ctx.strokeStyle = cor; ctx.lineWidth = 3; ctx.stroke();
      const linhas = info.papel === 'obs' ? ['Você assiste esta partida.'] : vil
        ? [`Você tem ${info.estoque} frascos de pernilongo. Pare num lugar sem testemunhas e SEGURE ✋ (Espaço) por 1 s para soltar um.`, 'Pernilongos picam só visitantes comuns (nunca você, nem os heróis). Todos doentes: vocês vencem.', 'Quem estiver olhando vê o pernilongo sair da sua mão. Finja que caça pernilongos.', `Seus parceiros têm um ◆ vermelho: ${info.amigos.length ? info.amigos.length + ' soltador(es)' : 'você age sozinho'}.`]
        : ['Pernilongos 🦟 estão sendo soltos em segredo. Bata neles: clique, ou Espaço no mais perto.', `Há ${info.viloes} soltador(es) disfarçado(s). Fique de olho em quem faz o gesto e de onde o pernilongo nasce: chegue perto e CLIQUE na pessoa para prender (+3).`, 'Soltador usa o MESMO gesto de bater: só quem olha de perto vê o pernilongo sair da mão dele. 🚩 (botão direito) marca suspeitos; só você vê.', 'Cada sala é separada: só vê quem está na sua. Preso inocente: −2 e pânico. Soltadores presos e pernilongos mortos: vocês vencem.'];
      escrever(ctx, vil ? '🦟 Você é SOLTADOR' : info.papel === 'obs' ? '👀 Plateia' : '🦸 Você é HERÓI', cw / 2, y0 + 44, 30, cor);
      linhas.forEach((l, i) => escrever(ctx, l, cw / 2, y0 + 82 + i * 30, Math.min(14.5, largo / 44), '#fff', largo - 36));
      escrever(ctx, `Começa em ${Math.ceil(e.prep)}…`, cw / 2, y0 + alto - 14, 15, '#ffe14d');
    }
    if (e.fase === 'resumo' && resumo) {
      const largo = Math.min(cw - 20, 560), alto = 150 + 26 * resumo.linhas.length, x0 = cw / 2 - largo / 2, y0 = Math.max(70, (ch - BARRA - alto) / 2);
      ctx.fillStyle = '#000e'; ctx.beginPath(); ctx.roundRect(x0, y0, largo, alto, 20); ctx.fill();
      escrever(ctx, resumo.venc === 'herois' ? '🦸 Heróis venceram a rodada!' : '🦟 O mal venceu a rodada!', cw / 2, y0 + 36, 24, resumo.venc === 'herois' ? '#7bd88f' : '#ff8a8a', largo - 20);
      escrever(ctx, resumo.motivo, cw / 2, y0 + 62, 16, '#fff', largo - 30);
      escrever(ctx, `Doentes: ${resumo.doentes}/${resumo.total}`, cw / 2, y0 + 84, 13, '#cfe8c8');
      resumo.linhas.forEach((l, i) => { const y = y0 + 116 + i * 26; ctx.textAlign = 'left'; ctx.font = '700 15px system-ui'; ctx.fillStyle = l.cor; ctx.beginPath(); ctx.arc(x0 + 26, y - 5, 6, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(`${l.papel === 'vilao' ? '🦟' : '🦸'} ${l.nome}`, x0 + 40, y, 250); ctx.textAlign = 'right'; ctx.fillStyle = l.delta > 0 ? '#7dffb0' : '#aaa'; ctx.fillText(`${l.delta > 0 ? '+' : ''}${l.delta}`, x0 + largo - 90, y); ctx.fillStyle = '#fff'; ctx.fillText(`${l.total} pts`, x0 + largo - 24, y); });
    }
    if (toque || celular) {
      if (stick.id !== null) { ctx.strokeStyle = '#ffffff55'; ctx.lineWidth = 3; const r = tela.getBoundingClientRect(), kk = tela.width / r.width, cx = (stick.ox - r.left) * kk, cy = (stick.oy - r.top) * kk; ctx.beginPath(); ctx.arc(cx, cy, 55, 0, 7); ctx.stroke(); ctx.fillStyle = '#ffffff55'; ctx.beginPath(); ctx.arc(cx + stick.mx * 55, cy + stick.my * 55, 24, 0, 7); ctx.fill(); }
      const p = posBotoes(); for (const n in p) { const b = p[n]; ctx.fillStyle = teclas[n] ? '#ffe14dcc' : '#00000088'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill(); ctx.stroke(); ctx.font = `${b.r * .9}px system-ui`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(b.em, b.x, b.y + b.r * .3); }
    }
  }

  function parar() {
    ativo = false; clearInterval(timer);
    Object.keys(teclas).forEach(k => teclas[k] = false);
    stick.id = null; stick.mx = stick.my = 0;
    tela.style.display = 'none'; if (R) R.canvas.style.display = 'none'; $('mudo').hidden = true;
  }

  function atualizarMosquitos(lista) { // casa cada posição recebida com o pernilongo mais perto já na tela
    const livres = mosq.slice(), novos = [];
    for (const [x, y] of lista) {
      let bi = -1, bd = 60; livres.forEach((q, i) => { const d = Math.hypot(q.x - x, q.y - y); if (d < bd) { bd = d; bi = i; } });
      if (bi >= 0) { const q = livres.splice(bi, 1)[0]; q.tx = x; q.ty = y; novos.push(q); } else novos.push({ x, y, tx: x, ty: y });
    }
    mosq = novos;
  }

  jogos.pernilongo = {
    iniciar() {
      if (ativo) return;
      ativo = true; info = null; estado = null; resumo = null; suaves = new Map(); mosq = []; efeitos = []; avisos = []; mouse = null; marcas = new Set(); fundo = null;
      tela.style.display = 'block'; $('mudo').hidden = false; antes = performance.now(); M3.carregar();
      timer = setInterval(() => {
        const mx = stick.id !== null ? stick.mx : (teclas.d ? 1 : 0) - (teclas.a ? 1 : 0), my = stick.id !== null ? stick.my : (teclas.s ? 1 : 0) - (teclas.w ? 1 : 0);
        enviar({ t: 'input', mx: +mx.toFixed(2), my: +my.toFixed(2), pega: teclas.pega, tiro: teclas.tiro });
      }, 1000 / 30);
      requestAnimationFrame(desenhar);
    },
    receber(m) {
      const agora = performance.now();
      if (m.t === 'rodada') { info = m; resumo = null; suaves = new Map(); mosq = []; marcas = new Set(); avisos = []; fundo = null; }
      else if (m.t === 'estado') {
        estado = m; atualizarMosquitos(m.m);
        for (const a of m.av) avisos.push({ texto: a, ate: agora + 5500 });
        for (const ev of m.ev) {
          const [tipo, x, y, n] = ev;
          if (tipo === 'prisao') { S.queda?.(); add({ k: 'onda', x, y, em: agora, dura: 500, r: 50, cor: '#ff6b6b' }); add({ k: 'texto', x, y: y - 36, texto: '🔒 PRESO!', cor: '#ff9d9d', tam: 22, em: agora, dura: 1100 }); }
          else if (tipo === 'tapa') { add({ k: 'onda', x, y: y - 8, em: agora, dura: 300, r: 26, cor: n ? '#ffe14d' : '#ffffff88' }); if (n) { add({ k: 'mancha', x, y, em: agora, dura: 2500 }); add({ k: 'texto', x, y: y - 20, texto: `+${n}`, cor: '#7dffb0', tam: 20, em: agora, dura: 900 }); } }
        }
      } else if (m.t === 'resumo') resumo = m;
      else if (m.t === 'fim') {
        parar();
        $('resTitulo').textContent = 'Fim da Caça ao Pernilongo';
        $('resLista').replaceChildren();
        m.jogadores.sort((a, b) => b.pontos - a.pontos).forEach((j, i) => item($('resLista'), `${['🥇', '🥈', '🥉'][i] || `${i + 1}º`} ${j.nome}: ${j.pontos} pts`, j.cor));
        $('oficina').hidden = true; $('voltar').hidden = false; mostrar('resultado'); S.campeao?.();
      }
    },
  };

  // capa do jogo no menu
  const c = $('artePernilongo').getContext('2d');
  const gr = c.createLinearGradient(0, 0, 0, 240); gr.addColorStop(0, '#8bd68b'); gr.addColorStop(1, '#5aa862'); c.fillStyle = gr; c.fillRect(0, 0, 480, 240);
  c.fillStyle = '#e8d9a8'; c.beginPath(); c.arc(240, 150, 62, 0, 7); c.fill(); c.fillStyle = '#b9b9c4'; c.beginPath(); c.arc(240, 150, 40, 0, 7); c.fill(); c.fillStyle = '#5ec4ee'; c.beginPath(); c.arc(240, 150, 33, 0, 7); c.fill();
  [[40, 30], [120, 24], [210, 28], [300, 22], [390, 30], [450, 24]].forEach(([x, y]) => { c.fillStyle = '#2f8f46'; c.beginPath(); c.arc(x, y, 26, 0, 7); c.fill(); c.fillStyle = '#3aa656'; c.beginPath(); c.arc(x - 8, y - 8, 15, 0, 7); c.fill(); });
  const P = (x, y, l, o = {}) => pessoa(c, x, y, l, { ph: 1, dir: 1, mov: false, t: 0, ...o });
  P(70, 190, [0, 1, 0, 2]); P(130, 215, [3, 0, 2, 1]); P(350, 200, [5, 2, 4, 0], { doente: true }); P(410, 220, [1, 4, 1, 3]); P(440, 175, [7, 5, 3, 2], { doente: true });
  P(180, 205, [4, 3, 1, 0], { bate: true }); P(300, 225, [6, 0, 2, 1], { dir: -1 });
  [[150, 150], [210, 110], [290, 120], [330, 170], [95, 150]].forEach(([x, y]) => pernilongo(c, x, y, 0, 2.4));
})();
