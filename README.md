# Desafio Vie · 30 vezes você

App do desafio de 30 dias de conteúdo da Vie Company (01 a 30/01/2027).

- **Participantes:** inscrição (vira o login), check-in diário com print dos stories e do feed, desafio da semana, ranking (só a ordem, sem números), regras e notificações no celular.
- **Administração (Natalia):** Painel Vie com todos os pontos, contatos, quem está parada, validação dos prints (recusar/desfazer), nova senha para quem esqueceu, excluir participante e planilha.

Roda nos planos gratuitos da Vercel (site + funções), Upstash Redis (dados) e Vercel Blob (prints).

## Publicar

1. **GitHub:** suba esta pasta para um repositório novo (privado).
2. **Vercel:** *Add New → Project* → importe o repositório. Não mude nada no build.
3. **Banco de dados:** no projeto, *Storage → Create → Upstash Redis* (plano gratuito) → conectar ao projeto.
4. **Prints:** *Storage → Create → Blob* → conectar ao projeto.
5. **Variáveis** (*Settings → Environment Variables*):
   - `ADMIN_EMAIL`: e-mail de login da administração.
   - `ADMIN_PASSWORD`: senha forte da administração.
   - `ADMIN_NOME`: nome que aparece no app (ex.: Natalia).
   - `CODIGO_INSCRICAO` (opcional): se preenchida, só se inscreve quem digitar este código (ex.: VIE30X). Sem ela, qualquer pessoa com o link se inscreve.
   - `SITE_URL` (opcional): endereço oficial usado nos links de convite, por exemplo `https://desafio.viecompany.com.br`. Sem ela, o app usa o domínio de produção da Vercel (o mais curto, nunca o endereço de uma publicação).
   - `CRON_SECRET` (opcional): protege o lembrete diário.
6. **Redeploy** (*Deployments → ⋯ → Redeploy*) para as variáveis valerem.
7. Abra o site, toque em **Já sou inscrita** e entre com `ADMIN_EMAIL` / `ADMIN_PASSWORD`: aparece o Painel Vie.

Domínio próprio (opcional): *Settings → Domains*, por exemplo `desafio.viecompany.com.br`.

## Conferir depois de publicar

- Faça uma inscrição de teste e envie um print dos stories (ele aparece como aquecimento até 01/01).
- No Painel Vie, escolha "Aquecimento" na validação e veja o print. Antes de 01/01, use **Apagar prints de aquecimento**.
- No celular: instale o app (iPhone: Safari → Compartilhar → Adicionar à Tela de Início; Android: Chrome → Instalar app) e toque em **Ativar notificações** → **Enviar teste**.
- O lembrete diário aparece em *Settings → Cron Jobs* (todo dia às 18h de Brasília).

## Convites

No Painel Vie, em **Convidar participantes**, informe nome e WhatsApp e toque em **Gerar convite**. Sai um link exclusivo e uma mensagem pronta para o WhatsApp, com:

1. o link de inscrição (nome e WhatsApp já vêm preenchidos);
2. o passo a passo para instalar o app no iPhone (Safari) e no Android (Chrome);
3. como ativar as notificações.

Cada link vale para uma inscrição e funciona mesmo sem o `CODIGO_INSCRICAO` e depois de 31/12. A lista mostra quem já se inscreveu e quem ainda não; dá para reenviar a mensagem ou apagar o convite.

## Regras e pontos

Tudo fica em `public/js/regras.js` (datas, pontos, desafios das semanas):

| O quê | Pontos |
|---|---|
| Dia com print dos stories | 1 |
| Cada post no feed (até 4 por semana) | 3 |
| Bater os 4 posts da semana (semana 5: 1 post) | +5 |
| Desafio da semana | 10 |

Prints recusados no painel saem da contagem. Empate: vence a maior sequência de dias com stories.

## Notificações

- Às 18h (Brasília), quem ainda não enviou o print dos stories do dia recebe um lembrete.
- No primeiro dia de cada semana, todas recebem o desafio da semana. Em 31/12, o aviso de véspera.
- iPhone precisa do iOS 16.4+ e do app instalado na tela de início. Quem não puder ativar pode baixar os lembretes para a agenda pelo próprio app.

## Testar no computador

```bash
npm install
npm run dev
```

Abre em http://localhost:3000 com `admin@desafio.local` / `vie12345` (dados só na memória). Para simular um dia do desafio, abra http://localhost:3000/__hoje?d=2027-01-11 (só no teste local).

## Limites do plano gratuito

- Vercel Hobby: agendamento uma vez por dia; envio de até ~4,5 MB por print (o app reduz a imagem antes de enviar). A Vercel pede o plano Pro para uso comercial: avalie.
- Upstash Redis grátis: 500 mil comandos por mês, folgado para algumas centenas de participantes.
- Vercel Blob grátis: 1 GB. Cada print reduzido tem ~150 a 300 KB; 100 participantes × ~50 prints ≈ 1 GB. Com turma maior, apague o aquecimento e acompanhe o uso em *Storage*.
