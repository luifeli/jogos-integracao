// Cliente da Guerra de Ar: manda teclas, mira e sopro, e desenha o tabuleiro que encolhe.
(() => {
  const CX = 800, CY = 500, R_JOGADOR = 22, QUEDA_S = 0.8, BARRA = 62;
  const teclas = { w: false, a: false, s: false, d: false, tiro: false };
  const mouse = { x: 0, y: 0 };
  let estado = null, ativo = false, ang = 0, timer = null, toque = false, suaves = new Map(), efeitos = [], avisos = [], antes = 0, raioAntes = 0, encolhendo = 0, ultimoSopro = 0;
  const nuvens = Array.from({ length: 14 }, (_, i) => ({ x: (i * 397) % 1900 - 150, y: (i * 211) % 1300 - 150, r: 80 + (i * 37) % 120, v: 8 + (i * 13) % 20 }));

  const MAPA = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd' };
  const tecla = v => e => { if (ativo && MAPA[e.code]) { teclas[MAPA[e.code]] = v; e.preventDefault(); } };
  addEventListener('keydown', tecla(true));
  addEventListener('keyup', tecla(false));
  addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
  addEventListener('mousedown', e => { if (ativo && !toque && e.button === 0 && e.target === tela) teclas.tiro = true; });
  addEventListener('mouseup', e => { if (!toque && e.button === 0) teclas.tiro = false; });
  addEventListener('blur', () => Object.keys(teclas).forEach(k => teclas[k] = false));
  tela.addEventListener('contextmenu', e => { if (ativo) e.preventDefault(); });

  // celular: esquerdo anda; direito mira, segurar carrega o sopro e soltar sopra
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

  let zc = 0; // a câmera chega perto conforme o tabuleiro encolhe
  const zoom = () => zc || Math.min(1.2, Math.min(tela.width, tela.height - BARRA) / 1060);
  const origem = () => [tela.width / 2, (tela.height - BARRA) / 2];
  const meu = () => estado?.jogadores.find(j => j.id === eu);
  const tom = (cor, f) => '#' + [1, 3, 5].map(i => { const v = parseInt(cor.slice(i, i + 2), 16); return Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)).toString(16).padStart(2, '0'); }).join('');
  const suave = (a, b, t) => a + (b - a) * t;
  function escrever(texto, x, y, tam, cor = '#fff', max) {
    ctx.font = `900 ${tam}px system-ui`; ctx.textAlign = 'center';
    ctx.lineWidth = Math.max(3, tam / 6); ctx.strokeStyle = '#0a1230'; ctx.lineJoin = 'round';
    ctx.strokeText(texto, x, y, max); ctx.fillStyle = cor; ctx.fillText(texto, x, y, max);
  }

  // ---------- cenário ----------
  function abismo(W, H, tempo) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0b1d4d'); g.addColorStop(.6, '#2a4a9a'); g.addColorStop(1, '#6fb0ff');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#ffffff22';
    for (const n of nuvens) { // nuvens longe, lá embaixo, passando devagar
      const x = ((n.x + tempo * n.v) % 1900) - 150;
      ctx.beginPath(); ctx.ellipse(x, n.y, n.r, n.r * .38, 0, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.ellipse(x + n.r * .5, n.y - n.r * .12, n.r * .6, n.r * .3, 0, 0, 7); ctx.fill();
    }
  }

  function tabuleiro(R, tempo) {
    const E = 30; // espessura da borda
    ctx.fillStyle = '#00000033'; ctx.beginPath(); ctx.ellipse(CX + 10, CY + E + 60, R * .95, R * .5, 0, 0, 7); ctx.fill(); // sombra lá embaixo
    ctx.fillStyle = '#5a4a3a'; ctx.beginPath(); ctx.arc(CX, CY + E, R, 0, 7); ctx.fill();
    ctx.fillRect(CX - R, CY, R * 2, E);
    ctx.fillStyle = '#7a6650'; ctx.beginPath(); ctx.arc(CX, CY + E - 8, R, 0, 7); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.arc(CX, CY, R, 0, 7); ctx.clip();
    const g = ctx.createRadialGradient(CX, CY - 40, 20, CX, CY, R);
    g.addColorStop(0, '#f1ead6'); g.addColorStop(1, '#d4c8a8');
    ctx.fillStyle = g; ctx.fillRect(CX - R, CY - R, R * 2, R * 2);
    const ANEL = 70, SETORES = 20; // tabuleiro em xadrez circular
    ctx.fillStyle = '#00000014';
    for (let i = 0; i * ANEL < R; i++) for (let j = 0; j < SETORES; j++) {
      if ((i + j) % 2) continue;
      const a0 = j / SETORES * 2 * Math.PI, a1 = (j + 1) / SETORES * 2 * Math.PI;
      ctx.beginPath(); ctx.arc(CX, CY, i * ANEL, a0, a1); ctx.arc(CX, CY, (i + 1) * ANEL, a1, a0, true); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    // borda com listras de perigo, que correm quando o tabuleiro está encolhendo
    ctx.lineWidth = 12;
    ctx.strokeStyle = '#2b2118'; ctx.beginPath(); ctx.arc(CX, CY, R - 4, 0, 7); ctx.stroke();
    ctx.setLineDash([26, 26]); ctx.lineDashOffset = encolhendo > 0 ? -tempo * 60 : 0;
    ctx.strokeStyle = encolhendo > 0 ? '#ffcf3a' : '#c9a24a'; ctx.beginPath(); ctx.arc(CX, CY, R - 4, 0, 7); ctx.stroke();
    ctx.setLineDash([]);
  }

  // ---------- jogador visto de cima, com a arma de ar ----------
  function jogador(j, x, y, tempo, euSou) {
    const caindo = j.cai > 0, f = caindo ? Math.max(0, 1 - j.cai / QUEDA_S) : 1;
    if (!j.vivo || f <= 0) return;
    ctx.save();
    ctx.translate(x, y + (caindo ? j.cai * 90 : 0));
    ctx.scale(f, f);
    ctx.globalAlpha = .35 + .65 * f;
    ctx.fillStyle = '#0003'; ctx.beginPath(); ctx.ellipse(4, 8, 24, 20, 0, 0, 7); ctx.fill();
    ctx.rotate(caindo ? j.cai * 6 : j.ang);
    const recuo = j.carga * 5;
    // tanque nas costas
    ctx.fillStyle = '#9aa6b8'; ctx.beginPath(); ctx.roundRect(-30 + recuo * .3, -9, 18, 18, 7); ctx.fill();
    ctx.strokeStyle = '#3d4658'; ctx.lineWidth = 2; ctx.stroke();
    // braços e arma
    ctx.strokeStyle = tom(j.cor, -.35); ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-2, -13); ctx.lineTo(16 - recuo, -7); ctx.moveTo(-2, 13); ctx.lineTo(18 - recuo, 5); ctx.stroke();
    ctx.fillStyle = '#4a5468'; ctx.beginPath(); ctx.roundRect(10 - recuo, -6, 30, 12, 4); ctx.fill();
    ctx.fillStyle = '#2b3242'; ctx.beginPath(); ctx.moveTo(40 - recuo, -9); ctx.lineTo(50 - recuo, -13); ctx.lineTo(50 - recuo, 13); ctx.lineTo(40 - recuo, 9); ctx.closePath(); ctx.fill(); // bocal
    if (j.carga > 0) { ctx.fillStyle = `rgba(160,230,255,${.3 + .5 * j.carga})`; ctx.beginPath(); ctx.arc(52 - recuo, 0, 5 + 10 * j.carga, 0, 7); ctx.fill(); }
    // corpo e cabeça
    ctx.fillStyle = j.cor; ctx.strokeStyle = '#1a1a22'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(-2, 0, 13, 22, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = tom(j.cor, .35);
    ctx.beginPath(); ctx.arc(2, 0, 11, 0, 7); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#1a1a22'; ctx.fillRect(8, -6, 3, 4); ctx.fillRect(8, 2, 3, 4); // olhos
    ctx.restore();
    if (euSou && !caindo) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 30, 0, 7); ctx.stroke(); }
  }

  // cone de sopro, com o alcance e a abertura que o servidor usa
  const PODER = { forte: ['💨', '#ff7a2e'], ancora: ['⚓', '#5aa8ff'], grande: ['🚀', '#ff4fa3'], rajada: ['⚡', '#ffe14d'], duplo: ['🔀', '#7dff7a'] };

  function previa(j, x, y, forca) {
    const g = j.po === 'grande', alcance = (180 + 260 * forca) * (g ? 1.5 : 1), meio = (.5 - .25 * forca) * (g ? 1.4 : 1);
    ctx.fillStyle = `rgba(255,255,255,${.1 + .12 * forca})`; ctx.strokeStyle = `rgba(255,255,255,${.3 + .3 * forca})`; ctx.lineWidth = 2;
    for (const ang of j.po === 'duplo' ? [j.ang, j.ang + Math.PI] : [j.ang]) {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, alcance, ang - meio, ang + meio); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }

  function sopro(x, y, a, forca, quem, agora, g) {
    efeitos.push({ k: 'sopro', x, y, a, forca, g, em: agora, dura: 500 });
    for (let i = 0; i < 6 + forca * 14; i++) {
      const aa = a + (Math.random() - .5) * (.9 - .5 * forca), v = 300 + Math.random() * 500 * (.5 + forca);
      efeitos.push({ k: 'p', x: x + Math.cos(a) * 40, y: y + Math.sin(a) * 40, vx: Math.cos(aa) * v, vy: Math.sin(aa) * v, r: 3 + Math.random() * 6, em: agora, dura: 300 + Math.random() * 300 });
    }
  }

  function desenharEfeitos(agora, dt) {
    efeitos = efeitos.filter(e => agora - e.em < e.dura);
    for (const e of efeitos) {
      const t = (agora - e.em) / e.dura;
      ctx.globalAlpha = Math.max(0, 1 - t);
      if (e.k === 'p') { e.x += e.vx * dt; e.y += e.vy * dt; e.vx *= .94; e.vy *= .94; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(e.x, e.y, e.r * (1 + t), 0, 7); ctx.fill(); }
      else if (e.k === 'sopro') { // ondas de ar saindo do bocal
        const alcance = (180 + 260 * e.forca) * (e.g ? 1.5 : 1), meio = (.5 - .25 * e.forca) * (e.g ? 1.4 : 1);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 6 * (1 - t) + 1;
        for (let i = 0; i < 3; i++) { const r = alcance * Math.min(1, t * 1.8 - i * .18); if (r > 10) { ctx.beginPath(); ctx.arc(e.x, e.y, r, e.a - meio, e.a + meio); ctx.stroke(); } }
      } else if (e.k === 'texto') escrever(e.texto, e.x, e.y - t * 50, e.tam, e.cor);
    }
    ctx.globalAlpha = 1;
  }

  function desenhar(agora) {
    if (!ativo) return;
    requestAnimationFrame(desenhar);
    const dt = Math.min(.05, (agora - antes) / 1000 || 0); antes = agora;
    const W = tela.width, H = tela.height, tempo = agora / 1000;
    abismo(W, H, tempo);
    if (!estado) { escrever('Conectando…', W / 2, H / 2, 30); return; }
    const alvoZ = Math.min(1.5, Math.min(W, H - BARRA) / (2 * estado.raio + 300));
    zc = zc ? zc + (alvoZ - zc) * (1 - Math.exp(-3 * dt)) : alvoZ;
    const z = zc, [ox, oy] = origem();
    encolhendo = estado.raio < raioAntes - .02 ? .4 : Math.max(0, encolhendo - dt); raioAntes = estado.raio;

    const j0 = meu();
    if (j0) {
      const s = suaves.get(j0.id) || j0;
      window.centroJogador = [ox + (s.x - CX) * z, oy + (s.y - CY) * z]; // o controle mira a partir daqui
      if (!toque) ang = Math.atan2(mouse.y - window.centroJogador[1], mouse.x - window.centroJogador[0]);
    }

    ctx.save();
    ctx.translate(ox, oy); ctx.scale(z, z); ctx.translate(-CX, -CY);
    tabuleiro(estado.raio, tempo);
    const k = 1 - Math.pow(.0005, dt);
    for (const j of estado.jogadores) {
      let s = suaves.get(j.id);
      if (!s) suaves.set(j.id, s = { x: j.x, y: j.y });
      s.x = suave(s.x, j.x, k); s.y = suave(s.y, j.y, k);
    }
    const lista = estado.jogadores.slice().sort((a, b) => (a.id === eu) - (b.id === eu));
    if (j0 && j0.vivo && !j0.cai && estado.fase === 'luta') { const s = suaves.get(j0.id); previa({ ang, po: j0.po }, s.x, s.y, Math.max(.12, j0.carga)); }
    for (const [x, y, tipo] of estado.itens || []) { // poderes no chão
      const pulso = 1 + Math.sin(tempo * 5) * .08;
      ctx.fillStyle = '#ffffffcc'; ctx.beginPath(); ctx.arc(x, y, 26 * pulso, 0, 7); ctx.fill();
      ctx.strokeStyle = PODER[tipo][1]; ctx.lineWidth = 4; ctx.stroke();
      escrever(PODER[tipo][0], x, y + 9, 26);
    }
    for (const j of lista) {
      const s = suaves.get(j.id);
      jogador(j.id === eu ? { ...j, ang } : j, s.x, s.y, tempo, j.id === eu);
      if (j.an) { ctx.strokeStyle = '#5aa8ff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(s.x, s.y, 34, 0, 7); ctx.stroke(); }
      if (j.po) { ctx.strokeStyle = PODER[j.po][1]; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(s.x, s.y, 40, 0, 7); ctx.stroke(); }
      if (j.fo) { ctx.strokeStyle = '#ff7a2e'; ctx.lineWidth = 4; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.arc(s.x, s.y, 34, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
    }
    desenharEfeitos(agora, dt);
    for (const j of lista) { // nomes e barra de carga
      const s = suaves.get(j.id); if (!j.vivo || j.cai) continue;
      escrever(j.nome, s.x, s.y - 38, 16, j.id === eu ? '#ffe14d' : '#fff', 120);
      if (j.po) escrever(PODER[j.po][0] + (j.id === eu ? ' ' + Math.ceil(j.poT) : ''), s.x, s.y - 60, 18);
      if (j.carga > 0) {
        ctx.fillStyle = '#000a'; ctx.fillRect(s.x - 24, s.y + 32, 48, 7);
        ctx.fillStyle = j.carga >= 1 ? '#7fe3ff' : '#fff'; ctx.fillRect(s.x - 23, s.y + 33, 46 * j.carga, 5);
      }
    }
    ctx.restore();
    hud(W, H, ox, oy, z);
  }

  function hud(W, H) {
    const j = estado.jogadores.slice().sort((a, b) => b.pontos - a.pontos || b.vivo - a.vivo);
    const mostrar = j.slice(0, 7); const eu_ = meu(); if (eu_ && !mostrar.includes(eu_)) mostrar.push(eu_);
    ctx.fillStyle = '#000b'; ctx.beginPath(); ctx.roundRect(10, 10, 190, 14 + mostrar.length * 22, 12); ctx.fill();
    ctx.font = '700 14px system-ui';
    mostrar.forEach((p, i) => {
      const y = 34 + i * 22;
      ctx.globalAlpha = p.vivo && !p.cai ? 1 : .45;
      ctx.fillStyle = p.cor; ctx.beginPath(); ctx.arc(26, y - 5, 7, 0, 7); ctx.fill();
      ctx.fillStyle = p.id === eu ? '#ffe14d' : '#fff'; ctx.textAlign = 'left'; ctx.fillText(p.nome, 40, y, 110);
      ctx.textAlign = 'right'; ctx.fillText(p.pontos, 190, y);
    });
    ctx.globalAlpha = 1;
    const vivos = estado.jogadores.filter(p => p.vivo && !p.cai).length;
    escrever(`Rodada ${estado.rodada}/${estado.total}`, W / 2, 34, 22, '#ffd9a0');
    escrever(`${vivos} no tabuleiro`, W / 2, 58, 16);
    if (estado.fase === 'luta' && estado.tempo < 90) escrever(estado.tempo < 30 ? `⚠ Tabuleiro fechando! ${Math.ceil(estado.tempo)}s` : '⚠ Tabuleiro encolhendo', W / 2, 82, 16, '#ffcf3a');
    avisos = avisos.filter(a => a.ate > performance.now());
    ctx.textAlign = 'right'; ctx.font = '700 14px system-ui'; ctx.fillStyle = '#fff';
    avisos.forEach((a, i) => ctx.fillText(a.texto, W - 14, 28 + i * 20));
    if (toque) {
      for (const [lado, rotulo, px] of [['mover', 'ANDAR', 90], ['mirar', 'SOPRAR', W - 100]]) {
        const a = analogicos[lado], x = a ? a.ox : px, y = a ? a.oy : H - 110;
        ctx.globalAlpha = a ? .85 : .45; ctx.fillStyle = '#0008'; ctx.beginPath(); ctx.arc(x, y, 58, 0, 7); ctx.fill();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
        ctx.fillStyle = lado === 'mirar' ? '#7fe3ff' : '#fff'; ctx.beginPath(); ctx.arc(x + (a ? a.dx : 0), y + (a ? a.dy : 0), 26, 0, 7); ctx.fill();
        ctx.globalAlpha = 1; if (!a) escrever(rotulo, x, y - 68, 12);
      }
    }
    if (estado.fase === 'espera') {
      const largo = Math.min(W - 20, 560);
      ctx.fillStyle = '#000b'; ctx.beginPath(); ctx.roundRect(W / 2 - largo / 2, H / 2 - 130, largo, 280, 20); ctx.fill();
      escrever(Math.ceil(estado.espera), W / 2, H / 2 - 62, 60, '#ffe14d');
      [toque || celular ? 'Esquerdo anda. Direito: segure para carregar e solte para soprar.' : 'WASD anda. Mire com o mouse. Segure o clique para carregar e solte para soprar.',
        'O sopro não machuca: empurra. Jogue todo mundo para fora do tabuleiro!',
        'Quanto mais carregado, mais longe e mais forte (mas você anda devagar).',
        'O tabuleiro encolhe a cada queda. Você também leva coice: cuidado com a borda.',
        'Poderes no chão: 🚀 sopro gigante, ⚡ rajada (segure e sopra sem parar), 🔀 sopra na frente e atrás.',
        'Derrubar rende 1 ponto. Sobreviver à rodada rende 3.'].forEach((l, i) => escrever(l, W / 2, H / 2 - 12 + i * 28, Math.min(16, W / 38), '#fff', largo - 24));
    } else if (estado.fase === 'fimRodada') escrever(estado.vencedor === '—' ? 'Ninguém sobrou!' : `${estado.vencedor} venceu a rodada!`, W / 2, H / 2, 40, '#ffd23f', W - 30);
  }

  function parar() {
    ativo = false;
    for (const l in analogicos) delete analogicos[l];
    Object.keys(teclas).forEach(k => teclas[k] = false);
    clearInterval(timer);
    tela.style.display = 'none';
    $('mudo').hidden = true;
  }

  jogos.ar = {
    iniciar() {
      if (ativo) return;
      ativo = true; estado = null; suaves = new Map(); efeitos = []; avisos = []; raioAntes = 0; encolhendo = 0; zc = 0;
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
          if (ev[0] === 'sopro') { sopro(ev[1], ev[2], ev[3], ev[4], ev[5], agora, ev[6]); S.sopro?.(ev[4]); }
          else if (ev[0] === 'queda') {
            const [, x, y, id, autor] = ev, v = m.jogadores.find(j => j.id === id), a = m.jogadores.find(j => j.id === autor);
            S.queda?.();
            avisos.push({ texto: a ? `${a.nome} derrubou ${v?.nome}` : `${v?.nome} caiu sozinho`, ate: agora + 4500 });
            efeitos.push({ k: 'texto', x, y: y - 30, texto: id === eu ? 'VOCÊ CAIU!' : autor === eu ? '+1 DERRUBADO!' : 'AAAAH!', cor: id === eu ? '#ff5a4f' : '#ffe14d', tam: id === eu || autor === eu ? 34 : 22, em: agora, dura: 1100 });
          }
        }
      } else if (m.t === 'fim') {
        parar();
        $('resTitulo').textContent = 'Fim da Guerra de Ar';
        $('resLista').replaceChildren();
        m.jogadores.sort((a, b) => b.pontos - a.pontos).forEach((j, i) => item($('resLista'), `${['🥇', '🥈', '🥉'][i] || `${i + 1}º`} ${j.nome}: ${j.pontos} pts · ${j.vitorias} rodada(s) · ${j.kos} derrubadas`, j.cor));
        $('oficina').hidden = true;
        $('voltar').hidden = false;
        mostrar('resultado');
        S.campeao?.();
      }
    },
  };

  // capa do jogo no menu
  const c = $('arteAr').getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, 240); g.addColorStop(0, '#0b1d4d'); g.addColorStop(1, '#6fb0ff');
  c.fillStyle = g; c.fillRect(0, 0, 480, 240);
  c.fillStyle = '#7a6650'; c.beginPath(); c.arc(240, 148, 118, 0, 7); c.fill();
  c.fillStyle = '#e6dcc0'; c.beginPath(); c.arc(240, 130, 118, 0, 7); c.fill();
  c.fillStyle = '#00000018'; for (let i = 0; i < 3; i++) for (let j = 0; j < 14; j++) if ((i + j) % 2 === 0) { c.beginPath(); c.arc(240, 130, i * 40, j / 14 * 6.283, (j + 1) / 14 * 6.283); c.arc(240, 130, (i + 1) * 40, (j + 1) / 14 * 6.283, j / 14 * 6.283, true); c.fill(); }
  c.save(); c.translate(150, 120); c.scale(1.4, 1.4);
  c.fillStyle = '#4a5468'; c.fillRect(10, -6, 32, 12); c.fillStyle = '#4cc9f0'; c.beginPath(); c.ellipse(-2, 0, 13, 22, 0, 0, 7); c.fill(); c.fillStyle = '#a5e6fa'; c.beginPath(); c.arc(2, 0, 11, 0, 7); c.fill();
  c.restore();
  c.save(); c.translate(360, 125); c.scale(1.4, 1.4); c.rotate(.5);
  c.fillStyle = '#ff5a5f'; c.beginPath(); c.ellipse(-2, 0, 13, 22, 0, 0, 7); c.fill(); c.fillStyle = '#ffb0b2'; c.beginPath(); c.arc(2, 0, 11, 0, 7); c.fill();
  c.restore();
  c.strokeStyle = '#fff'; c.lineWidth = 4;
  for (let i = 1; i < 4; i++) { c.beginPath(); c.arc(205, 118, 30 + i * 22, -.45, .45); c.stroke(); }
})();
