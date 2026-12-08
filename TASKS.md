# Implementação e aceite

Fonte de regras e resultados esperados: [PRD, §11](01_PRD_RSVP.md#11-critérios-de-aceite). A ordem abaixo permite testar o banco antes da interface e repetir as verificações ao integrar os componentes.

## 1. Fundação e segurança

- [x] Scaffold e migrations com identidade, classificação, integridade, auditoria e sessão. Aceite 01–05, 07–11, 14, 16–18, 21. Migrations aplicadas e integração local executada.
- [x] Auth, provisionamento, revogação e API. Gate local: lint, tipos, contas fictícias pelo fluxo interno, concorrência, expiração e revogação com socket aberto. O login nativo depende da configuração hospedada.

## 2. Experiência pública e painel

- [ ] RSVP, armazenamento, carrossel e mapas. Aceite 02, 05–09, 19–21.
- [ ] Indicadores, relação e modais, revisão, cópia e Realtime. Aceite 10–13, 17, 20–21. Gate: unitários, build e Playwright desktop/mobile.

## 3. Validação e operação

- [ ] Matriz 01–22, smoke, configuração gratuita e instruções ao organizador. Gate: repetir suíte e registrar resultados reais.
- [ ] Produção e aceite externo. A exportação do Stitch e as fotos foram fornecidas e integradas. Pendências: autorização no Vercel, confirmação de Supabase Free e da visibilidade do repositório, lista oficial, telefones via canal seguro e política de retenção. Horário e prazo podem ficar em branco.
