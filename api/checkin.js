import {
  handler, metodo, exigirParticipante, HttpError, getRedis, keys, novoId, lerCorpoBruto, hojeSP, ontemSP,
} from '../lib/base.js';
import { salvarArquivo, infoArquivo, lerArquivo } from '../lib/arquivos.js';
import { checkinsDe, recusados, atualizarResumo, apagarCheckin, chaveDoDia } from '../lib/checkins.js';
import { TIPOS, DIAS, diaDoDesafio, noDesafio, semanaDe } from '../public/js/regras.js';

const LIMITE = 4 * 1024 * 1024; // limite de corpo das funções da Vercel (~4,5 MB)
const TIPOS_IMAGEM = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_POR_DIA = { story: 3, feed: 4, desafio: 3 };

// Check-in do dia: enviar print, listar os próprios, apagar e abrir a imagem.
export default handler(async (req, res, usuario) => {
  metodo(req, 'GET', 'POST', 'DELETE');
  const redis = getRedis();

  // Abrir um print: a dona do print ou a administração.
  if (req.method === 'GET' && req.query.img) {
    const info = await infoArquivo(String(req.query.img));
    if (!info) throw new HttpError(404, 'Print não encontrado.');
    if (info.dono !== usuario.email && usuario.role !== 'admin') {
      // No feed, as outras participantes veem os prints que não foram recusados.
      const id = String(req.query.c || '');
      const c = id ? await redis.hget(keys.checkins(info.dono), id) : null;
      if (!c || c.arquivo !== String(req.query.img) || (await redis.hget(keys.recusados, id))) throw new HttpError(404, 'Print não encontrado.');
    }
    const conteudo = await lerArquivo(info);
    res.setHeader('Content-Type', info.tipo);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(200).send(conteudo);
  }

  exigirParticipante(usuario);
  const email = usuario.email;

  if (req.method === 'GET') {
    const [lista, rec] = await Promise.all([checkinsDe(email), recusados()]);
    return res.status(200).json({
      hoje: hojeSP(),
      ontem: ontemSP(),
      checkins: lista.map((c) => ({ ...c, recusado: !!rec[c.id] })),
    });
  }

  if (req.method === 'DELETE') {
    const id = String(req.query.id || '');
    const c = await redis.hget(keys.checkins(email), id);
    if (!c) throw new HttpError(404, 'Check-in não encontrado.');
    await apagarCheckin(email, c);
    await atualizarResumo(email);
    return res.status(200).json({ ok: true });
  }

  // POST: corpo = imagem; ?tipo=story|feed|desafio&quando=hoje|ontem
  const tipo = String(req.query.tipo || '');
  if (!TIPOS[tipo]) throw new HttpError(400, 'Tipo de check-in inválido.');
  const d = req.query.quando === 'ontem' ? ontemSP() : hojeSP();
  if (diaDoDesafio(hojeSP()) > DIAS + 1 || diaDoDesafio(d) > DIAS) throw new HttpError(400, 'O desafio já terminou.');
  if (tipo === 'desafio' && !noDesafio(d)) throw new HttpError(400, 'O desafio da semana começa em 01/01.');
  if (tipo === 'desafio' && semanaDe(d) > 4) throw new HttpError(400, 'A última semana não tem desafio extra.');

  const tipoImagem = String(req.headers['content-type'] || '').split(';')[0];
  if (!TIPOS_IMAGEM.includes(tipoImagem)) throw new HttpError(400, 'Envie uma imagem (JPG, PNG ou WebP).');
  const corpo = await lerCorpoBruto(req);
  if (!corpo.length) throw new HttpError(400, 'Imagem vazia.');
  if (corpo.length > LIMITE) throw new HttpError(413, 'A imagem passou de 4 MB.');

  const lista = await checkinsDe(email);
  if (lista.filter((c) => c.d === d && c.t === tipo).length >= MAX_POR_DIA[tipo]) throw new HttpError(400, 'Você já enviou o máximo de prints deste tipo neste dia.');
  if (tipo === 'desafio') {
    const rec = await recusados();
    if (lista.some((c) => c.t === 'desafio' && noDesafio(c.d) && semanaDe(c.d) === semanaDe(d) && !rec[c.id])) throw new HttpError(400, 'O desafio desta semana já foi enviado.');
  }

  const arquivo = await salvarArquivo(email, tipoImagem, corpo);
  const c = { id: novoId('c'), t: tipo, d, arquivo, at: Date.now() };
  await redis.hset(keys.checkins(email), { [c.id]: c });
  await redis.hset(chaveDoDia(d), { [c.id]: { ...c, email } });
  await atualizarResumo(email);
  return res.status(200).json({ checkin: c });
});

export const config = { api: { bodyParser: false } };
