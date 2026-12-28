import { todayISO } from '../../lib/format';
import type { Company } from '../../lib/types';

export type Currency = 'NIO' | 'USD';
export type PaymentMethod = 'transferencia' | 'cheque' | 'efectivo';
export type RetentionStatus = 'pendiente' | 'recibida';
export type TransferBank = 'BANPRO' | 'AVANZ' | 'N/D';

export type CheckIssuerBank =
  | 'BAC'
  | 'BANPRO'
  | 'AVANZ'
  | 'LAFISE'
  | 'BDF'
  | 'FICOHSA'
  | 'BCN'
  | 'N/D';

export interface PaymentInvoice {
  id: string;
  company: Company;
  invoice_number: string;
  client_id: string | null;
  legal_name: string | null;
  invoice_total: number;
  subtotal_nio: number;
  balance_due: number;
}

export interface ClientOption {
  id: string;
  legal_name: string;
  trade_name: string | null;
  country?: string;
  ruc: string;
}

export interface CandidateInvoice {
  id: string;
  invoice_number: string;
  invoice_date: string;
  invoice_total: number;
  subtotal_nio: number;
  available_balance: number;
}

export interface InvoiceAllocationItem {
  invoice_id: string;
  invoice_number: string;
  invoice_total: number;
  subtotal_nio: number;
  available_balance: number;
  applied_amount: string;
}

export interface Municipality {
  id: string;
  department: string;
  name: string;
  normalized_name: string;
}

export interface ExistingReceiptAllocation {
  invoice_id: string;
  invoice_number: string;
  applied_amount_nio: number;
  invoice_total: number;
  subtotal_nio: number;
  balance_due: number;
}

export interface ExistingReceipt {
  id: string;
  company?: Company;
  client_id?: string | null;
  receipt_number: string;
  receipt_date: string;
  amount_received: number;
  total_applied: number;
  payment_currency: Currency;
  municipal_withholding: number;
  municipal_withholding_currency: Currency;
  municipal_status: RetentionStatus;
  municipal_pending_reason: 'por_recibir' | 'por_retirar';
  municipal_document_code: string;
  municipal_retention_date: string;
  municipal_received_date: string;
  municipal_municipality: string;
  municipal_invoice_id?: string;
  income_tax_withholding: number;
  income_tax_withholding_currency: Currency;
  income_tax_status: RetentionStatus;
  income_tax_pending_reason: 'por_recibir' | 'por_retirar';
  income_tax_document_code: string;
  income_tax_retention_date: string;
  income_tax_received_date: string;
  income_tax_invoice_id?: string;
  payment_method: PaymentMethod | '';
  transfer_bank: TransferBank | '';
  transfer_currency: Currency;
  check_issuer_bank: CheckIssuerBank | '';
  check_number: string;
  check_deposit_bank: TransferBank | '';
  check_deposit_currency: Currency;
  adjustment_nio: number;
  reference: string;
  notes: string;
  allocations?: ExistingReceiptAllocation[];
}

export interface PaymentReceiptFormProps {
  open: boolean;
  invoice?: PaymentInvoice | null;
  defaultCompany?: Company;
  exchangeRate: number;
  existingReceipt?: ExistingReceipt | null;
  onClose: () => void;
  onSaved: () => void;
}

export interface FormState {
  receipt_date: string;
  apply_municipal_withholding: boolean;
  apply_income_tax_withholding: boolean;
  amount_received: string;
  payment_currency: Currency;

  municipal_withholding: string;
  municipal_withholding_currency: Currency;
  municipal_status: RetentionStatus;
  municipal_pending_reason: 'por_recibir' | 'por_retirar';
  municipal_document_code: string;
  municipal_retention_date: string;
  municipal_received_date: string;
  municipal_municipality: string;
  municipal_invoice_id: string;

  income_tax_withholding: string;
  income_tax_withholding_currency: Currency;
  income_tax_status: RetentionStatus;
  income_tax_pending_reason: 'por_recibir' | 'por_retirar';
  income_tax_document_code: string;
  income_tax_retention_date: string;
  income_tax_received_date: string;
  income_tax_invoice_id: string;

  payment_method: PaymentMethod | '';

  transfer_bank: TransferBank | '';
  transfer_currency: Currency;

  check_issuer_bank: CheckIssuerBank | '';
  check_number: string;
  check_deposit_bank: TransferBank | '';
  check_deposit_currency: Currency;

  apply_adjustment: boolean;
  adjustment_nio: string;

  reference: string;
  notes: string;
}

export type SetFormField = <K extends keyof FormState>(
  field: K,
  value: FormState[K]
) => void;

export const MAX_ADJUSTMENT_NIO = 5;

export const AMOUNT_FIELDS = new Set<keyof FormState>([
  'amount_received',
  'municipal_withholding',
  'income_tax_withholding',
  'adjustment_nio',
]);

export const INPUT_CLASS =
  'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-mcqc-petrol';

export const SELECT_CLASS =
  'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-mcqc-petrol';

export const emptyForm = (invoiceNumber = ''): FormState => ({
  receipt_date: todayISO(),

  apply_municipal_withholding: false,
  apply_income_tax_withholding: false,

  amount_received: '',
  payment_currency: 'NIO',

  municipal_withholding: '',
  municipal_withholding_currency: 'NIO',
  municipal_status: 'pendiente',
  municipal_pending_reason: 'por_recibir',
  municipal_document_code: '',
  municipal_retention_date: '',
  municipal_received_date: '',
  municipal_municipality: '',
  municipal_invoice_id: '',

  income_tax_withholding: '',
  income_tax_withholding_currency: 'NIO',
  income_tax_status: 'pendiente',
  income_tax_pending_reason: 'por_recibir',
  income_tax_document_code: '',
  income_tax_retention_date: '',
  income_tax_received_date: '',
  income_tax_invoice_id: '',

  payment_method: '',

  transfer_bank: '',
  transfer_currency: 'NIO',

  check_issuer_bank: '',
  check_number: '',
  check_deposit_bank: '',
  check_deposit_currency: 'NIO',

  apply_adjustment: false,
  adjustment_nio: '',

  reference: invoiceNumber
    ? `Pago de factura #${invoiceNumber}`
    : 'Pago de factura',

  notes: '',
});

export function moneyValue(value: string): number {
  if (!value.trim()) return 0;

  const number = Number(value);

  if (!Number.isFinite(number) || number < 0) {
    return 0;
  }

  return Math.round(number * 100) / 100;
}

export function toNio(
  amount: number,
  currency: Currency,
  exchangeRate: number
): number {
  return currency === 'USD'
    ? Math.round(amount * exchangeRate * 100) / 100
    : Math.round(amount * 100) / 100;
}

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function isValidAmountInput(value: string): boolean {
  return /^\d*(\.\d{0,2})?$/.test(value);
}

export function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
}

export function currencyLabel(currency: Currency): string {
  return currency === 'USD' ? 'US$' : 'C$';
}
