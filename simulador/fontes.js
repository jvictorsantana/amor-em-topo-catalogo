// Fontes instaladas no computador (Chrome e Edge) ou enviadas em arquivo. A chave é 'pc:' + nome da fonte.
export const doPc = k => typeof k === 'string' && k.startsWith('pc:');
export const nomeLetra = k => doPc(k) ? k.slice(3) : k;
export const chaveDe = n => 'pc:' + n.replace(/["\\\n]/g, '').trim().slice(0, 80);
const erro = (pt, tipo) => Object.assign(new Error(pt), {pt, tipo});
/** Deixa a fonte pronta para o desenho. Devolve o arquivo com o tipo certo. */
export async function registra(k, blob) {
  const b = new Uint8Array(await blob.arrayBuffer()), c = String.fromCharCode(...b.slice(0, 4)), type = {OTTO: 'font/otf', wOFF: 'font/woff', wOF2: 'font/woff2'}[c] || 'font/ttf';
  // peso de 1 a 1000: o navegador não engrossa a letra por conta própria
  let f; try { f = await new FontFace(k, b.buffer, {weight: '1 1000'}).load(); } catch { throw erro('Não consegui usar a fonte ' + nomeLetra(k) + '. O arquivo dela não abre no navegador.'); }
  for (const x of [...document.fonts]) if (x.family.replace(/"/g, '') === k) document.fonts.delete(x);
  document.fonts.add(f); return new Blob([b], {type});
}
const WIN = /^(Arial|Bahnschrift|Calibri|Cambria|Candara|Cascadia|Comic Sans|Consolas|Constantia|Corbel|Courier|Ebrima|Franklin Gothic|Gabriola|Gadugi|Georgia|HoloLens|Impact|Ink Free|Javanese|Leelawadee|Lucida|Malgun|Marlett|Microsoft|MingLiU|Mongolian|MS |MV Boli|Myanmar|Nirmala|NSimSun|Palatino|PMingLiU|Sans Serif Collection|Segoe|SimSun|Sitka|Sylfaen|Symbol|Tahoma|Times New Roman|Trebuchet|Verdana|Webdings|Wingdings|Yu Gothic)/;
/** Lista as fontes deste computador: as instaladas há pouco primeiro, as do Windows no fim. */
export async function doComputador() {
  if (!window.queryLocalFonts) throw erro('Este navegador não mostra as fontes do computador.', 'sem');
  let l; try { l = await window.queryLocalFonts(); } catch { l = []; } if (!l.length) throw erro('O navegador não deixou ver as fontes do computador.', 'negado');
  let vistas = null; try { vistas = JSON.parse(localStorage.getItem('fontes-vistas')); } catch {}
  const agora = Date.now(), mapa = {}, m = new Map(); for (const f of l) if (!m.has(f.fullName)) { m.set(f.fullName, f); mapa[f.fullName] = vistas ? vistas[f.fullName] ?? agora : 0; }
  try { localStorage.setItem('fontes-vistas', JSON.stringify(mapa)); } catch {}
  const o = [...m.values()].map(f => ({nome: f.fullName, familia: f.family, estilo: f.style, nova: mapa[f.fullName] > agora - 7 * 864e5, win: WIN.test(f.family), blob: () => f.blob()}));
  return o.sort((a, b) => b.nova - a.nova || a.win - b.win || a.nome.localeCompare(b.nome, 'pt-BR'));
}
/** Letras do texto que a fonte não tem (comum em fonte grátis: ã, ç, é). */
export function faltam(k, texto) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d', {willReadFrequently: true}), px = (t, r) => { g.clearRect(0, 0, 64, 64); g.font = `40px "${k}", ${r}`; g.fillText(t, 10, 46); return g.getImageData(0, 0, 64, 64).data.join(); };
  return [...new Set(texto.normalize('NFC').replace(/\s/g, ''))].slice(0, 60).filter(t => px(t, 'serif') !== px(t, 'monospace'));
}
