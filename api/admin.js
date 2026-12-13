import crypto from 'node:crypto';
import { handler, metodo, exigirAdmin, HttpError, getRedis, keys, hojeSP, hashSenha, perfilPublico, texto, tokenValido } from '../lib/base.js';
import { checkinsDe, recusados, atualizarResumo, apagarCheckin } from '../lib/checkins.js';
import { ordenar } from '../public/js/regras.js';

// Painel Vie: participantes com todos os números, validação dos prints e ações.
export default handler(async (req, res, usuario) => {
  exigirAdmin(usuario);
  metodo(req, 'GET', 'POST');
  const redis = getRedis();
  const hoje = hojeSP();

  if (req.method === 'GET') {
    if (req.query.convites) {
      const h = (await redis.hgetall(keys.convites)) || {};
      const convites = Object.entries(h).map(([token, c]) => ({ token, ...c })).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
      return res.status(200).json({ convites });
    }
    if (req.query.dia) {
      const dia = String(req.query.dia);
      if (!/^(\d{4}-\d{2}-\d{2}|aquecimento)$/.test(dia)) throw new HttpError(400, 'Dia inválido.');
      const [h, participantes, rec] = await Promise.all([redis.hgetall(keys.dia(dia)), redis.hgetall(keys.participantes), recusados()]);
      const prints = Object.values(h || {}).sort((a, b) => a.at - b.at).map((c) => ({
        id: c.id, t: c.t, d: c.d, arquivo: c.arquivo, email: c.email, nome: participantes?.[c.email]?.nome || c.email, recusado: !!rec[c.id],
      }));
      return res.status(200).json({ prints });
    }
    const [participantes, resumos, rec] = await Promise.all([redis.hgetall(keys.participantes), redis.hgetall(keys.resumo), recusados()]);
    const lista = Object.values(participantes || {}).map((p) => ({ ...perfilPublico(p), resumo: (resumos || {})[p.email] || null }));
    return res.status(200).json({ hoje, participantes: ordenar(lista, hoje), recusados: Object.keys(rec).length });
  }

  const corpo = req.body || {};
  switch (corpo.acao) {
    case 'recusar':
    case 'aceitar': {
      const email = String(corpo.email || '');
      const c = await redis.hget(keys.checkins(email), String(corpo.id || ''));
      if (!c) throw new HttpError(404, 'Print não encontrado.');
      if (corpo.acao === 'recusar') await redis.hset(keys.recusados, { [c.id]: Date.now() });
      else await redis.hdel(keys.recusados, c.id);
      await atualizarResumo(email);
      return res.status(200).json({ ok: true });
    }

    case 'convite-criar': {
      const nome = texto(corpo.nome, 80);
      const wa = texto(corpo.wa, 25);
      if (!nome) throw new HttpError(400, 'Informe o nome da participante.');
      const token = crypto.randomBytes(16).toString('hex');
      const convite = { nome, wa, criadoEm: new Date().toISOString() };
      await redis.hset(keys.convites, { [token]: convite });
      return res.status(200).json({ token, ...convite });
    }

    case 'convite-apagar': {
      if (!tokenValido(corpo.token)) throw new HttpError(400, 'Convite inválido.');
      await redis.hdel(keys.convites, corpo.token);
      return res.status(200).json({ ok: true });
    }

    case 'nova-senha': {
      const email = String(corpo.email || '');
      const p = await redis.hget(keys.participantes, email);
      if (!p) throw new HttpError(404, 'Participante não encontrada.');
      const senha = crypto.randomBytes(4).toString('hex');
      await redis.hset(keys.participantes, { [email]: { ...p, ...hashSenha(senha) } });
      return res.status(200).json({ senha });
    }

    case 'excluir': {
      const email = String(corpo.email || '');
      for (const c of await checkinsDe(email)) await apagarCheckin(email, c);
      await redis.del(keys.checkins(email), keys.push(email));
      await redis.hdel(keys.participantes, email);
      await redis.hdel(keys.resumo, email);
      return res.status(200).json({ ok: true });
    }

    case 'apagar-aquecimento': {
      const h = (await redis.hgetall(keys.dia('aquecimento'))) || {};
      for (const c of Object.values(h)) await apagarCheckin(c.email, c);
      await redis.del(keys.dia('aquecimento'));
      return res.status(200).json({ apagados: Object.keys(h).length });
    }

    default:
      throw new HttpError(400, 'Ação desconhecida.');
  }
});
