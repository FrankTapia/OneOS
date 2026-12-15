import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { addBusinessDays, daysUntil, fmtDate, todayISO, usd, nio } from '../lib/format';
import type { OfferOwner } from '../lib/settings';
import type { Company, ServiceItem } from '../lib/types';
import DateInput from './DateInput';
import Modal from './Modal';
import { Search, ChevronLeft, ChevronRight, CalendarDays, User } from 'lucide-react';

export interface OperationsClient {
  id: string;
  legal_name: string;
  trade_name: string | null;
}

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
  service_id: string | null;
  norms: string[] | null;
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
  '*, offer:offers(offer_code, client_id, company, subtotal_usd, subtotal_nio, description, owner, service_id, norms)';

const SERVICE_TYPES: Record<ServiceType, string> = {
  auditoria: 'Auditoría',
  proyecto: 'Proyecto',
  auditoria_interna: 'Auditoría interna',
  curso: 'Curso',
};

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

interface Fields {
  assignee: string;
  start_date: string;
  end_date: string;
  report_due_date: string;
  delivered_date: string;
}

function applyRules(status: OrderStatus, f: Fields): { fields: Fields; missing: string[] } {
  const fields = { ...f };
  const missing: string[] = [];
  if (status === 'programado' || status === 'en_ejecucion') {
    if (!fields.assignee) missing.push('responsable');
    if (!fields.start_date) missing.push('fecha de inicio');
    else if (!fields.end_date) fields.end_date = fields.start_date;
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

const LIGHT_TEXT: Record<Light['kind'], string> = {
  ok: 'text-emerald-700',
  soon: 'text-amber-700',
  late: 'text-rose-700 font-semibold',
};

function dateLine(o: Order): string {
  switch (o.status) {
    case 'por_programar':
      return o.estimated_date ? `Estimada: ${fmtDate(o.estimated_date)}` : 'Sin fecha todavía';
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
  services: ServiceItem[];
}

export default function Operations({ clients, owners, services }: OperationsProps) {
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
        subtotal_usd: Number(row.offer?.subtotal_usd || 0),
        subtotal_nio: Number(row.offer?.subtotal_nio || 0),
      },
    } as Order;
  }

  const clientName = useMemo(() => {
    const map = new Map<string, string>();
    clients.forEach((c) => map.set(c.id, c.trade_name || c.legal_name));
    return map;
  }, [clients]);

  const serviceName = useMemo(() => new Map(services.map((s) => [s.id, s.name])), [services]);

  const columns = showInvoiced ? COLUMNS : COLUMNS.filter((c) => c.id !== 'facturado');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (companyFilter && o.offer.company !== companyFilter) return false;
      if (typeFilter && o.service_type !== typeFilter) return false;
      if (assigneeFilter && o.assignee !== assigneeFilter) return false;
      if (q) {
        const svc = o.offer.service_id ? serviceName.get(o.offer.service_id) || '' : '';
        const hay = `${clientName.get(o.offer.client_id) || ''} ${o.offer.offer_code} ${o.offer.description || ''} ${svc} ${(o.offer.norms || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [orders, search, companyFilter, typeFilter, assigneeFilter, clientName, serviceName]);

  const assigneeNames = Array.from(
    new Set([...owners.map((o) => o.name), ...orders.map((o) => o.assignee || '').filter(Boolean)])
  ).sort((a, b) => a.localeCompare(b));

  const activeOrders = orders.filter((o) => o.status !== 'facturado');
  const lateCount = activeOrders.filter((o) => lightOf(o)?.kind === 'late').length;
  const soonCount = activeOrders.filter((o) => lightOf(o)?.kind === 'soon').length;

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

  if (loading) return <p className="text-sm text-slate-500">Cargando proyectos...</p>;

  const inputCls = 'w-full px-3 py-2 text-sm border border-slate-200 rounded-lg';
  const labelCls = 'block text-xs font-medium text-slate-700 mb-1';
  const dueLabel =
    form?.service_type === 'curso' ? 'Tope de certificados' : form?.service_type === 'proyecto' ? 'Tope del entregable' : 'Tope del informe';
  const activeOwners = owners.filter((o) => o.active).map((o) => o.name);
  const assigneeOptions = form?.assignee && !activeOwners.includes(form.assignee) ? [...activeOwners, form.assignee] : activeOwners;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-mcqc-dark">Proyectos</h1>
        <p className="text-sm text-slate-500">
          Seguimiento desde la oferta aprobada hasta la factura. Arrastra tarjetas o usa las flechas.
        </p>
      </div>

      {pageError && (
        <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg flex justify-between gap-3">
          <span>{pageError}</span>
          <button type="button" onClick={() => setPageError(null)} className="underline text-xs shrink-0">Cerrar</button>
        </div>
      )}

      <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600 tabular-nums">
        <span>{activeOrders.length} en curso</span>
        <span className={lateCount ? 'text-rose-700 font-semibold' : ''}>{lateCount} atrasadas</span>
        <span className={soonCount ? 'text-amber-700 font-semibold' : ''}>{soonCount} por vencer</span>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[12rem] bg-white rounded-xl border border-slate-200">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cliente, código o descripción..."
            className="w-full pl-10 pr-4 py-2 text-sm rounded-xl focus:outline-none"
          />
        </div>
        <select value={companyFilter} onChange={(e) => setCompanyFilter(e.target.value as '' | Company)} className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
          <option value="">QC y MC</option>
          <option value="QC">QC</option>
          <option value="MC">MC</option>
        </select>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as '' | ServiceType)} className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
          <option value="">Todos los servicios</option>
          {(Object.keys(SERVICE_TYPES) as ServiceType[]).map((k) => <option key={k} value={k}>{SERVICE_TYPES[k]}</option>)}
        </select>
        <select value={assigneeFilter} onChange={(e) => setAssigneeFilter(e.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
          <option value="">Todos los responsables</option>
          {assigneeNames.map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
        <label className="inline-flex items-center gap-2 text-sm text-slate-600 px-1">
          <input type="checkbox" checked={showInvoiced} onChange={(e) => setShowInvoiced(e.target.checked)} /> Mostrar facturados
        </label>
      </div>

      <div className="flex gap-3 overflow-x-auto pb-3 items-start">
        {columns.map((col, colIndex) => {
          const cards = filtered.filter((o) => o.status === col.id);
          const prev = columns[colIndex - 1];
          const next = columns[colIndex + 1];
          return (
            <section
              key={col.id}
              aria-label={col.label}
              onDragOver={(e) => {
                if (dragId) {
                  e.preventDefault();
                  setOverCol(col.id);
                }
              }}
              onDragLeave={() => setOverCol((c) => (c === col.id ? null : c))}
              onDrop={(e) => {
                e.preventDefault();
                const order = orders.find((o) => o.id === dragId);
                setDragId(null);
                setOverCol(null);
                if (order) requestMove(order, col.id);
              }}
              className={`w-72 shrink-0 rounded-xl border p-2.5 space-y-2.5 ${
                overCol === col.id ? 'bg-teal-50 border-teal-300' : 'bg-slate-100/80 border-slate-200'
              }`}
            >
              <div className="px-1">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-mcqc-dark">{col.label}</h2>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">{cards.length}</span>
                </div>
                <p className="text-[11px] text-slate-400">{col.hint}</p>
              </div>

              {cards.map((o) => {
                const light = lightOf(o);
                return (
                  <article
                    key={o.id}
                    draggable
                    onDragStart={() => setDragId(o.id)}
                    onDragEnd={() => {
                      setDragId(null);
                      setOverCol(null);
                    }}
                    onClick={() => openEdit(o)}
                    className="bg-white rounded-lg border border-slate-200 p-3 space-y-2 cursor-pointer hover:border-mcqc-petrol/40 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-semibold text-mcqc-dark">
                        {o.offer.offer_code} <span className="text-slate-400 font-sans font-normal">· {o.offer.company}</span>
                      </span>
                      {light && <span className={LIGHT_TEXT[light.kind]}>{light.text}</span>}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-mcqc-dark truncate">{clientName.get(o.offer.client_id) || 'Cliente'}</p>
                      <p className="text-xs text-slate-500">{SERVICE_TYPES[o.service_type]}</p>
                      {o.offer.service_id && (
                        <p className="text-xs font-medium text-mcqc-petrol">
                          {serviceName.get(o.offer.service_id)}
                          {o.offer.norms && o.offer.norms.length > 0 && <span className="font-normal text-slate-500"> · {o.offer.norms.join(', ')}</span>}
                        </p>
                      )}
                      {o.offer.description && <p className="text-xs text-slate-500 line-clamp-2 mt-1">{o.offer.description}</p>}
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
                        className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-25"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={!next}
                        onClick={() => next && requestMove(o, next.id)}
                        title={next ? `Mover a ${next.label}` : undefined}
                        className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-25"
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

      <Modal open={editing !== null && form !== null} onClose={() => setEditing(null)} title={editing ? `Proyecto ${editing.offer.offer_code}` : 'Proyecto'} maxWidth="xl">
        {editing && form && (
          <form onSubmit={save} className="space-y-3">
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-sm space-y-0.5">
              <p className="font-semibold text-mcqc-dark">{clientName.get(editing.offer.client_id) || 'Cliente'}</p>
              <p className="text-xs text-slate-500 font-mono tabular-nums">
                {editing.offer.company} · {usd(editing.offer.subtotal_usd)} · {nio(editing.offer.subtotal_nio)} · {editing.offer.owner}
              </p>
              {editing.offer.service_id && (
                <p className="text-xs font-medium text-mcqc-petrol">
                  {serviceName.get(editing.offer.service_id)}
                  {editing.offer.norms && editing.offer.norms.length > 0 && <span className="font-normal text-slate-500"> · {editing.offer.norms.join(', ')}</span>}
                </p>
              )}
              {editing.offer.description && <p className="text-xs text-slate-500">{editing.offer.description}</p>}
            </div>

            {formError && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{formError}</div>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Columna</label>
                <select value={form.status} onChange={(e) => setField('status', e.target.value as OrderStatus)} className={`${inputCls} bg-white`}>
                  {COLUMNS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Tipo de servicio</label>
                <select value={form.service_type} onChange={(e) => setField('service_type', e.target.value as ServiceType)} className={`${inputCls} bg-white`}>
                  {(Object.keys(SERVICE_TYPES) as ServiceType[]).map((k) => <option key={k} value={k}>{SERVICE_TYPES[k]}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Responsable</label>
                <select value={form.assignee} onChange={(e) => setField('assignee', e.target.value)} className={`${inputCls} bg-white`}>
                  <option value="">Sin asignar</option>
                  {assigneeOptions.map((n) => (
                    <option key={n} value={n}>{activeOwners.includes(n) ? n : `${n} (inactivo)`}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Modalidad</label>
                <select value={form.modality} onChange={(e) => setField('modality', e.target.value as FormState['modality'])} className={`${inputCls} bg-white`}>
                  <option value="">Sin definir</option>
                  <option value="presencial">Presencial</option>
                  <option value="virtual">Virtual / remota</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className={labelCls}>Fecha estimada</label>
                <DateInput value={form.estimated_date} onChange={(v) => setField('estimated_date', v)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>{form.service_type === 'curso' ? 'Inicio del curso' : 'Inicio'}</label>
                <DateInput value={form.start_date} onChange={(v) => setField('start_date', v)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Fin de ejecución</label>
                <DateInput value={form.end_date} onChange={(v) => setField('end_date', v)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>{dueLabel}</label>
                <DateInput value={form.report_due_date} onChange={(v) => setField('report_due_date', v)} className={inputCls} />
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
                <label className={labelCls}>Entrega real</label>
                <DateInput value={form.delivered_date} onChange={(v) => setField('delivered_date', v)} className={inputCls} />
              </div>
              {form.service_type === 'curso' && (
                <div>
                  <label className={labelCls}>Participantes</label>
                  <input
                    inputMode="numeric"
                    value={form.participants}
                    onChange={(e) => setField('participants', e.target.value.replace(/\D/g, ''))}
                    className={inputCls}
                  />
                </div>
              )}
            </div>

            <div>
              <label className={labelCls}>Notas</label>
              <textarea rows={2} value={form.notes} onChange={(e) => setField('notes', e.target.value)} className={inputCls} />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancelar</button>
              <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg disabled:opacity-60">
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
