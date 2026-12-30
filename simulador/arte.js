import {net, inside, trace} from './caixas.js';

export const FONTS = ['Dancing Script', 'Great Vibes', 'Pacifico', 'Lobster', 'Baloo 2', 'Fredoka', 'Luckiest Guy', 'Amatic SC', 'Poppins', 'Playfair Display'];

/* Desenhos numa caixa de 100 × 100 com o centro em 0,0 */
const heart = (g, s = 1) => { g.beginPath(); g.moveTo(0, 44 * s); g.bezierCurveTo(-70 * s, -4 * s, -44 * s, -58 * s, 0, -24 * s); g.bezierCurveTo(44 * s, -58 * s, 70 * s, -4 * s, 0, 44 * s); g.fill(); };
const star = (g, R = 50, n = 5, q = .45) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2, r = i % 2 ? R * q : R; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.fill(); };
const circ = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const petals = (g, n, d, rx, ry) => { for (let i = 0; i < n; i++) { g.save(); g.rotate(i * 2 * Math.PI / n); g.beginPath(); g.ellipse(0, -d, rx, ry, 0, 0, 7); g.fill(); g.restore(); } };
const leaf = (g, x, y, a, l, w) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l / 2, -w, l, 0); g.quadraticCurveTo(l / 2, w, 0, 0); g.fill(); g.restore(); };
export const SHAPES = {
  coracao: {n: 'Coração', c: '#c93a5e', c2: '#ffffff', d: (g, c) => { g.fillStyle = c; heart(g); }},
  flor: {n: 'Flor', c: '#f08fae', c2: '#f4c430', d: (g, c, d) => { g.fillStyle = c; petals(g, 5, 27, 17, 23); g.fillStyle = d; circ(g, 0, 0, 13); }},
  margarida: {n: 'Margarida', c: '#ffffff', c2: '#f4b52e', d: (g, c, d) => { g.fillStyle = c; g.strokeStyle = '#d8c3bd'; for (let i = 0; i < 11; i++) { g.save(); g.rotate(i * 2 * Math.PI / 11); g.beginPath(); g.ellipse(0, -31, 8.5, 18, 0, 0, 7); g.fill(); g.lineWidth = 1.4; g.stroke(); g.restore(); } g.fillStyle = d; circ(g, 0, 0, 15); }},
  ramo: {n: 'Ramo de folhas', c: '#7f9b6a', c2: '#5f7d4d', d: (g, c, d) => { g.strokeStyle = d; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-48, 10); g.quadraticCurveTo(0, -14, 48, 4); g.stroke(); g.fillStyle = c; for (let i = 0; i < 6; i++) { const x = -38 + i * 14, y = 5 - Math.sin((x + 48) / 96 * Math.PI) * 9; leaf(g, x, y, -.9, 25, 8); leaf(g, x, y, .8, 25, 8); } leaf(g, 34, 0, .1, 16, 6); }},
  estrela: {n: 'Estrela', c: '#f4c430', c2: '#ffffff', d: (g, c) => { g.fillStyle = c; g.strokeStyle = c; g.lineWidth = 7; g.lineJoin = 'round'; star(g, 45, 5, .5); g.stroke(); }},
  coroa: {n: 'Coroa', c: '#e0b23c', c2: '#c93a5e', d: (g, c, d) => { g.fillStyle = c; g.beginPath(); g.moveTo(-42, 32); g.lineTo(-48, -20); g.lineTo(-22, 4); g.lineTo(0, -34); g.lineTo(22, 4); g.lineTo(48, -20); g.lineTo(42, 32); g.closePath(); g.fill(); circ(g, -48, -24, 6); circ(g, 48, -24, 6); circ(g, 0, -38, 7); g.fillStyle = d; circ(g, 0, 18, 6); circ(g, -22, 19, 4.5); circ(g, 22, 19, 4.5); }},
  balao: {n: 'Balão', c: '#e2557a', c2: '#ffffff', d: (g, c, d) => { g.strokeStyle = '#8a6a64'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 22); g.bezierCurveTo(-12, 32, 12, 40, 0, 50); g.stroke(); g.fillStyle = c; g.beginPath(); g.ellipse(0, -15, 28, 34, 0, 0, 7); g.fill(); g.beginPath(); g.moveTo(-6, 26); g.lineTo(6, 26); g.lineTo(0, 17); g.fill(); g.globalAlpha *= .5; g.fillStyle = d; g.beginPath(); g.ellipse(-11, -27, 5, 10, .5, 0, 7); g.fill(); }},
  arco: {n: 'Arco-íris', c: '#f08fae', c2: '#8cc7e6', d: (g, c, d) => { g.lineWidth = 9; [c, '#f7cf72', d].forEach((q, i) => { g.strokeStyle = q; g.beginPath(); g.arc(0, 24, 42 - i * 10, Math.PI, 0); g.stroke(); }); g.fillStyle = '#ffffff'; g.strokeStyle = '#e3cfd0'; g.lineWidth = 1.5; for (const x of [-32, 32]) { g.beginPath(); g.arc(x - 9, 28, 8, Math.PI / 2, Math.PI * 1.5); g.arc(x, 22, 11, Math.PI, 0); g.arc(x + 9, 28, 8, -Math.PI / 2, Math.PI / 2); g.closePath(); g.fill(); g.stroke(); } }},
  pata: {n: 'Patinha', c: '#7a5240', c2: '#ffffff', d: (g, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(0, 20, 25, 20, 0, 0, 7); g.fill(); for (const [x, y, a] of [[-33, -5, -.4], [-13, -26, -.12], [13, -26, .12], [33, -5, .4]]) { g.beginPath(); g.ellipse(x, y, 9.5, 14, a, 0, 7); g.fill(); } }},
  livro: {n: 'Livro', c: '#c93a5e', c2: '#fff6ea', d: (g, c, d) => { g.fillStyle = c; g.beginPath(); g.roundRect(-48, -28, 96, 62, 5); g.fill(); g.fillStyle = d; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, -24); g.quadraticCurveTo(s * 22, -38, s * 43, -30); g.lineTo(s * 43, 26); g.quadraticCurveTo(s * 22, 18, 0, 30); g.fill(); } g.strokeStyle = c; g.globalAlpha *= .5; g.lineWidth = 2; for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(s * 7, -14 + i * 10); g.lineTo(s * 36, -20 + i * 10); g.stroke(); } }},
  pinheiro: {n: 'Pinheiro de Natal', c: '#2f7a4f', c2: '#f4c430', d: (g, c, d) => { g.fillStyle = '#7a5240'; g.fillRect(-6, 34, 12, 14); g.fillStyle = c; for (const [y, w] of [[-40, 22], [-18, 31], [6, 40]]) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 32); g.lineTo(-w, y + 32); g.fill(); } g.fillStyle = '#d8364a'; for (const [x, y] of [[-6, -16], [11, 4], [-14, 9], [4, 26], [-22, 30], [24, 31]]) circ(g, x, y, 3.6); g.fillStyle = d; g.translate(0, -41); star(g, 10); }},
  circulo: {n: 'Círculo', c: '#fff3e6', c2: '#e0b23c', d: (g, c, d) => { g.fillStyle = c; circ(g, 0, 0, 47); g.strokeStyle = d; g.lineWidth = 3; g.beginPath(); g.arc(0, 0, 42, 0, 7); g.stroke(); }},
};

/* Fundos: d(g, larguraCm, alturaCm, pxPorCm, cor1, cor2) */
const base = (g, w, h, k, c) => { g.fillStyle = c; g.fillRect(0, 0, w * k, h * k); };
const tile = (g, w, h, k, step, fn) => { for (let j = 0, y = step / 2; y < h + step; y += step, j++) for (let x = j % 2 ? step : step / 2; x < w + step; x += step) { g.save(); g.translate(x * k, y * k); fn(j); g.restore(); } };
export const PATTERNS = {
  nenhum: {n: 'Sem fundo', d() {}},
  liso: {n: 'Cor lisa', d: (g, w, h, k, a) => base(g, w, h, k, a)},
  degrade: {n: 'Degradê', d: (g, w, h, k, a, b) => { const q = g.createLinearGradient(0, 0, 0, h * k); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, w * k, h * k); }},
  poa: {n: 'Poá', d: (g, w, h, k, a, b) => { base(g, w, h, k, a); g.fillStyle = b; tile(g, w, h, k, 1, () => circ(g, 0, 0, .17 * k)); }},
  coracoes: {n: 'Corações', d: (g, w, h, k, a, b) => { base(g, w, h, k, a); g.fillStyle = b; tile(g, w, h, k, 1.25, j => { g.rotate(j % 2 ? .25 : -.25); g.scale(k * .0056, k * .0056); heart(g); }); }},
  listras: {n: 'Listras', d: (g, w, h, k, a, b) => { base(g, w, h, k, a); g.fillStyle = b; for (let x = 0; x < w; x += .8) g.fillRect(x * k, 0, Math.min(.4, w - x) * k, h * k); }},
  xadrez: {n: 'Xadrez', d: (g, w, h, k, a, b) => { base(g, w, h, k, a); g.fillStyle = b; g.globalAlpha = .42; const s = .9; for (let x = 0; x < w; x += s) g.fillRect(x * k, 0, Math.min(s / 2, w - x) * k, h * k); for (let y = 0; y < h; y += s) g.fillRect(0, y * k, w * k, Math.min(s / 2, h - y) * k); g.globalAlpha = 1; }},
  estrelas: {n: 'Estrelinhas', d: (g, w, h, k, a, b) => { base(g, w, h, k, a); g.fillStyle = b; tile(g, w, h, k, 1.3, j => { g.rotate(j * .7); star(g, .26 * k); }); }},
};

const mg = document.createElement('canvas').getContext('2d');
// O texto é medido uma vez em corpo 100 e escalado pela largura pedida.
function measure(l) {
  mg.font = `700 100px "${l.font}", cursive`; const lines = (l.text || ' ').split('\n'), ws = lines.map(t => mg.measureText(t || ' ').width), w = Math.max(20, ...ws), lh = l.font === 'Amatic SC' ? 100 : 118;
  if (l.arc && lines.length === 1) { const a = Math.abs(l.arc) * Math.PI / 180, R = w / a, half = Math.min(Math.PI, a) / 2, bw = 2 * (R + 50) * Math.sin(half), bh = (R + 50) - (R - 50) * Math.cos(a / 2); return {lines, w: Math.max(bw, 60), h: Math.max(bh, 100), R, a}; }
  return {lines, w, h: lh * lines.length, lh};
}
export function layerSize(l, imgs) {
  if (l.t === 'shp') return [l.w, l.w];
  if (l.t === 'img') { const e = imgs.get(l.img)?.el; return [l.w, e ? l.w * e.naturalHeight / e.naturalWidth : l.w]; }
  const m = measure(l); return [l.w, l.w * m.h / m.w];
}
function drawText(g, l, k) {
  const m = measure(l), s = l.w * k / m.w; g.scale(s, s); g.font = `700 100px "${l.font}", cursive`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
  const put = (t, x, y) => { if (+l.sw) { g.strokeStyle = l.sc || '#ffffff'; g.lineWidth = l.sw * 40; g.strokeText(t, x, y); } };
  const each = fn => {
    if (!m.R) return m.lines.forEach((t, i) => fn(t, 0, -m.h / 2 + m.lh * i + m.lh * .5 + 30));
    const up = l.arc > 0, chars = [...m.lines[0]], total = g.measureText(m.lines[0]).width; let at = 0;
    for (let i = 0; i < chars.length; i++) { const end = g.measureText(chars.slice(0, i + 1).join('')).width, mid = (at + end) / 2; at = end; const a = (mid / total - .5) * m.a * (up ? 1 : -1); g.save();
      if (up) { g.translate(0, -m.h / 2 + 50 + m.R); g.rotate(a); fn(chars[i], 0, -m.R + 30); } else { g.translate(0, m.h / 2 - 50 - m.R); g.rotate(a); fn(chars[i], 0, m.R + 30); } g.restore(); }
  };
  each(put); g.fillStyle = l.c; each((t, x, y) => g.fillText(t, x, y));
}
/** Desenha a arte (fundo e itens) com k pixels por centímetro, a partir do canto de cima à esquerda. */
export function paintArt(g, S, k, imgs, ups = false) {
  const f = S.kind === 'caneca' && S.fade; if (!f || !(f.l || f.v)) return pinta(g, S, k, imgs, ups);
  // Degradê nas pontas: a arte fica transparente aos poucos e aparece a cor da caneca.
  const w = S.pw * k, h = S.ph * k, c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); const q = c.getContext('2d'); q.imageSmoothingQuality = 'high'; pinta(q, S, k, imgs, ups);
  q.globalCompositeOperation = 'destination-out';
  const ponta = (x0, y0, x1, y1) => { const d = q.createLinearGradient(x0, y0, x1, y1); for (let i = 0; i <= 16; i++) { const t = i / 16; d.addColorStop(t, `rgba(0,0,0,${1 - t * t * (3 - 2 * t)})`); } q.fillStyle = d; };
  const l = Math.min(f.l || 0, S.pw / 2) * k, v = Math.min(f.v || 0, S.ph / 2) * k, W = c.width, H = c.height;
  if (l) { ponta(0, 0, l, 0); q.fillRect(0, 0, l, H); ponta(w, 0, w - l, 0); q.fillRect(w - l, 0, W - w + l, H); }
  if (v) { ponta(0, 0, 0, v); q.fillRect(0, 0, W, v); ponta(0, h, 0, h - v); q.fillRect(0, h - v, W, H - h + v); }
  g.drawImage(c, 0, 0);
}
function pinta(g, S, k, imgs, ups) {
  g.save(); g.beginPath(); g.rect(0, 0, S.pw * k, S.ph * k); g.clip();
  PATTERNS[S.bg.p].d(g, S.pw, S.ph, k, S.bg.c1, S.bg.c2);
  const n = S.kind === 'caixa' && net(S.box, S.dims);
  if (n) for (const [id, b] of Object.entries(S.faces)) { const p = n.byId[id]; if (!p) continue; g.save(); g.beginPath(); trace(g, p.pts, k); g.clip(); g.fillStyle = '#ffffff'; g.fillRect(0, 0, S.pw * k, S.ph * k); PATTERNS[b.p].d(g, S.pw, S.ph, k, b.c1, b.c2); g.restore(); }
  for (const l of S.layers) {
    if (l.up && !ups) continue;
    g.save(); const only = n && l.only && !l.up && panelAt(n, l, S); if (only) { g.beginPath(); trace(g, only.pts, k); g.clip(); }
    g.translate((S.pw / 2 + l.x) * k, (S.ph / 2 + l.y) * k); g.rotate(l.r * Math.PI / 180); if (l.fx) g.scale(-1, 1);
    paintItem(g, l, k, imgs); g.restore();
  }
  g.restore();
}
/** Desenha um item com o centro na origem. */
export function paintItem(g, l, k, imgs) {
    if (l.t === 'img') { const e = imgs.get(l.img)?.el; if (e) { const [w, h] = layerSize(l, imgs); g.imageSmoothingQuality = 'high'; g.drawImage(e, -w * k / 2, -h * k / 2, w * k, h * k); } }
    else if (l.t === 'txt') drawText(g, l, k);
    else { g.scale(l.w * k / 100, l.w * k / 100); SHAPES[l.s].d(g, l.c, l.c2); }
}
/** Lado da caixa onde está o centro do item. */
export const panelAt = (n, l, S) => n.P.find(p => inside(p.pts, [S.pw / 2 + l.x, S.ph / 2 + l.y]));

/* Modelos prontos. side: -1 e 1 põem o item no centro de cada lado da caneca. */
const T = (text, font, c, w, o = {}) => ({t: 'txt', text, font, c, w, ...o});
const D = (s, w, o = {}) => ({t: 'shp', s, c: SHAPES[s].c, c2: SHAPES[s].c2, w, ...o});
const both = f => [...f(-1), ...f(1)];
export const TEMPLATES = [
  {n: 'Melhor mãe', s: {bg: {p: 'coracoes', c1: '#fdeef1', c2: '#f7d3dc'}, cor: '#f29ab5', layers: both(side => [D('ramo', 5, {side, y: 3.1}), D('flor', 1.7, {side, y: 3}), D('flor', 1.1, {side, x: -1.3, y: 3.2, c: '#c93a5e'}), D('flor', 1.1, {side, x: 1.3, y: 3.2, c: '#f7b8a2'}), T('Melhor mãe\ndo mundo', 'Dancing Script', '#a02c54', 6, {side, y: -.5}), D('coracao', 1, {side, y: -3.4})])}},
  {n: 'Aniversário', s: {bg: {p: 'estrelas', c1: '#e6f4fb', c2: '#ffffff'}, cor: '#7fc1e3', layers: [...both(side => [D('balao', 2.7, {side, x: -2.6, y: -1.7, r: -10}), D('balao', 2.7, {side, x: 2.6, y: -1.7, r: 10, c: '#f4c430'}), D('coroa', 1.8, {side, y: -2.6}), T('Heitor', 'Baloo 2', '#1f4fa3', 5, {side, y: .5, sw: .3, sc: '#ffffff'}), T('faz 5 anos', 'Fredoka', '#e2557a', 3.4, {side, y: 2.7})]), D('arco', 3, {y: 0})]}},
  {n: 'Professora', s: {bg: {p: 'liso', c1: '#fff7ea', c2: '#e0b23c'}, layers: both(side => [D('livro', 2.6, {side, y: -2.6}), T('Professora', 'Pacifico', '#a02c54', 5.6, {side, y: -.1}), T('Ana Clara', 'Playfair Display', '#4a2c2a', 3.6, {side, y: 1.7}), T('com carinho, sua turma', 'Fredoka', '#7a5a56', 4, {side, y: 3.1})])}},
  {n: 'Nome floral', s: {bg: {p: 'nenhum', c1: '#fde4ea', c2: '#e58aa5'}, layers: both(side => [D('ramo', 4.6, {side, x: -1.3, y: -2.6, r: -14}), D('ramo', 4.6, {side, x: 1.3, y: -2.6, r: 14, fx: true}), D('margarida', 2, {side, y: -2.6}), T('Cecília', 'Great Vibes', '#4a2c2a', 5.6, {side, y: .6}), D('ramo', 3.6, {side, y: 3})])}},
  {n: 'Casal', s: {bg: {p: 'listras', c1: '#ffffff', c2: '#fbe3e6'}, cor: '#c8202f', layers: both(side => [D('coracao', 5.6, {side, y: .1}), T('Ana & Léo', 'Lobster', '#ffffff', 3.7, {side, y: -.5}), T('desde 2020', 'Fredoka', '#ffe3e9', 2.2, {side, y: 1})])}},
  {n: 'Natal', s: {bg: {p: 'xadrez', c1: '#fff8f2', c2: '#d8364a'}, cor: '#c8202f', layers: both(side => [D('circulo', 7.4, {side}), D('pinheiro', 2.8, {side, y: -1.5}), T('Feliz Natal', 'Pacifico', '#b3202f', 4.6, {side, y: 1.1}), T('Família Silva', 'Fredoka', '#2f7a4f', 3, {side, y: 2.4})])}},
  {n: 'Pet', s: {bg: {p: 'poa', c1: '#f3ead9', c2: '#ffffff'}, layers: both(side => [D('pata', 2.6, {side, x: -2, y: -2.4, r: -18}), D('pata', 1.7, {side, x: 1.6, y: -2.9, r: 16}), T('Mãe do Thor', 'Luckiest Guy', '#7a5240', 6, {side, y: .6}), T('e com muito orgulho', 'Baloo 2', '#c93a5e', 4, {side, y: 2.4})])}},
  {n: 'Frase curta', s: {bg: {p: 'nenhum', c1: '#fde4ea', c2: '#e58aa5'}, cor: '#1d1a1b', layers: both(side => [T('primeiro', 'Amatic SC', '#1d1a1b', 3.4, {side, y: -2.3}), T('café', 'Lobster', '#a02c54', 4.4, {side, y: -.2}), T('depois a gente conversa', 'Amatic SC', '#1d1a1b', 5.6, {side, y: 2.4})])}},
];
