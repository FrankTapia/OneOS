import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Ban, Calendar, Download, Plus, Search, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { validateRuc } from '../../lib/validators';
import { todayISO, usd, usdToNioRound } from '../../lib/format';
import { FALLBACK_VOID_REASONS } from '../../lib/settings';
import type { Company } from '../../lib/types';
import DateInput from '../DateInput';
import InvoicesListView from './InvoicesListView';
import InvoiceFormModal from './InvoiceFormModal';
import { InvoicesCsvModal, InvoiceVoidModal } from './InvoiceModals';
import {
  buildItemsConcept,
  compareInvoiceNumberDesc,
  effectiveInvoiceDate,
  emptyForm,
  emptyInvoiceItem,
  MONTHS,
  nextInvoiceNumber,
  normalizeCatalogText,
  preview,
  QUARTERS,
  type CsvCompanyScope,
  type DateFilterMode,
  type FormState,
  type Invoice,
  type InvoicesProps,
  type InvoiceStatus,
} from './invoiceUtils';

export default function Invoices({
  clients,
  settings,
  services,
  catalogOptions,
  norms,
  isAdmin,
  voidReasons,
  searchRequest,
}: InvoicesProps) {
  const today = todayISO();
  const currentYear = Number(today.slice(0, 4));
  const currentMonth = Number(today.slice(5, 7));
  const currentQuarter = Math.ceil(currentMonth / 3);

  const [company, setCompany] = useState<Company>('MC');
  const [statusFilter, setStatusFilter] = useState<'todas' | InvoiceStatus>('todas');
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [dateMode, setDateMode] = useState<DateFilterMode>('todas');
  const [filterYear, setFilterYear] = useState(currentYear);
  const [filterMonth, setFilterMonth] = useState(currentMonth);
  const [filterQuarter, setFilterQuarter] = useState(currentQuarter);
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');

  const [csvModal, setCsvModal] = useState(false);
  const [csvScope, setCsvScope] = useState<CsvCompanyScope>('TODAS');
  const [csvApplyFilters, setCsvApplyFilters] = useState(false);

  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Invoice | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const numberEdited = useRef(false);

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
    setDateMode('todas');
    setSearch(searchRequest.query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchRequest?.token]);

  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear]);
    for (const inv of invoices) {
      const d = effectiveInvoiceDate(inv);
      const y = Number(d.slice(0, 4));
      if (Number.isFinite(y) && y >= 2000) years.add(y);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [invoices, currentYear]);

  function matchesDateFilter(inv: Invoice): boolean {
    if (dateMode === 'todas') return true;
    const d = effectiveInvoiceDate(inv);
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

  function matchesSearchAndStatus(inv: Invoice): boolean {
    if (statusFilter !== 'todas' && inv.status !== statusFilter) return false;
    if (!matchesDateFilter(inv)) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      inv.invoice_number.toLowerCase().includes(q) ||
      (inv.legal_name || '').toLowerCase().includes(q) ||
      (inv.ruc || '').toLowerCase().includes(q) ||
      (inv.concept || '').toLowerCase().includes(q) ||
      (inv.norms || []).join(' ').toLowerCase().includes(q) ||
      (inv.void_reason || '').toLowerCase().includes(q)
    );
  }

  const filtered = useMemo(() => {
    return invoices
      .filter((i) => i.company === company && matchesSearchAndStatus(i))
      .sort((a, b) => {
        const numCmp = compareInvoiceNumberDesc(a.invoice_number, b.invoice_number);
        if (numCmp !== 0) return numCmp;
        return b.invoice_date.localeCompare(a.invoice_date);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    invoices,
    company,
    statusFilter,
    search,
    dateMode,
    filterYear,
    filterMonth,
    filterQuarter,
    customFrom,
    customTo,
  ]);

  const emittedFiltered = filtered.filter((i) => i.status === 'emitida');
  const voidedCount = filtered.filter((i) => i.status === 'anulada').length;
  const voidedPct = filtered.length > 0 ? (voidedCount / filtered.length) * 100 : 0;

  const totals = emittedFiltered.reduce(
    (t, i) => ({
      subtotalUsd: t.subtotalUsd + i.subtotal_usd,
      ivaUsd: t.ivaUsd + i.iva_usd,
      totalUsd: t.totalUsd + i.total_usd,
    }),
    { subtotalUsd: 0, ivaUsd: 0, totalUsd: 0 }
  );

  const countByCompany = (c: Company) => invoices.filter((i) => i.company === c).length;

  const hasActiveFilters =
    statusFilter !== 'todas' ||
    dateMode !== 'todas' ||
    search.trim() !== '';

  function clearFilters() {
    setStatusFilter('todas');
    setDateMode('todas');
    setCustomFrom('');
    setCustomTo('');
    setSearch('');
  }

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
        items: [emptyInvoiceItem()],
        concept: '',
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
      const matchedSvcObj = services.find((s) => s.id === matchedService);
      setForm({
        company: invoice.company,
        invoice_date: invoice.invoice_date,
        invoice_number: invoice.invoice_number,
        client_id: invoice.client_id || '',
        country: invoice.country || 'NI',
        ruc: invoice.ruc || '',
        legal_name: invoice.legal_name || '',
        items: [
          {
            service_id: matchedService,
            norms: invoice.norms || [],
            total: String(invoice.subtotal_nio),
            currency: 'NIO',
            catalog: {
              serviceId: matchedService,
              mainService:
                matchedSvcObj?.main_service ||
                matchedSvcObj?.category ||
                '',
              subservice: matchedSvcObj?.subservice || '',
              productPackage: '',
              billingPeriod: '',
              norms: invoice.norms || [],
              cycleComplete: false,
            },
          },
        ],
        concept: invoice.concept || (matchedService ? serviceName.get(matchedService) || '' : ''),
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

    const number = form.invoice_number.trim();
    if (!number) return setFormError('Escribe el número de factura.');

    if (form.items.length === 0) {
      return setFormError('Selecciona un servicio del catálogo.');
    }

    const rate = editing ? editing.exchange_rate : settings.exchangeRate;
    let subtotalNio = 0;

    for (let i = 0; i < form.items.length; i++) {
      const line = form.items[i];
      if (!line.service_id) {
        return setFormError('Selecciona un servicio del catálogo.');
      }

      const selectedService = services.find(
        (service) => service.id === line.service_id
      );

      if (!selectedService) {
        return setFormError('El servicio seleccionado no existe.');
      }

      const isAudit =
        normalizeCatalogText(
          selectedService.main_service ||
            selectedService.category ||
            ''
        ) === 'auditoria';

      if (isAudit) {
        const invalidNorm = line.norms.find((normName) => {
          const norm = norms.find(
            (availableNorm) =>
              availableNorm.name === normName
          );

          return !norm || norm.certifiable !== true;
        });

        if (invalidNorm) {
          return setFormError(
            `La norma "${invalidNorm}" no es certificable para Auditoría.`
          );
        }
      }

      const typed = Number(line.total);
      if (line.total.trim() === '' || !Number.isFinite(typed) || typed < 0) {
        return setFormError('El subtotal debe ser mayor o igual a 0.');
      }

      const roundedTyped = Math.round(typed * 100) / 100;
      subtotalNio +=
        line.currency === 'USD'
          ? usdToNioRound(roundedTyped, rate)
          : roundedTyped;
    }

    subtotalNio = Math.round(subtotalNio * 100) / 100;
    const item = form.items[0];
    const aggregatedNorms = Array.from(
      new Set(form.items.flatMap((line) => line.norms))
    );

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

    const invoiceCompany = form.company;
    const payload = {
      company: invoiceCompany,
      status: 'emitida' as const,
      invoice_date: form.invoice_date,
      invoice_number: number,
      country: form.country,
      ruc,
      legal_name: form.legal_name.trim(),
      service_id: item.service_id,
      norms: aggregatedNorms,
      concept: form.concept.trim() || buildItemsConcept(form.items, services),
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

  function openCsvModal() {
    setCsvScope('TODAS');
    setCsvApplyFilters(hasActiveFilters);
    setCsvModal(true);
  }

  const csvRowsPreview = useMemo(() => {
    return invoices
      .filter((i) => {
        if (csvScope !== 'TODAS' && i.company !== csvScope) return false;
        if (csvApplyFilters && !matchesSearchAndStatus(i)) return false;
        return true;
      })
      .sort((a, b) => {
        const compCmp = a.company.localeCompare(b.company);
        if (compCmp !== 0) return compCmp;
        const numCmp = compareInvoiceNumberDesc(a.invoice_number, b.invoice_number);
        if (numCmp !== 0) return numCmp;
        return b.invoice_date.localeCompare(a.invoice_date);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    invoices,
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
      'Numero',
      'Estado',
      'Fecha',
      'Fecha_Anulacion',
      'RUC',
      'Razon_Social',
      'Concepto',
      'Normas',
      'Subtotal_NIO',
      'IVA_NIO',
      'Total_NIO',
      'Subtotal_USD',
      'IVA_USD',
      'Total_USD',
      'TC',
      'Comentario',
    ];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = csvRowsPreview.map((i) => [
      i.company,
      i.invoice_number,
      i.status,
      i.invoice_date,
      i.voided_date || '',
      i.ruc || '',
      i.legal_name || '',
      i.concept || '',
      (i.norms || []).join(' + '),
      i.subtotal_nio,
      i.iva_nio,
      i.total_nio,
      i.subtotal_usd,
      i.iva_usd,
      i.total_usd,
      i.exchange_rate,
      i.void_reason || '',
    ]);
    const csv = '\uFEFF' + [header, ...rows].map((r) => r.map(esc).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const scopeTag = csvScope === 'TODAS' ? 'todas' : csvScope;
    a.download = `facturas_${scopeTag}_${todayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    setCsvModal(false);
  }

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
  const previewSubtotalNio =
    Math.round(
      form.items.reduce((sum, line) => {
        const val = Number(line.total);
        if (
          line.total.trim() === '' ||
          !Number.isFinite(val) ||
          val < 0
        ) {
          return sum;
        }
        const rounded = Math.round(val * 100) / 100;
        return (
          sum +
          (line.currency === 'USD'
            ? usdToNioRound(rounded, previewRate)
            : rounded)
        );
      }, 0) * 100
    ) / 100;
  const pv = preview(previewSubtotalNio, previewRate, previewIva, previewIvaOverride);

  if (loading) return <p className="text-sm text-slate-500">Cargando facturas...</p>;

  const filterSelectCls = 'px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white text-slate-700';

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-mcqc-dark">Facturación</h1>
          <p className="text-sm text-slate-500">
            Administra facturas y anulaciones, consulta movimientos, visualiza totales y exporta datos.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 self-start shrink-0">
          <button
            type="button"
            onClick={openCsvModal}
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

      {/* Buscador y filtro por período */}
      <div className="flex flex-col lg:flex-row gap-2">
        <div className="relative flex-1 bg-white rounded-xl border border-slate-200">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por número, razón social, RUC, concepto o motivo de anulación..."
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl focus:outline-none"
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
                className={filterSelectCls}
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
                className={filterSelectCls}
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
                className={filterSelectCls}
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
                className={filterSelectCls}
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
              className={filterSelectCls}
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

      <div className="text-xs text-slate-500 font-mono tabular-nums flex flex-wrap gap-x-3 gap-y-1">
        <span>{emittedFiltered.length} emitidas</span>
        <span>· Subtotal {usd(totals.subtotalUsd)}</span>
        <span>· IVA {usd(totals.ivaUsd)}</span>
        <span className="font-semibold text-mcqc-dark">· Total {usd(totals.totalUsd)}</span>
        <span>
          ·{' '}
          <span className={voidedCount > 0 ? 'text-rose-700 font-medium' : ''}>
            {voidedCount} anuladas ({voidedPct.toFixed(1)} %)
          </span>
        </span>
      </div>

      <InvoicesListView
        invoices={filtered}
        isAdmin={isAdmin}
        onVoid={openVoidModal}
        onEdit={openForm}
      />

      <InvoicesCsvModal
        open={csvModal}
        onClose={() => setCsvModal(false)}
        totalCount={invoices.length}
        mcCount={countByCompany('MC')}
        qcCount={countByCompany('QC')}
        csvScope={csvScope}
        onCsvScopeChange={setCsvScope}
        csvApplyFilters={csvApplyFilters}
        onCsvApplyFiltersChange={setCsvApplyFilters}
        previewCount={csvRowsPreview.length}
        onExport={exportCsv}
      />

      <InvoiceFormModal
        open={modal}
        onClose={() => setModal(false)}
        editing={editing}
        form={form}
        setForm={setForm}
        setField={setField}
        formError={formError}
        saving={saving}
        onSubmit={save}
        invoices={invoices}
        numberEdited={numberEdited}
        formSuggestedNumber={formSuggestedNumber}
        clients={clients}
        selectedClient={selectedClient}
        onPickClient={pickClient}
        services={services}
        catalogOptions={catalogOptions}
        norms={norms}
        previewRate={previewRate}
        previewIva={previewIva}
        previewIvaOverride={previewIvaOverride}
        pv={pv}
      />

      <InvoiceVoidModal
        open={voidModal}
        onClose={() => setVoidModal(false)}
        voidTarget={voidTarget}
        company={company}
        voidNumber={voidNumber}
        onVoidNumberChange={setVoidNumber}
        suggestedNumber={suggestedNumber}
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
      />
    </div>
  );
}
