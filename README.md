# RSVP Inimigos da Bebida

Aplicação de 19/12/2026 com RSVP público em `/` e painel protegido em `/admin`. O [PRD](01_PRD_RSVP.md) rege as regras e o aceite. O [plano de trabalho](TASKS.md) e a [matriz de testes](TESTES.md) indicam o que foi executado e o que depende de produção.

[RSVP público](https://rsvp-inimigos.vercel.app/) · [Painel administrativo](https://rsvp-inimigos.vercel.app/admin)

## Desenvolvimento

Pré-requisitos: Node.js 22+, npm e Docker. Use uma instância Supabase descartável exclusiva do projeto.

```powershell
npm ci
npx --yes supabase@3.5.0 start -x studio,storage-api,imgproxy,edge-runtime,logflare,vector,postgres-meta,supavisor,mailpit
Copy-Item .env.example .env.local
npx --yes supabase@3.5.0 status
```

Preencha `.env.local` com a API local (`http://127.0.0.1:54621`), chave publicável, chave secreta, URL Postgres local com porta `54622` e uma chave aleatória para o rate limit. Para gerar esta última no terminal privado, use `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Mantenha `APP_ORIGIN=http://localhost:3000`.

A CLI local exige provedor de mensagens para habilitar o login nativo por telefone. Os testes locais usam os identificadores internos do PRD, com telefone e código na interface.

```powershell
npm run lint
npm run typecheck
npm test
npm run test:db
npx playwright install chromium
npm run test:e2e
npm run build
npm run dev
```

Execute integração e E2E em sequência. Ambos criam e removem dados fictícios na instância local. O endereço para abrir no navegador é [localhost:3000](http://localhost:3000). Para aplicar migrations novas no ambiente local, use `npx --yes supabase@3.5.0 migration up --local`.

## Publicação gratuita

1. Confira a visibilidade do repositório com a organização. Com o remoto do evento configurado e a publicação autorizada, use `git push -u origin main`. Se ainda precisar criar o repositório privado, use `gh repo create rsvp-inimigos --private --source . --remote origin --push`.
2. Abra ou crie um projeto Supabase dedicado em uma organização **Free**. Mantenha as extensões Postgres do projeto e use `npx --yes supabase@3.5.0 login`, `npx --yes supabase@3.5.0 link --project-ref SEU_REF` e `npx --yes supabase@3.5.0 db push`. Informe a senha do banco pelo prompt do CLI, caso solicitado.
3. No Supabase Auth, desabilite novos cadastros, ajuste o JWT para 300 segundos e habilite telefone com senha, sem integrações de mensagens. Valide primeiro o provisionamento e o login em ambiente isolado. Use também o provedor de e-mail quando precisar do identificador interno. Configure a URL do site com o endereço canônico do evento. [Configuração de Auth](https://supabase.com/docs/guides/auth/passwords)
4. Na Vercel **Hobby** pessoal/não comercial, importe o repositório em **New Project**, escolha **Next.js** e vincule o subdomínio `vercel.app`. O login pelo terminal usa `npx vercel@latest login` e autorização no navegador. Em **Settings → Environment Variables → Production**, configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `RATE_LIMIT_SECRET` e `APP_ORIGIN` com a origem HTTPS canônica sem barra final. Use a chave secreta de servidor no campo `SUPABASE_SERVICE_ROLE_KEY`. Depois publique pelo dashboard ou rode `npx vercel@latest link` e `npx vercel@latest --prod` no projeto vinculado. [Vercel Hobby](https://vercel.com/docs/plans/hobby)
5. Rode `node scripts/smoke.mjs https://SEU-PROJETO.vercel.app`. Em seguida, confira login real, configuração do prazo, foto/links, RSVP/edição, painel em outra sessão e aquisição/remoção de acesso. Use uma instância de teste separada para dados fictícios. Registre o resultado na [matriz](TESTES.md) antes do aceite.

## Operação do evento

- Para cadastrar em produção, abra um terminal privado na pasta do projeto e rode `node --env-file=.env scripts/admins.mjs provisionar telefone` para cada administrador. Informe apenas nome e telefone verificado no formato `+55` com DDD e número. O script testa o login antes de liberar o acesso e mostra o código individual para entrega privada. O login nativo por telefone e código foi validado no Supabase hospedado.
- Para cadastrar em lote, salve `admins.local.txt` com um nome e um telefone em linhas alternadas. O número pode ter espaços, parênteses e hífen, como `+55 21 99999-9999`. Rode `node --env-file=.env scripts/admins.mjs provisionar telefone admins.local.txt`. A lista é validada antes de qualquer cadastro e fica fora do Git e dos deploys. Se ocorrer uma falha, corrija-a e repita o comando. As contas já cadastradas são preservadas.
- Para encerrar o acesso em produção, execute `node --env-file=.env scripts/admins.mjs revogar`. Para revogar as sessões e trocar o código, execute `node --env-file=.env scripts/admins.mjs rotacionar`. Depois da rotação, entregue o novo código em conversa individual. Use um terminal sem gravação ou redirecionamento de saída.
- Para testar o provisionamento com o Supabase local, use `npm run admins -- provisionar interno` com `.env.local`. O identificador interno é gerado pelo script e mantém o login pelo telefone quando o provedor nativo está indisponível.
- Em **Ações → Gerenciar sócios**, revise a lista oficial e importe texto/arquivo UTF-8 com duas colunas, primeiro nome e apelido. Use `;`, vírgula ou tabulação como separador. A importação é atômica. Confirme possíveis duplicidades na caixa de revisão, comparando candidatos e motivos.
- O banco começa com o RSVP fechado. Para abrir, marque **Aceitar confirmações** em **Ações → Configurar evento**. Cada novo RSVP entra como convidado. A administração pode selecionar **Sócio** ou **Convidado** nas ações da relação. A lista de sócios é opcional, e escolher **Sócio** cria ou reutiliza o vínculo correspondente.
- **Ações → Configurar evento** altera horário, prazo e o estado de recebimento. O endereço e a data vieram dos artefatos. Para reabrir após o prazo, remova-o ou escolha uma data futura. O evento e o site continuam disponíveis depois da data enquanto a operação gratuita for viável.
- Altere quantidades, vínculos e cancelamentos pelas ações da relação, ou use o ícone **Copiar relação de confirmados** para copiar os titulares de todas as categorias confirmadas.
- Defina a retenção com a organização. Trate pedidos de correção ou exclusão por canal privado e realize a limpeza deliberadamente; os históricos permanecem após o evento. A expiração de cookies e credenciais não limpa históricos automaticamente.

## Limites e recuperação

- Supabase Free: 500 MB de banco, 5 GB de egress, 50 mil usuários ativos mensais, 2 milhões de mensagens de Realtime e até 200 conexões de pico. Projeta-se uso de apenas um site e um banco. A Vercel Hobby lista 1 milhão de invocações, 4 h de CPU ativa e 360 GB-h de memória provisionada. Confirme quotas no painel, mantenha integrações pagas desabilitadas e suspenda a operação se a gratuidade deixar de ser viável. [Supabase Free](https://supabase.com/pricing) · [Realtime](https://supabase.com/docs/guides/realtime/pricing) · [Vercel Hobby](https://vercel.com/docs/plans/hobby)
- Se houver pausa do Supabase por baixa atividade, abra o projeto no dashboard e escolha **Resume project**. Confirme o estado dos dados e repita o smoke da aplicação. Faça isso dentro da janela de restauração documentada pelo fornecedor. [Restauração Supabase](https://supabase.com/docs/guides/platform/free-project-pausing)
- A confirmação usa nome e apelido e pode exigir revisão quando se parece com outro RSVP. A calibração inicial foi feita com nomes de teste. Acompanhantes são quantidades anônimas e podem precisar de ajuste pela organização. Se o cookie de edição for perdido, o identificador de navegador sozinho é insuficiente para recuperar acesso.

## Decisões técnicas

- Integração com os quatro layouts do Stitch e o sistema visual fornecido. O carrossel usa sete fotos do pacote convertidas para WebP, sem depender das URLs transitórias da exportação. Logo original preservado. Instrument Sans, Alata e Spline Sans Mono são empacotadas localmente.
- Identidade normalizada no Postgres com separador, acentos, caixa, pontuação e espaços; similaridade por campo combina trigramas, distância de edição e transposição. Um bloqueio transacional cobre as verificações e mutações do evento e as restrições únicas protegem a integridade. Revisões exatas ficam em uma solicitação separada. Candidatos novos são apresentados antes da aprovação, que exige a revisão atual. Criação e edição têm chaves de idempotência. O limite inicial é 12 por faixa etária, configurável.
- Cookie de edição por navegador com 256 bits e hash associado explicitamente a cada confirmação, validade de 180 dias. UUID complementar em cookie e `localStorage`, priorizando o cookie em divergências. Proteção de origem em mutações e limite por janela no Postgres, com origem da Vercel armazenada via HMAC.
- Sessão administrativa absoluta de 360 horas, iniciada só após autenticação com senha e claims verificados. RLS e RPCs consultam allowlist, sessão e revogação. Uma rotação em andamento perde permissão para reativar o acesso se o operador revogar a conta. O Realtime usa um JWT curto mantido em memória e envia apenas invalidações opacas. O cliente reconsulta ao assinar/reconectar e verifica acesso a cada 90 segundos enquanto conectado. JWTs já emitidos podem continuar identificando a sessão no Supabase até expirar; nenhum dado administrativo segue pelo socket, e os RPCs bloquearão a sessão revogada/expirada. A visualização previamente carregada é descartada na próxima verificação ou ao chegar à expiração.
- Um snapshot consistente agrega somente confirmados. A administração escreve e audita na mesma transação. A inativação de sócio move as confirmações vinculadas para convidados e preserva o vínculo anterior na auditoria.
