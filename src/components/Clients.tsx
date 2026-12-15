import { useEffect, useRef, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import {
  COUNTRIES,
  countryLabel,
  escapeLike,
  formatRucInput,
  normalizeWhatsapp,
  validateRuc,
  WA_RE,
} from '../lib/validators';
import { clearOtherPrimaries, findDuplicateContactMessage } from '../lib/contacts';
import { ADDRESS_TYPES, DEPARTMENTS, GEO_DEPARTMENTS, type Address, type Client, type Contact } from '../lib/types';
import Modal from './Modal';
import {
  AlertTriangle,
  ArrowLeft,
  Globe,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Users,
} from 'lucide-react';

interface ContactMatch {
  id: string;
  client_id: string;
  full_name: string;
  email: string | null;
  whatsapp: string | null;
}

function cleanFilter(s: string): string {
  return escapeLike(s.replace(/[,()%*\\"]/g, ' ').trim());
}

interface ClientsProps {
  clients: Client[];
  selectedClient: Client | null;
  onSelectClient: (c: Client | null) => void;
  onClientsChanged: () => Promise<void>;
  onContactCountChanged: () => Promise<void>;
}

export default function Clients({
  clients,
  selectedClient,
  onSelectClient,
  onClientsChanged,
  onContactCountChanged,
}: ClientsProps) {
  const [search, setSearch] = useState('');
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [pageError, setPageError] = useState<string | null>(null);
  const detailSeq = useRef(0);

  // Modal cliente
  const [clientModal, setClientModal] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [cLegal, setCLegal] = useState('');
  const [cTrade, setCTrade] = useState('');
  const [cCountry, setCCountry] = useState('NI');
  const [cRuc, setCRuc] = useState('');
  const [cStatus, setCStatus] = useState<'active' | 'inactive'>('active');
  const [cIvaExempt, setCIvaExempt] = useState(false);
  const [cNotes, setCNotes] = useState('');
  const [clientErr, setClientErr] = useState<string | null>(null);
  const [savingClient, setSavingClient] = useState(false);

  // Modal contacto
  const [contactModal, setContactModal] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [kFirst, setKFirst] = useState('');
  const [kLast, setKLast] = useState('');
  const [kDept, setKDept] = useState('administracion');
  const [kEmail, setKEmail] = useState('');
  const [kWhatsapp, setKWhatsapp] = useState('');
  const [kPrimary, setKPrimary] = useState(false);
  const [kStatus, setKStatus] = useState<'active' | 'inactive'>('active');
  const [contactMatches, setContactMatches] = useState<ContactMatch[]>([]);
  const [contactErr, setContactErr] = useState<string | null>(null);
  const [savingContact, setSavingContact] = useState(false);
  const searchSeq = useRef(0);

  // Modal dirección
  const [addressModal, setAddressModal] = useState(false);
  const [editingAddress, setEditingAddress] = useState<Address | null>(null);
  const [aType, setAType] = useState<Address['type']>('proyecto');
  const [aAddress, setAAddress] = useState('');
  const [aGeo, setAGeo] = useState('');
  const [aMaps, setAMaps] = useState('');
  const [aSchedule, setASchedule] = useState('');
  const [aPrimary, setAPrimary] = useState(false);
  const [addressErr, setAddressErr] = useState<string | null>(null);
  const [savingAddress, setSavingAddress] = useState(false);

  async function loadClientDetail(client: Client) {
    const seq = ++detailSeq.current;
    onSelectClient(client);
    const [contactsRes, addressesRes] = await Promise.all([
      supabase
        .from('client_contacts')
        .select('*')
        .eq('client_id', client.id)
        .order('is_primary', { ascending: false }),
      supabase
        .from('client_addresses')
        .select('*')
        .eq('client_id', client.id)
        .order('is_primary', { ascending: false })
        .order('created_at'),
    ]);
    if (seq !== detailSeq.current) return;
    if (contactsRes.error) setPageError(contactsRes.error.message);
    else setContacts((contactsRes.data || []) as Contact[]);
    if (addressesRes.error) setPageError(addressesRes.error.message);
    else setAddresses((addressesRes.data || []) as Address[]);
  }

  useEffect(() => {
    if (selectedClient) {
      loadClientDetail(selectedClient);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedClient?.id]);

  // Búsqueda de duplicados de contacto mientras se escribe
  useEffect(() => {
    if (!contactModal) {
      setContactMatches([]);
      return;
    }
    const first = cleanFilter(kFirst);
    const last = cleanFilter(kLast);
    const mail = cleanFilter(kEmail).toLowerCase();
    const wa = normalizeWhatsapp(kWhatsapp);
    const filters: string[] = [];
    if (first.length >= 2 && last.length >= 2) filters.push(`full_name.ilike.%${first} ${last}%`);
    if (mail.includes('@')) filters.push(`email.ilike.${mail}`);
    if (WA_RE.test(wa)) filters.push(`whatsapp.eq.${wa}`);
    if (filters.length === 0) {
      setContactMatches([]);
      return;
    }

    const seq = ++searchSeq.current;
    const timer = setTimeout(async () => {
      let q = supabase
        .from('client_contacts')
        .select('id, client_id, full_name, email, whatsapp')
        .or(filters.join(','))
        .limit(5);
      if (editingContact) q = q.neq('id', editingContact.id);
      const { data } = await q;
      if (seq === searchSeq.current) setContactMatches((data || []) as ContactMatch[]);
    }, 300);
    return () => clearTimeout(timer);
  }, [contactModal, kFirst, kLast, kEmail, kWhatsapp, editingContact]);

  function openClientForm(client?: Client) {
    setClientErr(null);
    setEditingClient(client || null);
    setCLegal(client?.legal_name || '');
    setCTrade(client?.trade_name || '');
    setCCountry(client?.country || 'NI');
    setCRuc(client?.ruc || '');
    setCStatus(client?.status || 'active');
    setCIvaExempt(Boolean(client?.is_iva_exempt));
    setCNotes(client?.notes || '');
    setClientModal(true);
  }

  const rucNorm = cRuc.trim().toUpperCase();
  const legalQ = cLegal.trim().toLowerCase();
  const tradeQ = cTrade.trim().toLowerCase();
  const clientMatches = clientModal
    ? clients
        .filter((c) => {
          if (c.id === editingClient?.id) return false;
          if (rucNorm.length >= 4 && c.ruc.includes(rucNorm)) return true;
          const names = [c.legal_name, c.trade_name || ''].map((n) => n.toLowerCase());
          return [legalQ, tradeQ].some(
            (q) => q.length >= 3 && names.some((n) => n.includes(q) || (n.length >= 3 && q.includes(n)))
          );
        })
        .slice(0, 5)
    : [];
  const rucTaken = clientMatches.find((c) => c.ruc === rucNorm);

  async function saveClient(e: FormEvent) {
    e.preventDefault();
    setClientErr(null);
    const ruc = cRuc.trim().toUpperCase();
    const rucMsg = validateRuc(ruc, cCountry);
    if (rucMsg) return setClientErr(rucMsg);
    if (rucTaken) return setClientErr(`Ese RUC ya está registrado para "${rucTaken.legal_name}".`);

    const payload = {
      legal_name: cLegal.trim(),
      trade_name: cTrade.trim() || null,
      country: cCountry,
      ruc,
      status: cStatus,
      is_iva_exempt: cIvaExempt,
      notes: cNotes.trim() || null,
    };

    setSavingClient(true);
    const res = editingClient
      ? await supabase.from('clients').update(payload).eq('id', editingClient.id).select().single()
      : await supabase.from('clients').insert(payload).select().single();
    setSavingClient(false);

    if (res.error) {
      return setClientErr(
        res.error.code === '23505' ? 'Ese RUC ya está registrado en otro cliente.' : res.error.message
      );
    }

    setClientModal(false);
    await onClientsChanged();
    if (selectedClient && editingClient?.id === selectedClient.id) {
      onSelectClient(res.data as Client);
    }
  }

  function openContactForm(contact?: Contact) {
    setContactErr(null);
    setEditingContact(contact || null);
    setKFirst(contact?.first_name || '');
    setKLast(contact?.last_name || '');
    setKDept(contact?.department || 'administracion');
    setKEmail(contact?.email || '');
    setKWhatsapp(contact?.whatsapp || '');
    setKPrimary(contact?.is_primary || false);
    setKStatus(contact?.status || 'active');
    setContactMatches([]);
    setContactModal(true);
  }

  async function saveContact(e: FormEvent) {
    e.preventDefault();
    if (!selectedClient) return;
    setContactErr(null);
    const whatsapp = normalizeWhatsapp(kWhatsapp);
    if (whatsapp && !WA_RE.test(whatsapp)) {
      return setContactErr('WhatsApp inválido. Usa +50588758899 (o 8 dígitos para agregar +505).');
    }
    const mail = kEmail.trim().toLowerCase();

    setSavingContact(true);
    const dupMsg = await findDuplicateContactMessage({ email: mail, whatsapp, excludeId: editingContact?.id });
    if (dupMsg) {
      setSavingContact(false);
      return setContactErr(dupMsg);
    }
    if (kPrimary) {
      const clearErr = await clearOtherPrimaries(selectedClient.id, editingContact?.id);
      if (clearErr) {
        setSavingContact(false);
        return setContactErr(clearErr);
      }
    }

    const payload = {
      client_id: selectedClient.id,
      first_name: kFirst.trim(),
      last_name: kLast.trim(),
      department: kDept,
      email: mail || null,
      whatsapp: whatsapp || null,
      is_primary: kPrimary,
      status: kStatus,
    };

    const { error } = editingContact
      ? await supabase.from('client_contacts').update(payload).eq('id', editingContact.id)
      : await supabase.from('client_contacts').insert(payload);
    setSavingContact(false);

    if (error) return setContactErr(error.message);
    setContactModal(false);
    await loadClientDetail(selectedClient);
    await onContactCountChanged();
  }

  function openAddressForm(address?: Address) {
    setAddressErr(null);
    setEditingAddress(address || null);
    const type = address?.type || 'proyecto';
    setAType(type);
    setAAddress(address?.address || '');
    setAGeo(address?.geo_department || '');
    setAMaps(address?.maps_url || '');
    setASchedule(address?.schedule_notes || '');
    setAPrimary(address ? address.is_primary : !addresses.some((a) => a.type === type));
    setAddressModal(true);
  }

  async function saveAddress(e: FormEvent) {
    e.preventDefault();
    if (!selectedClient) return;
    setAddressErr(null);
    const maps = aMaps.trim();
    if (maps && !/^https?:\/\//i.test(maps)) {
      return setAddressErr('El enlace de Google Maps debe empezar con http:// o https://');
    }

    const payload = {
      client_id: selectedClient.id,
      type: aType,
      address: aAddress.trim(),
      geo_department: aGeo || null,
      maps_url: maps || null,
      schedule_notes: aSchedule.trim() || null,
      is_primary: aPrimary,
    };

    setSavingAddress(true);
    if (aPrimary) {
      let q = supabase
        .from('client_addresses')
        .update({ is_primary: false })
        .eq('client_id', selectedClient.id)
        .eq('type', aType)
        .eq('is_primary', true);
      if (editingAddress) q = q.neq('id', editingAddress.id);
      const { error: clearError } = await q;
      if (clearError) {
        setSavingAddress(false);
        return setAddressErr(clearError.message);
      }
    }

    const { error } = editingAddress
      ? await supabase.from('client_addresses').update(payload).eq('id', editingAddress.id)
      : await supabase.from('client_addresses').insert(payload);
    setSavingAddress(false);

    if (error) return setAddressErr(error.message);
    setAddressModal(false);
    await loadClientDetail(selectedClient);
  }

  const filteredClients = clients.filter((c) => {
    const q = search.toLowerCase();
    return (
      c.legal_name.toLowerCase().includes(q) ||
      (c.trade_name || '').toLowerCase().includes(q) ||
      (c.ruc || '').toLowerCase().includes(q) ||
      countryLabel(c.country).toLowerCase().includes(q)
    );
  });

  const inputCls = 'w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-mcqc-petrol';

  return (
    <div className="space-y-5">
      {pageError && (
        <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg flex justify-between">
          <span>{pageError}</span>
          <button type="button" onClick={() => setPageError(null)} className="underline text-xs">Cerrar</button>
        </div>
      )}

      {selectedClient ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onSelectClient(null)}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-mcqc-petrol hover:underline"
            >
              <ArrowLeft className="w-4 h-4" /> Volver a clientes
            </button>
            <button
              type="button"
              onClick={() => openClientForm(selectedClient)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              <Pencil className="w-4 h-4" /> Editar cliente
            </button>
          </div>

          <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-bold text-mcqc-dark">{selectedClient.legal_name}</h2>
              <div className="flex items-center gap-2.5">
                {selectedClient.is_iva_exempt && (
                  <span className="text-xs font-medium text-amber-700">Exonerado de IVA</span>
                )}
                <span className={`text-xs font-semibold ${selectedClient.status === 'active' ? 'text-emerald-700' : 'text-slate-500'}`}>
                  {selectedClient.status === 'active' ? 'Activo' : 'Inactivo'}
                </span>
              </div>
            </div>
            <p className="text-sm text-slate-500 flex flex-wrap items-center gap-2">
              <span>{selectedClient.trade_name || 'Sin nombre comercial'}</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1"><Globe className="w-3.5 h-3.5" /> {countryLabel(selectedClient.country)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">RUC: {selectedClient.ruc}</span>
            </p>
            {selectedClient.notes && (
              <p className="text-sm text-slate-600 pt-2 border-t border-slate-100">{selectedClient.notes}</p>
            )}
          </div>

          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-mcqc-dark flex items-center gap-2">
              <Users className="w-4 h-4" /> Contactos ({contacts.length})
            </h3>
            <button
              type="button"
              onClick={() => openContactForm()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark"
            >
              <Plus className="w-4 h-4" /> Nuevo Contacto
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {contacts.map((ct) => (
              <div key={ct.id} className="bg-white p-4 rounded-xl border border-slate-200 space-y-2">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <p className="font-semibold text-mcqc-dark">
                      {ct.full_name}
                      {ct.status === 'inactive' && <span className="ml-2 text-xs text-slate-400">(Inactivo)</span>}
                    </p>
                    <p className="text-xs text-slate-500">
                      {DEPARTMENTS[ct.department] || ct.department}
                      {ct.is_primary && <> · <span className="text-teal-700 font-medium">Principal</span></>}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openContactForm(ct)}
                    className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
                    title="Editar contacto"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                </div>
                <div className="text-xs text-slate-600 space-y-1">
                  {ct.email && <p className="flex items-center gap-1.5"><Mail className="w-3.5 h-3.5 text-slate-400" /> {ct.email}</p>}
                  {ct.whatsapp && (
                    <a
                      href={`https://wa.me/${ct.whatsapp.replace(/\D/g, '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-emerald-700 font-medium hover:underline"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> WhatsApp: {ct.whatsapp}
                    </a>
                  )}
                </div>
              </div>
            ))}
            {contacts.length === 0 && (
              <p className="text-sm text-slate-500 col-span-full bg-white p-6 rounded-xl border border-slate-200 text-center">
                Este cliente aún no tiene contactos registrados.
              </p>
            )}
          </div>

          <div className="flex items-center justify-between pt-2">
            <h3 className="text-base font-bold text-mcqc-dark flex items-center gap-2">
              <MapPin className="w-4 h-4" /> Direcciones ({addresses.length})
            </h3>
            <button
              type="button"
              onClick={() => openAddressForm()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark"
            >
              <Plus className="w-4 h-4" /> Nueva Dirección
            </button>
          </div>

          {(['proyecto', 'contabilidad', 'otra'] as const).map((type) => {
            const list = addresses.filter((a) => a.type === type);
            if (list.length === 0) return null;
            return (
              <div key={type} className="space-y-2">
                <p className="text-xs font-semibold text-slate-500">{ADDRESS_TYPES[type]}</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {list.map((a) => (
                    <div key={a.id} className="bg-white p-4 rounded-xl border border-slate-200 space-y-2">
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <p className="text-sm font-semibold text-mcqc-dark">
                            {a.address}
                            {a.is_primary && <span className="ml-2 text-xs font-medium text-teal-700">· Principal</span>}
                          </p>
                          {a.geo_department && <p className="text-xs text-slate-500">{a.geo_department}</p>}
                        </div>
                        <button
                          type="button"
                          onClick={() => openAddressForm(a)}
                          className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
                          title="Editar dirección"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="text-xs text-slate-600 space-y-1">
                        {a.schedule_notes && <p className="text-slate-500">Horario/notas: {a.schedule_notes}</p>}
                        {a.maps_url && (
                          <a
                            href={a.maps_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-mcqc-petrol font-medium hover:underline"
                          >
                            <MapPin className="w-3.5 h-3.5" /> Abrir en Google Maps
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          {addresses.length === 0 && (
            <p className="text-sm text-slate-500 bg-white p-6 rounded-xl border border-slate-200 text-center">
              Este cliente aún no tiene direcciones registradas.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold text-mcqc-dark">Empresas Clientes</h1>
              <p className="text-sm text-slate-500">
                Nicaragua exige RUC de 14 caracteres; clientes de otros países aceptan identificación fiscal abierta.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openClientForm()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark self-start whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" /> Nuevo Cliente
            </button>
          </div>

          <div className="relative bg-white rounded-xl border border-slate-200">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por razón social, nombre comercial, país o RUC..."
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl focus:outline-none"
            />
          </div>

          <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100">
            {filteredClients.map((c) => (
              <div
                key={c.id}
                onClick={() => loadClientDetail(c)}
                className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer transition-colors"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-mcqc-dark truncate">{c.legal_name}</p>
                  <p className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5 mt-0.5">
                    <span>{c.trade_name || 'Sin nombre comercial'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{countryLabel(c.country)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">RUC: {c.ruc}</span>
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {c.is_iva_exempt && (
                    <span className="text-xs font-medium text-amber-700">Exonerado IVA</span>
                  )}
                  <span className={`text-xs font-medium ${c.status === 'active' ? 'text-emerald-700' : 'text-slate-400'}`}>
                    {c.status === 'active' ? 'Activo' : 'Inactivo'}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      openClientForm(c);
                    }}
                    className="p-1.5 text-slate-500 hover:bg-slate-200 rounded-lg"
                    title="Editar"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
            {filteredClients.length === 0 && (
              <p className="p-8 text-center text-sm text-slate-500">No hay clientes que coincidan.</p>
            )}
          </div>
        </div>
      )}

      <Modal open={clientModal} onClose={() => setClientModal(false)} title={editingClient ? 'Editar Cliente' : 'Nuevo Cliente'}>
        <form onSubmit={saveClient} className="space-y-3">
          {clientErr && (
            <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{clientErr}</div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Razón social *</label>
            <input required value={cLegal} onChange={(e) => setCLegal(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nombre comercial</label>
            <input value={cTrade} onChange={(e) => setCTrade(e.target.value)} className={inputCls} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">País *</label>
              <select
                value={cCountry}
                onChange={(e) => {
                  const next = e.target.value;
                  setCCountry(next);
                  if (next === 'NI') setCRuc((prev) => formatRucInput(prev, 'NI'));
                }}
                className={`${inputCls} bg-white`}
              >
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Estado</label>
              <select value={cStatus} onChange={(e) => setCStatus(e.target.value as 'active' | 'inactive')} className={`${inputCls} bg-white`}>
                <option value="active">Activo</option>
                <option value="inactive">Inactivo</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {cCountry === 'NI' ? 'RUC * (14 caracteres)' : 'RUC / Identificación fiscal * (formato libre)'}
            </label>
            <input
              required
              placeholder={cCountry === 'NI' ? 'J0310000123456' : 'Ej. 155612345-2-2016 DV 12'}
              value={cRuc}
              maxLength={cCountry === 'NI' ? 14 : 40}
              onChange={(e) => setCRuc(formatRucInput(e.target.value, cCountry))}
              className={`${inputCls} font-mono tracking-wide`}
            />
            {cCountry === 'NI' && (
              <p className={`text-xs mt-1 ${cRuc.length === 14 ? 'text-emerald-600' : 'text-slate-400'}`}>
                {cRuc.length}/14 caracteres
              </p>
            )}
          </div>
          {clientMatches.length > 0 && (
            <div className="p-3 text-xs bg-amber-50 border border-amber-200 rounded-lg space-y-1">
              <p className="font-semibold text-amber-800 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" /> Posibles clientes similares
              </p>
              {clientMatches.map((m) => (
                <p key={m.id} className="text-amber-900">
                  {m.legal_name} · {m.ruc}
                </p>
              ))}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notas</label>
            <textarea rows={2} value={cNotes} onChange={(e) => setCNotes(e.target.value)} className={inputCls} />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700 pt-1">
            <input type="checkbox" checked={cIvaExempt} onChange={(e) => setCIvaExempt(e.target.checked)} />
            Cliente exonerado de IVA (IVA 0 %)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setClientModal(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingClient}
              className="px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark disabled:opacity-60"
            >
              {savingClient ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={contactModal} onClose={() => setContactModal(false)} title={editingContact ? 'Editar Contacto' : 'Nuevo Contacto'}>
        <form onSubmit={saveContact} className="space-y-3">
          {contactErr && (
            <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{contactErr}</div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <input required placeholder="Nombre *" value={kFirst} onChange={(e) => setKFirst(e.target.value)} className={inputCls} />
            <input required placeholder="Apellido *" value={kLast} onChange={(e) => setKLast(e.target.value)} className={inputCls} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select value={kDept} onChange={(e) => setKDept(e.target.value)} className={`${inputCls} bg-white`}>
              {Object.entries(DEPARTMENTS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <select value={kStatus} onChange={(e) => setKStatus(e.target.value as 'active' | 'inactive')} className={`${inputCls} bg-white`}>
              <option value="active">Activo</option>
              <option value="inactive">Inactivo</option>
            </select>
          </div>
          <input type="email" placeholder="Correo electrónico" value={kEmail} onChange={(e) => setKEmail(e.target.value)} className={inputCls} />
          <div>
            <input
              placeholder="WhatsApp (+50588758899)"
              value={kWhatsapp}
              onChange={(e) => setKWhatsapp(e.target.value)}
              onBlur={() => setKWhatsapp(normalizeWhatsapp(kWhatsapp))}
              className={inputCls}
            />
            <p className="text-xs text-slate-400 mt-1">Escribe los 8 dígitos y se agrega +505 automáticamente.</p>
          </div>
          {contactMatches.length > 0 && (
            <div className="p-3 text-xs bg-amber-50 border border-amber-200 rounded-lg space-y-1">
              <p className="font-semibold text-amber-800 flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5" /> Posibles contactos ya registrados
              </p>
              {contactMatches.map((m) => {
                const owner = clients.find((c) => c.id === m.client_id);
                return (
                  <p key={m.id} className="text-amber-900">
                    {m.full_name}
                    {owner && ` · ${owner.legal_name}`}
                    {m.email && ` · ${m.email}`}
                    {m.whatsapp && ` · ${m.whatsapp}`}
                  </p>
                );
              })}
            </div>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={kPrimary} onChange={(e) => setKPrimary(e.target.checked)} /> Contacto principal
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setContactModal(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingContact}
              className="px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark disabled:opacity-60"
            >
              {savingContact ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={addressModal} onClose={() => setAddressModal(false)} title={editingAddress ? 'Editar Dirección' : 'Nueva Dirección'}>
        <form onSubmit={saveAddress} className="space-y-3">
          {addressErr && (
            <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{addressErr}</div>
          )}
          <select value={aType} onChange={(e) => setAType(e.target.value as Address['type'])} className={`${inputCls} bg-white`}>
            {Object.entries(ADDRESS_TYPES).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
          <textarea required rows={2} placeholder="Dirección *" value={aAddress} onChange={(e) => setAAddress(e.target.value)} className={inputCls} />
          <select value={aGeo} onChange={(e) => setAGeo(e.target.value)} className={`${inputCls} bg-white`}>
            <option value="">Departamento (opcional)</option>
            {GEO_DEPARTMENTS.map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <input placeholder="Enlace de Google Maps" value={aMaps} onChange={(e) => setAMaps(e.target.value)} className={inputCls} />
          <input placeholder="Horario / notas" value={aSchedule} onChange={(e) => setASchedule(e.target.value)} className={inputCls} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={aPrimary} onChange={(e) => setAPrimary(e.target.checked)} /> Dirección principal de este tipo
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setAddressModal(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">
              Cancelar
            </button>
            <button
              type="submit"
              disabled={savingAddress}
              className="px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark disabled:opacity-60"
            >
              {savingAddress ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
