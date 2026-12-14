// Cliente do Morro Acima: cada um simula o próprio carro; os outros aparecem como "fantasmas".
(() => {
  const ctl = { gas: false, freio: false };
  let fase = null, mapa, carro, galoes, outros, inicio, ativo = false, quadro = 0;
  let acum = 0, antes = 0, ultimoEnvio = 0, semFuel = 0, aviso = '', avisoAte = 0, travado = 0, terminei = false, chegadas = [], relogio = null, upAnterior = {};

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
  }

  function simular() {
    if (terminei || performance.now() < inicio) return;
    if (travado > 0) { // capotado: fica de rodas pro ar e depois volta
      travado -= F.DT;
      if (travado <= 0) carro = F.reerguer(mapa, carro);
      return;
    }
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
    if (carro.capotou) { travado = 2; falar('Capotou!', 2); return; }
    if (x >= mapa.len) { terminei = true; enviar({ t: 'chegou' }); aviso = ''; }
    const parado = carro.fuel <= 0 && Math.abs(carro.a.x - carro.a.px) < 0.3;
    semFuel = parado ? semFuel + F.DT : 0;
    if (semFuel > 2) { terminei = true; enviar({ t: 'parou' }); falar('Acabou o combustível!', 999); }
  }

  // desenho de cada veículo; origem no meio dos eixos, y negativo para cima
  const CORPOS = {
    jipe(cor) {
      caixa(cor, -45, -24, 90, 20); caixa(cor, -22, -42, 38, 20); caixa('#fff8', -2, -38, 14, 13);
    },
    moto(cor) {
      ctx.strokeStyle = cor; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-28, 0); ctx.lineTo(-6, -16); ctx.lineTo(16, -16); ctx.lineTo(28, 0); ctx.moveTo(16, -16); ctx.lineTo(20, -28); ctx.stroke();
      ctx.strokeStyle = '#222'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(-8, -18); ctx.lineTo(0, -33); ctx.lineTo(18, -27); ctx.stroke();
      bola(cor, 3, -42, 8); ctx.lineCap = 'butt';
    },
    esporte(cor) {
      poligono(cor, [[-56, -4], [-52, -20], [-20, -22], [-6, -32], [18, -31], [32, -18], [56, -12], [56, -4]]);
      poligono('#fff8', [[-4, -29], [15, -28], [24, -19], [-12, -20]]);
      caixa('#222', -58, -30, 14, 5);
    },
    monster(cor) {
      caixa('#555', -40, -18, 80, 8); caixa(cor, -52, -42, 104, 26); caixa(cor, -16, -58, 44, 18); caixa('#fff8', 6, -54, 18, 13);
    },
    caminhao(cor) {
      caixa('#444', -66, -14, 132, 10); caixa(cor, -68, -56, 88, 42); caixa(cor, 24, -46, 40, 32); caixa('#fff8', 42, -42, 17, 14);
    },
  };
  const caixa = (cor, x, y, w, h) => { ctx.fillStyle = cor; ctx.fillRect(x, y, w, h); };
  const bola = (cor, x, y, r) => { ctx.fillStyle = cor; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
  const poligono = (cor, pontos) => { ctx.fillStyle = cor; ctx.beginPath(); pontos.forEach(p => ctx.lineTo(...p)); ctx.fill(); };

  function desenharCarro(x, y, a, cor, nome, alfa, tipo) {
    const v = F.VEICULOS[tipo];
    ctx.save();
    ctx.translate(x, -y);
    ctx.rotate(-a);
    ctx.globalAlpha = alfa;
    CORPOS[tipo](cor);
    for (const dx of [-v.L / 2, v.L / 2]) { bola('#222', dx, 0, v.R); bola('#bbb', dx, 0, v.R * 0.4); }
    ctx.restore();
    ctx.globalAlpha = alfa;
    ctx.fillStyle = cor; ctx.strokeStyle = '#000'; ctx.lineWidth = 3;
    ctx.font = 'bold 14px system-ui'; ctx.textAlign = 'center';
    ctx.strokeText(nome, x, -y - v.cabeca - 30); ctx.fillText(nome, x, -y - v.cabeca - 30);
    ctx.globalAlpha = 1;
  }

  function loop(agora, meuQuadro) {
    if (!ativo || meuQuadro !== quadro) return;
    requestAnimationFrame(t => loop(t, meuQuadro));
    acum += Math.min(0.1, (agora - antes) / 1000);
    antes = agora;
    while (acum >= F.DT) { simular(); acum -= F.DT; }

    const { a, b } = carro;
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, ang = Math.atan2(b.y - a.y, b.x - a.x);
    if (agora - ultimoEnvio > 66) { ultimoEnvio = agora; enviar({ t: 'pos', x: Math.round(x), y: Math.round(y), a: +ang.toFixed(2) }); }

    const W = tela.width, H = tela.height, z = Math.min(1.2, Math.max(0.55, W / 1100));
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
      if (j.id !== eu && o) desenharCarro(o.x, o.y, o.a, j.cor, j.nome, 0.6, j.veiculo);
    });
    const meu = eusou();
    desenharCarro(x, y, ang, meu.cor, meu.nome, 1, carro.tipo);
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
    ctx.fillStyle = carro.fuel > 25 ? '#3cb44b' : '#e6194b'; ctx.fillRect(bx + 90, 61, 200 * carro.fuel / carro.tanque, 13);
    ctx.fillStyle = '#fff';
    ctx.fillText(`${carro.v.icone} ${carro.v.nome}   ${icones(carro.up)}`, bx, 98);

    ctx.textAlign = 'center'; ctx.font = 'bold 34px system-ui'; ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.fillStyle = '#fff';
    const falta = (inicio - performance.now()) / 1000;
    const texto = falta > 0 ? String(Math.ceil(falta)) : agora < avisoAte ? aviso : '';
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
    lista.forEach(({ icone, titulo, texto, sel, desligado, acao }) => {
      const b = botao(pai, '', acao);
      for (const [tag, t] of [['b', icone], ['span', titulo], ['small', texto]]) {
        const e = document.createElement(tag); e.textContent = t; b.append(e);
      }
      b.className = sel ? 'sel' : '';
      b.disabled = !!desligado;
    });
  }

  const garagem = pai => escolhas(pai, Object.entries(F.VEICULOS).map(([k, v]) => ({
    icone: v.icone, titulo: v.nome, texto: v.desc, sel: eusou().veiculo === k, acao: () => enviar({ t: 'veiculo', v: k }),
  })));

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

  jogos.corrida = {
    sala() {
      festejar(eusou().up);
      garagem($('veiculos'));
      if (sala.estado === 'resultado') oficina();
      if (sala.estado === 'lobby') $('veiculos').hidden = false;
    },
    receber(m) {
      if (m.t === 'fase') {
        fase = m; mapa = F.sortear(F.MAPAS[m.mapa], m.semente);
        carro = F.criarCarro(mapa, { ...eusou().up }, 120, eusou().veiculo);
        clearInterval(relogio);
        galoes = F.galoes(mapa).map(x => ({ x, pego: false }));
        outros = {}; chegadas = []; terminei = false; semFuel = travado = acum = 0; aviso = '';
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
      }
    },
  };
})();
