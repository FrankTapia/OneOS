import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { fmtDate, nio, todayISO } from '../lib/format';
import DateInput from './DateInput';
import ClientSearchInput from './ClientSearchInput';
import type { Company } from '../lib/types';

type Currency = 'NIO' | 'USD';
type PaymentMethod = 'transferencia' | 'cheque' | 'efectivo';
type RetentionStatus = 'pendiente' | 'recibida';
type TransferBank = 'BANPRO' | 'AVANZ' | 'N/D';

type CheckIssuerBank =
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

interface ClientOption {
  id: string;
  legal_name: string;
  trade_name: string | null;
  country?: string;
  ruc: string;
}

interface CandidateInvoice {
  id: string;
  invoice_number: string;
  invoice_date: string;
  invoice_total: number;
  subtotal_nio: number;
  available_balance: number;
}

interface InvoiceAllocationItem {
  invoice_id: string;
  invoice_number: string;
  invoice_total: number;
  subtotal_nio: number;
  available_balance: number;
  applied_amount: string;
}

interface Municipality {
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

interface PaymentReceiptFormProps {
  open: boolean;
  invoice?: PaymentInvoice | null;
  defaultCompany?: Company;
  exchangeRate: number;
  existingReceipt?: ExistingReceipt | null;
  onClose: () => void;
  onSaved: () => void;
}

interface FormState {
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

const MAX_ADJUSTMENT_NIO = 5;

const AMOUNT_FIELDS = new Set<keyof FormState>([
  'amount_received',
  'municipal_withholding',
  'income_tax_withholding',
  'adjustment_nio',
]);

const emptyForm = (invoiceNumber = ''): FormState => ({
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

function moneyValue(value: string): number {
  if (!value.trim()) return 0;

  const number = Number(value);

  if (!Number.isFinite(number) || number < 0) {
    return 0;
  }

  return Math.round(number * 100) / 100;
}

function toNio(
  amount: number,
  currency: Currency,
  exchangeRate: number
): number {
  return currency === 'USD'
    ? Math.round(amount * exchangeRate * 100) / 100
    : Math.round(amount * 100) / 100;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function isValidAmountInput(value: string): boolean {
  return /^\d*(\.\d{0,2})?$/.test(value);
}

function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
}

function currencyLabel(currency: Currency): string {
  return currency === 'USD' ? 'US$' : 'C$';
}

export default function PaymentReceiptForm({
  open,
  invoice = null,
  defaultCompany = 'MC',
  exchangeRate,
  existingReceipt = null,
  onClose,
  onSaved,
}: PaymentReceiptFormProps) {
  const [form, setForm] = useState<FormState>(emptyForm());
  const [receiptNumber, setReceiptNumber] = useState('');
  const [company, setCompany] = useState<Company>(defaultCompany);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [candidateInvoices, setCandidateInvoices] = useState<CandidateInvoice[]>([]);
  const [loadingInvoices, setLoadingInvoices] = useState(false);
  const [allocations, setAllocations] = useState<InvoiceAllocationItem[]>([]);

  const [municipalities, setMunicipalities] = useState<Municipality[]>([]);
  const [municipalitySearch, setMunicipalitySearch] = useState('');
  const [loadingNumber, setLoadingNumber] = useState(false);
  const [loadingMunicipalities, setLoadingMunicipalities] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isStandaloneOrMulti = !invoice || Boolean(existingReceipt);

  useEffect(() => {
    if (!open) return;

    const initialCompany =
      existingReceipt?.company || invoice?.company || defaultCompany;
    const initialClientId =
      existingReceipt?.client_id ?? invoice?.client_id ?? '';

    setCompany(initialCompany);
    setSelectedClientId(initialClientId || '');

    if (existingReceipt) {
      const existingAllocs: InvoiceAllocationItem[] =
        existingReceipt.allocations && existingReceipt.allocations.length > 0
          ? existingReceipt.allocations.map((a) => ({
              invoice_id: a.invoice_id,
              invoice_number: a.invoice_number,
              invoice_total: a.invoice_total,
              subtotal_nio: a.subtotal_nio,
              available_balance: roundCents(a.balance_due + a.applied_amount_nio),
              applied_amount: a.applied_amount_nio.toFixed(2),
            }))
          : invoice
            ? [
                {
                  invoice_id: invoice.id,
                  invoice_number: invoice.invoice_number,
                  invoice_total: invoice.invoice_total,
                  subtotal_nio: invoice.subtotal_nio,
                  available_balance: roundCents(
                    invoice.balance_due + existingReceipt.total_applied
                  ),
                  applied_amount: existingReceipt.total_applied.toFixed(2),
                },
              ]
            : [];

      setAllocations(existingAllocs);

      setForm({
        receipt_date: existingReceipt.receipt_date,

        apply_municipal_withholding:
          existingReceipt.municipal_withholding > 0,

        apply_income_tax_withholding:
          existingReceipt.income_tax_withholding > 0,

        amount_received:
          existingReceipt.amount_received > 0
            ? existingReceipt.amount_received.toFixed(2)
            : '',
        payment_currency: existingReceipt.payment_currency,

        municipal_withholding:
          existingReceipt.municipal_withholding > 0
            ? existingReceipt.municipal_withholding.toFixed(2)
            : '',

        municipal_withholding_currency:
          existingReceipt.municipal_withholding_currency,

        municipal_status: existingReceipt.municipal_status,
        municipal_pending_reason:
          existingReceipt.municipal_pending_reason,

        municipal_document_code:
          existingReceipt.municipal_document_code,

        municipal_retention_date:
          existingReceipt.municipal_retention_date,

        municipal_received_date:
          existingReceipt.municipal_received_date,

        municipal_municipality:
          existingReceipt.municipal_municipality,

        municipal_invoice_id:
          existingReceipt.municipal_invoice_id ||
          existingAllocs[0]?.invoice_id ||
          '',

        income_tax_withholding:
          existingReceipt.income_tax_withholding > 0
            ? existingReceipt.income_tax_withholding.toFixed(2)
            : '',

        income_tax_withholding_currency:
          existingReceipt.income_tax_withholding_currency,

        income_tax_status: existingReceipt.income_tax_status,

        income_tax_pending_reason:
          existingReceipt.income_tax_pending_reason,

        income_tax_document_code:
          existingReceipt.income_tax_document_code,

        income_tax_retention_date:
          existingReceipt.income_tax_retention_date,

        income_tax_received_date:
          existingReceipt.income_tax_received_date,

        income_tax_invoice_id:
          existingReceipt.income_tax_invoice_id ||
          existingAllocs[0]?.invoice_id ||
          '',

        payment_method: existingReceipt.payment_method,

        transfer_bank: existingReceipt.transfer_bank,
        transfer_currency: existingReceipt.transfer_currency,

        check_issuer_bank: existingReceipt.check_issuer_bank,
        check_number: existingReceipt.check_number ?? '',

        check_deposit_bank: existingReceipt.check_deposit_bank,

        check_deposit_currency:
          existingReceipt.check_deposit_currency,

        apply_adjustment: existingReceipt.adjustment_nio > 0,
        adjustment_nio:
          existingReceipt.adjustment_nio > 0
            ? existingReceipt.adjustment_nio.toFixed(2)
            : '',

        reference: existingReceipt.reference,
        notes: existingReceipt.notes,
      });

      setReceiptNumber(existingReceipt.receipt_number);
    } else if (invoice) {
      setAllocations([
        {
          invoice_id: invoice.id,
          invoice_number: invoice.invoice_number,
          invoice_total: invoice.invoice_total,
          subtotal_nio: invoice.subtotal_nio,
          available_balance: invoice.balance_due,
          applied_amount: '',
        },
      ]);
      setForm(emptyForm(invoice.invoice_number));
      setReceiptNumber('');
    } else {
      setAllocations([]);
      setForm(emptyForm());
      setReceiptNumber('');
    }

    setMunicipalitySearch('');
    setErrorMessage(null);

    void loadMunicipalities();
    void loadClients();

    if (!existingReceipt) {
      void loadReceiptNumber();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, invoice?.id, existingReceipt?.id, defaultCompany]);

  useEffect(() => {
    if (!open || !selectedClientId) {
      setCandidateInvoices([]);
      return;
    }

    let cancelled = false;

    async function loadClientInvoices() {
      setLoadingInvoices(true);

      const { data: summaryData, error: summaryError } = await supabase
        .from('invoice_payment_summary')
        .select('invoice_id, invoice_number, invoice_date, invoice_total, balance_due, payment_status')
        .eq('company', company)
        .eq('client_id', selectedClientId)
        .neq('payment_status', 'anulada')
        .order('invoice_date', { ascending: false });

      if (cancelled) return;

      if (summaryError) {
        setLoadingInvoices(false);
        setErrorMessage(`No se pudieron cargar las facturas del cliente: ${summaryError.message}`);
        return;
      }

      const ids = (summaryData || []).map((r: any) => r.invoice_id);
      let subtotalMap = new Map<string, number>();

      if (ids.length > 0) {
        const { data: invData } = await supabase
          .from('invoices')
          .select('id, subtotal_nio')
          .in('id', ids);

        subtotalMap = new Map(
          (invData || []).map((r: any) => [r.id, Number(r.subtotal_nio || 0)])
        );
      }

      if (cancelled) return;

      const existingMap = new Map(
        (existingReceipt?.allocations || []).map((a) => [
          a.invoice_id,
          a.applied_amount_nio,
        ])
      );

      if (
        existingMap.size === 0 &&
        existingReceipt &&
        invoice &&
        existingReceipt.total_applied > 0
      ) {
        existingMap.set(invoice.id, existingReceipt.total_applied);
      }

      const list: CandidateInvoice[] = (summaryData || [])
        .map((row: any) => {
          const prevApplied = existingMap.get(row.invoice_id) || 0;
          const available = roundCents(Number(row.balance_due || 0) + prevApplied);

          return {
            id: row.invoice_id,
            invoice_number: String(row.invoice_number),
            invoice_date: row.invoice_date,
            invoice_total: Number(row.invoice_total || 0),
            subtotal_nio: subtotalMap.get(row.invoice_id) || 0,
            available_balance: available,
          };
        })
        .filter((inv: CandidateInvoice) => inv.available_balance > 0 || existingMap.has(inv.id));

      setCandidateInvoices(list);
      setLoadingInvoices(false);
    }

    void loadClientInvoices();

    return () => {
      cancelled = true;
    };
  }, [open, company, selectedClientId, existingReceipt, invoice]);

  async function loadClients() {
    const { data, error } = await supabase
      .from('clients')
      .select('id, legal_name, trade_name, country, ruc')
      .order('legal_name');

    if (!error) {
      setClients((data || []) as ClientOption[]);
    }
  }

  async function loadReceiptNumber() {
    setLoadingNumber(true);

    const { data, error } = await supabase.rpc('next_receipt_number');

    setLoadingNumber(false);

    if (error) {
      setErrorMessage(
        `No se pudo obtener el número de recibo: ${error.message}`
      );
      return;
    }

    setReceiptNumber(String(data || ''));
  }

  async function loadMunicipalities() {
    setLoadingMunicipalities(true);

    const { data, error } = await supabase
      .from('nicaragua_municipalities')
      .select('id, department, name, normalized_name')
      .eq('active', true)
      .order('name');

    setLoadingMunicipalities(false);

    if (error) {
      setErrorMessage(`No se pudieron cargar los municipios: ${error.message}`);
      return;
    }

    setMunicipalities((data || []) as Municipality[]);
  }

  function setField<K extends keyof FormState>(field: K, value: FormState[K]) {
    if (AMOUNT_FIELDS.has(field)) {
      const amount = String(value).replace(',', '.');

      if (!isValidAmountInput(amount)) {
        return;
      }

      setForm((current) => ({
        ...current,
        [field]: amount,
      }));

      return;
    }

    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function toggleInvoiceSelection(inv: CandidateInvoice) {
    setAllocations((current) => {
      const exists = current.some((a) => a.invoice_id === inv.id);
      let next: InvoiceAllocationItem[];

      if (exists) {
        next = current.filter((a) => a.invoice_id !== inv.id);
      } else {
        next = [
          ...current,
          {
            invoice_id: inv.id,
            invoice_number: inv.invoice_number,
            invoice_total: inv.invoice_total,
            subtotal_nio: inv.subtotal_nio,
            available_balance: inv.available_balance,
            applied_amount: '',
          },
        ];
      }

      const invoiceNums = next.map((a) => `#${a.invoice_number}`).join(', ');
      setForm((f) => ({
        ...f,
        municipal_invoice_id: next.some((a) => a.invoice_id === f.municipal_invoice_id)
          ? f.municipal_invoice_id
          : next[0]?.invoice_id || '',
        income_tax_invoice_id: next.some((a) => a.invoice_id === f.income_tax_invoice_id)
          ? f.income_tax_invoice_id
          : next[0]?.invoice_id || '',
        reference:
          !existingReceipt && next.length > 0
            ? next.length === 1
              ? `Pago de factura ${invoiceNums}`
              : `Pago de facturas ${invoiceNums}`
            : f.reference,
      }));

      return next;
    });
  }

  function updateAllocationAmount(invoiceId: string, raw: string) {
    const clean = raw.replace(',', '.');
    if (!isValidAmountInput(clean)) return;
    setAllocations((current) =>
      current.map((a) =>
        a.invoice_id === invoiceId ? { ...a, applied_amount: clean } : a
      )
    );
  }

  const amountReceived = moneyValue(form.amount_received);

  const municipalWithholding = form.apply_municipal_withholding
    ? moneyValue(form.municipal_withholding)
    : 0;

  const incomeTaxWithholding = form.apply_income_tax_withholding
    ? moneyValue(form.income_tax_withholding)
    : 0;

  const adjustmentNio = form.apply_adjustment
    ? moneyValue(form.adjustment_nio)
    : 0;

  const totalSelectedSubtotal = useMemo(
    () =>
      roundCents(
        allocations.reduce((sum, item) => sum + item.subtotal_nio, 0)
      ),
    [allocations]
  );

  const totalSelectedInvoiceAmount = useMemo(
    () =>
      roundCents(
        allocations.reduce((sum, item) => sum + item.invoice_total, 0)
      ),
    [allocations]
  );

  const totalAvailableBalance = useMemo(
    () =>
      roundCents(
        allocations.reduce((sum, item) => sum + item.available_balance, 0)
      ),
    [allocations]
  );

  const automaticMunicipalWithholding = roundCents(totalSelectedSubtotal * 0.01);
  const automaticIncomeTaxWithholding = roundCents(totalSelectedSubtotal * 0.02);

  const amountReceivedNio = toNio(
    amountReceived,
    form.payment_currency,
    exchangeRate
  );

  const municipalWithholdingNio = toNio(
    municipalWithholding,
    form.municipal_withholding_currency,
    exchangeRate
  );

  const incomeTaxWithholdingNio = toNio(
    incomeTaxWithholding,
    form.income_tax_withholding_currency,
    exchangeRate
  );

  const totalWithoutAdjustment = useMemo(
    () =>
      roundCents(
        amountReceivedNio + municipalWithholdingNio + incomeTaxWithholdingNio
      ),
    [amountReceivedNio, municipalWithholdingNio, incomeTaxWithholdingNio]
  );

  const remainingBeforeAdjustment =
    allocations.length > 0
      ? roundCents(totalAvailableBalance - totalWithoutAdjustment)
      : 0;

  const adjustmentEligible =
    allocations.length > 0 &&
    totalWithoutAdjustment > 0 &&
    remainingBeforeAdjustment > 0 &&
    remainingBeforeAdjustment <= MAX_ADJUSTMENT_NIO;

  const suggestedAdjustment = adjustmentEligible
    ? Math.min(roundCents(remainingBeforeAdjustment), MAX_ADJUSTMENT_NIO)
    : 0;

  const totalApplied = useMemo(
    () => roundCents(totalWithoutAdjustment + adjustmentNio),
    [totalWithoutAdjustment, adjustmentNio]
  );

  const balanceAfterPayment =
    allocations.length > 0
      ? Math.max(roundCents(totalAvailableBalance - totalApplied), 0)
      : 0;

  useEffect(() => {
    if (!adjustmentEligible) {
      setForm((current) => {
        if (!current.apply_adjustment && current.adjustment_nio === '') {
          return current;
        }

        return {
          ...current,
          apply_adjustment: false,
          adjustment_nio: '',
        };
      });

      return;
    }

    setForm((current) => {
      if (current.apply_adjustment) {
        return current;
      }

      return {
        ...current,
        adjustment_nio: suggestedAdjustment.toFixed(2),
      };
    });
  }, [adjustmentEligible, suggestedAdjustment]);

  // Si hay exactamente 1 factura seleccionada, sincronizar su monto aplicado automáticamente
  useEffect(() => {
    if (allocations.length !== 1) return;
    const formatted = totalApplied > 0 ? totalApplied.toFixed(2) : '';
    setAllocations((current) => {
      if (current.length !== 1 || current[0].applied_amount === formatted) {
        return current;
      }
      return [{ ...current[0], applied_amount: formatted }];
    });
  }, [allocations.length, totalApplied]);

  function distributeAutomatically() {
    let remaining = totalApplied;
    setAllocations((current) =>
      current.map((item) => {
        const assign = Math.min(roundCents(remaining), item.available_balance);
        remaining = Math.max(roundCents(remaining - assign), 0);
        return {
          ...item,
          applied_amount: assign > 0 ? assign.toFixed(2) : '0.00',
        };
      })
    );
  }

  const totalDistributed = useMemo(
    () =>
      roundCents(
        allocations.reduce((sum, item) => sum + moneyValue(item.applied_amount), 0)
      ),
    [allocations]
  );

  const filteredMunicipalities = useMemo(() => {
    const query = normalizeText(municipalitySearch);

    return municipalities
      .filter((municipality) =>
        !query
          ? true
          : normalizeText(
              `${municipality.name} ${municipality.department}`
            ).includes(query)
      )
      .slice(0, 12);
  }, [municipalities, municipalitySearch]);

  function validateRetentionData(): string | null {
    if (form.apply_municipal_withholding && municipalWithholding > 0) {
      if (allocations.length === 0) {
        return 'Para registrar una retención municipal primero vincula al menos una factura.';
      }

      if (!form.municipal_municipality.trim()) {
        return 'Selecciona el municipio de la retención municipal.';
      }

      if (
        form.municipal_status === 'recibida' &&
        !form.municipal_document_code.trim()
      ) {
        return 'Escribe el código de la constancia municipal.';
      }

      if (
        form.municipal_status === 'recibida' &&
        !form.municipal_retention_date
      ) {
        return 'Indica la fecha de retención municipal.';
      }
    }

    if (form.apply_income_tax_withholding && incomeTaxWithholding > 0) {
      if (allocations.length === 0) {
        return 'Para registrar una retención IR primero vincula al menos una factura.';
      }

      if (
        form.income_tax_status === 'recibida' &&
        !form.income_tax_document_code.trim()
      ) {
        return 'Escribe el código de la constancia IR.';
      }

      if (
        form.income_tax_status === 'recibida' &&
        !form.income_tax_retention_date
      ) {
        return 'Indica la fecha de retención IR.';
      }
    }

    return null;
  }

  function validateAdjustment(): string | null {
    if (!form.apply_adjustment) {
      return null;
    }

    if (!adjustmentEligible) {
      return 'El ajuste solo puede utilizarse para una diferencia de hasta C$ 5.00.';
    }

    if (adjustmentNio <= 0) {
      return 'El monto del ajuste debe ser mayor que cero.';
    }

    if (adjustmentNio > MAX_ADJUSTMENT_NIO) {
      return 'El ajuste no puede superar C$ 5.00.';
    }

    if (adjustmentNio > remainingBeforeAdjustment) {
      return `El ajuste no puede superar la diferencia pendiente de ${nio(
        remainingBeforeAdjustment
      )}.`;
    }

    return null;
  }

  function validateBankData(requireMethod: boolean): string | null {
    if (!form.payment_method) {
      return requireMethod ? 'Selecciona la forma de pago.' : null;
    }

    if (form.payment_method === 'transferencia') {
      if (!form.transfer_bank) {
        return 'Selecciona el banco receptor.';
      }

      if (form.transfer_currency !== form.payment_currency) {
        return 'La moneda de la cuenta debe coincidir con la moneda recibida.';
      }
    }

    if (form.payment_method === 'cheque') {
      if (!form.check_issuer_bank) {
        return 'Selecciona el banco emisor del cheque.';
      }

      if (!form.check_deposit_bank) {
        return 'Selecciona el banco donde se depositó.';
      }

      if (form.check_deposit_currency !== form.payment_currency) {
        return 'La moneda de depósito debe coincidir con la moneda del cheque.';
      }
    }

    return null;
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const cleanReceiptNumber = receiptNumber.trim();

    if (!cleanReceiptNumber) {
      setErrorMessage('Escribe el número de recibo.');
      return;
    }

    if (!/^\d+$/.test(cleanReceiptNumber)) {
      setErrorMessage('El número de recibo debe contener únicamente números.');
      return;
    }

    if (!form.receipt_date) {
      setErrorMessage('Selecciona la fecha del recibo.');
      return;
    }

    const hasLinkedInvoices = allocations.length > 0;

    if (hasLinkedInvoices) {
      if (!selectedClientId) {
        setErrorMessage('Selecciona el cliente.');
        return;
      }

      if (totalApplied <= 0) {
        setErrorMessage(
          'Ingresa un monto recibido, una retención o un ajuste válido.'
        );
        return;
      }

      if (totalWithoutAdjustment > totalAvailableBalance) {
        setErrorMessage(
          `El total aplicado antes del ajuste (${nio(
            totalWithoutAdjustment
          )}) no puede superar el saldo disponible (${nio(
            totalAvailableBalance
          )}).`
        );
        return;
      }

      const adjustmentError = validateAdjustment();
      if (adjustmentError) {
        setErrorMessage(adjustmentError);
        return;
      }

      if (totalApplied > totalAvailableBalance) {
        setErrorMessage(
          `El total aplicado (${nio(
            totalApplied
          )}) no puede superar el saldo disponible (${nio(
            totalAvailableBalance
          )}).`
        );
        return;
      }

      if (allocations.length > 1) {
        for (const item of allocations) {
          const val = moneyValue(item.applied_amount);
          if (val <= 0) {
            setErrorMessage(
              `Indica el monto aplicado a la factura #${item.invoice_number} (o desmárcala).`
            );
            return;
          }
          if (val > item.available_balance) {
            setErrorMessage(
              `El monto aplicado a la factura #${item.invoice_number} (${nio(
                val
              )}) supera su saldo disponible (${nio(item.available_balance)}).`
            );
            return;
          }
        }

        if (Math.abs(totalDistributed - totalApplied) > 0.01) {
          setErrorMessage(
            `La suma aplicada por factura (${nio(
              totalDistributed
            )}) debe coincidir con el total del recibo (${nio(
              totalApplied
            )}). Usa "Distribuir automático" o ajusta los montos.`
          );
          return;
        }
      }
    }

    const bankError = validateBankData(hasLinkedInvoices || totalApplied > 0);
    if (bankError) {
      setErrorMessage(bankError);
      return;
    }

    const retentionError = validateRetentionData();
    if (retentionError) {
      setErrorMessage(retentionError);
      return;
    }

    setSaving(true);

    // Con 1 sola factura se guarda invoice_id para que el trigger sync_receipt_allocation la sincronice;
    // con 0 o con 2+ facturas se guarda NULL para que el trigger no asigne todo a una sola factura.
    const singleInvoiceId =
      allocations.length === 1 ? allocations[0].invoice_id : null;
    const fallbackRetentionInvoiceId = allocations[0]?.invoice_id || null;

    const receiptPayload = {
      company,
      receipt_number: cleanReceiptNumber,
      invoice_id: singleInvoiceId,
      client_id: selectedClientId || null,
      receipt_date: form.receipt_date,

      payment_currency: form.payment_currency,
      exchange_rate: exchangeRate,

      amount_received: amountReceived,
      amount_received_nio: amountReceivedNio,

      municipal_withholding: municipalWithholding,
      municipal_withholding_currency: form.municipal_withholding_currency,
      municipal_withholding_nio: municipalWithholdingNio,

      income_tax_withholding: incomeTaxWithholding,
      income_tax_withholding_currency: form.income_tax_withholding_currency,
      income_tax_withholding_nio: incomeTaxWithholdingNio,

      adjustment_nio: adjustmentNio,

      payment_method: form.payment_method || null,

      transfer_bank:
        form.payment_method === 'transferencia'
          ? form.transfer_bank || null
          : null,

      transfer_currency:
        form.payment_method === 'transferencia'
          ? form.transfer_currency
          : null,

      check_issuer_bank:
        form.payment_method === 'cheque'
          ? form.check_issuer_bank || null
          : null,

      check_number:
        form.payment_method === 'cheque'
          ? form.check_number.trim() || null
          : null,

      check_deposit_bank:
        form.payment_method === 'cheque'
          ? form.check_deposit_bank || null
          : null,

      check_deposit_currency:
        form.payment_method === 'cheque' ? form.check_deposit_currency : null,

      reference: form.reference.trim() || null,
      notes: form.notes.trim() || null,
    };

    const receiptResult = existingReceipt
      ? await supabase
          .from('payment_receipts')
          .update(receiptPayload)
          .eq('id', existingReceipt.id)
          .select('id')
          .single()
      : await supabase
          .from('payment_receipts')
          .insert(receiptPayload)
          .select('id')
          .single();

    const receipt = receiptResult.data;
    const receiptError = receiptResult.error;

    if (receiptError || !receipt) {
      setSaving(false);
      setErrorMessage(
        receiptError?.code === '23505'
          ? `Ese número de recibo ya existe en ${company}.`
          : receiptError?.message || 'No se pudo guardar el recibo.'
      );
      return;
    }

    // Sincronizar payment_receipt_allocations:
    // - Si es edición y pasó a 0 o 2+ facturas, limpiar asignaciones previas antes de insertar las nuevas.
    // - Si pasó de 2+ facturas a 1 factura, limpiar las demás facturas distintas de singleInvoiceId.
    if (existingReceipt) {
      if (allocations.length === 1 && singleInvoiceId) {
        const { error: cleanOtherError } = await supabase
          .from('payment_receipt_allocations')
          .delete()
          .eq('receipt_id', existingReceipt.id)
          .neq('invoice_id', singleInvoiceId);

        if (cleanOtherError) {
          setSaving(false);
          setErrorMessage(
            `El recibo se actualizó, pero no se pudieron limpiar las facturas anteriores: ${cleanOtherError.message}`
          );
          return;
        }
      } else {
        const { error: deleteAllocError } = await supabase
          .from('payment_receipt_allocations')
          .delete()
          .eq('receipt_id', existingReceipt.id);

        if (deleteAllocError) {
          setSaving(false);
          setErrorMessage(
            `El recibo se actualizó, pero no se pudieron actualizar sus facturas: ${deleteAllocError.message}`
          );
          return;
        }
      }
    }

    if (allocations.length > 1) {
      const allocRows = allocations.map((item) => ({
        receipt_id: receipt.id,
        invoice_id: item.invoice_id,
        applied_amount_nio: moneyValue(item.applied_amount),
      }));

      const { error: allocError } = await supabase
        .from('payment_receipt_allocations')
        .insert(allocRows);

      if (allocError) {
        setSaving(false);
        setErrorMessage(
          `El recibo se guardó, pero falló la vinculación de facturas: ${allocError.message}`
        );
        return;
      }
    }

    const retentionRows = [];

    if (
      form.apply_municipal_withholding &&
      municipalWithholding > 0 &&
      selectedClientId &&
      fallbackRetentionInvoiceId
    ) {
      retentionRows.push({
        invoice_id: form.municipal_invoice_id || fallbackRetentionInvoiceId,
        client_id: selectedClientId,
        receipt_id: receipt.id,
        retention_type: 'municipal',
        amount: municipalWithholding,
        currency: form.municipal_withholding_currency,
        exchange_rate: exchangeRate,
        document_code:
          form.municipal_status === 'recibida'
            ? form.municipal_document_code.trim()
            : null,
        municipality: form.municipal_municipality.trim(),
        document_status: form.municipal_status,
        pending_reason:
          form.municipal_status === 'pendiente'
            ? form.municipal_pending_reason
            : null,
        retention_date: form.municipal_retention_date || null,
        received_date:
          form.municipal_status === 'recibida'
            ? form.municipal_received_date || null
            : null,
        notes: form.notes.trim() || null,
      });
    }

    if (
      form.apply_income_tax_withholding &&
      incomeTaxWithholding > 0 &&
      selectedClientId &&
      fallbackRetentionInvoiceId
    ) {
      retentionRows.push({
        invoice_id: form.income_tax_invoice_id || fallbackRetentionInvoiceId,
        client_id: selectedClientId,
        receipt_id: receipt.id,
        retention_type: 'ir',
        amount: incomeTaxWithholding,
        currency: form.income_tax_withholding_currency,
        exchange_rate: exchangeRate,
        document_code:
          form.income_tax_status === 'recibida'
            ? form.income_tax_document_code.trim()
            : null,
        municipality: null,
        document_status: form.income_tax_status,
        pending_reason:
          form.income_tax_status === 'pendiente'
            ? form.income_tax_pending_reason
            : null,
        retention_date: form.income_tax_retention_date || null,
        received_date:
          form.income_tax_status === 'recibida'
            ? form.income_tax_received_date || null
            : null,
        notes: form.notes.trim() || null,
      });
    }

    if (existingReceipt) {
      const { error: deleteRetentionError } = await supabase
        .from('retention_documents')
        .delete()
        .eq('receipt_id', existingReceipt.id);

      if (deleteRetentionError) {
        setSaving(false);
        setErrorMessage(
          `El recibo se actualizó, pero no se pudieron reemplazar sus retenciones: ${deleteRetentionError.message}`
        );
        return;
      }
    }

    if (retentionRows.length > 0) {
      const { error } = await supabase
        .from('retention_documents')
        .insert(retentionRows);

      if (error) {
        setSaving(false);
        setErrorMessage(
          `El recibo se guardó, pero falló la retención: ${error.message}`
        );
        return;
      }
    }

    setSaving(false);
    onSaved();
    onClose();
  }

  const totalIvaNio = roundCents(
    totalSelectedInvoiceAmount - totalSelectedSubtotal
  );

  const inputClass =
    'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-mcqc-petrol';

  const selectClass =
    'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-mcqc-petrol';

  const selectedClientName =
    clients.find((c) => c.id === selectedClientId)?.legal_name ||
    invoice?.legal_name ||
    '';

  return (
    <form onSubmit={save} className="space-y-4 overflow-y-auto">
      {/* Cabecera: Número, Fecha, Empresa y Cliente */}
      <div className="space-y-3 rounded-lg bg-slate-50 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <span className="block text-xs text-slate-500">Empresa *</span>
            {invoice && !existingReceipt ? (
              <div className="mt-1 font-semibold text-slate-800">{company}</div>
            ) : (
              <div className="mt-1 inline-flex gap-1 rounded-lg bg-slate-200/70 p-0.5">
                {(['MC', 'QC'] as Company[]).map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      if (c !== company) {
                        setCompany(c);
                        setAllocations([]);
                      }
                    }}
                    className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                      company === c
                        ? 'bg-mcqc-dark text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            )}
          </div>

          <label className="block">
            <span className="text-xs text-slate-500">Número de recibo *</span>
            <input
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-sm font-semibold text-mcqc-dark outline-none focus:border-mcqc-petrol"
              value={receiptNumber}
              onChange={(event) =>
                setReceiptNumber(event.target.value.replace(/\D/g, ''))
              }
              placeholder={loadingNumber ? 'Generando...' : '1'}
              inputMode="numeric"
              required
            />
          </label>

          <label className="block">
            <span className="text-xs text-slate-500">Fecha del recibo *</span>
            <DateInput
              required
              value={form.receipt_date}
              onChange={(val) => setField('receipt_date', val)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-mcqc-petrol"
            />
          </label>
        </div>

        {isStandaloneOrMulti ? (
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-medium text-slate-600">
                Cliente (opcional si lo vincularás después)
              </span>
              {selectedClientId && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedClientId('');
                    setAllocations([]);
                  }}
                  className="text-xs text-rose-600 hover:underline"
                >
                  Quitar cliente
                </button>
              )}
            </div>
            <ClientSearchInput
              clients={clients}
              value={selectedClientId}
              onChange={(id) => {
                setSelectedClientId(id);
                setAllocations([]);
              }}
              placeholder="Buscar cliente por nombre o RUC..."
            />
          </div>
        ) : (
          <div className="text-xs text-slate-600">
            Cliente: <strong className="text-slate-800">{selectedClientName}</strong>
          </div>
        )}

        {/* Selección de 1 o más facturas */}
        {selectedClientId && (
          <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">
                Facturas a aplicar ({allocations.length} seleccionada
                {allocations.length === 1 ? '' : 's'})
              </span>
              {allocations.length > 1 && totalApplied > 0 && (
                <button
                  type="button"
                  onClick={distributeAutomatically}
                  className="text-xs font-medium text-mcqc-petrol hover:underline"
                >
                  Distribuir automático ({nio(totalApplied)})
                </button>
              )}
            </div>

            {loadingInvoices ? (
              <p className="text-xs text-slate-400">Cargando facturas pendientes...</p>
            ) : candidateInvoices.length === 0 ? (
              <p className="text-xs text-slate-400">
                Este cliente no tiene facturas pendientes en {company}.
              </p>
            ) : (
              <div className="max-h-48 overflow-y-auto divide-y divide-slate-100">
                {candidateInvoices.map((inv) => {
                  const selected = allocations.find((a) => a.invoice_id === inv.id);
                  return (
                    <div
                      key={inv.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                    >
                      <label className="flex items-center gap-2 cursor-pointer min-w-0">
                        <input
                          type="checkbox"
                          checked={Boolean(selected)}
                          onChange={() => toggleInvoiceSelection(inv)}
                          className="h-4 w-4 shrink-0"
                        />
                        <span className="font-mono font-semibold text-mcqc-dark">
                          #{inv.invoice_number}
                        </span>
                        <span className="text-slate-400 font-mono">
                          {fmtDate(inv.invoice_date)}
                        </span>
                        <span className="text-slate-500 font-mono">
                          · Saldo: <strong className="text-rose-700">{nio(inv.available_balance)}</strong>
                        </span>
                      </label>

                      {selected && allocations.length > 1 && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-slate-400">Aplicar C$</span>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={selected.applied_amount}
                            onChange={(e) =>
                              updateAllocationAmount(inv.id, e.target.value)
                            }
                            placeholder="0.00"
                            className="w-28 rounded-md border border-slate-200 px-2 py-1 text-right font-mono text-xs outline-none focus:border-mcqc-petrol"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {allocations.length > 1 && (
              <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-xs font-mono">
                <span className="text-slate-500">Suma por factura:</span>
                <span
                  className={
                    Math.abs(totalDistributed - totalApplied) <= 0.01
                      ? 'font-semibold text-emerald-700'
                      : 'font-semibold text-rose-600'
                  }
                >
                  {nio(totalDistributed)} / {nio(totalApplied)}
                </span>
              </div>
            )}
          </div>
        )}

        {allocations.length > 0 && (
          <div className="grid grid-cols-2 gap-3 pt-1 sm:grid-cols-4 text-xs">
            <div>
              <div className="text-slate-500">Subtotal</div>
              <div className="font-semibold text-slate-800">
                {nio(totalSelectedSubtotal)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">IVA</div>
              <div className="font-semibold text-slate-800">
                {nio(totalIvaNio)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Total facturas</div>
              <div className="font-semibold text-slate-800">
                {nio(totalSelectedInvoiceAmount)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Saldo pendiente</div>
              <div className="font-semibold text-rose-700">
                {nio(totalAvailableBalance)}
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-800">
          Monto recibido
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_150px]">
          <label>
            <span className="mb-1 block text-sm font-medium">
              Importe recibido {allocations.length > 0 ? '*' : ''}
            </span>

            <input
              className={inputClass}
              type="text"
              inputMode="decimal"
              value={form.amount_received}
              onChange={(event) =>
                setField('amount_received', event.target.value)
              }
              placeholder="0.00"
            />
          </label>

          <label>
            <span className="mb-1 block text-sm font-medium">Moneda</span>

            <select
              className={selectClass}
              value={form.payment_currency}
              onChange={(event) =>
                setField('payment_currency', event.target.value as Currency)
              }
            >
              <option value="NIO">Córdobas</option>
              <option value="USD">Dólares</option>
            </select>
          </label>
        </div>

        <p className="mt-3 text-xs text-slate-500">
          Tipo de cambio: <strong>C$ {exchangeRate.toFixed(4)}</strong>
        </p>

        <p className="mt-1 text-sm">
          Equivalente en córdobas: <strong>{nio(amountReceivedNio)}</strong>
        </p>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <label className="flex cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            checked={form.apply_municipal_withholding}
            onChange={(event) => {
              const enabled = event.target.checked;

              setField('apply_municipal_withholding', enabled);

              if (!enabled) {
                setField('municipal_withholding', '');
                setField('municipal_municipality', '');
                setField('municipal_document_code', '');
                setField('municipal_received_date', '');
                setMunicipalitySearch('');
              }
            }}
            className="h-4 w-4"
          />

          <span className="text-sm font-semibold text-slate-800">
            Aplicar retención municipal del 1%
          </span>
        </label>

        {form.apply_municipal_withholding && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {allocations.length > 1 && (
                <label className="sm:col-span-2">
                  <span className="mb-1 block text-sm font-medium">
                    Factura asociada a la constancia municipal
                  </span>
                  <select
                    className={selectClass}
                    value={form.municipal_invoice_id}
                    onChange={(e) => setField('municipal_invoice_id', e.target.value)}
                  >
                    {allocations.map((a) => (
                      <option key={a.invoice_id} value={a.invoice_id}>
                        Factura #{a.invoice_number}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label>
                <span className="mb-1 block text-sm font-medium">
                  Monto retenido
                </span>

                <input
                  className={inputClass}
                  type="text"
                  inputMode="decimal"
                  value={form.municipal_withholding}
                  onChange={(event) =>
                    setField('municipal_withholding', event.target.value)
                  }
                  placeholder="0.00"
                />

                <p className="mt-1 text-xs text-slate-500">
                  Calculado sobre subtotal: {nio(automaticMunicipalWithholding)}
                  . Puedes dejarlo vacío o escribir el monto del documento
                  físico.
                </p>
              </label>

              <label>
                <span className="mb-1 block text-sm font-medium">Moneda</span>

                <select
                  className={selectClass}
                  value={form.municipal_withholding_currency}
                  onChange={(event) =>
                    setField(
                      'municipal_withholding_currency',
                      event.target.value as Currency
                    )
                  }
                >
                  <option value="NIO">Córdobas</option>
                  <option value="USD">Dólares</option>
                </select>
              </label>

              <label>
                <span className="mb-1 block text-sm font-medium">
                  Estado de la constancia
                </span>

                <select
                  className={selectClass}
                  value={form.municipal_status}
                  onChange={(event) =>
                    setField(
                      'municipal_status',
                      event.target.value as RetentionStatus
                    )
                  }
                >
                  <option value="pendiente">
                    Pendiente de recibir/retirar
                  </option>
                  <option value="recibida">Documento recibido</option>
                </select>
              </label>

              {form.municipal_status === 'pendiente' && (
                <label>
                  <span className="mb-1 block text-sm font-medium">
                    Situación
                  </span>

                  <select
                    className={selectClass}
                    value={form.municipal_pending_reason}
                    onChange={(event) =>
                      setField(
                        'municipal_pending_reason',
                        event.target.value as 'por_recibir' | 'por_retirar'
                      )
                    }
                  >
                    <option value="por_recibir">
                      El cliente debe entregarla
                    </option>
                    <option value="por_retirar">Está lista para retirar</option>
                  </select>
                </label>
              )}

              {form.municipal_status === 'recibida' && (
                <label>
                  <span className="mb-1 block text-sm font-medium">
                    Fecha de retención *
                  </span>

                  <DateInput
                    required
                    value={form.municipal_retention_date}
                    onChange={(value) =>
                      setField('municipal_retention_date', value)
                    }
                  />
                </label>
              )}

              <label className="sm:col-span-2">
                <span className="mb-1 block text-sm font-medium">
                  Municipio de la retención *
                </span>

                <input
                  className={inputClass}
                  value={form.municipal_municipality || municipalitySearch}
                  onChange={(event) => {
                    setMunicipalitySearch(event.target.value);
                    setField('municipal_municipality', '');
                  }}
                  placeholder={
                    loadingMunicipalities
                      ? 'Cargando municipios...'
                      : 'Buscar municipio...'
                  }
                />

                {municipalitySearch && !form.municipal_municipality && (
                  <div className="mt-1 max-h-44 overflow-y-auto rounded-lg border bg-white shadow">
                    {filteredMunicipalities.map((municipality) => (
                      <button
                        key={municipality.id}
                        type="button"
                        onClick={() => {
                          setField('municipal_municipality', municipality.name);
                          setMunicipalitySearch(municipality.name);
                        }}
                        className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
                      >
                        <b>{municipality.name}</b>{' '}
                        <span className="text-xs text-slate-500">
                          · {municipality.department}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </label>

              {form.municipal_status === 'recibida' && (
                <>
                  <label>
                    <span className="mb-1 block text-sm font-medium">
                      Código de constancia *
                    </span>

                    <input
                      className={inputClass}
                      value={form.municipal_document_code}
                      onChange={(event) =>
                        setField('municipal_document_code', event.target.value)
                      }
                    />
                  </label>

                  <label>
                    <span className="mb-1 block text-sm font-medium">
                      Fecha de recepción de la retención
                      <span className="ml-1 text-xs font-normal text-slate-500">
                        (opcional)
                      </span>
                    </span>

                    <DateInput
                      value={form.municipal_received_date}
                      onChange={(value) =>
                        setField('municipal_received_date', value)
                      }
                    />
                  </label>
                </>
              )}
            </div>

            <p className="text-sm">
              Equivalente en córdobas:{' '}
              <strong>{nio(municipalWithholdingNio)}</strong>
            </p>
          </div>
        )}
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <label className="flex cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            checked={form.apply_income_tax_withholding}
            onChange={(event) => {
              const enabled = event.target.checked;

              setField('apply_income_tax_withholding', enabled);

              if (!enabled) {
                setField('income_tax_withholding', '');
                setField('income_tax_document_code', '');
                setField('income_tax_received_date', '');
              }
            }}
            className="h-4 w-4"
          />

          <span className="text-sm font-semibold text-slate-800">
            Aplicar retención IR del 2%
          </span>
        </label>

        {form.apply_income_tax_withholding && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {allocations.length > 1 && (
                <label className="sm:col-span-2">
                  <span className="mb-1 block text-sm font-medium">
                    Factura asociada a la constancia IR
                  </span>
                  <select
                    className={selectClass}
                    value={form.income_tax_invoice_id}
                    onChange={(e) => setField('income_tax_invoice_id', e.target.value)}
                  >
                    {allocations.map((a) => (
                      <option key={a.invoice_id} value={a.invoice_id}>
                        Factura #{a.invoice_number}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label>
                <span className="mb-1 block text-sm font-medium">
                  Monto retenido
                </span>

                <input
                  className={inputClass}
                  type="text"
                  inputMode="decimal"
                  value={form.income_tax_withholding}
                  onChange={(event) =>
                    setField('income_tax_withholding', event.target.value)
                  }
                  placeholder="0.00"
                />

                <p className="mt-1 text-xs text-slate-500">
                  Calculado sobre subtotal: {nio(automaticIncomeTaxWithholding)}
                  . Puedes dejarlo vacío o escribir el monto del documento
                  físico.
                </p>
              </label>

              <label>
                <span className="mb-1 block text-sm font-medium">Moneda</span>

                <select
                  className={selectClass}
                  value={form.income_tax_withholding_currency}
                  onChange={(event) =>
                    setField(
                      'income_tax_withholding_currency',
                      event.target.value as Currency
                    )
                  }
                >
                  <option value="NIO">Córdobas</option>
                  <option value="USD">Dólares</option>
                </select>
              </label>

              <label>
                <span className="mb-1 block text-sm font-medium">
                  Estado de la constancia
                </span>

                <select
                  className={selectClass}
                  value={form.income_tax_status}
                  onChange={(event) =>
                    setField(
                      'income_tax_status',
                      event.target.value as RetentionStatus
                    )
                  }
                >
                  <option value="pendiente">
                    Pendiente de recibir/retirar
                  </option>
                  <option value="recibida">Documento recibido</option>
                </select>
              </label>

              {form.income_tax_status === 'pendiente' && (
                <label>
                  <span className="mb-1 block text-sm font-medium">
                    Situación
                  </span>

                  <select
                    className={selectClass}
                    value={form.income_tax_pending_reason}
                    onChange={(event) =>
                      setField(
                        'income_tax_pending_reason',
                        event.target.value as 'por_recibir' | 'por_retirar'
                      )
                    }
                  >
                    <option value="por_recibir">
                      El cliente debe entregarla
                    </option>
                    <option value="por_retirar">Está lista para retirar</option>
                  </select>
                </label>
              )}

              {form.income_tax_status === 'recibida' && (
                <label>
                  <span className="mb-1 block text-sm font-medium">
                    Fecha de retención *
                  </span>

                  <DateInput
                    required
                    value={form.income_tax_retention_date}
                    onChange={(value) =>
                      setField('income_tax_retention_date', value)
                    }
                  />
                </label>
              )}

              {form.income_tax_status === 'recibida' && (
                <>
                  <label>
                    <span className="mb-1 block text-sm font-medium">
                      Código de constancia *
                    </span>

                    <input
                      className={inputClass}
                      value={form.income_tax_document_code}
                      onChange={(event) =>
                        setField('income_tax_document_code', event.target.value)
                      }
                    />
                  </label>

                  <label>
                    <span className="mb-1 block text-sm font-medium">
                      Fecha de recepción de la retención
                      <span className="ml-1 text-xs font-normal text-slate-500">
                        (opcional)
                      </span>
                    </span>

                    <DateInput
                      value={form.income_tax_received_date}
                      onChange={(value) =>
                        setField('income_tax_received_date', value)
                      }
                    />
                  </label>
                </>
              )}
            </div>

            <p className="text-sm">
              Equivalente en córdobas:{' '}
              <strong>{nio(incomeTaxWithholdingNio)}</strong>
            </p>
          </div>
        )}
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-800">
          Forma de pago
        </h2>

        <select
          className={selectClass}
          value={form.payment_method}
          onChange={(event) =>
            setField('payment_method', event.target.value as PaymentMethod | '')
          }
        >
          <option value="">Selecciona una forma de pago</option>
          <option value="transferencia">Transferencia</option>
          <option value="cheque">Cheque</option>
          <option value="efectivo">Efectivo</option>
        </select>
      </div>

      {form.payment_method === 'transferencia' && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
          <h2 className="mb-3 text-sm font-semibold text-blue-900">
            Datos de la transferencia
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label>
              <span className="mb-1 block text-sm font-medium">
                Banco receptor *
              </span>

              <select
                className={selectClass}
                value={form.transfer_bank}
                onChange={(event) =>
                  setField(
                    'transfer_bank',
                    event.target.value as TransferBank | ''
                  )
                }
              >
                <option value="">Selecciona el banco</option>
                <option value="BANPRO">Banpro</option>
                <option value="AVANZ">Avanz</option>
                <option value="N/D">N/D</option>
              </select>
            </label>

            <label>
              <span className="mb-1 block text-sm font-medium">
                Moneda de la cuenta *
              </span>

              <select
                className={selectClass}
                value={form.transfer_currency}
                onChange={(event) =>
                  setField('transfer_currency', event.target.value as Currency)
                }
              >
                <option value="NIO">Córdobas</option>
                <option value="USD">Dólares</option>
              </select>
            </label>
          </div>

          <p className="mt-3 text-xs text-blue-800">
            Cuenta: {form.transfer_bank || 'Sin banco'}{' '}
            {currencyLabel(form.transfer_currency)}
          </p>
        </div>
      )}

      {form.payment_method === 'cheque' && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
          <h2 className="mb-3 text-sm font-semibold text-amber-900">
            Datos del cheque
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label>
              <span className="mb-1 block text-sm font-medium">
                Banco emisor *
              </span>

              <select
                className={selectClass}
                value={form.check_issuer_bank}
                onChange={(event) =>
                  setField(
                    'check_issuer_bank',
                    event.target.value as CheckIssuerBank | ''
                  )
                }
              >
                <option value="">Selecciona el banco emisor</option>
                <option value="BAC">BAC</option>
                <option value="BANPRO">Banpro</option>
                <option value="AVANZ">Avanz</option>
                <option value="LAFISE">Lafise</option>
                <option value="BDF">BDF</option>
                <option value="FICOHSA">Ficohsa</option>
                <option value="BCN">BCN</option>
                <option value="N/D">N/D</option>
              </select>
            </label>

            <label>
              <span className="mb-1 block text-sm font-medium">
                Número de cheque
                <span className="ml-1 text-xs font-normal text-slate-500">
                  (opcional)
                </span>
              </span>

              <input
                className={inputClass}
                value={form.check_number}
                onChange={(event) =>
                  setField('check_number', event.target.value)
                }
              />
            </label>

            <label>
              <span className="mb-1 block text-sm font-medium">
                Banco donde se depositó *
              </span>

              <select
                className={selectClass}
                value={form.check_deposit_bank}
                onChange={(event) =>
                  setField(
                    'check_deposit_bank',
                    event.target.value as TransferBank | ''
                  )
                }
              >
                <option value="">Selecciona el banco</option>
                <option value="BANPRO">Banpro</option>
                <option value="AVANZ">Avanz</option>
                <option value="N/D">N/D</option>
              </select>
            </label>

            <label>
              <span className="mb-1 block text-sm font-medium">
                Moneda de depósito *
              </span>

              <select
                className={selectClass}
                value={form.check_deposit_currency}
                onChange={(event) =>
                  setField(
                    'check_deposit_currency',
                    event.target.value as Currency
                  )
                }
              >
                <option value="NIO">Córdobas</option>
                <option value="USD">Dólares</option>
              </select>
            </label>
          </div>

          <p className="mt-3 text-xs text-amber-800">
            Depósito: {form.check_deposit_bank || 'Sin banco'}{' '}
            {currencyLabel(form.check_deposit_currency)}
          </p>
        </div>
      )}

      {adjustmentEligible && (
        <div className="rounded-lg border border-violet-200 bg-violet-50 p-4">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={form.apply_adjustment}
              onChange={(event) => {
                const enabled = event.target.checked;

                setField('apply_adjustment', enabled);

                if (enabled) {
                  setField('adjustment_nio', suggestedAdjustment.toFixed(2));
                } else {
                  setField('adjustment_nio', '');
                }
              }}
              className="mt-1 h-4 w-4"
            />

            <span>
              <span className="block text-sm font-semibold text-violet-900">
                Aplicar ajuste por diferencia
              </span>

              <span className="mt-1 block text-xs text-violet-800">
                Existe una diferencia de{' '}
                <strong>{nio(remainingBeforeAdjustment)}</strong>. Este ajuste
                es opcional y no se registra como dinero recibido.
              </span>
            </span>
          </label>

          {form.apply_adjustment && (
            <label className="mt-4 block max-w-xs">
              <span className="mb-1 block text-sm font-medium text-violet-900">
                Ajuste en córdobas
              </span>

              <input
                className={inputClass}
                type="text"
                inputMode="decimal"
                value={form.adjustment_nio}
                onChange={(event) =>
                  setField('adjustment_nio', event.target.value)
                }
                placeholder="0.00"
              />

              <span className="mt-1 block text-xs text-violet-700">
                Máximo permitido:{' '}
                {nio(Math.min(MAX_ADJUSTMENT_NIO, remainingBeforeAdjustment))}
              </span>
            </label>
          )}
        </div>
      )}

      <label className="block">
        <span className="mb-1 block text-sm font-medium">Referencia</span>

        <input
          className={inputClass}
          value={form.reference}
          onChange={(event) => setField('reference', event.target.value)}
          placeholder="Pago de factura"
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium">Observaciones</span>

        <textarea
          className={inputClass}
          rows={3}
          value={form.notes}
          onChange={(event) => setField('notes', event.target.value)}
          placeholder="Observaciones opcionales"
        />
      </label>

      <div className="rounded-lg border border-teal-200 bg-teal-50 p-4">
        <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-4">
          <div>
            <div className="text-slate-500">Total sin ajuste</div>

            <div className="font-bold text-slate-800">
              {nio(totalWithoutAdjustment)}
            </div>
          </div>

          <div>
            <div className="text-slate-500">Ajuste</div>

            <div className="font-bold text-violet-700">
              {nio(adjustmentNio)}
            </div>
          </div>

          <div>
            <div className="text-slate-500">Total aplicado</div>

            <div className="font-bold text-teal-800">{nio(totalApplied)}</div>
          </div>

          <div>
            <div className="text-slate-500">Saldo después del pago</div>

            <div className="font-bold text-slate-800">
              {allocations.length > 0 ? nio(balanceAfterPayment) : 'Por vincular'}
            </div>
          </div>
        </div>

        <div className="mt-3 border-t border-teal-200 pt-3 text-xs text-slate-600">
          Tipo de cambio: <strong>C$ {exchangeRate.toFixed(4)}</strong>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {errorMessage}
        </div>
      )}

      <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
        >
          Cancelar
        </button>

        <button
          type="submit"
          disabled={saving || loadingNumber}
          className="rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-semibold text-white hover:bg-mcqc-dark disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving
            ? 'Guardando...'
            : existingReceipt
              ? 'Guardar cambios'
              : 'Guardar recibo'}
        </button>
      </div>
    </form>
  );
}
