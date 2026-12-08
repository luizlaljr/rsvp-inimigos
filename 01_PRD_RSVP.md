# PRD — RSVP Inimigos da Bebida
**Versão 2.0 consolidada | 08/12/2026 | Implementação: Codex**

Este documento substitui integralmente as versões e complementos anteriores.

## 1. Objetivo e escopo
Aplicação web em português do Brasil para confirmar presença na confraternização dos Inimigos da Bebida — Ilha do Governador, em 19/12/2026, e acompanhar os participantes em tempo real. Sem cadastro ou login para participantes. Exatamente duas telas principais: `/` (RSVP) e `/admin` (painel, incluindo seu estado de login). Sem abas, páginas de sucesso, exportações ou telas administrativas independentes. Usar diálogos/drawers para ações complementares. APIs não contam como telas.

## 2. Stack e orçamento
- Next.js, TypeScript, Tailwind, shadcn/ui, Lucide, Zod; Vercel Hobby (uso pessoal/não comercial), Supabase Free (Postgres, Auth, Realtime, RLS), assets estáticos para logo/fotos ou Storage Free se necessário.
- Git/GitHub; Vitest e Playwright; migrations SQL versionadas.
- Teto de infraestrutura: R$ 0. Não contratar Twilio, SMS, WhatsApp API, domínio, add-ons, CAPTCHA pago ou upgrades. Usar subdomínio vercel.app.
- Planos gratuitos não têm data fixa de término; manter o projeto enquanto gratuito, inclusive após 19/12. Supabase pode pausar por baixa atividade em sete dias. Documentar restauração manual e limites; não gerar tráfego artificial para contornar políticas. Não fazer upgrade automático; caso a gratuidade termine, suspender operação sem autorizar despesas. Não prometer disponibilidade indefinida.
- Data do evento não é data de desativação nem de fechamento obrigatório do RSVP. Prazo de RSVP e horário do evento ainda serão informados; fechamento/reabertura manual pelo administrador. Política de retenção a definir com a organização.

## 3. Tela pública
### 3.1 Identidade e conteúdo
Preservar logo original e usar fotos reais fornecidas no Hero; não redesenhar logo nem inventar fotos. Extrair paleta da marca, design descontraído, mobile-first, acessível. Usar design do Stitch como referência. Cabeçalho simples com logo; Hero com carrossel, setas, indicadores, swipe, autoplay pausável, respeito a reduced motion; otimizar tamanho das fotos e evitar layout shift. Mostrar data 19/12/2026, horário apenas quando fornecido e CTA que rola ao formulário.

Endereço: Estrada do Mazomba, nº 1490, esquina com a Rua Safira, Itaguaí – RJ.
- Google Maps: https://www.google.com/maps?q=-22.852596282958984,-43.827816009521484&z=17&hl=en
- Waze: https://waze.com/ul?ll=-22.852596282958984,-43.827816009521484&navigate=yes

### 3.2 Formulário e estados
Quatro campos: primeiro nome, apelido (ambos obrigatórios), acompanhantes de 8 anos ou mais, acompanhantes menores de 8 anos. Quantidades inteiras não negativas, padrão zero, controles +/- acessíveis, limite razoável configurável validado no servidor. Não incluir titular nas quantidades. Total dinâmico = 1 + ambas as quantidades. Botão Confirmar presença. Não pedir sobrenome, CPF, telefone, e-mail, nomes dos acompanhantes ou escolha de categoria. Informar finalidade da coleta e armazenamento local.

Estados na mesma página: inicial, validação, envio, sucesso, confirmação existente, pendente de revisão, falha de rede (reenvio seguro), RSVP fechado e edição. Sucesso apresenta nome/apelido, quantidades e total; botão Editar minha confirmação. Campos de identidade ficam somente leitura na edição; salvar quantidades atualiza registro, não cria outro. Permitir editar enquanto RSVP aberto; após fechamento, somente admin. Não exibir dados de terceiros. Se perder credencial, orientar contato com organização. Permitir registrar outra pessoa distinta no mesmo navegador por ação explícita e alternar entre confirmações autorizadas, sem expor registros de terceiros.

## 4. Classificação e regras de negócio
Seis categorias mutuamente exclusivas nos quantitativos:
1. Sócios: titulares classificados como sócios pela administração.
2. Convidados: titulares com a classificação padrão ou definida como convidados pela administração.
3. Dependentes de sócios: acompanhantes >= 8 anos de titulares sócios.
4. Dependentes de convidados: acompanhantes >= 8 anos de titulares convidados.
5. Menores de 8 anos de sócios: acompanhantes < 8 anos de sócios.
6. Menores de 8 anos de convidados: acompanhantes < 8 anos de convidados.

Novos RSVPs entram como convidados. Somente a administração pode escolher Sócio ou Convidado. Ao escolher Sócio, o sistema vincula a pessoa ao cadastro ativo correspondente ou insere o vínculo se necessário. A lista oficial pode ser gerenciada ou importada, mas é opcional para receber confirmações. Suspeitas de duplicidade entre RSVPs entram em revisão e ficam fora dos totais enquanto pendentes. Reclassificar titular transfere seus acompanhantes para as categorias correspondentes atomicamente. Considerar titular como >= 8 anos. Sem contadores redundantes.

**Limites:** quantidades anônimas não permitem detectar a mesma pessoa informada como acompanhante por titulares diferentes ou como titular e acompanhante. Instruir usuários a não repetir acompanhantes; admin corrige. Primeiro nome + apelido não prova identidade real. Erros de grafia arbitrários não podem ser detectados com certeza; usar revisão e testes, não prometer garantia absoluta.

## 5. Identidade, duplicidade e edição
- Chave lógica por evento: primeiro nome + apelido normalizados, com separação inequívoca. Preservar grafia original; normalização Unicode, lowercase, unaccent, espaços, pontuação consistente. Não usar concatenação ambígua.
- Verificar RSVPs existentes (confirmados/pendentes) por correspondência exata e aproximada. PostgreSQL pg_trgm, fuzzystrmatch/Levenshtein, regras por campo e tamanho, inversão de letras e variantes. Calibrar com nomes reais/testes; nunca fundir automaticamente pessoas distintas. Suspeita bloqueia nova confirmação válida e entra em revisão; não revelar nome de terceiro na resposta pública.
- Restrições únicas por evento + identidade normalizada e por evento + member_id nos registros ativos; status cancelado/rejeitado não pode contornar revalidação. Lock transacional por evento envolvendo verificações aproximadas e gravação; idempotência em reenvios e concorrência. Tratar unique violation sem duplicar.
- UUID aleatório de navegador; cookie first-party, localStorage e IndexedDB como fallback se útil. Recuperar identificador quando uma camada for apagada. Divergências: não sobrescrever credenciais válidas, validar no servidor. Não usar IP como identidade (apenas rate limiting se necessário); sem fingerprinting invasivo. Device ID é sinal complementar, não autorização. Mesmo dispositivo + mesmo nome => recuperar se autorizado, nunca inserir duplicata. Mesmo dispositivo + nome distinto => permitir. Não criar constraint única apenas no device ID. Outro dispositivo + mesmo nome => bloquear nova confirmação; edição exige credencial válida ou suporte.
- Credencial de edição aleatória de alta entropia (>= 128 bits), específica para cada RSVP ou sessão de navegador com vínculo explícito aos RSVPs autorizados. Armazenar hash no servidor e preferir cookie Secure, HttpOnly, SameSite, com expiração adequada ao RSVP; não expor segredo a localStorage/IndexedDB, logs ou URL. Proteger contra CSRF; validar token e associação em cada leitura/edição; device ID ou nome sozinho não autoriza. Se navegador perde todos os dados ou cookie seguro, não recuperar acesso apenas por UUID; suporte administrativo. Não prometer identificar hardware físico de forma persistente. Dispositivos compartilhados podem acessar confirmações autorizadas naquele navegador; explicitar.
- Alteração pública só das duas quantidades, transacional, auditável, com timestamp e atualização Realtime. Nome, apelido, vínculo e status só por admin.

## 6. Tela administrativa — layout anterior aprovado
Uma tela única, sem sidebar de navegação nem tabs. Cabeçalho com logo, nome do evento, status real de conexão (Ao vivo/reconectando/offline), menu de ações e sair.

### 6.1 Indicadores (dados ilustrativos)
Card principal amplo: **Total de participantes 112**, 46 confirmações registradas.
Três cards: **Sócios 28 | Convidados 18 | Menores de 8 anos 19**.
Distribuição em seis barras horizontais proporcionais ao total:
- Sócios 28 (azul); convidados 18 (laranja); dependentes de sócios 32 (azul claro); dependentes de convidados 15 (laranja claro); menores de 8 anos de sócios 12 (roxo); menores de 8 anos de convidados 7 (roxo claro).
Quatro indicadores complementares: >=8 anos 93; <8 anos 19; vinculados aos sócios 72; vinculados aos convidados 40. Tratar total zero sem divisão por zero.

### 6.2 Relação nominal
Tabela responsiva: nome/apelido, categoria, dependentes 8+, menores de 8, total, data/hora da confirmação, ações. Busca por nome/apelido, filtros de categoria/status, ordenação alfabética/cronológica. Mobile: linhas expansíveis ou cards. Pendências identificáveis sem integrar os totais.
**Único ícone de copiar** no cabeçalho da relação nominal, tooltip “Copiar relação de confirmados”. Copiar todos os titulares confirmados (independentemente de filtros/paginação), agrupados por sócios e convidados, ordem alfabética, texto simples numerado e total de titulares. Não copiar cards nem gerar CSV, Excel, PDF ou arquivos. Toast “Copiado para a área de transferência!” apenas após sucesso; tratar falha do clipboard.

Exemplo:
```
INIMIGOS DA BEBIDA — CONFIRMADOS
SÓCIOS
01. Luiz Alemão
02. Marcos Marcão
CONVIDADOS
01. Carlos Carlão
02. Ricardo Rick
Total de titulares confirmados: 4
```

### 6.3 Ações administrativas (diálogos/drawers)
Editar identidade/quantidades/classificação, cancelar/restaurar respeitando integridade, resolver conflitos. Gerenciar sócios: cadastrar/editar/inativar, buscar, importar lista em lote por texto ou arquivo estruturado (importação, não exportação), validar duplicidades. Pendências: mostrar candidatos, motivo, score, aprovar pessoa distinta, corrigir, vincular sócio, rejeitar ou atualizar registro existente; revalidar antes de aprovar. Identidade exatamente igual requer apelido diferenciador. Configurar evento/horário/prazo, abrir/encerrar RSVP; estado validado no servidor. Registrar auditoria. Não apagar histórico inadvertidamente; retenção definida pelo responsável.

### 6.4 Realtime
Carregar snapshot consistente do banco e assinar alterações autorizadas; após evento, reconsultar agregados/lista (debounce se útil), sem somar deltas repetidos; reconsultar na reconexão e tratar corrida entre assinatura e snapshot. Atualizar após criação, edição pública/admin, aprovação, cancelamento/restauração, reclassificação. Sem polling agressivo. Realtime autenticado não deve vazar dados administrativos ao público; garantir expiração/revogação efetiva (ver seção 7). Mostrar status real, não badge decorativo.

## 7. Autenticação dos 11 administradores — gratuita
Solução final: Supabase Auth com telefone + código de acesso individual entregue **manualmente** pelo organizador no WhatsApp. O código funciona como senha de alta entropia, NÃO é OTP, não é link mágico, não é enviado automaticamente e não depende de SMS. Não usar Twilio. Não deixar `/admin` aberto.

- Provisionar os 11 usuários por script server-side/CLI restrito usando `auth.admin.createUser({phone, password, phone_confirm: true})`, após verificar manualmente a titularidade dos números. Habilitar provedor de telefone; testar `signInWithPassword({phone,password})` sem envio SMS antes do deploy. Desabilitar signup público. Não chamar signInWithOtp. Usar telefones E.164 +55 e allowlist vinculada a auth.users.id.
- Gerar códigos aleatórios fortes (por exemplo, 16+ caracteres aleatórios de alfabeto seguro; não usar seis dígitos reutilizáveis), diferentes por admin. Entregar individualmente por WhatsApp, jamais em grupo. Não salvar códigos em tabelas, logs, repositório ou arquivos entregues. Script mostra código somente ao operador em ambiente seguro; revogar/rotacionar se perdido. Sem botão reenviar código automaticamente; orientar contato com organização.
- Login na própria `/admin`: telefone + código, mostrar/ocultar, entrar, loading e erro genérico. Não indicar se telefone está na lista. Rate limit por conta e origem; proteção contra brute force e CSRF. Sem cadastro público, e-mail ou senha escolhida pelo usuário.
- Persistir sessão por 15 dias (360h absolutas desde autenticação inicial), inclusive após fechar navegador/reiniciar aparelho com cookies preservados. Não estender prazo com refresh; JWT curto. Logout manual/revogação antes do prazo permitido. Após expiração, pedir novamente telefone e código; código pode ser rotacionado pelo organizador.
- Plano Free: implementar expiração absoluta no servidor com registro `admin_sessions` vinculado ao `session_id` autenticado do Supabase. Criar registro apenas no fluxo real de login, usando claims verificados e horário do servidor; nunca recriar sessão expirada com refresh ou token existente. Validar sessão, admin ativo e autorização em toda API, RPC e RLS. Não confiar só em middleware, localStorage ou timestamp do cliente. Revogar sessões ao inativar admin/rotacionar código. Manter registro expirado/revogado para impedir reativação indevida.
- Realtime: usar canal privado ou Postgres Changes com RLS; verificar efetivamente expiração/revogação também para conexões existentes (sem depender apenas de UI ou checagem inicial do canal). Preferir sinais de invalidação sem dados pessoais quando possível, e buscar dados por API com validação de sessão a cada chamada. Se um canal não puder garantir revogação imediata, não transmitir dados pessoais nele; desconectar no cliente e bloquear novas leituras/alterações no servidor. Documentar e testar limites de revogação de JWT já emitido.
- Se login por telefone/senha exigir configuração indisponível sem provedor pago, usar Supabase Auth com identificadores de e-mail internos únicos sem envio de e-mail, provisionados e confirmados manualmente, mapeando telefone para identificador no servidor; manter interface telefone+código e as mesmas garantias. Não usar e-mail de terceiros nem enviar mensagens. Validar fallback antes de produção. Não remover autenticação nem contratar serviço sem aprovação.

## 8. Modelo de dados proposto
UUIDs, FK, índices, constraints, UTC/timestamptz; exibir America/Sao_Paulo.

| Tabela | Campos principais |
|---|---|
| events | id, name, description, event_date, event_time nullable, address, latitude, longitude, rsvp_deadline nullable, rsvp_enabled, created_at, updated_at |
| members | id, first_name, nickname, normalized_identity, active, created_at, updated_at |
| rsvps | id, event_id, first_name, nickname, normalized_identity, member_id nullable, participant_type nullable, dependents_8_plus, dependents_under_8, device_id, idempotency_key, status, created_at, updated_at |
| rsvp_edit_credentials | id, rsvp_id, token_hash ou referência de sessão de edição, expires_at, revoked_at |
| duplicate_reviews | id, rsvp_id ou referência segura da solicitação, matched_rsvp_id, matched_member_id, similarity_score, detection_reason, status, reviewed_by, reviewed_at, created_at |
| admins | user_id (auth.users), phone (E.164 unique), name, active, last_login_at, created_at |
| admin_sessions | session_id, user_id, authenticated_at, expires_at, revoked_at |
| audit_logs | id, event_id, actor_type, admin_id nullable, action, entity_type, entity_id, previous_value, new_value, created_at |

Enum participant_type: member/guest; status: pending_review/confirmed/cancelled/rejected. Confirmado exige classificação válida; member exige member_id, guest exige null. Pendentes podem ter classificação null. Unicidade de sócio ativo no cadastro. Para duplicata exata não inserir segundo RSVP ativo: guardar solicitação de revisão separada quando necessário; ajustar FK de duplicate_reviews para suportar caso. Imagens estáticas por padrão; tabela event_photos opcional se edição dinâmica requerida. Definir migrations, grants mínimos, RLS, funções transacionais com search_path seguro e permissões explícitas. Não armazenar credenciais brutas.

## 9. Cálculos
Somente status confirmed. S=contagem member; C=contagem guest; DS/DC=soma dependents_8_plus por tipo; MS/MC=soma dependents_under_8 por tipo.
- Total geral = S+C+DS+DC+MS+MC.
- Confirmações = S+C.
- 8+ = S+C+DS+DC.
- Menores de 8 = MS+MC.
- Vinculados aos sócios = S+DS+MS.
- Vinculados aos convidados = C+DC+MC.
- Cards sócios e convidados contam titulares, não famílias. Agregar no banco em consulta/função consistente; não armazenar totais redundantes.

## 10. Segurança, privacidade e qualidade
RLS deny-by-default, público sem SELECT em membros/RSVPs/admin/auditoria, sem acesso a dados de terceiros. API pública com validação Zod server-side, transação, idempotência e rate limit; proteção XSS, SQL injection, CSRF, abuso. Chaves secretas somente no servidor. Validar auth/admin/session em cada ação privilegiada; service role não substitui autorização. Auditoria sem segredos. Coletar mínimo necessário; informar finalidade e armazenamento local; correção/exclusão mediante organização. Definir retenção e limpeza manual, sem exclusão automática na data do evento. Acessibilidade: teclado, foco, contraste, labels, feedback, reduced motion, touch targets, sem overflow mobile. Testar em navegadores modernos.

## 11. Critérios de aceite
| ID | Cenário e resultado |
|---|---|
| 01 | Nova confirmação sem suspeita entre RSVPs => convidado, inclusive quando consta no cadastro de sócios. Administrador pode marcar Sócio ou Convidado sem lista prévia. Suspeita entre RSVPs => pendente. |
| 02 | Zero acompanhantes => total 1; números negativos/fracionários/fora do limite rejeitados |
| 03 | Maiúsculas, acentos e espaços não criam duplicatas |
| 04 | Erros de grafia relevantes, inclusive transposição, sinalizados; nomes distintos podem ser aprovados |
| 05 | Mesmo nome, outro navegador => sem novo RSVP; mesmo navegador e nome distinto => permitido |
| 06 | Cookie/localStorage apagados isoladamente => recuperar device ID quando possível; sem token seguro, sem edição |
| 07 | Duplo clique, retry e concorrência => um único RSVP válido |
| 08 | Edição autorizada das quantidades atualiza mesmo ID e dashboard; nome de terceiro/UUID sozinho não autoriza |
| 09 | Edição pública de identidade/classificação/status ou após fechamento => rejeitada |
| 10 | Pendente/cancelado/rejeitado não conta; aprovação/restauração/reclassificação recalcula corretamente |
| 11 | Seis categorias somam total; indicadores complementares corretos (incluindo zero) |
| 12 | Copiar lista completa confirmada agrupada/ordenada, mesmo com filtros; toast só após sucesso; sem exportações |
| 13 | Realtime atualiza em outra sessão; reconexão corrige snapshot; status reflete conexão real |
| 14 | Anônimo e usuário sem allowlist não leem/alteram dados administrativos |
| 15 | Todos os 11 admins provisionáveis sem SMS/WhatsApp API; login válido e inválido testados; sem cadastro público |
| 16 | Sessão sobrevive fechamento/reabertura; refresh não reinicia 15 dias; expiração absoluta bloqueia APIs/RLS e dados Realtime |
| 17 | Admin inativado/revogado não recebe novos dados nem consegue alterar registros; testar conexão já aberta |
| 18 | Rate limit, CSRF, segredo server-only e ausência de credenciais em logs/repo |
| 19 | Carrossel usa fotos reais e logo original; links Maps/Waze corretos; mobile/desktop acessíveis |
| 20 | Apenas duas telas principais; edição e sucesso no RSVP; login e modais no admin |
| 21 | Evento em 19/12/2026; não desativar aplicação nessa data; fechamento RSVP manual/prazo configurável |
| 22 | Deploy somente em planos gratuitos; nenhuma integração de mensagens paga; documentar quotas e pausa |

## 12. Implementação e entrega
1. Fundação: projeto, migrations, RLS, seeds fictícios de teste, provisionamento admin e sessão.
2. RSVP: assets, Hero, formulário, localização, estados e edição.
3. Regras: classificação, normalização/fuzzy, revisão, transações, device ID e token.
4. Dashboard: cards, barras, lista, copy, diálogos e Realtime.
5. Testes: unitários, integração Postgres/Supabase, concorrência, E2E, segurança, acessibilidade e responsividade. Deploy gratuito e smoke tests.

Entregar código-fonte, migrations, scripts de provisionamento seguros, `.env.example`, README, relatório dos testes e limitações. Não incluir credenciais. Codex pode decidir detalhes técnicos sem alterar escopo. Não afirmar PASS sem executar. Se não houver acesso a serviços ou assets, implementar localmente, marcar testes externos como não executados e documentar passos exatos.

## 13. Entradas pendentes do responsável
Logo original (cópia recebida incluída se disponível), fotos reais do sítio, lista de sócios, telefones dos 11 admins (fornecer por canal seguro), horário, eventual prazo de confirmação, acesso Vercel/Supabase e design Stitch. Nome de exibição sugerido: Encontro Inimigos da Bebida, ajustável. Não inventar dados reais.

## 14. Referências técnicas verificadas em 08/12/2026
- https://supabase.com/docs/reference/javascript/auth-admin-createuser
- https://supabase.com/docs/reference/javascript/auth-signinwithpassword
- https://supabase.com/docs/guides/auth/passwords
- https://supabase.com/docs/guides/auth/sessions
- https://supabase.com/docs/guides/platform/free-project-pausing
- https://supabase.com/pricing
- https://vercel.com/docs/plans/hobby
- https://vercel.com/docs/limits/fair-use-guidelines
