# Diretrizes do RSVP

- Consulte `01_PRD_RSVP.md` para regras e aceite. Use `02_Prompt_Google_Stitch.md` para a interface, `03_Prompt_Codex.md` para a entrega e `04_Operacao_Gratuita.md` para operação. Preserve os artefatos originais.
- Mantenha `/` e `/admin` como as duas telas principais. Use pt-BR, priorize teclado e mobile e preserve o logo e as fotos aprovadas.
- Use Next.js, TypeScript, Tailwind, componentes shadcn/ui, Supabase e migrations SQL. Mantenha validação e autorização no servidor, regras transacionais no banco e segredos fora do cliente e do Git.
- Use dados fictícios nos testes. Confirme apenas em planos gratuitos. Credenciais dos admins são individuais e distribuídas manualmente pela organização.
- Atualize `TASKS.md` com evidência dos testes por fase e registre decisões técnicas no README. Identifique bloqueios e cenários ainda sem validação.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
