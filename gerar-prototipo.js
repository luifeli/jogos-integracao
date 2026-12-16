// node gerar-prototipo.js — monta prototipo.html: só o Morro Acima, um jogador, sem servidor.
const fs = require('fs');
const path = require('path');
const ler = f => fs.readFileSync(path.join(__dirname, 'public', f), 'utf8');

// finge o servidor dentro da página (mesmas mensagens, um jogador só)
function servidorLocal() {
  const eu = { id: 1, nome: '', cor: '#e6194b', veiculo: 'jipe', pontos: 0, up: {}, creditos: 0 };
  let ouvinte, fixo = '', estado = 'lobby', mapas = [], fase = 0, inicio = 0, limite, proxima, giros = 0, salto = 0, ultima = 0;
  const mandar = m => { const data = JSON.stringify(m); setTimeout(() => ouvinte.onmessage({ data })); };
  const sala = () => mandar({ t: 'sala', codigo: 'SOLO', jogo: 'corrida', fixo, estado, dono: 1, jogadores: [eu] });

  function correr() {
    clearTimeout(proxima); clearTimeout(limite);
    estado = 'correndo'; giros = salto = 0; inicio = Date.now() + 3000;
    limite = setTimeout(() => encerrar(false), 153000);
    sala();
    mandar({ t: 'fase', i: fase, total: mapas.length, mapa: mapas[fase], semente: Math.random() * 2 ** 32 >>> 0, espera: 3000 });
  }

  function encerrar(chegou) {
    if (estado !== 'correndo') return;
    clearTimeout(limite);
    if (chegou) { eu.pontos += 10; eu.creditos += 2; }
    const premios = [];
    if (giros) { eu.creditos++; premios.push(`🌀 Giros: ${giros}`); }
    if (salto) { eu.creditos++; premios.push(`🚀 Salto mais alto: ${salto.toFixed(1)} m`); }
    estado = fase + 1 >= mapas.length ? 'fim' : 'resultado';
    const r = { id: 1, nome: eu.nome, tempo: chegou ? (Date.now() - inicio) / 1000 : null, hora: Date.now() };
    mandar({ t: 'resultado', ranking: [r], premios, oficina: 30 });
    sala();
    if (estado === 'resultado') proxima = setTimeout(() => { fase++; correr(); }, 30000);
  }

  window.WebSocket = class {
    constructor() { ouvinte = this; this.readyState = 1; setTimeout(() => this.onopen()); }
    close() {}
    send(texto) {
      const m = JSON.parse(texto);
      if (m.t === 'criar') { eu.nome = m.nome.trim() || 'Piloto'; mandar({ t: 'oi', id: 1 }); sala(); }
      else if (m.t === 'comecar') { eu.pontos = eu.creditos = 0; eu.up = {}; mapas = m.mapas; fase = 0; correr(); }
      else if (m.t === 'pronto' && estado === 'resultado') { fase++; correr(); }
      else if (m.t === 'fixar' && estado !== 'correndo') { fixo = m.v; if (m.v) eu.veiculo = m.v; sala(); }
      else if (m.t === 'veiculo' && !fixo && estado !== 'correndo') { eu.veiculo = m.v; sala(); }
      else if (m.t === 'up' && eu.creditos > 0 && (eu.up[m.item] || 0) < F.MAX_NIVEL) { eu.creditos--; eu.up[m.item] = (eu.up[m.item] || 0) + 1; sala(); }
      else if (m.t === 'chegou' && Date.now() > inicio) encerrar(true);
      else if (m.t === 'parou') encerrar(false);
      else if (m.t === 'manobra' && Date.now() - ultima > 500) {
        ultima = Date.now();
        const alto = m.altura >= F.SALTO_ALTO ? m.altura : 0;
        giros += m.giros; salto = Math.max(salto, alto);
        eu.pontos += 2 * m.giros + (alto ? 1 : 0);
      }
    }
  };
}

function trocar(texto, velho, novo) {
  if (!texto.includes(velho)) throw new Error('não achei no index.html: ' + velho);
  return texto.replace(velho, () => novo);
}

let html = ler('index.html');
html = trocar(html, '<title>Jogos de Integração</title>', `<title>Morro Acima (protótipo)</title>
<meta name="claude:search" content="Protótipo de jogo 2D de corrida em morros para um jogador. Escolha veículo e fases, faça giros e saltos, e melhore o carro entre as fases. Jogável com teclado ou botões na tela.">`);
html = trocar(html, 'id="convite"', 'id="convite" hidden');
html = trocar(html, 'id="campoBots"', 'id="campoBots" hidden');
html = trocar(html, '<h1>Jogos de Integração</h1>', '<h1>Morro Acima</h1>');
html = trocar(html, 'Escolha um jogo, crie a sala e passe o código para a equipe.', 'Protótipo para um jogador.');
html = trocar(html, 'data-criar="tinta"', 'data-criar="tinta" hidden');
html = trocar(html, 'data-criar="queimada"', 'data-criar="queimada" hidden');
html = trocar(html, '<script src="queimada.js"></script>\n', '');
html = trocar(html, 'data-criar="baloes"', 'data-criar="baloes" hidden');
html = trocar(html, '<script src="baloes.js"></script>\n', '');
html = trocar(html, 'data-criar="robos"', 'data-criar="robos" hidden');
html = trocar(html, 'data-criar="luta"', 'data-criar="luta" hidden');
html = trocar(html, 'data-criar="ar"', 'data-criar="ar" hidden');
html = trocar(html, '<script src="ar.js"></script>\n', '');
html = trocar(html, 'data-criar="macaco"', 'data-criar="macaco" hidden');
html = trocar(html, '<script src="macaco.js"></script>\n', '');
html = trocar(html, '<script src="luta.js"></script>\n', '');
html = trocar(html, '<script src="robos-motor.js"></script>\n', '');
html = trocar(html, '<script src="robos.js"></script>\n', '');
html = trocar(html, 'class="entrar"', 'class="entrar" hidden');
html = trocar(html, 'id="cod" data-dica', 'id="cod" hidden data-dica');
html = trocar(html, '<script src="fisica.js"></script>', `<script>${ler('fisica.js')}</script>\n<script>(${servidorLocal})();</script>`);
html = trocar(html, '<script src="desenho.js"></script>', `<script>${ler('desenho.js')}</script>`);
html = trocar(html, '<script src="som.js"></script>', `<script>${ler('som.js')}</script>`);
html = trocar(html, '<script src="paintball.js"></script>\n', '');
html = trocar(html, '<script src="arena.js"></script>', `<script>${ler('arena.js')}</script>`);
html = trocar(html, '<script src="corrida.js"></script>', `<script>${ler('corrida.js')}</script>`);
fs.writeFileSync(path.join(__dirname, 'prototipo.html'), html);
console.log('prototipo.html', (html.length / 1024).toFixed(0) + ' KB');
