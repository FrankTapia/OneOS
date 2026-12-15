import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { addYearsISO, daysUntil, fmtDate, todayISO, usd } from '../lib/format';
import type { Client, Company } from '../lib/types';
import DateInput from './DateInput';
import Modal from './Modal';
import { CheckCircle2, Clock, ExternalLink, Eye, EyeOff, KeyRound, Pencil, Plus, Receipt, Search } from 'lucide-react';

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

export default function Improve({ clients, isAdmin, onOpenInvoice }: ImproveProps) {
  const [accounts, setAccounts] = useState<ImproveAccount[]>([]);
  const [invoices, setInvoices] = useState<ImproveInvoiceRef[]>([]);
  const [secrets, setSecrets] = useState<Map<string, string>>(new Map());
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [tab, setTab] = useState<'todos' | 'pendiente' | 'pagado' | 'por_vencer'>('todos');
  const [search, setSearch] = useState('');

  // Modal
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
  const [accessUrl, setAccessUrl] = useState('https://improve.multiconsultores.com');
  const [loginUser, setLoginUser] = useState('');
  const [loginSecret, setLoginSecret] = useState('');
  const [notes, setNotes] = useState('');
  const [formErr, setFormErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const invoiceById = useMemo(() => new Map(invoices.map((inv) => [inv.id, inv])), [invoices]);

  async function loadData() {
    const [accRes, credRes, invRes] = await Promise.all([
      supabase.from('improve_accounts').select('*').order('renewal_date', { ascending: true }),
      isAdmin ? supabase.from('improve_credentials').select('account_id, secret_encrypted') : Promise.resolve({ data: [], error: null }),
      supabase
        .from('invoices')
        .select('id, company, invoice_number, invoice_date, client_id, total_usd, status')
        .eq('status', 'emitida')
        .order('invoice_date', { ascending: false }),
    ]);
    if (accRes.error) setPageError(accRes.error.message);
    else {
      setAccounts(
        (accRes.data || []).map((a: any) => ({
          ...a,
          annual_fee_usd: Number(a.annual_fee_usd),
        })) as ImproveAccount[]
      );
    }
    if (!credRes.error && credRes.data) {
      setSecrets(new Map((credRes.data as any[]).map((c) => [c.account_id, c.secret_encrypted])));
    }
    if (!invRes.error && invRes.data) {
      setInvoices(
        (invRes.data as any[]).map((i) => ({
          id: i.id,
          company: i.company as Company,
          invoice_number: i.invoice_number,
          invoice_date: i.invoice_date,
          client_id: i.client_id,
          total_usd: Number(i.total_usd || 0),
        }))
      );
    }
    setLoading(false);
  }

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);

  function openForm(acc?: ImproveAccount, forcePaid = false) {
    setFormErr(null);
    setEditing(acc || null);
    const today = todayISO();
    setClientId(acc?.client_id || '');
    setPlanName(acc?.plan_name || 'Licencia Anual Improve');
    setAnnualFee(acc ? String(acc.annual_fee_usd) : '1200');
    setStartDate(acc?.start_date || today);
    setRenewalDate(acc?.renewal_date || addYearsISO(today, 1));
    const nextStatus = forcePaid ? 'pagado' : acc?.payment_status || 'pendiente';
    setPayStatus(nextStatus);
    setPaidDate(acc?.paid_date || (forcePaid ? today : ''));
    setInvoiceId(acc?.invoice_id || '');
    setInvoiceNumber(acc?.invoice_number || '');
    setAccessUrl(acc?.access_url || 'https://improve.multiconsultores.com');
    setLoginUser(acc?.login_user || '');
    setLoginSecret(acc ? secrets.get(acc.id) || '' : '');
    setNotes(acc?.notes || '');
    setModal(true);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setFormErr(null);
    if (!clientId) return setFormErr('Selecciona el cliente.');
    const fee = Number(annualFee);
    if (!Number.isFinite(fee) || fee < 0) return setFormErr('Monto anual inválido.');
    if (accessUrl.trim() && !/^https?:\/\//i.test(accessUrl.trim())) {
      return setFormErr('La URL de acceso debe iniciar con http:// o https://');
    }

    const linkedInv = invoiceId ? invoiceById.get(invoiceId) : undefined;
    const resolvedInvNum =
      payStatus === 'pagado'
        ? invoiceNumber.trim() || (linkedInv ? `${linkedInv.company} · ${linkedInv.invoice_number}` : null)
        : null;

    const payload = {
      client_id: clientId,
      plan_name: planName.trim() || 'Licencia Anual Improve',
      annual_fee_usd: Math.round(fee * 100) / 100,
      start_date: startDate,
      renewal_date: renewalDate,
      payment_status: payStatus,
      paid_date: payStatus === 'pagado' ? paidDate || todayISO() : null,
      invoice_id: payStatus === 'pagado' ? invoiceId || null : null,
      invoice_number: resolvedInvNum,
      access_url: accessUrl.trim() || null,
      login_user: loginUser.trim() || null,
      notes: notes.trim() || null,
    };

    setSaving(true);
    const res = editing
      ? await supabase.from('improve_accounts').update(payload).eq('id', editing.id).select('id').single()
      : await supabase.from('improve_accounts').insert(payload).select('id').single();

    if (res.error || !res.data) {
      setSaving(false);
      return setFormErr(res.error?.message || 'No se pudo guardar.');
    }

    if (isAdmin && loginSecret.trim()) {
      await supabase.from('improve_credentials').insert({
        account_id: res.data.id,
        secret_encrypted: loginSecret.trim(),
      });
    }
    setSaving(false);
    setModal(false);
    await loadData();
  }

  async function markPaid(acc: ImproveAccount) {
    if (acc.payment_status === 'pendiente') {
      openForm(acc, true);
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
      .eq('id', acc.id);
    await loadData();
  }

  function toggleReveal(id: string) {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const pendingAccounts = accounts.filter((a) => a.payment_status === 'pendiente');
  const paidAccounts = accounts.filter((a) => a.payment_status === 'pagado');
  const expiringAccounts = accounts.filter((a) => daysUntil(a.renewal_date) <= 30);

  const filtered = accounts.filter((a) => {
    if (tab === 'pendiente' && a.payment_status !== 'pendiente') return false;
    if (tab === 'pagado' && a.payment_status !== 'pagado') return false;
    if (tab === 'por_vencer' && daysUntil(a.renewal_date) > 30) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const cl = clientMap.get(a.client_id);
    return (
      (cl?.legal_name || '').toLowerCase().includes(q) ||
      (cl?.trade_name || '').toLowerCase().includes(q) ||
      a.plan_name.toLowerCase().includes(q) ||
      (a.login_user || '').toLowerCase().includes(q) ||
      (a.invoice_number || '').toLowerCase().includes(q)
    );
  });

  const sortedInvoices = useMemo(() => {
    return [...invoices].sort((a, b) => {
      const aMatch = clientId && a.client_id === clientId ? 0 : 1;
      const bMatch = clientId && b.client_id === clientId ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return b.invoice_date.localeCompare(a.invoice_date);
    });
  }, [invoices, clientId]);

  const pendingUsd = pendingAccounts.reduce((s, a) => s + a.annual_fee_usd, 0);
  const paidUsd = paidAccounts.reduce((s, a) => s + a.annual_fee_usd, 0);

  if (loading) return <p className="text-sm text-slate-500">Cargando clientes de Improve...</p>;

  const inputCls = 'w-full px-3 py-2 text-sm border border-slate-200 rounded-lg';

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-mcqc-dark">Improve — Suscripciones Anuales</h1>
          <p className="text-sm text-slate-500">
            Control de clientes con licencia anual de Improve, cobros pendientes y credenciales de acceso.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openForm()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark self-start whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" /> Agregar cliente Improve
        </button>
      </div>

      {pageError && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{pageError}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <p className="text-xs font-medium text-slate-500">Pendientes de cobro</p>
          <p className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">{pendingAccounts.length}</p>
          <p className="text-xs text-slate-500 font-mono tabular-nums">{usd(pendingUsd)} por cobrar</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <p className="text-xs font-medium text-slate-500">Pagados (ciclo actual)</p>
          <p className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">{paidAccounts.length}</p>
          <p className="text-xs text-slate-500 font-mono tabular-nums">{usd(paidUsd)} cobrados</p>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200">
          <p className="text-xs font-medium text-slate-500">Renovaciones ≤ 30 días</p>
          <p className="text-2xl font-bold text-mcqc-dark mt-1 tabular-nums">{expiringAccounts.length}</p>
          <p className="text-xs text-slate-500">Vigencia anual de 1 año</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[14rem] bg-white rounded-xl border border-slate-200">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente, plan o usuario de acceso..."
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl focus:outline-none"
          />
        </div>
        <div className="inline-flex p-1 bg-slate-200/70 rounded-xl gap-1">
          {([
            ['todos', 'Todos'],
            ['pendiente', 'Pendientes'],
            ['pagado', 'Pagados'],
            ['por_vencer', 'Por vencer'],
          ] as const).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                tab === k ? 'bg-white text-mcqc-dark shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {filtered.map((a) => {
          const client = clientMap.get(a.client_id);
          const daysLeft = daysUntil(a.renewal_date);
          const secret = secrets.get(a.id);
          const isOpen = revealed.has(a.id);

          return (
            <div key={a.id} className="bg-white p-4 rounded-xl border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-mcqc-dark">
                    {client?.legal_name || 'Cliente'}
                    <span className="text-xs font-normal text-slate-500 ml-2">· {a.plan_name}</span>
                  </p>
                  <p className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                    Vigencia: {fmtDate(a.start_date)} al {fmtDate(a.renewal_date)}
                    {daysLeft < 0
                      ? ` · Vencida hace ${-daysLeft} d`
                      : daysLeft <= 30
                      ? ` · Renueva en ${daysLeft} d`
                      : ''}
                  </p>
                  {a.payment_status === 'pagado' && (a.invoice_number || a.invoice_id) && (() => {
                    const linked = a.invoice_id ? invoiceById.get(a.invoice_id) : undefined;
                    const label = linked ? `${linked.company} · ${linked.invoice_number}` : a.invoice_number || '';
                    const parsedMatch = /^(MC|QC)\s*·\s*(.+)$/i.exec(label);
                    const targetCompany = linked?.company || (parsedMatch ? (parsedMatch[1].toUpperCase() as Company) : undefined);
                    const queryNum = linked?.invoice_number || (parsedMatch ? parsedMatch[2].trim() : label.trim());
                    return (
                      <div className="mt-1">
                        {onOpenInvoice ? (
                          <button
                            type="button"
                            onClick={() => onOpenInvoice({ company: targetCompany, invoiceNumber: queryNum })}
                            className="inline-flex items-center gap-1 text-xs font-mono font-medium text-mcqc-petrol hover:underline"
                            title="Ver factura en Facturación"
                          >
                            <Receipt className="w-3.5 h-3.5" /> Factura {label}
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-mono text-slate-600">
                            <Receipt className="w-3.5 h-3.5" /> Factura {label}
                          </span>
                        )}
                      </div>
                    );
                  })()}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono font-bold text-sm text-mcqc-dark tabular-nums">{usd(a.annual_fee_usd)}/año</span>
                  <button
                    type="button"
                    onClick={() => markPaid(a)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors ${
                      a.payment_status === 'pagado'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                        : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                    }`}
                  >
                    {a.payment_status === 'pagado' ? (
                      <><CheckCircle2 className="w-3.5 h-3.5" /> Pagado {a.paid_date ? `(${fmtDate(a.paid_date)})` : ''}</>
                    ) : (
                      <><Clock className="w-3.5 h-3.5" /> Pendiente de pago</>
                    )}
                  </button>
                  <button type="button" onClick={() => openForm(a)} className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg" title="Editar">
                    <Pencil className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {(a.access_url || a.login_user || secret) && (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600 bg-slate-50 rounded-lg px-3 py-2 border border-slate-100">
                  {a.access_url && (
                    <a href={a.access_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-mcqc-petrol font-medium hover:underline">
                      <ExternalLink className="w-3.5 h-3.5" /> Abrir Improve
                    </a>
                  )}
                  {a.login_user && (
                    <span className="inline-flex items-center gap-1 font-mono">
                      <KeyRound className="w-3.5 h-3.5 text-slate-400" /> Usuario: {a.login_user}
                    </span>
                  )}
                  {isAdmin && secret && (
                    <span className="inline-flex items-center gap-1.5 font-mono">
                      Clave: {isOpen ? secret : '••••••••'}
                      <button
                        type="button"
                        onClick={() => toggleReveal(a.id)}
                        className="text-slate-400 hover:text-mcqc-dark"
                        title={isOpen ? 'Ocultar' : 'Mostrar'}
                      >
                        {isOpen ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </span>
                  )}
                </div>
              )}

              {a.notes && <p className="text-xs text-slate-500">{a.notes}</p>}
            </div>
          );
        })}
        {filtered.length === 0 && (
          <p className="text-sm text-slate-500 bg-white p-8 rounded-xl border border-slate-200 text-center">
            No hay cuentas Improve en esta categoría.
          </p>
        )}
      </div>

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Editar cuenta Improve' : 'Nueva cuenta Improve'} maxWidth="lg">
        <form onSubmit={save} className="space-y-3">
          {formErr && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{formErr}</div>}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Cliente *</label>
            <select required value={clientId} onChange={(e) => setClientId(e.target.value)} className={`${inputCls} bg-white`}>
              <option value="">Selecciona cliente...</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.legal_name}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Plan / descripción *</label>
              <input required value={planName} onChange={(e) => setPlanName(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tarifa anual (US$) *</label>
              <input required type="number" min="0" step="0.01" value={annualFee} onChange={(e) => setAnnualFee(e.target.value)} className={`${inputCls} font-mono`} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Inicio de licencia *</label>
              <DateInput
                required
                value={startDate}
                onChange={(iso) => {
                  setStartDate(iso);
                  if (iso && !editing) setRenewalDate(addYearsISO(iso, 1));
                }}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Renovación (1 año) *</label>
              <DateInput required value={renewalDate} onChange={setRenewalDate} className={inputCls} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Estado de pago</label>
              <select
                value={payStatus}
                onChange={(e) => {
                  const st = e.target.value as PayStatus;
                  setPayStatus(st);
                  if (st === 'pagado' && !paidDate) setPaidDate(todayISO());
                }}
                className={`${inputCls} bg-white`}
              >
                <option value="pendiente">Pendiente de pago</option>
                <option value="pagado">Pagado</option>
              </select>
            </div>
            {payStatus === 'pagado' && (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Fecha de pago</label>
                <DateInput value={paidDate} onChange={setPaidDate} className={inputCls} />
              </div>
            )}
          </div>

          {payStatus === 'pagado' && (
            <div className="p-3 bg-emerald-50/60 border border-emerald-200 rounded-lg space-y-2">
              <p className="text-xs font-semibold text-emerald-900">Referencia de factura (cruce con Facturación)</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Vincular factura emitida</label>
                  <select
                    value={invoiceId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setInvoiceId(id);
                      const inv = id ? invoiceById.get(id) : undefined;
                      if (inv) setInvoiceNumber(`${inv.company} · ${inv.invoice_number}`);
                    }}
                    className={`${inputCls} bg-white`}
                  >
                    <option value="">— Escribir número manualmente —</option>
                    {sortedInvoices.map((inv) => {
                      const cName = inv.client_id ? clientMap.get(inv.client_id)?.legal_name : '';
                      return (
                        <option key={inv.id} value={inv.id}>
                          {inv.company} · {inv.invoice_number}{cName ? ` — ${cName}` : ''} ({usd(inv.total_usd)})
                        </option>
                      );
                    })}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Número de factura</label>
                  <input
                    placeholder="Ej. QC · 333"
                    value={invoiceNumber}
                    onChange={(e) => {
                      const val = e.target.value;
                      setInvoiceNumber(val);
                      if (invoiceId) {
                        const inv = invoiceById.get(invoiceId);
                        if (!inv || `${inv.company} · ${inv.invoice_number}` !== val) setInvoiceId('');
                      }
                    }}
                    className={`${inputCls} bg-white font-mono`}
                  />
                </div>
              </div>
            </div>
          )}

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
            <p className="text-xs font-semibold text-mcqc-dark">Credenciales de acceso a Improve</p>
            <input placeholder="URL de acceso (https://...)" value={accessUrl} onChange={(e) => setAccessUrl(e.target.value)} className={`${inputCls} bg-white`} />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Usuario de acceso" value={loginUser} onChange={(e) => setLoginUser(e.target.value)} className={`${inputCls} bg-white font-mono`} />
              {isAdmin && (
                <input
                  type="password"
                  placeholder={editing ? 'Nueva contraseña (opcional)' : 'Contraseña / token'}
                  value={loginSecret}
                  onChange={(e) => setLoginSecret(e.target.value)}
                  className={`${inputCls} bg-white font-mono`}
                />
              )}
            </div>
          </div>

          <textarea rows={2} placeholder="Notas..." value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} />

          {formErr && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{formErr}</div>}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModal(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancelar</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg disabled:opacity-60">
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
