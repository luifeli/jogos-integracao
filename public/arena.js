// Desenho da Guerra de Tinta: campo de paintball visto de cima e os jogadores.
(function () {
  const TINTA = '#14170f';

  function bola(c, x, y, r, cor, borda) {
    c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI);
    c.fillStyle = cor; c.fill();
    if (borda) { c.strokeStyle = TINTA; c.lineWidth = borda; c.stroke(); }
  }
  function oval(c, x, y, rx, ry, cor, borda, giro = 0) {
    c.beginPath(); c.ellipse(x, y, rx, ry, giro, 0, 2 * Math.PI);
    c.fillStyle = cor; c.fill();
    if (borda) { c.strokeStyle = TINTA; c.lineWidth = borda; c.stroke(); }
  }
  function caixaR(c, x, y, w, h, r, cor, borda = 2) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
    c.closePath();
    c.fillStyle = cor; c.fill();
    if (borda) { c.strokeStyle = TINTA; c.lineWidth = borda; c.stroke(); }
  }
  function risco(c, x0, y0, x1, y1, cor, largura) {
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1);
    c.strokeStyle = cor; c.lineWidth = largura; c.lineCap = 'round'; c.stroke();
  }

  // sorteio fixo: o cenário é o mesmo para todo mundo
  function sorteio(semente) {
    let s = semente;
    return (a = 0, b = 1) => { s = (s * 48271) % 2147483647; return a + (s / 2147483647) * (b - a); };
  }

  // ---------- obstáculos (sempre dentro do retângulo de colisão) ----------
  function sacos(c, x, y, w, h) { // muro de sacos de areia
    const deitado = w >= h, n = Math.max(1, Math.round((deitado ? w : h) / 40));
    const passo = (deitado ? w : h) / n, grosso = (deitado ? h : w) / 2;
    for (let fila = 0; fila < 2; fila++) for (let i = 0; i < n; i++) {
      const u = i * passo + 1, v = fila * grosso + 1;
      const [bx, by, bw, bh] = deitado ? [x + u, y + v, passo - 2, grosso - 2] : [x + v, y + u, grosso - 2, passo - 2];
      caixaR(c, bx, by, bw, bh, 11, (i + fila) % 2 ? '#b7a06b' : '#a8915d');
      risco(c, bx + bw * 0.25, by + bh * 0.35, bx + bw * 0.6, by + bh * 0.3, '#fff4', 3);
    }
  }
  function container(c, x, y, w, h, azar) {
    caixaR(c, x, y, w, h, 6, '#4e5a3a', 3);
    c.save(); c.beginPath(); c.rect(x + 3, y + 3, w - 6, h - 6); c.clip();
    for (let i = 0; i < 26; i++) oval(c, x + azar(0, w), y + azar(0, h), azar(10, 34), azar(7, 20), ['#39432a', '#6b7445', '#7a6a45'][i % 3], 0, azar(0, 3));
    c.restore();
    for (let i = 20; i < w; i += 24) risco(c, x + i, y + 8, x + i, y + h - 8, '#0004', 4);
    caixaR(c, x + w / 2 - 26, y + h / 2 - 26, 52, 52, 5, '#333b27');
    bola(c, x + w / 2, y + h / 2, 14, '#20251a', 2);
  }
  function caixotes(c, x, y, w, h) {
    const n = Math.max(1, Math.round(w / h));
    for (let i = 0; i < n; i++) {
      const bx = x + i * w / n + 1, bw = w / n - 2;
      caixaR(c, bx, y, bw, h, 3, '#a9713b', 2.5);
      risco(c, bx + 6, y + 6, bx + bw - 6, y + h - 6, '#6d4520', 7);
      risco(c, bx + bw - 6, y + 6, bx + 6, y + h - 6, '#6d4520', 7);
      c.strokeStyle = '#c99257'; c.lineWidth = 6; c.strokeRect(bx + 4, y + 4, bw - 8, h - 8);
    }
  }
  function tambores(c, x, y, w, h) {
    const n = Math.max(1, Math.round(w / h)), passo = w / n;
    for (let i = 0; i < n; i++) {
      const cx = x + passo * (i + 0.5), cy = y + h / 2, r = Math.min(passo, h) / 2 - 1;
      bola(c, cx, cy, r, ['#8d2f2a', '#2f5d8d', '#4f6b32'][i % 3], 2.5);
      bola(c, cx, cy, r * 0.7, '#0003');
      bola(c, cx + r * 0.35, cy - r * 0.2, r * 0.16, '#222', 1);
      risco(c, cx - r * 0.55, cy - r * 0.35, cx - r * 0.1, cy - r * 0.6, '#fff5', 3);
    }
  }

  // campo inteiro, desenhado uma vez só numa tela fora de vista
  function fundo(c, arena, paredes) {
    const azar = sorteio(7);
    c.fillStyle = '#62713f'; c.fillRect(0, 0, arena.w, arena.h);
    for (let i = 0; i < 260; i++) // manchas de grama e terra
      oval(c, azar(0, arena.w), azar(0, arena.h), azar(20, 110), azar(14, 70), ['#57663740', '#73824a55', '#8a744766', '#7d683f55'][i % 4], 0, azar(0, 3));
    for (let i = 0; i < 1400; i++) { // tufos e pedrinhas
      const x = azar(0, arena.w), y = azar(0, arena.h);
      if (i % 5) { risco(c, x, y, x - 3, y - 8, '#46542c', 2); risco(c, x + 2, y, x + 5, y - 7, '#7f9150', 2); }
      else bola(c, x, y, azar(2, 5), '#8f8a7a');
    }
    for (let i = 0; i < 40; i++) { // cápsulas vazias de tinta
      const x = azar(0, arena.w), y = azar(0, arena.h);
      oval(c, x, y, 4, 2.5, ['#e63946', '#ffd60a', '#4cc9f0'][i % 3], 0, azar(0, 3));
    }
    c.fillStyle = '#0005'; paredes.forEach(([x, y, w, h]) => c.fillRect(x + 12, y + 14, w, h)); // sombras
    paredes.forEach(([x, y, w, h]) => {
      if (Math.min(w, h) >= 120) container(c, x, y, w, h, azar);
      else if (Math.max(w, h) >= 240 || Math.max(w, h) === 180) sacos(c, x, y, w, h);
      else if (Math.max(w, h) === 160) tambores(c, x, y, w, h);
      else caixotes(c, x, y, w, h);
    });
    // cerca com rede em volta do campo
    c.strokeStyle = '#2b2f23'; c.lineWidth = 16; c.strokeRect(0, 0, arena.w, arena.h);
    c.strokeStyle = '#c9ccbf66'; c.lineWidth = 2;
    for (let x = 0; x < arena.w; x += 20) { risco(c, x, 0, x + 12, 10, '#c9ccbf66', 2); risco(c, x, arena.h - 10, x + 12, arena.h, '#c9ccbf66', 2); }
    for (let y = 0; y < arena.h; y += 20) { risco(c, 0, y, 10, y + 12, '#c9ccbf66', 2); risco(c, arena.w - 10, y, arena.w, y + 12, '#c9ccbf66', 2); }
    for (const [x, y] of [[0, 0], [arena.w, 0], [0, arena.h], [arena.w, arena.h]]) bola(c, x, y, 26, '#5b4630', 3);
  }

  // jogador visto de cima, apontando para ang
  function jogador(c, { x, y, ang, cor, andando, tempo, queimada }) {
    const passo = andando ? Math.sin(tempo * 14) * 8 : 0;
    oval(c, x + 7, y + 9, 19, 17, '#0005'); // sombra
    c.save();
    c.translate(x, y);
    c.rotate(ang);
    oval(c, passo, -10, 9, 6, '#2d2a22', 2); // botas
    oval(c, -passo, 10, 9, 6, '#2d2a22', 2);
    if (queimada) { // camiseta do time, braços e cabelo
      for (const d of [-1, 1]) { risco(c, 0, d * 15, 14, d * 10, '#e8b48a', 7); bola(c, 16, d * 9, 4.5, '#e8b48a', 1.5); }
      oval(c, -2, 0, 12, 19, cor, 2.5);
      bola(c, 1, 0, 10.5, '#e8b48a', 2);
      c.beginPath(); c.arc(1, 0, 10.5, Math.PI * 0.55, Math.PI * 1.45); c.fillStyle = '#4a2c17'; c.fill();
      risco(c, 2, -10, 2, 10, cor, 3.5); // faixa na testa
      return c.restore();
    }
    oval(c, -2, 0, 12, 19, '#4b5335', 2.5); // farda nos ombros
    caixaR(c, -11, -13, 18, 26, 7, cor, 2); // colete do time
    oval(c, -15, 0, 6, 11, '#8b929e', 2); // cilindro de ar
    risco(c, -1, -16, 14, -5, '#4b5335', 8); // braços
    risco(c, -1, 16, 22, 4, '#4b5335', 8);
    caixaR(c, 10, -3, 27, 8, 3, '#1b1d22'); // marcador
    caixaR(c, 34, -1.5, 14, 5, 2, '#3a3d45', 1.5); // cano
    oval(c, 20, -6, 8, 6, '#e8e8e0', 2); // carregador de bolinhas
    bola(c, 18, -7, 2, cor); bola(c, 23, -5, 2, cor);
    bola(c, 14, -4, 4, '#2a2a2a'); bola(c, 24, 4, 4, '#2a2a2a'); // luvas
    bola(c, 0, 0, 10.5, cor, 2.5); // capacete na cor do jogador
    c.beginPath(); c.arc(1, 0, 11, -1.15, 1.15); c.strokeStyle = TINTA; c.lineWidth = 8; c.lineCap = 'round'; c.stroke(); // máscara
    c.beginPath(); c.arc(1, 0, 11, -0.95, 0.95); c.strokeStyle = '#7fd4ff'; c.lineWidth = 4; c.stroke(); // visor
    c.restore();
  }

  function mancha(c, x, y, cor) {
    bola(c, x, y, 10, cor);
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4 + x, d = 9 + (i * 5 + y) % 10;
      bola(c, x + Math.cos(a) * d, y + Math.sin(a) * d, 2 + (i % 3) * 1.3, cor);
    }
  }

  // seg: duração do efeito (escudo dura até levar um tiro)
  const PODERES = {
    rajada:  { icone: '🔥', nome: 'Rajada',        desc: 'atira sem parar, sem precisar clicar', seg: 8 },
    escudo:  { icone: '🛡️', nome: 'Escudo',        desc: 'segura um tiro',                       seg: 0 },
    gigante: { icone: '💥', nome: 'Bolinha gigante', desc: 'seu tiro fica 3 vezes maior',        seg: 10 },
    turbo:   { icone: '⚡', nome: 'Turbo',          desc: 'você corre mais',                      seg: 8 },
    drone:   { icone: '🛸', nome: 'Drone',          desc: 'atira sozinho em quem chegar perto',   seg: 8 },
  };
  const ARMADILHAS = {
    ursinho: { icone: '🧸', nome: 'Ursinhos fofos', desc: 'seus tiros viram ursinhos e não machucam', seg: 8 },
    banana:  { icone: '🍌', nome: 'Casca de banana', desc: 'você escorrega, cai e demora a levantar', seg: 3.5 },
    urso:    { icone: '🐻', nome: 'Abraço de urso', desc: 'um urso te segura e você vira alvo',        seg: 4 },
  };

  function item(c, x, y, icone, tempo) { // poder flutuando no chão
    const sobe = Math.sin(tempo * 4 + x) * 3;
    oval(c, x, y + 14, 16, 6, '#0004');
    bola(c, x, y + sobe, 24 + Math.sin(tempo * 6) * 3, '#ffe66d44');
    bola(c, x, y + sobe, 18, '#fff8dc', 2.5);
    c.font = '22px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#000';
    c.fillText(icone, x, y + sobe + 1);
    c.textBaseline = 'alphabetic';
  }

  // armadilha no chão: dá para ver e desviar
  function armadilha(c, x, y, tipo, tempo) {
    oval(c, x, y, 27, 23, '#3a2a1a99');
    c.save(); c.setLineDash([7, 6]); c.lineDashOffset = -tempo * 20;
    c.beginPath(); c.arc(x, y, 29, 0, 2 * Math.PI); c.strokeStyle = '#ff5a4f'; c.lineWidth = 3; c.stroke(); c.restore();
    if (tipo === 'banana') casca(c, x, y);
    else if (tipo === 'ursinho') pelucia(c, x, y, 13);
    else { // pegada de urso
      oval(c, x, y + 5, 11, 9, '#f1d3a7', 1.5);
      for (const [dx, dy] of [[-12, -5], [-4, -12], [6, -12], [13, -4]]) bola(c, x + dx, y + dy, 4.5, '#f1d3a7', 1.5);
    }
  }

  function casca(c, x, y) {
    for (const [dx, dy, giro] of [[-12, 6, -0.6], [12, 6, 0.6], [0, -12, 1.57]]) oval(c, x + dx, y + dy, 13, 6, '#ffd60a', 2, giro);
    bola(c, x, y, 7, '#fff1a8', 2);
    bola(c, x, y - 1, 2.5, '#6b4a10');
  }

  // ursinho de pelúcia inteiro, com braços e pernas
  function pelucia(c, x, y, r) {
    for (const d of [-1, 1]) {
      bola(c, x + d * r * 0.65, y + r * 1.35, r * 0.45, '#b07535', 1.5); // pernas
      bola(c, x + d * r * 0.95, y + r * 0.55, r * 0.4, '#b07535', 1.5);  // braços
    }
    oval(c, x, y + r * 0.8, r * 0.75, r * 0.8, '#c68642', 1.5);
    oval(c, x, y + r * 0.9, r * 0.42, r * 0.48, '#f1d3a7');
    ursinho(c, x, y - r * 0.35, r * 0.85);
  }

  function coracao(c, x, y, s) {
    c.beginPath(); c.moveTo(x, y + s);
    c.bezierCurveTo(x - s * 2, y - s * 0.5, x - s * 0.6, y - s * 1.6, x, y - s * 0.5);
    c.bezierCurveTo(x + s * 0.6, y - s * 1.6, x + s * 2, y - s * 0.5, x, y + s);
    c.fillStyle = '#ff5c8a'; c.fill();
  }

  // jogador estatelado no chão, vendo estrelas
  function caido(c, x, y, cor, tempo) {
    oval(c, x + 4, y + 5, 30, 22, '#0004');
    for (const d of [-1, 1]) {
      risco(c, x - 6, y, x - 28, y + d * 17, '#4b5335', 9); // pernas abertas
      risco(c, x - 30, y + d * 18, x - 33, y + d * 20, '#2d2a22', 10);
      risco(c, x + 6, y, x + 14, y + d * 24, '#4b5335', 8); // braços abertos
    }
    oval(c, x - 2, y, 17, 13, '#4b5335', 2.5);
    caixaR(c, x - 10, y - 9, 20, 18, 6, cor, 2);
    bola(c, x + 22, y, 10.5, cor, 2.5);
    risco(c, x + 24, y - 6, x + 24, y + 6, '#7fd4ff', 4);
    c.font = '14px system-ui'; c.textAlign = 'center'; c.fillStyle = '#000';
    for (let i = 0; i < 3; i++) c.fillText('⭐', x + 22 + Math.cos(tempo * 5 + i * 2.1) * 20, y - 12 + Math.sin(tempo * 5 + i * 2.1) * 8);
  }

  function ursinho(c, x, y, r) { // cabeça de ursinho no lugar da bolinha
    for (const d of [-1, 1]) { bola(c, x + d * r * 0.75, y - r * 0.75, r * 0.5, '#c68642', 1.5); bola(c, x + d * r * 0.75, y - r * 0.75, r * 0.22, '#ffc2d1'); }
    bola(c, x, y, r, '#c68642', 1.5);
    oval(c, x, y + r * 0.35, r * 0.5, r * 0.38, '#f1d3a7');
    for (const d of [-1, 1]) bola(c, x + d * r * 0.35, y - r * 0.2, r * 0.14, TINTA);
    bola(c, x, y + r * 0.2, r * 0.16, TINTA);
  }

  // urso correndo (olhando para a direita); abracando = agarrado no jogador
  function urso(c, x, y, abracando, tempo) {
    const passo = abracando ? Math.sin(tempo * 18) * 2 : Math.sin(tempo * 16) * 11;
    oval(c, x + 6, y + 12, 34, 22, '#0005');
    for (const d of [-1, 1]) oval(c, x - 14 + passo * d, y + d * 19, 10, 8, '#4a2c17', 2);
    oval(c, x - 6, y, 30, 22, '#6b4226', 2.5);
    for (const d of [-1, 1]) {
      if (abracando) risco(c, x + 8, y + d * 18, x + 44 - Math.abs(passo), y + d * 9, '#6b4226', 12);
      else oval(c, x + 16 - passo * d, y + d * 19, 10, 8, '#4a2c17', 2);
      bola(c, x + 22, y + d * 13, 6, '#6b4226', 2);
    }
    bola(c, x + 24, y, 15, '#7a4b2b', 2.5);
    oval(c, x + 36, y, 8, 7, '#c99a6b', 1.5);
    bola(c, x + 42, y, 3, TINTA);
    for (const d of [-1, 1]) bola(c, x + 29, y + d * 6, 2.2, TINTA);
  }

  function drone(c, x, y, cor, tempo) {
    oval(c, x + 8, y + 16, 11, 6, '#0004');
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      risco(c, x, y, x + dx * 11, y + dy * 11, '#333', 3);
      oval(c, x + dx * 11, y + dy * 11, 8, 2, '#dfe7ef99', 0, tempo * 30 * dx);
    }
    bola(c, x, y, 7, cor, 2);
    bola(c, x, y, 2.5, '#ff3b30');
  }

  const A = { fundo, jogador, mancha, item, armadilha, casca, ursinho, pelucia, coracao, caido, urso, drone, PODERES, ARMADILHAS };
  if (typeof module !== 'undefined') module.exports = A;
  else window.A = A;
})();
