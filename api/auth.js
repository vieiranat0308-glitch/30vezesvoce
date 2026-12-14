import {
  handler, metodo, HttpError, getRedis, keys, buscarConta, criarSessao, encerrarSessao, tokenValido,
  conferirSenha, hashSenha, iguaisSeguro, emailAdmin, normalizarEmail, perfilPublico, texto, hojeSP,
} from '../lib/base.js';
import { FIM_INSCRICOES } from '../public/js/regras.js';

const MAX_TENTATIVAS = 8;

// Login, inscrição, dados da conta e troca de senha.
export default handler(async (req, res, usuario) => {
  metodo(req, 'GET', 'POST');
  const redis = getRedis();

  if (req.method === 'GET' && req.query.convite) {
    const c = await conviteValido(req.query.convite);
    return res.status(200).json({ nome: c.nome, wa: c.wa });
  }

  if (req.method === 'GET') {
    const inscricoesAbertas = hojeSP() <= FIM_INSCRICOES;
    const pedeCodigo = !!process.env.CODIGO_INSCRICAO;
    const site = enderecoOficial();
    if (!usuario) return res.status(200).json({ usuario: null, inscricoesAbertas, pedeCodigo, site, hoje: hojeSP() });
    const perfil = usuario.role === 'participante' ? perfilPublico(await redis.hget(keys.participantes, usuario.email)) : null;
    return res.status(200).json({ usuario, perfil, inscricoesAbertas, pedeCodigo, site, hoje: hojeSP() });
  }

  const corpo = req.body || {};
  switch (corpo.acao) {
    case 'login': {
      const email = normalizarEmail(corpo.email);
      const chave = keys.tentativas(email);
      const tentativas = await redis.incr(chave);
      if (tentativas === 1) await redis.expire(chave, 15 * 60);
      if (tentativas > MAX_TENTATIVAS) throw new HttpError(429, 'Muitas tentativas. Aguarde 15 minutos e tente de novo.');
      const conta = await buscarConta(email);
      const ok = conta && (conta.role === 'admin'
        ? iguaisSeguro(corpo.senha, process.env.ADMIN_PASSWORD)
        : conferirSenha(corpo.senha, conta.salt, conta.hash));
      if (!ok) throw new HttpError(401, 'E-mail ou senha incorretos.');
      await redis.del(chave);
      await criarSessao(res, email);
      return res.status(200).json({ ok: true });
    }

    case 'inscrever': {
      // Com convite da equipe Vie: vale mesmo sem código e depois do fim das inscrições.
      const convite = corpo.convite ? await conviteValido(corpo.convite) : null;
      if (!convite && hojeSP() > FIM_INSCRICOES) throw new HttpError(400, 'As inscrições encerraram em 31/12.');
      if (!convite && process.env.CODIGO_INSCRICAO && !iguaisSeguro(String(corpo.codigo || '').trim().toUpperCase(), process.env.CODIGO_INSCRICAO.trim().toUpperCase())) {
        throw new HttpError(400, 'Código de inscrição incorreto. Peça o código à equipe Vie.');
      }
      const email = normalizarEmail(corpo.email);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Confira o e-mail.');
      if (email === emailAdmin()) throw new HttpError(400, 'Este e-mail é da administração.');
      if (await redis.hget(keys.participantes, email)) throw new HttpError(400, 'Este e-mail já está inscrito. Use Entrar.');
      if (String(corpo.senha || '').length < 6) throw new HttpError(400, 'A senha precisa ter pelo menos 6 caracteres.');
      if (!corpo.aceite) throw new HttpError(400, 'Confirme que leu as regras.');
      const p = dadosDoPerfil(corpo);
      if (!p.nome || !p.prof || !p.ig || !p.wa) throw new HttpError(400, 'Preencha nome, área, Instagram e WhatsApp.');
      await redis.hset(keys.participantes, { [email]: { email, ...p, criadoEm: new Date().toISOString(), ...hashSenha(corpo.senha) } });
      if (convite) await redis.hset(keys.convites, { [corpo.convite]: { ...convite, usadoPor: email, usadoEm: new Date().toISOString() } });
      await criarSessao(res, email);
      return res.status(200).json({ ok: true });
    }

    case 'perfil': {
      if (usuario?.role !== 'participante') throw new HttpError(401, 'Faça login para continuar.');
      const atual = await redis.hget(keys.participantes, usuario.email);
      const p = dadosDoPerfil(corpo);
      if (!p.nome || !p.prof || !p.ig || !p.wa) throw new HttpError(400, 'Preencha nome, área, Instagram e WhatsApp.');
      await redis.hset(keys.participantes, { [usuario.email]: { ...atual, ...p } });
      return res.status(200).json({ ok: true });
    }

    case 'senha': {
      if (usuario?.role !== 'participante') throw new HttpError(400, 'A senha da administração é definida na Vercel (ADMIN_PASSWORD).');
      const conta = await redis.hget(keys.participantes, usuario.email);
      if (!conferirSenha(corpo.atual, conta.salt, conta.hash)) throw new HttpError(400, 'A senha atual não confere.');
      if (String(corpo.nova || '').length < 6) throw new HttpError(400, 'A nova senha precisa ter pelo menos 6 caracteres.');
      await redis.hset(keys.participantes, { [usuario.email]: { ...conta, ...hashSenha(corpo.nova) } });
      return res.status(200).json({ ok: true });
    }

    case 'logout':
      await encerrarSessao(req, res);
      return res.status(200).json({ ok: true });

    default:
      throw new HttpError(400, 'Ação desconhecida.');
  }
}, { publico: true });

// Endereço oficial do app, usado nos links de convite e nas mensagens.
// Para trocar, mude aqui ou crie a variável SITE_URL na Vercel.
const SITE_OFICIAL = 'https://desafiovie.vercel.app';
function enderecoOficial() {
  if (process.env.DEV_MEMORIA === '1' && !process.env.SITE_URL) return '';
  const bruto = process.env.SITE_URL || SITE_OFICIAL;
  return (/^https?:\/\//.test(bruto) ? bruto : 'https://' + bruto).replace(/\/+$/, '');
}

async function conviteValido(token) {
  if (!tokenValido(token)) throw new HttpError(404, 'Convite inválido.');
  const c = await getRedis().hget(keys.convites, token);
  if (!c) throw new HttpError(404, 'Este convite não existe mais. Peça um novo à equipe Vie.');
  if (c.usadoPor) throw new HttpError(400, 'Este convite já foi usado. Se a inscrição é sua, toque em Já sou inscrita.');
  return c;
}

function dadosDoPerfil(c) {
  let ig = texto(c.ig, 40).replace(/^@+/, '').replace(/\s/g, '');
  return {
    nome: texto(c.nome, 80),
    prof: texto(c.prof, 80),
    ig: ig ? '@' + ig : '',
    wa: texto(c.wa, 25),
    cidade: texto(c.cidade, 60),
    objetivo: texto(c.objetivo, 400),
  };
}
