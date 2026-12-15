import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { COUNTRIES, countryLabel, formatRucInput, normalizeWhatsapp, validateRuc, WA_RE } from '../lib/validators';
import type { OfferOwner } from '../lib/settings';
import { DEPARTMENTS, type Client, type NormItem, type ServiceItem } from '../lib/types';
import ServiceNormField from './ServiceNormField';
import Modal from './Modal';
import { ArrowRight, Mail, MessageCircle, Pencil, Plus, Search, Target, UserCheck } from 'lucide-react';

type ProspectStatus = 'nuevo' | 'contactado' | 'calificado' | 'descartado';

const STATUS_LABEL: Record<ProspectStatus, string> = {
  nuevo: 'Nuevo',
  contactado: 'Contactado',
  calificado: 'Calificado',
  descartado: 'Descartado',
};

const STATUS_COLOR: Record<ProspectStatus, string> = {
  nuevo: 'text-sky-700',
  contactado: 'text-amber-700',
  calificado: 'text-emerald-700',
  descartado: 'text-slate-400',
};

interface Prospect {
  id: string;
  company_name: string;
  country: string;
  contact_first_name: string | null;
  contact_last_name: string | null;
  contact_department: string | null;
  email: string | null;
  whatsapp: string | null;
  owner: string | null;
  service_id: string | null;
  norms: string[] | null;
  status: ProspectStatus;
  notes: string | null;
  client_id: string | null;
  offer_id: string | null;
  created_at: string;
}

interface ProspectsProps {
  clients: Client[];
  owners: OfferOwner[];
  services: ServiceItem[];
  norms: NormItem[];
  onDataChanged: () => Promise<void>;
  onCreateOfferFromProspect: (opts: { clientId: string; serviceId?: string; norms?: string[]; description?: string }) => void;
}

export default function Prospects({
  clients,
  owners,
  services,
  norms,
  onDataChanged,
  onCreateOfferFromProspect,
}: ProspectsProps) {
  const [prospects, setProspects] = useState<Prospect[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'' | ProspectStatus>('');

  // Modal prospecto
  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Prospect | null>(null);
  const [pCompany, setPCompany] = useState('');
  const [pCountry, setPCountry] = useState('NI');
  const [pFirstName, setPFirstName] = useState('');
  const [pLastName, setPLastName] = useState('');
  const [pDepartment, setPDepartment] = useState('administracion');
  const [pEmail, setPEmail] = useState('');
  const [pWhatsapp, setPWhatsapp] = useState('');
  const [pOwner, setPOwner] = useState('');
  const [pServiceId, setPServiceId] = useState('');
  const [pNorms, setPNorms] = useState<string[]>([]);
  const [pStatus, setPStatus] = useState<ProspectStatus>('nuevo');
  const [pNotes, setPNotes] = useState('');
  const [formErr, setFormErr] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Modal calificación -> cliente + oferta
  const [qualifying, setQualifying] = useState<Prospect | null>(null);
  const [qExistingClientId, setQExistingClientId] = useState('');
  const [qLegal, setQLegal] = useState('');
  const [qTrade, setQTrade] = useState('');
  const [qCountry, setQCountry] = useState('NI');
  const [qRuc, setQRuc] = useState('');
  const [qFirst, setQFirst] = useState('');
  const [qLast, setQLast] = useState('');
  const [qDept, setQDept] = useState('administracion');
  const [qErr, setQErr] = useState<string | null>(null);
  const [qSaving, setQSaving] = useState(false);

  async function loadProspects() {
    const { data, error } = await supabase.from('prospects').select('*').order('created_at', { ascending: false });
    if (error) setPageError(error.message);
    else setProspects((data || []) as Prospect[]);
    setLoading(false);
  }

  useEffect(() => {
    loadProspects();
  }, []);

  const serviceMap = useMemo(() => new Map(services.map((s) => [s.id, s.name])), [services]);
  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c.legal_name])), [clients]);
  const activeOwners = owners.filter((o) => o.active).map((o) => o.name);

  function openForm(p?: Prospect) {
    setFormErr(null);
    setEditing(p || null);
    setPCompany(p?.company_name || '');
    setPCountry(p?.country || 'NI');
    setPFirstName(p?.contact_first_name || '');
    setPLastName(p?.contact_last_name || '');
    setPDepartment(p?.contact_department || 'administracion');
    setPEmail(p?.email || '');
    setPWhatsapp(p?.whatsapp || '');
    setPOwner(p?.owner || '');
    setPServiceId(p?.service_id || '');
    setPNorms(p?.norms || []);
    setPStatus(p?.status || 'nuevo');
    setPNotes(p?.notes || '');
    setModal(true);
  }

  async function saveProspect(e: FormEvent) {
    e.preventDefault();
    setFormErr(null);
    const wa = normalizeWhatsapp(pWhatsapp);
    if (wa && !WA_RE.test(wa)) {
      return setFormErr('WhatsApp inválido. Usa +50588758899 (o 8 dígitos para Nicaragua).');
    }
    const payload = {
      company_name: pCompany.trim(),
      country: pCountry,
      contact_first_name: pFirstName.trim() || null,
      contact_last_name: pLastName.trim() || null,
      contact_department: pDepartment || 'administracion',
      email: pEmail.trim().toLowerCase() || null,
      whatsapp: wa || null,
      owner: pOwner || null,
      service_id: pServiceId || null,
      norms: services.find((s) => s.id === pServiceId)?.requires_norm ? pNorms : [],
      status: pStatus,
      notes: pNotes.trim() || null,
    };

    setSaving(true);
    const { error } = editing
      ? await supabase.from('prospects').update(payload).eq('id', editing.id)
      : await supabase.from('prospects').insert(payload);
    setSaving(false);

    if (error) return setFormErr(error.message);
    setModal(false);
    await loadProspects();
  }

  function openQualify(p: Prospect) {
    setQErr(null);
    setQualifying(p);
    setQExistingClientId(p.client_id || '');
    setQLegal(p.company_name);
    setQTrade('');
    setQCountry(p.country || 'NI');
    setQRuc('');
    setQFirst(p.contact_first_name || '');
    setQLast(p.contact_last_name || '');
    setQDept(p.contact_department || 'administracion');
  }

  async function confirmQualify(e: FormEvent) {
    e.preventDefault();
    if (!qualifying) return;
    setQErr(null);

    let clientId = qExistingClientId;

    setQSaving(true);
    if (!clientId) {
      const ruc = qRuc.trim().toUpperCase();
      const rucMsg = validateRuc(ruc, qCountry);
      if (rucMsg) {
        setQSaving(false);
        return setQErr(rucMsg);
      }

      const { data: createdClient, error: cErr } = await supabase
        .from('clients')
        .insert({
          legal_name: qLegal.trim(),
          trade_name: qTrade.trim() || null,
          country: qCountry,
          ruc,
          status: 'active',
          notes: qualifying.notes || null,
        })
        .select('id')
        .single();

      if (cErr || !createdClient) {
        setQSaving(false);
        return setQErr(cErr?.code === '23505' ? 'Ya existe un cliente con ese RUC. Selecciónalo arriba.' : cErr?.message || 'Error al crear cliente.');
      }
      clientId = createdClient.id;

      if (qFirst.trim()) {
        await supabase.from('client_contacts').insert({
          client_id: clientId,
          first_name: qFirst.trim(),
          last_name: qLast.trim() || 'Contacto',
          department: qDept || 'administracion',
          email: qualifying.email,
          whatsapp: qualifying.whatsapp,
          is_primary: true,
          status: 'active',
        });
      }
    }

    const { error: pErr } = await supabase
      .from('prospects')
      .update({ status: 'calificado', client_id: clientId })
      .eq('id', qualifying.id);
    setQSaving(false);

    if (pErr) return setQErr(pErr.message);

    const svcId = qualifying.service_id || undefined;
    const svcName = svcId ? serviceMap.get(svcId) : undefined;
    setQualifying(null);
    await onDataChanged();
    await loadProspects();
    onCreateOfferFromProspect({
      clientId,
      serviceId: svcId,
      norms: qualifying.norms && qualifying.norms.length > 0 ? qualifying.norms : undefined,
      description: svcName || qualifying.notes || undefined,
    });
  }

  const filtered = prospects.filter((p) => {
    if (statusFilter && p.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.company_name.toLowerCase().includes(q) ||
      `${p.contact_first_name || ''} ${p.contact_last_name || ''}`.toLowerCase().includes(q) ||
      (p.notes || '').toLowerCase().includes(q) ||
      (p.norms || []).join(' ').toLowerCase().includes(q)
    );
  });

  if (loading) return <p className="text-sm text-slate-500">Cargando prospectos...</p>;

  const inputCls = 'w-full px-3 py-2 text-sm border border-slate-200 rounded-lg';

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-mcqc-dark">Prospectos</h1>
          <p className="text-sm text-slate-500">
            Registra ideas o leads con datos básicos. Cuando califiquen, conviértelos en cliente y crea su oferta.
          </p>
        </div>
        <button
          type="button"
          onClick={() => openForm()}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark self-start whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" /> Nuevo Prospecto
        </button>
      </div>

      {pageError && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{pageError}</div>}

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[14rem] bg-white rounded-xl border border-slate-200">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar empresa, contacto o nota..."
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl focus:outline-none"
          />
        </div>
        <div className="inline-flex p-1 bg-slate-200/70 rounded-xl gap-1">
          {(['', 'nuevo', 'contactado', 'calificado', 'descartado'] as const).map((st) => (
            <button
              key={st || 'all'}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                statusFilter === st ? 'bg-white text-mcqc-dark shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st ? STATUS_LABEL[st] : 'Todos'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((p) => (
          <div key={p.id} className="bg-white p-4 rounded-xl border border-slate-200 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-semibold text-mcqc-dark truncate">{p.company_name}</p>
                <p className="text-xs text-slate-500">
                  <span className={`font-semibold ${STATUS_COLOR[p.status]}`}>{STATUS_LABEL[p.status]}</span>
                  <span> · {countryLabel(p.country)}</span>
                  {p.owner && <span> · {p.owner}</span>}
                </p>
              </div>
              <button type="button" onClick={() => openForm(p)} className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg" title="Editar">
                <Pencil className="w-4 h-4" />
              </button>
            </div>

            {p.service_id && (
              <p className="text-xs font-medium text-mcqc-petrol">
                Interés: {serviceMap.get(p.service_id) || 'Servicio'}
                {p.norms && p.norms.length > 0 && <span className="font-normal text-slate-500"> · {p.norms.join(', ')}</span>}
              </p>
            )}
            {p.notes && <p className="text-sm text-slate-600">{p.notes}</p>}

            <div className="text-xs text-slate-500 space-y-1">
              {(p.contact_first_name || p.contact_last_name) && (
                <p>
                  Contacto: {[p.contact_first_name, p.contact_last_name].filter(Boolean).join(' ')}
                  {p.contact_department ? ` · ${DEPARTMENTS[p.contact_department] || p.contact_department}` : ''}
                </p>
              )}
              <div className="flex flex-wrap gap-3">
                {p.email && <span className="inline-flex items-center gap-1"><Mail className="w-3.5 h-3.5" /> {p.email}</span>}
                {p.whatsapp && <span className="inline-flex items-center gap-1 text-emerald-700"><MessageCircle className="w-3.5 h-3.5" /> {p.whatsapp}</span>}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
              {p.client_id ? (
                <span className="text-xs text-emerald-700 font-medium inline-flex items-center gap-1">
                  <UserCheck className="w-3.5 h-3.5" /> Cliente: {clientMap.get(p.client_id) || 'Vinculado'}
                </span>
              ) : (
                <span className="text-xs text-slate-400">Sin convertir a cliente</span>
              )}
              {p.status !== 'descartado' && (
                <button
                  type="button"
                  onClick={() => openQualify(p)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-mcqc-petrol hover:text-mcqc-dark whitespace-nowrap"
                >
                  <Target className="w-3.5 h-3.5" /> Calificar y crear oferta <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="text-sm text-slate-500 col-span-full bg-white p-8 rounded-xl border border-slate-200 text-center">
            No hay prospectos en esta vista.
          </p>
        )}
      </div>

      <Modal open={modal} onClose={() => setModal(false)} title={editing ? 'Editar Prospecto' : 'Nuevo Prospecto'}>
        <form onSubmit={saveProspect} className="space-y-3">
          {formErr && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{formErr}</div>}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Empresa / Prospecto *</label>
            <input required value={pCompany} onChange={(e) => setPCompany(e.target.value)} className={inputCls} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">País</label>
              <select value={pCountry} onChange={(e) => setPCountry(e.target.value)} className={`${inputCls} bg-white`}>
                {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Estado</label>
              <select value={pStatus} onChange={(e) => setPStatus(e.target.value as ProspectStatus)} className={`${inputCls} bg-white`}>
                {(Object.keys(STATUS_LABEL) as ProspectStatus[]).map((k) => (
                  <option key={k} value={k}>{STATUS_LABEL[k]}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nombre del contacto</label>
              <input placeholder="Nombre" value={pFirstName} onChange={(e) => setPFirstName(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Apellido del contacto</label>
              <input placeholder="Apellido" value={pLastName} onChange={(e) => setPLastName(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Área / Departamento</label>
              <select value={pDepartment} onChange={(e) => setPDepartment(e.target.value)} className={`${inputCls} bg-white`}>
                {Object.entries(DEPARTMENTS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input type="email" placeholder="Correo" value={pEmail} onChange={(e) => setPEmail(e.target.value)} className={inputCls} />
            <input
              placeholder="WhatsApp (+505...)"
              value={pWhatsapp}
              onChange={(e) => setPWhatsapp(e.target.value)}
              onBlur={() => setPWhatsapp(normalizeWhatsapp(pWhatsapp))}
              className={inputCls}
            />
          </div>
          <ServiceNormField
            label="Servicio de interés (opcional)"
            emptyLabel="— Sin servicio de interés —"
            services={services}
            norms={norms}
            serviceId={pServiceId}
            selectedNorms={pNorms}
            selectClassName={`${inputCls} bg-white`}
            onServiceChange={(id) => {
              setPServiceId(id);
              if (!services.find((s) => s.id === id)?.requires_norm) setPNorms([]);
            }}
            onNormsChange={setPNorms}
          />
          <div className="grid grid-cols-1 gap-2">
            <select value={pOwner} onChange={(e) => setPOwner(e.target.value)} className={`${inputCls} bg-white`}>
              <option value="">Responsable</option>
              {activeOwners.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </div>
          <textarea rows={2} placeholder="Notas o necesidad inicial..." value={pNotes} onChange={(e) => setPNotes(e.target.value)} className={inputCls} />
          {formErr && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{formErr}</div>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModal(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancelar</button>
            <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg disabled:opacity-60">
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={qualifying !== null} onClose={() => setQualifying(null)} title="Calificar prospecto y crear oferta">
        <form onSubmit={confirmQualify} className="space-y-3">
          {qErr && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{qErr}</div>}
          <p className="text-xs text-slate-500">
            Completa los datos fiscales para registrar al cliente (o vincula uno existente) y pasar directo a crear su oferta.
          </p>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">¿Ya existe como cliente?</label>
            <select value={qExistingClientId} onChange={(e) => setQExistingClientId(e.target.value)} className={`${inputCls} bg-white`}>
              <option value="">— Crear nuevo cliente con los datos de abajo —</option>
              {clients.map((c) => <option key={c.id} value={c.id}>{c.legal_name} ({c.ruc})</option>)}
            </select>
          </div>

          {!qExistingClientId && (
            <>
              <input required placeholder="Razón social *" value={qLegal} onChange={(e) => setQLegal(e.target.value)} className={inputCls} />
              <input placeholder="Nombre comercial" value={qTrade} onChange={(e) => setQTrade(e.target.value)} className={inputCls} />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={qCountry}
                  onChange={(e) => {
                    const next = e.target.value;
                    setQCountry(next);
                    if (next === 'NI') setQRuc((prev) => formatRucInput(prev, 'NI'));
                  }}
                  className={`${inputCls} bg-white`}
                >
                  {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
                </select>
                <input
                  required
                  placeholder={qCountry === 'NI' ? 'RUC (14 chars) *' : 'RUC / ID fiscal *'}
                  value={qRuc}
                  maxLength={qCountry === 'NI' ? 14 : 40}
                  onChange={(e) => setQRuc(formatRucInput(e.target.value, qCountry))}
                  className={`${inputCls} font-mono`}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input placeholder="Nombre contacto" value={qFirst} onChange={(e) => setQFirst(e.target.value)} className={inputCls} />
                <input placeholder="Apellido contacto" value={qLast} onChange={(e) => setQLast(e.target.value)} className={inputCls} />
                <select value={qDept} onChange={(e) => setQDept(e.target.value)} className={`${inputCls} bg-white`}>
                  {Object.entries(DEPARTMENTS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </div>
            </>
          )}

          {qErr && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{qErr}</div>}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setQualifying(null)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancelar</button>
            <button type="submit" disabled={qSaving} className="px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg disabled:opacity-60">
              {qSaving ? 'Convirtiendo...' : 'Continuar a Oferta'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
