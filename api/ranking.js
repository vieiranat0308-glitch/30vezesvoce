import { handler, metodo, getRedis, keys, hojeSP } from '../lib/base.js';
import { ordenar, diaDoDesafio } from '../public/js/regras.js';

// Ranking: as participantes veem só a ordem; a administração vê os números.
export default handler(async (req, res, usuario) => {
  metodo(req, 'GET');
  const redis = getRedis();
  const hoje = hojeSP();
  const [participantes, resumos] = await Promise.all([redis.hgetall(keys.participantes), redis.hgetall(keys.resumo)]);
  const lista = Object.values(participantes || {}).map((p) => ({ email: p.email, nome: p.nome, prof: p.prof, ig: p.ig, resumo: (resumos || {})[p.email] || null }));
  const admin = usuario.role === 'admin';
  const comecou = diaDoDesafio(hoje) >= 1;
  const ordem = comecou || admin ? ordenar(lista, hoje) : lista.sort((a, b) => a.nome.localeCompare(b.nome));
  return res.status(200).json({
    hoje,
    comecou,
    lista: ordem.map((p) => ({
      nome: p.nome, prof: p.prof, ig: p.ig, eu: p.email === usuario.email,
      ...(admin ? { pts: p.resumo?.pts || 0, stories: p.resumo?.stories || 0, feeds: p.resumo?.feeds || 0, desafios: p.resumo?.desafios || 0, sequencia: p.sequencia || 0 } : {}),
    })),
  });
});
