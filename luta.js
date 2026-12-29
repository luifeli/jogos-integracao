// Regras da Luta de Palitos (roda no servidor): todos usam os mesmos golpes,
// mas quem encadeia (combos) e digita sequências (especiais) bate mais forte.
const ARENA = { w: 1600, h: 700 };
const CHAO = 600, G = 3400, PULO = 1280, VEL = 500, ALTURA = 95; // luta de rua: tudo rápido
const FLIP = { dura: .72, vel: 420 }; // mortal: pula e aperta uma seta; no giro dá para chutar ou socar
const FAT_DUR = 8.2;
const DASH = { tempo: .18, vel: 1150, janela: .25 };
const ESPERA_S = 4, FIM_RODADA_S = 4, CHAVE_S = 7, EMOJIS = 4;

// golpes: golpes = instantes (s) em que o golpe encosta; alcance em px; stun = tempo do adversário sem agir
const GOLPES = {
  soco:     { dura: .28, golpes: [.08], alcance: 75,  dano: 5,  stun: .34, knock: 130, zona: 'alto' },
  chute:    { dura: .45, golpes: [.15], alcance: 95, dano: 8,  stun: .42, knock: 230, zona: 'medio' },
  gancho:   { dura: .45, golpes: [.10], alcance: 70,  dano: 7,  stun: .70, knock: 40,  zona: 'alto', lanca: 560 },
  rasteira: { dura: .50, golpes: [.12], alcance: 100, dano: 6,  stun: .70, knock: 200, zona: 'baixo', derruba: true },
  socoAr:   { dura: .32, golpes: [.08], alcance: 80,  dano: 5,  stun: .35, knock: 130, zona: 'medio', ar: true },
  voadora:  { dura: .55, golpes: [.14], alcance: 100, dano: 9,  stun: .45, knock: 280, zona: 'medio', ar: true },
  // especiais gastam energia (chi), que enche ao bater e ao apanhar
  onda:     { dura: .55, golpes: [], alcance: 0, especial: true, custo: 20, proj: .25 },
  dragao:   { dura: .75, golpes: [.10], alcance: 85, dano: 14, stun: 1, knock: 60, zona: 'medio', lanca: 800, especial: true, custo: 35, invenc: .5 },
  giro:     { dura: .80, golpes: [.15, .35, .55], alcance: 100, dano: 5, stun: .35, knock: 180, zona: 'medio', derruba: true, especial: true, custo: 40, avanca: 330 },
  mortal:   { dura: .6, golpes: [.15, .32], alcance: 90, dano: 6, stun: .4, knock: 220, zona: 'medio', derruba: true, especial: true, custo: 30, avanca: 260, qualquer: true },
  // no mortal (pulo + seta) J e K viram golpes giratórios
  flipSoco: { dura: .5, golpes: [.12, .24], alcance: 95, dano: 5, stun: .4, knock: 180, zona: 'medio', ar: true, flip: true },
  flipChute:{ dura: .5, golpes: [.1, .24], alcance: 105, dano: 7, stun: .45, knock: 240, zona: 'medio', ar: true, flip: true, derruba: true },
  furia:    { dura: 1.7, golpes: [.3, .45, .6, .75, .9, 1.05, 1.2, 1.4], alcance: 115, dano: 4, danoFinal: 10, stun: .4, knock: 60, zona: 'medio', lanca: 700, especial: true, custo: 100, invenc: 1.7, avanca: 70 },
  // do GIF de referência: voadora de corpo inteiro e arremesso por cima do ombro
  mergulho: { dura: .55, golpes: [.1, .22], alcance: 120, dano: 11, stun: .5, knock: 420, zona: 'medio', derruba: true, especial: true, custo: 25, avanca: 520 },
  fatality: { dura: FAT_DUR, golpes: [], alcance: 0, especial: true, custo: 0 }, // só animação: o vencedor finaliza o derrotado
  arremesso:{ dura: .6, golpes: [.18], alcance: 75, dano: 12, stun: .5, knock: 330, zona: 'medio', derruba: true, lanca: 650, joga: true, especial: true, custo: 20 },
};
// golpes mais rápidos: encurta os tempos (o dano continua o mesmo)
for (const g of Object.values(GOLPES)) {
  if (g.dura > 2) continue; // fatality
  g.dura *= .62; g.golpes = g.golpes.map(t => t * .62); if (g.proj) g.proj *= .62; if (g.invenc) g.invenc *= .62; g.knock *= 1.3;
  g.stun *= .85; if (g.avanca) g.avanca *= 1.3;
  g.alcance *= .85;
}
const NOMES = Object.keys(GOLPES);
// fatalities (o cliente tem a mesma tabela): golpes = instantes de cada pancada; lanca = golpe final; impacto = quando o derrotado chega ao destino
// 0 chuva de socos: colado no prédio · 1 furacão de chutes: voa e planta bananeira no asfalto · 2 quebra-ossos: vai para a lixeira
// 3 fúria do dragão: fica pendurado no poste · 4 pisão do mestre: vira panqueca
const seq = (a, b, p) => { const r = []; for (let t = a; t < b; t += p) r.push(+t.toFixed(2)); return r; };
const FATS = [
  { golpes: seq(.9, 3.1, .2), lanca: 3.2, impacto: 3.55 },
  { golpes: seq(1, 2.9, .3), lanca: 3.1, impacto: 4.7 },
  { golpes: [1, 1.9, 2.8], lanca: 3.6, impacto: 4.4 },
  { golpes: [1, 1.7, 2.4], lanca: 3, impacto: 4 },
  { golpes: seq(.9, 2.78, .17), lanca: 3, impacto: 3.7 },
];
const PROJETIL = { dano: 10, stun: .4, knock: 200, zona: 'medio' };
const TECLAS = ['e', 'd', 'c', 'b', 'def', 'soco', 'chute'];
const NIVEIS = { // reacao: chance de defender; cancela: chance de emendar o próximo golpe; especial: chance de usar especial
  facil:   { apm: 1.5, defende: .08, cancela: .12, especial: .10 },
  medio:   { apm: 2.1, defende: .30, cancela: .45, especial: .40 },
  dificil: { apm: 3.2, defende: .55, cancela: .85, especial: .80 },
};

const novoLutador = (x, face) => ({
  x, y: CHAO, vx: 0, vy: 0, emp: 0, face, vida: 100, chi: 0, estado: 'livre', stun: 0, inv: 0, dash: 0, dashDir: 0, duplo: false, flip: null, flipou: false, ultDir: { c: '', t: -9 },
  atq: null, buf: null, rep: 0, cb: 0, cbT: 0, cbAlvo: 0, ult: 0, hist: [], agachado: false, pensa: 0.5,
  tec: { e: false, d: false, c: false, b: false, def: false },
});

// m: { rodadas: 1|3|5, segundos }
function comecar(sala, m) {
  sala.estado = 'jogando';
  sala.total = [1, 3, 5].includes(m.rodadas) ? m.rodadas : 3;
  sala.duracao = [60, 90, 120].includes(m.segundos) ? m.segundos : 90;
  sala.rodada = 0;
  sala.ev = []; sala.proj = []; sala.tempo = sala.duracao; sala.espera = 0; sala.vencedor = '';
  sala.jogadores.forEach(p => { p.pontos = 0; p.kos = 0; p.maiorCombo = 0; p.vitorias = 0; p.aposta = null; });
  sala.torneio = m.torneio === true && sala.jogadores.size >= 3; // com 2 pessoas é uma luta só
  sala.chave = sala.atual = sala.campeao = null;
  if (!sala.torneio) return novaRodada(sala);
  // torneio: eliminatória. Quem não luta assiste, torce e aposta.
  const ids = [...sala.jogadores.keys()].sort(() => Math.random() - .5);
  let n = 2; while (n < ids.length) n *= 2;
  while (ids.length < n) ids.push(0); // 0 = folga (passa direto)
  const par = Array.from({ length: n / 2 }, (_, i) => ({ a: ids[i], b: ids[n - 1 - i], w: 0, pa: 0, pb: 0 }));
  sala.chave = { rodadas: [par], r: 0, i: 0 };
  sala.necessarias = Math.floor(sala.total / 2) + 1; // melhor de 1, 3 ou 5
  novaLuta(sala, proximaLuta(sala));
}

// ---------- torneio ----------
const presente = (sala, id) => id > 0 && sala.jogadores.has(id);

// acha o próximo confronto sem vencedor; resolve folgas e desistências; monta a fase seguinte quando a atual acaba
function proximaLuta(sala) {
  const c = sala.chave;
  for (;;) {
    const fase = c.rodadas[c.r];
    while (c.i < fase.length) {
      const j = fase[c.i];
      if (j.w) { c.i++; continue; }
      if (!presente(sala, j.a) || !presente(sala, j.b)) { j.w = presente(sala, j.a) ? j.a : presente(sala, j.b) ? j.b : -1; c.i++; continue; }
      return j;
    }
    const venc = fase.map(j => j.w).filter(w => w > 0);
    if (fase.length === 1 || venc.length <= 1) { sala.campeao = venc[0] || 0; return null; }
    const prox = [];
    for (let k = 0; k < venc.length; k += 2) prox.push({ a: venc[k], b: venc[k + 1] || 0, w: 0, pa: 0, pb: 0 });
    c.rodadas.push(prox); c.r++; c.i = 0;
  }
}

function novaLuta(sala, j) {
  if (!j) { sala.estado = 'fim'; return; }
  sala.atual = j; sala.rodada = 0; sala.proj = []; sala.tempo = sala.duracao;
  sala.fase = 'chave'; sala.espera = CHAVE_S; sala.vencedor = '';
  sala.jogadores.forEach(p => { p.l = null; p.aposta = null; });
}

// terminou o confronto: vencedor segue, apostadores certos ganham 3 pontos
function fimDaLuta(sala) {
  const j = sala.atual, a = sala.jogadores.get(j.a), b = sala.jogadores.get(j.b);
  j.w = !presente(sala, j.a) ? j.b : !presente(sala, j.b) ? j.a : j.pa === j.pb ? (a.l?.vida >= b.l?.vida ? j.a : j.b) : j.pa > j.pb ? j.a : j.b;
  const venc = sala.jogadores.get(j.w);
  if (venc) venc.pontos += 5;
  const acertou = [...sala.jogadores.values()].filter(p => p.aposta && p.aposta.em === j.w);
  acertou.forEach(p => { p.pontos += 3; });
  sala.ev.push(['luta', venc ? venc.nome : '—', acertou.map(p => p.nome)]);
  const prox = proximaLuta(sala);
  if (!prox) { const c = sala.jogadores.get(sala.campeao); if (c) c.pontos += 10; }
  novaLuta(sala, prox);
}

// espectador torce (emoji 0..3) e aposta em quem vai ganhar o próximo confronto
const luta = (sala, p) => !!sala.atual && (sala.atual.a === p.id || sala.atual.b === p.id);
function torcer(sala, p, e) {
  if (!sala.torneio || luta(sala, p) || !Number.isInteger(e) || e < 0 || e >= EMOJIS) return;
  const agora = Date.now();
  if (agora - (p.torcT || 0) < 350) return;
  p.torcT = agora;
  sala.ev.push(['torce', p.id, e, p.nome]);
}
function apostar(sala, p, em) {
  if (!sala.torneio || luta(sala, p) || !sala.atual || !['chave', 'espera'].includes(sala.fase) || (em !== sala.atual.a && em !== sala.atual.b)) return;
  p.aposta = { em };
}

function novaRodada(sala) {
  sala.rodada++;
  sala.fat = null;
  sala.fase = 'espera';
  sala.espera = ESPERA_S;
  sala.tempo = sala.duracao;
  sala.relogio = 0;
  sala.vencedor = '';
  sala.proj = []; sala.ev = [];
  const todosJ = [...sala.jogadores.values()];
  const lista = sala.torneio ? [sala.atual.a, sala.atual.b].map(id => sala.jogadores.get(id)).filter(Boolean) : todosJ;
  todosJ.forEach(p => { if (!lista.includes(p)) p.l = null; });
  lista.forEach((p, i) => {
    p.kos ||= 0; p.maiorCombo ||= 0; p.vitorias ||= 0;
    const x = ARENA.w * (i + 1) / (lista.length + 1);
    p.l = novoLutador(x, x < ARENA.w / 2 ? 1 : -1);
  });
}

// quem entrou no meio da rodada só luta na próxima
const todos = sala => [...sala.jogadores.values()].filter(p => p.l);
const vivos = sala => todos(sala).filter(p => p.l.estado !== 'morto');
const maisPerto = (sala, p) => vivos(sala).filter(o => o !== p).sort((a, b) => Math.abs(a.l.x - p.l.x) - Math.abs(b.l.x - p.l.x))[0];

// ---------- entrada: o que a pessoa digitou ----------
function tecla(sala, p, k, v) {
  if (k === 'esp') { // especial pedido direto (mouse: duplo clique, segurar, os dois botões)
    const m = GOLPES[v];
    if (sala.fase === 'luta' && p.l && m?.especial && v !== 'fatality' && v !== 'mortal') tentar(sala, p, v);
    return;
  }
  if (sala.fase !== 'luta' || !p.l || !TECLAS.includes(k)) return;
  const l = p.l;
  if (k in l.tec) l.tec[k] = !!v;
  if (!v) return;
  if (k.length === 1) {
    l.hist.push({ c: k.toUpperCase(), t: sala.relogio }); l.hist = l.hist.slice(-6);
    if (k === 'c' && l.y >= CHAO && l.estado === 'livre' && !l.atq) { // toque curto também pula; com seta segurada, já sai girando
      l.vy = -PULO; l.cSolta = true;
      if (l.tec.d !== l.tec.e) comecarFlip(l, l.tec.d ? 'd' : 'e');
    }
    if ((k === 'e' || k === 'd') && l.y < CHAO - 15 && l.estado === 'livre' && !l.atq) comecarFlip(l, k); // seta no ar
    if ((k === 'e' || k === 'd') && l.estado === 'livre' && !l.atq && l.y >= CHAO) { // toque duplo na seta: arrancada (para trás, esquiva)
      if (l.ultDir.c === k && sala.relogio - l.ultDir.t < DASH.janela) { l.dash = DASH.tempo; l.dashDir = k === 'd' ? 1 : -1; if (l.dashDir !== l.face) l.inv = DASH.tempo; }
      l.ultDir = { c: k, t: sala.relogio };
    }
  }
  else if (k === 'soco' || k === 'chute') tentar(sala, p, escolher(sala, l, k));
}

function comecarFlip(l, k) {
  if (l.flip || l.flipou) return;
  l.flip = { t: 0, dir: (k === 'd') === (l.face > 0) ? 1 : -1 }; // 1 = mortal para frente, -1 = para trás
  l.flipou = true;
  l.vx = (k === 'd' ? 1 : -1) * FLIP.vel;
}

// transforma as últimas setas + o botão no golpe certo (frente = para o adversário)
function escolher(sala, l, k) {
  const seq = l.hist.filter(h => sala.relogio - h.t < .7)
    .map(h => h.c === 'B' || h.c === 'C' ? h.c : (h.c === 'D') === (l.face > 0) ? 'F' : 'T').join('');
  const tem = (s, nome) => seq.endsWith(s) && l.chi >= GOLPES[nome].custo && nome;
  if (k === 'chute' && tem('BC', 'mortal')) return 'mortal';
  if (l.flip) return k === 'soco' ? 'flipSoco' : 'flipChute';
  if (l.y < CHAO) return k === 'soco' ? 'socoAr' : 'voadora';
  if (k === 'soco') return tem('BB', 'furia') || tem('FBF', 'dragao') || tem('BF', 'onda') || tem('BT', 'arremesso') || (l.tec.b ? 'gancho' : 'soco');
  return tem('BF', 'mergulho') || tem('BT', 'giro') || (l.tec.b ? 'rasteira' : 'chute');
}

function tentar(sala, p, nome) {
  const l = p.l, m = GOLPES[nome];
  if (l.estado !== 'livre' || (!m.qualquer && !!m.ar === (l.y >= CHAO)) || (m.flip && !l.flip) || (m.custo && l.chi < m.custo)) return;
  const a = l.atq;
  if (a) { // só emenda se o golpe atual acertou, e sem repetir o mesmo mais de duas vezes
    const atual = GOLPES[a.nome];
    if (!(a.acertou && a.t >= atual.golpes[0] && !atual.especial && !(a.nome === nome && l.rep >= 2))) { l.buf = { nome, t: .25 }; return; }
  }
  l.rep = a && a.nome === nome ? l.rep + 1 : 1;
  l.atq = { nome, t: 0, i: 0, acertou: false };
  l.buf = null;
  if (m.custo) { l.chi -= m.custo; l.hist = []; sala.ev.push(['esp', NOMES.indexOf(nome), l.x | 0, l.y | 0, p.id]); }
  if (m.invenc) l.inv = m.invenc;
  if (nome === 'dragao') { l.vy = -750; l.vx = l.face * 160; }
  if (nome === 'mortal') { l.vy = -820; l.vx = l.face * 260; }
}

// ---------- golpes ----------
function golpe(sala, p, nome, i) {
  const l = p.l, m = GOLPES[nome], ultimo = i === m.golpes.length - 1;
  for (const o of todos(sala)) {
    const e = o.l;
    if (o === p || e.estado === 'morto' || e.inv > 0) continue;
    const dx = (e.x - l.x) * l.face;
    if (dx < -25 || dx > m.alcance || Math.abs(e.y - l.y) > (m.ar || m.qualquer ? 230 : 100)) continue;
    if (m.zona === 'baixo' && e.y < CHAO - 5) continue; // rasteira passa por baixo de quem pulou
    if (m.zona === 'alto' && e.agachado) continue;      // soco alto passa por cima de quem abaixou
    if (machucar(sala, p, o, nome, m, ultimo, i)) l.atq.acertou = true;
  }
}

function machucar(sala, p, o, nome, m, ultimo, i = 0) {
  const A = p.l, E = o.l;
  const bloqueia = E.tec.def && E.y >= CHAO && E.estado === 'livre' && !E.atq && !(m.zona === 'baixo' && !E.agachado);
  const base = ultimo && m.danoFinal ? m.danoFinal : m.dano;
  if (bloqueia) {
    const chip = Math.min(base * .15, E.vida - 1);
    E.vida -= chip; E.emp = A.face * m.knock * 1.2; E.chi = Math.min(100, E.chi + 4);
    A.cbT = 0;
    sala.ev.push(['bloq', E.x | 0, E.y - 60 | 0, p.id]);
    return true;
  }
  A.cb = A.cbT > 0 && A.cbAlvo === o.id ? A.cb + 1 : 1;
  A.cbT = 1; A.cbAlvo = o.id;
  p.maiorCombo = Math.max(p.maiorCombo, A.cb);
  // variar os golpes paga; repetir o mesmo golpe cansa o dano
  const mult = A.ult === nome && i === 0 && A.cb > 1 ? .6 : 1 + .12 * Math.min(A.cb - 1, 6);
  A.ult = nome;
  const dano = Math.round(base * mult * (A.cb > 5 ? .85 ** (A.cb - 5) : 1) * 10) / 10;
  E.vida = Math.max(0, E.vida - dano);
  A.chi = Math.min(100, A.chi + dano * 1.2);
  E.chi = Math.min(100, E.chi + dano * .8);
  E.atq = null; E.buf = null; E.tec.def = false; E.flip = null;
  E.vx = A.face * m.knock * (m.joga ? -1 : 1); // arremesso: joga por cima do ombro
  const final = ultimo || A.cb >= 8; // combo muito longo sempre termina derrubando
  if (final && (m.lanca || A.cb >= 8)) { E.vy = -(m.lanca || 450); E.estado = 'caiu'; E.pousou = false; }
  else if (final && m.derruba) { E.vy = -300; E.estado = 'caiu'; E.pousou = false; }
  else if (E.y < CHAO) { E.estado = 'caiu'; E.pousou = false; }
  else { E.estado = 'dano'; E.stun = m.stun; }
  sala.ev.push(['hit', E.x | 0, E.y - 60 | 0, dano, A.cb, p.id, o.id]);
  if (E.vida <= 0) {
    E.estado = 'morto'; E.vy = -500; E.vx = A.face * 320; E.y = Math.min(E.y, CHAO - 1);
    p.kos++; p.pontos += 2;
    sala.ev.push(['ko', E.x | 0, E.y | 0, o.id]);
  }
  return true;
}

// ---------- bots ----------
function pensar(sala, p, dt) {
  const l = p.l, n = NIVEIS[p.nivel] || NIVEIS.medio, t = l.tec, alvo = maisPerto(sala, p);
  t.e = t.d = t.b = t.def = t.c = false;
  if (!alvo) return;
  const dist = Math.abs(alvo.l.x - l.x), pra = alvo.l.x > l.x ? 'd' : 'e';
  if (l.atq?.acertou && !l.atq.pensou) { // emenda o próximo golpe
    l.atq.pensou = true;
    if (Math.random() < n.cancela) tentar(sala, p, sortear(l, dist, n, true));
  }
  if (l.estado !== 'livre' || l.atq) return;
  if ((l.defT -= dt) > 0) { t.def = true; return; }
  if (alvo.l.atq && dist < 150 && Math.random() < n.defende * dt * 8) { l.defT = .4; return; }
  if (dist > 70) t[pra] = true;
  else if (dist < 40 && Math.random() < .3) t[pra === 'd' ? 'e' : 'd'] = true;
  if (dist > 250 && l.y >= CHAO && Math.random() < dt * .6) t.c = true; // pula para chegar
  if ((l.pensa -= dt) > 0) return;
  l.pensa = (0.6 + Math.random() * 0.8) / n.apm;
  tentar(sala, p, sortear(l, dist, n, false));
}
function sortear(l, dist, n, emenda) {
  if (l.y < CHAO) return Math.random() < .5 ? 'voadora' : 'socoAr';
  const esp = Math.random() < n.especial;
  if (esp && l.chi >= 100 && dist < 110) return 'furia';
  if (esp && l.chi >= 35 && dist < 90) return 'dragao';
  if (esp && l.chi >= 40 && dist < 110) return 'giro';
  if (esp && l.chi >= 30 && dist < 130 && Math.random() < .5) return 'mortal';
  if (esp && l.chi >= 20 && dist > 220) return 'onda';
  const lista = emenda ? ['soco', 'chute', 'gancho', 'rasteira'].filter(g => g !== l.atq?.nome) : ['soco', 'soco', 'chute', 'gancho', 'rasteira'];
  return lista[Math.random() * lista.length | 0];
}

// ---------- passo de tempo ----------
function mover(sala, p, dt) {
  const l = p.l;
  l.stun -= dt; l.inv -= dt; l.cbT -= dt;
  if (l.buf && (l.buf.t -= dt) <= 0) l.buf = null;
  if (l.estado === 'livre') {
    const t = l.tec, solo = l.y >= CHAO;
    l.agachado = solo && t.b;
    l.defende = solo && t.def && !l.atq;
    if (solo && !l.atq) { const o = maisPerto(sala, p); if (o && o.l.x !== l.x) l.face = o.l.x > l.x ? 1 : -1; }
    if (solo) {
      const m = l.atq && GOLPES[l.atq.nome];
      if (l.dash > 0) { l.dash -= dt; l.vx = l.dashDir * DASH.vel; }
      else if (m) l.vx = m.avanca && l.y >= CHAO ? l.face * m.avanca : m.avanca ? l.vx : 0;
      else l.vx = l.agachado || l.defende ? 0 : ((t.d ? 1 : 0) - (t.e ? 1 : 0)) * VEL;
      if (!t.c) l.cSolta = false;
      else if (!l.atq && !l.cSolta) { l.vy = -PULO; l.cSolta = true; } // segurar a seta não repete o pulo
    }
    if (l.flip && ((l.flip.t += dt) >= FLIP.dura || (l.y >= CHAO && l.flip.t > .1))) l.flip = null;
    const a = l.atq;
    if (a) {
      const m = GOLPES[a.nome], antes = a.t;
      a.t += dt;
      if (m.proj && antes < m.proj && a.t >= m.proj) sala.proj.push({ x: l.x + l.face * 50, y: l.y - 70, vx: l.face * 560, dono: p.id, vida: 1.8 });
      while (a.i < m.golpes.length && a.t >= m.golpes[a.i]) golpe(sala, p, a.nome, a.i++);
      if (a.t >= m.dura) { l.atq = null; if (l.buf) { const b = l.buf.nome; l.buf = null; tentar(sala, p, b); } }
    }
  } else if (l.estado === 'dano') {
    l.vx *= .85 ** (dt * 30);
    if (l.stun <= 0) l.estado = 'livre';
  } else if (l.estado === 'caiu' && l.y >= CHAO && l.pousou) {
    if (l.rola > 0) { l.rola -= dt; l.vx = -l.face * 560; }  // caído e apertando para trás: rola para longe
    else if (!l.rolou && l.tec[l.face > 0 ? 'e' : 'd']) { l.rolou = true; l.rola = .42; l.inv = Math.max(l.inv, .42); l.stun = Math.min(l.stun, .55); }
    else l.vx *= .8 ** (dt * 30);
    if (l.stun <= 0) l.estado = 'livre';
  } else if (l.estado === 'morto') l.vx *= .9 ** (dt * 30);
  l.emp *= .8 ** (dt * 30);

  l.vy += G * dt;
  l.y += l.vy * dt;
  l.x += (l.vx + l.emp) * dt;
  l.x = Math.max(50, Math.min(ARENA.w - 50, l.x));
  if (l.y >= CHAO) {
    l.y = CHAO;
    if (l.vy > 0) l.vy = 0;
    l.duplo = false; l.flip = null; l.flipou = false;
    if (l.estado === 'caiu' && !l.pousou) { l.pousou = true; l.rolou = false; l.rola = 0; l.stun = .85; l.inv = .55; l.vx *= .4; }
  }
}

function projeteis(sala, dt) {
  sala.proj = sala.proj.filter(q => {
    q.x += q.vx * dt; q.vida -= dt;
    const dono = sala.jogadores.get(q.dono);
    if (q.vida <= 0 || q.x < 0 || q.x > ARENA.w || !dono) return false;
    for (const o of todos(sala)) {
      const e = o.l;
      if (o === dono || e.estado === 'morto' || e.inv > 0) continue;
      const topo = e.y - (e.agachado ? 70 : ALTURA);
      if (Math.abs(e.x - q.x) < 35 && q.y > topo && q.y < e.y) { machucar(sala, dono, o, 'onda', PROJETIL, true); return false; }
    }
    return true;
  });
}

function separar(sala) { // dois no chão não ficam um dentro do outro
  const l = todos(sala).map(p => p.l).filter(l => l.estado !== 'morto' && l.y >= CHAO - 5);
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const d = l[j].x - l[i].x, f = 38 - Math.abs(d);
    if (f > 0) { const s = d >= 0 ? 1 : -1; l[i].x -= s * f / 2; l[j].x += s * f / 2; }
  }
}

function fimDaRodada(sala) {
  const lista = todos(sala), vivo = vivos(sala);
  const venc = vivo.sort((a, b) => b.l.vida - a.l.vida)[0]; // no tempo, ganha quem tem mais vida
  if (venc) { venc.pontos += 5; venc.vitorias++; sala.vencedor = venc.nome; if (sala.torneio) { if (venc.id === sala.atual.a) sala.atual.pa++; else sala.atual.pb++; } } else sala.vencedor = '—';
  sala.fase = 'fimRodada';
  sala.espera = FIM_RODADA_S;
  const alvo = venc && sala.tempo > 0 && lista.filter(p => p.l.estado === 'morto').sort((a, b) => Math.abs(a.l.x - venc.l.x) - Math.abs(b.l.x - venc.l.x))[0];
  if (alvo) { // fatality: vai até o derrotado, carrega e o arremessa para o alto
    const V = venc.l, A = alvo.l;
    V.face = A.x >= V.x ? 1 : -1; V.x = Math.max(80, Math.min(ARENA.w - 80, A.x - V.face * 75)); V.vx = 0; V.estado = 'livre'; V.stun = 0; V.atq = null; V.buf = null;
    V.atq = { nome: 'fatality', t: 0, i: 0, acertou: false }; V.inv = 9;
    let k; do k = Math.random() * FATS.length | 0; while (k === sala.ultFat && FATS.length > 1);
    sala.ultFat = k;
    const dir = A.x + V.face * 420 > 140 && A.x + V.face * 420 < ARENA.w - 140 ? V.face : -V.face;
    A.vx = 0;
    // destino do derrotado: prédio (0), onde caiu (1 e 4), lixeira à direita (2), braço do poste mais perto (3)
    const xf = k === 0 ? Math.max(140, Math.min(ARENA.w - 140, A.x + dir * 420)) : k === 2 ? 1420 : k === 3 ? (A.x < 480 ? 120 : 840) + 30 : A.x;
    sala.fat = { venc: venc.id, alvo: alvo.id, k, t: 0, xf: xf | 0 };
    sala.espera = FAT_DUR + .4;
    sala.ev.push(['fat0', venc.id, k]);
  }
  return lista;
}

function chaveParaCliente(sala) {
  const nomes = {}, c = sala.chave;
  for (const fase of c.rodadas) for (const j of fase) for (const id of [j.a, j.b]) { const p = sala.jogadores.get(id); if (p) nomes[id] = [p.nome, p.cor]; }
  return { rod: c.rodadas.map(f => f.map(j => [j.a, j.b, j.w, j.pa, j.pb])), nomes, atual: sala.atual ? [sala.atual.a, sala.atual.b, sala.atual.pa, sala.atual.pb] : null, nec: sala.necessarias };
}

function tick(sala, dt, avisar) {
  sala.relogio += dt;
  if (sala.fase === 'chave') { if ((sala.espera -= dt) <= 0) novaRodada(sala); }
  else if (sala.fase === 'espera') { if ((sala.espera -= dt) <= 0) sala.fase = 'luta'; }
  else if (sala.fase === 'luta') {
    sala.tempo -= dt;
    todos(sala).forEach(p => p.nivel && pensar(sala, p, dt));
    todos(sala).forEach(p => mover(sala, p, dt));
    projeteis(sala, dt);
    separar(sala);
    if (vivos(sala).length <= 1 || sala.tempo <= 0) fimDaRodada(sala);
  } else if (sala.fase === 'fimRodada') {
    todos(sala).forEach(p => mover(sala, p, dt));
    const F = sala.fat, V = F && sala.jogadores.get(F.venc), A = F && sala.jogadores.get(F.alvo);
    if (F && V && A) {
      const D = FATS[F.k], antes = F.t; F.t += dt;
      for (const b of D.golpes) if (antes < b && F.t >= b) sala.ev.push(['fath', A.l.x | 0, CHAO - 130, F.k]);
      if (antes < D.impacto && F.t >= D.impacto) sala.ev.push(['fat1', F.xf]);
    }
    if ((sala.espera -= dt) <= 0) {
      if (sala.torneio) {
        const j = sala.atual, faltou = !presente(sala, j.a) || !presente(sala, j.b);
        if (faltou || j.pa >= sala.necessarias || j.pb >= sala.necessarias || sala.rodada >= sala.total + 2) fimDaLuta(sala); else novaRodada(sala);
      } else if (sala.rodada >= sala.total) sala.estado = 'fim'; else novaRodada(sala);
    }
  }
  const lista = todos(sala);
  avisar({
    torneio: !!sala.torneio, chave: sala.torneio ? chaveParaCliente(sala) : null,
    fat: sala.fat ? { k: sala.fat.k, t: +sala.fat.t.toFixed(2), v: sala.fat.venc, a: sala.fat.alvo, xf: sala.fat.xf } : null,
    t: 'estado', fase: sala.fase, tempo: Math.max(0, sala.tempo), espera: Math.max(0, sala.espera), rodada: sala.rodada, total: sala.total, vencedor: sala.vencedor,
    ev: sala.ev.splice(0),
    proj: sala.proj.map(q => [q.x | 0, q.y | 0, Math.sign(q.vx), q.dono]),
    lutadores: lista.map(p => {
      const l = p.l, a = l.atq;
      return {
        id: p.id, nome: p.nome, cor: p.cor, x: l.x | 0, y: l.y | 0, f: l.face,
        e: ['livre', 'dano', 'caiu', 'morto'].indexOf(l.estado), m: a ? NOMES.indexOf(a.nome) : -1, pr: a ? +(a.t / GOLPES[a.nome].dura).toFixed(2) : 0,
        v: Math.ceil(l.vida), c: l.chi | 0, cb: l.cbT > 0 ? l.cb : 0, ag: l.agachado ? 1 : 0, df: l.defende && l.estado === 'livre' ? 1 : 0, dh: l.dash > 0 ? l.dashDir : 0, fd: l.flip ? l.flip.dir : 0, ro: l.rola > 0 ? 1 : 0, fp: l.flip ? +(l.flip.t / FLIP.dura).toFixed(2) : 0, pontos: p.pontos, kos: p.kos,
      };
    }),
  });
  if (sala.estado === 'fim') {
    avisar({ t: 'fim', campeao: sala.jogadores.get(sala.campeao)?.nome || '', jogadores: [...sala.jogadores.values()].map(p => ({ nome: p.nome, cor: p.cor, pontos: p.pontos, kos: p.kos, vitorias: p.vitorias, maiorCombo: p.maiorCombo })) });
  }
}

module.exports = { ARENA, CHAO, GOLPES, NOMES, comecar, tick, tecla, tentar, escolher, torcer, apostar };
