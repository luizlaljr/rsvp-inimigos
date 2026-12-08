export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export async function api<T>(path: string, payload?: unknown, signal?: AbortSignal): Promise<T> {
  const res = await fetch(path, { signal, cache: "no-store", ...(payload === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  }) });
  const value = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, value?.error || "Serviço temporariamente indisponível.");
  return value as T;
}
export const errorMessage = (error: unknown) => error instanceof ApiError
  ? error.message : "Falha de conexão. Tente novamente.";
