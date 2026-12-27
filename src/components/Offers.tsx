import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { supabase } from '../lib/supabase';
import { findDuplicateContactMessage } from '../lib/contacts';
import {
  fmtDate,
  fmtPercent,
  formatServiceLineDescription,
  nio,
  nioToUsd,
  todayISO,
  usd,
  usdToNioRound,
} from '../lib/format';
import {
  WA_RE,
  COUNTRIES,
  formatRucInput,
  normalizeWhatsapp,
  validateLegalNameFormat,
  validateRuc,
} from '../lib/validators';
import {
  FALLBACK_VOID_REASONS,
  type AppSettings,
  type OfferOwner,
} from '../lib/settings';
import type {
  Company,
  NormItem,
  ServiceCatalogOption,
  ServiceItem,
  VoidReasonItem,
} from '../lib/types';
import ClientSearchInput from './ClientSearchInput';
import DateInput from './DateInput';
import Modal from './Modal';
import OfferItemsEditor, {
  type OfferItemDraft,
} from './OfferItemsEditor';
import {
  Plus,
  Search,
  Pencil,
  ExternalLink,
  UserPlus,
  Building2,
  Ban,
  RotateCcw,
  LayoutGrid,
  List,
} from 'lucide-react';

type OfferStatus = 'pendiente' | 'en_revision' | 'enviada' | 'anulada';
type Stage = 'seguimiento' | 'negociacion' | 'aprobado' | 'perdido';

export interface OfferClient {
  id: string;
  legal_name: string;
  trade_name: string | null;
  country?: string;
  ruc: string;
  is_iva_exempt?: boolean;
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
  norms: string[] | null;
  company: Company;
  status: OfferStatus;
  offer_code: string;
  prepared_date: string;
  exchange_rate: number;
  subtotal_usd: number;
  subtotal_nio: number;
  iva_rate: number;
  iva_nio_override: number | null;
  iva_nio: number;
  total_nio: number;
  iva_usd: number;
  total_usd: number;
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
  anulada: 'Anulada',
};

interface OfferItemRow {
  offer_id: string;
  service_id: string | null;
  norms: string[] | null;
  product_package: string | null;
  billing_period: string | null;
  cycle_complete: boolean | null;
  sort_order: number | null;
}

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

function normalizeCatalogText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

function yearOf(dateISO: string): number | null {
  const y = Number(dateISO.slice(0, 4));
  return /^\d{4}-\d{2}-\d{2}$/.test(dateISO) && y >= 2000 && y <= 2099
    ? y
    : null;
}

function nextOfferCode(existing: string[], year: number): string | null {
  const yy = String(year % 100).padStart(2, '0');
  const re = new RegExp(`^${OFFER_CODE_PREFIX}${yy}(\\d{3})$`, 'i');
  let max = 0;
  for (const code of existing) {
    const m = re.exec(code.trim());
    if (m) max = Math.max(max, Number(m[1]));
  }
  return max >= 999
    ? null
    : `${OFFER_CODE_PREFIX}${yy}${String(max + 1).padStart(3, '0')}`;
}

function compareOfferCodeDesc(a: string, b: string): number {
  return b.trim().localeCompare(a.trim(), undefined, {
    numeric: true,
    sensitivity: 'base',
  });
}

function isOlderThanOneMonth(dateISO: string): boolean {
  const date = new Date(`${dateISO}T00:00:00`);
  const limit = new Date();

  limit.setHours(0, 0, 0, 0);
  limit.setMonth(limit.getMonth() - 1);

  return date < limit;
}

function validateOfferFlow(
  status: OfferStatus,
  stage: Stage
): string | null {
  if (status === 'anulada') {
    return 'Las ofertas anuladas no pueden cambiar de etapa.';
  }

  if (
    (status === 'pendiente' || status === 'en_revision') &&
    stage !== 'seguimiento'
  ) {
    return 'Las ofertas pendientes o en revisión solo pueden estar en Seguimiento.';
  }

  if (stage !== 'seguimiento' && status !== 'enviada') {
    return 'Para pasar a Negociación, Aprobado o Perdido, la oferta debe estar Enviada.';
  }

  return null;
}

interface FormState {
  client_id: string;
  contact_id: string;
  items: OfferItemDraft[];
  company: Company;
  status: OfferStatus;
  offer_code: string;
  prepared_date: string;
  iva_exempt: boolean;
  iva_override: string;
  stage: Stage;
  description: string;
  owner: string;
  drive_url: string;
  observations: string;
}

const emptyOfferItem = (): OfferItemDraft => ({
  service_id: '',
  norms: [],
  total: '',
  currency: 'USD',
});

const emptyForm = (): FormState => ({
  client_id: '',
  contact_id: '',
  items: [emptyOfferItem()],
  company: 'MC',
  status: 'pendiente',
  offer_code: '',
  prepared_date: todayISO(),
  iva_exempt: false,
  iva_override: '',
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
  norms?: string[];
  description?: string;
}

interface OffersProps {
  clients: OfferClient[];
  settings: AppSettings;
  owners: OfferOwner[];
  services: ServiceItem[];
  catalogOptions: ServiceCatalogOption[];
  norms: NormItem[];
  voidReasons: VoidReasonItem[];
  departments: Record<string, string>;
  draftRequest?: OfferDraftRequest | null;
  onDataChanged: () => void;
  onOpenOperations: () => void;
}

export default function Offers({
  clients,
  settings,
  owners,
  services,
  catalogOptions,
  norms,
  voidReasons,
  departments,
  draftRequest,
  onDataChanged,
  onOpenOperations,
}: OffersProps) {
  const currentRate = settings.exchangeRate;
  const [offers, setOffers] = useState<Offer[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState<string | null>(null);
  const [wonCode, setWonCode] = useState<string | null>(null);
  const [draggedOfferId, setDraggedOfferId] = useState<string | null>(null);
  const [voidingId, setVoidingId] = useState<string | null>(null);
  const [voidTarget, setVoidTarget] = useState<Offer | null>(null);
  const [voidReasonChoice, setVoidReasonChoice] = useState('');
  const [voidReasonCustom, setVoidReasonCustom] = useState('');
  const [voidError, setVoidError] = useState<string | null>(null);
  const [reopeningId, setReopeningId] = useState<string | null>(null);
  const [reopenTarget, setReopenTarget] = useState<Offer | null>(null);
  const [reopenError, setReopenError] = useState<string | null>(null);
  const activeVoidReasons = useMemo(() => {
    const active = voidReasons.filter((item) => item.active);
    return active.length ? active : FALLBACK_VOID_REASONS;
  }, [voidReasons]);
  const [offerItemsMap, setOfferItemsMap] = useState<Map<string, OfferItemRow[]>>(
    new Map()
  );
  const [viewMode, setViewMode] = useState<'kanban' | 'lista'>('kanban');
  const [collapsedStages, setCollapsedStages] = useState<Set<Stage>>(
    new Set(['aprobado', 'perdido'])
  );

  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState<'' | Stage>('');
  const [companyFilter, setCompanyFilter] = useState<'' | Company>('');
  const [ownerFilter, setOwnerFilter] = useState('');

  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Offer | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadingItems, setLoadingItems] = useState(false);
  const [currentOwnerName, setCurrentOwnerName] = useState('');

  const [suggestedCode, setSuggestedCode] = useState<string | null>(null);
  const codeEdited = useRef(false);
  const suggestSeq = useRef(0);

  const [contactName, setContactName] = useState<Map<string, string>>(
    new Map()
  );
  const [clientContacts, setClientContacts] = useState<ContactOption[]>([]);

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

  const [miniError, setMiniError] = useState<string | null>(null);
  const [miniSaving, setMiniSaving] = useState(false);

  const clientName = useMemo(
    () => new Map(clients.map((c) => [c.id, c.legal_name])),
    [clients]
  );
  const serviceName = useMemo(
    () => new Map(services.map((s) => [s.id, s.name])),
    [services]
  );

  useEffect(() => {
    void Promise.all([
      loadOffers(),
      loadCurrentOwner(),
    ]);
  }, []);

  useEffect(() => {
    if (!modal || editing || !currentOwnerName) return;

    setForm((current) =>
      current.owner
        ? current
        : {
            ...current,
            owner: currentOwnerName,
          }
    );
  }, [modal, editing, currentOwnerName]);

  useEffect(() => {
    if (!modal || !editing) {
      setLoadingItems(false);
      return;
    }

    let cancelled = false;
    setLoadingItems(true);

    (async () => {
      const { data, error } = await supabase
        .from('offer_items')
        .select(`
          service_id,
          norms,
          product_package,
          billing_period,
          cycle_complete,
          line_total_usd,
          sort_order
        `)
        .eq('offer_id', editing.id)
        .order('sort_order', { ascending: true });

      if (cancelled) return;
      setLoadingItems(false);

      if (error) {
        setFormError(error.message);
        return;
      }

      if (data && data.length > 0) {
        setForm((current) => ({
          ...current,
          items: data.map((row: any) => {
            const service = services.find(
              (item) => item.id === row.service_id
            );

            const rowNorms = Array.isArray(row.norms)
              ? row.norms
              : [];

            return {
              service_id: row.service_id || '',
              norms: rowNorms,
              total: String(Number(row.line_total_usd ?? 0)),
              currency: 'USD' as const,
              catalog: {
                serviceId: service?.id || row.service_id || '',
                mainService:
                  service?.main_service ||
                  service?.category ||
                  '',
                subservice: service?.subservice || '',
                productPackage: row.product_package || '',
                billingPeriod: row.billing_period || '',
                norms: rowNorms,
                cycleComplete: Boolean(row.cycle_complete),
              },
            };
          }),
        }));
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [modal, editing]);

  useEffect(() => {
    if (!draftRequest) return;
    openForm();
    if (
      draftRequest.clientId ||
      draftRequest.serviceId ||
      (draftRequest.norms && draftRequest.norms.length > 0)
    ) {
      const targetClient = draftRequest.clientId
        ? clients.find((c) => c.id === draftRequest.clientId)
        : undefined;
      const clientExempt = Boolean(targetClient?.is_iva_exempt);

      setForm((f) => ({
        ...f,
        client_id: draftRequest.clientId || f.client_id,
        items:
          draftRequest.serviceId ||
          (draftRequest.norms && draftRequest.norms.length > 0)
            ? [
                {
                  ...emptyOfferItem(),
                  service_id: draftRequest.serviceId || '',
                  norms: draftRequest.norms ?? [],
                },
              ]
            : f.items,
        iva_exempt: clientExempt,
        iva_override: clientExempt ? '' : f.iva_override,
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
      const { data, error } = await supabase
        .from('client_contact_links')
        .select(`
          id,
          department,
          is_primary,
          status,
          contact_people (
            id,
            first_name,
            last_name,
            email,
            whatsapp,
            status
          )
        `)
        .eq('client_id', form.client_id)
        .order('is_primary', { ascending: false });

      if (cancelled) return;

      if (error) {
        setPageError(error.message);
        setClientContacts([]);
        return;
      }

      const list: ContactOption[] = (data || [])
        .map((row: any) => {
          const person = Array.isArray(row.contact_people)
            ? row.contact_people[0]
            : row.contact_people;

          if (!person) return null;

          const effectiveStatus =
            person.status === 'active' && row.status === 'active'
              ? 'active'
              : 'inactive';

          return {
            id: person.id,
            full_name: `${person.first_name} ${person.last_name}`.trim(),
            department: row.department,
            is_primary: row.is_primary,
            status: effectiveStatus,
          };
        })
        .filter(Boolean) as ContactOption[];

      setClientContacts(list);
      const principal = list.find((c) => c.is_primary && c.status === 'active');
      setForm((f) =>
        f.contact_id && list.some((c) => c.id === f.contact_id)
          ? f
          : { ...f, contact_id: principal?.id || '' }
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [modal, form.client_id]);

  async function loadCurrentOwner() {
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      setPageError('No se pudo identificar al usuario actual.');
      return;
    }

    const { data, error } = await supabase
      .from('user_roles')
      .select('full_name, active')
      .eq('user_id', user.id)
      .maybeSingle();

    if (error) {
      setPageError(error.message);
      return;
    }

    if (!data?.active || !data.full_name?.trim()) {
      setPageError(
        'El usuario actual no tiene un nombre completo configurado.'
      );
      return;
    }

    setCurrentOwnerName(data.full_name.trim());
  }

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
          subtotal_nio: Number(o.subtotal_nio ?? 0),
          exchange_rate: Number(o.exchange_rate ?? 0),
          subtotal_usd: Number(o.subtotal_usd ?? 0),
          iva_rate: Number(o.iva_rate ?? 0.15),
          iva_nio_override:
            o.iva_nio_override != null ? Number(o.iva_nio_override) : null,
          iva_nio: Number(o.iva_nio ?? 0),
          total_nio: Number(o.total_nio ?? o.subtotal_nio ?? 0),
          iva_usd: Number(o.iva_usd ?? 0),
          total_usd: Number(o.total_usd ?? o.subtotal_usd ?? 0),
        })) as Offer[]
      );
    }
    const [{ data: cs }, { data: itemRows }] = await Promise.all([
      supabase.from('contact_people').select('id, first_name, last_name'),
      supabase
        .from('offer_items')
        .select(
          'offer_id, service_id, norms, product_package, billing_period, cycle_complete, sort_order'
        )
        .order('sort_order', { ascending: true }),
    ]);

    setContactName(
      new Map<string, string>(
        (cs || []).map((person: any) => [
          person.id,
          `${person.first_name} ${person.last_name}`.trim(),
        ])
      )
    );

    const grouped = new Map<string, OfferItemRow[]>();
    for (const row of (itemRows || []) as OfferItemRow[]) {
      const list = grouped.get(row.offer_id) || [];
      list.push(row);
      grouped.set(row.offer_id, list);
    }
    setOfferItemsMap(grouped);
    setLoading(false);
  }

  function describeOfferLines(offer: Offer): string[] {
    const rows = offerItemsMap.get(offer.id) || [];
    if (rows.length > 0) {
      return rows
        .map((row) => {
          const svc = row.service_id
            ? services.find((item) => item.id === row.service_id)
            : undefined;
          return formatServiceLineDescription({
            serviceName: svc?.name || '',
            mainService: svc?.main_service || svc?.category || '',
            subservice: svc?.subservice || '',
            productPackage: row.product_package,
            billingPeriod: row.billing_period,
            norms: Array.isArray(row.norms) ? row.norms : [],
            cycleComplete: Boolean(row.cycle_complete),
          });
        })
        .filter(Boolean);
    }

    const fallbackSvc = offer.service_id
      ? services.find((item) => item.id === offer.service_id)
      : undefined;
    const fallbackLine = formatServiceLineDescription({
      serviceName: fallbackSvc?.name || '',
      mainService: fallbackSvc?.main_service || fallbackSvc?.category || '',
      subservice: fallbackSvc?.subservice || '',
      norms: offer.norms || [],
    });
    return fallbackLine ? [fallbackLine] : [];
  }

  function setField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function toggleStage(stage: Stage) {
    setCollapsedStages((current) => {
      const next = new Set(current);

      if (next.has(stage)) {
        next.delete(stage);
      } else {
        next.add(stage);
      }

      return next;
    });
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
    const codes = error
      ? offers.map((o) => o.offer_code)
      : (data || []).map((o: any) => o.offer_code as string);
    const code = nextOfferCode(codes, year);
    setSuggestedCode(code);
    if (code && !codeEdited.current)
      setForm((f) => ({ ...f, offer_code: code }));
  }

  function openForm(offer?: Offer) {
    suggestSeq.current++;
    codeEdited.current = false;
    setSuggestedCode(null);
    setFormError(null);
    setMiniError(null);
    setClientPanel(false);
    setContactPanel(false);
    setEditing(offer || null);
    setLoadingItems(Boolean(offer));
    const initialService = offer?.service_id
      ? services.find((service) => service.id === offer.service_id)
      : undefined;
    setForm(
      offer
        ? {
            client_id: offer.client_id,
            contact_id: offer.contact_id || '',
            items: [
              {
                service_id: offer.service_id || '',
                norms: offer.norms || [],
                total: String(offer.subtotal_usd),
                currency: 'USD',
                catalog: {
                  serviceId: offer.service_id || '',
                  mainService:
                    initialService?.main_service ||
                    initialService?.category ||
                    '',
                  subservice: initialService?.subservice || '',
                  productPackage: '',
                  billingPeriod: '',
                  norms: offer.norms || [],
                  cycleComplete: false,
                },
              },
            ],
            company: offer.company,
            status: offer.status,
            offer_code: offer.offer_code,
            prepared_date: offer.prepared_date,
            iva_exempt: offer.iva_rate === 0,
            iva_override:
              offer.iva_nio_override != null
                ? String(offer.iva_nio_override)
                : '',
            stage: offer.stage,
            description: offer.description || '',
            owner: offer.owner,
            drive_url: offer.drive_url || '',
            observations: offer.observations || '',
          }
        : {
            ...emptyForm(),
            owner: currentOwnerName,
          }
    );
    setModal(true);
    if (!offer) loadSuggestion(todayISO());
  }

  function selectClient(clientId: string) {
    const client = clients.find((item) => item.id === clientId);

    setForm((current) => ({
      ...current,
      client_id: clientId,
      contact_id: '',
      iva_exempt: Boolean(client?.is_iva_exempt),
      iva_override: client?.is_iva_exempt ? '' : current.iva_override,
    }));
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setFormError(null);
    const code = form.offer_code.trim();
    const link = form.drive_url.trim();
    if (!form.client_id) return setFormError('Selecciona el cliente.');
    if (!form.contact_id)
      return setFormError(
        'Selecciona el contacto de la oferta (o agrega uno nuevo).'
      );
    if (!form.owner) return setFormError('Selecciona el responsable.');
    if (!code) return setFormError('Escribe el código de oferta.');

    if (form.items.length === 0) {
      return setFormError('Agrega al menos una línea de servicio.');
    }

    const rate = editing ? editing.exchange_rate : currentRate;
    const preparedItems: Array<{
      service_id: string;
      norms: string[];
      product_package: string | null;
      billing_period: string | null;
      cycle_complete: boolean;
      line_total_usd: number;
      line_total_nio: number;
      sort_order: number;
    }> = [];

    for (let i = 0; i < form.items.length; i++) {
      const item = form.items[i];
      const lineNum = i + 1;

      if (!item.service_id) {
        return setFormError(
          `Selecciona el servicio en la línea ${lineNum}.`
        );
      }

      const chosenService = services.find(
        (s) => s.id === item.service_id
      );

      if (!chosenService) {
        return setFormError(
          `No se encontró el servicio en la línea ${lineNum}.`
        );
      }

      const mainNorm = normalizeCatalogText(
        chosenService.main_service || chosenService.category || ''
      );
      const subNorm = normalizeCatalogText(chosenService.subservice || '');
      const isTrainingTopicsLine =
        mainNorm === 'formacion' &&
        (subNorm === 'tema' ||
          subNorm === 'temas' ||
          subNorm === 'temas y normas');
      const requiresCertifiableNorms =
        mainNorm === 'auditoria' ||
        (mainNorm === 'implementacion' && subNorm === 'sistema de gestion') ||
        (mainNorm === 'formacion' &&
          (subNorm === 'auditores internos' || subNorm === 'interpretacion'));
      const requiresNorms =
        requiresCertifiableNorms ||
        mainNorm === 'formacion' ||
        Boolean(chosenService.requires_norms ?? chosenService.requires_norm);

      if (requiresNorms && item.norms.length === 0) {
        return setFormError(
          isTrainingTopicsLine
            ? `Selecciona al menos un tema en la línea ${lineNum}.`
            : `Selecciona al menos una norma en la línea ${lineNum}.`
        );
      }

      if (requiresCertifiableNorms && item.norms.length > 0) {
        const nonCertifiable = item.norms.filter((normName) => {
          const normObj = norms.find((n) => n.name === normName);
          return normObj ? !normObj.certifiable : false;
        });

        if (nonCertifiable.length > 0) {
          return setFormError(
            `En la línea ${lineNum}, este servicio solo permite normas certificables (${nonCertifiable.join(', ')}).`
          );
        }
      }

      const amount = Number(item.total);

      if (
        item.total.trim() === '' ||
        !Number.isFinite(amount) ||
        amount < 0
      ) {
        return setFormError(
          `El total de la línea ${lineNum} debe ser mayor o igual a 0.`
        );
      }

      const roundedAmount = Math.round(amount * 100) / 100;
      const lineTotalUsd =
        item.currency === 'USD'
          ? roundedAmount
          : nioToUsd(roundedAmount, rate);

      const lineTotalNio =
        item.currency === 'USD'
          ? usdToNioRound(lineTotalUsd, rate)
          : roundedAmount;

      preparedItems.push({
        service_id: item.service_id,
        norms: item.norms,
        product_package:
          item.catalog?.productPackage?.trim() || null,
        billing_period:
          item.catalog?.billingPeriod?.trim() || null,
        cycle_complete:
          item.catalog?.cycleComplete === true,
        line_total_usd: lineTotalUsd,
        line_total_nio: lineTotalNio,
        sort_order: i,
      });
    }

    const flowError = validateOfferFlow(form.status, form.stage);

    if (flowError) {
      return setFormError(flowError);
    }

    if (link && !/^https?:\/\//i.test(link)) {
      return setFormError(
        'El link de la oferta debe empezar con http:// o https://'
      );
    }
    const dup = offers.find(
      (o) =>
        o.offer_code.toLowerCase() === code.toLowerCase() &&
        o.id !== editing?.id
    );
    if (dup) {
      return setFormError(
        `El código ${dup.offer_code} ya existe (${
          clientName.get(dup.client_id) || 'otro cliente'
        }).`
      );
    }

    const ivaRate = form.iva_exempt
      ? 0
      : editing && editing.iva_rate > 0
      ? editing.iva_rate
      : settings.ivaRate;

    let ivaNioOverride: number | null = null;

    if (!form.iva_exempt && form.iva_override.trim() !== '') {
      const value = Number(form.iva_override);

      if (!Number.isFinite(value) || value < 0) {
        return setFormError(
          'El IVA manual en córdobas debe ser mayor o igual a 0.'
        );
      }

      ivaNioOverride = Math.round(value * 100) / 100;
    }

    const subtotalUsd =
      Math.round(
        preparedItems.reduce((total, item) => total + item.line_total_usd, 0) *
          100
      ) / 100;

    const aggregatedNorms = Array.from(
      new Set(preparedItems.flatMap((item) => item.norms))
    );

    const payload = {
      client_id: form.client_id,
      contact_id: form.contact_id,
      service_id: preparedItems[0]?.service_id || null,
      norms: aggregatedNorms,
      company: form.company,
      status: form.status,
      offer_code: code,
      prepared_date: form.prepared_date,
      subtotal_usd: subtotalUsd,
      exchange_rate: rate,
      iva_rate: ivaRate,
      iva_nio_override: ivaNioOverride,
      stage: form.stage,
      description: form.description.trim() || null,
      owner: form.owner,
      drive_url: link || null,
      observations: form.observations.trim() || null,
    };

    setSaving(true);

    if (editing) {
      const { error } = await supabase
        .from('offers')
        .update(payload)
        .eq('id', editing.id);

      if (error) {
        setSaving(false);
        return setFormError(
          error.code === '23505'
            ? 'Ese código de oferta ya existe.'
            : error.message
        );
      }

      const { error: deleteItemsError } = await supabase
        .from('offer_items')
        .delete()
        .eq('offer_id', editing.id);

      if (deleteItemsError) {
        setSaving(false);
        return setFormError(deleteItemsError.message);
      }

      const { error: insertItemsError } = await supabase
        .from('offer_items')
        .insert(
          preparedItems.map((item) => ({
            ...item,
            offer_id: editing.id,
          }))
        );

      setSaving(false);

      if (insertItemsError) {
        return setFormError(insertItemsError.message);
      }
    } else {
      const { data: createdOffer, error } = await supabase
        .from('offers')
        .insert(payload)
        .select('id')
        .single();

      if (error || !createdOffer) {
        setSaving(false);
        return setFormError(
          error?.code === '23505'
            ? 'Ese código de oferta ya existe.'
            : error?.message || 'No se pudo guardar la oferta.'
        );
      }

      const { error: insertItemsError } = await supabase
        .from('offer_items')
        .insert(
          preparedItems.map((item) => ({
            ...item,
            offer_id: createdOffer.id,
          }))
        );

      if (insertItemsError) {
        await supabase.from('offers').delete().eq('id', createdOffer.id);
        setSaving(false);
        return setFormError(insertItemsError.message);
      }

      setSaving(false);
    }

    setModal(false);
    setWonCode(
      payload.stage === 'aprobado' && editing?.stage !== 'aprobado'
        ? code
        : null
    );
    await loadOffers();
  }

  async function moveOfferToStage(offerId: string, stage: Stage) {
    const offer = offers.find((item) => item.id === offerId);

    if (!offer || offer.stage === stage) return;

    const flowError = validateOfferFlow(offer.status, stage);

    if (flowError) {
      setPageError(flowError);
      return;
    }

    setPageError(null);

    setOffers((current) =>
      current.map((item) =>
        item.id === offerId ? { ...item, stage } : item
      )
    );

    const { error } = await supabase
      .from('offers')
      .update({ stage })
      .eq('id', offerId);

    if (error) {
      setPageError(error.message);
      await loadOffers();
    }
  }

  function openVoidOffer(offer: Offer) {
    if (offer.status === 'anulada') return;
    setVoidError(null);
    setVoidReasonChoice(activeVoidReasons[0]?.label || '__otro__');
    setVoidReasonCustom('');
    setVoidTarget(offer);
  }

  async function confirmVoidOffer() {
    if (!voidTarget) return;
    const offer = voidTarget;
    const reason =
      voidReasonChoice === '__otro__'
        ? voidReasonCustom.trim()
        : voidReasonChoice.trim();
    if (!reason) {
      setVoidError('Selecciona o escribe el motivo de anulación.');
      return;
    }

    setVoidingId(offer.id);
    setVoidError(null);
    setPageError(null);

    const [ordersResult, prospectsResult] = await Promise.all([
      supabase
        .from('service_orders')
        .select('id')
        .eq('offer_id', offer.id)
        .limit(1),
      supabase
        .from('prospects')
        .select('id')
        .eq('offer_id', offer.id)
        .limit(1),
    ]);

    if (ordersResult.error) {
      setVoidingId(null);
      setVoidError(ordersResult.error.message);
      return;
    }

    if (prospectsResult.error) {
      setVoidingId(null);
      setVoidError(prospectsResult.error.message);
      return;
    }

    if (ordersResult.data && ordersResult.data.length > 0) {
      setVoidingId(null);
      setVoidError(
        'No se puede anular esta oferta porque ya tiene una operación relacionada.'
      );
      return;
    }

    if (prospectsResult.data && prospectsResult.data.length > 0) {
      setVoidingId(null);
      setVoidError(
        'No se puede anular esta oferta porque está vinculada a un prospecto.'
      );
      return;
    }

    const note = `[ANULADA ${fmtDate(todayISO())}: ${reason}]`;
    const nextObservations = offer.observations?.trim()
      ? `${offer.observations.trim()}\n${note}`
      : note;

    const { error } = await supabase
      .from('offers')
      .update({
        status: 'anulada',
        observations: nextObservations,
      })
      .eq('id', offer.id);

    setVoidingId(null);

    if (error) {
      setVoidError(
        error.code === '23514'
          ? 'La base de datos todavía no permite el estado "anulada" en ofertas. Ejecuta primero el SQL indicado para habilitarlo.'
          : error.message
      );
      return;
    }

    setVoidTarget(null);
    setVoidReasonChoice('');
    setVoidReasonCustom('');
    await loadOffers();
  }

  function openReopenOffer(offer: Offer) {
    if (offer.status !== 'anulada') return;
    setReopenError(null);
    setReopenTarget(offer);
  }

  async function confirmReopenOffer() {
    if (!reopenTarget) return;
    const offer = reopenTarget;
    setReopeningId(offer.id);
    setReopenError(null);
    setPageError(null);

    const note = `[REABIERTA ${fmtDate(todayISO())}]`;
    const nextObservations = offer.observations?.trim()
      ? `${offer.observations.trim()}\n${note}`
      : note;

    const { error } = await supabase
      .from('offers')
      .update({
        status: 'pendiente',
        observations: nextObservations,
      })
      .eq('id', offer.id);

    setReopeningId(null);

    if (error) {
      setReopenError(error.message);
      return;
    }

    setReopenTarget(null);
    await loadOffers();
  }

  async function saveNewClient() {
    setMiniError(null);
    const legal = ncLegal.trim().toUpperCase();
    const trade = ncTrade.trim().toUpperCase();
    const ruc = ncRuc.trim().toUpperCase();
    const legalMsg = validateLegalNameFormat(legal);
    if (legalMsg) return setMiniError(legalMsg);
    const rucMsg = validateRuc(ruc, ncCountry);
    if (rucMsg) return setMiniError(rucMsg);
    const existing = clients.find((c) => c.ruc === ruc);
    if (existing)
      return setMiniError(
        `Ese RUC ya existe para "${existing.legal_name}". Selecciónalo en la lista.`
      );

    setMiniSaving(true);
    const { data, error } = await supabase
      .from('clients')
      .insert({
        legal_name: legal,
        trade_name: trade || null,
        country: ncCountry,
        ruc,
      })
      .select('id')
      .single();
    setMiniSaving(false);
    if (error || !data) {
      return setMiniError(
        error?.code === '23505'
          ? 'Ese RUC ya está registrado.'
          : error?.message || 'Error al crear cliente.'
      );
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
    const mail = nkEmail.trim().toLowerCase();
    const wa = normalizeWhatsapp(nkWhatsapp);

    if (!form.client_id) {
      return setMiniError('Selecciona primero el cliente.');
    }

    if (!first || !last) {
      return setMiniError('Escribe nombre y apellido.');
    }

    if (mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
      return setMiniError('El correo no es válido.');
    }

    if (wa && !WA_RE.test(wa)) {
      return setMiniError('WhatsApp inválido (+50588758899).');
    }

    setMiniSaving(true);

    const dupMsg = await findDuplicateContactMessage({
      email: mail || null,
      whatsapp: wa || null,
    });

    if (dupMsg) {
      setMiniSaving(false);
      return setMiniError(
        `${dupMsg} Si también atiende a esta empresa, vincúlalo en el módulo Contactos.`
      );
    }

    const { data: person, error: personError } = await supabase
      .from('contact_people')
      .insert({
        first_name: first,
        last_name: last,
        email: mail || null,
        whatsapp: wa || null,
        status: 'active',
      })
      .select('id, first_name, last_name, email, whatsapp, status')
      .single();

    if (personError || !person) {
      setMiniSaving(false);
      return setMiniError(
        personError?.message || 'No se pudo crear el contacto.'
      );
    }

    const { error: linkError } = await supabase
      .from('client_contact_links')
      .insert({
        person_id: person.id,
        client_id: form.client_id,
        department: nkDept,
        is_primary: clientContacts.length === 0,
        status: 'active',
      });

    if (linkError) {
      await supabase
        .from('contact_people')
        .delete()
        .eq('id', person.id);

      setMiniSaving(false);
      return setMiniError(linkError.message);
    }

    const newContact: ContactOption = {
      id: person.id,
      full_name: `${person.first_name} ${person.last_name}`.trim(),
      department: nkDept,
      is_primary: clientContacts.length === 0,
      status: person.status,
    };

    setClientContacts((current) => [
      ...current,
      newContact,
    ]);

    setContactName((current) => {
      const next = new Map(current);
      next.set(newContact.id, newContact.full_name);
      return next;
    });

    setField('contact_id', person.id);

    onDataChanged();

    setContactPanel(false);
    setNkFirst('');
    setNkLast('');
    setNkEmail('');
    setNkWhatsapp('');
    setMiniSaving(false);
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
        (o.contact_id ? contactName.get(o.contact_id) || '' : '')
          .toLowerCase()
          .includes(q) ||
        (clientName.get(o.client_id) || '').toLowerCase().includes(q) ||
        (o.service_id ? serviceName.get(o.service_id) || '' : '')
          .toLowerCase()
          .includes(q) ||
        (o.norms || []).join(' ').toLowerCase().includes(q) ||
        (o.description || '').toLowerCase().includes(q)
      );
    });
  }, [
    offers,
    search,
    stageFilter,
    companyFilter,
    ownerFilter,
    clientName,
    contactName,
    serviceName,
  ]);

  const sortedOffers = useMemo(() => {
    return [...filtered].sort((a, b) => {
      const codeCmp = compareOfferCodeDesc(a.offer_code, b.offer_code);
      if (codeCmp !== 0) return codeCmp;
      return b.prepared_date.localeCompare(a.prepared_date);
    });
  }, [filtered]);

  const totalUsd = filtered
    .filter((o) => o.status !== 'anulada')
    .reduce((sum, o) => sum + o.subtotal_usd, 0);

  const ownerFilterNames = Array.from(
    new Set([...owners.map((o) => o.name), ...offers.map((o) => o.owner)])
  ).sort((a, b) => a.localeCompare(b));
  const activeOwnerNames = owners.filter((o) => o.active).map((o) => o.name);
  const formOwnerNames =
    form.owner && !activeOwnerNames.includes(form.owner)
      ? [...activeOwnerNames, form.owner]
      : activeOwnerNames;

  const previewRate = editing?.exchange_rate ?? currentRate;
  const rawPreviewUsd = form.items.reduce((total, item) => {
    const value = Number(item.total);
    if (item.total.trim() === '' || !Number.isFinite(value) || value < 0) {
      return total;
    }

    const roundedValue = Math.round(value * 100) / 100;
    const lineUsd =
      item.currency === 'USD'
        ? roundedValue
        : nioToUsd(roundedValue, previewRate);

    return total + lineUsd;
  }, 0);
  const previewUsd = Math.round(rawPreviewUsd * 100) / 100;

  const typedIvaOverride = Number(form.iva_override);

  const previewIvaOverride =
    !form.iva_exempt &&
    form.iva_override.trim() !== '' &&
    Number.isFinite(typedIvaOverride) &&
    typedIvaOverride >= 0
      ? Math.round(typedIvaOverride * 100) / 100
      : null;

  const previewSubtotalNio = usdToNioRound(previewUsd, previewRate);

  const previewIvaRate = form.iva_exempt
    ? 0
    : editing && editing.iva_rate > 0
    ? editing.iva_rate
    : settings.ivaRate;

  const previewIvaNio =
    previewIvaOverride ??
    Math.round(previewSubtotalNio * previewIvaRate * 100) / 100;

  const previewTotalNio = previewSubtotalNio + previewIvaNio;
  const previewIvaUsd = nioToUsd(previewIvaNio, previewRate);
  const previewTotalUsd = previewUsd + previewIvaUsd;

  const contactOptions = clientContacts.filter(
    (c) => c.status === 'active' || c.id === form.contact_id
  );

  if (loading)
    return <p className="text-sm text-slate-500">Cargando ofertas...</p>;

  const inputCls =
    'w-full px-3 py-2 text-sm border border-slate-200 rounded-lg';

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-mcqc-dark">
            Seguimiento de Ofertas
          </h1>
          <p className="text-sm text-slate-500">
            Organiza tus ofertas por etapa, revisa su estado y da seguimiento a
            cada oportunidad comercial.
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

      {pageError && (
        <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">
          {pageError}
        </div>
      )}

      {wonCode && (
        <div className="p-3 text-sm bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg flex flex-wrap items-center justify-between gap-2">
          <span>
            La oferta {wonCode} quedó aprobada y ya tiene su tarjeta en
            Proyectos.
          </span>
          <span className="flex gap-3 text-xs">
            <button
              type="button"
              onClick={onOpenOperations}
              className="font-semibold underline"
            >
              Ir a Proyectos
            </button>
            <button
              type="button"
              onClick={() => setWonCode(null)}
              className="underline"
            >
              Cerrar
            </button>
          </span>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(Object.keys(STAGES) as Stage[]).map((s) => {
          const list = offers.filter(
            (o) => o.stage === s && o.status !== 'anulada'
          );
          const total = list.reduce((sum, o) => sum + o.subtotal_usd, 0);
          const active = stageFilter === s;
          return (
            <button
              key={s}
              type="button"
              onClick={() => setStageFilter(active ? '' : s)}
              className={`text-left bg-white p-3.5 rounded-xl border transition-all ${
                active
                  ? 'border-mcqc-petrol ring-1 ring-mcqc-petrol'
                  : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <p className={`text-xs font-semibold ${STAGE_TEXT[s]}`}>
                {STAGES[s]}
              </p>
              <p className="text-2xl font-bold text-mcqc-dark mt-1 tabular-nums">
                {list.length}
              </p>
              <p className="text-xs text-slate-500 font-mono tabular-nums">
                {usd(total)}
              </p>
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
        <div className="inline-flex gap-1 rounded-xl bg-slate-200/70 p-1 self-start">
          {(['MC', 'QC'] as Company[]).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCompanyFilter(companyFilter === c ? '' : c)}
              className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                companyFilter === c
                  ? 'bg-mcqc-dark text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {c}
            </button>
          ))}
        </div>
        <select
          value={ownerFilter}
          onChange={(e) => setOwnerFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white"
        >
          <option value="">Todos los responsables</option>
          {ownerFilterNames.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
        <div className="inline-flex gap-1 rounded-xl bg-slate-200/70 p-1 self-start">
          <button
            type="button"
            onClick={() => setViewMode('kanban')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              viewMode === 'kanban'
                ? 'bg-mcqc-dark text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
            Kanban
          </button>
          <button
            type="button"
            onClick={() => setViewMode('lista')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
              viewMode === 'lista'
                ? 'bg-mcqc-dark text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <List className="h-4 w-4" />
            Lista
          </button>
        </div>
      </div>

      <p className="text-xs text-slate-500 font-mono tabular-nums">
        {filtered.length} oferta{filtered.length === 1 ? '' : 's'} · Total{' '}
        {usd(totalUsd)}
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

      {viewMode === 'lista' ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="hidden lg:grid lg:grid-cols-[110px_84px_1fr_125px_140px_130px_96px] gap-3 px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
            <span>Código</span>
            <span>Fecha</span>
            <span>Cliente / Descripción</span>
            <span className="text-right">Subtotal</span>
            <span>Estado / Etapa</span>
            <span>Responsable</span>
            <span className="text-right">Acciones</span>
          </div>

          <div className="divide-y divide-slate-100">
            {sortedOffers.map((offer) => {
              const serviceLines = describeOfferLines(offer);
              const primaryLine = serviceLines[0] || '';
              const extraLinesCount = Math.max(0, serviceLines.length - 1);
              const scopeNote = offer.description?.trim() || '';
              const clientLabel = clientName.get(offer.client_id) || 'Cliente';
              const isVoided = offer.status === 'anulada';
              const statusBadgeCls =
                offer.status === 'enviada'
                  ? 'bg-emerald-100 text-emerald-700'
                  : offer.status === 'en_revision'
                    ? 'bg-amber-100 text-amber-700'
                    : offer.status === 'anulada'
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-slate-100 text-slate-600';

              return (
                <div
                  key={offer.id}
                  className={`transition-colors ${
                    isVoided ? 'bg-slate-50/70 opacity-75' : 'hover:bg-slate-50/70'
                  }`}
                >
                  {/* Escritorio */}
                  <div className="hidden lg:grid lg:grid-cols-[110px_84px_1fr_125px_140px_130px_96px] gap-3 px-4 py-2.5 items-center text-sm">
                    <div className="min-w-0">
                      <span
                        className={`font-mono font-semibold text-mcqc-dark ${
                          isVoided ? 'line-through text-slate-400' : ''
                        }`}
                      >
                        {offer.offer_code}
                      </span>
                      <p className="text-[10px] font-medium text-slate-400 leading-tight">
                        {offer.company}
                        {offer.iva_rate === 0 && (
                          <span className="text-amber-700"> · Exonerada</span>
                        )}
                      </p>
                    </div>

                    <span
                      className={`text-xs font-mono tabular-nums ${
                        isOlderThanOneMonth(offer.prepared_date) && !isVoided
                          ? 'font-semibold text-rose-600'
                          : 'text-slate-500'
                      }`}
                    >
                      {fmtDate(offer.prepared_date)}
                    </span>

                    <div className="min-w-0">
                      <p className="font-medium text-mcqc-dark truncate">
                        {clientLabel}
                      </p>
                      {primaryLine && (
                        <p
                          className="text-xs text-slate-600 truncate"
                          title={serviceLines.join('\n')}
                        >
                          {primaryLine}
                          {extraLinesCount > 0 && (
                            <span className="ml-1 text-mcqc-petrol font-medium">
                              (+{extraLinesCount} más)
                            </span>
                          )}
                        </p>
                      )}
                      {scopeNote && (
                        <p className="text-[11px] text-slate-400 truncate italic">
                          {scopeNote}
                        </p>
                      )}
                    </div>

                    <div className="text-right font-mono tabular-nums">
                      <p
                        className={`text-sm font-semibold leading-tight ${
                          isVoided ? 'line-through text-slate-400' : 'text-mcqc-dark'
                        }`}
                      >
                        {usd(offer.subtotal_usd)}
                      </p>
                      <p className="text-[11px] text-slate-400 leading-tight">
                        {nio(offer.subtotal_nio)}
                      </p>
                    </div>

                    <div className="min-w-0 space-y-1">
                      <p
                        className={`text-xs font-semibold ${STAGE_TEXT[offer.stage]}`}
                      >
                        {STAGES[offer.stage]}
                      </p>
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusBadgeCls}`}
                      >
                        {OFFER_STATUS[offer.status]}
                      </span>
                    </div>

                    <span className="text-xs text-slate-600 truncate">
                      {offer.owner}
                    </span>

                    <div className="flex items-center justify-end gap-1">
                      {offer.drive_url && (
                        <a
                          href={offer.drive_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 text-mcqc-petrol hover:bg-slate-100 rounded-lg"
                          title="Abrir documento"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => openForm(offer)}
                        className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
                        title="Editar oferta"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      {isVoided ? (
                        <button
                          type="button"
                          onClick={() => openReopenOffer(offer)}
                          disabled={reopeningId === offer.id}
                          className="p-1.5 text-mcqc-petrol hover:bg-slate-100 rounded-lg disabled:opacity-50"
                          title="Reabrir oferta"
                          aria-label="Reabrir oferta"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openVoidOffer(offer)}
                          disabled={voidingId === offer.id}
                          className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg disabled:cursor-not-allowed disabled:opacity-30"
                          title="Anular oferta"
                          aria-label="Anular oferta"
                        >
                          <Ban className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Móvil */}
                  <div className="lg:hidden p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-sm min-w-0">
                        <span
                          className={`font-mono font-semibold text-mcqc-dark ${
                            isVoided ? 'line-through text-slate-400' : ''
                          }`}
                        >
                          {offer.offer_code}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {offer.company}
                        </span>
                        <span
                          className={`text-xs font-mono tabular-nums ${
                            isOlderThanOneMonth(offer.prepared_date) && !isVoided
                              ? 'font-semibold text-rose-600'
                              : 'text-slate-500'
                          }`}
                        >
                          {fmtDate(offer.prepared_date)}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {offer.drive_url && (
                          <a
                            href={offer.drive_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 text-mcqc-petrol hover:bg-slate-100 rounded-lg"
                            title="Abrir documento"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => openForm(offer)}
                          className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
                          title="Editar oferta"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        {isVoided ? (
                          <button
                            type="button"
                            onClick={() => openReopenOffer(offer)}
                            disabled={reopeningId === offer.id}
                            className="p-1.5 text-mcqc-petrol hover:bg-slate-100 rounded-lg disabled:opacity-50"
                            title="Reabrir oferta"
                            aria-label="Reabrir oferta"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openVoidOffer(offer)}
                            disabled={voidingId === offer.id}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg disabled:cursor-not-allowed disabled:opacity-30"
                            title="Anular oferta"
                            aria-label="Anular oferta"
                          >
                            <Ban className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-baseline justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-mcqc-dark truncate">
                          {clientLabel}
                        </p>
                        {primaryLine && (
                          <p
                            className="text-xs text-slate-600 truncate"
                            title={serviceLines.join('\n')}
                          >
                            {primaryLine}
                            {extraLinesCount > 0 && (
                              <span className="ml-1 text-mcqc-petrol font-medium">
                                (+{extraLinesCount} más)
                              </span>
                            )}
                          </p>
                        )}
                        {scopeNote && (
                          <p className="text-[11px] text-slate-400 truncate italic">
                            {scopeNote}
                          </p>
                        )}
                      </div>
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <p
                          className={`text-sm font-bold ${
                            isVoided ? 'line-through text-slate-400' : 'text-mcqc-dark'
                          }`}
                        >
                          {usd(offer.subtotal_usd)}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {nio(offer.subtotal_nio)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-semibold ${STAGE_TEXT[offer.stage]}`}
                        >
                          {STAGES[offer.stage]}
                        </span>
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusBadgeCls}`}
                        >
                          {OFFER_STATUS[offer.status]}
                        </span>
                      </div>
                      <span className="text-slate-500 truncate">
                        {offer.owner}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}

            {sortedOffers.length === 0 && (
              <p className="text-sm text-slate-500 p-8 text-center">
                No hay ofertas en esta vista.
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
          {(Object.keys(STAGES) as Stage[]).map((stage) => {
            const stageOffers = filtered.filter(
              (offer) => offer.stage === stage
            );

            const stageUsd = stageOffers
              .filter((offer) => offer.status !== 'anulada')
              .reduce((sum, offer) => sum + offer.subtotal_usd, 0);

            return (
              <section
                key={stage}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();

                  if (draggedOfferId) {
                    void moveOfferToStage(draggedOfferId, stage);
                    setDraggedOfferId(null);
                  }
                }}
                className="min-w-0 rounded-xl border border-slate-200 bg-slate-100 p-3"
              >
                <div className="mb-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className={`text-sm font-bold ${STAGE_TEXT[stage]}`}>
                      {STAGES[stage]}
                    </h2>

                    <div className="flex items-center gap-2">
                      {(stage === 'aprobado' || stage === 'perdido') && (
                        <button
                          type="button"
                          onClick={() => toggleStage(stage)}
                          className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-lg font-bold text-slate-600 hover:bg-slate-200"
                          title={
                            collapsedStages.has(stage) ? 'Expandir' : 'Resumir'
                          }
                        >
                          {collapsedStages.has(stage) ? '+' : '−'}
                        </button>
                      )}

                      <span className="rounded-full bg-white px-2 py-1 text-xs font-semibold text-slate-500">
                        {stageOffers.length}
                      </span>
                    </div>
                  </div>

                  <p className="mt-1 text-xs font-semibold text-mcqc-dark">
                    {usd(stageUsd)}
                  </p>
                </div>

                <div className="space-y-3">
                  {stageOffers.map((offer) =>
                    collapsedStages.has(stage) ? (
                      <article
                        key={offer.id}
                        draggable={offer.status !== 'anulada'}
                        onDragStart={() => {
                          if (offer.status !== 'anulada') setDraggedOfferId(offer.id);
                        }}
                        onDragEnd={() => setDraggedOfferId(null)}
                        className={`rounded-xl border border-slate-200 p-3 shadow-sm ${
                          offer.status === 'anulada'
                            ? 'bg-slate-50 opacity-75'
                            : 'cursor-grab bg-white active:cursor-grabbing'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className={`font-mono text-sm font-bold ${offer.status === 'anulada' ? 'line-through text-slate-400' : 'text-mcqc-dark'}`}>
                              {offer.offer_code}
                              <span className="ml-2 text-xs font-normal text-slate-500">
                                {offer.company} · {fmtDate(offer.prepared_date)}
                              </span>
                            </p>

                            <p className="truncate text-sm text-slate-700">
                              {clientName.get(offer.client_id) || 'Cliente'}
                            </p>
                          </div>

                          <div className="flex shrink-0 gap-1">
                            <button
                              type="button"
                              onClick={() => openForm(offer)}
                              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                              title="Editar oferta"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>

                            {offer.status === 'anulada' ? (
                              <button
                                type="button"
                                onClick={() => openReopenOffer(offer)}
                                disabled={reopeningId === offer.id}
                                className="rounded-lg p-2 text-mcqc-petrol hover:bg-slate-100 disabled:opacity-50"
                                title="Reabrir oferta"
                                aria-label="Reabrir oferta"
                              >
                                <RotateCcw className="h-4 w-4" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openVoidOffer(offer)}
                                disabled={voidingId === offer.id}
                                className="rounded-lg p-2 text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-30"
                                title="Anular oferta"
                                aria-label="Anular oferta"
                              >
                                <Ban className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        <p className={`mt-2 font-mono text-sm font-semibold ${offer.status === 'anulada' ? 'line-through text-slate-400' : 'text-mcqc-dark'}`}>
                          {usd(offer.subtotal_usd)}
                        </p>
                      </article>
                    ) : (
                      <article
                        key={offer.id}
                        draggable={offer.status !== 'anulada'}
                        onDragStart={() => {
                          if (offer.status !== 'anulada') setDraggedOfferId(offer.id);
                        }}
                        onDragEnd={() => setDraggedOfferId(null)}
                        className={`rounded-xl border border-slate-200 p-3 shadow-sm ${
                          offer.status === 'anulada'
                            ? 'bg-slate-50 opacity-75'
                            : 'cursor-grab bg-white active:cursor-grabbing'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className={`font-mono text-sm font-bold ${offer.status === 'anulada' ? 'line-through text-slate-400' : 'text-mcqc-dark'}`}>
                              {offer.offer_code}
                              <span
                                className={`ml-2 text-xs ${
                                  isOlderThanOneMonth(offer.prepared_date) &&
                                  offer.status !== 'anulada'
                                    ? 'font-semibold text-rose-600'
                                    : 'font-normal text-slate-500'
                                }`}
                              >
                                {fmtDate(offer.prepared_date)}
                              </span>
                            </p>

                            <p className="truncate text-sm font-medium text-slate-700">
                              {clientName.get(offer.client_id) || 'Cliente'}
                            </p>

                            <span
                              className={`mt-2 inline-flex rounded-full px-2 py-1 text-xs font-semibold ${
                                offer.status === 'enviada'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : offer.status === 'en_revision'
                                    ? 'bg-amber-100 text-amber-700'
                                    : offer.status === 'anulada'
                                      ? 'bg-rose-100 text-rose-700'
                                      : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {OFFER_STATUS[offer.status]}
                            </span>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openForm(offer)}
                              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                              title="Editar oferta"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>

                            {offer.status === 'anulada' ? (
                              <button
                                type="button"
                                onClick={() => openReopenOffer(offer)}
                                disabled={reopeningId === offer.id}
                                className="rounded-lg p-2 text-mcqc-petrol hover:bg-slate-100 disabled:opacity-50"
                                title="Reabrir oferta"
                                aria-label="Reabrir oferta"
                              >
                                <RotateCcw className="h-4 w-4" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openVoidOffer(offer)}
                                disabled={voidingId === offer.id}
                                className="rounded-lg p-2 text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-30"
                                title="Anular oferta"
                                aria-label="Anular oferta"
                              >
                                <Ban className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="mt-3 border-t border-slate-100 pt-2">
                          <div>
                            <p className="text-[10px] text-slate-400">
                              Subtotal
                            </p>

                            <p className="font-mono text-sm font-semibold text-mcqc-dark">
                              {nio(offer.subtotal_nio)}
                            </p>

                            <p className="text-xs font-mono text-slate-500">
                              {usd(offer.subtotal_usd)}
                            </p>
                          </div>

                          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-2">
                            <div>
                              <p className="text-[10px] text-slate-400">
                                IVA {fmtPercent(offer.iva_rate)}
                              </p>

                              <p className="font-mono text-xs text-slate-600">
                                {nio(offer.iva_nio)}
                              </p>

                              <p className="font-mono text-xs text-slate-500">
                                {usd(offer.iva_usd)}
                              </p>
                            </div>

                            <div className="text-right">
                              <p className="text-[10px] text-slate-400">
                                Total
                              </p>

                              <p className="font-mono text-sm font-bold text-mcqc-dark">
                                {nio(offer.total_nio)}
                              </p>

                              <p className="font-mono text-xs font-semibold text-slate-600">
                                {usd(offer.total_usd)}
                              </p>
                            </div>
                          </div>
                        </div>

                        {offer.drive_url && (
                          <a
                            href={offer.drive_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-mcqc-petrol hover:underline"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            Documento
                          </a>
                        )}
                      </article>
                    )
                  )}

                  {stageOffers.length === 0 && (
                    <p className="rounded-lg border border-dashed border-slate-300 bg-white/60 p-4 text-center text-xs text-slate-400">
                      No hay ofertas
                    </p>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <Modal
        open={modal}
        onClose={() => setModal(false)}
        title={editing ? 'Editar Oferta' : 'Nueva Oferta'}
        maxWidth="lg"
      >
        <form onSubmit={save} className="space-y-3">
          {formError && (
            <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">
              {formError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Empresa *
            </label>

            <div className="inline-flex gap-1 rounded-xl bg-slate-200/70 p-1">
              {(['MC', 'QC'] as Company[]).map((company) => (
                <button
                  key={company}
                  type="button"
                  onClick={() => setField('company', company)}
                  className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                    form.company === company
                      ? 'bg-mcqc-dark text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {company}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs text-slate-500">
              Fecha *
              <DateInput
                required
                value={form.prepared_date}
                onChange={(iso) => {
                  setField('prepared_date', iso);

                  if (!editing) {
                    loadSuggestion(iso);
                  }
                }}
                className={`mt-0.5 ${inputCls} text-slate-800`}
              />
            </label>

            <label className="text-xs text-slate-500">
              Código *
              <input
                required
                placeholder={suggestedCode || 'OTF_26001'}
                value={form.offer_code}
                onChange={(event) => {
                  codeEdited.current = true;
                  setField('offer_code', event.target.value);
                }}
                className={`mt-0.5 ${inputCls} font-mono text-slate-800`}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Responsable *
              </label>
              <select
                required
                value={form.owner}
                onChange={(e) => setField('owner', e.target.value)}
                className={`${inputCls} bg-white`}
              >
                <option value="">Selecciona...</option>
                {formOwnerNames.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Estado
              </label>
              <select
                value={form.status}
                onChange={(e) =>
                  setField('status', e.target.value as OfferStatus)
                }
                className={`${inputCls} bg-white`}
              >
                {(Object.keys(OFFER_STATUS) as OfferStatus[])
                  .filter((k) => k !== 'anulada' || form.status === 'anulada')
                  .map((k) => (
                    <option key={k} value={k}>
                      {OFFER_STATUS[k]}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Etapa
              </label>
              <select
                value={form.stage}
                onChange={(e) => setField('stage', e.target.value as Stage)}
                className={`${inputCls} bg-white`}
              >
                {(Object.keys(STAGES) as Stage[]).map((k) => (
                  <option key={k} value={k}>
                    {STAGES[k]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-slate-700">
                  Cliente *
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMiniError(null);
                    setContactPanel(false);
                    setClientPanel((v) => !v);
                  }}
                  className="inline-flex items-center gap-1 text-xs text-mcqc-petrol hover:underline"
                >
                  <Building2 className="w-3 h-3" />{' '}
                  {clientPanel ? 'Cancelar' : '+ Nuevo cliente'}
                </button>
              </div>
              <ClientSearchInput
                clients={clients}
                value={form.client_id}
                onChange={selectClient}
                placeholder="Buscar cliente por nombre o RUC"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-medium text-slate-700">
                  Contacto *
                </span>
                {form.client_id && (
                  <button
                    type="button"
                    onClick={() => {
                      setMiniError(null);
                      setClientPanel(false);
                      setContactPanel((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 text-xs text-mcqc-petrol hover:underline"
                  >
                    <UserPlus className="w-3 h-3" />{' '}
                    {contactPanel ? 'Cancelar' : '+ Nuevo contacto'}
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
                <option value="">
                  {form.client_id
                    ? 'Selecciona contacto...'
                    : 'Elige primero un cliente'}
                </option>
                {contactOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.full_name} ({departments[c.department] || c.department})
                    {c.is_primary ? ' ★' : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {clientPanel && (
            <div
              onKeyDown={noEnter}
              className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2"
            >
              <p className="text-xs font-semibold text-mcqc-dark">
                Alta rápida de cliente
              </p>
              {miniError && (
                <p className="text-xs text-rose-700">{miniError}</p>
              )}
              <div className="space-y-1">
                <input
                  placeholder="Razón social * (ej: EMPRESA, S. A.)"
                  value={ncLegal}
                  onChange={(e) => setNcLegal(e.target.value.toUpperCase())}
                  className={`${inputCls} uppercase`}
                />
                <p className="text-[11px] text-slate-500">
                  Solo mayúsculas. Para S. A. usa el formato exacto:{' '}
                  <span className="font-mono font-medium text-slate-700">
                    EMPRESA, S. A.
                  </span>{' '}
                  (coma, espacio, S., espacio, A.).
                </p>
              </div>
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
                  {COUNTRIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <input
                  placeholder={
                    ncCountry === 'NI'
                      ? 'RUC (14 chars) *'
                      : 'RUC / ID fiscal *'
                  }
                  value={ncRuc}
                  maxLength={ncCountry === 'NI' ? 14 : 40}
                  onChange={(e) =>
                    setNcRuc(formatRucInput(e.target.value, ncCountry))
                  }
                  className={`${inputCls} font-mono uppercase`}
                />
              </div>
              <input
                placeholder="Nombre comercial"
                value={ncTrade}
                onChange={(e) => setNcTrade(e.target.value.toUpperCase())}
                className={`${inputCls} uppercase`}
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={miniSaving}
                  onClick={saveNewClient}
                  className="px-3 py-1.5 text-xs font-medium bg-mcqc-petrol text-white rounded-lg"
                >
                  {miniSaving ? 'Guardando...' : 'Crear cliente'}
                </button>
              </div>
            </div>
          )}

          {contactPanel && (
            <div
              onKeyDown={noEnter}
              className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2"
            >
              <p className="text-xs font-semibold text-mcqc-dark">
                Alta rápida de contacto
              </p>
              {miniError && (
                <p className="text-xs text-rose-700">{miniError}</p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <input
                  placeholder="Nombre *"
                  value={nkFirst}
                  onChange={(e) => setNkFirst(e.target.value)}
                  className={inputCls}
                />
                <input
                  placeholder="Apellido *"
                  value={nkLast}
                  onChange={(e) => setNkLast(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={nkDept}
                  onChange={(e) => setNkDept(e.target.value)}
                  className={`${inputCls} bg-white`}
                >
                  {Object.entries(departments).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
                <input
                  placeholder="Correo"
                  value={nkEmail}
                  onChange={(e) => setNkEmail(e.target.value)}
                  className={inputCls}
                />
                <input
                  placeholder="WhatsApp"
                  value={nkWhatsapp}
                  onChange={(e) => setNkWhatsapp(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={miniSaving}
                  onClick={saveNewContact}
                  className="px-3 py-1.5 text-xs font-medium bg-mcqc-petrol text-white rounded-lg"
                >
                  {miniSaving ? 'Guardando...' : 'Crear contacto'}
                </button>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <OfferItemsEditor
              items={form.items}
              services={services}
              catalogOptions={catalogOptions}
              norms={norms}
              rate={previewRate}
              inputClassName={inputCls}
              compactLayout
              onChange={(items) => setField('items', items)}
            />
            {loadingItems && (
              <p className="text-xs text-slate-500">
                Cargando líneas de servicio...
              </p>
            )}
          </div>

          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.iva_exempt}
                  onChange={(e) => {
                    const checked = e.target.checked;

                    setForm((current) => ({
                      ...current,
                      iva_exempt: checked,
                      iva_override: checked ? '' : current.iva_override,
                    }));
                  }}
                />
                Oferta exonerada de IVA (IVA 0 %)
              </label>

              {clients.find((c) => c.id === form.client_id)?.is_iva_exempt && (
                <p className="text-xs text-amber-700">
                  Este cliente está configurado como exonerado de IVA.
                </p>
              )}
            </div>

            {!form.iva_exempt && (
              <div>
                <label className="mb-1 block text-xs text-slate-500">
                  IVA manual en C$ (opcional — dejar vacío para cálculo
                  automático del {fmtPercent(previewIvaRate)} %)
                </label>

                <input
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="Automático"
                  value={form.iva_override}
                  onChange={(e) => setField('iva_override', e.target.value)}
                  className={`${inputCls} font-mono`}
                />
              </div>
            )}

            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-sm tabular-nums">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <p className="font-sans text-[11px] text-slate-400">
                    Subtotal
                  </p>
                  <p className="font-medium">{nio(previewSubtotalNio)}</p>
                </div>

                <div>
                  <p className="font-sans text-[11px] text-slate-400">
                    IVA {fmtPercent(previewIvaRate)} %
                  </p>
                  <p className="font-medium">{nio(previewIvaNio)}</p>
                </div>

                <div>
                  <p className="font-sans text-[11px] text-slate-400">Total</p>
                  <p className="font-bold text-mcqc-dark">
                    {nio(previewTotalNio)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 border-t border-slate-200 pt-2 text-xs text-slate-500">
                <p>{usd(previewUsd)}</p>
                <p>{usd(previewIvaUsd)}</p>
                <p className="font-semibold text-slate-600">
                  {usd(previewTotalUsd)}
                </p>
              </div>
            </div>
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

          {formError && (
            <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">
              {formError}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModal(false)}
              className="px-4 py-2 text-sm bg-slate-100 rounded-lg"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || loadingItems}
              className="px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark disabled:opacity-60"
            >
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(voidTarget)}
        onClose={() => {
          if (!voidingId) setVoidTarget(null);
        }}
        title="Anular oferta"
        maxWidth="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-700">
            ¿Deseas anular la oferta{' '}
            <span className="font-mono font-semibold text-mcqc-dark">
              {voidTarget?.offer_code}
            </span>
            ? Su número consecutivo se conservará y no se volverá a usar.
          </p>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Motivo de anulación *
            </label>
            <select
              required
              value={voidReasonChoice}
              onChange={(e) => setVoidReasonChoice(e.target.value)}
              className={`${inputCls} bg-white`}
            >
              {activeVoidReasons.map((vr) => (
                <option key={vr.id} value={vr.label}>
                  {vr.label}
                </option>
              ))}
              <option value="__otro__">Otro (escribir)</option>
            </select>
          </div>
          {voidReasonChoice === '__otro__' && (
            <input
              required
              placeholder="Describe el motivo *"
              value={voidReasonCustom}
              onChange={(e) => setVoidReasonCustom(e.target.value)}
              className={inputCls}
            />
          )}

          {voidError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              {voidError}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={Boolean(voidingId)}
              onClick={() => setVoidTarget(null)}
              className="rounded-lg bg-slate-100 px-4 py-2 text-sm text-slate-700 hover:bg-slate-200 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={Boolean(voidingId)}
              onClick={() => void confirmVoidOffer()}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {voidingId ? 'Anulando...' : 'Anular oferta'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(reopenTarget)}
        onClose={() => {
          if (!reopeningId) setReopenTarget(null);
        }}
        title="Reabrir oferta"
        maxWidth="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-700">
            ¿Deseas volver a abrir la oferta{' '}
            <span className="font-mono font-semibold text-mcqc-dark">
              {reopenTarget?.offer_code}
            </span>
            ? Volverá al estado <strong>Pendiente</strong> conservando su
            mismo número consecutivo y se dejará nota en observaciones.
          </p>

          {reopenError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              {reopenError}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={Boolean(reopeningId)}
              onClick={() => setReopenTarget(null)}
              className="rounded-lg bg-slate-100 px-4 py-2 text-sm text-slate-700 hover:bg-slate-200 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={Boolean(reopeningId)}
              onClick={() => void confirmReopenOffer()}
              className="rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-medium text-white hover:bg-mcqc-dark disabled:opacity-50"
            >
              {reopeningId ? 'Reabriendo...' : 'Reabrir oferta'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}