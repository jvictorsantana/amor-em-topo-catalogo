import fs from 'node:fs';
import path from 'node:path';
import { valid, le, leJson } from '../lib/dados.js';
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
// Página do cliente: o mesmo simulador, só para ver, com nome e foto na prévia do WhatsApp.
export default async function handler(req, res) {
  const id = String(req.query.id || ''), ok = valid(id);
  if (req.query.capa) { const b = ok && await le(`capa/${id}.jpg`).catch(() => null); if (!b) return res.status(404).end(); res.setHeader('content-type', 'image/jpeg'); res.setHeader('cache-control', 'public, max-age=60'); return res.status(200).send(b); }
  const v = ok ? await leJson(`versao/${id}.json`).catch(() => null) : null, host = `https://${req.headers['x-forwarded-host'] || req.headers.host}`;
  const t = v?.nome ? `${v.nome} | Amor em Topo` : 'Seu modelo em 3D | Amor em Topo', d = 'Toque para ver em 3D e girar com o dedo.';
  const tags = `<base href="/"><meta name="modelo" content="${ok ? esc(id) : 'x'}"><meta property="og:title" content="${esc(t)}"><meta property="og:description" content="${d}"><meta property="og:type" content="website">` + (v ? `<meta property="og:image" content="${esc(host)}/api/pagina?capa=1&amp;id=${esc(id)}&amp;v=${+v.em}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">` : '');
  const html = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8').replace('<meta charset="utf-8">', () => '<meta charset="utf-8">' + tags).replace(/<title>[^<]*<\/title>/, () => `<title>${esc(t)}</title>`).replace('<body>', '<body class="cli cliente">');
  res.setHeader('content-type', 'text/html; charset=utf-8'); res.setHeader('cache-control', 'no-store'); res.status(v ? 200 : 404).send(html);
}
