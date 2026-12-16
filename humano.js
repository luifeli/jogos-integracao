// Deixa os bots "humanos". Sem isso eles sabem tudo, miram na hora e nunca bobeiam, mesmo no fácil.
// Cada jogo chama estas funções com um estado `c` (um objeto por bot) e a linha da tabela H do nível dele.
//   reacao  segundos até o bot perceber um alvo novo      giro   quanto a mira consegue girar (rad/s)
//   preve   0..1 quanto ele mira à frente de quem se move alc    fração do alcance que ele aproveita
//   distrai chance por segundo de bobear                  pausa  duração máxima de cada bobeada (s)
//   vel     fração do tempo em que ele de fato anda       rajada [segundos atirando, segundos parado] ou null
//   esquiva chance de notar um ataque vindo
const H = {
  facil:   { reacao: 1.0, giro: 1.5, preve: 0,  alc: .7,  distrai: .35, pausa: 1.3, vel: .6,  rajada: [.5, 1.2], esquiva: .3 },
  medio:   { reacao: .5,  giro: 3.5, preve: .6, alc: .88, distrai: .12, pausa: .8,  vel: .85, rajada: [1, .5],   esquiva: .65 },
  dificil: { reacao: .2,  giro: 9,   preve: 1,  alc: 1,   distrai: .04, pausa: .5,  vel: 1,   rajada: null,      esquiva: .92 },
};
const nivel = p => H[p.nivel] || H.medio;

const dif = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

// a mira gira devagar em direção ao ângulo desejado, em vez de pular para ele
function mirar(c, desejado, dt, giro) {
  if (!Number.isFinite(c.ang)) c.ang = desejado;
  c.ang += Math.max(-giro * dt, Math.min(giro * dt, dif(c.ang, desejado)));
  return c.ang;
}

// true enquanto o bot está bobeando (parado, sem atacar)
function distraido(c, dt, h) {
  if (c.lapso > 0) { c.lapso -= dt; return true; }
  if (Math.random() < dt * h.distrai) { c.lapso = .3 + Math.random() * h.pausa; return true; }
  return false;
}

// só "percebe" o alvo depois de vê-lo por `reacao` segundos; trocar de alvo zera a conta
function percebe(c, id, dt, reacao) {
  if (c.alvoId !== id) { c.alvoId = id; c.vt = 0; }
  c.vt += dt;
  return c.vt >= reacao;
}
const semAlvo = c => { c.alvoId = null; c.vt = 0; };

// anda só uma parte do tempo (em pulsos curtos), o que reduz a velocidade média
function passo(c, dt, vel) {
  c.ph = ((c.ph || 0) + dt) % .3;
  return c.ph < .3 * vel;
}

// atira em rajadas curtas com pausas, em vez de segurar o gatilho
function rajada(c, dt, r) {
  if (!r) return true;
  c.rt = ((c.rt || 0) + dt) % (r[0] + r[1]);
  return c.rt < r[0];
}

module.exports = { H, nivel, mirar, distraido, percebe, semAlvo, passo, rajada, dif };
