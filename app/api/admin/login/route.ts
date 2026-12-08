import { loginInput } from "@/lib/domain";
import { setTimeout as wait } from "node:timers/promises";
import { client, endpoint, HttpError, privileged, rateLimit, readJson, response, setCookie, source, uid } from "@/lib/server";

const invalid = () => new HttpError(401, "Telefone ou código inválido. Se precisar, fale com a organização.");

export const POST = endpoint(async (req) => {
  const { phone, code } = await readJson(req, loginInput);
  await rateLimit("login_origin", source(req), 50, 900);
  await rateLimit("login_account", phone, 8, 900);
  const started = performance.now();
  const rejectLogin = async (): Promise<never> => {
    await wait(Math.max(0, 500 - (performance.now() - started)));
    throw invalid();
  };
  const db = privileged();
  const auth = client().auth;
  const lookup = await db.rpc("find_admin", { p_phone: phone });
  if (lookup.error) throw new HttpError(503, "Acesso temporariamente indisponível.");
  const admin = lookup.data as { user_id: string; login_email: string | null; credential_version: string } | null;
  // Sempre passa pelo Auth, inclusive para telefones ausentes da allowlist.
  const signIn = await auth.signInWithPassword(admin?.login_email ? { email: admin.login_email, password: code } : { phone, password: code });
  const session = signIn.data.session;
  if (!admin || signIn.error || !session || session.user.id !== admin.user_id) return rejectLogin();
  const verified = await auth.getClaims(session.access_token);
  const claims = verified.data?.claims;
  const sessionId = uid.safeParse(claims?.session_id);
  if (verified.error || claims?.sub !== admin.user_id || !sessionId.success) return rejectLogin();
  const opened = await db.rpc("open_admin_session", { p_user: admin.user_id, p_session: sessionId.data, p_version: admin.credential_version });
  if (opened.error) return rejectLogin();
  const remaining = Math.ceil((Date.parse(opened.data as string) - Date.now()) / 1000);
  const result = response({ ok: true });
  setCookie(result, req, "admin_access", session.access_token, remaining);
  setCookie(result, req, "admin_refresh", session.refresh_token, remaining);
  return result;
});
