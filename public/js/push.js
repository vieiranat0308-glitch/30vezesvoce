// Notificações no celular (Web Push): ativar, desativar e testar neste aparelho.
import { api } from './api.js';

const ua = () => navigator.userAgent;
export const ehIos = () => /iPhone|iPad|iPod/.test(ua()) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const jaInstalado = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const navegadorEmbutido = () => /Instagram|FBAN|FBAV|WhatsApp|Line\/|LinkedInApp|; wv\)/i.test(ua());
const versaoIos = () => { const m = ua().match(/OS (\d+)_(\d+)/); return m ? Number(m[1]) + Number(m[2]) / 100 : null; };
export const suportado = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export function impedimento() {
  if (navegadorEmbutido()) return 'embutido';
  if (ehIos() && !jaInstalado()) return 'instalar';
  if (ehIos() && versaoIos() && versaoIos() < 16.04) return 'ios-antigo';
  if (!suportado()) return 'sem-suporte';
  return null;
}

export const MOTIVOS = {
  embutido: 'O app está aberto por dentro de outro app (WhatsApp, Instagram…). Abra o link no Safari (iPhone) ou no Chrome (Android): toque nos três pontinhos e em “Abrir no navegador”.',
  instalar: 'No iPhone, as notificações só funcionam com o app na tela de início. Siga os passos abaixo e ative pelo ícone do desafio.',
  'ios-antigo': 'Este iPhone precisa do iOS 16.4 ou mais novo para receber notificações. Atualize em Ajustes, Geral, Atualização de Software.',
  'sem-suporte': 'Este navegador não recebe notificações. No Android, use o Chrome; no iPhone, o app instalado na tela de início.',
  bloqueado: 'As notificações foram bloqueadas neste aparelho. iPhone: Ajustes, Notificações, Desafio Vie, Permitir. Android: toque no cadeado ao lado do endereço, Permissões, Notificações, Permitir.',
};

async function registro() {
  let reg = await navigator.serviceWorker.getRegistration();
  if (!reg) reg = await navigator.serviceWorker.register('/sw.js');
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, falha) => setTimeout(() => falha(new Error('O app não terminou de carregar. Feche, abra de novo e tente outra vez.')), 15000)),
  ]).then(() => reg);
}

async function inscricaoAtual() {
  if (!suportado()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

export async function situacao() {
  const motivo = impedimento();
  if (motivo) return motivo;
  if (Notification.permission === 'granted' && (await inscricaoAtual())) return 'ativo';
  return Notification.permission === 'denied' ? 'bloqueado' : 'desligado';
}

const chaveEmBytes = (b64) => {
  const b = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};

// Chamar direto no clique: o iPhone ignora o pedido se ele não sair no próprio toque.
export function ativar() {
  const motivo = impedimento();
  if (motivo) return Promise.reject(Object.assign(new Error(MOTIVOS[motivo]), { motivo }));
  const permissao = Notification.requestPermission();
  return (async () => {
    let etapa = 'permissão';
    try {
      if ((await permissao) !== 'granted') throw Object.assign(new Error(MOTIVOS.bloqueado), { motivo: 'bloqueado' });
      etapa = 'app';
      const reg = await registro();
      etapa = 'chave';
      const { chavePublica } = await api('notificacoes');
      etapa = 'inscrição';
      let inscricao = await reg.pushManager.getSubscription();
      if (!inscricao) inscricao = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveEmBytes(chavePublica) });
      etapa = 'cadastro';
      await api('notificacoes', { metodo: 'POST', corpo: { acao: 'inscrever', inscricao: inscricao.toJSON() } });
    } catch (err) {
      if (err.motivo) throw err;
      throw new Error(`Não consegui ativar (etapa: ${etapa}). ${err.message || err}`);
    }
  })();
}

export async function desativar() {
  const inscricao = await inscricaoAtual();
  if (!inscricao) return;
  await api('notificacoes', { metodo: 'POST', corpo: { acao: 'cancelar', endpoint: inscricao.endpoint } }).catch(() => {});
  await inscricao.unsubscribe();
}

export const testar = () => api('notificacoes', { metodo: 'POST', corpo: { acao: 'testar' } });
