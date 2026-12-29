// Volta ao Mundo (etapas 1-2): corrida, com veículos que sobem de nível conforme os pontos, por uma pista que segue países reais, com socos nos rivais, obstáculos por bioma e bots.
// O mundo é uma faixa: s = quanto você andou na rota, t = quanto está para o lado. Tudo que o servidor decide vive nessas duas medidas.
const ARENA = { w: 1, h: 1 }; // o cliente não usa o mapa 2D; só existe para o aviso 'oi' de todos os jogos
const METADE = 150, MAXJ = 8; // meia largura da pista, máximo de corredores
const MAR = (nome, km) => ({ id: 'mar', nome, bandeira: '🌊', bioma: 'mar', km });
const PAISES = [ // a rota é esta lista, sempre indo para o oeste até fechar a volta: trocar, acrescentar ou reordenar trechos é só mexer aqui
  { id: 'br', nome: 'Brasil', bandeira: '🇧🇷', bioma: 'floresta', km: 2400 }, { id: 'ar', nome: 'Argentina', bandeira: '🇦🇷', bioma: 'pampa', km: 2000 }, { id: 'cl', nome: 'Chile', bandeira: '🇨🇱', bioma: 'montanha', km: 1700 },
  MAR('Oceano Pacífico', 9000),
  { id: 'nz', nome: 'Nova Zelândia', bandeira: '🇳🇿', bioma: 'floresta', km: 1200 }, MAR('Mar da Tasmânia', 2200),
  { id: 'au', nome: 'Austrália', bandeira: '🇦🇺', bioma: 'deserto', km: 3500 }, MAR('Mar de Timor', 1000),
  { id: 'id', nome: 'Indonésia', bandeira: '🇮🇩', bioma: 'floresta', km: 2500 }, { id: 'my', nome: 'Malásia', bandeira: '🇲🇾', bioma: 'floresta', km: 900 },
  { id: 'th', nome: 'Tailândia', bandeira: '🇹🇭', bioma: 'floresta', km: 1200 }, { id: 'mm', nome: 'Mianmar', bandeira: '🇲🇲', bioma: 'floresta', km: 1100 },
  { id: 'in', nome: 'Índia', bandeira: '🇮🇳', bioma: 'savana', km: 2500 }, { id: 'np', nome: 'Nepal', bandeira: '🇳🇵', bioma: 'montanha', km: 700 },
  { id: 'cn', nome: 'China', bandeira: '🇨🇳', bioma: 'montanha', km: 3500 }, { id: 'mn', nome: 'Mongólia', bandeira: '🇲🇳', bioma: 'pampa', km: 2000 },
  { id: 'kz', nome: 'Cazaquistão', bandeira: '🇰🇿', bioma: 'pampa', km: 2500 }, { id: 'ru', nome: 'Rússia', bandeira: '🇷🇺', bioma: 'neve', km: 3500 },
  { id: 'ua', nome: 'Ucrânia', bandeira: '🇺🇦', bioma: 'pampa', km: 1200 }, { id: 'pl', nome: 'Polônia', bandeira: '🇵🇱', bioma: 'pampa', km: 700 },
  { id: 'de', nome: 'Alemanha', bandeira: '🇩🇪', bioma: 'floresta', km: 900 }, { id: 'fr', nome: 'França', bandeira: '🇫🇷', bioma: 'pampa', km: 1000 },
  { id: 'es', nome: 'Espanha', bandeira: '🇪🇸', bioma: 'savana', km: 1000 }, MAR('Estreito de Gibraltar', 200),
  { id: 'ma', nome: 'Marrocos', bandeira: '🇲🇦', bioma: 'deserto', km: 1300 }, { id: 'mr', nome: 'Mauritânia', bandeira: '🇲🇷', bioma: 'deserto', km: 1500 },
  { id: 'sn', nome: 'Senegal', bandeira: '🇸🇳', bioma: 'savana', km: 700 }, { id: 'ceu', nome: 'Rota Aérea', bandeira: '✈️', bioma: 'mar', km: 5500, len: 16000 }, // pista longa final: todo mundo vira jato e há paredões que só se passa voando
];
let _ini = 0; PAISES.forEach(p => { p.len = p.len || Math.round(Math.max(1000, Math.min(3000, p.km * .45))); p.ini = _ini; _ini += p.len; });
const COMPRIMENTO = _ini, KM_TOTAL = PAISES.reduce((a, p) => a + p.km, 0);
const segDe = s => { let k = 0; while (k < PAISES.length - 1 && s >= PAISES[k + 1].ini) k++; return k; };
// velocidade: acelerar (W/Shift) vai ao máximo do veículo, soltar perde ritmo aos poucos, frear (S) para rápido
const BASE = 110, CORRE = 1.38, LATERAL = 150, ACEL = 1.1, ARRASTO = .35, FREIO = 1.1; // a pé, multiplicador do máximo, velocidade lateral; por segundo: aceleração, arrasto e freio (fração do máximo)
const K_CURVA = .3, ALT_PAREDE = 125, ALT_MAX = 200, ALT_SOBE = 300, ALT_DESCE = 240; // curva joga para fora com K·curvatura·v²; paredão exige altura de voo
// curvas: [início, comprimento, amplitude]. A pista se desloca para o lado e volta (curva em S); só nos trechos de terra
const CURVAS = []; PAISES.forEach(p => { if (p.bioma === 'mar') return; const n = p.len >= 2400 ? 2 : 1, L = Math.max(500, Math.min(900, p.len * .33)); for (let c = 1; c <= n; c++) CURVAS.push([Math.round(p.ini + p.len * c / (n + 1) - L / 2), Math.round(L), Math.round(L * .3 * (CURVAS.length % 2 ? -1 : 1))]); });
const curvaX = s => { let v = 0; for (const [s0, L, A] of CURVAS) if (s > s0 && s < s0 + L) v += A * (1 - Math.cos(2 * Math.PI * (s - s0) / L)) / 2; return v; };
const curvatura = s => { let v = 0; for (const [s0, L, A] of CURVAS) if (s > s0 && s < s0 + L) v += 2 * Math.PI ** 2 * A / (L * L) * Math.cos(2 * Math.PI * (s - s0) / L); return v; };
const SOCO_CD = .7, SOCO_DS = 30, SOCO_DT = 34, ATORDOA = 1, PONTOS_SOCO = 2;
const TEMPO_MAX = 600, PREP = 4;
const VOA_CD = 2.5, VOA_T = .5, PULO_V = 470, GRAVIDADE = 1300; // pulo a pé; o jato sobe e desce segurando o pulo
// veículos, do mais lento ao mais rápido: o nível sobe sozinho quando os pontos chegam no limite (pontos viram upgrade)
const VEICULOS = [ { nome: 'A pé', em: '🏃', mult: 1, pts: 0 }, { nome: 'Patins', em: '🛼', mult: 1.45, pts: 10 }, { nome: 'Bicicleta', em: '🚲', mult: 1.9, pts: 25 }, { nome: 'Moto', em: '🏍️', mult: 2.4, pts: 45 }, { nome: 'Carro', em: '🚗', mult: 2.9, pts: 65 }, { nome: 'Esportivo', em: '🏎️', mult: 3.5, pts: 88 }, { nome: 'Jato', em: '✈️', mult: 4.2, pts: 100 } ];
// modos: 'aberto' (todos contra todos, vale para o top do jogo) e 'equipe' (dois times; vence quem fizer a média da equipe chegar na metade da volta, e não entra no top)
const TIMES = [{ nome: 'Azul', cor: '#3d7bff' }, { nome: 'Vermelho', cor: '#ff4d4d' }], META_EQUIPE = .5, BONUS_EQUIPE = 10;
// caixas de poder no cenário: cada corredor pega cada caixa uma vez; quem está atrás sorteia poderes melhores (o pelotão se reaproxima)
const CAIXA_PASSO = 380, CAIXA_R = 26, TURBO_T = 3.5, ESCUDO_T = 6, FOGUETE_ALC = 900, PORTAL = 500, RAIO_T = 1;
const ITENS = { escudo: { em: '🛡️', nome: 'Escudo' }, turbo: { em: '🚀', nome: 'Turbo' }, foguete: { em: '🎯', nome: 'Míssil' }, portal: { em: '🌀', nome: 'Portal' }, raio: { em: '⚡', nome: 'Raio' } };
function gerarCaixas(sem) {
  const r = semente(sem ^ 0x5bd1e995), lista = [];
  for (let s = 420; s < COMPRIMENTO - 300; s += CAIXA_PASSO * (.7 + r() * .6)) lista.push([Math.round(s), Math.round((r() * 2 - 1) * (METADE - 30))]);
  return lista;
}
// pos: 1 = líder, n = último. Quanto pior a posição, mais chance dos poderes fortes
function sortearItem(pos, n, rand = Math.random) {
  const q = n > 1 ? (pos - 1) / (n - 1) : 0;
  const peso = { escudo: 2.5 * (1 - q) + .4, turbo: 1.2 + q, foguete: .3 + 2 * q, portal: 3.2 * q * q, raio: 3 * q * q * q };
  let x = rand() * Object.values(peso).reduce((a, b) => a + b, 0);
  for (const k in peso) if ((x -= peso[k]) < 0) return k;
  return 'turbo';
}
const TURBO = 1.75; const PONTO_DIST = 450, BATE_CD = .6, BATE_DS = 24, BATE_DT = 26; // 1 ponto a cada tanto andado; trombada de veículo mais rápido
const PONTOS_CHEGADA = [10, 6, 4, 2, 2, 2, 2, 2], PONTOS_FRONTEIRA = [2, 1]; // só trechos de terra pontuam
const NIVEIS = { facil: { olho: 70, erro: .35, soco: .25, corre: .45 }, medio: { olho: 100, erro: .15, soco: .5, corre: .7 }, dificil: { olho: 130, erro: .04, soco: .8, corre: .95 } }; // corre: quanto ele acelera; erro: curvas mal calculadas

const rnd = (a, b) => a + Math.random() * (b - a);
function semente(n) { return () => { n = (n + 0x6D2B79F5) | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// obstáculos de cada bioma: [tipo, raio]. A lista sai igual para todo mundo (vai no aviso de início).
const TIPOS = { floresta: [['arvore', 16], ['tronco', 12], ['pedra', 10]], pampa: [['arbusto', 11], ['pedra', 11], ['cerca', 14]], montanha: [['pedra', 17], ['pinheiro', 14], ['gelo', 12]],
  deserto: [['cacto', 9], ['pedra', 12], ['arbusto', 10]], neve: [['pinheiro', 14], ['gelo', 13], ['pedra', 12]], savana: [['acacia', 15], ['arbusto', 11], ['pedra', 11]], mar: [['boia', 8], ['iceberg', 15], ['rocha', 13]] };
// cada país tem os próprios obstáculos (o desenho está no cliente); o resto cai no padrão do bioma
const OBST_PAIS = {
  br: [['palmeira', 14], ['tronco', 12], ['bolafut', 11]], ar: [['feno', 13], ['cerca', 14], ['vaca', 13]], cl: [['moai', 13], ['pinheiro', 14], ['pedra', 17]],
  nz: [['ovelha', 11], ['pedra', 12], ['arbusto', 11]], au: [['uluru', 18], ['cacto', 9], ['canguru', 12]], id: [['templo', 16], ['palmeira', 14], ['tronco', 12]],
  my: [['torre', 12], ['palmeira', 14], ['tronco', 12]], th: [['pagode', 14], ['elefante', 16], ['palmeira', 14]], mm: [['pagode', 14], ['palmeira', 14], ['elefante', 16]],
  in: [['vaca', 13], ['tuktuk', 13], ['acacia', 15]], np: [['bandeirinha', 12], ['pedra', 17], ['pinheiro', 14]], cn: [['panda', 13], ['pagode', 14], ['bambu', 10]],
  mn: [['jurta', 16], ['cavalo', 14], ['pedra', 12]], kz: [['jurta', 16], ['cavalo', 14], ['arbusto', 11]], ru: [['matrioska', 12], ['pinheiro', 14], ['urso', 15]],
  ua: [['girassol', 10], ['feno', 13], ['cerca', 14]], pl: [['feno', 13], ['cerca', 14], ['arvore', 16]], de: [['barril', 11], ['casa', 17], ['arvore', 16]],
  fr: [['torre', 12], ['girassol', 10], ['cerca', 14]], es: [['moinho', 15], ['touro', 14], ['barril', 11]], ma: [['camelo', 14], ['cacto', 9], ['pedra', 12]],
  mr: [['camelo', 14], ['duna', 18], ['cacto', 9]], sn: [['baobab', 17], ['acacia', 15], ['pedra', 11]],
};
// marcos de cada país ficam AO LADO da pista (só enfeite, para saber onde estamos); a lista sai igual para todos
function gerarObstaculos(sem) {
  const r = semente(sem), lista = [];
  PAISES.forEach(pais => {
    for (let s = pais.ini + 200; s < pais.ini + pais.len - 100; s += 70 + r() * 60) {
      const [tipo, raio] = (OBST_PAIS[pais.id] || TIPOS[pais.bioma])[r() * 3 | 0], lado = r() < .5 ? -1 : 1;
      lista.push([Math.round(s), lado * Math.round(METADE + 34 + raio + r() * 90), tipo, raio]);
    }
  });
  return lista;
}
// paredões que fecham a pista toda na Rota Aérea: só passa voando acima de ALT_PAREDE
function gerarParedoes(sem) {
  const r = semente(sem ^ 0x1234567), ceu = PAISES[PAISES.length - 1], lista = [];
  for (let s = ceu.ini + 2800; s < ceu.ini + ceu.len - 1500; s += 1900 + r() * 500) lista.push(Math.round(s));
  return lista;
}

function comecar(sala, m) {
  sala.estado = 'jogando'; sala.modo = m.modo === 'equipe' ? 'equipe' : 'aberto'; sala.semRanking = sala.modo === 'equipe';
  sala.nivelBot = NIVEIS[m.nivel] ? m.nivel : 'medio';
  const sem = Math.random() * 1e9 | 0; sala.obst = gerarObstaculos(sem); sala.caixas = gerarCaixas(sem); sala.paredoes = gerarParedoes(sem);
  sala.fase = 'prep'; sala.prep = PREP; sala.t = 0; sala.chegada = []; sala.fronteira = PAISES.map(() => []); sala.ev = []; sala.env = 0; sala.mandarRodada = true;
  [...sala.jogadores.values()].slice(0, MAXJ).forEach((p, i, todos) => {
    Object.assign(p, { pontos: 0, s: 0, t: (i - (todos.length - 1) / 2) * 34, v: 0, correndo: false, atordoado: 0, bate: 0, cdSoco: 0, cdTrop: 0, alt: 0, vy: 0, fim: 0, pais: 0, veic: 0, dist: 0, cdBate: 0, pegas: new Set(), escudo: 0, turbo: 0, time: sala.modo === 'equipe' ? i % 2 : -1 });
  });
}
// média de progresso (0 a 1 da volta) de cada equipe
const mediasEquipes = sala => TIMES.map((_, k) => { const m = corredores(sala).filter(p => p.time === k); return m.length ? m.reduce((a, p) => a + Math.min(p.s, COMPRIMENTO), 0) / m.length / COMPRIMENTO : 0; });
const corredores = sala => [...sala.jogadores.values()].filter(p => p.s !== undefined);

function primeiroDepois(sala, s) { // índice do primeiro obstáculo com s >= dado (a lista é crescente)
  let a = 0, b = sala.obst.length;
  while (a < b) { const m = (a + b) >> 1; if (sala.obst[m][0] < s) a = m + 1; else b = m; }
  return a;
}

// bots: aceleram, tiram o pé antes das curvas, compensam a força da curva, pegam caixas, dão socos e sobem nos paredões
function pensar(sala, p, dt) {
  const N = NIVEIS[p.nivel] || NIVEIS.medio, i = p.input; i.pega = false; i.freio = false; i.tiro = false; i.pulo = false;
  p.reacao = (p.reacao || 0) - dt;
  if (p.reacao <= 0) { // decide de vez em quando, para não ficar perfeito
    p.reacao = rnd(.1, .25) + N.erro * .3; p.gas = Math.random() < .55 + .45 * N.corre; let alvo = p.t;
    if (Math.random() < .1) alvo = p.t + rnd(-60, 60);
    const olho = 100 * (1 + p.veic * .45), cx = sala.caixas.find((c, k) => c[0] > p.s + 20 && c[0] < p.s + olho * 3 && !p.pegas.has(k)); if (cx && Math.random() < .8) alvo = cx[1]; // vai atrás da caixa de poder
    p.alvoT = Math.max(-METADE + 14, Math.min(METADE - 14, alvo));
  }
  const lat = LATERAL * (1 + p.veic * .06), forca = s => K_CURVA * curvatura(s) * p.v * p.v; // quanto a curva empurra para o lado (u/s)
  const futuro = Math.max(Math.abs(forca(p.s)), Math.abs(forca(p.s + p.v * .5)), Math.abs(forca(p.s + p.v))), lim = lat * (.8 + N.erro * .5);
  i.mx = Math.max(-1, Math.min(1, ((p.alvoT ?? p.t) - p.t) / 26 + forca(p.s + p.v * .15) / lat));
  if (futuro > lim) { i.freio = futuro > lim * 1.5; } else i.pega = !!p.gas;
  const perto = corredores(sala).some(o => o !== p && Math.abs(o.s - p.s) < SOCO_DS - 6 && Math.abs(o.t - p.t) < SOCO_DT - 6 && Math.abs(o.alt - p.alt) < 40);
  if (perto && p.cdSoco <= 0 && Math.random() < N.soco * 4 * dt) i.tiro = true;
  if (p.veic === 6) { const w = sala.paredoes.find(w => w > p.s - 30); if (w !== undefined && w - p.s < 700) i.pulo = true; } // sobe antes do paredão e desce depois
}

function soco(sala, p) {
  p.cdSoco = SOCO_CD; p.bate = .25;
  let acertos = 0;
  for (const o of corredores(sala)) {
    if (o === p || o.fim || o.escudo > 0 || Math.abs(o.s - p.s) > SOCO_DS || Math.abs(o.t - p.t) > SOCO_DT || Math.abs(o.alt - p.alt) > 45) continue;
    acertos++;
    o.atordoado = ATORDOA; o.v *= .35;
    const lado = Math.sign(o.t - p.t) || (Math.random() < .5 ? -1 : 1);
    o.t = Math.max(-METADE + 10, Math.min(METADE - 10, o.t + lado * 34));
    p.pontos += PONTOS_SOCO;
    sala.ev.push(['soco', p.id, o.id]);
  }
  return acertos;
}

function mover(sala, p, dt) {
  const i = p.input || {};
  p.cdSoco -= dt; p.bate -= dt; p.atordoado -= dt; p.cdBate -= dt; p.escudo -= dt; p.turbo -= dt; p.cdTrop -= dt;
  const mx = Number.isFinite(i.mx) ? i.mx : (i.d ? 1 : 0) - (i.a ? 1 : 0);
  if (p.fim) { p.v = Math.max(0, p.v - 240 * dt); p.s = Math.min(COMPRIMENTO + 90, p.s + p.v * dt); p.correndo = false; p.alt = Math.max(0, p.alt - ALT_DESCE * dt); return; }
  if (i.tiro && p.cdSoco <= 0) soco(sala, p);
  p.cdVoa = (p.cdVoa || 0) - dt; // voadeira: pulo para a frente; se acerta alguém, derruba e cai na frente dele já correndo
  if (i.voa && p.cdVoa <= 0 && p.veic !== 6 && p.alt <= 0 && p.atordoado <= 0) { p.cdVoa = VOA_CD; p.voando = VOA_T; p.vy = 380; p.bate = VOA_T; p.v = Math.max(p.v, BASE * VEICULOS[p.veic].mult * CORRE * .8); }
  if (p.voando > 0) {
    p.voando -= dt; p.s += 420 * dt;
    const o = corredores(sala).find(o => o !== p && !o.fim && o.escudo <= 0 && o.s > p.s - 20 && o.s - p.s < 90 && Math.abs(o.t - p.t) < SOCO_DT && Math.abs(o.alt - p.alt) < 80);
    if (o) { o.atordoado = ATORDOA * 1.4; o.v *= .2; p.pontos += PONTOS_SOCO + 1; p.s = o.s + 80; p.t = o.t; p.voando = 0; p.v = Math.max(p.v, o.v + 150); sala.ev.push(['soco', p.id, o.id]); }
  }
  // altura: o jato sobe enquanto você segura o pulo; os outros dão um pulinho
  if (p.veic === 6) { const alvo = i.pulo && p.atordoado <= 0 ? ALT_MAX : 0; p.alt += Math.max(-ALT_DESCE * dt, Math.min(ALT_SOBE * dt, alvo - p.alt)); p.vy = 0; }
  else if (p.alt > 0 || p.vy > 0) { p.vy -= GRAVIDADE * dt; p.alt += p.vy * dt; if (p.alt <= 0) p.alt = p.vy = 0; } else if (i.pulo && p.atordoado <= 0) p.vy = PULO_V;
  // velocidade: acelera até o máximo do veículo, solta e perde ritmo, freia e para
  const vmax0 = BASE * VEICULOS[p.veic].mult * CORRE, vmax = vmax0 * (p.turbo > 0 ? TURBO : 1) * (p.atordoado > 0 ? .3 : 1);
  p.correndo = (!!i.pega || p.turbo > 0) && !i.freio;
  if (i.freio) p.v = Math.max(0, p.v - vmax0 * FREIO * dt); else if (p.correndo) p.v += (vmax - p.v) * Math.min(1, dt * ACEL); else p.v *= 1 - Math.min(1, dt * ARRASTO);
  p.s += p.v * dt;
  // lateral: você desvia, e a curva joga para fora; encostar no limite da pista raspa e perde velocidade
  const sai = K_CURVA * curvatura(p.s) * p.v * p.v * (p.veic === 6 && p.alt > 30 ? .35 : 1);
  p.t += Math.max(-1, Math.min(1, mx)) * LATERAL * (1 + p.veic * .06) * dt - sai * dt;
  if (Math.abs(p.t) >= METADE) { if (Math.sign(p.t) === -Math.sign(sai) && Math.abs(sai) > 15) { p.v = Math.max(0, p.v - 320 * dt); if (p.cdTrop <= 0) { p.cdTrop = .35; sala.ev.push(['raspa', p.id]); } } p.t = Math.max(-METADE, Math.min(METADE, p.t)); }
  if (p.veic > 0 && p.cdBate <= 0) abalroar(sala, p);
  pegarCaixas(sala, p);
  // pontos de distância e upgrade de veículo
  p.dist += p.v * dt; while (p.dist >= PONTO_DIST) { p.dist -= PONTO_DIST; p.pontos++; }
  while (p.veic < VEICULOS.length - 1 && p.pontos >= VEICULOS[p.veic + 1].pts) { p.veic++; sala.ev.push(['veic', p.id, p.veic]); }
  // paredões da Rota Aérea: só passa voando alto; bateu, perde tudo e volta um pouco
  for (const w of sala.paredoes) if (Math.abs(p.s - w) < 14 && p.alt < ALT_PAREDE) { p.s = w - 260; p.v *= .1; p.atordoado = Math.max(p.atordoado, .9); sala.ev.push(['parede', p.id]); }
  // fronteiras e chegada
  const pais = segDe(p.s);
  while (p.pais < pais) {
    p.pais++; const fila = sala.fronteira[p.pais - 1]; fila.push(p.id);
    const ponto = PAISES[p.pais].bioma === 'mar' ? 0 : PONTOS_FRONTEIRA[fila.length - 1] || 0; p.pontos += ponto;
    sala.ev.push(['pais', p.id, p.pais, fila.length]);
    if (p.pais === PAISES.length - 1 && p.veic < 6) { p.veic = 6; sala.ev.push(['veic', p.id, 6]); } // Rota Aérea: todo mundo embarca no jato
  }
  if (p.s >= COMPRIMENTO && !p.fim) {
    sala.chegada.push(p.id); p.fim = sala.t; p.pontos += PONTOS_CHEGADA[sala.chegada.length - 1] || 2;
    sala.ev.push(['chegou', p.id, sala.chegada.length]);
  }
}
// veículo mais rápido que o corredor da frente passa por cima dele: atordoa, dá ponto e perde um pouco de ritmo
function abalroar(sala, p) {
  for (const o of corredores(sala)) {
    if (o === p || o.fim || o.escudo > 0 || o.atordoado > 0 || Math.abs(o.s - p.s) > BATE_DS || Math.abs(o.t - p.t) > BATE_DT || Math.abs(o.alt - p.alt) > 45 || p.v < o.v * 1.3 + 20) continue;
    p.cdBate = BATE_CD; o.atordoado = ATORDOA; o.v *= .35; p.v *= .85; p.pontos += PONTOS_SOCO;
    const lado = Math.sign(o.t - p.t) || 1; o.t = Math.max(-METADE + 10, Math.min(METADE - 10, o.t + lado * 40));
    sala.ev.push(['soco', p.id, o.id]); return;
  }
}
function posicao(sala, p) { return 1 + corredores(sala).filter(o => o !== p && (o.fim ? 1e6 - o.fim : o.s) > (p.fim ? 1e6 - p.fim : p.s)).length; }
function pegarCaixas(sala, p) {
  const c = sala.caixas; let a = 0, b = c.length; while (a < b) { const m = (a + b) >> 1; if (c[m][0] < p.s - 40) a = m + 1; else b = m; }
  for (let k = a; k < c.length && c[k][0] < p.s + 30; k++) {
    if (p.pegas.has(k) || Math.abs(c[k][0] - p.s) > CAIXA_R || Math.abs(c[k][1] - p.t) > CAIXA_R) continue;
    p.pegas.add(k); const tipo = sortearItem(posicao(sala, p), corredores(sala).length); sala.ev.push(['caixa', p.id, k, tipo]); usarItem(sala, p, tipo);
  }
}
function usarItem(sala, p, tipo) {
  if (tipo === 'turbo') p.turbo = TURBO_T;
  else if (tipo === 'escudo') p.escudo = ESCUDO_T;
  else if (tipo === 'portal') { p.s = Math.min(COMPRIMENTO - 5, p.s + PORTAL); p.t = Math.max(-METADE + 20, Math.min(METADE - 20, p.t)); }
  else if (tipo === 'foguete') { // acerta quem está logo à frente
    const alvo = corredores(sala).filter(o => o !== p && !o.fim && o.escudo <= 0 && o.s > p.s && o.s - p.s < FOGUETE_ALC).sort((a, b) => a.s - b.s)[0];
    if (alvo) { alvo.atordoado = ATORDOA * 1.3; alvo.v *= .2; p.pontos += PONTOS_SOCO; sala.ev.push(['foguete', p.id, alvo.id]); }
  } else if (tipo === 'raio') { // todo mundo que está à frente fica atordoado um instante
    for (const o of corredores(sala)) if (o !== p && !o.fim && o.escudo <= 0 && o.s > p.s) { o.atordoado = Math.max(o.atordoado, RAIO_T); o.v *= .4; }
  }
}
// separação suave entre corredores
function empurrar(sala) {
  const cs = corredores(sala);
  for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length; b++) {
    const A = cs[a], B = cs[b], ds = Math.abs(A.s - B.s), dt = B.t - A.t;
    if (ds < 14 && Math.abs(dt) < 20) { const l = (Math.sign(dt) || (a % 2 ? 1 : -1)) * (20 - Math.abs(dt)) / 2; A.t = Math.max(-METADE, A.t - l); B.t = Math.min(METADE, B.t + l); }
  }
}

function mensagemRodada(sala, p) {
  return {
    t: 'rodada', eu: p.id, comprimento: COMPRIMENTO, kmTotal: KM_TOTAL, metade: METADE, veiculos: VEICULOS.map(({ nome, em, pts, mult }) => ({ nome, em, pts, vmax: Math.round(BASE * mult * CORRE) })),
    curvas: CURVAS, kCurva: K_CURVA, paredoes: sala.paredoes, altParede: ALT_PAREDE, altMax: ALT_MAX,
    paises: PAISES.map(({ id, nome, bandeira, bioma, km, ini, len }) => ({ id, nome, bandeira, bioma, km, ini, len })), obstaculos: sala.obst,
    modo: sala.modo, times: TIMES, meta: META_EQUIPE,
    caixas: sala.caixas, itens: ITENS,
    jogadores: corredores(sala).map(o => ({ id: o.id, nome: o.nome, cor: o.cor, time: o.time })),
  };
}

function enviarEstado(sala, enviar) {
  const cs = corredores(sala), ordem = cs.slice().sort((a, b) => (b.fim ? 1e6 - b.fim : b.s) - (a.fim ? 1e6 - a.fim : a.s)), lugar = new Map(ordem.map((p, i) => [p.id, i + 1]));
  const g = cs.map(p => [p.id, p.s | 0, p.t | 0, p.v | 0, (p.atordoado > 0 ? 1 : 0) | (p.bate > 0 ? 2 : 0) | (p.correndo ? 4 : 0) | (p.fim ? 8 : 0) | (p.escudo > 0 ? 16 : 0) | (p.turbo > 0 ? 32 : 0), lugar.get(p.id), p.veic, p.alt | 0]);
  const placar = cs.map(p => [p.nome, p.cor, p.pontos | 0, p.id, p.time]);
  const base = { t: 'estado', fase: sala.fase, tempo: Math.max(0, TEMPO_MAX - sala.t), prep: Math.max(0, sala.prep), g, placar, ev: sala.ev, eq: sala.modo === 'equipe' ? mediasEquipes(sala).map(x => +x.toFixed(3)) : null };
  sala.jogadores.forEach(p => { if (!p.nivel) enviar(p, { ...base, meu: p.s !== undefined ? { lugar: lugar.get(p.id), veic: p.veic, pontos: p.pontos | 0, fim: p.fim ? +p.fim.toFixed(1) : 0 } : null }); });
  sala.ev = [];
}

function tick(sala, dt, avisar, enviar) {
  if (sala.mandarRodada) { sala.mandarRodada = false; sala.jogadores.forEach(p => { if (!p.nivel && p.s !== undefined) enviar(p, mensagemRodada(sala, p)); }); }
  const cs = corredores(sala);
  if (sala.fase === 'prep') {
    cs.forEach(p => { if (p.nivel) p.input = p.input || {}; });
    if ((sala.prep -= dt) <= 0) sala.fase = 'corrida';
  } else if (sala.fase === 'corrida') {
    sala.t += dt;
    cs.forEach(p => { if (p.nivel) { p.input = p.input || {}; if (!p.fim) pensar(sala, p, dt); } mover(sala, p, dt); });
    empurrar(sala);
    const medias = sala.modo === 'equipe' ? mediasEquipes(sala) : null, vence = medias ? medias.findIndex(x => x >= META_EQUIPE) : -1;
    if (cs.every(p => p.fim) || sala.t >= TEMPO_MAX || vence >= 0) {
      sala.fase = 'fim'; sala.estado = 'fim';
      let equipe = null;
      if (medias) { const v = vence >= 0 ? vence : medias[0] >= medias[1] ? 0 : 1; cs.forEach(p => { if (p.time === v) p.pontos += BONUS_EQUIPE; }); equipe = { vencedor: v, nome: TIMES[v].nome, cor: TIMES[v].cor, medias }; }
      cs.filter(p => !p.fim).sort((a, b) => b.s - a.s).forEach((p, i) => { p.pontos += Math.max(0, 2 - i); });
      avisar({ t: 'fim', equipe, jogadores: cs.map(p => ({ nome: p.nome, cor: p.cor, pontos: p.pontos | 0, tempo: p.fim ? +p.fim.toFixed(1) : 0, time: p.time })) });
    }
  }
  if ((sala.env += dt) >= 1 / 20) { sala.env = 0; enviarEstado(sala, enviar); }
}

module.exports = { curvaX, curvatura, CURVAS, K_CURVA, ALT_PAREDE, ALT_MAX, gerarParedoes, sortearItem, gerarCaixas, usarItem, ITENS, TIMES, VEICULOS, ARENA, PAISES, COMPRIMENTO, segDe, METADE, comecar, tick, soco, mover, pensar, gerarObstaculos };
