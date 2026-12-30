import * as THREE from 'three';

/*
 * Moldes de caixas. Cada molde é uma lista de painéis planos em centímetros (x para a direita, y para baixo),
 * ligados por vincos. O lado impresso é o que se vê no molde aberto.
 *   pts     contorno do painel            parent  painel onde ele está preso
 *   edge    vinco [p, q]                  ang     graus que dobra para dentro (negativo: para fora)
 *   t       parte da montagem [de, até]   flap    aba de colar ou de encaixe, fica por dentro
 *   face    lado que recebe arte: nome, centro, espaço útil e giro
 */
const R = Math.PI / 180, TAB = 1.2;
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const mid = pts => pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
/** Aba em trapézio a partir do vinco p-q, para o lado oposto ao painel que a segura. */
function tab(p, q, depth, away, inset = .35) {
  const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); let n = [-dy / l, dx / l]; const c = mid(away);
  if ((c[0] - p[0]) * n[0] + (c[1] - p[1]) * n[1] > 0) n = [-n[0], -n[1]];
  const i = Math.min(inset, l * .3), u = [dx / l * i, dy / l * i];
  return [p, q, [q[0] + n[0] * depth - u[0], q[1] + n[1] * depth - u[1]], [p[0] + n[0] * depth + u[0], p[1] + n[1] * depth + u[1]]];
}
const face = (n, x, y, w, h, r = 0) => ({n, c: [x + w / 2, y + h / 2], w, h, r});
const arc = (cx, cy, r, a, b, n = 8) => Array.from({length: n + 1}, (_, i) => { const t = (a + (b - a) * i / n) * R; return [cx + Math.cos(t) * r, cy + Math.sin(t) * r]; });
const slot = (x, y, w, h, r) => [...arc(x + r, y + r, r, 180, 270), ...arc(x + w - r, y + r, r, 270, 360), ...arc(x + w - r, y + h - r, r, 0, 90), ...arc(x + r, y + h - r, r, 90, 180)];
const hole = (x, y, r) => arc(x, y, r, 0, 337.5, 15);

/** Quatro lados em volta e a aba de colar. */
function tube(w, d, h, t = [0, .4]) {
  const P = [], add = (id, pts, o) => { const p = {id, pts, ...o}; P.push(p); return p; };
  const F = add('frente', rect(0, 0, w, h), {face: face('Frente', 0, 0, w, h)});
  const L = add('lado1', rect(-d, 0, d, h), {parent: 'frente', edge: [[0, 0], [0, h]], ang: 90, t, face: face('Lado esquerdo', -d, 0, d, h)});
  const D = add('lado2', rect(w, 0, d, h), {parent: 'frente', edge: [[w, 0], [w, h]], ang: 90, t, face: face('Lado direito', w, 0, d, h)});
  const T = add('tras', rect(w + d, 0, w, h), {parent: 'lado2', edge: [[w + d, 0], [w + d, h]], ang: 90, t, face: face('Trás', w + d, 0, w, h)});
  add('cola', tab([2 * w + d, 0], [2 * w + d, h], TAB, T.pts), {parent: 'tras', edge: [[2 * w + d, 0], [2 * w + d, h]], ang: 91, t: [0, .3], flap: true});
  return {P, add, F, L, D, T};
}
function bottom({add, L, D}, w, d, h, t = [.42, .6]) {
  const k = Math.min(d, w / 2) * .8;
  add('aba1', tab([-d, h], [0, h], k, L.pts, .5), {parent: 'lado1', edge: [[-d, h], [0, h]], ang: 91, t, flap: true});
  add('aba2', tab([w, h], [w + d, h], k, D.pts, .5), {parent: 'lado2', edge: [[w, h], [w + d, h]], ang: 91, t, flap: true});
  const B = add('fundo', rect(0, h, w, d), {parent: 'frente', edge: [[0, h], [w, h]], ang: 90, t: [t[0] + .08, t[1] + .1], face: face('Fundo', 0, h, w, d)});
  add('encaixe', tab([0, h + d], [w, h + d], TAB, B.pts, .5), {parent: 'fundo', edge: [[0, h + d], [w, h + d]], ang: 91, t: [t[0], t[1] + .05], flap: true});
}

/** Fundo no meio, quatro paredes em cruz e abas de colar nos cantos. e: quanto cada parede entra em cima. */
function cruz(w, d, h, e) {
  const P = [], add = (id, pts, o) => { const p = {id, pts, ...o}; P.push(p); return p; }, sl = Math.hypot(h, e), lean = Math.atan2(e, h) / R, y1 = sl + d, y2 = y1 + sl, T = w - 2 * e, a = 90 + lean, turn = Math.acos(e * e / (sl * sl)) / R;
  add('frente', [[e, 0], [w - e, 0], [w, sl], [0, sl]], {face: face('Frente', e, 0, T, sl)});
  add('fundo', rect(0, sl, w, d), {parent: 'frente', edge: [[0, sl], [w, sl]], ang: a, t: [0, .4], face: face('Fundo', 0, sl, w, d)});
  add('tras', [[0, y1], [w, y1], [w - e, y2], [e, y2]], {parent: 'fundo', edge: [[0, y1], [w, y1]], ang: a, t: [.08, .45], face: {...face('Trás', e, y1, T, sl), r: 180}});
  for (const [id, n, x, s, r] of [['lado1', 'Lado esquerdo', 0, -1, -90], ['lado2', 'Lado direito', w, 1, 90]]) {
    const q = add(id, [[x, sl], [x, y1], [x + s * sl, y1 - e], [x + s * sl, sl + e]], {parent: 'fundo', edge: [[x, sl], [x, y1]], ang: a, t: [.16, .52], face: {n, c: [x + s * sl / 2, sl + d / 2], w: d - 2 * e, h: sl, r}});
    for (const [i, p, u] of [['a', [x, sl], [x + s * sl, sl + e]], ['b', [x, y1], [x + s * sl, y1 - e]]]) add('canto-' + id + i, tab(p, u, Math.min(1.1, d * .3), q.pts, .4), {parent: id, edge: [p, u], ang: turn + 1, t: [.02, .3], flap: true}); }
  const co = Math.cos(lean * R), si = Math.sin(lean * R);
  return {P, add, sl, y2, lean, up: (x, y, z) => [x, y * co - z * si, y * si + z * co], tampa: (tw, td, ang, t) => add('tampa', rect(e, y2, tw, td), {parent: 'tras', edge: [[e, y2], [e + tw, y2]], ang: 180 - ang, t, face: face('Tampa', e, y2, tw, td)})};
}

/** Curva para fora entre p e q (à direita de quem anda de p para q fica o papel). */
const gomo = (p, q, s = .3) => { const dx = q[0] - p[0], dy = q[1] - p[1], N = 10; return Array.from({length: N + 1}, (_, i) => { const t = i / N, b = Math.sin(t * Math.PI) * s; return [p[0] + dx * t + dy * b, p[1] + dy * t - dx * b]; }); };
const gomos = (l, s) => l.slice(1).flatMap((q, i) => gomo(l[i], q, s).slice(i ? 1 : 0));

/** Corpo que abre para cima na frente e fecha em bico nos lados. */
function bico(w, d, h) {
  // A boca é uma linha reta: a frente abre para cima e os lados fecham em bico, por isso W = w + d.
  const W = w + d, s = Math.hypot(h, d / 2), lean = Math.atan2(d / 2, h) / R, side = Math.acos(-(d * d / 4) / (s * s)) / R, P = [], add = (id, pts, o) => { const p = {id, pts, ...o}; P.push(p); return p; };
  const lado = (id, x, n, o) => add(id, [[x, 0], [x + d / 2, s], [x - d / 2, s]], {...o, face: {n, c: [x, s * .74], w: d * .6, h: s * .42, r: 0}}), frente = (id, x, n, o) => add(id, [[x, 0], [x + W, 0], [x + W - d / 2, s], [x + d / 2, s]], {...o, face: face(n, x + d / 2, s * .04, w, s * .92)});
  frente('frente', 0, 'Frente'); const t = [0, .5];
  const L = lado('lado1', 0, 'Lado esquerdo', {parent: 'frente', edge: [[0, 0], [d / 2, s]], ang: side, t}), D = lado('lado2', W, 'Lado direito', {parent: 'frente', edge: [[W, 0], [W - d / 2, s]], ang: side, t});
  frente('tras', W, 'Trás', {parent: 'lado2', edge: [[W, 0], [W + d / 2, s]], ang: side, t});
  add('cola', tab([0, 0], [-d / 2, s], 1, L.pts, .7), {parent: 'lado1', edge: [[0, 0], [-d / 2, s]], ang: side + 1, t: [0, .35], flap: true});
  const k = Math.min(d, w / 2) * .8, b = Math.acos(d / 2 / s) / R;
  add('aba1', tab([-d / 2, s], [d / 2, s], k, L.pts, .5), {parent: 'lado1', edge: [[-d / 2, s], [d / 2, s]], ang: b + 1, t: [.52, .68], flap: true});
  add('aba2', tab([W - d / 2, s], [W + d / 2, s], k, D.pts, .5), {parent: 'lado2', edge: [[W - d / 2, s], [W + d / 2, s]], ang: b + 1, t: [.52, .68], flap: true});
  const B = add('fundo', rect(d / 2, s, w, d), {parent: 'frente', edge: [[d / 2, s], [d / 2 + w, s]], ang: 90 + lean, t: [.62, .82], face: face('Fundo', d / 2, s, w, d)});
  add('encaixe', tab([d / 2, s + d], [d / 2 + w, s + d], TAB, B.pts, .5), {parent: 'fundo', edge: [[d / 2, s + d], [d / 2 + w, s + d]], ang: 91 + lean, t: [.55, .72], flap: true});
  return {P, add, W, s, lean};
}

/** Copo quadrado que abre para cima, com o molde em leque. */
function leque(w, h, abre, borda) {
  const W = w * abre, e = (W - w) / 2, sl = Math.hypot(h, e), a = 2 * Math.asin(e / Math.hypot(e, sl)), rb = w / 2 / Math.sin(a / 2), rt = W / 2 / Math.sin(a / 2), turn = Math.acos(e * e / (sl * sl)) / R, lean = Math.atan2(e, h) / R, P = [], at = (i, r) => [Math.sin(i * a) * r, -Math.cos(i * a) * r];
  const names = ['Lado esquerdo', 'Frente', 'Lado direito', 'Trás'], ids = ['lado1', 'frente', 'lado2', 'tras'];
  ids.forEach((id, i) => { const c = i - 1, p = at(c - .5, rt), q = at(c + .5, rt), p1 = at(c - .5, rb), q1 = at(c + .5, rb), g = c * a / R, u = [(q[0] - p[0]) / W, (q[1] - p[1]) / W], o = W / 6, m = (rb + rt) / 2 * Math.cos(a / 2);
    const topo = borda ? borda(p, u, W) : [p, q];
    const fp = {id, pts: [...topo, q1, p1], face: {n: names[i], c: at(c, m), w: w * .95, h: sl * .9, r: g}};
    if (i !== 1) Object.assign(fp, {parent: i ? ids[i - 1] : 'frente', edge: i ? [p, p1] : [q, q1], ang: turn, t: [0, .55]}); P.push(fp);
    if (i !== 1) P.push({id: 'aba' + i, pts: tab(p1, q1, 1.4, [p, q, q1, p1], .5), parent: id, edge: [p1, q1], ang: 90 - lean + 1, t: [.55, .75], flap: true}); });
  const p = at(-.5, rb), q = at(.5, rb); P.push({id: 'fundo', pts: rect(p[0], p[1], w, w), parent: 'frente', edge: [p, q], ang: 90 - lean, t: [.66, .95], face: face('Fundo', p[0], p[1], w, w)});
  const f = at(2.5, rt), f1 = at(2.5, rb); P.push({id: 'cola', pts: tab(f, f1, 1, P.find(p => p.id === 'tras').pts, .4), parent: 'tras', edge: [f, f1], ang: turn + 1, t: [0, .4], flap: true});
  P.sort((x, y) => (x.id !== 'frente') - (y.id !== 'frente')); return {P, W, lean, at, a, rt, ids, pose: [lean, 0]};
}

export const BOXES = {
  maleta: {n: 'Maletinha com alça', dims: [7, 4.5, 8], make(w, d, h) {
    const x = tube(w, d, h); bottom(x, w, d, h);
    const hw = w * .82, hh = Math.min(3.4, w * .5), g = hh * .32, r = hh * .35;
    for (const [id, x0] of [['frente', 0], ['tras', w + d]]) { const a = x0 + (w - hw) / 2;
      x.add('alca-' + id, [[a - .4, 0], [a, -.5], ...arc(a + r, -hh + r, r, 180, 270), ...arc(a + hw - r, -hh + r, r, 270, 360), [a + hw, -.5], [a + hw + .4, 0]], {parent: id, edge: [[a - .4, 0], [a + hw + .4, 0]], ang: 0, plain: true, holes: [slot(a + g, -hh + g, hw - g * 2, hh - g * 1.7, r * .5)]}); }
    return {P: x.P};
  }},
  milk: {n: 'Caixa milk', dims: [6, 6, 6.5], make(w, d, h) {
    const x = tube(w, d, h), {add} = x; bottom(x, w, d, h, [.36, .5]);
    const hr = d * .52, s = Math.hypot(hr, d / 2), f = 1.6, b = Math.atan2(d / 2, hr) / R, s2 = s * s, open = -Math.acos(-(d * d / 4) / s2) / R, t = [.66, .97], ta = [.62, .9];
    const roof = (id, x0, n) => { add('teto-' + id, rect(x0, -s, w, s), {parent: id, edge: [[x0, 0], [x0 + w, 0]], ang: b - .8, t, face: face(n, x0, -s, w, s)}); add('topo-' + id, rect(x0, -s - f, w, f), {parent: 'teto-' + id, edge: [[x0, -s], [x0 + w, -s]], ang: -(b - .8), t, holes: [hole(x0 + w / 2, -s - f / 2, .22)]}); };
    roof('frente', 0, 'Teto da frente'); roof('tras', w + d, 'Teto de trás');
    // Os lados do teto entram em sanfona: o triângulo do meio vai para dentro e os vizinhos encostam atrás do teto.
    for (const [id, x0] of [['lado1', -d], ['lado2', w]]) add('gomo-' + id, [[x0, 0], [x0 + d, 0], [x0 + d / 2, -s]], {parent: id, edge: [[x0, 0], [x0 + d, 0]], ang: b, t});
    const wing = (id, par, x0, xo, ang) => { // x0: quina do lado preso; xo: outra ponta
      const m = (x0 + xo) / 2, side = par.startsWith('gomo') ? xo : x0;
      const tri = [[side, 0], [side, -s], [m, -s]];
      add(id, tri, {parent: par, edge: par.startsWith('gomo') ? [[side, 0], [m, -s]] : [[side, 0], [side, -s]], ang, t: ta, flap: true, crease: [[[side, 0], [m, -s]]]});
      add(id + 't', [[side, -s], [m, -s], [m, -s - f], [side, -s - f]], {parent: id, edge: [[side, -s], [m, -s]], ang: b - 2, t, flap: true, crease: [[[side, -s], [side, -s - f]]]});
    };
    wing('asa1', 'teto-frente', 0, -d, 179.4); wing('asa2', 'teto-frente', w, w + d, 179.4); wing('asa3', 'teto-tras', w + d, w, 179.4); wing('asa4', 'gomo-lado1', 0, -d, open);
    return {P: x.P};
  }},
  piramide: {n: 'Pirâmide', dims: [6, null, 12], make(b, _, h) {
    const L = Math.sqrt(h * h + b * b / 2), a = 2 * Math.asin(b / 2 / L), sl = Math.sqrt(h * h + b * b / 4), phi = Math.atan2(h, b / 2), turn = Math.acos(Math.cos(phi) ** 2) / R, P = [];
    const at = i => [Math.sin(i * a) * L, Math.cos(i * a) * L], names = ['Lado esquerdo', 'Frente', 'Lado direito', 'Trás'], ids = ['lado1', 'frente', 'lado2', 'tras'], base = 180 - phi / R;
    ids.forEach((id, i) => { const p = at(i - 1.5), q = at(i - .5), m = (i - 1) * a, k = sl * .7, fp = {id, pts: [[0, 0], q, p], face: {n: names[i], c: [Math.sin(m) * k, Math.cos(m) * k], w: b * .7, h: sl * .46, r: -m / R}};
      if (i !== 1) Object.assign(fp, {parent: i ? ids[i - 1] : 'frente', edge: [[0, 0], i ? p : q], ang: turn, t: [0, .55]}); P.push(fp);
      if (i !== 1) P.push({id: 'aba' + i, pts: tab(p, q, 1, fp.pts, .5), parent: id, edge: [p, q], ang: base + 1, t: [.5, .72], flap: true}); });
    const p = at(-.5), q = at(.5); P.push({id: 'fundo', pts: rect(p[0], p[1], b, b), parent: 'frente', edge: [p, q], ang: base, t: [.62, .95], face: face('Fundo', p[0], p[1], b, b)});
    const e = at(2.5), n = [Math.cos(2.5 * a), -Math.sin(2.5 * a)], k = v => [e[0] * v, e[1] * v]; P.push({id: 'cola', pts: [[0, 0], e, [k(.95)[0] + n[0], k(.95)[1] + n[1]], [k(.2)[0] + n[0] * .7, k(.2)[1] + n[1] * .7]], parent: 'tras', edge: [[0, 0], e], ang: turn + 1, t: [0, .4], flap: true});
    P.sort((x, y) => (x.id !== 'frente') - (y.id !== 'frente') || 0);
    return {P, pose: [-(90 - phi / R), 0]};
  }},
  bala: {n: 'Caixa bala', dims: [4, null, 9], make(w, _, h) {
    const x = tube(w, w, h), {add} = x, k = w * .42, s1 = w * .42, w2 = w * .92, s2 = w * .55, a1 = Math.asin((w - k) / 2 / s1) / R, a2 = Math.asin((w2 - k) / 2 / s2) / R;
    for (const [id, x0] of [['lado1', -w], ['frente', 0], ['lado2', w], ['tras', 2 * w]]) for (const [e, y0, s] of [['a', 0, -1], ['b', h, 1]]) { const c = x0 + w / 2, y1 = y0 + s * s1, y2 = y1 + s * s2;
      add('ponta-' + e + id, [[x0, y0], [x0 + w, y0], [c + k / 2, y1], [c - k / 2, y1]], {parent: id, edge: [[x0, y0], [x0 + w, y0]], ang: a1, t: [.5, .8]});
      add('flor-' + e + id, [[c - k / 2, y1], [c + k / 2, y1], [c + w2 / 2, y2], [c - w2 / 2, y2]], {parent: 'ponta-' + e + id, edge: [[c - k / 2, y1], [c + k / 2, y1]], ang: -(a1 + a2), t: [.65, .95]}); }
    for (const p of x.P) if (p.face) p.face.r = p.id === 'tras' ? -90 : 90;
    x.D.face.n = 'Em cima'; x.L.face.n = 'Embaixo'; const ax = Math.sqrt(s1 * s1 - ((w - k) / 2) ** 2);
    for (const p of x.P) if (p.face) [p.face.w, p.face.h] = [p.face.h, p.face.w];
    const ring = y => rect(-k / 2, -k / 2, k, k).map(([a, b]) => [w / 2 + a * 1.08, y, -w / 2 + b * 1.08]);
    return {P: x.P, pose: [0, 90], cords: [{pts: ring(ax), closed: true, r: .16}, {pts: ring(-h - ax), closed: true, r: .16}]};
  }},
  cubo: {n: 'Caixinha com tampa', dims: [5.8, 5.8, 5.8], make(w, d, h) {
    const x = tube(w, d, h), {add, L, D} = x, k = Math.min(d, w / 2) * .8; bottom(x, w, d, h, [.4, .55]); const x0 = w + d;
    add('pala1', tab([-d, 0], [0, 0], k, L.pts, .5), {parent: 'lado1', edge: [[-d, 0], [0, 0]], ang: 91, t: [.62, .76], flap: true});
    add('pala2', tab([w, 0], [w + d, 0], k, D.pts, .5), {parent: 'lado2', edge: [[w, 0], [w + d, 0]], ang: 91, t: [.62, .76], flap: true});
    const T = add('tampa', rect(x0, -d, w, d), {parent: 'tras', edge: [[x0, 0], [x0 + w, 0]], ang: 90, t: [.76, 1], face: face('Tampa', x0, -d, w, d)}); T.face.r = 180;
    add('lingueta', tab([x0, -d], [x0 + w, -d], TAB, T.pts, .5), {parent: 'tampa', edge: [[x0, -d], [x0 + w, -d]], ang: 91, t: [.7, .9], flap: true});
    return {P: x.P};
  }},
  sacola: {n: 'Sacolinha', dims: [9, 4.5, 12], make(w, d, h) {
    const x = tube(w, d, h); bottom(x, w, d, h); const q = w * .25, y = 1; for (const p of [x.F, x.T]) { const a = p.pts[0][0]; p.holes = [hole(a + q, y, .22), hole(a + w - q, y, .22)]; }
    const loop = z => [[q, -y, z], [q * 1.02, 1.6, z], [w * .38, 3.6, z], [w * .5, 4.1, z], [w * .62, 3.6, z], [w - q * 1.02, 1.6, z], [w - q, -y, z]];
    return {P: x.P, cords: [{pts: loop(.03), r: .13}, {pts: loop(-d - .03), r: .13}], extra: 4};
  }},
  casinha: {n: 'Casinha', dims: [6.5, 5.5, 5.5], make(w, d, h) {
    const x = tube(w, d, h), {add, F, T} = x; bottom(x, w, d, h); const hr = w * .5, sl = Math.hypot(w / 2, hr), g = Math.atan2(w / 2, hr) / R;
    for (const p of [F, T]) { const a = p.pts[0][0]; p.pts = [[a, 0], [a + w / 2, -hr], [a + w, 0], [a + w, h], [a, h]]; }
    add('teto1', rect(-d, -sl, d, sl), {parent: 'lado1', edge: [[-d, 0], [0, 0]], ang: g, t: [.8, 1], face: face('Teto esquerdo', -d, -sl, d, sl)});
    const r2 = add('teto2', rect(w, -sl, d, sl), {parent: 'lado2', edge: [[w, 0], [w + d, 0]], ang: g, t: [.66, .86], face: face('Teto direito', w, -sl, d, sl)});
    add('cumeeira', tab([w, -sl], [w + d, -sl], TAB, r2.pts, .4), {parent: 'teto2', edge: [[w, -sl], [w + d, -sl]], ang: 181 - 2 * g, t: [.66, .8], flap: true});
    return {P: x.P};
  }},
  coracao: {n: 'Caixa coração', dims: [4.5, 3.2, 8], make(w, d, h) {
    const {P, add, W, lean} = bico(w, d, h);
    // Coração: dois gomos redondos em cima da frente e de trás, com furos para a fita.
    const r = W / 4, lift = W * .14, hh = lift + r;
    for (const [id, x] of [['frente', 0], ['tras', W]]) add('coracao-' + id, [[x, 0], [x, -lift], ...arc(x + r, -lift, r, 180, 360, 14).slice(1), ...arc(x + 3 * r, -lift, r, 180, 360, 14).slice(1), [x + W, 0]], {parent: id, edge: [[x, 0], [x + W, 0]], ang: -(lean + .8), t: [.7, .92], holes: [hole(x + r, -lift - r * .35, .22), hole(x + 3 * r, -lift - r * .35, .22)]});
    const co = Math.cos(lean * R), si = Math.sin(lean * R), u = lift + r * .35, up = (x, y, z) => [x, y * co - z * si, y * si + z * co], loop = [[r, u, .12], [r * 1.1, hh + .6, .12], [W * .38, hh + 2, .06], [W * .5, hh + 2.5, 0], [W * .62, hh + 2, -.06], [3 * r - r * .1, hh + .6, -.12], [3 * r, u, -.12]].map(p => up(...p));
    return {P, pose: [-lean, 0], cords: [{pts: loop, r: .13}], extra: 2.6};
  }},
  cenario: {n: 'Caixa cenário', dims: [5.4, 3.5, 4.5], make(w, d, h) {
    const x = tube(w, d, h), {add, L, D} = x, k = Math.min(d, w / 2) * .8; bottom(x, w, d, h, [.36, .5]); const x0 = w + d, dl = d - .04, H = w * 1.05, r = w * .46;
    add('pala1', tab([-d, 0], [0, 0], k, L.pts, .5), {parent: 'lado1', edge: [[-d, 0], [0, 0]], ang: 91, t: [.55, .68], flap: true});
    add('pala2', tab([w, 0], [w + d, 0], k, D.pts, .5), {parent: 'lado2', edge: [[w, 0], [w + d, 0]], ang: 91, t: [.55, .68], flap: true});
    add('tampa', rect(0, -dl, w, dl), {parent: 'frente', edge: [[0, 0], [w, 0]], ang: 90, t: [.68, .88], face: face('Tampa', 0, -dl, w, dl)});
    const arco = (a, y) => [[a, y], ...arc(a + r, y - H + r, r, 180, 270, 12), ...arc(a + w - r, y - H + r, r, 270, 360, 12), [a + w, y]];
    // O cenário sai da tampa para a arte ficar virada para a frente; o de trás cola nele e deixa firme.
    add('cenario', arco(0, -dl), {parent: 'tampa', edge: [[0, -dl], [w, -dl]], ang: -90, t: [.78, 1], face: face('Cenário', w * .06, -dl - H * .94, w * .88, H * .9)});
    add('costas', arco(x0, 0), {parent: 'tras', edge: [[x0, 0], [x0 + w, 0]], ang: 0, plain: true, face: face('Costas do cenário', x0 + w * .06, -H * .94, w * .88, H * .9)});
    return {P: x.P};
  }},
  pipoca: {n: 'Caixa pipoca', dims: [4.4, null, 7.5], make: (w, _, h) => leque(w, h, 1.32, (p, u, W) => { const o = W / 6, l = [0, 1, 2].flatMap(j => arc(0, 0, o, 180, 360, 10).slice(j ? 1 : 0).map(([X, Y]) => { const s = o * (2 * j + 1) + X, v = -Y * .75; return [p[0] + u[0] * s + u[1] * v, p[1] + u[1] * s - u[0] * v]; })); l[0] = p; l[l.length - 1] = [p[0] + u[0] * W, p[1] + u[1] * W]; return l; })},
  bombom: {n: 'Bombom com laço', dims: [7, null, 5], make(w, _, h) {
    const e = w * .14, x = cruz(w, w, h, e), T = w - 2 * e, {add, y2, lean, up} = x, A = x.tampa(T, T, 90 + lean, [.6, .86]), m = w / 2, k = .1;
    add('lingueta', tab([e, y2 + T], [e + T, y2 + T], TAB, A.pts, .5), {parent: 'tampa', edge: [[e, y2 + T], [e + T, y2 + T]], ang: 91 - lean, t: [.55, .78], flap: true});
    const volta = [[e - k, k], [-k, -h], [0, -h - .02], [w, -h - .02], [w + k, -h], [w - e + k, k]].map(([X, Y]) => [X, Y, -T / 2]), laco = s => [[m, k, -T / 2], [m + s * 1, k + 1, -T / 2 + .25], [m + s * 1.9, k + .95, -T / 2 + .3], [m + s * 1.8, k + .3, -T / 2 + .3]], ponta = s => [[m, k + .05, -T / 2], [m + s * .7, k + .15, -T / 2 + .9], [m + s * 1.1, k + .05, -T / 2 + 1.9]], v = l => l.map(p => up(...p));
    return {P: x.P, pose: [-lean, 0], cords: [{pts: v(volta), closed: true, r: .13}, {pts: v(laco(-1)), closed: true, r: .13}, {pts: v(laco(1)), closed: true, r: .13}, {pts: v(ponta(-1)), r: .12}, {pts: v(ponta(1)), r: .12}], extra: 1};
  }},
  presente: {n: 'Presente de luxo', dims: [7.5, 5.5, 3.2], make(w, d, h) {
    const x = cruz(w, d, h, 0), {add, y2} = x, D = d + .06, f = h * .62, r = Math.min(1, f * .5); x.tampa(w, D, 90, [.55, .85]);
    // A tampa vem de trás e desce por fora da frente, como nas caixas de ímã.
    add('fecho', [[0, y2 + D], [w, y2 + D], ...arc(w - r, y2 + D + f - r, r, 0, 90), ...arc(r, y2 + D + f - r, r, 90, 180)], {parent: 'tampa', edge: [[0, y2 + D], [w, y2 + D]], ang: 89.4, t: [.78, 1], face: face('Aba da frente', 0, y2 + D, w, f)});
    return {P: x.P, main: ['tampa', 'tras']};
  }},
  trapezio: {n: 'Trapézio com alça', dims: [4.4, 3.4, 7.6], make(w, d, h) {
    const {P, add, W, lean} = bico(w, d, h), v = l => l.map(([x, y]) => [x * W, -y * W]);
    const nuvem = v([[0, 0], [0, .05], [.19, .25], [.35, .32], [.65, .32], [.81, .25], [1, .05], [1, 0]]), furo = v([...arc(.3, -.1, .055, 90, 270).map(([x, y]) => [x, -y]), ...arc(.5, -.155, .1, 180, 360, 12).map(([x, y]) => [x, -y]), ...arc(.7, -.1, .055, -90, 90).map(([x, y]) => [x, -y])]);
    for (const [id, x] of [['frente', 0], ['tras', W]]) { const m = l => l.map(([a, b]) => [a + x, b]); add('alca-' + id, m([nuvem[0], ...gomos(nuvem.slice(1, 7), .3), nuvem[7]]), {parent: id, edge: [[x, 0], [x + W, 0]], ang: -(lean + .6), t: [.7, .92], holes: [m(furo)]}); }
    return {P, pose: [-lean, 0]};
  }},
  lancheira: {n: 'Maleta lancheira', dims: [5.8, 5.2, 5.8], make(w, d, h) {
    // Teto em duas águas com as pontas inclinadas; as abas dos lados encostam nelas e prendem a alça pelo rasgo.
    const x = tube(w, d, h), {add} = x; bottom(x, w, d, h, [.36, .5]); const hr = d * .42, i = w * .12, s = Math.hypot(hr, d / 2), b = Math.atan2(d / 2, hr) / R, ss = Math.hypot(hr, i), bs = Math.atan2(i, hr) / R, W = w - 2 * i, H = Math.min(2.2, w * .37), t = [.58, .84];
    for (const [id, x0, n] of [['frente', 0, 'Teto da frente'], ['tras', w + d, 'Teto de trás']]) { const l = x0 + i, v = ([a, c]) => [l + a * W, -s - c * H], m = l + W / 2;
      add('teto-' + id, [[x0, 0], [x0 + w, 0], [l + W, -s], [l, -s]], {parent: id, edge: [[x0, 0], [x0 + w, 0]], ang: b - .5, t, face: face(n, l, -s, W, s)});
      add('alca-' + id, [[l, -s], ...gomos([[0, .5], [.18, .8], [.39, 1], [.61, 1], [.82, .8], [1, .5]].map(v), .28), [l + W, -s]], {parent: 'teto-' + id, edge: [[l, -s], [l + W, -s]], ang: -(b - .5), t, holes: [[[m - W * .27, -s - H * .16], ...arc(0, 0, 1, 180, 360, 14).map(([a, c]) => [m + a * W * .27, -s - H * .16 + c * H * .5]).slice(1)]]}); }
    const L = ss + H * .62; for (const [id, x0] of [['lado1', -d], ['lado2', w]]) { const v = ([a, c]) => [x0 + a * d, -c * L], m = x0 + d / 2, z = .09;
      add('orelha-' + id, [[x0, 0], ...gomos([[.1, .72], [.33, .97], [.67, .97], [.9, .72]].map(v), .28), [x0 + d, 0]], {parent: id, edge: [[x0, 0], [x0 + d, 0]], ang: bs - 1.6, t: [.82, 1], holes: [rect(m - z, -ss - H * .52, z * 2, H * .54)]}); }
    return {P: x.P};
  }},
  visor: {n: 'Caixa com visor', dims: [6, 3.8, 8.5], make(w, d, h) {
    const x = BOXES.cubo.make(w, d, h), F = x.P.find(p => p.id === 'frente'), g = w * .14, H = h * .56;
    F.holes = [slot(g, g, w - 2 * g, H, w * .12)]; F.face = face('Frente', w * .06, g + H + h * .03, w * .88, h - g - H - h * .06); return x;
  }},
  sushi: {n: 'Caixa sushi', dims: [4.6, null, 5.5], make(w, _, h) {
    const x = leque(w, h, 1.32), {P, W, lean, at, a, rt, ids} = x, nomes = {frente: 'Tampa da frente', tras: 'Tampa de trás'};
    // Quatro abas fecham em cima; a da frente tem a lingueta que entra no rasgo da de trás.
    ids.forEach((id, i) => { const g = (i - 1) * a, M = at(i - 1, rt * Math.cos(a / 2)), v = ([X, V]) => [M[0] + Math.cos(g) * X + Math.sin(g) * V, M[1] + Math.sin(g) * X - Math.cos(g) * V], fr = id === 'frente', tr = id === 'tras', D = W * (fr ? .56 : tr ? .7 : .46), k = W * (fr || tr ? .4 : .32), y = W * .15, e = [[-W / 2, 0], [W / 2, 0]].map(v);
      const l = fr ? arc(0, 0, y, 0, 180, 12).map(([X, V]) => [X, D + V]) : [];
      P.push({id: 'tampa-' + id, pts: [[-W / 2, 0], [W / 2, 0], [W / 2 - .05, W * .1], [k, D], ...l, [-k, D], [-W / 2 + .05, W * .1]].map(v), parent: id, edge: e, ang: 90 + lean + (fr ? 0 : tr ? .9 : 2), t: fr ? [.84, 1] : tr ? [.74, .9] : [.62, .78], ...(fr || tr ? {face: {n: nomes[id], c: v([0, D * .5]), w: W * .7, h: D * .8, r: g / R + (tr ? 180 : 0)}} : {}), ...(tr ? {holes: [[[-y - .1, W - D - .07], [y + .1, W - D - .07], [y + .1, W - D + .07], [-y - .1, W - D + .07]].map(([X, V]) => v([X, W - W * .56 + (V - (W - D))]))]} : {})}); });
    return x;
  }},
  fatia: {n: 'Fatia de bolo', dims: [4.8, 9, 5.5], make(w, l, h) {
    // A frente é o lado de fora do bolo; os dois lados compridos se encontram na ponta.
    const s = Math.hypot(l, w / 2), be = Math.atan2(l, w / 2), P = [], add = (id, pts, o) => { const p = {id, pts, ...o}; P.push(p); return p; }, t = [0, .45], q = 180 - be / R;
    add('frente', rect(0, 0, w, h), {face: face('Frente', 0, 0, w, h)});
    const L = add('lado1', rect(-s, 0, s, h), {parent: 'frente', edge: [[0, 0], [0, h]], ang: q, t, face: face('Lado esquerdo', -s, 0, s, h)});
    add('lado2', rect(w, 0, s, h), {parent: 'frente', edge: [[w, 0], [w, h]], ang: q, t, face: face('Lado direito', w, 0, s, h)});
    add('cola', tab([-s, 0], [-s, h], 1, L.pts), {parent: 'lado1', edge: [[-s, 0], [-s, h]], ang: 2 * be / R + 1, t: [0, .3], flap: true});
    for (const [id, n, y, g, tt] of [['fundo', 'Fundo', h, 1, [.5, .72]], ['tras', 'Tampa', 0, -1, [.76, 1]]]) { const A = [w, y], T = [w + s, y], C = [w + w * Math.cos(be), y + g * w * Math.sin(be)], m = [(A[0] + C[0]) / 2, (A[1] + C[1]) / 2], ux = (T[0] - m[0]) / l, uy = (T[1] - m[1]) / l, tri = [A, T, C];
      add(id, tri, {parent: 'lado2', edge: [A, T], ang: 90, t: tt, face: {n, c: [m[0] + ux * l * .3, m[1] + uy * l * .3], w: w * .62, h: l * .46, r: Math.atan2(ux, -uy) / R}});
      add(id + '-a', tab(A, C, 1.1, tri, .5), {parent: id, edge: [A, C], ang: 91, t: [tt[0] - .08, tt[1] - .12], flap: true}); add(id + '-b', tab(C, T, 1.1, tri, 1.4), {parent: id, edge: [C, T], ang: 91, t: [tt[0] - .08, tt[1] - .12], flap: true}); }
    return {P};
  }},
};

/* ---------- embalagens de caneca ----------
 * Medidas: [largura, fundo, altura, raio embaixo, raio em cima, altura da caneca, ponta da alça, altura do pé da alça].
 * `c` em para(c) são as medidas da caneca. Cada painel tem f = pedaço em que é cortado; os pedaços se colam por emendas.
 * De 0 até `vazia` a caixa monta sem a caneca; daí até 1 a caneca entra e a caixa fecha em volta.
 */
const VAZIA = .62;
const naCaneca = c => [c.rb, c.rt, c.h, c.lado, c.pe], meio = (w, r, lado) => (w - lado - r) / 2 + r;
/** Tira com o fundo no meio, frente para cima e trás para baixo, aberta nos lados. parede(v) devolve os painéis de um lado, com v contado a partir do fundo. */
function tira(w, d, parede) {
  const P = [{id: 'fundo', pts: rect(0, 0, w, d / 2), f: 0}, {id: 'fundo2', pts: rect(0, d / 2, w, d / 2), parent: 'fundo', edge: [[0, d / 2], [w, d / 2]], ang: 0, plain: true, f: 1, em: 'filho'}];
  for (const [suf, v] of [['', ([x, y]) => [x, -y]], ['2', ([x, y]) => [w - x, d + y]]]) for (const p of parede()) {
    const nome = i => i === 'fundo' ? 'fundo' + suf : suf ? {frente: 'tras', teto: 'teto-tras', topo: 'topo-tras'}[i] : i, q = {...p, id: nome(p.id), parent: nome(p.parent), pts: p.pts.map(v), edge: p.edge.map(v), holes: p.holes?.map(h => h.map(v)), f: suf ? 1 : 0};
    if (p.face) q.face = {...p.face, n: suf ? p.face.n.replace('Frente', 'Trás').replace('da frente', 'de trás') : p.face.n, c: v(p.face.c), r: suf ? 180 : 0}; P.push(q); }
  return {P, pose: [90, 0], cabe: [w / 2, -d / 2, 0], partes: true, vazia: VAZIA};
}
/** Suporte em A: a frente e as costas se encontram na alça e a caneca aparece pelo recorte, que segue o corpo dela. */
function suporte(w, d, h, rb, rt, hm, corte) {
  const s = Math.hypot(h, d / 2), co = h / s, si = d / 2 / s, v1 = Math.min((hm + .15) / co, s - 4), N = 26, meia = v => { const y = v * co, r = rb + (rt - rb) * Math.min(1, y / hm) + .12, z = d / 2 - v * si; return r > z ? Math.min(w / 2 - .8, Math.sqrt(r * r - z * z)) : 0; };
  let v0 = .8; while (v0 < v1 - 1 && !meia(v0)) v0 += .02;
  const L = Array.from({length: N + 1}, (_, i) => { const v = v0 + (v1 - v0) * (i / N) ** 2; return [meia(v), v]; }), janela = [...L.map(([a, v]) => [w / 2 + a, v]).reverse(), ...L.map(([a, v]) => [w / 2 - a, v])], {fora, furo, livre} = corte(s);
  return tira(w, d, () => [{id: 'frente', pts: fora, parent: 'fundo', edge: [[0, 0], [w, 0]], ang: 90 + Math.atan2(d / 2, h) / R, t: [0, .5], abre: .36, holes: [janela, furo], face: {n: 'Frente', c: [w / 2, (v1 + livre) / 2], w: w * .9, h: Math.max(1, livre - v1 - .5), r: 0}}]);
}
const coracaoEm = (x, y, l) => Array.from({length: 40}, (_, i) => { const t = i / 40 * Math.PI * 2; return [x + 16 * Math.sin(t) ** 3 / 32 * l, y + (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 32 * l]; });
/** Reparte uma caixa de quatro lados em frente, trás e laterais, para cada pedaço caber na folha. */
function reparte(x, w, h, r, lado, d) {
  const f = {frente: 0, fundo: 0, encaixe: 0, tras: 1, tampa: 1, lingueta: 1, cola: 1, lado1: 2, aba1: 2, pala1: 2, lado2: 3, aba2: 3, pala2: 3}, t = {pala1: [.85, .92], pala2: [.85, .92], tampa: [.88, 1], lingueta: [.86, .95]};
  for (const p of x.P) { if (f[p.id] !== undefined) p.f = f[p.id]; if (t[p.id]) p.t = t[p.id]; if (/^lado/.test(p.id)) p.em = 'pai'; if (p.id === 'tras') p.em = 'filho'; }
  bottomCedo(x.P); return {P: x.P, cabe: [meio(w, r, lado), -h, -d / 2], partes: true, vazia: VAZIA};
}
const bottomCedo = P => { for (const p of P) if (/^(aba|fundo|encaixe)/.test(p.id)) p.t = p.id === 'fundo' ? [.44, .6] : p.id === 'encaixe' ? [.36, .54] : [.36, .5]; };
/** Altura do suporte: a maior que ainda deixa cada metade caber na folha A4. */
const altoA4 = (c, sobra) => { const m = c.r + .65; return Math.min(c.h + sobra, Math.max(c.h + 7.6, Math.sqrt(Math.max(0, (24.05 - m) ** 2 - m * m)))); };
const cheia = c => [c.r + c.lado + .6, 2 * c.r + .5, c.h + .4, ...naCaneca(c)];
Object.assign(BOXES, {
  embsuporte: {n: 'Suporte com alça', caneca: true, dica: 'A caneca encaixa no recorte e a alça dela fica para fora.', para: c => [2 * c.r + 2.3, 2 * c.r + 1.3, altoA4(c, 8.4), ...naCaneca(c)], make(w, d, h, rb, rt, hm) {
    return suporte(w, d, h, rb, rt, hm, s => ({fora: [[0, 0], ...arc(1.5, s - 1.5, 1.5, 180, 90), ...arc(w - 1.5, s - 1.5, 1.5, 90, 0), [w, 0]], furo: slot(w / 2 - 2.7, s - 3, 5.4, 2, .98), livre: s - 3.1}));
  }},
  embcoracao: {n: 'Suporte coração', caneca: true, dica: 'Igual ao suporte com alça, com a parte de cima em coração.', para: c => [2 * c.r + 2.3, 2 * c.r + 1.3, altoA4(c, 8.9), ...naCaneca(c)], make(w, d, h, rb, rt, hm) {
    const q = w / 4; return suporte(w, d, h, rb, rt, hm, s => ({fora: [[0, 0], ...arc(q, s - q, q, 180, 0, 16), ...arc(3 * q, s - q, q, 180, 0, 16).slice(1), [w, 0]], furo: coracaoEm(w / 2, s - q - 1.7, 3.8), livre: s - q - 3.7}));
  }},
  emblaco: {n: 'Janela com laço', caneca: true, dica: 'Fecha com fita nos furos de cima. A alça da caneca fica para fora.', para: c => [2 * c.r + 1.2, 2 * c.r + .4, c.h + .5, ...naCaneca(c)], make(w, d, h) {
    const hr = d * .36, s = Math.hypot(hr, d / 2), b = Math.atan2(d / 2, hr) / R, a = w * .17, y0 = h * .3, y1 = h * .94, q = w / 2 - a, T = h + s, H = 2.3, arco = [[a, y0], [w - a, y0], ...Array.from({length: 25}, (_, i) => { const g = i / 24 * Math.PI; return [w / 2 + Math.cos(g) * q, y1 - q * .55 + Math.sin(g) * q * .55]; })];
    const x = tira(w, d, () => [
      {id: 'frente', pts: rect(0, 0, w, h), parent: 'fundo', edge: [[0, 0], [w, 0]], ang: 90, t: [0, .4], abre: .3, holes: [arco], face: {n: 'Frente', c: [w / 2, h * .15], w: w * .9, h: h * .25, r: 0}},
      {id: 'teto', pts: rect(0, h, w, s), parent: 'frente', edge: [[0, h], [w, h]], ang: b - .3, t: [.2, .56], abre: .95, face: {n: 'Teto da frente', c: [w / 2, h + s / 2], w: w * .9, h: s * .86, r: 0}},
      {id: 'topo', pts: rect(0, T, w, H), parent: 'teto', edge: [[0, T], [w, T]], ang: -(b - .3), t: [.2, .56], abre: .95, holes: [.32, .68].map(k => hole(w * k, T + H * .55, .22))}]);
    const Y = h + hr + H * .55, v = l => l.map(([X, y, z]) => [X, z - d / 2, -y]), m = w / 2, e = w * .18, laco = k => [[m, Y, .3], [m + k * 1.1, Y + .95, .5], [m + k * 2.3, Y + .85, .6], [m + k * 2.2, Y - .15, .6]], ponta = k => [[m, Y, .3], [m + k * .7, Y - .9, .7], [m + k * 1.2, Y - 2.1, 1.5]];
    x.cords = [{pts: v([[m - e, Y, -.2], [m - e, Y, .2], [m, Y, .28], [m + e, Y, .2], [m + e, Y, -.2]]), r: .12}, ...[-1, 1].flatMap(k => [{pts: v(laco(k)), closed: true, r: .12}, {pts: v(ponta(k)), r: .11}])]; return x;
  }},
  embvisor: {n: 'Caixa com visor', caneca: true, dica: 'Fechada, com janela na frente. Cole acetato por dentro.', para: cheia, make(w, d, h, rb, rt, hm, lado) {
    const x = BOXES.cubo.make(w, d, h), F = x.P.find(p => p.id === 'frente'), g = w * .12, H = h * .6; F.holes = [slot(g, g * .8, w - 2 * g, H, 1.2)]; F.face = face('Frente', w * .05, g * .8 + H + .2, w * .9, h - g * .8 - H - .4); return reparte(x, w, h, Math.max(rb, rt), lado, d);
  }},
  embalca: {n: 'Alça para fora', caneca: true, dica: 'Caixa menor: a alça da caneca passa pelo lado aberto.', para: c => [2 * c.r + .5, 2 * c.r + .5, c.h + .4, ...naCaneca(c)], make(w, d, h, rb, rt, hm, lado, pe) {
    const x = BOXES.cubo.make(w, d, h), F = x.P.find(p => p.id === 'frente'), D = x.P.find(p => p.id === 'lado2'), g = w * .16, H = h * .58, k = 1.3, m = w + d / 2, yb = h - Math.max(.8, pe - .5);
    F.holes = [slot(g, g * .7, w - 2 * g, H, 1.1)]; F.face = face('Frente', w * .05, g * .7 + H + .2, w * .9, h - g * .7 - H - .4);
    D.pts = [[w, 0], [m - k, 0], ...arc(m, yb - k, k, 180, 0), [m + k, 0], [w + d, 0], [w + d, h], [w, h]]; delete D.face; x.P = x.P.filter(p => p.id !== 'pala2');
    const o = reparte(x, w, h, Math.max(rb, rt), lado, d); o.cabe[0] = w / 2; return o;
  }},
  embmaleta: {n: 'Maleta com alça', caneca: true, dica: 'As abas dos lados prendem na alça da caixa.', para: cheia, make(w, d, h, rb, rt, hm, lado) {
    const x = BOXES.lancheira.make(w, d, h), o = reparte(x, w, h, Math.max(rb, rt), lado, d);
    for (const p of o.P) { if (/^(teto|alca)-/.test(p.id)) { p.f = p.id.endsWith('frente') ? 0 : 1; p.t = [.84, .97]; } if (/^orelha-/.test(p.id)) { p.f = p.id.endsWith('1') ? 2 : 3; p.t = [.94, 1]; } if (p.id === 'fundo') { p.f = 4; p.em = 'filho'; } if (p.id === 'encaixe') p.f = 4; } return o;
  }},
  embfechada: {n: 'Caixa fechada', caneca: true, dica: 'Toda fechada, com espaço para arte nos seis lados.', para: cheia, make(w, d, h, rb, rt, hm, lado) { return reparte(BOXES.cubo.make(w, d, h), w, h, Math.max(rb, rt), lado, d); }},
});
for (const b of Object.values(BOXES)) if (b.para) b.dims = b.para({r: 4.1, rb: 4.1, rt: 4.1, h: 9.5, lado: 7.6, pe: 1.35});

const cache = new Map();
/** Molde pronto, com o canto de cima à esquerda em 0,0. */
export function net(kind, dims) {
  const key = kind + dims.join(); if (cache.has(key)) return cache.get(key);
  const m = BOXES[kind].make(...dims), all = m.P.flatMap(p => p.pts), x0 = Math.min(...all.map(p => p[0])), y0 = Math.min(...all.map(p => p[1])), mv = ([x, y]) => [x - x0, y - y0];
  const P = m.P.map(p => ({...p, pts: p.pts.map(mv), edge: p.edge?.map(mv), holes: p.holes?.map(h => h.map(mv)), crease: p.crease?.map(c => c.map(mv)), face: p.face && {...p.face, c: mv(p.face.c)}}));
  const n = {P, w: Math.max(...all.map(p => p[0])) - x0, h: Math.max(...all.map(p => p[1])) - y0, pose: m.pose || [0, 0], cords: m.cords || [], main: m.main || ['frente', 'tras'], extra: m.extra || 0, o: [-x0, -y0]};
  n.vazia = m.vazia; n.cabe = m.cabe && [m.cabe[0] - x0, m.cabe[1] + y0, m.cabe[2]]; n.faces = P.filter(p => p.face); n.byId = Object.fromEntries(P.map(p => [p.id, p])); Object.assign(n, outline(P)); if (m.partes) n.partes = pedacos(P);
  if (cache.size > 40) cache.clear(); cache.set(key, n); return n;
}
/** Pedaços cortados à parte. Na divisa entre dois pedaços entra uma aba de colar, com a arte do vizinho por baixo. */
function pedacos(P) {
  const G = []; for (const p of P) (G[p.f] ||= []).push(p);
  const by = Object.fromEntries(P.map(p => [p.id, p])), abas = G.map(() => []);
  for (const p of P) if (p.parent && by[p.parent].f !== p.f) { const dono = p.em === 'pai' ? by[p.parent] : p; abas[dono.f].push({id: 'emenda-' + p.id, pts: tab(...p.edge, 1.3, dono.pts, .4), edge: p.edge, plain: p.plain}); }
  return G.map((g, i) => { const Q = [...g.map(p => (p.parent && by[p.parent].f !== p.f ? {...p, edge: undefined} : p)), ...abas[i]], a = Q.flatMap(p => p.pts), x = Math.min(...a.map(p => p[0])), y = Math.min(...a.map(p => p[1])); return {P: Q, x, y, w: Math.max(...a.map(p => p[0])) - x, h: Math.max(...a.map(p => p[1])) - y, ...outline(Q)}; });
}
/** Separa as linhas de corte (contorno) das linhas de vinco. */
function outline(P) {
  const folds = P.flatMap(p => [...(p.edge && !p.plain ? [p.edge] : []), ...(p.crease || [])]), shared = P.flatMap(p => [...(p.edge ? [p.edge] : []), ...(p.crease || [])]), segs = [];
  for (const p of P) p.pts.forEach((a, i) => {
    const b = p.pts[(i + 1) % p.pts.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < 1e-6) return; let keep = [[0, l]];
    for (const f of shared) { const off = q => Math.abs((q[0] - a[0]) * dy - (q[1] - a[1]) * dx) / l; if (off(f[0]) > 1e-4 || off(f[1]) > 1e-4) continue;
      const u = f.map(q => ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l).sort((x, y) => x - y); keep = keep.flatMap(([s, e]) => [[s, Math.min(e, u[0])], [Math.max(s, u[1]), e]].filter(([x, y]) => y - x > 1e-4)); }
    for (const [s, e] of keep) segs.push([[a[0] + dx * s / l, a[1] + dy * s / l], [a[0] + dx * e / l, a[1] + dy * e / l]]);
  });
  // Emenda os pedaços em linhas contínuas, para a máquina não levantar a lâmina a cada trecho.
  const cuts = [], eq = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 1e-3;
  while (segs.length) { const line = [...segs.pop()]; for (let hit = true; hit;) { hit = false; for (let i = 0; i < segs.length; i++) { const [a, b] = segs[i], e = line[line.length - 1], s = line[0]; if (eq(a, e)) line.push(b); else if (eq(b, e)) line.push(a); else if (eq(b, s)) line.unshift(a); else if (eq(a, s)) line.unshift(b); else continue; segs.splice(i, 1); hit = true; break; } } cuts.push(line); }
  for (const p of P) for (const h of p.holes || []) cuts.push([...h, h[0]]);
  const seen = []; return {cuts, folds: folds.filter(f => !seen.some(g => (eq(f[0], g[0]) && eq(f[1], g[1])) || (eq(f[0], g[1]) && eq(f[1], g[0]))) && seen.push(f))};
}
export const inside = (pts, [x, y]) => { let c = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [a, b] = pts[i], [d, e] = pts[j]; if (b > y !== e > y && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };
export const trace = (g, pts, k) => { pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x * k, y * k)); g.closePath(); };

const ease = v => v * v * (3 - 2 * v);
/** Caixa em 3D. setFold(0) deixa o molde aberto; setFold(1), a caixa montada. */
export function buildBox(S) {
  const n = net(S.box, S.dims), group = new THREE.Group(), pose = new THREE.Group(), parts = {}; group.add(pose);
  const std = o => new THREE.MeshStandardMaterial({roughness: .85, envMapIntensity: .5, color: new THREE.Color(.5, .5, .5), emissive: new THREE.Color(.4, .4, .4), ...o});
  const outer = std({side: THREE.FrontSide}), inner = std({side: THREE.FrontSide, polygonOffset: true, polygonOffsetFactor: 3, polygonOffsetUnits: 6}), back = std({side: THREE.BackSide, shadowSide: THREE.DoubleSide}), cord = std({roughness: .5});
  const crease = new THREE.LineBasicMaterial({color: '#4a2c2a', transparent: true, opacity: .16}), probe = [];
  for (const p of n.P) {
    const o = new THREE.Object3D(), at = p.edge ? p.edge[0] : [0, 0]; o.userData = {p, at};
    const v = ([x, y]) => new THREE.Vector2(x - at[0], at[1] - y), sh = new THREE.Shape(p.pts.map(v)); for (const h of p.holes || []) sh.holes.push(new THREE.Path(h.map(v)));
    const g = new THREE.ShapeGeometry(sh), pos = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + at[0]) / n.w, 1 - (at[1] - pos.getY(i)) / n.h);
    for (const m of [p.flap ? inner : outer, back]) { const q = new THREE.Mesh(g, m); q.castShadow = m === back; q.receiveShadow = m !== back; o.add(q); }
    if (p.edge && !p.plain) { const a = v(p.edge[0]), b = v(p.edge[1]), l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(a.x, a.y, .012), new THREE.Vector3(b.x, b.y, .012)]), crease); o.add(l); }
    const par = p.parent && parts[p.parent]; (par || pose).add(o);
    if (par) { o.position.set(at[0] - par.userData.at[0], par.userData.at[1] - at[1], 0); const e = v(p.edge[1]).normalize(), c = mid(p.pts), r = v(c); o.userData.axis = new THREE.Vector3(e.x, e.y, 0); o.userData.sign = -Math.sign(e.x * r.y - e.y * r.x); }
    parts[p.id] = o; for (const q of p.pts) probe.push([o, new THREE.Vector3(q[0] - at[0], at[1] - q[1], 0)]);
  }
  const cords = n.cords.map(c => { const cv = new THREE.CatmullRomCurve3(c.pts.map(([x, y, z]) => new THREE.Vector3(x + n.o[0], y - n.o[1], z)), !!c.closed, 'catmullrom', c.closed ? .1 : .5), m = new THREE.Mesh(new THREE.TubeGeometry(cv, 90, c.r, 12, !!c.closed), cord); m.castShadow = true; pose.add(m); return m; });
  const lean = new THREE.Quaternion().setFromEuler(new THREE.Euler(-9 * R, 0, 0)), end = new THREE.Quaternion().setFromEuler(new THREE.Euler(n.pose[0] * R, 0, n.pose[1] * R)), q = new THREE.Vector3();
  const M = n.vazia || 0, clip = v => Math.min(1, Math.max(0, v)), abre = u => ease(clip(u / .16)) * (1 - ease(clip((u - .56) / .4))), base = new THREE.Vector3(), cima = new THREE.Vector3(0, 1, 0).applyQuaternion(end.clone().invert()); let dentro = null;
  const api = {group, parts, vazia: M, poe(g) { dentro = g; base.set(...n.cabe); g.quaternion.copy(end).invert(); pose.add(g); }, outer, height: 10, width: 10, fold: -1, net: n, setFold(t) {
    api.fold = t;
    for (const o of Object.values(parts)) { const {p, axis, sign} = o.userData, k = p.abre && t > M ? 1 - p.abre * abre((t - M) / (1 - M)) : 1; if (axis) o.quaternion.setFromAxisAngle(axis, sign * p.ang * k * R * ease(Math.min(1, Math.max(0, (t - p.t?.[0]) / (p.t?.[1] - p.t?.[0]) || 0)))); }
    for (const c of cords) { const v = M ? Math.max(0, 1 - Math.abs(t - M) / .03, (t - .95) / .05) : Math.max(0, (t - .93) / .07); c.visible = v > 0; }
    pose.position.set(0, 0, 0); const pt = ease(M ? Math.min(1, t / (M * .9)) : t); pose.quaternion.slerpQuaternions(lean, end, pt); if (dentro) { const u = Math.min(1, Math.max(0, ((t - M) / (1 - M) - .1) / .45)); dentro.visible = t > M + .001; dentro.position.copy(base).addScaledVector(cima, .06 + (1 - u) ** 2 * 26); } const keep = group.rotation.y; group.rotation.y = 0; const pp = group.position.clone(); group.position.set(0, 0, 0); group.updateMatrixWorld(true);
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const [o, a] of probe) { q.copy(a).applyMatrix4(o.matrixWorld); ['x', 'y', 'z'].forEach((k, i) => { lo[i] = Math.min(lo[i], q[k]); hi[i] = Math.max(hi[i], q[k]); }); }
    pose.position.set(-(lo[0] + hi[0]) / 2, -lo[1] + .01, -(lo[2] + hi[2]) / 2); group.rotation.y = keep; group.position.copy(pp);
    api.height = hi[1] - lo[1] + n.extra * Math.max(0, (t - .93) / .07); const wx = hi[0] - lo[0], wz = hi[2] - lo[2]; api.width = wx + (Math.hypot(wx, wz) - wx) * pt; api.depth = wz;
  }, recolor(s) { for (const [m, c] of [[back, s.cPaper], [cord, s.cCord]]) { m.color.set(c).multiplyScalar(m === cord ? .85 : .55); m.emissive.set(c).multiplyScalar(m === cord ? .12 : .32); } }};
  // Apliques: peças coladas por cima, um pouco afastadas do papel.
  const ups = new THREE.Group(); let upMeshes = [];
  api.setUps = list => { for (const m of upMeshes) { m.removeFromParent(); m.geometry.dispose(); m.material.map.dispose(); m.material.dispose(); m.customDepthMaterial.dispose(); }
    upMeshes = list.filter(u => parts[u.panel]).map((u, i) => { const o = parts[u.panel], t = new THREE.CanvasTexture(u.canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new THREE.Mesh(new THREE.PlaneGeometry(u.w, u.h), std({map: t, emissiveMap: t, transparent: true, alphaTest: .02, side: THREE.DoubleSide})); m.customDepthMaterial = new THREE.MeshDepthMaterial({depthPacking: THREE.RGBADepthPacking, map: t, alphaTest: .5}); m.castShadow = true; m.position.set(u.x - o.userData.at[0], o.userData.at[1] - u.y, .28 + i * .05); m.rotation.z = -u.r * R; o.add(m); return m; }); };
  api.recolor(S); api.setFold(0); return api;
}
/** Direção para onde o painel fica virado com a caixa montada, em radianos em volta da caixa. */
export function facing(box, id) { const o = box.parts[id]; if (!o) return 0; const t = box.fold, y = box.group.rotation.y; box.setFold(1); box.group.rotation.y = 0; box.group.updateMatrixWorld(true); const v = new THREE.Vector3(0, 0, 1).transformDirection(o.matrixWorld); box.setFold(t); box.group.rotation.y = y; return Math.hypot(v.x, v.z) < .2 ? null : -Math.atan2(v.x, v.z); }
