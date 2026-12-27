import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { COUNTRIES, formatRucInput, validateRuc } from '../lib/validators';
import {
  fmtDate,
  fmtPercent,
  formatServiceLineDescription,
  nio,
  toCents,
  todayISO,
  usd,
  usdToNioRound,
} from '../lib/format';
import { FALLBACK_VOID_REASONS, type AppSettings } from '../lib/settings';
import type {
  Company,
  NormItem,
  ServiceCatalogOption,
  ServiceItem,
  VoidReasonItem,
} from '../lib/types';
import DateInput from './DateInput';
import ClientSearchInput from './ClientSearchInput';
import Modal from './Modal';
import OfferItemsEditor, {
  type OfferItemDraft,
} from './OfferItemsEditor';
import { Ban, Calendar, Download, Pencil, Plus, RotateCcw, Search, X } from 'lucide-react';

export interface InvoiceClient {
  id: string;
  legal_name: string;
  trade_name: string | null;
  country?: string;
  ruc: string;
  is_iva_exempt?: boolean;
}

type InvoiceStatus = 'emitida' | 'anulada';
type DateFilterMode = 'todas' | 'mes' | 'trimestre' | 'anio' | 'personalizado';
type CsvCompanyScope = 'TODAS' | Company;

const MONTHS = [
  { value: 1, label: 'Enero' },
  { value: 2, label: 'Febrero' },
  { value: 3, label: 'Marzo' },
  { value: 4, label: 'Abril' },
  { value: 5, label: 'Mayo' },
  { value: 6, label: 'Junio' },
  { value: 7, label: 'Julio' },
  { value: 8, label: 'Agosto' },
  { value: 9, label: 'Septiembre' },
  { value: 10, label: 'Octubre' },
  { value: 11, label: 'Noviembre' },
  { value: 12, label: 'Diciembre' },
];

const QUARTERS = [
  { value: 1, label: 'T1 (Ene – Mar)' },
  { value: 2, label: 'T2 (Abr – Jun)' },
  { value: 3, label: 'T3 (Jul – Sep)' },
  { value: 4, label: 'T4 (Oct – Dic)' },
];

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
  norms: string[] | null;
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
  items: OfferItemDraft[];
  concept: string;
  iva_exempt: boolean;
  iva_override: string;
}

const emptyInvoiceItem = (): OfferItemDraft => ({
  service_id: '',
  norms: [],
  total: '',
  currency: 'NIO',
  catalog: {
    serviceId: '',
    mainService: '',
    subservice: '',
    productPackage: '',
    billingPeriod: '',
    norms: [],
    cycleComplete: false,
  },
});

const emptyForm = (company: Company = 'MC', invoiceNumber = ''): FormState => ({
  company,
  invoice_date: todayISO(),
  invoice_number: invoiceNumber,
  client_id: '',
  country: 'NI',
  ruc: '',
  legal_name: '',
  items: [emptyInvoiceItem()],
  concept: '',
  iva_exempt: false,
  iva_override: '',
});

function normalizeCatalogText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function buildItemsConcept(
  items: OfferItemDraft[],
  services: ServiceItem[]
): string {
  return items
    .map((line) => {
      if (!line.service_id) return '';
      const svc = services.find((s) => s.id === line.service_id);
      return formatServiceLineDescription({
        serviceName: svc?.name || '',
        mainService:
          line.catalog?.mainService || svc?.main_service || svc?.category || '',
        subservice: line.catalog?.subservice || svc?.subservice || '',
        productPackage: line.catalog?.productPackage || '',
        billingPeriod: line.catalog?.billingPeriod || '',
        norms: line.norms,
        cycleComplete: line.catalog?.cycleComplete === true,
      });
    })
    .filter(Boolean)
    .join('\n');
}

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

function effectiveInvoiceDate(inv: Invoice): string {
  return inv.status === 'anulada' ? inv.voided_date || inv.invoice_date : inv.invoice_date;
}

interface InvoicesProps {
  clients: InvoiceClient[];
  settings: AppSettings;
  services: ServiceItem[];
  catalogOptions: ServiceCatalogOption[];
  norms: NormItem[];
  isAdmin: boolean;
  voidReasons: VoidReasonItem[];
  searchRequest?: { token: number; company?: Company; query: string } | null;
}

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

  const inputCls = 'w-full px-3 py-2 text-sm border border-slate-200 rounded-lg';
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

      {/* Vista simplificada en tabla compacta */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="hidden lg:grid lg:grid-cols-[90px_84px_1fr_118px_108px_132px_76px] gap-3 px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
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
            const displayDate = fmtDate(effectiveInvoiceDate(i));
            return (
              <div key={i.id} className="hover:bg-slate-50/70 transition-colors">
                {/* Escritorio */}
                <div className="hidden lg:grid lg:grid-cols-[90px_84px_1fr_118px_108px_132px_76px] gap-3 px-4 py-2.5 items-center text-sm">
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
                        {i.concept && (
                          <p className="text-xs text-slate-500 truncate">
                            {i.concept}
                            {i.norms && i.norms.length > 0 && <span> · {i.norms.join(', ')}</span>}
                          </p>
                        )}
                      </>
                    )}
                  </div>

                  <div className="text-right font-mono tabular-nums">
                    {isVoid ? (
                      <span className="text-xs text-slate-400">—</span>
                    ) : (
                      <>
                        <p className="text-xs font-medium text-slate-700 leading-tight">{nio(i.subtotal_nio)}</p>
                        <p className="text-[11px] text-slate-400 leading-tight">{usd(i.subtotal_usd)}</p>
                      </>
                    )}
                  </div>

                  <div className="text-right font-mono tabular-nums">
                    {isVoid ? (
                      <span className="text-xs text-slate-400">—</span>
                    ) : (
                      <>
                        <p className="text-xs font-medium text-slate-700 leading-tight">{nio(i.iva_nio)}</p>
                        <p className="text-[11px] text-slate-400 leading-tight">{usd(i.iva_usd)}</p>
                      </>
                    )}
                  </div>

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

                {/* Móvil / Tablet */}
                <div className="lg:hidden p-3.5 space-y-2">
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
                  <div className="min-w-0">
                    {isVoid ? (
                      <p className="text-xs font-medium text-rose-700 truncate">ANULADA — {i.void_reason || 'Sin motivo'}</p>
                    ) : (
                      <>
                        <p className="text-sm font-medium text-mcqc-dark truncate">{i.legal_name}</p>
                        {i.concept && (
                          <p className="text-xs text-slate-500 truncate">
                            {i.concept}
                            {i.norms && i.norms.length > 0 && <span> · {i.norms.join(', ')}</span>}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                  {!isVoid && (
                    <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-slate-100 font-mono tabular-nums text-right">
                      <div className="text-left">
                        <p className="font-sans text-[10px] text-slate-400">Subtotal</p>
                        <p className="text-xs font-medium text-slate-700">{nio(i.subtotal_nio)}</p>
                        <p className="text-[11px] text-slate-400">{usd(i.subtotal_usd)}</p>
                      </div>
                      <div>
                        <p className="font-sans text-[10px] text-slate-400">IVA</p>
                        <p className="text-xs font-medium text-slate-700">{nio(i.iva_nio)}</p>
                        <p className="text-[11px] text-slate-400">{usd(i.iva_usd)}</p>
                      </div>
                      <div>
                        <p className="font-sans text-[10px] text-slate-400">Total</p>
                        <p className="text-xs font-bold text-mcqc-dark">{nio(i.total_nio)}</p>
                        <p className="text-[11px] text-slate-400">{usd(i.total_usd)}</p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {filtered.length === 0 && (
            <p className="text-sm text-slate-500 p-8 text-center">No hay facturas en esta vista.</p>
          )}
        </div>
      </div>

      {/* Modal Reporte CSV */}
      <Modal open={csvModal} onClose={() => setCsvModal(false)} title="Exportar Reporte CSV">
        <div className="space-y-4">
          <p className="text-xs text-slate-500">
            Elige qué empresa deseas incluir en el archivo CSV.
          </p>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">Empresa</span>
            <div className="grid grid-cols-3 gap-2">
              {([
                ['TODAS', `Todas (${invoices.length})`],
                ['MC', `MC (${countByCompany('MC')})`],
                ['QC', `QC (${countByCompany('QC')})`],
              ] as const).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setCsvScope(val)}
                  className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                    csvScope === val
                      ? 'bg-mcqc-dark text-white border-mcqc-dark'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-start gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={csvApplyFilters}
              onChange={(e) => setCsvApplyFilters(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              Aplicar filtros activos de pantalla (estado, período y búsqueda)
            </span>
          </label>

          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
            Se exportarán <span className="font-semibold text-mcqc-dark">{csvRowsPreview.length}</span>{' '}
            {csvRowsPreview.length === 1 ? 'factura' : 'facturas'}.
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setCsvModal(false)}
              className="px-4 py-2 text-sm bg-slate-100 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={csvRowsPreview.length === 0}
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark disabled:opacity-50"
            >
              <Download className="w-4 h-4" /> Descargar CSV
            </button>
          </div>
        </div>
      </Modal>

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
              placeholder="Buscar cliente por nombre o RUC"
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

          <OfferItemsEditor
            items={form.items}
            services={services}
            catalogOptions={catalogOptions}
            norms={norms}
            rate={previewRate}
            inputClassName={inputCls}
            onChange={(items) =>
              setForm((current) => {
                const prevAuto = buildItemsConcept(current.items, services);
                const nextAuto = buildItemsConcept(items, services);
                const shouldSync =
                  !current.concept.trim() ||
                  current.concept.trim() === prevAuto.trim();
                return {
                  ...current,
                  items,
                  concept:
                    prevAuto !== nextAuto && shouldSync
                      ? nextAuto
                      : current.concept,
                };
              })
            }
          />

          <textarea
            rows={2}
            placeholder="Descripción de la factura (se llena desde el catálogo, puedes editarla)"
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