import { supabase } from './supabase';
import { EXCHANGE_RATE, DEFAULT_IVA_RATE } from './format';
import type {
  NormItem,
  ServiceCatalogOption,
  ServiceItem,
  VoidReasonItem,
} from './types';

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

export const FALLBACK_OWNERS: OfferOwner[] = [
  'Iveth',
  'Fran',
  'Ale',
  'Deborah',
  'Ana',
].map((name) => ({
  id: `respaldo-${name}`,
  name,
  active: true,
}));

export const FALLBACK_VOID_REASONS: VoidReasonItem[] = [
  'Error de impresión',
  'Cancelada por cliente',
  'Error en datos fiscales',
].map((label, index) => ({
  id: `respaldo-vr-${index}`,
  label,
  active: true,
}));

export async function fetchSettings(): Promise<AppSettings | null> {
  const { data, error } = await supabase
    .from('app_settings')
    .select(
      'exchange_rate, default_iva_rate, updated_at'
    )
    .eq('id', 1)
    .maybeSingle();

  if (error || !data) return null;

  const exchangeRate = Number(data.exchange_rate);
  const ivaRate = Number(data.default_iva_rate);

  if (!(exchangeRate > 0) || !Number.isFinite(ivaRate)) {
    return null;
  }

  return {
    exchangeRate,
    ivaRate,
    updatedAt: data.updated_at as string,
    fromFallback: false,
  };
}

export async function fetchOwners(): Promise<OfferOwner[] | null> {
  const { data, error } = await supabase
    .from('user_roles')
    .select('user_id, full_name, active');

  if (error || !data) return null;

  return (
    data as {
      user_id: string;
      full_name: string | null;
      active: boolean | null;
    }[]
  )
    .filter((user) => user.full_name?.trim())
    .map((user) => ({
      id: user.user_id,
      name: user.full_name!.trim(),
      active: user.active !== false,
    }))
    .sort((a, b) =>
      a.name.localeCompare(b.name, 'es')
    );
}

export async function fetchServices(): Promise<
  ServiceItem[] | null
> {
  const { data, error } = await supabase
    .from('service_catalog')
    .select(`
      id,
      name,
      active,
      category,
      main_service,
      subservice,
      product_package,
      billing_period,
      sort_order,
      requires_norm,
      requires_norms,
      allows_multiple_norms,
      allows_cycle_complete
    `)
    .order('sort_order')
    .order('name');

  if (error || !data) return null;

  return (data as any[]).map((service) => ({
    id: service.id,
    name: service.name,
    active: service.active,
    category: service.category,
    main_service: service.main_service ?? null,
    subservice: service.subservice ?? null,
    product_package: service.product_package ?? null,
    billing_period: service.billing_period ?? null,
    sort_order: Number(service.sort_order ?? 0),
    requires_norm: Boolean(service.requires_norm),
    requires_norms: Boolean(
      service.requires_norms ?? service.requires_norm
    ),
    allows_multiple_norms: Boolean(
      service.allows_multiple_norms
    ),
    allows_cycle_complete: Boolean(
      service.allows_cycle_complete
    ),
  }));
}

export async function fetchCatalogOptions(): Promise<
  ServiceCatalogOption[] | null
> {
  const { data, error } = await supabase
    .from('service_catalog_options')
    .select(`
      id,
      service_id,
      product_package,
      billing_period,
      active,
      sort_order,
      created_at,
      updated_at
    `)
    .order('sort_order')
    .order('product_package')
    .order('billing_period');

  if (error || !data) return null;

  return (data as any[]).map((option) => ({
    id: option.id,
    service_id: option.service_id,
    product_package: option.product_package,
    billing_period: option.billing_period ?? null,
    active: option.active,
    sort_order: Number(option.sort_order ?? 0),
    created_at: option.created_at,
    updated_at: option.updated_at,
  }));
}

export async function fetchNorms(): Promise<
  NormItem[] | null
> {
  const { data, error } = await supabase
    .from('norms')
    .select(`
      id,
      name,
      active,
      sort_order,
      certifiable
    `)
    .order('sort_order')
    .order('name');

  if (error || !data) return null;

  return (data as any[]).map((norm) => ({
    id: norm.id,
    name: norm.name,
    active: norm.active,
    sort_order: Number(norm.sort_order ?? 0),
    certifiable: Boolean(norm.certifiable),
  }));
}

export async function fetchVoidReasons(): Promise<
  VoidReasonItem[] | null
> {
  const { data, error } = await supabase
    .from('void_reasons')
    .select('id, label, active')
    .order('label');

  if (error || !data) return null;

  return data as VoidReasonItem[];
}

export async function fetchIsAdmin(
  userId: string
): Promise<boolean> {
  const { data, error } = await supabase
    .from('user_roles')
    .select('role, active')
    .eq('user_id', userId)
    .maybeSingle();

  if (!error) {
    return (
      data?.role === 'admin' &&
      data?.active !== false
    );
  }

  const fallback = await supabase
    .from('user_roles')
    .select('role')
    .eq('user_id', userId)
    .maybeSingle();

  return (
    !fallback.error &&
    fallback.data?.role === 'admin'
  );
}