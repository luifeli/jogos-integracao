// Cliente da Luta de Palitos: manda as teclas e desenha os bonecos de kung fu que o servidor calcula.
(() => {
  const NOMES = ['soco', 'chute', 'gancho', 'rasteira', 'socoAr', 'voadora', 'onda', 'dragao', 'giro', 'mortal', 'flipSoco', 'flipChute', 'furia', 'mergulho', 'fatality', 'arremesso']; // mesma ordem do servidor
  const TITULO = { onda: 'ONDA DE CHI!', dragao: 'DRAGÃO SOBE!', giro: 'FURACÃO!', furia: 'FÚRIA DO MESTRE!', mortal: 'MORTAL!', mergulho: 'MERGULHO!', arremesso: 'ARREMESSO!' };
  const ARENA = { w: 1600, h: 700 }, CHAO = 600;
  // fatalities (mesma tabela do servidor): golpes/lanca/impacto em segundos; yf = altura do destino; ny = altura da legenda
  const seq = (a, b, p) => { const r = []; for (let t = a; t < b; t += p) r.push(+t.toFixed(2)); return r; };
  const FATS = [
    { nome: 'CHUVA DE SOCOS', golpes: seq(.9, 3.1, .2), lanca: 3.2, impacto: 3.55, yf: 230, ny: 130, nota: 'Colado no prédio...' },
    { nome: 'FURACÃO DE CHUTES', golpes: seq(1, 2.9, .3), lanca: 3.1, impacto: 4.7, yf: 600, ny: 380, nota: 'Plantando bananeira!' },
    { nome: 'QUEBRA-OSSOS', golpes: [1, 1.9, 2.8], lanca: 3.6, impacto: 4.4, yf: 520, ny: 330, nota: 'Coleta de lixo!' },
    { nome: 'FÚRIA DO DRAGÃO', golpes: [1, 1.7, 2.4], lanca: 3, impacto: 4, yf: 330, ny: 215, nota: 'Varal humano!' },
    { nome: 'PISÃO DO MESTRE', golpes: seq(.9, 2.78, .17), lanca: 3, impacto: 3.7, yf: 590, ny: 460, nota: 'Panqueca!' },
  ];
  const BARRA = 62, K = 1; // tamanho do desenho do boneco
  const TECLAS = { a: 'e', arrowleft: 'e', d: 'd', arrowright: 'd', w: 'c', arrowup: 'c', ' ': 'c', s: 'b', arrowdown: 'b', j: 'soco', z: 'soco', k: 'chute', x: 'chute', l: 'def', c: 'def', shift: 'def' };
  let estado = null, ativo = false, antes = 0, tremor = 0, clarao = 0, ajuda = true;
  let fatNome = '', rec = 0, fatAte = 0, pops = [], faiscas = [], ondas = [], suaves = new Map(), parada = 0, pendente = null;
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
    for (let i = 0, q = 11; i < 70; i++) { q = q * 16807 % 2147483647; const x = q % 1600; q = q * 16807 % 2147483647; const y = q % 300; c.fillStyle = 'rgba(255,255,255,' + (.25 + (i % 5) * .12) + ')'; c.fillRect(x, y, 1 + i % 2, 1 + i % 2); } // estrelas
    // lua e prédios ao fundo
    c.fillStyle = '#f2ecd0'; c.beginPath(); c.arc(1240, 150, 46, 0, 7); c.fill();
    c.fillStyle = '#0b0614';
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    for (let camada = 0; camada < 2; camada++) {
      for (let x = -20; x < 1650;) {
        const w = 90 + rnd() * 110, h = (camada ? 200 : 300) + rnd() * 220;
        const gr = c.createLinearGradient(0, CHAO - h, 0, CHAO); gr.addColorStop(0, camada ? '#2a1a48' : '#150c2c'); gr.addColorStop(1, camada ? '#4a2a60' : '#241240');
        c.fillStyle = gr; c.fillRect(x, CHAO - h, w, h);
        c.fillStyle = camada ? '#ffffff12' : '#ffffff0a'; c.fillRect(x, CHAO - h, 3, h); c.fillRect(x, CHAO - h, w, 4); // quina iluminada e laje
        if (rnd() < .5) { c.fillStyle = camada ? '#1a0f2e' : '#0b0618'; c.fillRect(x + w * .2, CHAO - h - 14, w * .25, 14); } // caixa de ar-condicionado
        if (rnd() < .4) { c.fillRect(x + w * .7, CHAO - h - 36, 3, 36); c.fillStyle = '#ff3a3a'; c.fillRect(x + w * .7 - 1, CHAO - h - 38, 5, 4); } // antena com luz vermelha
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
    const neblina = c.createLinearGradient(0, CHAO - 260, 0, CHAO); neblina.addColorStop(0, '#c8508a00'); neblina.addColorStop(1, '#c8508a44'); c.fillStyle = neblina; c.fillRect(-100, CHAO - 260, 1800, 260); // névoa rosa na rua
    // asfalto e calçada
    const chao = c.createLinearGradient(0, CHAO, 0, 700);
    chao.addColorStop(0, '#3b3b46'); chao.addColorStop(1, '#17171c');
    c.fillStyle = chao; c.fillRect(-100, CHAO, 1800, 200);
    c.fillStyle = '#7a7a86'; c.fillRect(-100, CHAO - 4, 1800, 10); // meio-fio
    c.fillStyle = '#e8d04a99'; for (let x = 0; x < 1600; x += 160) c.fillRect(x, CHAO + 60, 80, 8); // faixa
    for (const [x, , , cor] of [[260, 0, 0, '#ff3c8e'], [1150, 0, 0, '#3cf0ff'], [720, 0, 0, '#ffe14d']]) { const rf = c.createRadialGradient(x, CHAO + 50, 4, x, CHAO + 50, 130); rf.addColorStop(0, cor + '55'); rf.addColorStop(1, cor + '00'); c.fillStyle = rf; c.fillRect(x - 140, CHAO, 280, 120); } // reflexo dos letreiros no asfalto molhado
    for (let i = 0, q = 5; i < 90; i++) { q = q * 16807 % 2147483647; const x = q % 1700 - 50; q = q * 16807 % 2147483647; const y = CHAO + 8 + q % 90; c.fillStyle = i % 3 ? '#00000030' : '#ffffff0d'; c.fillRect(x, y, 10 + i % 14, 2); } // textura do asfalto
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
  const MOLE = { quadril: 30, inclina: 10, rot: 0, aura: 0, mf: [8, -6], mt: [-12, -2], pf: [10, 54], pt: [-8, 58] };   // pendurado, largado
  const COLADO = { quadril: 40, inclina: 0, rot: 0, aura: 0, mf: [46, -52], mt: [-46, -52], pf: [34, 54], pt: [-34, 54] }; // estrela: braços e pernas abertos
  const pose = (L, tempo) => {
    if (L.fixa) return L.fixa;
    if (L.ro) return BOLA;
    const p = poseBase(L, tempo);
    if (!(L.lie > .01)) return p;
    if (!L.levanta) return misturar(p, L.e === 3 ? MORTO : DEITADO, L.lie);
    const u = 1 - L.lie; // levantar em etapas: deitado, senta, ajoelha, fica de pé
    return u < .4 ? misturar(DEITADO, SENTADO, u / .4) : u < .75 ? misturar(SENTADO, AJOELHADO, (u - .4) / .35) : misturar(AJOELHADO, p, (u - .75) / .25);
  };
  const fe = u => { u = Math.min(1, Math.max(0, u)); return u * u * (3 - 2 * u); };
  const golpeFase = ph => Math.sin((((ph + .5) % 1) + 1) % 1 * Math.PI); // 1 no instante do golpe
  const ciclo = (t, t0, p) => ((((t - t0) / p) % 1) + 1) % 1;
  // vencedor na fatality: cada uma tem sua coreografia (carga, golpes, golpe final, olhar o destino, comemorar)
  function poseFat(L, base, tempo) {
    const t = L.ft || 0, k = L.fk || 0, D = FATS[k], T = D.lanca, I = D.impacto;
    const carga = { ...base, quadril: 34, inclina: -10, mf: [-24, -20], mt: [-30, -26], pf: [36, 34], pt: [-30, 34], aura: Math.min(1, t / .6) };
    const olha = { ...base, quadril: 58, inclina: -8, mf: [34, -98], mt: [-20, -34], pf: [30, 58], pt: [-28, 58], aura: .5 }; // mão na testa, olhando para longe
    const festa = { ...base, quadril: 58, inclina: 0, mf: [22, -104 + Math.sin(tempo * 12) * 6], mt: [-22, -104 - Math.sin(tempo * 12) * 6], pf: [26, 58], pt: [-26, 58], aura: 1 };
    if (t < .8) return carga;
    if (t >= I) return festa;
    if (k === 0) { // rajada de socos, no fim com as duas mãos, e um soco final
      if (t < T) { const ph = (t - .9) / .2, par = Math.floor(ph) & 1, e = golpeFase(ph), dois = t > 2.6, ext = [26 + 70 * e, -48], rep = [-10, -30];
        return { ...base, quadril: 56, inclina: 8 * e, mf: !par || dois ? ext : rep, mt: par || dois ? ext : rep, pf: [34, 56], pt: [-32, 56], aura: .6 }; }
      return { ...base, quadril: 54, inclina: 20, mf: [104, -62], mt: [-14, -28], pf: [40, 54], pt: [-36, 54], aura: 1 };
    }
    if (k === 1) { // chute frontal, chute lateral e furacão girando; no fim, chute subindo que manda ele para o céu
      if (t < T) { const ph = (t - 1) / .3, i = Math.max(0, Math.floor(ph)), tp = i % 3, e = golpeFase(ph), par = i & 1;
        if (tp === 0) return { ...base, inclina: -14 * e, mf: [22, -64], mt: [-20, -56], pf: par ? [26, 58] : [10 + 92 * e, 52 - 88 * e], pt: par ? [10 + 92 * e, 52 - 88 * e] : [-26, 58], aura: .6 };
        if (tp === 1) return { ...base, inclina: -26 * e, mf: [20, -70], mt: [-16, -50], pf: [14 + 84 * e, 56 - 40 * e], pt: [-26, 58], aura: .6 };
        return { ...base, rot: ciclo(t, 1, .3) * Math.PI * 2, mf: [30, -40], mt: [-30, -40], pf: [82, 10], pt: [-62, 18], aura: 1 };
      }
      return t < T + .35 ? { ...base, quadril: 50, inclina: -18, mf: [22, -64], mt: [-20, -56], pf: [26, -66], pt: [-20, 58], aura: 1 } : olha;
    }
    if (k === 2) { // agarra, levanta e arrebenta no chão três vezes; depois gira e joga na lixeira
      if (t < 1) return { ...base, quadril: 50, inclina: 14, mf: [64, -44], mt: [58, -40], pf: [34, 50], pt: [-30, 50], aura: .8 };
      if (t < T) { const u = ciclo(t, 1, .9);
        return { ...base, quadril: 50 + 8 * u, inclina: 20 * (1 - u), mf: [34, -10 - 100 * u], mt: [30, -10 - 100 * u], pf: [34, 50 + 8 * u], pt: [-30, 50 + 8 * u], aura: 1 }; }
      if (t < T + .4) { const u = fe((t - T) / .4); return { ...base, quadril: 56, inclina: -10 + 34 * u, mf: [suave(-30, 100, u), -70], mt: [suave(-34, 96, u), -66], pf: [34, 56], pt: [-30, 56], aura: 1 }; }
      return { ...base, quadril: 58, inclina: 0, mf: [28, -34], mt: [-28, -34], pf: [30, 58], pt: [-28, 58], aura: .5 };
    }
    if (k === 3) { // agacha e sobe com ganchos cada vez mais altos; o último joga ele no poste
      if (t < T) { const u = ciclo(t, 1, .7), w = 1 - u, q = 58 - 14 * u * u;
        return { ...base, quadril: q, inclina: 6 + 6 * w, mf: [26, -30 - 100 * w], mt: [-8, -34], pf: [32, q], pt: [-28, q], aura: 1 }; }
      return t < T + .4 ? { ...base, quadril: 62, inclina: 12, mf: [30, -142], mt: [-8, -40], pf: [32, 62], pt: [-28, 62], aura: 1 } : olha;
    }
    // k === 4: palmadas no chão e joelhadas, agacha, pula alto e despenca com os pés em cima dele
    if (t < 2.78) { const ph = (t - .9) / .17, i = Math.max(0, Math.floor(ph)), e = golpeFase(ph), par = i & 1;
      if (i % 3 === 2) return { ...base, quadril: 56, inclina: 10, mf: [30, -50], mt: [-6, -40], pf: [34 + 8 * e, 56 - 34 * e], pt: [-30, 56], aura: .8 };
      return { ...base, quadril: 54, inclina: 24, mf: par ? [74 * e + 10, 8 + 10 * e] : [-6, -30], mt: par ? [-6, -30] : [74 * e + 10, 8 + 10 * e], pf: [34, 54], pt: [-32, 54], aura: .8 }; }
    if (t < T) return { ...base, quadril: 44, inclina: 14, mf: [10, -20], mt: [4, -18], pf: [38, 44], pt: [-34, 44], aura: 1 };
    return (t - T) / (I - T) < .45 ? { ...base, quadril: 64, inclina: 10, mf: [22, -92], mt: [-6, -92], pf: [14, 30], pt: [-10, 38], aura: 1 }
      : { ...base, quadril: 62, inclina: 16, mf: [10, -60], mt: [-6, -60], pf: [10, 62], pt: [-8, 62], aura: 1 };
  }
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
      case 'fatality': return poseFat(L, base, tempo);
      case 'flipChute': return { ...base, quadril: 44, rot: girando, mf: [22, -60], mt: [-22, -56], pf: [84, -2], pt: [-16, 34] };                 // gira e chuta
    }
    return base;
  }

  // derrotado na fatality: cada uma termina de um jeito. xv/vf = posição e lado do vencedor
  const PENDURADO = { quadril: 40, inclina: 0, rot: 0, aura: 0, mf: [4, -96], mt: [-4, -96], pf: [8, 56], pt: [-6, 60] };
  const fincado = ft => ({ quadril: 30, inclina: 0, rot: 0, aura: 0, mf: [10, -78], mt: [-10, -78], pf: [20 + Math.sin(ft * 9) * 10, 56], pt: [-20 - Math.sin(ft * 9 + 1) * 10, 56] }); // de cabeça para baixo, chutando o ar
  function fatAlvo(F, ft, x0, y0, xv, vf) {
    const D = FATS[F.k], k = F.k, T = D.lanca, I = D.impacto, xf = F.xf, CH = CHAO;
    const ob = (x, hipY, fixa, rot) => ({ x, y: hipY + fixa.quadril, fixa, rotS: rot, lie: 0 });
    if (ft < .8) return null;
    const sobe = fe((ft - .8) / .35), jit = Math.sin(ft * 40) * 3, alt = h => suave(CH - 20, CH - h, sobe), soma = p => D.golpes.reduce((a, g) => a + fe((ft - g) / p), 0);
    const n = soma(.25), vai = (ft - T) / (I - T);
    if (k === 0) { // preso no ar levando soco, arremessado e colado no prédio
      if (ft < T) return ob(x0 + jit, alt(130), MOLE, Math.sin(ft * 14) * .22);
      if (ft < I) { const u = fe(vai); return ob(suave(x0, xf, u), suave(CH - 130, D.yf, u) - Math.sin(u * Math.PI) * 90, MOLE, (1 - u) * -12); }
      return ob(xf, D.yf + Math.min(90, (ft - I) * 16), COLADO, 0);
    }
    if (k === 1) { // cada chute lança mais alto; o último o manda para fora da tela; volta de cabeça e se finca no asfalto
      const h1 = 125 + 26 * D.golpes.length, f0 = I - .7;
      if (ft < T) return ob(x0 + jit, alt(125 + 26 * n), MOLE, Math.sin(ft * 14) * .22 + n * .9);
      if (ft < T + .8) { const u = fe((ft - T) / .8); return ob(x0, CH - h1 - 1500 * u, MOLE, u * 12); }
      if (ft < f0) return ob(x0, -1500, MOLE, 0);
      if (ft < I) { const u = (ft - f0) / .7; return ob(x0, suave(-1000, CH - 72, u * u), fincado(ft), Math.PI); }
      return ob(x0, CH - 72, fincado(ft), Math.PI);
    }
    if (k === 2) { // agarrado deitado: sobe sobre a cabeça e desce no chão a cada golpe; depois voa para a lixeira
      if (ft < T) { const u = ciclo(ft, 1, .9);
        return ob(suave(x0, xv + vf * suave(55, 8, u), sobe), suave(CH - 20, CH - 20 - 195 * u, sobe), MOLE, -Math.PI / 2); }
      if (ft < I) { const u0 = ciclo(T, 1, .9), u = fe(vai);
        return ob(suave(xv + vf * suave(55, 8, u0), xf, u), suave(CH - 20 - 195 * u0, CH - 85, u) - Math.sin(u * Math.PI) * 230, MOLE, -Math.PI / 2 + u * Math.PI * 3.5); }
      return ob(xf, CH - 85, fincado(ft), Math.PI);
    }
    if (k === 3) { // ganchos o jogam cada vez mais alto (e rodando); o último o prende pelo cinto no braço do poste
      const h3 = 125 + 62 * D.golpes.length, yl = 426;
      if (ft < T) return ob(x0 + jit, alt(125 + 62 * n), MOLE, Math.sin(ft * 14) * .22 + n * 2.2);
      if (ft < I) { const u = fe(vai); return ob(suave(x0, xf, u), suave(CH - h3, yl, u) - Math.sin(u * Math.PI) * 170, MOLE, suave(D.golpes.length * 2.2, Math.PI * 4, u)); }
      const sw = Math.sin((ft - I) * 2.4) * Math.exp(-(ft - I) * .35);
      return ob(xf + sw * 30, yl, PENDURADO, sw * .3);
    }
    // k === 4: fica deitado levando pancada e vira panqueca no pisão
    if (ft >= I) return { achata: .13, x: x0 };
    return { x: x0 + (ft < T ? jit : 0), y: y0 - (ft < T ? Math.abs(Math.sin(ft * 18)) * 10 : 0) };
  }
  // vencedor: só o pisão (4) tira ele do lugar, pula e cai em cima do derrotado
  function fatV(F, ft, xv, yv, xa) {
    if (F.k !== 4 || ft < FATS[4].lanca) return null;
    const u = (ft - FATS[4].lanca) / (FATS[4].impacto - FATS[4].lanca);
    return u < 1 ? { x: suave(xv, xa, fe(u)), y: yv - 300 * Math.sin(u * Math.PI) } : { x: xa };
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
    // desenho detalhado: membros afinando, gi branco, camisa do time, volume com luz e sombra
    const PELE = morto ? '#9a9a9a' : '#e9b88c', CALCA = morto ? '#777' : '#f1ecde', CAMISA = morto ? '#888' : cor, SOMBRA = '#12060a';
    const osso = (p, q, w1, w2, cor1) => {
      const ang = Math.atan2(q[1] - p[1], q[0] - p[0]) + Math.PI / 2, nx = Math.cos(ang), ny = Math.sin(ang);
      const forma = (ex, cor2) => {
        c.fillStyle = cor2; c.beginPath();
        c.moveTo(p[0] + nx * (w1 / 2 + ex), p[1] + ny * (w1 / 2 + ex)); c.lineTo(q[0] + nx * (w2 / 2 + ex), q[1] + ny * (w2 / 2 + ex));
        c.lineTo(q[0] - nx * (w2 / 2 + ex), q[1] - ny * (w2 / 2 + ex)); c.lineTo(p[0] - nx * (w1 / 2 + ex), p[1] - ny * (w1 / 2 + ex)); c.closePath(); c.fill();
        c.beginPath(); c.arc(p[0], p[1], w1 / 2 + ex, 0, 7); c.arc(q[0], q[1], w2 / 2 + ex, 0, 7); c.fill();
      };
      forma(1.8, SOMBRA); forma(0, cor1);
      const l = nx + ny < 0 ? 1 : -1; // lado da luz (cima e esquerda)
      c.lineCap = 'round';
      c.strokeStyle = tom(cor1, .38); c.lineWidth = Math.max(1.6, w1 * .2);
      c.beginPath(); c.moveTo(p[0] + l * nx * w1 * .26, p[1] + l * ny * w1 * .26); c.lineTo(q[0] + l * nx * w2 * .26, q[1] + l * ny * w2 * .26); c.stroke();
      c.strokeStyle = tom(cor1, -.3); c.lineWidth = Math.max(1.4, w1 * .16);
      c.beginPath(); c.moveTo(p[0] - l * nx * w1 * .34, p[1] - l * ny * w1 * .34); c.lineTo(q[0] - l * nx * w2 * .34, q[1] - l * ny * w2 * .34); c.stroke();
    };
    const dobrar = (a, e, o1, o2, d) => { // joelho/cotovelo para o lado certo
      const dx = e[0] - a[0], dy = e[1] - a[1], len = Math.hypot(dx, dy) || 1, dd = Math.min(len, o1 + o2 - .5), ux = dx / len, uy = dy / len;
      const p = (dd * dd + o1 * o1 - o2 * o2) / (2 * dd), h = Math.sqrt(Math.max(0, o1 * o1 - p * p));
      return [[a[0] + ux * p - uy * h * d, a[1] + uy * p + ux * h * d], [a[0] + ux * dd, a[1] + uy * dd]];
    };
    const perna = alvo => {
      const [m, f] = dobrar([0, 0], alvo, 36, 36, -1);
      osso([0, 0], m, 16, 12, CALCA); osso(m, f, 12, 8.5, CALCA);
      c.fillStyle = '#c9c2ae'; c.beginPath(); c.arc(m[0], m[1], 4.5, 0, 7); c.fill(); // joelho
      c.fillStyle = SOMBRA; c.beginPath(); c.ellipse(f[0] + 4, f[1] + 2, 11, 6.5, 0, 0, 7); c.fill();
      c.fillStyle = morto ? '#666' : '#c8302f'; c.beginPath(); c.ellipse(f[0] + 4, f[1] + 1.4, 9.2, 5, 0, 0, 7); c.fill(); // tênis
      c.fillStyle = '#fff'; c.fillRect(f[0] - 3, f[1] + 3.5, 14, 2);
    };
    const braco = alvo => {
      const [m, h] = dobrar(ombro, alvo, 28, 28, 1);
      osso(ombro, m, 11, 9, CAMISA); osso(m, h, 8.5, 7, PELE);
      c.strokeStyle = '#f4f4f4'; c.lineWidth = 3; c.beginPath(); c.moveTo(m[0] + (h[0] - m[0]) * .45, m[1] + (h[1] - m[1]) * .45); c.lineTo(h[0], h[1]); c.stroke(); // faixa na mão
      c.fillStyle = SOMBRA; c.beginPath(); c.arc(h[0], h[1], 6.6, 0, 7); c.fill();
      c.fillStyle = PELE; c.beginPath(); c.arc(h[0], h[1], 5.2, 0, 7); c.fill();
    };
    osso(ombro, cabeca, 8, 8, PELE); // pescoço
    perna([P.pt[0], P.pt[1]]);
    perna([P.pf[0], P.pf[1]]);
    braco([ombro[0] + P.mt[0], ombro[1] + P.mt[1] + 42]);
    osso([0, 0], ombro, 17, 25, CAMISA); // tronco
    c.fillStyle = tom(CAMISA, -.25); c.beginPath(); c.moveTo(ombro[0] - 3, ombro[1] + 2); c.lineTo(ombro[0] + 4, ombro[1] + 12); c.lineTo(ombro[0] + 8, ombro[1] + 2); c.closePath(); c.fill(); // gola em V
    c.fillStyle = PELE; c.beginPath(); c.moveTo(ombro[0] - 1, ombro[1] + 2); c.lineTo(ombro[0] + 3.5, ombro[1] + 9); c.lineTo(ombro[0] + 6, ombro[1] + 2); c.closePath(); c.fill();
    c.fillStyle = SOMBRA; c.fillRect(-9.5, -7, 19, 8.5); c.fillStyle = '#f4f4f4'; c.fillRect(-8, -5.5, 16, 5.5); // faixa na cintura
    c.fillStyle = '#d9d3c0'; c.fillRect(-6, 0, 3, 9); c.fillRect(-1.5, 0, 3, 7);
    // rastro de velocidade nas pontas que vão longe (golpe, giro)
    if (L.m >= 0 || L.fd) for (const [px, py, ancora] of [[P.mf[0] + ombro[0], P.mf[1], 1], [P.pf[0], P.pf[1], 0], [P.mt[0] + ombro[0], P.mt[1], 1], [P.pt[0], P.pt[1], 0]]) {
      if (Math.hypot(px, py) < 58) continue;
      c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 4;
      c.beginPath(); c.arc(0, 0, Math.hypot(px, py), Math.atan2(py, px) - 1.0, Math.atan2(py, px)); c.stroke();
    }
    // faixa na cabeça (kung fu!) com as pontas ao vento
    c.strokeStyle = '#1a0a05cc'; c.lineWidth = 3;
    const gc = c.createRadialGradient(cabeca[0] - 4, cabeca[1] - 5, 2, cabeca[0], cabeca[1], 14);
    gc.addColorStop(0, morto ? '#bbb' : '#f6d2ae'); gc.addColorStop(1, PELE); c.fillStyle = gc;
    c.beginPath(); c.arc(cabeca[0], cabeca[1], 13, 0, 7); c.fill(); c.stroke();
    c.fillStyle = morto ? '#444' : '#16100e'; c.beginPath(); c.arc(cabeca[0], cabeca[1], 13.5, Math.PI * 1.02, Math.PI * 1.98); c.lineTo(cabeca[0] + 13, cabeca[1] - 4); c.lineTo(cabeca[0] - 13, cabeca[1] - 4); c.fill(); // cabelo
    c.fillStyle = PELE; c.beginPath(); c.arc(cabeca[0] - 5, cabeca[1] + 3, 3, 0, 7); c.fill(); // orelha
    c.fillStyle = tom(cor, .15);
    c.strokeStyle = '#e63946'; c.lineWidth = 4;
    c.beginPath(); c.moveTo(cabeca[0] - 12, cabeca[1] - 3); c.lineTo(cabeca[0] + 12, cabeca[1] - 3); c.stroke();
    c.lineWidth = 3;
    for (const k of [0, 1]) {
      c.beginPath(); c.moveTo(cabeca[0] - 12, cabeca[1] - 3);
      c.quadraticCurveTo(cabeca[0] - 24, cabeca[1] - 3 + Math.sin(tempo * 9 + k * 2) * 6 + k * 6, cabeca[0] - 36, cabeca[1] + 2 + Math.sin(tempo * 9 + k) * 9 + k * 8);
      c.stroke();
    }
    if (!morto) { c.fillStyle = '#fff'; c.beginPath(); c.ellipse(cabeca[0] + 6, cabeca[1] + 3, 3.4, 3, 0, 0, 7); c.fill(); c.fillStyle = '#1a0a05'; c.beginPath(); c.arc(cabeca[0] + 7, cabeca[1] + 3, 1.9, 0, 7); c.fill();
      c.strokeStyle = '#1a0a05'; c.lineWidth = 2; c.beginPath(); c.moveTo(cabeca[0] + 2, cabeca[1] - 1.5); c.lineTo(cabeca[0] + 10, cabeca[1] + .5); c.stroke(); // sobrancelha
      c.lineWidth = 1.6; c.beginPath(); c.moveTo(cabeca[0] + 5, cabeca[1] + 9); c.quadraticCurveTo(cabeca[0] + 8, cabeca[1] + 10, cabeca[0] + 11, cabeca[1] + 8); c.stroke(); }
    else { c.strokeStyle = '#1a0a05'; c.lineWidth = 1.8; c.beginPath(); c.moveTo(cabeca[0] + 3, cabeca[1]); c.lineTo(cabeca[0] + 9, cabeca[1] + 6); c.moveTo(cabeca[0] + 9, cabeca[1]); c.lineTo(cabeca[0] + 3, cabeca[1] + 6); c.stroke(); } // olhos de X
    braco([ombro[0] + P.mf[0], ombro[1] + P.mf[1] + 42]); // braço da frente por cima
    c.restore();
  }

  // ---------- 3D: bonecos de verdade (three.js) desenhados por cima do cenário 2D ----------
  // O servidor continua mandando x/y/pose em 2D; aqui cada pose vira ossos em 3D, vistos de 3/4, com luz e contraluz de néon.
  let G3 = null;
  const GEO = {};
  const cil = (a, b) => GEO['c' + a + '_' + b] ||= new THREE.CylinderGeometry(a, b, 1, 16, 1);
  const esf = r => GEO['s' + r] ||= new THREE.SphereGeometry(r, 18, 14);
  const _a = new Array(3), V3 = {};
  function montar3d() {
    if (G3 || !window.THREE) return;
    try {
      const T = THREE, cv = document.createElement('canvas');
      const ren = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
      ren.setClearColor(0, 0);
      const cena = new T.Scene(), cam = new T.PerspectiveCamera(22, 1, 100, 8000);
      const k = new T.DirectionalLight('#fff1dc', 1.3), r1 = new T.DirectionalLight('#ff4fa0', 1.1), r2 = new T.DirectionalLight('#3cf0ff', 1);
      k.position.set(-500, 700, 900); r1.position.set(700, 300, -600); r2.position.set(-700, 200, -500);
      cena.add(new T.HemisphereLight('#a99bd8', '#3a2030', .95), k, r1, r2);
      V3.a = new T.Vector3(); V3.b = new T.Vector3(); V3.d = new T.Vector3(); V3.y = new T.Vector3(0, 1, 0);
      G3 = { ren, cena, cam, cv, fig: new Map(), tam: '' };
    } catch (e) { G3 = null; }
  }
  const dobra2 = (a, e, o1, o2, d) => { // joelho/cotovelo (igual ao do desenho 2D)
    const dx = e[0] - a[0], dy = e[1] - a[1], len = Math.hypot(dx, dy) || 1, dd = Math.min(len, o1 + o2 - .5), ux = dx / len, uy = dy / len;
    const p = (dd * dd + o1 * o1 - o2 * o2) / (2 * dd), h = Math.sqrt(Math.max(0, o1 * o1 - p * p));
    return [[a[0] + ux * p - uy * h * d, a[1] + uy * p + ux * h * d], [a[0] + ux * dd, a[1] + uy * dd]];
  };
  // estica um cilindro de altura 1 entre dois pontos 2D (y para baixo), nas profundidades z1 e z2
  function pon(m, p, q, z1, z2, sz = 1) {
    V3.a.set(p[0], -p[1], z1); V3.b.set(q[0], -q[1], z2); V3.d.subVectors(V3.a, V3.b);
    const len = V3.d.length() || .001;
    m.position.addVectors(V3.a, V3.b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(V3.y, V3.d.divideScalar(len)); m.scale.set(1, len, sz);
  }
  function figura3d(cor) {
    const T = THREE, ph = (c, sh = 40) => new T.MeshPhongMaterial({ color: c, shininess: sh, specular: 0x333333 });
    const M = { camisa: ph(cor), calca: ph('#f1ecde', 18), pele: ph('#e9b88c', 28), cabelo: ph('#16100e', 70), faixa: ph('#e63946', 20), branco: ph('#f4f4f4', 20), tenis: ph('#c8302f', 60), olho: new T.MeshBasicMaterial({ color: '#ffffff' }), preto: new T.MeshBasicMaterial({ color: '#1a0a05' }) };
    const root = new T.Group(), mir = new T.Group(), loc = new T.Group(); root.add(mir); mir.add(loc);
    const mk = (g, m, pai = loc) => { const o = new T.Mesh(g, m); pai.add(o); return o; };
    const F = { root, mir, loc, M, cor, morto: false };
    F.perna = [0, 1].map(() => { const p = { coxa: mk(cil(7.2, 5.9), M.calca), can: mk(cil(5.9, 4.4), M.calca), joe: mk(esf(5.7), M.calca), pe: mk(esf(5.2), M.tenis) }; p.pe.scale.set(1.8, .85, 1.1); return p; });
    F.braco = [0, 1].map(() => ({ sup: mk(cil(5.6, 4.7), M.camisa), inf: mk(cil(4.5, 3.7), M.pele), faixa: mk(cil(4.8, 4.1), M.branco), cot: mk(esf(4.6), M.pele), omb: mk(esf(6.6), M.camisa), mao: mk(esf(4.7), M.pele) }));
    F.tronco = mk(cil(13, 9), M.camisa); F.pesc = mk(cil(4.4, 4.8), M.pele); F.quad = mk(esf(9), M.calca); F.quad.scale.z = .8;
    F.cinto = mk(cil(9.8, 9.8), M.branco); F.cinto.scale.set(1, 6, .8);
    F.cab = new T.Group(); loc.add(F.cab);
    const cb = (g, m) => mk(g, m, F.cab);
    cb(esf(13), M.pele);
    const cabelo = cb(new T.SphereGeometry(13.7, 20, 12, 0, Math.PI * 2, 0, Math.PI * .52), M.cabelo); cabelo.rotation.z = .35; cabelo.position.y = 1.2;
    const band = cb(new T.TorusGeometry(12, 2, 8, 24), M.faixa); band.rotation.x = Math.PI / 2; band.position.y = 6.6;
    F.rabo = [0, 1].map(k => { const g = new T.Group(); g.position.set(-11, 6.6, k ? 2.4 : -2.4); F.cab.add(g); const m = cb(new T.BoxGeometry(17, 1, 3.6), M.faixa); F.cab.remove(m); g.add(m); m.position.x = -8.5; return g; });
    [-1, 1].forEach(sd => {
      const o = cb(esf(3), M.olho); o.position.set(11.4, 1.6, sd * 5.2); o.scale.set(.8, 1.05, 1);
      const pu = cb(esf(1.7), M.preto); pu.position.set(13.6, 1.4, sd * 5.2); (F.pupilas ||= []).push(pu);
      const sob = cb(new T.BoxGeometry(2, 1.3, 5.2), M.preto); sob.position.set(11.9, 5.4, sd * 5.2); sob.rotation.z = -.15 * sd * 0 - .2; sob.rotation.x = sd * .15;
      const ore = cb(esf(2.6), M.pele); ore.position.set(-1, 0, sd * 12.6); ore.scale.set(.6, 1, .5);
    });
    const boca = cb(new T.BoxGeometry(1.2, 1.2, 6), M.preto); boca.position.set(12, -6.4, 0);
    return F;
  }
  function posar3d(F, L, tempo, idx) {
    const P = pose(L, tempo), q = P.quadril, morto = L.e === 3;
    if (F.morto !== morto) {
      F.morto = morto; const { M } = F;
      M.camisa.color.set(morto ? '#888' : F.cor); M.pele.color.set(morto ? '#9a9a9a' : '#e9b88c'); M.calca.color.set(morto ? '#777' : '#f1ecde'); M.cabelo.color.set(morto ? '#444' : '#16100e'); M.tenis.color.set(morto ? '#666' : '#c8302f');
      F.pupilas.forEach(p => { p.visible = !morto; });
    }
    const ombro = [P.inclina, -42], cab = [P.inclina * 1.6, -62];
    F.root.visible = true; F.root.scale.y = L.achata || 1;
    F.root.position.set(L.x, -(L.y - q * K), idx * 16); F.root.rotation.y = -L.f * .5; F.mir.scale.x = L.f; F.loc.rotation.z = -((P.rot || 0) + (L.rotS || 0));
    [[P.pt, -5], [P.pf, 5]].forEach(([alvo, z], i) => {
      const [m, f] = dobra2([0, 0], alvo, 36, 36, -1), p = F.perna[i];
      pon(p.coxa, [0, 0], m, z, z); pon(p.can, m, f, z, z);
      p.joe.position.set(m[0], -m[1], z); p.pe.position.set(f[0] + 4, -f[1] + 2, z);
    });
    [[P.mt, -8], [P.mf, 8]].forEach(([a, z], i) => {
      const [m, h] = dobra2(ombro, [ombro[0] + a[0], a[1]], 28, 28, 1), b = F.braco[i], w = [m[0] + (h[0] - m[0]) * .45, m[1] + (h[1] - m[1]) * .45];
      pon(b.sup, ombro, m, z * .8, z); pon(b.inf, m, h, z, z); pon(b.faixa, w, h, z, z);
      b.cot.position.set(m[0], -m[1], z); b.mao.position.set(h[0], -h[1], z); b.omb.position.set(ombro[0], -ombro[1], z * .8);
    });
    pon(F.tronco, [0, 0], ombro, 0, 0, .74); pon(F.pesc, ombro, cab, 0, 0);
    F.quad.position.set(0, 0, 0); F.cinto.position.set(0, -2, 0); F.cab.position.set(cab[0], -cab[1] - 1, 0); F.cab.scale.setScalar(1.15);
    F.rabo.forEach((g, k) => { g.rotation.z = Math.sin(tempo * 9 + k * 2) * .35 - .25; g.rotation.y = (k ? .3 : -.3) + Math.sin(tempo * 7 + k) * .15; });
  }
  // desenha todos os bonecos em 3D num canvas do tamanho da tela e devolve a imagem (alinhada ao desenho 2D: mesma escala e origem)
  function render3d(lista, tempo, W, H, z, tx, ty) {
    const { ren, cena, cam, cv, fig } = G3;
    if (G3.tam !== W + 'x' + H) { G3.tam = W + 'x' + H; ren.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); }
    const cx = (W / 2 - tx) / z, cy = -(H / 2 - ty) / z, Zc = (H / z) / (2 * Math.tan(cam.fov * Math.PI / 360));
    cam.position.set(cx, cy, Zc); cam.lookAt(cx, cy, 0);
    for (const F of fig.values()) F.root.visible = false;
    lista.forEach((L, i) => {
      let F = fig.get(L.id);
      if (!F) { F = figura3d(L.cor); fig.set(L.id, F); cena.add(F.root); }
      posar3d(F, L, tempo, i);
    });
    ren.render(cena, cam);
    return cv;
  }
  // aura (atrás do boneco) e rastro de velocidade (na frente), que continuam em 2D
  function efeitos3d(c, L, tempo, qual) {
    const P = pose(L, tempo), q = P.quadril, ombro = [P.inclina, -42];
    c.save(); c.translate(L.x, L.y - q * K); c.scale(L.f * K, K);
    if (P.rot || L.rotS) c.rotate((P.rot || 0) + (L.rotS || 0));
    if (qual === 'aura') { if (P.aura) { c.fillStyle = 'rgba(255,220,100,' + .25 * P.aura + ')'; c.beginPath(); c.arc(0, -10, 70 + Math.sin(tempo * 30) * 4, 0, 7); c.fill(); } }
    else if (L.m >= 0 || L.fd) for (const [px, py] of [[P.mf[0] + ombro[0], P.mf[1]], [P.pf[0], P.pf[1]], [P.mt[0] + ombro[0], P.mt[1]], [P.pt[0], P.pt[1]]]) {
      if (Math.hypot(px, py) < 58) continue;
      c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 4;
      c.beginPath(); c.arc(0, 0, Math.hypot(px, py), Math.atan2(py, px) - 1.0, Math.atan2(py, px)); c.stroke();
    }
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
    const tx = ox + (tremor > 0 ? (Math.random() - .5) * tremor : 0), ty = oy + (tremor > 0 ? (Math.random() - .5) * tremor : 0);
    ctx.translate(tx, ty); ctx.scale(z, z);
    const em3d = [];
    tremor = Math.max(0, tremor - dtReal * 60);

    if (estado.fat && estado.fat.k === 0 && estado.fat.t > FATS[0].impacto) { // rachaduras do impacto no prédio
      const F = estado.fat, D = FATS[F.k], g = ctx.createRadialGradient(F.xf, D.yf, 5, F.xf, D.yf, 120);
      g.addColorStop(0, '#000d'); g.addColorStop(1, '#0000'); ctx.fillStyle = g; ctx.fillRect(F.xf - 130, D.yf - 130, 260, 260);
      ctx.strokeStyle = '#000c'; ctx.lineWidth = 3; ctx.beginPath();
      for (let i = 0; i < 9; i++) { const a = i * .7 + F.k, r = 70 + (i * 37 % 50); ctx.moveTo(F.xf, D.yf); ctx.lineTo(F.xf + Math.cos(a) * r * .5 + (i % 2 ? 8 : -8), D.yf + Math.sin(a) * r * .5); ctx.lineTo(F.xf + Math.cos(a) * r, D.yf + Math.sin(a) * r); }
      ctx.stroke();
    }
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
      let obj = { ...L, x: s.x, y: s.y, andando: s.andando, rotS: s.rot, lie: s.lie, ro: L.ro, levanta: !caido && s.lie > .01 };
      const F = estado.fat;
      if (F) {
        const ft = F.t + Math.min(.12, (agora - rec) / 1000);
        const sv = suaves.get(F.v), sa = suaves.get(F.a), vl = estado.lutadores.find(l => l.id === F.v);
        if (L.id === F.v) { obj.fk = F.k; obj.ft = ft; const o = sa && fatV(F, ft, s.x, s.y, sa.x); if (o) obj = { ...obj, ...o }; }
        else if (L.id === F.a && sv && vl) { const o = fatAlvo(F, ft, s.x, s.y, sv.x, vl.f); if (o) obj = { ...obj, ...o }; }
      }
      if (!obj.fixa) { const alto = Math.min(1, Math.max(0, (CHAO - s.y) / 320)); ctx.fillStyle = 'rgba(0,0,0,' + (.42 * (1 - alto * .7)) + ')'; ctx.beginPath(); ctx.ellipse(s.x, CHAO + 6, 40 * (1 - alto * .45), 9 * (1 - alto * .4), 0, 0, 7); ctx.fill(); }
      if (G3) { efeitos3d(ctx, obj, tempo, 'aura'); em3d.push(obj); } else boneco(ctx, obj, tempo, L.id === eu);
    }
    if (G3 && em3d.length) {
      try {
        const img = render3d(em3d, tempo, W, H, z, tx, ty);
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(img, 0, 0); ctx.restore();
        for (const o of em3d) efeitos3d(ctx, o, tempo, 'rastro');
        const F2 = estado.fat;
        if (F2 && F2.k === 2 && F2.t > FATS[2].lanca + .4) { // lixeira por cima: ele entra de cabeça
          const f2 = F2.t + Math.min(.12, (agora - rec) / 1000), sh = Math.sin(f2 * 50) * 3 * Math.max(0, 1 - (f2 - FATS[2].impacto) / .9) * (f2 > FATS[2].impacto);
          ctx.fillStyle = '#2f4a3a'; ctx.fillRect(1380 + sh, CHAO - 70, 80, 70); ctx.fillStyle = '#243a2d'; ctx.fillRect(1374 + sh, CHAO - 80, 92, 14);
          ctx.fillStyle = '#ffffff22'; ctx.fillRect(1390 + sh, CHAO - 60, 6, 56);
        }
      } catch (e) { G3 = null; }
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
    if (estado.fat && estado.fat.t > FATS[estado.fat.k].impacto + .8) { // legenda humilhante em cima do derrotado
      const F = estado.fat, D = FATS[F.k], a = estado.lutadores.find(l => l.id === F.a);
      escrever(ctx, D.nota, F.xf, D.ny, 24, '#ffd23f', 300);
      if (a) escrever(ctx, a.nome, F.xf, D.ny + 26, 16, '#fff', 200);
    }
    ctx.restore();
    // chuva fina e vinheta
    ctx.strokeStyle = 'rgba(180,200,255,.28)'; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let i = 0; i < 110; i++) { const x = (i * 97 + agora * .35 * (1 + i % 3 * .2)) % (W + 200) - 100, y = (i * 53 + agora * (.9 + i % 4 * .15)) % H; ctx.moveTo(x, y); ctx.lineTo(x - 5, y + 17); }
    ctx.stroke();
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .45, W / 2, H / 2, Math.max(W, H) * .75); vg.addColorStop(0, '#0000'); vg.addColorStop(1, '#000a'); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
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
        ctx.fillStyle = '#0007'; ctx.fillRect(0, H * .12, W, 130);
        escrever(ctx, 'FATALITY', W / 2 + (Math.random() - .5) * 4, H * .12 + 78, 80 * k, '#ff2a2a', W - 30);
        escrever(ctx, fatNome, W / 2, H * .12 + 114, 24, '#ffd23f', W - 30);
      }
      escrever(ctx, estado.vencedor === '—' ? 'EMPATE!' : `${estado.vencedor} venceu a rodada!`, W / 2, estado.fat ? H - BARRA - 90 : H / 2 + 40, 36, '#ffd23f', W - 30);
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
    boneco, fatAlvo, fatV, FATS, // expostos para a folha de poses de teste
    iniciar() {
      if (ativo) return;
      torcidas = []; anuncio = null; minhaAposta = 0;
      ativo = true; estado = null; pops = []; faiscas = []; suaves = new Map(); apertadas.clear(); tremor = clarao = parada = fatAte = 0; pendente = null; ondas = []; fundo.width = 0;
      tela.style.display = 'block';
      $('mudo').hidden = false;
      window.M3?.carregar().then(montar3d).catch(() => {});
      antes = performance.now();
      requestAnimationFrame(desenhar);
    },
    receber(m) {
      if (m.t === 'estado') {
        rec = performance.now();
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
          } else if (tipo === 'fat0') { fatAte = performance.now() + 3200; fatNome = FATS[ev[2]].nome; S.poder?.();
          } else if (tipo === 'fath') { faisca(ev[1], ev[2], '#ff5a4f', 12, 480); faisca(ev[1], ev[2], '#fff', 6, 320); ondas.push({ x: ev[1], y: ev[2], r: 8, max: 60, em: performance.now() }); tremor = Math.max(tremor, 10); S.pancada?.(.7); if (Math.random() < .25) popup(ev[1], ev[2] - 60, ['POW!', 'BAM!', 'CRACK!', 'ZAP!'][Math.random() * 4 | 0], '#ffe14d', 24);
          } else if (tipo === 'fat1') { const kk = estado?.fat?.k ?? 0, yf = FATS[kk].yf; tremor = kk === 3 ? 24 : 46; clarao = kk === 3 ? .5 : 1; parada = .3; if (kk === 2) faisca(ev[1], yf - 30, '#a98b4a', 30, 520); faisca(ev[1], yf, '#ff3030', 70, 700); ondas.push({ x: ev[1], y: yf, r: 20, max: 220, em: performance.now(), cor: '#ff4040' }); S.capotar?.(); S.pancada?.(1);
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
