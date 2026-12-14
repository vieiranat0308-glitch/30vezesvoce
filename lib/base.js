import crypto from 'node:crypto';
import { Redis } from '@upstash/redis';
import { bancoEmMemoria } from './memoria.js';

// ---------- Redis ----------
let redis;
export function getRedis() {
  if (redis) return redis;
  const { url, token } = credenciaisRedis();
  if (url && token) return (redis = new Redis({ url, token }));
  // Só para testar no computador (npm run dev): os dados somem ao reiniciar.
  if (process.env.DEV_MEMORIA === '1') return (redis = bancoEmMemoria());
  throw new HttpError(500, 'Banco de dados não conectado. Na Vercel, vá em Storage, conecte um banco Redis (Upstash) a este projeto (marcando Production) e depois faça o Redeploy em Deployments.');
}

// A Vercel cria as variáveis do banco com nomes diferentes conforme a forma de
// conectar (às vezes com um prefixo, ex.: STORAGE_KV_REST_API_URL). Aceita todas.
function credenciaisRedis() {
  const env = process.env;
  for (const [u, t] of [['KV_REST_API_URL', 'KV_REST_API_TOKEN'], ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN']]) {
    if (env[u] && env[t]) return { url: env[u], token: env[t] };
    const nomeUrl = Object.keys(env).find((k) => k.endsWith('_' + u) && env[k] && env[k.slice(0, -u.length) + t]);
    if (nomeUrl) return { url: env[nomeUrl], token: env[nomeUrl.slice(0, -u.length) + t] };
  }
  return {};
}

// Tudo do desafio fica com o prefixo "d30:", para poder dividir o banco com
// outro app (como o portal da Vie) sem misturar nada.
const P = 'd30:';
export const keys = {
  participantes: P + 'participantes', // e-mail -> cadastro (com hash da senha)
  resumo: P + 'resumo', // e-mail -> pontuação já calculada
  checkins: (email) => `${P}ck:${email}`, // id -> check-in
  dia: (d) => `${P}dia:${d}`, // id -> check-in do dia (para a validação), ou dia:aquecimento
  recusados: P + 'recusados', // id do check-in -> data
  convites: P + 'convites', // token -> { nome, wa, criadoEm, usadoPor }
  arquivo: (id) => `${P}arquivo:${id}`,
  sessao: (token) => `${P}sessao:${token}`,
  tentativas: (email) => `${P}tentativas:${email}`,
  push: (email) => `${P}push:${email}`,
  vapid: P + 'config:vapid',
  rotinaDoDia: (dia) => `${P}rotina:${dia}`,
  social: (d) => `${P}social:${d}`, // id da publicação -> { r: {e-mail: reação}, c: [comentários] }
};
// ---------- Erros / resposta ----------
export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function handler(fn, { publico = false } = {}) {
  return async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store');
      const usuario = await usuarioDaSessao(req);
      if (!publico && !usuario) throw new HttpError(401, 'Faça login para continuar.');
      await fn(req, res, usuario);
    } catch (err) {
      const status = err.status || 500;
      if (status >= 500) console.error(err);
      res.status(status).json({ error: err.message || String(err) });
    }
  };
}

export function exigirAdmin(usuario) {
  if (usuario?.role !== 'admin') throw new HttpError(403, 'Apenas a equipe Vie pode fazer isso.');
}

export function exigirParticipante(usuario) {
  if (usuario?.role !== 'participante') throw new HttpError(403, 'Faça a sua inscrição para usar o check-in.');
}

export function metodo(req, ...permitidos) {
  if (!permitidos.includes(req.method)) throw new HttpError(405, `Use ${permitidos.join(' ou ')}.`);
}

// ---------- Datas (sempre no horário de Brasília) ----------
// Para testar no computador uma data do desafio: HOJE_TESTE=2027-01-11 npm run dev
const teste = () => (process.env.DEV_MEMORIA === '1' && process.env.HOJE_TESTE) || null;
const fmtSP = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(t);
export const hojeSP = () => teste() || fmtSP(new Date());
export const ontemSP = () => (teste() ? new Date(Date.parse(teste()) - 864e5).toISOString().slice(0, 10) : fmtSP(new Date(Date.now() - 864e5)));

// ---------- Senhas ----------
export function hashSenha(senha, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(String(senha), salt, 64).toString('hex');
  return { salt, hash };
}

export function conferirSenha(senha, salt, hash) {
  const calculado = Buffer.from(hashSenha(senha, salt).hash, 'hex');
  const esperado = Buffer.from(hash || '', 'hex');
  return esperado.length === calculado.length && crypto.timingSafeEqual(esperado, calculado);
}

export function iguaisSeguro(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y);
}

// ---------- Sessão ----------
const COOKIE = 'desafio_sessao';
const DURACAO = 60 * 60 * 24 * 60;

function lerCookies(req) {
  return Object.fromEntries(
    (req.headers.cookie || '').split(';').map((c) => c.trim().split('=')).filter((p) => p.length === 2)
  );
}

export const emailAdmin = () => String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
export const normalizarEmail = (e) => String(e || '').trim().toLowerCase();

export async function criarSessao(res, email) {
  const token = crypto.randomBytes(32).toString('hex');
  await getRedis().set(keys.sessao(token), { email }, { ex: DURACAO });
  const seguro = process.env.DEV_MEMORIA === '1' ? '' : ' Secure;';
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; Path=/; HttpOnly;${seguro} SameSite=Lax; Max-Age=${DURACAO}`);
}

export async function encerrarSessao(req, res) {
  const token = lerCookies(req)[COOKIE];
  if (token) await getRedis().del(keys.sessao(token));
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

export async function buscarConta(email) {
  email = normalizarEmail(email);
  if (!email) return null;
  if (email === emailAdmin()) return { email, nome: process.env.ADMIN_NOME || 'Equipe Vie', role: 'admin' };
  const p = await getRedis().hget(keys.participantes, email);
  return p ? { ...p, role: 'participante' } : null;
}

async function usuarioDaSessao(req) {
  const token = lerCookies(req)[COOKIE];
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const sessao = await getRedis().get(keys.sessao(token));
  if (!sessao) return null;
  const conta = await buscarConta(sessao.email);
  return conta ? { email: conta.email, nome: conta.nome, role: conta.role } : null;
}

// Cadastro sem os dados da senha.
export function perfilPublico(p) {
  if (!p) return null;
  const { salt, hash, ...resto } = p;
  return resto;
}

// ---------- Utilidades ----------
export function novoId(prefixo = '') {
  return prefixo + crypto.randomBytes(8).toString('hex');
}

export const tokenValido = (t) => /^[a-f0-9]{32}$/.test(String(t || ''));

export function texto(valor, max = 500) {
  return String(valor ?? '').trim().slice(0, max);
}

export async function lerCorpoBruto(req) {
  if (Buffer.isBuffer(req.body)) return req.body;
  const partes = [];
  for await (const parte of req) partes.push(parte);
  return Buffer.concat(partes);
}
