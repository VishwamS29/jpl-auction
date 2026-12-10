import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isConfigured = Boolean(url && key);

// The anon key is public by design: the database only allows reads and
// the PIN-checked functions in supabase/schema.sql.
export const supabase = createClient(url || 'https://not-configured.supabase.co', key || 'not-configured', {
  auth: { persistSession: false },
});

/** Calls a database function and throws an Error whose message is the
 *  error code raised in SQL (e.g. "OVER_PURSE"). */
export async function rpc<T = unknown>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message || 'UNKNOWN');
  return data as T;
}
