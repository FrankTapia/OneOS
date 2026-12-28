import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import {
  COUNTRIES,
  countryLabel,
  formatRucInput,
  normalizeWhatsapp,
  validateRuc,
  WA_RE,
} from '../lib/validators';
import type { OfferOwner } from '../lib/settings';
import {
  DEPARTMENTS,
  type Client,
  type NormItem,
  type ServiceCatalogOption,
  type ServiceItem,
} from '../lib/types';
import Modal from './Modal';
import { isAudit, isTraining } from './OfferItemsEditor';
import {
  ArrowRight,
  Mail,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Target,
  UserCheck,
  X,
} from 'lucide-react';

type ProspectStatus =
  | 'nuevo'
  | 'contactado'
  | 'calificado'
  | 'descartado';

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
  product_package: string | null;
  billing_period: string | null;
  cycle_complete: boolean;
  status: ProspectStatus;
  notes: string | null;
  client_id: string | null;
  offer_id: string | null;
  created_at: string;
}

interface CatalogState {
  serviceId: string;
  mainService: string;
  subservice: string;
  productPackage: string;
  billingPeriod: string;
  norms: string[];
  cycleComplete: boolean;
}

interface CatalogTag {
  type:
    | 'service'
    | 'subservice'
    | 'package'
    | 'norm'
    | 'period'
    | 'cycle';
  value: string;
}

interface ProspectsProps {
  clients: Client[];
  owners: OfferOwner[];
  services: ServiceItem[];
  norms: NormItem[];
  catalogOptions?: ServiceCatalogOption[];
  onDataChanged: () => Promise<void>;
  onCreateOfferFromProspect: (opts: {
    clientId: string;
    serviceId?: string;
    norms?: string[];
    description?: string;
  }) => void;
}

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

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function emptyCatalog(): CatalogState {
  return {
    serviceId: '',
    mainService: '',
    subservice: '',
    productPackage: '',
    billingPeriod: '',
    norms: [],
    cycleComplete: false,
  };
}

export default function Prospects({
  clients,
  owners,
  services,
  norms,
  catalogOptions = [],
  onDataChanged,
  onCreateOfferFromProspect,
}: ProspectsProps) {
  const [prospects, setProspects] = useState<Prospect[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<
    '' | ProspectStatus
  >('');

  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Prospect | null>(null);

  const [company, setCompany] = useState('');
  const [country, setCountry] = useState('NI');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [department, setDepartment] =
    useState('administracion');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [owner, setOwner] = useState('');
  const [catalog, setCatalog] = useState<CatalogState>(
    emptyCatalog()
  );
  const [status, setStatus] =
    useState<ProspectStatus>('nuevo');
  const [notes, setNotes] = useState('');
  const [query, setQuery] = useState('');
  const [formErr, setFormErr] = useState<string | null>(
    null
  );
  const [saving, setSaving] = useState(false);
  const [catalogFocused, setCatalogFocused] = useState(false);

  const [qualifying, setQualifying] = useState<Prospect | null>(
    null
  );
  const [existingClientId, setExistingClientId] = useState('');
  const [legalName, setLegalName] = useState('');
  const [tradeName, setTradeName] = useState('');
  const [qualifyCountry, setQualifyCountry] = useState('NI');
  const [ruc, setRuc] = useState('');
  const [qualifyFirstName, setQualifyFirstName] =
    useState('');
  const [qualifyLastName, setQualifyLastName] =
    useState('');
  const [qualifyDepartment, setQualifyDepartment] =
    useState('administracion');
  const [qualifyError, setQualifyError] =
    useState<string | null>(null);
  const [qualifySaving, setQualifySaving] = useState(false);

  async function loadProspects() {
    const { data, error } = await supabase
      .from('prospects')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) setPageError(error.message);
    else setProspects((data || []) as Prospect[]);

    setLoading(false);
  }

  useEffect(() => {
    void loadProspects();
  }, []);

  const serviceMap = useMemo(
    () => new Map(services.map((s) => [s.id, s.name])),
    [services]
  );

  const clientMap = useMemo(
    () => new Map(clients.map((c) => [c.id, c.legal_name])),
    [clients]
  );

  const activeOwners = owners
    .filter((item) => item.active)
    .map((item) => item.name);

  const activeServices = useMemo(
    () => services.filter((service) => service.active),
    [services]
  );

  const activeNorms = useMemo(
    () => norms.filter((norm) => norm.active),
    [norms]
  );

  function serviceMain(service: ServiceItem): string {
    return service.main_service || service.category || '';
  }

  function serviceSub(service: ServiceItem): string {
    return service.subservice || '';
  }

  function selectedService(): ServiceItem | null {
    return (
      activeServices.find(
        (service) => service.id === catalog.serviceId
      ) || null
    );
  }

  function getTags(): CatalogTag[] {
    const tags: CatalogTag[] = [];

    if (catalog.mainService) {
      tags.push({
        type: 'service',
        value: catalog.mainService,
      });
    }

    if (catalog.subservice) {
      tags.push({
        type: 'subservice',
        value: catalog.subservice,
      });
    }

    if (catalog.productPackage) {
      tags.push({
        type: 'package',
        value: catalog.productPackage,
      });
    }

    catalog.norms.forEach((norm) =>
      tags.push({ type: 'norm', value: norm })
    );

    if (catalog.billingPeriod) {
      tags.push({
        type: 'period',
        value: catalog.billingPeriod,
      });
    }

    if (catalog.cycleComplete) {
      tags.push({
        type: 'cycle',
        value: 'Ciclo completo',
      });
    }

    return tags;
  }

  function getSuggestions(): CatalogTag[] {
    const current = selectedService();
    const tags = getTags();
    let options: CatalogTag[] = [];

    if (!catalog.mainService) {
      options = Array.from(
        new Set(activeServices.map(serviceMain))
      )
        .filter(Boolean)
        .map((value) => ({
          type: 'service',
          value,
        }));
    } else if (!catalog.subservice) {
      options = Array.from(
        new Set(
          activeServices
            .filter(
              (service) =>
                normalizeText(serviceMain(service)) ===
                normalizeText(catalog.mainService)
            )
            .map(serviceSub)
        )
      )
        .filter(Boolean)
        .map((value) => ({
          type: 'subservice',
          value,
        }));
    } else if (current) {
      const matchingOptions = catalogOptions.filter(
        (option) => option.active && option.service_id === current.id
      );

      if (
        matchingOptions.length > 0 &&
        !catalog.productPackage
      ) {
        options.push(
          ...Array.from(
            new Set(
              matchingOptions
                .map((option) => option.product_package)
                .filter(Boolean)
            )
          ).map((value) => ({
            type: 'package' as const,
            value: value as string,
          }))
        );
      } else {
        const main = normalizeText(serviceMain(current));
        const canUseNorms =
          main === 'auditoria' ||
          main === 'formacion' ||
          Boolean(
            current.requires_norms ?? current.requires_norm
          );

        if (canUseNorms) {
          const available =
            main === 'auditoria'
              ? activeNorms.filter(
                  (norm) => norm.certifiable === true
                )
              : activeNorms;

          options.push(
            ...available.map((norm) => ({
              type: 'norm' as const,
              value: norm.name,
            }))
          );
        }

        const periods = Array.from(
          new Set(
            matchingOptions
              .map((option) => option.billing_period)
              .filter(Boolean)
          )
        );

        options.push(
          ...periods.map((value) => ({
            type: 'period' as const,
            value: value as string,
          }))
        );

        if (current.allows_cycle_complete) {
          options.push({
            type: 'cycle',
            value: 'Ciclo completo',
          });
        }
      }
    }

    const normalizedQuery = normalizeText(query);

    return options
      .filter(
        (option) =>
          !tags.some(
            (tag) =>
              tag.type === option.type &&
              normalizeText(tag.value) ===
                normalizeText(option.value)
          )
      )
      .filter((option) =>
        !normalizedQuery ||
        normalizeText(option.value).includes(normalizedQuery)
      )
      .slice(0, 20);
  }

  function selectTag(tag: CatalogTag) {
    const current = { ...catalog };

    if (tag.type === 'service') {
      setCatalog({
        ...current,
        serviceId: '',
        mainService: tag.value,
        subservice: '',
        productPackage: '',
        billingPeriod: '',
        norms: [],
        cycleComplete: false,
      });
    }

    if (tag.type === 'subservice') {
      const service = activeServices.find(
        (item) =>
          normalizeText(serviceMain(item)) ===
            normalizeText(current.mainService) &&
          normalizeText(serviceSub(item)) ===
            normalizeText(tag.value)
      );

      setCatalog({
        ...current,
        serviceId: service?.id || '',
        subservice: tag.value,
        productPackage: '',
        billingPeriod: '',
        norms: [],
        cycleComplete: false,
      });
    }

    if (tag.type === 'package') {
      const service = activeServices.find(
        (item) =>
          item.id === current.serviceId
      );

      const option = service
        ? catalogOptions.find(
            (item) =>
              item.active &&
              item.service_id === service.id &&
              item.product_package === tag.value
          )
        : null;

      setCatalog({
        ...current,
        serviceId: option?.service_id || current.serviceId,
        productPackage: tag.value,
        billingPeriod: '',
        norms: [],
        cycleComplete: false,
      });
    }

    if (tag.type === 'norm') {
      setCatalog({
        ...current,
        norms: catalog.norms.includes(tag.value)
          ? catalog.norms
          : [...catalog.norms, tag.value],
      });
    }

    if (tag.type === 'period') {
      setCatalog({
        ...current,
        billingPeriod: tag.value,
      });
    }

    if (tag.type === 'cycle') {
      setCatalog({
        ...current,
        cycleComplete: true,
      });
    }

    setQuery('');
  }

  function removeTag(tag: CatalogTag) {
    if (tag.type === 'service') {
      setCatalog(emptyCatalog());
      return;
    }

    if (tag.type === 'subservice') {
      setCatalog({
        ...catalog,
        serviceId: '',
        subservice: '',
        productPackage: '',
        billingPeriod: '',
        norms: [],
        cycleComplete: false,
      });
      return;
    }

    if (tag.type === 'package') {
      setCatalog({
        ...catalog,
        serviceId: '',
        productPackage: '',
        billingPeriod: '',
        norms: [],
        cycleComplete: false,
      });
      return;
    }

    if (tag.type === 'norm') {
      setCatalog({
        ...catalog,
        norms: catalog.norms.filter(
          (norm) => norm !== tag.value
        ),
      });
      return;
    }

    if (tag.type === 'period') {
      setCatalog({
        ...catalog,
        billingPeriod: '',
      });
      return;
    }

    setCatalog({
      ...catalog,
      cycleComplete: false,
    });
  }

  function openForm(prospect?: Prospect) {
    setFormErr(null);
    setEditing(prospect || null);
    setCompany(prospect?.company_name || '');
    setCountry(prospect?.country || 'NI');
    setFirstName(prospect?.contact_first_name || '');
    setLastName(prospect?.contact_last_name || '');
    setDepartment(
      prospect?.contact_department || 'administracion'
    );
    setEmail(prospect?.email || '');
    setWhatsapp(prospect?.whatsapp || '');
    setOwner(prospect?.owner || '');
    setStatus(prospect?.status || 'nuevo');
    setNotes(prospect?.notes || '');
    setQuery('');

    const service = prospect?.service_id
      ? services.find(
          (item) => item.id === prospect.service_id
        )
      : null;

    setCatalog({
      serviceId: prospect?.service_id || '',
      mainService:
        service?.main_service ||
        service?.category ||
        '',
      subservice: service?.subservice || '',
      productPackage: prospect?.product_package || '',
      billingPeriod: prospect?.billing_period || '',
      norms: prospect?.norms || [],
      cycleComplete: Boolean(prospect?.cycle_complete),
    });

    setModal(true);
  }

  async function saveProspect(event: FormEvent) {
    event.preventDefault();
    setFormErr(null);

    const normalizedWhatsapp = normalizeWhatsapp(whatsapp);

    if (
      normalizedWhatsapp &&
      !WA_RE.test(normalizedWhatsapp)
    ) {
      setFormErr(
        'WhatsApp inválido. Usa +50588758899.'
      );
      return;
    }

    const service = services.find(
      (item) => item.id === catalog.serviceId
    );

    if (catalog.serviceId && !service) {
      setFormErr('El servicio seleccionado no existe.');
      return;
    }

    const main = normalizeText(
      service?.main_service ||
        service?.category ||
        ''
    );

    const allowedNorms =
      main === 'auditoria'
        ? catalog.norms.filter((normName) =>
            norms.some(
              (norm) =>
                norm.name === normName &&
                norm.certifiable === true
            )
          )
        : catalog.norms;

    const payload = {
      company_name: company.trim(),
      country,
      contact_first_name: firstName.trim() || null,
      contact_last_name: lastName.trim() || null,
      contact_department: department || 'administracion',
      email: email.trim().toLowerCase() || null,
      whatsapp: normalizedWhatsapp || null,
      owner: owner || null,
      service_id: catalog.serviceId || null,
      norms: allowedNorms,
      product_package: catalog.productPackage || null,
      billing_period: catalog.billingPeriod || null,
      cycle_complete: catalog.cycleComplete,
      status,
      notes: notes.trim() || null,
    };

    setSaving(true);

    const result = editing
      ? await supabase
          .from('prospects')
          .update(payload)
          .eq('id', editing.id)
      : await supabase
          .from('prospects')
          .insert(payload);

    setSaving(false);

    if (result.error) {
      setFormErr(result.error.message);
      return;
    }

    setModal(false);
    await loadProspects();
  }

  function openQualify(prospect: Prospect) {
    setQualifyError(null);
    setQualifying(prospect);
    setExistingClientId(prospect.client_id || '');
    setLegalName(prospect.company_name);
    setTradeName('');
    setQualifyCountry(prospect.country || 'NI');
    setRuc('');
    setQualifyFirstName(prospect.contact_first_name || '');
    setQualifyLastName(prospect.contact_last_name || '');
    setQualifyDepartment(
      prospect.contact_department || 'administracion'
    );
  }

  async function confirmQualify(event: FormEvent) {
    event.preventDefault();

    if (!qualifying) return;

    setQualifyError(null);
    let clientId = existingClientId;

    setQualifySaving(true);

    if (!clientId) {
      const cleanRuc = ruc.trim().toUpperCase();
      const validationError = validateRuc(
        cleanRuc,
        qualifyCountry
      );

      if (validationError) {
        setQualifySaving(false);
        setQualifyError(validationError);
        return;
      }

      const { data, error } = await supabase
        .from('clients')
        .insert({
          legal_name: legalName.trim(),
          trade_name: tradeName.trim() || null,
          country: qualifyCountry,
          ruc: cleanRuc,
          status: 'active',
          notes: qualifying.notes || null,
        })
        .select('id')
        .single();

      if (error || !data) {
        setQualifySaving(false);
        setQualifyError(
          error?.code === '23505'
            ? 'Ya existe un cliente con ese RUC.'
            : error?.message || 'No se pudo crear el cliente.'
        );
        return;
      }

      clientId = data.id;

      if (qualifyFirstName.trim()) {
        await supabase.from('client_contacts').insert({
          client_id: clientId,
          first_name: qualifyFirstName.trim(),
          last_name: qualifyLastName.trim() || 'Contacto',
          department:
            qualifyDepartment || 'administracion',
          email: qualifying.email,
          whatsapp: qualifying.whatsapp,
          is_primary: true,
          status: 'active',
        });
      }
    }

    const { error } = await supabase
      .from('prospects')
      .update({
        status: 'calificado',
        client_id: clientId,
      })
      .eq('id', qualifying.id);

    setQualifySaving(false);

    if (error) {
      setQualifyError(error.message);
      return;
    }

    const serviceName = qualifying.service_id
      ? services.find(
          (item) => item.id === qualifying.service_id
        )?.name
      : undefined;

    setQualifying(null);
    await onDataChanged();
    await loadProspects();

    onCreateOfferFromProspect({
      clientId,
      serviceId: qualifying.service_id || undefined,
      norms:
        qualifying.norms && qualifying.norms.length > 0
          ? qualifying.norms
          : undefined,
      description:
        serviceName || qualifying.notes || undefined,
    });
  }

  const filtered = prospects.filter((prospect) => {
    if (
      statusFilter &&
      prospect.status !== statusFilter
    ) {
      return false;
    }

    const searchText = search.trim().toLowerCase();

    if (!searchText) return true;

    return (
      prospect.company_name.toLowerCase().includes(searchText) ||
      `${prospect.contact_first_name || ''} ${
        prospect.contact_last_name || ''
      }`
        .toLowerCase()
        .includes(searchText) ||
      (prospect.notes || '')
        .toLowerCase()
        .includes(searchText) ||
      (prospect.norms || [])
        .join(' ')
        .toLowerCase()
        .includes(searchText)
    );
  });

  if (loading) {
    return (
      <p className="text-sm text-slate-500">
        Cargando prospectos...
      </p>
    );
  }

  const inputCls =
    'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm';

  const tags: CatalogTag[] = [];

  if (catalog.mainService) {
    tags.push({
      type: 'service',
      value: catalog.mainService,
    });
  }

  if (catalog.subservice) {
    tags.push({
      type: 'subservice',
      value: catalog.subservice,
    });
  }

  if (catalog.productPackage) {
    tags.push({
      type: 'package',
      value: catalog.productPackage,
    });
  }

  catalog.norms.forEach((norm) =>
    tags.push({ type: 'norm', value: norm })
  );

  if (catalog.billingPeriod) {
    tags.push({
      type: 'period',
      value: catalog.billingPeriod,
    });
  }

  if (catalog.cycleComplete) {
    tags.push({
      type: 'cycle',
      value: 'Ciclo completo',
    });
  }

  const suggestions = getSuggestions();
  const currentService = selectedService();
  const canSelectNorms =
    isAudit(currentService) ||
    isTraining(currentService) ||
    Boolean(
      currentService?.requires_norms ??
        currentService?.requires_norm
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-mcqc-dark">
            Prospectos
          </h1>

          <p className="text-sm text-slate-500">
            Registra prospectos y conviértelos en clientes y ofertas.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openForm()}
          className="inline-flex items-center gap-1.5 self-start rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-medium text-white hover:bg-mcqc-dark"
        >
          <Plus className="h-4 w-4" />
          Nuevo prospecto
        </button>
      </div>

      {pageError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {pageError}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[14rem] flex-1 rounded-xl border border-slate-200 bg-white">
          <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />

          <input
            value={search}
            onChange={(event) =>
              setSearch(event.target.value)
            }
            placeholder="Buscar empresa, contacto o nota..."
            className="w-full rounded-xl py-2.5 pl-10 pr-4 text-sm focus:outline-none"
          />
        </div>

        <div className="inline-flex gap-1 rounded-xl bg-slate-200/70 p-1">
          {(
            [
              '',
              'nuevo',
              'contactado',
              'calificado',
              'descartado',
            ] as const
          ).map((statusValue) => (
            <button
              key={statusValue || 'todos'}
              type="button"
              onClick={() =>
                setStatusFilter(statusValue)
              }
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium ${
                statusFilter === statusValue
                  ? 'bg-white text-mcqc-dark shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {statusValue
                ? STATUS_LABEL[statusValue]
                : 'Todos'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {filtered.map((prospect) => (
          <article
            key={prospect.id}
            className="space-y-2.5 rounded-xl border border-slate-200 bg-white p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-semibold text-mcqc-dark">
                  {prospect.company_name}
                </p>

                <p className="text-xs text-slate-500">
                  <span
                    className={`font-semibold ${
                      STATUS_COLOR[prospect.status]
                    }`}
                  >
                    {STATUS_LABEL[prospect.status]}
                  </span>

                  <span>
                    {' · '}
                    {countryLabel(prospect.country)}
                  </span>

                  {prospect.owner && (
                    <span>
                      {' · '}
                      {prospect.owner}
                    </span>
                  )}
                </p>
              </div>

              <button
                type="button"
                onClick={() => openForm(prospect)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                title="Editar"
              >
                <Pencil className="h-4 w-4" />
              </button>
            </div>

            {prospect.service_id && (
              <p className="text-xs font-medium text-mcqc-petrol">
                Interés:{' '}
                {serviceMap.get(prospect.service_id) ||
                  'Servicio'}

                {prospect.product_package && (
                  <span className="font-normal text-slate-500">
                    {' · '}
                    {prospect.product_package}
                  </span>
                )}

                {prospect.billing_period && (
                  <span className="font-normal text-slate-500">
                    {' · '}
                    {prospect.billing_period}
                  </span>
                )}

                {prospect.norms &&
                  prospect.norms.length > 0 && (
                    <span className="font-normal text-slate-500">
                      {' · '}
                      {prospect.norms.join(', ')}
                    </span>
                  )}
              </p>
            )}

            {prospect.notes && (
              <p className="text-sm text-slate-600">
                {prospect.notes}
              </p>
            )}

            <div className="space-y-1 text-xs text-slate-500">
              {(prospect.contact_first_name ||
                prospect.contact_last_name) && (
                <p>
                  Contacto:{' '}
                  {[
                    prospect.contact_first_name,
                    prospect.contact_last_name,
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  {prospect.contact_department
                    ? ` · ${
                        DEPARTMENTS[
                          prospect.contact_department
                        ] || prospect.contact_department
                      }`
                    : ''}
                </p>
              )}

              <div className="flex flex-wrap gap-3">
                {prospect.email && (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5" />
                    {prospect.email}
                  </span>
                )}

                {prospect.whatsapp && (
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <MessageCircle className="h-3.5 w-3.5" />
                    {prospect.whatsapp}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
              {prospect.client_id ? (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                  <UserCheck className="h-3.5 w-3.5" />
                  Cliente:{' '}
                  {clientMap.get(prospect.client_id) ||
                    'Vinculado'}
                </span>
              ) : (
                <span className="text-xs text-slate-400">
                  Sin convertir a cliente
                </span>
              )}

              {prospect.status !== 'descartado' && (
                <button
                  type="button"
                  onClick={() => openQualify(prospect)}
                  className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-mcqc-petrol hover:text-mcqc-dark"
                >
                  <Target className="h-3.5 w-3.5" />
                  Calificar y crear oferta
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </article>
        ))}

        {filtered.length === 0 && (
          <p className="col-span-full rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No hay prospectos en esta vista.
          </p>
        )}
      </div>

      <Modal
        open={modal}
        onClose={() => setModal(false)}
        title={
          editing ? 'Editar Prospecto' : 'Nuevo Prospecto'
        }
      >
        <form
          onSubmit={saveProspect}
          className="space-y-3"
        >
          {formErr && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              {formErr}
            </div>
          )}

          <input
            required
            placeholder="Empresa / Prospecto *"
            value={company}
            onChange={(event) =>
              setCompany(event.target.value)
            }
            className={inputCls}
          />

          <div className="grid grid-cols-2 gap-2">
            <select
              value={country}
              onChange={(event) =>
                setCountry(event.target.value)
              }
              className={`${inputCls} bg-white`}
            >
              {COUNTRIES.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label}
                </option>
              ))}
            </select>

            <select
              value={status}
              onChange={(event) =>
                setStatus(
                  event.target.value as ProspectStatus
                )
              }
              className={`${inputCls} bg-white`}
            >
              {(
                Object.keys(
                  STATUS_LABEL
                ) as ProspectStatus[]
              ).map((key) => (
                <option key={key} value={key}>
                  {STATUS_LABEL[key]}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <input
              placeholder="Nombre del contacto"
              value={firstName}
              onChange={(event) =>
                setFirstName(event.target.value)
              }
              className={inputCls}
            />

            <input
              placeholder="Apellido del contacto"
              value={lastName}
              onChange={(event) =>
                setLastName(event.target.value)
              }
              className={inputCls}
            />

            <select
              value={department}
              onChange={(event) =>
                setDepartment(event.target.value)
              }
              className={`${inputCls} bg-white`}
            >
              {Object.entries(DEPARTMENTS).map(
                ([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                )
              )}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <input
              type="email"
              placeholder="Correo"
              value={email}
              onChange={(event) =>
                setEmail(event.target.value)
              }
              className={inputCls}
            />

            <input
              placeholder="WhatsApp (+505...)"
              value={whatsapp}
              onChange={(event) =>
                setWhatsapp(event.target.value)
              }
              onBlur={() =>
                setWhatsapp(normalizeWhatsapp(whatsapp))
              }
              className={inputCls}
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Servicio de interés
            </label>

            <div className="flex min-h-[42px] flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5">
              {tags.map((tag) => (
                <span
                  key={`${tag.type}-${tag.value}`}
                  className="inline-flex items-center gap-1 rounded-full bg-mcqc-petrol px-2.5 py-1 text-xs font-medium text-white"
                >
                  {tag.value}

                  <button
                    type="button"
                    onClick={() => removeTag(tag)}
                    className="rounded-full hover:bg-white/20"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}

              <input
                value={query}
                onFocus={() => setCatalogFocused(true)}
                onBlur={() => {
                  window.setTimeout(
                    () => setCatalogFocused(false),
                    120
                  );
                }}
                onChange={(event) =>
                  setQuery(event.target.value)
                }
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    if (suggestions[0]) {
                      selectTag(suggestions[0]);
                    }
                  }

                  if (
                    event.key === 'Backspace' &&
                    !query &&
                    tags.length > 0
                  ) {
                    event.preventDefault();
                    removeTag(tags[tags.length - 1]);
                  }
                }}
                placeholder={
                  tags.length === 0
                    ? 'Haz clic para ver opciones'
                    : 'Agregar componente...'
                }
                className="min-w-[140px] flex-1 border-0 px-1 py-1 text-sm outline-none"
              />
            </div>

            {catalogFocused && suggestions.length > 0 && (
              <div className="mt-1 flex flex-wrap gap-1.5 rounded-lg border border-slate-200 bg-white p-2 shadow-sm">
                {suggestions.map((suggestion) => (
                  <button
                    key={`${suggestion.type}-${suggestion.value}`}
                    type="button"
                    onMouseDown={(event) => {
                      event.preventDefault();
                      selectTag(suggestion);
                    }}
                    className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 hover:border-mcqc-petrol hover:text-mcqc-petrol"
                  >
                    {suggestion.value}
                  </button>
                ))}
              </div>
            )}
          </div>

          {canSelectNorms && (
            <p className="text-xs text-slate-600">
              Normas seleccionadas:{' '}
              {catalog.norms.length
                ? catalog.norms.join(', ')
                : 'ninguna'}
            </p>
          )}

          <select
            value={owner}
            onChange={(event) =>
              setOwner(event.target.value)
            }
            className={`${inputCls} bg-white`}
          >
            <option value="">Responsable</option>
            {activeOwners.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>

          <textarea
            rows={2}
            placeholder="Notas o necesidad inicial..."
            value={notes}
            onChange={(event) =>
              setNotes(event.target.value)
            }
            className={inputCls}
          />

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModal(false)}
              className="rounded-lg bg-slate-100 px-4 py-2 text-sm"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={qualifying !== null}
        onClose={() => setQualifying(null)}
        title="Calificar prospecto y crear oferta"
      >
        <form
          onSubmit={confirmQualify}
          className="space-y-3"
        >
          {qualifyError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              {qualifyError}
            </div>
          )}

          <p className="text-xs text-slate-500">
            Completa los datos fiscales para registrar al
            cliente y pasar a crear su oferta.
          </p>

          <select
            value={existingClientId}
            onChange={(event) =>
              setExistingClientId(event.target.value)
            }
            className={`${inputCls} bg-white`}
          >
            <option value="">
              Crear nuevo cliente
            </option>

            {clients.map((client) => (
              <option key={client.id} value={client.id}>
                {client.legal_name} ({client.ruc})
              </option>
            ))}
          </select>

          {!existingClientId && (
            <>
              <input
                required
                placeholder="Razón social *"
                value={legalName}
                onChange={(event) =>
                  setLegalName(event.target.value)
                }
                className={inputCls}
              />

              <input
                placeholder="Nombre comercial"
                value={tradeName}
                onChange={(event) =>
                  setTradeName(event.target.value)
                }
                className={inputCls}
              />

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={qualifyCountry}
                  onChange={(event) => {
                    const next = event.target.value;
                    setQualifyCountry(next);

                    if (next === 'NI') {
                      setRuc((current) =>
                        formatRucInput(current, 'NI')
                      );
                    }
                  }}
                  className={`${inputCls} bg-white`}
                >
                  {COUNTRIES.map((item) => (
                    <option key={item.code} value={item.code}>
                      {item.label}
                    </option>
                  ))}
                </select>

                <input
                  required
                  placeholder={
                    qualifyCountry === 'NI'
                      ? 'RUC (14 chars) *'
                      : 'RUC / ID fiscal *'
                  }
                  value={ruc}
                  maxLength={qualifyCountry === 'NI' ? 14 : 40}
                  onChange={(event) =>
                    setRuc(
                      formatRucInput(
                        event.target.value,
                        qualifyCountry
                      )
                    )
                  }
                  className={`${inputCls} font-mono`}
                />
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  placeholder="Nombre contacto"
                  value={qualifyFirstName}
                  onChange={(event) =>
                    setQualifyFirstName(event.target.value)
                  }
                  className={inputCls}
                />

                <input
                  placeholder="Apellido contacto"
                  value={qualifyLastName}
                  onChange={(event) =>
                    setQualifyLastName(event.target.value)
                  }
                  className={inputCls}
                />

                <select
                  value={qualifyDepartment}
                  onChange={(event) =>
                    setQualifyDepartment(event.target.value)
                  }
                  className={`${inputCls} bg-white`}
                >
                  {Object.entries(DEPARTMENTS).map(
                    ([key, label]) => (
                      <option key={key} value={key}>
                        {label}
                      </option>
                    )
                  )}
                </select>
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setQualifying(null)}
              className="rounded-lg bg-slate-100 px-4 py-2 text-sm"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={qualifySaving}
              className="rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              {qualifySaving
                ? 'Convirtiendo...'
                : 'Continuar a oferta'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
