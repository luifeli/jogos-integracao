// Base 3D compartilhada (three.js, carregado só quando um jogo em 3D abre): renderizador com qualidade automática,
// caixas fundidas (1 desenho para o cenário todo), câmera/projeção e bonecos. Mundo: x do jogo = X, y do jogo = Z, altura = Y.
(() => {
  const M3 = window.M3 = {};
  M3.celular = !!window.matchMedia?.('(pointer: coarse)').matches;
  M3.carregar = () => window.THREE ? Promise.resolve() : (M3.p ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'three.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); }));
  const mats = {}, geos = {};
  M3.mat = c => mats[c] || (mats[c] = new THREE.MeshLambertMaterial({ color: c }));
  M3.basico = (c, o = {}) => new THREE.MeshBasicMaterial({ color: c, ...o });
  M3.G = (k, f) => geos[k] || (geos[k] = f());

  // nível 0: bonito; 1: pixel normal e sombra menor; 2: sem sombra; 3: sem sombra e imagem em 3/4 da resolução. Cai sozinho se o aparelho não aguentar.
  M3.nivel = (R, n) => {
    R.nivel = n; const sol = R.sol;
    R.ren.setPixelRatio(n === 0 ? Math.min(devicePixelRatio || 1, 1.5) : n === 3 ? .75 : 1);
    sol.castShadow = n < 2; const t = n === 0 ? 2048 : 1024;
    if (sol.shadow.mapSize.x !== t) { sol.shadow.mapSize.set(t, t); if (sol.shadow.map) { sol.shadow.map.dispose(); sol.shadow.map = null; } }
    R.tam = '';
  };
  // cx,cz: centro do mundo; sw,sd: meia largura/profundidade coberta pela sombra
  M3.criar = (tela, { fundo = '#0f2415', cx = 450, cz = 300, sw = 560, sd = 420, fov = 48 } = {}) => {
    const canvas = document.createElement('canvas'); canvas.style.cssText = `position:fixed;inset:0;width:100%;height:100%;display:none;background:${fundo}`;
    tela.before(canvas);
    const ren = new THREE.WebGLRenderer({ canvas, antialias: !M3.celular && (devicePixelRatio || 1) <= 1.25, powerPreference: 'high-performance' });
    ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFShadowMap;
    const cena = new THREE.Scene(); cena.background = new THREE.Color(fundo);
    const cam = new THREE.PerspectiveCamera(fov, 1, 10, 4000);
    const sol = new THREE.DirectionalLight('#fff0d0', .7); sol.position.set(cx - 250, 560, cz - 220); sol.target.position.set(cx, 0, cz + 40);
    const sc = sol.shadow.camera; sc.left = -sw; sc.right = sw; sc.top = sd; sc.bottom = -sd; sc.near = 50; sc.far = 1500; sol.shadow.bias = -.0008;
    cena.add(new THREE.HemisphereLight('#fff3dd', '#5a4632', .62), sol, sol.target);
    const R = { canvas, ren, cena, cam, sol, tela, v3: new THREE.Vector3(), ray: new THREE.Raycaster(), plano: new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), tam: '', acc: 0, n: 0, espera: 20, janela: 30 };
    M3.nivel(R, M3.celular ? 1 : 0); return R;
  };
  // chamar uma vez por quadro, antes de posicionar a câmera: ajusta o tamanho e baixa a qualidade se o quadro demorar
  M3.quadro = (R, dt) => {
    const tela = R.tela, cw = tela.width, ch = tela.height;
    if (R.tam !== cw + 'x' + ch) { R.tam = cw + 'x' + ch; R.ren.setSize(cw, ch, false); R.cam.aspect = cw / ch; R.cam.updateProjectionMatrix(); }
    if (R.espera > 0) { R.espera--; return; } // ignora os primeiros quadros (carregar texturas e shaders)
    R.acc += dt; if (++R.n >= R.janela) { // média acima de 22 ms (menos de ~45 fps) desce um nível; acima de 42 ms desce dois
      const m = R.acc / R.n; if (m > .022 && R.nivel < 3) { M3.nivel(R, Math.min(3, R.nivel + (m > .042 ? 2 : 1))); R.espera = 10; }
      R.acc = R.n = 0; R.janela = 60;
    }
  };
  M3.proj = (R, x, h, z) => { const v = R.v3.set(x, h, z).project(R.cam); return [(v.x * .5 + .5) * R.tela.width, (-v.y * .5 + .5) * R.tela.height, v.z]; };
  M3.chao = (R, px, py) => { // ponto do chão [x, y do jogo] sob o pixel
    R.ray.setFromCamera({ x: px / R.tela.width * 2 - 1, y: -(py / R.tela.height) * 2 + 1 }, R.cam);
    const p = R.ray.ray.intersectPlane(R.plano, R.v3); return p ? [p.x, p.z] : null;
  };
  M3.anel = (R, g, x, z, r) => { // círculo no chão vira elipse na tela
    const c = M3.proj(R, x, 0, z), a = M3.proj(R, x + r, 0, z), b = M3.proj(R, x, 0, z + r);
    g.beginPath(); g.ellipse(c[0], c[1], Math.abs(a[0] - c[0]) || 1, Math.abs(b[1] - c[1]) || 1, 0, 0, 7);
  };
  // pixels por unidade do mundo na tela (para dimensionar marcas)
  M3.escala = (R, x, z) => Math.max(.3, Math.abs(M3.proj(R, x + 10, 0, z)[0] - M3.proj(R, x, 0, z)[0]) / 10);

  // junta todas as caixas num só objeto (uma cor por vértice): cenário inteiro em 1 desenho
  // caixa: { x, y, z (centro), w, h, d, cor, topo? }
  M3.fundir = (cena, caixas, { sombra = true, ao = false } = {}) => {
    const pos = [], nor = [], col = [], idx = []; let off = 0;
    for (const c of caixas) {
      const g = new THREE.BoxGeometry(c.w, c.h, c.d), p = g.attributes.position, n = g.attributes.normal, lado = new THREE.Color(c.cor), topo = new THREE.Color(c.topo || c.cor);
      for (let i = 0; i < p.count; i++) { pos.push(p.getX(i) + c.x, p.getY(i) + c.y, p.getZ(i) + c.z); nor.push(n.getX(i), n.getY(i), n.getZ(i)); const k = n.getY(i) > .5 ? topo : lado; const f = ao && n.getY(i) < .5 && p.getY(i) < 0 ? .7 : 1; col.push(k.r * f, k.g * f, k.b * f); } // ao: base mais escura = volume
      for (const i of g.index.array) idx.push(i + off); off += p.count; g.dispose();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true })); m.castShadow = sombra; m.receiveShadow = true; cena.add(m); return m;
  };

  // ---------- boneco ----------
  // o: { camisa, calca, pele, cabelo, longo, acess (1 óculos, 2 chapéu, 3 bolsa), chapeu (cor) }. Cores em '#rrggbb'.
  M3.boneco = o => {
    const { mat, G } = M3, pele = mat(o.pele), cam = mat(o.camisa), cab = mat(o.cabelo), calca = mat(o.calca), preto = mat('#1b1b1b'), branco = mat('#ffffff');
    const raiz = new THREE.Group(), corpo = new THREE.Group(); raiz.add(corpo);
    const add = (pai, geom, m, x, y, z, sombra = false) => { const q = new THREE.Mesh(geom, m); q.position.set(x, y, z); q.castShadow = sombra; pai.add(q); return q; };
    const perna = x => { const p = new THREE.Group(); p.position.set(x, 17, 0); corpo.add(p); add(p, G('perna', () => new THREE.BoxGeometry(5.4, 16, 5.6).translate(0, -8, 0)), calca, 0, 0, 0, true); add(p, G('sapato', () => new THREE.BoxGeometry(6, 3.2, 9)), mat('#1e1e26'), 0, -15.4, 1.4); return p; };
    const braco = x => { const p = new THREE.Group(); p.position.set(x, 33, 0); corpo.add(p); add(p, G('braco', () => new THREE.CapsuleGeometry(2.3, 8, 3, 8).translate(0, -5.5, 0)), cam, 0, 0, 0); add(p, G('mao', () => new THREE.SphereGeometry(2.4, 8, 6)), pele, 0, -12, 0); return p; };
    const P = { perE: perna(-3.3), perD: perna(3.3), braE: braco(-8.6), braD: braco(8.6), corpo, raiz, ang: 0 };
    add(corpo, G('tronco', () => new THREE.CapsuleGeometry(6, 9, 4, 12)), cam, 0, 26, 0, true).scale.set(1.2, 1, .86);
    add(corpo, G('pescoco', () => new THREE.CylinderGeometry(2, 2.2, 3, 8)), pele, 0, 36.5, 0);
    const cb = new THREE.Group(); cb.position.y = 41; corpo.add(cb); P.cabeca = cb;
    add(cb, G('cabeca', () => new THREE.SphereGeometry(7.2, 18, 14)), pele, 0, 0, 0, true);
    add(cb, G('cabelo', () => new THREE.SphereGeometry(7.7, 18, 12, 0, Math.PI * 2, 0, Math.PI * .55)), cab, 0, .3, -.5).rotation.x = -.35;
    if (o.longo) add(cb, G('longo', () => new THREE.BoxGeometry(14.6, 15, 4.6)), cab, 0, -4, -5);
    [-2.9, 2.9].forEach(x => { add(cb, G('olho', () => new THREE.SphereGeometry(1.7, 8, 6)), branco, x, .5, 6.1); add(cb, G('pupila', () => new THREE.SphereGeometry(.95, 8, 6)), preto, x, .5, 7.5); add(cb, G('orelha', () => new THREE.SphereGeometry(1.6, 6, 5)), pele, x * 2.5, 0, 0); });
    add(cb, G('boca', () => new THREE.BoxGeometry(3.4, .8, .8)), mat('#a3453b'), 0, -3.9, 6.8);
    if (o.acess === 1) [-2.9, 2.9].forEach(x => add(cb, G('oculos', () => new THREE.TorusGeometry(2.3, .35, 6, 14)), preto, x, .5, 7.3));
    if (o.acess === 2) { const hc = mat(o.chapeu || '#b23a48'); add(cb, G('aba', () => new THREE.CylinderGeometry(10.5, 10.5, 1.2, 16)), hc, 0, 5, 0); add(cb, G('copa', () => new THREE.CylinderGeometry(5.8, 6.4, 5.5, 14)), hc, 0, 8, 0); }
    if (o.acess === 3) add(corpo, G('bolsa', () => new THREE.BoxGeometry(5, 8, 9)), mat('#8a5a30'), -10, 20, 1);
    return P;
  };
  // anda: s = { mov, ph, fx, fy } (direção suavizada); gira o boneco para onde anda. t = tempo em segundos.
  M3.andar = (P, x, z, s, dt, t, i = 0) => {
    P.raiz.position.set(x, 0, z);
    if (s.mov && Math.hypot(s.fx, s.fy) > .05) { let d = Math.atan2(s.fx, s.fy) - P.ang; d = Math.atan2(Math.sin(d), Math.cos(d)); P.ang += d * Math.min(1, dt * 12); }
    P.raiz.rotation.y = P.ang;
    const sw = s.mov ? Math.sin(s.ph) : 0;
    P.perE.rotation.x = sw * .75; P.perD.rotation.x = -sw * .75; P.braE.rotation.x = -sw * .7; P.braD.rotation.x = sw * .7; P.braE.rotation.z = .08; P.braD.rotation.z = -.08;
    P.corpo.position.y = s.mov ? Math.abs(sw) * 1.4 : Math.sin(t * 2 + i) * .25; P.cabeca.rotation.y = s.mov ? 0 : Math.sin(t * .8 + i * 2) * .25;
  };
  // gira suave um ângulo até o alvo (radianos)
  M3.virar = (a, alvo, k) => { let d = alvo - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * Math.min(1, k); };
})();
