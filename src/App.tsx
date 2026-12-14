import { useEffect, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import {
  Building2, Plus, Search, Pencil, ArrowLeft, Phone, Mail, MessageCircle, LogOut, Users, Lock,
} from 'lucide-react';

interface Client {
  id: string;
  legal_name: string;
  trade_name: string | null;
  ruc: string | null;
  status: 'active' | 'inactive';
  notes: string | null;
}

interface Contact {
  id: string;
  client_id: string;
  full_name: string;
  position: string | null;
  department: string;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  is_primary: boolean;
  status: 'active' | 'inactive';
}

const DEPARTMENTS: Record<string, string> = {
  contabilidad: 'Contabilidad',
  CxC: 'Cuentas por Cobrar (CxC)',
  RRHH: 'RRHH',
  tesoreria: 'Tesorería',
  compras: 'Compras',
  ambiente: 'Ambiente',
  inocuidad: 'Inocuidad',
  calidad: 'Calidad',
  administracion: 'Administración',
  otro: 'Otro',
};

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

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
  const [cNotes, setCNotes] = useState('');

  const [contactModal, setContactModal] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [kName, setKName] = useState('');
  const [kPos, setKPos] = useState('');
  const [kDept, setKDept] = useState('administracion');
  const [kEmail, setKEmail] = useState('');
  const [kPhone, setKPhone] = useState('');
  const [kWhatsapp, setKWhatsapp] = useState('');
  const [kPrimary, setKPrimary] = useState(false);

  const hasEnv = Boolean(
    import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY
  );

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) loadClients();
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_e, newSession) => {
      setSession(newSession);
      if (newSession) loadClients();
      else {
        setClients([]);
        setSelectedClient(null);
      }
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) setAuthError('Correo o contraseña incorrectos: ' + error.message);
  }

  async function loadClients() {
    const { data, error } = await supabase.from('clients').select('*').order('legal_name');
    if (error) setErrorMsg(error.message);
    else setClients((data || []) as Client[]);
  }

  async function openClientDetail(client: Client) {
    setSelectedClient(client);
    const { data, error } = await supabase
      .from('client_contacts')
      .select('*')
      .eq('client_id', client.id)
      .order('is_primary', { ascending: false });
    if (error) setErrorMsg(error.message);
    else setContacts((data || []) as Contact[]);
  }

  function openClientForm(client?: Client) {
    setErrorMsg(null);
    setEditingClient(client || null);
    setCLegal(client?.legal_name || '');
    setCTrade(client?.trade_name || '');
    setCRuc(client?.ruc || '');
    setCStatus(client?.status || 'active');
    setCNotes(client?.notes || '');
    setClientModal(true);
  }

  async function saveClient(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    const payload = {
      legal_name: cLegal.trim(),
      trade_name: cTrade.trim() || null,
      ruc: cRuc.trim() || null,
      status: cStatus,
      notes: cNotes.trim() || null,
    };

    const res = editingClient
      ? await supabase.from('clients').update(payload).eq('id', editingClient.id).select().single()
      : await supabase.from('clients').insert(payload).select().single();

    if (res.error) {
      setErrorMsg(res.error.message);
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
    setKName(contact?.full_name || '');
    setKPos(contact?.position || '');
    setKDept(contact?.department || 'administracion');
    setKEmail(contact?.email || '');
    setKPhone(contact?.phone || '');
    setKWhatsapp(contact?.whatsapp || '');
    setKPrimary(contact?.is_primary || false);
    setContactModal(true);
  }

  async function saveContact(e: FormEvent) {
    e.preventDefault();
    if (!selectedClient) return;
    setErrorMsg(null);
    const payload = {
      client_id: selectedClient.id,
      full_name: kName.trim(),
      position: kPos.trim() || null,
      department: kDept,
      email: kEmail.trim() || null,
      phone: kPhone.trim() || null,
      whatsapp: kWhatsapp.trim() || null,
      is_primary: kPrimary,
      status: 'active',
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
            <p className="text-xs text-sky-200 mt-1">MultiConsultores & Qualitas Certification</p>
          </div>
          <form onSubmit={handleLogin} className="p-6 space-y-4">
            {!hasEnv && (
              <div className="p-3 text-xs bg-amber-50 text-amber-800 border border-amber-200 rounded-lg">
                Falta configurar <strong>.env</strong> con tu URL y clave de Supabase.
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

  return (
    <div className="min-h-screen bg-mcqc-surface text-slate-800">
      <header className="bg-mcqc-dark text-white px-4 sm:px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2 font-bold text-lg">
          <Building2 className="w-5 h-5 text-teal-400" /> MCQC One
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="hidden sm:inline text-sky-200">{session.user.email}</span>
          <button
            onClick={() => supabase.auth.signOut()}
            className="inline-flex items-center gap-1 px-3 py-1.5 bg-white/10 hover:bg-white/20 rounded-lg"
          >
            <LogOut className="w-3.5 h-3.5" /> Salir
          </button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-4 sm:p-6 space-y-5">
        {errorMsg && (
          <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg flex justify-between">
            <span>{errorMsg}</span>
            <button onClick={() => setErrorMsg(null)} className="underline text-xs">Cerrar</button>
          </div>
        )}

        {selectedClient ? (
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
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold text-mcqc-dark">{selectedClient.legal_name}</h2>
                <span className={`px-2.5 py-0.5 text-xs rounded-full ${selectedClient.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                  {selectedClient.status === 'active' ? 'Activo' : 'Inactivo'}
                </span>
              </div>
              <p className="text-sm text-slate-500">
                {selectedClient.trade_name || 'Sin nombre comercial'} • RUC: {selectedClient.ruc || 'Pendiente'}
              </p>
              {selectedClient.notes && <p className="text-sm text-slate-600 pt-2">{selectedClient.notes}</p>}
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
                        {ct.full_name} {ct.is_primary && <span className="text-[11px] text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full ml-1">Principal</span>}
                      </p>
                      <p className="text-xs text-slate-500">{ct.position || 'Sin cargo'} • {DEPARTMENTS[ct.department]}</p>
                    </div>
                    <button onClick={() => openContactForm(ct)} className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg">
                      <Pencil className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="text-xs text-slate-600 space-y-1">
                    {ct.email && <p className="flex items-center gap-1.5"><Mail className="w-3.5 h-3.5" /> {ct.email}</p>}
                    {ct.phone && <p className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5" /> {ct.phone}</p>}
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
                      {c.trade_name || 'Sin nombre comercial'} • RUC: {c.ruc || 'Pendiente'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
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

      {clientModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={saveClient} className="bg-white w-full max-w-md rounded-xl p-6 space-y-3 shadow-xl">
            <h3 className="text-lg font-bold text-mcqc-dark">{editingClient ? 'Editar Cliente' : 'Nuevo Cliente'}</h3>
            <input required placeholder="Razón social *" value={cLegal} onChange={(e) => setCLegal(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            <input placeholder="Nombre comercial" value={cTrade} onChange={(e) => setCTrade(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            <input placeholder="RUC" value={cRuc} onChange={(e) => setCRuc(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            <select value={cStatus} onChange={(e) => setCStatus(e.target.value as 'active' | 'inactive')} className="w-full px-3 py-2 text-sm border rounded-lg bg-white">
              <option value="active">Activo</option>
              <option value="inactive">Inactivo</option>
            </select>
            <textarea rows={2} placeholder="Observaciones" value={cNotes} onChange={(e) => setCNotes(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setClientModal(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancelar</button>
              <button type="submit" className="px-4 py-2 text-sm bg-mcqc-petrol text-white rounded-lg">Guardar</button>
            </div>
          </form>
        </div>
      )}

      {contactModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={saveContact} className="bg-white w-full max-w-md rounded-xl p-6 space-y-3 shadow-xl">
            <h3 className="text-lg font-bold text-mcqc-dark">{editingContact ? 'Editar Contacto' : 'Nuevo Contacto'}</h3>
            <input required placeholder="Nombre completo *" value={kName} onChange={(e) => setKName(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            <input placeholder="Cargo" value={kPos} onChange={(e) => setKPos(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            <select value={kDept} onChange={(e) => setKDept(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg bg-white">
              {Object.entries(DEPARTMENTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <input type="email" placeholder="Correo electrónico" value={kEmail} onChange={(e) => setKEmail(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Teléfono" value={kPhone} onChange={(e) => setKPhone(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
              <input placeholder="WhatsApp" value={kWhatsapp} onChange={(e) => setKWhatsapp(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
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
    </div>
  );
}
