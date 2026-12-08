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
- [x] Publicação gratuita e smoke de produção. Código no GitHub, quatro migrations no Supabase e aplicação servida por Vercel Hobby. RSVP fechado, login por telefone e código, API protegida, Realtime e logout testados no endereço público. [Produção](https://rsvp-inimigos.vercel.app)
- [x] Cadastro em lote por arquivo local. Lint, TypeScript e 8 testes Vitest aprovados. Smoke no Supabase local cadastrou duas contas fictícias e confirmou que repetir o arquivo preserva as contas existentes. O arquivo nominal fica fora do Git e dos deploys.
- [ ] Abertura pela organização. Provisionar os 11 administradores com nome e telefone, importar a lista oficial e definir a retenção. Depois, habilitar **Aceitar confirmações** no painel. Horário e prazo podem ficar em branco.
