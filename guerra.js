// Guerra de Cidades (regras no servidor). Por rodada, todos dão ordens SECRETAS ao mesmo tempo: quantas tropas
// defendem cada cidade sua e quantas atacam cidades vizinhas. No fim do tempo as ordens são reveladas e resolvidas juntas.
//   tropas por rodada = 4 x raiz do tamanho total das suas cidades (8 no começo; cresce cada vez menos, assim o líder não dispara), +2 se perdeu cidade na rodada passada
//   defesa de uma cidade = tropas que o dono pôs nela + o tamanho dela (neutra: tamanho + 1)
//   conquista: (maior ataque - segundo maior ataque) tem que SUPERAR a defesa. Empate: quem defende ganha.
//   dois atacando o mesmo alvo se anulam, então o terceiro, que ficou de fora, pode se dar bem.
//   conquistar uma cidade neutra faz ela crescer (+1); tomar de outro jogador mantém o tamanho.
const Terra = require('./public/terra.js');
const W = 800, H = 560, MAX = 10, TAM_MAX = 5, RESUMO_S = 9, FRACAO_VITORIA = .6;
const NOMES = ['Porto Azul', 'Vila Sol', 'Rio Verde', 'Monte Alto', 'Forte Leste', 'Bosque', 'Pico Sul', 'Ponte Velha', 'Lago', 'Colina',
  'Mina Norte', 'Mina Sul', 'Vale', 'Torre', 'Ilha', 'Campo', 'Serra', 'Cais', 'Moinho', 'Farol', 'Oásis', 'Duna', 'Cânion', 'Geleira',
  'Pântano', 'Planalto', 'Estrada', 'Vulcão', 'Mirante', 'Ruínas', 'Abadia'];

// mapa em anel dentro de uma ilha: cada jogador tem 2 cidades coladas, entre dois jogadores fica uma cidade neutra e no meio o Centro.
// Cada cidade manda no território mais perto dela (terra.js). Vizinho = território que encosta no seu.
// O desenho se repete a cada volta (e a costa também), então ninguém começa melhor que ninguém.
function mapa(ids) {
  const n = ids.length, cs = [], passo = 2 * Math.PI / n, d = passo * .22, R = 215;
  const add = (ang, r, dono) => { cs.push({ id: cs.length, nome: NOMES[cs.length] || 'Cidade ' + cs.length, x: Math.round(W / 2 + R * r * Math.cos(ang)), y: Math.round(H / 2 + R * r * Math.sin(ang)), dono, tam: 2 }); };
  ids.forEach((id, i) => { const a = -Math.PI / 2 + i * passo; add(a - d, 1, id); add(a + d, 1, id); add(a + passo / 2, .5, 0); });
  add(0, 0, 0);
  const rotas = Terra.regioes(cs, n).rotas;
  const viz = cs.map(() => new Set());
  rotas.forEach(([a, b]) => { viz[a].add(b); viz[b].add(a); });
  return { cs, rotas, viz };
}

const lista = sala => [...sala.jogadores.values()].filter(p => p.noJogo);
const vivos = sala => lista(sala).filter(p => p.vivo);
const minhas = (sala, p) => sala.cidades.filter(c => c.dono === p.id);
const tropas = (sala, p) => Math.round(4 * Math.sqrt(minhas(sala, p).reduce((s, c) => s + c.tam, 0))) + (p.bonus || 0); // cresce cada vez menos: quem lidera não dispara
const vizinhaMinha = (sala, p, id) => [...sala.viz[id]].some(v => sala.cidades[v].dono === p.id);
const podeOrdenar = (sala, p, id) => sala.cidades[id].dono === p.id || vizinhaMinha(sala, p, id);
const defesaBase = c => c.dono ? c.tam : c.tam + 1; // sem tropas postas: o bônus da própria cidade

// m: { rodadas: 8|12|16, segundos: 15|20|30 }
function comecar(sala, m) {
  sala.estado = 'jogando';
  sala.rodadas = [8, 12, 16].includes(m.rodadas) ? m.rodadas : 12;
  sala.limite = [15, 20, 30].includes(m.segundos) ? m.segundos : 20;
  const jogando = [...sala.jogadores.values()].slice(0, MAX); // sala grande demais: o resto só assiste
  sala.jogadores.forEach(p => { p.noJogo = jogando.includes(p); p.vivo = p.noJogo; p.pontos = 0; p.bonus = 0; p.ordens = {}; p.ok = false; p.ultDef = {}; p.ultAtq = {}; p.ultChat = 0; });
  const g = mapa(jogando.map(p => p.id));
  Object.assign(sala, { cidades: g.cs, rotas: g.rotas, viz: g.viz, rodada: 0, resumo: null, sujo: true, enviarT: 0 });
  novaRodada(sala);
}

function novaRodada(sala) {
  sala.rodada++;
  sala.fase = 'ordens';
  sala.tempo = sala.limite + (sala.rodada === 1 ? 10 : 0); // na primeira dá tempo de ler o mapa
  lista(sala).forEach(p => {
    p.ordens = {}; p.ok = false;
    p.pontos = minhas(sala, p).reduce((s, c) => s + c.tam, 0);
    if (p.vivo && p.nivel) { p.ordens = pensar(sala, p); p.ok = true; }
  });
  sala.sujo = true;
}

// ---------- ordens dos jogadores ----------
// o cliente manda { t:'ordens', o: { idDaCidade: tropas }, ok: bool }; o servidor corta o que não vale
function limpar(sala, p, bruto) {
  const o = {}; let resta = tropas(sala, p);
  if (bruto && typeof bruto === 'object') {
    for (const [k, v] of Object.entries(bruto).slice(0, 40)) {
      const id = Number(k); let n = Math.floor(Number(v));
      if (!Number.isInteger(id) || !sala.cidades[id] || !(n > 0) || !podeOrdenar(sala, p, id)) continue;
      n = Math.min(n, resta); if (n <= 0) break;
      o[id] = n; resta -= n;
    }
  }
  return o;
}

function mensagem(sala, p, m, todos) {
  if (m.t === 'ordens' && sala.fase === 'ordens' && p.vivo) {
    p.ordens = limpar(sala, p, m.o); p.ok = !!m.ok; sala.sujo = true;
  } else if (m.t === 'chat') {
    const txt = String(m.txt || '').replace(/\s+/g, ' ').trim().slice(0, 80), agora = Date.now();
    if (!txt || agora - p.ultChat < 800) return; // no máximo uma mensagem por 0,8 s
    p.ultChat = agora;
    todos({ t: 'chat', nome: p.nome, cor: p.cor, txt });
  }
}

// ---------- resolução ----------
// tropas que você não mandou para lugar nenhum defendem suas cidades sozinhas, sempre na cidade com menos defesa
function completar(sala, p, o) {
  const mias = minhas(sala, p).map(c => c.id), def = {};
  mias.forEach(id => { def[id] = o[id] || 0; });
  let resta = tropas(sala, p) - Object.values(o).reduce((a, b) => a + b, 0);
  while (resta-- > 0) { const id = mias.reduce((a, b) => (def[b] < def[a] ? b : a)); def[id]++; }
  return def;
}

function resolver(sala) {
  const cs = sala.cidades, nome = id => sala.jogadores.get(id)?.nome || '?';
  const por = cs.map(c => ({ id: c.id, atq: [], def: 0 }));
  const rev = {}; // o que cada um mandou, revelado a todos
  vivos(sala).forEach(p => {
    const o = limpar(sala, p, p.ordens); rev[p.id] = []; p.ultDef = {}; p.ultAtq = {};
    for (const [k, n] of Object.entries(o)) {
      const id = Number(k);
      if (cs[id].dono !== p.id) { const de = [...sala.viz[id]].find(v => cs[v].dono === p.id); por[id].atq.push([p.id, n, de]); p.ultAtq[id] = n; rev[p.id].push([id, n, 'a', de]); }
    }
    for (const [k, n] of Object.entries(completar(sala, p, o))) if (n > 0) { por[k].def += n; p.ultDef[k] = n; rev[p.id].push([Number(k), n, 'd', Number(k)]); }
  });
  const linhas = [], cidades = [], tomadas = [];
  por.forEach(r => {
    if (!r.atq.length) return;
    const c = cs[r.id], D = r.def + defesaBase(c);
    const ord = [...r.atq].sort((a, b) => b[1] - a[1]), liquido = ord[0][1] - (ord[1]?.[1] || 0);
    const tomou = liquido > D ? ord[0][0] : 0;
    const onde = c.nome + (c.dono ? ` de ${nome(c.dono)}` : ' (neutra)');
    const duelo = ord.length > 1 ? (liquido > 0 ? `${nome(ord[0][0])} ${ord[0][1]} venceu ${nome(ord[1][0])} ${ord[1][1]} e sobraram ${liquido}` : `${nome(ord[0][0])} ${ord[0][1]} e ${nome(ord[1][0])} ${ord[1][1]} se destruíram`) : `${nome(ord[0][0])} atacou com ${ord[0][1]}`;
    linhas.push(`${onde}: ${duelo}` + (liquido > 0 ? ` contra ${D} defensores · ` + (tomou ? `${nome(tomou)} conquistou!` : 'a cidade resistiu') : ' · ninguém levou a cidade'));
    cidades.push({ id: r.id, atq: ord, def: D, tomou, ant: c.dono });
    if (tomou) tomadas.push([c, tomou]);
  });
  const perdeu = new Set();
  tomadas.forEach(([c, novo]) => { if (c.dono) perdeu.add(c.dono); else c.tam = Math.min(TAM_MAX, c.tam + 1); c.dono = novo; });
  lista(sala).forEach(p => { p.bonus = perdeu.has(p.id) ? 2 : 0; });
  sala.resumo = { rodada: sala.rodada, linhas, cidades, rev };
  sala.ult = sala.resumo;
  lista(sala).forEach(p => { p.pontos = minhas(sala, p).reduce((s, c) => s + c.tam, 0); if (p.vivo && !minhas(sala, p).length) { p.vivo = false; linhas.push(`${p.nome} perdeu todas as cidades e saiu da guerra!`); } });
  sala.fase = 'resumo'; sala.tempo = RESUMO_S; sala.sujo = true;
}

const lider = sala => vivos(sala).map(p => ({ p, n: minhas(sala, p).length })).sort((a, b) => b.n - a.n)[0];
const acabou = sala => {
  const l = lider(sala), total = sala.cidades.length;
  return sala.rodada >= sala.rodadas || vivos(sala).length <= 1 || (l && l.n >= Math.ceil(total * FRACAO_VITORIA));
};

// ---------- bots ----------
// fácil: espalha as tropas ao acaso. médio: calcula o que custa tomar cada alvo. difícil: lê o que cada um fez na rodada passada.
function pensar(sala, p) {
  const cs = sala.cidades, o = {}, nv = p.nivel;
  let resta = tropas(sala, p);
  const dar = (id, n) => { n = Math.min(n, resta); if (n > 0) { o[id] = (o[id] || 0) + n; resta -= n; } };
  const meus = minhas(sala, p), alvos = cs.filter(c => c.dono !== p.id && vizinhaMinha(sala, p, c.id));
  const escolhe = l => l[Math.random() * l.length | 0];
  if (nv === 'facil') {
    if (Math.random() < .25) resta = Math.max(0, resta - 1 - (Math.random() * 2 | 0)); // esquece de usar tropas
    while (resta > 0) { const l = Math.random() < .5 || !alvos.length ? meus : alvos; dar(escolhe(l).id, 1); }
    return o;
  }
  const dificil = nv === 'dificil', vivosOutros = vivos(sala).filter(q => q !== p);
  const inimigoVizinho = c => [...sala.viz[c.id]].some(v => cs[v].dono && cs[v].dono !== p.id);
  const media = q => { const m = minhas(sala, q); return m.length ? (tropas(sala, q) * .6) / m.length : 0; }; // chute: o rival guarda ~60% das tropas espalhado
  const estima = c => { // quanto o dono deve ter posto de defesa
    if (!c.dono) return 0;
    const q = sala.jogadores.get(c.dono);
    return dificil && q.ultDef?.[c.id] !== undefined ? q.ultDef[c.id] * .7 + media(q) * .3 : media(q);
  };
  const ameaca = c => { // quanto o inimigo pode mandar contra esta cidade
    if (!inimigoVizinho(c)) return 0;
    if (!dificil) return 1;
    const viu = vivosOutros.reduce((m, q) => Math.max(m, q.ultAtq?.[c.id] || 0), 0);
    return viu || 1;
  };
  const maisCidades = vivosOutros.map(q => minhas(sala, q).length).reduce((a, b) => Math.max(a, b), 0);
  // 1) defesa dos pontos ameaçados (no máximo metade das tropas)
  const teto = Math.floor(resta / 2);
  let gasto = 0;
  meus.map(c => [c, ameaca(c)]).filter(([, a]) => a > 0).sort((a, b) => b[1] - a[1]).forEach(([c, a]) => {
    const n = Math.min(a, teto - gasto, resta); if (n > 0) { dar(c.id, n); gasto += n; }
  });
  // 2) ataques: os melhores alvos que cabem nas tropas que sobram
  const margem = dificil ? 0 : 1;
  const conta = alvos.map(c => {
    const custo = Math.floor(c.dono ? estima(c) + c.tam : c.tam + 1) + 1 + margem;
    const valor = c.tam + (c.dono ? 0 : 1) + (dificil && c.dono && minhas(sala, sala.jogadores.get(c.dono)).length >= maisCidades ? 1.5 : 0);
    return { c, custo, nota: valor / custo + Math.random() * .25 };
  }).sort((a, b) => b.nota - a.nota);
  for (const { c, custo } of conta) if (resta >= custo) dar(c.id, custo);
  // 3) o que sobrou vira defesa na cidade mais ameaçada (ou na maior)
  const alvoDef = meus.slice().sort((a, b) => ameaca(b) - ameaca(a) || b.tam - a.tam)[0];
  if (alvoDef) dar(alvoDef.id, resta);
  return o;
}

function tick(sala, dt, avisar) {
  sala.tempo -= dt;
  if (sala.fase === 'ordens') {
    const humanos = vivos(sala).filter(p => !p.nivel);
    if (sala.tempo > 0 && humanos.length && humanos.every(p => p.ok)) sala.tempo = 0; // todo mundo confirmou: não espera o relógio
    if (sala.tempo <= 0) resolver(sala);
  } else if (sala.tempo <= 0) {
    if (acabou(sala)) {
      sala.estado = 'fim';
      const j = lista(sala).sort((a, b) => b.pontos - a.pontos || minhas(sala, b).length - minhas(sala, a).length);
      avisar({ t: 'fim', jogadores: j.map(p => ({ nome: p.nome, cor: p.cor, pontos: p.pontos, cidades: minhas(sala, p).length })) });
      return;
    }
    novaRodada(sala);
  }
  sala.enviarT -= dt;
  if (sala.enviarT > 0 && !sala.sujo) return;
  sala.enviarT = .25; sala.sujo = false;
  avisar({
    t: 'estado', fase: sala.fase, rodada: sala.rodada, rodadas: sala.rodadas, tempo: Math.max(0, sala.tempo), limite: sala.limite,
    cidades: sala.cidades.map(c => [c.x, c.y, c.dono, c.tam, c.nome]), rotas: sala.rotas,
    jogadores: lista(sala).map(p => ({ id: p.id, nome: p.nome, cor: p.cor, vivo: p.vivo, cid: minhas(sala, p).length, pts: p.pontos, tropas: p.vivo ? tropas(sala, p) : 0, ok: p.ok })),
    resumo: sala.resumo, // as ordens só aparecem aqui, depois de resolvidas
  });
}

module.exports = { W, H, ARENA: { w: W, h: H }, mapa, comecar, mensagem, resolver, tick, tropas, limpar };
