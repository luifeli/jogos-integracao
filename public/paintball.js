// Cliente da Guerra de Tinta: só envia teclas e desenha o que o servidor manda.
(() => {
  const teclas = { w: false, a: false, s: false, d: false, pulo: false, tiro: false };
  let camModo = 0; // 0 normal, 1 alta, 2 primeira pessoa (C troca)
  const mudarCamera = () => { camModo = (camModo + 1) % (toque || celular ? 2 : 3); if (camModo === 2) tela.requestPointerLock?.(); else document.exitPointerLock?.(); };
  addEventListener('keydown', e => { if (ativo && !e.repeat && e.code === 'KeyC') mudarCamera(); });
  const mouse = { x: 0, y: 0 };
  let estado = null, manchas = [], abates = [], ativo = false, ang = 0, timer = null, grito = null, posicoes = {}, ursos = {}, avisoItem = null, contou = 0, final = null, granada = 0, explosoes = [], tremor = 0, antes = 0; // granada: envios que faltam do pulso de lançar
  const chao = document.createElement('canvas'); // cenário pronto, copiado a cada quadro

  const MAPA_TECLA = { Space: 'pulo', KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd' };
  const tecla = v => e => { if (ativo && MAPA_TECLA[e.code]) { teclas[MAPA_TECLA[e.code]] = v; e.preventDefault(); } };
  addEventListener('keydown', e => { if (ativo && !e.repeat && ['KeyG', 'KeyE', 'KeyQ'].includes(e.code)) granada = 4; });
  addEventListener('keydown', tecla(true));
  addEventListener('keyup', tecla(false));
  // o celular também dispara eventos de mouse; depois do primeiro toque eles são ignorados
  let toque = false;
  addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; if (ativo && camModo === 2 && document.pointerLockElement === tela) ang += e.movementX * .003; }); // 1ª pessoa: o mouse gira o corpo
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
  const distGranada = meu => { if (toque || camModo === 2) return 380; const f = R && M3.chao(R, mouse.x, mouse.y); return f ? Math.max(120, Math.min(560, Math.hypot(f[0] - meu.x, f[1] - meu.y))) : 300; };

  // ---------- visão em 3D (base em m3d.js): o campo vira chão + obstáculos com altura; jogadores e tiros são objetos 3D ----------
  let R = null, mcv = null, mtex = null, novas = [], P3 = new Map(), tiros3 = [], gran3 = [];
  const PELE = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'], CABELO = ['#2b1b0e', '#6b4423', '#d9a441', '#151515', '#b5651d', '#cfcfcf'];
  const px3 = (x, h, z) => R ? M3.proj(R, x, h, z) : [1e9, 1e9, 0];
  const elip = (x, z, r) => { const c = px3(x, 0, z), a = px3(x + r, 0, z), b = px3(x, 0, z + r); return [c[0], c[1], Math.abs(a[0] - c[0]) || 1, Math.abs(b[1] - c[1]) || 1]; };
  const anel3 = (x, z, r) => { const [cx, cy, rx, ry] = elip(x, z, r); ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, 7); };

  function montar3d() {
    const { mat } = M3, cena = R.cena, caixas = [];
    const piso = new THREE.Mesh(new THREE.PlaneGeometry(arena.w, arena.h), new THREE.MeshLambertMaterial({ map: Object.assign(new THREE.CanvasTexture(chao), { anisotropy: 4 }) }));
    piso.rotation.x = -Math.PI / 2; piso.position.set(arena.w / 2, 0, arena.h / 2); piso.receiveShadow = true; cena.add(piso);
    mcv = document.createElement('canvas'); mcv.width = arena.w / 2; mcv.height = arena.h / 2; mtex = new THREE.CanvasTexture(mcv);
    const pm = new THREE.Mesh(new THREE.PlaneGeometry(arena.w, arena.h), new THREE.MeshBasicMaterial({ map: mtex, transparent: true, depthWrite: false }));
    pm.rotation.x = -Math.PI / 2; pm.position.set(arena.w / 2, .4, arena.h / 2); pm.renderOrder = 2; cena.add(pm);
    const K = (x, y, w, d, alt, cor, topo) => caixas.push({ x: x + w / 2, y: alt / 2, z: y + d / 2, w, h: alt, d, cor, topo });
    paredes.forEach(([x, y, w, h]) => {
      if (Math.min(w, h) >= 120) K(x, y, w, h, 72, '#4e5a3a', '#7d8a5c'); // contêiner
      else if (Math.max(w, h) >= 240 || Math.max(w, h) === 180) K(x, y, w, h, 30, '#a8915d', '#c9b57e'); // sacos de areia
      else if (Math.max(w, h) === 160) K(x, y, w, h, 44, '#8d2f2a', '#b5453d'); // tambores
      else K(x, y, w, h, 42, '#a9713b', '#c99257'); // caixotes
    });
    const E = 14; K(-E, -E, arena.w + 2 * E, E, 34, '#2b2f23'); K(-E, arena.h, arena.w + 2 * E, E, 34, '#2b2f23'); K(-E, 0, E, arena.h, 34, '#2b2f23'); K(arena.w, 0, E, arena.h, 34, '#2b2f23'); // cerca
    M3.fundir(cena, caixas);
    R.montado = true;
  }
  function boneco3d(j) {
    const { mat, G } = M3, P = M3.boneco({ camisa: '#4b5335', calca: '#4b5335', pele: PELE[j.id % 5], cabelo: CABELO[j.id % 6], acess: 0 });
    const add = (pai, g, m, x, y, z) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; pai.add(o); return o; };
    add(P.corpo, G('colete', () => new THREE.BoxGeometry(15, 14, 10)), mat(j.cor), 0, 27, 0);
    add(P.cabeca, G('capacete', () => new THREE.SphereGeometry(8.4, 16, 12)), mat(j.cor), 0, .6, -.2);
    add(P.cabeca, G('visor', () => new THREE.BoxGeometry(11, 4.2, 4)), mat('#7fd4ff'), 0, .8, 6.4);
    add(P.corpo, G('tanque', () => new THREE.CylinderGeometry(2.6, 2.6, 12, 8)), mat('#8b929e'), 0, 29, -7.5);
    const arma = new THREE.Group(); arma.position.set(3, 29, 9); P.corpo.add(arma);
    add(arma, G('marcador', () => new THREE.BoxGeometry(3.4, 4.4, 16)), mat('#1b1d22'), 0, 0, 3); add(arma, G('cano', () => new THREE.BoxGeometry(2, 2, 12)), mat('#3a3d45'), 0, .4, 15); add(arma, G('carregador', () => new THREE.SphereGeometry(3.2, 8, 6)), mat('#e8e8e0'), 0, 4.4, 2);
    P.escudo = new THREE.Mesh(G('escudo', () => new THREE.SphereGeometry(27, 16, 12)), M3.basico('#7fd4ff', { transparent: true, opacity: .28, depthWrite: false })); P.escudo.position.y = 24; P.escudo.visible = false; P.raiz.add(P.escudo);
    P.s = { mov: false, ph: Math.random() * 6, fx: 0, fy: 1 };
    return P;
  }
  const esfera = (lista, n, cor, r, y) => { // objetos do tiro/granada reaproveitados a cada quadro
    while (lista.length < n) { const m = new THREE.Mesh(M3.G('bola', () => new THREE.SphereGeometry(1, 10, 8)), M3.mat(cor)); m.castShadow = true; R.cena.add(m); lista.push(m); }
    return lista;
  };
  function atualizar3d(meu, dt, t) {
    const { cam } = R, cw = tela.width, ch = tela.height;
    M3.quadro(R, dt);
    const z = Math.max(.75, Math.min(1.25, ch / 650)); // telas pequenas afastam a câmera
    const fps = camModo === 2, fov = fps ? 72 : 48;
    if (cam.fov !== fov) { cam.fov = fov; cam.updateProjectionMatrix(); }
    if (!R.arma) { R.arma = new THREE.Group(); const m = (g, c, x, y, zz) => { const o = new THREE.Mesh(g, M3.mat(c)); o.position.set(x, y, zz); R.arma.add(o); }; m(new THREE.BoxGeometry(4, 5, 26), '#1b1d22', 0, 0, 0); m(new THREE.BoxGeometry(2.4, 2.4, 14), '#3a3d45', 0, .6, -17); m(new THREE.SphereGeometry(3.6, 8, 6), '#e8e8e0', 0, 5, 3); R.arma.position.set(8, -8, -20); cam.add(R.arma); R.cena.add(cam); }
    R.arma.visible = fps;
    const sx = (Math.random() - .5) * tremor, sz = (Math.random() - .5) * tremor; tremor = Math.max(0, tremor - dt * 50);
    R.alvo.x += (meu.x - R.alvo.x) * Math.min(1, dt * 14); R.alvo.z += (meu.y - R.alvo.z) * Math.min(1, dt * 14);
    const eu_ = estado.jogadores.find(j => j.id === eu), alt = (eu_?.pz || 0) * 32;
    if (fps && eu_) { cam.position.set(eu_.x + sx * .3, 42 + alt, eu_.y + sz * .3); cam.lookAt(eu_.x + Math.cos(ang) * 100, 36 + alt, eu_.y + Math.sin(ang) * 100); }
    else if (camModo === 1) { cam.position.set(R.alvo.x + sx * .3, 720 / z, R.alvo.z + 240 / z + sz * .3); cam.lookAt(R.alvo.x, 0, R.alvo.z); }
    else { cam.position.set(R.alvo.x + sx * .3, 440 / z, R.alvo.z + 330 / z + sz * .3); cam.lookAt(R.alvo.x, 0, R.alvo.z); }
    cam.updateMatrixWorld();
    R.sol.position.set(R.alvo.x - 250, 560, R.alvo.z - 220); R.sol.target.position.set(R.alvo.x, 0, R.alvo.z + 40); R.sol.target.updateMatrixWorld();
    // jogadores
    const vivos = new Set(), agora = performance.now();
    estado.jogadores.forEach(j => {
      if (j.vida <= 0) return; vivos.add(j.id);
      let P = P3.get(j.id); if (!P) { P = boneco3d(j); P3.set(j.id, P); R.cena.add(P.raiz); }
      const p = posicoes[j.id] ||= { x: j.x, y: j.y, andou: 0 };
      if (p.x !== j.x || p.y !== j.y) Object.assign(p, { x: j.x, y: j.y, andou: agora });
      const mira = j.id === eu ? ang : j.ang, banana = j.ef.banana || 0, s = P.s;
      s.mov = agora - p.andou < 120 && banana < 2.9; if (s.mov) s.ph += dt * 11;
      s.fx = Math.cos(mira); s.fy = Math.sin(mira);
      M3.andar(P, j.x, j.y, s, dt, t, j.id);
      P.braD.rotation.x = -1.45; P.braE.rotation.x = -1.2; P.braE.rotation.y = .5; P.braD.rotation.z = -.05; P.braE.rotation.z = .1;
      P.raiz.visible = !(fps && j.id === eu); P.raiz.position.y = (j.pz || 0) * 32; // pulo
      if (banana > 2.9) { P.ang = Math.PI / 2 - (mira + t * 18); P.raiz.rotation.y = P.ang; P.corpo.rotation.x = 0; }
      else if (banana > .6) { P.corpo.rotation.x = -1.45; P.corpo.position.y = 9; } // estatelado
      else P.corpo.rotation.x = 0;
      P.escudo.visible = !!j.escudo;
      if (j.drone) { // drone sobrevoando: caixa com hélices
        if (!P.drone) { P.drone = new THREE.Group(); const a = new THREE.Mesh(M3.G('drc', () => new THREE.BoxGeometry(10, 4, 10)), M3.mat(j.cor)); P.drone.add(a); [[-7, -7], [7, -7], [-7, 7], [7, 7]].forEach(([x, z]) => { const h = new THREE.Mesh(M3.G('drh', () => new THREE.CylinderGeometry(5, 5, .6, 10)), M3.mat('#dddddd')); h.position.set(x, 2.5, z); P.drone.add(h); }); R.cena.add(P.drone); }
        P.drone.visible = true; P.drone.position.set(j.drone[0], 56 + Math.sin(t * 5) * 3, j.drone[1]);
      } else if (P.drone) P.drone.visible = false;
    });
    for (const [id, P] of P3) if (!vivos.has(id)) { R.cena.remove(P.raiz); if (P.drone) R.cena.remove(P.drone); P3.delete(id); }
    // tiros e granadas
    esfera(tiros3, estado.tiros.length, '#ffffff'); esfera(gran3, estado.granadas.length, '#2d3a2a');
    tiros3.forEach((m, i) => { const d = estado.tiros[i]; m.visible = !!d && !d[4]; if (!d) return; m.material = M3.mat(d[2]); m.scale.setScalar(d[3] + 1.5); m.position.set(d[0], 24, d[1]); });
    gran3.forEach((m, i) => { const d = estado.granadas[i]; m.visible = !!d; if (!d) return; m.scale.setScalar(10); m.position.set(d[0], 11, d[1]); m.material = M3.mat(Math.sin(t * (6 + 14 * (1.6 - d[3]))) > 0 ? '#7a8a6a' : '#2d3a2a'); });
    // manchas de tinta no chão: pintadas uma vez só na imagem
    if (novas.length) { const g = mcv.getContext('2d'); g.save(); g.scale(.5, .5); g.globalAlpha = .85; novas.forEach(([x, y, cor]) => A.mancha(g, x, y, cor)); g.restore(); novas = []; mtex.needsUpdate = true; }
    R.ren.render(R.cena, cam);
  }
  function desenharExplosoes(agora) { // por cima do 3D: clarão no chão e gotas
    explosoes = explosoes.filter(e => agora - e.em < 900);
    for (const e of explosoes) {
      const t = (agora - e.em) / 900, [cx, cy, rx, ry] = elip(e.x, e.y, 150);
      ctx.globalAlpha = Math.max(0, 1 - t * t);
      if (t < .6) { ctx.save(); ctx.translate(cx, cy); ctx.scale(1, ry / rx); const g = ctx.createRadialGradient(0, 0, 4, 0, 0, rx * Math.min(1, t * 3 + .2)); g.addColorStop(0, '#fff'); g.addColorStop(.3, '#ffd60a'); g.addColorStop(.6, e.cor + 'aa'); g.addColorStop(1, e.cor + '00'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, 7); ctx.fill(); ctx.restore(); }
      ctx.strokeStyle = e.cor; ctx.lineWidth = 8 * (1 - t); anel3(e.x, e.y, 130 * Math.min(1, t * 2.5)); ctx.stroke();
      for (const p of e.gotas) { const q = px3(e.x + p.dx * Math.min(1, t * 2), 8 + (1 - t) * 24 * Math.min(1, t * 4), e.y + p.dy * Math.min(1, t * 2)); ctx.fillStyle = e.cor; ctx.beginPath(); ctx.arc(q[0], q[1], Math.max(1, p.r * (1 - t) * .8), 0, 7); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
  }

  function desenhar() {
    if (!ativo) return;
    requestAnimationFrame(desenhar);
    const W = tela.width, H = tela.height;
    ctx.clearRect(0, 0, W, H);
    const fundoTxt = txt => { ctx.fillStyle = '#11131c'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#fff'; ctx.font = 'bold 28px system-ui'; ctx.textAlign = 'center'; ctx.fillText(txt, W / 2, H / 2); };
    if (!window.THREE) return fundoTxt('Carregando 3D…');
    if (!R) { try { R = M3.criar(tela, { fundo: '#11131c', cx: arena.w / 2, cz: arena.h / 2, sw: 640, sd: 480 }); R.alvo = new THREE.Vector3(arena.w / 2, 0, arena.h / 2); } catch (e) { ativo = false; alert('Seu navegador não conseguiu ligar o 3D (WebGL).'); return; } }
    R.canvas.style.display = 'block';
    if (!estado) return fundoTxt('Conectando…');
    const meu = estado.jogadores.find(j => j.id === eu);
    if (!meu) return;
    if (!R.montado) montar3d();
    const dt = Math.min(.05, (performance.now() - antes) / 1000 || 0); antes = performance.now();
    const tempo = performance.now() / 1000, agora = performance.now();
    if (!toque && camModo !== 2) { const f = M3.chao(R, mouse.x, mouse.y); if (f) ang = Math.atan2(f[1] - meu.y, f[0] - meu.x); } // a câmera do quadro anterior vale: o erro é de 1 quadro
    atualizar3d(meu, dt, tempo);
    window.centroJogador = px3(meu.x, 0, meu.y).slice(0, 2);
    const puxada = estilingue.ler() || final;
    if (puxada) ang = puxada.ang;
    const pu = M3.escala(R, meu.x, meu.y);

    // linha de mira até a primeira parede
    if (meu.vida > 0 && camModo !== 2) {
      const livre = (x, y) => x > 0 && y > 0 && x < arena.w && y < arena.h && !paredes.some(([px, py, w, h]) => x > px && x < px + w && y > py && y < py + h);
      let d = 40;
      while (d < 420 && livre(meu.x + Math.cos(ang) * (d + 10), meu.y + Math.sin(ang) * (d + 10))) d += 10;
      const a = px3(meu.x + Math.cos(ang) * 40, 24, meu.y + Math.sin(ang) * 40), b = px3(meu.x + Math.cos(ang) * d, 24, meu.y + Math.sin(ang) * d);
      ctx.setLineDash([6, 10]); ctx.strokeStyle = puxada ? '#ffd60a' : '#fff8'; ctx.lineWidth = puxada ? 4 : 2;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
    }
    // poderes e armadilhas no chão
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    estado.itens.forEach(([x, y, tipo]) => {
      const pod = A.PODERES[tipo], def = pod || A.ARMADILHAS[tipo];
      if (pod) { const sobe = 16 + Math.sin(tempo * 4 + x) * 3, c = px3(x, sobe, y), r = (20 + Math.sin(tempo * 6) * 2) * pu; ctx.fillStyle = '#ffe66d55'; ctx.beginPath(); ctx.arc(c[0], c[1], r * 1.25, 0, 7); ctx.fill(); ctx.fillStyle = '#fff8dc'; ctx.strokeStyle = '#14170f'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(c[0], c[1], r, 0, 7); ctx.fill(); ctx.stroke(); ctx.font = `${Math.round(r * 1.2)}px system-ui`; ctx.fillStyle = '#000'; ctx.fillText(def.icone, c[0], c[1] + 1); }
      else { ctx.fillStyle = '#3a2a1a99'; anel3(x, y, 27); ctx.fill(); ctx.save(); ctx.setLineDash([7, 6]); ctx.lineDashOffset = -tempo * 20; ctx.strokeStyle = '#ff5a4f'; ctx.lineWidth = 3; anel3(x, y, 29); ctx.stroke(); ctx.restore(); const c = px3(x, 6, y); ctx.font = `${Math.round(26 * pu)}px system-ui`; ctx.fillText(def.icone, c[0], c[1]); }
    });
    // alcance da granada (só para mim)
    if (meu.vida > 0 && meu.gran > 0) {
      const d = distGranada(meu), gx = meu.x + Math.cos(ang) * d, gy = meu.y + Math.sin(ang) * d;
      ctx.setLineDash([4, 8]); ctx.strokeStyle = '#ffd60a99'; ctx.lineWidth = 2; anel3(gx, gy, 130); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#ffd60acc'; anel3(gx, gy, 8); ctx.fill();
    }
    estado.granadas.forEach(([x, y, cor, pavio]) => { if (pavio < .5) { ctx.strokeStyle = '#ff3b30'; ctx.lineWidth = 3; anel3(x, y, 130 * (1 - pavio * 2) * .25 + 14); ctx.stroke(); } });
    estado.tiros.forEach(([x, y, cor, r, fofo, idade]) => { // o ursinho (tiro fofo) é emoji que cresce
      if (!fofo) return; const c = px3(x, 26, y), tam = (r + 8) * 2.4 * pu * Math.min(1, .4 + idade * 3);
      ctx.font = `${Math.round(tam)}px system-ui`; ctx.fillText('🧸', c[0], c[1]);
      for (let i = 0; i < 2; i++) { ctx.font = `${Math.round(10 * pu)}px system-ui`; ctx.fillText('💗', c[0] + Math.sin(tempo * 9 + i * 2) * 18 * pu, c[1] - 18 * pu - ((tempo * 40 + i * 14) % 30) * pu); }
    });
    ctx.textBaseline = 'alphabetic';
    // nomes, vidas e marcas por jogador
    ctx.font = 'bold 13px system-ui';
    estado.jogadores.forEach(j => {
      if (j.vida <= 0) return;
      const c = px3(j.x, 62, j.y);
      if (j.id === eu && camModo !== 2) { ctx.strokeStyle = '#fff9'; ctx.lineWidth = 2; anel3(j.x, j.y, 27); ctx.stroke(); }
      ctx.textAlign = 'center'; ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.fillStyle = '#fff';
      ctx.strokeText(j.nome, c[0], c[1] - 10); ctx.fillText(j.nome, c[0], c[1] - 10);
      for (let i = 0; i < 3; i++) { ctx.fillStyle = i < j.vida ? '#ff3b30' : '#555'; ctx.beginPath(); ctx.arc(c[0] - 10 + i * 10, c[1] + 2, 3.5, 0, 7); ctx.fill(); }
      const banana = j.ef.banana;
      if (banana > 0 && banana <= 1.4 && j.id === eu) { ctx.fillStyle = '#ffd60a'; ctx.fillText(banana > .6 ? 'Levantando…' : 'Em pé!', c[0], c[1] + 70 * pu); }
      if (j.ef.turbo) for (let i = 1; i < 4; i++) { const q = px3(j.x - Math.cos(j.ang) * i * 14, 20, j.y - Math.sin(j.ang) * i * 14); ctx.fillStyle = '#ffd60a88'; ctx.beginPath(); ctx.arc(q[0], q[1], (7 - i * 1.5) * pu, 0, 7); ctx.fill(); }
      if (j.ef.urso) { // entra correndo pela esquerda e abraça
        const chegou = Math.min(1, (agora - (ursos[j.id] ||= agora)) / 700), q = px3(j.x - 40 - (1 - chegou) * 500, 30, j.y);
        ctx.font = `${Math.round(70 * pu)}px system-ui`; ctx.textAlign = 'center'; ctx.fillText('🐻', q[0], q[1]);
      } else delete ursos[j.id];
    });
    desenharExplosoes(agora);

    // meus poderes e armadilhas, com o tempo que falta
    const meus = Object.entries(meu.ef).map(([k, v]) => `${(A.PODERES[k] || A.ARMADILHAS[k]).icone} ${Math.ceil(v)}s`);
    if (meu.escudo) meus.push('🛡️');
    if (camModo === 2) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(W / 2 - 10, H / 2); ctx.lineTo(W / 2 + 10, H / 2); ctx.moveTo(W / 2, H / 2 - 10); ctx.lineTo(W / 2, H / 2 + 10); ctx.stroke(); }
    if (!toque && !celular) { ctx.font = '12px system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffffffaa'; ctx.fillText(`C: câmera (${['normal', 'alta', '1ª pessoa'][camModo]}) · Espaço: pular`, W / 2, H - 76); }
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
    $('granada').style.display = 'none'; camModo = 0; document.exitPointerLock?.();
    tela.style.display = 'none';
    if (R) { R.ren.dispose(); R.ren.forceContextLoss(); R.canvas.remove(); R = null; mcv = mtex = null; P3.clear(); tiros3 = []; gran3 = []; } // o 3D recomeça limpo na próxima partida
    $('mudo').hidden = true;
    S.trilha?.(false);
  }

  // primeira pessoa: W/S andam para onde você olha, A/D para os lados (o servidor só entende norte/sul/leste/oeste)
  function relativas() {
    const fx = Math.cos(ang), fy = Math.sin(ang), f = (teclas.w ? 1 : 0) - (teclas.s ? 1 : 0), r = (teclas.d ? 1 : 0) - (teclas.a ? 1 : 0);
    const vx = fx * f - fy * r, vy = fy * f + fx * r;
    return { w: vy < -.38, s: vy > .38, a: vx < -.38, d: vx > .38 };
  }

  jogos.tinta = {
    iniciar() {
      if (ativo) return;
      ativo = true; granada = 0; explosoes = []; tremor = 0; manchas = []; abates = [];
      if (celular) $('granada').style.display = 'block'; estado = null; ursos = {}; avisoItem = null;
      tela.style.display = 'block'; M3.carregar(); novas = [];
      $('mudo').hidden = false;
      S.trilha?.(true);
      chao.width = arena.w; chao.height = arena.h;
      A.fundo(chao.getContext('2d'), arena, paredes);
      timer = setInterval(() => {
        const puxada = estilingue.ler();
        const eu_ = estado?.jogadores.find(j => j.id === eu);
        enviar({ t: 'input', ...teclas, ...(camModo === 2 ? relativas() : {}), ang: puxada ? puxada.ang : final ? final.ang : ang, tiro: teclas.tiro || !!final, gr: granada > 0, dg: eu_ ? distGranada(eu_) : 400 });
        if (granada > 0) granada--;
        if (final && !--final.vezes) final = null;
      }, 1000 / 30);
      desenhar();
    },
    receber(m) {
      if (m.t === 'estado') {
        estado = m;
        novas.push(...m.manchas);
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
