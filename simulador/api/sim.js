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
  const q = String(req.query.q || ''), id = req.query.id, m = req.method, b = req.body || {}, out = (c, j) => res.status(c).json(j);
  try {
    // ----- cliente: só leitura do que foi enviado no link
    if (q === 'link' && m === 'GET') {
      if (!valid(id)) return out(400, { error: 'Link inválido.' });
      if (req.query.v) { const r = await leJson(`versao/${id}.json`); return r ? out(200, r) : out(404, { error: 'Este link não está mais ativo.' }); }
      const r = await leJson(`links/${id}.json`); if (!r) return out(404, { error: 'Este link não está mais ativo.' });
      const { grupo, ...pub } = r; if (!req.query.item) return out(200, pub);
      if (!valid(grupo) || !pub.itens?.some(x => x.id === req.query.item)) return out(404, { error: 'Este modelo não está mais no link.' });
      const it = await le(`itens/${grupo}/${req.query.item}.json`); if (!it) return out(404, { error: 'Este modelo não está mais no link.' });
      res.setHeader('content-type', 'application/json'); return res.status(200).send(it);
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
    const todos = async p => (await Promise.all((await nomes(p)).map(x => leJson(x).catch(() => null)))).filter(Boolean);
    if (q === 'grupos' && m === 'GET') return out(200, await todos('grupos/'));
    if (!valid(id)) return out(400, { error: 'Modelo inválido.' });
    const tira = async l => { await Promise.all([`links/${l}.json`, `versao/${l}.json`, `capa/${l}.jpg`].map(p => apaga(p).catch(() => {}))); };
    // ----- grupos: cada festa guarda os seus modelos e tem um link só
    if (q.startsWith('grupo')) {
      const g = await leJson(`grupos/${id}.json`), guarda = async x => { await grava(`grupos/${id}.json`, JSON.stringify(x)); return x; };
      if (q === 'grupo' && m === 'PUT') { const nome = txt(b.nome, 60).trim(); if (!nome) return out(400, { error: 'Dê um nome para a festa.' }); return out(200, await guarda({ id, em: Date.now(), ...(g || {}), nome })); }
      if (!g) return out(404, { error: 'Festa não encontrada.' });
      const doGrupo = async () => (await todos('resumo/')).filter(x => x.grupo === id).sort((a, c) => (a.criado || a.em) - (c.criado || c.em));
      if (q === 'grupo' && m === 'DELETE') { if ((await doGrupo()).length) return out(409, { error: 'Apague ou mude de festa os modelos antes.' }); if (g.link) await tira(g.link); const it = await nomes(`itens/${id}/`); await apaga([...it, `grupos/${id}.json`]); return out(200, { ok: true }); }
      if (q === 'grupoitem' && m === 'PUT') { if (!valid(b.modelo) || typeof b.state !== 'string' || !b.files || typeof b.files !== 'object' || !Object.values(b.files).every(f => foto(f, MAX))) return out(400, { error: 'Modelo inválido.' }); JSON.parse(b.state); await grava(`itens/${id}/${b.modelo}.json`, JSON.stringify({ state: b.state, files: b.files })); return out(200, { ok: true }); }
      if (q === 'grupolink' && m === 'PUT') {
        if (!foto(b.capa, 400_000)) return out(400, { error: 'Foto inválida.' });
        const prontos = new Set((await nomes(`itens/${id}/`)).map(p => p.split('/').pop().replace('.json', ''))), ms = (await doGrupo()).filter(x => prontos.has(x.id)); if (!ms.length) return out(400, { error: 'Salve um modelo nesta festa antes.' });
        const link = g.link || crypto.randomBytes(9).toString('base64url'), em = Date.now();
        await grava(`capa/${link}.jpg`, Buffer.from(b.capa.split(',')[1], 'base64'), 'image/jpeg');
        await grava(`links/${link}.json`, JSON.stringify({ grupo: id, nome: g.nome, em, itens: ms.map(({ id, nome, thumb }) => ({ id, nome, thumb })) })); await grava(`versao/${link}.json`, JSON.stringify({ em, nome: g.nome }));
        const fora = [...prontos].filter(x => !ms.some(y => y.id === x)); if (fora.length) await apaga(fora.map(x => `itens/${id}/${x}.json`));
        return out(200, await guarda({ ...g, link, linkEm: em, linkNome: g.nome, pub: Object.fromEntries(ms.map(x => [x.id, x.em])) }));
      }
      if (q === 'grupolink' && m === 'DELETE') { if (g.link) await tira(g.link); const { link, linkEm, linkNome, pub, ...x } = g; return out(200, await guarda(x)); }
      return out(405, { error: 'Pedido inválido.' });
    }
    if (q === 'modelo' && m === 'GET') { const r = await le(`modelos/${id}.json`); if (!r) return out(404, { error: 'Modelo não encontrado.' }); res.setHeader('content-type', 'application/json'); return res.status(200).send(r); }
    const resumo = await leJson(`resumo/${id}.json`);
    if (q === 'modelo' && m === 'PUT') {
      if (typeof b.state !== 'string' || b.state.length > 1_000_000 || !b.files || typeof b.files !== 'object') return out(400, { error: 'Modelo inválido.' });
      JSON.parse(b.state); const agora = Date.now(), r = { criado: agora, ...(resumo || {}), id, tipo: txt(b.tipo, 40), marca: txt(b.marca, 80), nome: txt(b.nome, 60), thumb: foto(b.thumb, 120_000) ? b.thumb : '', em: agora };
      const g = valid(b.grupo) && await leJson(`grupos/${b.grupo}.json`); if (g) r.grupo = g.id; else delete r.grupo;
      // link antigo, de um modelo só: a festa fica com o mesmo endereço
      if (g && r.link && !g.link) { await grava(`grupos/${g.id}.json`, JSON.stringify({ ...g, link: r.link, pub: {} })); delete r.link; delete r.linkEm; delete r.linkMarca; }
      await grava(`modelos/${id}.json`, JSON.stringify({ state: b.state, files: b.files })); await grava(`resumo/${id}.json`, JSON.stringify(r)); return out(200, r);
    }
    if (!resumo) return out(404, { error: 'Modelo não encontrado.' });
    if (q === 'modelo' && m === 'DELETE') { if (resumo.link) await tira(resumo.link); await apaga([`modelos/${id}.json`, `resumo/${id}.json`]); return out(200, { ok: true }); }
    return out(405, { error: 'Pedido inválido.' });
  } catch (e) { console.error(e); return out(500, { error: 'Erro no servidor. Tente de novo.' }); }
}
