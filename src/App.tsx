import { useEffect, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, envProblem, isSupabaseConfigured } from './lib/supabase';
import {
  FALLBACK_OWNERS,
  FALLBACK_SETTINGS,
  FALLBACK_VOID_REASONS,
  fetchIsAdmin,
  fetchNorms,
  fetchOwners,
  fetchServices,
  fetchSettings,
  fetchVoidReasons,
  type AppSettings,
  type OfferOwner,
} from './lib/settings';
import { DEPARTMENTS, type Client, type Company, type NormItem, type ServiceItem, type VoidReasonItem } from './lib/types';
import Sidebar, { MODULES, type ModuleId } from './components/Sidebar';
import Dashboard from './components/Dashboard';
import Clients from './components/Clients';
import Contacts from './components/Contacts';
import Prospects from './components/Prospects';
import Offers, { type OfferDraftRequest } from './components/Offers';
import Operations from './components/Operations';
import Certificates from './components/Certificates';
import Invoices from './components/Invoices';
import Improve from './components/Improve';
import Ideas from './components/Ideas';
import Admin from './components/Admin';
import { Building2, ChevronRight, Lightbulb, Lock, LogOut, Mail, Plus } from 'lucide-react';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');

  const [settings, setSettings] = useState<AppSettings>(FALLBACK_SETTINGS);
  const [owners, setOwners] = useState<OfferOwner[]>(FALLBACK_OWNERS);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [norms, setNorms] = useState<NormItem[]>([]);
  const [voidReasons, setVoidReasons] = useState<VoidReasonItem[]>(FALLBACK_VOID_REASONS);
  const [isAdmin, setIsAdmin] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [clients, setClients] = useState<Client[]>([]);
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [contactCount, setContactCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Disparadores rápidos desde Header / Prospectos / Improve
  const [offerDraft, setOfferDraft] = useState<OfferDraftRequest | null>(null);
  const [ideaNewToken, setIdeaNewToken] = useState(0);
  const [invoiceSearchRequest, setInvoiceSearchRequest] = useState<{
    token: number;
    company?: Company;
    query: string;
  } | null>(null);

  async function loadClients() {
    const { data, error } = await supabase.from('clients').select('*').order('legal_name');
    if (error) setErrorMsg(error.message);
    else setClients((data || []) as Client[]);
  }

  async function loadContactCount() {
    const { count, error } = await supabase.from('client_contacts').select('*', { count: 'exact', head: true });
    if (!error) setContactCount(count || 0);
  }

  async function loadServicesCatalog() {
    const list = await fetchServices();
    if (list) setServices(list);
  }

  async function loadConfig(userId: string) {
    const [s, o, svc, nrm, vr, admin] = await Promise.all([
      fetchSettings(),
      fetchOwners(),
      fetchServices(),
      fetchNorms(),
      fetchVoidReasons(),
      fetchIsAdmin(userId),
    ]);
    setSettings(s ?? FALLBACK_SETTINGS);
    setOwners(o ?? FALLBACK_OWNERS);
    setServices(svc ?? []);
    setNorms(nrm ?? []);
    setVoidReasons(vr ?? FALLBACK_VOID_REASONS);
    setIsAdmin(admin);
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }: { data: { session: Session | null } }) => {
      setSession(session);
      if (session) {
        loadClients();
        loadContactCount();
        loadConfig(session.user.id);
      }
      setLoading(false);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_e: unknown, newSession: Session | null) => {
      setSession(newSession);
      if (newSession) {
        loadClients();
        loadContactCount();
        loadConfig(newSession.user.id);
      } else {
        setClients([]);
        setSelectedClient(null);
        setContactCount(0);
        setSettings(FALLBACK_SETTINGS);
        setOwners(FALLBACK_OWNERS);
        setServices([]);
        setNorms([]);
        setVoidReasons(FALLBACK_VOID_REASONS);
        setIsAdmin(false);
        setActiveModule('dashboard');
      }
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);
    if (isSupabaseConfigured && envProblem) {
      setAuthError(envProblem);
      return;
    }
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim() || 'ftapia@multiconsultores.com',
      password: password || 'demo123',
    });
    if (error) {
      setAuthError('Correo o contraseña incorrectos: ' + error.message);
    }
  }

  function handleSelectModule(id: ModuleId) {
    setActiveModule(id);
    setSelectedClient(null);
  }

  function openClientById(clientId: string) {
    const client = clients.find((c) => c.id === clientId);
    if (!client) return;
    setActiveModule('clientes');
    setSelectedClient(client);
  }

  function triggerNewOffer(opts?: { clientId?: string; serviceId?: string; description?: string }) {
    setActiveModule('ofertas');
    setSelectedClient(null);
    setOfferDraft({
      token: Date.now(),
      clientId: opts?.clientId,
      serviceId: opts?.serviceId,
      description: opts?.description,
    });
  }

  function triggerNewIdea() {
    setActiveModule('ideas');
    setSelectedClient(null);
    setIdeaNewToken((t) => t + 1);
  }

  function openInvoiceReference(opts: { company?: Company; invoiceNumber: string }) {
    setActiveModule('facturacion');
    setSelectedClient(null);
    setInvoiceSearchRequest({
      token: Date.now(),
      company: opts.company,
      query: opts.invoiceNumber,
    });
  }

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center bg-mcqc-surface text-sm text-slate-500">Cargando OS...</div>;
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-mcqc-dark to-mcqc-petrol flex items-center justify-center p-4">
        <div className="w-full max-w-sm bg-white rounded-2xl shadow-xl overflow-hidden">
          <div className="bg-mcqc-dark p-6 text-white text-center">
            <h1 className="text-2xl font-bold">OS</h1>
            <p className="text-xs text-sky-200 mt-1">MultiConsultores · Qualitas Certification</p>
          </div>
          <form onSubmit={handleLogin} className="p-6 space-y-4">
            {authError && (
              <div className="p-3 text-xs bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{authError}</div>
            )}
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Correo</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="email"
                  required={isSupabaseConfigured}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="usuario@multiconsultores.com"
                  className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Contraseña</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="password"
                  required={isSupabaseConfigured}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              className="w-full py-2.5 px-4 bg-mcqc-petrol hover:bg-mcqc-dark text-white font-semibold rounded-lg"
            >
              Iniciar sesión
            </button>
          </form>
        </div>
      </div>
    );
  }

  const activeClients = clients.filter((c) => c.status === 'active').length;
  const currentModule = MODULES.find((m) => m.id === activeModule) ?? MODULES[0];
  const ActiveIcon = currentModule.icon;

  return (
    <div className="min-h-screen bg-mcqc-surface text-slate-800">
      <header className="sticky top-0 z-40 bg-mcqc-dark text-white px-4 sm:px-6 h-14 flex items-center justify-between gap-4 border-b border-white/10">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => handleSelectModule('dashboard')}
            className="flex items-center gap-2 font-bold text-base shrink-0 hover:text-teal-300 transition-colors whitespace-nowrap"
            title="Ir al Dashboard"
          >
            <Building2 className="w-5 h-5 text-teal-400" />
            <span>OS</span>
          </button>

          <span className="text-white/30 select-none">/</span>

          <div className="flex items-center gap-1.5 text-sm font-medium text-sky-100 min-w-0">
            <ActiveIcon className="w-4 h-4 text-teal-300 shrink-0" />
            {selectedClient && activeModule === 'clientes' ? (
              <button
                type="button"
                onClick={() => setSelectedClient(null)}
                className="hover:text-white hover:underline truncate"
              >
                {currentModule.label}
              </button>
            ) : (
              <span className="truncate">{currentModule.label}</span>
            )}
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
            onClick={() => triggerNewOffer()}
            className="inline-flex items-center gap-1 px-3 py-1.5 bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Nueva Oferta</span>
            <span className="sm:hidden">Oferta</span>
          </button>

          <button
            type="button"
            onClick={triggerNewIdea}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white/10 hover:bg-white/20 text-amber-200 font-medium rounded-lg transition-colors whitespace-nowrap"
          >
            <Lightbulb className="w-3.5 h-3.5 text-amber-300" />
            <span className="hidden sm:inline">Idea</span>
          </button>

          <span className="hidden lg:inline text-sky-200 pl-2 border-l border-white/15">{session.user.email}</span>
          <button
            type="button"
            onClick={() => supabase.auth.signOut()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white/10 hover:bg-white/20 rounded-lg transition-colors whitespace-nowrap"
            title="Cerrar sesión"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Salir</span>
          </button>
        </div>
      </header>

      <div className="flex">
        <Sidebar active={activeModule} onSelect={handleSelectModule} isAdmin={isAdmin} />
        <main className="flex-1 min-w-0 max-w-6xl mx-auto p-4 sm:p-6 space-y-5">
          {errorMsg && (
            <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg flex justify-between">
              <span>{errorMsg}</span>
              <button type="button" onClick={() => setErrorMsg(null)} className="underline text-xs">Cerrar</button>
            </div>
          )}

          {activeModule === 'dashboard' ? (
            <Dashboard
              activeClients={activeClients}
              totalClients={clients.length}
              totalContacts={contactCount}
              onNavigate={handleSelectModule}
            />
          ) : activeModule === 'contactos' ? (
            <Contacts
              clients={clients}
              departments={DEPARTMENTS}
              onOpenClient={openClientById}
              onSaved={loadContactCount}
            />
          ) : activeModule === 'prospectos' ? (
            <Prospects
              clients={clients}
              owners={owners}
              services={services}
              onDataChanged={async () => {
                await Promise.all([loadClients(), loadContactCount()]);
              }}
              onCreateOfferFromProspect={triggerNewOffer}
            />
          ) : activeModule === 'ofertas' ? (
            <Offers
              clients={clients}
              settings={settings}
              owners={owners}
              services={services}
              departments={DEPARTMENTS}
              draftRequest={offerDraft}
              onDataChanged={() => {
                loadClients();
                loadContactCount();
              }}
              onServicesChanged={loadServicesCatalog}
              onOpenOperations={() => handleSelectModule('operaciones')}
            />
          ) : activeModule === 'operaciones' ? (
            <Operations clients={clients} owners={owners} />
          ) : activeModule === 'certificados' ? (
            <Certificates clients={clients} />
          ) : activeModule === 'facturacion' ? (
            <Invoices
              clients={clients}
              settings={settings}
              services={services}
              isAdmin={isAdmin}
              voidReasons={voidReasons}
              searchRequest={invoiceSearchRequest}
              onServicesChanged={loadServicesCatalog}
            />
          ) : activeModule === 'improve' ? (
            <Improve clients={clients} isAdmin={isAdmin} onOpenInvoice={openInvoiceReference} />
          ) : activeModule === 'ideas' ? (
            <Ideas isAdmin={isAdmin} userId={session.user.id} openNewToken={ideaNewToken} />
          ) : activeModule === 'admin' && isAdmin ? (
            <Admin
              settings={settings}
              currentUserId={session.user.id}
              services={services}
              norms={norms}
              voidReasons={voidReasons}
              onChanged={() => loadConfig(session.user.id)}
            />
          ) : (
            <Clients
              clients={clients}
              selectedClient={selectedClient}
              onSelectClient={setSelectedClient}
              onClientsChanged={loadClients}
              onContactCountChanged={loadContactCount}
            />
          )}
        </main>
      </div>
    </div>
  );
}
