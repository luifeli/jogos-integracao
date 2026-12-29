// Caça ao Pernilongo (regras no servidor): dedução social numa casa cheia de gente.
// Os SOLTADORES (vilões) espalham pernilongos escondidos; os HERÓIS matam os pernilongos e prendem os soltadores.
// Pernilongo só adoece visitantes comuns (nunca soltador nem herói), mas ronda todo mundo igual, e ninguém mostra quem está doente.
// A casa tem 6 salas: quem está em outra sala não vê você. Bater (herói) e soltar (soltador) usam o MESMO gesto.
// Só se tem certeza de quem é soltador vendo, de perto, o pernilongo sair dele. Prender um inocente causa pânico.
const W = 900, H = 600, ARENA = { w: W, h: H };
// casa: 3 colunas x 2 linhas de salas (300 x 280), com 1 porta em cada parede entre salas vizinhas
const LW = 300, TOPO = 40, RH = 280, DW = 38;
const PV = { 300: [130, 470], 600: [230, 400] }; // paredes verticais: y da porta na linha de cima e na de baixo
const PH = [150, 450, 750];                      // parede horizontal (y = 320): x da porta de cada coluna
const GEO = { LW, TOPO, RH, DW, PV, PH };
const CADEIA = { x: 14, y: H - 134, w: 112, h: 112 }; // no canto da sala de baixo à esquerda
const LUGARES = [0, 1, 2, 3, 4, 5].map(q => [(q % 3) * LW + 150, (q < 3 ? TOPO : TOPO + RH) + 140]); // centro de cada sala
const VISITANTES = 24, ANDA = 60, CORRE = 125, ARR = 56, PREP = 5, RESUMO_S = 7, PANICO = 6, MAXJ = 8;
const ESTOQUE = 10, SOLTA_CD = 3.5, VISTA_SOLTA = 80;
const TAPA_ALC = 80, TAPA_R = 26, TAPA_CD = .9;
const PERN_V = 110, PICA_R = 13, PICA_S = 1.0, PICA_CD = 4, PICA_MAX = 4, PERN_MAX = 40;
const NIVEIS = { facil: { erro: .05, mira: .25, testemunhas: 99, olho: .35 }, medio: { erro: .015, mira: .4, testemunhas: 1, olho: .7 }, dificil: { erro: 0, mira: .55, testemunhas: 0, olho: 1.4 } };

const rnd = (a, b) => a + Math.random() * (b - a);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const embaralhar = l => { for (let i = l.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [l[i], l[j]] = [l[j], l[i]]; } return l; };
const dentroCadeia = (x, y) => x < CADEIA.x + CADEIA.w + 6 && y > CADEIA.y - 6;
const jogadores = sala => [...sala.jogadores.values()].filter(p => p.papel);
const viloes = p => p.papel === 'vilao', herois = p => p.papel === 'heroi';
const nViloes = n => (n <= 3 ? 1 : n <= 5 ? 2 : 3);

// ---------- a casa ----------
const quarto = (x, y) => Math.min(2, Math.max(0, x / LW | 0)) + (y < TOPO + RH ? 0 : 3);
// o segmento (x0,y0)->(x1,y1) atravessa uma parede fora da porta?
function bloqueia(x0, y0, x1, y1) {
  for (const X of [300, 600]) {
    if ((x0 < X) === (x1 < X)) continue;
    const y = y0 + (X - x0) / (x1 - x0) * (y1 - y0);
    if (Math.abs(y - PV[X][y < TOPO + RH ? 0 : 1]) > DW) return true;
  }
  const Y = TOPO + RH;
  if ((y0 < Y) !== (y1 < Y)) {
    const x = x0 + (Y - y0) / (y1 - y0) * (x1 - x0);
    if (Math.abs(x - PH[Math.min(2, Math.max(0, x / LW | 0))]) > DW) return true;
  }
  return false;
}
// porta entre duas salas vizinhas: ponto antes (na sala a) e depois (na sala b)
function porta(a, b) {
  const ra = a / 3 | 0, ca = a % 3, rb = b / 3 | 0, cb = b % 3;
  if (ra === rb) { const X = Math.max(ca, cb) * LW, y = PV[X][ra]; return { v: true, de: { x: X + (cb > ca ? -26 : 26), y }, para: { x: X + (cb > ca ? 26 : -26), y } }; }
  const Y = TOPO + RH, x = PH[ca]; return { v: false, de: { x, y: Y + (rb > ra ? -26 : 26) }, para: { x, y: Y + (rb > ra ? 26 : -26) } };
}
const VIZ = [0, 1, 2, 3, 4, 5].map(a => [0, 1, 2, 3, 4, 5].filter(b => b !== a && ((a / 3 | 0) === (b / 3 | 0) ? Math.abs(a - b) === 1 : a % 3 === b % 3)));
// próximo ponto a seguir para chegar em (tx,ty) respeitando as portas
function rota(x, y, tx, ty) {
  const a = quarto(x, y), b = quarto(tx, ty);
  if (a === b) return { x: tx, y: ty };
  const ant = { [a]: -1 }, fila = [a];
  while (fila.length && !(b in ant)) { const q = fila.shift(); for (const v of VIZ[q]) if (!(v in ant)) { ant[v] = q; fila.push(v); } }
  let prox = b; while (ant[prox] !== a) prox = ant[prox];
  const p = porta(a, prox);
  const alinhado = Math.hypot(x - p.de.x, y - p.de.y) <= 40 && (p.v ? Math.abs(y - p.de.y) < 14 : Math.abs(x - p.de.x) < 14); // diante da porta: atravessa
  return alinhado ? p.para : p.de;
}
function passo(e, dx, dy) { // anda até onde as paredes deixam
  const nx = e.x + dx, ny = e.y + dy;
  if (!bloqueia(e.x, e.y, nx, ny)) { e.x = nx; e.y = ny; }
  else if (!bloqueia(e.x, e.y, nx, e.y)) e.x = nx;
  else if (!bloqueia(e.x, e.y, e.x, ny)) e.y = ny;
}
function ponto(q = Math.random() * 6 | 0) {
  for (let t = 0; t < 20; t++) {
    const x = (q % 3) * LW + rnd(28, LW - 28), y = (q < 3 ? TOPO : TOPO + RH) + rnd(28, RH - 28);
    if (!dentroCadeia(x, y)) return { x, y };
  }
  return { x: (q % 3) * LW + 150, y: (q < 3 ? TOPO : TOPO + RH) + 100 };
}
function novoAlvo(sala, e) {
  const q = quarto(e.x, e.y);
  if (sala.panico > 0) { const a = ponto(); e.tx = a.x; e.ty = a.y; e.espAqui = 0; return; }
  const a = ponto(Math.random() < .7 ? q : undefined); e.tx = a.x; e.ty = a.y; e.espAqui = rnd(1.5, 7);
}
const visual = () => [Math.random() * 9 | 0, Math.random() * 6 | 0, Math.random() * 5 | 0, Math.random() * 4 | 0];

function novaRodada(sala) {
  sala.rodada++;
  const js = [...sala.jogadores.values()].slice(0, MAXJ);
  js.forEach(p => { p.papel = ''; });
  const k = nViloes(js.length);
  embaralhar(js.slice()).sort((a, b) => a.vil - b.vil).forEach((p, i) => { // quem foi menos soltador vira soltador
    p.papel = i < k ? 'vilao' : 'heroi'; if (i < k) p.vil++;
    Object.assign(p, { cong: 0, cdPr: 0, cdTapa: 0, cdSolta: 0, estoque: ESTOQUE, av: [], mortos: 0, erros: 0 });
  });
  const lista = js.map(p => ({ p })).concat(Array.from({ length: VISITANTES }, () => ({ p: null })));
  sala.gente = embaralhar(lista).map((o, i) => {
    const a = ponto(), b = ponto(), e = { id: i, p: o.p, x: a.x, y: a.y, tx: b.x, ty: b.y, esp: rnd(0, 6), espAqui: rnd(1, 4), vel: rnd(46, 66), look: visual(), sus: 0, bate: 0, preso: false, fora: false, doente: false };
    if (o.p) o.p.e = e;
    return e;
  });
  sala.pern = []; sala.fase = 'prep'; sala.prep = PREP; sala.t = 0; sala.panico = 0; sala.arrestos = 0; sala.env = 0; sala.venc = ''; sala.ev = [];
  sala.antes = new Map(js.map(p => [p.id, p.pontos]));
  sala.mandarRodada = true;
}

function mensagemRodada(sala, p) {
  const e = p.e, vil = viloes(p), k = nViloes(jogadores(sala).length);
  return {
    t: 'rodada', rodada: sala.rodada, rodadas: sala.rodadas, papel: p.papel || 'obs', eu: e ? e.id : -1, segundos: sala.duracao, viloes: k,
    amigos: vil ? sala.gente.filter(o => o.p && viloes(o.p) && o !== e).map(o => o.id) : [],
    looks: sala.gente.map(o => o.look), cadeia: CADEIA, lugares: LUGARES, estoque: ESTOQUE, geo: GEO,
  };
}

// m: { rodadas: 3|5|8, segundos: 90|120|180 }
function comecar(sala, m) {
  sala.estado = 'jogando';
  sala.rodadas = [3, 5, 8].includes(m.rodadas) ? m.rodadas : 5;
  sala.duracao = [90, 120, 180].includes(m.segundos) ? m.segundos : 120;
  sala.rodada = 0; sala.ev = [];
  sala.jogadores.forEach(p => { p.pontos = 0; p.vil = 0; p.papel = ''; p.e = null; });
  novaRodada(sala);
}

const aviso = (sala, f, txt) => sala.jogadores.forEach(p => { if (f(p) && p.av) p.av.push(txt); });
const todosP = () => true;
const evento = (sala, tipo, x, y, n = 0) => sala.ev.push([tipo, x | 0, y | 0, n, quarto(x, y)]); // o último campo é a sala: só quem está nela recebe

function prender(sala, g, alvo) {
  const ge = g.e;
  if (sala.fase !== 'jogo' || !ge || !herois(g) || g.cong > 0 || g.cdPr > 0 || !alvo || alvo.fora || alvo.preso || alvo === ge) return false;
  if (dist(ge, alvo) > ARR || bloqueia(ge.x, ge.y, alvo.x, alvo.y)) return false;
  g.cdPr = 1;
  evento(sala, 'prisao', alvo.x, alvo.y);
  if (alvo.p && viloes(alvo.p)) {
    g.pontos += 3; alvo.preso = true; alvo.sus = 0;
    const k = sala.arrestos++; alvo.x = CADEIA.x + 24 + (k % 3) * 32; alvo.y = CADEIA.y + 24 + ((k / 3 | 0) % 3) * 32;
    aviso(sala, todosP, `🔒 ${g.nome} prendeu um soltador de pernilongos! Restam ${soltos(sala)}.`);
  } else { // inocente (visitante ou até outro herói): pânico, atordoa e perde ponto
    g.pontos -= 2; g.erros++; g.cong = 3 + 2 * g.erros; sala.panico = PANICO;
    if (alvo.p) alvo.p.cong = 4; else alvo.fora = true;
    sala.gente.forEach(o => { if (!o.p) { const a = ponto(); o.tx = a.x; o.ty = a.y; o.esp = 0; } });
    aviso(sala, todosP, `😱 ${g.nome} prendeu alguém INOCENTE! Pânico!`);
  }
  return true;
}

// o gesto de "bater" é o mesmo para todos. Herói: mata os pernilongos no círculo. Soltador: o pernilongo sai da mão dele.
// De fora, o balanço é igual; só quem está olhando vê um pernilongo nascer.
function bater(sala, p, x, y) {
  const e = p.e;
  if (sala.fase !== 'jogo' || !e || e.preso || p.cong > 0 || p.cdTapa > 0 || !Number.isFinite(x) || !Number.isFinite(y) || dist(e, { x, y }) > TAPA_ALC || bloqueia(e.x, e.y, x, y)) return 0;
  p.cdTapa = TAPA_CD; e.bate = .3;
  if (Math.hypot(x - e.x, y - e.y) > 1) e.face = Math.atan2(x - e.x, y - e.y); // vira para o alvo
  let n = 0;
  if (herois(p)) {
    const q = quarto(x, y), antes = sala.pern.length;
    sala.pern = sala.pern.filter(m => quarto(m.x, m.y) !== q || Math.hypot(m.x - x, m.y - y) > TAPA_R);
    n = antes - sala.pern.length; p.pontos += n; p.mortos += n;
  } else if (viloes(p) && p.estoque > 0 && p.cdSolta <= 0 && sala.pern.length < PERN_MAX) {
    p.estoque--; p.cdSolta = SOLTA_CD; e.sus = .8;
    sala.pern.push({ x: e.x, y: e.y - 10, a: rnd(0, 6.28), dono: p, cd: 1.5, pica: 0, picadas: 0, alvo: null, giro: 0, ult: null });
    aviso(sala, q => q === p, `🦟 Soltou! Frascos que restam: ${p.estoque}`);
  }
  evento(sala, 'tapa', x, y, n);
  return n;
}

// bate sozinho no pernilongo mais perto ao alcance (sem precisar mirar); sem nenhum, balança no ar
function baterAuto(sala, p) {
  const e = p.e; if (!e) return 0;
  const m = sala.pern.filter(m => quarto(m.x, m.y) === quarto(e.x, e.y) && dist(e, m) <= TAPA_ALC - 8).sort((a, b) => dist(e, a) - dist(e, b))[0];
  return bater(sala, p, m ? m.x : e.x, m ? m.y : e.y);
}

function mensagem(sala, p, m) {
  if (!sala.gente) return;
  if (m.t === 'prender' && Number.isInteger(m.id)) prender(sala, p, sala.gente[m.id]);
  else if (m.t === 'tapa') m.auto ? baterAuto(sala, p) : bater(sala, p, +m.x, +m.y);
}

// 4 = está batendo (todos na sala veem). Não há alerta sobre quem soltou: só quem está olhando vê o pernilongo sair da mão.
function ve(ver, e, vilao) {
  return !ver && !vilao ? 0 : e.bate > 0 ? 4 : 0;
}
const soltos = sala => jogadores(sala).filter(p => viloes(p) && p.e && !p.e.preso).length;

// ---------- pessoas ----------
function andar(e, tx, ty, v, dt) {
  const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy);
  if (d < 1) return;
  const k = Math.min(d, v * dt) / d; passo(e, dx * k, dy * k);
}
function dentroDaCasa(e) {
  e.x = Math.max(16, Math.min(W - 16, e.x)); e.y = Math.max(TOPO + 6, Math.min(H - 14, e.y));
  if (!e.preso && dentroCadeia(e.x, e.y) && e.y > CADEIA.y) e.x = CADEIA.x + CADEIA.w + 6;
}
function moverNpc(sala, e, dt) {
  if (e.fora) return;
  const pan = sala.panico > 0, vel = e.doente ? e.vel * .6 : e.vel; // doente anda mais devagar, mas ninguém vê "cara de doente"
  if (e.esp > 0 && !pan) { e.esp -= dt; return; }
  if (Math.hypot(e.tx - e.x, e.ty - e.y) < 8) { e.esp = e.espAqui; novoAlvo(sala, e); return; }
  const w = rota(e.x, e.y, e.tx, e.ty);
  andar(e, w.x, w.y, pan ? 105 : vel, dt); dentroDaCasa(e);
}

function moverJogador(sala, p, dt) {
  const e = p.e, i = p.input || {};
  if (!e) return;
  if (p.cdPr > 0) p.cdPr -= dt;
  if (p.cdTapa > 0) p.cdTapa -= dt;
  if (p.cdSolta > 0) p.cdSolta -= dt;
  e.bate = Math.max(0, e.bate - dt); e.sus = Math.max(0, e.sus - dt);
  if (e.preso) return;
  if (p.cong > 0) { p.cong -= dt; return; }
  let mx = Number.isFinite(i.mx) ? i.mx : (i.d ? 1 : 0) - (i.a ? 1 : 0), my = Number.isFinite(i.my) ? i.my : (i.s ? 1 : 0) - (i.w ? 1 : 0);
  const n = Math.hypot(mx, my); if (n > 1) { mx /= n; my /= n; }
  const v = i.pega && n > .15 ? CORRE : ANDA;
  passo(e, mx * v * dt, my * v * dt); dentroDaCasa(e);
  if (i.tiro && p.cdTapa <= 0) baterAuto(sala, p); // tecla de ação
}

// ---------- pernilongos ----------
function pernilongos(sala, dt) {
  const pessoas = sala.gente.filter(e => !e.fora && !e.preso);
  const pan = sala.panico > 0;
  sala.pern.forEach(m => {
    if (m.cd > 0) m.cd -= dt;
    const q = quarto(m.x, m.y);
    if (m.alvo && (m.alvo.fora || m.alvo.preso || quarto(m.alvo.x, m.alvo.y) !== q)) { m.alvo = null; m.pica = 0; }
    if (!m.alvo && m.cd <= 0) { let md = 190; for (const e of pessoas) { const d = dist(m, e); if (d < md && e !== m.ult && quarto(e.x, e.y) === q) { md = d; m.alvo = e; } } } // ronda doente, saudável, herói e soltador igual
    m.giro = (m.giro || 0) + (Math.random() - .5) * 9 * dt; m.giro *= .92;
    m.a = m.alvo ? Math.atan2(m.alvo.y - 8 - m.y, m.alvo.x - m.x) + m.giro * .6 : m.a + m.giro;
    const v = PERN_V * (m.alvo ? 1 : .6) * (.85 + .3 * Math.sin((sala.t || 0) * 7 + m.giro * 5)), nx = m.x + Math.cos(m.a) * v * dt, ny = m.y + Math.sin(m.a) * v * dt;
    if (bloqueia(m.x, m.y, nx, ny)) m.a += Math.PI * rnd(.6, 1.4); else { m.x = nx; m.y = ny; }
    if (m.x < 10 || m.x > W - 10) { m.a = Math.PI - m.a; m.x = Math.max(10, Math.min(W - 10, m.x)); }
    if (m.y < TOPO + 4 || m.y > H - 10) { m.a = -m.a; m.y = Math.max(TOPO + 4, Math.min(H - 10, m.y)); }
    if (m.alvo && Math.hypot(m.alvo.x - m.x, m.alvo.y - 8 - m.y) < PICA_R) {
      m.pica += dt * (pan ? 1.6 : 1);
      if (m.pica >= PICA_S) {
        const a = m.alvo;
        if (!a.p && !a.doente) { a.doente = true; m.dono.pontos += 1; } // só visitante comum adoece; nos outros a picada não faz nada (e ninguém vê a diferença)
        m.ult = a; m.alvo = null; m.pica = 0; m.cd = PICA_CD; m.picadas++;
      }
    } else m.pica = Math.max(0, m.pica - dt);
  });
  sala.pern = sala.pern.filter(m => m.picadas < PICA_MAX);
}

// ---------- bots ----------
function pensar(sala, p, dt) {
  const e = p.e, i = p.input, b = p.bot ||= { esp: rnd(0, 2), alvo: null }, N = NIVEIS[p.nivel] || NIVEIS.medio;
  if (!e) return;
  Object.assign(i, { mx: 0, my: 0, pega: false, tiro: false });
  const ir = (x, y, corre) => { const w = rota(e.x, e.y, x, y), dx = w.x - e.x, dy = w.y - e.y, d = Math.hypot(dx, dy); if (d > 3) { i.mx = dx / d; i.my = dy / d; } i.pega = !!corre; return Math.hypot(x - e.x, y - e.y); };
  const passeio = () => { if (b.esp <= 0 || !b.alvo) { b.alvo = ponto(Math.random() < .6 ? quarto(e.x, e.y) : undefined); b.esp = rnd(3, 8); } ir(b.alvo.x, b.alvo.y); };
  if (e.preso || p.cong > 0 || sala.fase !== 'jogo') return;
  b.esp -= dt;
  const q = quarto(e.x, e.y), daSala = sala.gente.filter(o => o !== e && !o.fora && !o.preso && quarto(o.x, o.y) === q);
  if (viloes(p)) {
    const testemunhas = daSala.filter(o => dist(e, o) < VISTA_SOLTA).length;
    if (p.estoque > 0 && p.cdSolta <= 0 && p.cdTapa <= 0 && testemunhas <= N.testemunhas) { i.tiro = true; return; }
    passeio(); return;
  }
  b.mira = (b.mira || 0) - dt;
  const mosq = sala.pern.filter(m => quarto(m.x, m.y) === q && dist(e, m) < (p.nivel === 'facil' ? 140 : 200)).sort((x, y) => dist(e, x) - dist(e, y))[0];
  const susp = daSala.filter(o => o.sus > 0 && dist(e, o) < VISTA_SOLTA).sort((x, y) => dist(e, x) - dist(e, y))[0];
  if (susp && !b.suspeito && Math.random() < N.olho * dt) { b.suspeito = susp; b.ate = 4; } // reparou em quem soltava (leva um tempo)
  if (b.suspeito && (b.ate -= dt) > 0 && !b.suspeito.preso) { // vai atrás
    const d = ir(b.suspeito.x, b.suspeito.y, dist(e, b.suspeito) > ARR + 15);
    if (d < ARR - 8) { prender(sala, p, b.suspeito); b.suspeito = null; }
    return;
  }
  b.suspeito = null;
  if (mosq) {
    const d = ir(mosq.x, mosq.y, dist(e, mosq) > TAPA_ALC);
    if (d < TAPA_ALC - 15 && p.cdTapa <= 0 && b.mira <= 0) { b.mira = .5; if (Math.random() < N.mira) bater(sala, p, mosq.x + rnd(-8, 8), mosq.y + rnd(-8, 8)); }
    return;
  }
  if (Math.random() < N.erro * dt) { const perto = daSala.find(o => !o.p && dist(e, o) < ARR - 6); if (perto) { prender(sala, p, perto); return; } }
  passeio();
}

// ---------- fim de rodada ----------
function acabar(sala, venc, motivo) {
  sala.venc = venc;
  jogadores(sala).forEach(p => { if ((venc === 'viloes') === viloes(p)) p.pontos += 4; });
  sala.fase = 'resumo'; sala.resumo = RESUMO_S;
  const npcs = sala.gente.filter(e => !e.p && !e.fora);
  sala.resumoMsg = {
    t: 'resumo', rodada: sala.rodada, rodadas: sala.rodadas, venc, motivo, doentes: npcs.filter(e => e.doente).length, total: npcs.length,
    linhas: jogadores(sala).map(p => ({ nome: p.nome, cor: p.cor, papel: p.papel, delta: p.pontos - (sala.antes.get(p.id) || 0), total: p.pontos })).sort((a, c) => c.delta - a.delta),
  };
}

function checar(sala) {
  const vs = jogadores(sala).filter(viloes).filter(p => p.e), hs = jogadores(sala).filter(herois);
  const npcs = sala.gente.filter(e => !e.p && !e.fora);
  if (!vs.length || !hs.length) return acabar(sala, 'herois', 'Time incompleto');
  if (npcs.every(e => e.doente)) return acabar(sala, 'viloes', '🦟 Todos ficaram doentes!');
  if (vs.every(p => p.e.preso) && !sala.pern.length) return acabar(sala, 'herois', '🦸 Soltadores presos e pernilongos mortos!');
  if (sala.t >= sala.duracao) {
    const doentes = npcs.filter(e => e.doente).length; // no fim do tempo, 40% de doentes já dá a vitória ao mal
    return doentes * 5 < npcs.length * 2 ? acabar(sala, 'herois', '⏰ Acabou o tempo: a maioria se salvou') : acabar(sala, 'viloes', '⏰ Acabou o tempo: doentes demais (40% ou mais)');
  }
}

// cada jogador só recebe quem está na sala dele (e os eventos dela); quem assiste recebe tudo
function enviarEstado(sala, enviar) {
  const gs = sala.gente, npcs = gs.filter(e => !e.p && !e.fora);
  const placar = jogadores(sala).map(p => [p.nome, p.cor, p.pontos | 0, p.id]);
  const doentes = npcs.filter(e => e.doente).length, soltosN = soltos(sala);
  sala.jogadores.forEach(p => {
    if (p.nivel) return;
    const ve0 = p.e, vil = viloes(p), q = ve0 ? quarto(ve0.x, ve0.y) : -1;
    enviar(p, {
      t: 'estado', fase: sala.fase, tempo: Math.max(0, sala.duracao - sala.t), prep: Math.max(0, sala.prep), panico: Math.max(0, sala.panico), rodada: sala.rodada, sala: q,
      g: gs.filter(e => !e.fora && (q < 0 || e === ve0 || quarto(e.x, e.y) === q)).map(e => { const r = [e.id, e.x | 0, e.y | 0, (e.preso ? 8 : 0) | ve(ve0, e, vil)]; if (e.bate > 0 && e.face !== undefined) r.push(+e.face.toFixed(2)); return r; }),
      m: sala.pern.filter(m => q < 0 || quarto(m.x, m.y) === q).map(m => [m.x | 0, m.y | 0]), nm: sala.pern.length,
      doentes, total: npcs.length, soltos: soltosN,
      meu: ve0 ? { estoque: p.estoque, tapa: Math.max(0, +(p.cdTapa || 0).toFixed(1)), preso: ve0.preso, cong: Math.max(0, +(p.cong || 0).toFixed(1)) } : null,
      placar, ev: sala.ev.filter(v => q < 0 || v[4] === q), av: p.av ? p.av.splice(0) : [],
    });
  });
  sala.ev = [];
}

function tick(sala, dt, avisar, enviar) {
  if (sala.mandarRodada) { sala.mandarRodada = false; sala.jogadores.forEach(p => { if (!p.nivel) enviar(p, mensagemRodada(sala, p)); }); }
  const js = jogadores(sala);
  sala.gente.forEach(e => { if (e.p && !sala.jogadores.has(e.p.id)) e.p = null; }); // quem saiu vira visitante
  if (sala.fase === 'resumo') {
    if ((sala.resumo -= dt) <= 0) {
      if (sala.rodada >= sala.rodadas) { sala.estado = 'fim'; avisar({ t: 'fim', jogadores: [...sala.jogadores.values()].filter(p => p.vil !== undefined).map(p => ({ nome: p.nome, cor: p.cor, pontos: p.pontos | 0 })) }); return; }
      novaRodada(sala);
    }
  } else {
    if (sala.panico > 0) sala.panico -= dt;
    sala.gente.forEach(e => { if (!e.p) moverNpc(sala, e, dt); });
    js.forEach(p => { if (p.nivel) pensar(sala, p, dt); moverJogador(sala, p, dt); });
    if (sala.fase === 'prep') { if ((sala.prep -= dt) <= 0) sala.fase = 'jogo'; }
    else { sala.t += dt; pernilongos(sala, dt); checar(sala); }
  }
  if (sala.fase === 'resumo' && sala.resumoMsg) { avisar(sala.resumoMsg); sala.resumoMsg = null; }
  if ((sala.env += dt) >= 1 / 15) { sala.env = 0; enviarEstado(sala, enviar); }
}

module.exports = { W, H, ARENA, CADEIA, LUGARES, GEO, comecar, mensagem, tick, prender, bater, novaRodada, ve, nViloes, quarto, bloqueia, rota };
