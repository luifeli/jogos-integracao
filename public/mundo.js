// Cliente da Volta ao Mundo (etapa 1): corrida em 3D a pé por países. A/D desviam, W ou Shift corre, Espaço pula, clique ou E dá soco.
// Mundo 3D: X = para o lado (t), Z = -quanto andou (s). A câmera vai atrás de você olhando para a frente.
(() => {
  const teclas = { a: false, d: false, pega: false, tiro: false, pulo: false, freio: false, voa: false };
  const stick = { id: null, ox: 0, mx: 0 }, botoes = {};
  let pegas = new Set(), ajuda = false, ultimosPts = 0, info = null, estado = null, ativo = false, timer = null, antes = 0, toque = false, R = null, P3 = new Map(), suaves = new Map(), efeitos = [], avisos = [], meuFim = null;
  const MAPA = { KeyA: 'a', ArrowLeft: 'a', KeyD: 'd', ArrowRight: 'd', KeyW: 'pega', ArrowUp: 'pega', ShiftLeft: 'pega', ShiftRight: 'pega', KeyS: 'freio', ArrowDown: 'freio', Space: 'pulo', KeyE: 'tiro', KeyF: 'tiro', KeyQ: 'voa' };
  const tecla = v => e => { if (ativo && MAPA[e.code]) { teclas[MAPA[e.code]] = v; e.preventDefault(); } };
  addEventListener('keydown', tecla(true)); addEventListener('keyup', tecla(false));
  addEventListener('keydown', e => { if (ativo && e.code === 'KeyH') ajuda = !ajuda; });
  addEventListener('blur', () => Object.keys(teclas).forEach(k => teclas[k] = false));
  addEventListener('mousedown', e => { if (ativo && !toque && e.target === tela) { if (e.button === 0) teclas.tiro = true; else if (e.button === 2) teclas.voa = true; } });
  addEventListener('mouseup', e => { if (e.button === 0) teclas.tiro = false; else if (e.button === 2) teclas.voa = false; });

  const BIOMAS = { floresta: { chao: '#4f9d4a', ceu: '#8fd3ff', trilha: '#d8c08c' }, pampa: { chao: '#b2bf5a', ceu: '#a9d8ff', trilha: '#d8c08c' }, montanha: { chao: '#8f949c', ceu: '#b9c9e8', trilha: '#b9bcc4' }, deserto: { chao: '#e3c27a', ceu: '#ffe2a8', trilha: '#c9a35d' }, neve: { chao: '#eef3f8', ceu: '#cfdcec', trilha: '#c5d3e2' }, savana: { chao: '#c9a84e', ceu: '#ffd9a0', trilha: '#b9955a' }, mar: { chao: '#2b8fd6', ceu: '#9fd8ff', trilha: '#5fb7ef' } };
  const PELE = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'], CABELO = ['#2b1b0e', '#6b4423', '#d9a441', '#151515', '#b5651d', '#cfcfcf'];
  const posBotoes = () => { const w = tela.width, h = tela.height - 62; return { tiro: { x: w - 70, y: h - 80, r: 44, em: '✋' }, pulo: { x: w - 70, y: h - 190, r: 40, em: '🦘' }, pega: { x: w - 180, y: h - 60, r: 46, em: '⏩' }, freio: { x: w - 300, y: h - 40, r: 34, em: '🛑' } }; };
  const px3 = (x, h, z) => R ? M3.proj(R, x, h, z) : [1e9, 1e9, 0];
  const escrever = (texto, x, y, t, cor = '#fff', max) => { ctx.font = `900 ${t}px system-ui`; ctx.textAlign = 'center'; ctx.lineWidth = Math.max(3, t / 6); ctx.strokeStyle = '#102030'; ctx.lineJoin = 'round'; ctx.strokeText(texto, x, y, max); ctx.fillStyle = cor; ctx.fillText(texto, x, y, max); };
  const pais = s => { let k = 0; while (k < info.paises.length - 1 && s >= info.paises[k + 1].ini) k++; return info.paises[k]; };
  const km = s => Math.round(info.paises.reduce((a, p) => a + p.km * Math.max(0, Math.min(1, (s - p.ini) / p.len)), 0));
  const KM_TOTAL = () => info.kmTotal;
  // curvas: a pista se desloca para o lado e volta (mesma conta do servidor). CX = deslocamento, CD = inclinação, CK = curvatura
  const CX = s => { let v = 0; for (const [s0, L, A] of info.curvas) if (s > s0 && s < s0 + L) v += A * (1 - Math.cos(2 * Math.PI * (s - s0) / L)) / 2; return v; };
  const CD = s => { let v = 0; for (const [s0, L, A] of info.curvas) if (s > s0 && s < s0 + L) v += A * Math.PI / L * Math.sin(2 * Math.PI * (s - s0) / L); return v; };
  const CK = s => { let v = 0; for (const [s0, L, A] of info.curvas) if (s > s0 && s < s0 + L) v += 2 * Math.PI ** 2 * A / (L * L) * Math.cos(2 * Math.PI * (s - s0) / L); return v; };
  const X = (s, t) => t + CX(s); // posição de lado no mundo de quem está em (s, t)

  // ---------- entrada ----------
  tela.addEventListener('pointerdown', e => {
    if (!ativo || e.pointerType === 'mouse') return;
    toque = true; const r = tela.getBoundingClientRect(), k = tela.width / r.width, px = (e.clientX - r.left) * k, py = (e.clientY - r.top) * k;
    const b = Object.entries(posBotoes()).find(([, c]) => Math.hypot(px - c.x, py - c.y) < c.r + 10);
    if (b) { botoes[e.pointerId] = b[0]; teclas[b[0]] = true; tela.setPointerCapture(e.pointerId); return; }
    if (stick.id === null) { stick.id = e.pointerId; stick.ox = e.clientX; stick.mx = 0; tela.setPointerCapture(e.pointerId); }
  });
  tela.addEventListener('pointermove', e => { if (stick.id === e.pointerId) stick.mx = Math.max(-1, Math.min(1, (e.clientX - stick.ox) / 55)); });
  const soltar = e => { if (botoes[e.pointerId]) { teclas[botoes[e.pointerId]] = false; delete botoes[e.pointerId]; } if (stick.id === e.pointerId) { stick.id = null; stick.mx = 0; } };
  tela.addEventListener('pointerup', soltar); tela.addEventListener('pointercancel', soltar);
  tela.addEventListener('contextmenu', e => { if (ativo) e.preventDefault(); });

  // ---------- mundo 3D ----------
  const cacheTex = {};
  const SEMEADOR = n => { let r = n; return () => (r = (r * 16807) % 2147483647) / 2147483647; };
  const dobra = (g, x, y, f) => { for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) if (x + dx > -40 && x + dx < 552 && y + dy > -40 && y + dy < 552) f(x + dx, y + dy); }; // desenha também do outro lado, para a textura emendar
  function texturaChao(bioma) {
    if (cacheTex[bioma]) { const t = cacheTex[bioma].clone(); t.needsUpdate = true; return t; }
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; const g = cv.getContext('2d'), c = BIOMAS[bioma], rnd = SEMEADOR(5 + bioma.length);
    g.fillStyle = c.chao; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 70; i++) { const x = rnd() * 512, y = rnd() * 512, r = 30 + rnd() * 70; g.fillStyle = rnd() < .5 ? '#ffffff12' : '#00000012'; dobra(g, x, y, (a, b) => { g.beginPath(); g.ellipse(a, b, r, r * .6, rnd() * 3, 0, 7); g.fill(); }); } // manchas grandes
    const veg = { floresta: ['#2f7d3c', '#69b858'], pampa: ['#8f9d3f', '#c9d46c'], savana: ['#a08a38', '#dcc46a'] }[bioma];
    if (veg) for (let i = 0; i < 1400; i++) { const x = rnd() * 512, y = rnd() * 512; g.strokeStyle = veg[i % 2]; g.lineWidth = 1.6; dobra(g, x, y, (a, b) => { g.beginPath(); g.moveTo(a, b); g.lineTo(a + (rnd() - .5) * 4, b - 4 - rnd() * 6); g.stroke(); }); } // capim
    else if (bioma === 'deserto') for (let i = 0; i < 26; i++) { const x = rnd() * 512, y = rnd() * 512, r = 20 + rnd() * 50; g.strokeStyle = '#b8914a55'; g.lineWidth = 2; dobra(g, x, y, (a, b) => { g.beginPath(); g.arc(a, b, r, 3.3, 5.9); g.stroke(); }); } // ondas de duna
    else if (bioma === 'neve') for (let i = 0; i < 260; i++) { const x = rnd() * 512, y = rnd() * 512; g.fillStyle = i % 3 ? '#ffffffcc' : '#b9cde0aa'; dobra(g, x, y, (a, b) => g.fillRect(a, b, 2 + rnd() * 3, 2)); } // brilhos e sombras na neve
    else if (bioma === 'montanha') for (let i = 0; i < 220; i++) { const x = rnd() * 512, y = rnd() * 512, r = 2 + rnd() * 5; g.fillStyle = i % 2 ? '#6d727b' : '#a7acb5'; dobra(g, x, y, (a, b) => { g.beginPath(); g.ellipse(a, b, r, r * .7, rnd() * 3, 0, 7); g.fill(); }); } // pedriscos
    else if (bioma === 'mar') for (let i = 0; i < 90; i++) { const x = rnd() * 512, y = rnd() * 512, r = 10 + rnd() * 26; g.strokeStyle = i % 3 ? '#ffffff55' : '#0a4a8a44'; g.lineWidth = 2.2; dobra(g, x, y, (a, b) => { g.beginPath(); g.arc(a, b, r, 3.5, 5.9); g.stroke(); }); } // ondinhas
    for (let i = 0; i < 500; i++) { g.fillStyle = rnd() < .5 ? '#ffffff10' : '#00000010'; g.fillRect(rnd() * 512, rnd() * 512, 2 + rnd() * 6, 2 + rnd() * 4); }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; cacheTex[bioma] = t; return texturaChao(bioma);
  }
  // pista: terra batida com zebra nas bordas e tracejado no meio (mar: espuma da esteira)
  function texturaPista(bioma) {
    if (cacheTex['p' + bioma]) return cacheTex['p' + bioma];
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d'), c = BIOMAS[bioma], rnd = SEMEADOR(9 + bioma.length), mar = bioma === 'mar';
    if (!mar) { g.fillStyle = c.trilha; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 900; i++) { g.fillStyle = rnd() < .5 ? '#ffffff16' : '#00000016'; g.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 4, 1 + rnd() * 3); } g.fillStyle = '#00000012'; g.fillRect(70, 0, 12, 256); g.fillRect(174, 0, 12, 256); } // trilhas de roda
    for (let y = 0; y < 256; y += 32) { g.fillStyle = mar ? '#ffffff88' : (y / 32) % 2 ? '#e8e8ee' : '#d23a3a'; g.fillRect(0, y, 7, 32); g.fillRect(249, y, 7, 32); } // zebra
    g.fillStyle = mar ? '#ffffffaa' : '#ffffffaa'; for (let y = 0; y < 256; y += 128) g.fillRect(126, y, 4, 64);
    g.fillStyle = '#ffffff55'; for (let y = 0; y < 256; y += 128) { g.fillRect(63, y + 32, 3, 40); g.fillRect(190, y + 32, 3, 40); }
    const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; cacheTex['p' + bioma] = t; return t;
  }
  // céu: cúpula com degradê (horizonte -> alto) e sol, sempre centrada na câmera
  function ceu() {
    const mat = new THREE.ShaderMaterial({ uniforms: { topo: { value: new THREE.Color('#3a86d8') }, base: { value: new THREE.Color('#8fd3ff') } }, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform vec3 topo; uniform vec3 base; varying float h; void main(){ gl_FragColor = vec4(mix(base, topo, pow(clamp(h, 0., 1.), .55)), 1.); }' });
    const m = new THREE.Mesh(new THREE.SphereGeometry(3400, 24, 12), mat); m.renderOrder = -2; m.frustumCulled = false;
    const sol = new THREE.Mesh(new THREE.SphereGeometry(150, 16, 10), new THREE.MeshBasicMaterial({ color: '#fff6c8', fog: false, depthWrite: false })); sol.position.set(-700, 800, -3200); sol.renderOrder = -1; m.add(sol);
    const halo = new THREE.Mesh(new THREE.SphereGeometry(300, 16, 10), new THREE.MeshBasicMaterial({ color: '#fff3b0', fog: false, depthWrite: false, transparent: true, opacity: .22 })); halo.position.copy(sol.position); halo.renderOrder = -1; m.add(halo);
    return m;
  }
  function placa(pais, km0) { // arco da fronteira com bandeira e nome
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const g = cv.getContext('2d');
    g.fillStyle = '#1b2a41'; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#ffd23f'; g.lineWidth = 8; g.strokeRect(4, 4, 504, 120);
    g.font = '64px system-ui'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(pais.bandeira, 22, 66);
    g.font = '900 44px system-ui'; g.fillStyle = '#fff'; g.fillText(pais.nome, 120, 52); g.font = '700 24px system-ui'; g.fillStyle = '#ffd23f'; g.fillText(`${km0} km`, 122, 96);
    return new THREE.CanvasTexture(cv);
  }
  // desenho de cada obstáculo. K(x, base y, z, largura, altura, profundidade, cor, corDoTopo)
  function desenharObstaculo(K, tipo, t, z, r) {
    const B = (dx, y, dz, w, h, d, c, topo) => K(t + dx, y, z + dz, w, h, d, c, topo);
    const perna = (dx, dz, h, c, w = 4) => B(dx, 0, dz, w, h, w, c);
    switch (tipo) {
      case 'arvore': B(0, 0, 0, 7, 30, 7, '#6b4423'); B(0, 26, 0, r * 2.1, r * 1.6, r * 2.1, '#2f8f3f', '#58c36a'); break;
      case 'tronco': B(0, 0, 0, r * 3, r * 1.1, r * 1.2, '#7a5230', '#6f9a3a'); B(r * 1.5, 0, 0, 2, r * 1.1, r * 1.1, '#e0b878'); break;
      case 'pedra': B(0, 0, 0, r * 2, r * 1.4, r * 1.7, '#8b8f98', '#b4b8c0'); B(r * .6, r * 1.4, 0, r * .8, r * .4, r * .7, '#9fa3ac'); break;
      case 'arbusto': B(0, 0, 0, r * 2, r * 1.2, r * 2, '#5f8a2e', '#7fb03e'); B(-r * .5, r * 1.2, 0, r, r * .5, r, '#6fa034'); B(r * .5, 2, r * .8, 4, 4, 4, '#d6335a'); break;
      case 'cerca': B(0, 0, 0, r * 2.6, 3, 2, '#9a7a4a'); B(0, 8, 0, r * 2.6, 3, 2, '#9a7a4a'); for (const x of [-1.1, 0, 1.1]) B(x * r, 0, 0, 3, 16, 3, '#6b4f2c'); break;
      case 'pinheiro': B(0, 0, 0, 5, 14, 5, '#5a3d22'); B(0, 12, 0, r * 2, 12, r * 2, '#1f5f3a'); B(0, 22, 0, r * 1.3, 12, r * 1.3, '#2b7a4a', '#f4f7ff'); B(0, 32, 0, r * .7, 10, r * .7, '#2f8a55', '#f4f7ff'); break;
      case 'cacto': B(0, 0, 0, 7, 28, 7, '#3f8f4a'); B(-8, 12, 0, 10, 4, 4, '#3f8f4a'); B(-11, 12, 0, 4, 12, 4, '#3f8f4a'); B(0, 28, 0, 3, 3, 3, '#ff6fa8'); break;
      case 'acacia': B(0, 0, 0, 6, 24, 6, '#6b4a2a'); B(0, 22, 0, r * 3.2, 5, r * 2.2, '#7da03a', '#97bf4a'); B(r, 26, 0, r * 1.4, 3, r, '#8ab33f'); break;
      case 'boia': B(0, 0, 0, r * 1.2, r * 1.6, r * 1.2, '#e8432e'); B(0, r * .6, 0, r * 1.3, 3, r * 1.3, '#fff'); B(0, r * 1.6, 0, r * .6, r * .8, r * .6, '#fff'); break;
      case 'rocha': B(0, 0, 0, r * 2, r * 1.2, r * 1.8, '#5d5a55', '#7d7a74'); break;
      case 'iceberg': case 'gelo': B(0, 0, 0, r * 2, r * 1.5, r * 2, '#a9d6f0', '#e8f6ff'); B(r * .3, r * 1.5, 0, r, r * .8, r, '#c9e6f8', '#ffffff'); break;
      case 'palmeira': B(0, 0, 0, 5, 36, 5, '#8a6035'); B(0, 14, 0, 6, 3, 6, '#6b4423'); B(0, 33, 0, 36, 3, 9, '#2f9a45'); B(0, 33, 0, 9, 3, 36, '#2f9a45'); B(0, 36, 0, 24, 3, 24, '#3fb35a'); B(3, 29, 3, 5, 5, 5, '#6b4423'); B(-3, 29, -2, 5, 5, 5, '#6b4423'); break;
      case 'bolafut': B(0, 0, 0, r * 1.9, r * 1.9, r * 1.9, '#f4f4f4'); B(0, r * 1.9, 0, r * .8, 1.5, r * .8, '#16161c'); B(0, r * .5, r * .96, r * .7, r * .7, 1.5, '#16161c'); B(r * .96, r * .6, 0, 1.5, r * .7, r * .7, '#16161c'); B(-r * .96, r * .5, r * .3, 1.5, r * .6, r * .6, '#16161c'); break;
      case 'feno': B(0, 0, 0, r * 2, r * 1.5, r * 1.6, '#d9b44a', '#e8c964'); B(0, r * .6, 0, r * 2.05, 2, r * 1.65, '#b8923a'); B(0, r * 1.1, 0, r * 2.05, 2, r * 1.65, '#b8923a'); break;
      case 'vaca': B(0, 9, 0, 13, 12, 22, '#f6f6f6'); B(-3, 14, -4, 6, 6, 6, '#1d1d22'); B(4, 12, 5, 6, 5, 6, '#1d1d22'); B(0, 12, 14, 9, 9, 8, '#f6f6f6'); B(0, 11, 18.5, 6, 4, 2, '#f2a6b0'); B(-4, 20, 14, 2, 4, 2, '#e8d9a0'); B(4, 20, 14, 2, 4, 2, '#e8d9a0'); for (const x of [-4, 4]) for (const zz of [-8, 8]) perna(x, zz, 9, '#e8e8e8'); B(0, 14, -12, 2, 8, 2, '#1d1d22'); break;
      case 'moai': B(0, 0, 0, r * 1.5, r * 3.4, r * 1.1, '#7d7a72', '#8d8a82'); B(0, r * 2.2, r * .6, r * 1.6, r * .5, r * .6, '#6b6860'); B(0, r * 1.5, r * .7, r * .5, r * 1.1, r * .5, '#716e66'); B(0, r * 3.4, 0, r * 1.7, 3, r * 1.2, '#a05a3a'); break;
      case 'ovelha': B(0, 7, 0, 15, 12, 18, '#f4f1e8', '#ffffff'); B(0, 9, 12, 8, 8, 8, '#2b2622'); B(-3, 14, 11, 3, 4, 3, '#2b2622'); B(3, 14, 11, 3, 4, 3, '#2b2622'); for (const x of [-4, 4]) for (const zz of [-6, 6]) perna(x, zz, 7, '#2b2622', 3); break;
      case 'uluru': B(0, 0, 0, r * 2.6, r * 1.2, r * 1.7, '#b5532a', '#c96a3a'); B(0, r * 1.2, 0, r * 2.1, r * .9, r * 1.4, '#a64a25', '#c96a3a'); B(-r * .2, r * 2.1, 0, r * 1.4, r * .6, r * 1.1, '#9a431f', '#b85d30'); break;
      case 'canguru': B(0, 8, 0, 9, 14, 11, '#c98a4b'); B(0, 18, 7, 7, 7, 8, '#c98a4b'); B(-2.5, 24, 6, 2, 5, 2, '#c98a4b'); B(2.5, 24, 6, 2, 5, 2, '#c98a4b'); B(0, 6, -11, 4, 4, 14, '#b57a3f'); B(0, 18, 4, 7, 5, 4, '#e8c9a0'); for (const x of [-4, 4]) { B(x, 0, 0, 3, 8, 10, '#b57a3f'); } break;
      case 'templo': B(0, 0, 0, r * 2.4, 6, r * 2.4, '#8a8478', '#a39c8e'); B(0, 6, 0, r * 1.8, 6, r * 1.8, '#928c80', '#aaa396'); B(0, 12, 0, r * 1.2, 6, r * 1.2, '#9a9488', '#b1aa9c'); B(0, 18, 0, r * .6, 9, r * .6, '#b9b2a2'); B(0, 27, 0, 3, 4, 3, '#d4b24a'); break;
      case 'torre': B(0, 0, 0, r * 1.8, 6, r * 1.8, '#6b5b4a'); B(0, 6, 0, r * 1.3, 16, r * 1.3, '#7a6a58'); B(0, 22, 0, r * .9, 12, r * .9, '#6b5b4a'); B(0, 34, 0, r * .5, 14, r * .5, '#7a6a58'); B(0, 48, 0, 2, 10, 2, '#9a8a78'); for (const x of [-1, 1]) B(x * r * .7, 0, 0, 3, 14, r * 1.8, '#4f4236'); break;
      case 'elefante': B(0, 10, 0, 18, 18, 26, '#8f949c'); B(0, 14, 17, 12, 12, 10, '#8f949c'); B(0, 6, 25, 4, 12, 4, '#868b93'); B(-10, 14, 14, 3, 13, 9, '#9a9fa8'); B(10, 14, 14, 3, 13, 9, '#9a9fa8'); B(-3.5, 10, 23, 2, 2, 8, '#f4ead0'); B(3.5, 10, 23, 2, 2, 8, '#f4ead0'); for (const x of [-6, 6]) for (const zz of [-8, 8]) perna(x, zz, 10, '#7f848c', 6); B(0, 14, -14, 2, 9, 2, '#7f848c'); break;
      case 'pagode': B(0, 0, 0, r * 1.5, 10, r * 1.5, '#c0392b'); B(0, 10, 0, r * 2.4, 2.5, r * 2.4, '#e0b43a'); B(0, 12.5, 0, r * 1.2, 9, r * 1.2, '#c0392b'); B(0, 21.5, 0, r * 2, 2.5, r * 2, '#e0b43a'); B(0, 24, 0, r * .9, 8, r * .9, '#c0392b'); B(0, 32, 0, r * 1.5, 2.5, r * 1.5, '#e0b43a'); B(0, 34.5, 0, 2, 7, 2, '#e0b43a'); break;
      case 'tuktuk': B(0, 5, 0, 14, 8, 22, '#2fae5a'); B(0, 13, -2, 13, 12, 14, '#ffd23f'); B(0, 25, -2, 15, 2, 17, '#1d1d22'); B(0, 6, 12, 8, 6, 4, '#2fae5a'); B(-7, 0, -6, 3, 6, 6, '#1d1d22'); B(7, 0, -6, 3, 6, 6, '#1d1d22'); B(0, 0, 11, 3, 5, 5, '#1d1d22'); break;
      case 'bandeirinha': B(-r, 0, 0, 2, 24, 2, '#6b4423'); B(r, 0, 0, 2, 24, 2, '#6b4423'); B(0, 21, 0, r * 2, 1, 1, '#e8e8e8'); ['#3a7bd5', '#f4f4f4', '#d33a3a', '#3fa54a', '#f2c230'].forEach((c, i) => B(-r + 4 + i * (r * 2 - 8) / 4, 14, 0, 4, 7, 1, c)); break;
      case 'panda': B(0, 8, 0, 16, 14, 18, '#f6f6f6'); B(0, 18, 11, 11, 10, 9, '#f6f6f6'); B(-5, 25, 10, 4, 4, 3, '#1d1d22'); B(5, 25, 10, 4, 4, 3, '#1d1d22'); B(-2.8, 20, 16, 3, 3, 1, '#1d1d22'); B(2.8, 20, 16, 3, 3, 1, '#1d1d22'); B(0, 18, 16, 3, 2, 1.5, '#1d1d22'); B(0, 10, 0, 17, 5, 10, '#1d1d22'); for (const x of [-5, 5]) for (const zz of [-6, 6]) perna(x, zz, 8, '#1d1d22', 5); break;
      case 'bambu': for (const [x, h, c] of [[-4, 40, '#6fb84a'], [1, 50, '#5aa63c'], [6, 34, '#7cc455']]) { B(x, 0, 0, 3.4, h, 3.4, c); for (let y = 8; y < h; y += 11) B(x, y, 0, 4.4, 1.6, 4.4, '#3f7a2a'); } B(0, 44, 0, 14, 3, 6, '#4f9f33'); break;
      case 'jurta': B(0, 0, 0, r * 2.3, 11, r * 2.3, '#f1ead8'); B(0, 11, 0, r * 2.5, 3, r * 2.5, '#c0392b'); B(0, 14, 0, r * 1.7, 6, r * 1.7, '#f1ead8'); B(0, 20, 0, r * 1.1, 6, r * 1.1, '#e8dfc6'); B(0, 26, 0, 3, 4, 3, '#c0392b'); B(0, 0, r * 1.16, 7, 9, 1, '#6b4423'); break;
      case 'cavalo': B(0, 12, 0, 11, 13, 26, '#8a5a30'); B(0, 18, 14, 7, 16, 7, '#8a5a30'); B(0, 29, 17, 8, 7, 14, '#8a5a30'); B(0, 33, 14, 3, 8, 12, '#2b1b0e'); B(0, 28, 24.5, 6, 4, 1.5, '#2b1b0e'); B(-3, 36, 16, 2, 4, 2, '#8a5a30'); B(3, 36, 16, 2, 4, 2, '#8a5a30'); for (const x of [-3.5, 3.5]) for (const zz of [-9, 9]) perna(x, zz, 12, '#7a4e28', 3.5); B(0, 14, -16, 3, 12, 3, '#2b1b0e'); break;
      case 'camelo': B(0, 14, 0, 11, 12, 28, '#c9a063'); B(0, 26, -5, 8, 8, 8, '#b98f55'); B(0, 26, 6, 8, 8, 8, '#b98f55'); B(0, 22, 17, 5, 17, 5, '#c9a063'); B(0, 38, 20, 7, 6, 11, '#c9a063'); B(0, 41, 26, 4, 3, 3, '#a8814a'); for (const x of [-4, 4]) for (const zz of [-10, 10]) perna(x, zz, 14, '#b98f55', 3.5); break;
      case 'matrioska': B(0, 0, 0, r * 1.7, r * 1.9, r * 1.4, '#d83a3a'); B(0, r * 1.9, 0, r * 1.4, r * .8, r * 1.2, '#d83a3a'); B(0, r * 2.7, 0, r * 1.1, r * 1, r * 1.1, '#f2c9a0'); B(0, r * 3.1, 0, r * 1.3, r * .7, r * 1.3, '#f2c230'); B(0, r * .7, r * .72, r * 1, r * .8, 1, '#f2c230'); B(0, r * 2.75, r * .56, 2, 2, 1, '#2b2622'); break;
      case 'urso': B(0, 9, 0, 20, 18, 26, '#5a3d22'); B(0, 16, 16, 13, 13, 11, '#5a3d22'); B(-5, 28, 15, 4, 4, 3, '#4a311a'); B(5, 28, 15, 4, 4, 3, '#4a311a'); B(0, 17, 22.5, 6, 5, 3, '#2b1b0e'); for (const x of [-7, 7]) for (const zz of [-9, 9]) perna(x, zz, 9, '#4a311a', 7); break;
      case 'girassol': B(0, 0, 0, 2.5, 30, 2.5, '#3f8f3a'); B(-4, 12, 0, 8, 2, 3, '#4fa043'); B(0, 28, 1, 13, 13, 2.5, '#f2c230'); B(0, 31, 2.5, 6, 6, 1.5, '#5a3d22'); B(0, 25, 1, 17, 3, 2, '#f2d340'); break;
      case 'barril': B(0, 0, 0, r * 1.8, r * 2.1, r * 1.8, '#9a6a3a', '#b98350'); B(0, r * .4, 0, r * 1.9, 2, r * 1.9, '#3a3a42'); B(0, r * 1.5, 0, r * 1.9, 2, r * 1.9, '#3a3a42'); break;
      case 'casa': B(0, 0, 0, r * 2.2, 18, r * 2, '#f1ead8'); for (const x of [-.9, 0, .9]) B(x * r, 0, r * 1.01, 2, 18, 1, '#6b4423'); B(0, 8, r * 1.01, r * 2.2, 2, 1, '#6b4423'); B(0, 18, 0, r * 2.5, 6, r * 2.3, '#b3412f'); B(0, 24, 0, r * 1.6, 5, r * 1.8, '#a03a29'); B(-r * .5, 3, r * 1.02, 6, 9, 1, '#6b4423'); B(r * .5, 9, r * 1.02, 6, 6, 1, '#a8dcff'); break;
      case 'moinho': B(0, 0, 0, r * 1.7, 12, r * 1.7, '#f4f1e8'); B(0, 12, 0, r * 1.3, 14, r * 1.3, '#f4f1e8'); B(0, 26, 0, r * 1.6, 5, r * 1.6, '#8a5a30'); B(0, 18, r * .9, r * .5, 3, 5, '#6b4423'); B(0, 22, r * 1.1, 3, 26, 1.5, '#d9c9a0'); B(0, 22, r * 1.1, 26, 3, 1.5, '#d9c9a0'); B(0, 8, r * .86, 6, 8, 1, '#6b4423'); break;
      case 'touro': B(0, 10, 0, 15, 15, 26, '#1f1b1a'); B(0, 14, 16, 11, 12, 9, '#2b2523'); B(-6, 24, 18, 6, 2, 2, '#f4ead0'); B(6, 24, 18, 6, 2, 2, '#f4ead0'); B(-9, 24, 18, 2, 4, 2, '#f4ead0'); B(9, 24, 18, 2, 4, 2, '#f4ead0'); B(0, 12, 21, 7, 3, 1.5, '#d9a9a0'); for (const x of [-5, 5]) for (const zz of [-9, 9]) perna(x, zz, 10, '#151211', 4); break;
      case 'baobab': B(0, 0, 0, r * 1.5, 30, r * 1.5, '#8a6a4a'); B(0, 14, 0, r * 1.9, 6, r * 1.9, '#7a5c3e'); B(0, 28, 0, r * 2.4, 6, r * 2.1, '#5f8a2e', '#7fb03e'); B(-r * .9, 30, 0, r, 3, 3, '#7a5c3e'); B(r * .9, 30, 0, r, 3, 3, '#7a5c3e'); break;
      case 'duna': B(0, 0, 0, r * 2.4, r * .7, r * 2, '#dcb872', '#ecd08e'); B(r * .2, r * .7, 0, r * 1.6, r * .6, r * 1.4, '#e3c283', '#f0d99c'); B(r * .4, r * 1.3, 0, r * .8, r * .4, r * .8, '#ecd08e'); break;
      default: B(0, 0, 0, r * 2, r * 1.5, r * 2, '#8b8f98', '#b4b8c0');
    }
    detalhes(B, tipo, r);
  }
  // acabamento de cada obstáculo: olhos e focinho nos bichos, frutas, musgo, pedrinhas, enfeites
  function detalhes(B, tipo, r) {
    const olhos = (y, z, sep = 3, w = 1.8) => { B(-sep, y, z, w, w, 1, '#111'); B(sep, y, z, w, w, 1, '#111'); };
    switch (tipo) {
      case 'arvore': B(0, 0, 0, 13, 3, 13, '#5c3a1e'); B(r * .9, 32, r * .5, r * 1.2, r, r * 1.2, '#3aa64b', '#6fd17a'); B(-r * .8, 29, -r * .4, r, r * .9, r, '#2a7f38', '#4fb85c'); B(5, 18, 0, 10, 2, 2, '#6b4423'); for (const [x, y, z] of [[.5, 28, 1.05], [-.4, 31, .9], [.1, 25, 1.1]]) B(x * r, y, z * r, 3, 3, 3, '#e03a3a'); break;
      case 'tronco': B(-r, r * 1.1, 0, 2, 3, 2, '#f4ead0'); B(-r, r * 1.1 + 3, 0, 5, 1.6, 5, '#d33a3a'); B(r * 1.5 + .6, r * .3, 0, 1, r * .6, r * .6, '#c99a5b'); B(0, r * 1.1, r * .4, r * 3, .8, 1, '#4e3520'); B(r * .4, r * 1.1, 0, r * 1.2, 1, r * 1.1, '#5f8a2e'); break;
      case 'pedra': B(-r * 1.2, 0, r * .4, r * .8, r * .7, r * .7, '#7d8189', '#a2a6ae'); B(r * 1.1, 0, -r * .5, r * .6, r * .5, r * .6, '#868a92', '#aaaeb6'); B(-r * .3, r * 1.4, r * .2, r * 1.1, 1.2, r * .9, '#5f8a2e'); break;
      case 'arbusto': for (const [x, z] of [[-.6, .9], [.8, .7], [0, -.9]]) B(x * r, 4, z * r, 3.5, 3.5, 3.5, '#d6335a'); B(r * .6, 1, -r * .4, r * .9, r * .7, r * .9, '#4f7a26', '#6fa034'); break;
      case 'cerca': for (const x of [-1.1, 0, 1.1]) B(x * r, 16, 0, 4.4, 1.5, 4.4, '#8a6a3a'); B(0, 14, 0, r * 2.6, 2, 1, '#8a6a3a'); for (const x of [-.7, .7]) B(x * r, 4, 1.2, 1.2, 1.2, .6, '#9aa3ad'); break;
      case 'pinheiro': B(0, 0, 0, 10, 2, 10, '#4a321c'); B(0, 41, 0, 3, 3, 3, '#ffd23f'); for (const [x, y, z, c] of [[.6, 18, .6, '#e03a3a'], [-.6, 26, .5, '#ffd23f'], [.3, 30, -.6, '#3d7bff'], [-.5, 16, -.6, '#ffffff']]) B(x * r, y, z * r, 2.6, 2.6, 2.6, c); break;
      case 'cacto': B(8, 8, 0, 8, 3, 3, '#3f8f4a'); B(11, 8, 0, 3, 10, 3, '#3f8f4a'); for (const [y, z] of [[6, 3.6], [14, 3.6], [20, -3.6]]) B(0, y, z, .8, .8, .8, '#f4ead0'); break;
      case 'palmeira': for (const [x, z, w, d] of [[18, 0, 12, 6], [-18, 0, 12, 6], [0, 18, 6, 12], [0, -18, 6, 12]]) B(x, 30, z, w, 2, d, '#2f9a45'); for (let y = 4; y < 33; y += 5) B(0, y, 0, 6.4, 1.2, 6.4, '#6b4423'); break;
      case 'feno': B(r * 1.1, 0, r * .9, 1.5, 22, 1.5, '#6b4423'); B(r * 1.1, 22, r * .9, 6, 1.5, 1.5, '#9aa3ad'); for (const x of [-2, 0, 2]) B(r * 1.1 + x, 23.5, r * .9, .8, 4, .8, '#9aa3ad'); break;
      case 'vaca': olhos(16, 18.1, 2.6); B(0, 14.5, 18.3, 5, 2, .6, '#f2a6b0'); B(0, 6, 6, 5, 4, 6, '#f2a6b0'); B(0, 10, 18, 3, 3, 2, '#ffd23f'); B(-5.5, 17, 14, 2, 3, 4, '#f6f6f6'); B(5.5, 17, 14, 2, 3, 4, '#f6f6f6'); break;
      case 'ovelha': olhos(12, 16.2, 2.5, 1.6); B(0, 16, 10, 7, 4, 6, '#ffffff'); B(0, 12, -10, 5, 5, 4, '#f4f1e8'); B(-5, 12, 12, 3, 2, 4, '#2b2622'); B(5, 12, 12, 3, 2, 4, '#2b2622'); break;
      case 'canguru': olhos(22, 11.1, 2.2, 1.4); B(0, 10, 5, 6, 6, 2, '#d9a46a'); B(0, 19, 11.2, 3, 2, 1, '#2b1b0e'); break;
      case 'elefante': olhos(19, 22.2, 4.2, 2); B(0, 7, 25, 5, 3, 5, '#7a7f87'); break;
      case 'urso': olhos(21, 22.2, 4, 2); B(0, 10, -13, 4, 4, 2, '#4a311a'); break;
      case 'touro': olhos(17, 20.6, 3.8, 2); B(0, 11, 21.6, 5, 1.2, 1, '#d4af37'); break;
      case 'cavalo': for (const x of [-4.1, 4.1]) B(x, 31, 21, 1, 1.8, 1.8, '#111'); B(0, 31.5, 12, 3, 8, 3, '#2b1b0e'); break;
      case 'camelo': for (const x of [-3.6, 3.6]) B(x, 40, 23, 1, 1.6, 1.6, '#111'); B(0, 22, 13, 7, 3, 3, '#a8814a'); break;
      case 'boia': B(0, r * 1.6 + .8, 0, 2, 5, 2, '#9aa3ad'); B(0, r * 1.6 + 5, 0, 3, 2, 3, '#ffd23f'); break;
      case 'iceberg': case 'gelo': B(-r * .8, r * 1.5, 0, r * .4, r * 1.2, r * .4, '#d8f0ff', '#ffffff'); B(r * .7, r * 1.5, r * .3, r * .3, r * .9, r * .3, '#cfe9fb', '#ffffff'); break;
      case 'bolafut': B(0, 0, 0, r * 2, 1, r * 2, '#4a8a3a'); break;
    }
  }
  // O mapa é carregado aos poucos: só os países perto do jogador existem na cena. Os que ficam para trás são descartados (memória da GPU liberada).
  const ALCANCE = 2600, ATRAS = 350, PECA = 3000; // quanto do mapa fica carregado à frente e atrás; tamanho de cada peça
  function mapa(tudo) {
    const alvos = new Set(); R.pecas.forEach((c, i) => { if (c.ini < R.cs + ALCANCE && c.ini + c.len > R.cs - ATRAS) alvos.add(i); });
    for (const [i, c] of R.pc) if (!alvos.has(i)) { R.cena.remove(c.gr); liberar(c.gr); R.pc.delete(i); }
    for (const i of alvos) if (!R.pc.has(i)) { construir(i); if (!tudo) break; } // uma peça por quadro, para não travar
  }
  function liberar(gr) { gr.traverse(o => { if (o.geometry) o.geometry.dispose(); for (const m of [].concat(o.material || [])) { if (m.map) m.map.dispose(); m.dispose(); } }); }
  function montar3d() {
    R.ceu = ceu(); R.cena.add(R.ceu); R.pc = new Map(); R.pecas = [];
    info.paises.forEach((p, k) => { for (let off = 0; off < p.len; off += PECA) R.pecas.push({ k, off, ini: p.ini + off, len: Math.min(PECA, p.len - off) }); });
    // caixas de poder: um cubo com "?" que gira
    R.itens = [];
    const cvq = document.createElement('canvas'); cvq.width = cvq.height = 64; const gq = cvq.getContext('2d'); gq.fillStyle = '#ffd23f'; gq.fillRect(0, 0, 64, 64); gq.strokeStyle = '#b8860b'; gq.lineWidth = 6; gq.strokeRect(3, 3, 58, 58); gq.fillStyle = '#7a1fa2'; gq.font = '900 46px system-ui'; gq.textAlign = 'center'; gq.textBaseline = 'middle'; gq.fillText('?', 32, 36);
    const matq = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cvq) }), geoq = new THREE.BoxGeometry(22, 22, 22);
    info.caixas.forEach(([cs, ct]) => { const m = new THREE.Mesh(geoq, matq); m.position.set(X(cs, ct), 20, -cs); m.visible = false; R.cena.add(m); R.itens.push(m); });
    R.montado = true; mapa(true);
  }
  function construir(idx) {
    const { comprimento, metade } = info, pc = R.pecas[idx], p = info.paises[pc.k], gr = new THREE.Group(), caixas = [], nuvens = [], c = { gr, mares: [] }, rnd = SEMEADOR(101 + idx * 7919);
    const K = (x, y, z, w, h, d, cor, topo) => caixas.push({ x, y: y + h / 2, z, w, h, d, cor, topo });
    const Kr = (x, y, z, ...a) => K(x + CX(-z), y, z, ...a); // acompanha a curva da pista
    const z0 = -pc.ini, L = pc.len, mar = p.bioma === 'mar', textura = texturaChao(p.bioma); textura.repeat.set(4400 / 190, L / 190); if (mar) c.mares.push(textura);
    const chao = new THREE.Mesh(new THREE.PlaneGeometry(4400, L), new THREE.MeshLambertMaterial({ map: textura }));
    chao.rotation.x = -Math.PI / 2; chao.position.set(0, mar ? -1 : 0, z0 - L / 2); chao.receiveShadow = true; gr.add(chao);
    // pista: fita que segue a curva (cada fatia de 30 unidades é deslocada para o lado)
    const tp = texturaPista(p.bioma).clone(); tp.needsUpdate = true; tp.repeat.set(1, L / 190);
    const gp = new THREE.PlaneGeometry(metade * 2 + 24, L, 1, Math.max(2, Math.ceil(L / 30))), pp = gp.attributes.position;
    for (let v = 0; v < pp.count; v++) pp.setX(v, pp.getX(v) + CX(pc.ini + L / 2 + pp.getY(v)));
    const trilha = new THREE.Mesh(gp, new THREE.MeshLambertMaterial({ map: tp, transparent: mar, opacity: mar ? .8 : 1, depthWrite: !mar }));
    trilha.rotation.x = -Math.PI / 2; trilha.position.set(0, mar ? .2 : .4, z0 - L / 2); trilha.receiveShadow = true; gr.add(trilha);
    // cenário dos lados
    for (let s = 20; s < L; s += 40 + rnd() * 50) for (const lado of [-1, 1]) {
      const x = lado * (metade + 40 + rnd() * 460), z = z0 - s, q = rnd();
      if (p.bioma === 'floresta') { const h = 28 + rnd() * 30; Kr(x, 0, z, 8, h, 8, '#6b4423'); Kr(x, h - 4, z, 30 + rnd() * 14, 30, 30 + rnd() * 14, rnd() < .5 ? '#2f8f3f' : '#3aa64b', '#58c36a'); Kr(x + 6, h + 14, z - 4, 18, 16, 18, '#3aa64b', '#6fd17a'); }
      else if (p.bioma === 'pampa') { if (q < .5) { Kr(x, 0, z, 16, 6, 16, '#7d9a3a'); } else { for (let i = 0; i < 4; i++) Kr(x + i * 10, 0, z, 3, 14, 3, '#7a5a3a'); Kr(x + 15, 8, z, 36, 2, 2, '#9a7a4a'); } }
      else if (p.bioma === 'deserto') { if (q < .5) { const h = 10 + rnd() * 30; Kr(x, 0, z, 70 + rnd() * 60, h, 70 + rnd() * 60, '#d9b46a', '#ecd08e'); } else { Kr(x, 0, z, 6, 30, 6, '#3f8f4a'); Kr(x - 8, 14, z, 12, 4, 4, '#3f8f4a'); Kr(x - 12, 14, z, 4, 14, 4, '#3f8f4a'); } }
      else if (p.bioma === 'neve') { if (q < .6) { Kr(x, 0, z, 6, 16, 6, '#5a3d22'); Kr(x, 14, z, 26, 14, 26, '#1f5f3a', '#ffffff'); Kr(x, 26, z, 16, 14, 16, '#2b7a4a', '#ffffff'); } else Kr(x, 0, z, 60 + rnd() * 50, 8 + rnd() * 20, 60 + rnd() * 50, '#dbe7f3', '#ffffff'); }
      else if (p.bioma === 'savana') { if (q < .5) { Kr(x, 0, z, 6, 26, 6, '#6b4a2a'); Kr(x, 26, z, 54, 6, 40, '#7da03a', '#97bf4a'); } else Kr(x, 0, z, 18, 5, 18, '#b09a3a'); }
      else if (mar) { if (q < .25) { const w = 30 + rnd() * 50; Kr(x, 0, z, w, 12 + rnd() * 30, w, '#d6eaf7', '#ffffff'); } else if (q < .45) Kr(x, 0, z, 20, 4, 20, '#7a6a55'); }
      else { const h = 60 + rnd() * 260 * (Math.abs(x) / 400 + .2), w = 40 + rnd() * 90; Kr(x, 0, z, w, h * .5, w, '#7b7f88', '#9a9ea8'); Kr(x, h * .5, z, w * .66, h * .3, w * .66, '#8a8e98', '#b4b8c2'); Kr(x, h * .8, z, w * .34, h * .2, w * .34, '#f4f7ff', '#ffffff'); }
    }
    // montanhas ao fundo, em degraus, para dar profundidade; e capim, flores e pedras junto da pista
    const fundo = { floresta: ['#3f7a46', '#5fa05a', 80, 200], pampa: ['#8a9a4a', '#a8b45a', 50, 120], montanha: ['#6e737c', '#f4f7ff', 200, 420], deserto: ['#c79b55', '#e0b86e', 60, 160], neve: ['#c4d3e3', '#ffffff', 100, 260], savana: ['#a88f48', '#c0a85c', 50, 130] }[p.bioma];
    if (fundo) for (let s = 40; s < L; s += 110 + rnd() * 90) for (const lado of [-1, 1]) {
      const x = lado * (800 + rnd() * 900), z = z0 - s, w = 240 + rnd() * 320, h = fundo[2] + rnd() * (fundo[3] - fundo[2]), nev = p.bioma === 'montanha' || p.bioma === 'neve';
      K(x, 0, z, w, h * .45, w * .8, fundo[0], fundo[1]); K(x, h * .45, z, w * .62, h * .35, w * .5, fundo[0], fundo[1]); K(x, h * .8, z, w * .3, h * .2, w * .26, nev ? '#ffffff' : fundo[1], nev ? '#ffffff' : fundo[1]);
    }
    for (let s = 10; s < L; s += 38 + rnd() * 40) for (const lado of [-1, 1]) {
      const x = lado * (metade + 26 + rnd() * 90), z = z0 - s, q = rnd();
      if (p.bioma === 'floresta' || p.bioma === 'pampa' || p.bioma === 'savana') { const cor = p.bioma === 'floresta' ? '#3d9a46' : p.bioma === 'pampa' ? '#9aac48' : '#b59c42'; for (let i = 0; i < 3; i++) Kr(x + i * 3 - 3, 0, z + (i % 2) * 2, 2.2, 7 + rnd() * 6, 2.2, cor); if (q < .4) Kr(x + 5, 6, z, 3.5, 3.5, 3.5, ['#ff5a7a', '#ffd23f', '#ffffff', '#b06bff'][(rnd() * 4) | 0]); }
      else if (p.bioma === 'deserto') Kr(x, 0, z, 6 + rnd() * 10, 4 + rnd() * 7, 6 + rnd() * 8, '#a8854a', '#c9a35d');
      else if (p.bioma === 'neve') Kr(x, 0, z, 14 + rnd() * 16, 3 + rnd() * 5, 12 + rnd() * 12, '#e8f0f8', '#ffffff');
      else if (p.bioma === 'montanha') { Kr(x, 0, z, 7, 5, 6, '#777b83', '#9a9ea6'); Kr(x + 6, 0, z + 3, 5, 3, 4, '#8a8e96', '#a8acb4'); }
      else if (q < .5) Kr(x, 0, z, 18 + rnd() * 14, 1.5, 6, '#e6f6ff'); // espuma
    }
    // fronteira: arco com a bandeira, no começo do país
    if (pc.off === 0) {
      const tx = placa(p, km(p.ini));
      K(-(metade + 22), 0, z0, 10, 270, 10, '#2b3a55'); K(metade + 22, 0, z0, 10, 270, 10, '#2b3a55'); K(0, 264, z0, metade * 2 + 54, 12, 12, '#2b3a55'); // arco alto: dá para passar por baixo sem a placa tapar a pista
      const sinal = new THREE.Mesh(new THREE.PlaneGeometry(260, 65), new THREE.MeshBasicMaterial({ map: tx })); sinal.position.set(0, 226, z0 + 6.5); gr.add(sinal);
    }
    // marcos do país, AO LADO da pista (só enfeite): a frente do bicho olha para +Z, de frente para quem corre
    for (const [s, t, tipo, raio] of info.obstaculos) if (s >= pc.ini && s < pc.ini + L) desenharObstaculo(Kr, tipo, t, -s, raio);
    // paredões da Rota Aérea: fecham a pista toda; só passa voando
    for (const w of info.paredoes) if (w >= pc.ini && w < pc.ini + L) {
      const z = -w, W = metade + 70;
      K(0, 0, z, W * 2, 100, 30, '#6e6a64', '#8d8983');
      for (let x = -W + 30, j = 0; x < W; x += 60, j++) K(x, 100, z, 60, 12 + ((j * 37) % 14), 24 - (j % 3) * 4, j % 2 ? '#7a766f' : '#625e58', '#9a968f');
      for (let x = -W + 15, j = 0; x < W; x += 30, j++) K(x, 124, z + 14, 30, 4, 4, j % 2 ? '#e03a3a' : '#ffffff');
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const g = cv.getContext('2d'); g.fillStyle = '#d83a3a'; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#fff'; g.lineWidth = 8; g.strokeRect(6, 6, 500, 116); g.fillStyle = '#fff'; g.font = '900 70px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('⬆ VOE! ⬆', 256, 68);
      const aviso = new THREE.Mesh(new THREE.PlaneGeometry(300, 75), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv) })); aviso.position.set(0, 175, z + 18); gr.add(aviso);
    }
    // nuvens, sem sombra
    for (let s = 0; s < L; s += 120 + rnd() * 160) {
      const x = (rnd() * 2 - 1) * 1100, y = 280 + rnd() * 240, z = z0 - s, w = 110 + rnd() * 140, d = 60 + rnd() * 70;
      nuvens.push({ x, y, z, w, h: 26, d, cor: '#e9f0f8', topo: '#ffffff' }, { x: x - w * .2, y: y + 20, z, w: w * .55, h: 24, d: d * .8, cor: '#f1f6fb', topo: '#ffffff' }, { x: x + w * .25, y: y + 14, z: z + d * .1, w: w * .45, h: 20, d: d * .7, cor: '#eef3f9', topo: '#ffffff' });
    }
    for (const z of [idx === 0 ? 0 : null, idx === R.pecas.length - 1 ? -comprimento : null]) { // largada e chegada
      if (z === null) continue;
      const cv = document.createElement('canvas'); cv.width = 128; cv.height = 32; const g = cv.getContext('2d'); for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#fff' : '#111'; g.fillRect(i * 8, j * 8, 8, 8); }
      const faixa = new THREE.Mesh(new THREE.PlaneGeometry(metade * 2 + 24, 24), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv) })); faixa.rotation.x = -Math.PI / 2; faixa.position.set(0, .8, z); gr.add(faixa);
    }
    M3.fundir(gr, caixas, { ao: true }); M3.fundir(gr, nuvens, { sombra: false });
    R.cena.add(gr); R.pc.set(idx, c);
  }
  // personagem estilo "massinha": corpo redondo, cabeção liso com olhos de bolinha, mãos e pés simples e um chapéu diferente para cada um
  const CHAPEUS = ['bone', 'gorro', 'tufo', 'coroa', 'capacete', 'orelhas'], CAPA = ['#3fae49', '#e53935', '#fdd835', '#8e44ad', '#1e88e5', '#ff7043'];
  function boneco3d(j) {
    const G = M3.G, pele = PELE[j.id % 5], capa = CAPA[(j.id + 2) % 6], calca = '#2f5fd0', cabelo = CABELO[(j.id + 2) % 6];
    const raiz = new THREE.Group(), corpo = new THREE.Group(); raiz.add(corpo);
    const add = (pai, geo, c, x, y, z, sombra = false) => { const q = new THREE.Mesh(geo, M3.mat(c)); q.position.set(x, y, z); q.castShadow = sombra; pai.add(q); return q; };
    const P = { raiz, corpo, ang: 0 };
    for (const [nome, x] of [['perE', -4.6], ['perD', 4.6]]) { // coxa + canela articulada; na canela, a partir do 3º filho, fica o sapato (some nos patins)
      const pe = new THREE.Group(); pe.position.set(x, 17, 0); corpo.add(pe); P[nome] = pe;
      add(pe, G('coxaS', () => new THREE.CylinderGeometry(4.5, 4.3, 8, 10).translate(0, -4, 0)), calca, 0, 0, 0, true);
      const c = new THREE.Group(); c.position.y = -8; pe.add(c); pe.canela = c;
      add(c, G('canelaS', () => new THREE.CylinderGeometry(4.3, 4, 8, 10).translate(0, -4, 0)), calca, 0, 0, 0, true);
      add(c, G('joelhoS', () => new THREE.SphereGeometry(4.4, 10, 8)), calca, 0, 0, 0);
      add(c, G('sapatoS', () => new THREE.SphereGeometry(5, 12, 8)), '#1b1b22', 0, -6, 2.4, true).scale.set(1.05, .62, 1.55);
    }
    for (const [nome, x] of [['braE', -12.5], ['braD', 12.5]]) {
      const br = new THREE.Group(); br.position.set(x, 33, 0); corpo.add(br); P[nome] = br;
      add(br, G('bracoS', () => new THREE.CapsuleGeometry(3.7, 6, 4, 8).translate(0, -5.5, 0)), j.cor, 0, 0, 0, true);
      add(br, G('maoS', () => new THREE.SphereGeometry(3.8, 10, 8)), pele, 0, -12.8, 0, true);
    }
    add(corpo, G('troncoS', () => new THREE.CapsuleGeometry(8.6, 6, 6, 14)), j.cor, 0, 26, 0, true).scale.set(1.2, 1, .95);
    add(corpo, G('quadrilS', () => new THREE.SphereGeometry(8.8, 12, 8)), calca, 0, 18.5, 0).scale.set(1.2, .8, .95);
    const cb = new THREE.Group(); cb.position.y = 47; corpo.add(cb); P.cabeca = cb;
    add(cb, G('cabecaS', () => new THREE.SphereGeometry(12, 20, 16)), pele, 0, 0, 0, true);
    for (const x of [-1, 1]) { add(cb, G('olhoS', () => new THREE.SphereGeometry(2, 10, 8)), '#1b1b1b', x * 4.2, 1.5, 10.6).scale.set(.85, 1.5, .5); add(cb, G('bochS', () => new THREE.SphereGeometry(1.9, 8, 6)), '#ff9a9a', x * 7.4, -2.4, 8.4).scale.set(1, .7, .4); }
    P.boca = add(cb, G('bocaS', () => new THREE.SphereGeometry(2.4, 10, 8)), '#5a1a1a', 0, -5, 10.4); P.boca.scale.set(1.2, .25, .4);
    const h = (g, c, x, y, z, rx = 0) => { const q = add(cb, g, c, x, y, z, true); q.rotation.x = rx; return q; }, meia = (k, c, r = 12.7) => h(G(k, () => new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, Math.PI * .5)), c, 0, 2, 0, -.12);
    const est = CHAPEUS[j.id % 6];
    if (est === 'bone') { meia('boneS', capa); h(G('abaS', () => new THREE.BoxGeometry(15, 1.4, 9)), capa, 0, 3.4, 14.5, .12); }
    else if (est === 'gorro') { meia('gorroS', capa, 12.9); h(G('bandaS', () => new THREE.TorusGeometry(12.3, 1.7, 6, 20)), '#ffffff', 0, 2.4, 0, Math.PI / 2); h(G('pomS', () => new THREE.SphereGeometry(3.2, 10, 8)), '#ffffff', 0, 15.2, -1.6); }
    else if (est === 'tufo') { meia('cabeloS', cabelo, 12.4); for (const [x, y, z] of [[0, 13, 0], [-3.6, 12, 2.4], [3.6, 12, 2.4]]) h(G('tufoS', () => new THREE.SphereGeometry(4, 10, 8)), cabelo, x, y, z); }
    else if (est === 'coroa') { h(G('coroaB', () => new THREE.CylinderGeometry(9, 8.6, 4.6, 12)), '#ffcf26', 0, 12.4, 0); for (let i = 0; i < 5; i++) { const q = i / 5 * Math.PI * 2; h(G('coroaP', () => new THREE.ConeGeometry(2, 6, 6)), '#ffcf26', Math.sin(q) * 7.6, 17.2, Math.cos(q) * 7.6); } h(G('joia', () => new THREE.SphereGeometry(1.7, 8, 6)), '#e8294a', 0, 12.4, 8.8); }
    else if (est === 'capacete') { meia('capaceteS', '#9aa3ad', 13); for (const x of [-1, 1]) h(G('chifre', () => new THREE.ConeGeometry(2.6, 11, 8)), '#f4ead0', x * 11, 10, 0).rotation.z = -x * .8; }
    else { meia('orelhaS', capa, 12.9); for (const x of [-1, 1]) { h(G('orelhaB', () => new THREE.SphereGeometry(4.2, 10, 8)), capa, x * 9.6, 11.5, -1); h(G('orelhaI', () => new THREE.SphereGeometry(2.4, 8, 6)), '#ffb3c1', x * 9.6, 11.5, 1.6); } }
    if (info.modo === 'equipe' && j.time >= 0) h(G('faixaT', () => new THREE.TorusGeometry(11.8, 1.3, 6, 18)), info.times[j.time].cor, 0, 2.6, 0, Math.PI / 2); // faixa só no modo equipe
    const cvn = document.createElement('canvas'); cvn.width = cvn.height = 64; const gn = cvn.getContext('2d'); gn.fillStyle = '#ffffff'; gn.font = '900 44px system-ui'; gn.textAlign = 'center'; gn.textBaseline = 'middle'; gn.fillText(String((j.id % 9) + 1), 32, 36);
    const num = new THREE.Mesh(G('numP', () => new THREE.PlaneGeometry(11, 11)), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cvn), transparent: true })); num.position.set(0, 28, -9.6); num.rotation.y = Math.PI; corpo.add(num);
    P.s = { mov: true, ph: Math.random() * 6, fx: 0, fy: -1 };
    return P;
  }
  // veículos: partes simples mas com detalhe. A frente é +Z local; rodas giram (g.userData.rodas).
  function veiculo3d(n, cor) {
    const g = new THREE.Group(), rodas = [], chamas = [], G = M3.G, direcao = n >= 2 && n <= 5;
    const parte = (geo, key, c, x, y, z, rx = 0, ry = 0, rz = 0, brilho = false, sombra = true) => { const q = new THREE.Mesh(G(key, geo), brilho ? new THREE.MeshBasicMaterial({ color: c }) : M3.mat(c)); q.position.set(x, y, z); q.rotation.set(rx, ry, rz); q.castShadow = sombra; g.add(q); return q; };
    const cx = (w, h, d, c, x, y, z, rx = 0, ry = 0, rz = 0) => parte(() => new THREE.BoxGeometry(w, h, d), 'b' + w + '_' + h + '_' + d, c, x, y, z, rx, ry, rz);
    const cil = (r1, r2, h, c, x, y, z, rx = 0, ry = 0, rz = 0, seg = 12, brilho = false) => parte(() => new THREE.CylinderGeometry(r1, r2, h, seg), 'c' + r1 + '_' + r2 + '_' + h + '_' + seg, c, x, y, z, rx, ry, rz, brilho);
    const luz = (x, y, z, c = '#fff6b0', r = 2.1) => parte(() => new THREE.SphereGeometry(r, 8, 6), 'lz' + r, c, x, y, z, 0, 0, 0, true, false);
    const lamp = (w, h, d, c, x, y, z) => parte(() => new THREE.BoxGeometry(w, h, d), 'l' + w + '_' + h + '_' + d, c, x, y, z, 0, 0, 0, true, false);
    const grupo = (x, y, z, fn) => { const nov = g.children.length; fn(); const m = new THREE.Group(); m.position.set(x, y, z); [...g.children.slice(nov)].forEach(c => m.add(c)); g.add(m); return m; }; // junta as peças criadas em fn num grupo que se mexe
    const roda = (x, z, r, larg = 3, aro = '#d8dde6', pn = '#17171b') => { // pneu + aro + raios cruzados; gira em X e, nos veículos de direção, a da frente esterça em Y
      const w = new THREE.Group(); w.rotation.order = 'YXZ'; w.position.set(x, r, z); w.userData.r = r; w.userData.frente = direcao && z > 0;
      const pneu = new THREE.Mesh(G('pneu' + r + '_' + larg, () => new THREE.CylinderGeometry(r, r, larg, 14)), M3.mat(pn)); pneu.rotation.z = Math.PI / 2; pneu.castShadow = true; w.add(pneu);
      const ar = new THREE.Mesh(G('aro' + r + '_' + larg, () => new THREE.CylinderGeometry(r * .6, r * .6, larg + .6, 10)), M3.mat(aro)); ar.rotation.z = Math.PI / 2; w.add(ar);
      for (const a of [0, Math.PI / 2]) { const rai = new THREE.Mesh(G('rai' + r, () => new THREE.BoxGeometry(larg + 1, r * 1.5, r * .22)), M3.mat('#444a55')); rai.rotation.x = a; w.add(rai); }
      g.add(w); rodas.push(w); return w;
    };
    const lados = [-1, 1];
    if (n === 1) { // patins em linha: bota com cano, cadarço, fivelas, chassi e 4 rodinhas coloridas
      const botas = lados.map(lado => grupo(0, 0, 0, () => {
        const x = lado * 2.6;
        cx(4.4, 1.2, 15, '#2b2f3a', x, 3.4, 0); cx(1.6, 1.4, 12.5, '#aab2bd', x, 2.2, 0);
        for (const z of [-5.4, -1.8, 1.8, 5.4]) roda(x, z, 2.2, 2.2, '#ffffff', cor);
        cx(4.6, 4.4, 14, '#f4f4f8', x, 6.4, 0); cx(4.8, 3.6, 4.2, cor, x, 6, 6.2); cx(4.8, 5, 4, cor, x, 8.4, -5.4);
        cx(4.4, 8, 5.6, '#f4f4f8', x, 13, -3.6); cx(4.8, 1.4, 6, '#2b2f3a', x, 17.2, -3.6);
        cx(3.6, 1, 7, '#dfe3ea', x, 9.8, 2.6, .3); for (let i = 0; i < 5; i++) cx(4.2, .5, .7, '#222', x, 10.1 + i * .3, .4 + i * 1.3, .3);
        for (const y of [12.6, 15]) { cx(5, .9, 1.4, cor, x, y, -.8); cx(1, 1.3, 1.6, '#ffd23f', x + lado * 2.4, y, -.8); }
        cx(.4, 1.2, 9, '#ffd23f', x + lado * 2.3, 6.8, 0); cx(3.4, 2.4, 3, '#1d1d22', x, 4.4, -8.2);
      }));
      g.userData.botas = botas;
    } else if (n === 2) { // bicicleta
      roda(0, -14, 9, 2); roda(0, 14, 9, 2);
      cx(2, 2, 22, cor, 0, 19.5, -1); cx(2, 17, 2, cor, 0, 17, -9, -.25); cx(2, 2, 13, cor, 0, 14.5, 3, -.5); cx(2, 14, 2, cor, 0, 12, 2, -.35); cx(2, 14, 2, '#9aa3ad', 0, 15, 11.2, -.43);
      cx(7, 2, 10, '#222', 0, 25, -8); cx(15, 1.8, 1.8, '#222', 0, 30, 13); cx(2, 9, 2, '#9aa3ad', 0, 25, 13.4, .3); for (const x of [-7.5, 7.5]) cx(3, 3, 3, '#111', x, 30, 13);
      cx(3, 1, 14, '#2b2f3a', 0, 19.5, -14); cx(3, 1, 14, '#2b2f3a', 0, 19.5, 14); cx(1, 6, 10, '#2b2f3a', 3, 12, -6); cx(9, 5, 7, '#9a6b3a', 0, 26, 21); cx(10, 1, 8, '#c98a4b', 0, 29, 21); cx(2, 2, 2, '#ffd23f', 3, 31.4, 13); lamp(3, 3, 1, '#ff2a2a', 0, 21, -22);
      const m = grupo(0, 12.5, 0, () => { cx(1.6, 10, 1.6, '#9aa3ad', 0, 0, 0); cx(5, 1, 3, '#222', -4, -5, 0); cx(5, 1, 3, '#222', 4, 5, 0); cil(4.5, 4.5, 1, '#9aa3ad', 2, 0, 0, 0, 0, Math.PI / 2, 12); }); g.userData.manivela = m;
    } else if (n === 3) { // moto
      roda(0, -15, 8, 4); roda(0, 15, 8, 4); cx(8, 8, 22, cor, 0, 16, 0); cx(9, 7, 11, cor, 0, 22, 4); cx(2, .3, 9, '#ffffff', 0, 25.7, 4); cx(7, 3, 14, '#17171b', 0, 21, -8);
      cx(4, 12, 3, '#9aa3ad', 0, 14, 16, .35); cx(3, 10, 3, '#9aa3ad', 0, 25.5, 13.5, .3); cx(18, 2, 2.4, '#222', 0, 31, 12); luz(0, 19, 19.5); cx(5, 2, 10, cor, 0, 18.4, 17, .3); cx(7, 2, 10, cor, 0, 19, -18, -.2);
      for (const x of lados) { cx(1, 4, 1, '#9aa3ad', x * 8, 34, 12); cx(4, 2.5, 1, '#222', x * 9.5, 37, 12); } cil(2, 2.4, 14, '#9aa3ad', 5.5, 8, -10, Math.PI / 2); cil(1.6, 1.6, 3, '#d8dde6', 5.5, 8, -18.2, Math.PI / 2);
      cx(4, 5, 6, '#2b2f3a', 0, 10, 1); cx(7, 1, 8, '#555', 0, 9, 1); cil(5, 5, .6, '#9aa3ad', 3.5, 8, 15, 0, 0, Math.PI / 2); lamp(6, 3, 1, '#ff2a2a', 0, 19, -23.6); cx(5, 3, .5, '#f4f4f4', 0, 16, -23.2);
    } else if (n === 4 || n === 5) { // carro e esportivo: conversíveis, com banco, volante que gira e farol/lanterna acesos
      const e = n === 5, W = e ? 34 : 30, C = e ? 74 : 62, rz = e ? 20 : 17, rr = e ? 9 : 8, rl = e ? 7 : 5;
      for (const x of [-W / 2 + 1, W / 2 - 1]) { roda(x, -rz, rr, rl); roda(x, rz, rr, rl); }
      cx(W, 6, C, cor, 0, 11, 0); cx(W - 2, 3, C * .4, cor, 0, 15.5, C * .3); cx(W - 4, 5, C * .26, cor, 0, 16.5, -C * .36);
      for (const x of lados) { cx(2, 6, C * .4, cor, x * (W / 2 - 1), 17, -C * .1); cx(.4, 1.2, C * .8, '#ffffff', x * (W / 2 + .1), 12.5, 0); cx(.8, 1, 3, '#d8dde6', x * (W / 2 + .3), 18, -4); cx(3, 2, 2, cor, x * (W / 2 + 1.5), 20, 7); }
      cx(W - 8, 3, 9, '#3a3f4b', 0, 16, -5); cx(W - 8, 7, 2.4, '#3a3f4b', 0, 20.5, -10); cx(W - 6, 3, 5, '#2b2f3a', 0, 19.5, 11);
      cx(W - 4, 6, .8, '#9fdcff', 0, 20.5, 12.5, -.5); cx(W - 4, .8, .8, '#d8dde6', 0, 23.6, 11.2); for (const x of lados) cx(.8, 6, .8, '#d8dde6', x * (W / 2 - 2), 20.5, 12.5, -.5);
      cx(2, 9, 2, '#2b2f3a', -9, 22, -14); cx(2, 9, 2, '#2b2f3a', 9, 22, -14); cx(20, 1.6, 2, '#2b2f3a', 0, 26.5, -14);
      const vol = new THREE.Group(); vol.position.set(0, 23.5, 7.5); vol.rotation.x = -.45; const gi = new THREE.Group(); vol.add(gi);
      const aro = new THREE.Mesh(G('volA', () => new THREE.TorusGeometry(3.6, .7, 6, 14)), M3.mat('#17171b')); gi.add(aro); const raio = new THREE.Mesh(G('volR', () => new THREE.BoxGeometry(7, .8, .8)), M3.mat('#9aa3ad')); gi.add(raio); const eixo = new THREE.Mesh(G('volE', () => new THREE.BoxGeometry(.8, 3.6, .8)), M3.mat('#9aa3ad')); eixo.position.y = -1.8; gi.add(eixo);
      g.add(vol); g.userData.volante = gi; cx(1.6, 1.6, 7, '#2b2f3a', 0, 20.6, 4.5, -.35);
      const zf = C / 2 + .4, zt = -C / 2 - .4;
      for (const x of lados) { luz(x * (W / 2 - 5), 14, zf, '#fff6b0', e ? 2.4 : 2.1); lamp(e ? 9 : 7, 3.4, 1, '#ff2a2a', x * 10, 13, zt); }
      for (const x of lados) { for (const z of [-rz, rz]) cx(rl + 3, 2.2, rr * 2.3, cor, x * (W / 2 - 1), rr * 2 + .2, z); cx(1.6, 2, C * .5, '#14141a', x * (W / 2 + .2), 7.5, 0); } // para-lamas sobre as rodas e saias laterais
      cx(8, 2, 14, '#14141a', 0, 18.2, C * .28); lamp(W - 4, 1.2, 1, '#ff2a2a', 0, 15, zt - .2); cx(W - 6, 1, 1.6, '#14141a', 0, 17, zt + .2); // entrada de ar no capô, faixa de lanternas, friso traseiro
      if (!e) { cx(W - 4, 1.4, 7, '#14141a', 0, 25, zt - 1); for (const x of lados) cx(1.6, 8, 3, '#14141a', x * (W / 2 - 4), 21, zt); } // aerofólio do carro
      cx(W - 2, 3, 6, '#2b2f3a', 0, 8, zf - 3); cx(W - 2, 3, 6, '#2b2f3a', 0, 8, zt + 3); cx(14, 3, .6, '#14141a', 0, 11, zf - .2); cx(3, 2, .6, '#d8dde6', 0, 11, zf + .1); cx(8, 3, .4, '#ffffff', 0, 8.5, zf + 3.2); cx(8, 3, .4, '#ffffff', 0, 8.5, zt - 3.2);
      if (!e) { cx(W, 1.6, 1, '#ffffff', 0, 17, zt + .6); cil(1.4, 1.4, 3, '#d8dde6', -9, 9, zt - 1, Math.PI / 2); cil(1.4, 1.4, 3, '#d8dde6', 9, 9, zt - 1, Math.PI / 2); }
      else { cx(6, 1.2, C, '#ffffff', -6, 17.2, 0); cx(6, 1.2, C, '#ffffff', 6, 17.2, 0); cx(40, 2, 9, '#14141a', 0, 27, zt - 1); cx(2, 10, 3, '#14141a', -13, 22, zt); cx(2, 10, 3, '#14141a', 13, 22, zt); cx(38, 1, 4, '#14141a', 0, 7.5, zf + 2); for (const x of lados) { luz(x * 6, 12, zt - 3, '#ff7a1a', 2.6); chamas.push(parte(() => new THREE.ConeGeometry(1.6, 4.5, 8).rotateX(-Math.PI / 2), 'chE', '#ffb12b', x * 6, 12, zt - 5.5, 0, 0, 0, true, false)); } }
    } else if (n === 6) { // jato
      cil(7, 7, 64, '#eef1f7', 0, 20, 0, Math.PI / 2, 0, 0, 14); cil(0, 7, 20, '#eef1f7', 0, 20, 42, Math.PI / 2, 0, 0, 14); cil(7, 5, 6, cor, 0, 20, 33, Math.PI / 2, 0, 0, 14); cil(7.2, 7.2, 3, cor, 0, 20, 10, Math.PI / 2, 0, 0, 14);
      cx(76, 2, 20, cor, 0, 19, -2); cx(30, 2, 12, cor, 0, 21, -32); cx(2, 12, 12, cor, 0, 28, -32); cx(2.4, 2.4, 12, '#ffffff', 0, 34.5, -32); cx(16, 4, 2, '#2b2f3a', 0, 28.5, -4); cx(16, 4, 2, '#2b2f3a', 0, 28.5, 18); cx(2, 4, 22, '#2b2f3a', -8, 28.5, 7); cx(2, 4, 22, '#2b2f3a', 8, 28.5, 7); cx(15, 8, .8, '#9fdcff', 0, 31, 19, -.55); cx(1, 8, 1, '#d8dde6', -7.5, 31, 19, -.55); cx(1, 8, 1, '#d8dde6', 7.5, 31, 19, -.55); cx(1.2, 6, 1.2, '#2b2f3a', 0, 27, 12, .5); cx(4, 1.4, 1.4, '#d33a3a', 0, 30.2, 13.6);
      cil(.5, .5, 10, '#9aa3ad', 0, 20, 57, Math.PI / 2);
      cil(5, 5, 8, '#59606c', -22, 15, -4, Math.PI / 2); cil(5, 5, 8, '#59606c', 22, 15, -4, Math.PI / 2); cil(7.6, 7.6, 1.6, '#59606c', 0, 20, -30, Math.PI / 2);
      for (const x of lados) { chamas.push(cil(0, 3.2, 8, '#ffae2b', x * 22, 15, -10, -Math.PI / 2, 0, 0, 8, true)); cil(1.6, 1.6, 14, '#cfd5de', x * 16, 16, 0, Math.PI / 2); cil(0, 1.6, 4, '#d33a3a', x * 16, 16, 9, Math.PI / 2); cil(2.8, 2.8, 3, '#17171b', x * 5.5, 20, 24, Math.PI / 2); }
      chamas.push(cil(0, 4, 11, '#ffae2b', 0, 20, -37, -Math.PI / 2, 0, 0, 8, true)); luz(-38, 20, -2, '#ff3030', 1.6); luz(38, 20, -2, '#3dff7a', 1.6);
    } else { // canoa: casco afilado, bancos, e remo duplo que o piloto manobra
      const peças = [[0, 30, 16, 0, 5], [-19, 10, 12, .4, 5.4], [19, 10, 12, .4, 5.4], [-26, 6, 8, 1.8, 6.6], [26, 6, 8, 1.8, 6.6], [-30.5, 3, 4, 3.4, 7.6], [30.5, 3, 4, 3.4, 7.6]];
      for (const [z, d, w, y0, h] of peças) { cx(w, 1, d, '#c9a063', 0, y0 + .5, z); for (const x of lados) { cx(1.4, h, d, cor, x * w / 2, y0 + h / 2, z); cx(1.8, .8, d, '#f4ead0', x * w / 2, y0 + h, z); } }
      cx(14, 1.6, 4, '#8a5a30', 0, 3.6, -2); cx(11, 1.6, 4, '#8a5a30', 0, 3.6, 17); cx(11, 1.6, 3, '#8a5a30', 0, 3.6, -17); cx(18, 1, 64, '#e6f6ff', 0, .2, 0); cx(10, .6, 70, '#ffffff', 0, -.2, 0);
      cx(4, 2, 2, '#ffd23f', 0, 8.6, 31.5); cx(4, 2, 2, '#ffd23f', 0, 8.6, -31.5);
      const remo = grupo(0, 12.5, 5.5, () => { cx(54, 1.3, 1.3, '#d8dde6', 0, 0, 0); for (const x of lados) { cx(11, 6, 1.2, cor, x * 21, -3, 0); cx(11.4, 1, 1.6, '#f4ead0', x * 21, 0, 0); cx(2.4, 2.4, 2.4, '#17171b', x * 7, 0, 0); } }); g.userData.remo = remo;
      g.userData.aneis = lados.map(() => { const m = new THREE.Mesh(G('anelM', () => new THREE.RingGeometry(2, 4.4, 18).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .6, depthWrite: false })); m.position.y = .5; g.add(m); return m; });
    }
    g.userData.rodas = rodas; g.userData.chamas = chamas; g.scale.setScalar([0, 1.7, 2, 2.1, 2.1, 2.1, 2.2, 2][n] || 2); // grande o bastante para aparecer ao lado do bonecão
    return g;
  }
  const LEAN = [0, .15, .35, .45, .08, .1, .55, .12]; // inclinação do veículo nas curvas
  // corrida a pé: a coxa balança, o joelho dobra na passada (o pé sobe e vai para trás), braços em oposição, tronco inclina e quica
  function correr(P, s) {
    const ph = P.s.ph, v = Math.min(1, s.v / 170), E = P.perE, D = P.perD;
    if (!P.s.mov) { E.canela.rotation.x = D.canela.rotation.x = 0; return; }
    const amp = .5 + v * .55, flex = .6 + v * 1;
    for (const [leg, f] of [[E, ph], [D, ph + Math.PI]]) { leg.rotation.x = Math.sin(f) * amp; leg.canela.rotation.x = Math.max(0, -Math.cos(f)) * flex + .08; leg.rotation.z = (leg === E ? -1 : 1) * .05; }
    P.braE.rotation.x = -Math.sin(ph) * amp * 1.3 - .35; P.braD.rotation.x = Math.sin(ph) * amp * 1.3 - .35;
    P.corpo.rotation.x += .08 + v * .12; P.corpo.rotation.y = Math.sin(ph) * .14; P.corpo.position.y = Math.abs(Math.cos(ph)) * (1.5 + v * 2.2);
  }
  // postura e movimento do piloto em cada veículo: patinar, pedalar, pilotar, dirigir, voar e remar
  function posar(P, n, mar, s, dt, t, fl) {
    const k = mar && n < 6 ? 7 : n, V = P.veic, C = P.corpo, L = P.perE, D = P.perD, E = P.braE, B = P.braD, term = fl & 8;
    for (const pe of [P.perE, P.perD]) pe.canela.children.forEach((c, i) => { if (i > 1) c.visible = k !== 1; }); // de patins o pé fica dentro da bota
    C.position.x = 0; C.position.z = 0; C.rotation.y = 0; P.raiz.rotation.x = 0; P.cabeca.rotation.x = 0;
    if (!k || !V) { P.raiz.rotation.z = 0; if (!k) correr(P, s); return; }
    const lat = P.ut === undefined ? 0 : (s.t - P.ut) / Math.max(dt, .001); P.ut = s.t; P.lat = (P.lat || 0) + (lat - (P.lat || 0)) * Math.min(1, dt * 8);
    const dir = Math.max(-1, Math.min(1, P.lat / 120)), mov = Math.min(1, s.v / 60);
    P.pf = (P.pf || 0) + dt * mov * ([0, 4 + s.v * .012, 5 + s.v * .03, 0, 0, 0, 0, 3.2 + s.v * .012][k] || 0);
    const f = P.pf, a = Math.sin(f), u = V.userData;
    P.raiz.rotation.z = LEAN[k] * dir; u.rodas.forEach(w => { w.rotation.y = w.userData.frente ? dir * .4 : 0; }); if (u.volante) u.volante.rotation.z = -dir * 1.6;
    if (k === 1) { // patinando: pernas alternam empurrando para fora, braços balançam, corpo inclinado e ondulando
      const ae = a * .5, ad = -a * .5; L.rotation.x = ae - .12; D.rotation.x = ad - .12; L.canela.rotation.x = .35 + Math.max(0, ae) * .6; D.canela.rotation.x = .35 + Math.max(0, ad) * .6; L.rotation.z = -.1 - Math.max(0, ae) * .5; D.rotation.z = .1 + Math.max(0, ad) * .5;
      [[u.botas[0], ae, L], [u.botas[1], ad, D]].forEach(([b, an, leg]) => { b.position.z = -10 * Math.sin(an); b.position.y = Math.max(0, -Math.sin(an)) * 1.2; b.position.x = leg.rotation.z * 9; });
      C.rotation.x += .3; C.rotation.z += a * .08; C.position.x = a * 1.2;
      if (!term) { E.rotation.x = -a * .9 - .2; B.rotation.x = a * .9 - .2; E.rotation.z = .2; B.rotation.z = -.2; }
    } else if (k === 2) { // pedalando
      L.rotation.x = -.95 + .5 * a; D.rotation.x = -.95 - .5 * a; L.canela.rotation.x = 1.15 - .5 * a; D.canela.rotation.x = 1.15 + .5 * a; L.rotation.z = -.08; D.rotation.z = .08; u.manivela.rotation.x = f;
      C.rotation.x += .38; C.rotation.z += a * .05; if (!term) { E.rotation.x = B.rotation.x = -.95; E.rotation.z = .12; B.rotation.z = -.12; }
    } else if (k === 3) { // moto: tronco deitado sobre o tanque, joelhos para fora
      L.rotation.x = D.rotation.x = -1; L.canela.rotation.x = D.canela.rotation.x = 1.1; L.rotation.z = -.3; D.rotation.z = .3; C.position.z = -8; C.rotation.x = .3; P.cabeca.rotation.x = -.25; C.rotation.z += dir * .08; if (!term) { E.rotation.x = B.rotation.x = -1.05; E.rotation.z = .22; B.rotation.z = -.22; }
      V.position.y = Math.sin(t * 55) * .25 * mov;
    } else if (k === 4 || k === 5) { // dirigindo: mãos no volante, olha para a curva
      L.rotation.x = D.rotation.x = -1.3; L.canela.rotation.x = D.canela.rotation.x = 1.25; L.rotation.z = -.12; D.rotation.z = .12; C.rotation.x += .1; C.rotation.z += -dir * .06; P.cabeca.rotation.y = dir * .3;
      if (!term) { E.rotation.x = B.rotation.x = -1.2; E.rotation.z = .2 + dir * .25; B.rotation.z = -.2 + dir * .25; }
      V.position.y = Math.sin(t * 45) * .18 * mov; u.chamas.forEach(c => { c.scale.z = .7 + Math.random() * .8; });
    } else if (k === 6) { // jato: agachado, braços esticados para a frente
      L.rotation.x = D.rotation.x = -1.35; L.canela.rotation.x = D.canela.rotation.x = 1.3; L.rotation.z = -.12; D.rotation.z = .12; C.position.z = 2; C.rotation.x = .3 + dir * 0; P.cabeca.rotation.x = -.2; if (!term) { E.rotation.x = B.rotation.x = -1.25; E.rotation.z = .15; B.rotation.z = -.15; }
      V.position.y = Math.sin(t * 3) * .6; P.raiz.rotation.x = Math.sin(t * 2) * .03; u.chamas.forEach(c => { c.scale.z = .8 + Math.random() * .7; });
    } else { // canoa: remo duplo de verdade. Uma pá entra na água na frente, é puxada para trás junto ao casco e sai; o tronco gira junto e a outra pá faz o mesmo do outro lado
      const sa = a, ca = Math.cos(f), al = -.55 * ca, rol = -.3 * sa; // al: o remo gira de lado (ponta da frente para trás); rol: a ponta de um lado desce na água
      L.rotation.x = D.rotation.x = -1.3; L.rotation.z = -.28; D.rotation.z = .28; L.canela.rotation.x = D.canela.rotation.x = .3;
      C.rotation.x += .1; C.rotation.y = al * .6;
      if (!term) { E.rotation.x = -1.15 + .45 * ca; B.rotation.x = -1.15 - .45 * ca; E.rotation.z = .12; B.rotation.z = -.12; }
      u.remo.rotation.set(0, al, rol);
      u.aneis.forEach((m, j) => { const lado = j ? 1 : -1, ativo = sa * lado > .05; m.visible = ativo; if (ativo) { m.position.set(lado * 24, .5, 5.5 - lado * 27 * Math.sin(al)); m.scale.setScalar(1 + (1 - Math.abs(sa)) * 1.2); m.material.opacity = .75 * Math.abs(sa); } });
      V.position.y = Math.sin(t * 2.2) * .4; V.rotation.x = Math.sin(t * 1.7) * .02; V.rotation.z = sa * .03;
    }
  }
  const ALTURA = (n, mar) => mar && n < 6 ? -4 : n === 6 ? 40 : n === 5 ? 22 : n === 4 ? 22 : n === 3 ? 44 : n === 2 ? 34 : n === 1 ? 5 : 0;
  function trocarVeiculo(P, n, cor, mar) {
    if (mar && n < 6) n += 10; // 10 = no mar, qualquer veículo vira barco (o jato voa por cima)
    if (P.vn === n) return; P.vn = n;
    if (P.veic) { P.raiz.remove(P.veic); P.veic = null; }
    if (n >= 10) P.veic = veiculo3d(7, cor); else if (n > 0) P.veic = veiculo3d(n, cor);
    if (P.veic) P.raiz.add(P.veic);
  }
  function atualizar3d(dt, t) {
    const { cam } = R, cw = tela.width, ch = tela.height, eu0 = suaves.get(info.eu);
    M3.quadro(R, dt);
    const asp = cw / ch, f = asp < 1 ? Math.min(1.8, 1 / asp * .9) : 1; // celular em pé: afasta a câmera
    const alvoS = eu0 ? eu0.s : 0, alvoT = eu0 ? eu0.t : 0, eg = estado.g.find(g => g[0] === info.eu), fl0 = eg ? eg[4] : 0, vc = eg ? eg[6] : 0;
    R.cs += (alvoS - R.cs) * Math.min(1, dt * 12); R.ct += (alvoT * .55 - R.ct) * Math.min(1, dt * 7); mapa(false); R.ctx = R.ct + CX(R.cs - 110);
    const vel = eu0 ? eu0.v : 0; R.vz = (R.vz || 0) + (Math.min(260, vel * .35) - (R.vz || 0)) * Math.min(1, dt * 3); // câmera afasta com a velocidade
    R.vf = (R.vf || 1) + (1 + vc * .07 - (R.vf || 1)) * Math.min(1, dt * 2); // veículo maior = câmera um pouco mais longe
    R.alt = (R.alt || 0) + ((eu0 ? eu0.al || 0 : 0) * .5 - (R.alt || 0)) * Math.min(1, dt * 9); // acompanha o pulo pela metade
    R.treme = Math.max(0, (R.treme || 0) - dt * 2.2); const amp = Math.max(R.treme * 3, fl0 & 1 ? 2.2 : 0, fl0 & 32 ? 1 : 0);
    R.roll = (R.roll || 0) + (Math.max(-.07, Math.min(.07, (R.ct - alvoT * .55) * .004)) - (R.roll || 0)) * Math.min(1, dt * 6); // inclina nas curvas
    cam.position.set(R.ctx + (Math.random() - .5) * amp, Math.min(146, (78 * f + 10 + R.vz * .35) * R.vf) + R.alt + (Math.random() - .5) * amp, -R.cs + (150 * f + R.vz) * R.vf);
    cam.lookAt(R.ct * .8 + CX(R.cs + 160), 24 + R.alt * .4, -R.cs - 120 - R.vz * .5); cam.rotateZ(R.roll); cam.fov = 62 + Math.min(16, R.vz * .08); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); // abre o campo de visão com a velocidade
    const p = pais(R.cs), cor = BIOMAS[p.bioma].ceu;
    R.cor.set(cor); R.cena.background.lerp(R.cor, Math.min(1, dt * 2)); R.cena.fog.color.copy(R.cena.background);
    R.ceu.position.copy(cam.position); R.ceu.material.uniforms.base.value.copy(R.cena.background); R.ceu.material.uniforms.topo.value.copy(R.cena.background).lerp(R.azul ||= new THREE.Color('#2f78d0'), .6); for (const c of R.pc.values()) c.mares.forEach(x => { x.offset.y = (t * .035) % 1; x.offset.x = Math.sin(t * .2) * .02; });
    R.sol.position.set(R.ctx - 260, 420, -R.cs + 120); R.sol.target.position.set(R.ctx, 0, -R.cs - 60); R.sol.target.updateMatrixWorld();
    const vistos = new Set();
    for (const [id, , , , fl, , vn] of estado.g) {
      const s = suaves.get(id); if (!s) continue; vistos.add(id);
      const j = info.jogadores.find(o => o.id === id); if (!j) continue;
      let P = P3.get(id); if (!P) { P = boneco3d(j); P3.set(id, P); R.cena.add(P.raiz); }
      const jv = info.jogadores.find(o => o.id === id); const mar = pais(s.s).bioma === 'mar', voa = (vn | 0) === 6; trocarVeiculo(P, vn | 0, jv ? jv.cor : '#e44', mar);
      if (!P.bolha) { // bolha do escudo e chama do turbo
        P.bolha = new THREE.Mesh(M3.G('bolhaM', () => new THREE.SphereGeometry(30, 16, 12)), M3.basico('#7fd4ff', { transparent: true, opacity: .3, depthWrite: false })); P.bolha.position.y = 26; P.raiz.add(P.bolha);
        P.chama = new THREE.Mesh(M3.G('chamaM', () => new THREE.ConeGeometry(7, 34, 8).rotateX(-Math.PI / 2)), M3.basico('#ffae2b', { transparent: true, opacity: .85 })); P.chama.position.set(0, 14, -34); P.raiz.add(P.chama);
      }
      P.bolha.visible = !!(fl & 16); P.bolha.scale.setScalar(1 + Math.sin(t * 8) * .04); P.chama.visible = !!(fl & 32); P.chama.scale.set(1, 1, .8 + Math.random() * .6);
      if (P.veic) P.veic.userData.rodas.forEach(w => { w.rotation.x += s.v * dt / w.userData.r; });
      P.s.mov = s.v > 5 && !vn && !mar; P.ang = Math.PI - Math.atan(CD(s.s)); P.s.fx = Math.sin(P.ang); P.s.fy = Math.cos(P.ang); P.s.ph += dt * (6 + s.v * .06); // de frente para onde a pista vai; fase da passada
      M3.andar(P, X(s.s, s.t), -s.s, P.s, dt, t, id); P.raiz.position.y = s.al || 0;
      if (!P.blob) { P.blob = new THREE.Mesh(M3.G('blob', () => new THREE.CircleGeometry(16, 16).rotateX(-Math.PI / 2)), M3.basico('#000', { transparent: true, opacity: .26, depthWrite: false })); R.cena.add(P.blob); }
      P.blob.position.set(X(s.s, s.t), 1.2, -s.s); P.blob.scale.setScalar((vn || mar ? 2.4 : 1) * (1 - Math.min(.5, (s.al || 0) / 170)));
      if (vn || mar) { P.corpo.position.y += ALTURA(vn | 0, mar); P.perE.rotation.x = P.perD.rotation.x = (vn > 1 || mar) ? -1.35 : -.2; P.braE.rotation.x = P.braD.rotation.x = vn > 1 ? -1.1 : -.4; }
      const corre = fl & 4, atordoado = fl & 1, bate = fl & 2, term = fl & 8;
      P.boca.scale.y = atordoado ? .9 : corre || (s.al || 0) > 3 ? .45 + Math.abs(Math.sin(t * 10 + id)) * .5 : .25; P.cabeca.rotation.z = corre && !vn ? Math.sin(P.s.ph * .5) * .1 : 0; // boca abre ao correr; cabeça balança
      P.corpo.rotation.x = atordoado ? .55 + Math.sin(t * 20) * .15 : corre ? .28 : 0; P.corpo.rotation.z = atordoado ? Math.sin(t * 14) * .2 : 0;
      if (bate) { P.braD.rotation.x = -1.9 + Math.sin(t * 30) * .5; P.braD.rotation.z = -.35; }
      if (term) { P.braE.rotation.x = P.braD.rotation.x = -2.8; }
      posar(P, vn | 0, mar, s, dt, t, fl);
      if ((s.al || 0) > 3) { if (!vn && !mar) { P.perE.rotation.x = -.9; P.perD.rotation.x = -.45; P.braE.rotation.x = P.braD.rotation.x = -2.5; } P.corpo.rotation.x = -.12; } // no ar: pernas dobradas e braços para cima
    }
    for (const [id, P] of P3) if (!vistos.has(id)) { R.cena.remove(P.raiz); if (P.blob) R.cena.remove(P.blob); P3.delete(id); }
    R.itens.forEach((m, k) => { const cs = info.caixas[k][0], v = !pegas.has(k) && Math.abs(cs - R.cs) < 1200; m.visible = v; if (v) { m.rotation.y = t * 2; m.position.y = 24 + Math.sin(t * 3 + k) * 4; } });
    R.ren.render(R.cena, cam);
  }

  // ---------- quadro ----------
  function desenhar(agora) {
    if (!ativo) return;
    requestAnimationFrame(desenhar);
    const dt = Math.min(.05, (agora - antes) / 1000 || 0); antes = agora;
    const cw = tela.width, ch = tela.height, t = agora / 1000;
    ctx.clearRect(0, 0, cw, ch);
    const fundoTxt = txt => { ctx.fillStyle = '#10243a'; ctx.fillRect(0, 0, cw, ch); escrever(txt, cw / 2, ch / 2, 30); };
    if (!window.THREE) return fundoTxt('Carregando 3D…');
    if (!R) {
      try {
        R = M3.criar(tela, { fundo: '#8fd3ff', cx: 0, cz: 0, sw: 420, sd: 420, fov: 62 });
        R.cena.fog = new THREE.Fog('#8fd3ff', 420, 1900); R.cs = 0; R.ct = 0; R.cor = new THREE.Color('#8fd3ff');
      } catch (e) { ativo = false; alert('Seu navegador não conseguiu ligar o 3D (WebGL).'); return; }
    }
    R.canvas.style.display = 'block';
    if (!estado || !info) return fundoTxt('Conectando…');
    if (!R.montado) montar3d();
    const k = 1 - Math.exp(-14 * dt);
    const vistos = new Set(estado.g.map(g => g[0]));
    for (const i of suaves.keys()) if (!vistos.has(i)) suaves.delete(i);
    for (const [id, s, tt, v, , , , al] of estado.g) {
      let o = suaves.get(id); if (!o) suaves.set(id, o = { s, t: tt, v, al: 0 });
      o.s += (s - o.s) * k; o.t += (tt - o.t) * k; o.v += (v - o.v) * k; o.al += ((al || 0) - o.al) * Math.min(1, k * 1.6);
    }
    atualizar3d(dt, t);
    interface_(cw, ch, t, agora);
  }

  function painelPontos(cw, ch) { // como ganhar pontos (H abre e fecha)
    const linhas = [['🌀', 'Curvas jogam para fora: tire o pé e freie (S)', ''], ['✈️', 'Rota Aérea: todos viram jato; segure Espaço para subir', ''], ['🥊', 'Soco ou trombada de veículo mais rápido', '+2'], ['🎯', 'Míssil acertando alguém', '+2'], ['🏃', 'Cada trecho andado (a cada ~450 m)', '+1'], ['🚩', 'Cruzar a fronteira de um país: 1º / 2º', '+2 / +1'], ['🏁', 'Chegar ao fim: 1º, 2º, 3º…', '+10 / +6 / +4'], ['📦', 'Caixas ? dão poder: quem está atrás ganha os melhores', ''], ['⭐', 'Pontos trocam seu veículo, do mais lento ao mais rápido', '']];
    const w = Math.min(cw - 20, 440), x = cw - w - 10 > 200 && cw > 900 ? 14 : cw / 2 - w / 2, y = cw > 900 ? 150 : 110, lh = 24;
    ctx.fillStyle = '#000c'; ctx.beginPath(); ctx.roundRect(x, y, w, 40 + lh * linhas.length, 14); ctx.fill();
    ctx.textAlign = 'left'; ctx.font = '900 16px system-ui'; ctx.fillStyle = '#ffe14d'; ctx.fillText('Como ganhar pontos', x + 14, y + 26); ctx.font = '12px system-ui'; ctx.fillStyle = '#ffffffaa'; ctx.textAlign = 'right'; ctx.fillText('H fecha', x + w - 14, y + 26);
    linhas.forEach(([em, tx, pt], i) => { const yy = y + 52 + i * lh; ctx.textAlign = 'left'; ctx.font = '14px system-ui'; ctx.fillStyle = '#fff'; ctx.fillText(em + ' ' + tx, x + 14, yy, w - 100); ctx.textAlign = 'right'; ctx.font = '800 14px system-ui'; ctx.fillStyle = '#7bd88f'; ctx.fillText(pt, x + w - 14, yy); });
  }
  function interface_(cw, ch, t, agora) {
    const eu0 = suaves.get(info.eu), meu = estado.meu, e = estado;
    // nomes, posição e marcador sobre cada corredor
    const ord = [...e.g].sort((a, b) => b[1] - a[1]);
    for (const [id, , , , fl, lugar, vc] of e.g) {
      const s = suaves.get(id), j = info.jogadores.find(o => o.id === id); if (!s || !j) continue;
      const c = px3(X(s.s, s.t), 92 + (s.al || 0) + ALTURA(vc | 0, pais(s.s).bioma === 'mar'), -s.s); if (c[2] > 1) continue;
      const sc = Math.max(.6, Math.min(1.3, 320 / Math.max(120, Math.hypot(c[0] - cw / 2, 0) + 320 - 120)));
      ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#000'; ctx.fillStyle = id === info.eu ? '#ffe14d' : '#fff';
      ctx.strokeText(j.nome, c[0], c[1] - 6); ctx.fillText(j.nome, c[0], c[1] - 6);
      if (id === info.eu) escrever('▼', c[0], c[1] - 22 + Math.sin(t * 6) * 2, 18, '#ffe14d');
      if (fl & 1) escrever('💫', c[0], c[1] - 22, 18);
    }
    // efeitos 2D em coordenadas do mundo
    efeitos = efeitos.filter(f => agora - f.em < f.dura);
    for (const f of efeitos) { const q = (agora - f.em) / f.dura, c = px3(X(f.s, f.t), 40, -f.s); ctx.globalAlpha = 1 - q * q; escrever(f.texto, c[0], c[1] - q * 50, f.tam, f.cor); }
    ctx.globalAlpha = 1;
    const vv = eu0 ? eu0.v : 0; if (vv > 240) { const q = Math.min(1, (vv - 240) / 320); ctx.strokeStyle = `rgba(255,255,255,${.28 * q})`; ctx.lineWidth = 2; for (let i = 0; i < 20; i++) { const a = (i * 2.399 + Math.floor(t * 14) * 1.7) % 6.283, r0 = Math.min(cw, ch) * (.4 + ((i * 37) % 10) / 55), r1 = r0 * (1.3 + q * .4); ctx.beginPath(); ctx.moveTo(cw / 2 + Math.cos(a) * r0 * 1.5, ch / 2 + Math.sin(a) * r0); ctx.lineTo(cw / 2 + Math.cos(a) * r1 * 1.5, ch / 2 + Math.sin(a) * r1); ctx.stroke(); } } // faixas de velocidade
    // faixa de cima: país atual, km, posição
    const p = pais(eu0 ? eu0.s : 0), meuLugar = meu ? meu.lugar : 0, total = e.g.length;
    ctx.fillStyle = '#000b'; ctx.beginPath(); ctx.roundRect(cw / 2 - 170, 6, 340, 58, 16); ctx.fill();
    escrever(`${p.bandeira} ${p.nome}`, cw / 2, 30, 24, '#fff', 320);
    const ve = info.veiculos[meu ? meu.veic : 0], prox = info.veiculos[(meu ? meu.veic : 0) + 1];
    escrever(`${eu0 ? km(eu0.s) : 0} km de ${KM_TOTAL()} · ${meuLugar}º de ${total} · ${ve.em} ${ve.nome}`, cw / 2, 53, 13, '#cfe8ff', 330);
    // barra da volta, dividida em países, com um ponto por corredor
    const bw = Math.min(cw - 24, 520), bx = cw / 2 - bw / 2, by = 72;
    ctx.fillStyle = '#000a'; ctx.beginPath(); ctx.roundRect(bx - 4, by - 8, bw + 8, 18, 9); ctx.fill();
    info.paises.forEach(pp => { ctx.fillStyle = BIOMAS[pp.bioma].chao; ctx.fillRect(bx + bw * pp.ini / info.comprimento, by - 3, Math.max(1, bw * pp.len / info.comprimento - 1), 8); });
    for (const [id, s] of e.g.map(g => [g[0], g[1]])) { const j = info.jogadores.find(o => o.id === id); ctx.fillStyle = id === info.eu ? '#ffe14d' : (j ? j.cor : '#fff'); ctx.beginPath(); ctx.arc(bx + bw * Math.min(1, s / info.comprimento), by + 1, id === info.eu ? 6 : 4, 0, 7); ctx.fill(); ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5; ctx.stroke(); }
    if (meu && prox) { const w = Math.min(cw - 40, 260), x = cw / 2 - w / 2, y = ch - 62 - 66, q = Math.max(0, Math.min(1, (meu.pontos - ve.pts) / (prox.pts - ve.pts)));
      ctx.fillStyle = '#000b'; ctx.beginPath(); ctx.roundRect(x - 4, y - 4, w + 8, 14, 7); ctx.fill(); ctx.fillStyle = '#4fc3ff'; ctx.beginPath(); ctx.roundRect(x, y, Math.max(4, w * q), 6, 3); ctx.fill();
      escrever(`${prox.em} ${prox.nome} com ${prox.pts} pts (você tem ${meu.pontos})`, cw / 2, y - 6, 12, '#fff', w + 40); }
    if (info.modo === 'equipe' && e.eq) { // corrida das equipes: cada barra chega na meta quando a média do time cumpre metade da volta
      e.eq.forEach((m, k) => { const y = by + 16 + k * 14, q = Math.min(1, m / info.meta); ctx.fillStyle = '#000a'; ctx.beginPath(); ctx.roundRect(bx, y, bw, 10, 5); ctx.fill(); ctx.fillStyle = info.times[k].cor; ctx.beginPath(); ctx.roundRect(bx, y, Math.max(6, bw * q), 10, 5); ctx.fill(); ctx.font = '800 10px system-ui'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.fillText(info.times[k].nome + ' ' + Math.round(q * 100) + '%', bx + 6, y + 8); });
      const meuT = info.jogadores.find(o => o.id === info.eu)?.time; if (meuT >= 0) escrever('Você é do time ' + info.times[meuT].nome, cw / 2, by + 58, 13, info.times[meuT].cor);
    }
    // placar
    if (cw >= 700) {
      const pl = e.placar.slice().sort((a, b) => b[2] - a[2]), lh = 22;
      ctx.fillStyle = '#0009'; ctx.beginPath(); ctx.roundRect(cw - 188, 8, 180, 14 + lh * Math.min(8, pl.length), 12); ctx.fill();
      pl.slice(0, 8).forEach(([nome, c, pts, id], i) => { const y = 32 + i * lh; ctx.fillStyle = c; ctx.beginPath(); ctx.arc(cw - 174, y - 5, 5, 0, 7); ctx.fill(); ctx.textAlign = 'left'; ctx.fillStyle = id === info.eu ? '#ffe14d' : '#fff'; ctx.font = '700 13px system-ui'; ctx.fillText(nome, cw - 162, y, 90); ctx.textAlign = 'right'; ctx.fillText(pts, cw - 16, y); });
    }
    // velocímetro, aviso de curva e de paredão
    if (meu && eu0) {
      const w = Math.min(cw - 40, 260), x = cw / 2 - w / 2, y = ch - 62 - 44, vm = info.veiculos[meu.veic].vmax, q = Math.min(1, eu0.v / vm);
      ctx.fillStyle = '#000b'; ctx.beginPath(); ctx.roundRect(x - 4, y - 4, w + 8, 18, 9); ctx.fill();
      ctx.fillStyle = q < .7 ? '#3ddc68' : q < .92 ? '#ffc21a' : '#ff8a3a'; ctx.beginPath(); ctx.roundRect(x, y, Math.max(4, w * q), 10, 5); ctx.fill();
      escrever(`${Math.round(eu0.v * .6)} km/h`, cw / 2, y - 8, 13, '#fff');
      const fc = s => info.kCurva * CK(s) * eu0.v * eu0.v; let fm = 0; for (const m of [0, .35, .7, 1.1]) { const f1 = fc(eu0.s + eu0.v * m); if (Math.abs(f1) > Math.abs(fm)) fm = f1; }
      if (Math.abs(fm) > 90) { const forte = Math.abs(fm) > 190; ctx.globalAlpha = forte ? .75 + .25 * Math.sin(t * 14) : .9; escrever(`${fm > 0 ? '▶▶' : '◀◀'} CURVA${forte ? ' FORTE: FREIE (S)' : ''} ${fm > 0 ? '▶▶' : '◀◀'}`, cw / 2, ch * .3, forte ? 30 : 24, forte ? '#ff5a4a' : '#ffd23f', cw - 20); ctx.globalAlpha = 1; }
      const w2 = info.paredoes.find(w => w > eu0.s - 30);
      if (meu.veic === 6 && w2 !== undefined && w2 - eu0.s < 1600 && w2 - eu0.s > -30) { const alt = estado.g.find(g => g[0] === info.eu)?.[7] || 0, ok = alt >= info.altParede + 10; ctx.globalAlpha = ok ? 1 : .75 + .25 * Math.sin(t * 14); escrever(ok ? '✅ Altura boa!' : '⬆ PAREDÃO! Segure ESPAÇO para subir', cw / 2, ch * .3, 28, ok ? '#7bd88f' : '#ff5a4a', cw - 20); ctx.globalAlpha = 1; }
    }
    if (meu) { const d = meu.pontos - ultimosPts; if (d > 0 && ultimosPts >= 0 && eu0) efeitos.push({ s: eu0.s, t: eu0.t, texto: '+' + d, tam: 24, cor: '#7bd88f', em: agora, dura: 900 }); ultimosPts = meu.pontos; }
    if (meu && eu0) { const ft = estado.g.find(g => g[0] === info.eu); if (ft) { const b = []; if (ft[4] & 16) b.push('🛡️ Escudo'); if (ft[4] & 32) b.push('🚀 Turbo'); if (b.length) escrever(b.join('  '), cw / 2, ch - 62 - 82, 16, '#ffe14d'); } }
    if (ajuda || e.fase === 'prep') painelPontos(cw, ch);
    if (e.fase === 'prep') escrever(Math.ceil(e.prep) || 'JÁ!', cw / 2, ch / 2 - 40, 90, '#ffe14d');
    if (e.fase === 'prep' || e.tempo > 593) escrever(toque ? 'Arraste para os lados · ⏩ acelera · 🛑 freia · 🦘 pula · ✋ soco' : 'A/D dirigem · W acelera · S freia · Espaço pula (jato: segure para subir) · clique soco · botão direito/Q voadeira · H: pontos', cw / 2, ch / 2 + 20, Math.min(18, cw / 30), '#fff', cw - 20);
    if (meu && meu.fim) escrever(`🏁 Você chegou em ${meu.lugar}º! (${meu.fim} s)`, cw / 2, ch / 2 - 20, 34, '#7bd88f', cw - 20);
    avisos = avisos.filter(a => a.ate > agora);
    avisos.slice(-3).forEach((a, i) => escrever(a.texto, cw / 2, 126 + i * 26, Math.min(20, cw / 24), '#ffe14d', cw - 20));
    if (toque || celular) {
      if (stick.id !== null) { ctx.strokeStyle = '#ffffff66'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cw * .2, ch - 140, 55, 0, 7); ctx.stroke(); ctx.fillStyle = '#ffffff66'; ctx.beginPath(); ctx.arc(cw * .2 + stick.mx * 55, ch - 140, 24, 0, 7); ctx.fill(); }
      const b = posBotoes(); for (const n in b) { const q = b[n]; ctx.fillStyle = teclas[n] ? '#ffe14dcc' : '#00000088'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 7); ctx.fill(); ctx.stroke(); ctx.font = `${q.r * .9}px system-ui`; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText(q.em, q.x, q.y + q.r * .3); }
    }
  }

  function parar() {
    ativo = false; clearInterval(timer);
    Object.keys(teclas).forEach(k => teclas[k] = false); stick.id = null; stick.mx = 0;
    tela.style.display = 'none'; $('mudo').hidden = true;
    if (R) { R.ren.dispose(); R.ren.forceContextLoss(); R.canvas.remove(); R = null; P3.clear(); }
  }

  jogos.mundo = {
    iniciar() {
      if (ativo) return;
      ativo = true; pegas = new Set(); ajuda = false; ultimosPts = 0; info = null; estado = null; suaves = new Map(); efeitos = []; avisos = []; meuFim = null;
      tela.style.display = 'block'; $('mudo').hidden = false; antes = performance.now(); M3.carregar();
      timer = setInterval(() => {
        const mx = stick.id !== null ? stick.mx : (teclas.d ? 1 : 0) - (teclas.a ? 1 : 0);
        enviar({ t: 'input', mx: +mx.toFixed(2), pega: teclas.pega, freio: teclas.freio, tiro: teclas.tiro, pulo: teclas.pulo, voa: teclas.voa });
      }, 1000 / 30);
      requestAnimationFrame(desenhar);
    },
    receber(m) {
      const agora = performance.now();
      if (m.t === 'rodada') { info = m; }
      else if (m.t === 'estado') {
        estado = m;
        for (const ev of m.ev) {
          const quem = id => suaves.get(id);
          if (ev[0] === 'soco') { const v = quem(ev[2]); if (v) efeitos.push({ s: v.s, t: v.t, texto: '💥', tam: 34, cor: '#ffd23f', em: agora, dura: 700 }); S.escudo?.(); }
          else if (ev[0] === 'tropeco') { if (ev[1] === info?.eu && R) R.treme = 1; const v = quem(ev[1]); if (v && ev[1] === info?.eu) efeitos.push({ s: v.s, t: v.t, texto: 'ops!', tam: 22, cor: '#ffb4a2', em: agora, dura: 700 }); }
          else if (ev[0] === 'pais' && ev[1] === info?.eu && info) { const p = info.paises[ev[2]]; avisos.push({ texto: `${p.bandeira} ${p.nome}! Você cruzou em ${ev[3]}º`, ate: agora + 3500 }); S.poder?.(); }
          else if (ev[0] === 'veic' && ev[1] === info?.eu && info) { const v = info.veiculos[ev[2]]; avisos.push({ texto: `${v.em} Novo veículo: ${v.nome}!`, ate: agora + 3500 }); S.poder?.(); }
          else if (ev[0] === 'caixa') { const it = info.itens[ev[3]]; if (ev[1] === info?.eu) { pegas.add(ev[2]); avisos.push({ texto: `${it.em} ${it.nome}!`, ate: agora + 2500 }); S.poder?.(); } else if (!suaves.get(info.eu) || Math.abs(info.caixas[ev[2]][0] - suaves.get(info.eu).s) < 300) { const q = quem(ev[1]); if (q) efeitos.push({ s: q.s, t: q.t, texto: it.em, tam: 26, cor: '#fff', em: agora, dura: 900 }); } }
          else if (ev[0] === 'foguete') { const v = quem(ev[2]); if (v) efeitos.push({ s: v.s, t: v.t, texto: '🎯💥', tam: 34, cor: '#ff8a3a', em: agora, dura: 900 }); if (ev[2] === info?.eu) avisos.push({ texto: '🎯 Acertado por um míssil!', ate: agora + 2500 }); }
          else if (ev[0] === 'parede') { const v = quem(ev[1]); if (v) efeitos.push({ s: v.s, t: v.t, texto: '💥', tam: 40, cor: '#ff8a3a', em: agora, dura: 800 }); if (ev[1] === info?.eu) { if (R) R.treme = 1.5; avisos.push({ texto: '💥 Paredão! Segure ESPAÇO antes para subir', ate: agora + 2500 }); } }
          else if (ev[0] === 'raspa') { const v = quem(ev[1]); if (v) efeitos.push({ s: v.s, t: v.t, texto: '✨', tam: 26, cor: '#ffd23f', em: agora, dura: 450 }); if (ev[1] === info?.eu && R) R.treme = Math.max(R.treme || 0, .6); }
          else if (ev[0] === 'chegou' && ev[1] === info?.eu) { S.campeao?.(); }
        }
      } else if (m.t === 'fim') {
        parar();
        $('resTitulo').textContent = m.equipe ? `Equipe ${m.equipe.nome} venceu!` : 'Fim da corrida';
        $('resLista').replaceChildren();
        if (m.equipe) item($('resLista'), `${m.equipe.nome} ${Math.round(m.equipe.medias[m.equipe.vencedor] / .5 * 100)}% da meta · +10 pts para cada um da equipe`, m.equipe.cor);
        m.jogadores.sort((a, b) => b.pontos - a.pontos).forEach((j, i) => item($('resLista'), `${['🥇', '🥈', '🥉'][i] || `${i + 1}º`} ${j.nome}${m.equipe ? ` (${j.time ? 'Vermelho' : 'Azul'})` : ''}: ${j.pontos} pts${j.tempo ? ` (${j.tempo} s)` : ''}`, j.cor));
        $('oficina').hidden = true; $('voltar').hidden = false; mostrar('resultado'); S.campeao?.();
      }
    },
  };

  // capa do jogo no menu
  const c = $('arteMundo').getContext('2d');
  const gr = c.createLinearGradient(0, 0, 0, 240); gr.addColorStop(0, '#79c8ff'); gr.addColorStop(.6, '#cfeaff'); gr.addColorStop(.6, '#5fae57'); gr.addColorStop(1, '#3d8a3f'); c.fillStyle = gr; c.fillRect(0, 0, 480, 240);
  c.fillStyle = '#8f949c'; c.beginPath(); c.moveTo(0, 144); [[60, 96], [110, 130], [170, 80], [240, 140], [300, 100], [370, 135], [430, 90], [480, 130], [480, 144]].forEach(([x, y]) => c.lineTo(x, y)); c.fill();
  c.fillStyle = '#d8c08c'; c.beginPath(); c.moveTo(200, 144); c.lineTo(280, 144); c.lineTo(420, 240); c.lineTo(60, 240); c.fill();
  c.font = '54px system-ui'; c.textAlign = 'center'; c.fillText('🌍', 240, 80); c.font = '40px system-ui'; [[150, 214, '🏃'], [230, 190, '🏃'], [312, 220, '🏃']].forEach(([x, y, e]) => c.fillText(e, x, y)); c.font = '26px system-ui'; c.fillText('🇧🇷  🇦🇷  🇨🇱', 240, 130);
})();
