# Implementação e aceite

Fonte de regras e resultados esperados: [PRD, §11](01_PRD_RSVP.md#11-critérios-de-aceite). A ordem abaixo permite testar o banco antes da interface e repetir as verificações ao integrar os componentes.

## 1. Fundação e segurança

- [ ] Scaffold e migrations com identidade, classificação, integridade, auditoria e sessão. Aceite 01–05, 07–11, 14, 16–18, 21.
- [ ] Auth, provisionamento, revogação e API. Aceite 14–18. Gate: lint, tipos e integração SQL com papéis, concorrência e expiração.

## 2. Experiência pública e painel

- [ ] RSVP, armazenamento, carrossel e mapas. Aceite 02, 05–09, 19–21.
- [ ] Indicadores, relação e modais, revisão, cópia e Realtime. Aceite 10–13, 17, 20–21. Gate: unitários, build e Playwright desktop/mobile.

## 3. Validação e operação

- [ ] Matriz 01–22, smoke, configuração gratuita e instruções ao organizador. Gate: repetir suíte e registrar resultados reais.
- [ ] Produção e aceite externo. Dependências: fotos reais e exportação Stitch, lista de sócios, telefones via canal seguro, acesso aos projetos gratuitos e orientação de retenção. Horário e prazo podem ficar em branco.
