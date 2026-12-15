import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, envProblem } from './lib/supabase';
import { RUC_RE, WA_RE, normalizeWhatsapp } from './lib/validators';
import Sidebar, { MODULES, type ModuleId } from './components/Sidebar';
import Dashboard from './components/Dashboard';
import Contacts from './components/Contacts';
import Offers from './components/Offers';
import Certificates from './components/Certificates';
import Invoices from './components/Invoices';
import Admin from './components/Admin';
import Operations from './components/Operations';
import Ideas from './components/Ideas';
import {
  FALLBACK_OWNERS, FALLBACK_SETTINGS, fetchIsAdmin, fetchOwners, fetchSettings,
  type AppSettings, type OfferOwner,
} from './lib/settings';
import { useEscape } from './lib/useEscape';
import { clearOtherPrimaries, findDuplicateContactMessage } from './lib/contacts';
import {
  Building2, Plus, Search, Pencil, ArrowLeft, Mail, MessageCircle, LogOut, Users, Lock, AlertTriangle, MapPin, Lightbulb, ChevronRight,
} from 'lucide-react';

interface Client {
  id: string;
  legal_name: string;
  trade_name: string | null;
  ruc: string;
  status: 'active' | 'inactive';
  is_iva_exempt: boolean;
}

interface Contact {
  id: string;
  client_id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  department: string;
  email: string | null;
  whatsapp: string | null;
  is_primary: boolean;
  status: 'active' | 'inactive';
}

interface Address {
  id: string;
  client_id: string;
  type: 'proyecto' | 'contabilidad' | 'otra';
  address: string;
  geo_department: string | null;
  maps_url: string | null;
  schedule_notes: string | null;
  is_primary: boolean;
}

const ADDRESS_TYPES: Record<Address['type'], string> = {
  proyecto: 'Proyecto',
  contabilidad: 'Contabilidad (cheques y facturación)',
  otra: 'Otra',
};

const GEO_DEPARTMENTS = [
  'Boaco', 'Carazo', 'Chinandega', 'Chontales', 'Estelí', 'Granada', 'Jinotega', 'León',
  'Madriz', 'Managua', 'Masaya', 'Matagalpa', 'Nueva Segovia', 'Río San Juan', 'Rivas',
  'RACCN', 'RACCS',
];

interface ContactMatch {
  id: string;
  client_id: string;
  full_name: string;
  email: string | null;
  whatsapp: string | null;
}

// Las claves deben coincidir con la restricción de la base de datos (client_contacts_department_check).
const DEPARTMENTS: Record<string, string> = {
  contabilidad: 'Contabilidad',
  RRHH: 'RRHH',
  tesoreria: 'Tesorería',
  compras: 'Compras',
  tecnico: 'Técnico',
  administracion: 'Administración',
};


// Quita caracteres que rompen los filtros de PostgREST
function clean(s: string): string {
  return s.replace(/[,()%*\\"]/g, ' ').trim();
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');

  // Configuración de Administración: se lee al iniciar sesión. Mientras carga (o si falla) se usan los valores de respaldo.
  const [settings, setSettings] = useState<AppSettings>(FALLBACK_SETTINGS);
  const [owners, setOwners] = useState<OfferOwner[]>(FALLBACK_OWNERS);
  const [isAdmin, setIsAdmin] = useState(false);

  // Login con correo y contraseña
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [clients, setClients] = useState<Client[]>([]);
  const [search, setSearch] = useState('');
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [clientModal, setClientModal] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [cLegal, setCLegal] = useState('');
  const [cTrade, setCTrade] = useState('');
  const [cRuc, setCRuc] = useState('');
  const [cStatus, setCStatus] = useState<'active' | 'inactive'>('active');
  const [cIvaExempt, setCIvaExempt] = useState(false);

  const [contactModal, setContactModal] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [kFirst, setKFirst] = useState('');
  const [kLast, setKLast] = useState('');
  const [kDept, setKDept] = useState('administracion');
  const [kEmail, setKEmail] = useState('');
  const [kWhatsapp, setKWhatsapp] = useState('');
  const [kPrimary, setKPrimary] = useState(false);
  const [contactMatches, setContactMatches] = useState<ContactMatch[]>([]);
  const searchSeq = useRef(0);
  const [contactCount, setContactCount] = useState(0);

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addressModal, setAddressModal] = useState(false);
  const [editingAddress, setEditingAddress] = useState<Address | null>(null);
  const [aType, setAType] = useState<Address['type']>('proyecto');
  const [aAddress, setAAddress] = useState('');
  const [aGeo, setAGeo] = useState('');
  const [aMaps, setAMaps] = useState('');
  const [aSchedule, setASchedule] = useState('');
  const [aPrimary, setAPrimary] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) { loadClients(); loadContactCount(); loadConfig(session.user.id); }
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_e, newSession) => {
      setSession(newSession);
      if (newSession) { loadClients(); loadContactCount(); loadConfig(newSession.user.id); }
      else {
        setClients([]);
        setSelectedClient(null);
        setContactCount(0);
        setSettings(FALLBACK_SETTINGS);
        setOwners(FALLBACK_OWNERS);
        setIsAdmin(false);
        setActiveModule('dashboard');
      }
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  // Búsqueda de posibles contactos duplicados en TODA la base (todos los clientes)
  useEffect(() => {
    if (!contactModal) {
      setContactMatches([]);
      return;
    }
    const first = clean(kFirst);
    const last = clean(kLast);
    const mail = clean(kEmail).toLowerCase();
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
    }, 350);
    return () => clearTimeout(timer);
  }, [contactModal, kFirst, kLast, kEmail, kWhatsapp, editingContact]);

  // Esc cierra el formulario abierto de cliente, contacto o dirección (igual que el botón «Cancelar»)
  useEscape(clientModal || contactModal || addressModal, () => {
    if (clientModal) setClientModal(false);
    else if (contactModal) setContactModal(false);
    else setAddressModal(false);
  });

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    if (envProblem) {
      setAuthError(envProblem);
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      const isNetwork = error.name === 'AuthRetryableFetchError' || /fetch|network/i.test(error.message);
      setAuthError(
        isNetwork
          ? 'No se pudo conectar con Supabase. Revisa la URL del archivo .env y tu conexión a internet.'
          : 'Correo o contraseña incorrectos: ' + error.message
      );
    }
  }

  async function loadClients() {
    const { data, error } = await supabase.from('clients').select('*').order('legal_name');
    if (error) setErrorMsg(error.message);
    else setClients((data || []) as Client[]);
  }

  // Tipo de cambio, IVA, responsables de ofertas y rol del usuario
  async function loadConfig(userId: string) {
    const [s, o, admin] = await Promise.all([fetchSettings(), fetchOwners(), fetchIsAdmin(userId)]);
    setSettings(s ?? FALLBACK_SETTINGS);
    setOwners(o ?? FALLBACK_OWNERS);
    setIsAdmin(admin);
  }

  async function loadContactCount() {
    const { count, error } = await supabase
      .from('client_contacts')
      .select('*', { count: 'exact', head: true });
    if (!error) setContactCount(count || 0);
  }

  function openClientById(clientId: string) {
    const client = clients.find((c) => c.id === clientId);
    if (!client) return;
    setActiveModule('clientes');
    openClientDetail(client);
  }

  async function openClientDetail(client: Client) {
    setSelectedClient(client);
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
    if (contactsRes.error) setErrorMsg(contactsRes.error.message);
    else setContacts((contactsRes.data || []) as Contact[]);
    if (addressesRes.error) setErrorMsg(addressesRes.error.message);
    else setAddresses((addressesRes.data || []) as Address[]);
  }

  function openAddressForm(address?: Address) {
    setErrorMsg(null);
    setEditingAddress(address || null);
    const type = address?.type || 'proyecto';
    setAType(type);
    setAAddress(address?.address || '');
    setAGeo(address?.geo_department || '');
    setAMaps(address?.maps_url || '');
    setASchedule(address?.schedule_notes || '');
    // La primera dirección de cada tipo queda como principal por defecto
    setAPrimary(address ? address.is_primary : !addresses.some((a) => a.type === type));
    setAddressModal(true);
  }

  async function saveAddress(e: FormEvent) {
    e.preventDefault();
    if (!selectedClient) return;
    setErrorMsg(null);

    const maps = aMaps.trim();
    if (maps && !/^https?:\/\//i.test(maps)) {
      setErrorMsg('El enlace de Google Maps debe empezar con http:// o https://');
      return;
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

    // Solo puede haber una principal por cliente y tipo: quitamos la anterior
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
        setErrorMsg(clearError.message);
        return;
      }
    }

    const { error } = editingAddress
      ? await supabase.from('client_addresses').update(payload).eq('id', editingAddress.id)
      : await supabase.from('client_addresses').insert(payload);

    if (error) {
      setErrorMsg(error.message);
      return;
    }
    setAddressModal(false);
    await openClientDetail(selectedClient);
  }

  function openClientForm(client?: Client) {
    setErrorMsg(null);
    setEditingClient(client || null);
    setCLegal(client?.legal_name || '');
    setCTrade(client?.trade_name || '');
    setCRuc(client?.ruc || '');
    setCStatus(client?.status || 'active');
    setCIvaExempt(client?.is_iva_exempt || false);
    setClientModal(true);
  }

  // Clientes que ya existen y se parecen a lo que se está escribiendo
  const rucNorm = cRuc.trim().toUpperCase();
  const legalQ = cLegal.trim().toLowerCase();
  const tradeQ = cTrade.trim().toLowerCase();
  const clientMatches = clientModal
    ? clients.filter((c) => {
        if (c.id === editingClient?.id) return false;
        if (rucNorm.length >= 4 && c.ruc.includes(rucNorm)) return true;
        const names = [c.legal_name, c.trade_name || ''].map((n) => n.toLowerCase());
        return [legalQ, tradeQ].some(
          (q) => q.length >= 3 && names.some((n) => n.includes(q) || (n.length >= 3 && q.includes(n)))
        );
      }).slice(0, 5)
    : [];
  const rucTaken = clientMatches.find((c) => c.ruc === rucNorm);

  async function saveClient(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    const ruc = cRuc.trim().toUpperCase();
    if (!RUC_RE.test(ruc)) {
      setErrorMsg('El RUC debe tener exactamente 14 caracteres (letras mayúsculas y números, sin espacios ni guiones).');
      return;
    }
    if (rucTaken) {
      setErrorMsg(`Ese RUC ya está registrado para "${rucTaken.legal_name}".`);
      return;
    }

    const payload = {
      legal_name: cLegal.trim(),
      trade_name: cTrade.trim() || null,
      ruc,
      status: cStatus,
      is_iva_exempt: cIvaExempt,
    };

    const res = editingClient
      ? await supabase.from('clients').update(payload).eq('id', editingClient.id).select().single()
      : await supabase.from('clients').insert(payload).select().single();

    if (res.error) {
      setErrorMsg(
        res.error.code === '23505'
          ? 'Ese RUC ya está registrado en otro cliente.'
          : res.error.message
      );
      return;
    }
    setClientModal(false);
    await loadClients();
    if (selectedClient && editingClient?.id === selectedClient.id) {
      setSelectedClient(res.data as Client);
    }
  }

  function openContactForm(contact?: Contact) {
    setErrorMsg(null);
    setEditingContact(contact || null);
    setKFirst(contact?.first_name || '');
    setKLast(contact?.last_name || '');
    setKDept(contact?.department || 'administracion');
    setKEmail(contact?.email || '');
    setKWhatsapp(contact?.whatsapp || '');
    setKPrimary(contact?.is_primary || false);
    setContactMatches([]);
    setContactModal(true);
  }

  async function saveContact(e: FormEvent) {
    e.preventDefault();
    if (!selectedClient) return;
    setErrorMsg(null);

    const whatsapp = normalizeWhatsapp(kWhatsapp);
    if (whatsapp && !WA_RE.test(whatsapp)) {
      setErrorMsg('WhatsApp inválido. Usa el formato +50588758899 (o solo los 8 dígitos y se agrega +505).');
      return;
    }

    const mail = kEmail.trim().toLowerCase();

    // Se consulta la base de datos justo al guardar (no depende de la búsqueda en pantalla)
    const dupMsg = await findDuplicateContactMessage({ email: mail, whatsapp, excludeId: editingContact?.id });
    if (dupMsg) {
      setErrorMsg(dupMsg);
      return;
    }

    // Solo puede haber un contacto principal por cliente: se quita la marca al anterior
    if (kPrimary) {
      const clearErr = await clearOtherPrimaries(selectedClient.id, editingContact?.id);
      if (clearErr) {
        setErrorMsg(clearErr);
        return;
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
      status: editingContact?.status ?? 'active',
    };

    const { error } = editingContact
      ? await supabase.from('client_contacts').update(payload).eq('id', editingContact.id)
      : await supabase.from('client_contacts').insert(payload);

    if (error) {
      setErrorMsg(error.message);
      return;
    }
    setContactModal(false);
    await openClientDetail(selectedClient);
    loadContactCount();
  }

  function handleSelectModule(id: ModuleId) {
    setActiveModule(id);
    setSelectedClient(null);
  }

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-mcqc-surface">Cargando MCQC One...</div>;
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-mcqc-dark to-mcqc-petrol flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-white rounded-2xl shadow-xl overflow-hidden">
          <div className="bg-mcqc-dark p-6 text-white text-center">
            <h1 className="text-2xl font-bold">MCQC One</h1>
          </div>
          <form onSubmit={handleLogin} className="p-6 space-y-4">
            {envProblem && (
              <div className="p-3 text-xs bg-amber-50 text-amber-800 border border-amber-200 rounded-lg">
                <strong>Configuración incompleta.</strong> {envProblem}
              </div>
            )}
            {authError && (
              <div className="p-3 text-xs bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">
                {authError}
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Correo</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="usuario@empresa.com"
                  className="w-full pl-9 pr-3 py-2 border rounded-lg text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Contraseña</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-3 py-2 border rounded-lg text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 px-4 bg-mcqc-petrol hover:bg-mcqc-dark text-white font-semibold rounded-lg shadow"
            >
              Iniciar sesión
            </button>
          </form>
        </div>
      </div>
    );
  }

  const filteredClients = clients.filter((c) => {
    const q = search.toLowerCase();
    return (
      c.legal_name.toLowerCase().includes(q) ||
      (c.trade_name || '').toLowerCase().includes(q) ||
      (c.ruc || '').toLowerCase().includes(q)
    );
  });

  const activeClients = clients.filter((c) => c.status === 'active').length;
  const currentModule = MODULES.find((m) => m.id === activeModule) ?? MODULES[0];
  const ActiveIcon = currentModule.icon;

  return (
    <div className="min-h-screen bg-mcqc-surface text-slate-800">
      <header className="sticky top-0 z-40 bg-mcqc-dark text-white px-4 sm:px-6 h-16 flex items-center justify-between gap-3 border-b border-white/10">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => handleSelectModule('dashboard')}
            className="flex items-center gap-2 font-bold text-base sm:text-lg shrink-0 hover:text-teal-300 transition-colors"
            title="Ir al Dashboard"
          >
            <Building2 className="w-5 h-5 text-teal-400" />
            <span>MCQC One</span>
          </button>

          <span className="text-white/30 select-none">/</span>

          <div className="flex items-center gap-1.5 text-sm font-medium text-sky-100 min-w-0">
            <ActiveIcon className="w-4 h-4 text-teal-300 shrink-0" />
            <span className="truncate">{currentModule.label}</span>
            {selectedClient && activeModule === 'clientes' && (
              <>
                <ChevronRight className="w-3.5 h-3.5 text-white/40 shrink-0" />
                <span className="truncate text-teal-300 font-semibold">
                  {selectedClient.trade_name || selectedClient.legal_name}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 text-xs shrink-0">
          <button
            type="button"
            onClick={() => handleSelectModule('ofertas')}
            className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold rounded-lg transition-colors"
            title="Ir a Ofertas"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Nueva Oferta</span>
            <span className="sm:hidden">Oferta</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelectModule('ideas')}
            className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 bg-amber-400/15 hover:bg-amber-400/25 text-amber-200 border border-amber-300/20 font-medium rounded-lg transition-colors"
            title="Ir a Ideas y roadmap"
          >
            <Lightbulb className="w-3.5 h-3.5 text-amber-300" />
            <span className="hidden sm:inline">Idea</span>
          </button>

          <span className="hidden md:inline text-sky-200 pl-2 border-l border-white/15">
            {session.user.email}
          </span>

          <button
            type="button"
            onClick={() => supabase.auth.signOut()}
            className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 bg-white/10 hover:bg-white/20 rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Salir</span>
          </button>
        </div>
      </header>

      <div className="flex">
      <Sidebar active={activeModule} onSelect={handleSelectModule} isAdmin={isAdmin} />
      <main className="flex-1 min-w-0 max-w-5xl mx-auto p-4 sm:p-6 space-y-5">
        {errorMsg && !clientModal && !contactModal && !addressModal && (
          <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg flex justify-between">
            <span>{errorMsg}</span>
            <button onClick={() => setErrorMsg(null)} className="underline text-xs">Cerrar</button>
          </div>
        )}

        {activeModule === 'dashboard' ? (
          <Dashboard activeClients={activeClients} totalClients={clients.length} totalContacts={contactCount} />
        ) : activeModule === 'contactos' ? (
          <Contacts clients={clients} departments={DEPARTMENTS} onOpenClient={openClientById} onSaved={loadContactCount} />
        ) : activeModule === 'ofertas' ? (
          <Offers
            clients={clients}
            settings={settings}
            owners={owners}
            departments={DEPARTMENTS}
            onDataChanged={() => { loadClients(); loadContactCount(); }}
            onOpenOperations={() => setActiveModule('operaciones')}
          />
        ) : activeModule === 'operaciones' ? (
          <Operations clients={clients} owners={owners} />
        ) : activeModule === 'certificados' ? (
          <Certificates clients={clients} />
        ) : activeModule === 'facturacion' ? (
          <Invoices clients={clients} settings={settings} />
        ) : activeModule === 'ideas' ? (
          <Ideas isAdmin={isAdmin} userId={session.user.id} />
        ) : activeModule === 'admin' && isAdmin ? (
          <Admin
            settings={settings}
            owners={owners}
            userEmail={session.user.email ?? ''}
            onChanged={() => loadConfig(session.user.id)}
          />
        ) : selectedClient ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                onClick={() => setSelectedClient(null)}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-mcqc-petrol hover:underline"
              >
                <ArrowLeft className="w-4 h-4" /> Volver a clientes
              </button>
              <button
                onClick={() => openClientForm(selectedClient)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm bg-white border rounded-lg hover:bg-slate-50"
              >
                <Pencil className="w-4 h-4" /> Editar cliente
              </button>
            </div>

            <div className="bg-white p-5 rounded-xl border shadow-sm space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xl font-bold text-mcqc-dark">{selectedClient.legal_name}</h2>
                <div className="flex items-center gap-2">
                  {selectedClient.is_iva_exempt && (
                    <span className="px-2.5 py-0.5 text-xs rounded-full bg-amber-50 text-amber-700 font-medium">
                      Exonerado de IVA
                    </span>
                  )}
                  <span className={`px-2.5 py-0.5 text-xs rounded-full ${selectedClient.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                    {selectedClient.status === 'active' ? 'Activo' : 'Inactivo'}
                  </span>
                </div>
              </div>
              <p className="text-sm text-slate-500">
                {selectedClient.trade_name || 'Sin nombre comercial'} • RUC: {selectedClient.ruc}
              </p>
            </div>

            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-mcqc-dark flex items-center gap-2">
                <Users className="w-4 h-4" /> Contactos ({contacts.length})
              </h3>
              <button
                onClick={() => openContactForm()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark"
              >
                <Plus className="w-4 h-4" /> Nuevo Contacto
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {contacts.map((ct) => (
                <div key={ct.id} className="bg-white p-4 rounded-xl border shadow-sm space-y-2">
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="font-semibold text-mcqc-dark">
                        {ct.first_name} {ct.last_name} {ct.is_primary && <span className="text-[11px] text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full ml-1">Principal</span>}
                      </p>
                      <p className="text-xs text-slate-500">{DEPARTMENTS[ct.department] || ct.department}</p>
                    </div>
                    <button onClick={() => openContactForm(ct)} className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg">
                      <Pencil className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="text-xs text-slate-600 space-y-1">
                    {ct.email && <p className="flex items-center gap-1.5"><Mail className="w-3.5 h-3.5" /> {ct.email}</p>}
                    {ct.whatsapp && (
                      <a href={`https://wa.me/${ct.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-emerald-700 font-medium hover:underline">
                        <MessageCircle className="w-3.5 h-3.5" /> WhatsApp: {ct.whatsapp}
                      </a>
                    )}
                  </div>
                </div>
              ))}
              {contacts.length === 0 && (
                <p className="text-sm text-slate-500 col-span-full bg-white p-6 rounded-xl border text-center">
                  Este cliente aún no tiene contactos registrados.
                </p>
              )}
            </div>

            <div className="flex items-center justify-between pt-2">
              <h3 className="text-base font-bold text-mcqc-dark flex items-center gap-2">
                <MapPin className="w-4 h-4" /> Direcciones ({addresses.length})
              </h3>
              <button
                onClick={() => openAddressForm()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark"
              >
                <Plus className="w-4 h-4" /> Nueva Dirección
              </button>
            </div>

            {(['proyecto', 'contabilidad', 'otra'] as const).map((type) => {
              const list = addresses.filter((a) => a.type === type);
              if (list.length === 0) return null;
              return (
                <div key={type} className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{ADDRESS_TYPES[type]}</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {list.map((a) => (
                      <div key={a.id} className="bg-white p-4 rounded-xl border shadow-sm space-y-2">
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <p className="text-sm font-semibold text-mcqc-dark">
                              {a.address} {a.is_primary && <span className="text-[11px] text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full ml-1">Principal</span>}
                            </p>
                            {a.geo_department && <p className="text-xs text-slate-500">{a.geo_department}</p>}
                          </div>
                          <button onClick={() => openAddressForm(a)} className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg">
                            <Pencil className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="text-xs text-slate-600 space-y-1">
                          {a.schedule_notes && <p className="text-slate-500">Horario/notas: {a.schedule_notes}</p>}
                          {a.maps_url && (
                            <a href={a.maps_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-mcqc-petrol font-medium hover:underline">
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
              <p className="text-sm text-slate-500 bg-white p-6 rounded-xl border text-center">
                Este cliente aún no tiene direcciones registradas.
              </p>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h1 className="text-2xl font-bold text-mcqc-dark">Empresas Clientes</h1>
              <button
                onClick={() => openClientForm()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark self-start"
              >
                <Plus className="w-4 h-4" /> Nuevo Cliente
              </button>
            </div>

            <div className="relative bg-white rounded-xl border">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por razón social, nombre comercial o RUC..."
                className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl focus:outline-none"
              />
            </div>

            <div className="bg-white rounded-xl border shadow-sm divide-y">
              {filteredClients.map((c) => (
                <div
                  key={c.id}
                  onClick={() => openClientDetail(c)}
                  className="p-4 flex items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer"
                >
                  <div>
                    <p className="font-semibold text-mcqc-dark">{c.legal_name}</p>
                    <p className="text-xs text-slate-500">
                      {c.trade_name || 'Sin nombre comercial'} • RUC: {c.ruc}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {c.is_iva_exempt && (
                      <span className="px-2.5 py-0.5 text-xs rounded-full bg-amber-50 text-amber-700">
                        Exonerado IVA
                      </span>
                    )}
                    <span className={`px-2.5 py-0.5 text-xs rounded-full ${c.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                      {c.status === 'active' ? 'Activo' : 'Inactivo'}
                    </span>
                    <button
                      onClick={(e) => { e.stopPropagation(); openClientForm(c); }}
                      className="p-1.5 text-slate-500 hover:bg-slate-200 rounded-lg"
                      title="Editar"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
              {filteredClients.length === 0 && (
                <p className="p-8 text-center text-sm text-slate-500">No hay clientes registrados aún.</p>
              )}
            </div>
          </div>
        )}
      </main>
      </div>

      {clientModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={saveClient} className="bg-white w-full max-w-md rounded-xl p-6 space-y-3 shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-mcqc-dark">{editingClient ? 'Editar Cliente' : 'Nuevo Cliente'}</h3>

            {errorMsg && (
              <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{errorMsg}</div>
            )}

            <input required placeholder="Razón social *" value={cLegal} onChange={(e) => setCLegal(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            <input placeholder="Nombre comercial" value={cTrade} onChange={(e) => setCTrade(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            <div>
              <input
                required
                placeholder="RUC * (14 caracteres)"
                value={cRuc}
                maxLength={14}
                onChange={(e) => setCRuc(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                className="w-full px-3 py-2 text-sm border rounded-lg font-mono tracking-wide"
              />
              <p className={`text-xs mt-1 ${cRuc.length === 14 ? 'text-emerald-600' : 'text-slate-400'}`}>
                {cRuc.length}/14 caracteres
              </p>
            </div>

            {clientMatches.length > 0 && (
              <div className="p-3 text-xs bg-amber-50 border border-amber-200 rounded-lg space-y-1.5">
                <p className="font-semibold text-amber-800 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" /> Ya existen clientes parecidos
                </p>
                {clientMatches.map((c) => (
                  <p key={c.id} className="text-amber-900">
                    {c.legal_name} <span className="text-amber-700">• RUC: {c.ruc}</span>
                  </p>
                ))}
              </div>
            )}

            <select value={cStatus} onChange={(e) => setCStatus(e.target.value as 'active' | 'inactive')} className="w-full px-3 py-2 text-sm border rounded-lg bg-white">
              <option value="active">Activo</option>
              <option value="inactive">Inactivo</option>
            </select>

            <label className="flex items-center gap-2 text-sm text-slate-700 pt-1">
              <input type="checkbox" checked={cIvaExempt} onChange={(e) => setCIvaExempt(e.target.checked)} />
              Cliente exonerado de IVA (IVA 0 %)
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setClientModal(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancelar</button>
              <button type="submit" className="px-4 py-2 text-sm bg-mcqc-petrol text-white rounded-lg">Guardar</button>
            </div>
          </form>
        </div>
      )}

      {contactModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={saveContact} className="bg-white w-full max-w-md rounded-xl p-6 space-y-3 shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-mcqc-dark">{editingContact ? 'Editar Contacto' : 'Nuevo Contacto'}</h3>

            {errorMsg && (
              <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{errorMsg}</div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Nombre *" value={kFirst} onChange={(e) => setKFirst(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
              <input required placeholder="Apellido *" value={kLast} onChange={(e) => setKLast(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
            <select value={kDept} onChange={(e) => setKDept(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg bg-white">
              {Object.entries(DEPARTMENTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <input type="email" placeholder="Correo electrónico" value={kEmail} onChange={(e) => setKEmail(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            <div>
              <input
                placeholder="WhatsApp (+50588758899)"
                value={kWhatsapp}
                onChange={(e) => setKWhatsapp(e.target.value)}
                onBlur={() => setKWhatsapp(normalizeWhatsapp(kWhatsapp))}
                className="w-full px-3 py-2 text-sm border rounded-lg"
              />
              <p className="text-xs text-slate-400 mt-1">Escribe los 8 dígitos y se agrega +505 automáticamente.</p>
            </div>

            {contactMatches.length > 0 && (
              <div className="p-3 text-xs bg-amber-50 border border-amber-200 rounded-lg space-y-1.5">
                <p className="font-semibold text-amber-800 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" /> Posibles contactos ya registrados
                </p>
                {contactMatches.map((m) => {
                  const owner = clients.find((c) => c.id === m.client_id);
                  return (
                    <p key={m.id} className="text-amber-900">
                      {m.full_name}
                      {owner && <span className="text-amber-700"> • {owner.legal_name}</span>}
                      {m.email && <span className="text-amber-700"> • {m.email}</span>}
                      {m.whatsapp && <span className="text-amber-700"> • {m.whatsapp}</span>}
                    </p>
                  );
                })}
              </div>
            )}

            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={kPrimary} onChange={(e) => setKPrimary(e.target.checked)} /> Contacto principal
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setContactModal(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancelar</button>
              <button type="submit" className="px-4 py-2 text-sm bg-mcqc-petrol text-white rounded-lg">Guardar</button>
            </div>
          </form>
        </div>
      )}

      {addressModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={saveAddress} className="bg-white w-full max-w-md rounded-xl p-6 space-y-3 shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-mcqc-dark">{editingAddress ? 'Editar Dirección' : 'Nueva Dirección'}</h3>

            {errorMsg && (
              <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{errorMsg}</div>
            )}

            <select value={aType} onChange={(e) => setAType(e.target.value as Address['type'])} className="w-full px-3 py-2 text-sm border rounded-lg bg-white">
              {Object.entries(ADDRESS_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <textarea required rows={2} placeholder="Dirección *" value={aAddress} onChange={(e) => setAAddress(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            <select value={aGeo} onChange={(e) => setAGeo(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg bg-white">
              <option value="">Departamento</option>
              {GEO_DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
            <input placeholder="Enlace de Google Maps" value={aMaps} onChange={(e) => setAMaps(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            <input placeholder="Horario / notas (ej. cheques martes y jueves 2-4 pm)" value={aSchedule} onChange={(e) => setASchedule(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={aPrimary} onChange={(e) => setAPrimary(e.target.checked)} /> Dirección principal de este tipo
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setAddressModal(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancelar</button>
              <button type="submit" className="px-4 py-2 text-sm bg-mcqc-petrol text-white rounded-lg">Guardar</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
