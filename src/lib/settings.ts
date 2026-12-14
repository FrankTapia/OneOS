import { supabase } from './supabase';
import { EXCHANGE_RATE, DEFAULT_IVA_RATE } from './format';

// Configuración general (tabla app_settings, una sola fila con id = 1).
export interface AppSettings {
  exchangeRate: number; // C$ por US$ 1
  ivaRate: number; // fracción: 0.15 = 15 %
  updatedAt: string | null;
  fromFallback: boolean; // true si no se pudo leer de la base de datos y se usan los valores de respaldo
}

// Responsables de ofertas (tabla offer_owners).
export interface OfferOwner {
  id: string;
  name: string;
  active: boolean;
}

export const FALLBACK_SETTINGS: AppSettings = {
  exchangeRate: EXCHANGE_RATE,
  ivaRate: DEFAULT_IVA_RATE,
  updatedAt: null,
  fromFallback: true,
};

// Respaldo mientras carga o si falla la lectura (la lista real se administra en Administración).
export const FALLBACK_OWNERS: OfferOwner[] = ['Iveth', 'Fran', 'Ale', 'Deborah', 'Ana'].map((name) => ({
  id: `respaldo-${name}`,
  name,
  active: true,
}));

export async function fetchSettings(): Promise<AppSettings | null> {
  const { data, error } = await supabase
    .from('app_settings')
    .select('exchange_rate, default_iva_rate, updated_at')
    .eq('id', 1)
    .maybeSingle();
  if (error || !data) return null;
  const exchangeRate = Number(data.exchange_rate);
  const ivaRate = Number(data.default_iva_rate);
  if (!(exchangeRate > 0) || !Number.isFinite(ivaRate)) return null;
  return { exchangeRate, ivaRate, updatedAt: data.updated_at as string, fromFallback: false };
}

export async function fetchOwners(): Promise<OfferOwner[] | null> {
  const { data, error } = await supabase.from('offer_owners').select('id, name, active').order('name');
  if (error || !data) return null;
  return data as OfferOwner[];
}

// ¿El usuario que inició sesión es administrador? (tabla user_roles)
export async function fetchIsAdmin(userId: string): Promise<boolean> {
  const { data, error } = await supabase.from('user_roles').select('role').eq('user_id', userId).maybeSingle();
  return !error && data?.role === 'admin';
}
