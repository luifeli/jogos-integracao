// Sons sintetizados (Web Audio), sem arquivos: motor e freio de cada veículo.
(function () {
  // onda e faixa de giro (Hz), batida = "tac-tac" dos cilindros (Hz), filtro = quão abafado, freio = tom do chiado (Hz)
  const TIMBRES = {
    moto:     { onda: 'sawtooth', de: 85,  ate: 330, batida: 26, fundo: 0.6,  filtro: 2600, vol: 0.16, freio: 3400 },
    jipe:     { onda: 'square',   de: 52,  ate: 165, batida: 17, fundo: 0.45, filtro: 900,  vol: 0.17, freio: 2400 },
    esporte:  { onda: 'sawtooth', de: 105, ate: 480, batida: 45, fundo: 0.2,  filtro: 3200, vol: 0.14, freio: 2900 },
    monster:  { onda: 'sawtooth', de: 42,  ate: 125, batida: 12, fundo: 0.7,  filtro: 700,  vol: 0.28, freio: 1500 },
    caminhao: { onda: 'square',   de: 34,  ate: 88,  batida: 8,  fundo: 0.6,  filtro: 500,  vol: 0.26, freio: 1100 },
  };

  // monta os osciladores num AudioContext; devolve a função que atualiza o som a cada quadro
  function criar(ac, saida = ac.destination) {
    const liga = (...nos) => nos.reduce((a, b) => (a.connect(b), b));
    const ganho = v => { const g = ac.createGain(); g.gain.value = v; return g; };

    const motor = ac.createOscillator(), grave = ac.createOscillator(), filtro = ac.createBiquadFilter();
    const pulso = ganho(1), lfo = ac.createOscillator(), fundo = ganho(0), volMotor = ganho(0);
    lfo.type = 'square';
    filtro.type = 'lowpass';
    liga(motor, filtro);
    liga(grave, filtro);
    liga(filtro, pulso, volMotor, saida);
    liga(lfo, fundo, pulso.gain); // o LFO faz o volume "pipocar"

    const ruido = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    ruido.getChannelData(0).forEach((_, i, d) => { d[i] = Math.random() * 2 - 1; });
    const chiado = ac.createBufferSource(), banda = ac.createBiquadFilter(), volFreio = ganho(0);
    chiado.buffer = ruido; chiado.loop = true;
    banda.type = 'bandpass'; banda.Q.value = 9;
    liga(chiado, banda, volFreio, saida);
    for (const fonte of [motor, grave, lfo, chiado]) fonte.start();

    const para = (param, v, t = 0.06) => param.setTargetAtTime(v, ac.currentTime, t);

    // e: { tipo, vel (0 a 1), gas, freando, ligado }
    return function tocar(e) {
      const t = TIMBRES[e.tipo] || TIMBRES.jipe;
      const rpm = Math.min(1, e.vel * 0.75 + (e.gas ? 0.25 : 0)); // acelerando, o giro sobe mesmo parado
      const f = t.de + (t.ate - t.de) * rpm;
      motor.type = t.onda; grave.type = 'triangle';
      para(motor.frequency, f); para(grave.frequency, f / 2);
      para(lfo.frequency, t.batida * (0.7 + rpm));
      para(fundo.gain, t.fundo / 2); para(pulso.gain, 1 - t.fundo / 2);
      para(filtro.frequency, t.filtro * (0.5 + rpm));
      para(volMotor.gain, e.ligado ? t.vol * (e.gas ? 1 : 0.4) : 0); // marcha lenta mais baixa
      para(banda.frequency, t.freio * (0.85 + 0.3 * e.vel), 0.02);
      para(volFreio.gain, e.ligado && e.freando ? 0.5 * Math.min(1, 0.3 + e.vel) : 0, 0.03);
    };
  }

  // efeitos de uma vez só: cada um agenda seus próprios sons
  function nota(ac, saida, { onda = 'square', de, ate = de, em = 0, dura, vol }) {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + em;
    o.type = onda;
    o.frequency.setValueAtTime(de, t);
    o.frequency.exponentialRampToValueAtTime(ate, t + dura);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dura);
    o.connect(g).connect(saida);
    o.start(t); o.stop(t + dura);
  }

  function estalo(ac, saida, { em = 0, dura, filtro, vol }) {
    const b = ac.createBuffer(1, Math.ceil(ac.sampleRate * dura), ac.sampleRate);
    b.getChannelData(0).forEach((_, i, d) => { d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2; });
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = b; f.type = 'lowpass'; f.frequency.value = filtro; g.gain.value = vol;
    s.connect(f).connect(g).connect(saida);
    s.start(ac.currentTime + em);
  }

  const EFEITOS = {
    pancada(ac, saida, v = .7) { // soco/chute: baque grave + estalo seco, mais forte com o dano
      nota(ac, saida, { onda: 'sine', de: 220, ate: 45, dura: 0.12, vol: 0.5 * v });
      estalo(ac, saida, { dura: 0.07, filtro: 3500, vol: 0.45 * v });
    },
    capotar(ac, saida) { // pancada, lataria e um segundo baque
      nota(ac, saida, { onda: 'sine', de: 140, ate: 35, dura: 0.35, vol: 0.6 });
      estalo(ac, saida, { dura: 0.45, filtro: 2500, vol: 0.5 });
      estalo(ac, saida, { em: 0.28, dura: 0.25, filtro: 900, vol: 0.4 });
      for (const [em, de] of [[0.05, 620], [0.14, 410], [0.31, 530]]) nota(ac, saida, { de, ate: de * 0.7, em, dura: 0.12, vol: 0.12 });
    },
    poder(ac, saida) { [660, 880, 1320].forEach((de, i) => nota(ac, saida, { onda: 'triangle', de, em: i * 0.08, dura: 0.14, vol: 0.25 })); },
    escudo(ac, saida) { nota(ac, saida, { onda: 'triangle', de: 1800, ate: 900, dura: 0.3, vol: 0.3 }); estalo(ac, saida, { dura: 0.08, filtro: 8000, vol: 0.3 }); },
    fofo(ac, saida) { [[900, 1500], [1100, 1900], [1400, 1000]].forEach(([de, ate], i) => nota(ac, saida, { onda: 'sine', de, ate, em: i * 0.11, dura: 0.12, vol: 0.3 })); },
    escorregao(ac, saida) { // assobio descendo e o tombo
      nota(ac, saida, { onda: 'sine', de: 1500, ate: 250, dura: 0.55, vol: 0.3 });
      nota(ac, saida, { onda: 'sine', de: 110, ate: 40, em: 0.55, dura: 0.25, vol: 0.6 });
      estalo(ac, saida, { em: 0.55, dura: 0.2, filtro: 700, vol: 0.5 });
    },
    rugido(ac, saida) {
      for (let i = 0; i < 9; i++) nota(ac, saida, { onda: 'sawtooth', de: 110 - i * 5, ate: 60, em: i * 0.07, dura: 0.16, vol: 0.22 });
      estalo(ac, saida, { dura: 0.8, filtro: 400, vol: 0.5 });
    },
    explosao(ac, saida, vol = 1) { // estrondo grave com chiado
      estalo(ac, saida, { dura: 0.7, filtro: 900, vol: 0.9 * vol });
      nota(ac, saida, { onda: 'sine', de: 160, ate: 30, dura: 0.5, vol: 0.8 * vol });
      nota(ac, saida, { onda: 'sawtooth', de: 90, ate: 35, dura: 0.4, vol: 0.25 * vol });
    },
    sopro(ac, saida, forca = .5) { estalo(ac, saida, { dura: 0.18 + 0.3 * forca, filtro: 1200 + 1500 * forca, vol: 0.3 + 0.3 * forca }); nota(ac, saida, { onda: 'sine', de: 200 + 150 * forca, ate: 90, dura: 0.2, vol: 0.1 }); },
    queda(ac, saida) { nota(ac, saida, { onda: 'sine', de: 900, ate: 120, dura: 0.75, vol: 0.18 }); nota(ac, saida, { onda: 'triangle', de: 450, ate: 60, em: 0.05, dura: 0.7, vol: 0.12 }); },
    estouro(ac, saida) { estalo(ac, saida, { dura: 0.12, filtro: 5000, vol: 0.7 }); nota(ac, saida, { onda: 'sine', de: 600, ate: 90, dura: 0.07, vol: 0.3 }); },
    flecha(ac, saida) { nota(ac, saida, { onda: 'triangle', de: 420, ate: 140, dura: 0.12, vol: 0.25 }); estalo(ac, saida, { em: 0.02, dura: 0.18, filtro: 2200, vol: 0.25 }); },
    campeao(ac, saida) { // fanfarra: dó mi sol dó... sol DÓ
      [[523, 0, 0.15], [659, 0.15, 0.15], [784, 0.3, 0.15], [1047, 0.45, 0.35], [784, 0.85, 0.15], [1047, 1.02, 0.9]].forEach(([de, em, dura]) => {
        nota(ac, saida, { de, em, dura, vol: 0.18 });
        nota(ac, saida, { onda: 'triangle', de: de / 2, em, dura, vol: 0.22 });
      });
      for (let i = 0; i < 14; i++) estalo(ac, saida, { em: 1.1 + i * 0.07, dura: 0.08, filtro: 6000, vol: 0.12 }); // aplausos
    },
  };

  // disparos do marcador, à escolha do jogador
  const DISPAROS = {
    classico: ['Marcador clássico', (ac, s, v) => { estalo(ac, s, { dura: 0.09, filtro: 3000, vol: 0.5 * v }); nota(ac, s, { onda: 'sine', de: 320, ate: 70, dura: 0.08, vol: 0.4 * v }); }],
    estalo:   ['Estalo seco', (ac, s, v) => estalo(ac, s, { dura: 0.05, filtro: 9000, vol: 0.6 * v })],
    canhao:   ['Canhão', (ac, s, v) => { nota(ac, s, { onda: 'sine', de: 120, ate: 30, dura: 0.3, vol: 0.7 * v }); estalo(ac, s, { dura: 0.25, filtro: 900, vol: 0.6 * v }); }],
    laser:    ['Laser', (ac, s, v) => nota(ac, s, { onda: 'sawtooth', de: 1500, ate: 180, dura: 0.16, vol: 0.2 * v })],
    bolha:    ['Bolha', (ac, s, v) => nota(ac, s, { onda: 'sine', de: 240, ate: 960, dura: 0.1, vol: 0.4 * v })],
  };

  // frases ditas pela voz do navegador quando alguém é acertado
  const GRITOS = { vacilou: 'Vacilou!', tomou: 'Tomou!', pegou: 'Te peguei!', jaera: 'Já era!', chora: 'Chora agora!' };

  // trilha de suspense: zumbido grave, batida de coração e, às vezes, uma nota tensa. Devolve como parar.
  function trilha(ac, saida) {
    const vol = ac.createGain(), filtro = ac.createBiquadFilter();
    vol.gain.value = 0.07; filtro.type = 'lowpass'; filtro.frequency.value = 260;
    filtro.connect(vol).connect(saida);
    const zumbido = [55, 58.3].map(f => {
      const o = ac.createOscillator();
      o.type = 'sawtooth'; o.frequency.value = f; o.connect(filtro); o.start();
      return o;
    });
    let batida = 0;
    const tocar = () => {
      nota(ac, saida, { onda: 'sine', de: 70, ate: 40, dura: 0.18, vol: 0.3 });
      nota(ac, saida, { onda: 'sine', de: 62, ate: 36, em: 0.24, dura: 0.18, vol: 0.2 });
      if (batida % 8 === 3) nota(ac, saida, { onda: 'triangle', de: 622, ate: 587, dura: 2.6, vol: 0.05 });
      if (batida % 8 === 7) nota(ac, saida, { onda: 'triangle', de: 311, ate: 330, dura: 2.2, vol: 0.07 });
      batida++;
    };
    tocar();
    const relogio = setInterval(tocar, 1100);
    return () => { clearInterval(relogio); zumbido.forEach(o => o.stop()); vol.disconnect(); };
  }

  // trilha animada de quadra: batida leve, baixo saltitante e melodia curta em escala maior. Devolve como parar.
  function trilhaQuadra(ac, saida) {
    const mestre = ac.createGain(); mestre.gain.value = 0.5; mestre.connect(saida);
    const ruido = ac.createBuffer(1, ac.sampleRate / 4, ac.sampleRate);
    ruido.getChannelData(0).forEach((_, i, d) => { d[i] = Math.random() * 2 - 1; });
    const chiado = (dura, freq, vol) => {
      const f = ac.createBiquadFilter(), g = ac.createGain(), o = ac.createBufferSource();
      f.type = 'highpass'; f.frequency.value = freq; o.buffer = ruido;
      g.gain.setValueAtTime(vol, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dura);
      o.connect(f).connect(g).connect(mestre); o.start(); o.stop(ac.currentTime + dura);
    };
    const baixo = [0, 0, 7, 0, 5, 5, 7, 4], melodia = [0, 4, 7, 9, 7, 4, 2, 4, 0, 2, 4, 7, 9, 12, 9, 7]; // semitons
    const RAIZ = 110;
    let p = 0;
    const tocar = () => {
      const i = p % 16, compasso = p / 16 | 0;
      if (i % 4 === 0) nota(ac, mestre, { onda: 'sine', de: 120, ate: 45, dura: 0.16, vol: 0.5 });          // bumbo
      if (i === 4 || i === 12) chiado(0.1, 1800, 0.22);                                                      // caixa
      if (i % 2 === 1) chiado(0.035, 7000, 0.07);                                                            // chimbal
      if (i % 2 === 0) { const t = RAIZ * 2 ** (baixo[i / 2] / 12); nota(ac, mestre, { onda: 'triangle', de: t, ate: t, dura: 0.2, vol: 0.28 }); }
      if (compasso % 2 && i % 2 === 0 || !(compasso % 2) && [0, 3, 6, 10, 12].includes(i)) {
        const t = RAIZ * 4 * 2 ** (melodia[i] / 12);
        nota(ac, mestre, { onda: 'sine', de: t, ate: t * .995, dura: 0.22, vol: 0.12 });
        nota(ac, mestre, { onda: 'sine', de: t * 3, ate: t * 3, dura: 0.07, vol: 0.03 }); // brilho de marimba
      }
      p++;
    };
    tocar();
    const relogio = setInterval(tocar, 125);
    return () => { clearInterval(relogio); mestre.disconnect(); };
  }

  const S = { TIMBRES, EFEITOS, DISPAROS, GRITOS, criar, criarTrilha: trilha };
  if (typeof window.AudioContext === 'function') {
    let ac, tocar, mestre, mudo = false;
    try { mudo = localStorage.getItem('mudo') === '1'; } catch {}

    // o navegador só libera áudio depois de um clique ou tecla
    const acordar = () => {
      if (!ac) {
        ac = new AudioContext();
        mestre = ac.createGain();
        mestre.gain.value = mudo ? 0 : 1;
        mestre.connect(ac.destination);
        tocar = criar(ac, mestre);
      }
      if (ac.state === 'suspended' && !document.hidden) ac.resume();
    };
    addEventListener('pointerdown', acordar);
    addEventListener('keydown', acordar);
    addEventListener('touchend', acordar); // iPhone só libera o áudio ao soltar o dedo
    addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); });

    S.tocar = e => tocar && tocar(e);
    for (const nome in EFEITOS) S[nome] = vol => ac && EFEITOS[nome](ac, mestre, vol);
    let pararTrilha, querTrilha = false, tocando = '';
    const cuidarTrilha = () => {
      if (pararTrilha && (!querTrilha || tocando !== querTrilha)) { pararTrilha(); pararTrilha = null; }
      if (querTrilha && ac && !pararTrilha) { pararTrilha = (querTrilha === 'quadra' ? trilhaQuadra : trilha)(ac, mestre); tocando = querTrilha; }
    };
    S.trilha = (v, tipo = 'suspense') => { querTrilha = v && tipo; cuidarTrilha(); }; // tipo: 'suspense' ou 'quadra'
    addEventListener('pointerdown', cuidarTrilha); // se o áudio só foi liberado depois
    addEventListener('keydown', cuidarTrilha);
    S.disparo = (nome, volume = 1) => ac && !mudo && (DISPAROS[nome] || DISPAROS.classico)[1](ac, mestre, volume);
    S.grito = nome => {
      if (mudo || !window.speechSynthesis) return;
      const fala = new SpeechSynthesisUtterance(GRITOS[nome] || GRITOS.vacilou);
      fala.lang = 'pt-BR'; fala.rate = 1.15; fala.pitch = 1.2;
      speechSynthesis.cancel();
      speechSynthesis.speak(fala);
    };
    S.calar = () => tocar && tocar({ ligado: false, vel: 0 });
    S.mudo = () => mudo;
    S.alternar = () => {
      mudo = !mudo;
      if (mestre) mestre.gain.value = mudo ? 0 : 1;
      try { localStorage.setItem('mudo', mudo ? '1' : '0'); } catch {}
      return mudo;
    };
  }
  window.S = S;
})();
