// Mapas, veículos e física. Roda no navegador e no Node (servidor e teste).
(function () {
  const DT = 1 / 120;
  const PX_M = 40;      // pixels por "metro" mostrado na tela
  const SALTO_ALTO = 5;  // metros acima do chão para valer prêmio

  // ondas: [altura, largura] somadas formam o terreno; salto: altura das rampas
  const MAPAS = {
    verde:    { nome: 'Colinas Verdes', g: 900, grip: 1.0, len: 12000, salto: 75, ondas: [[60, 260], [25, 110], [8, 47]],   ceu: '#8fd3ff', solo: '#4a9b3f' },
    deserto:  { nome: 'Dunas',          g: 900, grip: 0.9, len: 12500, salto: 93, ondas: [[105, 300], [28, 100]],           ceu: '#ffd9a0', solo: '#d99a3d' },
    neve:     { nome: 'Geleira',        g: 900, grip: 0.7, len: 11000, salto: 62, ondas: [[75, 320], [18, 100]],            ceu: '#cfe3f5', solo: '#e9f2fb' },
    lua:      { nome: 'Lua',            g: 400, grip: 0.8, len: 12000, salto: 100, ondas: [[120, 250], [40, 100]],           ceu: '#12142b', solo: '#8d8d99' },
    montanha: { nome: 'Montanha',       g: 900, grip: 1.0, len: 13000, salto: 87, ondas: [[160, 430], [40, 140], [8, 50]],  ceu: '#a9c4d9', solo: '#7a5b43' },
    vulcao:   { nome: 'Vulcão',         g: 900, grip: 1.0, len: 14000, salto: 100, ondas: [[85, 240], [32, 105], [10, 50]],  ceu: '#3a1620', solo: '#5b2a22' },
  };

  // L: entre-eixos, R: roda, forca/vmax: motor, giro: quanto roda no ar, cabeca: altura que capota
  const VEICULOS = {
    jipe:     { nome: 'Jipe',          icone: '🚙', desc: 'equilibrado',                        L: 70,  R: 16, forca: 735, vmax: 620, giro: 1,    cabeca: 34, tanque: 100, consumo: 5,   grip: 1 },
    moto:     { nome: 'Moto',          icone: '🏍️', desc: 'leve e ágil, mas capota fácil e tanque pequeno', L: 56,  R: 15, forca: 780, vmax: 620, giro: 1.45, cabeca: 42, tanque: 85,  consumo: 4,   grip: 0.95 },
    esporte:  { nome: 'Esportivo',     icone: '🏎️', desc: 'brilha em pista plana, mas patina e bebe muito', L: 82,  R: 14, forca: 790, vmax: 650, giro: 0.95, cabeca: 30, tanque: 110, consumo: 5.8, grip: 0.9 },
    monster:  { nome: 'Monster truck', icone: '🛻', desc: 'rodas grandes, sobe tudo, lento',    L: 80,  R: 24, forca: 790, vmax: 540, giro: 0.8,  cabeca: 46, tanque: 115, consumo: 6,   grip: 1.12 },
    caminhao: { nome: 'Caminhão',      icone: '🚚', desc: 'pesado e estável, tanque grande',    L: 100, R: 19, forca: 750, vmax: 530, giro: 0.6,  cabeca: 48, tanque: 150, consumo: 6.5, grip: 1.05 },
  };

  const UPGRADES = {
    motor:    { icone: '⚙️', nome: 'Motor',        efeito: 'mais força e velocidade' },
    pneus:    { icone: '🛞', nome: 'Pneus',        efeito: 'mais aderência' },
    tanque:   { icone: '⛽', nome: 'Tanque',       efeito: 'mais combustível' },
    controle: { icone: '⚖️', nome: 'Estabilidade', efeito: 'gira menos no salto' },
  };
  const MAX_NIVEL = 5;

  // mesmo tema, morros sorteados: a mesma semente gera a mesma pista em todos os jogadores
  function sortear(m, semente) {
    let s = semente >>> 0;
    const azar = () => { // mulberry32
      s = (s + 0x6D2B79F5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), s | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const varia = () => 0.85 + 0.3 * azar(); // ±15%
    return {
      ...m,
      ondas: m.ondas.map(([a, l]) => { const k = varia(); return [a * k, l * k * (1 + 0.1 * azar())]; }), // nunca mais íngreme que o mapa base
      giros: m.ondas.map(() => azar() * 2 * Math.PI),
      salto: m.salto * varia(),
      espaco: 650 + 250 * azar(),
      desloc: 1000 + 500 * azar(),
    };
  }

  function altura(m, x) {
    const rampa = Math.min(1, Math.max(0, (x - 300) / 700)); // largada plana
    let h = 0;
    m.ondas.forEach(([a, l], i) => { h += a * Math.sin(x / l + (m.giros ? m.giros[i] : i * 2.1)); });
    // rampas de salto: sobe em 260, despenca em 40
    const u = (x - (m.desloc || 1200)) % (m.espaco || 750);
    if (u > 0 && x < m.len - 400) h += m.salto * (u < 260 ? (u / 260) ** 1.5 : Math.max(0, 1 - (u - 260) / 40));
    return h * rampa;
  }

  const ponto = (x, y) => ({ x, y, px: x, py: y });

  function criarCarro(m, up = {}, x = 120, tipo = 'jipe') {
    const v = VEICULOS[tipo];
    const y = Math.max(altura(m, x), altura(m, x + v.L)) + v.R + 4;
    const tanque = v.tanque + 25 * (up.tanque || 0);
    return {
      a: ponto(x, y), b: ponto(x + v.L, y), up, tipo, v, tanque, fuel: tanque, noChao: false, capotou: false,
      ang: 0, voo: { rot: 0, alt: 0, tempo: 0 }, pendente: null, premio: null,
    };
  }

  function colidir(m, p, c, ctl) {
    const R = c.v.R;
    const h = altura(m, p.x), s = (altura(m, p.x + 1) - altura(m, p.x - 1)) / 2;
    const len = Math.hypot(1, s), tx = 1 / len, ty = s / len, nx = -ty, ny = tx;
    const dist = (p.y - h) * ny;
    if (dist >= R) return false;
    let vx = p.x - p.px, vy = p.y - p.py;
    let vt = vx * tx + vy * ty, vn = Math.max(0, vx * nx + vy * ny);
    p.x += nx * (R - dist);
    p.y += ny * (R - dist);
    const acc = (c.v.forca + 80 * (c.up.motor || 0)) * m.grip * c.v.grip * (1 + 0.08 * (c.up.pneus || 0)) * DT * DT;
    const max = (c.v.vmax + 50 * (c.up.motor || 0)) * DT;
    if (c.fuel > 0 && ctl.gas && vt < max) vt += acc;
    if (ctl.freio && vt > -max * 0.4) vt -= acc;
    vt *= c.fuel > 0 ? 0.999 : 0.99;
    p.px = p.x - (vt * tx + vn * nx);
    p.py = p.y - (vt * ty + vn * ny);
    return true;
  }

  // giros e saltos: mede no ar e só premia se pousar sem capotar. Resultado em c.premio.
  function manobra(m, c) {
    const { a, b, v, voo } = c;
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    let delta = ang - c.ang;
    delta -= 2 * Math.PI * Math.round(delta / (2 * Math.PI));
    c.ang = ang;
    c.premio = null;
    if (!c.noChao) {
      voo.rot += delta;
      voo.tempo += DT;
      const x = (a.x + b.x) / 2;
      voo.alt = Math.max(voo.alt, ((a.y + b.y) / 2 - altura(m, x) - v.R) / PX_M);
    } else {
      if (voo.tempo > 0.3) {
        const giros = Math.floor((Math.abs(voo.rot) + 1.2) / (2 * Math.PI));
        if (giros || voo.alt >= SALTO_ALTO) c.pendente = { giros, altura: voo.alt, espera: 0.3 };
      }
      c.voo = { rot: 0, alt: 0, tempo: 0 };
    }
    if (c.capotou) c.pendente = null;
    else if (c.pendente && (c.pendente.espera -= DT) <= 0) { c.premio = c.pendente; c.pendente = null; }
  }

  // ctl = { gas: bool, freio: bool }. Avança DT segundos.
  function passo(m, c, ctl) {
    const { a, b, v } = c, L = v.L;
    for (const p of [a, b]) {
      const vx = (p.x - p.px) * 0.9995, vy = (p.y - p.py) * 0.9995;
      p.px = p.x; p.py = p.y;
      p.x += vx; p.y += vy - m.g * DT * DT;
    }

    // inclinação: acelerar levanta a frente, frear abaixa
    let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
    const ux = -dy / d, uy = dx / d; // "cima" do carro
    const forca = v.giro * (c.noChao ? m.g / 90 : 11 * Math.sqrt(m.g / 900)); // menos giro na gravidade baixa
    const giro = ((ctl.gas && c.fuel > 0 ? 1 : 0) - (ctl.freio ? 1 : 0)) * forca * (L / 2) * DT * DT;
    a.x -= ux * giro; a.y -= uy * giro;
    b.x += ux * giro; b.y += uy * giro;
    if (!c.noChao) { // amortece rotação no ar
      const w = ((b.x - b.px - a.x + a.px) * ux + (b.y - b.py - a.y + a.py) * uy) * 0.003 * (1 + 0.6 * (c.up.controle || 0)); // upgrade estabiliza
      a.px -= ux * w / 2; a.py -= uy * w / 2;
      b.px += ux * w / 2; b.py += uy * w / 2;
    }

    const ca = colidir(m, a, c, ctl), cb = colidir(m, b, c, ctl);
    c.noChao = ca || cb;

    dx = b.x - a.x; dy = b.y - a.y; d = Math.hypot(dx, dy) || 1;
    const k = (d - L) / d / 2;
    a.x += dx * k; a.y += dy * k;
    b.x -= dx * k; b.y -= dy * k;

    for (const p of [a, b]) if (p.x < 0) { p.x = 0; p.px = 0; }

    const hx = (a.x + b.x) / 2 - (dy / d) * v.cabeca, hy = (a.y + b.y) / 2 + (dx / d) * v.cabeca;
    c.capotou = hy < altura(m, hx);
    c.fuel = Math.max(0, c.fuel - (ctl.gas ? v.consumo * 3 : 0.8) * DT);
    manobra(m, c);
  }

  // depois de capotar: volta em pé, um pouco atrás
  function reerguer(m, c) {
    const x = Math.max(0, (c.a.x + c.b.x) / 2 - 80);
    const novo = criarCarro(m, c.up, x, c.tipo);
    for (const p of [novo.a, novo.b]) p.px -= 300 * DT; // embalo, para não travar na subida
    return { ...novo, fuel: c.fuel }; // capotar custa só tempo
  }

  // o frentista encheu o tanque
  const abastecer = (m, c) => ({ ...reerguer(m, c), fuel: c.tanque });

  // galões de combustível espalhados
  function galoes(m) {
    const g = [];
    for (let x = 4500; x < m.len - 1000; x += 4500) g.push(x);
    return g;
  }

  const F = { DT, PX_M, SALTO_ALTO, MAPAS, VEICULOS, UPGRADES, MAX_NIVEL, altura, criarCarro, passo, sortear, reerguer, abastecer, galoes };
  if (typeof module !== 'undefined') module.exports = F;
  else window.F = F;
})();
