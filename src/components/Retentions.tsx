import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowUpDown,
  Ban,
  Download,
  Pencil,
  RefreshCw,
  Search,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { fmtDate, nio, usd } from '../lib/format';
import DateInput from './DateInput';
import Modal from './Modal';
import type { Company } from '../lib/types';

type RetentionType = 'ir' | 'municipal';
type DocumentStatus = 'pendiente' | 'recibida' | 'anulada';
type Currency = 'NIO' | 'USD';
type PendingReason = 'por_recibir' | 'por_retirar';
type SortOption = 'date_desc' | 'invoice_desc' | 'amount_desc';

interface RetentionRow {
  id: string;
  company: Company;
  invoice_id: string;
  client_id: string;
  receipt_id: string | null;
  invoice_number: string;
  legal_name: string;
  retention_type: RetentionType;
  amount: number;
  currency: Currency;
  exchange_rate: number;
  amount_nio: number;
  document_code: string | null;
  municipality: string | null;
  document_status: DocumentStatus;
  pending_reason: PendingReason | null;
  retention_date: string | null;
  received_date: string | null;
  voided_at: string | null;
  void_reason: string | null;
  notes: string | null;
}

interface EditForm {
  retention_type: RetentionType;
  amount: string;
  currency: Currency;
  exchange_rate: string;
  document_code: string;
  municipality: string;
  document_status: DocumentStatus;
  pending_reason: PendingReason;
  retention_date: string;
  received_date: string;
  notes: string;
}

interface RetentionsProps {
  isAdmin: boolean;
}

const TYPE_LABELS: Record<RetentionType, string> = {
  ir: 'IR 2%',
  municipal: 'MN 1%',
};

const STATUS_LABELS: Record<DocumentStatus, string> = {
  pendiente: 'Pendiente',
  recibida: 'Recibida',
  anulada: 'Anulada',
};

const inputClass =
  'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-mcqc-petrol';

const emptyEditForm = (): EditForm => ({
  retention_type: 'ir',
  amount: '',
  currency: 'NIO',
  exchange_rate: '',
  document_code: '',
  municipality: '',
  document_status: 'pendiente',
  pending_reason: 'por_recibir',
  retention_date: '',
  received_date: '',
  notes: '',
});

function compareInvoiceNumbersDesc(first: string, second: string) {
  if (/^\d+$/.test(first) && /^\d+$/.test(second)) {
    return Number(second) - Number(first);
  }

  return second.localeCompare(first, undefined, {
    numeric: true,
    sensitivity: 'base',
  });
}

function formatOriginalAmount(row: RetentionRow): string {
  return row.currency === 'USD' ? usd(row.amount) : nio(row.amount);
}

function formatAmountCell(row: RetentionRow) {
  const original = formatOriginalAmount(row);
  const sameCurrency =
    row.currency === 'NIO' &&
    Math.abs(row.amount - row.amount_nio) < 0.005;

  return {
    original,
    equivalent: sameCurrency ? null : nio(row.amount_nio),
  };
}

function statusClass(status: DocumentStatus): string {
  if (status === 'recibida') {
    return 'bg-emerald-100 text-emerald-700';
  }

  if (status === 'anulada') {
    return 'bg-slate-200 text-slate-600';
  }

  return 'bg-amber-100 text-amber-700';
}

function validMoney(value: string): boolean {
  return /^\d*(\.\d{0,2})?$/.test(value);
}

export default function Retentions({ isAdmin }: RetentionsProps) {
  const [rows, setRows] = useState<RetentionRow[]>([]);
  const [company, setCompany] = useState<Company>('MC');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] =
    useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    'todos' | DocumentStatus
  >('todos');
  const [typeFilter, setTypeFilter] = useState<
    'todos' | RetentionType
  >('todos');
  const [sortOption, setSortOption] =
    useState<SortOption>('date_desc');

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editTarget, setEditTarget] =
    useState<RetentionRow | null>(null);
  const [editForm, setEditForm] = useState<EditForm>(
    emptyEditForm()
  );
  const [editSaving, setEditSaving] = useState(false);

  const [voidModalOpen, setVoidModalOpen] = useState(false);
  const [voidTarget, setVoidTarget] =
    useState<RetentionRow | null>(null);
  const [voidReason, setVoidReason] = useState('');
  const [voidSaving, setVoidSaving] = useState(false);

  async function loadRetentions() {
    setLoading(true);
    setErrorMessage(null);

    const { data, error } = await supabase
      .from('retention_documents')
      .select(`
        id,
        invoice_id,
        client_id,
        receipt_id,
        retention_type,
        amount,
        currency,
        exchange_rate,
        amount_nio,
        document_code,
        municipality,
        document_status,
        pending_reason,
        retention_date,
        received_date,
        voided_at,
        void_reason,
        notes,
        invoices ( company, invoice_number ),
        clients ( legal_name )
      `)
      .order('retention_date', { ascending: false })
      .order('created_at', { ascending: false });

    if (error) {
      setErrorMessage(error.message);
      setRows([]);
      setLoading(false);
      return;
    }

    const normalized: RetentionRow[] = (data || []).map(
      (row: any) => ({
        id: row.id,
        company: row.invoices?.company,
        invoice_id: row.invoice_id,
        client_id: row.client_id,
        receipt_id: row.receipt_id,
        invoice_number: String(
          row.invoices?.invoice_number || '—'
        ),
        legal_name: row.clients?.legal_name || '—',
        retention_type: row.retention_type,
        amount: Number(row.amount || 0),
        currency: row.currency,
        exchange_rate: Number(row.exchange_rate || 0),
        amount_nio: Number(row.amount_nio || 0),
        document_code: row.document_code,
        municipality: row.municipality,
        document_status: row.document_status,
        pending_reason: row.pending_reason,
        retention_date: row.retention_date,
        received_date: row.received_date,
        voided_at: row.voided_at,
        void_reason: row.void_reason,
        notes: row.notes,
      })
    );

    setRows(normalized);
    setLoading(false);
  }

  useEffect(() => {
    void loadRetentions();
  }, []);

  const companyRows = useMemo(
    () => rows.filter((row) => row.company === company),
    [rows, company]
  );

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();

    const result = companyRows.filter((row) => {
      if (
        statusFilter !== 'todos' &&
        row.document_status !== statusFilter
      ) {
        return false;
      }

      if (
        typeFilter !== 'todos' &&
        row.retention_type !== typeFilter
      ) {
        return false;
      }

      if (!query) return true;

      return (
        row.invoice_number.toLowerCase().includes(query) ||
        row.legal_name.toLowerCase().includes(query) ||
        (row.document_code || '').toLowerCase().includes(query) ||
        (row.municipality || '').toLowerCase().includes(query) ||
        (row.pending_reason || '').toLowerCase().includes(query)
      );
    });

    return result.sort((first, second) => {
      if (sortOption === 'amount_desc') {
        return second.amount_nio - first.amount_nio;
      }

      if (sortOption === 'invoice_desc') {
        return compareInvoiceNumbersDesc(
          first.invoice_number,
          second.invoice_number
        );
      }

      return (
        second.retention_date || ''
      ).localeCompare(first.retention_date || '');
    });
  }, [
    companyRows,
    search,
    statusFilter,
    typeFilter,
    sortOption,
  ]);

  const companyCount = (value: Company) =>
    rows.filter((row) => row.company === value).length;

  const pendingCount = companyRows.filter(
    (row) => row.document_status === 'pendiente'
  ).length;

  const receivedCount = companyRows.filter(
    (row) => row.document_status === 'recibida'
  ).length;

  const voidedCount = companyRows.filter(
    (row) => row.document_status === 'anulada'
  ).length;

  const pendingAmount = companyRows
    .filter((row) => row.document_status === 'pendiente')
    .reduce((sum, row) => sum + row.amount_nio, 0);

  const receivedAmount = companyRows
    .filter((row) => row.document_status === 'recibida')
    .reduce((sum, row) => sum + row.amount_nio, 0);

  function openEditModal(row: RetentionRow) {
    setEditTarget(row);

    setEditForm({
      retention_type: row.retention_type,
      amount: row.amount.toFixed(2),
      currency: row.currency,
      exchange_rate: row.exchange_rate.toFixed(4),
      document_code: row.document_code || '',
      municipality: row.municipality || '',
      document_status: row.document_status,
      pending_reason: row.pending_reason || 'por_recibir',
      retention_date: row.retention_date || '',
      received_date: row.received_date || '',
      notes: row.notes || '',
    });

    setErrorMessage(null);
    setEditModalOpen(true);
  }

  function setEditField<K extends keyof EditForm>(
    field: K,
    value: EditForm[K]
  ) {
    setEditForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  async function saveEdit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!editTarget) return;

    setErrorMessage(null);

    const amountText = editForm.amount.replace(',', '.');
    const rateText = editForm.exchange_rate.replace(',', '.');
    const amount = Number(amountText);
    const rate = Number(rateText);

    if (
      !validMoney(amountText) ||
      !Number.isFinite(amount) ||
      amount < 0
    ) {
      setErrorMessage(
        'El monto debe tener máximo dos decimales.'
      );
      return;
    }

    if (!Number.isFinite(rate) || rate <= 0) {
      setErrorMessage(
        'El tipo de cambio debe ser mayor que cero.'
      );
      return;
    }

    if (
      editForm.document_status === 'recibida' &&
      !editForm.document_code.trim()
    ) {
      setErrorMessage(
        'El código de constancia es obligatorio.'
      );
      return;
    }

    if (
      editForm.document_status === 'recibida' &&
      !editForm.retention_date
    ) {
      setErrorMessage(
        'La fecha de retención es obligatoria.'
      );
      return;
    }

    if (
      editForm.retention_type === 'municipal' &&
      !editForm.municipality.trim()
    ) {
      setErrorMessage(
        'El municipio es obligatorio para MN.'
      );
      return;
    }

    setEditSaving(true);

    const { error } = await supabase
      .from('retention_documents')
      .update({
        retention_type: editForm.retention_type,
        amount,
        currency: editForm.currency,
        exchange_rate: rate,
        document_code:
          editForm.document_status === 'recibida'
            ? editForm.document_code.trim()
            : null,
        municipality:
          editForm.retention_type === 'municipal'
            ? editForm.municipality.trim()
            : null,
        document_status: editForm.document_status,
        pending_reason:
          editForm.document_status === 'pendiente'
            ? editForm.pending_reason
            : null,
        retention_date:
          editForm.retention_date || null,
        received_date:
          editForm.received_date || null,
        notes: editForm.notes.trim() || null,
      })
      .eq('id', editTarget.id);

    setEditSaving(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setEditModalOpen(false);
    setEditTarget(null);
    await loadRetentions();
  }

  function openVoidModal(row: RetentionRow) {
    setVoidTarget(row);
    setVoidReason('');
    setErrorMessage(null);
    setVoidModalOpen(true);
  }

  async function voidRetention() {
    if (!voidTarget) return;

    const reason = voidReason.trim();

    if (!reason) {
      setErrorMessage('Escribe el motivo de anulación.');
      return;
    }

    const { data: userData } =
      await supabase.auth.getUser();

    if (!userData.user) {
      setErrorMessage(
        'No se encontró el usuario autenticado.'
      );
      return;
    }

    setVoidSaving(true);
    setErrorMessage(null);

    const { error } = await supabase
      .from('retention_documents')
      .update({
        document_status: 'anulada',
        voided_at: new Date().toISOString(),
        voided_by: userData.user.id,
        void_reason: reason,
      })
      .eq('id', voidTarget.id)
      .eq('document_status', 'recibida');

    setVoidSaving(false);

    if (error) {
      setErrorMessage(error.message);
      return;
    }

    setVoidModalOpen(false);
    setVoidTarget(null);
    await loadRetentions();
  }

  function exportCsv() {
    const header = [
      'Empresa',
      'Factura',
      'Cliente',
      'Tipo',
      'Monto_Original',
      'Moneda',
      'Monto_NIO',
      'Codigo_Constancia',
      'Municipio',
      'Estado',
      'Situacion_Pendiente',
      'Fecha_Retencion',
      'Fecha_Recepcion',
      'Observaciones',
    ];

    const escapeValue = (value: unknown) =>
      `"${String(value ?? '').replace(/"/g, '""')}"`;

    const csvRows = filteredRows.map((row) => [
      row.company,
      row.invoice_number,
      row.legal_name,
      TYPE_LABELS[row.retention_type],
      row.amount,
      row.currency,
      row.amount_nio,
      row.document_code || '',
      row.municipality || '',
      STATUS_LABELS[row.document_status],
      row.pending_reason || '',
      row.retention_date || '',
      row.received_date || '',
      row.notes || '',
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
    anchor.download = `retenciones_${company}.csv`;
    anchor.click();

    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-mcqc-dark">
            Retenciones
          </h1>

          <p className="text-sm text-slate-500">
            Control de constancias IR y municipales.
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
            onClick={() => void loadRetentions()}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 hover:bg-slate-50"
          >
            <RefreshCw size={15} />
            Actualizar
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
              ['todos', 'Todas'],
              ['pendiente', 'Pendientes'],
              ['recibida', 'Recibidas'],
              ['anulada', 'Anuladas'],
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
          placeholder="Buscar por factura, cliente, constancia o municipio..."
          className="w-full rounded-xl py-2.5 pl-10 pr-4 text-sm outline-none"
        />
      </div>

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-xs tabular-nums text-slate-500">
          <span>{pendingCount} pendientes</span>
          <span>{receivedCount} recibidas</span>
          <span className="text-rose-700">
            {voidedCount} anuladas
          </span>
          <span>Pendiente {nio(pendingAmount)}</span>
          <span className="font-semibold text-mcqc-dark">
            Recibido {nio(receivedAmount)}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <span>Tipo</span>

            <select
              value={typeFilter}
              onChange={(event) =>
                setTypeFilter(
                  event.target.value as 'todos' | RetentionType
                )
              }
              className={inputClass}
            >
              <option value="todos">Todas</option>
              <option value="ir">IR 2%</option>
              <option value="municipal">MN 1%</option>
            </select>
          </label>

          <label className="flex items-center gap-2 text-sm text-slate-600">
            <ArrowUpDown size={15} />

            <span>Ordenar</span>

            <select
              value={sortOption}
              onChange={(event) =>
                setSortOption(event.target.value as SortOption)
              }
              className={inputClass}
            >
              <option value="date_desc">Fecha más reciente</option>
              <option value="invoice_desc">
                Factura descendente
              </option>
              <option value="amount_desc">
                Monto mayor a menor
              </option>
            </select>
          </label>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {errorMessage}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <table className="w-full table-fixed text-xs">
          <colgroup>
            <col style={{ width: '8%' }} />
            <col style={{ width: '27%' }} />
            <col style={{ width: '7%' }} />
            <col style={{ width: '12%' }} />
            <col style={{ width: '11%' }} />
            <col style={{ width: '8%' }} />
            <col style={{ width: '8%' }} />
            <col style={{ width: '11%' }} />
            <col style={{ width: '8%' }} />
          </colgroup>

          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="whitespace-nowrap px-2 py-3">Factura</th>
              <th className="px-2 py-3">Cliente</th>
              <th className="whitespace-nowrap px-2 py-3">Tipo</th>
              <th className="whitespace-nowrap px-2 py-3 text-right">
                Monto
              </th>
              <th className="whitespace-nowrap px-2 py-3">
                Constancia
              </th>
              <th className="whitespace-nowrap px-2 py-3">
                Municipio
              </th>
              <th className="whitespace-nowrap px-2 py-3">Estado</th>
              <th className="whitespace-nowrap px-2 py-3">Fechas</th>
              <th className="whitespace-nowrap px-2 py-3">
                Acciones
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {filteredRows.map((row) => {
              const isReceived =
                row.document_status === 'recibida';

              const amounts = formatAmountCell(row);

              return (
                <tr key={row.id} className="hover:bg-slate-50">
                  <td className="break-words px-2 py-3">
                    <div className="font-mono font-semibold text-mcqc-dark">
                      {row.invoice_number}
                    </div>

                    <div className="text-xs text-slate-500">
                      {row.company}
                    </div>
                  </td>

                  <td className="break-words px-2 py-3 font-medium text-slate-700">
                    {row.legal_name}
                  </td>

                  <td className="px-2 py-3 align-top">
                    <span
                      className={`rounded-full px-2 py-1 text-xs font-semibold ${
                        row.retention_type === 'ir'
                          ? 'bg-purple-100 text-purple-700'
                          : 'bg-blue-100 text-blue-700'
                      }`}
                    >
                      {TYPE_LABELS[row.retention_type]}
                    </span>
                  </td>

                  <td className="px-2 py-3 align-top text-right font-mono text-xs">
                    <div className="font-semibold text-slate-700">
                      {amounts.original}
                    </div>

                    {amounts.equivalent && (
                      <div className="text-slate-500">
                        {amounts.equivalent}
                      </div>
                    )}
                  </td>

                  <td className="px-2 py-3 align-top">
                    <div className="font-mono text-slate-700">
                      {row.document_code || '—'}
                    </div>

                    {row.pending_reason && (
                      <div className="text-xs text-amber-700">
                        {row.pending_reason === 'por_retirar'
                          ? 'Por retirar'
                          : 'Por recibir'}
                      </div>
                    )}
                  </td>

                  <td className="px-2 py-3 align-top">
                    {row.retention_type === 'municipal'
                      ? row.municipality || '—'
                      : '—'}
                  </td>

                  <td className="px-2 py-3 align-top">
                    <span
                      className={`rounded-full px-2 py-1 text-xs font-semibold ${statusClass(
                        row.document_status
                      )}`}
                    >
                      {STATUS_LABELS[row.document_status]}
                    </span>

                    {row.void_reason && (
                      <div className="mt-1 max-w-[180px] text-xs text-slate-500">
                        {row.void_reason}
                      </div>
                    )}
                  </td>

                  <td className="whitespace-nowrap px-2 py-3 align-top text-xs leading-5 text-slate-600">
                    <div>
                      Retención:{' '}
                      {row.retention_date
                        ? fmtDate(row.retention_date)
                        : '—'}
                    </div>

                    <div>
                      Recepción:{' '}
                      {row.received_date
                        ? fmtDate(row.received_date)
                        : '—'}
                    </div>
                  </td>

                  <td className="whitespace-nowrap px-2 py-3 align-top">
                    <div className="flex items-center justify-center gap-1">
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => openEditModal(row)}
                          title="Editar constancia"
                          className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 hover:text-mcqc-petrol"
                        >
                          <Pencil size={14} />
                        </button>
                      )}

                      {isAdmin && isReceived && (
                        <button
                          type="button"
                          onClick={() => openVoidModal(row)}
                          title="Anular constancia"
                          className="rounded-lg p-1.5 text-rose-700 hover:bg-rose-50"
                        >
                          <Ban size={14} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}

            {!loading && filteredRows.length === 0 && (
              <tr>
                <td
                  colSpan={9}
                  className="px-4 py-10 text-center text-slate-500"
                >
                  No hay retenciones en esta vista.
                </td>
              </tr>
            )}

            {loading && (
              <tr>
                <td
                  colSpan={9}
                  className="px-4 py-10 text-center text-slate-500"
                >
                  Cargando retenciones...
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={editModalOpen}
        onClose={() => setEditModalOpen(false)}
        title="Editar retención"
        maxWidth="lg"
      >
        <form onSubmit={saveEdit} className="space-y-4">
          {errorMessage && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              {errorMessage}
            </div>
          )}

          {editTarget && (
            <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
              Factura:{' '}
              <strong>{editTarget.invoice_number}</strong>
              <br />
              Cliente:{' '}
              <strong>{editTarget.legal_name}</strong>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label>
              <span className="mb-1 block text-sm font-medium">
                Tipo de retención *
              </span>

              <select
                required
                value={editForm.retention_type}
                onChange={(event) =>
                  setEditField(
                    'retention_type',
                    event.target.value as RetentionType
                  )
                }
                className={`${inputClass} bg-white`}
              >
                <option value="ir">IR 2%</option>
                <option value="municipal">MN 1%</option>
              </select>
            </label>

            <label>
              <span className="mb-1 block text-sm font-medium">
                Estado *
              </span>

              <select
                required
                value={editForm.document_status}
                onChange={(event) =>
                  setEditField(
                    'document_status',
                    event.target.value as DocumentStatus
                  )
                }
                className={`${inputClass} bg-white`}
              >
                <option value="pendiente">Pendiente</option>
                <option value="recibida">Recibida</option>
                <option value="anulada">Anulada</option>
              </select>
            </label>

            <label>
              <span className="mb-1 block text-sm font-medium">
                Monto *
              </span>

              <input
                required
                type="text"
                inputMode="decimal"
                value={editForm.amount}
                onChange={(event) => {
                  const value = event.target.value;

                  if (validMoney(value)) {
                    setEditField('amount', value);
                  }
                }}
                className={inputClass}
              />
            </label>

            <label>
              <span className="mb-1 block text-sm font-medium">
                Moneda *
              </span>

              <select
                required
                value={editForm.currency}
                onChange={(event) =>
                  setEditField(
                    'currency',
                    event.target.value as Currency
                  )
                }
                className={`${inputClass} bg-white`}
              >
                <option value="NIO">Córdobas</option>
                <option value="USD">Dólares</option>
              </select>
            </label>

            <label>
              <span className="mb-1 block text-sm font-medium">
                Tipo de cambio *
              </span>

              <input
                required
                type="text"
                inputMode="decimal"
                value={editForm.exchange_rate}
                onChange={(event) =>
                  setEditField(
                    'exchange_rate',
                    event.target.value
                  )
                }
                className={inputClass}
              />
            </label>

            <label>
              <span className="mb-1 block text-sm font-medium">
                Código de constancia
                {editForm.document_status === 'recibida'
                  ? ' *'
                  : ''}
              </span>

              <input
                value={editForm.document_code}
                onChange={(event) =>
                  setEditField(
                    'document_code',
                    event.target.value
                  )
                }
                className={inputClass}
              />
            </label>

            {editForm.document_status === 'pendiente' && (
              <label>
                <span className="mb-1 block text-sm font-medium">
                  Situación
                </span>

                <select
                  value={editForm.pending_reason}
                  onChange={(event) =>
                    setEditField(
                      'pending_reason',
                      event.target.value as PendingReason
                    )
                  }
                  className={`${inputClass} bg-white`}
                >
                  <option value="por_recibir">
                    Por recibir
                  </option>
                  <option value="por_retirar">
                    Por retirar
                  </option>
                </select>
              </label>
            )}

            {editForm.retention_type === 'municipal' && (
              <label>
                <span className="mb-1 block text-sm font-medium">
                  Municipio *
                </span>

                <input
                  required
                  value={editForm.municipality}
                  onChange={(event) =>
                    setEditField(
                      'municipality',
                      event.target.value
                    )
                  }
                  className={inputClass}
                />
              </label>
            )}

            {editForm.document_status === 'recibida' && (
              <label>
                <span className="mb-1 block text-sm font-medium">
                  Fecha de retención *
                </span>

                <DateInput
                  required
                  value={editForm.retention_date}
                  onChange={(value) =>
                    setEditField(
                      'retention_date',
                      value
                    )
                  }
                  className={inputClass}
                />
              </label>
            )}

            <label>
              <span className="mb-1 block text-sm font-medium">
                Fecha de recepción de la retención
              </span>

              <DateInput
                value={editForm.received_date}
                onChange={(value) =>
                  setEditField(
                    'received_date',
                    value
                  )
                }
                className={inputClass}
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block text-sm font-medium">
              Observaciones
            </span>

            <textarea
              rows={3}
              value={editForm.notes}
              onChange={(event) =>
                setEditField('notes', event.target.value)
              }
              className={inputClass}
            />
          </label>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setEditModalOpen(false)}
              className="rounded-lg bg-slate-100 px-4 py-2 text-sm"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={editSaving}
              className="rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {editSaving ? 'Guardando...' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={voidModalOpen}
        onClose={() => setVoidModalOpen(false)}
        title={`Anular constancia ${
          voidTarget?.document_code || ''
        }`}
        maxWidth="2xl"
      >
        <div className="space-y-4 p-5">
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            La constancia no se eliminará. Quedará registrada como anulada y conservará su historial.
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
              placeholder="Ejemplo: Error en el código de la constancia"
            />
          </label>

          {errorMessage && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              {errorMessage}
            </div>
          )}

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
              onClick={() => void voidRetention()}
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