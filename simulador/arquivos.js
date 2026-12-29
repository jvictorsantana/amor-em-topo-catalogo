/** PDF em tamanho real. Cada página tem w e h em cm e itens {jpg, pxW, pxH, x, y, w, h} medidos do canto de cima. */
export function pdf(pages) {
  const f = v => (v * 72 / 2.54).toFixed(3), enc = new TextEncoder(), parts = [], off = [], objs = []; let len = 0;
  const jpgs = [...new Set(pages.flatMap(p => p.items.map(i => i.jpg)))], first = 3 + pages.length * 2, img = i => first + jpgs.indexOf(i.jpg);
  objs[1] = ['<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</PrintScaling/None>>>>'];
  objs[2] = [`<</Type/Pages/Kids[${pages.map((_, i) => `${3 + i * 2} 0 R`).join(' ')}]/Count ${pages.length}>>`];
  pages.forEach((p, n) => { const c = p.items.map(i => `q ${f(i.w)} 0 0 ${f(i.h)} ${f(i.x)} ${f(p.h - i.y - i.h)} cm /I${img(i)} Do Q\n`).join('');
    objs[3 + n * 2] = [`<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${f(p.w)} ${f(p.h)}]/Resources<</XObject<<${[...new Set(p.items.map(img))].map(i => `/I${i} ${i} 0 R`).join('')}>>>>/Contents ${4 + n * 2} 0 R>>`]; objs[4 + n * 2] = [`<</Length ${c.length}>>\nstream\n${c}endstream`]; });
  jpgs.forEach((j, n) => { const i = pages.flatMap(p => p.items).find(q => q.jpg === j); objs[first + n] = [`<</Type/XObject/Subtype/Image/Width ${i.pxW}/Height ${i.pxH}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${j.length}>>\nstream\n`, j, '\nendstream']; });
  const put = x => { const b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; };
  put('%PDF-1.4\n'); for (let i = 1; i < objs.length; i++) { off.push(len); put(`${i} 0 obj\n`); objs[i].forEach(put); put('\nendobj\n'); }
  const x = len; put(`xref\n0 ${objs.length}\n0000000000 65535 f \n${off.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${objs.length}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);
  return new Blob(parts, {type: 'application/pdf'});
}
/** Folha A4 com a arte repetida. A arte mais larga que a folha vai deitada. */
export function sheet(jpg, pxW, pxH, w, h, copies) {
  const land = w > 20.4, W = land ? 29.7 : 21, H = land ? 21 : 29.7, n = Math.max(1, Math.min(copies, Math.floor((H - .6) / h))), gap = Math.min(.6, (H - n * h) / (n + 1));
  return pdf([{w: W, h: H, items: Array.from({length: n}, (_, i) => ({jpg, pxW, pxH, x: (W - w) / 2, y: gap + i * (h + gap), w, h}))}]);
}
/** DXF R12 em milímetros: contorno na camada CORTE e dobras picotadas na camada VINCO. */
export function dxf(net) {
  const o = [], p = (...a) => { for (let i = 0; i < a.length; i += 2) o.push(a[i], a[i + 1]); }, n = v => (v * 10).toFixed(4), lay = {CORTE: 1, VINCO: 5};
  const line = (l, pts) => { p(0, 'POLYLINE', 8, l, 62, lay[l], 66, 1, 70, 0, 10, '0.0', 20, '0.0', 30, '0.0'); for (const [x, y] of pts) p(0, 'VERTEX', 8, l, 10, n(x), 20, n(net.h - y), 30, '0.0'); p(0, 'SEQEND', 8, l); };
  p(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$EXTMIN', 10, '0.0', 20, '0.0', 9, '$EXTMAX', 10, n(net.w), 20, n(net.h), 0, 'ENDSEC', 0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER', 70, 2);
  for (const [l, c] of Object.entries(lay)) p(0, 'LAYER', 2, l, 70, 0, 62, c, 6, 'CONTINUOUS'); p(0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
  net.cuts.forEach(c => line('CORTE', c));
  for (const [a, b] of net.folds) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), at = d => [a[0] + (b[0] - a[0]) * d / l, a[1] + (b[1] - a[1]) * d / l]; for (let d = .1; d < l - .1; d += .4) line('VINCO', [at(d), at(Math.min(l - .1, d + .2))]); }
  p(0, 'ENDSEC', 0, 'EOF'); return new Blob([o.join('\r\n') + '\r\n'], {type: 'application/dxf'});
}
/** Grava a resolução no PNG, para abrir com a medida certa no programa de impressão. */
export async function pngWithDpi(blob, dpi) {
  const a = new Uint8Array(await blob.arrayBuffer()), c = new Uint8Array(21), v = new DataView(c.buffer), ppm = Math.round(dpi / .0254);
  v.setUint32(0, 9); c.set([112, 72, 89, 115], 4); v.setUint32(8, ppm); v.setUint32(12, ppm); c[16] = 1;
  v.setUint32(17, crc32(c.subarray(4, 17)));
  return new Blob([a.slice(0, 33), c, a.slice(33)], {type: 'image/png'});
}
function crc32(b) { let c = -1; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0); } return ~c >>> 0; }
/** ZIP sem compressão com um arquivo só, para onde o DXF não pode ser baixado direto. */
export async function zip(blob, name) {
  const d = new Uint8Array(await blob.arrayBuffer()), n = new TextEncoder().encode(name), crc = crc32(d), head = (sig, extra) => { const o = []; const u = (v, s) => { for (let i = 0; i < s; i++) o.push(v >>> i * 8 & 255); }; u(sig, 4); if (extra) u(20, 2); u(20, 2); u(0x800, 2); u(0, 2); u(0, 2); u(0x21, 2); u(crc, 4); u(d.length, 4); u(d.length, 4); u(n.length, 2); u(0, 2); if (extra) { u(0, 2); u(0, 2); u(0, 2); u(0, 4); u(0, 4); } return new Uint8Array([...o, ...n]); };
  const a = head(0x04034b50), c = head(0x02014b50, true), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, 1, true); e.setUint16(10, 1, true); e.setUint32(12, c.length, true); e.setUint32(16, a.length + d.length, true);
  return new Blob([a, d, c, e.buffer], {type: 'application/zip'});
}
