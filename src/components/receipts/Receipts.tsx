import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowUpDown,
  Ban,
  Calendar,
  Download,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { nio, todayISO } from '../../lib/format';
import { FALLBACK_VOID_REASONS } from '../../lib/settings';
import Modal from '../Modal';
import DateInput from '../DateInput';
import PaymentReceiptForm, {
  type ExistingReceipt,
  type ExistingReceiptAllocation,
} from '../PaymentReceiptForm';
import type { Company, VoidReasonItem } from '../../lib/types';
import ReceiptsListView from './ReceiptsListView';
import { ReceiptsCsvModal, ReceiptVoidModal } from './ReceiptModals';
import {
  compareReceiptNumbersDesc,
  MONTHS,
  nextReceiptNumberForCompany,
  PAYMENT_METHOD_LABELS,
  QUARTERS,
  type CsvCompanyScope,
  type DateFilterMode,
  type ReceiptAllocationSummary,
  type ReceiptRow,
  type ReceiptsProps,
  type ReceiptStatus,
  type SortOption,
} from './receiptUtils';

export default function Receipts({ isAdmin }: ReceiptsProps) {
  const today = todayISO();
  const currentYear = Number(today.slice(0, 4));
  const currentMonth = Number(today.slice(5, 7));
  const currentQuarter = Math.ceil(currentMonth / 3);

  const [receipts, setReceipts] = useState<ReceiptRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [defaultExchangeRate, setDefaultExchangeRate] = useState(36.6243);

  const [company, setCompany] = useState<Company>('MC');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todos' | ReceiptStatus>('todos');
  const [sortOption, setSortOption] = useState<SortOption>('receipt_desc');

  const [dateMode, setDateMode] = useState<DateFilterMode>('todas');
  const [filterYear, setFilterYear] = useState(currentYear);
  const [filterMonth, setFilterMonth] = useState(currentMonth);
  const [filterQuarter, setFilterQuarter] = useState(currentQuarter);
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvScope, setCsvScope] = useState<CsvCompanyScope>('TODAS');
  const [csvApplyFilters, setCsvApplyFilters] = useState(false);

  const [voidModalOpen, setVoidModalOpen] = useState(false);
  const [voidTarget, setVoidTarget] = useState<ReceiptRow | null>(null);
  const [voidCompany, setVoidCompany] = useState<Company>('MC');
  const [voidNumber, setVoidNumber] = useState('');
  const [voidDate, setVoidDate] = useState(todayISO());
  const [voidSaving, setVoidSaving] = useState(false);
  const [voidError, setVoidError] = useState<string | null>(null);
  const [voidReasons, setVoidReasons] = useState<VoidReasonItem[]>([]);
  const [voidReasonChoice, setVoidReasonChoice] = useState('');
  const [voidReasonCustom, setVoidReasonCustom] = useState('');

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editReceipt, setEditReceipt] = useState<ExistingReceipt | null>(null);
  const [editExchangeRate, setEditExchangeRate] = useState(36.6243);
  const [editLoading, setEditLoading] = useState(false);

  async function loadVoidReasons() {
    const { data, error } = await supabase
      .from('void_reasons')
      .select('id, label, active')
      .eq('active', true)
      .order('label');

    if (!error) {
      setVoidReasons((data || []) as VoidReasonItem[]);
    }
  }

  async function loadSettings() {
    const { data } = await supabase
      .from('app_settings')
      .select('exchange_rate')
      .eq('id', 1)
      .maybeSingle();

    if (data?.exchange_rate) {
      setDefaultExchangeRate(Number(data.exchange_rate));
    }
  }

  async function loadReceipts() {
    setLoading(true);
    setErrorMessage(null);

    const { data, error } = await supabase
      .from('payment_receipts')
      .select(
        `
        id,
        company,
        receipt_number,
        invoice_id,
        client_id,
        receipt_date,
        amount_received,
        municipal_withholding,
        income_tax_withholding,
        adjustment_nio,
        total_applied,
        payment_method,
        reference,
        status,
        voided_at,
        void_reason,
        payment_currency,
        exchange_rate,
        transfer_bank,
        transfer_currency,
        check_issuer_bank,
        check_number,
        check_deposit_bank,
        check_deposit_currency,
        notes,
        invoices (
          invoice_number
        ),
        clients (
          legal_name
        ),
        payment_receipt_allocations (
          invoice_id,
          applied_amount_nio,
          invoices (
            invoice_number
          )
        )
      `
      )
      .order('receipt_date', { ascending: false });

    if (error) {
      setErrorMessage(error.message);
      setReceipts([]);
      setLoading(false);
      return;
    }

    const rows: ReceiptRow[] = (data || []).map((row: any) => {
      const rawAllocs = Array.isArray(row.payment_receipt_allocations)
        ? row.payment_receipt_allocations
        : [];

      const allocations: ReceiptAllocationSummary[] = rawAllocs.map((a: any) => ({
        invoice_id: a.invoice_id,
        invoice_number: a.invoices?.invoice_number || '—',
        applied_amount_nio: Number(a.applied_amount_nio || 0),
      }));

      const invoiceNumbersList =
        allocations.length > 0
          ? allocations.map((a) => a.invoice_number)
          : row.invoices?.invoice_number
            ? [String(row.invoices.invoice_number)]
            : [];

      return {
        id: row.id,
        company: row.company,
        receipt_number: String(row.receipt_number || ''),
        invoice_id: row.invoice_id || null,
        client_id: row.client_id || null,
        receipt_date: row.receipt_date,
        amount_received: Number(row.amount_received || 0),
        municipal_withholding: Number(row.municipal_withholding || 0),
        income_tax_withholding: Number(row.income_tax_withholding || 0),
        adjustment_nio: Number(row.adjustment_nio || 0),
        total_applied: Number(row.total_applied || 0),
        payment_method: row.payment_method || null,
        reference: row.reference,
        status: row.status,
        voided_at: row.voided_at,
        void_reason: row.void_reason,
        invoice_number: invoiceNumbersList.length > 0 ? invoiceNumbersList.join(', ') : '—',
        invoice_numbers_list: invoiceNumbersList,
        allocations,
        legal_name: row.clients?.legal_name || '',
        payment_currency: row.payment_currency || 'NIO',
        exchange_rate: Number(row.exchange_rate || 0),
        transfer_bank: row.transfer_bank || null,
        transfer_currency: row.transfer_currency || null,
        check_issuer_bank: row.check_issuer_bank || null,
        check_number: row.check_number || null,
        check_deposit_bank: row.check_deposit_bank || null,
        check_deposit_currency: row.check_deposit_currency || null,
        notes: row.notes || null,
      };
    });

    setReceipts(rows);
    setLoading(false);
  }

  useEffect(() => {
    void loadReceipts();
    void loadVoidReasons();
    void loadSettings();
  }, []);

  const activeVoidReasons = useMemo(() => {
    const active = voidReasons.filter((v) => v.active);
    return active.length ? active : FALLBACK_VOID_REASONS;
  }, [voidReasons]);

  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear]);
    for (const r of receipts) {
      const y = Number((r.receipt_date || '').slice(0, 4));
      if (Number.isFinite(y) && y >= 2000) years.add(y);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [receipts, currentYear]);

  function matchesDateFilter(receipt: ReceiptRow): boolean {
    if (dateMode === 'todas') return true;
    const d = receipt.receipt_date;
    if (!d) return false;

    if (dateMode === 'mes') {
      const target = `${filterYear}-${String(filterMonth).padStart(2, '0')}`;
      return d.slice(0, 7) === target;
    }
    if (dateMode === 'trimestre') {
      const y = Number(d.slice(0, 4));
      const m = Number(d.slice(5, 7));
      return y === filterYear && Math.ceil(m / 3) === filterQuarter;
    }
    if (dateMode === 'anio') {
      return Number(d.slice(0, 4)) === filterYear;
    }
    if (dateMode === 'personalizado') {
      if (customFrom && d < customFrom) return false;
      if (customTo && d > customTo) return false;
      return true;
    }
    return true;
  }

  function matchesSearchAndStatus(receipt: ReceiptRow): boolean {
    if (statusFilter !== 'todos' && receipt.status !== statusFilter) {
      return false;
    }

    if (!matchesDateFilter(receipt)) {
      return false;
    }

    const query = search.trim().toLowerCase();
    if (!query) return true;

    return (
      receipt.receipt_number.toLowerCase().includes(query) ||
      receipt.invoice_number.toLowerCase().includes(query) ||
      receipt.legal_name.toLowerCase().includes(query) ||
      (receipt.payment_method || '').toLowerCase().includes(query) ||
      (receipt.reference || '').toLowerCase().includes(query) ||
      (receipt.void_reason || '').toLowerCase().includes(query)
    );
  }

  const companyReceipts = useMemo(
    () => receipts.filter((receipt) => receipt.company === company),
    [receipts, company]
  );

  const filteredReceipts = useMemo(() => {
    const result = companyReceipts.filter(matchesSearchAndStatus);

    return result.sort((first, second) => {
      if (sortOption === 'receipt_asc') {
        return compareReceiptNumbersDesc(
          second.receipt_number,
          first.receipt_number
        );
      }

      if (sortOption === 'date_desc') {
        return second.receipt_date.localeCompare(first.receipt_date);
      }

      if (sortOption === 'amount_desc') {
        return second.total_applied - first.total_applied;
      }

      return compareReceiptNumbersDesc(
        first.receipt_number,
        second.receipt_number
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    companyReceipts,
    search,
    statusFilter,
    sortOption,
    dateMode,
    filterYear,
    filterMonth,
    filterQuarter,
    customFrom,
    customTo,
  ]);

  const hasActiveFilters =
    statusFilter !== 'todos' ||
    dateMode !== 'todas' ||
    search.trim() !== '';

  function clearFilters() {
    setStatusFilter('todos');
    setDateMode('todas');
    setCustomFrom('');
    setCustomTo('');
    setSearch('');
  }

  const companyCount = (selectedCompany: Company) =>
    receipts.filter((receipt) => receipt.company === selectedCompany).length;

  const activeFiltered = filteredReceipts.filter(
    (receipt) => receipt.status === 'vigente'
  );

  const voidedCount = filteredReceipts.filter(
    (receipt) => receipt.status === 'anulado'
  ).length;

  const voidedPct =
    filteredReceipts.length > 0
      ? (voidedCount / filteredReceipts.length) * 100
      : 0;

  const totals = useMemo(
    () =>
      activeFiltered.reduce(
        (result, receipt) => ({
          received: result.received + receipt.amount_received,
          withholdings:
            result.withholdings +
            receipt.municipal_withholding +
            receipt.income_tax_withholding,
          adjustments: result.adjustments + receipt.adjustment_nio,
          applied: result.applied + receipt.total_applied,
        }),
        {
          received: 0,
          withholdings: 0,
          adjustments: 0,
          applied: 0,
        }
      ),
    [activeFiltered]
  );

  function openNewReceipt() {
    setErrorMessage(null);
    setEditReceipt(null);
    setEditExchangeRate(defaultExchangeRate);
    setFormModalOpen(true);
  }

  async function openEditReceipt(receipt: ReceiptRow) {
    setErrorMessage(null);
    setEditLoading(true);

    const invoiceIds =
      receipt.allocations.length > 0
        ? receipt.allocations.map((a) => a.invoice_id)
        : receipt.invoice_id
          ? [receipt.invoice_id]
          : [];

    let summaryRows: any[] = [];
    let subtotalMap = new Map<string, number>();

    if (invoiceIds.length > 0) {
      const [summaryResult, invSubtotalResult] = await Promise.all([
        supabase
          .from('invoice_payment_summary')
          .select('invoice_id, invoice_number, invoice_total, balance_due')
          .in('invoice_id', invoiceIds),
        supabase
          .from('invoices')
          .select('id, subtotal_nio')
          .in('id', invoiceIds),
      ]);

      if (summaryResult.error) {
        setEditLoading(false);
        setErrorMessage(summaryResult.error.message);
        return;
      }

      summaryRows = summaryResult.data || [];
      subtotalMap = new Map(
        (invSubtotalResult.data || []).map((r: any) => [
          r.id,
          Number(r.subtotal_nio || 0),
        ])
      );
    }

    const { data: retentionData, error: retentionError } = await supabase
      .from('retention_documents')
      .select(
        `
        invoice_id,
        retention_type,
        amount,
        currency,
        exchange_rate,
        document_code,
        municipality,
        document_status,
        pending_reason,
        retention_date,
        received_date,
        notes
        `
      )
      .eq('receipt_id', receipt.id);

    if (retentionError) {
      setEditLoading(false);
      setErrorMessage(retentionError.message);
      return;
    }

    const summaryById = new Map(summaryRows.map((r: any) => [r.invoice_id, r]));

    const allocList: ExistingReceiptAllocation[] =
      receipt.allocations.length > 0
        ? receipt.allocations.map((a) => {
            const s = summaryById.get(a.invoice_id);
            return {
              invoice_id: a.invoice_id,
              invoice_number: String(s?.invoice_number || a.invoice_number),
              applied_amount_nio: a.applied_amount_nio,
              invoice_total: Number(s?.invoice_total || 0),
              subtotal_nio: subtotalMap.get(a.invoice_id) || 0,
              balance_due: Number(s?.balance_due || 0),
            };
          })
        : receipt.invoice_id
          ? [
              {
                invoice_id: receipt.invoice_id,
                invoice_number: String(
                  summaryById.get(receipt.invoice_id)?.invoice_number ||
                    receipt.invoice_number
                ),
                applied_amount_nio: receipt.total_applied,
                invoice_total: Number(
                  summaryById.get(receipt.invoice_id)?.invoice_total || 0
                ),
                subtotal_nio: subtotalMap.get(receipt.invoice_id) || 0,
                balance_due: Number(
                  summaryById.get(receipt.invoice_id)?.balance_due || 0
                ),
              },
            ]
          : [];

    const municipal = (retentionData || []).find(
      (row: any) => row.retention_type === 'municipal'
    );

    const incomeTax = (retentionData || []).find(
      (row: any) => row.retention_type === 'ir'
    );

    const existing: ExistingReceipt = {
      id: receipt.id,
      company: receipt.company,
      client_id: receipt.client_id,
      receipt_number: receipt.receipt_number,
      receipt_date: receipt.receipt_date,

      amount_received: receipt.amount_received,
      total_applied: receipt.total_applied,
      payment_currency: receipt.payment_currency || 'NIO',

      municipal_withholding: Number(
        municipal?.amount || receipt.municipal_withholding || 0
      ),

      municipal_withholding_currency: (municipal?.currency || 'NIO') as
        | 'NIO'
        | 'USD',

      municipal_status: (municipal?.document_status || 'pendiente') as
        | 'pendiente'
        | 'recibida',

      municipal_pending_reason: (municipal?.pending_reason || 'por_recibir') as
        | 'por_recibir'
        | 'por_retirar',

      municipal_document_code: municipal?.document_code || '',
      municipal_retention_date: municipal?.retention_date || '',
      municipal_received_date: municipal?.received_date || '',
      municipal_municipality: municipal?.municipality || '',
      municipal_invoice_id: municipal?.invoice_id || allocList[0]?.invoice_id || '',

      income_tax_withholding: Number(
        incomeTax?.amount || receipt.income_tax_withholding || 0
      ),

      income_tax_withholding_currency: (incomeTax?.currency || 'NIO') as
        | 'NIO'
        | 'USD',

      income_tax_status: (incomeTax?.document_status || 'pendiente') as
        | 'pendiente'
        | 'recibida',

      income_tax_pending_reason: (incomeTax?.pending_reason || 'por_recibir') as
        | 'por_recibir'
        | 'por_retirar',

      income_tax_document_code: incomeTax?.document_code || '',
      income_tax_retention_date: incomeTax?.retention_date || '',
      income_tax_received_date: incomeTax?.received_date || '',
      income_tax_invoice_id: incomeTax?.invoice_id || allocList[0]?.invoice_id || '',

      payment_method: (receipt.payment_method || '') as
        | 'transferencia'
        | 'cheque'
        | 'efectivo'
        | '',

      transfer_bank: (receipt.transfer_bank || '') as 'BANPRO' | 'AVANZ' | '',
      transfer_currency: (receipt.transfer_currency || 'NIO') as 'NIO' | 'USD',

      check_issuer_bank: (receipt.check_issuer_bank || '') as any,
      check_number: receipt.check_number || '',

      check_deposit_bank: (receipt.check_deposit_bank || '') as
        | 'BANPRO'
        | 'AVANZ'
        | '',

      check_deposit_currency: (receipt.check_deposit_currency || 'NIO') as
        | 'NIO'
        | 'USD',

      adjustment_nio: receipt.adjustment_nio || 0,
      reference: receipt.reference || '',
      notes: receipt.notes || '',
      allocations: allocList,
    };

    setEditExchangeRate(Number(receipt.exchange_rate) || defaultExchangeRate);
    setEditReceipt(existing);
    setEditLoading(false);
    setFormModalOpen(true);
  }

  function closeFormModal() {
    setFormModalOpen(false);
    setEditReceipt(null);
  }

  function openVoidModal(receipt?: ReceiptRow) {
    setVoidError(null);
    setVoidTarget(receipt || null);
    const comp = receipt ? receipt.company : company;
    setVoidCompany(comp);
    setVoidNumber(
      receipt?.receipt_number || nextReceiptNumberForCompany(receipts, comp)
    );
    setVoidDate(todayISO());
    setVoidReasonCustom('');
    setVoidReasonChoice(activeVoidReasons[0]?.label || '__otro__');
    setVoidModalOpen(true);
  }

  async function saveVoid(e: FormEvent) {
    e.preventDefault();
    setVoidError(null);

    const num = voidNumber.trim();
    if (!num) {
      setVoidError('Escribe el número de recibo a anular.');
      return;
    }
    if (!voidDate) {
      setVoidError('Elige la fecha de anulación.');
      return;
    }

    const reason =
      voidReasonChoice === '__otro__'
        ? voidReasonCustom.trim()
        : voidReasonChoice.trim();

    if (!reason) {
      setVoidError('Selecciona o escribe el motivo de anulación.');
      return;
    }

    setVoidSaving(true);

    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id || null;

    if (voidTarget) {
      const { error } = await supabase
        .from('payment_receipts')
        .update({
          status: 'anulado',
          voided_at: new Date(`${voidDate}T12:00:00Z`).toISOString(),
          voided_by: userId,
          void_reason: reason,
        })
        .eq('id', voidTarget.id)
        .eq('status', 'vigente');

      setVoidSaving(false);

      if (error) {
        setVoidError(error.message);
        return;
      }
    } else {
      const { error } = await supabase.from('payment_receipts').insert({
        company: voidCompany,
        receipt_number: num,
        invoice_id: null,
        client_id: null,
        receipt_date: voidDate,
        payment_currency: 'NIO',
        exchange_rate: defaultExchangeRate,
        amount_received: 0,
        amount_received_nio: 0,
        municipal_withholding: 0,
        municipal_withholding_currency: 'NIO',
        municipal_withholding_nio: 0,
        income_tax_withholding: 0,
        income_tax_withholding_currency: 'NIO',
        income_tax_withholding_nio: 0,
        adjustment_nio: 0,
        payment_method: null,
        reference: null,
        notes: null,
        status: 'anulado',
        voided_at: new Date(`${voidDate}T12:00:00Z`).toISOString(),
        voided_by: userId,
        void_reason: reason,
      });

      setVoidSaving(false);

      if (error) {
        setVoidError(
          error.code === '23505'
            ? `El recibo ${num} ya existe (o está anulado) en ${voidCompany}.`
            : error.message
        );
        return;
      }
    }

    setVoidModalOpen(false);
    setVoidTarget(null);
    await loadReceipts();
  }

  async function reopenReceipt(receipt: ReceiptRow) {
    if (!isAdmin || receipt.status !== 'anulado') return;

    setErrorMessage(null);

    const { error } = await supabase
      .from('payment_receipts')
      .update({
        status: 'vigente',
        voided_at: null,
        voided_by: null,
        void_reason: null,
      })
      .eq('id', receipt.id)
      .eq('status', 'anulado');

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    await loadReceipts();
  }

  function openCsvModal() {
    setCsvScope('TODAS');
    setCsvApplyFilters(hasActiveFilters);
    setCsvModalOpen(true);
  }

  const csvRowsPreview = useMemo(() => {
    return receipts
      .filter((r) => {
        if (csvScope !== 'TODAS' && r.company !== csvScope) return false;
        if (csvApplyFilters && !matchesSearchAndStatus(r)) return false;
        return true;
      })
      .sort((a, b) => {
        const compCmp = a.company.localeCompare(b.company);
        if (compCmp !== 0) return compCmp;
        return compareReceiptNumbersDesc(a.receipt_number, b.receipt_number);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    receipts,
    csvScope,
    csvApplyFilters,
    statusFilter,
    search,
    dateMode,
    filterYear,
    filterMonth,
    filterQuarter,
    customFrom,
    customTo,
  ]);

  function exportCsv() {
    const header = [
      'Empresa',
      'Recibo',
      'Fecha',
      'Facturas',
      'Cliente',
      'Metodo_Pago',
      'Monto_Recibido',
      'Retenciones',
      'Ajuste',
      'Total_Aplicado',
      'Estado',
      'Referencia',
      'Motivo_Anulacion',
    ];

    const escapeValue = (value: unknown) =>
      `"${String(value ?? '').replace(/"/g, '""')}"`;

    const csvRows = csvRowsPreview.map((receipt) => [
      receipt.company,
      receipt.receipt_number,
      receipt.receipt_date,
      receipt.invoice_numbers_list.length > 0
        ? receipt.invoice_numbers_list.join(', ')
        : receipt.status === 'vigente'
          ? 'Por vincular'
          : '',
      receipt.legal_name || '',
      receipt.payment_method
        ? PAYMENT_METHOD_LABELS[receipt.payment_method]
        : '',
      receipt.amount_received,
      receipt.municipal_withholding + receipt.income_tax_withholding,
      receipt.adjustment_nio,
      receipt.total_applied,
      receipt.status,
      receipt.reference || '',
      receipt.void_reason || '',
    ]);

    const csv =
      '\uFEFF' +
      [header, ...csvRows]
        .map((row) => row.map(escapeValue).join(','))
        .join('\n');

    const blob = new Blob([csv], {
      type: 'text/csv;charset=utf-8;',
    });

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const scopeTag = csvScope === 'TODAS' ? 'todas' : csvScope;

    anchor.href = url;
    anchor.download = `recibos_${scopeTag}_${todayISO()}.csv`;
    anchor.click();

    URL.revokeObjectURL(url);
    setCsvModalOpen(false);
  }

  const inputClass =
    'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-mcqc-petrol';
  const filterSelectClass =
    'px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white text-slate-700';

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-mcqc-dark">Recibos</h1>

          <p className="text-sm text-slate-500">
            Administra recibos de pago vigentes y anulados, vincula una o más facturas y exporta reportes por período.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 self-start shrink-0">
          <button
            type="button"
            onClick={openCsvModal}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <Download size={15} />
            Reporte CSV
          </button>

          <button
            type="button"
            onClick={() => openVoidModal()}
            className="inline-flex items-center gap-2 rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm text-rose-700 hover:bg-rose-50 whitespace-nowrap"
          >
            <Ban size={15} />
            Registrar anulado
          </button>

          <button
            type="button"
            onClick={() => void loadReceipts()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 whitespace-nowrap"
          >
            <RefreshCw size={15} />
            Actualizar
          </button>

          <button
            type="button"
            onClick={openNewReceipt}
            className="inline-flex items-center gap-1.5 rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-medium text-white hover:bg-mcqc-dark whitespace-nowrap"
          >
            <Plus size={16} />
            Nuevo Recibo
          </button>
        </div>
      </div>

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="inline-flex gap-1 rounded-xl bg-slate-200/70 p-1">
          {(['MC', 'QC'] as Company[]).map((selectedCompany) => (
            <button
              key={selectedCompany}
              type="button"
              onClick={() => setCompany(selectedCompany)}
              className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                company === selectedCompany
                  ? 'bg-mcqc-dark text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {selectedCompany} ({companyCount(selectedCompany)})
            </button>
          ))}
        </div>

        <div className="inline-flex gap-1 rounded-xl bg-slate-200/70 p-1">
          {(
            [
              ['todos', 'Todos'],
              ['vigente', 'Vigentes'],
              ['anulado', 'Anulados'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setStatusFilter(value)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                statusFilter === value
                  ? 'bg-white text-mcqc-dark shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Buscador y filtro por período */}
      <div className="flex flex-col lg:flex-row gap-2">
        <div className="relative flex-1 rounded-xl border border-slate-200 bg-white">
          <Search
            size={17}
            className="absolute left-3.5 top-3.5 text-slate-400"
          />

          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por recibo, factura, cliente, método, referencia o motivo..."
            className="w-full rounded-xl py-2.5 pl-10 pr-4 text-sm outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 rounded-xl text-sm text-slate-700">
            <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
            <select
              value={dateMode}
              onChange={(e) => setDateMode(e.target.value as DateFilterMode)}
              className="bg-transparent focus:outline-none text-sm font-medium text-mcqc-dark"
            >
              <option value="todas">Todo el historial</option>
              <option value="mes">Por mes</option>
              <option value="trimestre">Por trimestre</option>
              <option value="anio">Por año</option>
              <option value="personalizado">Personalizado</option>
            </select>
          </div>

          {dateMode === 'mes' && (
            <>
              <select
                value={filterMonth}
                onChange={(e) => setFilterMonth(Number(e.target.value))}
                className={filterSelectClass}
              >
                {MONTHS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
              <select
                value={filterYear}
                onChange={(e) => setFilterYear(Number(e.target.value))}
                className={filterSelectClass}
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </>
          )}

          {dateMode === 'trimestre' && (
            <>
              <select
                value={filterQuarter}
                onChange={(e) => setFilterQuarter(Number(e.target.value))}
                className={filterSelectClass}
              >
                {QUARTERS.map((q) => (
                  <option key={q.value} value={q.value}>
                    {q.label}
                  </option>
                ))}
              </select>
              <select
                value={filterYear}
                onChange={(e) => setFilterYear(Number(e.target.value))}
                className={filterSelectClass}
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </>
          )}

          {dateMode === 'anio' && (
            <select
              value={filterYear}
              onChange={(e) => setFilterYear(Number(e.target.value))}
              className={filterSelectClass}
            >
              {availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          )}

          {dateMode === 'personalizado' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-slate-500">Desde</span>
                <DateInput
                  value={customFrom}
                  onChange={setCustomFrom}
                  className="px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl bg-white text-slate-700"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-slate-500">Hasta</span>
                <DateInput
                  value={customTo}
                  onChange={setCustomTo}
                  className="px-2.5 py-1.5 text-sm border border-slate-200 rounded-xl bg-white text-slate-700"
                />
              </div>
            </div>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-mcqc-petrol hover:bg-slate-100 rounded-xl"
              title="Limpiar filtros"
            >
              <X className="w-3.5 h-3.5" /> Limpiar
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-xs tabular-nums text-slate-500">
          <span>{activeFiltered.length} vigentes</span>

          <span className={voidedCount > 0 ? 'text-rose-700 font-medium' : ''}>
            {voidedCount} anulados ({voidedPct.toFixed(1)} %)
          </span>

          <span>Total recibido {nio(totals.received)}</span>

          <span>Retenciones {nio(totals.withholdings)}</span>

          <span>Ajustes {nio(totals.adjustments)}</span>

          <span className="font-semibold text-mcqc-dark">
            Acreditado {nio(totals.applied)}
          </span>
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-600">
          <ArrowUpDown size={15} />

          <span>Ordenar por</span>

          <select
            value={sortOption}
            onChange={(event) =>
              setSortOption(event.target.value as SortOption)
            }
            className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm outline-none focus:border-mcqc-petrol"
          >
            <option value="receipt_desc">Recibo descendente</option>
            <option value="receipt_asc">Recibo ascendente</option>
            <option value="date_desc">Fecha más reciente</option>
            <option value="amount_desc">Monto mayor a menor</option>
          </select>
        </label>
      </div>

      {errorMessage && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {errorMessage}
        </div>
      )}

      <ReceiptsListView
        receipts={filteredReceipts}
        loading={loading}
        isAdmin={isAdmin}
        editLoading={editLoading}
        onVoid={openVoidModal}
        onEdit={(receipt) => void openEditReceipt(receipt)}
        onReopen={(receipt) => void reopenReceipt(receipt)}
      />

      <ReceiptsCsvModal
        open={csvModalOpen}
        onClose={() => setCsvModalOpen(false)}
        totalCount={receipts.length}
        mcCount={companyCount('MC')}
        qcCount={companyCount('QC')}
        csvScope={csvScope}
        onCsvScopeChange={setCsvScope}
        csvApplyFilters={csvApplyFilters}
        onCsvApplyFiltersChange={setCsvApplyFilters}
        previewCount={csvRowsPreview.length}
        onExport={exportCsv}
      />

      {/* Modal Nuevo / Editar Recibo */}
      <Modal
        open={formModalOpen}
        onClose={closeFormModal}
        title={
          editReceipt
            ? `Editar recibo ${editReceipt.receipt_number}`
            : `Nuevo Recibo · ${company}`
        }
        maxWidth="5xl"
      >
        <PaymentReceiptForm
          open={formModalOpen}
          defaultCompany={company}
          exchangeRate={editReceipt ? editExchangeRate : defaultExchangeRate}
          existingReceipt={editReceipt}
          onClose={closeFormModal}
          onSaved={async () => {
            closeFormModal();
            await loadReceipts();
          }}
        />
      </Modal>

      <ReceiptVoidModal
        open={voidModalOpen}
        onClose={() => setVoidModalOpen(false)}
        voidTarget={voidTarget}
        voidCompany={voidCompany}
        onVoidCompanyChange={setVoidCompany}
        receipts={receipts}
        voidNumber={voidNumber}
        onVoidNumberChange={setVoidNumber}
        voidDate={voidDate}
        onVoidDateChange={setVoidDate}
        activeVoidReasons={activeVoidReasons}
        voidReasonChoice={voidReasonChoice}
        onVoidReasonChoiceChange={setVoidReasonChoice}
        voidReasonCustom={voidReasonCustom}
        onVoidReasonCustomChange={setVoidReasonCustom}
        voidError={voidError}
        voidSaving={voidSaving}
        onSubmit={saveVoid}
        inputClass={inputClass}
      />
    </div>
  );
}
