// Conversa com o site (Vercel): senha do ateliê, modelos na nuvem e link do cliente.
export const MODELO = document.querySelector('meta[name=modelo]')?.content || '';
export const SITE = !!document.querySelector('meta[name=site]') && !MODELO;
export const ENDERECO = 'https://amor-em-topo-simulador.vercel.app';
let senha = ''; try { senha = localStorage.getItem('senha-atelie') || ''; } catch {}
export const temSenha = () => !!senha;
export const guarda = s => { senha = s; try { s ? localStorage.setItem('senha-atelie', s) : localStorage.removeItem('senha-atelie'); } catch {} };
const falha = (pt, status) => Object.assign(new Error(pt), {pt, status});
async function pede(q, {m = 'GET', id, json, raw, extra = '', bytes} = {}) {
  let r; try { r = await fetch(`/api/sim?q=${q}${id ? '&id=' + encodeURIComponent(id) : ''}${extra}`, {method: m, cache: 'no-store', headers: {...(senha ? {'x-senha': encodeURIComponent(senha)} : {}), ...(json ? {'content-type': 'application/json'} : raw ? {'content-type': 'application/octet-stream'} : {})}, body: json ? JSON.stringify(json) : raw}); } catch { throw falha('Confira a internet e tente de novo.'); }
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw falha(j.error || 'O site não respondeu.', r.status); }
  return bytes ? r.arrayBuffer() : r.json();
}
export const senhaCriada = async () => (await pede('senha')).criada;
export async function entrar(s, criar) { const antes = senha; senha = s; try { await pede('senha', {m: 'POST', json: criar ? {criar: true, senha: s} : {}}); guarda(s); } catch (e) { senha = antes; throw e; } }
export const lista = () => pede('modelos'), modelo = id => pede('modelo', {id}), apagar = id => pede('modelo', {m: 'DELETE', id});
export const salvar = (id, json) => pede('modelo', {m: 'PUT', id, json});
export const grupos = () => pede('grupos'), grupo = (id, nome) => pede('grupo', {m: 'PUT', id, json: {nome}}), apagarGrupo = id => pede('grupo', {m: 'DELETE', id});
export const item = (id, json) => pede('grupoitem', {m: 'PUT', id, json}), publicar = (id, json) => pede('grupolink', {m: 'PUT', id, json}), desativar = id => pede('grupolink', {m: 'DELETE', id});
export const doCliente = id => pede('link', {id}), itemDoCliente = (id, item) => pede('link', {id, extra: '&item=' + encodeURIComponent(item)}), versao = id => pede('link', {id, extra: '&v=1'});
// Imagem original em partes de 3,5 MB; a mesma imagem não é enviada duas vezes.
const PARTE = 3.5e6, feitas = new Map();
export async function subir(blob) {
  if (feitas.has(blob)) return feitas.get(blob);
  const buf = await blob.arrayBuffer(), sha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(b => b.toString(16).padStart(2, '0')).join(''), n = Math.max(1, Math.ceil(buf.byteLength / PARTE));
  if ((await pede('imagem', {m: 'POST', extra: `&tem=1&n=0&sha=${sha}`})).tem < n) for (let i = 0; i < n; i++) await pede('imagem', {m: 'POST', raw: buf.slice(i * PARTE, (i + 1) * PARTE), extra: `&sha=${sha}&n=${i}`});
  const f = {sha, n, t: blob.type}; feitas.set(blob, f); return f;
}
export async function baixar(f) { const b = new Blob(await Promise.all(Array.from({length: f.n}, (_, i) => pede('imagem', {bytes: true, extra: `&sha=${f.sha}&n=${i}`}))), {type: f.t}); feitas.set(b, f); return b; }
export const paraUrl = b => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
export const deUrl = u => { const [h, d] = u.split(','), s = atob(d), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return new Blob([a], {type: h.slice(5).split(';')[0]}); };
export const marca = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36) + '-' + s.length; };
