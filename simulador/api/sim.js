import crypto from 'node:crypto';
import { valid, grava, le, leJson, apaga, nomes } from '../lib/dados.js';

const scrypt = (s, salt) => new Promise((ok, no) => crypto.scrypt(s, salt, 32, (e, k) => e ? no(e) : ok(k)));
const SENHA = 'config/senha.json';
async function confere(senha, cfg) {
  if (!cfg || typeof senha !== 'string' || !senha || senha.length > 200) return false;
  return crypto.timingSafeEqual(await scrypt(senha, Buffer.from(cfg.sal, 'hex')), Buffer.from(cfg.hash, 'hex'));
}
const txt = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const foto = (v, n) => typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= n;
const MAX = 4_000_000;

export default async function handler(req, res) {
  res.setHeader('cache-control', 'no-store');
  const q = req.query.q, id = req.query.id, m = req.method, b = req.body || {}, out = (c, j) => res.status(c).json(j);
  try {
    // ----- cliente: só leitura do que foi enviado no link
    if (q === 'link' && m === 'GET') {
      if (!valid(id)) return out(400, { error: 'Link inválido.' });
      if (req.query.v) { const r = await leJson(`versao/${id}.json`); return r ? out(200, r) : out(404, { error: 'Este link não está mais ativo.' }); }
      const r = await le(`links/${id}.json`); if (!r) return out(404, { error: 'Este link não está mais ativo.' });
      res.setHeader('content-type', 'application/json'); return res.status(200).send(r);
    }
    // ----- senha do ateliê
    const cfg = await leJson(SENHA);
    if (q === 'senha' && m === 'GET') return out(200, { criada: !!cfg });
    if (q === 'senha' && m === 'POST' && b.criar) {
      if (cfg) return out(409, { error: 'A senha já foi criada.' });
      if (typeof b.senha !== 'string' || b.senha.length < 8 || b.senha.length > 200) return out(400, { error: 'Use pelo menos 8 letras ou números.' });
      const sal = crypto.randomBytes(16); await grava(SENHA, JSON.stringify({ sal: sal.toString('hex'), hash: (await scrypt(b.senha, sal)).toString('hex') }));
      return out(200, { ok: true });
    }
    let senha = ''; try { senha = decodeURIComponent(req.headers['x-senha'] || ''); } catch {}
    if (!await confere(senha, cfg)) { await new Promise(r => setTimeout(r, 900)); return out(401, { error: 'Senha incorreta.' }); }
    if (q === 'senha') return out(200, { ok: true });

    if (q === 'modelos' && m === 'GET') return out(200, (await Promise.all((await nomes('resumo/')).map(p => leJson(p).catch(() => null)))).filter(Boolean));
    if (q === 'imagem') {
      const { sha, n } = req.query; if (!/^[a-f0-9]{64}$/.test(sha || '') || !/^\d{1,2}$/.test(n || '')) return out(400, { error: 'Imagem inválida.' });
      const p = `img/${sha}/${n}`;
      if (m === 'GET') { const r = await le(p); if (!r) return out(404, { error: 'Imagem não encontrada.' }); res.setHeader('content-type', 'application/octet-stream'); return res.status(200).send(r); }
      if (m === 'HEAD' || (m === 'POST' && req.query.tem)) return out(200, { tem: (await nomes(`img/${sha}/`)).length });
      if (m === 'POST') { if (!Buffer.isBuffer(req.body) || req.body.length > MAX) return out(400, { error: 'Imagem inválida.' }); await grava(p, req.body, 'application/octet-stream'); return out(200, { ok: true }); }
    }
    if (!valid(id)) return out(400, { error: 'Modelo inválido.' });
    if (q === 'modelo' && m === 'GET') { const r = await le(`modelos/${id}.json`); if (!r) return out(404, { error: 'Modelo não encontrado.' }); res.setHeader('content-type', 'application/json'); return res.status(200).send(r); }
    const resumo = await leJson(`resumo/${id}.json`);
    if (q === 'modelo' && m === 'PUT') {
      if (typeof b.state !== 'string' || b.state.length > 1_000_000 || !b.files || typeof b.files !== 'object') return out(400, { error: 'Modelo inválido.' });
      JSON.parse(b.state); const r = { ...(resumo || {}), id, nome: txt(b.nome, 60), thumb: foto(b.thumb, 120_000) ? b.thumb : '', em: Date.now() };
      await grava(`modelos/${id}.json`, JSON.stringify({ state: b.state, files: b.files })); await grava(`resumo/${id}.json`, JSON.stringify(r)); return out(200, r);
    }
    if (!resumo) return out(404, { error: 'Modelo não encontrado.' });
    const tira = async l => { await Promise.all([`links/${l}.json`, `versao/${l}.json`, `capa/${l}.jpg`].map(p => apaga(p).catch(() => {}))); };
    if (q === 'modelo' && m === 'DELETE') { if (resumo.link) await tira(resumo.link); await apaga([`modelos/${id}.json`, `resumo/${id}.json`]); return out(200, { ok: true }); }
    // ----- gerar e atualizar o link: o endereço continua sempre o mesmo
    if (q === 'link' && m === 'PUT') {
      if (typeof b.state !== 'string' || typeof b.files !== 'object' || !Object.values(b.files).every(f => foto(f, MAX)) || !foto(b.capa, 400_000)) return out(400, { error: 'Modelo inválido.' });
      JSON.parse(b.state); const link = resumo.link || crypto.randomBytes(9).toString('base64url'), em = Date.now(), nome = txt(b.nome, 60);
      await grava(`links/${link}.json`, JSON.stringify({ nome, state: b.state, files: b.files, em }));
      await grava(`capa/${link}.jpg`, Buffer.from(b.capa.split(',')[1], 'base64'), 'image/jpeg');
      await grava(`versao/${link}.json`, JSON.stringify({ em, nome }));
      const r = { ...resumo, link, linkEm: em, linkMarca: txt(b.marca, 80) }; await grava(`resumo/${id}.json`, JSON.stringify(r)); return out(200, r);
    }
    if (q === 'link' && m === 'DELETE') { if (resumo.link) await tira(resumo.link); const { link, linkEm, linkMarca, ...r } = resumo; await grava(`resumo/${id}.json`, JSON.stringify(r)); return out(200, r); }
    return out(405, { error: 'Pedido inválido.' });
  } catch (e) { console.error(e); return out(500, { error: 'Erro no servidor. Tente de novo.' }); }
}
