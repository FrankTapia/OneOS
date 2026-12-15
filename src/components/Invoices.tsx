import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { supabase } from '../lib/supabase';
import { COUNTRIES, formatRucInput, validateRuc } from '../lib/validators';
import { fmtDate, fmtPercent, nio, toCents, todayISO, usd, usdToNioRound } from '../lib/format';
import { FALLBACK_VOID_REASONS, type AppSettings } from '../lib/settings';
import type { Company, ServiceItem, VoidReasonItem } from '../lib/types';
import DateInput from './DateInput';
import AmountInput, { type Currency } from './AmountInput';
import ClientSearchInput from './ClientSearchInput';
import Modal from './Modal';
import { Ban, Check, Download, Pencil, Plus, RotateCcw, Search } from 'lucide-react';

export interface InvoiceClient {
  id: string;
  legal_name: string;
  trade_name: string | null;
  country?: string;
  ruc: string;
  is_iva_exempt?: boolean;
}

type InvoiceStatus = 'emitida' | 'anulada';

interface Invoice {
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

interface FormState {
  company: Company;
  invoice_date: string;
  invoice_number: string;
  client_id: string;
  country: string;
  ruc: string;
  legal_name: string;
  service_id: string;
  concept: string;
  subtotal: string;
  currency: Currency;
  iva_exempt: boolean;
  iva_override: string;
}

const emptyForm = (company: Company = 'MC', invoiceNumber = ''): FormState => ({
  company,
  invoice_date: todayISO(),
  invoice_number: invoiceNumber,
  client_id: '',
  country: 'NI',
  ruc: '',
  legal_name: '',
  service_id: '',
  concept: '',
  subtotal: '',
  currency: 'NIO',
  iva_exempt: false,
  iva_override: '',
});

const noEnter = (e: KeyboardEvent<HTMLElement>) => {
  if (e.key === 'Enter') e.preventDefault();
};

function compareInvoiceNumberDesc(a: string, b: string): number {
  const na = a.trim();
  const nb = b.trim();
  if (/^\d+$/.test(na) && /^\d+$/.test(nb)) {
    const diff = Number(nb) - Number(na);
    if (diff !== 0) return diff;
  }
  return nb.localeCompare(na, undefined, { numeric: true, sensitivity: 'base' });
}

function nextInvoiceNumber(list: Invoice[], comp: Company): string {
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

function preview(subtotalNio: number, rate: number, ivaRate: number, ivaOverrideNio: number | null = null) {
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

interface InvoicesProps {
  clients: InvoiceClient[];
  settings: AppSettings;
  services: ServiceItem[];
  isAdmin: boolean;
  voidReasons: VoidReasonItem[];
  searchRequest?: { token: number; company?: Company; query: string } | null;
  onServicesChanged: () => Promise<void>;
}

export default function Invoices({
  clients,
  settings,
  services,
  isAdmin,
  voidReasons,
  searchRequest,
  onServicesChanged,
}: InvoicesProps) {
  const [company, setCompany] = useState<Company>('MC');
  const [statusFilter, setStatusFilter] = useState<'todas' | InvoiceStatus>('todas');
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Invoice | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const numberEdited = useRef(false);

  const [servicePanel, setServicePanel] = useState(false);
  const [nsName, setNsName] = useState('');
  const [miniError, setMiniError] = useState<string | null>(null);
  const [miniSaving, setMiniSaving] = useState(false);

  const [voidModal, setVoidModal] = useState(false);
  const [voidTarget, setVoidTarget] = useState<Invoice | null>(null);
  const [voidNumber, setVoidNumber] = useState('');
  const [voidDate, setVoidDate] = useState(todayISO());
  const [voidReasonChoice, setVoidReasonChoice] = useState('');
  const [voidReasonCustom, setVoidReasonCustom] = useState('');
  const [voidError, setVoidError] = useState<string | null>(null);
  const [voidSaving, setVoidSaving] = useState(false);

  const serviceName = useMemo(() => new Map(services.map((s) => [s.id, s.name])), [services]);

  async function loadInvoices() {
    const { data, error } = await supabase
      .from('invoices')
      .select('*')
      .order('invoice_date', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) setPageError(error.message);
    else {
      setPageError(null);
      setInvoices(
        (data || []).map((i: any) => ({
          ...i,
          status: i.status || 'emitida',
          country: i.country || 'NI',
          subtotal_nio: Number(i.subtotal_nio),
          iva_rate: Number(i.iva_rate),
          iva_nio_override: i.iva_nio_override != null ? Number(i.iva_nio_override) : null,
          exchange_rate: Number(i.exchange_rate),
          iva_nio: Number(i.iva_nio),
          total_nio: Number(i.total_nio),
          subtotal_usd: Number(i.subtotal_usd),
          iva_usd: Number(i.iva_usd),
          total_usd: Number(i.total_usd),
        })) as Invoice[]
      );
    }
    setLoading(false);
  }

  useEffect(() => {
    loadInvoices();
  }, []);

  useEffect(() => {
    if (!searchRequest) return;
    if (searchRequest.company) setCompany(searchRequest.company);
    setStatusFilter('todas');
    setSearch(searchRequest.query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchRequest?.token]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices
      .filter((i) => {
        if (i.company !== company) return false;
        if (statusFilter !== 'todas' && i.status !== statusFilter) return false;
        if (!q) return true;
        return (
          i.invoice_number.toLowerCase().includes(q) ||
          (i.legal_name || '').toLowerCase().includes(q) ||
          (i.ruc || '').toLowerCase().includes(q) ||
          (i.concept || '').toLowerCase().includes(q) ||
          (i.void_reason || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const numCmp = compareInvoiceNumberDesc(a.invoice_number, b.invoice_number);
        if (numCmp !== 0) return numCmp;
        return b.invoice_date.localeCompare(a.invoice_date);
      });
  }, [invoices, company, statusFilter, search]);

  const emittedFiltered = filtered.filter((i) => i.status === 'emitida');
  const voidedCount = filtered.filter((i) => i.status === 'anulada').length;

  const totals = emittedFiltered.reduce(
    (t, i) => ({
      subtotal: t.subtotal + i.subtotal_nio,
      iva: t.iva + i.iva_nio,
      total: t.total + i.total_nio,
      totalUsd: t.totalUsd + i.total_usd,
    }),
    { subtotal: 0, iva: 0, total: 0, totalUsd: 0 }
  );

  const countByCompany = (c: Company) => invoices.filter((i) => i.company === c).length;

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  const activeVoidReasons = useMemo(() => {
    const active = voidReasons.filter((v) => v.active);
    return active.length ? active : FALLBACK_VOID_REASONS;
  }, [voidReasons]);

  const suggestedNumber = useMemo(() => nextInvoiceNumber(invoices, company), [invoices, company]);
  const formSuggestedNumber = useMemo(
    () => nextInvoiceNumber(invoices, form.company),
    [invoices, form.company]
  );

  function openForm(invoice?: Invoice) {
    setFormError(null);
    setMiniError(null);
    setServicePanel(false);
    setNsName('');
    numberEdited.current = Boolean(invoice);
    setEditing(invoice || null);
    if (!invoice) {
      setForm(emptyForm(company, nextInvoiceNumber(invoices, company)));
    } else if (invoice.status === 'anulada') {
      setForm({
        company: invoice.company,
        invoice_date: invoice.invoice_date,
        invoice_number: invoice.invoice_number,
        client_id: '',
        country: invoice.country || 'NI',
        ruc: '',
        legal_name: '',
        service_id: '',
        concept: '',
        subtotal: '',
        currency: 'NIO',
        iva_exempt: false,
        iva_override: '',
      });
    } else {
      const matchedService =
        invoice.service_id ||
        services.find(
          (s) => s.name.trim().toLowerCase() === (invoice.concept || '').trim().toLowerCase()
        )?.id ||
        '';
      setForm({
        company: invoice.company,
        invoice_date: invoice.invoice_date,
        invoice_number: invoice.invoice_number,
        client_id: invoice.client_id || '',
        country: invoice.country || 'NI',
        ruc: invoice.ruc || '',
        legal_name: invoice.legal_name || '',
        service_id: matchedService,
        concept: invoice.concept || (matchedService ? serviceName.get(matchedService) || '' : ''),
        subtotal: String(invoice.subtotal_nio),
        currency: 'NIO',
        iva_exempt: invoice.iva_rate === 0,
        iva_override: invoice.iva_nio_override != null ? String(invoice.iva_nio_override) : '',
      });
    }
    setModal(true);
  }

  function openVoidModal(invoice?: Invoice) {
    setVoidError(null);
    setVoidTarget(invoice || null);
    setVoidNumber(invoice?.invoice_number || nextInvoiceNumber(invoices, company));
    setVoidDate(todayISO());
    setVoidReasonChoice(activeVoidReasons[0]?.label || '__otro__');
    setVoidReasonCustom('');
    setVoidModal(true);
  }

  function pickClient(id: string) {
    const c = clients.find((x) => x.id === id);
    const exempt = Boolean(c?.is_iva_exempt);
    setForm((f) => ({
      ...f,
      client_id: id,
      country: c?.country || f.country,
      ruc: c ? c.ruc : f.ruc,
      legal_name: c ? c.legal_name : f.legal_name,
      iva_exempt: c ? exempt : false,
      iva_override: exempt ? '' : f.iva_override,
    }));
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const ruc = form.ruc.trim().toUpperCase();
    const rucErr = validateRuc(ruc, form.country);
    if (rucErr) return setFormError(rucErr);

    const typed = Number(form.subtotal);
    if (!Number.isFinite(typed) || typed < 0 || form.subtotal.trim() === '') {
      return setFormError('El subtotal debe ser mayor o igual a 0.');
    }

    const rate = editing ? editing.exchange_rate : settings.exchangeRate;
    const ivaRate = form.iva_exempt
      ? 0
      : editing && editing.iva_rate > 0
        ? editing.iva_rate
        : settings.ivaRate;

    let ivaNioOverride: number | null = null;
    if (!form.iva_exempt && form.iva_override.trim() !== '') {
      const ov = Number(form.iva_override);
      if (!Number.isFinite(ov) || ov < 0) {
        return setFormError('El IVA manual en córdobas debe ser un monto mayor o igual a 0.');
      }
      ivaNioOverride = Math.round(ov * 100) / 100;
    }

    const subtotalNio = form.currency === 'USD' ? usdToNioRound(typed, rate) : Math.round(typed * 100) / 100;
    const number = form.invoice_number.trim();
    if (!number) return setFormError('Escribe el número de factura.');
    if (!form.service_id) return setFormError('Selecciona un servicio del catálogo.');

    const invoiceCompany = form.company;
    const payload = {
      company: invoiceCompany,
      status: 'emitida' as const,
      invoice_date: form.invoice_date,
      invoice_number: number,
      country: form.country,
      ruc,
      legal_name: form.legal_name.trim(),
      service_id: form.service_id,
      concept: form.concept.trim() || serviceName.get(form.service_id) || '',
      client_id: form.client_id || null,
      subtotal_nio: subtotalNio,
      exchange_rate: rate,
      iva_rate: ivaRate,
      iva_nio_override: ivaNioOverride,
      voided_date: null,
      void_reason: null,
    };

    if (!payload.concept) return setFormError('Selecciona un servicio del catálogo.');

    setSaving(true);
    const { error } = editing
      ? await supabase.from('invoices').update(payload).eq('id', editing.id)
      : await supabase.from('invoices').insert(payload);
    setSaving(false);

    if (error) {
      return setFormError(
        error.code === '23505' ? `El número ${number} ya existe (o está anulado) en ${invoiceCompany}.` : error.message
      );
    }
    setCompany(invoiceCompany);
    setModal(false);
    await loadInvoices();
  }

  async function saveNewService() {
    setMiniError(null);
    const name = nsName.trim().replace(/\s+/g, ' ');
    if (!name) return setMiniError('Escribe el nombre del servicio o producto.');
    setMiniSaving(true);
    const { data, error } = await supabase
      .from('service_catalog')
      .insert({ name })
      .select('id, name, active')
      .single();
    setMiniSaving(false);
    if (error || !data) {
      return setMiniError(error?.code === '23505' ? `Ya existe "${name}" en el catálogo.` : error?.message || 'Error al agregar servicio.');
    }
    await onServicesChanged();
    setForm((f) => {
      const prevName = f.service_id ? serviceName.get(f.service_id) || '' : '';
      const shouldSync = !f.concept.trim() || f.concept.trim() === prevName;
      return {
        ...f,
        service_id: data.id,
        concept: shouldSync ? data.name : f.concept,
      };
    });
    setServicePanel(false);
    setNsName('');
  }

  async function saveVoid(e: FormEvent) {
    e.preventDefault();
    setVoidError(null);
    const num = voidNumber.trim();
    if (!num) return setVoidError('Escribe el número de factura a anular.');
    if (!voidDate) return setVoidError('Elige la fecha de anulación.');

    const targetCompany = voidTarget ? voidTarget.company : company;
    const reasonText = voidReasonChoice === '__otro__' ? voidReasonCustom.trim() : voidReasonChoice.trim();
    if (!reasonText) return setVoidError('Selecciona o escribe el motivo de anulación.');

    setVoidSaving(true);
    const payload = {
      company: targetCompany,
      status: 'anulada' as const,
      invoice_number: num,
      invoice_date: voidDate,
      voided_date: voidDate,
      void_reason: reasonText,
      client_id: null,
      ruc: null,
      legal_name: null,
      concept: null,
      service_id: null,
      subtotal_nio: 0,
      exchange_rate: voidTarget ? voidTarget.exchange_rate : settings.exchangeRate,
      iva_rate: voidTarget ? voidTarget.iva_rate : settings.ivaRate,
      iva_nio_override: null,
    };

    const { error } = voidTarget
      ? await supabase.from('invoices').update(payload).eq('id', voidTarget.id)
      : await supabase.from('invoices').insert(payload);
    setVoidSaving(false);

    if (error) {
      return setVoidError(
        error.code === '23505' ? `El número ${num} ya existe (o está anulado) en ${targetCompany}.` : error.message
      );
    }
    setVoidModal(false);
    await loadInvoices();
  }

  function exportCsv() {
    const header = ['Empresa', 'Numero', 'Estado', 'Fecha', 'Fecha_Anulacion', 'RUC', 'Razon_Social', 'Concepto', 'Subtotal_NIO', 'IVA_NIO', 'Total_NIO', 'Total_USD', 'Comentario'];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = filtered.map((i) => [
      i.company,
      i.invoice_number,
      i.status,
      i.invoice_date,
      i.voided_date || '',
      i.ruc || '',
      i.legal_name || '',
      i.concept || '',
      i.subtotal_nio,
      i.iva_nio,
      i.total_nio,
      i.total_usd,
      i.void_reason || '',
    ]);
    const csv = [header, ...rows].map((r) => r.map(esc).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `facturas_${company}_${todayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const formCompany = form.company;
  const selectedClient = clients.find((x) => x.id === form.client_id);
  const previewRate = editing?.exchange_rate ?? settings.exchangeRate;
  const previewIva = form.iva_exempt
    ? 0
    : editing && editing.iva_rate > 0
      ? editing.iva_rate
      : settings.ivaRate;
  const typedIvaOverride = Number(form.iva_override);
  const previewIvaOverride =
    !form.iva_exempt &&
    form.iva_override.trim() !== '' &&
    Number.isFinite(typedIvaOverride) &&
    typedIvaOverride >= 0
      ? Math.round(typedIvaOverride * 100) / 100
      : null;
  const typedSubtotal = Number(form.subtotal);
  const subtotalOk = form.subtotal.trim() !== '' && Number.isFinite(typedSubtotal) && typedSubtotal >= 0;
  const previewSubtotalNio = !subtotalOk ? 0 : form.currency === 'USD' ? usdToNioRound(typedSubtotal, previewRate) : typedSubtotal;
  const pv = preview(previewSubtotalNio, previewRate, previewIva, previewIvaOverride);
  const activeServices = services.filter((s) => s.active || s.id === form.service_id);

  if (loading) return <p className="text-sm text-slate-500">Cargando facturas...</p>;

  const inputCls = 'w-full px-3 py-2 text-sm border border-slate-200 rounded-lg';

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-mcqc-dark">Facturación</h1>
          <p className="text-sm text-slate-500">
            TC C$ {settings.exchangeRate} · IVA {fmtPercent(settings.ivaRate)} % · orden descendente por número de factura.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 self-start shrink-0">
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm bg-white border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <Download className="w-4 h-4" /> Reporte CSV
          </button>
          <button
            type="button"
            onClick={() => openVoidModal()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-sm bg-white border border-rose-200 text-rose-700 rounded-lg hover:bg-rose-50 whitespace-nowrap"
          >
            <Ban className="w-4 h-4" /> Registrar anulada
          </button>
          <button
            type="button"
            onClick={() => openForm()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark whitespace-nowrap"
          >
            <Plus className="w-4 h-4" /> Nueva Factura
          </button>
        </div>
      </div>

      {pageError && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{pageError}</div>}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex p-1 bg-slate-200/70 rounded-xl gap-1">
          {(['MC', 'QC'] as Company[]).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCompany(c)}
              className={`px-4 py-1.5 text-sm font-semibold rounded-lg transition-colors ${
                company === c ? 'bg-mcqc-dark text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {c} ({countByCompany(c)})
            </button>
          ))}
        </div>

        <div className="inline-flex p-1 bg-slate-200/70 rounded-xl gap-1">
          {([
            ['todas', 'Todas'],
            ['emitida', 'Emitidas'],
            ['anulada', 'Anuladas'],
          ] as const).map(([val, lbl]) => (
            <button
              key={val}
              type="button"
              onClick={() => setStatusFilter(val)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                statusFilter === val ? 'bg-white text-mcqc-dark shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <div className="relative bg-white rounded-xl border border-slate-200">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por número, razón social, RUC, concepto o motivo de anulación..."
          className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl focus:outline-none"
        />
      </div>

      <div className="text-xs text-slate-500 font-mono tabular-nums flex flex-wrap gap-x-3">
        <span>{emittedFiltered.length} emitidas</span>
        <span>· Subtotal {nio(totals.subtotal)}</span>
        <span>· IVA {nio(totals.iva)}</span>
        <span className="font-semibold text-mcqc-dark">· Total {nio(totals.total)} ({usd(totals.totalUsd)})</span>
        {voidedCount > 0 && <span className="text-rose-700">· {voidedCount} anuladas</span>}
      </div>

      {/* Vista simplificada en tabla compacta */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="hidden md:grid md:grid-cols-[90px_84px_1fr_110px_100px_132px_76px] gap-3 px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
          <span>N.º</span>
          <span>Fecha</span>
          <span>Cliente / Concepto</span>
          <span className="text-right">Subtotal</span>
          <span className="text-right">IVA</span>
          <span className="text-right">Total</span>
          <span className="text-right">Acciones</span>
        </div>

        <div className="divide-y divide-slate-100">
          {filtered.map((i) => {
            const isVoid = i.status === 'anulada';
            const displayDate = fmtDate(isVoid ? i.voided_date || i.invoice_date : i.invoice_date);
            return (
              <div key={i.id} className="hover:bg-slate-50/70 transition-colors">
                {/* Escritorio */}
                <div className="hidden md:grid md:grid-cols-[90px_84px_1fr_110px_100px_132px_76px] gap-3 px-4 py-2.5 items-center text-sm">
                  <div className="min-w-0">
                    <span className={`font-mono font-semibold ${isVoid ? 'text-rose-700 line-through' : 'text-mcqc-dark'}`}>
                      {i.invoice_number}
                    </span>
                    {!isVoid && i.iva_rate === 0 && (
                      <p className="text-[10px] font-medium text-amber-700 leading-tight">Exonerada</p>
                    )}
                  </div>

                  <span className="text-xs text-slate-500 font-mono tabular-nums">{displayDate}</span>

                  <div className="min-w-0">
                    {isVoid ? (
                      <p className="text-xs font-medium text-rose-700 truncate">
                        ANULADA — {i.void_reason || 'Sin motivo'}
                      </p>
                    ) : (
                      <>
                        <p className="font-medium text-mcqc-dark truncate">{i.legal_name}</p>
                        {i.concept && <p className="text-xs text-slate-500 truncate">{i.concept}</p>}
                      </>
                    )}
                  </div>

                  <span className="text-right font-mono text-xs text-slate-600 tabular-nums">
                    {isVoid ? '—' : nio(i.subtotal_nio)}
                  </span>

                  <span className="text-right font-mono text-xs text-slate-600 tabular-nums">
                    {isVoid ? '—' : nio(i.iva_nio)}
                  </span>

                  <div className="text-right font-mono tabular-nums">
                    {isVoid ? (
                      <span className="text-xs text-slate-400">—</span>
                    ) : (
                      <>
                        <p className="text-sm font-semibold text-mcqc-dark leading-tight">{nio(i.total_nio)}</p>
                        <p className="text-[11px] text-slate-400 leading-tight">{usd(i.total_usd)}</p>
                      </>
                    )}
                  </div>

                  <div className="flex items-center justify-end gap-1">
                    {!isVoid ? (
                      <>
                        <button
                          type="button"
                          onClick={() => openVoidModal(i)}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                          title="Anular factura"
                        >
                          <Ban className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openForm(i)}
                          className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
                          title="Editar"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      isAdmin && (
                        <button
                          type="button"
                          onClick={() => openForm(i)}
                          className="p-1.5 text-mcqc-petrol hover:bg-slate-100 rounded-lg"
                          title="Reabrir factura (solo administrador)"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                      )
                    )}
                  </div>
                </div>

                {/* Móvil */}
                <div className="md:hidden p-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm min-w-0">
                      <span className={`font-mono font-semibold ${isVoid ? 'text-rose-700 line-through' : 'text-mcqc-dark'}`}>
                        #{i.invoice_number}
                      </span>
                      <span className="text-xs text-slate-500 font-mono tabular-nums">{displayDate}</span>
                      {!isVoid && i.iva_rate === 0 && (
                        <span className="text-[11px] font-medium text-amber-700">· Exonerada</span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {!isVoid ? (
                        <>
                          <button type="button" onClick={() => openVoidModal(i)} className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg" title="Anular">
                            <Ban className="w-4 h-4" />
                          </button>
                          <button type="button" onClick={() => openForm(i)} className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg" title="Editar">
                            <Pencil className="w-4 h-4" />
                          </button>
                        </>
                      ) : (
                        isAdmin && (
                          <button type="button" onClick={() => openForm(i)} className="p-1.5 text-mcqc-petrol hover:bg-slate-100 rounded-lg" title="Reabrir">
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        )
                      )}
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="min-w-0">
                      {isVoid ? (
                        <p className="text-xs font-medium text-rose-700 truncate">ANULADA — {i.void_reason || 'Sin motivo'}</p>
                      ) : (
                        <>
                          <p className="text-sm font-medium text-mcqc-dark truncate">{i.legal_name}</p>
                          {i.concept && <p className="text-xs text-slate-500 truncate">{i.concept}</p>}
                        </>
                      )}
                    </div>
                    {!isVoid && (
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <p className="text-sm font-bold text-mcqc-dark">{nio(i.total_nio)}</p>
                        <p className="text-[11px] text-slate-400">{usd(i.total_usd)}</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <p className="text-sm text-slate-500 p-8 text-center">No hay facturas en esta vista.</p>
          )}
        </div>
      </div>

      <Modal
        open={modal}
        onClose={() => setModal(false)}
        title={`${editing ? (editing.status === 'anulada' ? 'Reabrir Factura Anulada' : 'Editar Factura') : 'Nueva Factura'} · ${formCompany}`}
        maxWidth="lg"
      >
        <form onSubmit={save} className="space-y-3">
          {editing?.status === 'anulada' && (
            <div className="p-3 text-xs bg-amber-50 text-amber-800 border border-amber-200 rounded-lg">
              Estás reabriendo una factura anulada por error. Al guardar con los datos completos volverá al estado Emitida.
            </div>
          )}
          {formError && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{formError}</div>}

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1">Empresa *</span>
            <div className="inline-flex p-1 bg-slate-200/70 rounded-xl gap-1">
              {(['MC', 'QC'] as Company[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    setForm((f) => ({
                      ...f,
                      company: c,
                      invoice_number:
                        !editing && !numberEdited.current
                          ? nextInvoiceNumber(invoices, c)
                          : f.invoice_number,
                    }));
                  }}
                  className={`px-4 py-1.5 text-sm font-semibold rounded-lg transition-colors ${
                    form.company === c ? 'bg-mcqc-dark text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-slate-500">
              Fecha *
              <DateInput required value={form.invoice_date} onChange={(iso) => setField('invoice_date', iso)} className={`mt-0.5 ${inputCls} text-slate-800`} />
            </label>
            <label className="text-xs text-slate-500">
              Número * (único en {formCompany})
              <input
                required
                placeholder={formSuggestedNumber}
                value={form.invoice_number}
                onChange={(e) => {
                  numberEdited.current = true;
                  setField('invoice_number', e.target.value);
                }}
                className={`mt-0.5 ${inputCls} font-mono text-slate-800`}
              />
            </label>
          </div>

          <div>
            <label className="block text-xs text-slate-500 mb-1">
              Cliente (rellena país, RUC, razón social y exoneración de IVA)
            </label>
            <ClientSearchInput
              clients={clients}
              value={form.client_id}
              onChange={pickClient}
              placeholder="Buscar cliente por nombre o RUC (o deja vacío)..."
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={form.country}
              onChange={(e) => {
                const next = e.target.value;
                setForm((f) => ({ ...f, country: next, ruc: next === 'NI' ? formatRucInput(f.ruc, 'NI') : f.ruc }));
              }}
              className={`${inputCls} bg-white`}
            >
              {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
            </select>
            <input
              required
              placeholder={form.country === 'NI' ? 'RUC (14 chars) *' : 'RUC / ID fiscal *'}
              value={form.ruc}
              maxLength={form.country === 'NI' ? 14 : 40}
              onChange={(e) => setField('ruc', formatRucInput(e.target.value, form.country))}
              className={`${inputCls} font-mono`}
            />
          </div>

          <input required placeholder="Razón social *" value={form.legal_name} onChange={(e) => setField('legal_name', e.target.value)} className={inputCls} />

          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-medium text-slate-700">Producto / Servicio (catálogo) *</span>
              <button
                type="button"
                onClick={() => {
                  setMiniError(null);
                  setServicePanel((v) => !v);
                }}
                className="text-xs text-mcqc-petrol hover:underline"
              >
                {servicePanel ? 'Cancelar' : '+ Agregar al catálogo'}
              </button>
            </div>
            <select
              required
              value={form.service_id}
              onChange={(e) => {
                const id = e.target.value;
                setForm((f) => {
                  const prevName = f.service_id ? serviceName.get(f.service_id) || '' : '';
                  const nextName = id ? serviceName.get(id) || '' : '';
                  const shouldSync = !f.concept.trim() || f.concept.trim() === prevName;
                  return {
                    ...f,
                    service_id: id,
                    concept: shouldSync ? nextName : f.concept,
                  };
                });
              }}
              className={`${inputCls} bg-white`}
            >
              <option value="">— Selecciona un servicio del catálogo —</option>
              {activeServices.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>

          {servicePanel && (
            <div onKeyDown={noEnter} className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
              <p className="text-xs font-semibold text-mcqc-dark">Nuevo servicio al catálogo</p>
              {miniError && <p className="text-xs text-rose-700">{miniError}</p>}
              <div className="flex gap-2">
                <input
                  placeholder="Ej. Auditoría FSSC 22000"
                  value={nsName}
                  onChange={(e) => setNsName(e.target.value)}
                  className={inputCls}
                />
                <button
                  type="button"
                  disabled={miniSaving}
                  onClick={saveNewService}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium bg-mcqc-petrol text-white rounded-lg shrink-0"
                >
                  <Check className="w-3.5 h-3.5" /> Agregar
                </button>
              </div>
            </div>
          )}

          <textarea
            rows={2}
            placeholder="Concepto / detalle adicional (opcional)"
            value={form.concept}
            onChange={(e) => setField('concept', e.target.value)}
            className={inputCls}
          />

          <div className="space-y-1.5">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.iva_exempt}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setForm((f) => ({
                    ...f,
                    iva_exempt: checked,
                    iva_override: checked ? '' : f.iva_override,
                  }));
                }}
              />
              Factura exonerada de IVA (IVA 0 %)
            </label>
            {selectedClient?.is_iva_exempt && (
              <p className="text-xs text-amber-700">
                Este cliente está configurado como exonerado de IVA en su perfil.
              </p>
            )}
          </div>

          <AmountInput
            required
            value={form.subtotal}
            currency={form.currency}
            rate={previewRate}
            nioRounding="nearest"
            onChange={(value, currency) => setForm((f) => ({ ...f, subtotal: value, currency }))}
          />

          {!form.iva_exempt && (
            <div>
              <label className="block text-xs text-slate-500 mb-1">
                IVA manual en C$ (opcional — dejar vacío para cálculo automático del {fmtPercent(previewIva)} %)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="Automático"
                value={form.iva_override}
                onChange={(e) => setField('iva_override', e.target.value)}
                className={`${inputCls} font-mono`}
              />
            </div>
          )}

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2 text-sm font-mono tabular-nums">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <p className="text-[11px] font-sans text-slate-400">Subtotal</p>
                <p className="font-medium">{nio(pv.subtotal)}</p>
              </div>
              <div>
                <p className="text-[11px] font-sans text-slate-400">
                  IVA {fmtPercent(previewIva)} %{previewIvaOverride !== null ? ' (manual)' : ''}
                </p>
                <p className="font-medium">{nio(pv.iva)}</p>
              </div>
              <div>
                <p className="text-[11px] font-sans text-slate-400">Total</p>
                <p className="font-bold text-mcqc-dark">{nio(pv.total)}</p>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs text-slate-500 border-t border-slate-200 pt-2">
              <p>{usd(pv.subtotalUsd)}</p>
              <p>{usd(pv.ivaUsd)}</p>
              <p className="font-semibold text-slate-600">{usd(pv.totalUsd)}</p>
            </div>
          </div>

          {formError && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{formError}</div>}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModal(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancelar</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg disabled:opacity-60">
              {saving ? 'Guardando...' : editing?.status === 'anulada' ? 'Reabrir y emitir' : 'Guardar'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={voidModal} onClose={() => setVoidModal(false)} title={voidTarget ? `Anular Factura ${voidTarget.invoice_number}` : `Registrar factura anulada · ${company}`}>
        <form onSubmit={saveVoid} className="space-y-3">
          {voidError && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{voidError}</div>}
          <p className="text-xs text-slate-500">
            El número quedará bloqueado para que no se reutilice. Se limpiarán los datos de cliente y montos, conservando únicamente el número, fecha y motivo para reporte.
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Número de factura *</label>
            <input
              required
              readOnly={Boolean(voidTarget)}
              value={voidNumber}
              onChange={(e) => setVoidNumber(e.target.value)}
              placeholder={suggestedNumber}
              className={`${inputCls} font-mono ${voidTarget ? 'bg-slate-50 text-slate-500' : ''}`}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Fecha de anulación *</label>
            <DateInput required value={voidDate} onChange={setVoidDate} className={inputCls} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Motivo de anulación *</label>
            <select
              required
              value={voidReasonChoice}
              onChange={(e) => setVoidReasonChoice(e.target.value)}
              className={`${inputCls} bg-white`}
            >
              {activeVoidReasons.map((vr) => (
                <option key={vr.id} value={vr.label}>{vr.label}</option>
              ))}
              <option value="__otro__">Otro (especificar)</option>
            </select>
          </div>
          {voidReasonChoice === '__otro__' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Especifica el motivo *</label>
              <textarea
                required
                rows={2}
                value={voidReasonCustom}
                onChange={(e) => setVoidReasonCustom(e.target.value)}
                placeholder="Describe el motivo de la anulación..."
                className={inputCls}
              />
            </div>
          )}
          {voidError && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{voidError}</div>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setVoidModal(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancelar</button>
            <button type="submit" disabled={voidSaving} className="px-4 py-2 text-sm font-medium bg-rose-600 text-white rounded-lg hover:bg-rose-700 disabled:opacity-60">
              {voidSaving ? 'Anulando...' : 'Confirmar anulación'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
