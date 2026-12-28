import type { Company } from '../../lib/types';

export type ReceiptStatus = 'vigente' | 'anulado';
export type PaymentMethod = 'transferencia' | 'cheque' | 'efectivo';
export type SortOption = 'receipt_desc' | 'receipt_asc' | 'date_desc' | 'amount_desc';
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

export interface ReceiptAllocationSummary {
  invoice_id: string;
  invoice_number: string;
  applied_amount_nio: number;
}

export interface ReceiptRow {
  id: string;
  company: Company;
  receipt_number: string;
  invoice_id: string | null;
  client_id: string | null;
  receipt_date: string;
  amount_received: number;
  municipal_withholding: number;
  income_tax_withholding: number;
  adjustment_nio: number;
  total_applied: number;
  payment_method: PaymentMethod | null;
  reference: string | null;
  status: ReceiptStatus;
  voided_at: string | null;
  void_reason: string | null;
  invoice_number: string;
  invoice_numbers_list: string[];
  allocations: ReceiptAllocationSummary[];
  legal_name: string;
  payment_currency?: 'NIO' | 'USD';
  exchange_rate?: number;
  transfer_bank?: 'BANPRO' | 'AVANZ' | null;
  transfer_currency?: 'NIO' | 'USD' | null;
  check_issuer_bank?: string | null;
  check_number?: string | null;
  check_deposit_bank?: 'BANPRO' | 'AVANZ' | null;
  check_deposit_currency?: 'NIO' | 'USD' | null;
  notes?: string | null;
}

export interface ReceiptsProps {
  isAdmin: boolean;
}

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  transferencia: 'Transferencia',
  cheque: 'Cheque',
  efectivo: 'Efectivo',
};

export function compareReceiptNumbersDesc(first: string, second: string): number {
  const firstValue = first.trim();
  const secondValue = second.trim();

  if (/^\d+$/.test(firstValue) && /^\d+$/.test(secondValue)) {
    return Number(secondValue) - Number(firstValue);
  }

  return secondValue.localeCompare(firstValue, undefined, {
    numeric: true,
    sensitivity: 'base',
  });
}

export function nextReceiptNumberForCompany(list: ReceiptRow[], comp: Company): string {
  let max = 0;
  for (const r of list) {
    if (r.company !== comp) continue;
    const raw = r.receipt_number.trim();
    if (/^\d+$/.test(raw)) {
      const n = Number(raw);
      if (Number.isFinite(n) && n > max) max = n;
    }
  }
  return String(max + 1);
}
