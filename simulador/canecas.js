import * as THREE from 'three';

// Medidas em cm. rb/rt: raio embaixo e em cima; h: altura; t: parede; pw/ph: área impressa sugerida; hd: caminho da alça a partir da parede.
const COMUM = [[-.3, 7.6], [1.1, 7.75], [2.5, 7.1], [3.05, 5.4], [2.75, 3.7], [1.6, 2.35], [-.3, 1.75]];
export const MUGS = {
  porcelana: {n: 'Porcelana 325 ml', r: 4.1, rb: 4.1, rt: 4.1, h: 9.5, t: .42, pw: 20, ph: 9, hd: COMUM, a: .62, b: .4},
  coracao: {n: 'Alça de coração', r: 4.1, rb: 4.1, rt: 4.1, h: 9.5, t: .42, pw: 20, ph: 9, hd: [[-.3, 1.7], [1.2, 3], [2.7, 4.5], [3.7, 6.1], [3.55, 7.5], [2.6, 8], [1.75, 7.45], [1.45, 6.7], [1.1, 7.4], [.45, 7.95], [-.3, 7.8]], a: .55, b: .36},
  conica: {n: 'Cônica (latte)', r: 3.75, rb: 3.05, rt: 4.45, h: 10.4, t: .4, pw: 18, ph: 8.5, hd: [[-.3, 8.5], [1.2, 8.7], [2.6, 7.8], [2.9, 6], [2.3, 4.2], [1, 3.1], [-.3, 2.9]], a: .6, b: .38},
  polimero: {n: 'Plástico (polímero)', r: 4.05, rb: 4.05, rt: 4.05, h: 9.4, t: .24, pw: 20, ph: 8.8, hd: [[-.25, 7.9], [1.4, 7.95], [2.6, 7.5], [2.85, 6.2], [2.85, 3.5], [2.5, 2.2], [1.4, 1.75], [-.25, 1.7]], a: .75, b: .27},
  esmaltada: {n: 'Esmaltada (ágata)', r: 4.15, rb: 4.15, rt: 4.15, h: 8, t: .1, pw: 20, ph: 6.5, hd: [[-.1, 6.7], [1.3, 6.95], [2.6, 6.1], [2.75, 4.4], [2, 2.7], [.9, 1.9], [-.1, 1.7]], a: .6, b: .13, rim: '#1f4fa3'},
  chopp: {n: 'Chopp jateada 475 ml', r: 4.2, rb: 4.3, rt: 4.1, h: 14.5, t: .4, pw: 20, ph: 11, hd: [[-.3, 11.8], [1.5, 12], [3, 11.2], [3.4, 9], [3.3, 6], [2.7, 3.9], [1.2, 3.1], [-.3, 3.1]], a: .72, b: .55, glass: true},
};
const radius = (m, y) => m.rb + (m.rt - m.rb) * y / m.h;
const curve = m => new THREE.CatmullRomCurve3(m.hd.map(([x, y]) => new THREE.Vector3(x + radius(m, y), y, 0)), false, 'centripetal');
/** Contorno da alça em 2D, para o desenho do botão. */
export const handleTurn = m => curve(m).getPoints(40).map(p => [p.x, p.y]);

function handleGeometry(m) {
  const c = curve(m), N = 110, M = 28, pos = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, p = c.getPointAt(u), t = c.getTangentAt(u), end = Math.max(0, 1 - Math.min(u, 1 - u) / .13), f = 1 + .55 * end * end, nx = -t.y, ny = t.x;
    for (let j = 0; j < M; j++) { const a = j / M * Math.PI * 2, s = Math.sin(a) * m.b * f, z = Math.cos(a) * m.a * f; pos.push(p.x + nx * s, p.y + ny * s, z); }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + (j + 1) % M; idx.push(a, b, a + M, b, b + M, a + M); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

/**
 * Monta a caneca. A alça aponta para +x e a arte fica centrada em -x.
 * A parede de fora (material `outer`) recebe a textura com a volta inteira.
 */
export function buildMug(S) {
  const m = MUGS[S.mug], group = new THREE.Group(), y0 = .35, y1 = m.h - (m.rim ? .22 : Math.max(.16, m.t * .5)), V = (x, y) => new THREE.Vector2(x, y);
  const mk = extra => new THREE.MeshPhysicalMaterial({side: THREE.DoubleSide, envMapIntensity: .62, ...extra});
  const outer = mk({}), handle = mk({}), inner = mk({}), rim = mk({}), foot = mk({});
  if (m.glass) for (const x of [outer, handle, inner, rim, foot]) { x.transparent = true; }
  const put = (g, mat) => { const o = new THREE.Mesh(g, mat); o.castShadow = true; o.receiveShadow = !m.glass; group.add(o); return o; };

  const wall = new THREE.CylinderGeometry(radius(m, y1), radius(m, y0), y1 - y0, 160, 1, true); wall.translate(0, (y0 + y1) / 2, 0);
  // CylinderGeometry começa em +z e cresce para +x; o meio (u = .5) fica em -z. Giro para o meio cair em -x.
  wall.rotateY(Math.PI / 2); put(wall, outer);

  const arc = (cx, cy, r, a0, a1, n = 8) => Array.from({length: n + 1}, (_, i) => { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; return V(cx + Math.cos(a) * r, cy + Math.sin(a) * r); });
  const rb0 = radius(m, 0), R1 = radius(m, y1), rr = m.t / 2;
  put(new THREE.LatheGeometry([V(0, .12), V(rb0 - .75, .12), V(rb0 - .6, 0), ...arc(radius(m, y0) - .35, .35, .35, -90, 0)], 160), foot);
  if (m.rim) put(new THREE.LatheGeometry([V(R1, y1), ...arc(R1 - .02, m.h - .12, .13, -90, 200, 14)], 160), rim);
  else put(new THREE.LatheGeometry(arc(R1 - rr, y1, rr, 0, 180, 12), 160), rim);
  const ib = m.glass ? 1.1 : Math.max(.3, m.t), ri = y => radius(m, y) - m.t;
  put(new THREE.LatheGeometry([V(ri(y1), y1), V(ri(ib + .9), ib + .9), ...arc(ri(ib + .9) - .9, ib + .9, .9, 0, -90, 10), V(0, ib)], 160), inner);
  put(handleGeometry(m), handle);

  const recolor = s => {
    const rough = m.glass ? .5 : .62 - s.gloss * .5, coat = m.glass ? s.gloss * .3 : s.gloss;
    for (const x of [outer, handle, inner, rim, foot]) { x.roughness = rough; x.clearcoat = coat; x.clearcoatRoughness = .06 + (1 - s.gloss) * .4; if (m.glass) x.opacity = .72; }
    if (m.glass) { outer.opacity = 1; inner.opacity = .45; }
    handle.color.set(s.cHandle); inner.color.set(s.cIn); foot.color.set(s.cBody);
    rim.color.set(s.cRim);
  };
  recolor(S);
  return {group, outer, recolor, height: m.h, circ: 2 * Math.PI * m.r, wall: y1 - y0, alpha: m.glass ? .74 : 1};
}
