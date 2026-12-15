// Gera a autorização para o navegador enviar miniaturas e arquivos direto para o Blob.
import { handleUpload } from '@vercel/blob/client';
import { senhaOk, lerCorpo } from './_comum.js';
export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const body = await lerCorpo(req);
  if (body?.type === 'blob.generate-client-token' && !senhaOk(req)) return res.status(401).json({ error: 'senha' });
  try {
    const r = await handleUpload({
      body, request: req,
      onBeforeGenerateToken: async (pathname) => {
        if (!/^(mini|arq)\//.test(pathname)) throw new Error('caminho');
        return { addRandomSuffix: true, maximumSizeInBytes: 200 * 1024 * 1024, allowedContentTypes: ['image/webp', 'image/png', 'application/octet-stream'] };
      },
      onUploadCompleted: async () => {},
    });
    res.json(r);
  } catch (e) { res.status(400).json({ error: String(e.message || e) }); }
}
