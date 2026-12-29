// Geografia da Guerra de Cidades: a ilha (costa irregular) dividida em territórios, um por cidade (o ponto mais perto manda).
// Roda no servidor (quem é vizinho de quem) e no navegador (desenhar o mesmo mapa), então os dois sempre concordam.
(function () {
  const W = 800, H = 560, PASSO = 2, GW = W / PASSO, GH = H / PASSO, MIN_FRONTEIRA = 5;
  // a costa se repete a cada volta de 2π/n: nenhum jogador fica com um litoral melhor que o do outro
  const costa = (ang, n) => 252 + 11 * Math.sin(n * ang * 2 + 1.3) + 8 * Math.sin(n * ang * 3 + .4) + 5 * Math.sin(n * ang * 5 + 2.1);

  function regioes(cs, n) {
    const grade = new Int16Array(GW * GH).fill(-1);
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const px = x * PASSO + 1, py = y * PASSO + 1, dx = px - W / 2, dy = py - H / 2;
      if (Math.hypot(dx, dy) > costa(Math.atan2(dy, dx), n)) continue;
      let m = -1, d = 1e9;
      for (let i = 0; i < cs.length; i++) { const dd = (px - cs[i].x) ** 2 + (py - cs[i].y) ** 2; if (dd < d) { d = dd; m = i; } }
      grade[y * GW + x] = m;
    }
    const toca = new Map();
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const a = grade[y * GW + x]; if (a < 0) continue;
      for (const b of [x + 1 < GW ? grade[y * GW + x + 1] : -1, y + 1 < GH ? grade[(y + 1) * GW + x] : -1]) {
        if (b >= 0 && b !== a) { const k = Math.min(a, b) * 1000 + Math.max(a, b); toca.set(k, (toca.get(k) || 0) + 1); }
      }
    }
    const rotas = [...toca].filter(([, c]) => c >= MIN_FRONTEIRA).map(([k]) => [Math.floor(k / 1000), k % 1000]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    return { grade, gw: GW, gh: GH, passo: PASSO, rotas };
  }

  const Terra = { W, H, regioes, costa };
  if (typeof module !== 'undefined') module.exports = Terra;
  else window.Terra = Terra;
})();
