import { randomBytes, randomUUID } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { createClient } from "@supabase/supabase-js";

const [mode, provider] = process.argv.slice(2);
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const publishable = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const options = {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(20_000) }) },
};

async function run() {
  if (!process.stdin.isTTY || !process.stdout.isTTY || !url || !key || !publishable || !["provisionar","rotacionar","revogar"].includes(mode)) {
    throw new Error("Use terminal privado e configure o ambiente. npm run admins -- provisionar|rotacionar|revogar [telefone|interno]");
  }
  if (mode === "provisionar" && !["telefone", "interno"].includes(provider)) throw new Error("Informe telefone ou interno.");
  const db = createClient(url, key, options);
  const auth = createClient(url, publishable, options).auth;
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  let rotation;
  try {
    const phone = (await terminal.question("Telefone verificado (+55, apenas dígitos após o +): ")).trim();
    if (!/^\+55\d{10,11}$/.test(phone)) throw new Error("Telefone fora do formato E.164.");
    if ((await terminal.question("Digite CONFIRMAR para executar no projeto configurado: ")).trim() !== "CONFIRMAR") return;

    const name = mode === "revogar" ? "" : (await terminal.question("Nome para a organização: ")).trim();
    if (mode !== "revogar" && !name) throw new Error("Informe o nome.");
    const code = randomBytes(20).toString("base64url");
    const lookup = await db.rpc("find_admin_for_operator", { p_phone: phone });
    if (lookup.error) throw new Error("Migrations administrativas indisponíveis.");
    let user = lookup.data;
    if (!user && mode !== "provisionar") throw new Error("Administrador não encontrado.");
    if (user && mode === "provisionar") throw new Error("Telefone já provisionado. Use rotacionar.");
    if (mode === "revogar") {
      const disabled = await db.rpc("manage_admin", { p_user: user.user_id, p_phone: phone, p_name: name, p_email: user.login_email, p_active: false });
      if (disabled.error) throw new Error("Não foi possível revogar o acesso.");
      console.log("Acesso revogado.");
      return;
    }
    if (mode === "rotacionar") {
      const started = await db.rpc("begin_admin_rotation", { p_user: user.user_id, p_phone: phone });
      if (started.error) throw new Error("Não foi possível iniciar a rotação. Verifique se outra operação está em andamento.");
      rotation = { p_user: user.user_id, p_rotation: started.data };
      if ((await db.auth.admin.updateUserById(user.user_id, { password: code })).error) {
        throw new Error("Acesso revogado. Repita a rotação para definir um código novo.");
      }
    } else {
      const email = provider === "interno" ? randomUUID() + "@admins.invalid" : null;
      const created = await db.auth.admin.createUser(email
        ? { email, password: code, email_confirm: true }
        : { phone, password: code, phone_confirm: true });
      if (created.error || !created.data.user) throw new Error("Auth não criou a conta. Confira o provedor e usuários existentes.");
      user = { user_id: created.data.user.id, login_email: email };
    }
    const check = await auth.signInWithPassword(user.login_email ? { email: user.login_email, password: code } : { phone, password: code });
    if (check.error || check.data.user?.id !== user.user_id || !check.data.session) {
      if (mode === "provisionar") await db.auth.admin.deleteUser(user.user_id);
      throw new Error("Login de teste falhou. Verifique as opções do Auth. O fluxo interno pode ser usado conforme o PRD.");
    }
    await db.auth.admin.signOut(check.data.session.access_token, "local");
    if (rotation) {
      const finished = await db.rpc("finish_admin_rotation", { ...rotation, p_activate: true, p_name: name });
      if (finished.error || !finished.data) throw new Error("A rotação perdeu a autorização. O código não será exibido.");
      rotation = undefined;
    } else {
      const allowed = await db.rpc("manage_admin", { p_user: user.user_id, p_phone: phone, p_name: name, p_email: user.login_email, p_active: true });
      if (allowed.error) {
        await db.auth.admin.deleteUser(user.user_id);
        throw new Error("Não foi possível autorizar a conta.");
      }
    }
    console.log("Código individual para entrega privada:");
    console.log(code);
  } finally {
    if (rotation) await db.rpc("finish_admin_rotation", { ...rotation, p_activate: false, p_name: "" });
    terminal.close();
  }
}

run().catch((error) => { console.error(error.message); process.exitCode = 1; });
