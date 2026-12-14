import crypto from 'node:crypto';
import { handler, metodo, HttpError, getRedis, keys, hojeSP, novoId, texto } from '../lib/base.js';
import { avisar } from '../lib/push.js';
import { DIAS, diaDoDesafio, dataDoDia } from '../public/js/regras.js';

// Feed do desafio: cada participante + dia vira uma publicação com os prints
// daquele dia. Todas podem reagir (4 emojis) e comentar.
export const REACOES = { amei: '❤️', fogo: '🔥', palmas: '👏', forca: '💪' };
const DIAS_POR_PAGINA = 3;
const MAX_COMENTARIO = 400;
const MAX_COMENTARIOS = 200;

const apelido = (email) => crypto.createHash('sha256').update('d30feed:' + email).digest('hex').slice(0, 12);
const separar = (id) => { const m = /^([a-f0-9]{12})\.(\d{4}-\d{2}-\d{2})$/.exec(String(id || '')); return m ? { ap: m[1], d: m[2] } : null; };

// Dias do feed, do mais novo para o mais antigo; antes de 01/01 tudo é "aquecimento".
function diasDoFeed(hoje) {
  const i = Math.min(diaDoDesafio(hoje), DIAS);
  const dias = [];
  for (let n = i; n >= 1; n--) dias.push(dataDoDia(n));
  dias.push('aquecimento');
  return dias;
}

function resumoSocial(s, usuario, participantes, adminNome) {
  const r = s?.r || {};
  const reac = Object.fromEntries(Object.keys(REACOES).map((k) => [k, 0]));
  Object.values(r).forEach((k) => { if (k in reac) reac[k]++; });
  return {
    reac,
    minha: r[usuario.email] || null,
    comentarios: (s?.c || []).map((c) => ({
      id: c.id, texto: c.texto, at: c.at, meu: c.email === usuario.email,
      nome: participantes[c.email]?.nome || (c.admin ? `${adminNome} · Vie` : c.nome || 'Participante'),
      equipe: !!c.admin,
    })),
  };
}

export default handler(async (req, res, usuario) => {
  metodo(req, 'GET', 'POST');
  const redis = getRedis();
  const hoje = hojeSP();
  const participantes = (await redis.hgetall(keys.participantes)) || {};
  const adminNome = (process.env.ADMIN_NOME || 'Equipe').split(' ')[0];
  const porApelido = Object.fromEntries(Object.keys(participantes).map((e) => [apelido(e), e]));

  if (req.method === 'GET') {
    const pag = Math.max(0, Math.min(40, parseInt(req.query.pag, 10) || 0));
    const todos = diaDoDesafio(hoje) < 1 ? ['aquecimento'] : diasDoFeed(hoje);
    const dias = todos.slice(pag * DIAS_POR_PAGINA, (pag + 1) * DIAS_POR_PAGINA);
    const [porDia, rec] = await Promise.all([Promise.all(dias.map((d) => redis.hgetall(keys.dia(d)))), redis.hgetall(keys.recusados)]);
    const grupos = new Map();
    porDia.forEach((h) => Object.values(h || {}).forEach((c) => {
      if (!participantes[c.email] || (rec || {})[c.id]) return;
      const id = `${apelido(c.email)}.${c.d}`;
      if (!grupos.has(id)) grupos.set(id, { id, email: c.email, d: c.d, at: 0, prints: [] });
      const g = grupos.get(id);
      g.prints.push(c); g.at = Math.max(g.at, c.at);
    }));
    const datas = [...new Set([...grupos.values()].map((g) => g.d))];
    const sociais = Object.fromEntries(await Promise.all(datas.map(async (d) => [d, (await redis.hgetall(keys.social(d))) || {}])));
    const ordemTipo = { desafio: 0, feed: 1, story: 2 };
    const posts = [...grupos.values()].sort((a, b) => b.at - a.at).map((g) => {
      const p = participantes[g.email];
      return {
        id: g.id, nome: p.nome, prof: p.prof || '', eu: g.email === usuario.email, d: g.d, dia: diaDoDesafio(g.d), at: g.at,
        prints: g.prints.sort((a, b) => ordemTipo[a.t] - ordemTipo[b.t] || a.at - b.at).map((c) => ({ t: c.t, c: c.id, arquivo: c.arquivo })),
        ...resumoSocial(sociais[g.d][g.id], usuario, participantes, adminNome),
      };
    });
    return res.status(200).json({ posts, mais: (pag + 1) * DIAS_POR_PAGINA < todos.length, reacoes: REACOES });
  }

  // POST: reagir, comentar, apagar-comentario
  const { acao, post } = req.body || {};
  const alvo = separar(post);
  const dono = alvo && porApelido[alvo.ap];
  if (!dono || alvo.d > hoje || alvo.d < '2026-01-01') throw new HttpError(404, 'Publicação não encontrada.');
  const chave = keys.social(alvo.d);
  const atual = (await redis.hget(chave, post)) || { r: {}, c: [] };
  atual.r ||= {}; atual.c ||= [];

  if (acao === 'reagir') {
    const emoji = String(req.body.emoji || '');
    if (!REACOES[emoji]) throw new HttpError(400, 'Reação inválida.');
    if (atual.r[usuario.email] === emoji) delete atual.r[usuario.email];
    else atual.r[usuario.email] = emoji;
  } else if (acao === 'comentar') {
    const t = texto(req.body.texto, MAX_COMENTARIO);
    if (!t) throw new HttpError(400, 'Escreva o comentário.');
    if (atual.c.length >= MAX_COMENTARIOS) throw new HttpError(400, 'Esta publicação chegou ao limite de comentários.');
    atual.c.push({ id: novoId('m'), email: usuario.email, nome: usuario.nome, admin: usuario.role === 'admin', texto: t, at: Date.now() });
    if (dono !== usuario.email) {
      const quem = (usuario.role === 'admin' ? adminNome : usuario.nome.split(' ').find((w) => !/^(dra?|prof|sra?)\.?$/i.test(w))) || 'Alguém';
      avisar([dono], { titulo: `${quem} comentou no seu check-in`, corpo: t.slice(0, 120), url: '/#feed', tag: 'feed-' + post });
    }
  } else if (acao === 'apagar-comentario') {
    const c = atual.c.find((x) => x.id === req.body.id);
    if (!c) throw new HttpError(404, 'Comentário não encontrado.');
    if (c.email !== usuario.email && dono !== usuario.email && usuario.role !== 'admin') throw new HttpError(403, 'Você só pode apagar os seus comentários ou os da sua publicação.');
    atual.c = atual.c.filter((x) => x.id !== c.id);
  } else throw new HttpError(400, 'Ação inválida.');

  await redis.hset(chave, { [post]: atual });
  return res.status(200).json({ id: post, ...resumoSocial(atual, usuario, participantes, adminNome) });
});
