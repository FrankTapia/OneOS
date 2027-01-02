import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { LayoutGrid, List, Plus, Search } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { findDuplicateContactMessage } from '../../lib/contacts';
import {
  fmtDate,
  formatServiceLineDescription,
  nioToUsd,
  todayISO,
  usd,
  usdToNioRound,
} from '../../lib/format';
import {
  normalizeWhatsapp,
  validateLegalNameFormat,
  validateRuc,
  WA_RE,
} from '../../lib/validators';
import { FALLBACK_VOID_REASONS } from '../../lib/settings';
import type { Company } from '../../lib/types';
import OfferFormModal from './OfferFormModal';
import { printOfferPdf } from './OfferPrint';
import { downloadOfferWord } from './OfferWord';
import OffersKanbanView from './OffersKanbanView';
import OffersListView from './OffersListView';
import OfferStatusModals from './OfferStatusModals';
import {
  compareOfferCodeDesc,
  computeOfferDiscount,
  emptyForm,
  emptyOfferItem,
  nextOfferCode,
  normalizeCatalogText,
  OFFER_CODE_PREFIX,
  STAGE_TEXT,
  STAGES,
  validateOfferFlow,
  yearOf,
  type ContactOption,
  type DiscountType,
  type FormState,
  type Offer,
  type OfferItemRow,
  type OffersProps,
  type Stage,
} from './offerUtils';

export type { OfferClient, OfferDraftRequest } from './offerUtils';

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
  const [currentUserEmail, setCurrentUserEmail] = useState('');
  const [currentUserName, setCurrentUserName] = useState('');
  const [contactDetails, setContactDetails] = useState(
    new Map<
      string,
      {
        full_name: string;
        email: string | null;
        whatsapp: string | null;
      }
    >()
  );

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
    void Promise.all([loadOffers(), loadCurrentOwner()]);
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

            const rowNorms = Array.isArray(row.norms) ? row.norms : [];

            return {
              service_id: row.service_id || '',
              norms: rowNorms,
              total: String(Number(row.line_total_usd ?? 0)),
              currency: 'USD' as const,
              catalog: {
                serviceId: service?.id || row.service_id || '',
                mainService:
                  service?.main_service || service?.category || '',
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

    setCurrentUserEmail(user.email || '');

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
    setCurrentUserName(data.full_name.trim());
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
          discount_type:
            o.discount_type === 'percent' ||
            o.discount_type === 'usd' ||
            o.discount_type === 'nio'
              ? (o.discount_type as DiscountType)
              : null,
          discount_value:
            o.discount_value != null ? Number(o.discount_value) : null,
          discount_amount_usd:
            o.discount_amount_usd != null
              ? Number(o.discount_amount_usd)
              : 0,
          discount_amount_nio:
            o.discount_amount_nio != null
              ? Number(o.discount_amount_nio)
              : 0,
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
      supabase
        .from('contact_people')
        .select('id, first_name, last_name, email, whatsapp'),
      supabase
        .from('offer_items')
        .select(
          'offer_id, service_id, norms, product_package, billing_period, cycle_complete, line_total_usd, line_total_nio, sort_order'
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

    setContactDetails(
      new Map(
        (cs || []).map((person: any) => [
          person.id,
          {
            full_name: `${person.first_name} ${person.last_name}`.trim(),
            email: person.email || null,
            whatsapp: person.whatsapp || null,
          },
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
            llc_code: offer.llc_code || '',
            prepared_date: offer.prepared_date,
            discount_enabled:
              Number(offer.discount_amount_usd || 0) > 0 ||
              Number(offer.discount_amount_nio || 0) > 0 ||
              Number(offer.discount_value || 0) > 0,
            discount_type: offer.discount_type || 'percent',
            discount_value:
              offer.discount_value != null && Number(offer.discount_value) > 0
                ? String(offer.discount_value)
                : Number(offer.discount_amount_usd || 0) > 0
                  ? String(offer.discount_amount_usd)
                  : '',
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

      const chosenService = services.find((s) => s.id === item.service_id);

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
      const requiresNorms = Boolean(
        chosenService.requires_norms ?? chosenService.requires_norm
      );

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
        product_package: item.catalog?.productPackage?.trim() || null,
        billing_period: item.catalog?.billingPeriod?.trim() || null,
        cycle_complete: item.catalog?.cycleComplete === true,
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

    const llcCode = form.llc_code.trim();
    if (llcCode) {
      if (!/^\d{7}$/.test(llcCode)) {
        return setFormError(
          'El código LL-C debe tener exactamente 7 dígitos numéricos (ej. 5050331).'
        );
      }
      const dupLlc = offers.find(
        (o) => (o.llc_code || '').trim() === llcCode && o.id !== editing?.id
      );
      if (dupLlc) {
        return setFormError(
          `El código LL-C ${llcCode} ya está registrado en ${dupLlc.offer_code} (${
            clientName.get(dupLlc.client_id) || 'otro cliente'
          }).`
        );
      }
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

    const grossSubtotalUsd =
      Math.round(
        preparedItems.reduce((total, item) => total + item.line_total_usd, 0) *
          100
      ) / 100;
    const grossSubtotalNio = usdToNioRound(grossSubtotalUsd, rate);

    if (form.discount_enabled && form.discount_value.trim() !== '') {
      const parsedDiscount = Number(form.discount_value);
      if (!Number.isFinite(parsedDiscount) || parsedDiscount < 0) {
        return setFormError('El descuento debe ser un número mayor o igual a 0.');
      }
      if (form.discount_type === 'percent' && parsedDiscount > 100) {
        return setFormError('El descuento en porcentaje no puede superar el 100 %.');
      }
      if (form.discount_type === 'usd' && parsedDiscount > grossSubtotalUsd) {
        return setFormError(
          'El descuento en dólares no puede superar el subtotal de las líneas.'
        );
      }
      if (form.discount_type === 'nio' && parsedDiscount > grossSubtotalNio) {
        return setFormError(
          'El descuento en córdobas no puede superar el subtotal de las líneas.'
        );
      }
    }

    const discountBreakdown = computeOfferDiscount(
      grossSubtotalUsd,
      rate,
      form.discount_type,
      form.discount_enabled ? form.discount_value : ''
    );

    const subtotalUsd = discountBreakdown.netUsd;

    const aggregatedNorms = Array.from(
      new Set(preparedItems.flatMap((item) => item.norms))
    );

    const payload: Record<string, any> = {
      client_id: form.client_id,
      contact_id: form.contact_id,
      service_id: preparedItems[0]?.service_id || null,
      norms: aggregatedNorms,
      company: form.company,
      status: form.status,
      offer_code: code,
      llc_code: llcCode || null,
      prepared_date: form.prepared_date,
      subtotal_usd: subtotalUsd,
      discount_type: discountBreakdown.hasDiscount ? form.discount_type : null,
      discount_value: discountBreakdown.hasDiscount
        ? Math.round(Number(form.discount_value) * 10000) / 10000
        : null,
      discount_amount_usd: discountBreakdown.hasDiscount
        ? discountBreakdown.discountUsd
        : 0,
      discount_amount_nio: discountBreakdown.hasDiscount
        ? discountBreakdown.discountNio
        : 0,
      exchange_rate: rate,
      iva_rate: ivaRate,
      iva_nio_override: ivaNioOverride,
      stage: form.stage,
      description: form.description.trim() || null,
      owner: form.owner,
      drive_url: link || null,
      observations: form.observations.trim() || null,
    };

    const isMissingLlcColumn = (err: any) => {
      const msg = String(err?.message || '').toLowerCase();
      return msg.includes('llc_code') && (msg.includes('column') || msg.includes('schema cache'));
    };

    const isMissingDiscountColumn = (err: any) => {
      const msg = String(err?.message || '').toLowerCase();
      return (
        (msg.includes('discount_type') ||
          msg.includes('discount_value') ||
          msg.includes('discount_amount_usd') ||
          msg.includes('discount_amount_nio')) &&
        (msg.includes('column') || msg.includes('schema cache'))
      );
    };

    setSaving(true);

    let missingLlcNotice = false;
    let missingDiscountNotice = false;

    const stripDiscount = (obj: Record<string, any>) => {
      const copy = { ...obj };
      delete copy.discount_type;
      delete copy.discount_value;
      delete copy.discount_amount_usd;
      delete copy.discount_amount_nio;
      return copy;
    };

    if (editing) {
      let currentPayload = { ...payload };
      let { error } = await supabase
        .from('offers')
        .update(currentPayload)
        .eq('id', editing.id);

      for (let attempt = 0; attempt < 2 && error; attempt++) {
        if (isMissingLlcColumn(error) && 'llc_code' in currentPayload) {
          const hadLlc = Boolean(currentPayload.llc_code);
          delete currentPayload.llc_code;
          const retry = await supabase
            .from('offers')
            .update(currentPayload)
            .eq('id', editing.id);
          error = retry.error;
          if (hadLlc) missingLlcNotice = true;
          continue;
        }
        if (isMissingDiscountColumn(error) && 'discount_type' in currentPayload) {
          const hadDiscount = discountBreakdown.hasDiscount;
          currentPayload = stripDiscount(currentPayload);
          const retry = await supabase
            .from('offers')
            .update(currentPayload)
            .eq('id', editing.id);
          error = retry.error;
          if (hadDiscount) missingDiscountNotice = true;
          continue;
        }
        break;
      }

      if (error) {
        setSaving(false);
        const errText = `${error.message || ''} ${error.details || ''}`.toLowerCase();
        return setFormError(
          error.code === '23505'
            ? errText.includes('llc_code')
              ? 'Ese código LL-C ya está registrado en otra oferta.'
              : 'Ese código de oferta ya existe.'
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
      let currentPayload = { ...payload };
      let { data: createdOffer, error } = await supabase
        .from('offers')
        .insert(currentPayload)
        .select('id')
        .single();

      for (let attempt = 0; attempt < 2 && error; attempt++) {
        if (isMissingLlcColumn(error) && 'llc_code' in currentPayload) {
          const hadLlc = Boolean(currentPayload.llc_code);
          delete currentPayload.llc_code;
          const retry = await supabase
            .from('offers')
            .insert(currentPayload)
            .select('id')
            .single();
          createdOffer = retry.data;
          error = retry.error;
          if (hadLlc) missingLlcNotice = true;
          continue;
        }
        if (isMissingDiscountColumn(error) && 'discount_type' in currentPayload) {
          const hadDiscount = discountBreakdown.hasDiscount;
          currentPayload = stripDiscount(currentPayload);
          const retry = await supabase
            .from('offers')
            .insert(currentPayload)
            .select('id')
            .single();
          createdOffer = retry.data;
          error = retry.error;
          if (hadDiscount) missingDiscountNotice = true;
          continue;
        }
        break;
      }

      if (error || !createdOffer) {
        setSaving(false);
        const errText = `${error?.message || ''} ${error?.details || ''}`.toLowerCase();
        return setFormError(
          error?.code === '23505'
            ? errText.includes('llc_code')
              ? 'Ese código LL-C ya está registrado en otra oferta.'
              : 'Ese código de oferta ya existe.'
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

    if (missingLlcNotice && missingDiscountNotice) {
      setPageError(
        'La oferta se guardó, pero falta crear las columnas de código LL-C y descuento en Supabase.'
      );
    } else if (missingLlcNotice) {
      setPageError(
        'La oferta se guardó, pero falta crear la columna llc_code en Supabase para almacenar el código LL-C.'
      );
    } else if (missingDiscountNotice) {
      setPageError(
        'La oferta se guardó con el monto neto, pero falta ejecutar la migración SQL de descuento en Supabase para imprimir el desglose.'
      );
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
      await supabase.from('contact_people').delete().eq('id', person.id);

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

    setClientContacts((current) => [...current, newContact]);

    setContactName((current) => {
      const next = new Map(current);
      next.set(newContact.id, newContact.full_name);
      return next;
    });

    setContactDetails((current) => {
      const next = new Map(current);
      next.set(newContact.id, {
        full_name: newContact.full_name,
        email: person.email || null,
        whatsapp: person.whatsapp || null,
      });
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
        (o.llc_code || '').toLowerCase().includes(q) ||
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
  const previewGrossUsd = Math.round(rawPreviewUsd * 100) / 100;
  const previewDiscount = computeOfferDiscount(
    previewGrossUsd,
    previewRate,
    form.discount_type,
    form.discount_enabled ? form.discount_value : ''
  );
  const previewUsd = previewDiscount.netUsd;

  const typedIvaOverride = Number(form.iva_override);

  const previewIvaOverride =
    !form.iva_exempt &&
    form.iva_override.trim() !== '' &&
    Number.isFinite(typedIvaOverride) &&
    typedIvaOverride >= 0
      ? Math.round(typedIvaOverride * 100) / 100
      : null;

  const previewSubtotalNio = previewDiscount.netNio;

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

  function buildOfferExportData(offer: Offer) {
    const client =
      clients.find((item) => item.id === offer.client_id) || null;

    const contact = offer.contact_id
      ? contactDetails.get(offer.contact_id) || null
      : null;

    const items = (offerItemsMap.get(offer.id) || []).map((item) => {
      const service = services.find(
        (serviceItem) => serviceItem.id === item.service_id
      );

      return {
        ...item,
        service_name: service?.name || '',
        main_service:
          service?.main_service || service?.category || '',
        subservice: service?.subservice || '',
        line_total_usd: Number(item.line_total_usd || 0),
        line_total_nio: Number(item.line_total_nio || 0),
      };
    });

    return {
      offer,
      items,
      client,
      contact,
      user: {
        name: currentUserName || offer.owner,
        email: currentUserEmail,
      },
    };
  }

  function printOffer(offer: Offer) {
    void printOfferPdf(buildOfferExportData(offer));
  }

  async function exportOfferWord(offer: Offer) {
    await downloadOfferWord(buildOfferExportData(offer));
  }

  if (loading)
    return <p className="text-sm text-slate-500">Cargando ofertas...</p>;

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
            placeholder="Buscar por código, LL-C, cliente, servicio o descripción..."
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
        <OffersListView
          offers={sortedOffers}
          clientName={clientName}
          describeOfferLines={describeOfferLines}
          voidingId={voidingId}
          reopeningId={reopeningId}
          onEdit={(offer) => openForm(offer)}
          onPrint={printOffer}
          onWord={exportOfferWord}
          onVoid={openVoidOffer}
          onReopen={openReopenOffer}
        />
      ) : (
        <OffersKanbanView
          offers={filtered}
          clientName={clientName}
          collapsedStages={collapsedStages}
          draggedOfferId={draggedOfferId}
          voidingId={voidingId}
          reopeningId={reopeningId}
          onDragStart={setDraggedOfferId}
          onDragEnd={() => setDraggedOfferId(null)}
          onDropStage={(offerId, stage) => {
            void moveOfferToStage(offerId, stage);
            setDraggedOfferId(null);
          }}
          onToggleStage={toggleStage}
          onEdit={(offer) => openForm(offer)}
          onPrint={printOffer}
          onWord={exportOfferWord}
          onVoid={openVoidOffer}
          onReopen={openReopenOffer}
        />
      )}

      <OfferFormModal
        open={modal}
        editing={editing}
        form={form}
        formError={formError}
        saving={saving}
        loadingItems={loadingItems}
        suggestedCode={suggestedCode}
        formOwnerNames={formOwnerNames}
        clients={clients}
        contactOptions={contactOptions}
        departments={departments}
        services={services}
        catalogOptions={catalogOptions}
        norms={norms}
        previewRate={previewRate}
        previewIvaRate={previewIvaRate}
        previewDiscount={previewDiscount}
        previewSubtotalNio={previewSubtotalNio}
        previewIvaNio={previewIvaNio}
        previewTotalNio={previewTotalNio}
        previewUsd={previewUsd}
        previewIvaUsd={previewIvaUsd}
        previewTotalUsd={previewTotalUsd}
        clientPanel={clientPanel}
        ncLegal={ncLegal}
        ncTrade={ncTrade}
        ncCountry={ncCountry}
        ncRuc={ncRuc}
        contactPanel={contactPanel}
        nkFirst={nkFirst}
        nkLast={nkLast}
        nkDept={nkDept}
        nkEmail={nkEmail}
        nkWhatsapp={nkWhatsapp}
        miniError={miniError}
        miniSaving={miniSaving}
        onClose={() => setModal(false)}
        onSubmit={save}
        onSetField={setField}
        onDateChange={(iso) => {
          setField('prepared_date', iso);
          if (!editing) {
            loadSuggestion(iso);
          }
        }}
        onCodeChange={(code) => {
          codeEdited.current = true;
          setField('offer_code', code);
        }}
        onSelectClient={selectClient}
        onIvaExemptChange={(checked) =>
          setForm((current) => ({
            ...current,
            iva_exempt: checked,
            iva_override: checked ? '' : current.iva_override,
          }))
        }
        onToggleClientPanel={() => {
          setMiniError(null);
          setContactPanel(false);
          setClientPanel((v) => !v);
        }}
        onToggleContactPanel={() => {
          setMiniError(null);
          setClientPanel(false);
          setContactPanel((v) => !v);
        }}
        onNcLegalChange={setNcLegal}
        onNcTradeChange={setNcTrade}
        onNcCountryChange={setNcCountry}
        onNcRucChange={setNcRuc}
        onSaveNewClient={saveNewClient}
        onNkFirstChange={setNkFirst}
        onNkLastChange={setNkLast}
        onNkDeptChange={setNkDept}
        onNkEmailChange={setNkEmail}
        onNkWhatsappChange={setNkWhatsapp}
        onSaveNewContact={saveNewContact}
      />

      <OfferStatusModals
        voidTarget={voidTarget}
        voidingId={voidingId}
        voidReasonChoice={voidReasonChoice}
        voidReasonCustom={voidReasonCustom}
        voidError={voidError}
        activeVoidReasons={activeVoidReasons}
        onCloseVoid={() => setVoidTarget(null)}
        onVoidReasonChoiceChange={setVoidReasonChoice}
        onVoidReasonCustomChange={setVoidReasonCustom}
        onConfirmVoid={() => void confirmVoidOffer()}
        reopenTarget={reopenTarget}
        reopeningId={reopeningId}
        reopenError={reopenError}
        onCloseReopen={() => setReopenTarget(null)}
        onConfirmReopen={() => void confirmReopenOffer()}
      />
    </div>
  );
}