import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { RUC_RE } from '../lib/validators';
import { fmtDate, fmtPercent, toCents, todayISO, usdToNioRound } from '../lib/format';
import type { AppSettings } from '../lib/settings';
import { useEscape } from '../lib/useEscape';
import DateInput from './DateInput';
import AmountInput, { type Currency } from './AmountInput';
import { Plus, Search, Pencil } from 'lucide-react';

export interface InvoiceClient {
  id: string;
  legal_name: string;
  trade_name: string | null;
  ruc: string;
  is_iva_exempt: boolean;
}

type Company = 'MC' | 'QC';

const COMPANIES: Record<Company, string> = { MC: 'MC', QC: 'QC' };

// Los montos de IVA, total y dólares los calcula la base de datos; aquí solo se leen.
interface Invoice {
  id: string;
  company: Company;
  invoice_date: string; // YYYY-MM-DD
  invoice_number: string;
  ruc: string;
  legal_name: string;
  concept: string;
  client_id: string | null;
  subtotal_nio: number;
  iva_rate: number;
  exchange_rate: number;
  iva_nio: number;
  total_nio: number;
  subtotal_usd: number;
  iva_usd: number;
  total_usd: number;
}

interface FormState {
  invoice_date: string;
  invoice_number: string;
  client_id: string;
  ruc: string;
  legal_name: string;
  concept: string;
  subtotal: string; // en la moneda elegida en `currency`
  currency: Currency;
  iva_exempt: boolean;
}

const emptyForm = (): FormState => ({
  invoice_date: todayISO(),
  invoice_number: '',
  client_id: '',
  ruc: '',
  legal_name: '',
  concept: '',
  subtotal: '',
  currency: 'NIO',
  iva_exempt: false,
});

const nf = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nio = (n: number) => `C$ ${nf.format(n)}`;
const usd = (n: number) => `US$ ${nf.format(n)}`;

// Misma cuenta que hace la base de datos (en centavos para evitar errores de decimales):
// IVA = porcentaje de la factura sobre el subtotal; dólares = córdobas / tipo de cambio, cada monto redondeado a 2 decimales.
function preview(subtotalNio: number, rate: number, ivaRate: number) {
  const cents = Number.isFinite(subtotalNio) && subtotalNio > 0 ? toCents(subtotalNio) : 0;
  const rateInt = Math.round(rate * 10000);
  const ivaCents = Math.round((cents * Math.round(ivaRate * 10000)) / 10000);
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
  settings: AppSettings; // tipo de cambio e IVA vigentes (Administración); solo se usan para facturas nuevas
}

export default function Invoices({ clients, settings }: InvoicesProps) {
  const [company, setCompany] = useState<Company>('MC');
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Invoice | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Esc = Cancelar
  useEscape(modal, () => setModal(false));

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
        (data || []).map((i) => ({
          ...i,
          subtotal_nio: Number(i.subtotal_nio),
          iva_rate: Number(i.iva_rate),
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((i) => {
      if (i.company !== company) return false;
      if (!q) return true;
      return (
        i.invoice_number.toLowerCase().includes(q) ||
        i.legal_name.toLowerCase().includes(q) ||
        i.ruc.toLowerCase().includes(q) ||
        i.concept.toLowerCase().includes(q)
      );
    });
  }, [invoices, company, search]);

  const totals = filtered.reduce(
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

  function openForm(invoice?: Invoice) {
    setFormError(null);
    setEditing(invoice || null);
    setForm(
      invoice
        ? {
            invoice_date: invoice.invoice_date,
            invoice_number: invoice.invoice_number,
            client_id: invoice.client_id || '',
            ruc: invoice.ruc,
            legal_name: invoice.legal_name,
            concept: invoice.concept,
            subtotal: String(invoice.subtotal_nio),
            currency: 'NIO',
            iva_exempt: invoice.iva_rate === 0,
          }
        : emptyForm()
    );
    setModal(true);
  }

  // Elegir un cliente rellena RUC, razón social y aplica si está exonerado de IVA
  function pickClient(id: string) {
    const c = clients.find((x) => x.id === id);
    setForm((f) => ({
      ...f,
      client_id: id,
      ruc: c ? c.ruc : f.ruc,
      legal_name: c ? c.legal_name : f.legal_name,
      iva_exempt: c ? c.is_iva_exempt : false,
    }));
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    const ruc = form.ruc.trim().toUpperCase();
    if (!RUC_RE.test(ruc)) {
      setFormError('El RUC debe tener exactamente 14 caracteres (letras mayúsculas y números, sin espacios ni guiones).');
      return;
    }
    const typed = Number(form.subtotal);
    if (!Number.isFinite(typed) || typed < 0 || form.subtotal.trim() === '') {
      setFormError(`El subtotal debe ser un monto en ${form.currency === 'USD' ? 'dólares' : 'córdobas'} mayor o igual a 0.`);
      return;
    }
    // La base de datos guarda el subtotal en córdobas; si se escribió en dólares, se convierte con el tipo de cambio de la factura.
    const rate = editing ? editing.exchange_rate : settings.exchangeRate;
    const ivaRate = form.iva_exempt
      ? 0
      : editing && editing.iva_rate > 0
        ? editing.iva_rate
        : settings.ivaRate;
    const subtotalNio = form.currency === 'USD' ? usdToNioRound(typed, rate) : Math.round(typed * 100) / 100;
    const number = form.invoice_number.trim();
    if (!number) {
      setFormError('Escribe el número de factura.');
      return;
    }

    const invoiceCompany = editing ? editing.company : company;
    const payload = {
      company: invoiceCompany,
      invoice_date: form.invoice_date,
      invoice_number: number,
      ruc,
      legal_name: form.legal_name.trim(),
      concept: form.concept.trim(),
      client_id: form.client_id || null,
      subtotal_nio: subtotalNio,
      // Al crear se usan el tipo de cambio y el IVA vigentes (o 0 si es exonerada); al editar se conservan los de la factura salvo que cambie la exoneración.
      exchange_rate: rate,
      iva_rate: ivaRate,
    };

    setSaving(true);
    const { error } = editing
      ? await supabase.from('invoices').update(payload).eq('id', editing.id)
      : await supabase.from('invoices').insert(payload);
    setSaving(false);

    if (error) {
      setFormError(
        error.code === '23505'
          ? `Ya existe una factura con el número ${number} en ${COMPANIES[invoiceCompany]}.`
          : error.message
      );
      return;
    }
    setModal(false);
    await loadInvoices();
  }

  const formCompany = editing ? editing.company : company;
  const previewRate = editing?.exchange_rate ?? settings.exchangeRate;
  const previewIva = form.iva_exempt
    ? 0
    : editing && editing.iva_rate > 0
      ? editing.iva_rate
      : settings.ivaRate;
  const selectedClient = clients.find((x) => x.id === form.client_id);
  const typedSubtotal = Number(form.subtotal);
  const subtotalOk = form.subtotal.trim() !== '' && Number.isFinite(typedSubtotal) && typedSubtotal >= 0;
  const previewSubtotalNio = !subtotalOk ? 0 : form.currency === 'USD' ? usdToNioRound(typedSubtotal, previewRate) : typedSubtotal;
  const pv = preview(previewSubtotalNio, previewRate, previewIva);

  if (loading) return <p className="text-sm text-slate-500">Cargando facturas...</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-mcqc-dark">Facturación</h1>
          <p className="text-sm text-slate-500">
            Moneda principal: córdobas. Tipo de cambio vigente: C$ {settings.exchangeRate} por US$ 1 · IVA por defecto {fmtPercent(settings.ivaRate)} % · cada factura conserva el tipo de cambio y el IVA con los que se creó.
            {settings.fromFallback && (
              <span className="text-amber-700"> (valores de respaldo: no se pudo leer Administración)</span>
            )}
          </p>
        </div>
        <button
          onClick={() => openForm()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark self-start"
        >
          <Plus className="w-4 h-4" /> Nueva Factura {company}
        </button>
      </div>

      {pageError && (
        <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{pageError}</div>
      )}

      {/* MC y QC van separadas */}
      <div className="flex gap-2" role="tablist" aria-label="Empresa emisora">
        {(Object.keys(COMPANIES) as Company[]).map((c) => {
          const active = c === company;
          return (
            <button
              key={c}
              role="tab"
              aria-selected={active}
              onClick={() => setCompany(c)}
              className={`px-5 py-2 text-sm font-semibold rounded-lg border transition-colors ${
                active ? 'bg-mcqc-petrol text-white border-mcqc-petrol' : 'bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {COMPANIES[c]} <span className={`ml-1 text-xs ${active ? 'text-sky-200' : 'text-slate-400'}`}>({countByCompany(c)})</span>
            </button>
          );
        })}
      </div>

      <div className="relative bg-white rounded-xl border">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por número, razón social, RUC o concepto..."
          className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl focus:outline-none"
        />
      </div>

      <div className="text-xs text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
        <span>{filtered.length} factura{filtered.length === 1 ? '' : 's'} de {company}</span>
        <span>Subtotal: {nio(totals.subtotal)}</span>
        <span>IVA: {nio(totals.iva)}</span>
        <span className="font-semibold text-slate-700">Total: {nio(totals.total)}</span>
        <span>({usd(totals.totalUsd)})</span>
      </div>

      <div className="space-y-3">
        {filtered.map((i) => (
          <div key={i.id} className="bg-white p-4 rounded-xl border shadow-sm space-y-3">
            <div className="flex justify-between items-start gap-3">
              <div className="min-w-0">
                <p className="font-semibold text-mcqc-dark flex flex-wrap items-center gap-2">
                  <span>Factura {i.invoice_number}</span>
                  <span className="text-xs font-normal text-slate-500">{fmtDate(i.invoice_date)}</span>
                  {i.iva_rate === 0 && (
                    <span className="px-2 py-0.5 text-[11px] font-medium rounded-full bg-amber-50 text-amber-700">
                      Exonerada (IVA 0 %)
                    </span>
                  )}
                </p>
                <p className="text-sm text-slate-700">{i.legal_name}</p>
                <p className="text-xs text-slate-500">RUC: {i.ruc}</p>
              </div>
              <button onClick={() => openForm(i)} className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg shrink-0" title="Editar">
                <Pencil className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-slate-600 whitespace-pre-line">{i.concept}</p>

            {/* Córdobas (principal) */}
            <div className="grid grid-cols-3 gap-2 text-sm bg-slate-50 rounded-lg p-3">
              <div>
                <p className="text-[11px] uppercase tracking-wide text-slate-400">Subtotal</p>
                <p className="font-medium">{nio(i.subtotal_nio)}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wide text-slate-400">IVA {fmtPercent(i.iva_rate)} %</p>
                <p className="font-medium">{nio(i.iva_nio)}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wide text-slate-400">Total</p>
                <p className="font-bold text-mcqc-dark">{nio(i.total_nio)}</p>
              </div>
            </div>

            {/* Dólares (abajo, al tipo de cambio de la factura) */}
            <div className="grid grid-cols-3 gap-2 text-xs text-slate-500 px-3">
              <p>{usd(i.subtotal_usd)}</p>
              <p>{usd(i.iva_usd)}</p>
              <p className="font-semibold text-slate-600">{usd(i.total_usd)}</p>
            </div>
            <p className="text-[11px] text-slate-400 px-3">Tipo de cambio: C$ {i.exchange_rate} por US$ 1</p>
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="text-sm text-slate-500 bg-white p-8 rounded-xl border text-center">
            {invoices.some((i) => i.company === company)
              ? 'No hay facturas con esa búsqueda.'
              : `Aún no hay facturas de ${company}.`}
          </p>
        )}
      </div>

      {modal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={save} className="bg-white w-full max-w-lg rounded-xl p-6 space-y-3 shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-mcqc-dark">
              {editing ? 'Editar Factura' : 'Nueva Factura'} <span className="text-mcqc-petrol">{formCompany}</span>
            </h3>

            {formError && (
              <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{formError}</div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-slate-500">
                Fecha *
                <DateInput
                  required
                  value={form.invoice_date}
                  onChange={(iso) => setField('invoice_date', iso)}
                  className="mt-0.5 w-full px-3 py-2 text-sm border rounded-lg text-slate-800"
                />
              </label>
              <label className="text-xs text-slate-500">
                Número de factura * (único en {formCompany})
                <input
                  required
                  value={form.invoice_number}
                  onChange={(e) => setField('invoice_number', e.target.value)}
                  className="mt-0.5 w-full px-3 py-2 text-sm border rounded-lg text-slate-800"
                />
              </label>
            </div>

            <label className="block text-xs text-slate-500">
              Cliente (opcional: rellena RUC, razón social y exoneración de IVA)
              <select
                value={form.client_id}
                onChange={(e) => pickClient(e.target.value)}
                className="mt-0.5 w-full px-3 py-2 text-sm border rounded-lg bg-white text-slate-800"
              >
                <option value="">— Escribir los datos a mano —</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.legal_name}{c.is_iva_exempt ? ' (Exonerado IVA)' : ''}
                  </option>
                ))}
              </select>
            </label>

            <div>
              <input
                required
                placeholder="RUC * (14 caracteres)"
                value={form.ruc}
                maxLength={14}
                onChange={(e) => setField('ruc', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                className="w-full px-3 py-2 text-sm border rounded-lg font-mono tracking-wide"
              />
              <p className={`text-xs mt-1 ${form.ruc.length === 14 ? 'text-emerald-600' : 'text-slate-400'}`}>
                {form.ruc.length}/14 caracteres
              </p>
            </div>
            <input
              required
              placeholder="Razón social *"
              value={form.legal_name}
              onChange={(e) => setField('legal_name', e.target.value)}
              className="w-full px-3 py-2 text-sm border rounded-lg"
            />
            <textarea
              required
              rows={2}
              placeholder="Concepto *"
              value={form.concept}
              onChange={(e) => setField('concept', e.target.value)}
              className="w-full px-3 py-2 text-sm border rounded-lg"
            />

            <div className="space-y-1">
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.iva_exempt}
                  onChange={(e) => setField('iva_exempt', e.target.checked)}
                />
                Factura exonerada de IVA (IVA 0 %)
              </label>
              {selectedClient?.is_iva_exempt && (
                <p className="text-xs text-amber-700">
                  Este cliente está configurado como exonerado de IVA en su perfil.
                </p>
              )}
            </div>

            <div>
              <AmountInput
                required
                value={form.subtotal}
                currency={form.currency}
                rate={previewRate}
                nioRounding="nearest"
                onChange={(value, currency) => setForm((f) => ({ ...f, subtotal: value, currency }))}
              />
              {form.currency === 'USD' && (
                <p className="text-xs text-slate-400 mt-1">
                  La factura se guarda en córdobas: el subtotal será {nio(pv.subtotal)} (al tipo de cambio C$ {previewRate} por US$ 1).
                </p>
              )}
            </div>

            {/* Vista previa: córdobas arriba (principal), dólares abajo */}
            <div className="rounded-lg border bg-slate-50 p-3 space-y-2 text-sm">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-slate-400">Subtotal</p>
                  <p className="font-medium">{nio(pv.subtotal)}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-slate-400">IVA {fmtPercent(previewIva)} %</p>
                  <p className="font-medium">{nio(pv.iva)}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-slate-400">Total</p>
                  <p className="font-bold text-mcqc-dark">{nio(pv.total)}</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs text-slate-500 border-t pt-2">
                <p>{usd(pv.subtotalUsd)}</p>
                <p>{usd(pv.ivaUsd)}</p>
                <p className="font-semibold text-slate-600">{usd(pv.totalUsd)}</p>
              </div>
              <p className="text-[11px] text-slate-400">Dólares al tipo de cambio C$ {previewRate} por US$ 1.</p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModal(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancelar</button>
              <button type="submit" disabled={saving} className="px-4 py-2 text-sm bg-mcqc-petrol text-white rounded-lg disabled:opacity-60">
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
