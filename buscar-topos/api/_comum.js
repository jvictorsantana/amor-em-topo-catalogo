import { timingSafeEqual } from 'node:crypto';
export function senhaOk(req) {
  const dada = String(req.headers['x-senha'] || '');
  const certa = String(process.env.SENHA || '');
  if (!certa || dada.length !== certa.length) return false;
  return timingSafeEqual(Buffer.from(dada), Buffer.from(certa));
}
export async function lerCorpo(req) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
  const partes = []; for await (const p of req) partes.push(p);
  return JSON.parse(Buffer.concat(partes).toString('utf8') || '{}');
}
