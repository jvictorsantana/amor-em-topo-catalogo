import { put, get, del, list } from '@vercel/blob';
// Loja privada: nada é lido sem passar por esta API. useCache:false traz sempre a última versão.
export const valid = id => typeof id === 'string' && /^[A-Za-z0-9_-]{6,64}$/.test(id);
export const grava = (p, body, type = 'application/json') => put(p, body, { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: type });
export async function le(p) { let r; try { r = await get(p, { access: 'private', useCache: false }); } catch (e) { if (e?.name === 'BlobNotFoundError') return null; throw e; } if (!r || !r.stream) return null; return Buffer.from(await new Response(r.stream).arrayBuffer()); }
export const leJson = async p => { const b = await le(p); return b ? JSON.parse(b.toString('utf8')) : null; };
export const apaga = p => del(p);
export async function nomes(prefix) { const out = []; let cursor; do { const r = await list({ prefix, cursor, limit: 1000 }); out.push(...r.blobs.map(b => b.pathname)); cursor = r.hasMore ? r.cursor : null; } while (cursor); return out; }
