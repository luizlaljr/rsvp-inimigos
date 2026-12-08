# Prompt de execução — Codex

Implemente integralmente o sistema RSVP Inimigos da Bebida de acordo com `01_PRD_RSVP.md` (versão consolidada 2.0). O PRD prevalece sobre conversas e versões anteriores. Use os layouts exportados do Google Stitch e os assets reais fornecidos; `02_Prompt_Google_Stitch.md` documenta o design esperado.

## Regras inegociáveis
- Somente duas telas principais: `/` e `/admin`; estados, gestão e revisão em linha/modais/drawers.
- Evento 19/12/2026; NÃO desativar aplicação nessa data. Manter enquanto gratuito. Fechamento de RSVP configurável/manual.
- Custo de infraestrutura R$ 0: Vercel Hobby, Supabase Free, subdomínio vercel.app. Sem Twilio, SMS, WhatsApp API, serviços pagos ou upgrade. Não contratar nada.
- 11 administradores: telefone + credencial forte individual entregue manualmente pelo organizador no WhatsApp (não OTP). Supabase Auth, allowlist, sessão absoluta de 15 dias, renovação de JWT sem estender prazo. Implementar e testar provisioning gratuito e fallback descrito no PRD. Nunca deixar admin público.
- Identificação: primeiro nome + apelido, normalização e fuzzy matching com revisão; integridade transacional. Mesmo dispositivo e mesmo nome não duplica; pessoas distintas podem usar mesmo dispositivo. Device UUID e persistência local são sinais, não credenciais. Edição pública apenas das quantidades com token seguro. Nenhum cadastro duplicado por retry/concorrrência.
- Seis categorias exclusivas para registros/quantitativos; classificação pelo servidor e lista de sócios. Não contar pendências. Dashboard original: total, 3 cards, seis barras, quatro indicadores e relação nominal. Realtime consistente.
- Somente ícone de cópia da relação nominal confirmada, sem exportações.

## Procedimento
1. Inspecione repositório e assets disponíveis; preserve trabalho existente. Faça plano de execução e identifique pendências. Não invente fotos, horários, sócios ou telefones. Use seeds fictícios apenas em ambiente de teste.
2. Implemente migrations, grants/RLS, constraints e funções transacionais; testes de banco incluindo concorrência, fuzzy e segurança. Defina modelo e decisões no README.
3. Implemente autenticação administrativa, script local de provisionamento dos 11 admins e sessão absoluta. Teste acesso indevido, revogação e expiração inclusive Realtime. Não exponha service role, códigos, listas de telefones ou tokens. Use `.env.example` sem valores reais.
4. Implemente RSVP, carrossel, mapas, formulário, recuperação de edição, suporte a navegador compartilhado, estados e revisão de duplicidades.
5. Implemente painel conforme Stitch/PRD, consultas agregadas, Realtime/reconexão, modais, clipboard nominal, ações e auditoria.
6. Execute lint, typecheck, build, unitários, integração, E2E e smoke tests. Valide mobile/desktop e acessibilidade. Use matriz de critérios de aceite do PRD; reporte PASS/FAIL/NOT TESTED com evidências, sem declarar teste não executado como aprovado.
7. Com acessos fornecidos, configure Supabase Free e Vercel Hobby e publique. Confirme planos e quotas, sem upgrades. Se faltarem acessos, entregue implementação local e comandos exatos de deploy. Não publique credenciais ou dados reais em ambiente público de teste.

## Entregáveis
Código versionado, migrations, scripts de seed/teste e provisionamento, README operacional, `.env.example`, relatório de testes, URL de deploy se realmente publicada e orientações para o organizador: incluir sócios, distribuir códigos individualmente, fechar/reabrir RSVP, copiar lista, alterar registros, revogar acesso e restaurar projeto gratuito pausado. Documentar limitações de identificação física, duplicidade de acompanhantes anônimos e similaridade de nomes. Não acrescentar funcionalidades fora do PRD sem justificativa. Autonomia para detalhes técnicos, sem alterar regras de negócio nem gerar despesas.
