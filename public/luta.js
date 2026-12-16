// Cliente da Luta de Palitos: manda as teclas e desenha os bonecos de kung fu que o servidor calcula.
(() => {
  const NOMES = ['soco', 'chute', 'gancho', 'rasteira', 'socoAr', 'voadora', 'onda', 'dragao', 'giro', 'mortal', 'flipSoco', 'flipChute', 'furia', 'mergulho', 'fatality', 'arremesso']; // mesma ordem do servidor
  const TITULO = { onda: 'ONDA DE CHI!', dragao: 'DRAGÃO SOBE!', giro: 'FURACÃO!', furia: 'FÚRIA DO MESTRE!', mortal: 'MORTAL!', mergulho: 'MERGULHO!', arremesso: 'ARREMESSO!' };
  const ARENA = { w: 1600, h: 700 }, CHAO = 600;
  const BARRA = 62, K = 1; // tamanho do desenho do boneco
  const TECLAS = { a: 'e', arrowleft: 'e', d: 'd', arrowright: 'd', w: 'c', arrowup: 'c', ' ': 'c', s: 'b', arrowdown: 'b', j: 'soco', z: 'soco', k: 'chute', x: 'chute', l: 'def', c: 'def', shift: 'def' };
  let estado = null, ativo = false, antes = 0, tremor = 0, clarao = 0, ajuda = true;
  let fatAte = 0, pops = [], faiscas = [], ondas = [], suaves = new Map(), parada = 0, pendente = null;
  const apertadas = new Set();

  // ---------- torneio: quem não está lutando assiste, torce e aposta ----------
  const EMOJIS = ['👏', '🔥', '😱', '🎉'];
  let torcidas = [], anuncio = null, minhaAposta = 0;
  const caixa = document.createElement('div');
  caixa.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:74px;z-index:6;display:none;flex-direction:column;align-items:center;gap:8px;max-width:96vw';
  const fila = () => { const d = document.createElement('div'); d.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;justify-content:center'; caixa.append(d); return d; };
  const linhaAposta = fila(), linhaEmoji = fila();
  const botao = (txt, fn) => { const b = document.createElement('button'); b.textContent = txt; b.style.cssText = 'font-size:20px;padding:8px 14px'; b.onclick = e => { fn(); e.currentTarget.blur(); }; return b; };
  const apostaBtns = [0, 1].map(i => botao('', () => { const id = estado?.chave?.atual?.[i]; if (id) { enviar({ t: 'aposta', em: id }); minhaAposta = id; } }));
  linhaAposta.append(...apostaBtns);
  linhaEmoji.append(...EMOJIS.map((e, i) => botao(e, () => enviar({ t: 'torcida', e: i }))));
  document.body.append(caixa);
  // sou espectador quando há torneio e não estou no confronto atual
  const espectador = () => !!(estado?.torneio && estado.chave?.atual && !estado.chave.atual.slice(0, 2).includes(eu));
  const nomeDe = id => estado?.chave?.nomes?.[id]?.[0] || (id ? '?' : 'folga');
  function atualizarCaixa() {
    const ver = ativo && espectador();
    caixa.style.display = ver ? 'flex' : 'none';
    if (!ver) return;
    const apostando = estado.fase === 'chave' || estado.fase === 'espera';
    linhaAposta.style.display = apostando ? 'flex' : 'none';
    apostaBtns.forEach((b, i) => {
      const id = estado.chave.atual[i];
      b.textContent = `🎯 ${nomeDe(id)}`; b.style.outline = minhaAposta === id ? '3px solid #ffd23f' : '';
    });
  }
  addEventListener('keydown', e => {
    const n = +e.key;
    if (ativo && n >= 1 && n <= EMOJIS.length && espectador() && e.target.tagName !== 'INPUT') enviar({ t: 'torcida', e: n - 1 });
  });

  function desenharChave(W, H) {
    const c = estado.chave, total = Math.ceil(Math.log2(c.rod[0].length * 2)), linhas = c.rod[0].length;
    const cw = Math.min(190, (W - 60) / total), celula = 50, pw = cw * total + 30, ph = 96 + linhas * celula;
    const x0 = (W - pw) / 2, y0 = Math.max(70, (H - ph) / 2 - 20);
    ctx.fillStyle = '#000c'; ctx.beginPath(); ctx.roundRect(x0, y0, pw, ph, 18); ctx.fill();
    const [a, b] = c.atual || [];
    escrever(ctx, 'CHAVE DO TORNEIO', W / 2, y0 + 30, 22, '#ffd23f');
    escrever(ctx, `Próxima luta: ${nomeDe(a)} × ${nomeDe(b)} · melhor de ${c.nec * 2 - 1} · começa em ${Math.ceil(estado.espera)}`, W / 2, y0 + 56, 15, '#fff', pw - 20);
    for (let r = 0; r < total; r++) {
      const cel = celula * 2 ** r, qtd = linhas / 2 ** r, jogos = c.rod[r] || [];
      for (let i = 0; i < qtd; i++) {
        const j = jogos[i], cy = y0 + 84 + (i + .5) * cel, x = x0 + 15 + r * cw, w = cw - 12;
        const atual = j && c.atual && j[0] === a && j[1] === b && j[2] === 0;
        ctx.fillStyle = '#ffffff14'; ctx.beginPath(); ctx.roundRect(x, cy - 20, w, 40, 8); ctx.fill();
        if (atual) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.stroke(); }
        [0, 1].forEach(k => {
          const id = j ? j[k] : -1, venceu = j && j[2] > 0 && j[2] === id;
          const txt = !j ? '?' : id === 0 ? '—' : nomeDe(id);
          ctx.font = (venceu ? '800 ' : '600 ') + '13px system-ui'; ctx.textAlign = 'left';
          ctx.fillStyle = !j ? '#fff6' : venceu ? '#7dff9a' : j[2] && !venceu ? '#fff6' : '#fff';
          ctx.fillText(txt, x + 8, cy - 5 + k * 17, w - 40);
          if (j && j[2] && j[0] && j[1]) { ctx.textAlign = 'right'; ctx.fillText(String(j[3 + k]), x + w - 8, cy - 5 + k * 17); }
        });
      }
    }
  }
  const fundo = document.createElement('canvas');

  const zoom = () => Math.min(tela.width / ARENA.w, (tela.height - BARRA) / ARENA.h);
  const origem = () => [(tela.width - ARENA.w * zoom()) / 2, tela.height - BARRA - ARENA.h * zoom()];

  function tecla(e, v) {
    const k = TECLAS[e.key.toLowerCase()];
    if (!ativo || !k || e.repeat || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    e.preventDefault();
    if (!!v === apertadas.has(k)) return;
    v ? apertadas.add(k) : apertadas.delete(k);
    enviar({ t: 'tec', k, v: v ? 1 : 0 });
  }
  addEventListener('keydown', e => tecla(e, 1));
  addEventListener('keyup', e => tecla(e, 0));
  // mouse: esquerdo = soco, direito = chute, meio = arremesso
  // duplo clique: soco = onda, chute = furacão · segurar: soco = dragão, chute = mergulho · os dois botões = fúria
  const esp = nome => enviar({ t: 'tec', k: 'esp', v: nome });
  const baixo = {}, ultimo = {};
  tela.addEventListener('contextmenu', e => { if (ativo) { e.preventDefault(); delete baixo[2]; } });
  tela.addEventListener('mousedown', e => {
    if (!ativo) return;
    e.preventDefault();
    const b = e.button, agora = performance.now();
    if (b === 1) return esp('arremesso');
    const k = b === 0 ? 'soco' : b === 2 ? 'chute' : null;
    if (!k) return;
    baixo[b] = agora;
    if ((e.buttons & 3) === 3) { ultimo[b] = 0; return esp('furia'); } // os dois botões ao mesmo tempo
    if (ultimo[b] && agora - ultimo[b] < 320) { ultimo[b] = 0; return esp(b === 0 ? 'onda' : 'giro'); }
    ultimo[b] = agora;
    enviar({ t: 'tec', k, v: 1 }); setTimeout(() => enviar({ t: 'tec', k, v: 0 }), 60);
    setTimeout(() => { if (ativo && baixo[b] === agora) { esp(b === 0 ? 'dragao' : 'mergulho'); ultimo[b] = 0; } }, 450);
  });
  addEventListener('mouseup', e => { delete baixo[e.button]; });
  addEventListener('blur', () => { for (const k of apertadas) enviar({ t: 'tec', k, v: 0 }); apertadas.clear(); });

  const tom = (cor, f) => '#' + [1, 3, 5].map(i => { const v = parseInt(cor.slice(i, i + 2), 16); return Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)).toString(16).padStart(2, '0'); }).join('');
  const suave = (a, b, t) => a + (b - a) * t;

  function escrever(c, texto, x, y, tam, cor = '#fff', max) {
    c.font = `900 ${tam}px system-ui`; c.textAlign = 'center';
    c.lineWidth = Math.max(3, tam / 6); c.strokeStyle = '#1a0a05'; c.lineJoin = 'round';
    c.strokeText(texto, x, y, max); c.fillStyle = cor; c.fillText(texto, x, y, max);
  }

  // ---------- cenário: monastério ao entardecer ----------
  function pintarFundo() {
    const W = tela.width, H = tela.height, z = zoom(), [ox, oy] = origem();
    fundo.width = W; fundo.height = H;
    const c = fundo.getContext('2d');
    const ceu = c.createLinearGradient(0, 0, 0, oy + CHAO * z);
    ceu.addColorStop(0, '#120a2a'); ceu.addColorStop(.6, '#3a1a5c'); ceu.addColorStop(1, '#8a3a7a');
    c.fillStyle = ceu; c.fillRect(0, 0, W, H);
    c.save(); c.translate(ox, oy); c.scale(z, z);
    // lua e prédios ao fundo
    c.fillStyle = '#f2ecd0'; c.beginPath(); c.arc(1240, 150, 46, 0, 7); c.fill();
    c.fillStyle = '#0b0614';
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let camada = 0; camada < 2; camada++) {
      for (let x = -20; x < 1650;) {
        const w = 90 + rnd() * 110, h = (camada ? 200 : 300) + rnd() * 220;
        c.fillStyle = camada ? '#1a0f2e' : '#0e0820'; c.fillRect(x, CHAO - h, w, h);
        for (let wy = CHAO - h + 20; wy < CHAO - 30; wy += 34) for (let wx = x + 12; wx < x + w - 16; wx += 26) {
          if (rnd() < (camada ? .25 : .4)) { c.fillStyle = rnd() < .8 ? '#ffd27a' : '#7fe3ff'; c.globalAlpha = camada ? .5 : .85; c.fillRect(wx, wy, 12, 18); c.globalAlpha = 1; }
        }
        x += w + 6 + rnd() * 14;
      }
    }
    // letreiros de néon
    for (const [x, y, t, cor] of [[260, 250, 'KUNG FU', '#ff3c8e'], [1150, 330, 'DOJO 24h', '#3cf0ff'], [720, 210, 'BAR', '#ffe14d']]) {
      c.font = '900 34px system-ui'; c.textAlign = 'center'; c.shadowColor = cor; c.shadowBlur = 22; c.fillStyle = cor; c.fillText(t, x, y); c.shadowBlur = 0;
    }
    // asfalto e calçada
    const chao = c.createLinearGradient(0, CHAO, 0, 700);
    chao.addColorStop(0, '#3b3b46'); chao.addColorStop(1, '#17171c');
    c.fillStyle = chao; c.fillRect(-100, CHAO, 1800, 200);
    c.fillStyle = '#7a7a86'; c.fillRect(-100, CHAO - 4, 1800, 10); // meio-fio
    c.fillStyle = '#e8d04a99'; for (let x = 0; x < 1600; x += 160) c.fillRect(x, CHAO + 60, 80, 8); // faixa
    c.fillStyle = '#ffffff10'; c.beginPath(); c.ellipse(500, CHAO + 40, 130, 14, 0, 0, 7); c.ellipse(1250, CHAO + 70, 90, 10, 0, 0, 7); c.fill(); // poças
    // lixeira e postes com luz
    c.fillStyle = '#2f4a3a'; c.fillRect(1380, CHAO - 70, 80, 70); c.fillStyle = '#243a2d'; c.fillRect(1374, CHAO - 80, 92, 14);
    for (const x of [120, 840]) {
      c.fillStyle = '#26222f'; c.fillRect(x - 4, 330, 8, 270); c.fillRect(x - 4, 330, 50, 8);
      const l = c.createRadialGradient(x + 46, 346, 4, x + 46, 346, 190); l.addColorStop(0, '#ffe9a866'); l.addColorStop(1, '#ffe9a800');
      c.fillStyle = l; c.fillRect(x - 150, 200, 400, 400);
      c.fillStyle = '#ffe9a8'; c.fillRect(x + 36, 338, 20, 8);
    }
    c.restore();
  }

  // ---------- o boneco ----------
  // perna ou braço de dois ossos: o "joelho/cotovelo" fica de lado, para onde a articulação dobra
  function membro(c, s, e, a, b, dobra) {
    const dx = e[0] - s[0], dy = e[1] - s[1], len = Math.hypot(dx, dy) || 1, d = Math.min(len, a + b - 0.5);
    const ux = dx / len, uy = dy / len;
    const p = (d * d + a * a - b * b) / (2 * d), h = Math.sqrt(Math.max(0, a * a - p * p));
    const mx = s[0] + ux * p - uy * h * dobra, my = s[1] + uy * p + ux * h * dobra;
    c.beginPath(); c.moveTo(...s); c.lineTo(mx, my); c.lineTo(s[0] + ux * d, s[1] + uy * d); c.stroke();
  }

  const suaveE = t => Math.sin(Math.min(1, Math.max(0, t)) * Math.PI); // sobe e volta
  // pose em estilo kung fu: base larga e baixa, tronco ereto, palma aberta à frente e a outra mão recolhida
  // mf/mt = mão da frente/de trás (x a partir do ombro, y a partir do quadril); pf/pt = pés a partir do quadril
  // deitado: corpo estendido, braços soltos. A queda mistura a pose de pé com esta, aos poucos
  const DEITADO = { quadril: 20, inclina: 0, rot: 0, aura: 0, mf: [26, -20], mt: [-36, -26], pf: [18, 69], pt: [-14, 70] };
  const misturar = (a, b, t) => ({ ...a, quadril: suave(a.quadril, b.quadril, t), inclina: suave(a.inclina, b.inclina, t), ...Object.fromEntries(['mf', 'mt', 'pf', 'pt'].map(k => [k, [suave(a[k][0], b[k][0], t), suave(a[k][1], b[k][1], t)]])) });
  const SENTADO = { quadril: 12, inclina: 4, rot: 0, aura: 0, mf: [-14, -4], mt: [-26, -6], pf: [52, 8], pt: [36, 10] };
  const AJOELHADO = { quadril: 36, inclina: 10, rot: 0, aura: 0, mf: [26, -30], mt: [6, -26], pf: [28, 30], pt: [-24, 38] };
  const MORTO = { quadril: 18, inclina: -6, rot: 0, aura: 0, mf: [52, -8], mt: [-38, -40], pf: [24, 69], pt: [-22, 68] };   // largado, braços abertos, pernas esticadas
  const BOLA = { quadril: 26, inclina: 8, rot: 0, aura: 0, mf: [10, -14], mt: [4, -12], pf: [12, 16], pt: [4, 22] };      // encolhido, rolando
  const pose = (L, tempo) => {
    if (L.ro) return BOLA;
    const p = poseBase(L, tempo);
    if (!(L.lie > .01)) return p;
    if (!L.levanta) return misturar(p, L.e === 3 ? MORTO : DEITADO, L.lie);
    const u = 1 - L.lie; // levantar em etapas: deitado, senta, ajoelha, fica de pé
    return u < .4 ? misturar(DEITADO, SENTADO, u / .4) : u < .75 ? misturar(SENTADO, AJOELHADO, (u - .4) / .35) : misturar(AJOELHADO, p, (u - .75) / .25);
  };
  function poseBase(L, tempo) {
    const nome = NOMES[L.m], pr = L.pr, e = suaveE(pr * 1.15), girando = L.fd ? L.fd * L.fp * Math.PI * 2 : 0;
    const respira = Math.sin(tempo * 4);
    const base = { quadril: 58 + respira * 1.5, rot: 0, inclina: 0, mf: [40, -48 + respira * 3], mt: [12, -32], pf: [30, 58], pt: [-30, 58], aura: 0, grua: 0 };
    if (L.m < 0) {
      if (L.dh) return { ...base, inclina: L.dh === L.f ? 24 : -16, rot: L.dh === L.f ? .25 : -.2, mf: [-6, -30], mt: [-18, -34], pf: [44, 50], pt: [-40, 56] };
      if (L.e === 1) return { ...base, inclina: -20, mf: [6, -72], mt: [-10, -66], pf: [28, 54], pt: [-30, 54] };
      if (L.fd) return { ...base, quadril: 40, rot: girando, mf: [8, -24], mt: [-4, -22], pf: [16, 14], pt: [-4, 20] }; // mortal: encolhido, rodando
      if (L.df) return { ...base, quadril: 54, mf: [18, -60], mt: [6, -60], pf: [20, 26], pt: [-4, 54], grua: 1 }; // postura da garça: joelho no alto, braços em X
      if (L.ag) return { ...base, quadril: 32, inclina: 8, mf: [34, -26], mt: [14, -26], pf: [34, 32], pt: [-30, 32] };
      if (L.y < CHAO - 4) return { ...base, quadril: 56, pf: [22, 34], pt: [-14, 42], mf: [24, -62], mt: [8, -66] };
      const b = Math.sin(tempo * 14) * (L.andando ? 26 : 0);
      return { ...base, quadril: L.andando ? 54 : base.quadril, pf: [30 + b, 58 - (L.andando ? Math.max(0, -Math.cos(tempo * 14)) * 12 : 0)], pt: [-30 - b, 58 - (L.andando ? Math.max(0, Math.cos(tempo * 14)) * 12 : 0)] };
    }
    switch (nome) {
      case 'soco': return { ...base, quadril: 46, inclina: 10 * e, mf: [26 + 70 * e, -48], mt: [-10, -30], pf: [38, 46], pt: [-34, 46] };            // palma reta
      case 'chute': return { ...base, inclina: -14 * e, mf: [22, -64], mt: [-20, -56], pf: [10 + 92 * e, 52 - 88 * e], pt: [-6, 52] };            // chute alto
      case 'gancho': return { ...base, quadril: 44, inclina: 6, mf: [22 + 8 * e, -48 - 84 * e], mt: [-8, -34], pf: [32, 44], pt: [-28, 44] };    // palma ascendente
      case 'rasteira': return { ...base, quadril: 26, inclina: 14, mf: [30, -22], mt: [-6, -30], pf: [10 + 98 * e, 26], pt: [-22, 26] };         // varredura
      case 'socoAr': return { ...base, quadril: 56, mf: [26 + 70 * e, -46], mt: [-10, -38], pf: [22, 34], pt: [-14, 42] };
      case 'voadora': return { ...base, inclina: 14, rot: .35, mf: [-30, -50], mt: [-6, -34], pf: [20 + 86 * e, 36 + 10 * e], pt: [-10, 50] };   // voadora lateral
      case 'onda': return { ...base, quadril: 40, inclina: 4 * e, mf: [22 + 48 * e, -44], mt: [18 + 48 * e, -40], pf: [36, 40], pt: [-36, 40], aura: e }; // base de cavalo, mãos juntas
      case 'dragao': return { ...base, quadril: 50, mf: [22, -62 - 84 * Math.min(1, pr * 3)], mt: [-4, -40], pf: [14, 26], pt: [-6, 50], aura: 1 };
      case 'giro': return { ...base, rot: pr * Math.PI * 4, mf: [30, -40], mt: [-30, -40], pf: [82, 8], pt: [-62, 14], aura: 1 };                  // chute tornado
      case 'mortal': return { ...base, quadril: 40, rot: -pr * Math.PI * 2, mf: [14, -24], mt: [4, -24], pf: [52 * e + 12, 24 - 20 * e], pt: [-8, 36] };
      case 'furia': { const s = Math.sin(pr * 90) > 0; return { ...base, quadril: 42, inclina: 6, mf: [s ? 92 : 30, -46], mt: [s ? 30 : 92, -42], pf: [36, 42], pt: [-36, 42], aura: 1 }; }
      case 'flipSoco': return { ...base, quadril: 44, rot: girando, mf: [30 + 56 * e, -44], mt: [-30, -40], pf: [14, 28], pt: [-14, 38] };         // gira e soca
      case 'mergulho': return { ...base, quadril: 40, rot: 1.35 * Math.min(1, pr * 5), mf: [4, -72], mt: [-4, -66], pf: [8, 58], pt: [-8, 62] };           // voadora de corpo inteiro: horizontal, pernas para trás
      case 'arremesso': { const g = Math.min(1, Math.max(0, (pr - .3) / .4)); return { ...base, quadril: 36, inclina: 18 - 30 * g, mf: [34 - 14 * g, -28 - 70 * g], mt: [30 - 14 * g, -24 - 70 * g], pf: [34, 34], pt: [-30, 34] }; } // agacha, agarra e levanta
      case 'fatality': { // carrega, soca para cima e comemora
        const t = pr * 2.6;
        if (t < .9) return { ...base, quadril: 34, inclina: -10, mf: [-24, -20], mt: [-30, -26], pf: [36, 34], pt: [-30, 34], aura: Math.min(1, t / .6) };
        if (t < 1.25) return { ...base, quadril: 48, inclina: 16, mf: [26, -112], mt: [-10, -30], pf: [34, 44], pt: [-24, 50], aura: 1 };
        return { ...base, quadril: 58, inclina: 0, mf: [22, -104 + Math.sin(tempo * 12) * 6], mt: [-22, -104 - Math.sin(tempo * 12) * 6], pf: [26, 58], pt: [-26, 58], aura: 1 };
      }
      case 'flipChute': return { ...base, quadril: 44, rot: girando, mf: [22, -60], mt: [-22, -56], pf: [84, -2], pt: [-16, 34] };                 // gira e chuta
    }
    return base;
  }

  function boneco(c, L, tempo, euSou) {
    const P = pose(L, tempo), cor = L.cor, morto = L.e === 3;
    const q = P.quadril;
    c.save();
    c.translate(L.x, L.y - q * K);
    c.scale(L.f * K, K);
    if (P.rot || L.rotS) c.rotate((P.rot || 0) + (L.rotS || 0));
    const ombro = [P.inclina, -42], cabeca = [P.inclina * 1.6, -62];
    c.lineCap = 'round'; c.lineJoin = 'round';
    if (P.aura) { c.fillStyle = `rgba(255,220,100,${.25 * P.aura})`; c.beginPath(); c.arc(0, -10, 70 + Math.sin(tempo * 30) * 4, 0, 7); c.fill(); }
    const tracar = (largura, cor1) => {
      c.strokeStyle = cor1; c.lineWidth = largura;
      membro(c, [0, 0], P.pt, 36, 36, -1); membro(c, [0, 0], P.pf, 36, 36, -1);
      c.beginPath(); c.moveTo(0, 0); c.lineTo(...ombro); c.stroke();
      membro(c, ombro, [ombro[0] + P.mt[0], ombro[1] + P.mt[1] + 42 + 0], 28, 28, 1);
      membro(c, ombro, [ombro[0] + P.mf[0], ombro[1] + P.mf[1] + 42 + 0], 28, 28, 1);
    };
    tracar(12, '#1a0a05cc');
    tracar(7, morto ? '#888' : cor);
    c.strokeStyle = '#f4f4f4'; c.lineWidth = 8; c.beginPath(); c.moveTo(-4, -2); c.lineTo(5, -2); c.stroke(); // faixa na cintura
    // rastro de velocidade nas pontas que vão longe (golpe, giro)
    if (L.m >= 0 || L.fd) for (const [px, py, ancora] of [[P.mf[0] + ombro[0], P.mf[1], 1], [P.pf[0], P.pf[1], 0], [P.mt[0] + ombro[0], P.mt[1], 1], [P.pt[0], P.pt[1], 0]]) {
      if (Math.hypot(px, py) < 58) continue;
      c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 4;
      c.beginPath(); c.arc(0, 0, Math.hypot(px, py), Math.atan2(py, px) - 1.0, Math.atan2(py, px)); c.stroke();
    }
    // faixa na cabeça (kung fu!) com as pontas ao vento
    c.strokeStyle = '#1a0a05cc'; c.fillStyle = morto ? '#999' : tom(cor, .15); c.lineWidth = 3;
    c.beginPath(); c.arc(cabeca[0], cabeca[1], 13, 0, 7); c.fill(); c.stroke();
    c.strokeStyle = '#e63946'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(cabeca[0] - 12, cabeca[1] - 3); c.lineTo(cabeca[0] + 12, cabeca[1] - 3); c.stroke();
    c.lineWidth = 3;
    for (const k of [0, 1]) {
      c.beginPath(); c.moveTo(cabeca[0] - 12, cabeca[1] - 3);
      c.quadraticCurveTo(cabeca[0] - 24, cabeca[1] - 3 + Math.sin(tempo * 9 + k * 2) * 6 + k * 6, cabeca[0] - 36, cabeca[1] + 2 + Math.sin(tempo * 9 + k) * 9 + k * 8);
      c.stroke();
    }
    if (!morto) { c.fillStyle = '#1a0a05'; c.beginPath(); c.arc(cabeca[0] + 6, cabeca[1] + 3, 2.2, 0, 7); c.fill(); }
    else { c.strokeStyle = '#1a0a05'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(cabeca[0] + 3, cabeca[1]); c.lineTo(cabeca[0] + 9, cabeca[1] + 6); c.moveTo(cabeca[0] + 9, cabeca[1]); c.lineTo(cabeca[0] + 3, cabeca[1] + 6); c.stroke(); } // olhos de X
    c.restore();
  }

  // ---------- efeitos ----------
  const popup = (x, y, texto, cor, tam = 28) => pops.push({ x, y, texto, cor, tam, em: performance.now() });
  function faisca(x, y, cor, n, v) {
    for (let i = 0; i < n; i++) { const a = Math.random() * 7, s = v * (.3 + Math.random()); faiscas.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - v * .3, cor, t: .3 + Math.random() * .3, em: performance.now() }); }
  }

  const meu = () => estado?.lutadores.find(j => j.id === eu);

  function desenhar(agora) {
    if (!ativo) return;
    requestAnimationFrame(desenhar);
    let dt = Math.min(.05, (agora - antes) / 1000 || 0); antes = agora;
    const dtReal = dt;
    if (parada > 0) { parada -= dt; dt = 0; if (parada <= 0 && pendente) { estado = pendente; pendente = null; } } // hitstop: congela no impacto
    const W = tela.width, H = tela.height, z = zoom(), [ox, oy] = origem();
    if (fundo.width !== W || fundo.height !== H) pintarFundo();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(fundo, 0, 0);
    if (!estado) { escrever(ctx, 'Conectando…', W / 2, H / 2, 30); return; }
    const tempo = agora / 1000;
    ctx.save();
    ctx.translate(ox + (tremor > 0 ? (Math.random() - .5) * tremor : 0), oy + (tremor > 0 ? (Math.random() - .5) * tremor : 0)); ctx.scale(z, z);
    tremor = Math.max(0, tremor - dtReal * 60);

    // posição suavizada (o servidor manda 30 vezes por segundo)
    const lista = estado.lutadores.slice().sort((a, b) => (a.id === eu) - (b.id === eu));
    for (const L of lista) {
      let s = suaves.get(L.id);
      if (!s) suaves.set(L.id, s = { x: L.x, y: L.y, rot: 0, lie: 0 });
      const k = 1 - Math.pow(.0005, dt);
      s.andando = Math.abs(L.x - s.x) > 3;
      s.x = suave(s.x, L.x, k); s.y = suave(s.y, L.y, k);
      // queda: no ar gira para trás sem parar; ao pousar assenta no chão; ao levantar volta à posição de pé, sempre pelo caminho curto
      const caido = L.e >= 2, noAr = s.y < CHAO - 6, T = 2 * Math.PI;
      if (caido && noAr) { s.rot -= 8 * dt; s.pousou = false; }
      else if (caido) {
        s.pousou = true;
        if (L.ro) s.rot -= 16 * dt; // rolando para longe
        s.alvo = -Math.PI / 2 + T * Math.round((s.rot + Math.PI / 2) / T);
        if (!L.ro) s.rot += (s.alvo - s.rot) * (1 - Math.exp(-16 * dt));
      }
      else if (s.lie > .01 && s.alvo !== undefined) { s.pousou = false; s.rot = s.alvo + Math.PI / 2 * (1 - s.lie); } // levantando, girando devagar até ficar de pé
      else { s.pousou = false; s.rot += (T * Math.ceil(s.rot / T - .001) - s.rot) * (1 - Math.exp(-8 * dt)); }
      if (caido) s.lie += (1 - s.lie) * (1 - Math.exp(-18 * dt)); else s.lie = Math.max(0, s.lie - dt / .7);
      boneco(ctx, { ...L, x: s.x, y: s.y, andando: s.andando, rotS: s.rot, lie: s.lie, ro: L.ro, levanta: !caido && s.lie > .01 }, tempo, L.id === eu);
    }
    // nomes e barras de vida pequenas em cima de cada um
    for (const L of lista) {
      const s = suaves.get(L.id); if (L.e === 3) continue;
      ctx.fillStyle = '#000a'; ctx.fillRect(s.x - 30, s.y - 190, 60, 7);
      ctx.fillStyle = L.v > 50 ? '#52d273' : L.v > 25 ? '#ffd23f' : '#ff4d4d'; ctx.fillRect(s.x - 29, s.y - 189, 58 * L.v / 100, 5);
      escrever(ctx, L.nome, s.x, s.y - 198, 17, L.id === eu ? '#ffe14d' : '#fff', 130);
      if (L.cb > 1) escrever(ctx, `${L.cb} HITS`, s.x, s.y - 224, 20 + Math.min(L.cb, 8) * 2, '#ffa43a');
    }
    // ondas de chi
    for (const [x, y, f, dono] of estado.proj) {
      const g = ctx.createRadialGradient(x, y, 4, x, y, 40);
      g.addColorStop(0, '#fff'); g.addColorStop(.35, '#7fe3ff'); g.addColorStop(1, '#2f7fff00');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 40, 0, 7); ctx.fill();
      ctx.strokeStyle = '#bff3ff'; ctx.lineWidth = 4;
      for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x - f * i * 22, y - 8 + i * 2); ctx.lineTo(x - f * (i * 22 + 26), y + Math.sin(tempo * 40 + i) * 4); ctx.stroke(); }
    }
    // faíscas e textos
    faiscas = faiscas.filter(f => (agora - f.em) / 1000 < f.t);
    for (const f of faiscas) { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 900 * dt; ctx.fillStyle = f.cor; ctx.globalAlpha = 1 - (agora - f.em) / 1000 / f.t; ctx.fillRect(f.x - 3, f.y - 3, 6, 6); }
    ondas = ondas.filter(o => (agora - o.em) / 1000 < .22);
    for (const o of ondas) { // anel de impacto que se abre e some
      const k = (agora - o.em) / 220;
      ctx.globalAlpha = 1 - k; ctx.strokeStyle = o.cor || '#fff'; ctx.lineWidth = 6 * (1 - k) + 1;
      ctx.beginPath(); ctx.arc(o.x, o.y, o.r + (o.max - o.r) * k, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    }
    ctx.globalAlpha = 1;
    pops = pops.filter(p => agora - p.em < 900);
    for (const p of pops) {
      const t = (agora - p.em) / 900;
      ctx.globalAlpha = 1 - t * t;
      escrever(ctx, p.texto, p.x, p.y - t * 70, p.tam * (1 + (1 - t) * .3), p.cor);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    if (clarao > 0) { ctx.fillStyle = `rgba(255,255,255,${clarao})`; ctx.fillRect(0, 0, W, H); clarao = Math.max(0, clarao - dt * 2); }
    hud(W, H);
  }

  function hud(W, H) {
    const j = estado.lutadores.slice().sort((a, b) => b.pontos - a.pontos || b.v - a.v);
    const mostrar = j.slice(0, 6); if (!mostrar.some(x => x.id === eu) && meu()) mostrar.push(meu());
    const largo = Math.min(210, (W - 24) / mostrar.length - 8);
    mostrar.forEach((L, i) => {
      const x = 12 + i * (largo + 8), sou = L.id === eu;
      ctx.fillStyle = '#000b'; ctx.beginPath(); ctx.roundRect(x, 10, largo, 46, 10); ctx.fill();
      ctx.fillStyle = L.cor; ctx.fillRect(x, 14, 5, 38);
      ctx.fillStyle = '#fff3'; ctx.fillRect(x + 12, 34, largo - 22, 8);
      ctx.fillStyle = L.v > 50 ? '#52d273' : L.v > 25 ? '#ffd23f' : '#ff4d4d'; ctx.fillRect(x + 12, 34, (largo - 22) * L.v / 100, 8);
      ctx.fillStyle = '#7fe3ff'; ctx.fillRect(x + 12, 45, (largo - 22) * L.c / 100, 4);
      ctx.font = '700 13px system-ui'; ctx.textAlign = 'left'; ctx.fillStyle = sou ? '#ffe14d' : '#fff';
      ctx.fillText(L.nome, x + 12, 28, largo - 56);
      ctx.textAlign = 'right'; ctx.fillText(`${L.pontos} pts`, x + largo - 8, 28);
    });
    // relógio e rodada
    escrever(ctx, Math.ceil(estado.tempo), W / 2, 92, 34, estado.tempo < 10 ? '#ff6b5a' : '#fff');
    if (estado.torneio && estado.chave?.atual) {
      const c = estado.chave, total = Math.ceil(Math.log2(c.rod[0].length * 2)), r = c.rod.length - 1;
      const fase = r === total - 1 ? 'FINAL' : r === total - 2 ? 'SEMIFINAL' : `${r + 1}ª FASE`, [a, b, pa, pb] = c.atual;
      escrever(ctx, `${fase} · ${nomeDe(a)} ${pa} × ${pb} ${nomeDe(b)}`, W / 2, 114, 15, '#ffd9a0', W - 30);
    } else escrever(ctx, `Rodada ${estado.rodada}/${estado.total}`, W / 2, 114, 15, '#ffd9a0');

    const eu_ = meu();
    if (eu_) { // minha energia, grande, embaixo
      const x = 16, y = H - BARRA - 34, w = Math.min(320, W * .4);
      ctx.fillStyle = '#000b'; ctx.beginPath(); ctx.roundRect(x - 6, y - 24, w + 12, 54, 12); ctx.fill();
      ctx.fillStyle = '#fff3'; ctx.fillRect(x, y, w, 16);
      ctx.fillStyle = eu_.c >= 100 ? `hsl(${(performance.now() / 4) % 360},90%,60%)` : '#7fe3ff'; ctx.fillRect(x, y, w * eu_.c / 100, 16);
      ctx.fillStyle = '#ffffff99'; for (const [m] of [[20], [35], [40]]) ctx.fillRect(x + w * m / 100 - 1, y, 2, 16);
      ctx.font = '800 13px system-ui'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff';
      ctx.fillText(eu_.c >= 100 ? 'CHI CHEIO! ↓ ↓ + J = FÚRIA' : `CHI ${eu_.c}%  (onda 20 · mortal 30 · dragão 35 · furacão 40 · fúria 100)`, x, y - 8, w);
    }
    if (ajuda && celular === false && !(estado.torneio && estado.fase === 'chave')) {
      ctx.font = '600 12px system-ui'; ctx.textAlign = 'right'; ctx.fillStyle = '#ffffffaa';
      ctx.fillText('H: esconder ajuda', W - 14, 72);
      const linhas = ['A D / ← →  anda · W / Espaço  pula alto (sem voar!) · S  agacha', 'toque duplo ← →  arrancada / esquiva', 'pule + ← ou →  mortal; no mortal J/K giram e batem', 'MOUSE: botão esquerdo soco · direito chute · meio arremesso', 'duplo clique: soco = onda · chute = furacão', 'segurar: soco = dragão · chute = mergulho', 'os dois botões juntos = fúria (chi cheio)', 'L / Shift defende · S + clique = gancho / rasteira', 'ou no teclado: J soco · K chute', '— COMBOS (acertou? emende rápido) —', 'clique em golpes diferentes para emendar combos', 'não repita o mesmo golpe!', '— SEQUÊNCIAS DE TECLAS (opcional) —', '↓ → + J   onda de chi', '↓ → + K   mergulho (voadora de corpo inteiro)', '↓ ← + J   arremesso (joga por cima do ombro)', '→ ↓ → + J   dragão', '↓ ← + K   furacão', '↓ ↑ + K   mortal (cambalhota)', '↓ ↓ + J   fúria (chi cheio)'];
      linhas.forEach((l, i) => { ctx.fillStyle = l.startsWith('—') ? '#ffd23f' : '#fff'; ctx.fillText(l, W - 14, 84 + i * 17); });
    }
    if (estado.fase === 'espera') {
      ctx.fillStyle = '#000a'; ctx.beginPath(); ctx.roundRect(W / 2 - 250, H / 2 - 120, 500, 190, 20); ctx.fill();
      escrever(ctx, `RODADA ${estado.rodada}`, W / 2, H / 2 - 70, 30, '#ffd23f');
      escrever(ctx, Math.ceil(estado.espera), W / 2, H / 2 - 20, 56);
      escrever(ctx, 'Quem digita melhor, bate mais forte!', W / 2, H / 2 + 28, 18, '#fff', 480);
      escrever(ctx, 'Emende golpes diferentes e use as sequências especiais.', W / 2, H / 2 + 52, 15, '#ffd9a0', 480);
    } else if (estado.fase === 'fimRodada') {
      if (agora < fatAte) { // fatality: letreiro vermelho tremendo
        const k = 1 + Math.sin(agora / 60) * .03;
        ctx.fillStyle = '#0007'; ctx.fillRect(0, H * .12, W, 110);
        escrever(ctx, 'FATALITY', W / 2 + (Math.random() - .5) * 4, H * .12 + 78, 80 * k, '#ff2a2a', W - 30);
      }
      escrever(ctx, estado.vencedor === '—' ? 'EMPATE!' : `${estado.vencedor} venceu a rodada!`, W / 2, H / 2 + 40, 36, '#ffd23f', W - 30);
    }
    if (estado.torneio) {
      if (estado.fase === 'chave') desenharChave(W, H);
      if (anuncio && performance.now() < anuncio.ate) { ctx.fillStyle = '#000b'; ctx.fillRect(0, H * .16, W, 70); escrever(ctx, anuncio.texto, W / 2, H * .16 + 30, 24, '#ffd23f', W - 20); if (anuncio.extra) escrever(ctx, anuncio.extra, W / 2, H * .16 + 56, 15, '#fff', W - 20); }
      if (espectador()) escrever(ctx, 'Você está assistindo: torça com 1 2 3 4 ou pelos botões', W / 2, H - BARRA - 130, 15, '#ffffffcc', W - 20);
      const agoraT = performance.now();
      torcidas = torcidas.filter(t => agoraT - t.em < 2400);
      for (const t of torcidas) {
        const k = (agoraT - t.em) / 2400; ctx.globalAlpha = 1 - k * k;
        escrever(ctx, EMOJIS[t.e], t.x * W, H - BARRA - 190 - k * (H * .45), 38);
        escrever(ctx, t.nome, t.x * W, H - BARRA - 166 - k * (H * .45), 12, '#fff', 90);
        ctx.globalAlpha = 1;
      }
    }
    atualizarCaixa();
  }

  jogos.luta = {
    boneco, // exposto para a folha de poses de teste
    iniciar() {
      if (ativo) return;
      torcidas = []; anuncio = null; minhaAposta = 0;
      ativo = true; estado = null; pops = []; faiscas = []; suaves = new Map(); apertadas.clear(); tremor = clarao = parada = fatAte = 0; pendente = null; ondas = []; fundo.width = 0;
      tela.style.display = 'block';
      $('mudo').hidden = false;
      antes = performance.now();
      requestAnimationFrame(desenhar);
    },
    receber(m) {
      if (m.t === 'estado') {
        if (m.fase === 'chave' && estado?.fase !== 'chave') minhaAposta = 0; // nova luta: aposta nova
        if (parada > 0) pendente = m; else estado = m;
        for (const ev of m.ev) {
          const [tipo] = ev;
          if (tipo === 'hit') {
            const [, x, y, dano, cb, quem] = ev, sou = quem === eu;
            const f = Math.min(1, dano / 14);
            faisca(x, y, '#ffe14d', 10 + Math.min(14, dano | 0), 460); faisca(x, y, '#fff', 6, 320);
            ondas.push({ x, y, r: 10, max: 50 + f * 70, em: performance.now() });
            parada = .04 + f * .07; tremor = Math.max(tremor, 6 + f * 14);
            S.pancada?.(.4 + f * .6);
            popup(x, y - 30, String(Math.round(dano)), sou ? '#ffe14d' : '#fff', sou ? 30 : 22);
            if (cb >= 3 && sou) popup(x, y - 66, `COMBO x${cb}!`, '#ff8a1f', 30 + cb * 2);
            S.estouro?.();
          } else if (tipo === 'bloq') { faisca(ev[1], ev[2], '#9be7ff', 8, 220); ondas.push({ x: ev[1], y: ev[2], r: 8, max: 40, em: performance.now(), cor: '#9be7ff' }); parada = .03; S.escudo?.(); }
          else if (tipo === 'esp') {
            const nome = NOMES[ev[1]];
            popup(ev[2], ev[3] - 140, TITULO[nome], '#7fe3ff', 36); S.poder?.();
            if (nome === 'furia' || nome === 'dragao') { tremor = 16; faisca(ev[2], ev[3] - 30, '#ffd23f', 24, 420); }
          } else if (tipo === 'torce') { torcidas.push({ e: ev[2], x: .08 + Math.random() * .84, em: performance.now(), nome: ev[3] }); S.estouro?.();
          } else if (tipo === 'luta') { anuncio = { texto: ev[1] === '—' ? 'Luta sem vencedor' : `🏆 ${ev[1]} venceu a luta!`, extra: ev[2].length ? `Apostaram certo (+3): ${ev[2].join(', ')}` : '', ate: performance.now() + 6000 }; S.campeao?.();
          } else if (tipo === 'fat0') { fatAte = performance.now() + 4200; S.poder?.();
          } else if (tipo === 'fat1') { tremor = 46; clarao = 1; parada = .3; faisca(ev[1], ev[2], '#ff3030', 70, 700); ondas.push({ x: ev[1], y: ev[2], r: 20, max: 220, em: performance.now(), cor: '#ff4040' }); S.capotar?.(); S.pancada?.(1);
          } else if (tipo === 'ko') { tremor = 30; clarao = .5; parada = .2; faisca(ev[1], ev[2] - 60, '#ff5a4f', 40, 560); popup(ev[1], ev[2] - 120, 'K.O.!', '#ff4d4d', 56); S.capotar?.(); }
        }
      } else if (m.t === 'fim') {
        ativo = false; apertadas.clear(); caixa.style.display = 'none';
        tela.style.display = 'none';
        $('mudo').hidden = true;
        $('resTitulo').textContent = m.campeao ? `🏆 Campeão do torneio: ${m.campeao}` : 'Fim da luta';
        $('resLista').replaceChildren();
        m.jogadores.sort((a, b) => b.pontos - a.pontos).forEach((j, i) => item($('resLista'), `${['🥇', '🥈', '🥉'][i] || `${i + 1}º`} ${j.nome}: ${j.pontos} pts · ${j.vitorias} rodada(s) · ${j.kos} K.O. · maior combo ${j.maiorCombo}`, j.cor));
        $('oficina').hidden = true;
        $('voltar').hidden = false;
        mostrar('resultado');
        S.campeao?.();
      }
    },
  };
  addEventListener('keydown', e => { if (ativo && e.key.toLowerCase() === 'h') ajuda = !ajuda; });

  // capa do jogo no menu
  const c = $('arteLuta').getContext('2d');
  const ceu = c.createLinearGradient(0, 0, 0, 240);
  ceu.addColorStop(0, '#2b1650'); ceu.addColorStop(.6, '#c8456b'); ceu.addColorStop(1, '#ffb066');
  c.fillStyle = ceu; c.fillRect(0, 0, 480, 240);
  c.fillStyle = '#ffe9b0'; c.beginPath(); c.arc(360, 80, 34, 0, 7); c.fill();
  c.fillStyle = '#3a1a4a'; c.beginPath(); c.moveTo(0, 190); c.lineTo(90, 120); c.lineTo(190, 190); c.lineTo(300, 110); c.lineTo(480, 190); c.lineTo(480, 240); c.lineTo(0, 240); c.fill();
  c.fillStyle = '#4a3226'; c.fillRect(0, 190, 480, 50);
  for (const [x, f, cor, m, pr] of [[150, 1, '#4cc9f0', 0, .5], [330, -1, '#ff5a5f', 1, .5]]) {
    c.save(); c.translate(x, 0); c.scale(1.3, 1.3); c.translate(-x, 0);
    boneco(c, { x, y: 145, f, cor, e: 0, m, pr, ag: 0, df: 0 }, 1, false); c.restore();
  }
  c.fillStyle = '#ffe14d'; c.beginPath(); c.arc(240, 120, 12, 0, 7); c.fill();
  c.fillStyle = '#fff8'; c.beginPath(); c.arc(240, 120, 22, 0, 7); c.fill();
})();
