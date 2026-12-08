import type { Session } from "@supabase/supabase-js";
import type { NextRequest, NextResponse } from "next/server";
import { adminAction, eventId } from "@/lib/domain";
import { client, cookie, dbError, endpoint, HttpError, lifetime, privileged, readJson, response, setCookie } from "@/lib/server";

function shouldRefresh(access?: string) {
  try {
    const exp = JSON.parse(Buffer.from(access?.split(".")[1] || "", "base64url").toString()).exp;
    return typeof exp !== "number" || exp * 1000 < Date.now() + 45_000;
  } catch { return true; }
}

function clear(result: NextResponse, req: NextRequest) {
  setCookie(result, req, "admin_access", "", 0);
  setCookie(result, req, "admin_refresh", "", 0);
  return result;
}

async function authenticated(req: NextRequest) {
  let access = cookie(req, "admin_access");
  const refresh = cookie(req, "admin_refresh");
  let rotated: Session | null = null;
  if (!refresh) return null;
  if (shouldRefresh(access)) {
    const renewed = await client().auth.refreshSession({ refresh_token: refresh });
    if (!renewed.data.session) {
      if (renewed.error && (renewed.error.status === 0 || (renewed.error.status ?? 0) >= 500)) {
        throw new HttpError(503, "Acesso temporariamente indisponível.");
      }
      return null;
    }
    rotated = renewed.data.session;
    access = rotated.access_token;
  }
  if (!access) return null;
  const db = client(access);
  const session = await db.rpc("admin_session");
  if (session.error) {
    if (session.error.code === "42501" || session.error.code === "PGRST301" || session.error.code === "PGRST303") return null;
    dbError(session.error);
  }
  const expiresAt = session.data as string;
  return {
    db, access, expiresAt,
    reply(payload: unknown) {
      const result = response(payload);
      if (rotated) {
        const remaining = Math.max(0, Math.min(lifetime, Math.ceil((Date.parse(expiresAt) - Date.now()) / 1000)));
        setCookie(result, req, "admin_access", rotated.access_token, remaining);
        setCookie(result, req, "admin_refresh", rotated.refresh_token, remaining);
      }
      return result;
    },
  };
}

function expired(req: NextRequest) {
  return clear(response({ error: "Entre com seu telefone e código de acesso." }, 401), req);
}

export const GET = endpoint(async (req) => {
  const auth = await authenticated(req);
  if (!auth) return expired(req);
  const snapshot = await auth.db.rpc("dashboard", { p_event: eventId });
  if (snapshot.error?.code === "42501") return expired(req);
  if (snapshot.error) dbError(snapshot.error);
  return auth.reply({ snapshot: snapshot.data, realtime_token: auth.access, expires_at: auth.expiresAt });
});

export const POST = endpoint(async (req) => {
  const input = await readJson(req, adminAction);
  const auth = await authenticated(req);
  if (!auth) return expired(req);
  if (input.action === "logout") {
    const revoked = await auth.db.rpc("close_admin_session");
    if (revoked.error?.code === "42501") return expired(req);
    if (revoked.error) dbError(revoked.error);
    await privileged().auth.admin.signOut(auth.access, "local");
    return clear(response({ ok: true }), req);
  }
  const write = await auth.db.rpc("change_dashboard", { p_event: eventId, p_action: input.action, p: input.data });
  if (write.error?.code === "42501") return expired(req);
  if (write.error) dbError(write.error);
  return auth.reply({ ok: true, review_required: write.data === "review_required" });
});
