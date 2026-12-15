import { supabase } from './supabase';
import { EXCHANGE_RATE, DEFAULT_IVA_RATE } from './format';
import type { NormItem, ServiceItem, VoidReasonItem } from './types';

export interface AppSettings {
  exchangeRate: number;
  ivaRate: number;
  updatedAt: string | null;
  fromFallback: boolean;
}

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

export const FALLBACK_OWNERS: OfferOwner[] = ['Iveth', 'Fran', 'Ale', 'Deborah', 'Ana'].map((name) => ({
  id: `respaldo-${name}`,
  name,
  active: true,
}));

export const FALLBACK_VOID_REASONS: VoidReasonItem[] = [
  'Error de impresión',
  'Cancelada por cliente',
  'Error en datos fiscales',
].map((label, idx) => ({
  id: `respaldo-vr-${idx}`,
  label,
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

// Los responsables son los usuarios (user_roles) que tienen nombre. Los registros guardan ese nombre como texto.
export async function fetchOwners(): Promise<OfferOwner[] | null> {
  const { data, error } = await supabase.from('user_roles').select('user_id, full_name, active');
  if (error || !data) return null;
  return (data as { user_id: string; full_name: string | null; active: boolean | null }[])
    .filter((u) => u.full_name && u.full_name.trim())
    .map((u) => ({ id: u.user_id, name: (u.full_name as string).trim(), active: u.active !== false }))
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}

export async function fetchServices(): Promise<ServiceItem[] | null> {
  const { data, error } = await supabase
    .from('service_catalog')
    .select('id, name, active, category, sort_order, requires_norm')
    .order('sort_order')
    .order('name');
  if (error || !data) return null;
  return data as ServiceItem[];
}

export async function fetchNorms(): Promise<NormItem[] | null> {
  try {
    const { data, error } = await supabase
      .from('norms')
      .select('id, name, active, sort_order')
      .order('sort_order')
      .order('name');
    if (error || !data) return null;
    return data as NormItem[];
  } catch {
    return null;
  }
}

export async function fetchVoidReasons(): Promise<VoidReasonItem[] | null> {
  const { data, error } = await supabase.from('void_reasons').select('id, label, active').order('label');
  if (error || !data) return null;
  return data as VoidReasonItem[];
}

export async function fetchIsAdmin(userId: string): Promise<boolean> {
  const { data, error } = await supabase.from('user_roles').select('role, active').eq('user_id', userId).maybeSingle();
  if (!error) return data?.role === 'admin' && data?.active !== false;
  const fallback = await supabase.from('user_roles').select('role').eq('user_id', userId).maybeSingle();
  return !fallback.error && fallback.data?.role === 'admin';
}
