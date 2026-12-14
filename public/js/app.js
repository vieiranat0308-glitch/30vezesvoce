import { api } from './api.js';
import * as push from './push.js';
import {
  DIAS, PTS, TIPOS, SEMANAS, FIM_INSCRICOES, br, diaDoDesafio, noDesafio, semanaDe, metaFeed, dataDoDia, pontuar, sequencia,
} from './regras.js';

/* ---------- utilidades ---------- */
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const initials = (n) => (n || '?').trim().split(/\s+/).filter((w, i, xs) => !(/^(dra?|prof|sra?)\.?$/i.test(w) && xs.length > 1)).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
const img = (id) => '/api/checkin?img=' + encodeURIComponent(id);
const toast = (m) => { const t = $('#toast'); t.textContent = m; t.style.display = 'block'; clearTimeout(toast.h); toast.h = setTimeout(() => (t.style.display = 'none'), 3200); };
const semanaAtual = () => Math.min(Math.max(semanaDe(st.hoje), 1), 5);

{ let d = ''; for (let i = 0; i <= 60; i++) { const a = (i / 60) * Math.PI * 2, r = 44 * (1 + 0.035 * Math.sin(7 * a) + 0.025 * Math.sin(3 * a + 1) + 0.015 * Math.sin(13 * a + 2)); d += (i ? 'L' : 'M') + (50 + r * Math.cos(a)).toFixed(2) + ' ' + (50 + r * Math.sin(a)).toFixed(2); } $('#blob').setAttribute('d', d + 'Z'); }

/* ---------- estado ---------- */
const st = { site: '', convite: null, conviteErro: null, novoConvite: null, convites: null, usuario: null, perfil: null, hoje: null, ontem: null, checkins: [], aberto: true, pedeCodigo: false, modo: 'inscrever', editando: false, dia: 'hoje', aba: 'story', rankTodas: false, adminDia: null, ranking: null, painel: null, prints: null };
const ehAdmin = () => st.usuario?.role === 'admin';
const ehParticipante = () => st.usuario?.role === 'participante';

/* ---------- carregar ---------- */
async function carregarConvite() {
  const token = new URLSearchParams(location.search).get('convite');
  if (!token) return;
  if (st.usuario) { history.replaceState(null, '', '/' + location.hash); return; }
  try { st.convite = { token, ...(await api('auth?convite=' + encodeURIComponent(token))) }; }
  catch (e) { st.conviteErro = e.message; }
}

// Mensagem de convite para o WhatsApp, com o passo a passo de instalação.
export function mensagemConvite(nome, link) {
  const primeiro = String(nome).trim().split(/\s+/).find((w) => !/^(dra?|doutora?|prof[a]?|sra?)\.?$/i.test(w)) || String(nome).trim();
  const fim = diaDoDesafio(st.hoje || '2026-12-01') < 1 ? 'Nos vemos em 01/01!' : 'O desafio já começou: faça o seu primeiro check-in hoje mesmo!';
  return `Oi, ${primeiro}! Você foi convidada para o *Desafio Vie 30 vezes você*: 30 dias de conteúdo, de 01 a 30 de janeiro.

*1. Faça a sua inscrição*
Toque no link, preencha os seus dados e crie a sua senha:
${link}

*2. Instale o app no celular*
📱 *iPhone:* abra o link no *Safari*, toque em *Compartilhar* (o quadrado com a setinha para cima, na barra de baixo), role e toque em *Adicionar à Tela de Início* e depois em *Adicionar*.
🤖 *Android:* abra o link no *Chrome*, toque nos *três pontinhos* (no canto de cima) e em *Instalar app* ou *Adicionar à tela inicial*.
Se o link abrir dentro do WhatsApp, toque nos três pontinhos e escolha *Abrir no navegador* antes de instalar.

*3. Ative as notificações*
Abra o app pelo ícone do lacre 30x, entre com o seu e-mail e senha e, no Início, toque em *Ativar notificações*. Assim você recebe o lembrete do dia e o desafio de cada semana.

Todo dia você envia no app o print dos seus stories e, quando postar no feed, o print do post. ${fim}`;
}

async function carregarConta() {
  const r = await api('auth');
  Object.assign(st, { site: r.site || '', usuario: r.usuario, perfil: r.perfil, hoje: r.hoje, aberto: r.inscricoesAbertas, pedeCodigo: r.pedeCodigo });
  if (ehParticipante()) await carregarCheckins();
}
async function carregarCheckins() {
  const r = await api('checkin');
  Object.assign(st, { checkins: r.checkins, hoje: r.hoje, ontem: r.ontem });
}

/* ---------- cabeçalho e menu ---------- */
const ICONES = {
  inicio: '<path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/>',
  checkin: '<rect x="4" y="6" width="16" height="13" rx="3"/><path d="M9 6l1.4-2h3.2L15 6"/><circle cx="12" cy="12.5" r="3.2"/>',
  ranking: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4v3h-4z"/>',
  regras: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19M9 8h6M9 11.5h4"/>',
  painel: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  feed: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><path d="M12 16.2s-4-2.4-4-5.1A2.1 2.1 0 0 1 12 10a2.1 2.1 0 0 1 4 1.1c0 2.7-4 5.1-4 5.1z"/>',
};
// Cada tela tem a sua foto e o seu título no topo. As fotos só ambientam; a informação vem embaixo.
function topoDaTela(rota) {
  const i = diaDoDesafio(st.hoje);
  const quando = i < 1 ? `Começa em ${1 - i} ${1 - i === 1 ? 'dia' : 'dias'}` : i <= DIAS ? `Dia ${i} de ${DIAS}` : 'Desafio encerrado';
  const w = Math.min(Math.max(semanaDe(st.hoje), 1), 5);
  const nome = st.usuario?.nome?.split(' ').find((p) => !/^(dra?|prof|sra?)\.?$/i.test(p)) || '';
  if (!st.usuario) return ['blazer', 'DESAFIO VIE', '30 vezes você', '30 dias de conteúdo · 01 a 30 de janeiro de 2027'];
  return {
    inicio: ['blazer', quando.toUpperCase(), nome ? `Olá, ${nome}` : '30 vezes você', 'O seu mês de constância, um lacre por dia'],
    checkin: ['maos', i >= 1 && i <= DIAS ? `SEMANA ${w} · DIA ${i} DE ${DIAS}` : quando.toUpperCase(), 'Check-in do dia', 'Envie o print dos stories e do feed'],
    feed: ['sorriso', quando.toUpperCase(), 'Feed do desafio', 'Os check-ins de todas, dia a dia'],
    ranking: ['sorriso', quando.toUpperCase(), 'Ranking', 'Quem mantém a constância sobe'],
    regras: ['blazer', 'COMO FUNCIONA', 'Regras', 'Metas, pontos e desafios de cada semana'],
    painel: ['maos', quando.toUpperCase(), 'Painel Vie', 'Inscrições, convites e validação dos prints'],
  }[rota];
}
function cabecalho() {
  const atual = rotaAtual();
  const [foto, kick, titulo, sub] = topoDaTela(atual);
  const hero = $('#hero');
  if (hero.dataset.foto !== foto) { hero.dataset.foto = foto; const f = $('#heroFoto'); f.classList.remove('troca'); void f.offsetWidth; f.classList.add('troca'); }
  hero.dataset.rota = atual;
  $('#hdKick').textContent = kick; $('#hdTitulo').textContent = titulo; $('#hdSub').textContent = sub;
  const av = $('#hdAv');
  av.hidden = !st.usuario;
  if (st.usuario) { av.textContent = initials(st.usuario.nome); av.href = ehAdmin() ? '#painel' : '#inicio'; av.setAttribute('aria-label', ehAdmin() ? 'Painel Vie' : 'Minha inscrição'); }
  const abas = !st.usuario ? []
    : ehAdmin() ? [['painel', 'Painel'], ['feed', 'Feed'], ['ranking', 'Ranking'], ['regras', 'Regras']]
    : [['inicio', 'Início'], ['checkin', 'Check-in'], ['feed', 'Feed'], ['ranking', 'Ranking'], ['regras', 'Regras']];
  const nav = $('#nav');
  nav.hidden = !abas.length;
  document.body.classList.toggle('com-abas', !!abas.length);
  nav.innerHTML = `<div class="tb">${abas.map(([h, t]) => `<a href="#${h}" ${h === atual ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONES[h]}</svg><span>${t}</span></a>`).join('')}</div>`;
  $('#foot').hidden = !st.usuario;
  $('#footActs').innerHTML = st.usuario ? `${ehParticipante() ? '<button class="linkbtn" id="trocarSenha">Trocar senha</button> · ' : ''}<button class="linkbtn" id="sair">Sair</button>` : '';
}
function rotaAtual() {
  const h = location.hash.slice(1);
  if (!st.usuario) return 'inicio';
  const ok = ehAdmin() ? ['painel', 'feed', 'ranking', 'regras'] : ['inicio', 'checkin', 'feed', 'ranking', 'regras'];
  return ok.includes(h) ? h : ok[0];
}

async function render() {
  cabecalho();
  const r = rotaAtual();
  const m = $('#main');
  if (r === 'inicio') m.innerHTML = st.usuario && !st.editando ? telaInicio() : telaEntrada();
  if (r === 'checkin') m.innerHTML = telaCheckin();
  if (r === 'regras') m.innerHTML = telaRegras();
  if (r === 'ranking') { m.innerHTML = telaRanking(); if (!st.ranking) carregarRanking(); }
  if (r === 'feed') { m.innerHTML = telaFeed(); if (!st.feed) carregarFeed(); }
  if (r === 'painel') { m.innerHTML = telaPainel(); if (!st.painel) carregarPainel(); }
  if (r !== render.ultima) { m.classList.remove('entra'); void m.offsetWidth; m.classList.add('entra'); render.ultima = r; }
  ligar(r);
}
addEventListener('hashchange', async () => { st.dia = 'hoje'; st.ranking = null; st.feed = null; st.painel = null; render(); scrollTo(0, 0); if (ehParticipante() && ['inicio', 'checkin'].includes(rotaAtual())) { await carregarCheckins().catch(() => {}); render(); } });

/* ---------- mapa de lacres ---------- */
function lacres(diasStories) {
  const feitos = new Set(diasStories), cel = [];
  for (let i = 1; i <= DIAS; i++) {
    const d = dataDoDia(i);
    let cls = 'fut', ic = '<svg><use href="#ring"/></svg>';
    if (feitos.has(d)) { cls = 'done'; ic = `<svg${d === st.hoje ? ' class="stamp"' : ''}><use href="#seal"/></svg>`; }
    else if (d === st.hoje) cls = 'today';
    else if (d < st.hoje) cls = 'miss';
    cel.push(`<div class="${cls}" title="${br(d)}">${ic}<span>${i}</span></div>`);
  }
  return `<div class="seals">${cel.join('')}</div>`;
}

/* ---------- Início: inscrição e login ---------- */
function telaEntrada() {
  const p = st.perfil || {};
  const ed = st.editando;
  const modo = ed ? 'inscrever' : st.convite ? st.modo : st.aberto ? st.modo : 'entrar';
  const cv = st.convite;
  const formInscricao = `<form id="fInscricao" class="stack-cards" style="max-width:520px">
    <label class="f" for="iNome">Nome completo<input type="text" id="iNome" required maxlength="80" autocomplete="name" value="${esc(p.nome || cv?.nome)}"></label>
    <label class="f" for="iProf">Área de atuação ou especialidade<input type="text" id="iProf" required maxlength="80" placeholder="Ex.: nutricionista esportiva" value="${esc(p.prof)}"></label>
    <label class="f" for="iIg">Instagram<input type="text" id="iIg" required maxlength="40" placeholder="@seuperfil" value="${esc(p.ig)}"></label>
    <label class="f" for="iWa">WhatsApp<input type="tel" id="iWa" required maxlength="25" autocomplete="tel" placeholder="(11) 90000-0000" value="${esc(p.wa || cv?.wa)}"></label>
    <label class="f" for="iCidade">Cidade<input type="text" id="iCidade" maxlength="60" value="${esc(p.cidade)}"></label>
    <label class="f" for="iObj">O que você quer conquistar com o desafio?<textarea id="iObj" maxlength="400">${esc(p.objetivo)}</textarea></label>
    ${ed ? '' : `
    <label class="f" for="iEmail">E-mail (será o seu login)<input type="email" id="iEmail" required autocomplete="email"></label>
    <label class="f" for="iSenha">Crie uma senha<input type="password" id="iSenha" required minlength="6" autocomplete="new-password" placeholder="Pelo menos 6 caracteres"></label>
    ${st.pedeCodigo && !cv ? '<label class="f" for="iCodigo">Código de inscrição<input type="text" id="iCodigo" required maxlength="40" autocapitalize="characters" placeholder="Enviado pela equipe Vie"></label>' : ''}
    <label class="chk" for="iOk"><input type="checkbox" id="iOk" required><span>Li as regras e firmo o compromisso de publicar stories todos os dias e 4 posts por semana durante os 30 dias. Sei que os meus prints aparecem no feed do desafio para as outras participantes.</span></label>`}
    <div class="row"><button class="btn" type="submit">${ed ? 'Salvar' : 'Selar meu compromisso'}</button>${ed ? '<button class="btn alt" type="button" id="cancelarEd">Cancelar</button>' : ''}</div>
    <p class="err" id="iMsg" role="alert"></p>
  </form>`;
  const formLogin = `<form id="fLogin" class="stack-cards" style="max-width:520px">
    <label class="f" for="lEmail">E-mail<input type="email" id="lEmail" required autocomplete="email"></label>
    <label class="f" for="lSenha">Senha<input type="password" id="lSenha" required autocomplete="current-password"></label>
    <div><button class="btn" type="submit">Entrar</button></div>
    <p class="note">Esqueceu a senha? Fale com a equipe Vie, que gera uma nova para você.</p>
    <p class="err" id="lMsg" role="alert"></p>
  </form>`;
  return `<div class="band"><div class="wrap grid2"><div>
    <h2>${ed ? 'Editar inscrição' : modo === 'entrar' ? 'Bem-vinda de volta' : 'Sele o seu compromisso'}</h2>
    <p style="margin:12px 0 0;max-width:56ch">${ed ? 'Atualize os seus dados.' : modo === 'entrar' ? 'Entre com o e-mail e a senha da sua inscrição.' : 'São 30 dias e 30 oportunidades de aparecer. Faça a inscrição para liberar o check-in, o ranking e as regras.'}</p>
    ${cv && !ed ? `<div class="card hl" style="margin-top:16px"><b>Convite para ${esc(cv.nome)}</b><p style="margin-top:4px">A equipe Vie reservou o seu lugar no desafio. Preencha abaixo para confirmar.</p></div>` : ''}
    ${st.conviteErro && !ed ? `<p class="err" style="margin-top:12px">${esc(st.conviteErro)}</p>` : ''}
    ${ed ? '' : `<div class="chips tabs2">${st.aberto || cv ? `<button type="button" data-modo="inscrever" aria-pressed="${modo === 'inscrever'}">Quero me inscrever</button>` : ''}<button type="button" data-modo="entrar" aria-pressed="${modo === 'entrar'}">Já sou inscrita</button></div>`}
    ${!st.aberto && !ed && !cv ? '<p class="note" style="margin-bottom:16px">As inscrições encerraram em 31/12. Recebeu um convite da Vie? Use o link do convite.</p>' : ''}
    ${modo === 'entrar' ? formLogin : formInscricao}
   </div>
   <div class="card">
    <h3>O que você assume</h3>
    <div class="goals"><div><b>1+</b><span class="lbl">Stories por dia</span></div><div><b>4</b><span class="lbl">Posts no feed por semana</span></div></div>
    <p style="margin-top:16px">E toda semana um desafio extra que vale pontos a mais. Todo dia você envia aqui o print dos stories e, quando postar no feed, o print do post.</p>
    <div class="tl" style="grid-template-columns:repeat(2,minmax(0,1fr))">
     <div><b>31/12</b><span class="lbl">Último dia de inscrição</span></div>
     <div><b>01/01</b><span class="lbl">Começa o desafio</span></div>
    </div>
   </div></div></div>`;
}

/* ---------- Início: participante ---------- */
function telaInicio() {
  const p = st.perfil || {};
  const r = pontuar(st.checkins);
  const pre = diaDoDesafio(st.hoje) < 1;
  const storyHoje = st.checkins.some((c) => c.t === 'story' && c.d === st.hoje && !c.recusado);
  const recusado = st.checkins.some((c) => c.recusado && (c.d === st.hoje || c.d === st.ontem));
  return `<div class="band"><div class="wrap grid2">
  <div>
   <h2>Seu mês em lacres</h2>
   <p class="note" style="margin-top:8px">Cada dia com o print dos stories enviado vira um lacre. A meta é selar os 30.</p>
   ${lacres(r.diasStories)}
   <div class="legend"><span>Tracejado: hoje</span><span>Riscado: dia sem stories</span>${!pre ? `<span>Sequência atual: ${sequencia(r.diasStories, st.hoje)} ${sequencia(r.diasStories, st.hoje) === 1 ? 'dia' : 'dias'}</span>` : ''}</div>
  </div>
  <div class="stack-cards">
   <div class="card hl"><div class="lbl">${pre ? 'Aquecimento' : 'Hoje'}</div>
    <p style="margin:6px 0 14px;font-size:18px">${pre ? 'O desafio começa em 01/01. Até lá, teste o envio de prints: eles aparecem como aquecimento e não contam.' : recusado ? 'Um print seu foi recusado pela equipe Vie. Envie outro no check-in.' : storyToday(storyHoje)}</p>
    <a class="btn cr" href="#checkin">Ir para o check-in do dia</a>
   </div>
   <div class="card" id="cardPush">
    <h3>Notificações</h3>
    <p style="margin:8px 0 12px">Receba um lembrete no fim da tarde se ainda faltar o print dos stories, e o aviso do desafio de cada semana.</p>
    <div id="pushArea"><p class="note">Verificando este aparelho…</p></div>
   </div>
   <div class="card">
    <div class="row"><h3 class="grow">Sua inscrição</h3><button class="btn alt" id="editar">Editar</button></div>
    <dl class="info">
     <dt>Nome</dt><dd>${esc(p.nome)}</dd><dt>Área</dt><dd>${esc(p.prof || '–')}</dd><dt>Instagram</dt><dd>${esc(p.ig || '–')}</dd>
     <dt>WhatsApp</dt><dd>${esc(p.wa || '–')}</dd><dt>Cidade</dt><dd>${esc(p.cidade || '–')}</dd><dt>Objetivo</dt><dd>${esc(p.objetivo || '–')}</dd><dt>E-mail</dt><dd>${esc(p.email)}</dd>
    </dl>
    <p class="note" style="margin-top:12px">Seus dados de contato ficam visíveis só para você e para a equipe Vie.</p>
   </div>
  </div></div></div>`;
}
const storyToday = (ok) => (ok ? 'Os stories de hoje já estão selados. Postou no feed? Envie o print também.' : 'Falta enviar o print dos stories de hoje.');

async function areaPush() {
  const el = $('#pushArea');
  if (!el) return;
  const s = await push.situacao().catch(() => 'sem-suporte');
  const passosIphone = `<ol class="steps"><li>Abra este site no <b>Safari</b>.</li><li>Toque em <b>Compartilhar</b> (o quadrado com a seta) na barra de baixo.</li><li>Toque em <b>Adicionar à Tela de Início</b> e depois em <b>Adicionar</b>.</li><li>Abra o desafio pelo ícone novo e toque em <b>Ativar notificações</b>.</li></ol>`;
  if (s === 'ativo') el.innerHTML = `<div class="row"><span class="status on">Ativadas neste aparelho</span><button class="btn alt" id="pTestar">Enviar teste</button><button class="linkbtn" id="pDesligar">Desativar</button></div>`;
  else if (s === 'desligado') el.innerHTML = `<button class="btn" id="pAtivar">Ativar notificações</button>`;
  else el.innerHTML = `<p>${esc(push.MOTIVOS[s])}</p>${s === 'instalar' ? passosIphone : ''}`;
  el.insertAdjacentHTML('beforeend', '<p class="note" id="pMsg" style="margin-top:10px"></p><p class="note" style="margin-top:6px">Prefere pela agenda? <button class="linkbtn" id="pAgenda">Adicionar lembretes à agenda</button></p>');
  $('#pAtivar')?.addEventListener('click', () => {
    push.ativar().then(() => { toast('Notificações ativadas'); areaPush(); }).catch((e) => { $('#pMsg').textContent = e.message; });
  });
  $('#pTestar')?.addEventListener('click', () => push.testar().then(() => toast('Teste enviado')).catch((e) => { $('#pMsg').textContent = e.message; }));
  $('#pDesligar')?.addEventListener('click', () => push.desativar().then(areaPush));
  $('#pAgenda').addEventListener('click', baixarAgenda);
}

function baixarAgenda() {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const ev = (id, data, hora, titulo, desc, regra) => ['BEGIN:VEVENT', `UID:${id}@desafio-vie`, `DTSTAMP:${stamp}`, `DTSTART:${data}T${hora}00`, 'DURATION:PT15M', regra || '', `SUMMARY:${titulo}`, `DESCRIPTION:${desc}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${titulo}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'].filter(Boolean).join('\r\n');
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Vie Company//Desafio 30x//PT', 'CALSCALE:GREGORIAN',
    ev('diario', '20270101', '1900', 'Desafio Vie: stories de hoje', `Publique seus stories e envie o print em ${(st.site || location.origin).replace(/^https?:\/\//, '')}`, 'RRULE:FREQ=DAILY;COUNT=30'),
    ...SEMANAS.slice(0, 4).map((s, i) => ev('semana' + s.n, dataDoDia(i * 7 + 1).replace(/-/g, ''), '0900', `Desafio Vie: desafio da semana ${s.n}`, s.texto.replace(/[,;]/g, ' '))),
    'END:VCALENDAR'].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  a.download = 'desafio-vie-lembretes.ics';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast('Abra o arquivo baixado e toque em Adicionar');
}

/* ---------- Check-in ---------- */
function telaCheckin() {
  const i = diaDoDesafio(st.hoje);
  if (i > DIAS + 1) return '<div class="band"><div class="wrap"><h2>Selado o compromisso.</h2><p style="margin-top:10px">O desafio terminou em 30/01. Veja a ordem final no ranking.</p></div></div>';
  const podeOntem = diaDoDesafio(st.ontem) <= DIAS;
  if (st.dia === 'ontem' && !podeOntem) st.dia = 'hoje';
  if (i > DIAS) st.dia = 'ontem';
  const d = st.dia === 'ontem' ? st.ontem : st.hoje;
  const doDia = st.checkins.filter((c) => c.d === d);
  const aquecimento = !noDesafio(d);
  const w = aquecimento ? 1 : semanaDe(d), sem = SEMANAS[w - 1], meta = metaFeed(w);
  const feedsSemana = aquecimento ? 0 : st.checkins.filter((c) => c.t === 'feed' && noDesafio(c.d) && semanaDe(c.d) === w && !c.recusado).length;
  const desafioFeito = !aquecimento && st.checkins.some((c) => c.t === 'desafio' && noDesafio(c.d) && semanaDe(c.d) === w && !c.recusado);
  const temStory = doDia.some((c) => c.t === 'story' && !c.recusado);
  const temFeed = doDia.some((c) => c.t === 'feed' && !c.recusado);
  const prints = (t) => {
    const xs = doDia.filter((c) => c.t === t);
    return xs.length ? `<div class="prints">${xs.map((c) => `<div class="pr"><img src="${img(c.arquivo)}" alt="Print ${TIPOS[c.t]}" loading="lazy"><button data-apagar="${esc(c.id)}" aria-label="Apagar print">×</button><span class="st ${c.recusado ? 'no' : ''}">${c.recusado ? 'Recusado: envie outro' : 'Enviado'}</span></div>`).join('')}</div>` : '';
  };
  const envio = (t, rotulo, dica) => `<label class="drop" for="up-${t}"><input type="file" id="up-${t}" accept="image/*" data-enviar="${t}">${rotulo}<small>${dica}</small></label>`;
  const aba = st.aba === 'feed' ? 'feed' : 'story';
  const temDesafio = w <= 4;
  const desafio = `<div class="card hl desafio">
    <p class="lbl">Desafio da semana ${w} · ${esc(sem.periodo)}</p>
    <h3 style="margin-top:6px">${esc(sem.texto)}</h3>
    ${sem.obs ? `<p class="note" style="margin-top:6px">${esc(sem.obs)}</p>` : ''}
    ${aquecimento ? '<p class="note" style="margin-top:10px">Começa em 01/01. Já vá pensando no seu vídeo de apresentação.</p>'
      : !temDesafio ? '<p class="note" style="margin-top:10px">Nesta reta final o foco é bater as metas de stories e feed.</p>'
      : `<p style="margin-top:10px"><span class="status ${desafioFeito ? 'on' : ''}">${desafioFeito ? 'Concluído' : `Vale ${PTS.desafio} pontos`}</span></p>
        <div style="margin-top:12px;display:grid;gap:12px">${prints('desafio')}${desafioFeito ? '' : envio('desafio', 'Enviar print do desafio', 'Print da publicação que cumpre o desafio')}</div>`}
  </div>`;
  const painelStory = `<div class="slot" role="tabpanel" id="pn-story"><h3>Stories <span class="${temStory ? 'ok' : 'note'}" style="font-family:Inter;font-size:15px">${temStory ? 'Dia selado' : 'Obrigatório todo dia'}</span></h3>
     <p class="note">Meta: pelo menos 1 story por dia.</p>
     ${prints('story')}${envio('story', temStory ? 'Enviar outro print dos stories' : 'Enviar print dos stories', 'Um print que mostre os stories publicados neste dia')}</div>`;
  const painelFeed = `<div class="slot" role="tabpanel" id="pn-feed"><h3>Feed <span class="note" style="font-family:Inter;font-size:15px">${aquecimento ? `${metaFeed(1)} por semana` : `${feedsSemana} de ${meta} nesta semana`}</span></h3>
     <p class="note">Meta: ${meta} ${meta === 1 ? 'post' : 'posts'} no feed ${w === 5 ? 'nesta reta final' : 'por semana'}.</p>
     ${aquecimento ? '' : `<div class="bar" style="margin-top:0"><i style="width:${Math.min(100, (feedsSemana / meta) * 100)}%"></i></div>`}
     ${prints('feed')}${envio('feed', 'Enviar print do post no feed', 'Um print para cada post publicado neste dia')}</div>`;
  return `<div class="band"><div class="wrap" style="max-width:760px">
   <div class="row"><p class="lbl grow">Qual dia você está registrando?</p><div class="chips">
    ${i <= DIAS ? `<button type="button" data-dia="hoje" aria-pressed="${st.dia === 'hoje'}">Hoje, ${br(st.hoje)}</button>` : ''}
    ${podeOntem ? `<button type="button" data-dia="ontem" aria-pressed="${st.dia === 'ontem'}">Ontem, ${br(st.ontem)}</button>` : ''}
   </div></div>
   <p class="note" style="margin-top:8px">${aquecimento ? 'Aquecimento: prints enviados antes de 01/01 não contam para o ranking.' : `Dia ${diaDoDesafio(d)} de ${DIAS} · semana ${w}`}</p>
   <div style="margin-top:18px">${desafio}</div>
   <div class="seg" role="tablist" aria-label="Tipo de print">
    <button type="button" role="tab" data-aba="story" aria-selected="${aba === 'story'}" aria-controls="pn-story">Story${temStory ? ' <span aria-label="enviado">✓</span>' : ''}</button>
    <button type="button" role="tab" data-aba="feed" aria-selected="${aba === 'feed'}" aria-controls="pn-feed">Feed${temFeed ? ' <span aria-label="enviado">✓</span>' : ''}</button>
   </div>
   ${aba === 'story' ? painelStory : painelFeed}
   <p class="note" style="margin-top:12px">Os prints enviados aparecem no <a href="#feed">feed do desafio</a> para as outras participantes.</p>
   <p class="err" id="upMsg" role="alert" style="margin-top:14px"></p>
  </div></div>`;
}

async function reduzir(arquivo) {
  const b = await createImageBitmap(arquivo);
  const k = Math.min(1, 1440 / Math.max(b.width, b.height));
  const c = document.createElement('canvas');
  c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
  c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
  return new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82));
}

async function enviar(tipo, arquivo) {
  if (!arquivo) return;
  const msg = $('#upMsg');
  msg.className = 'note'; msg.textContent = 'Enviando print…';
  try {
    const blob = await reduzir(arquivo).catch(() => arquivo);
    if (blob.size > 4 * 1024 * 1024) throw new Error('A imagem é grande demais. Tente um print em vez de uma foto.');
    await api(`checkin?tipo=${tipo}&quando=${st.dia}`, { metodo: 'POST', bruto: blob, tipo: blob.type || 'image/jpeg' });
    await carregarCheckins();
    render();
    toast(tipo === 'story' ? 'Stories selados' : tipo === 'feed' ? 'Post no feed registrado' : 'Desafio da semana enviado');
  } catch (e) { msg.className = 'err'; msg.textContent = e.message; }
}

/* ---------- Ranking ---------- */
async function carregarRanking() {
  try { st.ranking = await api('ranking'); } catch (e) { st.ranking = { erro: e.message }; }
  if (rotaAtual() === 'ranking') render();
}
const MESES = ['jan.', 'fev.', 'mar.', 'abr.', 'mai.', 'jun.', 'jul.', 'ago.', 'set.', 'out.', 'nov.', 'dez.'];
const extenso = (s) => { const [y, m, d] = s.split('-').map(Number); return `${d} de ${MESES[m - 1]} de ${y}`; };
const fmt = (n, c = 0) => Number(n || 0).toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });
function telaRanking() {
  const r = st.ranking;
  const i = diaDoDesafio(st.hoje), feito = Math.min(Math.max(i, 0), DIAS);
  const comecou = i >= 1, acabou = i > DIAS;
  const topo = `<div class="band"><div class="wrap gr">
   <p class="lbl">Andamento do desafio</p>
   <div class="prog" style="margin-top:8px" role="progressbar" aria-label="Andamento do desafio" aria-valuemin="0" aria-valuemax="${DIAS}" aria-valuenow="${feito}"><i style="width:${(feito / DIAS) * 100}%"></i></div>
   <div class="row datas"><span><b>${comecou ? 'Iniciado' : 'Começa'}</b> ${extenso(dataDoDia(1))}</span><span><b>${acabou ? 'Terminou' : 'Termina'}</b> ${extenso(dataDoDia(DIAS))}</span></div>
   <p class="note" style="margin-top:6px">${acabou ? 'Desafio encerrado. Esta é a classificação final.' : comecou ? `Dia ${i} de ${DIAS}. A ordem muda a cada print enviado.` : 'A classificação começa a contar em 01/01.'}</p>`;
  if (!r) return topo + '<p class="note" style="margin-top:20px">Carregando…</p></div></div>';
  if (r.erro) return topo + `<div class="empty" style="margin-top:20px">${esc(r.erro)}</div></div></div>`;
  if (!r.lista.length) return topo + '<div class="empty" style="margin-top:20px">Ninguém se inscreveu ainda.</div></div></div>';
  const adm = ehAdmin();
  const lista = st.rankTodas ? r.lista : r.lista.slice(0, 5);
  const sub = (p) => (r.comecou ? `${p.dias} ${p.dias === 1 ? 'dia ativo' : 'dias ativos'}` : esc(p.prof || 'Inscrita'))
    + (adm && r.comecou ? `<small>${p.pts} pts · ${p.stories} stories · ${p.feeds} feed · ${p.desafios} desafios · sequência ${p.sequencia}</small>` : '');
  const linha = (p) => `<li class="${p.eu ? 'me' : ''}"><span class="av">${esc(initials(p.nome))}</span>
    <span class="nm"><b>${esc(p.nome)}${p.eu ? ' <em>você</em>' : ''}</b><span class="sub">${sub(p)}</span></span>
    <span class="pos">${p.pos ? `${p.pos}º` : ''}</span></li>`;
  const mais = r.lista.length > 5 ? `<li class="mais"><button type="button" id="rkTodas" aria-expanded="${!!st.rankTodas}">${st.rankTodas ? 'Mostrar só as 5 primeiras' : 'Todas as classificações'}<span aria-hidden="true">${st.rankTodas ? '⌃' : '›'}</span></button></li>` : '';
  const g = r.grupo || {};
  const icone = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const est = [
    [icone('<path d="M3 12h4l3-8 4 16 3-8h4"/>'), fmt(g.checkins), 'Check-ins totais'],
    [icone('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M9 15l2 2 4-4"/>'), fmt(g.diasAtivos), 'Total de dias ativos'],
    [icone('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/>'), fmt(g.media, 2), 'Média de check-ins por dia'],
    [icone('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.5a3.5 3.5 0 0 1 0 7M18 14.8c1.8.8 3 2.5 3.5 5.2"/>'), fmt(g.inscritas), 'Participantes'],
  ];
  return topo + `<h3 class="sec">Classificações</h3>
   <ol class="rk">${lista.map(linha).join('')}${mais}</ol>
   ${r.comecou ? `<h3 class="sec">Estatísticas do grupo</h3>
   <ul class="stats">${est.map(([ic, n, t]) => `<li>${ic}<span><b>${n}</b>${t}</span></li>`).join('')}</ul>` : ''}
  </div></div>`;
}

/* ---------- Feed ---------- */
const REACOES = { amei: '❤️', fogo: '🔥', palmas: '👏', forca: '💪' };
const NOME_REACAO = { amei: 'Amei', fogo: 'Arrasou', palmas: 'Parabéns', forca: 'Força' };
async function carregarFeed(mais = false) {
  try {
    const pag = mais ? (st.feed?.pag ?? 0) + 1 : 0;
    const r = await api('feed?pag=' + pag);
    st.feed = mais ? { ...r, posts: [...st.feed.posts, ...r.posts], pag } : { ...r, pag };
  } catch (e) { st.feed = { erro: e.message, posts: [] }; }
  if (rotaAtual() === 'feed') { const y = scrollY; render(); scrollTo(0, y); }
}
const quandoFoi = (at) => {
  const min = Math.round((Date.now() - at) / 6e4);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const dt = new Date(at);
  return `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`;
};
function comentarioHtml(p, c) {
  return `<li><b>${esc(c.nome)}</b>${c.equipe ? ' <span class="eq">Vie</span>' : ''} ${esc(c.texto)}
    <span class="cm-meta">${quandoFoi(c.at)}${c.meu || p.eu || ehAdmin() ? ` · <button type="button" class="lnk" data-apagarcm="${esc(c.id)}" data-post="${esc(p.id)}">apagar</button>` : ''}</span></li>`;
}
function postHtml(p) {
  const aberto = st.feedAbertos?.has(p.id);
  const cms = aberto ? p.comentarios : p.comentarios.slice(-2);
  const total = Object.values(p.reac).reduce((a, b) => a + b, 0);
  const tipos = [...new Set(p.prints.map((x) => x.t))];
  const quando = p.dia >= 1 ? `Dia ${p.dia} · ${br(p.d)}` : `Aquecimento · ${br(p.d)}`;
  return `<article class="post" id="post-${esc(p.id)}">
   <header class="ph"><span class="av">${esc(initials(p.nome))}</span><span class="grow"><b>${esc(p.nome)}${p.eu ? ' <em>você</em>' : ''}</b><small>${esc(quando)}${p.prof ? ' · ' + esc(p.prof) : ''}</small></span></header>
   <div class="car-wrap">
    <div class="car" data-car="${esc(p.id)}">${p.prints.map((x, n) => `<figure><img src="${img(x.arquivo)}&c=${encodeURIComponent(x.c)}" alt="Print ${esc(TIPOS[x.t])} de ${esc(p.nome)}" loading="lazy" data-post="${esc(p.id)}" data-zoom><figcaption>${esc(TIPOS[x.t])}</figcaption></figure>`).join('')}</div>
    ${p.prints.length > 1 ? `<span class="car-n" aria-hidden="true">1/${p.prints.length}</span><div class="dots" aria-hidden="true">${p.prints.map((_, n) => `<i class="${n ? '' : 'on'}"></i>`).join('')}</div>` : ''}
    <span class="coracao" aria-hidden="true">❤️</span>
   </div>
   <div class="pb">
    <div class="reacoes" role="group" aria-label="Reagir">${Object.entries(REACOES).map(([k, e]) => `<button type="button" data-reagir="${k}" data-post="${esc(p.id)}" aria-pressed="${p.minha === k}" aria-label="${NOME_REACAO[k]}${p.reac[k] ? `, ${p.reac[k]}` : ''}"><span>${e}</span>${p.reac[k] ? `<b>${p.reac[k]}</b>` : ''}</button>`).join('')}</div>
    <p class="tipos">${tipos.map((t) => `<span class="tag ${t === 'feed' ? 't-feed' : t === 'desafio' ? 't-extra' : ''}">${esc(TIPOS[t])}</span>`).join(' ')}${total ? `<span class="note"> ${total} ${total === 1 ? 'reação' : 'reações'}</span>` : ''}</p>
    ${p.comentarios.length > 2 ? `<button type="button" class="lnk vertodos" data-abrir="${esc(p.id)}">${aberto ? 'Mostrar menos' : `Ver os ${p.comentarios.length} comentários`}</button>` : ''}
    ${cms.length ? `<ul class="cms">${cms.map((c) => comentarioHtml(p, c)).join('')}</ul>` : ''}
    <form class="cm-form" data-comentar="${esc(p.id)}"><label class="sr" for="cm-${esc(p.id)}">Comentar</label><input type="text" id="cm-${esc(p.id)}" maxlength="400" placeholder="Adicione um comentário…" autocomplete="off" enterkeyhint="send"><button class="lnk" aria-label="Publicar comentário">Publicar</button></form>
    <p class="quando">${quandoFoi(p.at)}</p>
   </div>
  </article>`;
}
function telaFeed() {
  const f = st.feed;
  const topo = '<div class="band"><div class="wrap feed">';
  if (!f) return topo + '<div class="post esq"></div><div class="post esq"></div></div></div>';
  if (f.erro) return topo + `<div class="empty">${esc(f.erro)}</div></div></div>`;
  if (!f.posts.length) return topo + `<div class="empty">Ainda não há check-ins por aqui. ${ehParticipante() ? '<a href="#checkin">Envie o seu primeiro print</a> e abra o feed.' : ''}</div>${f.mais ? '<button class="btn alt" id="feedMais" style="margin-top:16px">Ver dias anteriores</button>' : ''}</div></div>`;
  return topo + `<p class="note" style="margin-bottom:14px">Toque duas vezes no print para dar ❤️. Os prints recusados na validação não aparecem aqui.</p>
    ${f.posts.map(postHtml).join('')}
    ${f.mais ? '<button class="btn alt" id="feedMais" style="width:100%">Ver dias anteriores</button>' : '<p class="note" style="text-align:center">Você chegou ao começo do feed.</p>'}</div></div>`;
}
function trocarPost(dados) {
  const p = st.feed?.posts.find((x) => x.id === dados.id);
  if (!p) return;
  Object.assign(p, { reac: dados.reac, minha: dados.minha, comentarios: dados.comentarios });
  const el = document.getElementById('post-' + p.id);
  if (!el) return;
  const foco = document.activeElement?.dataset?.reagir;
  const x = el.querySelector('.car')?.scrollLeft || 0;
  el.outerHTML = postHtml(p);
  const novo = document.getElementById('post-' + p.id);
  if (novo.querySelector('.car')) novo.querySelector('.car').scrollLeft = x;
  if (foco) novo.querySelector(`[data-reagir="${foco}"]`)?.focus();
  atualizarCarrossel(novo.querySelector('.car'));
}
async function reagir(post, emoji, soAdicionar = false) {
  const p = st.feed?.posts.find((x) => x.id === post);
  if (!p || (soAdicionar && p.minha === emoji)) return;
  try { trocarPost(await api('feed', { metodo: 'POST', corpo: { acao: 'reagir', post, emoji } })); }
  catch (e) { toast(e.message); }
}
function atualizarCarrossel(car) {
  if (!car) return;
  const n = Math.round(car.scrollLeft / car.clientWidth);
  const w = car.parentElement;
  w.querySelectorAll('.dots i').forEach((d, i) => d.classList.toggle('on', i === n));
  const c = w.querySelector('.car-n'); if (c) c.textContent = `${n + 1}/${car.children.length}`;
}
// Feed: eventos delegados (as publicações são redesenhadas uma a uma).
document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-reagir],[data-abrir],[data-apagarcm],#feedMais');
  if (!t || !$('#main').contains(t)) return;
  if (t.id === 'feedMais') { t.disabled = true; t.textContent = 'Carregando…'; return carregarFeed(true); }
  if (t.dataset.reagir) return reagir(t.dataset.post, t.dataset.reagir);
  if (t.dataset.abrir) { st.feedAbertos ||= new Set(); st.feedAbertos.has(t.dataset.abrir) ? st.feedAbertos.delete(t.dataset.abrir) : st.feedAbertos.add(t.dataset.abrir); const p = st.feed.posts.find((x) => x.id === t.dataset.abrir); return trocarPost(p); }
  if (t.dataset.apagarcm) {
    if (t.dataset.certeza !== '1') { t.dataset.certeza = '1'; t.textContent = 'confirmar'; return; }
    try { trocarPost(await api('feed', { metodo: 'POST', corpo: { acao: 'apagar-comentario', post: t.dataset.post, id: t.dataset.apagarcm } })); toast('Comentário apagado'); }
    catch (err) { toast(err.message); }
  }
});
let ultimoToque = 0;
document.addEventListener('click', (e) => {
  const i = e.target.closest('[data-zoom]');
  if (!i) return;
  const agora = Date.now();
  if (agora - ultimoToque < 320) { curtir(i); return; }
  ultimoToque = agora;
  setTimeout(() => { if (ultimoToque === agora) { ultimoToque = 0; caixa(`<img src="${i.src}" alt="${esc(i.alt)}" style="width:100%;border-radius:12px;display:block"><button class="btn" data-fechar style="margin-top:12px;width:100%">Fechar</button>`); } }, 330);
});
function curtir(i) {
  ultimoToque = 0;
  const w = i.closest('.car-wrap'); const c = w?.querySelector('.coracao');
  if (c) { c.classList.remove('pulsa'); void c.offsetWidth; c.classList.add('pulsa'); }
  reagir(i.dataset.post, 'amei', true);
}
document.addEventListener('submit', async (e) => {
  const f = e.target.closest('[data-comentar]');
  if (!f) return;
  e.preventDefault();
  const inp = f.querySelector('input'); const txt = inp.value.trim();
  if (!txt) return;
  inp.disabled = true;
  try { trocarPost(await api('feed', { metodo: 'POST', corpo: { acao: 'comentar', post: f.dataset.comentar, texto: txt } })); }
  catch (err) { toast(err.message); inp.disabled = false; }
});
document.addEventListener('scroll', (e) => { if (e.target.classList?.contains('car')) atualizarCarrossel(e.target); }, true);

/* ---------- Regras ---------- */
function telaRegras() {
  const w = semanaAtual(), aoVivo = noDesafio(st.hoje);
  return `<div class="band"><div class="wrap">
  <p style="max-width:68ch;margin-top:12px">O Desafio Vie 30 vezes você é um desafio de 30 dias de conteúdo para profissionais da saúde que querem sair do improviso e construir presença com constância. As metas são diárias e semanais, e toda semana chega um desafio extra que vale pontos a mais.</p>
  <div class="tl">
   <div><b>14/12</b><span class="lbl">Lançamento</span><p class="note">Apresentação na aula de planejamento de marketing 2027.</p></div>
   <div><b>31/12</b><span class="lbl">Inscrições</span><p class="note">Último dia para entrar no desafio.</p></div>
   <div><b>01/01</b><span class="lbl">Início</span><p class="note">Começam os 30 dias de conteúdo.</p></div>
   <div><b>30/01</b><span class="lbl">Encerramento</span><p class="note">Último dia e fechamento do ranking.</p></div>
  </div>
  <div class="grid2" style="margin-top:40px">
   <div>
    <h3>Metas gerais</h3>
    <div class="goals">
     <div><b>1+</b><span class="lbl">Stories por dia</span><p class="note">Todos os dias, sem exceção. No mínimo um por dia.</p></div>
     <div><b>4</b><span class="lbl">Posts no feed por semana</span><p class="note">Quatro publicações no feed a cada semana.</p></div>
    </div>
    <h3 style="margin-top:36px">Desafios da semana</h3>
    <div style="margin-top:12px">${SEMANAS.slice(0, 4).map((s) => `<div class="wk ${aoVivo && s.n === w ? 'cur' : ''}"><div><b>Semana ${s.n}</b><span class="note">${s.periodo}</span></div><div><p>${esc(s.texto)}</p>${s.obs ? `<p class="note">${esc(s.obs)}</p>` : ''}</div></div>`).join('')}</div>
   </div>
   <div class="card">
    <h3>Como validar</h3>
    <ul class="rules">
     <li>Todo dia, envie na aba Check-in do dia o <b>print dos stories</b> publicados naquele dia.</li>
     <li>Nos dias em que postar no feed, envie também o <b>print do post</b>.</li>
     <li>Para o desafio da semana, envie o print da publicação que cumpre o desafio.</li>
     <li>Esqueceu? Dá para enviar o print do dia anterior até o fim do dia seguinte.</li>
     <li>O print precisa mostrar o seu perfil e a publicação. A equipe Vie confere os prints, e um print recusado não conta para o ranking.</li>
     <li>No desafio da semana 4, grave apenas com autorização por escrito do paciente e dentro das regras do seu conselho profissional.</li>
     <li>Os prints aparecem no <b>Feed</b> do desafio: todas podem reagir e comentar. Prints recusados saem do feed.</li>
     <li>O ranking fecha em 30/01. Em caso de empate, vence a maior sequência de dias com stories.</li>
    </ul>
   </div>
  </div></div></div>`;
}

/* ---------- Painel Vie ---------- */
async function carregarPainel() {
  try {
    const [painel, cv] = await Promise.all([api('admin'), api('admin?convites=1')]);
    st.painel = painel; st.convites = cv.convites;
    if (!st.adminDia) st.adminDia = noDesafio(st.painel.hoje) ? st.painel.hoje : (diaDoDesafio(st.painel.hoje) < 1 ? 'aquecimento' : dataDoDia(DIAS));
    st.prints = (await api('admin?dia=' + st.adminDia)).prints;
  } catch (e) { st.painel = { erro: e.message }; }
  if (rotaAtual() === 'painel') render();
}
function csv() {
  const linhas = [['Posição', 'Nome', 'Área', 'Instagram', 'WhatsApp', 'Cidade', 'E-mail', 'Pontos', 'Dias de stories', 'Posts no feed', 'Desafios', 'Sequência', 'Último print', 'Inscrição', 'Objetivo']];
  st.painel.participantes.forEach((p, i) => { const r = p.resumo || {}; linhas.push([i + 1, p.nome, p.prof, p.ig, p.wa, p.cidade, p.email, r.pts || 0, r.stories || 0, r.feeds || 0, r.desafios || 0, p.sequencia, r.ultimo ? br(r.ultimo) : '', p.criadoEm ? p.criadoEm.slice(0, 10).split('-').reverse().join('/') : '', p.objetivo]); });
  return '﻿' + linhas.map((l) => l.map((x) => '"' + String(x ?? '').replace(/"/g, '""') + '"').join(';')).join('\r\n');
}
function telaPainel() {
  const P = st.painel;
  const topo = '<div class="band"><div class="wrap"><p class="note" style="margin:0 0 20px">Só a administração vê esta aba e os números. As participantes veem apenas a ordem do ranking.</p>';
  if (!P) return topo + '<p class="note">Carregando…</p></div></div>';
  if (P.erro) return topo + `<div class="empty">${esc(P.erro)}</div></div></div>`;
  const hoje = P.hoje, ps = P.participantes, aoVivo = noDesafio(hoje);
  const comStoryHoje = ps.filter((p) => (p.resumo?.diasStories || []).includes(hoje)).length;
  const parada = (p) => { const u = p.resumo?.ultimo; const gap = u ? Math.round((Date.parse(hoje) - Date.parse(u)) / 864e5) : null; return aoVivo && (gap === null || gap >= 2) ? (gap === null ? 'Nunca enviou' : `parada há ${gap} dias`) : ''; };
  const paradas = ps.filter((p) => parada(p)).length;
  const dias = []; for (let i = 1; i <= DIAS; i++) dias.push(dataDoDia(i));
  const opcoes = ['aquecimento', ...dias].map((d) => `<option value="${d}" ${d === st.adminDia ? 'selected' : ''}>${d === 'aquecimento' ? 'Aquecimento (antes de 01/01)' : `${br(d)} · dia ${diaDoDesafio(d)}`}</option>`).join('');
  const wa = (n) => String(n || '').replace(/\D/g, '');
  return topo + `<div class="kpis">
   <div><div class="lbl">Inscritas</div><div class="big">${ps.length}</div></div>
   <div><div class="lbl">Stories enviados hoje</div><div class="big">${comStoryHoje}</div></div>
   <div><div class="lbl">Paradas há 2+ dias</div><div class="big">${paradas}</div></div>
   <div><div class="lbl">Prints recusados</div><div class="big">${P.recusados}</div></div>
  </div>
  ${secaoConvites()}
  <div class="row" style="margin-bottom:12px"><h3 class="grow">Participantes e pontos</h3><button class="btn" id="aCsv">Baixar planilha</button><button class="btn alt" id="aAquec">Apagar prints de aquecimento</button></div>
  ${ps.length ? `<div class="scroll"><table><thead><tr><th>#</th><th>Nome</th><th>Instagram</th><th>WhatsApp</th><th>Pontos</th><th>Stories</th><th>Feed</th><th>Desafios</th><th>Sequência</th><th>Último print</th><th>Ações</th></tr></thead><tbody>${ps.map((p, i) => {
    const r = p.resumo || {}, alerta = parada(p);
    return `<tr><td>${i + 1}</td><td>${esc(p.nome)}<br><small class="note">${esc(p.prof)}</small></td><td>${esc(p.ig)}</td><td>${wa(p.wa) ? `<a class="lnk" href="https://wa.me/${wa(p.wa).length <= 11 ? '55' : ''}${wa(p.wa)}" target="_blank" rel="noopener">${esc(p.wa)}</a>` : ''}</td><td><b>${r.pts || 0}</b></td><td>${r.stories || 0}</td><td>${r.feeds || 0}</td><td>${r.desafios || 0}</td><td>${p.sequencia}</td><td class="${alerta ? 'warn' : ''}">${r.ultimo ? br(r.ultimo) : '–'}${alerta ? ` · ${alerta}` : ''}</td><td><div class="acts"><button data-senha="${esc(p.email)}" data-nome="${esc(p.nome)}" data-wa="${esc(wa(p.wa))}">Nova senha</button><button data-excluir="${esc(p.email)}" data-nome="${esc(p.nome)}">Excluir</button></div></td></tr>`;
  }).join('')}</tbody></table></div>` : '<div class="empty">Sem inscrições ainda.</div>'}
  <div class="row" style="margin:36px 0 12px"><h3 class="grow">Validação dos prints</h3><label class="f" for="aDia" style="flex:0 1 260px">Dia<select id="aDia">${opcoes}</select></label></div>
  <p class="note" style="margin-bottom:12px">Toque no print para ampliar. Recusar tira o print da contagem e avisa a participante para enviar outro.</p>
  ${!st.prints ? '<p class="note">Carregando…</p>' : st.prints.length ? `<div class="gal">${st.prints.map((c) => `<div class="gi ${c.recusado ? 'rej' : ''}"><a href="${img(c.arquivo)}" target="_blank" rel="noopener"><img src="${img(c.arquivo)}" alt="Print de ${esc(c.nome)}" loading="lazy"></a><div class="m"><b>${esc(c.nome)}</b><span><span class="tag t-${c.t}">${TIPOS[c.t]}</span> ${br(c.d)}</span><button data-recusar="${esc(c.id)}" data-email="${esc(c.email)}" data-r="${c.recusado ? 1 : 0}">${c.recusado ? 'Recusado · desfazer' : 'Recusar'}</button></div></div>`).join('')}</div>` : '<div class="empty">Nenhum print neste dia.</div>'}
  </div></div>`;
}

/* ---------- convites ---------- */
const enderecoApp = () => st.site || location.origin;
const linkConvite = (token) => `${enderecoApp()}/?convite=${token}`;
const numeroWa = (n) => { const d = String(n || '').replace(/\D/g, ''); return d ? (d.length <= 11 ? '55' : '') + d : ''; };
function secaoConvites() {
  const lista = st.convites || [];
  const pend = lista.filter((c) => !c.usadoPor).length;
  return `<div class="card" style="margin-bottom:36px">
   <h3>Convidar participantes</h3>
   <p style="margin:6px 0 14px">Gere um link de inscrição exclusivo para cada participante. A mensagem já vai pronta para o WhatsApp, com o passo a passo para instalar o app no iPhone e no Android.</p>
   <form id="fConvite" class="row" style="align-items:flex-end">
    <label class="f grow" for="cNome">Nome<input type="text" id="cNome" required maxlength="80" placeholder="Ex.: Dra. Ana Souza"></label>
    <label class="f grow" for="cWa">WhatsApp<input type="tel" id="cWa" maxlength="25" placeholder="(11) 90000-0000"></label>
    <button class="btn">Gerar convite</button>
   </form>
   <p class="note" style="margin-top:10px">Os links dos convites usam o endereço <b>${esc(enderecoApp())}</b>.${st.site && st.site !== location.origin ? ' Você está com o painel aberto por outro endereço, mas os convites saem certos.' : ''}</p>
   <p class="err" id="cMsg"></p>
   ${lista.length ? `<div class="scroll" style="margin-top:18px"><table><thead><tr><th>Convidada</th><th>WhatsApp</th><th>Situação</th><th>Ações</th></tr></thead><tbody>${lista.map((c) => `<tr><td>${esc(c.nome)}</td><td>${esc(c.wa || '–')}</td><td>${c.usadoPor ? `<span class="ok">Inscrita em ${br(c.usadoEm.slice(0, 10))}</span>` : 'Aguardando inscrição'}</td><td><div class="acts">${c.usadoPor ? '' : `<button data-msg="${esc(c.token)}">Mensagem</button>`}<button data-cvapagar="${esc(c.token)}">Apagar</button></div></td></tr>`).join('')}</tbody></table></div>
   <p class="note" style="margin-top:8px">${lista.length} ${lista.length === 1 ? 'convite' : 'convites'} · ${pend} aguardando inscrição. Cada link vale para uma inscrição.</p>` : ''}
  </div>`;
}
function abrirMensagem(c) {
  const d = caixa(`<div class="stack-cards"><h3>Convite para ${esc(c.nome)}</h3>
   <p class="note">Confira a mensagem. Você pode editar antes de enviar.</p>
   <label class="f" for="mTxt">Mensagem<textarea id="mTxt" style="min-height:300px;font-size:15px"></textarea></label>
   <div class="row">${numeroWa(c.wa) ? '<a class="btn" id="mWa" target="_blank" rel="noopener">Enviar no WhatsApp</a>' : '<a class="btn" id="mWa" target="_blank" rel="noopener">Abrir no WhatsApp</a>'}<button class="btn alt" id="mCopiar">Copiar mensagem</button><button class="btn alt" data-fechar>Fechar</button></div>
   <p class="note">Link do convite: <span style="overflow-wrap:anywhere">${esc(linkConvite(c.token))}</span></p></div>`);
  const t = $('#mTxt', d);
  t.value = mensagemConvite(c.nome, linkConvite(c.token));
  const atualizar = () => { $('#mWa', d).href = `https://wa.me/${numeroWa(c.wa)}?text=${encodeURIComponent(t.value)}`; };
  t.addEventListener('input', atualizar); atualizar();
  $('#mCopiar', d).addEventListener('click', async () => { try { await navigator.clipboard.writeText(t.value); toast('Mensagem copiada'); } catch { t.select(); toast('Selecionei a mensagem: copie com o menu do celular'); } });
}

/* ---------- caixa de diálogo ---------- */
function caixa(html) {
  const d = $('#dlg');
  d.innerHTML = html;
  d.showModal();
  d.querySelectorAll('[data-fechar]').forEach((b) => b.addEventListener('click', () => d.close()));
  return d;
}

/* ---------- eventos ---------- */
function ligar(rota) {
  $('#sair')?.addEventListener('click', async () => { await api('auth', { metodo: 'POST', corpo: { acao: 'logout' } }).catch(() => {}); location.hash = ''; location.reload(); });
  $('#trocarSenha')?.addEventListener('click', () => {
    const d = caixa(`<form id="fSenha" class="stack-cards"><h3>Trocar senha</h3>
      <label class="f" for="sAtual">Senha atual<input type="password" id="sAtual" required autocomplete="current-password"></label>
      <label class="f" for="sNova">Nova senha<input type="password" id="sNova" required minlength="6" autocomplete="new-password"></label>
      <p class="err" id="sMsg"></p><div class="row"><button class="btn">Salvar</button><button class="btn alt" type="button" data-fechar>Cancelar</button></div></form>`);
    $('#fSenha', d).addEventListener('submit', async (e) => {
      e.preventDefault();
      try { await api('auth', { metodo: 'POST', corpo: { acao: 'senha', atual: $('#sAtual').value, nova: $('#sNova').value } }); d.close(); toast('Senha trocada'); }
      catch (err) { $('#sMsg').textContent = err.message; }
    });
  });

  if (rota === 'inicio') {
    document.querySelectorAll('[data-modo]').forEach((b) => b.addEventListener('click', () => { st.modo = b.dataset.modo; render(); }));
    $('#cancelarEd')?.addEventListener('click', () => { st.editando = false; render(); });
    $('#editar')?.addEventListener('click', () => { st.editando = true; render(); });
    $('#fLogin')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const b = e.submitter; b.disabled = true;
      try { await api('auth', { metodo: 'POST', corpo: { acao: 'login', email: $('#lEmail').value, senha: $('#lSenha').value } }); st.convite = null; if (location.search) history.replaceState(null, '', '/'); await carregarConta(); render(); }
      catch (err) { $('#lMsg').textContent = err.message; b.disabled = false; }
    });
    $('#fInscricao')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const b = e.submitter; b.disabled = true;
      const corpo = { nome: $('#iNome').value, prof: $('#iProf').value, ig: $('#iIg').value, wa: $('#iWa').value, cidade: $('#iCidade').value, objetivo: $('#iObj').value };
      try {
        if (st.editando) { await api('auth', { metodo: 'POST', corpo: { acao: 'perfil', ...corpo } }); st.editando = false; toast('Inscrição atualizada'); }
        else { await api('auth', { metodo: 'POST', corpo: { acao: 'inscrever', ...corpo, email: $('#iEmail').value, senha: $('#iSenha').value, codigo: $('#iCodigo')?.value, convite: st.convite?.token, aceite: $('#iOk').checked } }); st.convite = null; history.replaceState(null, '', '/'); toast('Compromisso selado. Bem-vinda ao desafio!'); }
        await carregarConta(); render();
      } catch (err) { $('#iMsg').textContent = err.message; b.disabled = false; }
    });
    areaPush();
  }

  if (rota === 'checkin') {
    document.querySelectorAll('[data-dia]').forEach((b) => b.addEventListener('click', () => { st.dia = b.dataset.dia; render(); }));
    document.querySelectorAll('[data-aba]').forEach((b) => b.addEventListener('click', () => { st.aba = b.dataset.aba; render(); $(`[data-aba=${st.aba}]`)?.focus(); }));
    document.querySelectorAll('[data-enviar]').forEach((inp) => inp.addEventListener('change', () => enviar(inp.dataset.enviar, inp.files[0])));
    document.querySelectorAll('[data-apagar]').forEach((b) => b.addEventListener('click', async () => {
      if (b.dataset.certeza !== '1') { b.dataset.certeza = '1'; b.textContent = 'Apagar?'; b.style.padding = '0 10px'; return; }
      try { await api('checkin?id=' + encodeURIComponent(b.dataset.apagar), { metodo: 'DELETE' }); await carregarCheckins(); render(); toast('Print apagado'); }
      catch (err) { toast(err.message); }
    }));
  }

  if (rota === 'ranking') $('#rkTodas')?.addEventListener('click', () => { st.rankTodas = !st.rankTodas; render(); });

  if (rota === 'painel' && st.painel && !st.painel.erro) {
    $('#aCsv')?.addEventListener('click', () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv()], { type: 'text/csv;charset=utf-8' }));
      a.download = `desafio-vie-${st.painel.hoje}.csv`; a.click();
    });
    $('#aAquec')?.addEventListener('click', async (e) => {
      const b = e.currentTarget;
      if (b.dataset.certeza !== '1') { b.dataset.certeza = '1'; b.textContent = 'Confirmar: apagar aquecimento'; return; }
      try { const r = await api('admin', { metodo: 'POST', corpo: { acao: 'apagar-aquecimento' } }); toast(`${r.apagados} prints apagados`); st.painel = null; render(); }
      catch (err) { toast(err.message); }
    });
    $('#fConvite')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const b = e.submitter; b.disabled = true;
      try {
        const c = await api('admin', { metodo: 'POST', corpo: { acao: 'convite-criar', nome: $('#cNome').value, wa: $('#cWa').value } });
        st.convites = [c, ...(st.convites || [])];
        render();
        abrirMensagem(c);
      } catch (err) { $('#cMsg').textContent = err.message; b.disabled = false; }
    });
    document.querySelectorAll('[data-msg]').forEach((b) => b.addEventListener('click', () => abrirMensagem(st.convites.find((c) => c.token === b.dataset.msg))));
    document.querySelectorAll('[data-cvapagar]').forEach((b) => b.addEventListener('click', async () => {
      if (b.dataset.certeza !== '1') { b.dataset.certeza = '1'; b.textContent = 'Confirmar'; return; }
      try { await api('admin', { metodo: 'POST', corpo: { acao: 'convite-apagar', token: b.dataset.cvapagar } }); st.convites = st.convites.filter((c) => c.token !== b.dataset.cvapagar); render(); toast('Convite apagado'); }
      catch (err) { toast(err.message); }
    }));
    $('#aDia')?.addEventListener('change', async (e) => { st.adminDia = e.target.value; st.prints = null; render(); st.prints = (await api('admin?dia=' + st.adminDia)).prints; render(); });
    document.querySelectorAll('[data-recusar]').forEach((b) => b.addEventListener('click', async () => {
      b.disabled = true;
      try { await api('admin', { metodo: 'POST', corpo: { acao: b.dataset.r === '1' ? 'aceitar' : 'recusar', id: b.dataset.recusar, email: b.dataset.email } }); st.painel = null; render(); }
      catch (err) { toast(err.message); b.disabled = false; }
    }));
    document.querySelectorAll('[data-senha]').forEach((b) => b.addEventListener('click', () => {
      const d = caixa(`<div class="stack-cards"><h3>Nova senha</h3><p>Gerar uma senha nova para <b>${esc(b.dataset.nome)}</b>? A senha antiga deixa de funcionar.</p><div class="row"><button class="btn" id="gerar">Gerar senha</button><button class="btn alt" data-fechar>Cancelar</button></div><div id="nsOut"></div></div>`);
      $('#gerar', d).addEventListener('click', async (e) => {
        e.currentTarget.disabled = true;
        try {
          const { senha } = await api('admin', { metodo: 'POST', corpo: { acao: 'nova-senha', email: b.dataset.senha } });
          const msg = `Oi, ${b.dataset.nome.split(' ')[0]}! Sua nova senha do Desafio Vie é: ${senha}\nEntre em ${enderecoApp()} com o seu e-mail.`;
          $('#nsOut', d).innerHTML = `<p style="margin-top:8px">Nova senha: <b style="font-size:22px">${esc(senha)}</b></p><div class="row" style="margin-top:12px">${b.dataset.wa ? `<a class="btn" href="https://wa.me/${b.dataset.wa.length <= 11 ? '55' : ''}${b.dataset.wa}?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">Enviar no WhatsApp</a>` : ''}<button class="btn alt" data-fechar>Fechar</button></div>`;
          d.querySelectorAll('[data-fechar]').forEach((x) => x.addEventListener('click', () => d.close()));
        } catch (err) { $('#nsOut', d).textContent = err.message; }
      });
    }));
    document.querySelectorAll('[data-excluir]').forEach((b) => b.addEventListener('click', () => {
      const d = caixa(`<div class="stack-cards"><h3>Excluir participante</h3><p>Excluir <b>${esc(b.dataset.nome)}</b> do desafio? A inscrição e todos os prints dela são apagados e não dá para desfazer.</p><div class="row"><button class="btn red" id="confirmaExc">Excluir</button><button class="btn alt" data-fechar>Cancelar</button></div></div>`);
      $('#confirmaExc', d).addEventListener('click', async () => {
        try { await api('admin', { metodo: 'POST', corpo: { acao: 'excluir', email: b.dataset.excluir } }); d.close(); toast('Participante excluída'); st.painel = null; render(); }
        catch (err) { toast(err.message); }
      });
    }));
  }
}

/* ---------- início ---------- */
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}
// Abertura: o lacre fica na tela pelo menos um instante e sai quando o app está pronto.
const inicioAbertura = performance.now();
function tirarAbertura() {
  const a = $('#abertura'); if (!a) return;
  const espera = Math.max(0, 1300 - (performance.now() - inicioAbertura));
  setTimeout(() => { a.classList.add('sai'); document.body.classList.add('pronto'); setTimeout(() => a.remove(), 700); }, espera);
}
carregarConta().then(carregarConvite).then(render).catch((e) => {
  $('#main').innerHTML = `<div class="band"><div class="wrap"><div class="empty">${esc(e.message)}</div></div></div>`;
}).finally(tirarAbertura);

// Ao voltar para o app (celular), atualiza os prints e o status de validação.
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !ehParticipante()) return;
  if (document.activeElement?.closest('form')) return;
  await carregarCheckins().catch(() => {});
  if (['inicio', 'checkin'].includes(rotaAtual()) && !st.editando) render();
});
