import { handler, metodo, HttpError, getRedis, keys, iguaisSeguro, hojeSP } from '../lib/base.js';
import { chavesVapid, inscricaoValida, inscrever, cancelar, avisar } from '../lib/push.js';
import { DIAS, SEMANAS, diaDoDesafio, semanaDe } from '../public/js/regras.js';

// Notificações push: ativar/desativar no aparelho, teste e o lembrete diário
// (chamado pelo agendamento da Vercel, configurado em vercel.json).
export default handler(async (req, res, usuario) => {
  metodo(req, 'GET', 'POST');

  if (req.query.rotina) {
    if (!chamadaDoAgendamento(req)) throw new HttpError(401, 'Só o agendamento da Vercel chama esta rotina.');
    return res.status(200).json(await rotinaDoDia());
  }
  if (!usuario) throw new HttpError(401, 'Faça login para continuar.');

  if (req.method === 'GET') return res.status(200).json({ chavePublica: (await chavesVapid()).publicKey });

  const corpo = req.body || {};
  switch (corpo.acao) {
    case 'inscrever':
      if (!inscricaoValida(corpo.inscricao)) throw new HttpError(400, 'Inscrição inválida.');
      await inscrever(usuario.email, corpo.inscricao);
      return res.status(200).json({ ok: true });
    case 'cancelar':
      await cancelar(usuario.email, String(corpo.endpoint || ''));
      return res.status(200).json({ ok: true });
    case 'testar': {
      const enviados = await avisar([usuario.email], { titulo: 'Notificações ativadas', corpo: 'É assim que os lembretes do Desafio Vie vão chegar.', url: '/' });
      if (!enviados) throw new HttpError(400, 'Nenhum aparelho com notificações ativadas nesta conta.');
      return res.status(200).json({ enviados });
    }
    default:
      throw new HttpError(400, 'Ação desconhecida.');
  }
}, { publico: true });

function chamadaDoAgendamento(req) {
  const segredo = process.env.CRON_SECRET;
  if (segredo) return iguaisSeguro(req.headers.authorization, `Bearer ${segredo}`);
  return /vercel-cron/i.test(String(req.headers['user-agent'] || ''));
}

// Uma vez por dia (fim da tarde): lembra quem ainda não mandou o print dos stories
// e, na virada de semana, avisa o desafio novo.
export async function rotinaDoDia() {
  const redis = getRedis();
  const hoje = hojeSP();
  if (!(await redis.set(keys.rotinaDoDia(hoje), 1, { nx: true, ex: 60 * 60 * 36 }))) return { hoje, jaRodou: true };
  const i = diaDoDesafio(hoje);
  const [participantes, resumos] = await Promise.all([redis.hgetall(keys.participantes), redis.hgetall(keys.resumo)]);
  const todas = Object.keys(participantes || {});
  let enviados = 0;

  if (i === 0) {
    enviados += await avisar(todas, { titulo: 'Amanhã começa o Desafio Vie', corpo: '30 dias, 30 vezes você. Prepare os stories de amanhã!', url: '/', tag: `vespera-${hoje}` });
    return { hoje, enviados };
  }
  if (i < 1 || i > DIAS) return { hoje, foraDoDesafio: true };

  const semana = semanaDe(hoje);
  if ((i - 1) % 7 === 0 && semana <= 4) {
    enviados += await avisar(todas, { titulo: `Desafio da semana ${semana}`, corpo: SEMANAS[semana - 1].texto, url: '/#checkin', tag: `semana-${semana}` });
  }
  const faltando = todas.filter((e) => !((resumos || {})[e]?.diasStories || []).includes(hoje));
  enviados += await avisar(faltando, { titulo: `Dia ${i} de ${DIAS}: falta selar hoje`, corpo: 'Publique seus stories e envie o print no app do desafio.', url: '/#checkin', tag: `stories-${hoje}` });
  return { hoje, dia: i, faltando: faltando.length, enviados };
}
