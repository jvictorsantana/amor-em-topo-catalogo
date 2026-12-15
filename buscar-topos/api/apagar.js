// Apaga miniaturas/arquivos que saíram do catálogo.
import { del } from '@vercel/blob';
import { senhaOk, lerCorpo } from './_comum.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  if (!senhaOk(req)) return res.status(401).json({ erro: 'senha' });
  const { urls } = await lerCorpo(req);
  const ok = (urls || []).filter(u => /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/(mini|arq)\//.test(u));
  if (ok.length) await del(ok);
  res.json({ apagados: ok.length });
}
