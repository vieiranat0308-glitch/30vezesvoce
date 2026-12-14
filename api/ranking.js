import { handler, metodo, getRedis, keys, hojeSP } from '../lib/base.js';
import { ordenar, diaDoDesafio, DIAS } from '../public/js/regras.js';

// Ranking no estilo GymRats: posição, nome e dias ativos para todas.
// Os pontos e o detalhe de cada uma ficam só para a administração.
export default handler(async (req, res, usuario) => {
  metodo(req, 'GET');
  const redis = getRedis();
  const hoje = hojeSP();
  const [participantes, resumos] = await Promise.all([redis.hgetall(keys.participantes), redis.hgetall(keys.resumo)]);
  const lista = Object.values(participantes || {}).map((p) => ({ email: p.email, nome: p.nome, prof: p.prof, ig: p.ig, resumo: (resumos || {})[p.email] || null }));
  const admin = usuario.role === 'admin';
  const comecou = diaDoDesafio(hoje) >= 1;
  const ordem = comecou || admin ? ordenar(lista, hoje) : lista.sort((a, b) => a.nome.localeCompare(b.nome));

  // Empate (mesmos pontos e mesma sequência) divide a posição, como no GymRats.
  let pos = 0, antes = null;
  const diasDe = (r) => (r?.dias ? r.dias.length : r?.stories || 0);
  const linhas = ordem.map((p, i) => {
    const chave = `${p.resumo?.pts || 0}|${p.sequencia || 0}`;
    if (chave !== antes) { pos = i + 1; antes = chave; }
    return {
      pos: comecou ? pos : null, nome: p.nome, prof: p.prof, ig: p.ig, eu: p.email === usuario.email, dias: diasDe(p.resumo),
      ...(admin ? { pts: p.resumo?.pts || 0, stories: p.resumo?.stories || 0, feeds: p.resumo?.feeds || 0, desafios: p.resumo?.desafios || 0, sequencia: p.sequencia || 0 } : {}),
    };
  });

  const rs = ordem.map((p) => p.resumo).filter(Boolean);
  const total = rs.reduce((s, r) => s + (r.total ?? (r.stories || 0) + (r.feeds || 0) + (r.desafios || 0)), 0);
  const diasGrupo = new Set(rs.flatMap((r) => r.dias || r.diasStories || [])).size;
  const corridos = Math.min(Math.max(diaDoDesafio(hoje), 0), DIAS);
  return res.status(200).json({
    hoje, comecou, lista: linhas,
    grupo: { inscritas: linhas.length, checkins: total, diasAtivos: diasGrupo, media: corridos ? total / corridos : 0 },
  });
});
