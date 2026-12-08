# Google Stitch — prompt consolidado

Copy the instructions below into Google Stitch and attach the original logo and real venue photos. All UI copy must be Brazilian Portuguese.

---

Design a high-fidelity responsive web application named **Inimigos da Bebida — RSVP**, for a private countryside gathering in Itaguaí, Rio de Janeiro, on **19/12/2026**. Codex will implement the designs in Next.js, Tailwind CSS, shadcn/ui and Lucide.

## Constraints
Exactly two main screens: `/` public RSVP and `/admin` administrative dashboard, including its unauthenticated state. No navigation tabs, sidebars, separate success/confirmation pages or management pages. Use dialogs/drawers for administration. Desktop 1440px and mobile 390px for both. All visible copy in pt-BR. Production-ready, accessible components and mobile-first layouts.

## Brand
Use the supplied original Inimigos da Bebida — Ilha do Governador logo unchanged. Use only the supplied real venue photos in the Hero carousel; no AI-generated venue photos. Extract warm orange, dark and neutral tones from the logo. Public page: welcoming, festive, relaxed; admin: clean and practical. Subtle borders, restrained shadows, consistent corners, readable typography, large touch targets, contrast and clear focus states.

## Screen 1 — Public RSVP
Simple header with logo; immersive real-photo Hero carousel with previous/next arrows, dots, mobile swipe, pause autoplay and reduced-motion support. Display “Nosso encontro está chegando!”, “19 de dezembro de 2026” and a time placeholder only if necessary (time not yet supplied). Supporting copy “Confirme sua presença e venha curtir esse dia com a gente.” CTA “Confirmar presença” scrolls to form.

Form title “Confirme sua presença”; helper “Informe seu nome e quantas pessoas irão com você.” Exactly four fields: “Primeiro nome”, “Apelido”, “Acompanhantes de 8 anos ou mais”, “Acompanhantes menores de 8 anos”. Two text fields and two large +/- counters starting at 0. Helpers “Não inclua você nesta quantidade.” and “Crianças de até 7 anos.” Summary “Total de pessoas — Incluindo você” = 1 + counters. Submit “Confirmar presença”. No membership selector, email, phone, surname, account creation or companion names. Backend determines membership.

Design inline states within the same page: initial, validation error, loading, network error/retry, pending review, existing confirmation, closed RSVP, success and edit. Success panel “Presença confirmada!” with name/nickname, both quantities and total. Action “Editar minha confirmação” makes quantity controls editable, name/nickname read-only. “Salvar alterações” and “Cancelar edição”; toast “Confirmação atualizada com sucesso!”. Add discreet action “Confirmar outra pessoa” for shared devices and a selector of confirmations already authorized on this browser when needed. If the same identity is registered but editing authorization is unavailable, show generic existing-confirmation message and advise contacting the organizer. Do not reveal third-party data. After closing RSVP, disable public edits.

Location section “Como chegar”: Estrada do Mazomba, nº 1490, esquina com a Rua Safira, Itaguaí – RJ. Independent buttons Google Maps and Waze:
- https://www.google.com/maps?q=-22.852596282958984,-43.827816009521484&z=17&hl=en
- https://waze.com/ul?ll=-22.852596282958984,-43.827816009521484&navigate=yes

Discreet footer with brand and short privacy/essential browser storage information.

## Screen 2 — Administrative dashboard (preserve approved previous layout)
Unauthenticated state within `/admin`: logo, “Área administrativa”, “Acesso exclusivo à organização”, Brazilian phone field with +55, “Código de acesso” masked field with show/hide, button “Acessar painel”, helper “Use o código individual recebido da organização pelo WhatsApp.” Codes are manually delivered reusable strong credentials, NOT OTP. No SMS, automated send, countdown, resend, signup or email field. Generic invalid credentials error and session expired state. Session lasts 15 days. Access assistance: contact organizer.

Authenticated header: logo, “Inimigos da Bebida”, “Acompanhamento de confirmações”, real connection status “Ao vivo” / “Reconectando” / “Offline”, actions menu and “Sair”.

Main wide KPI: “Total de participantes” **112**, “46 confirmações registradas”. Three primary KPI cards: Sócios 28 (blue), Convidados 18 (orange), Menores de 8 anos 19 (purple).

“Distribuição por categoria”: six horizontal proportional bars, labels and values:
- Sócios 28
- Convidados 18
- Dependentes de sócios 32
- Dependentes de convidados 15
- Menores de 8 anos de sócios 12
- Menores de 8 anos de convidados 7

Four complementary indicators: Pessoas de 8 anos ou mais 93; Pessoas menores de 8 anos 19; Total vinculado aos sócios 72; Total vinculado aos convidados 40.

“Relação de confirmados”: one clipboard-copy icon in section header only, tooltip “Copiar relação de confirmados”; feedback toast. Copies all confirmed titular names grouped by membership, alphabetical; no export/download, no KPI copy. Search “Buscar por nome ou apelido”, classification/status filters, sort, table columns Nome / apelido, Categoria, Dependentes 8+, Menores de 8, Total, Confirmação, Ações. Mobile compact cards or expandable rows. Three-dot row action menu. Sample rows (illustrative only): Luiz Alemão | Sócio | 2 | 1 | 4; Carlos Carlão | Convidado | 1 | 1 | 3; Marcos Marcão | Sócio | 1 | 0 | 2; Ricardo Rick | Convidado | 0 | 0 | 1.

Show actionable “Possíveis duplicidades pendentes” indicator. Dialogs/drawers: Editar confirmação, Cancelar/restaurar confirmação, Gerenciar sócios, Importar lista de sócios, Revisar possíveis duplicidades, Configurar evento, Abrir/encerrar confirmações. Include loading, empty, error, confirmation and success states. Pending reviews do not count in official KPIs. Avoid decorative charts, pie charts and generic SaaS sidebars.

## Deliverables
Four main frames: RSVP desktop/mobile, dashboard desktop/mobile; reusable inline states and overlay components for both screens, including login. Provide component styles, responsive behavior, accessible interactions and implementation-ready handoff. Use real attached assets; do not invent event time, names or location imagery. Do not introduce additional routes or tabs.
