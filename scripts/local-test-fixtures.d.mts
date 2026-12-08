type LocalPool = {
  query(text: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
  end(): Promise<void>;
};
type Supabase = import("@supabase/supabase-js").SupabaseClient;
export const event: string;
export function localFixtures(): { pool: LocalPool; service: Supabase };
export function clearEvent(pool: LocalPool): Promise<void>;
export function fixtureAdmin(service: Supabase, pool: LocalPool, options?: { internal?: boolean; allowed?: boolean }): Promise<{
  userId: string; phone: string; email: string | null; code: string; cleanup(): Promise<void>;
}>;
