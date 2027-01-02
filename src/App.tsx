import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  supabase,
  envProblem,
  isSupabaseConfigured,
} from './lib/supabase';
import {
  FALLBACK_OWNERS,
  FALLBACK_SETTINGS,
  FALLBACK_VOID_REASONS,
  fetchCatalogOptions,
  fetchIsAdmin,
  fetchNorms,
  fetchOwners,
  fetchServices,
  fetchSettings,
  fetchVoidReasons,
  type AppSettings,
  type OfferOwner,
} from './lib/settings';
import {
  DEPARTMENTS,
  type Client,
  type Company,
  type NormItem,
  type ServiceCatalogOption,
  type ServiceItem,
  type VoidReasonItem,
} from './lib/types';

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
import AccountsReceivable from './components/AccountsReceivable';
import Receipts from './components/Receipts';
import Retentions from './components/Retentions';
import {
  Building2,
  ChevronRight,
  Lightbulb,
  Lock,
  LogOut,
  Mail,
  Menu,
  Plus,
} from 'lucide-react';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeModule, setActiveModule] =
    useState<ModuleId>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [settings, setSettings] =
    useState<AppSettings>(FALLBACK_SETTINGS);
  const [owners, setOwners] =
    useState<OfferOwner[]>(FALLBACK_OWNERS);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [catalogOptions, setCatalogOptions] = useState<
    ServiceCatalogOption[]
  >([]);
  const [norms, setNorms] = useState<NormItem[]>([]);
  const [voidReasons, setVoidReasons] =
    useState<VoidReasonItem[]>(FALLBACK_VOID_REASONS);
  const [departments, setDepartments] =
    useState<Record<string, string>>(DEPARTMENTS);
  const [isAdmin, setIsAdmin] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] =
    useState<string | null>(null);

  const [clients, setClients] = useState<Client[]>([]);
  const [selectedClient, setSelectedClient] =
    useState<Client | null>(null);
  const [contactCount, setContactCount] = useState(0);
  const [errorMsg, setErrorMsg] =
    useState<string | null>(null);

  const [offerDraft, setOfferDraft] =
    useState<OfferDraftRequest | null>(null);

  const [ideaNewToken, setIdeaNewToken] = useState(0);

  const [invoiceSearchRequest, setInvoiceSearchRequest] =
    useState<{
      token: number;
      company?: Company;
      query: string;
    } | null>(null);

  const lastSyncedUserId = useRef<string | null>(null);

  async function loadClients() {
    const { data, error } = await supabase
      .from('clients')
      .select('*')
      .order('legal_name');

    if (error) {
      setErrorMsg(error.message);
    } else {
      setClients((data || []) as Client[]);
    }
  }

  async function refreshClientsOnLogin(userId: string) {
    if (lastSyncedUserId.current !== userId) {
      lastSyncedUserId.current = userId;
      await supabase.rpc('refresh_client_activity_status');
    }
    await loadClients();
  }

  async function loadContactCount() {
    const { count, error } = await supabase
      .from('client_contact_links')
      .select('*', {
        count: 'exact',
        head: true,
      });

    if (!error) {
      setContactCount(count || 0);
    }
  }

  async function loadConfig(userId: string) {
    const [
      settingsResult,
      ownersResult,
      servicesResult,
      catalogOptionsResult,
      normsResult,
      voidReasonsResult,
      adminResult,
      departmentsResult,
    ] = await Promise.all([
      fetchSettings(),
      fetchOwners(),
      fetchServices(),
      fetchCatalogOptions(),
      fetchNorms(),
      fetchVoidReasons(),
      fetchIsAdmin(userId),
      supabase
        .from('contact_departments')
        .select('code, name')
        .eq('active', true)
        .order('sort_order')
        .order('name'),
    ]);

    setSettings(settingsResult ?? FALLBACK_SETTINGS);
    setOwners(ownersResult ?? FALLBACK_OWNERS);
    setServices(servicesResult ?? []);
    setCatalogOptions(catalogOptionsResult ?? []);
    setNorms(normsResult ?? []);
    setVoidReasons(
      voidReasonsResult ?? FALLBACK_VOID_REASONS
    );
    setIsAdmin(adminResult);

    if (departmentsResult.error) {
      setDepartments(DEPARTMENTS);
    } else {
      const departmentMap: Record<string, string> = {};

      (departmentsResult.data || []).forEach((item: { code: string; name: string }) => {
        departmentMap[item.code] = item.name;
      });

      setDepartments(
        Object.keys(departmentMap).length > 0
          ? departmentMap
          : DEPARTMENTS
      );
    }
  }

  useEffect(() => {
    supabase.auth
      .getSession()
      .then(
        ({
          data: { session },
        }: {
          data: { session: Session | null };
        }) => {
          setSession(session);

          if (session) {
            void refreshClientsOnLogin(session.user.id);
            loadContactCount();
            loadConfig(session.user.id);
          }

          setLoading(false);
        }
      );

    const { data: listener } =
      supabase.auth.onAuthStateChange(
        (_event: unknown, newSession: Session | null) => {
          setSession(newSession);

          if (newSession) {
            void refreshClientsOnLogin(newSession.user.id);
            loadContactCount();
            loadConfig(newSession.user.id);
          } else {
            lastSyncedUserId.current = null;
            setClients([]);
            setSelectedClient(null);
            setContactCount(0);
            setSettings(FALLBACK_SETTINGS);
            setOwners(FALLBACK_OWNERS);
            setServices([]);
            setCatalogOptions([]);
            setNorms([]);
            setVoidReasons(FALLBACK_VOID_REASONS);
            setDepartments(DEPARTMENTS);
            setIsAdmin(false);
            setActiveModule('dashboard');
          }
        }
      );

    return () => listener.subscription.unsubscribe();
  }, []);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setAuthError(null);

    if (isSupabaseConfigured && envProblem) {
      setAuthError(envProblem);
      return;
    }

    const loginEmail = isSupabaseConfigured
      ? email.trim()
      : email.trim() || 'ftapia@multiconsultores.com';
    const loginPassword = isSupabaseConfigured
      ? password
      : password || 'demo123';

    const { error } =
      await supabase.auth.signInWithPassword({
        email: loginEmail,
        password: loginPassword,
      });

    if (error) {
      const rawMsg = error.message || '';
      const lowerMsg = rawMsg.toLowerCase();
      if (lowerMsg.includes('invalid login credentials')) {
        setAuthError(
          'Correo o contraseña incorrectos. Verifica que coincidan con tu usuario en Supabase.'
        );
      } else if (lowerMsg.includes('email not confirmed')) {
        setAuthError(
          'Tu correo aún no ha sido confirmado en Supabase.'
        );
      } else if (lowerMsg.includes('banned')) {
        setAuthError(
          'Este usuario está deshabilitado en Supabase.'
        );
      } else if (lowerMsg.includes('failed to fetch')) {
        setAuthError(
          'No se pudo conectar con Supabase. Revisa VITE_SUPABASE_URL y tu conexión a internet.'
        );
      } else {
        setAuthError(
          'No se pudo iniciar sesión: ' + rawMsg
        );
      }
    }
  }

  function handleSelectModule(id: ModuleId) {
    setActiveModule(id);
    setSelectedClient(null);
    setSidebarOpen(false);
    if (id === 'admin' && session) {
      void loadConfig(session.user.id);
    }
  }

  function openClientById(clientId: string) {
    const client = clients.find(
      (item) => item.id === clientId
    );

    if (!client) return;

    setActiveModule('clientes');
    setSelectedClient(client);
  }

  function triggerNewOffer(opts?: {
    clientId?: string;
    serviceId?: string;
    norms?: string[];
    description?: string;
  }) {
    setActiveModule('ofertas');
    setSelectedClient(null);

    setOfferDraft({
      token: Date.now(),
      clientId: opts?.clientId,
      serviceId: opts?.serviceId,
      norms: opts?.norms,
      description: opts?.description,
    });
  }

  function triggerNewIdea() {
    setActiveModule('ideas');
    setSelectedClient(null);
    setIdeaNewToken((token) => token + 1);
  }

  function openInvoiceReference(opts: {
    company?: Company;
    invoiceNumber: string;
  }) {
    setActiveModule('facturacion');
    setSelectedClient(null);

    setInvoiceSearchRequest({
      token: Date.now(),
      company: opts.company,
      query: opts.invoiceNumber,
    });
  }

  function openInvoiceFromAccountsReceivable(
    company?: Company,
    invoiceNumber?: string
  ) {
    setActiveModule('facturacion');
    setSelectedClient(null);

    setInvoiceSearchRequest({
      token: Date.now(),
      company,
      query: invoiceNumber || '',
    });
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-mcqc-surface text-sm text-slate-500">
        Cargando OneOS...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-mcqc-dark to-mcqc-petrol p-4">
        <div className="w-full max-w-sm overflow-hidden rounded-2xl bg-white shadow-xl">
          <div className="bg-mcqc-dark p-6 text-center text-white">
            <h1 className="text-2xl font-bold">
              OneOS
            </h1>

            <p className="mt-1 text-xs text-sky-200">
              {import.meta.env.VITE_APP_VERSION ||
                'v1.0.0'}
            </p>
          </div>

          <form
            onSubmit={handleLogin}
            className="space-y-4 p-6"
          >
            {!isSupabaseConfigured && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
                Esta vista previa está en <strong>modo local de prueba</strong> (no está conectada a tu base de datos real). Para entrar con tu usuario y contraseña de Supabase, configura <code>VITE_SUPABASE_URL</code> y <code>VITE_SUPABASE_ANON_KEY</code> en los secretos del proyecto.
              </div>
            )}

            {authError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                {authError}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Correo
              </label>

              <div className="relative">
                <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />

                <input
                  type="email"
                  required={isSupabaseConfigured}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="usuario@multiconsultores.com"
                  className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Contraseña
              </label>

              <div className="relative">
                <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />

                <input
                  type="password"
                  required={isSupabaseConfigured}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-mcqc-petrol px-4 py-2.5 font-semibold text-white hover:bg-mcqc-dark"
            >
              Iniciar sesión
            </button>
          </form>
        </div>
      </div>
    );
  }

  const activeClients = clients.filter(
    (client) => client.status === 'active'
  ).length;

  const currentModule =
    MODULES.find(
      (module) => module.id === activeModule
    ) ?? MODULES[0];

  const ActiveIcon = currentModule.icon;

  return (
    <div className="min-h-screen bg-mcqc-surface text-slate-800">
      <header className="sticky top-0 z-40 flex h-14 items-center justify-between gap-4 border-b border-white/10 bg-mcqc-dark px-4 text-white sm:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="rounded-lg p-2 text-sky-100 hover:bg-white/10 md:hidden"
            aria-label="Abrir menú"
          >
            <Menu size={20} />
          </button>

          <button
            type="button"
            onClick={() =>
              handleSelectModule('dashboard')
            }
            className="flex shrink-0 items-center gap-2 whitespace-nowrap text-base font-bold transition-colors hover:text-teal-300"
            title="Ir al Dashboard"
          >
            <Building2 className="h-5 w-5 text-teal-400" />
            <span>OneOS</span>

            <span className="text-[10px] font-normal text-sky-300">
              {import.meta.env.VITE_APP_VERSION ||
                'Desarrollo'}
            </span>
          </button>

          <span className="select-none text-white/30">
            /
          </span>

          <div className="flex min-w-0 items-center gap-1.5 text-sm font-medium text-sky-100">
            <ActiveIcon className="h-4 w-4 shrink-0 text-teal-300" />

            {selectedClient &&
            activeModule === 'clientes' ? (
              <button
                type="button"
                onClick={() => setSelectedClient(null)}
                className="truncate hover:text-white hover:underline"
              >
                {currentModule.label}
              </button>
            ) : (
              <span className="truncate">
                {currentModule.label}
              </span>
            )}

            {selectedClient &&
              activeModule === 'clientes' && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-white/40" />

                  <span className="truncate font-semibold text-teal-300">
                    {selectedClient.trade_name ||
                      selectedClient.legal_name}
                  </span>
                </>
              )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 text-xs sm:gap-3">
          <button
            type="button"
            onClick={() => triggerNewOffer()}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-teal-500 px-3 py-1.5 font-semibold text-slate-950 transition-colors hover:bg-teal-400"
          >
            <Plus className="h-3.5 w-3.5" />

            <span className="hidden sm:inline">
              Nueva Oferta
            </span>

            <span className="sm:hidden">Oferta</span>
          </button>

          <button
            type="button"
            onClick={triggerNewIdea}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-white/10 px-2.5 py-1.5 font-medium text-amber-200 transition-colors hover:bg-white/20"
          >
            <Lightbulb className="h-3.5 w-3.5 text-amber-300" />

            <span className="hidden sm:inline">Idea</span>
          </button>

          <span className="hidden border-l border-white/15 pl-2 text-sky-200 lg:inline">
            {session.user.email}
          </span>

          <button
            type="button"
            onClick={() => supabase.auth.signOut()}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-white/10 px-2.5 py-1.5 transition-colors hover:bg-white/20"
            title="Cerrar sesión"
          >
            <LogOut className="h-3.5 w-3.5" />

            <span className="hidden sm:inline">Salir</span>
          </button>
        </div>
      </header>

      <div className="flex">
        <Sidebar
          active={activeModule}
          onSelect={handleSelectModule}
          isAdmin={isAdmin}
          open={sidebarOpen}
          onClose={() => setSidebarOpen(false)}
        />

        <main className="mx-auto w-full min-w-0 max-w-[1600px] flex-1 space-y-5 px-4 py-5 sm:px-6 lg:px-8 xl:px-10">
          {errorMsg && (
            <div className="flex justify-between rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              <span>{errorMsg}</span>

              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="text-xs underline"
              >
                Cerrar
              </button>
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
              departments={departments}
              onOpenClient={openClientById}
              onSaved={loadContactCount}
            />
          ) : activeModule === 'prospectos' ? (
            <Prospects
              clients={clients}
              owners={owners}
              services={services}
              catalogOptions={catalogOptions}
              norms={norms}
              onDataChanged={async () => {
                await Promise.all([
                  loadClients(),
                  loadContactCount(),
                ]);
              }}
              onCreateOfferFromProspect={triggerNewOffer}
            />
          ) : activeModule === 'ofertas' ? (
            <Offers
              clients={clients}
              settings={settings}
              owners={owners}
              services={services}
              catalogOptions={catalogOptions}
              norms={norms}
              voidReasons={voidReasons}
              departments={departments}
              draftRequest={offerDraft}
              onDataChanged={() => {
                loadClients();
                loadContactCount();
              }}
              onOpenOperations={() =>
                handleSelectModule('operaciones')
              }
            />
          ) : activeModule === 'operaciones' ? (
            <Operations
              clients={clients}
              owners={owners}
              services={services}
            />
          ) : activeModule === 'certificados' ? (
            <Certificates clients={clients} />
          ) : activeModule === 'facturacion' ? (
            <Invoices
              clients={clients}
              settings={settings}
              services={services}
              catalogOptions={catalogOptions}
              norms={norms}
              isAdmin={isAdmin}
              voidReasons={voidReasons}
              searchRequest={invoiceSearchRequest}
            />
          ) : activeModule === 'cuentas_por_cobrar' ? (
            <AccountsReceivable
              onOpenInvoices={
                openInvoiceFromAccountsReceivable
              }
            />
          ) : activeModule === 'recibos' ? (
            <Receipts isAdmin={isAdmin} />
          ) : activeModule === 'retenciones' ? (
            <Retentions isAdmin={isAdmin} />
          ) : activeModule === 'improve' ? (
            <Improve
              clients={clients}
              isAdmin={isAdmin}
              onOpenInvoice={openInvoiceReference}
            />
          ) : activeModule === 'ideas' ? (
            <Ideas
              isAdmin={isAdmin}
              userId={session.user.id}
              userEmail={session.user.email || ''}
              openNewToken={ideaNewToken}
            />
          ) : activeModule === 'admin' && isAdmin ? (
            <Admin
              settings={settings}
              currentUserId={session.user.id}
              services={services}
              norms={norms}
              voidReasons={voidReasons}
              onChanged={() =>
                loadConfig(session.user.id)
              }
            />
          ) : (
            <Clients
              clients={clients}
              selectedClient={selectedClient}
              departments={departments}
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
