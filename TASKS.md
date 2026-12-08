# Implementação e aceite

Fonte de regras e resultados esperados: [PRD, §11](01_PRD_RSVP.md#11-critérios-de-aceite). A ordem abaixo permite testar o banco antes da interface e repetir as verificações ao integrar os componentes.

## 1. Fundação e segurança

- [x] Scaffold e migrations com identidade, classificação, integridade, auditoria e sessão. Aceite 01–05, 07–11, 14, 16–18, 21. Migrations aplicadas e integração local executada.
- [x] Auth, provisionamento, revogação e API. Gate local: lint, tipos, contas fictícias pelo fluxo interno, concorrência, expiração e revogação com socket aberto. O login nativo depende da configuração hospedada.

## 2. Experiência pública e painel

- [x] RSVP, armazenamento, carrossel e mapas. Validação no navegador de 1440/390 px e inspeção visual do material gerado.
- [x] Indicadores, relação e modais, revisão, cópia e Realtime. Gate concluído com Vitest, build e Playwright desktop/mobile.

## 3. Validação e operação

- [x] Matriz 01–22, smoke local, documentação de operação gratuita e verificação independente. Correções e evidências em [TESTES.md](TESTES.md).
- [ ] Produção e aceite externo. Código enviado ao GitHub e quatro migrations aplicadas ao Supabase. Login nativo sem SMS, JWT de 300 s e bloqueio de leituras anônimas confirmados em produção. Projeto Vercel Hobby vinculado e preset Next.js configurado. Pendências: duas variáveis privadas da Vercel, deploy e smoke HTTP, lista oficial, telefones por canal seguro e política de retenção. Horário e prazo podem ficar em branco.
