// Cliente da Bola Queimada: só envia teclas e desenha o que o servidor manda.
(() => {
  const CORES = ['#2f6fed', '#e0393e'];
  const nomeTime = i => (sala?.nomesTimes || ['Azul', 'Vermelho'])[i];
  const PODERES = {
    fogo:   { icone: '🔥', nome: 'Bola de fogo', desc: 'seu próximo arremesso não dá para agarrar' },
    tripla: { icone: '🎯', nome: 'Bola tripla', desc: 'seu próximo arremesso sai em três' },
    escudo: { icone: '🛡️', nome: 'Escudo', desc: 'segura uma queimada' },
    turbo:  { icone: '⚡', nome: 'Turbo', desc: 'você corre mais' },
  };
  const teclas = { w: false, a: false, s: false, d: false, pulo: false, tiro: false };
  let camModo = 0; // 0 normal, 1 alta, 2 primeira pessoa (C troca); Shift pula
  const mudarCamera = () => { camModo = (camModo + 1) % (toque || celular ? 2 : 3); if (camModo === 2) tela.requestPointerLock?.(); else document.exitPointerLock?.(); };
  addEventListener('keydown', e => { if (ativo && !e.repeat && e.code === 'KeyC') mudarCamera(); });
  const mouse = { x: 0, y: 0 };
  let cliqueRapido = false, agarrar = false; // toques curtos não podem se perder entre um envio e outro
  let final = null; // puxada solta: vai em alguns envios para não se perder
  let efeitos = [], tremor = 0, antes = 0, cache = null;
  let estado = null, avisos = [], destaque = null, ativo = false, ang = 0, timer = null, toque = false, posicoes = {};

  const MAPA = { ShiftLeft: 'pulo', ShiftRight: 'pulo', KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd' };
  const tecla = v => e => {
    if (!ativo) return;
    if (MAPA[e.code]) { teclas[MAPA[e.code]] = v; e.preventDefault(); }
    if (e.code === 'Space') { if (v && !e.repeat) agarrar = true; e.preventDefault(); }
  };
  addEventListener('keydown', tecla(true));
  addEventListener('keyup', tecla(false));
  addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; if (ativo && camModo === 2 && document.pointerLockElement === tela) ang += e.movementX * .003; }); // 1ª pessoa: o mouse gira o corpo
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

  // a quadra não muda: é desenhada uma vez numa imagem e depois só copiada
  function pintarQuadra() {
    const { w, h, fundo } = arena, meio = w / 2, M = 40;
    cache = document.createElement('canvas'); cache.width = w + 2 * M; cache.height = h + 2 * M;
    const c = cache.getContext('2d');
    c.translate(M, M);
    c.fillStyle = '#241710'; c.fillRect(-M, -M, w + 2 * M, h + 2 * M);
    for (let i = 0; i < 90; i++) { // torcida ao redor, só cabeças
      const lado = i % 4, t = (i * 0.618 % 1), cor = ['#e8b89a', '#c68642', '#8d5524', '#f1c27d', '#ffdbac'][i % 5];
      c.fillStyle = cor; c.beginPath();
      c.arc(lado < 2 ? t * w : (lado === 2 ? -20 : w + 20), lado < 2 ? (lado ? h + 20 : -20) : t * h, 9, 0, 7); c.fill();
    }
    const madeira = c.createLinearGradient(0, 0, 0, h);
    madeira.addColorStop(0, '#d9a15e'); madeira.addColorStop(.5, '#c98a4b'); madeira.addColorStop(1, '#b97a3d');
    c.fillStyle = madeira; c.fillRect(0, 0, w, h);
    for (let y = 0, i = 0; y < h; y += 56, i++) { // tábuas com emendas desencontradas
      c.fillStyle = i % 2 ? '#00000010' : '#ffffff0a'; c.fillRect(0, y, w, 56);
      c.fillStyle = '#0000001f'; c.fillRect(0, y, w, 2);
      for (let x = (i * 211) % 330; x < w; x += 330) c.fillRect(x, y, 2, 56);
    }
    c.fillStyle = '#2f6fed2a'; c.fillRect(fundo, 0, meio - fundo, h);
    c.fillStyle = '#e0393e2a'; c.fillRect(meio, 0, meio - fundo, h);
    for (const [x, cor] of [[0, '#e0393e'], [w - fundo, '#2f6fed']]) { // cemitérios listrados
      c.fillStyle = cor + '55'; c.fillRect(x, 0, fundo, h);
      c.save(); c.beginPath(); c.rect(x, 0, fundo, h); c.clip();
      c.strokeStyle = cor + '44'; c.lineWidth = 10;
      for (let k = -h; k < fundo + h; k += 36) { c.beginPath(); c.moveTo(x + k, 0); c.lineTo(x + k + h, h); c.stroke(); }
      c.restore();
      c.save(); c.translate(x + fundo / 2, h / 2); c.rotate(-Math.PI / 2);
      c.fillStyle = '#ffffffaa'; c.font = 'bold 34px system-ui'; c.textAlign = 'center'; c.fillText('💀 CEMITÉRIO', 0, 10, h * .6); c.restore();
    }
    c.strokeStyle = '#fff'; c.lineWidth = 6; c.lineJoin = 'round'; c.shadowColor = '#0006'; c.shadowBlur = 4;
    c.strokeRect(3, 3, w - 6, h - 6);
    for (const x of [fundo, meio, w - fundo]) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    c.beginPath(); c.arc(meio, h / 2, 90, 0, 7); c.stroke();
    c.shadowBlur = 0;
    c.fillStyle = '#ffd60a'; c.beginPath(); c.arc(meio, h / 2, 14, 0, 7); c.fill(); // marca do meio
    const luz = c.createRadialGradient(meio, h / 2, h * .3, meio, h / 2, w * .62); // bordas mais escuras
    luz.addColorStop(0, '#0000'); luz.addColorStop(1, '#00000055');
    c.fillStyle = luz; c.fillRect(0, 0, w, h);
  }
  const quadra = () => { if (!cache) pintarQuadra(); ctx.drawImage(cache, -40, -40); };

  // ---------- efeitos ----------
  const popup = (x, y, texto, cor, tam = 24) => efeitos.push({ k: 'texto', x, y, texto, cor, tam, em: performance.now(), dura: 900 });
  const onda = (x, y, cor, r = 70) => efeitos.push({ k: 'onda', x, y, cor, r, em: performance.now(), dura: 450 });
  function fagulhas(x, y, cores, n, v) {
    const em = performance.now();
    for (let i = 0; i < n; i++) { const a = Math.random() * 7, f = v * (.3 + Math.random()); efeitos.push({ k: 'p', x, y, vx: Math.cos(a) * f, vy: Math.sin(a) * f, cor: cores[i % cores.length], r: 3 + Math.random() * 4, em, dura: 450 + Math.random() * 400 }); }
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
    escrever(`Rodada ${estado.rodada} · você é do time ${nomeTime(meu.time)}`, W / 2, topo + 100, 18, meu.time ? '#ff8a8e' : '#8cb4ff', largo - 20);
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

  // ---------- visão em 3D (base em m3d.js): quadra de madeira, jogadores e bolas em 3D; marcas e efeitos por cima ----------
  let R = null, P3 = new Map(), bolas3 = [];
  const PELE = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'], CABELO = ['#2b1b0e', '#6b4423', '#d9a441', '#151515', '#b5651d', '#cfcfcf'];
  const px3 = (x, h, z) => R ? M3.proj(R, x, h, z) : [1e9, 1e9, 0];
  const anel3 = (x, z, r) => M3.anel(R, ctx, x, z, r);

  function montar3d() {
    const { w, h } = arena, M = 40, cena = R.cena;
    if (!cache) pintarQuadra();
    const piso = new THREE.Mesh(new THREE.PlaneGeometry(w + 2 * M, h + 2 * M), new THREE.MeshLambertMaterial({ map: Object.assign(new THREE.CanvasTexture(cache), { anisotropy: 4 }) }));
    piso.rotation.x = -Math.PI / 2; piso.position.set(w / 2, 0, h / 2); piso.receiveShadow = true; cena.add(piso);
    const caixas = [], K = (x, y, ww, d, alt, cor) => caixas.push({ x: x + ww / 2, y: alt / 2, z: y + d / 2, w: ww, h: alt, d, cor });
    K(-M, -M - 8, w + 2 * M, 8, 22, '#3a2a1c'); K(-M, h + M, w + 2 * M, 8, 22, '#3a2a1c'); K(-M - 8, -M, 8, h + 2 * M, 22, '#3a2a1c'); K(w + M, -M, 8, h + 2 * M, 22, '#3a2a1c'); // grade baixa em volta
    // traves de cada cemitério ficam só na textura; aqui as redes de proteção da torcida
    M3.fundir(cena, caixas);
    R.montado = true;
  }
  function boneco3d(j) {
    const { mat, G } = M3, P = M3.boneco({ camisa: CORES[j.time], calca: '#1c1c28', pele: PELE[j.id % 5], cabelo: CABELO[j.id % 6], acess: 0 });
    const f = new THREE.Mesh(G('faixa', () => new THREE.TorusGeometry(7.4, 1.1, 6, 16)), mat('#ffffff')); f.rotation.x = Math.PI / 2; f.position.y = 2.2; P.cabeca.add(f);
    P.escudo = new THREE.Mesh(G('escudoq', () => new THREE.SphereGeometry(27, 16, 12)), M3.basico('#7fd4ff', { transparent: true, opacity: .28, depthWrite: false })); P.escudo.position.y = 24; P.escudo.visible = false; P.raiz.add(P.escudo);
    P.s = { mov: false, ph: Math.random() * 6, fx: 0, fy: 1 };
    return P;
  }
  function atualizar3d(meu, dt, t, agora) {
    const { cam } = R, W = tela.width, H = tela.height;
    M3.quadro(R, dt);
    const z = Math.max(.75, Math.min(1.3, H / 700, W / 1000)); // telas pequenas afastam a câmera
    const sx = tremor > 0 ? (Math.random() - .5) * tremor : 0, sz = tremor > 0 ? (Math.random() - .5) * tremor : 0; tremor = Math.max(0, tremor - dt * 50);
    const tx = Math.max(0, Math.min(arena.w, meu.x)), tz = Math.max(0, Math.min(arena.h, meu.y));
    R.alvo.x += (tx - R.alvo.x) * Math.min(1, dt * 8); R.alvo.z += (tz - R.alvo.z) * Math.min(1, dt * 8);
    const fps = camModo === 2, fov = fps ? 72 : 48, eu_ = estado.jogadores.find(j => j.id === eu), alt = (eu_?.pz || 0) * 32;
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    if (fps && eu_) { cam.position.set(eu_.x + sx * .3, 42 + alt, eu_.y + sz * .3); cam.lookAt(eu_.x + Math.cos(ang) * 100, 36 + alt, eu_.y + Math.sin(ang) * 100); }
    else if (camModo === 1) { cam.position.set(R.alvo.x + sx * .3, 680 / z, R.alvo.z + 230 / z + sz * .3); cam.lookAt(R.alvo.x, 0, R.alvo.z); }
    else { cam.position.set(R.alvo.x + sx * .3, 420 / z, R.alvo.z + 320 / z + sz * .3); cam.lookAt(R.alvo.x, 0, R.alvo.z); }
    cam.updateMatrixWorld();
    R.sol.position.set(R.alvo.x - 250, 560, R.alvo.z - 220); R.sol.target.position.set(R.alvo.x, 0, R.alvo.z + 40); R.sol.target.updateMatrixWorld();
    const vivos = new Set(), bolasDesenho = [];
    for (const j of estado.jogadores) {
      vivos.add(j.id);
      let P = P3.get(j.id); if (!P) { P = boneco3d(j); P3.set(j.id, P); R.cena.add(P.raiz); }
      const p = posicoes[j.id] ||= { x: j.x, y: j.y, andou: 0 };
      if (p.x !== j.x || p.y !== j.y) Object.assign(p, { x: j.x, y: j.y, andou: agora });
      const mira = j.id === eu ? ang : j.ang, s = P.s;
      s.mov = agora - p.andou < 120; if (s.mov) s.ph += dt * 11; s.fx = Math.cos(mira); s.fy = Math.sin(mira);
      M3.andar(P, j.x, j.y, s, dt, t, j.id);
      P.raiz.visible = !(fps && j.id === eu); P.raiz.position.y = (j.pz || 0) * 32; // pulo
      if (j.mao) { P.braD.rotation.x = -1.3; P.braE.rotation.x = -1.3; P.braE.rotation.y = .5; P.braD.rotation.y = -.5; bolasDesenho.push([j.x + Math.cos(mira) * 15, j.y + Math.sin(mira) * 15, j.prox === 'fogo' ? 1 : 0, 0, 1]); }
      else if (j.carga > 0) { P.braD.rotation.x = -2.6 * Math.min(1, j.carga + .3); }
      if (j.agarra) { P.braD.rotation.x = -1.6; P.braE.rotation.x = -1.6; }
      P.corpo.rotation.x = j.fora ? .3 : 0;
      P.escudo.visible = !!j.escudo;
    }
    for (const [id, P] of P3) if (!vivos.has(id)) { R.cena.remove(P.raiz); P3.delete(id); }
    // bolas: soltas (estado.bolas) e nas mãos
    const todas = estado.bolas.map(([x, y, viva, , fogo]) => [x, y, fogo, viva ? 1 : 0, 0]).concat(bolasDesenho);
    while (bolas3.length < todas.length) { const m = new THREE.Mesh(M3.G('bolaq', () => new THREE.SphereGeometry(1, 12, 10)), M3.mat('#ffd60a')); m.castShadow = true; R.cena.add(m); bolas3.push(m); }
    bolas3.forEach((m, i) => {
      const d = todas[i]; m.visible = !!d; if (!d) return;
      const quente = d[2] && d[2] !== 2; m.material = M3.mat(d[2] === 2 ? '#ff2d2d' : quente ? '#ff5a1f' : d[3] || d[4] ? '#ffd60a' : '#c9a23a');
      m.scale.setScalar(12); m.position.set(d[0], d[4] ? 27 : 12 + (d[3] ? 10 + Math.sin(t * 9 + d[0]) * 3 : 0), d[1]);
    });
    R.ren.render(R.cena, cam);
  }
  function desenharEfeitos(agora, dt) { // por cima do 3D
    efeitos = efeitos.filter(e => agora - e.em < e.dura);
    const pu = M3.escala(R, R.alvo.x, R.alvo.z);
    for (const e of efeitos) {
      const t = (agora - e.em) / e.dura; ctx.globalAlpha = 1 - t * t;
      if (e.k === 'p') { e.x += e.vx * dt; e.y += e.vy * dt; e.vx *= .96; e.vy *= .96; const c = px3(e.x, 18 + t * 20, e.y); ctx.fillStyle = e.cor; ctx.beginPath(); ctx.arc(c[0], c[1], Math.max(1, e.r * (1 - t * .5) * pu), 0, 7); ctx.fill(); }
      else if (e.k === 'onda') { ctx.strokeStyle = e.cor; ctx.lineWidth = 6 * (1 - t); anel3(e.x, e.y, 10 + e.r * t); ctx.stroke(); }
      else { const c = px3(e.x, 50, e.y); escrever(e.texto, c[0], c[1] - t * 60, e.tam * (1 + (1 - t) * .3), e.cor); }
    }
    ctx.globalAlpha = 1;
  }

  function desenhar() {
    if (!ativo) return;
    requestAnimationFrame(desenhar);
    const W = tela.width, H = tela.height;
    ctx.clearRect(0, 0, W, H);
    const fundoTxt = txt => { ctx.fillStyle = '#1b1410'; ctx.fillRect(0, 0, W, H); escrever(txt, W / 2, H / 2, 28); };
    if (!window.THREE) return fundoTxt('Carregando 3D…');
    if (!R) { try { R = M3.criar(tela, { fundo: '#1b1410', cx: arena.w / 2, cz: arena.h / 2, sw: 640, sd: 480 }); R.alvo = new THREE.Vector3(arena.w / 2, 0, arena.h / 2); } catch (e) { ativo = false; alert('Seu navegador não conseguiu ligar o 3D (WebGL).'); return; } }
    R.canvas.style.display = 'block';
    const meu = estado?.jogadores.find(j => j.id === eu);
    if (!meu) return fundoTxt('Conectando…');
    if (!R.montado) montar3d();
    const agora = performance.now(), tempo = agora / 1000, dt = Math.min(.05, (agora - antes) / 1000 || 0); antes = agora;
    if (!toque && camModo !== 2) { const f = M3.chao(R, mouse.x, mouse.y); if (f) ang = Math.atan2(f[1] - meu.y, f[0] - meu.x); } // usa a câmera do quadro anterior
    window.centroJogador = px3(meu.x, 0, meu.y).slice(0, 2); // o controle mira a partir do jogador
    const puxada = estilingue.ler() || final;
    if (puxada) ang = puxada.ang;
    atualizar3d(meu, dt, tempo, agora);
    const pu = M3.escala(R, meu.x, meu.y);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    estado.itens.forEach(([x, y, tipo]) => { const sobe = 16 + Math.sin(tempo * 4 + x) * 3, c = px3(x, sobe, y), r = (20 + Math.sin(tempo * 6) * 2) * pu; ctx.fillStyle = '#ffe66d55'; ctx.beginPath(); ctx.arc(c[0], c[1], r * 1.25, 0, 7); ctx.fill(); ctx.fillStyle = '#fff8dc'; ctx.strokeStyle = '#14170f'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(c[0], c[1], r, 0, 7); ctx.fill(); ctx.stroke(); ctx.font = `${Math.round(r * 1.2)}px system-ui`; ctx.fillStyle = '#000'; ctx.fillText(PODERES[tipo].icone, c[0], c[1] + 1); });
    ctx.textBaseline = 'alphabetic';
    for (const j of estado.jogadores) {
      const mira = j.id === eu ? ang : j.ang, c = px3(j.x, 62, j.y);
      if (j.id === eu && camModo !== 2) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; anel3(j.x, j.y, 27); ctx.stroke(); }
      if (j.agarra) { ctx.strokeStyle = '#7dff9b'; ctx.lineWidth = 6; anel3(j.x, j.y, 32); ctx.stroke(); }
      if (j.mao && j.mao < 1.5) escrever(Math.ceil(j.mao), c[0] + 30 * pu, c[1] + 20 * pu, 18, '#ffd60a');
      if (j.carga > 0) { // força do arremesso
        const b = px3(j.x, 0, j.y), lw = 44 * Math.max(.8, pu);
        ctx.fillStyle = '#000a'; ctx.fillRect(b[0] - lw / 2, b[1] + 16, lw, 8);
        ctx.fillStyle = j.carga >= 1 ? '#ff5a4f' : '#ffd60a'; ctx.fillRect(b[0] - lw / 2 + 1, b[1] + 17, (lw - 2) * Math.min(1, j.carga), 6);
        if (j.carga >= 1 && j.id === eu) escrever('FORTE!', b[0], b[1] + 42, 14, '#ff5a4f');
        if (j.id === eu && camModo !== 2) { const a = px3(j.x + Math.cos(mira) * 36, 20, j.y + Math.sin(mira) * 36), d = px3(j.x + Math.cos(mira) * (150 + 450 * j.carga), 20, j.y + Math.sin(mira) * (150 + 450 * j.carga)); ctx.setLineDash([8, 8]); ctx.strokeStyle = '#fff7'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(d[0], d[1]); ctx.stroke(); ctx.setLineDash([]); }
      }
      const nome = (j.prox ? PODERES[j.prox].icone : '') + (j.turbo ? '⚡' : '') + j.nome;
      ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'center';
      const largo = ctx.measureText(nome).width + 12;
      ctx.fillStyle = CORES[j.time] + 'cc'; ctx.beginPath(); ctx.roundRect(c[0] - largo / 2, c[1] - 16, largo, 20, 10); ctx.fill();
      ctx.fillStyle = j.id === eu ? '#ffe14d' : '#fff'; ctx.fillText(nome, c[0], c[1] - 1);
    }
    desenharEfeitos(agora, dt);

    const vivos = t => estado.jogadores.filter(j => j.time === t && !j.fora).length;
    const t = Math.ceil(estado.tempo);
    ctx.fillStyle = '#000b'; ctx.beginPath(); ctx.roundRect(W / 2 - 170, 8, 340, 54, 14); ctx.fill();
    ctx.fillStyle = CORES[0]; ctx.fillRect(W / 2 - 170, 14, 5, 42); ctx.fillStyle = CORES[1]; ctx.fillRect(W / 2 + 165, 14, 5, 42);
    escrever(`${estado.placar[0]}  x  ${estado.placar[1]}`, W / 2, 34, 24);
    escrever(`rodadas · ${t / 60 | 0}:${String(t % 60).padStart(2, '0')}`, W / 2, 55, 13);
    if (camModo === 2) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(W / 2 - 10, H / 2); ctx.lineTo(W / 2 + 10, H / 2); ctx.moveTo(W / 2, H / 2 - 10); ctx.lineTo(W / 2, H / 2 + 10); ctx.stroke(); }
    if (!toque && !celular) { ctx.font = '12px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffffffaa'; ctx.fillText(`C: câmera (${['normal', 'alta', '1ª pessoa'][camModo]}) · Shift: pular`, W / 2, H - 76); }
    escrever('Queime todos da outra quadra. No fim do tempo, vence quem tiver mais gente.', W / 2, 104, 13, '#fff', W - 20);
    [0, 1].forEach(time => { // uma bolinha por jogador: cheia = em quadra, vazia = no cemitério
      const gente = estado.jogadores.filter(j => j.time === time).slice(0, 10), x0 = time ? W / 2 + 160 - gente.length * 13 : W / 2 - 160;
      ctx.textAlign = time ? 'right' : 'left';
      gente.forEach((j, i) => { ctx.beginPath(); ctx.arc(x0 + (time ? i * 13 + 6 : i * 13 + 6), 78, 5, 0, 7); ctx.fillStyle = j.fora ? '#0000' : CORES[time]; ctx.strokeStyle = CORES[time]; ctx.lineWidth = 2; ctx.fill(); ctx.stroke(); });
    });
    escrever(`${nomeTime(0)} · ${vivos(0)}`, W / 2 - 112, 42, 18, '#8cb4ff');
    escrever(`${vivos(1)} · ${nomeTime(1)}`, W / 2 + 108, 42, 18, '#ff8a8e');
    avisos = avisos.filter(a => a.ate > agora);
    ctx.textAlign = 'left'; ctx.font = 'bold 14px system-ui'; ctx.fillStyle = '#fff';
    avisos.forEach((a, i) => ctx.fillText(a.texto, 12, 130 + i * 20));
    if (destaque && destaque.ate > agora) escrever(destaque.texto, W / 2, H * 0.24, Math.min(46, W / 16), destaque.cor, W - 20);
    if (meu.fora && estado.espera <= 0 && !estado.pausa) escrever('No cemitério: queime alguém para voltar!', W / 2, celular ? 86 : H - 70, 18, '#ffd60a', W - 20);
    estilingue.desenhar();
    if (celular || toque) desenharAnalogicos(W, H);
    if (estado.espera > 0) explicar(W, H);
    else if (estado.pausa > 0) escrever(estado.venceu === null ? 'Rodada empatada!' : `Time ${nomeTime(estado.venceu)} venceu a rodada!`, W / 2, H / 2, Math.min(44, W / 16), '#ffd60a', W - 20);
  }

  function parar() {
    ativo = false;
    delete analogicos.mover; delete analogicos.mirar;
    Object.keys(teclas).forEach(k => teclas[k] = false);
    estilingue.de = final = null;
    clearInterval(timer);
    camModo = 0; document.exitPointerLock?.();
    tela.style.display = 'none';
    if (R) { R.ren.dispose(); R.ren.forceContextLoss(); R.canvas.remove(); R = null; P3.clear(); bolas3 = []; cache = null; } // o 3D recomeça limpo
    $('agarra').style.display = 'none';
    $('mudo').hidden = true;
    S.trilha?.(false);
  }

  // primeira pessoa: W/S andam para onde você olha, A/D para os lados (o servidor só entende norte/sul/leste/oeste)
  function relativas() {
    const fx = Math.cos(ang), fy = Math.sin(ang), f = (teclas.w ? 1 : 0) - (teclas.s ? 1 : 0), r = (teclas.d ? 1 : 0) - (teclas.a ? 1 : 0);
    const vx = fx * f - fy * r, vy = fy * f + fx * r;
    return { w: vy < -.38, s: vy > .38, a: vx < -.38, d: vx > .38 };
  }

  jogos.queimada = {
    iniciar() {
      if (ativo) return;
      ativo = true; efeitos = []; tremor = 0; cache = null; estado = null; avisos = []; destaque = null; posicoes = {}; agarrar = cliqueRapido = false;
      tela.style.display = 'block'; M3.carregar();
      if (celular) $('agarra').style.display = 'block';
      $('mudo').hidden = false;
      S.trilha?.(true, 'quadra');
      timer = setInterval(() => {
        const puxada = estilingue.ler() || final;
        enviar({ t: 'input', ...teclas, ...(camModo === 2 ? relativas() : {}), tiro: teclas.tiro || cliqueRapido, pega: agarrar, ang, ...(puxada && { tiro: true, ang: puxada.ang, forca: puxada.forca }) });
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
          if (som === 'agarrou') { S.poder?.(); onda(x, y, '#7dff9b'); popup(x, y - 30, 'AGARROU!', '#7dff9b'); }
          else if (som === 'rebateu') { S.escudo?.(); onda(x, y, '#7fd4ff'); fagulhas(x, y, ['#7fd4ff', '#fff'], 8, 260); popup(x, y - 30, 'DEFENDEU!', '#7fd4ff'); }
          else { S.disparo?.(som === 'fogo' ? 'canhao' : 'bolha', volume); onda(x, y, som === 'fogo' ? '#ff7a00' : '#ffffffcc', 40); if (som === 'fogo') fagulhas(x, y, ['#ff7a00', '#ffd60a'], 10, 240); }
        }
      } else if (m.t === 'queimou') {
        const v = estado?.jogadores.find(j => j.id === m.emId);
        if (v) { fagulhas(v.x, v.y, [CORES[v.time], '#ff7a00', '#ffd60a', '#fff'], 28, 420); onda(v.x, v.y, '#ff7a00', 100); popup(v.x, v.y - 40, 'QUEIMOU!', '#ff6b3d', 30); if (m.emId === eu || m.deId === eu) tremor = m.emId === eu ? 18 : 8; }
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
        $('resTitulo').textContent = `${m.venceu === null ? 'Empate' : `Time ${nomeTime(m.venceu)} venceu`} · ${m.placar[0]} x ${m.placar[1]}`;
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
