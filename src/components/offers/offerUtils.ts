import type { KeyboardEvent } from 'react';
import { nioToUsd, todayISO, usdToNioRound } from '../../lib/format';
import type { AppSettings, OfferOwner } from '../../lib/settings';
import type {
  Company,
  NormItem,
  ServiceCatalogOption,
  ServiceItem,
  VoidReasonItem,
} from '../../lib/types';
import type { OfferItemDraft } from '../OfferItemsEditor';

export type OfferStatus = 'pendiente' | 'en_revision' | 'enviada' | 'anulada';
export type Stage = 'seguimiento' | 'negociacion' | 'aprobado' | 'perdido';
export type DiscountType = 'percent' | 'usd' | 'nio';

export interface OfferClient {
  id: string;
  legal_name: string;
  trade_name: string | null;
  country?: string;
  ruc: string;
  is_iva_exempt?: boolean;
}

export interface ContactOption {
  id: string;
  full_name: string;
  department: string;
  is_primary: boolean;
  status: string;
}

export interface Offer {
  id: string;
  client_id: string;
  contact_id: string | null;
  service_id: string | null;
  norms: string[] | null;
  company: Company;
  status: OfferStatus;
  offer_code: string;
  llc_code?: string | null;
  prepared_date: string;
  exchange_rate: number;
  subtotal_usd: number;
  subtotal_nio: number;
  discount_type?: DiscountType | null;
  discount_value?: number | null;
  discount_amount_usd?: number | null;
  discount_amount_nio?: number | null;
  iva_rate: number;
  iva_nio_override: number | null;
  iva_nio: number;
  total_nio: number;
  iva_usd: number;
  total_usd: number;
  stage: Stage;
  description: string | null;
  owner: string;
  drive_url: string | null;
  observations: string | null;
}

export interface OfferDiscountBreakdown {
  hasDiscount: boolean;
  grossUsd: number;
  grossNio: number;
  discountUsd: number;
  discountNio: number;
  discountPercent: number;
  percentLabel: string;
  netUsd: number;
  netNio: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function fmtDiscountPercent(value: number): string {
  const safe = Math.max(0, Math.min(100, Number(value) || 0));
  return `${Number(safe.toFixed(2))}%`;
}

export function computeOfferDiscount(
  grossUsdInput: number,
  rate: number,
  discountType: DiscountType,
  rawDiscountValue: string | number | null | undefined
): OfferDiscountBreakdown {
  const grossUsd = round2(Math.max(0, Number(grossUsdInput) || 0));
  const grossNio = usdToNioRound(grossUsd, rate);
  const parsed =
    rawDiscountValue === null ||
    rawDiscountValue === undefined ||
    String(rawDiscountValue).trim() === ''
      ? 0
      : Number(rawDiscountValue);

  if (!Number.isFinite(parsed) || parsed <= 0 || grossUsd <= 0) {
    return {
      hasDiscount: false,
      grossUsd,
      grossNio,
      discountUsd: 0,
      discountNio: 0,
      discountPercent: 0,
      percentLabel: '0%',
      netUsd: grossUsd,
      netNio: grossNio,
    };
  }

  let discountUsd = 0;
  let discountPercent = 0;

  if (discountType === 'percent') {
    const clampedPct = Math.min(100, Math.max(0, parsed));
    discountUsd = Math.min(grossUsd, round2((grossUsd * clampedPct) / 100));
    discountPercent = round2(clampedPct);
  } else if (discountType === 'usd') {
    discountUsd = Math.min(grossUsd, round2(parsed));
    discountPercent = round2((discountUsd / grossUsd) * 100);
  } else {
    const clampedNio = Math.min(grossNio, round2(parsed));
    discountUsd = Math.min(grossUsd, nioToUsd(clampedNio, rate));
    discountPercent =
      grossNio > 0 ? round2((clampedNio / grossNio) * 100) : 0;
  }

  if (discountUsd <= 0) {
    return {
      hasDiscount: false,
      grossUsd,
      grossNio,
      discountUsd: 0,
      discountNio: 0,
      discountPercent: 0,
      percentLabel: '0%',
      netUsd: grossUsd,
      netNio: grossNio,
    };
  }

  const netUsd = Math.max(0, round2(grossUsd - discountUsd));
  const netNio = usdToNioRound(netUsd, rate);
  // Mantiene consistencia exacta en pantalla/PDF/Word: Subtotal - Descuento = Subtotal con descuento
  const discountNio = Math.max(0, round2(grossNio - netNio));

  return {
    hasDiscount: true,
    grossUsd,
    grossNio,
    discountUsd,
    discountNio,
    discountPercent,
    percentLabel: fmtDiscountPercent(discountPercent),
    netUsd,
    netNio,
  };
}

export function getOfferDiscountBreakdown(offer: Offer): OfferDiscountBreakdown {
  const netUsd = round2(Math.max(0, Number(offer.subtotal_usd || 0)));
  const netNio = round2(Math.max(0, Number(offer.subtotal_nio || 0)));
  const discountUsd = round2(Math.max(0, Number(offer.discount_amount_usd || 0)));
  const storedDiscountNio = round2(
    Math.max(0, Number(offer.discount_amount_nio || 0))
  );

  if (discountUsd <= 0 && storedDiscountNio <= 0) {
    return {
      hasDiscount: false,
      grossUsd: netUsd,
      grossNio: netNio,
      discountUsd: 0,
      discountNio: 0,
      discountPercent: 0,
      percentLabel: '0%',
      netUsd,
      netNio,
    };
  }

  const grossUsd = round2(netUsd + discountUsd);
  const discountNio =
    storedDiscountNio > 0
      ? storedDiscountNio
      : usdToNioRound(discountUsd, Number(offer.exchange_rate || 0));
  const grossNio = round2(netNio + discountNio);

  const discountPercent =
    offer.discount_type === 'percent' &&
    offer.discount_value != null &&
    Number(offer.discount_value) > 0
      ? round2(Number(offer.discount_value))
      : grossUsd > 0
        ? round2((discountUsd / grossUsd) * 100)
        : 0;

  return {
    hasDiscount: true,
    grossUsd,
    grossNio,
    discountUsd,
    discountNio,
    discountPercent,
    percentLabel: fmtDiscountPercent(discountPercent),
    netUsd,
    netNio,
  };
}

export const OFFER_STATUS: Record<OfferStatus, string> = {
  pendiente: 'Pendiente',
  en_revision: 'En revisión',
  enviada: 'Enviada',
  anulada: 'Anulada',
};

export interface OfferItemRow {
  offer_id: string;
  service_id: string | null;
  service_name?: string;
  main_service?: string | null;
  subservice?: string | null;
  norms: string[] | null;
  product_package: string | null;
  billing_period: string | null;
  cycle_complete: boolean | null;
  line_total_usd?: number | null;
  line_total_nio?: number | null;
  sort_order: number | null;
}

export const STAGES: Record<Stage, string> = {
  seguimiento: 'Seguimiento',
  negociacion: 'Negociación',
  aprobado: 'Aprobado',
  perdido: 'Perdido',
};

export const STAGE_TEXT: Record<Stage, string> = {
  seguimiento: 'text-sky-700',
  negociacion: 'text-amber-700',
  aprobado: 'text-emerald-700',
  perdido: 'text-slate-400',
};

export const OFFER_CODE_PREFIX = 'OTF_';

export const INPUT_CLS =
  'w-full px-3 py-2 text-sm border border-slate-200 rounded-lg';

export function statusBadgeClass(status: OfferStatus): string {
  if (status === 'enviada') return 'bg-emerald-100 text-emerald-700';
  if (status === 'en_revision') return 'bg-amber-100 text-amber-700';
  if (status === 'anulada') return 'bg-rose-100 text-rose-700';
  return 'bg-slate-100 text-slate-600';
}

export function normalizeCatalogText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function yearOf(dateISO: string): number | null {
  const y = Number(dateISO.slice(0, 4));
  return /^\d{4}-\d{2}-\d{2}$/.test(dateISO) && y >= 2000 && y <= 2099
    ? y
    : null;
}

export function nextOfferCode(existing: string[], year: number): string | null {
  const yy = String(year % 100).padStart(2, '0');
  const re = new RegExp(`^${OFFER_CODE_PREFIX}${yy}(\\d{3})$`, 'i');
  let max = 0;
  for (const code of existing) {
    const m = re.exec(code.trim());
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max >= 999
    ? null
    : `${OFFER_CODE_PREFIX}${yy}${String(max + 1).padStart(3, '0')}`;
}

export function compareOfferCodeDesc(a: string, b: string): number {
  return b.trim().localeCompare(a.trim(), undefined, {
    numeric: true,
    sensitivity: 'base',
  });
}

export function isOlderThanOneMonth(dateISO: string): boolean {
  const date = new Date(`${dateISO}T00:00:00`);
  const limit = new Date();

  limit.setHours(0, 0, 0, 0);
  limit.setMonth(limit.getMonth() - 1);

  return date < limit;
}

export function validateOfferFlow(
  status: OfferStatus,
  stage: Stage
): string | null {
  if (status === 'anulada') {
    return 'Las ofertas anuladas no pueden cambiar de etapa.';
  }

  if (
    (status === 'pendiente' || status === 'en_revision') &&
    stage !== 'seguimiento'
  ) {
    return 'Las ofertas pendientes o en revisión solo pueden estar en Seguimiento.';
  }

  if (stage !== 'seguimiento' && status !== 'enviada') {
    return 'Para pasar a Negociación, Aprobado o Perdido, la oferta debe estar Enviada.';
  }

  return null;
}

export interface FormState {
  client_id: string;
  contact_id: string;
  items: OfferItemDraft[];
  company: Company;
  status: OfferStatus;
  offer_code: string;
  llc_code: string;
  prepared_date: string;
  discount_enabled: boolean;
  discount_type: DiscountType;
  discount_value: string;
  iva_exempt: boolean;
  iva_override: string;
  stage: Stage;
  description: string;
  owner: string;
  drive_url: string;
  observations: string;
}

export const emptyOfferItem = (): OfferItemDraft => ({
  service_id: '',
  norms: [],
  total: '',
  currency: 'USD',
});

export const emptyForm = (): FormState => ({
  client_id: '',
  contact_id: '',
  items: [emptyOfferItem()],
  company: 'MC',
  status: 'pendiente',
  offer_code: '',
  llc_code: '',
  prepared_date: todayISO(),
  discount_enabled: false,
  discount_type: 'percent',
  discount_value: '',
  iva_exempt: false,
  iva_override: '',
  stage: 'seguimiento',
  description: '',
  owner: '',
  drive_url: '',
  observations: '',
});

export const noEnter = (e: KeyboardEvent<HTMLElement>) => {
  if (e.key === 'Enter') e.preventDefault();
};

export interface OfferDraftRequest {
  token: number;
  clientId?: string;
  serviceId?: string;
  norms?: string[];
  description?: string;
}

export interface OffersProps {
  clients: OfferClient[];
  settings: AppSettings;
  owners: OfferOwner[];
  services: ServiceItem[];
  catalogOptions: ServiceCatalogOption[];
  norms: NormItem[];
  voidReasons: VoidReasonItem[];
  departments: Record<string, string>;
  draftRequest?: OfferDraftRequest | null;
  onDataChanged: () => void;
  onOpenOperations: () => void;
}
