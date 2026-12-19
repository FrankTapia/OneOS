import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Ban,
  Download,
  RefreshCw,
  Search,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { fmtDate, nio } from '../lib/format';
import Modal from './Modal';
import type { Company } from '../lib/types';

type ReceiptStatus = 'vigente' | 'anulado';

type SortOption =
  | 'receipt_desc'
  | 'receipt_asc'
  | 'date_desc'
  | 'amount_desc';

interface ReceiptRow {
  id: string;
  company: Company;
  receipt_number: string;
  invoice_id: string;
  client_id: string;
  receipt_date: string;
  amount_received: number;
  municipal_withholding: number;
  income_tax_withholding: number;
  total_applied: number;
  reference: string | null;
  status: ReceiptStatus;
  voided_at: string | null;
  void_reason: string | null;
  invoice_number: string;
  legal_name: string;
}

interface ReceiptsProps {
  isAdmin: boolean;
}

function compareReceiptNumbersDesc(
  first: string,
  second: string,
): number {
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

export default function Receipts({ isAdmin }: ReceiptsProps) {
  const [receipts, setReceipts] = useState<ReceiptRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] =
    useState<string | null>(null);

  const [company, setCompany] = useState<Company>('MC');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'todos' | ReceiptStatus
  >('todos');

  const [sortOption, setSortOption] =
    useState<SortOption>('receipt_desc');

  const [voidModalOpen, setVoidModalOpen] = useState(false);
  const [voidTarget, setVoidTarget] =
    useState<ReceiptRow | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidSaving, setVoidSaving] = useState(false);

  async function loadReceipts() {
    setLoading(true);
    setErrorMessage(null);

    const { data, error } = await supabase
      .from('payment_receipts')
      .select(`
        id,
        company,
        receipt_number,
        invoice_id,
        client_id,
        receipt_date,
        amount_received,
        municipal_withholding,
        income_tax_withholding,
        total_applied,
        reference,
        status,
        voided_at,
        void_reason,
        invoices (
          invoice_number
        ),
        clients (
          legal_name
        )
      `)
      .order('receipt_date', { ascending: false });

    if (error) {
      setErrorMessage(error.message);
      setReceipts([]);
      setLoading(false);
      return;
    }

    const rows: ReceiptRow[] = (data || []).map(
      (row: any) => ({
        id: row.id,
        company: row.company,
        receipt_number: String(row.receipt_number || ''),
        invoice_id: row.invoice_id,
        client_id: row.client_id,
        receipt_date: row.receipt_date,
        amount_received: Number(row.amount_received || 0),
        municipal_withholding: Number(
          row.municipal_withholding || 0,
        ),
        income_tax_withholding: Number(
          row.income_tax_withholding || 0,
        ),
        total_applied: Number(row.total_applied || 0),
        reference: row.reference,
        status: row.status,
        voided_at: row.voided_at,
        void_reason: row.void_reason,
        invoice_number:
          row.invoices?.invoice_number || '—',
        legal_name:
          row.clients?.legal_name || '—',
      }),
    );

    setReceipts(rows);
    setLoading(false);
  }

  useEffect(() => {
    void loadReceipts();
  }, []);

  const companyReceipts = useMemo(
    () =>
      receipts.filter(
        (receipt) => receipt.company === company,
      ),
    [receipts, company],
  );

  const filteredReceipts = useMemo(() => {
    const query = search.trim().toLowerCase();

    const result = companyReceipts.filter((receipt) => {
      if (
        statusFilter !== 'todos' &&
        receipt.status !== statusFilter
      ) {
        return false;
      }

      if (!query) return true;

      return (
        receipt.receipt_number
          .toLowerCase()
          .includes(query) ||
        receipt.invoice_number
          .toLowerCase()
          .includes(query) ||
        receipt.legal_name
          .toLowerCase()
          .includes(query) ||
        (receipt.reference || '')
          .toLowerCase()
          .includes(query) ||
        (receipt.void_reason || '')
          .toLowerCase()
          .includes(query)
      );
    });

    return result.sort((first, second) => {
      if (sortOption === 'receipt_asc') {
        return compareReceiptNumbersDesc(
          second.receipt_number,
          first.receipt_number,
        );
      }

      if (sortOption === 'date_desc') {
        return second.receipt_date.localeCompare(
          first.receipt_date,
        );
      }

      if (sortOption === 'amount_desc') {
        return second.total_applied - first.total_applied;
      }

      return compareReceiptNumbersDesc(
        first.receipt_number,
        second.receipt_number,
      );
    });
  }, [
    companyReceipts,
    search,
    statusFilter,
    sortOption,
  ]);

  const companyCount = (selectedCompany: Company) =>
    receipts.filter(
      (receipt) => receipt.company === selectedCompany,
    ).length;

  const activeCount = companyReceipts.filter(
    (receipt) => receipt.status === 'vigente',
  ).length;

  const voidedCount = companyReceipts.filter(
    (receipt) => receipt.status === 'anulado',
  ).length;

  const totals = useMemo(
    () =>
      filteredReceipts.reduce(
        (result, receipt) => ({
          received:
            result.received + receipt.amount_received,
          withholdings:
            result.withholdings +
            receipt.municipal_withholding +
            receipt.income_tax_withholding,
          applied:
            result.applied + receipt.total_applied,
        }),
        {
          received: 0,
          withholdings: 0,
          applied: 0,
        },
      ),
    [filteredReceipts],
  );

  function openVoidModal(receipt: ReceiptRow) {
    setVoidTarget(receipt);
    setVoidReason('');
    setErrorMessage(null);
    setVoidModalOpen(true);
  }

  async function voidReceipt() {
    if (!voidTarget) return;

    const reason = voidReason.trim();

    if (!reason) {
      setErrorMessage('Escribe el motivo de anulación.');
      return;
    }

    setVoidSaving(true);
    setErrorMessage(null);

    const { data: userData } =
      await supabase.auth.getUser();

    if (!userData.user) {
      setVoidSaving(false);
      setErrorMessage(
        'No se encontró el usuario autenticado.',
      );
      return;
    }

    const { error } = await supabase
      .from('payment_receipts')
      .update({
        status: 'anulado',
        voided_at: new Date().toISOString(),
        voided_by: userData.user.id,
        void_reason: reason,
      })
      .eq('id', voidTarget.id)
      .eq('status', 'vigente');

    setVoidSaving(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setVoidModalOpen(false);
    setVoidTarget(null);
    await loadReceipts();
  }

  function exportCsv() {
    const header = [
      'Empresa',
      'Recibo',
      'Fecha',
      'Factura',
      'Cliente',
      'Monto_Recibido',
      'Retenciones',
      'Total_Aplicado',
      'Estado',
      'Referencia',
      'Motivo_Anulacion',
    ];

    const escapeValue = (value: unknown) =>
      `"${String(value ?? '').replace(/"/g, '""')}"`;

    const csvRows = filteredReceipts.map((receipt) => [
      receipt.company,
      receipt.receipt_number,
      receipt.receipt_date,
      receipt.invoice_number,
      receipt.legal_name,
      receipt.amount_received,
      receipt.municipal_withholding +
        receipt.income_tax_withholding,
      receipt.total_applied,
      receipt.status,
      receipt.reference || '',
      receipt.void_reason || '',
    ]);

    const csv = [header, ...csvRows]
      .map((row) => row.map(escapeValue).join(','))
      .join('\n');

    const blob = new Blob([csv], {
      type: 'text/csv;charset=utf-8;',
    });

    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');

    anchor.href = url;
    anchor.download = `recibos_${company}.csv`;
    anchor.click();

    URL.revokeObjectURL(url);
  }

  const inputClass =
    'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-mcqc-petrol';

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-mcqc-dark">
            Recibos
          </h1>

          <p className="text-sm text-slate-500">
            Control de recibos físicos registrados y anulados.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
          >
            <Download size={15} />
            Reporte CSV
          </button>

          <button
            type="button"
            onClick={() => void loadReceipts()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
          >
            <RefreshCw size={15} />
            Actualizar
          </button>
        </div>
      </div>

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="inline-flex gap-1 rounded-xl bg-slate-200/70 p-1">
          {(['MC', 'QC'] as Company[]).map(
            (selectedCompany) => (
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
                {selectedCompany} (
                {companyCount(selectedCompany)})
              </button>
            ),
          )}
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
              onClick={() =>
                setStatusFilter(value)
              }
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
          onChange={(event) =>
            setSearch(event.target.value)
          }
          placeholder="Buscar por recibo, factura, cliente o referencia..."
          className="w-full rounded-xl py-2.5 pl-10 pr-4 text-sm outline-none"
        />
      </div>

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-xs tabular-nums text-slate-500">
          <span>{activeCount} vigentes</span>
          <span className="text-rose-700">
            {voidedCount} anulados
          </span>
          <span>
            Total recibido {nio(totals.received)}
          </span>
          <span>
            Retenciones {nio(totals.withholdings)}
          </span>
          <span className="font-semibold text-mcqc-dark">
            Aplicado {nio(totals.applied)}
          </span>
        </div>

        <label className="flex items-center gap-2 text-sm text-slate-600">
          <ArrowUpDown size={15} />

          <span>Ordenar por</span>

          <select
            value={sortOption}
            onChange={(event) =>
              setSortOption(
                event.target.value as SortOption,
              )
            }
            className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm outline-none focus:border-mcqc-petrol"
          >
            <option value="receipt_desc">
              Recibo descendente
            </option>
            <option value="receipt_asc">
              Recibo ascendente
            </option>
            <option value="date_desc">
              Fecha más reciente
            </option>
            <option value="amount_desc">
              Monto mayor a menor
            </option>
          </select>
        </label>
      </div>

      {errorMessage && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {errorMessage}
        </div>
      )}

      {/* Escritorio */}
      <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white md:block">
        <table className="w-full table-fixed text-sm">
          <colgroup>
            <col className="w-[11%]" />
            <col className="w-[10%]" />
            <col className="w-[10%]" />
            <col className="w-[21%]" />
            <col className="w-[12%]" />
            <col className="w-[12%]" />
            <col className="w-[12%]" />
            <col className="w-[8%]" />
            <col className="w-[10%]" />
          </colgroup>

          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="px-3 py-3">Recibo</th>
              <th className="px-3 py-3">Fecha</th>
              <th className="px-3 py-3">Factura</th>
              <th className="px-3 py-3">Cliente</th>
              <th className="px-3 py-3 text-right">Recibido</th>
              <th className="px-3 py-3 text-right">Retenciones</th>
              <th className="px-3 py-3 text-right">Aplicado</th>
              <th className="px-3 py-3">Estado</th>
              <th className="px-3 py-3">Acciones</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {filteredReceipts.map((receipt) => {
              const isVoided = receipt.status === 'anulado';

              const totalWithholdings =
                receipt.municipal_withholding +
                receipt.income_tax_withholding;

              return (
                <tr
                  key={receipt.id}
                  className="hover:bg-slate-50"
                >
                  <td className="max-w-0 px-3 py-3">
                    <div
                      className={`truncate font-mono font-semibold ${
                        isVoided
                          ? 'text-rose-700 line-through'
                          : 'text-mcqc-dark'
                      }`}
                      title={receipt.receipt_number}
                    >
                      {receipt.receipt_number}
                    </div>

                    <div className="text-xs text-slate-500">
                      {receipt.company}
                    </div>
                  </td>

                  <td className="px-3 py-3 font-mono text-xs text-slate-600">
                    {fmtDate(receipt.receipt_date)}
                  </td>

                  <td className="px-3 py-3 font-mono text-slate-600">
                    {receipt.invoice_number}
                  </td>

                  <td className="max-w-0 px-3 py-3">
                    <div
                      className="truncate font-medium text-slate-700"
                      title={receipt.legal_name}
                    >
                      {receipt.legal_name}
                    </div>
                  </td>

                  <td className="px-3 py-3 text-right font-mono text-slate-700">
                    {nio(receipt.amount_received)}
                  </td>

                  <td className="px-3 py-3 text-right font-mono text-slate-700">
                    {nio(totalWithholdings)}
                  </td>

                  <td className="px-3 py-3 text-right font-mono font-semibold text-mcqc-dark">
                    {nio(receipt.total_applied)}
                  </td>

                  <td className="px-3 py-3">
                    {isVoided ? (
                      <span className="rounded-full bg-rose-100 px-2 py-1 text-xs font-semibold text-rose-700">
                        Anulado
                      </span>
                    ) : (
                      <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-700">
                        Vigente
                      </span>
                    )}
                  </td>

                  <td className="px-3 py-3">
                    {isAdmin && !isVoided && (
                      <button
                        type="button"
                        onClick={() =>
                          openVoidModal(receipt)
                        }
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                      >
                        <Ban size={14} />
                        Anular
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {!loading && filteredReceipts.length === 0 && (
          <div className="px-4 py-10 text-center text-slate-500">
            No hay recibos en esta vista.
          </div>
        )}

        {loading && (
          <div className="px-4 py-10 text-center text-slate-500">
            Cargando recibos...
          </div>
        )}
      </div>

      {/* Móvil */}
      <div className="space-y-3 md:hidden">
        {filteredReceipts.map((receipt) => {
          const isVoided = receipt.status === 'anulado';

          const totalWithholdings =
            receipt.municipal_withholding +
            receipt.income_tax_withholding;

          return (
            <div
              key={receipt.id}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div
                    className={`font-mono font-semibold ${
                      isVoided
                        ? 'text-rose-700 line-through'
                        : 'text-mcqc-dark'
                    }`}
                  >
                    {receipt.receipt_number}
                  </div>

                  <div className="text-xs text-slate-500">
                    {receipt.company} ·{' '}
                    {fmtDate(receipt.receipt_date)}
                  </div>
                </div>

                {isVoided ? (
                  <span className="rounded-full bg-rose-100 px-2 py-1 text-xs font-semibold text-rose-700">
                    Anulado
                  </span>
                ) : (
                  <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-700">
                    Vigente
                  </span>
                )}
              </div>

              <div className="mt-3 space-y-1 text-sm">
                <div>
                  <span className="text-slate-500">
                    Factura:{' '}
                  </span>
                  <span className="font-mono">
                    {receipt.invoice_number}
                  </span>
                </div>

                <div className="truncate">
                  <span className="text-slate-500">
                    Cliente:{' '}
                  </span>
                  {receipt.legal_name}
                </div>

                <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-3 text-right font-mono text-xs">
                  <div>
                    <div className="text-slate-400">
                      Recibido
                    </div>
                    <div>{nio(receipt.amount_received)}</div>
                  </div>

                  <div>
                    <div className="text-slate-400">
                      Retenciones
                    </div>
                    <div>{nio(totalWithholdings)}</div>
                  </div>

                  <div>
                    <div className="text-slate-400">
                      Aplicado
                    </div>
                    <div className="font-semibold">
                      {nio(receipt.total_applied)}
                    </div>
                  </div>
                </div>
              </div>

              {isAdmin && !isVoided && (
                <button
                  type="button"
                  onClick={() => openVoidModal(receipt)}
                  className="mt-3 inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                >
                  <Ban size={14} />
                  Anular recibo
                </button>
              )}
            </div>
          );
        })}

        {!loading && filteredReceipts.length === 0 && (
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-10 text-center text-slate-500">
            No hay recibos en esta vista.
          </div>
        )}

        {loading && (
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-10 text-center text-slate-500">
            Cargando recibos...
          </div>
        )}
      </div>

      <Modal
        open={voidModalOpen}
        onClose={() => setVoidModalOpen(false)}
        title={`Anular recibo ${
          voidTarget?.receipt_number || ''
        }`}
        maxWidth="2xl"
      >
        <div className="space-y-4 p-5">
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            El recibo no se eliminará. Conservará su número y
            dejará de afectar el saldo de la factura.
          </div>

          <label className="block">
            <span className="mb-1 block text-sm font-medium text-slate-700">
              Motivo de anulación *
            </span>

            <textarea
              className={inputClass}
              rows={4}
              value={voidReason}
              onChange={(event) =>
                setVoidReason(event.target.value)
              }
              placeholder="Ejemplo: Error de escritura en el recibo físico"
            />
          </label>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setVoidModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
            >
              Cancelar
            </button>

            <button
              type="button"
              onClick={() => voidReceipt()}
              disabled={voidSaving}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {voidSaving
                ? 'Anulando...'
                : 'Confirmar anulación'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}