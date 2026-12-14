import { getRedis, keys } from './base.js';
import { pontuar, noDesafio } from '../public/js/regras.js';
import { apagarArquivo } from './arquivos.js';

export const chaveDoDia = (d) => keys.dia(noDesafio(d) ? d : 'aquecimento');

export async function checkinsDe(email) {
  const h = (await getRedis().hgetall(keys.checkins(email))) || {};
  return Object.values(h).sort((a, b) => a.at - b.at);
}

export async function recusados() {
  return (await getRedis().hgetall(keys.recusados)) || {};
}

// Recalcula e guarda a pontuação de uma participante (chamado a cada mudança).
export async function atualizarResumo(email, rec) {
  const lista = await checkinsDe(email);
  const r = pontuar(lista, rec || (await recusados()));
  const resumo = { pts: r.pts, stories: r.stories, feeds: r.feeds, desafios: r.desafios, diasStories: r.diasStories, dias: r.dias, total: r.total, ultimo: r.ultimo };
  await getRedis().hset(keys.resumo, { [email]: resumo });
  return resumo;
}

export async function apagarCheckin(email, c) {
  const redis = getRedis();
  await redis.hdel(keys.checkins(email), c.id);
  await redis.hdel(chaveDoDia(c.d), c.id);
  await redis.hdel(keys.recusados, c.id);
  await apagarArquivo(c.arquivo);
}
