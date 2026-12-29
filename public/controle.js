// Controle USB/Bluetooth (Gamepad API): traduz botões e analógicos nas teclas e no mouse que os jogos já entendem.
(() => {
  const ZONA = 0.35, ALCANCE = 220; // zona morta do analógico; distância do mouse virtual até o personagem
  const teclas = {}, mouse = { x: 0, y: 0, botao: false }, mira = { x: 0, y: -1 };
  let conectado = false;
  const calmos = new Set(); // eixos/botões que já foram vistos em repouso: um que nasce 'apertado' (controle genérico descalibrado) é ignorado até voltar ao zero

  const tecla = (code, v) => {
    if (!!teclas[code] === v) return;
    teclas[code] = v;
    const key = code.startsWith('Key') ? code.slice(3).toLowerCase() : code === 'Space' ? ' ' : code;
    dispatchEvent(new KeyboardEvent(v ? 'keydown' : 'keyup', { code, key, bubbles: true, cancelable: true }));
  };
  const apontar = (x, y) => {
    mouse.x = x; mouse.y = y;
    tela.dispatchEvent(new MouseEvent('mousemove', { clientX: x, clientY: y, bubbles: true }));
    tela.dispatchEvent(new PointerEvent('pointermove', { clientX: x, clientY: y, pointerType: 'mouse', pointerId: 99, bubbles: true }));
  };
  const botaoMouse = v => {
    if (mouse.botao === v) return;
    mouse.botao = v;
    const o = { clientX: mouse.x, clientY: mouse.y, button: 0, buttons: v ? 1 : 0, bubbles: true };
    tela.dispatchEvent(new MouseEvent(v ? 'mousedown' : 'mouseup', o));
    tela.dispatchEvent(new PointerEvent(v ? 'pointerdown' : 'pointerup', { ...o, pointerType: 'mouse', pointerId: 99 }));
  };

  function ler() {
    requestAnimationFrame(ler);
    const gp = [...(navigator.getGamepads?.() || [])].find(g => g && g.connected);
    const jogo = typeof sala === 'object' && sala && tela.style.display === 'block' ? sala.jogo : null;
    if (!gp || !jogo) { // sem controle ou fora de partida: solta tudo
      for (const c in teclas) if (teclas[c]) tecla(c, false);
      if (mouse.botao) botaoMouse(false);
      return;
    }
    gp.axes.forEach((v, i) => { if (Math.abs(v) < .2) calmos.add('a' + i); }); gp.buttons.forEach((x, i) => { if (!x.pressed) calmos.add('b' + i); });
    const b = i => !!gp.buttons[i]?.pressed && calmos.has('b' + i), ax = i => calmos.has('a' + i) ? gp.axes[i] || 0 : 0;
    const esq = { x: ax(0) + b(15) - b(14), y: ax(1) + b(13) - b(12) }, dir = { x: ax(2), y: ax(3) };
    const forte = s => Math.hypot(s.x, s.y) > ZONA;
    const mover = (s, [cima, baixo, esquerda, direita]) => {
      tecla(cima, s.y < -ZONA); tecla(baixo, s.y > ZONA); tecla(esquerda, s.x < -ZONA); tecla(direita, s.x > ZONA);
    };
    const WASD = ['KeyW', 'KeyS', 'KeyA', 'KeyD'];
    const RT = b(7) || (calmos.has('b7') && gp.buttons[7]?.value > .5), LT = b(6) || (calmos.has('b6') && gp.buttons[6]?.value > .5);

    if (jogo === 'corrida') { // gatilho direito ou A acelera; esquerdo ou B freia; o analógico também
      tecla('ArrowRight', RT || b(0) || esq.x > ZONA);
      tecla('ArrowLeft', LT || b(1) || esq.x < -ZONA);
      return;
    }
    if (jogo === 'luta') { // X soco, A chute, B defende, Y pula; setas do analógico viram as direções dos especiais
      if (b(3)) esq.y = -1; // Y também pula
      mover(esq, WASD);
      tecla('KeyJ', b(2) || b(5)); tecla('KeyK', b(0) || RT); tecla('KeyL', b(1) || LT);
      return;
    }
    // jogos de mira: o mouse virtual fica na direção do analógico, a partir do personagem
    const mirando = forte(dir) ? dir : jogo === 'baloes' && forte(esq) ? esq : null;
    if (mirando) { const n = Math.hypot(mirando.x, mirando.y); mira.x = mirando.x / n; mira.y = mirando.y / n; }
    const [cx, cy] = window.centroJogador || [innerWidth / 2, innerHeight / 2];
    if (mirando || !mouse.x) apontar(cx + mira.x * ALCANCE, cy + mira.y * ALCANCE);
    if (jogo === 'baloes') { botaoMouse(RT || b(0)); return; } // segura para dar força, solta para atirar
    mover(esq, WASD);
    botaoMouse(RT);
    if (jogo === 'tinta') tecla('KeyG', b(5) || b(1) || LT);               // granada
    if (jogo === 'queimada') tecla('Space', b(0) || b(4) || LT);           // agarrar
  }

  const DICAS = {
    tinta: 'Controle: analógico esquerdo anda, direito mira, RT atira, RB/B/LT granada.',
    queimada: 'Controle: analógico esquerdo anda, direito mira, RT segura e solta para arremessar, A/LB/LT agarra.',
    baloes: 'Controle: analógico mira, RT ou A segura para dar força e solta para atirar.',
    luta: 'Controle: analógico/direcional move, X soco, A chute, B defende, Y pula.',
    corrida: 'Controle: RT ou A acelera, LT ou B freia (o analógico também).',
    ar: 'Controle: analógico esquerdo anda, direito mira, RT segura para carregar e solta para soprar.',
    robos: '',
  };
  window.CONTROLE = { get conectado() { return conectado; }, dica: jogo => DICAS[jogo] || '' };
  addEventListener('gamepadconnected', e => {
    conectado = true;
    const aviso = document.createElement('div');
    aviso.textContent = `🎮 Controle conectado: ${(e.gamepad?.id || 'controle').replace(/\(.*$/, '').trim()}`;
    aviso.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);background:#000c;color:#fff;padding:8px 16px;border-radius:20px;font:600 14px system-ui;z-index:50';
    document.body.append(aviso);
    setTimeout(() => aviso.remove(), 4000);
  });
  addEventListener('gamepaddisconnected', () => { calmos.clear(); conectado = !![...navigator.getGamepads()].find(g => g); });
  requestAnimationFrame(ler);
})();
