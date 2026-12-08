import { randomBytes, randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { Pool } from "pg";

export const event = "38bb0f48-09ca-45b1-a8cb-ad19d4723bbb";
const dbUrl = process.env.TEST_DATABASE_URL;
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const role = process.env.SUPABASE_SERVICE_ROLE_KEY;
export function localFixtures() {
  if (!dbUrl || !/^postgres(?:ql)?:\/\/[^/]+@(?:127\.0\.0\.1|localhost):54622\/postgres$/.test(dbUrl)
    || !url || !/^http:\/\/(?:127\.0\.0\.1|localhost):54621$/.test(url) || !role || !key) {
    throw new Error("Aponte os testes à instância descartável local nas portas 54621/54622.");
  }
  return { pool: new Pool({ connectionString: dbUrl }), service: makeClient(role) };
}
export function makeClient(serverKey = key, access) {
  return createClient(url, serverKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: access ? { headers: { Authorization: "Bearer " + access } } : undefined,
  });
}
export async function rpc(client, name, params = {}) {
  const { data, error } = await client.rpc(name, params);
  if (error) throw new Error(name + ": " + error.code + " " + error.message);
  return data;
}
export async function clearEvent(pool) {
  await pool.query(`
    truncate public.rsvp_edit_credentials, public.rsvp_requests, public.duplicate_reviews, public.audit_logs,
      public.rsvps, public.members, public.rate_limits;
    update public.events set event_date='2026-12-19',event_time=null,rsvp_deadline=null,rsvp_enabled=true,companion_limit=12,
      name='Encontro Inimigos da Bebida';
  `);
}
export async function fixtureAdmin(service, pool, { internal = false, allowed = true } = {}) {
  const local = randomUUID().replace(/\D/g, "").padEnd(9, "0").slice(0,9);
  const phone = "+55009" + local.slice(0,8);
  const code = randomBytes(20).toString("base64url");
  const email = internal ? randomUUID() + "@admins.invalid" : null;
  const { data, error } = await service.auth.admin.createUser(email ? { email, password: code, email_confirm: true } :
    { phone, password: code, phone_confirm: true });
  if (error || !data.user) throw new Error("Fixture: Auth não criou a conta (" + (error?.code ?? "sem usuário") + ")");
  const userId = data.user.id;
  if (allowed) await rpc(service,"manage_admin", { p_user: userId, p_phone: phone, p_name: "Admin fictício", p_email: email, p_active: true });
  const login = () => makeClient().auth.signInWithPassword(email ? { email, password: code } : { phone, password: code });
  const cleanup = async () => {
    await pool.query("delete from public.admin_sessions where user_id=$1", [userId]);
    await pool.query("delete from public.admins where user_id=$1", [userId]);
    await service.auth.admin.deleteUser(userId);
  };
  return { userId, phone, email, code, login, cleanup };
}
