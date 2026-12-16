// Regras do Arco e Balão (roda no servidor): todos atiram no mesmo céu, quem acertar primeiro leva.
const CEU = { w: 1600, h: 900 };
const ARCO_Y = 830, GRAVIDADE = 600, RECARGA = 0.7, VOLTA_S = 4;
const velFlecha = forca => 650 + 850 * forca;

const TIPOS = {
  normal:  { r: 30, pontos: 1,  pressa: 1 },
  dourado: { r: 21, pontos: 5,  pressa: 1.7 },
  bomba:   { r: 28, pontos: -3, pressa: 0.9 },
  relogio: { r: 26, pontos: 1,  pressa: 1 }, // deixa os balões lentos por um tempo
};
const NOMES_TIPO = Object.keys(TIPOS);
// bots: erro de pontaria (radianos) e segundos entre um tiro e outro
const NIVEIS = { facil: { erro: 0.24, cada: 3.2 }, medio: { erro: 0.1, cada: 2 }, dificil: { erro: 0.03, cada: 1.1 } };

const VEL_ARQUEIRO = 330; // o arqueiro anda de lado no chão (A/D ou setas)
const posArco = sala => id => sala.jogadores.get(id)?.ax ?? CEU.w / 2;

// m: { segundos: 60|90|120, especiais, vento }
function comecar(sala, m) {
  sala.estado = 'jogando';
  sala.duracao = [60, 90, 120].includes(m.segundos) ? m.segundos : 90;
  sala.tempo = sala.duracao;
  sala.espera = VOLTA_S;
  sala.especiais = !!m.especiais;
  sala.comVento = !!m.vento;
  sala.vento = 0; sala.trocaVento = 0; sala.lento = 0; sala.proximoBalao = 0;
  sala.baloes = []; sala.flechas = []; sala.sons = []; sala.estouros = [];
  const n = sala.jogadores.size; let i = 0;
  sala.jogadores.forEach(p => { p.recarga = 0; p.arco = -Math.PI / 2; p.estourados = 0; p.ax = CEU.w * (++i) / (n + 1); p.dir = 0; });
}

function novoBalao(sala, y = CEU.h + 60) {
  const sorte = Math.random();
  const tipo = !sala.especiais ? 'normal' : sorte < 0.07 ? 'dourado' : sorte < 0.17 ? 'bomba' : sorte < 0.21 ? 'relogio' : 'normal';
  const x = 80 + Math.random() * (CEU.w - 160);
  const acelera = sala.duracao ? 1 + 0.6 * (1 - sala.tempo / sala.duracao) : 1; // sobem mais rápido no fim
  const b = {
    tipo, x, x0: x, y, vy: (70 + Math.random() * 80) * TIPOS[tipo].pressa * acelera,
    fase: Math.random() * 7, balanco: 10 + Math.random() * 30, vida: 0, cor: Math.random() * 6 | 0,
  };
  sala.baloes.push(b);
  return b;
}

function atirar(sala, p, ang, forca) {
  if (sala.estado !== 'jogando' || sala.espera > 0 || p.recarga > 0) return false;
  forca = Math.max(0, Math.min(1, forca));
  const x = posArco(sala)(p.id), v = velFlecha(forca);
  p.recarga = RECARGA;
  p.arco = ang;
  sala.flechas.push({ x: x + Math.cos(ang) * 40, y: ARCO_Y + Math.sin(ang) * 40, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, dono: p.id, acertos: 0 });
  sala.sons.push(['flecha', x | 0]);
  return true;
}

function estourar(sala, b, f) {
  sala.baloes.splice(sala.baloes.indexOf(b), 1);
  const p = sala.jogadores.get(f.dono);
  let pontos = TIPOS[b.tipo].pontos;
  if (b.tipo !== 'bomba') {
    f.acertos++;
    pontos += f.acertos - 1; // dois ou mais com a mesma flecha valem bônus
    if (p) p.estourados++;
  }
  if (b.tipo === 'relogio') sala.lento = 5;
  if (p) p.pontos = Math.max(0, p.pontos + pontos);
  sala.estouros.push([b.x | 0, b.y | 0, pontos, b.tipo === 'normal' ? b.cor : -NOMES_TIPO.indexOf(b.tipo), f.dono]);
}

// o bot calcula onde o balão vai estar quando a flecha chegar, e erra um pouco conforme o nível
function pensarBot(sala, p, dt, x) {
  const n = NIVEIS[p.nivel] || NIVEIS.medio;
  if ((p.pensa = (p.pensa ?? Math.random() * n.cada) - dt) > 0 || p.recarga > 0) return;
  p.pensa = n.cada * (0.7 + Math.random() * 0.6);
  const alvos = sala.baloes.filter(b => b.tipo !== 'bomba' && b.y > 250 && b.y < 720);
  if (!alvos.length) return;
  alvos.sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x));
  const b = (p.nivel !== 'facil' && alvos.find(a => a.tipo === 'dourado')) || alvos[Math.random() * Math.min(3, alvos.length) | 0]; // só o fácil não procura o dourado
  const forca = 0.75, v = velFlecha(forca), lento = sala.lento > 0 ? 0.35 : 1;
  let t = 0.3, ang = -Math.PI / 2;
  for (let i = 0; i < 6; i++) {
    const dx = b.x + sala.vento * t - x, dy = b.y - b.vy * lento * t - GRAVIDADE * t * t / 2 - ARCO_Y;
    ang = Math.atan2(dy, dx);
    t = Math.max(0.05, (Math.hypot(dx, dy) - 40) / v);
  }
  atirar(sala, p, ang + (Math.random() - 0.5) * 2 * n.erro, forca);
}

function simular(sala, dt) {
  sala.tempo -= dt;
  sala.lento -= dt;
  if (sala.comVento && (sala.trocaVento -= dt) <= 0) { sala.trocaVento = 12; sala.vento = Math.round((Math.random() * 2 - 1) * 120); }

  if ((sala.proximoBalao -= dt) <= 0) { // mais gente, mais balões
    sala.proximoBalao = Math.max(0.1, 0.9 / (1 + sala.jogadores.size * 0.6));
    novoBalao(sala);
  }
  const lento = sala.lento > 0 ? 0.35 : 1;
  for (const b of sala.baloes) {
    b.vida += dt * lento;
    b.y -= b.vy * dt * lento;
    b.x0 += sala.vento * 0.35 * dt;
    b.x = b.x0 + Math.sin(b.vida * 1.6 + b.fase) * b.balanco;
  }
  sala.baloes = sala.baloes.filter(b => b.y > -60 && b.x > -60 && b.x < CEU.w + 60);

  const x = posArco(sala);
  sala.jogadores.forEach(p => {
    p.recarga -= dt;
    if (p.dir) p.ax = Math.max(50, Math.min(CEU.w - 50, p.ax + p.dir * VEL_ARQUEIRO * dt));
    if (p.nivel) pensarBot(sala, p, dt, x(p.id));
  });

  sala.flechas = sala.flechas.filter(f => {
    for (let s = 0; s < 5; s++) { // subpassos para a flecha não atravessar balão
      const h = dt / 5;
      f.vy += GRAVIDADE * h;
      f.x += (f.vx + sala.vento) * h;
      f.y += f.vy * h;
      for (const b of [...sala.baloes]) {
        if (Math.hypot(b.x - f.x, b.y - f.y) > TIPOS[b.tipo].r + 3) continue;
        estourar(sala, b, f);
        if (b.tipo === 'bomba') return false; // a bomba destrói a flecha
      }
    }
    return f.y < CEU.h + 20 && f.y > -200 && f.x > -40 && f.x < CEU.w + 40;
  });
}

function tick(sala, dt, avisar) {
  if (sala.espera > 0) sala.espera -= dt;
  else simular(sala, dt);

  const x = posArco(sala), lista = [...sala.jogadores.values()];
  avisar({
    t: 'estado', tempo: Math.max(0, sala.tempo), espera: Math.max(0, sala.espera), vento: sala.vento, lento: sala.lento > 0,
    sons: sala.sons.splice(0), estouros: sala.estouros.splice(0),
    baloes: sala.baloes.map(b => [b.x | 0, b.y | 0, TIPOS[b.tipo].r, NOMES_TIPO.indexOf(b.tipo), b.cor]),
    flechas: sala.flechas.map(f => [f.x | 0, f.y | 0, +Math.atan2(f.vy, f.vx + sala.vento).toFixed(2), sala.jogadores.get(f.dono)?.cor || '#fff']),
    jogadores: lista.map(p => ({ id: p.id, nome: p.nome, cor: p.cor, x: x(p.id) | 0, arco: p.arco, pontos: p.pontos })),
  });
  if (sala.tempo <= 0) {
    sala.estado = 'fim';
    avisar({ t: 'fim', jogadores: lista.map(p => ({ nome: p.nome, cor: p.cor, pontos: p.pontos, estourados: p.estourados })) });
  }
}

module.exports = { CEU, ARCO_Y, GRAVIDADE, comecar, tick, atirar, novoBalao, velFlecha };
