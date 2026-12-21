import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { addYearsISO, daysUntil, fmtDate, todayISO, usd } from '../lib/format';
import type { Client, Company } from '../lib/types';
import DateInput from './DateInput';
import Modal from './Modal';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Pencil,
  Plus,
  Receipt,
  Search,
} from 'lucide-react';

type PayStatus = 'pagado' | 'pendiente';

interface ImproveInvoiceRef {
  id: string;
  company: Company;
  invoice_number: string;
  invoice_date: string;
  client_id: string | null;
  total_usd: number;
}

interface ImproveAccount {
  id: string;
  client_id: string;
  plan_name: string;
  annual_fee_usd: number;
  start_date: string;
  renewal_date: string;
  payment_status: PayStatus;
  paid_date: string | null;
  invoice_id: string | null;
  invoice_number: string | null;
  access_url: string | null;
  login_user: string | null;
  notes: string | null;
}

interface ImproveProps {
  clients: Client[];
  isAdmin: boolean;
  onOpenInvoice?: (opts: { company?: Company; invoiceNumber: string }) => void;
}

function isValidMoneyInput(value: string): boolean {
  return /^\d*(\.\d{0,2})?$/.test(value);
}

function moneyValue(value: string): number {
  const normalized = value.replace(',', '.').trim();

  if (!normalized) return 0;

  const number = Number(normalized);

  if (!Number.isFinite(number) || number < 0) {
    return 0;
  }

  return Math.round(number * 100) / 100;
}

export default function Improve({
  clients,
  isAdmin,
  onOpenInvoice,
}: ImproveProps) {
  const [accounts, setAccounts] = useState<ImproveAccount[]>([]);
  const [invoices, setInvoices] = useState<ImproveInvoiceRef[]>([]);
  const [secrets, setSecrets] = useState<Map<string, string>>(new Map());
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [tab, setTab] = useState<
    'todos' | 'pendiente' | 'pagado' | 'por_vencer'
  >('todos');
  const [search, setSearch] = useState('');

  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<ImproveAccount | null>(null);
  const [clientId, setClientId] = useState('');
  const [planName, setPlanName] = useState('Licencia Anual Improve');
  const [annualFee, setAnnualFee] = useState('1200');
  const [startDate, setStartDate] = useState(todayISO());
  const [renewalDate, setRenewalDate] = useState(addYearsISO(todayISO(), 1));
  const [payStatus, setPayStatus] = useState<PayStatus>('pendiente');
  const [paidDate, setPaidDate] = useState('');
  const [invoiceId, setInvoiceId] = useState('');
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [accessUrl, setAccessUrl] = useState(
    'https://improve.multiconsultores.com'
  );
  const [loginUser, setLoginUser] = useState('');
  const [loginSecret, setLoginSecret] = useState('');
  const [notes, setNotes] = useState('');
  const [formErr, setFormErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const clientMap = useMemo(
    () => new Map(clients.map((c) => [c.id, c])),
    [clients]
  );

  const invoiceById = useMemo(
    () => new Map(invoices.map((inv) => [inv.id, inv])),
    [invoices]
  );

  async function loadData() {
    const [accRes, credRes, invRes] = await Promise.all([
      supabase
        .from('improve_accounts')
        .select('*')
        .order('renewal_date', { ascending: true }),

      isAdmin
        ? supabase
            .from('improve_credentials')
            .select('account_id, secret_encrypted')
        : Promise.resolve({ data: [], error: null }),

      supabase
        .from('invoices')
        .select(
          'id, company, invoice_number, invoice_date, client_id, total_usd, status'
        )
        .eq('status', 'emitida')
        .order('invoice_date', { ascending: false }),
    ]);

    if (accRes.error) {
      setPageError(accRes.error.message);
    } else {
      setAccounts(
        (accRes.data || []).map((account: any) => ({
          ...account,
          annual_fee_usd: Number(account.annual_fee_usd),
        })) as ImproveAccount[]
      );
    }

    if (!credRes.error && credRes.data) {
      setSecrets(
        new Map(
          (credRes.data as any[]).map((credential) => [
            credential.account_id,
            credential.secret_encrypted,
          ])
        )
      );
    }

    if (!invRes.error && invRes.data) {
      setInvoices(
        (invRes.data as any[]).map((invoice) => ({
          id: invoice.id,
          company: invoice.company as Company,
          invoice_number: invoice.invoice_number,
          invoice_date: invoice.invoice_date,
          client_id: invoice.client_id,
          total_usd: Number(invoice.total_usd || 0),
        }))
      );
    }

    setLoading(false);
  }

  useEffect(() => {
    void loadData();

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  function openForm(account?: ImproveAccount, forcePaid = false) {
    setFormErr(null);
    setEditing(account || null);

    const today = todayISO();

    setClientId(account?.client_id || '');
    setPlanName(account?.plan_name || 'Licencia Anual Improve');
    setAnnualFee(
      account ? Number(account.annual_fee_usd).toFixed(2) : '1200.00'
    );
    setStartDate(account?.start_date || today);
    setRenewalDate(account?.renewal_date || addYearsISO(today, 1));

    const nextStatus: PayStatus = forcePaid
      ? 'pagado'
      : account?.payment_status || 'pendiente';

    setPayStatus(nextStatus);
    setPaidDate(account?.paid_date || (forcePaid ? today : ''));
    setInvoiceId(account?.invoice_id || '');
    setInvoiceNumber(account?.invoice_number || '');
    setAccessUrl(account?.access_url || 'https://improve.multiconsultores.com');
    setLoginUser(account?.login_user || '');
    setLoginSecret(account ? secrets.get(account.id) || '' : '');
    setNotes(account?.notes || '');
    setModal(true);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormErr(null);

    if (!clientId) {
      setFormErr('Selecciona el cliente.');
      return;
    }

    const normalizedFee = annualFee.replace(',', '.');

    if (!isValidMoneyInput(normalizedFee) || normalizedFee.trim() === '') {
      setFormErr('La tarifa anual debe tener máximo dos decimales.');
      return;
    }

    const fee = moneyValue(normalizedFee);

    if (!Number.isFinite(fee) || fee < 0) {
      setFormErr('Monto anual inválido.');
      return;
    }

    if (accessUrl.trim() && !/^https?:\/\//i.test(accessUrl.trim())) {
      setFormErr('La URL de acceso debe iniciar con http:// o https://');
      return;
    }

    const linkedInvoice = invoiceId ? invoiceById.get(invoiceId) : undefined;

    const resolvedInvoiceNumber =
      payStatus === 'pagado'
        ? invoiceNumber.trim() ||
          (linkedInvoice
            ? `${linkedInvoice.company} · ${linkedInvoice.invoice_number}`
            : null)
        : null;

    const payload = {
      client_id: clientId,
      plan_name: planName.trim() || 'Licencia Anual Improve',
      annual_fee_usd: fee,
      start_date: startDate,
      renewal_date: renewalDate,
      payment_status: payStatus,
      paid_date: payStatus === 'pagado' ? paidDate || todayISO() : null,
      invoice_id: payStatus === 'pagado' ? invoiceId || null : null,
      invoice_number: resolvedInvoiceNumber,
      access_url: accessUrl.trim() || null,
      login_user: loginUser.trim() || null,
      notes: notes.trim() || null,
    };

    setSaving(true);

    const result = editing
      ? await supabase
          .from('improve_accounts')
          .update(payload)
          .eq('id', editing.id)
          .select('id')
          .single()
      : await supabase
          .from('improve_accounts')
          .insert(payload)
          .select('id')
          .single();

    if (result.error || !result.data) {
      setSaving(false);
      setFormErr(result.error?.message || 'No se pudo guardar.');
      return;
    }

    if (isAdmin && loginSecret.trim()) {
      const { error: credentialError } = await supabase
        .from('improve_credentials')
        .upsert(
          {
            account_id: result.data.id,
            secret_encrypted: loginSecret.trim(),
          },
          { onConflict: 'account_id' }
        );

      if (credentialError) {
        setSaving(false);
        setFormErr(
          `La cuenta se guardó, pero no se pudo guardar la credencial: ${credentialError.message}`
        );
        return;
      }
    }

    setSaving(false);
    setModal(false);
    await loadData();
  }

  async function markPaid(account: ImproveAccount) {
    if (account.payment_status === 'pendiente') {
      openForm(account, true);
      return;
    }

    await supabase
      .from('improve_accounts')
      .update({
        payment_status: 'pendiente',
        paid_date: null,
        invoice_id: null,
        invoice_number: null,
      })
      .eq('id', account.id);

    await loadData();
  }

  function toggleReveal(id: string) {
    setRevealed((previous) => {
      const next = new Set(previous);

      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }

      return next;
    });
  }

  const pendingAccounts = accounts.filter(
    (account) => account.payment_status === 'pendiente'
  );

  const paidAccounts = accounts.filter(
    (account) => account.payment_status === 'pagado'
  );

  const expiringAccounts = accounts.filter(
    (account) => daysUntil(account.renewal_date) <= 30
  );

  const filtered = accounts.filter((account) => {
    if (tab === 'pendiente' && account.payment_status !== 'pendiente') {
      return false;
    }

    if (tab === 'pagado' && account.payment_status !== 'pagado') {
      return false;
    }

    if (tab === 'por_vencer' && daysUntil(account.renewal_date) > 30) {
      return false;
    }

    const query = search.trim().toLowerCase();

    if (!query) return true;

    const client = clientMap.get(account.client_id);

    return (
      (client?.legal_name || '').toLowerCase().includes(query) ||
      (client?.trade_name || '').toLowerCase().includes(query) ||
      account.plan_name.toLowerCase().includes(query) ||
      (account.login_user || '').toLowerCase().includes(query) ||
      (account.invoice_number || '').toLowerCase().includes(query)
    );
  });

  const sortedInvoices = useMemo(() => {
    return [...invoices].sort((first, second) => {
      const firstMatch = clientId && first.client_id === clientId ? 0 : 1;

      const secondMatch = clientId && second.client_id === clientId ? 0 : 1;

      if (firstMatch !== secondMatch) {
        return firstMatch - secondMatch;
      }

      return second.invoice_date.localeCompare(first.invoice_date);
    });
  }, [invoices, clientId]);

  const pendingUsd = pendingAccounts.reduce(
    (sum, account) => sum + account.annual_fee_usd,
    0
  );

  const paidUsd = paidAccounts.reduce(
    (sum, account) => sum + account.annual_fee_usd,
    0
  );

  if (loading) {
    return (
      <p className="text-sm text-slate-500">Cargando clientes de Improve...</p>
    );
  }

  const inputCls =
    'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm';

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-mcqc-dark">
            Improve — Suscripciones Anuales
          </h1>

          <p className="text-sm text-slate-500">
            Control de clientes con licencia anual de Improve, cobros pendientes
            y credenciales de acceso.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openForm()}
          className="inline-flex shrink-0 items-center gap-1.5 self-start whitespace-nowrap rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-medium text-white hover:bg-mcqc-dark"
        >
          <Plus className="h-4 w-4" />
          Agregar cliente Improve
        </button>
      </div>

      {pageError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {pageError}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">
            Pendientes de cobro
          </p>

          <p className="mt-1 text-2xl font-bold tabular-nums text-amber-700">
            {pendingAccounts.length}
          </p>

          <p className="font-mono text-xs tabular-nums text-slate-500">
            {usd(pendingUsd)} por cobrar
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">
            Pagados (ciclo actual)
          </p>

          <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">
            {paidAccounts.length}
          </p>

          <p className="font-mono text-xs tabular-nums text-slate-500">
            {usd(paidUsd)} cobrados
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">
            Renovaciones ≤ 30 días
          </p>

          <p className="mt-1 text-2xl font-bold tabular-nums text-mcqc-dark">
            {expiringAccounts.length}
          </p>

          <p className="text-xs text-slate-500">Vigencia anual de 1 año</p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[14rem] flex-1 rounded-xl border border-slate-200 bg-white">
          <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />

          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar cliente, plan o usuario de acceso..."
            className="w-full rounded-xl py-2.5 pl-10 pr-4 text-sm focus:outline-none"
          />
        </div>

        <div className="inline-flex gap-1 rounded-xl bg-slate-200/70 p-1">
          {(
            [
              ['todos', 'Todos'],
              ['pendiente', 'Pendientes'],
              ['pagado', 'Pagados'],
              ['por_vencer', 'Por vencer'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === key
                  ? 'bg-white text-mcqc-dark shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {filtered.map((account) => {
          const client = clientMap.get(account.client_id);
          const daysLeft = daysUntil(account.renewal_date);
          const secret = secrets.get(account.id);
          const isOpen = revealed.has(account.id);

          return (
            <div
              key={account.id}
              className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-mcqc-dark">
                    {client?.legal_name || 'Cliente'}

                    <span className="ml-2 text-xs font-normal text-slate-500">
                      · {account.plan_name}
                    </span>
                  </p>

                  <p className="mt-0.5 font-mono text-xs tabular-nums text-slate-500">
                    Vigencia: {fmtDate(account.start_date)} al{' '}
                    {fmtDate(account.renewal_date)}
                    {daysLeft < 0
                      ? ` · Vencida hace ${-daysLeft} d`
                      : daysLeft <= 30
                      ? ` · Renueva en ${daysLeft} d`
                      : ''}
                  </p>

                  {account.payment_status === 'pagado' &&
                    (account.invoice_number || account.invoice_id) &&
                    (() => {
                      const linked = account.invoice_id
                        ? invoiceById.get(account.invoice_id)
                        : undefined;

                      const label = linked
                        ? `${linked.company} · ${linked.invoice_number}`
                        : account.invoice_number || '';

                      const parsedMatch = /^(MC|QC)\s*·\s*(.+)$/i.exec(label);

                      const targetCompany =
                        linked?.company ||
                        (parsedMatch
                          ? (parsedMatch[1].toUpperCase() as Company)
                          : undefined);

                      const queryNumber =
                        linked?.invoice_number ||
                        (parsedMatch ? parsedMatch[2].trim() : label.trim());

                      return (
                        <div className="mt-1">
                          {onOpenInvoice ? (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenInvoice({
                                  company: targetCompany,
                                  invoiceNumber: queryNumber,
                                })
                              }
                              className="inline-flex items-center gap-1 font-mono text-xs font-medium text-mcqc-petrol hover:underline"
                              title="Ver factura en Facturación"
                            >
                              <Receipt className="h-3.5 w-3.5" />
                              Factura {label}
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 font-mono text-xs text-slate-600">
                              <Receipt className="h-3.5 w-3.5" />
                              Factura {label}
                            </span>
                          )}
                        </div>
                      );
                    })()}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className="font-mono text-sm font-bold tabular-nums text-mcqc-dark">
                    {usd(account.annual_fee_usd)}/año
                  </span>

                  <button
                    type="button"
                    onClick={() => markPaid(account)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                      account.payment_status === 'pagado'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    }`}
                  >
                    {account.payment_status === 'pagado' ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Pagado{' '}
                        {account.paid_date
                          ? `(${fmtDate(account.paid_date)})`
                          : ''}
                      </>
                    ) : (
                      <>
                        <Clock className="h-3.5 w-3.5" />
                        Pendiente de pago
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => openForm(account)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                    title="Editar"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {(account.access_url || account.login_user || secret) && (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  {account.access_url && (
                    <a
                      href={account.access_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-mcqc-petrol hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Abrir Improve
                    </a>
                  )}

                  {account.login_user && (
                    <span className="inline-flex items-center gap-1 font-mono">
                      <KeyRound className="h-3.5 w-3.5 text-slate-400" />
                      Usuario: {account.login_user}
                    </span>
                  )}

                  {isAdmin && secret && (
                    <span className="inline-flex items-center gap-1.5 font-mono">
                      Clave: {isOpen ? secret : '••••••••'}
                      <button
                        type="button"
                        onClick={() => toggleReveal(account.id)}
                        className="text-slate-400 hover:text-mcqc-dark"
                        title={isOpen ? 'Ocultar' : 'Mostrar'}
                      >
                        {isOpen ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </span>
                  )}
                </div>
              )}

              {account.notes && (
                <p className="text-xs text-slate-500">{account.notes}</p>
              )}
            </div>
          );
        })}

        {filtered.length === 0 && (
          <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No hay cuentas Improve en esta categoría.
          </p>
        )}
      </div>

      <Modal
        open={modal}
        onClose={() => setModal(false)}
        title={editing ? 'Editar cuenta Improve' : 'Nueva cuenta Improve'}
        maxWidth="lg"
      >
        <form onSubmit={save} className="space-y-3" autoComplete="off">
          {formErr && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              {formErr}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Cliente *
            </label>

            <select
              required
              value={clientId}
              onChange={(event) => setClientId(event.target.value)}
              className={`${inputCls} bg-white`}
            >
              <option value="">Selecciona cliente...</option>

              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.legal_name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Plan / descripción *
              </label>

              <input
                required
                autoComplete="off"
                value={planName}
                onChange={(event) => setPlanName(event.target.value)}
                className={inputCls}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Tarifa anual (US$) *
              </label>

              <input
                required
                type="text"
                inputMode="decimal"
                autoComplete="off"
                value={annualFee}
                onChange={(event) => {
                  const value = event.target.value.replace(',', '.');

                  if (isValidMoneyInput(value)) {
                    setAnnualFee(value);
                  }
                }}
                className={`${inputCls} font-mono`}
                placeholder="0.00"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Inicio de licencia *
              </label>

              <DateInput
                required
                value={startDate}
                onChange={(iso) => {
                  setStartDate(iso);

                  if (iso && !editing) {
                    setRenewalDate(addYearsISO(iso, 1));
                  }
                }}
                className={inputCls}
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Renovación (1 año) *
              </label>

              <DateInput
                required
                value={renewalDate}
                onChange={setRenewalDate}
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Estado de pago
              </label>

              <select
                value={payStatus}
                onChange={(event) => {
                  const status = event.target.value as PayStatus;

                  setPayStatus(status);

                  if (status === 'pagado' && !paidDate) {
                    setPaidDate(todayISO());
                  }
                }}
                className={`${inputCls} bg-white`}
              >
                <option value="pendiente">Pendiente de pago</option>
                <option value="pagado">Pagado</option>
              </select>
            </div>

            {payStatus === 'pagado' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Fecha de pago
                </label>

                <DateInput
                  value={paidDate}
                  onChange={setPaidDate}
                  className={inputCls}
                />
              </div>
            )}
          </div>

          {payStatus === 'pagado' && (
            <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
              <p className="text-xs font-semibold text-emerald-900">
                Referencia de factura (cruce con Facturación)
              </p>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-700">
                    Vincular factura emitida
                  </label>

                  <select
                    autoComplete="off"
                    value={invoiceId}
                    onChange={(event) => {
                      const id = event.target.value;

                      setInvoiceId(id);

                      const invoice = id ? invoiceById.get(id) : undefined;

                      if (invoice) {
                        setInvoiceNumber(
                          `${invoice.company} · ${invoice.invoice_number}`
                        );
                      }
                    }}
                    className={`${inputCls} bg-white`}
                  >
                    <option value="">— Escribir número manualmente —</option>

                    {sortedInvoices.map((invoice) => {
                      const clientName = invoice.client_id
                        ? clientMap.get(invoice.client_id)?.legal_name
                        : '';

                      return (
                        <option key={invoice.id} value={invoice.id}>
                          {invoice.company} · {invoice.invoice_number}
                          {clientName ? ` — ${clientName}` : ''} (
                          {usd(invoice.total_usd)})
                        </option>
                      );
                    })}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-700">
                    Número de factura
                  </label>

                  <input
                    autoComplete="off"
                    placeholder="Ej. QC · 333"
                    value={invoiceNumber}
                    onChange={(event) => {
                      const value = event.target.value;

                      setInvoiceNumber(value);

                      if (invoiceId) {
                        const invoice = invoiceById.get(invoiceId);

                        if (
                          !invoice ||
                          `${invoice.company} · ${invoice.invoice_number}` !==
                            value
                        ) {
                          setInvoiceId('');
                        }
                      }
                    }}
                    className={`${inputCls} bg-white font-mono`}
                  />
                </div>
              </div>
            </div>
          )}

          <div
            className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3"
            autoComplete="off"
          >
            <p className="text-xs font-semibold text-mcqc-dark">
              Credenciales de acceso a Improve
            </p>

            <input
              type="url"
              name="improve-access-url"
              autoComplete="off"
              placeholder="URL de acceso (https://...)"
              value={accessUrl}
              onChange={(event) => setAccessUrl(event.target.value)}
              className={`${inputCls} bg-white`}
            />

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                name="improve-login-user"
                autoComplete="new-password"
                placeholder="Usuario de acceso"
                value={loginUser}
                onChange={(event) => setLoginUser(event.target.value)}
                className={`${inputCls} bg-white font-mono`}
              />

              {isAdmin && (
                <input
                  type="password"
                  name="improve-login-secret"
                  autoComplete="new-password"
                  placeholder={
                    editing
                      ? 'Nueva contraseña (opcional)'
                      : 'Contraseña / token'
                  }
                  value={loginSecret}
                  onChange={(event) => setLoginSecret(event.target.value)}
                  className={`${inputCls} bg-white font-mono`}
                />
              )}
            </div>
          </div>

          <textarea
            rows={2}
            autoComplete="off"
            placeholder="Notas..."
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            className={inputCls}
          />

          {formErr && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              {formErr}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModal(false)}
              className="rounded-lg bg-slate-100 px-4 py-2 text-sm"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
