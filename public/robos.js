// Cliente da Arena de Robôs: oficina de blocos com treino ao lado, e a batalha.
(() => {
  const ABAS = { rotina: '🔁 Rotina', vi: '👀 Vi um inimigo', tiro: '💢 Levei um tiro', parede: '🧱 Bati na parede', energia: '🔋 Pouca energia' };
  const DICAS = {
    rotina: 'Repete sem parar enquanto nada acontece.',
    vi: 'O robô só enxerga o que está à frente. Aqui ele decide o que fazer ao ver alguém.',
    tiro: 'Quando um tiro acerta você.',
    parede: 'Quando bate na parede ou em outro robô.',
    energia: 'Quando a energia cai abaixo de 30.',
  };
  let programa = M.validar(M.PRONTOS.basico.programa), aba = 'rotina';
  try { const salvo = localStorage.getItem('robo'); if (salvo) programa = M.validar(JSON.parse(salvo)); } catch {}

  let ativo = false, fase = '', estado = null, pronto = false, treino = null, ultimoQuadro = 0;
  let fx = [], fumacas = [], mortes = [], tremor = 0, executando = '';
  const esteiras = {}; // quanto cada robô já andou, para animar a esteira
  const treinoTela = $('treino'), tc = treinoTela.getContext('2d');

  // ---------- oficina ----------
  function mudou() {
    try { localStorage.setItem('robo', JSON.stringify(programa)); } catch {}
    enviar({ t: 'programa', p: programa });
    novoTreino();
    desenharOficina();
  }

  function desenharOficina() {
    $('abas').replaceChildren();
    for (const [k, nome] of Object.entries(ABAS)) {
      const b = botao($('abas'), `${nome}${programa[k].length ? ` (${programa[k].length})` : ''}`, () => { aba = k; desenharOficina(); });
      b.className = k === aba ? 'sel' : '';
    }
    $('dicaAba').textContent = DICAS[aba];
    const lista = programa[aba];
    $('blocos').replaceChildren();
    if (!lista.length) item($('blocos'), aba === 'rotina' ? 'Vazia: o robô fica parado.' : 'Vazia: ele ignora e continua o que estava fazendo.').className = 'vazio';
    lista.forEach(([cmd, v], i) => {
      const def = M.COMANDOS[cmd], li = item($('blocos'), '');
      const nome = document.createElement('span');
      nome.textContent = `${i + 1}. ${def.icone} ${def.nome}`;
      li.append(nome);
      if (def.valores) botao(li, `${v}${def.unidade || ''}`, () => { lista[i] = [cmd, def.valores[(def.valores.indexOf(v) + 1) % def.valores.length]]; mudou(); }).className = 'valor';
      botao(li, '↑', () => { if (i) { [lista[i - 1], lista[i]] = [lista[i], lista[i - 1]]; mudou(); } }).title = 'Subir';
      botao(li, '✕', () => { lista.splice(i, 1); mudou(); }).title = 'Tirar';
    });
    $('paleta').replaceChildren();
    const cheio = lista.length >= (aba === 'rotina' ? M.MAX_ROTINA : M.MAX_REACAO);
    for (const [cmd, def] of Object.entries(M.COMANDOS)) {
      botao($('paleta'), `${def.icone} ${def.nome}`, () => { lista.push(def.valores ? [cmd, def.valores[Math.min(1, def.valores.length - 1)]] : [cmd]); mudou(); }).disabled = cheio;
    }
    for (const b of document.querySelectorAll('#oficinaRobo .esquerda button, #modelos button')) if (pronto) b.disabled = true;
    $('roboPronto').textContent = pronto ? '✎ Voltar a editar' : '✔ Robô pronto!';
    marcarExecucao();
  }

  for (const m of Object.values(M.PRONTOS)) botao($('modelos'), m.nome, () => { programa = M.validar(m.programa); mudou(); });
  $('roboPronto').onclick = () => { pronto = !pronto; enviar({ t: 'programa', p: programa }); enviar({ t: 'pronto', v: pronto }); desenharOficina(); };

  // ---------- treino: o mesmo motor da batalha, rodando no navegador ----------
  function novoTreino() {
    treino = M.criar([
      { id: eu, nome: 'Você', cor: '#ffd60a', programa },
      { id: -1, nome: 'Girador', cor: '#8d97ab', programa: M.PRONTOS.girador.programa },
      { id: -2, nome: 'Caçador', cor: '#8d97ab', programa: M.PRONTOS.cacador.programa },
    ]);
  }

  // ---------- desenho ----------
  const tom = (cor, f) => cor[0] !== '#' || cor.length !== 7 ? cor : '#' + [1, 3, 5].map(i => { const v = parseInt(cor.slice(i, i + 2), 16); return Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)).toString(16).padStart(2, '0'); }).join('');

  function robo(c, x, y, ang, cor, r = M.R, andou = 0) {
    c.fillStyle = '#0006'; c.beginPath(); c.ellipse(x + 8, y + 10, r * 1.2, r, 0, 0, 7); c.fill(); // sombra
    c.save(); c.translate(x, y); c.rotate(ang);
    for (const lado of [-1, 1]) { // esteiras com gomos que correm
      c.fillStyle = '#15171c'; c.beginPath(); c.roundRect(-r * 1.1, lado * r * 0.75 - 7, r * 2.2, 14, 6); c.fill();
      c.fillStyle = '#4a4f5c';
      for (let i = 0; i < 5; i++) c.fillRect(-r + ((i * 11 + andou) % (r * 2 - 4)), lado * r * 0.75 - 6, 4, 12);
    }
    const casco = c.createLinearGradient(0, -r, 0, r);
    casco.addColorStop(0, tom(cor, 0.35)); casco.addColorStop(0.5, cor); casco.addColorStop(1, tom(cor, -0.45));
    c.fillStyle = casco; c.strokeStyle = '#0c0d10'; c.lineWidth = 3;
    c.beginPath(); c.roundRect(-r * 0.85, -r * 0.65, r * 1.7, r * 1.3, 8); c.fill(); c.stroke();
    c.fillStyle = '#ffffff55'; c.fillRect(-r * 0.7, -r * 0.55, r * 0.35, 4);
    c.fillStyle = '#5b606c'; c.beginPath(); c.roundRect(r * 0.2, -6, r * 1.35, 12, 3); c.fill(); c.stroke(); // canhão
    c.fillStyle = '#2b2e36'; c.fillRect(r * 1.3, -8, r * 0.28, 16);
    c.beginPath(); c.arc(0, 0, r * 0.52, 0, 7); c.fillStyle = tom(cor, -0.2); c.fill(); c.stroke(); // torre
    c.beginPath(); c.arc(r * 0.2, 0, r * 0.2, 0, 7); c.fillStyle = '#fff'; c.fill();
    c.beginPath(); c.arc(r * 0.27, 0, r * 0.11, 0, 7); c.fillStyle = '#ff2d37'; c.fill(); // olho
    c.restore();
  }

  function chao(c, t) {
    const { w, h } = M.ARENA;
    const g = c.createRadialGradient(w / 2, h / 2, 100, w / 2, h / 2, w * 0.65);
    g.addColorStop(0, '#2a3348'); g.addColorStop(1, '#141926');
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#ffffff06';
    for (let x = 0; x < w; x += 100) for (let y = (x / 100) % 2 * 100; y < h; y += 200) c.fillRect(x, y, 100, 100);
    c.strokeStyle = '#ffffff10'; c.lineWidth = 2;
    for (let x = 0; x <= w; x += 100) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
    for (let y = 0; y <= h; y += 100) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    for (const raio of [90, 260]) { c.strokeStyle = '#ffb21a22'; c.lineWidth = 6; c.beginPath(); c.arc(w / 2, h / 2, raio, 0, 7); c.stroke(); }
    if (t >= 60) { // energia caindo: bordas vermelhas pulsando
      const p = c.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.6);
      p.addColorStop(0, '#ff3b3000'); p.addColorStop(1, `rgba(255,59,48,${0.3 + 0.15 * Math.sin(performance.now() / 180)})`);
      c.fillStyle = p; c.fillRect(0, 0, w, h);
    }
  }

  // robos: [id, nome, cor, x, y, ang, energia, vivo, ação]
  function cena(c, robos, balas, largura, altura, grande, t) {
    const z = Math.min(largura / M.ARENA.w, altura / M.ARENA.h), agora = performance.now();
    c.save();
    c.translate((largura - M.ARENA.w * z) / 2, (altura - M.ARENA.h * z) / 2);
    c.scale(z, z);
    if (grande && tremor > 0) c.translate((Math.random() - 0.5) * tremor, (Math.random() - 0.5) * tremor);
    c.save();
    c.beginPath(); c.rect(0, 0, M.ARENA.w, M.ARENA.h); c.clip(); // nada vaza para fora da arena
    chao(c, t);
    for (const [id, , cor, x, y, ang, , vivo] of robos) { // campo de visão
      if (!vivo) continue;
      const g = c.createRadialGradient(x, y, 20, x, y, M.VISAO);
      g.addColorStop(0, id === eu ? '#ffffff38' : cor + '26'); g.addColorStop(1, id === eu ? '#ffffff08' : cor + '05');
      c.fillStyle = g;
      c.beginPath(); c.moveTo(x, y); c.arc(x, y, M.VISAO, ang - M.CONE, ang + M.CONE); c.fill();
    }
    for (const [id, nome, cor, x, y, ang, energia, vivo, acao] of robos) {
      const e = esteiras[(grande ? 'b' : 't') + id] ||= { x, y, andou: 0 };
      e.andou += Math.hypot(x - e.x, y - e.y); e.x = x; e.y = y;
      const r = grande ? M.R : M.R * 1.8;
      if (!vivo) { // destroço fumegando
        c.globalAlpha = 0.7; robo(c, x, y, ang, '#3a3d45', r); c.globalAlpha = 1;
        if (grande && Math.random() < 0.06) fumacas.push({ x, y, em: agora });
        continue;
      }
      if (id === eu) { c.strokeStyle = '#fff'; c.lineWidth = 4; c.setLineDash([14, 10]); c.lineDashOffset = -agora / 30; c.beginPath(); c.arc(x, y, r + 20, 0, 7); c.stroke(); c.setLineDash([]); }
      robo(c, x, y, ang, cor, r, e.andou);
      c.fillStyle = '#000b'; c.beginPath(); c.roundRect(x - 34, y - r - 26, 68, 11, 5); c.fill();
      c.fillStyle = energia > 50 ? '#3ddc68' : energia > 25 ? '#ffc21a' : '#ff4f45';
      c.beginPath(); c.roundRect(x - 32, y - r - 24, Math.max(4, Math.min(64, energia * 0.64)), 7, 3); c.fill();
      c.textAlign = 'center'; c.lineJoin = 'round'; c.strokeStyle = '#000c'; c.lineWidth = 6;
      c.font = `bold ${grande ? 30 : 46}px system-ui`;
      c.strokeText(nome, x, y - r - 36); c.fillStyle = id === eu ? '#ffe14d' : '#fff'; c.fillText(nome, x, y - r - 36);
      if (acao) { c.font = `bold ${grande ? 24 : 40}px system-ui`; c.strokeText(acao, x, y + r + (grande ? 40 : 52)); c.fillStyle = '#ffd60a'; c.fillText(acao, x, y + r + (grande ? 40 : 52)); }
    }
    for (const [x, y, forte, ang] of balas) { // bala com rastro brilhante
      const cor = forte ? '#ff8a1f' : '#ffe14d', raio = forte ? 9 : 6, cauda = forte ? 60 : 45;
      const g = c.createLinearGradient(x, y, x - Math.cos(ang) * cauda, y - Math.sin(ang) * cauda);
      g.addColorStop(0, cor); g.addColorStop(1, cor + '00');
      c.strokeStyle = g; c.lineWidth = raio * 1.4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x, y); c.lineTo(x - Math.cos(ang) * cauda, y - Math.sin(ang) * cauda); c.stroke();
      c.fillStyle = cor + '55'; c.beginPath(); c.arc(x, y, raio * 2, 0, 7); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, raio * 0.7, 0, 7); c.fill();
    }
    if (grande) efeitos(c, agora);
    c.restore();
    c.strokeStyle = '#ffb21a'; c.lineWidth = 10; c.strokeRect(0, 0, M.ARENA.w, M.ARENA.h); // mureta
    c.strokeStyle = '#1c1300'; c.setLineDash([30, 30]); c.strokeRect(0, 0, M.ARENA.w, M.ARENA.h); c.setLineDash([]);
    c.restore();
  }

  // clarão do canhão, faíscas, números de dano, explosões e fumaça
  function efeitos(c, agora) {
    fumacas = fumacas.filter(f => agora - f.em < 1400);
    for (const f of fumacas) {
      const k = (agora - f.em) / 1400;
      c.fillStyle = `rgba(140,145,160,${0.35 * (1 - k)})`;
      c.beginPath(); c.arc(f.x + k * 30, f.y - k * 80, 10 + k * 26, 0, 7); c.fill();
    }
    fx = fx.filter(e => agora - e.em < e.dura);
    for (const e of fx) {
      const k = (agora - e.em) / e.dura;
      c.globalAlpha = 1 - k;
      if (e.tipo === 'clarao') {
        c.save(); c.translate(e.x + Math.cos(e.ang) * 46, e.y + Math.sin(e.ang) * 46); c.rotate(e.ang);
        c.fillStyle = '#ffe66d'; c.beginPath(); c.moveTo(0, -12); c.lineTo(34, 0); c.lineTo(0, 12); c.lineTo(8, 0); c.fill(); c.restore();
      } else if (e.tipo === 'faisca') {
        c.strokeStyle = e.cor; c.lineWidth = 4;
        for (let i = 0; i < e.n; i++) {
          const a = i * 6.283 / e.n + e.x, d0 = k * e.raio, d1 = d0 + 16 * (1 - k);
          c.beginPath(); c.moveTo(e.x + Math.cos(a) * d0, e.y + Math.sin(a) * d0); c.lineTo(e.x + Math.cos(a) * d1, e.y + Math.sin(a) * d1); c.stroke();
        }
      } else if (e.tipo === 'bola') {
        const g = c.createRadialGradient(e.x, e.y, 0, e.x, e.y, 20 + k * 130);
        g.addColorStop(0, '#fff'); g.addColorStop(0.35, '#ffd21a'); g.addColorStop(0.7, '#ff6a1f'); g.addColorStop(1, '#ff6a1f00');
        c.fillStyle = g; c.beginPath(); c.arc(e.x, e.y, 20 + k * 130, 0, 7); c.fill();
      } else {
        c.font = `900 ${e.tam}px system-ui`; c.textAlign = 'center'; c.strokeStyle = '#000'; c.lineWidth = 6;
        c.strokeText(e.texto, e.x, e.y - 30 - k * 60); c.fillStyle = e.cor; c.fillText(e.texto, e.x, e.y - 30 - k * 60);
      }
      c.globalAlpha = 1;
    }
  }

  function escrever(texto, x, y, tam, cor = '#fff', max) {
    ctx.font = `bold ${tam}px system-ui`; ctx.textAlign = 'center';
    ctx.lineWidth = Math.max(3, tam / 7); ctx.strokeStyle = '#000'; ctx.lineJoin = 'round';
    ctx.strokeText(texto, x, y, max); ctx.fillStyle = cor; ctx.fillText(texto, x, y, max);
  }

  // ---------- batalha em 3D (base em m3d.js): arena inteira vista de cima, tanques 3D; nomes, energia e efeitos por cima ----------
  let R3 = null, T3 = new Map(), balas3 = [];
  const px3 = (x, h, z) => R3 ? M3.proj(R3, x, h, z) : [1e9, 1e9, 0];
  const anel3 = (g, x, z, r) => M3.anel(R3, g, x, z, r);
  function montar3d() {
    const { w, h } = M.ARENA, cena = R3.cena, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    chao(cv.getContext('2d'), 0);
    const piso = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: Object.assign(new THREE.CanvasTexture(cv), { anisotropy: 4 }) }));
    piso.rotation.x = -Math.PI / 2; piso.position.set(w / 2, 0, h / 2); piso.receiveShadow = true; cena.add(piso);
    const caixas = [], K = (x, y, ww, d, alt, cor) => caixas.push({ x: x + ww / 2, y: alt / 2, z: y + d / 2, w: ww, h: alt, d, cor });
    K(-14, -14, w + 28, 14, 26, '#d99a1a'); K(-14, h, w + 28, 14, 26, '#d99a1a'); K(-14, 0, 14, h, 26, '#d99a1a'); K(w, 0, 14, h, 26, '#d99a1a'); // mureta
    M3.fundir(cena, caixas); R3.montado = true;
  }
  function tanque3d(cor, r) {
    const { mat, G } = M3, g = new THREE.Group(), k = r / 24 * 1.5, c = new THREE.Group(); c.scale.setScalar(k); g.add(c);
    const add = (pai, geom, m, x, y, z, sombra = true) => { const o = new THREE.Mesh(geom, m); o.position.set(x, y, z); o.castShadow = sombra; pai.add(o); return o; };
    [-1, 1].forEach(l => add(c, G('esteira', () => new THREE.BoxGeometry(14, 12, 54)), mat('#15171c'), l * 20, 6, 0));
    const casco = add(c, G('casco', () => new THREE.BoxGeometry(34, 12, 44)), mat(cor), 0, 14, 0); casco.userData.cor = true;
    const torre = new THREE.Group(); torre.position.y = 24; c.add(torre);
    add(torre, G('torre', () => new THREE.CylinderGeometry(12, 14, 10, 14)), mat(cor), 0, 0, 0);
    add(torre, G('canhao', () => new THREE.BoxGeometry(6, 6, 32)), mat('#5b606c'), 0, 1, 24);
    add(torre, G('boca', () => new THREE.BoxGeometry(8, 8, 6)), mat('#2b2e36'), 0, 1, 40);
    add(torre, G('olhoR', () => new THREE.SphereGeometry(4, 8, 6)), mat('#ffffff'), 0, 5, 8, false); add(torre, G('pupilaR', () => new THREE.SphereGeometry(2.2, 8, 6)), mat('#ff2d37'), 0, 5, 11.5, false);
    return { raiz: g, casco };
  }
  function atualizar3d(dt, t) {
    const { cam } = R3, W = tela.width, H = tela.height, { w, h } = M.ARENA, lado = W >= 800 ? 220 : 0, aw = W - lado, ah = H - 110;
    M3.quadro(R3, dt);
    const tg = Math.tan(24 * Math.PI / 180), asp = aw / ah;
    const d = Math.max(w * 1.08 / (2 * tg * asp), h * 1.22 / (2 * tg * .82)) * 1.0; // arena toda cabe
    const tr = tremor > 0 ? (Math.random() - .5) * tremor : 0;
    cam.position.set(w / 2 + tr * .3, d * .84, h / 2 + d * .55 + tr * .3); cam.lookAt(w / 2, 0, h / 2 + 10); cam.updateMatrixWorld();
    lado ? cam.setViewOffset(W, H, lado / 2, 0, W, H) : cam.clearViewOffset(); cam.updateMatrixWorld();
    R3.sol.position.set(w / 2 - 500, 1100, h / 2 - 300); R3.sol.target.position.set(w / 2, 0, h / 2); R3.sol.target.updateMatrixWorld();
    const vivos = new Set();
    for (const [id, nome, cor, x, y, ang, energia, vivo] of estado.robos) {
      vivos.add(id);
      let T = T3.get(id); if (!T) { T = tanque3d(cor, M.R); T3.set(id, T); R3.cena.add(T.raiz); T.vivo = true; }
      if (T.vivo !== !!vivo) { T.vivo = !!vivo; T.casco.material = M3.mat(vivo ? cor : '#3a3d45'); }
      T.raiz.position.set(x, vivo ? 0 : -3, y); T.raiz.rotation.y = Math.PI / 2 - ang;
    }
    for (const [id, T] of T3) if (!vivos.has(id)) { R3.cena.remove(T.raiz); T3.delete(id); }
    while (balas3.length < estado.balas.length) { const m = new THREE.Mesh(M3.G('bala', () => new THREE.SphereGeometry(1, 8, 6)), M3.basico('#ffe14d')); R3.cena.add(m); balas3.push(m); }
    balas3.forEach((m, i) => { const b = estado.balas[i]; m.visible = !!b; if (!b) return; const forte = b[2]; m.material = M3.basico(forte ? '#ff8a1f' : '#ffe14d'); m.scale.setScalar(forte ? 9 : 6); m.position.set(b[0], 22, b[1]); });
    R3.ren.render(R3.cena, cam);
  }
  function sobre3d(agora) { // por cima do 3D: cones de visão, anéis, nomes, energia, rastro das balas e efeitos
    const { w, h } = M.ARENA, W = tela.width, pu = M3.escala(R3, w / 2, h / 2);
    for (const [id, , cor, x, y, ang, , vivo] of estado.robos) { // campo de visão: setor no chão
      if (!vivo) continue;
      const c = px3(x, 0, y); ctx.fillStyle = id === eu ? '#ffffff26' : cor + '1c'; ctx.beginPath(); ctx.moveTo(c[0], c[1]);
      for (let k = 0; k <= 12; k++) { const a = ang - M.CONE + 2 * M.CONE * k / 12, q = px3(x + Math.cos(a) * M.VISAO, 0, y + Math.sin(a) * M.VISAO); ctx.lineTo(q[0], q[1]); }
      ctx.fill();
    }
    for (const [x, y, forte, ang] of estado.balas) { // rastro
      const a = px3(x, 22, y), b = px3(x - Math.cos(ang) * (forte ? 60 : 45), 22, y - Math.sin(ang) * (forte ? 60 : 45)), cor = forte ? '#ff8a1f' : '#ffe14d';
      const g = ctx.createLinearGradient(a[0], a[1], b[0], b[1]); g.addColorStop(0, cor); g.addColorStop(1, cor + '00'); ctx.strokeStyle = g; ctx.lineWidth = (forte ? 12 : 8) * pu; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    }
    for (const [id, nome, cor, x, y, ang, energia, vivo, acao] of estado.robos) {
      if (!vivo) { if (Math.random() < .06) fumacas.push({ x, y, em: agora }); continue; }
      if (id === eu) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.setLineDash([12, 9]); ctx.lineDashOffset = -agora / 30; anel3(ctx, x, y, M.R + 20); ctx.stroke(); ctx.setLineDash([]); }
      const c = px3(x, 36, y), bw = Math.max(46, 68 * pu * 1.6);
      ctx.fillStyle = '#000b'; ctx.beginPath(); ctx.roundRect(c[0] - bw / 2, c[1] - 30, bw, 11, 5); ctx.fill();
      ctx.fillStyle = energia > 50 ? '#3ddc68' : energia > 25 ? '#ffc21a' : '#ff4f45'; ctx.beginPath(); ctx.roundRect(c[0] - bw / 2 + 2, c[1] - 28, Math.max(4, (bw - 4) * Math.min(1, energia / 100)), 7, 3); ctx.fill();
      ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#000c'; ctx.lineWidth = 5; ctx.font = 'bold 15px system-ui';
      ctx.strokeText(nome, c[0], c[1] - 38); ctx.fillStyle = id === eu ? '#ffe14d' : '#fff'; ctx.fillText(nome, c[0], c[1] - 38);
      if (acao) { ctx.font = 'bold 13px system-ui'; ctx.strokeText(acao, c[0], c[1] + 24); ctx.fillStyle = '#ffd60a'; ctx.fillText(acao, c[0], c[1] + 24); }
    }
    fumacas = fumacas.filter(f => agora - f.em < 1400);
    for (const f of fumacas) { const k = (agora - f.em) / 1400, c = px3(f.x + k * 30, 14 + k * 60, f.y); ctx.fillStyle = `rgba(140,145,160,${.35 * (1 - k)})`; ctx.beginPath(); ctx.arc(c[0], c[1], (10 + k * 26) * pu, 0, 7); ctx.fill(); }
    fx = fx.filter(e => agora - e.em < e.dura);
    for (const e of fx) {
      const k = (agora - e.em) / e.dura; ctx.globalAlpha = 1 - k;
      if (e.tipo === 'clarao') { const c = px3(e.x + Math.cos(e.ang) * 46, 24, e.y + Math.sin(e.ang) * 46); ctx.fillStyle = '#ffe66d'; ctx.beginPath(); ctx.arc(c[0], c[1], 14 * pu * (1 + k), 0, 7); ctx.fill(); }
      else if (e.tipo === 'faisca') { ctx.strokeStyle = e.cor; ctx.lineWidth = 3; for (let i = 0; i < e.n; i++) { const a = i * 6.283 / e.n + e.x, d0 = k * e.raio, d1 = d0 + 16 * (1 - k), p = px3(e.x + Math.cos(a) * d0, 20, e.y + Math.sin(a) * d0), q = px3(e.x + Math.cos(a) * d1, 20, e.y + Math.sin(a) * d1); ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); ctx.stroke(); } }
      else if (e.tipo === 'bola') { const c = px3(e.x, 20, e.y), r = (20 + k * 130) * pu, g = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], r); g.addColorStop(0, '#fff'); g.addColorStop(.35, '#ffd21a'); g.addColorStop(.7, '#ff6a1f'); g.addColorStop(1, '#ff6a1f00'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c[0], c[1], r, 0, 7); ctx.fill(); }
      else { const c = px3(e.x, 40, e.y); ctx.font = `900 ${Math.round(e.tam * .8)}px system-ui`; ctx.textAlign = 'center'; ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.strokeText(e.texto, c[0], c[1] - k * 60); ctx.fillStyle = e.cor; ctx.fillText(e.texto, c[0], c[1] - k * 60); }
      ctx.globalAlpha = 1;
    }
    if (estado.tempo >= 60 && !estado.resultado) { const p = ctx.createRadialGradient(W / 2, tela.height / 2, tela.height * .35, W / 2, tela.height / 2, W * .6); p.addColorStop(0, '#ff3b3000'); p.addColorStop(1, `rgba(255,59,48,${.3 + .15 * Math.sin(agora / 180)})`); ctx.fillStyle = p; ctx.fillRect(0, 0, W, tela.height); } // energia caindo
  }

  function quadro(agora) {
    if (!ativo) return;
    requestAnimationFrame(quadro);
    const dt = Math.min(0.05, (agora - ultimoQuadro) / 1000 || 0.016);
    ultimoQuadro = agora;
    if (fase === 'montar') {
      if (R3) R3.canvas.style.display = 'none';
      if (!treino || M.terminou(treino)) novoTreino();
      M.passo(treino, dt);
      treino.eventos.length = 0;
      cena(tc, treino.robos.map(r => [r.id, r.nome, r.cor, r.x, r.y, r.ang, r.energia, r.vivo, r.acao]), treino.balas.map(b => [b.x, b.y, b.tipo === 'forte', Math.atan2(b.vy, b.vx)]), treinoTela.width, treinoTela.height, false, treino.t);
      mostrarExecucao();
      return;
    }
    const W = tela.width, H = tela.height;
    ctx.clearRect(0, 0, W, H);
    const fundoTxt = txt => { ctx.fillStyle = '#0b0e14'; ctx.fillRect(0, 0, W, H); escrever(txt, W / 2, H / 2, 28); };
    if (!window.THREE) return fundoTxt('Carregando 3D…');
    if (!R3) { try { R3 = M3.criar(tela, { fundo: '#0b0e14', cx: M.ARENA.w / 2, cz: M.ARENA.h / 2, sw: 1000, sd: 700 }); } catch (e) { ativo = false; alert('Seu navegador não conseguiu ligar o 3D (WebGL).'); return; } }
    R3.canvas.style.display = 'block';
    if (!estado) return fundoTxt('Conectando…');
    if (!R3.montado) montar3d();
    const lado = W >= 800 ? 220 : 0; // placar ao lado quando há espaço
    atualizar3d(dt, agora / 1000); sobre3d(agora);
    tremor = Math.max(0, tremor - dt * 50);
    escrever(`Batalha ${estado.batalha} de ${estado.total} · ${estado.tempo}s`, (W - lado) / 2, 28, 22);
    if (estado.tempo >= 60 && !estado.resultado) escrever('⚠ Energia caindo!', (W - lado) / 2, 52, 16, '#ff6b61');
    if (lado) {
      const ordem = [...estado.robos].sort((a, b) => b[7] - a[7] || b[6] - a[6]).slice(0, Math.floor((H - 150) / 38));
      ordem.forEach(([id, nome, cor, , , , energia, vivo], i) => {
        const y = 68 + i * 38;
        ctx.fillStyle = id === eu ? '#ffb21a22' : '#ffffff0d'; ctx.beginPath(); ctx.roundRect(W - lado + 4, y, lado - 14, 32, 8); ctx.fill();
        ctx.fillStyle = cor; ctx.beginPath(); ctx.roundRect(W - lado + 10, y + 8, 16, 16, 4); ctx.fill();
        ctx.textAlign = 'left'; ctx.font = 'bold 13px system-ui'; ctx.fillStyle = vivo ? '#fff' : '#777';
        ctx.fillText(vivo ? nome : '💀 ' + nome, W - lado + 34, y + 15, lado - 90);
        ctx.textAlign = 'right'; ctx.fillText(vivo ? energia : 0, W - 18, y + 15);
        ctx.fillStyle = '#0008'; ctx.fillRect(W - lado + 34, y + 21, lado - 52, 5);
        ctx.fillStyle = energia > 50 ? '#3ddc68' : energia > 25 ? '#ffc21a' : '#ff4f45';
        if (vivo) ctx.fillRect(W - lado + 34, y + 21, (lado - 52) * Math.min(1, energia / 100), 5);
      });
    }
    mortes = mortes.filter(a => a.ate > agora);
    ctx.textAlign = 'left'; ctx.font = 'bold 14px system-ui'; ctx.fillStyle = '#ffd60a';
    mortes.forEach((a, i) => ctx.fillText(a.texto, 12, 26 + i * 20));
    const meu = estado.robos.find(r => r[0] === eu);
    if (meu && !meu[7] && !estado.resultado) escrever('Seu robô foi destruído. Veja o que ajustar!', (W - lado) / 2, H - 56, 16, '#ff8a8e', W - 20);
    if (estado.espera > 0) escrever(Math.ceil(estado.espera), W / 2, H / 2, 90, '#ffd60a');
    if (estado.resultado) {
      const linhas = estado.resultado.slice(0, 8), alto = 90 + linhas.length * 28, largo = Math.min(W - 20, 520), topo = (H - alto) / 2;
      ctx.fillStyle = '#000d'; ctx.fillRect((W - largo) / 2, topo, largo, alto);
      const vencedor = estado.resultado.filter(r => r.vivo);
      escrever(vencedor.length === 1 ? `🏆 ${vencedor[0].nome} venceu!` : 'Fim da batalha!', W / 2, topo + 42, 28, '#ffd60a', largo - 20);
      linhas.forEach((r, i) => escrever(`${i + 1}º ${r.nome}: ${r.pontos} pts (dano ${r.dano}, destruiu ${r.abates})`, W / 2, topo + 80 + i * 28, 16, r.id === eu ? '#ffd60a' : '#fff', largo - 20));
    }
  }

  // no treino, destaca o bloco que o seu robô está executando agora
  function mostrarExecucao() {
    const r = treino.robos[0];
    const atual = !r.vivo ? '' : r.reacao ? `${r.reacao.ev}|${r.reacao.i}` : `rotina|${r.rotina.i}`;
    if (atual === executando) return;
    executando = atual;
    marcarExecucao();
  }
  function marcarExecucao() {
    const [lista, i] = executando.split('|');
    $('blocos').querySelectorAll('li').forEach((li, n) => li.classList.toggle('agora', lista === aba && n === +i));
    $('abas').querySelectorAll('button').forEach((b, n) => b.classList.toggle('agora', Object.keys(ABAS)[n] === lista));
  }

  function trocarFase(nova) {
    if (fase === nova) return;
    fase = nova;
    $('oficinaRobo').hidden = nova !== 'montar';
    tela.style.display = nova === 'batalha' ? 'block' : 'none';
    $('mudo').hidden = nova !== 'batalha';
    if (nova === 'montar') { pronto = false; novoTreino(); desenharOficina(); enviar({ t: 'programa', p: programa }); }
  }

  function parar() {
    ativo = false; fase = '';
    $('oficinaRobo').hidden = true;
    tela.style.display = 'none';
    if (R3) { R3.ren.dispose(); R3.ren.forceContextLoss(); R3.canvas.remove(); R3 = null; T3.clear(); balas3 = []; }
    $('mudo').hidden = true;
  }

  jogos.robos = {
    iniciar() {
      if (ativo) return;
      ativo = true; estado = null; fx = []; fumacas = []; mortes = []; tremor = 0; M3.carregar();
      requestAnimationFrame(quadro);
    },
    receber(m) {
      if (m.t === 'montar') {
        trocarFase('montar');
        const t = m.tempo;
        $('roboTempo').textContent = `Batalha ${m.batalha} de ${m.total} começa em ${t / 60 | 0}:${String(t % 60).padStart(2, '0')}`;
        $('roboProntos').textContent = `${m.prontos.length} de ${m.jogadores} prontos`;
        const meu = m.ultimo?.findIndex(r => r.id === eu) ?? -1;
        $('roboUltimo').textContent = meu < 0 ? '' : `Última batalha: ${meu + 1}º lugar, ${m.ultimo[meu].pontos} pts (dano ${m.ultimo[meu].dano}).`;
      } else if (m.t === 'estado') {
        trocarFase('batalha');
        estado = m;
        const agora = performance.now(), nome = id => m.robos.find(r => r[0] === id)?.[1];
        for (const [tipo, x, y, a, b] of m.eventos) {
          if (tipo === 'tiro') { fx.push({ tipo: 'clarao', x, y, ang: b, em: agora, dura: 110 }); S.disparo?.('estalo', 0.3); }
          else if (tipo === 'acerto') {
            fx.push({ tipo: 'faisca', x, y, n: 7, raio: 46, cor: '#ffe66d', em: agora, dura: 260 });
            fx.push({ tipo: 'numero', x, y, texto: `-${b}`, tam: a === 'forte' ? 38 : 26, cor: a === 'forte' ? '#ff8a1f' : '#ffe14d', em: agora, dura: 700 });
            S.escudo?.();
          } else {
            fx.push({ tipo: 'bola', x, y, em: agora, dura: 550 }, { tipo: 'faisca', x, y, n: 16, raio: 150, cor: '#ff8a1f', em: agora, dura: 700 });
            tremor = 26;
            mortes.push({ texto: b ? `💥 ${nome(b)} destruiu ${nome(a)}` : `💥 ${nome(a)} ficou sem energia`, ate: agora + 5000 });
            S.capotar?.();
          }
        }
      } else if (m.t === 'fim') {
        parar();
        $('resTitulo').textContent = 'Campeonato de robôs';
        $('resLista').replaceChildren();
        m.jogadores.sort((a, b) => b.pontos - a.pontos).forEach((j, i) => item($('resLista'), `${i + 1}º ${j.nome}: ${j.pontos} pontos`, j.cor));
        $('oficina').hidden = true;
        $('voltar').hidden = false;
        mostrar('resultado');
        S.campeao?.();
      }
    },
  };

  // capa do jogo no menu
  const c = $('arteRobos').getContext('2d');
  c.fillStyle = '#1d2433'; c.fillRect(0, 0, 480, 240);
  c.fillStyle = '#4363d830'; c.beginPath(); c.moveTo(110, 150); c.arc(110, 150, 260, -0.55, 0.05); c.fill();
  robo(c, 110, 150, -0.25, '#4363d8', 46); robo(c, 370, 90, 2.8, '#e6194b', 46);
  c.fillStyle = '#ff8a1f'; for (const [x, y] of [[215, 123], [262, 112]]) { c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill(); }
})();
