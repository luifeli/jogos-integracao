// Cliente do Morro Acima: cada um simula o próprio carro; os outros aparecem como "fantasmas".
(() => {
  const ctl = { gas: false, freio: false };
  let fase = null, mapa, carro, galoes, outros, inicio, ativo = false, quadro = 0;
  let antesQ = 0, acum = 0, antes = 0, ultimoEnvio = 0, secoT = 0, posto = null, aviso = '', avisoAte = 0, travado = 0, queda = null, angAnt = 0, terminei = false, chegadas = [], relogio = null, upAnterior = {};

  const linha = (c, i) => `${i + 1}º ${c.nome}: ${c.tempo.toFixed(1)}s (chegou ${new Date(c.hora).toLocaleTimeString('pt-BR')})`;
  const corDe = id => sala.jogadores.find(j => j.id === id)?.cor;

  const MAPA_TECLA = {
    ArrowRight: 'gas', ArrowUp: 'gas', KeyD: 'gas', KeyW: 'gas',
    ArrowLeft: 'freio', ArrowDown: 'freio', KeyA: 'freio', KeyS: 'freio',
  };
  const tecla = v => e => { if (ativo && MAPA_TECLA[e.code]) { ctl[MAPA_TECLA[e.code]] = v; e.preventDefault(); } };
  addEventListener('keydown', tecla(true));
  addEventListener('keyup', tecla(false));
  addEventListener('blur', () => { ctl.gas = ctl.freio = false; });
  for (const id of ['gas', 'freio']) {
    const b = $(id);
    b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); ctl[id] = true; };
    b.onpointerup = b.onpointercancel = () => { ctl[id] = false; };
  }

  const eusou = () => sala.jogadores.find(j => j.id === eu);
  const falar = (texto, seg) => { aviso = texto; avisoAte = performance.now() + seg * 1000; };

  function ligar(v) {
    ativo = v;
    tela.style.display = v ? 'block' : 'none';
    for (const id of ['gas', 'freio']) $(id).style.display = v ? 'block' : 'none';
    ctl.gas = ctl.freio = false;
    $('mudo').hidden = !v;
    if (!v) S.calar?.();
  }

  // capotar: o carro continua a rolar com o embalo, quica, para de rodas para o ar e depois se desvira com um pulinho
  function iniciarQueda() {
    const { a, b } = carro, ang = Math.atan2(b.y - a.y, b.x - a.x);
    let vang = ang - angAnt; vang = (vang > Math.PI ? vang - 2 * Math.PI : vang < -Math.PI ? vang + 2 * Math.PI : vang) / F.DT;
    const vx = Math.max(-700, Math.min(700, (b.x - b.px) / F.DT));
    queda = { t: 0, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, ang, vx, vy: Math.max(-300, Math.min(500, (b.y - b.py) / F.DT)), vang: Math.max(-9, Math.min(9, vang)), fagulhas: [] };
    if (Math.abs(queda.vang) < 3) queda.vang = (vx >= 0 ? 1 : -1) * -4; // sempre dá pelo menos uma voltinha
  }
  function passoQueda(dt) {
    const q = queda, v = carro.v, T = 2 * Math.PI;
    q.t += dt;
    q.vy -= 1700 * dt;
    q.x += q.vx * dt; q.y += q.vy * dt;
    const solo = F.altura(mapa, q.x), decl = Math.atan2(F.altura(mapa, q.x + 6) - F.altura(mapa, q.x - 6), 12);
    const rel = q.ang - decl, c = Math.cos(rel);
    const ficar = v.R + (v.cabeca + 8 - v.R) * (1 - c) / 2 + Math.abs(Math.sin(rel)) * v.L * 0.1; // altura do centro com o carro nessa posição
    if (q.y <= solo + ficar) {
      if (q.vy < -200) for (let i = 0; i < 8; i++) q.fagulhas.push({ x: q.x + (Math.random() - .5) * v.L, y: solo + 4, vx: (Math.random() - .5) * 260 + q.vx * .3, vy: 120 + Math.random() * 260, t: .5 });
      q.y = solo + ficar;
      q.vy = q.vy < -150 ? -q.vy * 0.28 : 0;
      q.vx *= Math.exp(-2.4 * dt); q.vang *= Math.exp(-2.2 * dt);
    } else q.vang *= Math.exp(-0.25 * dt);
    if (q.t < 2.0) { // gira e assenta de rodas para o ar
      q.ang += q.vang * dt;
      if (q.t > 0.6) { const alvo = decl + Math.PI + T * Math.round((q.ang - decl - Math.PI) / T); q.ang += (alvo - q.ang) * (1 - Math.exp(-6 * dt)); }
    } else { // se desvira, pelo lado para onde já estava girando, com um pulinho
      if (q.alvo === undefined) { q.alvo = decl + T * (q.vang >= 0 ? Math.ceil : Math.floor)((q.ang - decl) / T); q.vy = 380; }
      q.ang += (q.alvo - q.ang) * (1 - Math.exp(-5 * dt));
    }
    q.fagulhas = q.fagulhas.filter(f => (f.t -= dt) > 0);
    for (const f of q.fagulhas) { f.x += f.vx * dt; f.y += f.vy * dt; f.vy -= 900 * dt; }
    return q;
  }

  const ABASTECE = 6; // segundos: frentista chega (2), enche (3) e sai (1)

  function simular() {
    if (terminei || performance.now() < inicio) return;
    if (travado > 0) { // capotado: fica de rodas pro ar e depois volta
      travado -= F.DT;
      if (travado <= 0) {
        if (queda) carro.a.x = carro.b.x = queda.x + 80; // volta exatamente onde o carro parou (o reerguer recua 80)
        carro = F.reerguer(mapa, carro); queda = null;
      }
      return;
    }
    if (posto !== null) { // parado esperando o frentista
      if ((posto += F.DT) >= ABASTECE) { carro = F.abastecer(mapa, carro); posto = null; secoT = 0; }
      return;
    }
    angAnt = Math.atan2(carro.b.y - carro.a.y, carro.b.x - carro.a.x);
    F.passo(mapa, carro, ctl);
    if (carro.premio) {
      const { giros, altura } = carro.premio, partes = [];
      if (giros) partes.push(`🌀 ${giros > 1 ? giros + ' giros' : 'Giro'}! +${2 * giros}`);
      if (altura >= F.SALTO_ALTO) partes.push(`🚀 Salto de ${altura.toFixed(1)} m! +1`);
      enviar({ t: 'manobra', giros, altura });
      falar(partes.join('  '), 2);
    }
    const x = (carro.a.x + carro.b.x) / 2;
    for (const g of galoes) if (!g.pego && Math.abs(x - g.x) < 45) { g.pego = true; carro.fuel = carro.tanque; }
    if (carro.capotou) { travado = 2.7; iniciarQueda(); S.capotar?.(); falar('Capotou!', 2); return; }
    if (x >= mapa.len) { terminei = true; enviar({ t: 'chegou' }); aviso = ''; }
    // sem gasolina: anda no embalo até quase parar, aí chama o frentista
    secoT = carro.fuel <= 0 ? secoT + F.DT : 0;
    if ((carro.noChao && secoT > 0 && (Math.abs(carro.a.x - carro.a.px) < 0.6 || secoT > 2.5)) || secoT > 5) {
      posto = 0;
      falar('Acabou a gasolina! Espere o frentista…', 2);
    }
  }

  function desenharCarro(x, y, a, cor, nome, alfa, tipo, gas) {
    const v = F.VEICULOS[tipo];
    ctx.save();
    ctx.translate(x, -y);
    ctx.rotate(-a);
    ctx.globalAlpha = alfa;
    D.veiculo(ctx, { tipo, v, cor, giro: x / v.R, gas, tempo: performance.now() / 1000 });
    ctx.restore();
    ctx.globalAlpha = alfa;
    ctx.fillStyle = cor; ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
    ctx.font = 'bold 14px system-ui'; ctx.textAlign = 'center';
    ctx.strokeText(nome, x, -y - v.cabeca - 30); ctx.fillText(nome, x, -y - v.cabeca - 30);
    ctx.globalAlpha = 1;
  }

  // frentista vem por trás, abastece e volta; t = segundos desde que o carro parou
  function desenharFrentista(carroX, t) {
    const perto = carroX - 85, longe = carroX - 320;
    const x = t < 2 ? longe + (perto - longe) * t / 2 : t < 5 ? perto : perto - (perto - longe) * (t - 5);
    D.frentista(ctx, x, -F.altura(mapa, x), t < 2 || t > 5, performance.now() / 1000);
  }

  function loop(agora, meuQuadro) {
    if (!ativo || meuQuadro !== quadro) return;
    requestAnimationFrame(t => loop(t, meuQuadro));
    acum += Math.min(0.1, (agora - antes) / 1000);
    antes = agora;
    while (acum >= F.DT) { simular(); acum -= F.DT; }

    const { a, b } = carro;
    let x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, ang = Math.atan2(b.y - a.y, b.x - a.x);
    if (queda) { passoQueda(Math.min(0.05, (agora - (antesQ || agora)) / 1000)); ({ x, y, ang } = queda); }
    antesQ = agora;
    if (agora - ultimoEnvio > 66) { ultimoEnvio = agora; enviar({ t: 'pos', x: Math.round(x), y: Math.round(y), a: +ang.toFixed(2), f: posto !== null }); }

    // motor do próprio carro; desliga capotado, abastecendo ou depois de chegar
    const avanco = (b.x - b.px) / F.DT; // px/s
    S.tocar?.({
      tipo: carro.tipo,
      vel: Math.min(1, Math.abs(avanco) / carro.v.vmax),
      gas: ctl.gas && carro.fuel > 0,
      freando: ctl.freio && carro.noChao && avanco > 60,
      ligado: !terminei && posto === null && travado <= 0 && carro.fuel > 0,
    });

    const W = tela.width, H = tela.height, z = Math.max(0.5, Math.min(1.2, W / 1100, H / 620));
    ctx.fillStyle = mapa.ceu; ctx.fillRect(0, 0, W, H);
    ctx.save();
    ctx.translate(W * 0.35, H * 0.6);
    ctx.scale(z, z);
    ctx.translate(-x, y);

    const x0 = x - (W * 0.35) / z - 20, x1 = x + (W * 0.65) / z + 20;
    ctx.fillStyle = mapa.solo;
    ctx.beginPath();
    ctx.moveTo(x0, -y + H / z);
    for (let i = x0; i <= x1; i += 10) ctx.lineTo(i, -F.altura(mapa, i));
    ctx.lineTo(x1, -y + H / z);
    ctx.fill();
    ctx.strokeStyle = '#0006'; ctx.lineWidth = 5; ctx.stroke();

    for (const g of galoes) if (!g.pego) {
      const gy = -F.altura(mapa, g.x) - 45;
      ctx.fillStyle = '#d62828'; ctx.fillRect(g.x - 13, gy, 26, 32);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 18px system-ui'; ctx.textAlign = 'center'; ctx.fillText('G', g.x, gy + 23);
    }
    const fy = -F.altura(mapa, mapa.len);
    ctx.fillStyle = '#222'; ctx.fillRect(mapa.len, fy - 150, 8, 150);
    for (let i = 0; i < 12; i++) { ctx.fillStyle = (i + (i / 4 | 0)) % 2 ? '#000' : '#fff'; ctx.fillRect(mapa.len + 8 + (i % 4) * 15, fy - 150 + (i / 4 | 0) * 15, 15, 15); }

    sala.jogadores.forEach(j => {
      const o = outros[j.id];
      if (j.id === eu || !o) return;
      desenharCarro(o.x, o.y, o.a, j.cor, j.nome, 0.6, j.veiculo);
      if (o.f) desenharFrentista(o.x, 3);
    });
    const meu = eusou();
    desenharCarro(x, y, ang, meu.cor, meu.nome, 1, carro.tipo, ctl.gas && carro.fuel > 0 && posto === null);
    if (queda) for (const f of queda.fagulhas) { ctx.globalAlpha = Math.min(1, f.t * 2); ctx.fillStyle = '#ffcf5a'; ctx.fillRect(f.x - 2, -f.y - 2, 4, 4); ctx.globalAlpha = 1; }
    if (posto !== null) desenharFrentista(x, posto);
    ctx.restore();

    // barra de progresso com todos
    const bx = 30, bw = W - 60;
    ctx.fillStyle = '#0009'; ctx.fillRect(bx - 15, 10, bw + 30, 98);
    ctx.fillStyle = '#fff'; ctx.fillRect(bx, 40, bw, 4);
    ctx.font = '14px system-ui'; ctx.textAlign = 'left';
    ctx.fillText(`Fase ${fase.i + 1}/${fase.total}: ${mapa.nome}`, bx, 28);
    sala.jogadores.forEach(j => {
      const px = j.id === eu ? x : outros[j.id] ? outros[j.id].x : 0;
      ctx.fillStyle = j.cor;
      ctx.beginPath(); ctx.arc(bx + bw * Math.min(1, px / mapa.len), 42, j.id === eu ? 10 : 7, 0, 7); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = j.id === eu ? 3 : 1; ctx.stroke();
    });
    ctx.fillStyle = '#fff'; ctx.fillText('Combustível', bx, 72);
    ctx.fillStyle = '#555'; ctx.fillRect(bx + 90, 61, 200, 13);
    const nivel = posto === null ? carro.fuel / carro.tanque : Math.min(1, Math.max(0, (posto - 2) / 3)); // sobe enquanto abastece
    ctx.fillStyle = nivel > 0.3 ? '#3cb44b' : '#e6194b'; ctx.fillRect(bx + 90, 61, 200 * nivel, 13);
    ctx.fillStyle = '#fff';
    ctx.fillText(`${carro.v.icone} ${carro.v.nome}   ${icones(carro.up)}`, bx, 98);

    ctx.textAlign = 'center'; ctx.font = 'bold 34px system-ui'; ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.fillStyle = '#fff';
    const falta = (inicio - performance.now()) / 1000;
    const texto = falta > 0 ? String(Math.ceil(falta)) : agora < avisoAte ? aviso
      : posto !== null ? `⛽ Abastecendo… ${Math.ceil(ABASTECE - posto)}s` : carro.fuel < carro.tanque * 0.25 ? '⚠️ Pouca gasolina!' : '';
    ctx.strokeText(texto, W / 2, H * 0.28); ctx.fillText(texto, W / 2, H * 0.28);

    // quem já chegou vê os tempos entrando ao vivo
    if (chegadas.some(c => c.id === eu)) {
      const pw = Math.min(460, W - 20), px = (W - pw) / 2, py = 120;
      ctx.fillStyle = '#000c'; ctx.fillRect(px, py, pw, 90 + chegadas.length * 24);
      ctx.fillStyle = '#ffb703'; ctx.font = 'bold 30px system-ui';
      ctx.fillText('Parabéns! 🎉', W / 2, py + 40);
      ctx.font = '15px system-ui';
      chegadas.forEach((c, i) => { ctx.fillStyle = corDe(c.id) || '#fff'; ctx.fillText(linha(c, i), W / 2, py + 70 + i * 24); });
      ctx.fillStyle = '#fff'; ctx.fillText('Esperando os outros…', W / 2, py + 76 + chegadas.length * 24);
    }
  }

  function escolhas(pai, lista) {
    pai.replaceChildren();
    lista.forEach(({ icone, titulo, texto, sel, desligado, acao, desenho }) => {
      const b = botao(pai, '', acao);
      if (desenho) b.append(desenho);
      for (const [tag, t] of [...(desenho ? [] : [['b', icone]]), ['span', titulo], ['small', texto]]) {
        const e = document.createElement(tag); e.textContent = t; b.append(e);
      }
      b.className = sel ? 'sel' : '';
      b.disabled = !!desligado;
    });
  }

  // o veículo desenhado na cor do jogador
  function miniatura(tipo) {
    const v = F.VEICULOS[tipo], c = document.createElement('canvas');
    c.width = 130; c.height = 80;
    const g = c.getContext('2d'), escala = Math.min(1, 118 / (v.L + 2 * v.R + 22));
    g.translate(65, 76 - v.R * escala); g.scale(escala, escala);
    D.veiculo(g, { tipo, v, cor: eusou().cor });
    return c;
  }

  function garagem(pai) {
    const fixo = F.VEICULOS[sala.fixo];
    if (fixo) return pai.replaceChildren(`${fixo.icone} Todos de ${fixo.nome} (escolha do dono da sala)`);
    escolhas(pai, Object.entries(F.VEICULOS).map(([k, v]) => ({
      desenho: miniatura(k), titulo: v.nome, texto: v.desc, sel: eusou().veiculo === k, acao: () => enviar({ t: 'veiculo', v: k }),
    })));
  }

  $('fixo').append(...Object.entries(F.VEICULOS).map(([k, v]) => {
    const o = document.createElement('option');
    o.value = k; o.textContent = `${v.icone} Todos de ${v.nome}`;
    return o;
  }));
  $('fixo').onchange = () => enviar({ t: 'fixar', v: $('fixo').value });

  function oficina() {
    const meu = eusou();
    $('creditos').textContent = `Upgrades disponíveis: ${meu.creditos}`;
    escolhas($('botoesUp'), Object.entries(F.UPGRADES).map(([k, u]) => {
      const n = meu.up[k] || 0;
      return {
        icone: u.icone, titulo: `${u.nome} ${'★'.repeat(n)}${'☆'.repeat(F.MAX_NIVEL - n)}`, texto: u.efeito,
        desligado: !meu.creditos || n >= F.MAX_NIVEL, acao: () => enviar({ t: 'up', item: k }),
      };
    }));
    garagem($('veicOficina'));
    const prontos = sala.jogadores.filter(j => j.pronto).map(j => j.nome);
    $('pronto').disabled = meu.pronto;
    $('pronto').textContent = meu.pronto ? '✔ Esperando os outros' : '✔ Pronto!';
    $('quemPronto').textContent = `Prontos ${prontos.length}/${sala.jogadores.length}${prontos.length ? ': ' + prontos.join(', ') : ''}`;
  }

  // animação com o ícone do upgrade que acabou de ser feito
  function festejar(up) {
    for (const [k, n] of Object.entries(up)) if (n > (upAnterior[k] || 0)) {
      const el = $('upou'), icone = document.createElement('b');
      icone.textContent = F.UPGRADES[k].icone;
      el.replaceChildren(icone, `${F.UPGRADES[k].nome} nível ${n}!`);
      el.classList.remove('anima'); void el.offsetWidth; el.classList.add('anima');
    }
    upAnterior = { ...up };
  }

  $('pronto').onclick = () => enviar({ t: 'pronto' });

  jogos.corrida = {
    depurar: () => ({ queda, travado, carro }), // só para os testes no navegador
    sala() {
      festejar(eusou().up);
      garagem($('veiculos'));
      $('fixo').value = sala.fixo || '';
      if (sala.estado === 'resultado') oficina();
      if (sala.estado === 'lobby') $('veiculos').hidden = false;
    },
    receber(m) {
      if (m.t === 'fase') {
        fase = m; mapa = F.sortear(F.MAPAS[m.mapa], m.semente);
        carro = F.criarCarro(mapa, { ...eusou().up }, 120, eusou().veiculo);
        clearInterval(relogio);
        galoes = F.galoes(mapa).map(x => ({ x, pego: false }));
        outros = {}; chegadas = []; terminei = false; secoT = travado = acum = 0; queda = null; posto = null; aviso = '';
        inicio = performance.now() + m.espera;
        antes = performance.now();
        mostrar(); ligar(true);
        loop(antes, ++quadro);
      } else if (m.t === 'pos') {
        if (outros) outros[m.id] = m;
      } else if (m.t === 'chegada') {
        chegadas = m.lista;
        const u = chegadas.at(-1);
        if (!terminei) falar(`${u.nome} chegou em ${u.tempo.toFixed(1)}s! Restam ${Math.round(m.resta)}s`, 3);
      } else if (m.t === 'resultado') {
        ligar(false);
        const fim = fase.i + 1 >= fase.total;
        const cheguei = m.ranking.some(r => r.id === eu && r.tempo !== null);
        $('resTitulo').textContent = (cheguei ? 'Parabéns! 🎉 ' : '') + (fim ? 'Placar final' : `Fase ${fase.i + 1} encerrada`);
        $('resLista').replaceChildren();
        m.ranking.forEach((r, i) => item($('resLista'), r.tempo === null ? `${r.nome}: não chegou` : linha(r, i), corDe(r.id)));
        if (fim) {
          // o placar atualizado chega na mensagem 'sala' logo em seguida
          setTimeout(() => {
            item($('resLista'), '— Classificação geral —');
            [...sala.jogadores].sort((a, b) => b.pontos - a.pontos)
              .forEach((j, i) => item($('resLista'), `${i + 1}º ${j.nome}: ${j.pontos} pontos`, j.cor));
          }, 100);
        }
        m.premios.forEach(p => item($('resLista'), p, '#ffb703'));
        clearInterval(relogio);
        if (!fim) {
          oficina();
          const ate = Date.now() + m.oficina * 1000;
          const tic = () => { $('relogio').textContent = `⏱️ Próxima fase em ${Math.max(0, Math.ceil((ate - Date.now()) / 1000))}s`; };
          tic();
          relogio = setInterval(tic, 250);
        }
        $('oficina').hidden = fim;
        $('voltar').hidden = !fim;
        mostrar('resultado');
        if (fim) S.campeao?.();
      }
    },
  };
})();
