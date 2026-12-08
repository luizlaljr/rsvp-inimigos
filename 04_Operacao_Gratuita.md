# Operação gratuita e autenticação — decisão final

Evento: 19/12/2026. Administradores: 11. Teto de infraestrutura: R$ 0.

## Serviços
| Serviço | Escolha |
|---|---|
| Vercel | Hobby, uso pessoal/não comercial, subdomínio vercel.app |
| Supabase | Free, banco, Auth, Realtime |
| Imagens | Assets estáticos otimizados, Storage Free opcional |
| Mensagens | WhatsApp manual pelo organizador |
| Twilio/SMS/WhatsApp API | Não usar |

Não existe prazo fixo de 30 dias para os planos Free/Hobby. Supabase pode pausar projeto com baixa atividade em sete dias; retomar manualmente quando necessário e dentro das condições gratuitas. Monitorar limites, sem upgrades ou cobranças automáticas. Não desativar em 19/12. Fechamento do RSVP independente da hospedagem. Se a gratuidade deixar de ser viável, suspender sem gerar despesas. O custo zero é uma meta condicionada às quotas/condições, não garantia de gratuidade perpétua.

## Login gratuito
Provisionar 11 usuários previamente com telefone confirmado manualmente e credencial aleatória forte individual usando Supabase Auth. Enviar cada código em mensagem privada de WhatsApp. O código é uma senha gerada, não OTP, não há mensagem automatizada. Login por telefone + código; sessão persistente de 15 dias absolutos. Após expiração, novo login; revogar/rotacionar em caso de perda. Se o fluxo por telefone sem SMS não funcionar na configuração real, usar fallback por identificador interno provisionado sem envio de mensagens (ver PRD). Não abrir admin ao público.

## Checklist
- [ ] Confirmar projeto Supabase Free e Vercel Hobby; sem add-ons pagos.
- [ ] Fornecer logo original e fotografias reais, data confirmada, horário e prazo se desejado.
- [ ] Fornecer lista de sócios e os 11 telefones via canal seguro.
- [ ] Validar design no Stitch e enviar ao Codex.
- [ ] Testar login sem SMS em ambiente real e provisionar 11 admins.
- [ ] Distribuir códigos individualmente; não compartilhar em grupo.
- [ ] Testar duplicidades, edição pública, indicadores e cópia de lista.
- [ ] Validar deploy e quotas; encerrar RSVP manualmente quando desejado.
- [ ] Definir retenção dos dados e restaurar projeto pausado se necessário.

## Documentação oficial
- https://supabase.com/docs/reference/javascript/auth-admin-createuser
- https://supabase.com/docs/reference/javascript/auth-signinwithpassword
- https://supabase.com/docs/guides/auth/sessions
- https://supabase.com/docs/guides/platform/free-project-pausing
- https://supabase.com/pricing
- https://vercel.com/docs/plans/hobby
