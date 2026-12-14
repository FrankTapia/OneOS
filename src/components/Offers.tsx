import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { supabase } from '../lib/supabase';
import { RUC_RE, WA_RE, normalizeWhatsapp } from '../lib/validators';
import { Plus, Search, Pencil, ExternalLink } from 'lucide-react';
import DateInput from './DateInput';
import AmountInput, { type Currency } from './AmountInput';
import { fmtDate, nioToUsd, todayISO, usdToNio } from '../lib/format';
import type { AppSettings, OfferOwner } from '../lib/settings';
import { clearOtherPrimaries, findDuplicateContactMessage } from '../lib/contacts';
import { useEscape } from '../lib/useEscape';

export interface OfferClient {
  id: string;
  legal_name: string;
  trade_name: string | null;
  ruc?: string | null;
}

interface ContactOption {
  id: string;
  full_name: string;
  department: string;
  is_primary: boolean;
  status: string;
}

type Company = 'QC' | 'MC';
type OfferStatus = 'pendiente' | 'en_revision' | 'enviada';
type Stage = 'seguimiento' | 'negociacion' | 'aprobado' | 'perdido';

interface Offer {
  id: string;
  client_id: string;
  contact_id: string | null;
  company: Company;
  status: OfferStatus;
  offer_code: string;
  prepared_date: string; // YYYY-MM-DD
  subtotal_usd: number; // monto principal, siempre en dólares
  exchange_rate: number;
  subtotal_nio: number; // lo calcula la base de datos: US$ × tipo de cambio
  stage: Stage;
  description: string | null;
  owner: string;
  drive_url: string | null;
  observations: string | null;
}

// Tipo de cambio fijo: C$ por 1 US$. Se guarda en cada oferta, así el histórico no cambia si algún día se modifica.

const COMPANIES: Record<Company, string> = {
  QC: 'Qualitas Certification (QC)',
  MC: 'MultiConsultores (MC)',
};

const STATUSES: Record<OfferStatus, string> = {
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

const STAGE_STYLES: Record<Stage, string> = {
  seguimiento: 'bg-sky-50 text-sky-700',
  negociacion: 'bg-amber-50 text-amber-700',
  aprobado: 'bg-emerald-50 text-emerald-700',
  perdido: 'bg-rose-50 text-rose-700',
};

const STATUS_STYLES: Record<OfferStatus, string> = {
  pendiente: 'bg-slate-100 text-slate-600',
  en_revision: 'bg-violet-50 text-violet-700',
  enviada: 'bg-teal-50 text-teal-700',
};

const nf = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nio = (n: number) => `C$ ${nf.format(n)}`;
const usd = (n: number) => `$ ${nf.format(n)}`;


// ---- Código de oferta ----
// Formato: OTF_AA###
//   OTF = Oferta Técnica Económica · "_" = separador · AA = año (2 dígitos) · ### = consecutivo de 3 dígitos dentro del año.
// Ejemplo: si la última oferta es OTF_26144, la siguiente es OTF_26145.
// Al crear una oferta se sugiere el siguiente código (se puede editar). El consecutivo vuelve a 001 cada año.
const OFFER_CODE_PREFIX = 'OTF_';

// Año de una fecha YYYY-MM-DD; null si aún no es una fecha completa y razonable (p. ej. mientras se escribe el año)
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
  return max >= 999 ? null : `${OFFER_CODE_PREFIX}${yy}${String(max + 1).padStart(3, '0')}`; // 999 es el máximo del formato
}

interface FormState {
  client_id: string;
  contact_id: string;
  company: Company;
  status: OfferStatus;
  offer_code: string;
  prepared_date: string;
  subtotal: string; // en la moneda elegida en `currency`
  currency: Currency; // moneda en la que se está escribiendo el monto
  stage: Stage;
  description: string;
  owner: string;
  drive_url: string;
  observations: string;
}

const emptyForm = (): FormState => ({
  client_id: '',
  contact_id: '',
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
  if (e.key === 'Enter') e.preventDefault(); // Enter dentro de un mini formulario no debe guardar la oferta
};

interface OffersProps {
  clients: OfferClient[];
  settings: AppSettings; // tipo de cambio vigente (Administración); solo se usa para ofertas nuevas
  owners: OfferOwner[]; // responsables configurados en Administración
  departments: Record<string, string>;
  onDataChanged: () => void; // avisa a la app que se creó un cliente o contacto
  onOpenOperations: () => void; // abre el tablero de Operaciones
}

export default function Offers({ clients, settings, owners, departments, onDataChanged, onOpenOperations }: OffersProps) {
  const currentRate = settings.exchangeRate;
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [wonCode, setWonCode] = useState<string | null>(null); // oferta que se acaba de ganar

  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<'' | Stage>('');
  const [companyFilter, setCompanyFilter] = useState<'' | Company>('');
  const [ownerFilter, setOwnerFilter] = useState('');

  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Offer | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Sugerencia del siguiente código de oferta
  const [suggestedCode, setSuggestedCode] = useState<string | null>(null);
  const codeEdited = useRef(false); // true si la persona escribió o cambió el código a mano
  const suggestSeq = useRef(0); // descarta respuestas viejas si se pidió otra sugerencia

  const [contactName, setContactName] = useState<Map<string, string>>(new Map());
  const [clientContacts, setClientContacts] = useState<ContactOption[]>([]);

  // Alta rápida de cliente y de contacto dentro del formulario de oferta
  const [clientPanel, setClientPanel] = useState(false);
  const [ncLegal, setNcLegal] = useState('');
  const [ncTrade, setNcTrade] = useState('');
  const [ncRuc, setNcRuc] = useState('');
  const [contactPanel, setContactPanel] = useState(false);
  const [nkFirst, setNkFirst] = useState('');
  const [nkLast, setNkLast] = useState('');
  const [nkDept, setNkDept] = useState('administracion');
  const [nkEmail, setNkEmail] = useState('');
  const [nkWhatsapp, setNkWhatsapp] = useState('');
  const [miniError, setMiniError] = useState<string | null>(null);
  const [miniSaving, setMiniSaving] = useState(false);

  const clientName = useMemo(() => {
    const map = new Map<string, string>();
    clients.forEach((c) => map.set(c.id, c.legal_name));
    return map;
  }, [clients]);

  // Esc = Cancelar (si hay un panel de cliente/contacto abierto dentro del formulario, cierra primero ese panel)
  useEscape(modal, () => {
    if (clientPanel) setClientPanel(false);
    else if (contactPanel) setContactPanel(false);
    else setModal(false);
  });

  useEffect(() => {
    loadOffers();
  }, []);

  // Contactos del cliente elegido en el formulario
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
      // Si no hay contacto elegido (o es de otro cliente), propone el principal
      const principal = list.find((c) => c.is_primary && c.status === 'active');
      setForm((f) => (f.contact_id && list.some((c) => c.id === f.contact_id) ? f : { ...f, contact_id: principal?.id || '' }));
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
        (data || []).map((o) => ({
          ...o,
          subtotal_nio: Number(o.subtotal_nio),
          exchange_rate: Number(o.exchange_rate),
          subtotal_usd: Number(o.subtotal_usd),
        })) as Offer[]
      );
    }
    const { data: cs } = await supabase.from('client_contacts').select('id, full_name');
    setContactName(new Map<string, string>((cs || []).map((c) => [c.id, c.full_name] as [string, string])));
    setLoading(false);
  }

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  // Busca en la base de datos el último consecutivo del año y propone el siguiente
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
    // Si la consulta falla, se usan las ofertas ya cargadas en pantalla
    const codes = error ? offers.map((o) => o.offer_code) : (data || []).map((o) => o.offer_code as string);
    const code = nextOfferCode(codes, year);
    setSuggestedCode(code);
    if (code && !codeEdited.current) setForm((f) => ({ ...f, offer_code: code }));
  }

  function openForm(offer?: Offer) {
    suggestSeq.current++; // cancela cualquier sugerencia pendiente de un formulario anterior
    codeEdited.current = false;
    setSuggestedCode(null);
    setFormError(null);
    setMiniError(null);
    setClientPanel(false);
    setContactPanel(false);
    setEditing(offer || null);
    setForm(
      offer
        ? {
            client_id: offer.client_id,
            contact_id: offer.contact_id || '',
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
    if (form.subtotal === '' || !Number.isFinite(subtotal) || subtotal < 0) {
      return setFormError(`El monto en ${form.currency === 'USD' ? 'US$' : 'C$'} debe ser un número mayor o igual a 0.`);
    }
    if (link && !/^https?:\/\//i.test(link)) {
      return setFormError('El link de la oferta debe empezar con http:// o https://');
    }
    const dup = offers.find(
      (o) => o.offer_code.toLowerCase() === code.toLowerCase() && o.id !== editing?.id
    );
    if (dup) {
      return setFormError(
        `El código ${dup.offer_code} ya existe (${clientName.get(dup.client_id) || 'otro cliente'}).`
      );
    }

    // La base de datos guarda el monto en dólares; si se escribió en córdobas, se convierte con el tipo de cambio de la oferta.
    const rate = editing?.exchange_rate ?? currentRate;
    const subtotalUsd = form.currency === 'NIO' ? nioToUsd(subtotal, rate) : Math.round(subtotal * 100) / 100;

    const payload = {
      client_id: form.client_id,
      contact_id: form.contact_id,
      company: form.company,
      status: form.status,
      offer_code: code,
      prepared_date: form.prepared_date,
      subtotal_usd: subtotalUsd,
      // Al crear se usa el tipo de cambio vigente; al editar se conserva el que ya tenía la oferta.
      exchange_rate: rate,
      stage: form.stage,
      description: form.description.trim() || null,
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
      setFormError(error.code === '23505' ? 'Ese código de oferta ya existe.' : error.message);
      return;
    }
    setModal(false);
    // Al ganar una oferta, la base de datos crea su tarjeta en Operaciones: se avisa con un acceso directo
    setWonCode(payload.stage === 'aprobado' && editing?.stage !== 'aprobado' ? code : null);
    await loadOffers();
  }

  async function saveNewClient() {
    setMiniError(null);
    const legal = ncLegal.trim();
    const ruc = ncRuc.trim().toUpperCase();
    if (!legal) return setMiniError('Escribe la razón social.');
    if (!RUC_RE.test(ruc)) return setMiniError('El RUC debe tener 14 caracteres (letras mayúsculas y números).');
    const existing = clients.find((c) => c.ruc === ruc);
    if (existing) return setMiniError(`Ese RUC ya está registrado como «${existing.legal_name}». Selecciónalo en la lista de clientes.`);

    setMiniSaving(true);
    const { data, error } = await supabase
      .from('clients')
      .insert({ legal_name: legal, trade_name: ncTrade.trim() || null, ruc })
      .select('id')
      .single();
    setMiniSaving(false);
    if (error || !data) {
      return setMiniError(error?.code === '23505' ? 'Ese RUC ya está registrado en otro cliente.' : error?.message || 'No se pudo crear el cliente.');
    }
    onDataChanged();
    setForm((f) => ({ ...f, client_id: data.id, contact_id: '' }));
    setClientPanel(false);
    setNcLegal('');
    setNcTrade('');
    setNcRuc('');
    setContactPanel(true); // el cliente nuevo aún no tiene contactos: se pide el primero
  }

  async function saveNewContact() {
    setMiniError(null);
    const first = nkFirst.trim();
    const last = nkLast.trim();
    const mail = nkEmail.trim();
    const wa = normalizeWhatsapp(nkWhatsapp);
    if (!first || !last) return setMiniError('Escribe el nombre y el apellido.');
    if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return setMiniError('El correo no parece válido.');
    if (wa && !WA_RE.test(wa)) return setMiniError('El WhatsApp debe ser un número válido, por ejemplo +50588758899.');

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
    setNkDept('administracion');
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
        (o.description || '').toLowerCase().includes(q)
      );
    });
  }, [offers, search, stageFilter, companyFilter, ownerFilter, clientName, contactName]);

  const totalNio = filtered.reduce((sum, o) => sum + o.subtotal_nio, 0);
  const totalUsd = filtered.reduce((sum, o) => sum + o.subtotal_usd, 0);

  const previewRate = editing?.exchange_rate ?? currentRate;

  // Filtro: todos los responsables (también inactivos) y los que aparezcan en ofertas existentes
  const ownerFilterNames = Array.from(new Set([...owners.map((o) => o.name), ...offers.map((o) => o.owner)])).sort((a, b) =>
    a.localeCompare(b)
  );
  // Formulario: solo activos; si la oferta que se edita tiene un responsable inactivo, se mantiene visible
  const activeOwnerNames = owners.filter((o) => o.active).map((o) => o.name);
  const formOwnerNames =
    form.owner && !activeOwnerNames.includes(form.owner) ? [...activeOwnerNames, form.owner] : activeOwnerNames;
  const typedAmount = Number(form.subtotal);
  const amountOk = form.subtotal !== '' && Number.isFinite(typedAmount) && typedAmount >= 0;
  // Lo que se guardará: dólares (principal) y los córdobas que calcula la base de datos (US$ × tipo de cambio, hacia arriba al centavo)
  const previewUsd = !amountOk ? 0 : form.currency === 'USD' ? typedAmount : nioToUsd(typedAmount, previewRate);
  const previewNio = usdToNio(previewUsd, previewRate);
  const contactOptions = clientContacts.filter((c) => c.status === 'active' || c.id === form.contact_id);

  if (loading) return <p className="text-sm text-slate-500">Cargando ofertas...</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-mcqc-dark">Seguimiento de Ofertas</h1>
          <p className="text-sm text-slate-500">
            Tipo de cambio vigente: C$ {currentRate} por US$ 1 · cada oferta conserva el tipo de cambio con el que se creó
            {settings.fromFallback && (
              <span className="text-amber-700"> (valor de respaldo: no se pudo leer Administración)</span>
            )}
          </p>
        </div>
        <button
          onClick={() => openForm()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark self-start"
        >
          <Plus className="w-4 h-4" /> Nueva Oferta
        </button>
      </div>

      {pageError && (
        <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{pageError}</div>
      )}

      {wonCode && (
        <div className="p-3 text-sm bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg flex flex-wrap items-center justify-between gap-2">
          <span>La oferta {wonCode} quedó aprobada. Ya tiene su tarjeta en Operaciones para programar la fecha.</span>
          <span className="flex gap-3 text-xs">
            <button type="button" onClick={onOpenOperations} className="font-semibold underline">Ir a Operaciones</button>
            <button type="button" onClick={() => setWonCode(null)} className="underline">Cerrar</button>
          </span>
        </div>
      )}

      {/* Resumen por etapa: al hacer clic se filtra por esa etapa */}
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
              className={`text-left bg-white p-3 rounded-xl border shadow-sm hover:bg-slate-50 ${active ? 'ring-2 ring-mcqc-petrol' : ''}`}
            >
              <span className={`px-2 py-0.5 text-xs rounded-full ${STAGE_STYLES[s]}`}>{STAGES[s]}</span>
              <p className="text-2xl font-bold text-mcqc-dark mt-2">{list.length}</p>
              <p className="text-xs text-slate-500">{usd(total)}</p>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col lg:flex-row gap-2">
        <div className="relative flex-1 bg-white rounded-xl border">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por código, cliente o descripción..."
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl focus:outline-none"
          />
        </div>
        <select value={companyFilter} onChange={(e) => setCompanyFilter(e.target.value as '' | Company)} className="px-3 py-2 text-sm border rounded-xl bg-white">
          <option value="">Todas las empresas</option>
          <option value="QC">QC</option>
          <option value="MC">MC</option>
        </select>
        <select value={ownerFilter} onChange={(e) => setOwnerFilter(e.target.value)} className="px-3 py-2 text-sm border rounded-xl bg-white">
          <option value="">Todos los responsables</option>
          {ownerFilterNames.map((o) => <option key={o} value={o}>{o}</option>)}
        </select>
      </div>

      <p className="text-xs text-slate-500">
        {filtered.length} oferta{filtered.length === 1 ? '' : 's'} • Total {usd(totalUsd)} ≈ {nio(totalNio)}
        {(stageFilter || companyFilter || ownerFilter || search) && (
          <button
            onClick={() => { setStageFilter(''); setCompanyFilter(''); setOwnerFilter(''); setSearch(''); }}
            className="ml-2 underline text-mcqc-petrol"
          >
            Quitar filtros
          </button>
        )}
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((o) => (
          <div key={o.id} className="bg-white p-4 rounded-xl border shadow-sm space-y-2">
            <div className="flex justify-between items-start gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-mcqc-dark">
                  {o.offer_code}
                  <span className="ml-2 text-[11px] font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">{o.company}</span>
                </p>
                <p className="text-sm text-slate-600 truncate">{clientName.get(o.client_id) || 'Cliente no encontrado'}</p>
              </div>
              <button onClick={() => openForm(o)} className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg" title="Editar">
                <Pencil className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <span className={`px-2.5 py-0.5 text-xs rounded-full ${STAGE_STYLES[o.stage]}`}>{STAGES[o.stage]}</span>
              <span className={`px-2.5 py-0.5 text-xs rounded-full ${STATUS_STYLES[o.status]}`}>{STATUSES[o.status]}</span>
            </div>

            {o.description && <p className="text-sm text-slate-700">{o.description}</p>}

            <div>
              <p className="text-lg font-bold text-mcqc-dark">{usd(o.subtotal_usd)}</p>
              <p className="text-xs text-slate-500">≈ {nio(o.subtotal_nio)}</p>
            </div>

            {o.contact_id ? (
              <p className="text-xs text-slate-600">Contacto: {contactName.get(o.contact_id) || '—'}</p>
            ) : (
              <p className="text-xs text-amber-700">Sin contacto vinculado: edita la oferta para asignarlo.</p>
            )}

            <div className="text-xs text-slate-500 flex flex-wrap gap-x-3 gap-y-1">
              <span>Elaborada: {fmtDate(o.prepared_date)}</span>
              <span>Responsable: {o.owner}</span>
            </div>

            {o.drive_url && (
              <a href={o.drive_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-xs text-mcqc-petrol font-medium hover:underline">
                <ExternalLink className="w-3.5 h-3.5" /> Abrir oferta en Drive
              </a>
            )}
            {o.observations && <p className="text-xs text-slate-500 border-t pt-2">{o.observations}</p>}
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="text-sm text-slate-500 col-span-full bg-white p-8 rounded-xl border text-center">
            {offers.length === 0 ? 'Aún no hay ofertas registradas.' : 'No hay ofertas con esos filtros.'}
          </p>
        )}
      </div>

      {modal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={save} className="bg-white w-full max-w-lg rounded-xl p-6 space-y-3 shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-mcqc-dark">{editing ? 'Editar Oferta' : 'Nueva Oferta'}</h3>

            {formError && (
              <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{formError}</div>
            )}

            <div className="space-y-2">
              <div className="flex gap-2">
                <select
                  required
                  value={form.client_id}
                  onChange={(e) => { setField('client_id', e.target.value); setField('contact_id', ''); setContactPanel(false); }}
                  className="flex-1 min-w-0 px-3 py-2 text-sm border rounded-lg bg-white"
                >
                  <option value="">Cliente *</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.legal_name}</option>)}
                </select>
                <button
                  type="button"
                  onClick={() => { setClientPanel((v) => !v); setContactPanel(false); setMiniError(null); }}
                  className="shrink-0 inline-flex items-center gap-1 px-3 py-2 text-sm text-mcqc-petrol border border-mcqc-petrol rounded-lg hover:bg-slate-50"
                >
                  <Plus className="w-4 h-4" /> Nuevo cliente
                </button>
              </div>

              {clientPanel && (
                <div onKeyDown={noEnter} className="p-3 space-y-2 bg-slate-50 border rounded-lg">
                  <p className="text-xs font-semibold text-mcqc-dark">Nuevo cliente</p>
                  {miniError && <div className="p-2 text-xs bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{miniError}</div>}
                  <input placeholder="Razón social *" value={ncLegal} onChange={(e) => setNcLegal(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg bg-white" />
                  <input placeholder="Nombre comercial" value={ncTrade} onChange={(e) => setNcTrade(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg bg-white" />
                  <input placeholder="RUC * (14 caracteres)" maxLength={14} value={ncRuc} onChange={(e) => setNcRuc(e.target.value.toUpperCase())} className="w-full px-3 py-2 text-sm border rounded-lg bg-white" />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => { setClientPanel(false); setMiniError(null); }} className="px-3 py-1.5 text-sm bg-white border rounded-lg">Cancelar</button>
                    <button type="button" onClick={saveNewClient} disabled={miniSaving} className="px-3 py-1.5 text-sm bg-mcqc-petrol text-white rounded-lg disabled:opacity-60">
                      {miniSaving ? 'Guardando...' : 'Guardar cliente'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex gap-2">
                <select
                  required
                  value={form.contact_id}
                  onChange={(e) => setField('contact_id', e.target.value)}
                  disabled={!form.client_id}
                  className="flex-1 min-w-0 px-3 py-2 text-sm border rounded-lg bg-white disabled:bg-slate-50"
                >
                  <option value="">{form.client_id ? 'Contacto *' : 'Primero elige el cliente'}</option>
                  {contactOptions.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.full_name} • {departments[c.department] || c.department}
                      {c.is_primary ? ' (principal)' : ''}{c.status !== 'active' ? ' (inactivo)' : ''}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!form.client_id}
                  onClick={() => { setContactPanel((v) => !v); setClientPanel(false); setMiniError(null); }}
                  className="shrink-0 inline-flex items-center gap-1 px-3 py-2 text-sm text-mcqc-petrol border border-mcqc-petrol rounded-lg hover:bg-slate-50 disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" /> Nuevo contacto
                </button>
              </div>
              {form.client_id && contactOptions.length === 0 && !contactPanel && (
                <p className="text-xs text-amber-700">Este cliente no tiene contactos. Agrega uno con «Nuevo contacto».</p>
              )}

              {contactPanel && (
                <div onKeyDown={noEnter} className="p-3 space-y-2 bg-slate-50 border rounded-lg">
                  <p className="text-xs font-semibold text-mcqc-dark">Nuevo contacto</p>
                  {miniError && <div className="p-2 text-xs bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{miniError}</div>}
                  <div className="grid grid-cols-2 gap-2">
                    <input placeholder="Nombre *" value={nkFirst} onChange={(e) => setNkFirst(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg bg-white" />
                    <input placeholder="Apellido *" value={nkLast} onChange={(e) => setNkLast(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg bg-white" />
                  </div>
                  <select value={nkDept} onChange={(e) => setNkDept(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg bg-white">
                    {Object.entries(departments).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  <input inputMode="email" placeholder="Correo electrónico" value={nkEmail} onChange={(e) => setNkEmail(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg bg-white" />
                  <input
                    placeholder="WhatsApp (+50588758899)"
                    value={nkWhatsapp}
                    onChange={(e) => setNkWhatsapp(e.target.value)}
                    onBlur={() => setNkWhatsapp(normalizeWhatsapp(nkWhatsapp))}
                    className="w-full px-3 py-2 text-sm border rounded-lg bg-white"
                  />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => { setContactPanel(false); setMiniError(null); }} className="px-3 py-1.5 text-sm bg-white border rounded-lg">Cancelar</button>
                    <button type="button" onClick={saveNewContact} disabled={miniSaving} className="px-3 py-1.5 text-sm bg-mcqc-petrol text-white rounded-lg disabled:opacity-60">
                      {miniSaving ? 'Guardando...' : 'Guardar contacto'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div>
              <p className="text-xs font-medium text-slate-600 mb-1">Empresa *</p>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(COMPANIES) as Company[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={form.company === k}
                    onClick={() => setField('company', k)}
                    className={`px-3 py-2.5 rounded-lg border text-left ${form.company === k ? 'bg-mcqc-petrol text-white border-mcqc-petrol' : 'bg-white text-slate-700 hover:bg-slate-50'}`}
                  >
                    <span className="block text-base font-bold">{k}</span>
                    <span className={`block text-xs ${form.company === k ? 'text-white/80' : 'text-slate-500'}`}>{COMPANIES[k].replace(/ \(.*\)$/, '')}</span>
                  </button>
                ))}
              </div>
            </div>

            <select value={form.status} onChange={(e) => setField('status', e.target.value as OfferStatus)} className="w-full px-3 py-2 text-sm border rounded-lg bg-white">
              {(Object.keys(STATUSES) as OfferStatus[]).map((k) => <option key={k} value={k}>{STATUSES[k]}</option>)}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <input
                  required
                  placeholder="Código de oferta *"
                  value={form.offer_code}
                  onChange={(e) => { codeEdited.current = true; setField('offer_code', e.target.value); }}
                  className="w-full px-3 py-2 text-sm border rounded-lg"
                />
                {!editing && suggestedCode && (
                  form.offer_code === suggestedCode ? (
                    <p className="mt-1 text-xs text-slate-400">Sugerido: siguiente consecutivo</p>
                  ) : (
                    <button
                      type="button"
                      onClick={() => { codeEdited.current = false; setField('offer_code', suggestedCode); }}
                      className="mt-1 text-xs text-mcqc-petrol underline"
                    >
                      Usar sugerido: {suggestedCode}
                    </button>
                  )
                )}
              </div>
              <DateInput
                required
                value={form.prepared_date}
                onChange={(iso) => {
                  setField('prepared_date', iso);
                  if (!editing && !codeEdited.current) loadSuggestion(iso); // si cambia el año, cambia el código sugerido
                }}
                className="w-full px-3 py-2 text-sm border rounded-lg"
              />
            </div>

            <div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <AmountInput
                  required
                  value={form.subtotal}
                  currency={form.currency}
                  rate={previewRate}
                  nioRounding="up"
                  onChange={(value, currency) => setForm((f) => ({ ...f, subtotal: value, currency }))}
                />
                <input
                  readOnly
                  tabIndex={-1}
                  value={!amountOk ? '' : form.currency === 'USD' ? nio(previewNio) : usd(previewUsd)}
                  placeholder={form.currency === 'USD' ? 'Equivalente en C$' : 'Equivalente en US$'}
                  className="w-full px-3 py-2 text-sm border rounded-lg bg-slate-50 text-slate-600"
                />
              </div>
              {form.currency === 'USD' ? (
                <p className="text-xs text-slate-400 mt-1">El monto principal es en dólares. Los córdobas se calculan con C$ {previewRate} por US$ 1 (hacia arriba al centavo).</p>
              ) : (
                <p className="text-xs text-slate-400 mt-1">
                  {amountOk
                    ? `Se guardará como ${usd(previewUsd)}, que equivale a ${nio(previewNio)} (la oferta se guarda en dólares y los córdobas se calculan con C$ ${previewRate} por US$ 1).`
                    : `La oferta se guarda en dólares: los córdobas se convierten con C$ ${previewRate} por US$ 1.`}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select value={form.stage} onChange={(e) => setField('stage', e.target.value as Stage)} className="w-full px-3 py-2 text-sm border rounded-lg bg-white">
                {(Object.keys(STAGES) as Stage[]).map((k) => <option key={k} value={k}>{STAGES[k]}</option>)}
              </select>
              <select required value={form.owner} onChange={(e) => setField('owner', e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg bg-white">
                <option value="">Responsable *</option>
                {formOwnerNames.map((o) => (
                  <option key={o} value={o}>{activeOwnerNames.includes(o) ? o : `${o} (inactivo)`}</option>
                ))}
              </select>
            </div>

            <input maxLength={300} placeholder="Descripción breve" value={form.description} onChange={(e) => setField('description', e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            <input placeholder="Link de la oferta (Google Drive)" value={form.drive_url} onChange={(e) => setField('drive_url', e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            <textarea rows={3} placeholder="Observaciones" value={form.observations} onChange={(e) => setField('observations', e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />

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