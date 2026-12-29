import * as THREE from 'three';

export const SCENES = {
  madeira: {n: 'Mesa de madeira', table: 'madeira'}, festa: {n: 'Festa', table: 'branca', rough: .5}, cozinha: {n: 'Cozinha clara', table: 'marmore', rough: .35},
  natal: {n: 'Natal', table: 'escura'}, estudio: {n: 'Cor lisa'}, transparente: {n: 'Sem fundo (PNG)'}, foto: {n: 'Minha foto'},
};
// Sorteio fixo, para o cenário sair igual na tela, na foto e no vídeo.
const rng = s => () => (s = Math.imul(s ^ s >>> 15, 2246822519) + 0x9e3779b9 | 0, ((s ^ s >>> 13) >>> 0) / 4294967296);
const soft = (g, x, y, r, c, a) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c + a); q.addColorStop(.72, c + a); q.addColorStop(1, c + '00'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const fill = (g, w, h, ...cs) => { const q = g.createLinearGradient(0, 0, 0, h); cs.forEach((c, i) => q.addColorStop(cs.length > 1 ? i / (cs.length - 1) : 0, c)); g.fillStyle = q; g.fillRect(0, 0, w, h); };
const mix = (c, t, k) => '#' + new THREE.Color(c).lerp(new THREE.Color(t), k).getHexString();

export function paintBackdrop(g, w, h, S, photo) {
  const u = Math.max(w, h) / 100, r = rng(7);
  if (S.scene === 'foto' && photo) { const k = Math.max(w / photo.naturalWidth, h / photo.naturalHeight), a = photo.naturalWidth * k, b = photo.naturalHeight * k; g.drawImage(photo, (w - a) / 2, (h - b) / 2, a, b); return; }
  if (S.scene === 'madeira') {
    fill(g, w, h, '#f4ede2', '#e9ddcb', '#d8c6ae'); soft(g, w * .82, h * .12, 46 * u, '#ffffff', 'cc');
    for (let i = 0; i < 46; i++) { const x = (r() * .42 - .08) * w, y = r() * h * .62; soft(g, x, y, (3 + r() * 6) * u, ['#7d9a5f', '#9bb57c', '#5f7f4a', '#b9cc98'][i % 4], '3a'); }
    for (let i = 0; i < 16; i++) soft(g, (.8 + r() * .3) * w, r() * h * .5, (2 + r() * 5) * u, '#a9bf88', '33');
  } else if (S.scene === 'festa') {
    fill(g, w, h, mix(S.sCol, '#ffffff', .25), mix(S.sCol, '#ffffff', .55)); const cs = ['#ffffff', '#e58aa5', '#f3c66b', '#9fd0e6', '#c3a5de'];
    for (let i = 0; i < 15; i++) { const left = i % 2, x = (left ? r() * .3 - .04 : .74 + r() * .3) * w, y = r() * h * .5, R = (4.5 + r() * 3.5) * u; soft(g, x, y, R, cs[i % 5], 'd9'); soft(g, x - R * .3, y - R * .35, R * .3, '#ffffff', '88'); }
    for (let i = 0; i < 60; i++) soft(g, r() * w, r() * h * .6, (.4 + r() * .7) * u, cs[i % 5], 'aa');
  } else if (S.scene === 'cozinha') {
    fill(g, w, h, '#f7f5f1', '#e8e4dd'); g.strokeStyle = '#d9d4cb'; g.lineWidth = .5 * u; const tw = 15 * u, th = 7.5 * u; g.globalAlpha = .7;
    for (let y = 0, i = 0; y < h; y += th, i++) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let x = i % 2 ? -tw / 2 : 0; x < w; x += tw) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + th); g.stroke(); } } g.globalAlpha = 1;
    soft(g, w * .15, h * .1, 40 * u, '#ffffff', 'bb');
  } else if (S.scene === 'natal') {
    fill(g, w, h, '#16382b', '#1f4a37', '#3a1a1a'); const cs = ['#ffd98a', '#e84b4b', '#ffe9bd', '#7fc58f'];
    for (let i = 0; i < 80; i++) soft(g, r() * w, r() * h * .75, (.8 + r() * 3.4) * u, cs[i % 4], i % 3 ? '55' : '88');
  } else { const q = g.createRadialGradient(w / 2, h * .42, 0, w / 2, h * .5, Math.max(w, h) * .75); q.addColorStop(0, mix(S.sCol, '#ffffff', .55)); q.addColorStop(1, S.sCol); g.fillStyle = q; g.fillRect(0, 0, w, h); }
}

export function tableTexture(kind) {
  const c = document.createElement('canvas'), W = c.width = 2048, H = c.height = 1200, g = c.getContext('2d'), r = rng(kind.length * 31);
  if (kind === 'madeira' || kind === 'escura') {
    const base = kind === 'madeira' ? ['#b98658', '#c08f61', '#ad7a4d', '#c59868'] : ['#5b3524', '#633b28', '#52301f', '#6a412d'], n = 9, ph = H / n;
    for (let i = 0; i < n; i++) { const y = i * ph; g.fillStyle = base[Math.floor(r() * 4)]; g.fillRect(0, y, W, ph); g.save(); g.beginPath(); g.rect(0, y, W, ph); g.clip();
      for (let j = 0; j < 46; j++) { const yy = y + r() * ph, a = 3 + r() * 9, f = .002 + r() * .003, p = r() * 9; g.strokeStyle = r() < .6 ? `rgba(60,28,12,${.05 + r() * .13})` : `rgba(255,225,185,${.04 + r() * .1})`; g.lineWidth = .8 + r() * 3; g.beginPath(); for (let x = 0; x <= W; x += 32) g.lineTo(x, yy + Math.sin(x * f + p) * a); g.stroke(); }
      g.restore(); g.fillStyle = 'rgba(35,15,8,.6)'; g.fillRect(0, y, W, 3); g.fillStyle = 'rgba(255,230,200,.16)'; g.fillRect(0, y + 3, W, 2); const x = r() * W; g.fillStyle = 'rgba(35,15,8,.5)'; g.fillRect(x, y, 3, ph); }
  } else if (kind === 'marmore') {
    g.fillStyle = '#f3f1ee'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 26; i++) { let x = r() * W, y = r() * H, a = .5 + r() * .5; g.strokeStyle = `rgba(120,118,122,${.06 + r() * .16})`; g.lineWidth = 1 + r() * 7; g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 26; j++) { a += (r() - .5) * .7; x += Math.cos(a) * 40; y += Math.sin(a) * 40; g.lineTo(x, y); } g.stroke(); }
  } else { g.fillStyle = '#fbf6f3'; g.fillRect(0, 0, W, H); }
  const q = g.createLinearGradient(0, 0, 0, H * .35); q.addColorStop(0, 'rgba(255,255,255,.28)'); q.addColorStop(1, 'rgba(255,255,255,0)'); if (kind !== 'escura') { g.fillStyle = q; g.fillRect(0, 0, W, H * .35); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
