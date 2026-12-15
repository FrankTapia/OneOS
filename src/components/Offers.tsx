import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { supabase } from '../lib/supabase';
import { fmtDate, nio, nioToUsd, todayISO, usd, usdToNio } from '../lib/format';
import { RUC_RE, WA_RE, COUNTRIES, formatRucInput, normalizeWhatsapp, validateRuc } from '../lib/validators';
import type { AppSettings, OfferOwner } from '../lib/settings';
import { clearOtherPrimaries, findDuplicateContactMessage } from '../lib/contacts';
import type { Company, ServiceItem } from '../lib/types';
import DateInput from './DateInput';
import AmountInput, { type Currency } from './AmountInput';
import Modal from './Modal';
import { Plus, Search, Pencil, ExternalLink, UserPlus, Building2, Check } from 'lucide-react';

type OfferStatus = 'pendiente' | 'en_revision' | 'enviada';
type Stage = 'seguimiento' | 'negociacion' | 'aprobado' | 'perdido';

export interface OfferClient {
  id: string;
  legal_name: string;
  trade_name: string | null;
  country?: string;
  ruc: string;
}

interface ContactOption {
  id: string;
  full_name: string;
  department: string;
  is_primary: boolean;
  status: string;
}

interface Offer {
  id: string;
  client_id: string;
  contact_id: string | null;
  service_id: string | null;
  company: Company;
  status: OfferStatus;
  offer_code: string;
  prepared_date: string;
  exchange_rate: number;
  subtotal_usd: number;
  subtotal_nio: number;
  stage: Stage;
  description: string | null;
  owner: string;
  drive_url: string | null;
  observations: string | null;
}

const OFFER_STATUS: Record<OfferStatus, string> = {
  pendiente: 'Pendiente',
  en_revision: 'En revisión',
  enviada: 'Enviada',
};

const STAGES: Record<Stage, string> = {
  seguimiento: 'Seguimiento',
  negociacion: 'Negociación',
  aprobado: 'Aprobado',
  perdido: 'Perdido',
};

const STAGE_TEXT: Record<Stage, string> = {
  seguimiento: 'text-sky-700',
  negociacion: 'text-amber-700',
  aprobado: 'text-emerald-700',
  perdido: 'text-slate-400',
};

const OFFER_CODE_PREFIX = 'OTF_';

function yearOf(dateISO: string): number | null {
  const y = Number(dateISO.slice(0, 4));
  return /^\d{4}-\d{2}-\d{2}$/.test(dateISO) && y >= 2000 && y <= 2099 ? y : null;
}

function nextOfferCode(existing: string[], year: number): string | null {
  const yy = String(year % 100).padStart(2, '0');
  const re = new RegExp(`^${OFFER_CODE_PREFIX}${yy}(\\d{3})$`, 'i');
  let max = 0;
  for (const code of existing) {
    const m = re.exec(code.trim());
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max >= 999 ? null : `${OFFER_CODE_PREFIX}${yy}${String(max + 1).padStart(3, '0')}`;
}

interface FormState {
  client_id: string;
  contact_id: string;
  service_id: string;
  company: Company;
  status: OfferStatus;
  offer_code: string;
  prepared_date: string;
  subtotal: string;
  currency: Currency;
  stage: Stage;
  description: string;
  owner: string;
  drive_url: string;
  observations: string;
}

const emptyForm = (): FormState => ({
  client_id: '',
  contact_id: '',
  service_id: '',
  company: 'QC',
  status: 'pendiente',
  offer_code: '',
  prepared_date: todayISO(),
  subtotal: '',
  currency: 'USD',
  stage: 'seguimiento',
  description: '',
  owner: '',
  drive_url: '',
  observations: '',
});

const noEnter = (e: KeyboardEvent<HTMLElement>) => {
  if (e.key === 'Enter') e.preventDefault();
};

export interface OfferDraftRequest {
  token: number;
  clientId?: string;
  serviceId?: string;
  description?: string;
}

interface OffersProps {
  clients: OfferClient[];
  settings: AppSettings;
  owners: OfferOwner[];
  services: ServiceItem[];
  departments: Record<string, string>;
  draftRequest?: OfferDraftRequest | null;
  onDataChanged: () => void;
  onServicesChanged: () => Promise<void>;
  onOpenOperations: () => void;
}

export default function Offers({
  clients,
  settings,
  owners,
  services,
  departments,
  draftRequest,
  onDataChanged,
  onServicesChanged,
  onOpenOperations,
}: OffersProps) {
  const currentRate = settings.exchangeRate;
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [wonCode, setWonCode] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<'' | Stage>('');
  const [companyFilter, setCompanyFilter] = useState<'' | Company>('');
  const [ownerFilter, setOwnerFilter] = useState('');

  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Offer | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [suggestedCode, setSuggestedCode] = useState<string | null>(null);
  const codeEdited = useRef(false);
  const suggestSeq = useRef(0);

  const [contactName, setContactName] = useState<Map<string, string>>(new Map());
  const [clientContacts, setClientContacts] = useState<ContactOption[]>([]);

  // Alta rápida de cliente / contacto / servicio
  const [clientPanel, setClientPanel] = useState(false);
  const [ncLegal, setNcLegal] = useState('');
  const [ncTrade, setNcTrade] = useState('');
  const [ncCountry, setNcCountry] = useState('NI');
  const [ncRuc, setNcRuc] = useState('');

  const [contactPanel, setContactPanel] = useState(false);
  const [nkFirst, setNkFirst] = useState('');
  const [nkLast, setNkLast] = useState('');
  const [nkDept, setNkDept] = useState('administracion');
  const [nkEmail, setNkEmail] = useState('');
  const [nkWhatsapp, setNkWhatsapp] = useState('');

  const [servicePanel, setServicePanel] = useState(false);
  const [nsName, setNsName] = useState('');

  const [miniError, setMiniError] = useState<string | null>(null);
  const [miniSaving, setMiniSaving] = useState(false);

  const clientName = useMemo(() => new Map(clients.map((c) => [c.id, c.legal_name])), [clients]);
  const serviceName = useMemo(() => new Map(services.map((s) => [s.id, s.name])), [services]);

  useEffect(() => {
    loadOffers();
  }, []);

  // Responder a solicitud externa (Botón "Nueva Oferta" del header o conversión desde Prospectos)
  useEffect(() => {
    if (!draftRequest) return;
    openForm();
    if (draftRequest.clientId || draftRequest.serviceId || draftRequest.description) {
      setForm((f) => ({
        ...f,
        client_id: draftRequest.clientId || f.client_id,
        service_id: draftRequest.serviceId || f.service_id,
        description: draftRequest.description || f.description,
      }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftRequest?.token]);

  useEffect(() => {
    if (!modal || !form.client_id) {
      setClientContacts([]);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from('client_contacts')
        .select('id, full_name, department, is_primary, status')
        .eq('client_id', form.client_id)
        .order('is_primary', { ascending: false })
        .order('first_name');
      if (cancelled) return;
      const list = (data || []) as ContactOption[];
      setClientContacts(list);
      const principal = list.find((c) => c.is_primary && c.status === 'active');
      setForm((f) =>
        f.contact_id && list.some((c) => c.id === f.contact_id) ? f : { ...f, contact_id: principal?.id || '' }
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [modal, form.client_id]);

  async function loadOffers() {
    const { data, error } = await supabase
      .from('offers')
      .select('*')
      .order('prepared_date', { ascending: false })
      .order('created_at', { ascending: false });
    if (error) setPageError(error.message);
    else {
      setPageError(null);
      setOffers(
        (data || []).map((o: any) => ({
          ...o,
          subtotal_nio: Number(o.subtotal_nio),
          exchange_rate: Number(o.exchange_rate),
          subtotal_usd: Number(o.subtotal_usd),
        })) as Offer[]
      );
    }
    const { data: cs } = await supabase.from('client_contacts').select('id, full_name');
    setContactName(new Map<string, string>((cs || []).map((c: any) => [c.id, c.full_name])));
    setLoading(false);
  }

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function loadSuggestion(dateISO: string) {
    const year = yearOf(dateISO);
    if (year === null) return;
    const seq = ++suggestSeq.current;
    const yy = String(year % 100).padStart(2, '0');
    const { data, error } = await supabase
      .from('offers')
      .select('offer_code')
      .ilike('offer_code', `${OFFER_CODE_PREFIX}${yy}%`);
    if (seq !== suggestSeq.current) return;
    const codes = error ? offers.map((o) => o.offer_code) : (data || []).map((o: any) => o.offer_code as string);
    const code = nextOfferCode(codes, year);
    setSuggestedCode(code);
    if (code && !codeEdited.current) setForm((f) => ({ ...f, offer_code: code }));
  }

  function openForm(offer?: Offer) {
    suggestSeq.current++;
    codeEdited.current = false;
    setSuggestedCode(null);
    setFormError(null);
    setMiniError(null);
    setClientPanel(false);
    setContactPanel(false);
    setServicePanel(false);
    setEditing(offer || null);
    setForm(
      offer
        ? {
            client_id: offer.client_id,
            contact_id: offer.contact_id || '',
            service_id: offer.service_id || '',
            company: offer.company,
            status: offer.status,
            offer_code: offer.offer_code,
            prepared_date: offer.prepared_date,
            subtotal: String(offer.subtotal_usd),
            currency: 'USD',
            stage: offer.stage,
            description: offer.description || '',
            owner: offer.owner,
            drive_url: offer.drive_url || '',
            observations: offer.observations || '',
          }
        : emptyForm()
    );
    setModal(true);
    if (!offer) loadSuggestion(todayISO());
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const code = form.offer_code.trim();
    const subtotal = Number(form.subtotal);
    const link = form.drive_url.trim();
    if (!form.client_id) return setFormError('Selecciona el cliente.');
    if (!form.contact_id) return setFormError('Selecciona el contacto de la oferta (o agrega uno nuevo).');
    if (!form.owner) return setFormError('Selecciona el responsable.');
    if (!code) return setFormError('Escribe el código de oferta.');
    if (form.subtotal === '' || !Number.isFinite(subtotal) || subtotal < 0) {
      return setFormError(`El monto debe ser mayor o igual a 0.`);
    }
    if (link && !/^https?:\/\//i.test(link)) {
      return setFormError('El link de la oferta debe empezar con http:// o https://');
    }
    const dup = offers.find((o) => o.offer_code.toLowerCase() === code.toLowerCase() && o.id !== editing?.id);
    if (dup) {
      return setFormError(`El código ${dup.offer_code} ya existe (${clientName.get(dup.client_id) || 'otro cliente'}).`);
    }

    const rate = editing ? editing.exchange_rate : currentRate;
    const subtotalUsd = form.currency === 'USD' ? Math.round(subtotal * 100) / 100 : nioToUsd(subtotal, rate);
    const fallbackDesc = form.service_id ? serviceName.get(form.service_id) || '' : '';
    const payload = {
      client_id: form.client_id,
      contact_id: form.contact_id,
      service_id: form.service_id || null,
      company: form.company,
      status: form.status,
      offer_code: code,
      prepared_date: form.prepared_date,
      subtotal_usd: subtotalUsd,
      exchange_rate: rate,
      stage: form.stage,
      description: form.description.trim() || fallbackDesc || null,
      owner: form.owner,
      drive_url: link || null,
      observations: form.observations.trim() || null,
    };

    setSaving(true);
    const { error } = editing
      ? await supabase.from('offers').update(payload).eq('id', editing.id)
      : await supabase.from('offers').insert(payload);
    setSaving(false);

    if (error) {
      return setFormError(error.code === '23505' ? 'Ese código de oferta ya existe.' : error.message);
    }

    setModal(false);
    setWonCode(payload.stage === 'aprobado' && editing?.stage !== 'aprobado' ? code : null);
    await loadOffers();
  }

  async function saveNewClient() {
    setMiniError(null);
    const legal = ncLegal.trim();
    const ruc = ncRuc.trim().toUpperCase();
    if (!legal) return setMiniError('Escribe la razón social.');
    const rucMsg = validateRuc(ruc, ncCountry);
    if (rucMsg) return setMiniError(rucMsg);
    const existing = clients.find((c) => c.ruc === ruc);
    if (existing) return setMiniError(`Ese RUC ya existe para "${existing.legal_name}". Selecciónalo en la lista.`);

    setMiniSaving(true);
    const { data, error } = await supabase
      .from('clients')
      .insert({ legal_name: legal, trade_name: ncTrade.trim() || null, country: ncCountry, ruc })
      .select('id')
      .single();
    setMiniSaving(false);
    if (error || !data) {
      return setMiniError(error?.code === '23505' ? 'Ese RUC ya está registrado.' : error?.message || 'Error al crear cliente.');
    }
    onDataChanged();
    setForm((f) => ({ ...f, client_id: data.id, contact_id: '' }));
    setClientPanel(false);
    setNcLegal('');
    setNcTrade('');
    setNcRuc('');
    setContactPanel(true);
  }

  async function saveNewContact() {
    setMiniError(null);
    const first = nkFirst.trim();
    const last = nkLast.trim();
    const mail = nkEmail.trim();
    const wa = normalizeWhatsapp(nkWhatsapp);
    if (!first || !last) return setMiniError('Escribe nombre y apellido.');
    if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return setMiniError('El correo no es válido.');
    if (wa && !WA_RE.test(wa)) return setMiniError('WhatsApp inválido (+50588758899).');

    setMiniSaving(true);
    const dupMsg = await findDuplicateContactMessage({ email: mail, whatsapp: wa });
    if (dupMsg) {
      setMiniSaving(false);
      return setMiniError(dupMsg);
    }

    const makePrimary = clientContacts.length === 0;
    if (makePrimary) {
      const clearErr = await clearOtherPrimaries(form.client_id);
      if (clearErr) {
        setMiniSaving(false);
        return setMiniError(clearErr);
      }
    }

    const { data, error } = await supabase
      .from('client_contacts')
      .insert({
        client_id: form.client_id,
        first_name: first,
        last_name: last,
        department: nkDept,
        email: mail.toLowerCase() || null,
        whatsapp: wa || null,
        is_primary: makePrimary,
        status: 'active',
      })
      .select('id, full_name, department, is_primary, status')
      .single();
    setMiniSaving(false);
    if (error || !data) return setMiniError(error?.message || 'No se pudo crear el contacto.');

    setClientContacts((list) => [...list, data as ContactOption]);
    setContactName((m) => new Map(m).set(data.id, data.full_name));
    setField('contact_id', data.id);
    onDataChanged();
    setContactPanel(false);
    setNkFirst('');
    setNkLast('');
    setNkEmail('');
    setNkWhatsapp('');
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
    setForm((f) => ({
      ...f,
      service_id: data.id,
      description: f.description || data.name,
    }));
    setServicePanel(false);
    setNsName('');
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return offers.filter((o) => {
      if (stageFilter && o.stage !== stageFilter) return false;
      if (companyFilter && o.company !== companyFilter) return false;
      if (ownerFilter && o.owner !== ownerFilter) return false;
      if (!q) return true;
      return (
        o.offer_code.toLowerCase().includes(q) ||
        (o.contact_id ? contactName.get(o.contact_id) || '' : '').toLowerCase().includes(q) ||
        (clientName.get(o.client_id) || '').toLowerCase().includes(q) ||
        (o.service_id ? serviceName.get(o.service_id) || '' : '').toLowerCase().includes(q) ||
        (o.description || '').toLowerCase().includes(q)
      );
    });
  }, [offers, search, stageFilter, companyFilter, ownerFilter, clientName, contactName, serviceName]);

  const totalNio = filtered.reduce((sum, o) => sum + o.subtotal_nio, 0);
  const totalUsd = filtered.reduce((sum, o) => sum + o.subtotal_usd, 0);
  const previewRate = editing?.exchange_rate ?? currentRate;

  const ownerFilterNames = Array.from(new Set([...owners.map((o) => o.name), ...offers.map((o) => o.owner)])).sort((a, b) =>
    a.localeCompare(b)
  );
  const activeOwnerNames = owners.filter((o) => o.active).map((o) => o.name);
  const formOwnerNames =
    form.owner && !activeOwnerNames.includes(form.owner) ? [...activeOwnerNames, form.owner] : activeOwnerNames;

  const activeServices = services.filter((s) => s.active || s.id === form.service_id);

  const typedAmount = Number(form.subtotal);
  const amountOk = form.subtotal !== '' && Number.isFinite(typedAmount) && typedAmount >= 0;
  const previewUsd = !amountOk ? 0 : form.currency === 'USD' ? typedAmount : nioToUsd(typedAmount, previewRate);
  const previewNio = usdToNio(previewUsd, previewRate);
  const contactOptions = clientContacts.filter((c) => c.status === 'active' || c.id === form.contact_id);

  if (loading) return <p className="text-sm text-slate-500">Cargando ofertas...</p>;

  const inputCls = 'w-full px-3 py-2 text-sm border border-slate-200 rounded-lg';

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-mcqc-dark">Seguimiento de Ofertas</h1>
          <p className="text-sm text-slate-500">
            Tipo de cambio vigente: C$ {currentRate} por US$ 1 · servicios normalizados desde catálogo.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openForm()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark self-start whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" /> Nueva Oferta
        </button>
      </div>

      {pageError && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{pageError}</div>}

      {wonCode && (
        <div className="p-3 text-sm bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg flex flex-wrap items-center justify-between gap-2">
          <span>La oferta {wonCode} quedó aprobada y ya tiene su tarjeta en Proyectos.</span>
          <span className="flex gap-3 text-xs">
            <button type="button" onClick={onOpenOperations} className="font-semibold underline">Ir a Proyectos</button>
            <button type="button" onClick={() => setWonCode(null)} className="underline">Cerrar</button>
          </span>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(Object.keys(STAGES) as Stage[]).map((s) => {
          const list = offers.filter((o) => o.stage === s);
          const total = list.reduce((sum, o) => sum + o.subtotal_usd, 0);
          const active = stageFilter === s;
          return (
            <button
              key={s}
              type="button"
              onClick={() => setStageFilter(active ? '' : s)}
              className={`text-left bg-white p-3.5 rounded-xl border transition-all ${
                active ? 'border-mcqc-petrol ring-1 ring-mcqc-petrol' : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <p className={`text-xs font-semibold ${STAGE_TEXT[s]}`}>{STAGES[s]}</p>
              <p className="text-2xl font-bold text-mcqc-dark mt-1 tabular-nums">{list.length}</p>
              <p className="text-xs text-slate-500 font-mono tabular-nums">{usd(total)}</p>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col lg:flex-row gap-2">
        <div className="relative flex-1 bg-white rounded-xl border border-slate-200">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por código, cliente, servicio o descripción..."
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl focus:outline-none"
          />
        </div>
        <select value={companyFilter} onChange={(e) => setCompanyFilter(e.target.value as '' | Company)} className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
          <option value="">Todas las empresas</option>
          <option value="QC">QC</option>
          <option value="MC">MC</option>
        </select>
        <select value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)} className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white">
          <option value="">Todos los responsables</option>
          {ownerFilterNames.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      </div>

      <p className="text-xs text-slate-500 font-mono tabular-nums">
        {filtered.length} oferta{filtered.length === 1 ? '' : 's'} · Total {usd(totalUsd)} ≈ {nio(totalNio)}
        {(stageFilter || companyFilter || ownerFilter || search) && (
          <button
            type="button"
            onClick={() => {
              setStageFilter('');
              setCompanyFilter('');
              setOwnerFilter('');
              setSearch('');
            }}
            className="ml-2 underline text-mcqc-petrol font-sans"
          >
            Quitar filtros
          </button>
        )}
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((o) => (
          <div key={o.id} className="bg-white p-4 rounded-xl border border-slate-200 space-y-2">
            <div className="flex justify-between items-start gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-mcqc-dark">
                  <span className="font-mono">{o.offer_code}</span>
                  <span className="text-slate-400 font-normal"> · {o.company}</span>
                </p>
                <p className="text-sm text-slate-700 truncate">{clientName.get(o.client_id) || 'Cliente'}</p>
              </div>
              <button type="button" onClick={() => openForm(o)} className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg" title="Editar">
                <Pencil className="w-4 h-4" />
              </button>
            </div>

            {o.service_id && (
              <p className="text-xs font-medium text-mcqc-petrol">{serviceName.get(o.service_id)}</p>
            )}
            {o.description && <p className="text-sm text-slate-600">{o.description}</p>}

            <div className="text-xs text-slate-500 flex flex-wrap gap-x-2 gap-y-1">
              <span className={`font-semibold ${STAGE_TEXT[o.stage]}`}>{STAGES[o.stage]}</span>
              <span>· {OFFER_STATUS[o.status]}</span>
              <span>· {fmtDate(o.prepared_date)}</span>
              <span>· {o.owner}</span>
              {o.contact_id && contactName.get(o.contact_id) && <span>· {contactName.get(o.contact_id)}</span>}
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 text-sm">
              <p className="font-semibold text-mcqc-dark font-mono tabular-nums">
                {usd(o.subtotal_usd)} <span className="text-xs font-normal text-slate-500">({nio(o.subtotal_nio)})</span>
              </p>
              {o.drive_url && (
                <a
                  href={o.drive_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-mcqc-petrol hover:underline"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Documento
                </a>
              )}
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="text-sm text-slate-500 col-span-full bg-white p-8 rounded-xl border border-slate-200 text-center">
            No hay ofertas con esos filtros.
          </p>
        )}
      </div>

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Editar Oferta' : 'Nueva Oferta'} maxWidth="lg">
        <form onSubmit={save} className="space-y-3">
          {formError && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{formError}</div>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-slate-700">Cliente *</span>
                <button
                  type="button"
                  onClick={() => {
                    setMiniError(null);
                    setContactPanel(false);
                    setServicePanel(false);
                    setClientPanel((v) => !v);
                  }}
                  className="inline-flex items-center gap-1 text-xs text-mcqc-petrol hover:underline"
                >
                  <Building2 className="w-3 h-3" /> {clientPanel ? 'Cancelar' : '+ Nuevo cliente'}
                </button>
              </div>
              <select
                required
                value={form.client_id}
                onChange={(e) => setForm((f) => ({ ...f, client_id: e.target.value, contact_id: '' }))}
                className={`${inputCls} bg-white`}
              >
                <option value="">Selecciona cliente...</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.legal_name}</option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-slate-700">Contacto *</span>
                {form.client_id && (
                  <button
                    type="button"
                    onClick={() => {
                      setMiniError(null);
                      setClientPanel(false);
                      setServicePanel(false);
                      setContactPanel((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 text-xs text-mcqc-petrol hover:underline"
                  >
                    <UserPlus className="w-3 h-3" /> {contactPanel ? 'Cancelar' : '+ Nuevo contacto'}
                  </button>
                )}
              </div>
              <select
                required
                disabled={!form.client_id}
                value={form.contact_id}
                onChange={(e) => setField('contact_id', e.target.value)}
                className={`${inputCls} bg-white disabled:bg-slate-50`}
              >
                <option value="">{form.client_id ? 'Selecciona contacto...' : 'Elige primero un cliente'}</option>
                {contactOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name} ({departments[c.department] || c.department}){c.is_primary ? ' ★' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {clientPanel && (
            <div onKeyDown={noEnter} className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
              <p className="text-xs font-semibold text-mcqc-dark">Alta rápida de cliente</p>
              {miniError && <p className="text-xs text-rose-700">{miniError}</p>}
              <input placeholder="Razón social *" value={ncLegal} onChange={(e) => setNcLegal(e.target.value)} className={inputCls} />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={ncCountry}
                  onChange={(e) => {
                    const next = e.target.value;
                    setNcCountry(next);
                    if (next === 'NI') setNcRuc((p) => formatRucInput(p, 'NI'));
                  }}
                  className={`${inputCls} bg-white`}
                >
                  {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
                </select>
                <input
                  placeholder={ncCountry === 'NI' ? 'RUC (14 chars) *' : 'RUC / ID fiscal *'}
                  value={ncRuc}
                  maxLength={ncCountry === 'NI' ? 14 : 40}
                  onChange={(e) => setNcRuc(formatRucInput(e.target.value, ncCountry))}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <input placeholder="Nombre comercial" value={ncTrade} onChange={(e) => setNcTrade(e.target.value)} className={inputCls} />
              <div className="flex justify-end">
                <button type="button" disabled={miniSaving} onClick={saveNewClient} className="px-3 py-1.5 text-xs font-medium bg-mcqc-petrol text-white rounded-lg">
                  {miniSaving ? 'Guardando...' : 'Crear cliente'}
                </button>
              </div>
            </div>
          )}

          {contactPanel && (
            <div onKeyDown={noEnter} className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
              <p className="text-xs font-semibold text-mcqc-dark">Alta rápida de contacto</p>
              {miniError && <p className="text-xs text-rose-700">{miniError}</p>}
              <div className="grid grid-cols-2 gap-2">
                <input placeholder="Nombre *" value={nkFirst} onChange={(e) => setNkFirst(e.target.value)} className={inputCls} />
                <input placeholder="Apellido *" value={nkLast} onChange={(e) => setNkLast(e.target.value)} className={inputCls} />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <select value={nkDept} onChange={(e) => setNkDept(e.target.value)} className={`${inputCls} bg-white`}>
                  {Object.entries(departments).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <input placeholder="Correo" value={nkEmail} onChange={(e) => setNkEmail(e.target.value)} className={inputCls} />
                <input placeholder="WhatsApp" value={nkWhatsapp} onChange={(e) => setNkWhatsapp(e.target.value)} className={inputCls} />
              </div>
              <div className="flex justify-end">
                <button type="button" disabled={miniSaving} onClick={saveNewContact} className="px-3 py-1.5 text-xs font-medium bg-mcqc-petrol text-white rounded-lg">
                  {miniSaving ? 'Guardando...' : 'Crear contacto'}
                </button>
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-medium text-slate-700">Producto / Servicio (catálogo)</span>
              <button
                type="button"
                onClick={() => {
                  setMiniError(null);
                  setClientPanel(false);
                  setContactPanel(false);
                  setServicePanel((v) => !v);
                }}
                className="text-xs text-mcqc-petrol hover:underline"
              >
                {servicePanel ? 'Cancelar' : '+ Agregar al catálogo'}
              </button>
            </div>
            <select
              value={form.service_id}
              onChange={(e) => {
                const id = e.target.value;
                setForm((f) => ({
                  ...f,
                  service_id: id,
                  description: f.description || (id ? serviceName.get(id) || '' : ''),
                }));
              }}
              className={`${inputCls} bg-white`}
            >
              <option value="">— Selecciona un servicio del catálogo —</option>
              {activeServices.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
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

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Empresa</label>
              <select value={form.company} onChange={(e) => setField('company', e.target.value as Company)} className={`${inputCls} bg-white`}>
                <option value="QC">QC</option>
                <option value="MC">MC</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Código *</label>
              <input
                required
                placeholder={suggestedCode || 'OTF_26001'}
                value={form.offer_code}
                onChange={(e) => {
                  codeEdited.current = true;
                  setField('offer_code', e.target.value);
                }}
                className={`${inputCls} font-mono`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Fecha *</label>
              <DateInput
                required
                value={form.prepared_date}
                onChange={(iso) => {
                  setField('prepared_date', iso);
                  if (!editing) loadSuggestion(iso);
                }}
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Responsable *</label>
              <select required value={form.owner} onChange={(e) => setField('owner', e.target.value)} className={`${inputCls} bg-white`}>
                <option value="">Selecciona...</option>
                {formOwnerNames.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Estado</label>
              <select value={form.status} onChange={(e) => setField('status', e.target.value as OfferStatus)} className={`${inputCls} bg-white`}>
                {(Object.keys(OFFER_STATUS) as OfferStatus[]).map((k) => <option key={k} value={k}>{OFFER_STATUS[k]}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Etapa</label>
              <select value={form.stage} onChange={(e) => setField('stage', e.target.value as Stage)} className={`${inputCls} bg-white`}>
                {(Object.keys(STAGES) as Stage[]).map((k) => <option key={k} value={k}>{STAGES[k]}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Subtotal *</label>
            <AmountInput
              required
              value={form.subtotal}
              currency={form.currency}
              rate={previewRate}
              onChange={(value, currency) => setForm((f) => ({ ...f, subtotal: value, currency }))}
            />
            <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
              Se guarda: {usd(previewUsd)} ≈ {nio(previewNio)} (TC {previewRate})
            </p>
          </div>

          <input
            placeholder="Detalle / alcance específico (opcional)"
            value={form.description}
            onChange={(e) => setField('description', e.target.value)}
            className={inputCls}
          />
          <input
            placeholder="Enlace Drive / carpeta de oferta (https://...)"
            value={form.drive_url}
            onChange={(e) => setField('drive_url', e.target.value)}
            className={inputCls}
          />
          <textarea
            rows={2}
            placeholder="Observaciones"
            value={form.observations}
            onChange={(e) => setField('observations', e.target.value)}
            className={inputCls}
          />

          {formError && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{formError}</div>}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModal(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark disabled:opacity-60"
            >
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
