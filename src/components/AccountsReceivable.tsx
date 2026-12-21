import { useEffect, useMemo, useState } from 'react';
import { ArrowUpDown, CreditCard, RefreshCw, Search } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { fmtDate, nio } from '../lib/format';
import Modal from './Modal';
import PaymentReceiptForm from './PaymentReceiptForm';
import type { Company } from '../lib/types';

type PaymentStatus = 'pendiente' | 'parcialmente_pagada' | 'pagada' | 'anulada';

type SortOption = 'balance_desc' | 'balance_asc' | 'date_desc' | 'invoice_desc';

interface InvoicePaymentSummary {
  invoice_id: string;
  company: Company;
  invoice_number: string;
  invoice_date: string;
  client_id: string | null;
  legal_name: string | null;
  invoice_total: number;
  subtotal_nio: number;
  paid_total: number;
  balance_due: number;
  payment_status: PaymentStatus;
}

interface AccountsReceivableProps {
  onOpenInvoices?: (company?: Company, invoiceNumber?: string) => void;
}

const STATUS_LABELS: Record<PaymentStatus, string> = {
  pendiente: 'Pendiente de pago',
  parcialmente_pagada: 'Pago parcial',
  pagada: 'Pagada',
  anulada: 'Anulada',
};

function compareInvoiceNumbersDesc(first: string, second: string): number {
  const firstTrimmed = first.trim();
  const secondTrimmed = second.trim();

  if (/^\d+$/.test(firstTrimmed) && /^\d+$/.test(secondTrimmed)) {
    return Number(secondTrimmed) - Number(firstTrimmed);
  }

  return secondTrimmed.localeCompare(firstTrimmed, undefined, {
    numeric: true,
    sensitivity: 'base',
  });
}

export default function AccountsReceivable({
  onOpenInvoices,
}: AccountsReceivableProps) {
  const [rows, setRows] = useState<InvoicePaymentSummary[]>([]);
  const [exchangeRate, setExchangeRate] = useState(36.6243);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);

  const [company, setCompany] = useState<Company>('MC');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'todas' | PaymentStatus>(
    'todas'
  );

  const [sortOption, setSortOption] = useState<SortOption>('invoice_desc');

  const [paymentModalOpen, setPaymentModalOpen] = useState(false);

  const [selectedInvoice, setSelectedInvoice] =
    useState<InvoicePaymentSummary | null>(null);

  async function loadAccountsReceivable() {
    setLoading(true);
    setPageError(null);

    const [summaryResult, settingsResult, invoicesResult] = await Promise.all([
      supabase.from('invoice_payment_summary').select('*'),

      supabase
        .from('app_settings')
        .select('exchange_rate')
        .eq('id', 1)
        .maybeSingle(),

      supabase.from('invoices').select('id, subtotal_nio'),
    ]);

    if (settingsResult.data?.exchange_rate) {
      const rate = Number(settingsResult.data.exchange_rate);

      if (Number.isFinite(rate) && rate > 0) {
        setExchangeRate(rate);
      }
    }

    if (summaryResult.error) {
      setPageError(summaryResult.error.message);
      setRows([]);
      setLoading(false);
      return;
    }

    if (invoicesResult.error) {
      setPageError(
        `No se pudieron cargar los subtotales: ${invoicesResult.error.message}`
      );
      setRows([]);
      setLoading(false);
      return;
    }

    const subtotalByInvoice = new Map<string, number>(
      (invoicesResult.data || []).map((invoice: any) => [
        invoice.id,
        Number(invoice.subtotal_nio || 0),
      ])
    );

    const normalized = (summaryResult.data || []).map((row: any) => ({
      invoice_id: row.invoice_id,
      company: row.company,
      invoice_number: String(row.invoice_number),
      invoice_date: row.invoice_date,
      client_id: row.client_id,
      legal_name: row.legal_name,
      invoice_total: Number(row.invoice_total || 0),
      subtotal_nio: Number(subtotalByInvoice.get(row.invoice_id) || 0),
      paid_total: Number(row.paid_total || 0),
      balance_due: Number(row.balance_due || 0),
      payment_status: row.payment_status,
    })) as InvoicePaymentSummary[];

    setRows(normalized);
    setLoading(false);
  }

  useEffect(() => {
    void loadAccountsReceivable();
  }, []);

  const companyRows = useMemo(
    () => rows.filter((row) => row.company === company),
    [rows, company]
  );

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();

    const result = companyRows.filter((row) => {
      if (statusFilter !== 'todas' && row.payment_status !== statusFilter) {
        return false;
      }

      if (!query) return true;

      return (
        row.invoice_number.toLowerCase().includes(query) ||
        (row.legal_name || '').toLowerCase().includes(query)
      );
    });

    return result.sort((first, second) => {
      if (sortOption === 'balance_desc') {
        return second.balance_due - first.balance_due;
      }

      if (sortOption === 'balance_asc') {
        return first.balance_due - second.balance_due;
      }

      if (sortOption === 'date_desc') {
        return second.invoice_date.localeCompare(first.invoice_date);
      }

      return compareInvoiceNumbersDesc(
        first.invoice_number,
        second.invoice_number
      );
    });
  }, [companyRows, search, statusFilter, sortOption]);

  const totals = useMemo(() => {
    return filteredRows.reduce(
      (result, row) => ({
        invoiceTotal: result.invoiceTotal + row.invoice_total,
        paidTotal: result.paidTotal + row.paid_total,
        balanceDue: result.balanceDue + row.balance_due,
      }),
      {
        invoiceTotal: 0,
        paidTotal: 0,
        balanceDue: 0,
      }
    );
  }, [filteredRows]);

  const companyCount = (selectedCompany: Company) =>
    rows.filter((row) => row.company === selectedCompany).length;

  const pendingCount = companyRows.filter(
    (row) => row.payment_status === 'pendiente'
  ).length;

  const partialCount = companyRows.filter(
    (row) => row.payment_status === 'parcialmente_pagada'
  ).length;

  const paidCount = companyRows.filter(
    (row) => row.payment_status === 'pagada'
  ).length;

  function openPaymentModal(row: InvoicePaymentSummary) {
    if (!row.client_id) {
      setPageError(
        'Esta factura no tiene un cliente asociado y no puede recibir un pago.'
      );
      return;
    }

    if (row.payment_status === 'anulada') return;
    if (row.balance_due <= 0) return;

    setPageError(null);
    setSelectedInvoice(row);
    setPaymentModalOpen(true);
  }

  function closePaymentModal() {
    setPaymentModalOpen(false);
    setSelectedInvoice(null);
  }

  async function handlePaymentSaved() {
    await loadAccountsReceivable();
  }

  function statusClass(status: PaymentStatus): string {
    if (status === 'pagada') {
      return 'bg-emerald-100 text-emerald-700';
    }

    if (status === 'parcialmente_pagada') {
      return 'bg-amber-100 text-amber-700';
    }

    if (status === 'anulada') {
      return 'bg-slate-200 text-slate-600';
    }

    return 'bg-rose-100 text-rose-700';
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-mcqc-dark">
            Cuentas por cobrar
          </h1>

          <p className="text-sm text-slate-500">
            Facturas pendientes, pagos parciales y saldos por cliente.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadAccountsReceivable()}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
        >
          <RefreshCw size={15} />
          Actualizar
        </button>
      </div>

      <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-2 text-sm text-sky-800">
        Tipo de cambio para pagos en dólares:{' '}
        <strong>C$ {exchangeRate.toFixed(4)}</strong>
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
              ['todas', 'Todas'],
              ['pendiente', 'Pendientes'],
              ['parcialmente_pagada', 'Parciales'],
              ['pagada', 'Pagadas'],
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

      <div className="relative rounded-xl border border-slate-200 bg-white">
        <Search
          size={17}
          className="absolute left-3.5 top-3.5 text-slate-400"
        />

        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar por número de factura o razón social..."
          className="w-full rounded-xl py-2.5 pl-10 pr-4 text-sm outline-none"
        />
      </div>

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-xs tabular-nums text-slate-500">
          <span>{pendingCount} pendientes</span>
          <span>{partialCount} parciales</span>
          <span>{paidCount} pagadas</span>
          <span className="font-semibold text-rose-700">
            Saldo {nio(totals.balanceDue)}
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
            <option value="balance_desc">Saldo mayor a menor</option>
            <option value="balance_asc">Saldo menor a mayor</option>
            <option value="date_desc">Fecha más reciente</option>
            <option value="invoice_desc">Factura descendente</option>
          </select>
        </label>
      </div>

      {pageError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {pageError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium uppercase text-slate-500">
            Total facturado
          </div>

          <div className="mt-1 text-lg font-bold text-slate-800">
            {nio(totals.invoiceTotal)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium uppercase text-slate-500">
            Total aplicado
          </div>

          <div className="mt-1 text-lg font-bold text-emerald-700">
            {nio(totals.paidTotal)}
          </div>
        </div>

        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
          <div className="text-xs font-medium uppercase text-rose-700">
            Saldo pendiente
          </div>

          <div className="mt-1 text-lg font-bold text-rose-800">
            {nio(totals.balanceDue)}
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="min-w-[1100px] w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">N.º factura</th>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3 text-right">Total</th>
                <th className="px-4 py-3 text-right">Aplicado</th>
                <th className="px-4 py-3 text-right">Saldo</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Acciones</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {filteredRows.map((row) => {
                const canPay =
                  row.payment_status !== 'anulada' &&
                  row.balance_due > 0 &&
                  Boolean(row.client_id);

                return (
                  <tr key={row.invoice_id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenInvoices?.(row.company, row.invoice_number)
                        }
                        className="font-mono font-semibold text-mcqc-petrol hover:underline"
                      >
                        {row.invoice_number}
                      </button>
                    </td>

                    <td className="px-4 py-3 font-mono text-xs text-slate-600">
                      {fmtDate(row.invoice_date)}
                    </td>

                    <td className="px-4 py-3 font-medium text-slate-700">
                      {row.legal_name || 'Sin cliente'}
                    </td>

                    <td className="px-4 py-3 text-right font-mono text-slate-700">
                      {nio(row.invoice_total)}
                    </td>

                    <td className="px-4 py-3 text-right font-mono text-emerald-700">
                      {nio(row.paid_total)}
                    </td>

                    <td className="px-4 py-3 text-right font-mono font-semibold text-rose-700">
                      {nio(row.balance_due)}
                    </td>

                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-1 text-xs font-semibold ${statusClass(
                          row.payment_status
                        )}`}
                      >
                        {STATUS_LABELS[row.payment_status]}
                      </span>
                    </td>

                    <td className="px-4 py-3">
                      {canPay ? (
                        <button
                          type="button"
                          onClick={() => openPaymentModal(row)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-mcqc-petrol px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-mcqc-dark"
                        >
                          <CreditCard size={14} />
                          Registrar pago
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}

              {!loading && filteredRows.length === 0 && (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    No hay facturas en esta vista.
                  </td>
                </tr>
              )}

              {loading && (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-10 text-center text-slate-500"
                  >
                    Cargando cuentas por cobrar...
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={paymentModalOpen}
        onClose={closePaymentModal}
        title="Registrar pago"
        maxWidth="5xl"
      >
        {selectedInvoice && (
          <PaymentReceiptForm
            open={paymentModalOpen}
            invoice={{
              id: selectedInvoice.invoice_id,
              company: selectedInvoice.company,
              invoice_number: selectedInvoice.invoice_number,
              client_id: selectedInvoice.client_id,
              legal_name: selectedInvoice.legal_name,
              invoice_total: selectedInvoice.invoice_total,
              subtotal_nio: selectedInvoice.subtotal_nio,
              balance_due: selectedInvoice.balance_due,
            }}
            exchangeRate={exchangeRate}
            onClose={closePaymentModal}
            onSaved={handlePaymentSaved}
          />
        )}
      </Modal>
    </div>
  );
}
