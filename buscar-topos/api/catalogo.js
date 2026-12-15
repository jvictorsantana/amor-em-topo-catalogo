// GET: devolve o catálogo; PUT: grava o catálogo inteiro. Os dois exigem a senha (cabeçalho x-senha).
import { list, put, del } from '@vercel/blob';
import { senhaOk, lerCorpo } from './_comum.js';
const PASTA = 'dados/catalogo';
async function versoes() {
  const { blobs } = await list({ prefix: PASTA });
  return blobs.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!senhaOk(req)) return res.status(401).json({ erro: 'senha' });
  if (req.method === 'GET') {
    const v = await versoes();
    if (!v.length) return res.json({ itens: [] });
    const r = await fetch(v[0].url + '?t=' + Date.now(), { cache: 'no-store' });
    return res.json(await r.json());
  }
  if (req.method === 'PUT') {
    const dados = await lerCorpo(req);
    if (!Array.isArray(dados.itens)) return res.status(400).json({ erro: 'formato' });
    dados.atualizado = new Date().toISOString();
    await put(PASTA + '.json', JSON.stringify(dados), { access: 'public', addRandomSuffix: true, contentType: 'application/json', cacheControlMaxAge: 60 });
    const v = await versoes();
    // guarda as 5 últimas versões (dá para voltar se algo der errado)
    if (v.length > 5) await del(v.slice(5).map(b => b.url));
    return res.json({ ok: true, total: dados.itens.length });
  }
  res.status(405).end();
}
