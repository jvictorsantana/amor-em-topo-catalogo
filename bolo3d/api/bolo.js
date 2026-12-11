import { put, head, del } from '@vercel/blob';
import crypto from 'node:crypto';

const ok = (k) => {
  const want = process.env.EDITOR_KEY || '';
  if (!want || !k) return false;
  const a = Buffer.from(String(k)), b = Buffer.from(want);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
const valid = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{6,40}$/.test(id);

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  try {
    if (req.method === 'POST') {
      const { key, img, pcs, p } = req.body || {};
      if (!ok(key)) return res.status(401).json({ error: 'Senha do ateliê incorreta.' });
      if (typeof img !== 'string' || !img.startsWith('data:image/') || img.length > 4_000_000)
        return res.status(400).json({ error: 'Imagem inválida ou grande demais.' });
      if (pcs != null && (typeof pcs !== 'string' || !pcs.startsWith('data:image/') || img.length + pcs.length > 4_300_000))
        return res.status(400).json({ error: 'Imagem dos topos inválida ou grande demais.' });
      const id = crypto.randomBytes(9).toString('base64url');
      const clean = {};
      for (const k of ['dia', 'alt', 'cBolo', 'cBase', 'cam', 'name']) if (p && p[k] != null) clean[k] = String(p[k]).slice(0, 80);
      clean.metal = !!(p && p.metal);
      // ajustes das peças (mover, tamanho, girar): só números, chave = índice da peça
      const num = v => (typeof v === 'number' && isFinite(v) ? Math.round(v * 1000) / 1000 : 0);
      const map = (o, n) => { const r = {}; if (o && typeof o === 'object') for (const [k, v] of Object.entries(o).slice(0, 200)) { if (!/^\d{1,3}$/.test(k)) continue; r[k] = n ? (Array.isArray(v) ? v.slice(0, n).map(num) : null) : num(v); if (r[k] == null) delete r[k]; } return r; };
      if (p) { clean.moves = map(p.moves, 3); clean.smoves = map(p.smoves, 2); for (const k of ['scl', 'sscl', 'rot', 'srot']) clean[k] = map(p[k], 0); }
      await put(`bolos/${id}.json`, JSON.stringify({ img, ...(pcs ? { pcs } : {}), p: clean, at: Date.now() }), {
        access: 'public', addRandomSuffix: false, contentType: 'application/json',
      });
      return res.status(200).json({ id });
    }
    if (req.method === 'GET') {
      const id = req.query.id;
      if (!valid(id)) return res.status(400).json({ error: 'Link inválido.' });
      let meta;
      try { meta = await head(`bolos/${id}.json`); } catch { return res.status(404).json({ error: 'Não encontrado.' }); }
      const r = await fetch(meta.url);
      if (!r.ok) return res.status(404).json({ error: 'Não encontrado.' });
      res.setHeader('content-type', 'application/json');
      return res.status(200).send(await r.text());
    }
    if (req.method === 'DELETE') {
      if (!ok(req.headers['x-key'])) return res.status(401).json({ error: 'Senha do ateliê incorreta.' });
      const id = req.query.id;
      if (!valid(id)) return res.status(400).json({ error: 'Link inválido.' });
      try { const meta = await head(`bolos/${id}.json`); await del(meta.url); } catch {}
      return res.status(200).json({ ok: true });
    }
    res.setHeader('allow', 'GET, POST, DELETE');
    return res.status(405).end();
  } catch (e) {
    return res.status(500).json({ error: 'Erro no servidor. Tente de novo.' });
  }
}
