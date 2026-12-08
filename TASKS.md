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
- [x] Provisionamento em produção. Consulta de 08/12/2026 confirmou 11 administradores ativos.
- [x] Revisar a classificação conforme decisão da organização. Novos RSVPs entram como convidados, o painel pode marcar Sócio sem lista prévia e a revisão de duplicidades continua entre confirmações. Lint, TypeScript, 8 testes unitários, integração de banco e 6 cenários Playwright desktop/mobile aprovados.
- [x] Abrir as confirmações em produção. A abertura foi auditada e verificada na API e no formulário em tela mobile. A classificação de sócio é feita exclusivamente na confirmação pelo painel, sem lista prévia.
- [x] Atualizar o título principal do hero para “Festa de Fim de Ano do Inimigos da Bebida”. Validado em desktop e mobile com Playwright.
- [ ] Definir a política de retenção com a organização.
