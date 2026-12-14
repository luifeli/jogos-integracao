// Desenho dos veículos e do frentista. Origem no meio dos eixos; y negativo é para cima.
(function () {
  const TINTA = '#15151b';

  // clareia (f > 0) ou escurece (f < 0) uma cor #rrggbb
  const tom = (hex, f) => '#' + [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16);
    return Math.round(f > 0 ? c + (255 - c) * f : c * (1 + f)).toString(16).padStart(2, '0');
  }).join('');

  function degrade(c, cor, y0, y1) {
    const g = c.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, tom(cor, 0.45)); g.addColorStop(0.45, cor); g.addColorStop(1, tom(cor, -0.45));
    return g;
  }

  function forma(c, pontos, preenchimento, borda = 2.5) {
    c.beginPath();
    pontos.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
    c.closePath();
    c.fillStyle = preenchimento; c.fill();
    if (borda) { c.strokeStyle = TINTA; c.lineWidth = borda; c.lineJoin = 'round'; c.stroke(); }
  }

  const lataria = (c, cor, pontos) => {
    const ys = pontos.map(p => p[1]);
    forma(c, pontos, degrade(c, cor, Math.min(...ys), Math.max(...ys)));
  };

  function bola(c, x, y, r, cor, borda) {
    c.beginPath(); c.arc(x, y, r, 0, 2 * Math.PI);
    c.fillStyle = cor; c.fill();
    if (borda) { c.strokeStyle = TINTA; c.lineWidth = borda; c.stroke(); }
  }

  function linha(c, pontos, cor, largura) {
    c.beginPath();
    pontos.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
    c.strokeStyle = cor; c.lineWidth = largura; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
  }

  function vidro(c, pontos) {
    const xs = pontos.map(p => p[0]), ys = pontos.map(p => p[1]);
    const g = c.createLinearGradient(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys));
    g.addColorStop(0, '#f2fbff'); g.addColorStop(0.5, '#8ecae6'); g.addColorStop(1, '#3d6f8f');
    forma(c, pontos, g, 2);
  }

  // piloto de capacete, com a cabeça em (x, y)
  function piloto(c, cor, x, y) {
    bola(c, x, y, 8, degrade(c, cor, y - 8, y + 8), 2);
    forma(c, [[x + 1, y - 3], [x + 9, y - 2], [x + 8, y + 3], [x + 1, y + 3]], '#222', 0);
    linha(c, [[x + 3, y - 1], [x + 7, y]], '#bde0fe', 1.5);
  }

  function roda(c, x, R, giro, cravos) {
    c.save();
    c.translate(x, 0);
    c.rotate(giro);
    for (let i = 0; i < cravos; i++) { // cravos do pneu
      c.rotate(2 * Math.PI / cravos);
      c.fillStyle = TINTA; c.fillRect(-R * 0.13, -R - 1.5, R * 0.26, R * 0.3);
    }
    bola(c, 0, 0, R - 1, '#25252b', 1.5);
    bola(c, 0, 0, R * 0.62, '#cfd4dc', 1.5);
    bola(c, 0, 0, R * 0.48, '#6b7280');
    for (let i = 0; i < 5; i++) {
      c.rotate(2 * Math.PI / 5);
      linha(c, [[0, 0], [0, -R * 0.52]], '#e5e7eb', Math.max(2, R * 0.14));
    }
    bola(c, 0, 0, R * 0.18, '#f4c430', 1);
    c.restore();
  }

  const mola = (c, x, y0, y1) => {
    const passos = 6, pontos = [];
    for (let i = 0; i <= passos; i++) pontos.push([x + (i % 2 ? 4 : -4), y0 + (y1 - y0) * i / passos]);
    linha(c, pontos, '#f4c430', 2.5);
  };

  const CORPOS = {
    jipe(c, cor) {
      linha(c, [[-24, -26], [-20, -50], [14, -50], [24, -28]], TINTA, 5); // santantônio
      piloto(c, cor, -4, -36);
      bola(c, -46, -22, 11, '#25252b', 2); bola(c, -46, -22, 4, '#cfd4dc'); // estepe
      lataria(c, cor, [[-44, -8], [-44, -28], [8, -28], [14, -26], [44, -23], [48, -8], [36, -6], [26, -18], [12, -6], [-12, -6], [-26, -18], [-36, -6]]);
      vidro(c, [[9, -28], [16, -46], [22, -46], [22, -26]]);
      linha(c, [[-18, -25], [-18, -9], [4, -9], [4, -25]], '#0005', 1.5); // porta
      bola(c, 45, -17, 3.5, '#fff3b0', 1.5);
    },
    moto(c, cor) {
      linha(c, [[-28, 0], [-8, -10], [8, -8], [-28, 0]], '#8b929e', 4);
      linha(c, [[28, 0], [17, -30], [12, -33]], '#cfd4dc', 4); // garfo e guidão
      linha(c, [[-24, -6], [-34, -12]], '#9aa0a6', 5); // escapamento
      bola(c, 0, -10, 9, '#4b5563', 2);
      lataria(c, cor, [[-30, -22], [-10, -18], [2, -27], [18, -26], [20, -14], [6, -12], [-12, -12]]);
      linha(c, [[-28, -23], [-4, -21]], TINTA, 5); // banco
      linha(c, [[-8, -23], [4, -16], [4, -4]], '#1f2937', 7); // perna
      linha(c, [[-8, -24], [0, -38]], tom(cor, -0.3), 10); // tronco
      linha(c, [[0, -35], [13, -32]], '#1f2937', 5); // braço
      piloto(c, cor, 3, -46);
    },
    esporte(c, cor) {
      forma(c, [[-56, -26], [-60, -34], [-40, -34], [-42, -30], [-46, -16], [-52, -16]], tom(cor, -0.35)); // aerofólio
      lataria(c, cor, [[-58, -4], [-56, -19], [-24, -21], [10, -22], [34, -18], [58, -10], [58, -3], [52, -2], [44, -13], [32, -13], [26, -3], [-26, -3], [-32, -13], [-46, -13], [-52, -3]]);
      vidro(c, [[-18, -21], [-4, -36], [14, -35], [28, -20], [10, -23]]);
      piloto(c, cor, 3, -27);
      linha(c, [[-50, -11], [50, -8]], '#fffc', 2.5); // faixa
      forma(c, [[47, -14], [56, -11], [48, -10]], '#fff3b0', 1.5);
      bola(c, -55, -15, 3, '#ff4d4d');
    },
    monster(c, cor) {
      mola(c, -40, -2, -30); mola(c, 40, -2, -30);
      linha(c, [[-40, 0], [0, -26], [40, 0]], '#4b5563', 5);
      linha(c, [[-34, -46], [-34, -62], [-6, -62]], '#cfd4dc', 4); // escapamento alto
      piloto(c, cor, 4, -54);
      lataria(c, cor, [[-54, -26], [-52, -46], [-18, -46], [-12, -66], [22, -66], [34, -48], [54, -44], [58, -28], [48, -24], [34, -32], [20, -24], [-20, -24], [-34, -32], [-46, -24]]);
      vidro(c, [[-8, -48], [-6, -62], [2, -62], [-2, -48]]);
      vidro(c, [[12, -48], [12, -62], [20, -62], [30, -48]]);
      forma(c, [[-44, -30], [-30, -40], [-28, -36], [-12, -42], [-24, -32], [-26, -35]], '#ffd60a', 1.5); // raio
      bola(c, 54, -38, 4, '#fff3b0', 1.5);
    },
    caminhao(c, cor) {
      forma(c, [[-68, -6], [-68, -15], [68, -15], [68, -6]], '#374151');
      lataria(c, '#c9ced6', [[-70, -15], [-70, -60], [18, -60], [18, -15]]); // baú
      forma(c, [[-70, -38], [18, -38], [18, -27], [-70, -27]], cor, 1.5);
      for (const x of [-48, -26, -4]) linha(c, [[x, -58], [x, -40]], '#0003', 2);
      piloto(c, cor, 40, -42);
      lataria(c, cor, [[22, -15], [22, -55], [52, -55], [66, -36], [70, -15]]);
      vidro(c, [[47, -50], [52, -50], [62, -35], [47, -35]]);
      linha(c, [[30, -50], [30, -20]], '#0005', 1.5);
      linha(c, [[20, -20], [20, -68]], '#9aa0a6', 5); // chaminé
      bola(c, 66, -22, 4, '#fff3b0', 1.5);
    },
  };

  // o: { tipo, v (de F.VEICULOS), cor, giro (ângulo das rodas), gas, tempo (s) }
  function veiculo(c, o) {
    const { tipo, v, cor, giro = 0, gas, tempo = 0 } = o;
    if (gas) { // fumaça do escapamento
      for (let i = 0; i < 4; i++) {
        const f = (tempo * 3 + i / 4) % 1;
        bola(c, -v.L / 2 - v.R - f * 34, -10 - f * 12 + Math.sin(i * 7 + tempo * 20) * 3, 3 + f * 8, `rgba(120,120,130,${0.6 * (1 - f)})`);
      }
    }
    linha(c, [[-v.L / 2, 0], [v.L / 2, 0]], '#2b2b33', 4); // chassi
    CORPOS[tipo](c, cor);
    const cravos = tipo === 'monster' ? 14 : tipo === 'esporte' ? 0 : 10;
    for (const x of [-v.L / 2, v.L / 2]) roda(c, x, v.R, giro, cravos);
  }

  // frentista de pé em (x, y = chão), olhando para o carro à direita
  function frentista(c, x, y, andando, tempo) {
    const passo = andando ? Math.sin(tempo * 12) * 7 : 0;
    linha(c, [[x - 4 - passo, y], [x, y - 20], [x + 4 + passo, y]], '#1f2937', 6);
    linha(c, [[x, y - 20], [x, y - 38]], '#e63946', 12);
    bola(c, x, y - 47, 8, '#f1c27d', 2);
    forma(c, [[x - 9, y - 50], [x - 7, y - 57], [x + 7, y - 57], [x + 9, y - 52], [x + 16, y - 51], [x + 15, y - 49]], '#e63946', 1.5); // boné
    bola(c, x + 3, y - 47, 1.5, TINTA);
    linha(c, [[x, y - 35], [x + 14, y - 26]], '#e63946', 6);
    forma(c, [[x + 10, y - 26], [x + 26, y - 26], [x + 26, y - 6], [x + 10, y - 6]], '#d62828'); // galão
    linha(c, [[x + 24, y - 26], [x + 33, y - 33]], '#444', 4); // bico
    linha(c, [[x + 13, y - 21], [x + 23, y - 11]], '#fff', 2);
  }

  const D = { veiculo, frentista };
  if (typeof module !== 'undefined') module.exports = D;
  else window.D = D;
})();
