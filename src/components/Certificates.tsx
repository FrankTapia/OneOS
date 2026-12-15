import { useEffect, useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import { supabase } from '../lib/supabase';
import { fmtDate } from '../lib/format';
import DateInput from './DateInput';
import Modal from './Modal';
import { Plus, Search, Pencil, X } from 'lucide-react';

export interface CertificateClient {
  id: string;
  legal_name: string;
  trade_name: string | null;
}

type CertFormat = 'abierto' | 'cerrado';

interface Certificate {
  id: string;
  code: string;
  format: CertFormat;
  participant: string;
  training_title: string;
  issued_date: string;
  course_dates: string[];
  duration_hours: number;
  client_id: string | null;
}

const FORMATS: Record<CertFormat, string> = {
  abierto: 'Abierto',
  cerrado: 'Cerrado',
};

const hf = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86400000;
const MAX_RANGE_DAYS = 62;

const isoToUTC = (d: string) => {
  const [y, m, day] = d.split('-').map(Number);
  return Date.UTC(y, m - 1, day);
};
const utcToISO = (t: number) => new Date(t).toISOString().slice(0, 10);

function expandRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let t = isoToUTC(from); t <= isoToUTC(to); t += DAY_MS) out.push(utcToISO(t));
  return out;
}

const sortUnique = (dates: string[]) => Array.from(new Set(dates)).sort();

function groupRuns(dates: string[]): [string, string][] {
  const runs: [string, string][] = [];
  for (const d of dates) {
    const last = runs[runs.length - 1];
    if (last && isoToUTC(d) - isoToUTC(last[1]) === DAY_MS) last[1] = d;
    else runs.push([d, d]);
  }
  return runs;
}

function fmtDates(dates: string[]): string {
  return groupRuns(sortUnique(dates))
    .map(([a, b]) => (a === b ? fmtDate(a) : `${fmtDate(a)} al ${fmtDate(b)}`))
    .join(', ');
}

interface FormState {
  code: string;
  format: CertFormat;
  participant: string;
  training_title: string;
  course_dates: string[];
  duration_hours: string;
  client_id: string;
}

const emptyForm = (): FormState => ({
  code: '',
  format: 'abierto',
  participant: '',
  training_title: '',
  course_dates: [],
  duration_hours: '',
  client_id: '',
});

export default function Certificates({ clients }: { clients: CertificateClient[] }) {
  const [certs, setCerts] = useState<Certificate[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [formatFilter, setFormatFilter] = useState<'' | CertFormat>('');

  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Certificate | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [dateError, setDateError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const clientName = useMemo(() => {
    const m = new Map<string, string>();
    clients.forEach((c) => m.set(c.id, c.trade_name || c.legal_name));
    return m;
  }, [clients]);

  async function loadCerts() {
    const { data, error } = await supabase
      .from('certificates')
      .select('*')
      .order('issued_date', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) setPageError(error.message);
    else {
      setPageError(null);
      setCerts(
        (data || []).map((c: any) => ({
          ...c,
          duration_hours: Number(c.duration_hours),
          course_dates: c.course_dates?.length ? c.course_dates : [c.issued_date],
        })) as Certificate[]
      );
    }
    setLoading(false);
  }

  useEffect(() => {
    loadCerts();
  }, []);

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function openForm(cert?: Certificate) {
    setFormError(null);
    setDateFrom('');
    setDateTo('');
    setDateError(null);
    setEditing(cert || null);
    setForm(
      cert
        ? {
            code: cert.code,
            format: cert.format,
            participant: cert.participant,
            training_title: cert.training_title,
            course_dates: cert.course_dates,
            duration_hours: String(cert.duration_hours),
            client_id: cert.client_id || '',
          }
        : emptyForm()
    );
    setModal(true);
  }

  function addDates() {
    setDateError(null);
    if (!dateFrom) return setDateError('Elige la fecha (o inicio del rango).');
    const to = dateTo || dateFrom;
    if (!ISO_RE.test(dateFrom) || !ISO_RE.test(to)) return setDateError('La fecha no es válida.');
    if (to < dateFrom) return setDateError('La fecha final no puede ser anterior a la inicial.');
    const days = expandRange(dateFrom, to);
    if (days.length > MAX_RANGE_DAYS) {
      return setDateError(`Un rango no puede pasar de ${MAX_RANGE_DAYS} días.`);
    }
    setForm((f) => ({ ...f, course_dates: sortUnique([...f.course_dates, ...days]) }));
    setDateFrom('');
    setDateTo('');
  }

  function removeDate(d: string) {
    setForm((f) => ({ ...f, course_dates: f.course_dates.filter((x) => x !== d) }));
  }

  function onDateKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    addDates();
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const code = form.code.trim();
    const hours = Number(form.duration_hours);
    if (!code) return setFormError('Escribe el código del certificado.');
    if (!form.participant.trim()) return setFormError('Escribe el nombre del participante.');
    if (!form.training_title.trim()) return setFormError('Escribe el título de la formación.');
    if (dateFrom || dateTo) return setFormError('Tienes una fecha escrita sin agregar.');
    if (form.course_dates.length === 0) return setFormError('Agrega al menos una fecha del curso.');
    if (form.duration_hours === '' || !Number.isFinite(hours) || hours <= 0) {
      return setFormError('La duración debe ser mayor que 0.');
    }

    const dup = certs.find((c) => c.code.toLowerCase() === code.toLowerCase() && c.id !== editing?.id);
    if (dup) return setFormError(`El código ${dup.code} ya existe (${dup.participant}).`);

    const payload = {
      code,
      format: form.format,
      participant: form.participant.trim().replace(/\s+/g, ' '),
      training_title: form.training_title.trim(),
      course_dates: sortUnique(form.course_dates),
      duration_hours: hours,
      client_id: form.client_id || null,
    };

    setSaving(true);
    const { error } = editing
      ? await supabase.from('certificates').update(payload).eq('id', editing.id)
      : await supabase.from('certificates').insert(payload);
    setSaving(false);

    if (error) return setFormError(error.code === '23505' ? 'Ese código de certificado ya existe.' : error.message);
    setModal(false);
    await loadCerts();
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return certs.filter((c) => {
      if (formatFilter && c.format !== formatFilter) return false;
      if (!q) return true;
      return (
        c.code.toLowerCase().includes(q) ||
        c.participant.toLowerCase().includes(q) ||
        c.training_title.toLowerCase().includes(q) ||
        (c.client_id ? clientName.get(c.client_id) || '' : '').toLowerCase().includes(q)
      );
    });
  }, [certs, search, formatFilter, clientName]);

  if (loading) return <p className="text-sm text-slate-500">Cargando certificados...</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-mcqc-dark">Certificados de Formación</h1>
          <p className="text-sm text-slate-500 tabular-nums">
            {filtered.length} certificado{filtered.length === 1 ? '' : 's'} emitido{filtered.length === 1 ? '' : 's'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => openForm()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark self-start whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" /> Nuevo Certificado
        </button>
      </div>

      {pageError && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{pageError}</div>}

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative bg-white rounded-xl border border-slate-200 flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por código, participante, formación o cliente..."
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl focus:outline-none"
          />
        </div>
        <select value={formatFilter} onChange={(e) => setFormatFilter(e.target.value as '' | CertFormat)} className="px-3 py-2.5 text-sm border border-slate-200 rounded-xl bg-white">
          <option value="">Todos los formatos</option>
          {(Object.keys(FORMATS) as CertFormat[]).map((k) => <option key={k} value={k}>{FORMATS[k]}</option>)}
        </select>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
        {filtered.map((c) => (
          <div key={c.id} className="p-4 flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <p className="font-semibold text-mcqc-dark">
                <span className="font-mono text-sm">{c.code}</span>
                <span className="text-xs font-normal text-slate-500"> · {FORMATS[c.format]}</span>
              </p>
              <p className="text-sm text-slate-700">{c.participant}</p>
              <p className="text-xs text-slate-500">{c.training_title}</p>
              <p className="text-xs text-slate-400">
                {fmtDates(c.course_dates)}
                {c.course_dates.length > 1 && ` (${c.course_dates.length} días)`} · {hf.format(c.duration_hours)} h ·{' '}
                {c.client_id ? clientName.get(c.client_id) || 'Cliente' : 'Sin cliente vinculado'}
              </p>
            </div>
            <button type="button" onClick={() => openForm(c)} className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg shrink-0" title="Editar">
              <Pencil className="w-4 h-4" />
            </button>
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="p-8 text-center text-sm text-slate-500">No hay certificados registrados.</p>
        )}
      </div>

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Editar Certificado' : 'Nuevo Certificado'}>
        <form onSubmit={save} className="space-y-3">
          {formError && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{formError}</div>}
          <input required placeholder="Código del certificado *" value={form.code} onChange={(e) => setField('code', e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono" />
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(FORMATS) as CertFormat[]).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={form.format === k}
                onClick={() => setField('format', k)}
                className={`px-3 py-2 rounded-lg border text-sm font-medium ${
                  form.format === k ? 'bg-mcqc-petrol text-white border-mcqc-petrol' : 'bg-white text-slate-700 hover:bg-slate-50 border-slate-200'
                }`}
              >
                {FORMATS[k]}
              </button>
            ))}
          </div>
          <input required placeholder="Participante *" value={form.participant} onChange={(e) => setField('participant', e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
          <input required placeholder="Formación *" value={form.training_title} onChange={(e) => setField('training_title', e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />

          <div className="space-y-2 p-3 bg-slate-50 border border-slate-200 rounded-lg">
            <p className="text-xs font-medium text-slate-700">Fechas del curso *</p>
            {dateError && <div className="p-2 text-xs bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{dateError}</div>}
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs text-slate-500">
                Desde
                <DateInput value={dateFrom} onChange={setDateFrom} onKeyDown={onDateKeyDown} className="mt-0.5 w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white" />
              </label>
              <label className="text-xs text-slate-500">
                Hasta (opcional)
                <DateInput value={dateTo} onChange={setDateTo} onKeyDown={onDateKeyDown} className="mt-0.5 w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white" />
              </label>
            </div>
            <div className="flex justify-end">
              <button type="button" onClick={addDates} className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-mcqc-petrol border border-mcqc-petrol rounded-lg bg-white hover:bg-slate-50">
                <Plus className="w-3.5 h-3.5" /> Agregar fechas
              </button>
            </div>
            {form.course_dates.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {form.course_dates.map((d) => (
                  <span key={d} className="inline-flex items-center gap-1 px-2 py-0.5 text-xs bg-white border border-slate-200 rounded-md font-mono">
                    {fmtDate(d)}
                    <button type="button" onClick={() => removeDate(d)} className="text-slate-400 hover:text-rose-600"><X className="w-3 h-3" /></button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <input required type="number" min="0" step="0.5" placeholder="Duración (horas) *" value={form.duration_hours} onChange={(e) => setField('duration_hours', e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg" />
          <select value={form.client_id} onChange={(e) => setField('client_id', e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white">
            <option value="">Sin cliente vinculado</option>
            {clients.map((c) => <option key={c.id} value={c.id}>{c.trade_name || c.legal_name}</option>)}
          </select>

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
