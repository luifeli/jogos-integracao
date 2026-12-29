// Cliente da Guerra de Cidades: um mapa de verdade (ilha dividida em territórios), castelos, soldadinhos e batalhas animadas.
// Toque numa cidade ao lado de uma sua para ATACAR (+1 soldado por toque). O que sobrar defende sozinho. Ordens secretas até o tempo acabar.
(() => {
  const PAINEL = 300, RESUMO_S = 9, NEUTRA = '#9aa5b1';
  let estado = null, ativo = false, raf = 0, ordens = {}, ok = false, rodadaVista = 0, aviso = null, chat = [], viz = [], painel = null, el = {};
  let geo = null, geoChave = '', decor = [], terreno = null, terrenoSinal = '', sons = {}, X = ctx;

  const css = document.createElement('style');
  css.textContent = `
  #guerra { position: fixed; z-index: 5; top: 0; right: 0; bottom: 0; width: ${PAINEL}px; background: #10243a; border-left: 1px solid #1f3a57; color: #e8eef5; padding: 10px 12px; display: none; flex-direction: column; gap: 6px; overflow: auto; font: 14px system-ui, sans-serif; }
  #guerra h4 { margin: 8px 0 2px; font-size: 12px; letter-spacing: .08em; color: #8fb0d0; text-transform: uppercase; }
  #guerra .passo { background: #16324f; border-radius: 10px; padding: 8px 10px; font-size: 13px; line-height: 1.45; }
  #guerra .passo b { color: #ffd24a; }
  #guerra .gl { display: flex; align-items: center; gap: 6px; padding: 5px 6px; background: #16324f; border-radius: 8px; }
  #guerra .gl .n { flex: 1; min-width: 0; line-height: 1.2; }
  #guerra .gl .n small { display: block; color: #8fb0d0; font-size: 11px; }
  #guerra .gl button { width: 28px; height: 28px; border: 0; border-radius: 6px; background: #2a5a8a; color: #fff; font-size: 17px; flex: none; }
  #guerra .tag { font-size: 10px; padding: 1px 6px; border-radius: 9px; color: #0d1b2a; font-weight: 800; flex: none; }
  #guerra .btns { display: flex; gap: 6px; }
  #guerra .btns button { flex: 1; padding: 11px 6px; border: 0; border-radius: 8px; font-weight: 800; font-size: 14px; background: #2a5a8a; color: #fff; }
  #guerra .btns button#gOk { flex: 2; background: #2ee6a0; color: #06251a; font-size: 15px; }
  #guerra .btns button#gOk.ok { background: #ffd24a; color: #2b2100; }
  #guerra .dica { font-size: 12px; color: #8fb0d0; line-height: 1.35; margin: 0; }
  #guerra .sold { font-size: 17px; line-height: 1.25; letter-spacing: -1px; word-break: break-all; }
  #guerra .dot { width: 11px; height: 11px; border-radius: 50%; flex: none; }
  #guerra .pl { display: flex; align-items: center; gap: 6px; padding: 2px 0; font-size: 13px; }
  #guerra .pl .n { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #guerra .log p { margin: 3px 0; font-size: 12px; line-height: 1.35; }
  #guerra .chat { max-height: 110px; overflow: auto; font-size: 12px; line-height: 1.35; }
  #guerra input { width: 100%; padding: 8px; border-radius: 8px; border: 1px solid #2a5a8a; background: #0d1b2a; color: #fff; font-size: 14px; }
  @media (max-width: 700px) { #guerra { top: auto; left: 0; width: auto; height: 46%; border-left: 0; border-top: 1px solid #1f3a57; } }`;
  document.head.append(css);

  function montar() {
    if (painel) return;
    painel = document.createElement('div'); painel.id = 'guerra';
    painel.innerHTML = `<b id="gRodada" style="font-size:16px"></b>
      <div class="passo" id="gPasso"></div>
      <h4>Soldados livres <span style="text-transform:none;letter-spacing:0">(defendem sozinhos)</span></h4><div class="sold" id="gLivres"></div>
      <div id="gOrdens"></div>
      <div class="btns"><button id="gLimpa">↺ Limpar</button><button id="gOk"></button></div>
      <h4>Placar</h4><div id="gPlacar"></div>
      <h4 id="gLogT"></h4><div class="log" id="gLog"></div>
      <h4>Conversa</h4><div class="chat" id="gChat"></div><input id="gTxt" maxlength="80" placeholder="Converse, prometa, blefe…" autocomplete="off">`;
    document.body.append(painel);
    ['gRodada', 'gPasso', 'gLivres', 'gOrdens', 'gLimpa', 'gOk', 'gPlacar', 'gLogT', 'gLog', 'gChat', 'gTxt'].forEach(i => el[i] = painel.querySelector('#' + i));
    el.gOk.onclick = () => { if (!podeOrdenar()) return; ok = !ok; mandar(); atualizarPainel(); };
    el.gLimpa.onclick = () => { if (!podeOrdenar()) return; ordens = {}; ok = false; mandar(); atualizarPainel(); };
    el.gTxt.onkeydown = e => {
      e.stopPropagation();
      if (e.key === 'Enter' && el.gTxt.value.trim()) { enviar({ t: 'chat', txt: el.gTxt.value }); el.gTxt.value = ''; }
    };
    el.gTxt.onkeyup = e => e.stopPropagation();
  }

  // ---------- estado ----------
  const J = id => estado.jogadores.find(j => j.id === id);
  const meu = () => estado && J(eu);
  const cor = dono => (dono && J(dono)?.cor) || NEUTRA;
  const nomeDe = id => J(id)?.nome || '?';
  const podeOrdenar = () => !!estado && estado.fase === 'ordens' && !!meu()?.vivo;
  const gasto = () => Object.values(ordens).reduce((a, b) => a + b, 0);
  const livres = () => (meu()?.tropas || 0) - gasto();
  const alcanca = id => estado.cidades[id][2] === eu || (viz[id] || []).some(v => estado.cidades[v][2] === eu);
  const mandar = () => enviar({ t: 'ordens', o: ordens, ok });
  const avisar = txt => { aviso = { txt, ate: performance.now() + 2200 }; };
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ease = x => x * x * (3 - 2 * x);
  const mistura = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const aleat = k => { const v = Math.sin(k * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  // o que sobra das suas tropas defende sozinho, sempre na cidade com menos defesa (igual ao servidor)
  function defesaMinha() {
    const mias = estado.cidades.map((c, i) => i).filter(i => estado.cidades[i][2] === eu), def = {};
    mias.forEach(i => { def[i] = ordens[i] || 0; });
    for (let r = livres(); r > 0 && mias.length; r--) { const id = mias.reduce((a, b) => (def[b] < def[a] ? b : a)); def[id]++; }
    return def;
  }

  function mudar(id, d) {
    if (!podeOrdenar()) return;
    if (!alcanca(id)) return avisar('Só dá para atacar cidade que encosta numa cidade sua');
    const v = (ordens[id] || 0) + d;
    if (v < 0) return;
    if (d > 0 && livres() <= 0) return avisar('Acabaram os soldados livres: tire de outra cidade');
    if (v) ordens[id] = v; else delete ordens[id];
    ok = false; mandar(); atualizarPainel();
  }

  // ---------- painel ----------
  const txt = (tag, t, cls) => { const e = document.createElement(tag); e.textContent = t; if (cls) e.className = cls; return e; };
  const capacetes = n => n > 10 ? `🪖×${n}` : '🪖'.repeat(n);
  function atualizarPainel() {
    if (!painel || !estado) return;
    const eu_ = meu(), ordenando = podeOrdenar();
    el.gRodada.textContent = `Rodada ${estado.rodada}/${estado.rodadas} · ${estado.fase === 'ordens' ? 'dê suas ordens' : 'veja a batalha'}`;
    el.gPasso.replaceChildren();
    if (!eu_) el.gPasso.textContent = '👀 Você está só assistindo, mas pode conversar.';
    else if (!eu_.vivo) el.gPasso.textContent = '💀 Você perdeu todas as cidades. Continue assistindo e conversando.';
    else if (estado.fase === 'ordens') el.gPasso.innerHTML = '<b>1.</b> Toque numa cidade com <b>borda tracejada</b> para <b>atacar</b>: cada toque manda +1 soldado.<br><b>2.</b> Os soldados que sobrarem <b>defendem suas cidades sozinhos</b>. Quer reforçar uma? Toque nela.<br><b>3.</b> Toque em <b>Confirmar</b>. Ninguém vê suas ordens até o tempo acabar.';
    else el.gPasso.textContent = '⚔️ As tropas marcham, lutam e o resultado aparece no mapa. A próxima rodada começa já.';
    el.gLivres.textContent = !eu_ ? '' : estado.fase === 'ordens' ? (livres() > 0 ? `${capacetes(livres())}  ${livres()} de ${eu_.tropas}` : 'Todos escalados') : `${eu_.tropas} soldados na próxima rodada`;
    el.gOrdens.replaceChildren();
    if (ordenando) {
      Object.keys(ordens).map(Number).sort((a, b) => a - b).forEach(id => {
        const c = estado.cidades[id], minha = c[2] === eu, tag = txt('span', minha ? 'REFORÇO' : 'ATAQUE', 'tag');
        tag.style.background = minha ? '#2ee6d6' : '#ff6b6b';
        const menos = txt('button', '−'), mais = txt('button', '+'), nome = txt('span', c[4], 'n');
        nome.append(txt('small', capacetes(ordens[id]) + (minha || c[2] ? '' : ` · guarnição ${c[3] + 1}: mande mais que isso`)));
        menos.onclick = () => mudar(id, -1); mais.onclick = () => mudar(id, 1);
        const d = document.createElement('div'); d.className = 'gl'; d.append(tag, nome, menos, mais); el.gOrdens.append(d);
      });
      if (!Object.keys(ordens).length) el.gOrdens.append(txt('p', 'Nenhum ataque ainda. Todos os soldados vão defender.', 'dica'));
    }
    el.gOk.className = ok ? 'ok' : ''; el.gOk.textContent = ok ? '⏳ Confirmado (toque para editar)' : '✔ Confirmar ordens';
    el.gOk.hidden = el.gLimpa.hidden = !ordenando;
    el.gPlacar.replaceChildren();
    const maior = Math.max(...estado.jogadores.map(j => j.pts)), lideres = estado.jogadores.filter(j => j.pts === maior).length;
    [...estado.jogadores].sort((a, b) => b.pts - a.pts).forEach(j => {
      const p = document.createElement('div'); p.className = 'pl';
      const d = document.createElement('span'); d.className = 'dot'; d.style.background = j.cor;
      const n = txt('span', `${j.pts === maior && lideres === 1 ? '👑 ' : ''}${j.nome}${j.id === eu ? ' (você)' : ''}`, 'n');
      if (!j.vivo) n.style.textDecoration = 'line-through';
      p.append(d, n, txt('span', `${j.cid} cid · ${j.pts} pts`), txt('span', !j.vivo ? '' : estado.fase === 'ordens' ? (j.ok ? '✔' : '…') : ''));
      el.gPlacar.append(p);
    });
    const r = estado.resumo;
    el.gLogT.textContent = r ? (estado.fase === 'resumo' ? `Rodada ${r.rodada}: o que aconteceu` : `Rodada passada (${r.rodada})`) : '';
    el.gLog.replaceChildren();
    if (r) {
      r.linhas.forEach(l => el.gLog.append(txt('p', l)));
      Object.entries(r.rev).forEach(([id, l]) => {
        const atq = l.filter(x => x[2] === 'a'); if (!atq.length) return;
        const p = txt('p', `${nomeDe(+id)} mandou: ` + atq.map(([c, n]) => `${capacetes(n)} → ${estado.cidades[c][4]}`).join(' · '));
        p.style.color = cor(+id); el.gLog.append(p);
      });
    }
    el.gChat.replaceChildren(...chat.slice(-8).map(c => { const p = document.createElement('div'), n = txt('b', c.nome + ': '); n.style.color = c.cor; p.append(n, document.createTextNode(c.txt)); return p; }));
    el.gChat.scrollTop = 1e6;
  }

  // ---------- geometria e entrada ----------
  function layout() {
    const w = tela.width, h = tela.height, cap = !!window.CAPA, estreito = w <= 700 || cap; // a capa é uma faixa vertical de 540 px no meio da tela
    const aw = cap ? 540 : estreito ? w : w - PAINEL, ah = cap ? h : estreito ? h * .54 : h;
    const topo = 62, u = Math.min(aw / 820, (ah - topo) / 580);
    const sx = estreito ? aw / 830 : u, sy = estreito ? (ah - topo) / 590 : u; // no celular em pé o mapa estica na vertical
    return { s: Math.max(.62, Math.min(sx, sy)), sx, sy, ox: (aw - 800 * sx) / 2, oy: topo + (ah - topo - 560 * sy) / 2, aw, ah, estreito };
  }
  const tela2mundo = (c, L) => ({ x: L.ox + c[0] * L.sx, y: L.oy + c[1] * L.sy, r: (16 + c[3] * 6) * L.s });
  function cidadeEm(px, py) {
    const L = layout(); let melhor = -1, d = 1e9;
    estado.cidades.forEach((c, i) => { const p = tela2mundo(c, L), dd = Math.hypot(p.x - px, p.y - py); if (dd < p.r * 1.3 + 8 && dd < d) { d = dd; melhor = i; } });
    return melhor;
  }
  tela.addEventListener('pointerdown', e => {
    if (!ativo || !estado) return;
    const L = layout();
    for (const k of Object.keys(ordens)) { // bolinha "−" no canto da cidade com ordens
      const q = tela2mundo(estado.cidades[+k], L);
      if (Math.hypot(e.clientX - (q.x - q.r * .95), e.clientY - (q.y - q.r * .95)) < 14) return mudar(+k, -1);
    }
    const i = cidadeEm(e.clientX, e.clientY);
    if (i >= 0) mudar(i, e.button === 2 ? -1 : 1);
  });
  tela.addEventListener('contextmenu', e => { if (ativo) e.preventDefault(); });

  // ---------- o mapa: ilha dividida em territórios ----------
  function geografia() {
    const chave = estado.cidades.map(c => c[0] + ',' + c[1]).join(';');
    if (chave === geoChave) return;
    geoChave = chave; terrenoSinal = '';
    geo = Terra.regioes(estado.cidades.map(c => ({ x: c[0], y: c[1] })), (estado.cidades.length - 1) / 3);
    decor = [];
    estado.cidades.forEach((c, k) => { // árvores e montanhas dentro de cada território, longe do castelo
      for (let t = 0, achou = 0; t < 40 && achou < 3; t++) {
        const gx = aleat(k * 31 + t * 7.1) * geo.gw | 0, gy = aleat(k * 17 + t * 3.3 + 9) * geo.gh | 0;
        const x = gx * geo.passo, y = gy * geo.passo;
        if (geo.grade[gy * geo.gw + gx] !== k || Math.hypot(x - c[0], y - c[1]) < 50) continue;
        const tipo = aleat(k * 5 + achou) < .35 ? 'm' : 'a'; achou++;
        decor.push({ x, y, tipo, k: k * 10 + achou });
      }
    });
  }
  const hex = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const BASES = [[112, 156, 76], [128, 158, 84], [98, 142, 72], [140, 150, 86]];
  function pintarTerreno(donoDe) {
    const sinal = estado.cidades.map((c, i) => donoDe(i)).join(',') + '|' + estado.jogadores.map(j => j.cor).join('');
    if (sinal === terrenoSinal && terreno) return;
    terrenoSinal = sinal;
    const { gw, gh, grade } = geo;
    if (!terreno) { terreno = document.createElement('canvas'); terreno.width = gw; terreno.height = gh; }
    const g = terreno.getContext('2d'), img = g.createImageData(gw, gh), d = img.data;
    const tint = estado.cidades.map((c, i) => { const dn = donoDe(i); return dn ? hex(cor(dn)) : null; });
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const i = y * gw + x, k = grade[i], o = i * 4; if (k < 0) continue;
      const lado = [x + 1 < gw ? grade[i + 1] : -1, y + 1 < gh ? grade[i + gw] : -1, x > 0 ? grade[i - 1] : -1, y > 0 ? grade[i - gw] : -1];
      let c = BASES[k % BASES.length].slice();
      const ruido = (aleat(i * .37) - .5) * 14 + Math.sin(x * .13 + k) * 6 + Math.sin(y * .11 + x * .05) * 6;
      const t = tint[k];
      for (let q = 0; q < 3; q++) c[q] = Math.max(0, Math.min(255, (t ? c[q] * .52 + t[q] * .48 : c[q] * .9 + 25) + ruido));
      if (lado.some(v => v < 0)) c = [222, 205, 150]; // praia
      else if (lado[0] !== k || lado[1] !== k) c = c.map(v => v * .42); // fronteira entre territórios
      d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }

  // ---------- desenhos ----------
  function texto(t, x, y, tam, cor_ = '#fff', alinha = 'center') {
    X.font = `800 ${tam}px system-ui`; X.textAlign = alinha; X.lineWidth = Math.max(3, tam / 4); X.strokeStyle = '#0d1b2a'; X.lineJoin = 'round';
    X.strokeText(t, x, y); X.fillStyle = cor_; X.fillText(t, x, y);
  }
  // soldadinho de lado: modo 'd' = escudo (defende), outro = espada (ataca). (x, y) é onde ficam os pés.
  function soldado(x, y, h, cor_, f, modo, t, caido) {
    X.save(); X.translate(x, y);
    if (caido) { X.rotate(Math.PI / 2 * f); X.globalAlpha = .55; }
    const b = caido ? 0 : Math.sin(t * 9) * h * .035;
    X.fillStyle = '#2b2b33'; X.fillRect(-h * .17, -h * .22 + b, h * .13, h * .22); X.fillRect(h * .04, -h * .22 + b, h * .13, h * .22);
    X.fillStyle = cor_; X.strokeStyle = '#0d1b2a'; X.lineWidth = Math.max(1, h * .06);
    X.beginPath(); X.roundRect(-h * .22, -h * .62 + b, h * .44, h * .44, h * .1); X.fill(); X.stroke();
    X.fillStyle = '#f2c9a0'; X.beginPath(); X.arc(0, -h * .76 + b, h * .17, 0, 7); X.fill();
    X.fillStyle = '#4b5563'; X.beginPath(); X.arc(0, -h * .79 + b, h * .2, Math.PI, 0); X.fill(); X.fillRect(-h * .2, -h * .8 + b, h * .4, h * .05);
    if (modo === 'd') { X.fillStyle = '#e5e7eb'; X.strokeStyle = cor_; X.lineWidth = Math.max(1.5, h * .08); X.beginPath(); X.arc(f * h * .27, -h * .4 + b, h * .2, 0, 7); X.fill(); X.stroke(); }
    else { X.strokeStyle = '#f3f4f6'; X.lineWidth = Math.max(1.5, h * .08); X.beginPath(); X.moveTo(f * h * .2, -h * .38 + b); X.lineTo(f * h * .55, -h * .95 + b); X.stroke(); }
    X.restore();
  }
  // n soldados em grade (até 12 desenhados); (x, y) = centro-topo da formação. caidos = soldados no chão
  function tropa(x, y, n, cor_, f, modo, t, h, caidos = 0) {
    const m = Math.min(n, 12), cols = Math.min(m, 5);
    for (let i = 0; i < m; i++) {
      const r = Math.floor(i / cols), c = i % cols, na = Math.min(cols, m - r * cols);
      soldado(x + (c - (na - 1) / 2) * h * .62, y + r * h * .5 + h * .9, h, cor_, f, modo, t + i * .7);
    }
    for (let i = 0; i < Math.min(caidos, 5); i++) soldado(x + (i - 2) * h * .7, y + h * .95 + Math.ceil(m / Math.max(cols, 1)) * h * .35, h * .8, cor_, f, modo, 0, true);
    if (n > 12) texto('+' + (n - 12), x, y + h * .05, h * .7, '#fff');
  }
  function castelo(q, tam, co, minha, agora) {
    const r = q.r, w = r * 1.85, hh = r * .46, y0 = q.y + r * .2, x = q.x;
    X.fillStyle = co + '66'; X.beginPath(); X.ellipse(x, y0 + hh * .6, r * 1.3, r * .85, 0, 0, 7); X.fill();
    if (minha) { X.strokeStyle = '#fff'; X.lineWidth = 3; X.beginPath(); X.ellipse(x, y0 + hh * .6, r * 1.3, r * .85, 0, 0, 7); X.stroke(); }
    X.fillStyle = '#b3aa98'; X.strokeStyle = '#3d3a33'; X.lineWidth = 2; X.beginPath(); X.rect(x - w / 2, y0 - hh, w, hh * 2); X.fill(); X.stroke();
    const n = Math.max(4, Math.round(w / (r * .3)));
    X.fillStyle = '#a29a88'; for (let i = 0; i < n; i += 1) X.fillRect(x - w / 2 + (i + .15) * w / n, y0 - hh - r * .13, w / n * .6, r * .14);
    const meio = Math.floor((tam - 1) / 2);
    for (let k = 0; k < tam; k++) {
      const cx = x - w / 2 + (k + .5) * w / tam, tw = Math.min(r * .5, w / tam * .72), topo = y0 - hh - r * (.3 + (k === meio ? .4 : .12));
      X.fillStyle = '#9d9482'; X.fillRect(cx - tw / 2, topo, tw, y0 + hh - topo); X.strokeRect(cx - tw / 2, topo, tw, y0 + hh - topo);
      X.fillStyle = co; X.beginPath(); X.moveTo(cx - tw * .68, topo); X.lineTo(cx + tw * .68, topo); X.lineTo(cx, topo - tw * .95); X.closePath(); X.fill(); X.stroke();
      X.fillStyle = '#2a2723'; X.fillRect(cx - tw * .12, topo + tw * .35, tw * .24, tw * .4);
      if (k === meio) { // bandeira balançando
        const bx = cx, by = topo - tw * .95, on = Math.sin(agora / 180) * 2;
        X.strokeStyle = '#3d3a33'; X.lineWidth = 2; X.beginPath(); X.moveTo(bx, by); X.lineTo(bx, by - r * .55); X.stroke();
        X.fillStyle = co; X.beginPath(); X.moveTo(bx, by - r * .55); X.lineTo(bx + r * .55, by - r * .45 + on); X.lineTo(bx, by - r * .3); X.closePath(); X.fill(); X.stroke();
      }
    }
    X.fillStyle = '#26211c'; X.beginPath(); X.moveTo(x - r * .2, y0 + hh); X.lineTo(x - r * .2, y0 + hh * .15); X.arc(x, y0 + hh * .15, r * .2, Math.PI, 0); X.lineTo(x + r * .2, y0 + hh); X.fill();
  }
  function arvore(x, y, h, k) { X.fillStyle = '#5b3a1e'; X.fillRect(x - h * .06, y - h * .3, h * .12, h * .3); X.fillStyle = aleat(k) < .5 ? '#2f6b34' : '#3a7d3e'; X.beginPath(); X.arc(x, y - h * .5, h * .34, 0, 7); X.fill(); X.beginPath(); X.arc(x - h * .2, y - h * .38, h * .24, 0, 7); X.fill(); X.beginPath(); X.arc(x + h * .2, y - h * .38, h * .24, 0, 7); X.fill(); }
  function montanha(x, y, h) { X.fillStyle = '#7b7f87'; X.strokeStyle = '#3d3f45'; X.lineWidth = 1.5; X.beginPath(); X.moveTo(x - h * .6, y); X.lineTo(x - h * .1, y - h); X.lineTo(x + h * .15, y - h * .6); X.lineTo(x + h * .35, y - h * .85); X.lineTo(x + h * .75, y); X.closePath(); X.fill(); X.stroke(); X.fillStyle = '#f3f4f6'; X.beginPath(); X.moveTo(x - h * .1, y - h); X.lineTo(x - h * .27, y - h * .66); X.lineTo(x + h * .02, y - h * .72); X.closePath(); X.fill(); }
  function choque(x, y, h, agora, forca = 1) { // poeira, faíscas e espadas cruzadas
    const t = agora / 90 | 0;
    for (let i = 0; i < 5; i++) { const a = aleat(i * 3 + t) * 6.28, d = aleat(i + t * 1.7) * h * 1.1; X.fillStyle = '#d6d0c2' + '70'; X.beginPath(); X.arc(x + Math.cos(a) * d, y + Math.sin(a) * d * .7, h * (.25 + aleat(i + 9) * .35), 0, 7); X.fill(); }
    X.strokeStyle = '#ffd24a'; X.lineWidth = 2;
    for (let i = 0; i < 8 * forca; i++) { const a = aleat(i * 5 + t * 2) * 6.28, d1 = h * .4, d2 = h * (.9 + aleat(i + t) * .7); X.beginPath(); X.moveTo(x + Math.cos(a) * d1, y + Math.sin(a) * d1); X.lineTo(x + Math.cos(a) * d2, y + Math.sin(a) * d2); X.stroke(); }
    X.strokeStyle = '#fff'; X.lineWidth = Math.max(2.5, h * .13); X.lineCap = 'round';
    X.beginPath(); X.moveTo(x - h * .55, y - h * .55); X.lineTo(x + h * .55, y + h * .55); X.moveTo(x + h * .55, y - h * .55); X.lineTo(x - h * .55, y + h * .55); X.stroke();
  }
  function fogo(q, agora) { // cidade em chamas e fumaça
    for (let i = 0; i < 5; i++) {
      const fx = q.x + (i - 2) * q.r * .45, alt = q.r * (.55 + .35 * Math.abs(Math.sin(agora / 110 + i * 1.7))), by = q.y + q.r * .2;
      X.fillStyle = '#ff7a1a'; X.beginPath(); X.moveTo(fx - q.r * .2, by); X.quadraticCurveTo(fx - q.r * .1, by - alt * .6, fx, by - alt); X.quadraticCurveTo(fx + q.r * .12, by - alt * .5, fx + q.r * .2, by); X.fill();
      X.fillStyle = '#ffd23f'; X.beginPath(); X.moveTo(fx - q.r * .1, by); X.quadraticCurveTo(fx, by - alt * .55, fx + q.r * .1, by); X.fill();
    }
    for (let i = 0; i < 5; i++) { const ph = ((agora / 1400) + i / 5) % 1; X.fillStyle = `rgba(70,70,76,${.45 * (1 - ph)})`; X.beginPath(); X.arc(q.x + (i - 2) * q.r * .4 + Math.sin(ph * 6 + i) * 6, q.y - q.r * (.3 + ph * 1.8), q.r * (.22 + ph * .3), 0, 7); X.fill(); }
  }
  function balao(t, x, y, cor_) { // frase curta sobre a cidade
    X.font = '800 14px system-ui'; const w = X.measureText(t).width + 18;
    X.fillStyle = '#0d1b2aee'; X.strokeStyle = cor_; X.lineWidth = 2; X.beginPath(); X.roundRect(x - w / 2, y - 16, w, 26, 9); X.fill(); X.stroke();
    texto(t, x, y + 3, 14, cor_);
  }
  const normal = (a, b) => { const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1; return { x: dx / L, y: dy / L }; };
  const tempoTxt = t => `${Math.floor(Math.ceil(t) / 60)}:${String(Math.ceil(t) % 60).padStart(2, '0')}`;

  function desenhar() {
    raf = requestAnimationFrame(desenhar);
    if (!ativo) return;
    X = ctx;
    const w = tela.width, h = tela.height, agora = performance.now();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const mar = ctx.createLinearGradient(0, 0, 0, h); mar.addColorStop(0, '#1d5f8a'); mar.addColorStop(1, '#0f3d5e');
    ctx.fillStyle = mar; ctx.fillRect(0, 0, w, h);
    if (window.CAPA) ctx.translate((w - 540) / 2, 0);
    if (!estado) return texto('Preparando o mapa…', w / 2, h / 2, 24);
    geografia();
    const L = layout(), s = L.s, cs = estado.cidades, r = estado.resumo, resumo = estado.fase === 'resumo', p = resumo ? 1 - estado.tempo / RESUMO_S : 0;
    const hs = Math.max(19, 25 * s), pos = cs.map(c => tela2mundo(c, L));
    // por cidade contestada: quando a batalha acaba (a cor só muda aí)
    const info = new Map();
    if (r && resumo) r.cidades.forEach(c => {
      const multi = c.atq.length > 1, tI1 = multi ? .44 : .2, tF = tI1 + .22;
      info.set(c.id, { c, multi, tI1, tF, n0: c.atq[0][1], n1: c.atq[1]?.[1] || 0, D: c.def });
    });
    const dono = i => { const f = info.get(i); return f && f.c.tomou && p < f.tF ? f.c.ant : cs[i][2]; };
    // mar com ondinhas, praia clarinha e a ilha
    ctx.strokeStyle = '#ffffff22'; ctx.lineWidth = 2;
    for (let i = 0; i < 26; i++) { const x = (i * 197 + agora / 60) % (L.aw + 40) - 20, y = 70 + (i * 113) % Math.max(50, L.ah - 90); ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 8, y - 5, x + 16, y); ctx.quadraticCurveTo(x + 24, y + 5, x + 32, y); ctx.stroke(); }
    pintarTerreno(dono);
    ctx.save(); ctx.shadowColor = '#8fe0ff'; ctx.shadowBlur = 26 * s; ctx.imageSmoothingEnabled = true;
    ctx.drawImage(terreno, L.ox, L.oy, 800 * L.sx, 560 * L.sy); ctx.restore();
    decor.forEach(d => { const x = L.ox + d.x * L.sx, y = L.oy + d.y * L.sy; if (d.tipo === 'm') montanha(x, y, 20 * s); else { arvore(x - 7 * s, y + 3 * s, 20 * s, d.k); arvore(x + 7 * s, y, 24 * s, d.k + 1); } });
    // estradas
    ctx.lineCap = 'round';
    estado.rotas.forEach(([a, b]) => {
      const A = pos[a], B = pos[b], mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2, n = normal(A, B), k = ((a * 7 + b * 3) % 5 - 2) * 4;
      ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.quadraticCurveTo(mx - n.y * k, my + n.x * k, B.x, B.y);
      ctx.strokeStyle = '#5d4426aa'; ctx.lineWidth = 6 * s; ctx.stroke(); ctx.strokeStyle = '#c9a56a'; ctx.lineWidth = 3.2 * s; ctx.setLineDash([7 * s, 6 * s]); ctx.stroke(); ctx.setLineDash([]);
    });
    const podeAgir = podeOrdenar(), minhaCor = meu()?.cor || '#2ee6d6';
    // castelos, nomes e soldados parados
    const mDef = podeAgir ? defesaMinha() : null;
    cs.forEach((c, i) => {
      const q = pos[i], d = dono(i), co = cor(d);
      if (podeAgir && alcanca(i) && c[2] !== eu) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.ellipse(q.x, q.y + q.r * .35, q.r * 1.5, q.r * 1.1, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
      castelo(q, c[3], co, d === eu, agora);
      const yNome = q.y + q.r * .72 + 13 * Math.max(.85, s);
      texto(c[4], q.x, yNome, Math.max(11, 13 * s));
      const yTropa = yNome + 5;
      if (!resumo) {
        if (!c[2]) tropa(q.x, yTropa, c[3] + 1, NEUTRA, 1, 'd', agora / 1000, hs); // guarnição da cidade neutra
        else if (mDef && c[2] === eu) tropa(q.x, yTropa, mDef[i] || 0, minhaCor, 1, 'd', agora / 1000, hs);
      } else if (!c[2] && !info.has(i)) tropa(q.x, yTropa, c[3] + 1, NEUTRA, 1, 'd', agora / 1000, hs);
    });
    // minhas ordens (fase de ordens): setas, soldados marchando e botão −
    if (estado.fase === 'ordens') {
      Object.entries(ordens).forEach(([k, n]) => {
        const id = +k, q = pos[id];
        if (cs[id][2] !== eu) {
          const de = (viz[id] || []).find(v => cs[v][2] === eu); if (de === undefined) return;
          const A = pos[de], u = normal(A, q), ini = { x: A.x + u.x * A.r * 1.1, y: A.y + u.y * A.r * 1.1 }, fim = { x: q.x - u.x * q.r * 1.5, y: q.y - u.y * q.r * 1.5 };
          ctx.strokeStyle = minhaCor; ctx.lineWidth = 5 * s; ctx.globalAlpha = .75; ctx.setLineDash([10, 7]); ctx.beginPath(); ctx.moveTo(ini.x, ini.y); ctx.lineTo(fim.x, fim.y); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
          ctx.fillStyle = minhaCor; ctx.beginPath(); ctx.moveTo(fim.x + u.x * 8, fim.y + u.y * 8); ctx.lineTo(fim.x - u.x * 10 - u.y * 9, fim.y - u.y * 10 + u.x * 9); ctx.lineTo(fim.x - u.x * 10 + u.y * 9, fim.y - u.y * 10 - u.x * 9); ctx.fill();
          const m = mistura(ini, fim, .45); tropa(m.x, m.y - hs * .8, n, minhaCor, u.x >= 0 ? 1 : -1, 'a', agora / 1000, hs);
        }
        const bx = q.x - q.r * .95, by = q.y - q.r * .95;
        ctx.fillStyle = '#0d1b2a'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(bx, by, 11, 0, 7); ctx.fill(); ctx.stroke(); texto('−', bx, by + 6, 20, '#fff');
      });
      const semAtaque = !Object.keys(ordens).some(k => cs[+k][2] !== eu);
      if (podeAgir && estado.rodada === 1 && semAtaque) { // mãozinha ensinando onde tocar
        const alvo = cs.map((c, i) => i).filter(i => !cs[i][2] && alcanca(i)).sort((a, b) => Math.hypot(pos[a].x - L.aw / 2, pos[a].y - h / 2) - Math.hypot(pos[b].x - L.aw / 2, pos[b].y - h / 2))[0];
        if (alvo !== undefined) { const q = pos[alvo], x = q.x + q.r * 1.7 + Math.sin(agora / 220) * 6; texto('👈', x + 4, q.y + 4, 30, '#fff', 'left'); texto('Toque aqui para atacar', x + 38, q.y + 2, 14, '#ffe14d', 'left'); }
      }
    }
    // batalhas: marcha, duelo entre atacantes, assalto ao portão e resultado
    if (r && resumo) info.forEach(({ c, multi, tI1, tF, n0, n1, D }) => {
      const q = pos[c.id], t = agora / 1000, net = Math.max(0, n0 - n1), M = .2;
      const uI = clamp((p - M) / (tI1 - M || 1)), uA = clamp((p - tI1) / (tF - tI1));
      const gate = { x: q.x, y: q.y + q.r * .85 + hs * .2 }, perda = Math.min(net, D); // no assalto os dois lados perdem o mesmo tanto
      const grupos = c.atq.map(([pid, n, de], i) => {
        const A = pos[de], ang = Math.atan2(A.y - q.y, A.x - q.x) + (c.atq.length > 1 ? (i - (c.atq.length - 1) / 2) * .5 : 0);
        const parada = { x: q.x + Math.cos(ang) * (q.r * 1.5 + hs * 1.6), y: q.y + Math.sin(ang) * (q.r * 1.1 + hs * 1.6) };
        const u = normal(A, q), ini = { x: A.x + u.x * A.r * 1.1, y: A.y + u.y * A.r * 1.1 };
        return { pid, n, parada, ini };
      });
      const meioDuelo = multi ? mistura(grupos[0].parada, grupos[1].parada, .5) : null, ponto = [];
      grupos.forEach((g, i) => {
        if ((i > 0 && p >= tI1) || (i === 0 && p >= tF)) return; // perdedores do duelo somem; os sobreviventes viram guarnição
        let pt = mistura(g.ini, g.parada, ease(clamp(p / M))), vivos = g.n;
        if (multi) {
          if (i < 2) pt = mistura(pt, meioDuelo, .55 * ease(uI));
          vivos = i === 0 ? g.n - Math.round(Math.min(n0, n1) * uI) : g.n - Math.round(g.n * uI);
        }
        if (i === 0 && p >= tI1) { // sobreviventes avançam para o portão e lutam com os defensores
          pt = mistura(multi ? mistura(grupos[0].parada, meioDuelo, .55) : grupos[0].parada, gate, ease(uA) * .75);
          vivos = net - Math.round(perda * uA);
        }
        ponto[i] = pt;
        tropa(pt.x, pt.y - hs * .9, vivos, cor(g.pid), pt.x <= q.x ? 1 : -1, 'a', t, hs, p > M ? g.n - vivos : 0);
      });
      if (multi && p > M && p < tI1 && ponto[0] && ponto[1]) { const m = mistura(ponto[0], ponto[1], .5); choque(m.x, m.y - hs * .4, hs, agora); }
      if (p >= tI1 && p < tF && net > 0) choque(gate.x, gate.y - hs * .3, hs * 1.2, agora, 1.2);
      const corAntes = c.ant ? cor(c.ant) : NEUTRA, yTropa = q.y + q.r * .72 + 13 * Math.max(.85, s) + 5;
      if (p < tF) { const vivos = D - Math.round(perda * uA); tropa(q.x, yTropa, vivos, corAntes, 1, 'd', t, hs, D - vivos); }
      else {
        const sobra = c.tomou ? net - D : D - perda;
        if (sobra > 0) tropa(q.x, yTropa, sobra, c.tomou ? cor(c.tomou) : corAntes, 1, 'd', t, hs);
        balao(c.tomou ? `🚩 ${nomeDe(c.tomou)} conquistou!` : net <= 0 ? '💥 Se destruíram!' : '🛡 Resistiu!', q.x, q.y - q.r * 1.9 - 10, c.tomou ? '#ffe14d' : '#ffffffdd');
        if (c.tomou && p < tF + .3) fogo(q, agora);
      }
    });
    // relógio e barra
    const cx = L.aw / 2, t = estado.tempo, total = resumo ? RESUMO_S : estado.rodada === 1 ? estado.limite + 10 : estado.limite;
    const etapa = !resumo ? tempoTxt(t) : p < .2 ? '🚶 Tropas em marcha…' : p < .66 ? '⚔️ Batalha!' : '🏁 Resultado';
    texto(etapa, cx, 36, resumo ? 24 : 30, !resumo && t <= 5 ? '#ff6b6b' : '#ffd24a');
    ctx.fillStyle = '#0d1b2a99'; ctx.fillRect(cx - 120, 46, 240, 7); ctx.fillStyle = resumo ? '#7fb6e8' : '#ffd24a'; ctx.fillRect(cx - 120, 46, 240 * clamp(t / total), 7);
    if (!L.estreito) texto(`Rodada ${estado.rodada}/${estado.rodadas}`, 14, 28, 16, '#fff', 'left');
    if (aviso && aviso.ate > agora) texto(aviso.txt, cx, L.ah - 16, 16, '#ffe14d');
    if (!window.CAPA) { const m = meu(); if (m && !m.vivo) texto('Você caiu. Assista e converse!', cx, L.ah - 40, 20, '#ff8a8a'); }
    if (resumo) { // sons nos momentos certos
      if (!sons.a && p > .2) { sons.a = 1; S.pancada?.(.6); }
      if (!sons.b && p > .6) { sons.b = 1; r.cidades.some(c => c.tomou) ? S.estouro?.() : S.poder?.(); }
    } else sons = {};
  }

  function parar() {
    ativo = false; cancelAnimationFrame(raf);
    tela.style.display = 'none'; if (painel) painel.style.display = 'none'; $('mudo').hidden = true;
  }

  jogos.guerra = {
    iniciar() {
      if (ativo) return;
      montar();
      ativo = true; estado = null; ordens = {}; ok = false; rodadaVista = 0; chat = []; viz = []; sons = {}; geoChave = ''; terreno = null;
      tela.style.display = 'block'; $('mudo').hidden = false;
      painel.style.display = window.CAPA ? 'none' : 'flex';
      raf = requestAnimationFrame(desenhar);
    },
    receber(m) {
      if (m.t === 'chat') { chat.push(m); if (chat.length > 40) chat.shift(); return atualizarPainel(); }
      if (m.t === 'estado') {
        estado = m; viz = [];
        m.rotas.forEach(([a, b]) => { (viz[a] ||= []).push(b); (viz[b] ||= []).push(a); });
        if (m.fase === 'ordens' && m.rodada !== rodadaVista) { // rodada nova: repete as ordens da anterior que ainda valem (assim ninguém refaz tudo)
          rodadaVista = m.rodada; ok = false;
          const velhas = ordens; ordens = {};
          let resta = meu()?.tropas || 0;
          Object.entries(velhas).forEach(([k, n]) => { const id = +k; n = Math.min(n, resta); if (n > 0 && alcanca(id)) { ordens[id] = n; resta -= n; } });
          if (Object.keys(ordens).length) mandar();
        }
        atualizarPainel();
      } else if (m.t === 'fim') {
        parar();
        $('resTitulo').textContent = 'Fim da Guerra de Cidades';
        $('resLista').replaceChildren();
        m.jogadores.forEach((j, i) => item($('resLista'), `${['🥇', '🥈', '🥉'][i] || `${i + 1}º`} ${j.nome}: ${j.pontos} pts · ${j.cidades} cidade(s)`, j.cor));
        $('oficina').hidden = true;
        $('voltar').hidden = false;
        mostrar('resultado');
        S.campeao?.();
      }
    },
  };

  // capa do jogo no menu: ilha verde com castelos de várias cores e soldadinhos
  const cv = $('arteGuerra').getContext('2d');
  X = cv;
  const mar0 = cv.createLinearGradient(0, 0, 0, 240); mar0.addColorStop(0, '#1d5f8a'); mar0.addColorStop(1, '#0f3d5e');
  cv.fillStyle = mar0; cv.fillRect(0, 0, 480, 240);
  cv.save(); cv.shadowColor = '#8fe0ff'; cv.shadowBlur = 18; cv.fillStyle = '#6f9c4c'; cv.beginPath(); cv.ellipse(240, 125, 215, 100, 0, 0, 7); cv.fill(); cv.restore();
  cv.strokeStyle = '#c9a56a'; cv.lineWidth = 4; cv.setLineDash([8, 6]);
  const CAP = [[80, 105, '#ff6b6b', 2], [175, 70, '#ff6b6b', 2], [240, 125, NEUTRA, 3], [305, 68, '#ffd24a', 2], [400, 105, '#ffd24a', 2], [100, 175, '#2ee6d6', 3], [190, 185, '#2ee6d6', 2], [300, 185, '#a98bff', 2], [395, 172, '#a98bff', 3]];
  [[0, 1], [1, 2], [2, 3], [3, 4], [2, 6], [2, 7], [5, 6], [7, 8], [1, 5]].forEach(([a, b]) => { cv.beginPath(); cv.moveTo(CAP[a][0], CAP[a][1]); cv.lineTo(CAP[b][0], CAP[b][1]); cv.stroke(); });
  cv.setLineDash([]);
  CAP.forEach(([x, y, co, t]) => castelo({ x, y, r: 12 + t * 4 }, t, co, false, 0));
  tropa(228, 82, 3, '#2ee6d6', 1, 'a', 0, 17); tropa(270, 150, 3, '#a98bff', -1, 'a', 0, 17);
  choque(247, 122, 14, 5000, .8);
  X = ctx;
})();
