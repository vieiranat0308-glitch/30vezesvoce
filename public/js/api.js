// Chamadas à API do desafio.
export async function api(caminho, { metodo = 'GET', corpo, bruto, tipo } = {}) {
  const opcoes = { method: metodo, credentials: 'same-origin', headers: {} };
  if (bruto) { opcoes.body = bruto; opcoes.headers['Content-Type'] = tipo; }
  else if (corpo !== undefined) { opcoes.body = JSON.stringify(corpo); opcoes.headers['Content-Type'] = 'application/json'; }
  let r;
  try { r = await fetch('/api/' + caminho, opcoes); } catch { throw new Error('Sem conexão. Confira a internet e tente de novo.'); }
  const dados = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(dados.error || 'Algo deu errado. Tente de novo.'), { status: r.status });
  return dados;
}
