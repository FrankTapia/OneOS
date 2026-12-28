import {
  formatServiceLineDescription,
  toCents,
  todayISO,
} from '../../lib/format';
import type {
  Company,
  NormItem,
  ServiceCatalogOption,
  ServiceItem,
  VoidReasonItem,
} from '../../lib/types';
import type { AppSettings } from '../../lib/settings';
import type { OfferItemDraft } from '../OfferItemsEditor';

export interface InvoiceClient {
  id: string;
  legal_name: string;
  trade_name: string | null;
  country?: string;
  ruc: string;
  is_iva_exempt?: boolean;
}

export type InvoiceStatus = 'emitida' | 'anulada';
export type DateFilterMode = 'todas' | 'mes' | 'trimestre' | 'anio' | 'personalizado';
export type CsvCompanyScope = 'TODAS' | Company;

export const MONTHS = [
  { value: 1, label: 'Enero' },
  { value: 2, label: 'Febrero' },
  { value: 3, label: 'Marzo' },
  { value: 4, label: 'Abril' },
  { value: 5, label: 'Mayo' },
  { value: 6, label: 'Junio' },
  { value: 7, label: 'Julio' },
  { value: 8, label: 'Agosto' },
  { value: 9, label: 'Septiembre' },
  { value: 10, label: 'Octubre' },
  { value: 11, label: 'Noviembre' },
  { value: 12, label: 'Diciembre' },
];

export const QUARTERS = [
  { value: 1, label: 'T1 (Ene – Mar)' },
  { value: 2, label: 'T2 (Abr – Jun)' },
  { value: 3, label: 'T3 (Jul – Sep)' },
  { value: 4, label: 'T4 (Oct – Dic)' },
];

export interface Invoice {
  id: string;
  company: Company;
  status: InvoiceStatus;
  invoice_date: string;
  invoice_number: string;
  country: string;
  ruc: string | null;
  legal_name: string | null;
  concept: string | null;
  service_id: string | null;
  norms: string[] | null;
  client_id: string | null;
  subtotal_nio: number;
  iva_rate: number;
  iva_nio_override: number | null;
  exchange_rate: number;
  iva_nio: number;
  total_nio: number;
  subtotal_usd: number;
  iva_usd: number;
  total_usd: number;
  voided_date: string | null;
  void_reason: string | null;
}

export interface FormState {
  company: Company;
  invoice_date: string;
  invoice_number: string;
  client_id: string;
  country: string;
  ruc: string;
  legal_name: string;
  items: OfferItemDraft[];
  concept: string;
  iva_exempt: boolean;
  iva_override: string;
}

export interface InvoicesProps {
  clients: InvoiceClient[];
  settings: AppSettings;
  services: ServiceItem[];
  catalogOptions: ServiceCatalogOption[];
  norms: NormItem[];
  isAdmin: boolean;
  voidReasons: VoidReasonItem[];
  searchRequest?: { token: number; company?: Company; query: string } | null;
}

export const INPUT_CLS = 'w-full px-3 py-2 text-sm border border-slate-200 rounded-lg';

export const emptyInvoiceItem = (): OfferItemDraft => ({
  service_id: '',
  norms: [],
  total: '',
  currency: 'NIO',
  catalog: {
    serviceId: '',
    mainService: '',
    subservice: '',
    productPackage: '',
    billingPeriod: '',
    norms: [],
    cycleComplete: false,
  },
});

export const emptyForm = (company: Company = 'MC', invoiceNumber = ''): FormState => ({
  company,
  invoice_date: todayISO(),
  invoice_number: invoiceNumber,
  client_id: '',
  country: 'NI',
  ruc: '',
  legal_name: '',
  items: [emptyInvoiceItem()],
  concept: '',
  iva_exempt: false,
  iva_override: '',
});

export function normalizeCatalogText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function buildItemsConcept(
  items: OfferItemDraft[],
  services: ServiceItem[]
): string {
  return items
    .map((line) => {
      if (!line.service_id) return '';
      const svc = services.find((s) => s.id === line.service_id);
      return formatServiceLineDescription({
        serviceName: svc?.name || '',
        mainService:
          line.catalog?.mainService || svc?.main_service || svc?.category || '',
        subservice: line.catalog?.subservice || svc?.subservice || '',
        productPackage: line.catalog?.productPackage || '',
        billingPeriod: line.catalog?.billingPeriod || '',
        norms: line.norms,
        cycleComplete: line.catalog?.cycleComplete === true,
      });
    })
    .filter(Boolean)
    .join('\n');
}

export function compareInvoiceNumberDesc(a: string, b: string): number {
  const na = a.trim();
  const nb = b.trim();
  if (/^\d+$/.test(na) && /^\d+$/.test(nb)) {
    const diff = Number(nb) - Number(na);
    if (diff !== 0) return diff;
  }
  return nb.localeCompare(na, undefined, { numeric: true, sensitivity: 'base' });
}

export function nextInvoiceNumber(list: Invoice[], comp: Company): string {
  const digits = comp === 'MC' ? 4 : 3;
  let max = 0;
  for (const inv of list) {
    if (inv.company !== comp) continue;
    const raw = inv.invoice_number.trim();
    if (/^\d+$/.test(raw)) {
      const n = Number(raw);
      if (Number.isFinite(n) && n > max) max = n;
    }
  }
  return String(max + 1).padStart(digits, '0');
}

export function preview(
  subtotalNio: number,
  rate: number,
  ivaRate: number,
  ivaOverrideNio: number | null = null
) {
  const cents = Number.isFinite(subtotalNio) && subtotalNio > 0 ? toCents(subtotalNio) : 0;
  const rateInt = Math.round(rate * 10000);
  const ivaCents =
    ivaOverrideNio !== null && Number.isFinite(ivaOverrideNio) && ivaOverrideNio >= 0
      ? toCents(ivaOverrideNio)
      : Math.round((cents * Math.round(ivaRate * 10000)) / 10000);
  const subUsd = Math.round((cents * 10000) / rateInt);
  const ivaUsd = Math.round((ivaCents * 10000) / rateInt);
  return {
    subtotal: cents / 100,
    iva: ivaCents / 100,
    total: (cents + ivaCents) / 100,
    subtotalUsd: subUsd / 100,
    ivaUsd: ivaUsd / 100,
    totalUsd: (subUsd + ivaUsd) / 100,
  };
}

export function effectiveInvoiceDate(inv: Invoice): string {
  return inv.status === 'anulada' ? inv.voided_date || inv.invoice_date : inv.invoice_date;
}
