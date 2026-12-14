// Regras do desafio, usadas pelo app (navegador) e pela API (servidor).
// Para mudar datas, pontos ou desafios, mude só aqui.

export const INICIO = '2027-01-01';
export const DIAS = 30;
export const FIM_INSCRICOES = '2026-12-31'; // último dia para se inscrever
export const PTS = { story: 1, feed: 3, metaSemana: 5, desafio: 10 };
export const TIPOS = { story: 'Stories', feed: 'Feed', desafio: 'Desafio da semana' };

export const SEMANAS = [
  { n: 1, periodo: '01 a 07/01', texto: 'Gravar um vídeo de apresentação.' },
  { n: 2, periodo: '08 a 14/01', texto: 'Abrir a caixinha de perguntas e responder em vídeo.' },
  { n: 3, periodo: '15 a 21/01', texto: 'Postar 7 reels de teste, um por dia.' },
  { n: 4, periodo: '22 a 28/01', texto: 'Gravar e postar um atendimento completo.', obs: 'Com autorização por escrito do paciente e dentro das regras do conselho profissional.' },
  { n: 5, periodo: '29 e 30/01', texto: 'Reta final: sem desafio extra, foque nas metas.', meta: 1 },
];

const dnum = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
export const diferencaDias = (a, b) => dnum(a) - dnum(b);
export const diaDoDesafio = (s) => diferencaDias(s, INICIO) + 1; // 1..30
export const noDesafio = (s) => { const i = diaDoDesafio(s); return i >= 1 && i <= DIAS; };
export const semanaDe = (s) => Math.ceil(diaDoDesafio(s) / 7);
export const metaFeed = (semana) => SEMANAS[semana - 1]?.meta || 4;
export const br = (s) => { const [, m, d] = String(s).split('-'); return `${d}/${m}`; };
export const somarDias = (s, n) => { const t = new Date((dnum(s) + n) * 864e5); return t.toISOString().slice(0, 10); };
export const dataDoDia = (i) => somarDias(INICIO, i - 1);

// Pontos a partir dos check-ins de uma participante (sem os recusados).
export function pontuar(checkins, recusados = {}) {
  const validos = checkins.filter((c) => noDesafio(c.d) && !recusados[c.id]);
  const diasStories = [...new Set(validos.filter((c) => c.t === 'story').map((c) => c.d))].sort();
  const feedSemana = {};
  validos.filter((c) => c.t === 'feed').forEach((c) => { const w = semanaDe(c.d); feedSemana[w] = (feedSemana[w] || 0) + 1; });
  const semanasDesafio = [...new Set(validos.filter((c) => c.t === 'desafio' && semanaDe(c.d) <= 4).map((c) => semanaDe(c.d)))];
  let pts = diasStories.length * PTS.story;
  let feeds = 0;
  for (const w in feedSemana) {
    feeds += feedSemana[w];
    pts += Math.min(feedSemana[w], 4) * PTS.feed;
    if (feedSemana[w] >= metaFeed(Number(w))) pts += PTS.metaSemana;
  }
  pts += semanasDesafio.length * PTS.desafio;
  const ultimo = checkins.reduce((m, c) => (c.d > m ? c.d : m), '');
  const dias = [...new Set(validos.map((c) => c.d))].sort(); // dias ativos: qualquer print válido no dia
  return { pts, stories: diasStories.length, feeds, desafios: semanasDesafio.length, diasStories, dias, total: validos.length, feedSemana, semanasDesafio, ultimo };
}

// Dias seguidos com stories, contando até hoje (ou até ontem, se hoje ainda não teve).
export function sequencia(diasStories, hoje) {
  const set = new Set(diasStories);
  let d = set.has(hoje) ? hoje : somarDias(hoje, -1);
  let n = 0;
  while (set.has(d)) { n++; d = somarDias(d, -1); }
  return n;
}

export function ordenar(lista, hoje) {
  return lista
    .map((p) => ({ ...p, sequencia: sequencia(p.resumo?.diasStories || [], hoje) }))
    .sort((a, b) => (b.resumo?.pts || 0) - (a.resumo?.pts || 0) || b.sequencia - a.sequencia || a.nome.localeCompare(b.nome));
}
