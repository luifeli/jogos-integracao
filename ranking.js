// Ranking de cada jogo: a melhor pontuação de cada nome, guardada num arquivo JSON.
// No Render grátis o disco é apagado a cada novo deploy ou descanso; para guardar de verdade, aponte DADOS_DIR para um disco.
const fs = require('fs');
const path = require('path');

const ARQUIVO = path.join(process.env.DADOS_DIR || __dirname, 'ranking.json'), MAX = 10;
let dados = {};
try { dados = JSON.parse(fs.readFileSync(ARQUIVO, 'utf8')); } catch {}

const top = (jogo, n = MAX) => (dados[jogo] || []).slice(0, n);

// guarda o melhor resultado do nome; devolve a posição no top (0 = fora do top) e se melhorou o próprio recorde
function registrar(jogo, nome, pontos) {
  nome = String(nome).slice(0, 14);
  const lista = dados[jogo] ||= [];
  const atual = lista.find(r => r.nome.toLowerCase() === nome.toLowerCase());
  const melhorou = !atual || pontos > atual.pontos;
  if (atual) { if (melhorou) Object.assign(atual, { pontos, quando: Date.now() }); }
  else lista.push({ nome, pontos, quando: Date.now() });
  lista.sort((a, b) => b.pontos - a.pontos || a.quando - b.quando);
  dados[jogo] = lista.slice(0, MAX);
  if (melhorou) try { fs.writeFileSync(ARQUIVO, JSON.stringify(dados)); } catch {}
  return { pos: dados[jogo].findIndex(r => r.nome.toLowerCase() === nome.toLowerCase()) + 1, melhorou };
}

const tudo = () => dados;
module.exports = { top, registrar, tudo, ARQUIVO };
