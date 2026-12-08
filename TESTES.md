# Validação do RSVP

Os IDs apontam para o [PRD, §11](01_PRD_RSVP.md#11-critérios-de-aceite). **PASS local** exige execução em ambiente isolado. **NOT TESTED** indica uma verificação ainda pendente.

| ID | Evidência | Estado |
| --- | --- | --- |
| 01 | O banco classifica como convidado todo novo RSVP, mesmo quando há sócio com nome e apelido idênticos. O painel permite marcar Sócio, criando ou reutilizando o vínculo. Transposições entre confirmações entram em revisão. | PASS local |
| 02 | Vitest verifica total unitário e rejeição de negativos, decimais e tipos inválidos. RPC rejeita 13 com limite 12. | PASS local |
| 03 | RPC recupera ID próprio após mudança de caixa, acento e espaços. | PASS local |
| 04 | Integração confirma alerta por transposição, aprovação de pessoa distinta e nova revisão quando a correção revela mais candidatos. | PASS local |
| 05 | Criação de duas pessoas no mesmo navegador e bloqueio concorrente da identidade em outro. | PASS local |
| 06 | Playwright recupera UUID após apagar separadamente cookie e armazenamento, e impede edição após perder o cookie seguro. | PASS local |
| 07 | Cinco chamadas concorrentes idempotentes criam um registro. Disputa aproximada resulta em uma revisão. | PASS local |
| 08 | RPC mantém o ID, audita a mudança, recusa hash alheio e invalida o painel. Reenvio de edição não sobrescreve uma gravação posterior. | PASS local |
| 09 | Zod rejeita campos privilegiados e RPC rejeita mutações após o prazo. | PASS local |
| 10 | Aprovação, cancelamento, restauração, rejeição, inativação e transferência de vínculo testados no banco. | PASS local |
| 11 | Consulta de agregados validada com zero e resultado esperado de 11 pessoas em seis categorias. | PASS local |
| 12 | Vitest confere grupos e ordenação. Playwright verifica cópia integral com filtro e mensagens distintas em sucesso e falha. | PASS local |
| 13 | Outra sessão recebe confirmação via Realtime. Playwright verifica estado offline e recuperação do snapshot na reconexão. | PASS local |
| 14 | Anônimo e usuário autenticado sem allowlist não acessam dados nem mutações por RPC/RLS. | PASS local |
| 15 | Onze contas fictícias provisionadas por identificador interno no ambiente local. Em produção, cadastro público bloqueado e login nativo por telefone e código validado no Supabase e na Vercel com contas descartáveis removidas após o teste. | PASS técnico |
| 16 | Cookie persistente e reabertura verificados. Refresh mantém a validade. Expiração bloqueia HTTP, RPC, RLS e eventos para socket já aberto. | PASS local |
| 17 | Revogação com assinatura aberta bloqueia alterações, leitura e novos sinais. Revogação concorrente impede que uma rotação reative a conta. | PASS local |
| 18 | Rate limit verificado no Postgres e no HTTP. Smoke e Playwright recusam origem indevida. Cookie HttpOnly, bundle público e exclusão de arquivos de ambiente do Git verificados localmente. | PASS local |
| 19 | Logo idêntico por SHA-256, fotos do Stitch, links exatos, teclado, reduced motion, Axe e layout sem rolagem horizontal em 1440 e 390 px. | PASS local |
| 20 | Rotas e 404 verificadas no build/smoke. Playwright valida sucesso e edição no RSVP, login e configuração em modal no painel. | PASS local |
| 21 | Data oficial verificada. Com data do evento no passado, o RSVP continua disponível quando habilitado e sem prazo expirado. | PASS local |
| 22 | Quotas, pausa e recuperação documentadas. Vercel Hobby verificada pelo CLI e Supabase Free confirmado pela organização. Deploy liberado no subdomínio vercel.app. Smoke HTTPS aprovado com segredos configurados diretamente pela organização. | PASS produção |

## Comandos executados

- `npm run lint`, `npm run typecheck`, `npm test` e `npm run build` executados com sucesso. Vitest teve 5 testes aprovados.
- `supabase db reset --local` aplicou quatro migrations no Supabase local. `npm run test:db` teve 4 subtestes aprovados mais a suíte principal.
- Smoke HTTP aprovado no build de produção local.
- A suíte padrão do Playwright teve 6 cenários aprovados no Chromium desktop/mobile. Smoke separado das telas pública e de login com Axe passou no Firefox e no Edge. No executor do Playwright, o projeto optativo do Firefox apresentou falha do processo de página neste Windows. Para repetir essa tentativa, instale o Firefox do Playwright e rode `$env:PLAYWRIGHT_FIREFOX='1'; npm run test:e2e -- --project=firefox`. WebKit não foi executado.
- A revisão independente encontrou três problemas de concorrência ou integridade e uma lacuna no teste do total individual. Os cenários de correção foram incorporados à suíte. Em cópia isolada, os testes passaram a detectar a remoção dos menores de 8 do total.
- As migrations foram aplicadas ao Supabase do evento em 08/12/2026. O Auth responde com cadastro público desabilitado, telefone habilitado e JWT de 300 segundos. As leituras públicas de sócios, RSVPs, usuários administrativos, auditoria e sinais Realtime foram recusadas pelo PostgREST hospedado.
- Em 08/12/2026, o smoke HTTPS confirmou as duas telas, foto, logo, cookie de edição seguro, CSRF, API administrativa protegida e recusa da confirmação com RSVP fechado no deploy GitHub `6fede03`. [Produção](https://rsvp-inimigos.vercel.app)
- O teste autenticado confirmou código inválido, login por telefone, cookie HTTPS persistente, snapshot do painel, assinatura Realtime e bloqueio de API e RLS depois do logout. A conta fictícia, a allowlist e a sessão do teste foram removidas.
- A consulta de produção confirmou 11 administradores ativos. A lista de sócios passou a ser opcional após a revisão da regra de classificação.
- A migration `202612080005_manual_classification.sql` e o deploy `2e365a6` passaram pelos testes da classificação manual. A abertura em produção foi auditada. A API respondeu com o evento aberto e o Chromium exibiu o botão de confirmação habilitado em 390 px. O teste de mudança de classificação usou dados fictícios no Supabase local.
