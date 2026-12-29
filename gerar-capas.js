// Gera public/capas/<jogo>.jpg: uma foto de cada jogo rodando com bots (Edge sem janela + CDP).
// uso: node gerar-capas.js [jogo ...]   (sem argumentos faz todos)
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const WebSocket = require('ws');
const espera = ms => new Promise(r => setTimeout(r, ms));
const EDGE = process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORTA = 3471, DEBUG = 9371;
// bots e segundos até a foto; extra = js rodado antes da foto
// luta: acha os dois lutadores (verde e vermelho) lendo os pixels do canvas e devolve o x médio
const FOCO_LUTA = `(() => { const c = document.getElementById('tela'), W = c.width, H = c.height, d = c.getContext('2d').getImageData(0, 0, W, H).data; let s = 0, n = 0;
  for (let y = H * .4 | 0; y < H; y += 3) for (let x = 0; x < W; x += 3) { const i = (y * W + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2]; if ((g > 170 && r < 90 && b < 110) || (r > 220 && g < 80 && b < 110)) { s += x; n++; } }
  return n ? s / n / W * 1280 : 640; })()`;
// tinta: se o jogador nasceu perto da borda do mapa (fundo escuro na tela), devolve as teclas para entrar no mapa
const SAI_DA_BORDA = `(() => { const c = document.getElementById('tela'), g = c.getContext('2d'), W = c.width, H = c.height;
  const escuro = (x, y) => { const [r, gg, b] = g.getImageData(x, y, 1, 1).data; return r < 40 && gg < 45 && b < 60; };
  const lado = (xs, ys) => xs.some((x, i) => escuro(x, ys[i]));
  return [lado([40, 40, 40], [H * .3, H * .5, H * .7]) && 'd', lado([W - 40, W - 40, W - 40], [H * .3, H * .5, H * .7]) && 'a', lado([W * .4, W * .5, W * .6], [40, 40, 40]) && 's', lado([W * .4, W * .5, W * .6], [H - 40, H - 40, H - 40]) && 'w'].filter(Boolean); })()`;

const JOGOS = {
  tinta: { bots: 5, s: 19, nivel: 'facil', mover: SAI_DA_BORDA }, queimada: { bots: 4, s: 22 }, baloes: { bots: 3, s: 12 }, luta: { bots: 1, s: 6, clip: [0, 200, 420], foco: FOCO_LUTA, depois: "dispatchEvent(new KeyboardEvent('keydown', { key: 'h', code: 'KeyH' }))" },
  ar: { bots: 3, s: 14 }, barco: { bots: 5, s: 35, antes: 'window.CAPA = 1' }, guerra: { bots: 3, s: 36, antes: 'window.CAPA = 1' }, pernilongo: { bots: 5, s: 14, antes: 'window.CAPA = 1' }, mundo: { bots: 5, s: 8 }, macaco: { bots: 3, s: 45, antes: 'window.CAPA = 1' }, robos: { bots: 3, s: 10, antes: "setTimeout(() => $('roboPronto').click(), 2500)", s2: 14 },
  canhao: { bots: 4, s: 12 },
  corrida: { bots: 3, s: 5, tecla: 'd', s2: 6, x: 230 },
};
(async () => {
  const alvo = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(JOGOS);
  const srv = spawn(process.execPath, ['server.js'], { cwd: __dirname, env: { ...process.env, PORT: PORTA }, stdio: 'ignore' });
  await espera(800);
  const perfil = path.join(os.tmpdir(), 'capas-' + Date.now());
  const edge = spawn(EDGE, ['--headless', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-first-run', `--remote-debugging-port=${DEBUG}`, `--user-data-dir=${perfil}`, '--window-size=1280,720', 'about:blank'], { stdio: 'ignore' });
  let pagina; for (let i = 0; i < 100 && !pagina; i++) { await espera(300); try { pagina = (await (await fetch(`http://127.0.0.1:${DEBUG}/json`)).json()).find(p => p.type === 'page'); } catch {} }
  const ws = new WebSocket(pagina.webSocketDebuggerUrl); await new Promise(r => ws.on('open', r));
  let n = 0; const cdp = (method, params) => new Promise(r => { const id = ++n; const f = d => { const m = JSON.parse(d); if (m.id === id) { ws.off('message', f); r(m.result); } }; ws.on('message', f); ws.send(JSON.stringify({ id, method, params })); });
  const rodar = e => cdp('Runtime.evaluate', { expression: e, returnByValue: true });
  await cdp('Runtime.enable', {});
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  for (const j of alvo) {
    const c = JOGOS[j];
    await cdp('Page.navigate', { url: `http://localhost:${PORTA}/` }); await espera(1500);
    await rodar(`$('nome').value='Ana'; document.querySelector('[data-criar=${j}]').click()`); await espera(700);
    if (c.antes) await rodar(c.antes);
    await rodar(`$('bots').value='${c.bots}'; ${c.nivel ? `$('nivel').value='${c.nivel}';` : ''} $('comecar').click()`);
    await espera(c.s * 1000);
    if (c.tecla) { // segura o acelerador para o carro aparecer em movimento
      await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: c.tecla, code: 'Key' + c.tecla.toUpperCase(), windowsVirtualKeyCode: c.tecla.toUpperCase().charCodeAt(0) });
      await espera(c.s2 * 1000);
    } else if (c.s2) await espera(c.s2 * 1000);
    if (c.mover) { // anda uns segundos para longe da borda
      const teclas = (await rodar(c.mover)).result.value || []; console.log('teclas', j, teclas);
      const ev = (type, k) => cdp('Input.dispatchKeyEvent', { type, key: k, code: 'Key' + k.toUpperCase(), windowsVirtualKeyCode: k.toUpperCase().charCodeAt(0) });
      for (const k of teclas) await ev('keyDown', k);
      await espera(3500);
      for (const k of teclas) await ev('keyUp', k);
      await espera(500);
    }
    if (c.depois) await rodar(c.depois);
    await rodar(`document.getElementById('barra').style.display = 'none'`);
    // capa vertical 3:4 (como os cartões do site), no centro da tela, em 2x
    if (c.foco) { const x = (await rodar(c.foco)).result.value; c.clip[0] = Math.max(0, Math.min(1280 - c.clip[2], x - c.clip[2] / 2)); console.log('foco', j, Math.round(x)); }
    const foto = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 86, clip: c.clip ? { x: c.clip[0], y: c.clip[1], width: c.clip[2], height: c.clip[2] * 4 / 3, scale: 1080 / c.clip[2] } : { x: c.x ?? 370, y: 0, width: 540, height: 720, scale: 2 } });
    fs.writeFileSync(path.join(__dirname, 'public', 'capas', j + '.jpg'), Buffer.from(foto.data, 'base64'));
    if (c.tecla) await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: c.tecla, code: 'Key' + c.tecla.toUpperCase(), windowsVirtualKeyCode: c.tecla.toUpperCase().charCodeAt(0) });
    console.log('capa', j);
  }
  await cdp('Browser.close'); srv.kill(); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
