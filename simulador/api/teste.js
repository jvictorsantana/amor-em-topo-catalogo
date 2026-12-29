import { grava, le, leJson, apaga, nomes } from '../lib/dados.js';
// Só para conferir o armazenamento nas prévias; sai antes de ir ao ar.
export default async function handler(req, res) {
  if (process.env.VERCEL_ENV === 'production') return res.status(404).end();
  const o = {}, p = 'teste/a.json'; try { o.vazio = await leJson('teste/nada.json'); await grava(p, '{"n":1}'); o.um = (await leJson(p)).n; await grava(p, '{"n":2}'); o.dois = (await leJson(p)).n; const b = Buffer.alloc(3.4e6, 7); await grava('teste/b', b, 'application/octet-stream'); o.grande = b.equals(await le('teste/b')); o.nomes = await nomes('teste/'); await apaga([p, 'teste/b']); o.fim = await nomes('teste/'); } catch (e) { o.erro = String(e); } res.json(o);
}
