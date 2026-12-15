import { createClient } from '@supabase/supabase-js';
import { createLocalSupabaseClient } from './localDb';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || '';
const envKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim() || '';

function parseSupabaseOrigin(url: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.replace(/^['"]|['"]$/g, ''));
    if (parsed.protocol !== 'https:') return null;
    if (!/^[a-z0-9-]+\.supabase\.(co|in|net)$/i.test(parsed.hostname)) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

const cleanUrl = parseSupabaseOrigin(rawUrl);

export const isSupabaseConfigured = Boolean(
  cleanUrl && envKey && !envKey.includes('MY_SUPABASE')
);

export const envProblem: string | null = (() => {
  if (!rawUrl || !envKey) {
    return 'No se encontró VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env.';
  }
  if (!cleanUrl) {
    return 'VITE_SUPABASE_URL no parece una dirección válida de Supabase.';
  }
  return null;
})();

export const supabase: any = isSupabaseConfigured
  ? createClient(cleanUrl!, envKey)
  : createLocalSupabaseClient();
