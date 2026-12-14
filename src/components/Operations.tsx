import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { addBusinessDays, daysUntil, fmtDate, todayISO } from '../lib/format';
import type { OfferOwner } from '../lib/settings';
import { useEscape } from '../lib/useEscape';
import DateInput from './DateInput';
import { Search, ChevronLeft, ChevronRight, CalendarDays, User } from 'lucide-react';

export interface OperationsClient {
  id: string;
  legal_name: string;
  trade_name: string | null;
}

type Company = 'QC' | 'MC';
type ServiceType = 'auditoria' | 'proyecto' | 'auditoria_interna' | 'curso';
type OrderStatus =
  | 'por_programar'
  | 'programado'
  | 'en_ejecucion'
  | 'en_informe'
  | 'entregado'
  | 'listo_facturar'
  | 'facturado';

interface OfferInfo {
  offer_code: string;
  client_id: string;
  company: Company;
  subtotal_usd: number;
  subtotal_nio: number;
  description: string | null;
  owner: string;
}

interface Order {
  id: string;
  offer_id: string;
  service_type: ServiceType;
  status: OrderStatus;
  assignee: string | null;
  estimated_date: string | null;
  start_date: string | null;
  end_date: string | null;
  report_due_date: string | null;
  delivered_date: string | null;
  modality: 'presencial' | 'virtual' | null;
  participants: number | null;
  notes: string | null;
  invoice_id: string | null;
  offer: OfferInfo;
}

const ORDER_SELECT =
  '*, offer:offers(offer_code, client_id, company, subtotal_usd, subtotal_nio, description, owner)';

const SERVICE_TYPES: Record<ServiceType, string> = {
  auditoria: 'Auditoría',
  proyecto: 'Proyecto',
  auditoria_interna: 'Auditoría interna',
  curso: 'Curso',
};

// Las columnas del tablero, en orden. «Facturado» solo se muestra si se activa en los filtros.
const COLUMNS: { id: OrderStatus; label: string; hint: string }[] = [
  { id: 'por_programar', label: 'Por programar', hint: 'Falta confirmar la fecha' },
  { id: 'programado', label: 'Programado', hint: 'Fecha y responsable definidos' },
  { id: 'en_ejecucion', label: 'En ejecución', hint: 'Se está realizando' },
  { id: 'en_informe', label: 'En informe / cierre', hint: 'Corre la fecha tope' },
  { id: 'entregado', label: 'Entregado', hint: 'Informe o entregable enviado' },
  { id: 'listo_facturar', label: 'Listo para facturar', hint: 'Administración puede facturar' },
  { id: 'facturado', label: 'Facturado', hint: 'Ciclo cerrado' },
];
const STATUS_LABEL = Object.fromEntries(COLUMNS.map((c) => [c.id, c.label])) as Record<OrderStatus, string>;

const COMPANY_STYLES: Record<Company, string> = {
  QC: 'bg-teal-50 text-teal-700',
  MC: 'bg-indigo-50 text-indigo-700',
};

const nf = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// ---- Reglas del tablero ----
interface Fields {
  assignee: string;
  start_date: string;
  end_date: string;
  report_due_date: string;
  delivered_date: string;
}

// Qué se completa solo y qué falta para pasar a una columna. La usan el arrastre y el formulario.
function applyRules(status: OrderStatus, f: Fields): { fields: Fields; missing: string[] } {
  const fields = { ...f };
  const missing: string[] = [];
  if (status === 'programado' || status === 'en_ejecucion') {
    if (!fields.assignee) missing.push('responsable');
    if (!fields.start_date) missing.push('fecha de inicio');
    else if (!fields.end_date) fields.end_date = fields.start_date; // un servicio de un solo día
  }
  if (status === 'en_informe') {
    if (!fields.end_date) missing.push('fecha de fin de ejecución');
    else if (!fields.report_due_date) fields.report_due_date = addBusinessDays(fields.end_date, 5);
  }
  if (status === 'entregado' || status === 'listo_facturar' || status === 'facturado') {
    if (!fields.delivered_date) fields.delivered_date = todayISO();
  }
  return { fields, missing };
}

const missingMessage = (status: OrderStatus, missing: string[]) =>
  `Para pasar a «${STATUS_LABEL[status]}» falta: ${missing.join(', ')}.`;

const fieldsOf = (o: Order): Fields => ({
  assignee: o.assignee || '',
  start_date: o.start_date || '',
  end_date: o.end_date || '',
  report_due_date: o.report_due_date || '',
  delivered_date: o.delivered_date || '',
});

// Semáforo de la fecha tope: más de 2 días = en tiempo, 2 días o menos = por vencer, ya pasó = atrasado.
type Light = { kind: 'ok' | 'soon' | 'late'; text: string };
function lightOf(o: Order): Light | null {
  if (!o.report_due_date || o.delivered_date) return null;
  if (o.status === 'entregado' || o.status === 'listo_facturar' || o.status === 'facturado') return null;
  const d = daysUntil(o.report_due_date);
  if (d < 0) return { kind: 'late', text: `Atrasado ${-d} d` };
  if (d === 0) return { kind: 'soon', text: 'Vence hoy' };
  if (d <= 2) return { kind: 'soon', text: `Vence en ${d} d` };
  return { kind: 'ok', text: 'En tiempo' };
}
const LIGHT_STYLES: Record<Light['kind'], string> = {
  ok: 'bg-emerald-50 text-emerald-700',
  soon: 'bg-amber-50 text-amber-700',
  late: 'bg-rose-50 text-rose-700',
};
const LIGHT_DOT: Record<Light['kind'], string> = {
  ok: 'bg-emerald-500',
  soon: 'bg-amber-500',
  late: 'bg-rose-500',
};

// Línea de fechas de la tarjeta, según la columna
function dateLine(o: Order): string {
  switch (o.status) {
    case 'por_programar':
      return o.estimated_date ? `Fecha estimada: ${fmtDate(o.estimated_date)}` : 'Sin fecha todavía';
    case 'programado':
    case 'en_ejecucion':
      return o.start_date
        ? `${fmtDate(o.start_date)}${o.end_date && o.end_date !== o.start_date ? ` al ${fmtDate(o.end_date)}` : ''}`
        : 'Sin fecha de inicio';
    case 'en_informe':
      return o.report_due_date ? `Tope: ${fmtDate(o.report_due_date)}` : 'Sin fecha tope';
    default:
      return o.delivered_date ? `Entregado: ${fmtDate(o.delivered_date)}` : 'Entregado';
  }
}

interface FormState {
  status: OrderStatus;
  service_type: ServiceType;
  assignee: string;
  estimated_date: string;
  start_date: string;
  end_date: string;
  report_due_date: string;
  delivered_date: string;
  modality: '' | 'presencial' | 'virtual';
  participants: string;
  notes: string;
}

const formOf = (o: Order): FormState => ({
  status: o.status,
  service_type: o.service_type,
  assignee: o.assignee || '',
  estimated_date: o.estimated_date || '',
  start_date: o.start_date || '',
  end_date: o.end_date || '',
  report_due_date: o.report_due_date || '',
  delivered_date: o.delivered_date || '',
  modality: o.modality || '',
  participants: o.participants ? String(o.participants) : '',
  notes: o.notes || '',
});

interface OperationsProps {
  clients: OperationsClient[];
  owners: OfferOwner[];
}

export default function Operations({ clients, owners }: OperationsProps) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [companyFilter, setCompanyFilter] = useState<'' | Company>('');
  const [typeFilter, setTypeFilter] = useState<'' | ServiceType>('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [showInvoiced, setShowInvoiced] = useState(false);

  const [editing, setEditing] = useState<Order | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [dragId, setDragId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<OrderStatus | null>(null);

  useEscape(editing !== null, () => setEditing(null));

  useEffect(() => {
    loadOrders();
  }, []);

  async function loadOrders() {
    const { data, error } = await supabase
      .from('service_orders')
      .select(ORDER_SELECT)
      .order('created_at', { ascending: false });
    if (error) setPageError(error.message);
    else {
      setPageError(null);
      setOrders((data || []).map(normalize));
    }
    setLoading(false);
  }

  function normalize(row: any): Order {
    return {
      ...row,
      participants: row.participants ?? null,
      offer: {
        ...row.offer,
        subtotal_usd: Number(row.offer?.subtotal_usd),
        subtotal_nio: Number(row.offer?.subtotal_nio),
      },
    } as Order;
  }

  const clientName = useMemo(() => {
    const map = new Map<string, string>();
    clients.forEach((c) => map.set(c.id, c.trade_name || c.legal_name));
    return map;
  }, [clients]);

  const columns = showInvoiced ? COLUMNS : COLUMNS.filter((c) => c.id !== 'facturado');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (companyFilter && o.offer.company !== companyFilter) return false;
      if (typeFilter && o.service_type !== typeFilter) return false;
      if (assigneeFilter && o.assignee !== assigneeFilter) return false;
      if (q) {
        const hay = `${clientName.get(o.offer.client_id) || ''} ${o.offer.offer_code} ${o.offer.description || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, search, companyFilter, typeFilter, assigneeFilter, clientName]);

  const assigneeNames = Array.from(
    new Set([...owners.map((o) => o.name), ...orders.map((o) => o.assignee || '').filter(Boolean)])
  ).sort((a, b) => a.localeCompare(b));

  const activeOrders = orders.filter((o) => o.status !== 'facturado');
  const lateCount = activeOrders.filter((o) => lightOf(o)?.kind === 'late').length;
  const soonCount = activeOrders.filter((o) => lightOf(o)?.kind === 'soon').length;

  // ---- Mover tarjetas ----
  async function persist(order: Order, patch: Record<string, unknown>): Promise<string | null> {
    const { data, error } = await supabase
      .from('service_orders')
      .update(patch)
      .eq('id', order.id)
      .select(ORDER_SELECT)
      .single();
    if (error) return error.message;
    const updated = normalize(data);
    setOrders((list) => list.map((o) => (o.id === updated.id ? updated : o)));
    return null;
  }

  async function requestMove(order: Order, target: OrderStatus) {
    if (order.status === target) return;
    setPageError(null);
    const { fields, missing } = applyRules(target, fieldsOf(order));
    if (missing.length) {
      // Falta información: se abre la tarjeta ya en la columna de destino para completarla
      openEdit(order, target);
      return;
    }
    const err = await persist(order, {
      status: target,
      assignee: fields.assignee || null,
      start_date: fields.start_date || null,
      end_date: fields.end_date || null,
      report_due_date: fields.report_due_date || null,
      delivered_date: fields.delivered_date || null,
    });
    if (err) setPageError(err);
  }

  function openEdit(order: Order, target?: OrderStatus) {
    setEditing(order);
    const base = formOf(order);
    if (!target) {
      setForm(base);
      setFormError(null);
      return;
    }
    const { fields, missing } = applyRules(target, fieldsOf(order));
    setForm({ ...base, ...fields, status: target });
    setFormError(missing.length ? missingMessage(target, missing) : null);
  }

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => (f ? { ...f, [key]: value } : f));
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!editing || !form) return;
    setFormError(null);

    const { fields, missing } = applyRules(form.status, {
      assignee: form.assignee,
      start_date: form.start_date,
      end_date: form.end_date,
      report_due_date: form.report_due_date,
      delivered_date: form.delivered_date,
    });
    if (missing.length) return setFormError(missingMessage(form.status, missing));
    if (fields.start_date && fields.end_date && fields.end_date < fields.start_date) {
      return setFormError('La fecha de fin no puede ser anterior a la de inicio.');
    }
    const participants = form.participants.trim() === '' ? null : Number(form.participants);
    if (participants !== null && (!Number.isInteger(participants) || participants <= 0)) {
      return setFormError('El número de participantes debe ser un entero mayor que 0.');
    }

    setSaving(true);
    const err = await persist(editing, {
      status: form.status,
      service_type: form.service_type,
      assignee: fields.assignee || null,
      estimated_date: form.estimated_date || null,
      start_date: fields.start_date || null,
      end_date: fields.end_date || null,
      report_due_date: fields.report_due_date || null,
      delivered_date: fields.delivered_date || null,
      modality: form.modality || null,
      participants: form.service_type === 'curso' ? participants : null,
      notes: form.notes.trim() || null,
    });
    setSaving(false);
    if (err) return setFormError(err);
    setEditing(null);
  }

  if (loading) return <p className="text-sm text-slate-500">Cargando operaciones...</p>;

  const input = 'w-full px-3 py-2 text-sm border rounded-lg';
  const label = 'block text-xs font-medium text-slate-700 mb-1';
  const dueLabel =
    form?.service_type === 'curso' ? 'Tope de certificados' : form?.service_type === 'proyecto' ? 'Tope del entregable' : 'Tope del informe';
  // Opciones de responsable: los activos y, si la tarjeta tiene a alguien inactivo, también esa persona
  const activeOwners = owners.filter((o) => o.active).map((o) => o.name);
  const assigneeOptions = form?.assignee && !activeOwners.includes(form.assignee) ? [...activeOwners, form.assignee] : activeOwners;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-mcqc-dark">Operaciones</h1>
        <p className="text-sm text-slate-500">
          Del «ganado» a la factura. Cada oferta aprobada crea su tarjeta aquí. Arrastra las tarjetas entre columnas o usa las flechas.
        </p>
      </div>

      {pageError && (
        <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg flex justify-between gap-3">
          <span>{pageError}</span>
          <button onClick={() => setPageError(null)} className="underline text-xs shrink-0">Cerrar</button>
        </div>
      )}

      <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
        <span>{activeOrders.length} en curso</span>
        <span className={lateCount ? 'text-rose-700 font-medium' : ''}>{lateCount} atrasadas</span>
        <span className={soonCount ? 'text-amber-700 font-medium' : ''}>{soonCount} por vencer</span>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[12rem] bg-white rounded-xl border">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            id="ops-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente, código o descripción..."
            className="w-full pl-10 pr-4 py-2 text-sm rounded-xl focus:outline-none"
          />
        </div>
        <select id="ops-company" value={companyFilter} onChange={(e) => setCompanyFilter(e.target.value as '' | Company)} className="px-3 py-2 text-sm border rounded-xl bg-white">
          <option value="">QC y MC</option>
          <option value="QC">QC</option>
          <option value="MC">MC</option>
        </select>
        <select id="ops-type" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as '' | ServiceType)} className="px-3 py-2 text-sm border rounded-xl bg-white">
          <option value="">Todos los servicios</option>
          {(Object.keys(SERVICE_TYPES) as ServiceType[]).map((k) => <option key={k} value={k}>{SERVICE_TYPES[k]}</option>)}
        </select>
        <select id="ops-assignee" value={assigneeFilter} onChange={(e) => setAssigneeFilter(e.target.value)} className="px-3 py-2 text-sm border rounded-xl bg-white">
          <option value="">Todos los responsables</option>
          {assigneeNames.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <label className="inline-flex items-center gap-2 text-sm text-slate-600 px-1">
          <input id="ops-invoiced" type="checkbox" checked={showInvoiced} onChange={(e) => setShowInvoiced(e.target.checked)} /> Mostrar facturados
        </label>
      </div>

      {orders.length === 0 && (
        <p className="text-sm text-slate-500 bg-white p-6 rounded-xl border text-center">
          Aún no hay servicios por dar seguimiento. La tarjeta se crea sola cuando una oferta pasa a la etapa «Aprobado».
        </p>
      )}

      {/* Tablero: un carril que se desplaza de lado */}
      <div className="flex gap-3 overflow-x-auto pb-3 items-start">
        {columns.map((col, colIndex) => {
          const cards = filtered.filter((o) => o.status === col.id);
          const prev = columns[colIndex - 1];
          const next = columns[colIndex + 1];
          return (
            <section
              key={col.id}
              aria-label={col.label}
              onDragOver={(e) => { if (dragId) { e.preventDefault(); setOverCol(col.id); } }}
              onDragLeave={() => setOverCol((c) => (c === col.id ? null : c))}
              onDrop={(e) => {
                e.preventDefault();
                const order = orders.find((o) => o.id === dragId);
                setDragId(null);
                setOverCol(null);
                if (order) requestMove(order, col.id);
              }}
              className={`w-72 shrink-0 rounded-xl border p-2.5 space-y-2.5 ${overCol === col.id ? 'bg-teal-50 border-teal-300' : 'bg-slate-100/70'}`}
            >
              <div className="px-1">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-mcqc-dark">{col.label}</h2>
                  <span className="text-xs text-slate-500 bg-white border rounded-full px-2">{cards.length}</span>
                </div>
                <p className="text-[11px] text-slate-400">{col.hint}</p>
              </div>

              {cards.map((o) => {
                const light = lightOf(o);
                return (
                  <article
                    key={o.id}
                    draggable
                    onDragStart={(e) => { setDragId(o.id); e.dataTransfer.setData('text/plain', o.id); e.dataTransfer.effectAllowed = 'move'; }}
                    onDragEnd={() => { setDragId(null); setOverCol(null); }}
                    onClick={() => openEdit(o)}
                    className={`bg-white rounded-lg border shadow-sm p-3 space-y-2 cursor-pointer hover:border-mcqc-petrol ${dragId === o.id ? 'opacity-50' : ''}`}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`px-2 py-0.5 text-[11px] font-semibold rounded-full ${COMPANY_STYLES[o.offer.company]}`}>{o.offer.company}</span>
                      <span className="px-2 py-0.5 text-[11px] rounded-full bg-slate-100 text-slate-600">{SERVICE_TYPES[o.service_type]}</span>
                      {light && (
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-full ${LIGHT_STYLES[light.kind]}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${LIGHT_DOT[light.kind]}`} /> {light.text}
                        </span>
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-mcqc-dark leading-snug">{clientName.get(o.offer.client_id) || 'Cliente'}</p>
                      <p className="text-xs text-slate-500">{o.offer.offer_code} · US$ {nf.format(o.offer.subtotal_usd)}</p>
                      {o.offer.description && <p className="text-xs text-slate-500 line-clamp-2">{o.offer.description}</p>}
                    </div>
                    <div className="text-xs text-slate-600 space-y-0.5">
                      <p className="flex items-center gap-1.5"><CalendarDays className="w-3.5 h-3.5 text-slate-400" /> {dateLine(o)}</p>
                      <p className="flex items-center gap-1.5"><User className="w-3.5 h-3.5 text-slate-400" /> {o.assignee || 'Sin responsable'}</p>
                    </div>
                    <div className="flex justify-between pt-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        disabled={!prev}
                        onClick={() => prev && requestMove(o, prev.id)}
                        title={prev ? `Mover a ${prev.label}` : undefined}
                        aria-label={prev ? `Mover a ${prev.label}` : 'Sin columna anterior'}
                        className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-25 disabled:hover:bg-transparent"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={!next}
                        onClick={() => next && requestMove(o, next.id)}
                        title={next ? `Mover a ${next.label}` : undefined}
                        aria-label={next ? `Mover a ${next.label}` : 'Sin columna siguiente'}
                        className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-25 disabled:hover:bg-transparent"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </article>
                );
              })}
              {cards.length === 0 && <p className="text-xs text-slate-400 text-center py-4">Sin tarjetas</p>}
            </section>
          );
        })}
      </div>

      {editing && form && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={save} className="bg-white w-full max-w-xl rounded-xl p-6 space-y-3 shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-mcqc-dark">Servicio {editing.offer.offer_code}</h3>

            <div className="rounded-lg bg-slate-50 border p-3 text-sm space-y-0.5">
              <p className="font-semibold text-mcqc-dark">{clientName.get(editing.offer.client_id) || 'Cliente'}</p>
              <p className="text-xs text-slate-500">
                {editing.offer.company} · US$ {nf.format(editing.offer.subtotal_usd)} · C$ {nf.format(editing.offer.subtotal_nio)} · Oferta de {editing.offer.owner}
              </p>
              {editing.offer.description && <p className="text-xs text-slate-500">{editing.offer.description}</p>}
            </div>

            {formError && (
              <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{formError}</div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="op-status" className={label}>Columna</label>
                <select id="op-status" value={form.status} onChange={(e) => setField('status', e.target.value as OrderStatus)} className={`${input} bg-white`}>
                  {COLUMNS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="op-type" className={label}>Tipo de servicio</label>
                <select id="op-type" value={form.service_type} onChange={(e) => setField('service_type', e.target.value as ServiceType)} className={`${input} bg-white`}>
                  {(Object.keys(SERVICE_TYPES) as ServiceType[]).map((k) => <option key={k} value={k}>{SERVICE_TYPES[k]}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="op-assignee" className={label}>Responsable (auditor / consultor)</label>
                <select id="op-assignee" value={form.assignee} onChange={(e) => setField('assignee', e.target.value)} className={`${input} bg-white`}>
                  <option value="">Sin asignar</option>
                  {assigneeOptions.map((n) => (
                    <option key={n} value={n}>{activeOwners.includes(n) ? n : `${n} (inactivo)`}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="op-modality" className={label}>Modalidad</label>
                <select id="op-modality" value={form.modality} onChange={(e) => setField('modality', e.target.value as FormState['modality'])} className={`${input} bg-white`}>
                  <option value="">Sin definir</option>
                  <option value="presencial">Presencial</option>
                  <option value="virtual">Virtual / remota</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={label}>Fecha estimada</label>
                <DateInput value={form.estimated_date} onChange={(v) => setField('estimated_date', v)} className={input} />
              </div>
              <div>
                <label className={label}>{form.service_type === 'curso' ? 'Inicio del curso' : 'Inicio'}</label>
                <DateInput value={form.start_date} onChange={(v) => setField('start_date', v)} className={input} />
              </div>
              <div>
                <label className={label}>Fin de ejecución</label>
                <DateInput value={form.end_date} onChange={(v) => setField('end_date', v)} className={input} />
              </div>
              <div>
                <label className={label}>{dueLabel}</label>
                <DateInput value={form.report_due_date} onChange={(v) => setField('report_due_date', v)} className={input} />
                {form.end_date && (
                  <button
                    type="button"
                    onClick={() => setField('report_due_date', addBusinessDays(form.end_date, 5))}
                    className="mt-1 text-[11px] text-mcqc-petrol hover:underline"
                  >
                    Sugerir: fin + 5 días hábiles
                  </button>
                )}
              </div>
              <div>
                <label className={label}>Entrega real</label>
                <DateInput value={form.delivered_date} onChange={(v) => setField('delivered_date', v)} className={input} />
              </div>
              {form.service_type === 'curso' && (
                <div>
                  <label htmlFor="op-participants" className={label}>Participantes</label>
                  <input id="op-participants" inputMode="numeric" value={form.participants} onChange={(e) => setField('participants', e.target.value.replace(/\D/g, ''))} className={input} />
                </div>
              )}
            </div>

            <div>
              <label htmlFor="op-notes" className={label}>Notas</label>
              <textarea id="op-notes" rows={2} value={form.notes} onChange={(e) => setField('notes', e.target.value)} className={input} />
            </div>

            {(form.status === 'listo_facturar' || form.status === 'facturado') && (
              <p className="text-xs text-slate-400">
                {editing.invoice_id ? 'Tiene una factura vinculada.' : 'Aún sin factura vinculada: la conexión con Facturación viene en la siguiente etapa.'}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancelar</button>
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
