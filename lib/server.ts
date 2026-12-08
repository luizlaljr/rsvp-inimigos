import "server-only";

import { createHash, createHmac, randomBytes } from "node:crypto";
import { createClient, type PostgrestError } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

export const lifetime = 15 * 24 * 3600;
export const browserLifetime = 180 * 24 * 3600;
export const uid = z.uuid();

export function client(access?: string) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new HttpError(503, "Serviço temporariamente indisponível.");
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    global: access ? { headers: { Authorization: "Bearer " + access } } : undefined,
  });
}

export function privileged() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new HttpError(503, "Serviço temporariamente indisponível.");
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
}

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function response(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export function endpoint(handler: (req: NextRequest) => Promise<NextResponse>) {
  return async (req: NextRequest) => {
    try { return await handler(req); }
    catch (error) {
      if (error instanceof HttpError) return response({ error: error.message }, error.status);
      return response({ error: "Serviço temporariamente indisponível. Tente novamente." }, 503);
    }
  };
}

export function assertOrigin(req: NextRequest) {
  const expected = process.env.APP_ORIGIN || (process.env.NODE_ENV === "production" ? "" : req.nextUrl.origin);
  if (!expected || req.headers.get("origin") !== expected || req.headers.get("sec-fetch-site") === "cross-site"
      || !req.headers.get("content-type")?.match(/^application\/json(?:\s*;|$)/i)) {
    throw new HttpError(403, "Solicitação não autorizada.");
  }
}

export async function readJson<T>(request: NextRequest, schema: z.ZodType<T>): Promise<T> {
  assertOrigin(request);
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "Confira os dados informados.");
  const decoder = new TextDecoder();
  let bytes = 0;
  let raw = "";
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    bytes += chunk.value.length;
    if (bytes > 64_000) {
      await reader.cancel();
      throw new HttpError(413, "Dados em excesso.");
    }
    raw += decoder.decode(chunk.value, { stream: true });
  }
  let data: unknown;
  try { data = JSON.parse(raw + decoder.decode()); }
  catch { throw new HttpError(400, "Confira os dados informados."); }
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new HttpError(400, "Confira os dados informados.");
  return parsed.data;
}

export function cookie(req: NextRequest, name: string) {
  return req.cookies.get(cookieName(req, name))?.value;
}

function cookieName(req: NextRequest, name: string) {
  return (req.nextUrl.protocol === "https:" || process.env.APP_ORIGIN?.startsWith("https:") ? "__Host-" : "") + name;
}

export function setCookie(result: NextResponse, req: NextRequest, name: string, value: string, maxAge: number) {
  const key = cookieName(req, name);
  result.cookies.set(key, value, { secure: key.startsWith("__Host-"), httpOnly: true, sameSite: "lax", path: "/", maxAge });
}

export function newEditToken() { return randomBytes(32).toString("base64url"); }
export function editHash(token?: string) {
  return token && /^[\w-]{43}$/.test(token) ? createHash("sha256").update(token).digest("hex") : null;
}

export async function rateLimit(scope: string, subject: string, limit: number, seconds: number) {
  const secret = process.env.RATE_LIMIT_SECRET;
  if (!secret || secret.length < 32) throw new HttpError(503, "Serviço temporariamente indisponível.");
  const key = createHmac("sha256", secret).update(subject).digest("hex");
  const { data, error } = await privileged().rpc("hit_limit", { p_scope: scope, p_key: key, p_limit: limit, p_window: seconds });
  if (error) throw new HttpError(503, "Serviço temporariamente indisponível.");
  if (!data) throw new HttpError(429, "Muitas tentativas. Aguarde antes de tentar novamente.");
}

export function source(req: NextRequest) {
  // Vercel sobrescreve este cabeçalho. Outras instalações compartilham o balde local.
  return process.env.VERCEL ? req.headers.get("x-vercel-forwarded-for") || "unknown" : "local";
}

export function dbError(error: PostgrestError): never {
  if (error.code === "42501") throw new HttpError(403, "Acesso indisponível. Procure a organização.");
  if (error.code === "23505") throw new HttpError(409, "Já existe uma identidade ou vínculo ativo. Use um apelido diferenciador ou revise o registro.");
  if (error.code === "P0002") throw new HttpError(409, "O registro mudou. Atualize os dados e tente novamente.");
  if (["22023", "23514", "23502", "22P02", "23503"].includes(error.code)) {
    throw new HttpError(400, "Confira os campos, as quantidades e o vínculo selecionado.");
  }
  throw new HttpError(503, "Serviço temporariamente indisponível. Tente novamente.");
}
