// Cliente da Guerra de Tinta: só envia teclas e desenha o que o servidor manda.
(() => {
  const teclas = { w: false, a: false, s: false, d: false, tiro: false };
  const mouse = { x: 0, y: 0 };
  let estado = null, manchas = [], abates = [], ativo = false, ang = 0, timer = null;

  const MAPA_TECLA = { KeyW: 'w', KeyA: 'a', KeyS: 's', KeyD: 'd', ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd' };
  const tecla = v => e => { if (ativo && MAPA_TECLA[e.code]) { teclas[MAPA_TECLA[e.code]] = v; e.preventDefault(); } };
  addEventListener('keydown', tecla(true));
  addEventListener('keyup', tecla(false));
  addEventListener('mousemove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
  addEventListener('mousedown', e => { if (ativo && e.button === 0) teclas.tiro = true; });
  addEventListener('mouseup', () => { teclas.tiro = false; });
  addEventListener('blur', () => Object.keys(teclas).forEach(k => teclas[k] = false));

  function circulo(x, y, r, cor) {
    ctx.fillStyle = cor;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }

  function desenhar() {
    if (!ativo) return;
    requestAnimationFrame(desenhar);
    const W = tela.width, H = tela.height;
    ctx.fillStyle = '#11131c'; ctx.fillRect(0, 0, W, H);
    if (!estado) return;
    const meu = estado.jogadores.find(j => j.id === eu);
    if (!meu) return;
    const cx = meu.x - W / 2, cy = meu.y - H / 2;
    ang = Math.atan2(mouse.y + cy - meu.y, mouse.x + cx - meu.x);

    ctx.save();
    ctx.translate(-cx, -cy);
    ctx.fillStyle = '#d9d4c5'; ctx.fillRect(0, 0, arena.w, arena.h);
    ctx.globalAlpha = 0.6;
    manchas.forEach(([x, y, cor]) => { circulo(x, y, 11, cor); circulo(x + 9, y + 5, 5, cor); circulo(x - 7, y - 8, 4, cor); });
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#4b4f63';
    paredes.forEach(p => ctx.fillRect(...p));
    estado.tiros.forEach(([x, y, cor]) => circulo(x, y, 6, cor));
    ctx.textAlign = 'center'; ctx.font = 'bold 13px system-ui';
    estado.jogadores.forEach(j => {
      if (j.vida <= 0) return;
      ctx.save();
      ctx.translate(j.x, j.y);
      ctx.rotate(j.id === eu ? ang : j.ang);
      ctx.fillStyle = '#222'; ctx.fillRect(8, -5, 22, 10); // marcador
      ctx.restore();
      circulo(j.x, j.y, 16, j.cor);
      if (j.id === eu) { ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.stroke(); }
      ctx.fillStyle = '#111'; ctx.fillText(j.nome, j.x, j.y - 30);
      for (let i = 0; i < 3; i++) circulo(j.x - 10 + i * 10, j.y - 23, 3, i < j.vida ? '#d00' : '#999');
    });
    ctx.restore();

    ctx.fillStyle = '#000a'; ctx.fillRect(W - 210, 10, 200, 34 + Math.min(8, estado.jogadores.length) * 20);
    ctx.textAlign = 'left'; ctx.font = 'bold 18px system-ui'; ctx.fillStyle = '#fff';
    const t = Math.ceil(estado.tempo);
    ctx.fillText(`Tempo ${t / 60 | 0}:${String(t % 60).padStart(2, '0')}`, W - 200, 32);
    ctx.font = '14px system-ui';
    [...estado.jogadores].sort((a, b) => b.pontos - a.pontos).slice(0, 8).forEach((j, i) => {
      ctx.fillStyle = j.cor; ctx.fillRect(W - 200, 43 + i * 20, 10, 10);
      ctx.fillStyle = '#fff'; ctx.fillText(`${j.nome}: ${j.pontos}`, W - 184, 53 + i * 20);
    });
    abates = abates.filter(a => a.ate > performance.now());
    abates.forEach((a, i) => ctx.fillText(a.texto, 12, 24 + i * 20));
    if (meu.vida <= 0) {
      ctx.textAlign = 'center'; ctx.font = 'bold 36px system-ui'; ctx.fillStyle = '#fff';
      ctx.fillText('Você foi pintado! Voltando…', W / 2, H / 2);
    }
  }

  function parar() {
    ativo = false;
    clearInterval(timer);
    tela.style.display = 'none';
  }

  jogos.tinta = {
    iniciar() {
      if (ativo) return;
      ativo = true; manchas = []; abates = []; estado = null;
      tela.style.display = 'block';
      timer = setInterval(() => enviar({ t: 'input', ...teclas, ang }), 1000 / 30);
      desenhar();
    },
    receber(m) {
      if (m.t === 'estado') {
        estado = m;
        manchas.push(...m.manchas);
        if (manchas.length > 600) manchas.splice(0, manchas.length - 600);
      } else if (m.t === 'abate') {
        abates.push({ texto: `${m.de} pintou ${m.em}`, ate: performance.now() + 4000 });
      } else if (m.t === 'fim') {
        parar();
        $('resTitulo').textContent = 'Fim de partida';
        $('resLista').replaceChildren();
        [...(estado ? estado.jogadores : [])].sort((a, b) => b.pontos - a.pontos)
          .forEach((j, i) => item($('resLista'), `${i + 1}º ${j.nome}: ${j.pontos} abates`, j.cor));
        $('oficina').hidden = true;
        $('voltar').hidden = false;
        mostrar('resultado');
      }
    },
  };
})();
