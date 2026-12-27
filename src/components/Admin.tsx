import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { fmtDateTime, fmtPercent } from '../lib/format';
import type { AppSettings } from '../lib/settings';
import type {
  NormItem,
  ServiceItem,
  UserRoleRow,
  VoidReasonItem,
} from '../lib/types';
import Modal from './Modal';
import {
  ArrowDown,
  ArrowUp,
  Ban,
  Briefcase,
  Check,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  ListChecks,
  Package,
  Pencil,
  Plus,
  Power,
  Settings,
  ShieldCheck,
  Users,
  X,
} from 'lucide-react';

type AdminSectionKey =
  | 'params'
  | 'services'
  | 'options'
  | 'norms'
  | 'departments'
  | 'voidReasons'
  | 'users';

const ALL_SECTIONS_CLOSED: Record<AdminSectionKey, boolean> = {
  params: false,
  services: false,
  options: false,
  norms: false,
  departments: false,
  voidReasons: false,
  users: false,
};

interface AdminProps {
  settings: AppSettings;
  currentUserId: string;
  services: ServiceItem[];
  norms: NormItem[];
  voidReasons: VoidReasonItem[];
  onChanged: () => void | Promise<void>;
}

interface ContactDepartment {
  id: string;
  code: string;
  name: string;
  active: boolean;
  sort_order: number;
}

interface ServiceDraft {
  name?: string;
  main_service?: string;
  subservice?: string;
}

interface ServiceCatalogOption {
  id: string;
  service_id: string;
  product_package: string | null;
  billing_period: string | null;
  active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface OptionServiceGroup {
  serviceId: string;
  serviceName: string;
  serviceActive: boolean;
  serviceSortOrder: number;
  options: ServiceCatalogOption[];
}

interface OptionSubserviceGroup {
  subservice: string;
  minSortOrder: number;
  services: OptionServiceGroup[];
}

interface OptionMainGroup {
  mainService: string;
  minSortOrder: number;
  subservices: OptionSubserviceGroup[];
}

function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

function resolveMainService(service: ServiceItem): string {
  return normalizeName(service.main_service || service.category || '');
}

function resolveSubservice(service: ServiceItem): string {
  return normalizeName(service.subservice || '');
}

function optionKeysMatch(
  aPackage: string | null,
  aPeriod: string | null,
  bPackage: string | null,
  bPeriod: string | null
): boolean {
  return (
    (aPackage || '').trim().toLowerCase() ===
      (bPackage || '').trim().toLowerCase() &&
    (aPeriod || '').trim().toLowerCase() ===
      (bPeriod || '').trim().toLowerCase()
  );
}

export default function Admin({
  settings,
  currentUserId,
  services,
  norms,
  voidReasons,
  onChanged,
}: AdminProps) {
  const inputCls =
    'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm';

  const blocked = settings.fromFallback;

  const [openSections, setOpenSections] = useState<
    Record<AdminSectionKey, boolean>
  >(ALL_SECTIONS_CLOSED);

  const anySectionOpen = Object.values(openSections).some(Boolean);

  function toggleSection(key: AdminSectionKey) {
    setOpenSections((current) => ({
      ...current,
      [key]: !current[key],
    }));
  }

  function toggleAllSections() {
    const nextValue = !anySectionOpen;
    setOpenSections({
      params: nextValue,
      services: nextValue,
      options: nextValue,
      norms: nextValue,
      departments: nextValue,
      voidReasons: nextValue,
      users: nextValue,
    });
  }

  // ---------------------------------------------------------------------------
  // 1. Parámetros económicos
  // ---------------------------------------------------------------------------

  const [rateText, setRateText] = useState(
    String(settings.exchangeRate)
  );
  const [ivaText, setIvaText] = useState(
    fmtPercent(settings.ivaRate)
  );
  const [paramError, setParamError] = useState<string | null>(
    null
  );
  const [paramOk, setParamOk] = useState(false);
  const [savingParams, setSavingParams] = useState(false);
  const [confirmRateModal, setConfirmRateModal] = useState<{
    rate: number;
    ivaRate: number;
  } | null>(null);

  useEffect(() => {
    setRateText(String(settings.exchangeRate));
    setIvaText(fmtPercent(settings.ivaRate));
  }, [settings.exchangeRate, settings.ivaRate]);

  async function commitParams(rate: number, ivaRate: number) {
    setSavingParams(true);

    const { error } = await supabase
      .from('app_settings')
      .update({
        exchange_rate: rate,
        default_iva_rate: ivaRate,
      })
      .eq('id', 1)
      .select('id')
      .single();

    setSavingParams(false);
    setConfirmRateModal(null);

    if (error) {
      setParamError(`No se pudo guardar: ${error.message}`);
      return;
    }

    setParamOk(true);
    await onChanged();
  }

  async function saveParams(event: FormEvent) {
    event.preventDefault();
    setParamError(null);
    setParamOk(false);

    const rateValue = rateText.trim().replace(',', '.');
    const rate = Number(rateValue);

    if (
      !rateValue ||
      !Number.isFinite(rate) ||
      rate <= 0
    ) {
      setParamError(
        'El tipo de cambio debe ser mayor que 0.'
      );
      return;
    }

    if (!/^\d+(\.\d{1,4})?$/.test(rateValue)) {
      setParamError(
        'El tipo de cambio puede tener hasta 4 decimales.'
      );
      return;
    }

    const ivaValue = ivaText.trim().replace(',', '.');
    const ivaPercent = Number(ivaValue);

    if (
      !ivaValue ||
      !Number.isFinite(ivaPercent) ||
      ivaPercent < 0 ||
      ivaPercent > 100
    ) {
      setParamError('El IVA debe estar entre 0 y 100.');
      return;
    }

    if (!/^\d+(\.\d{1,2})?$/.test(ivaValue)) {
      setParamError('El IVA puede tener hasta 2 decimales.');
      return;
    }

    const ivaRate =
      Math.round(ivaPercent * 100) / 10000;

    if (
      Math.abs(rate - settings.exchangeRate) /
        settings.exchangeRate >
      0.2
    ) {
      setConfirmRateModal({ rate, ivaRate });
      return;
    }

    await commitParams(rate, ivaRate);
  }

  const rateNum = Number(rateText.replace(',', '.'));
  const ivaNum = Number(ivaText.replace(',', '.'));

  const paramsUnchanged =
    rateNum === settings.exchangeRate &&
    Math.round(ivaNum * 100) / 10000 === settings.ivaRate;

  // ---------------------------------------------------------------------------
  // 2. Catálogo de servicios
  // ---------------------------------------------------------------------------

  const [serviceError, setServiceError] = useState<
    string | null
  >(null);
  const [savingService, setSavingService] = useState(false);
  const [newServiceName, setNewServiceName] = useState('');
  const [newMainService, setNewMainService] = useState('');
  const [newSubservice, setNewSubservice] = useState('');
  const [newRequiresNorms, setNewRequiresNorms] =
    useState(false);
  const [newMultipleNorms, setNewMultipleNorms] =
    useState(false);
  const [newCycleComplete, setNewCycleComplete] =
    useState(false);

  const [serviceDrafts, setServiceDrafts] = useState<
    Record<string, ServiceDraft>
  >({});

  const [showInactiveServices, setShowInactiveServices] = useState(false);

  const orderedServices = useMemo(() => {
    return [...services].sort(
      (a, b) =>
        a.sort_order - b.sort_order ||
        a.name.localeCompare(b.name, 'es')
    );
  }, [services]);

  const inactiveServicesCount = useMemo(
    () => orderedServices.filter((service) => !service.active).length,
    [orderedServices]
  );

  const visibleServices = useMemo(
    () =>
      showInactiveServices
        ? orderedServices
        : orderedServices.filter((service) => service.active),
    [orderedServices, showInactiveServices]
  );

  const mainServices = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];

    for (const service of visibleServices) {
      const main =
        resolveMainService(service) || 'Sin línea principal';
      if (!seen.has(main)) {
        seen.add(main);
        list.push(main);
      }
    }

    return list;
  }, [visibleServices]);

  const mainServiceSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];

    for (const service of orderedServices) {
      const main = resolveMainService(service);
      if (main && !seen.has(main)) {
        seen.add(main);
        list.push(main);
      }
    }

    return list;
  }, [orderedServices]);

  const subservicesByMain = useMemo(() => {
    const map = new Map<string, string[]>();

    for (const service of orderedServices) {
      const main = resolveMainService(service);
      const sub = resolveSubservice(service);
      if (!main || !sub) continue;

      const list = map.get(main) || [];
      if (!list.includes(sub)) {
        list.push(sub);
        map.set(main, list);
      }
    }

    return map;
  }, [orderedServices]);

  const allSubserviceSuggestions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];

    for (const service of orderedServices) {
      const sub = resolveSubservice(service);
      if (sub && !seen.has(sub)) {
        seen.add(sub);
        list.push(sub);
      }
    }

    return list;
  }, [orderedServices]);

  const newSubserviceSuggestions = useMemo(() => {
    const normalizedMain = normalizeName(newMainService);
    if (normalizedMain && subservicesByMain.has(normalizedMain)) {
      return subservicesByMain.get(normalizedMain) || [];
    }
    return allSubserviceSuggestions;
  }, [newMainService, subservicesByMain, allSubserviceSuggestions]);

  async function addService(event: FormEvent) {
    event.preventDefault();
    setServiceError(null);

    const name = normalizeName(newServiceName);
    const mainService = normalizeName(newMainService);
    const subservice = normalizeName(newSubservice);

    if (!name) {
      setServiceError('Escribe el nombre del servicio.');
      return;
    }

    if (!mainService) {
      setServiceError('Escribe la línea principal.');
      return;
    }

    const sameMain = services.filter(
      (service) =>
        resolveMainService(service).toLowerCase() ===
        mainService.toLowerCase()
    );

    const nextOrder = sameMain.length
      ? Math.max(
          ...sameMain.map((service) => service.sort_order)
        ) + 10
      : Math.max(
          0,
          ...services.map((service) => service.sort_order)
        ) + 10;

    setSavingService(true);

    const { error } = await supabase
      .from('service_catalog')
      .insert({
        name,
        category: mainService,
        main_service: mainService,
        subservice: subservice || null,
        sort_order: nextOrder,
        requires_norm: newRequiresNorms,
        requires_norms: newRequiresNorms,
        allows_multiple_norms: newMultipleNorms,
        allows_cycle_complete: newCycleComplete,
      });

    setSavingService(false);

    if (error) {
      setServiceError(
        error.code === '23505'
          ? `Ya existe "${name}".`
          : error.message
      );
      return;
    }

    setNewServiceName('');
    setNewMainService('');
    setNewSubservice('');
    setNewRequiresNorms(false);
    setNewMultipleNorms(false);
    setNewCycleComplete(false);

    await onChanged();
  }

  async function updateService(
    service: ServiceItem,
    patch: Record<string, unknown>
  ) {
    setServiceError(null);

    const { error } = await supabase
      .from('service_catalog')
      .update(patch)
      .eq('id', service.id);

    if (error) {
      setServiceError(error.message);
      return;
    }

    await onChanged();
  }

  function setServiceDraft(
    serviceId: string,
    field: keyof ServiceDraft,
    value: string
  ) {
    setServiceDrafts((current) => ({
      ...current,
      [serviceId]: {
        ...current[serviceId],
        [field]: value,
      },
    }));
  }

  async function commitServiceDraft(
    service: ServiceItem,
    field: keyof ServiceDraft
  ) {
    const draft = serviceDrafts[service.id]?.[field];

    if (draft === undefined) return;

    const value = normalizeName(draft);

    setServiceDrafts((current) => {
      const next = { ...current };
      const currentDraft = { ...next[service.id] };
      delete currentDraft[field];
      next[service.id] = currentDraft;
      return next;
    });

    if (field !== 'subservice' && !value) return;

    const currentValue =
      field === 'name'
        ? service.name
        : field === 'main_service'
          ? resolveMainService(service)
          : resolveSubservice(service);

    if (value === currentValue) return;

    await updateService(service, {
      [field]: field === 'subservice' ? value || null : value,
      ...(field === 'main_service'
        ? {
            category: value,
          }
        : {}),
    });
  }

  async function moveService(
    service: ServiceItem,
    direction: -1 | 1
  ) {
    const targetMain =
      resolveMainService(service) || 'Sin línea principal';
    const group = visibleServices.filter(
      (item) =>
        (resolveMainService(item) || 'Sin línea principal') ===
        targetMain
    );

    const index = group.findIndex(
      (item) => item.id === service.id
    );

    const other = group[index + direction];

    if (!other) return;

    const reordered = [...group];

    reordered[index] = other;
    reordered[index + direction] = service;

    const base = Math.min(
      ...reordered.map((item) => item.sort_order)
    );

    const results = await Promise.all(
      reordered.map((item, itemIndex) =>
        supabase
          .from('service_catalog')
          .update({
            sort_order: base + itemIndex * 10,
          })
          .eq('id', item.id)
      )
    );

    const firstError = results.find((res) => res.error)?.error;
    if (firstError) {
      setServiceError(firstError.message);
      return;
    }

    await onChanged();
  }

  // ---------------------------------------------------------------------------
  // 3. Opciones de paquetes y periodicidad (service_catalog_options)
  // ---------------------------------------------------------------------------

  const [serviceOptions, setServiceOptions] = useState<
    ServiceCatalogOption[]
  >([]);
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [optionError, setOptionError] = useState<string | null>(
    null
  );

  const [newOptionServiceId, setNewOptionServiceId] =
    useState('');
  const [newOptionPackage, setNewOptionPackage] = useState('');
  const [newOptionPeriod, setNewOptionPeriod] = useState('');
  const [newOptionSortOrder, setNewOptionSortOrder] =
    useState('10');
  const [newOptionActive, setNewOptionActive] = useState(true);
  const [savingNewOption, setSavingNewOption] = useState(false);

  const [editingOptionId, setEditingOptionId] = useState<
    string | null
  >(null);
  const [editOptionPackage, setEditOptionPackage] =
    useState('');
  const [editOptionPeriod, setEditOptionPeriod] = useState('');
  const [editOptionSortOrder, setEditOptionSortOrder] =
    useState('10');
  const [savingOptionEdit, setSavingOptionEdit] =
    useState(false);

  async function loadServiceOptions() {
    setLoadingOptions(true);

    const { data, error } = await supabase
      .from('service_catalog_options')
      .select(
        'id, service_id, product_package, billing_period, active, sort_order, created_at, updated_at'
      )
      .order('sort_order')
      .order('product_package')
      .order('billing_period');

    setLoadingOptions(false);

    if (error) {
      setOptionError(error.message);
      return;
    }

    setServiceOptions((data || []) as ServiceCatalogOption[]);
  }

  const serviceById = useMemo(() => {
    const map = new Map<string, ServiceItem>();
    for (const service of services) {
      map.set(service.id, service);
    }
    return map;
  }, [services]);

  const activeServicesByMain = useMemo(() => {
    const active = orderedServices.filter(
      (service) => service.active
    );
    const groups = new Map<string, ServiceItem[]>();

    for (const service of active) {
      const main =
        resolveMainService(service) || 'Sin línea principal';
      const list = groups.get(main) || [];
      list.push(service);
      groups.set(main, list);
    }

    return Array.from(groups.entries());
  }, [orderedServices]);

  const existingOptionPackages = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];

    for (const option of serviceOptions) {
      const value = normalizeName(option.product_package || '');
      if (value && !seen.has(value)) {
        seen.add(value);
        list.push(value);
      }
    }

    return list.sort((a, b) => a.localeCompare(b, 'es'));
  }, [serviceOptions]);

  const existingOptionPeriods = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];

    for (const option of serviceOptions) {
      const value = normalizeName(option.billing_period || '');
      if (value && !seen.has(value)) {
        seen.add(value);
        list.push(value);
      }
    }

    return list.sort((a, b) => a.localeCompare(b, 'es'));
  }, [serviceOptions]);

  const groupedServiceOptions = useMemo<OptionMainGroup[]>(() => {
    const mainMap = new Map<
      string,
      {
        minSortOrder: number;
        subservices: Map<
          string,
          {
            minSortOrder: number;
            services: Map<string, OptionServiceGroup>;
          }
        >;
      }
    >();

    for (const option of serviceOptions) {
      const service = serviceById.get(option.service_id);
      const main =
        (service && resolveMainService(service)) ||
        'Sin línea principal';
      const sub =
        (service && resolveSubservice(service)) ||
        'Sin subservicio';
      const svcSort = service?.sort_order ?? Number.MAX_SAFE_INTEGER;

      let mainGroup = mainMap.get(main);
      if (!mainGroup) {
        mainGroup = {
          minSortOrder: svcSort,
          subservices: new Map(),
        };
        mainMap.set(main, mainGroup);
      } else {
        mainGroup.minSortOrder = Math.min(
          mainGroup.minSortOrder,
          svcSort
        );
      }

      let subGroup = mainGroup.subservices.get(sub);
      if (!subGroup) {
        subGroup = {
          minSortOrder: svcSort,
          services: new Map(),
        };
        mainGroup.subservices.set(sub, subGroup);
      } else {
        subGroup.minSortOrder = Math.min(
          subGroup.minSortOrder,
          svcSort
        );
      }

      let svcGroup = subGroup.services.get(option.service_id);
      if (!svcGroup) {
        svcGroup = {
          serviceId: option.service_id,
          serviceName: service?.name || 'Servicio no encontrado',
          serviceActive: service?.active ?? false,
          serviceSortOrder: svcSort,
          options: [],
        };
        subGroup.services.set(option.service_id, svcGroup);
      }

      svcGroup.options.push(option);
    }

    const result: OptionMainGroup[] = [];

    for (const [mainService, mainVal] of mainMap.entries()) {
      const subservices: OptionSubserviceGroup[] = [];

      for (const [subservice, subVal] of mainVal.subservices.entries()) {
        const svcGroups = Array.from(subVal.services.values())
          .map((svcGroup) => ({
            ...svcGroup,
            options: [...svcGroup.options].sort(
              (a, b) =>
                a.sort_order - b.sort_order ||
                (a.product_package || '').localeCompare(
                  b.product_package || '',
                  'es'
                ) ||
                (a.billing_period || '').localeCompare(
                  b.billing_period || '',
                  'es'
                )
            ),
          }))
          .sort(
            (a, b) =>
              a.serviceSortOrder - b.serviceSortOrder ||
              a.serviceName.localeCompare(b.serviceName, 'es')
          );

        subservices.push({
          subservice,
          minSortOrder: subVal.minSortOrder,
          services: svcGroups,
        });
      }

      subservices.sort(
        (a, b) =>
          a.minSortOrder - b.minSortOrder ||
          a.subservice.localeCompare(b.subservice, 'es')
      );

      result.push({
        mainService,
        minSortOrder: mainVal.minSortOrder,
        subservices,
      });
    }

    result.sort(
      (a, b) =>
        a.minSortOrder - b.minSortOrder ||
        a.mainService.localeCompare(b.mainService, 'es')
    );

    return result;
  }, [serviceOptions, serviceById]);

  function handleNewOptionServiceChange(serviceId: string) {
    setNewOptionServiceId(serviceId);
    if (!serviceId) {
      setNewOptionSortOrder('10');
      return;
    }
    const existingForService = serviceOptions.filter(
      (item) => item.service_id === serviceId
    );
    const nextOrder = existingForService.length
      ? Math.max(
          ...existingForService.map((item) => item.sort_order)
        ) + 10
      : 10;
    setNewOptionSortOrder(String(nextOrder));
  }

  async function addServiceOption(event: FormEvent) {
    event.preventDefault();
    setOptionError(null);

    if (!newOptionServiceId) {
      setOptionError('Selecciona un servicio activo.');
      return;
    }

    const pkg = normalizeName(newOptionPackage);
    const period = normalizeName(newOptionPeriod);
    const productPackage = pkg || null;
    const billingPeriod = period || null;

    if (!productPackage && !billingPeriod) {
      setOptionError(
        'La opción debe tener producto/paquete o periodicidad.'
      );
      return;
    }

    const orderText = newOptionSortOrder.trim();
    const sortOrder = orderText === '' ? 10 : Number(orderText);

    if (!Number.isInteger(sortOrder)) {
      setOptionError('El orden debe ser un número entero.');
      return;
    }

    const duplicate = serviceOptions.some(
      (item) =>
        item.service_id === newOptionServiceId &&
        optionKeysMatch(
          item.product_package,
          item.billing_period,
          productPackage,
          billingPeriod
        )
    );

    if (duplicate) {
      setOptionError(
        'Ya existe esa combinación de producto/paquete y periodicidad para este servicio.'
      );
      return;
    }

    setSavingNewOption(true);

    const { error } = await supabase
      .from('service_catalog_options')
      .insert({
        service_id: newOptionServiceId,
        product_package: productPackage,
        billing_period: billingPeriod,
        active: newOptionActive,
        sort_order: sortOrder,
      });

    setSavingNewOption(false);

    if (error) {
      setOptionError(
        error.code === '23505'
          ? 'Ya existe esa opción para el servicio seleccionado.'
          : error.message
      );
      return;
    }

    setNewOptionPackage('');
    setNewOptionPeriod('');
    setNewOptionActive(true);

    await loadServiceOptions();

    const updatedForService = serviceOptions.filter(
      (item) => item.service_id === newOptionServiceId
    );
    const nextOrder =
      Math.max(
        sortOrder,
        ...updatedForService.map((item) => item.sort_order)
      ) + 10;
    setNewOptionSortOrder(String(nextOrder));

    await onChanged();
  }

  function startEditOption(option: ServiceCatalogOption) {
    setOptionError(null);
    setEditingOptionId(option.id);
    setEditOptionPackage(option.product_package ?? '');
    setEditOptionPeriod(option.billing_period ?? '');
    setEditOptionSortOrder(String(option.sort_order));
  }

  function cancelEditOption() {
    setEditingOptionId(null);
    setOptionError(null);
  }

  async function saveEditOption(
    event: FormEvent,
    option: ServiceCatalogOption
  ) {
    event.preventDefault();
    setOptionError(null);

    const pkg = normalizeName(editOptionPackage);
    const period = normalizeName(editOptionPeriod);
    const productPackage = pkg || null;
    const billingPeriod = period || null;

    if (!productPackage && !billingPeriod) {
      setOptionError(
        'La opción debe tener producto/paquete o periodicidad.'
      );
      return;
    }

    const orderText = editOptionSortOrder.trim();
    const sortOrder = Number(orderText);

    if (orderText === '' || !Number.isInteger(sortOrder)) {
      setOptionError('El orden debe ser un número entero.');
      return;
    }

    const duplicate = serviceOptions.some(
      (item) =>
        item.id !== option.id &&
        item.service_id === option.service_id &&
        optionKeysMatch(
          item.product_package,
          item.billing_period,
          productPackage,
          billingPeriod
        )
    );

    if (duplicate) {
      setOptionError(
        'Ya existe esa combinación de producto/paquete y periodicidad para este servicio.'
      );
      return;
    }

    setSavingOptionEdit(true);

    const { error } = await supabase
      .from('service_catalog_options')
      .update({
        product_package: productPackage,
        billing_period: billingPeriod,
        sort_order: sortOrder,
        updated_at: new Date().toISOString(),
      })
      .eq('id', option.id);

    setSavingOptionEdit(false);

    if (error) {
      setOptionError(
        error.code === '23505'
          ? 'Ya existe esa opción para este servicio.'
          : error.message
      );
      return;
    }

    setEditingOptionId(null);
    await loadServiceOptions();
    await onChanged();
  }

  async function toggleServiceOption(
    option: ServiceCatalogOption
  ) {
    setOptionError(null);

    const { error } = await supabase
      .from('service_catalog_options')
      .update({
        active: !option.active,
        updated_at: new Date().toISOString(),
      })
      .eq('id', option.id);

    if (error) {
      setOptionError(error.message);
      return;
    }

    await loadServiceOptions();
    await onChanged();
  }

  // ---------------------------------------------------------------------------
  // 4. Normas y temas
  // ---------------------------------------------------------------------------

  const [newNorm, setNewNorm] = useState('');
  const [normError, setNormError] = useState<string | null>(
    null
  );
  const [savingNorm, setSavingNorm] = useState(false);

  async function addNorm(event: FormEvent) {
    event.preventDefault();
    setNormError(null);

    const name = normalizeName(newNorm);

    if (!name) {
      setNormError('Escribe el nombre de la norma o tema.');
      return;
    }

    const nextOrder =
      Math.max(0, ...norms.map((norm) => norm.sort_order)) +
      10;

    setSavingNorm(true);

    const { error } = await supabase
      .from('norms')
      .insert({
        name,
        sort_order: nextOrder,
        certifiable: false,
      });

    setSavingNorm(false);

    if (error) {
      setNormError(
        error.code === '23505'
          ? `Ya existe "${name}".`
          : error.message
      );
      return;
    }

    setNewNorm('');
    await onChanged();
  }

  async function updateNorm(
    norm: NormItem,
    patch: Record<string, unknown>
  ) {
    setNormError(null);

    const { error } = await supabase
      .from('norms')
      .update(patch)
      .eq('id', norm.id);

    if (error) {
      setNormError(error.message);
      return;
    }

    await onChanged();
  }

  // ---------------------------------------------------------------------------
  // 5. Departamentos de contactos
  // ---------------------------------------------------------------------------

  const [departments, setDepartments] = useState<
    ContactDepartment[]
  >([]);
  const [departmentName, setDepartmentName] = useState('');
  const [departmentCode, setDepartmentCode] = useState('');
  const [departmentError, setDepartmentError] =
    useState<string | null>(null);
  const [editingDepartmentId, setEditingDepartmentId] =
    useState<string | null>(null);
  const [savingDepartment, setSavingDepartment] =
    useState(false);

  async function loadDepartments() {
    const { data, error } = await supabase
      .from('contact_departments')
      .select('id, code, name, active, sort_order')
      .order('sort_order')
      .order('name');

    if (error) {
      setDepartmentError(error.message);
      return;
    }

    setDepartments((data || []) as ContactDepartment[]);
  }

  function clearDepartmentForm() {
    setDepartmentName('');
    setDepartmentCode('');
    setEditingDepartmentId(null);
    setDepartmentError(null);
  }

  function editDepartment(department: ContactDepartment) {
    setEditingDepartmentId(department.id);
    setDepartmentName(department.name);
    setDepartmentCode(department.code);
    setDepartmentError(null);
  }

  async function saveDepartment(event: FormEvent) {
    event.preventDefault();
    setDepartmentError(null);

    const name = normalizeName(departmentName);
    const code = departmentCode
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '_');

    if (!name || !code) {
      setDepartmentError('Completa nombre y código.');
      return;
    }

    setSavingDepartment(true);

    const result = editingDepartmentId
      ? await supabase
          .from('contact_departments')
          .update({
            name,
            code,
            updated_at: new Date().toISOString(),
          })
          .eq('id', editingDepartmentId)
      : await supabase.from('contact_departments').insert({
          name,
          code,
          active: true,
          sort_order: departments.length * 10 + 10,
        });

    setSavingDepartment(false);

    if (result.error) {
      setDepartmentError(
        result.error.code === '23505'
          ? 'Ese código ya existe.'
          : result.error.message
      );
      return;
    }

    clearDepartmentForm();
    await loadDepartments();
  }

  async function toggleDepartment(
    department: ContactDepartment
  ) {
    const { error } = await supabase
      .from('contact_departments')
      .update({
        active: !department.active,
        updated_at: new Date().toISOString(),
      })
      .eq('id', department.id);

    if (error) {
      setDepartmentError(error.message);
      return;
    }

    await loadDepartments();
  }

  // ---------------------------------------------------------------------------
  // 6. Motivos de anulación
  // ---------------------------------------------------------------------------

  const [newVoidReason, setNewVoidReason] = useState('');
  const [voidReasonError, setVoidReasonError] =
    useState<string | null>(null);
  const [savingVoidReason, setSavingVoidReason] =
    useState(false);

  async function addVoidReason(event: FormEvent) {
    event.preventDefault();
    setVoidReasonError(null);

    const label = normalizeName(newVoidReason);

    if (!label) return;

    setSavingVoidReason(true);

    const { error } = await supabase
      .from('void_reasons')
      .insert({ label });

    setSavingVoidReason(false);

    if (error) {
      setVoidReasonError(error.message);
      return;
    }

    setNewVoidReason('');
    await onChanged();
  }

  async function toggleVoidReason(reason: VoidReasonItem) {
    const { error } = await supabase
      .from('void_reasons')
      .update({ active: !reason.active })
      .eq('id', reason.id);

    if (error) {
      setVoidReasonError(error.message);
      return;
    }

    await onChanged();
  }

  // ---------------------------------------------------------------------------
  // 7. Usuarios y accesos
  // ---------------------------------------------------------------------------

  const [users, setUsers] = useState<UserRoleRow[]>([]);
  const [nameDrafts, setNameDrafts] = useState<
    Record<string, string>
  >({});
  const [userError, setUserError] = useState<string | null>(
    null
  );

  async function loadUsers() {
    const { data, error } = await supabase
      .from('user_roles')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error && data) {
      setUsers(data as UserRoleRow[]);
    }
  }

  async function updateUser(
    userId: string,
    patch: Partial<
      Pick<UserRoleRow, 'role' | 'active' | 'full_name'>
    >
  ) {
    setUserError(null);

    const { error } = await supabase
      .from('user_roles')
      .update(patch)
      .eq('user_id', userId);

    if (error) {
      setUserError(error.message);
      return;
    }

    await loadUsers();
    await onChanged();
  }

  async function commitUserName(user: UserRoleRow) {
    const draft = nameDrafts[user.user_id];

    if (draft === undefined) return;

    const fullName = normalizeName(draft);

    setNameDrafts((current) => {
      const next = { ...current };
      delete next[user.user_id];
      return next;
    });

    if (fullName === (user.full_name || '')) return;

    await updateUser(user.user_id, {
      full_name: fullName || null,
    });
  }

  useEffect(() => {
    void loadServiceOptions();
    void loadDepartments();
    void loadUsers();
  }, []);

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-mcqc-dark">
            <Settings className="h-6 w-6" />
            Administración
          </h1>

          <p className="text-sm text-slate-500">
            Configura parámetros, catálogo, usuarios y opciones
            del sistema.
          </p>
        </div>

        <button
          type="button"
          onClick={toggleAllSections}
          className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
        >
          {anySectionOpen ? 'Contraer todo' : 'Expandir todo'}
        </button>
      </header>

      {/* 1. Parámetros económicos */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => toggleSection('params')}
          aria-expanded={openSections.params}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-slate-50"
        >
          <div className="min-w-0">
            <h2 className="text-base font-bold text-mcqc-dark">
              1. Parámetros económicos
            </h2>

            <p className="text-xs text-slate-500">
              Aplican a ofertas y facturas nuevas.
            </p>
          </div>
          {openSections.params ? (
            <ChevronDown className="h-5 w-5 shrink-0 text-slate-400" />
          ) : (
            <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
          )}
        </button>

        {openSections.params && (
          <div className="space-y-4 border-t border-slate-100 p-5">

        {paramError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {paramError}
          </div>
        )}

        {paramOk && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
            Parámetros guardados.
          </div>
        )}

        <form
          onSubmit={saveParams}
          className="grid gap-3 sm:grid-cols-2"
        >
          <label className="text-xs font-medium text-slate-700">
            Tipo de cambio
            <input
              inputMode="decimal"
              disabled={blocked}
              value={rateText}
              onChange={(event) => {
                setRateText(event.target.value);
                setParamOk(false);
              }}
              className={`${inputCls} mt-1 font-mono`}
            />
          </label>

          <label className="text-xs font-medium text-slate-700">
            IVA por defecto (%)
            <input
              inputMode="decimal"
              disabled={blocked}
              value={ivaText}
              onChange={(event) => {
                setIvaText(event.target.value);
                setParamOk(false);
              }}
              className={`${inputCls} mt-1 font-mono`}
            />
          </label>

          <div className="flex items-center justify-between sm:col-span-2">
            <span className="text-xs text-slate-500">
              {settings.updatedAt
                ? `Actualizado: ${fmtDateTime(
                    settings.updatedAt
                  )}`
                : ''}
            </span>

            <button
              type="submit"
              disabled={
                savingParams ||
                blocked ||
                paramsUnchanged
              }
              className="rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {savingParams
                ? 'Guardando...'
                : 'Guardar parámetros'}
            </button>
          </div>
        </form>
          </div>
        )}
      </section>

      {/* 2. Catálogo de servicios */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => toggleSection('services')}
          aria-expanded={openSections.services}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-slate-50"
        >
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-bold text-mcqc-dark">
              <Briefcase className="h-4 w-4" />
              2. Catálogo de servicios
            </h2>

            <p className="text-xs text-slate-500">
              Se utiliza en Ofertas, Prospectos, Facturación y
              Proyectos. Los registros anteriores conservan sus
              identificadores.
            </p>
          </div>
          {openSections.services ? (
            <ChevronDown className="h-5 w-5 shrink-0 text-slate-400" />
          ) : (
            <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
          )}
        </button>

        {openSections.services && (
          <div className="space-y-5 border-t border-slate-100 p-5">

        {serviceError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {serviceError}
          </div>
        )}

        <datalist id="catalog-main-services">
          {mainServiceSuggestions.map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>

        <datalist id="catalog-new-subservices">
          {newSubserviceSuggestions.map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-slate-500">
            Mostrando {visibleServices.length} de {orderedServices.length} servicios
            {inactiveServicesCount > 0 && !showInactiveServices
              ? ` (${inactiveServicesCount} inactivos ocultos)`
              : ''}
          </p>

          {inactiveServicesCount > 0 && (
            <button
              type="button"
              onClick={() =>
                setShowInactiveServices((current) => !current)
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {showInactiveServices ? (
                <EyeOff className="h-3.5 w-3.5" />
              ) : (
                <Eye className="h-3.5 w-3.5" />
              )}
              {showInactiveServices
                ? `Ocultar inactivos (${inactiveServicesCount})`
                : `Mostrar inactivos (${inactiveServicesCount})`}
            </button>
          )}
        </div>

        <div className="space-y-2">
          {mainServices.map((mainService) => {
            const group = visibleServices.filter(
              (service) =>
                (resolveMainService(service) ||
                  'Sin línea principal') === mainService
            );

            const groupSubservices =
              subservicesByMain.get(mainService) ||
              allSubserviceSuggestions;
            const subDatalistId = `catalog-subservices-${encodeURIComponent(
              mainService
            )}`;

            return (
              <div
                key={mainService}
                className="rounded-lg border border-slate-200"
              >
                <div className="border-b border-slate-200 bg-slate-50 px-3 py-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    {mainService}
                  </span>

                  <span className="ml-2 text-xs text-slate-400">
                    ({group.length})
                  </span>
                </div>

                <datalist id={subDatalistId}>
                  {groupSubservices.map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>

                <div className="divide-y divide-slate-100">
                  {group.map((service, index) => {
                    const draft =
                      serviceDrafts[service.id] || {};

                    return (
                      <div
                        key={service.id}
                        className="space-y-3 p-3"
                      >
                        <div className="flex items-start gap-2">
                          <div className="flex flex-col">
                            <button
                              type="button"
                              disabled={index === 0}
                              onClick={() =>
                                void moveService(service, -1)
                              }
                              className="p-0.5 text-slate-400 disabled:opacity-30"
                              title="Subir"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>

                            <button
                              type="button"
                              disabled={
                                index === group.length - 1
                              }
                              onClick={() =>
                                void moveService(service, 1)
                              }
                              className="p-0.5 text-slate-400 disabled:opacity-30"
                              title="Bajar"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="grid min-w-0 flex-1 gap-2 md:grid-cols-3">
                            <input
                              value={
                                draft.name ?? service.name
                              }
                              onChange={(event) =>
                                setServiceDraft(
                                  service.id,
                                  'name',
                                  event.target.value
                                )
                              }
                              onBlur={() =>
                                void commitServiceDraft(
                                  service,
                                  'name'
                                )
                              }
                              onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                  event.currentTarget.blur();
                                }
                              }}
                              className={`${inputCls} ${
                                service.active
                                  ? ''
                                  : 'text-slate-400'
                              }`}
                              aria-label="Nombre"
                            />

                            <input
                              list="catalog-main-services"
                              value={
                                draft.main_service ??
                                resolveMainService(service)
                              }
                              onChange={(event) =>
                                setServiceDraft(
                                  service.id,
                                  'main_service',
                                  event.target.value
                                )
                              }
                              onBlur={() =>
                                void commitServiceDraft(
                                  service,
                                  'main_service'
                                )
                              }
                              onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                  event.currentTarget.blur();
                                }
                              }}
                              placeholder="Línea principal"
                              className={inputCls}
                              aria-label="Línea principal"
                            />

                            <input
                              list={subDatalistId}
                              value={
                                draft.subservice ??
                                resolveSubservice(service)
                              }
                              onChange={(event) =>
                                setServiceDraft(
                                  service.id,
                                  'subservice',
                                  event.target.value
                                )
                              }
                              onBlur={() =>
                                void commitServiceDraft(
                                  service,
                                  'subservice'
                                )
                              }
                              onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                  event.currentTarget.blur();
                                }
                              }}
                              placeholder="Sin subservicio"
                              className={inputCls}
                              aria-label="Subservicio"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-4 pl-6 text-xs text-slate-600">
                          <label className="flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={
                                service.requires_norms ??
                                service.requires_norm
                              }
                              onChange={(event) =>
                                void updateService(service, {
                                  requires_norms:
                                    event.target.checked,
                                  requires_norm:
                                    event.target.checked,
                                })
                              }
                            />
                            Requiere normas
                          </label>

                          <label className="flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={
                                service.allows_multiple_norms ??
                                false
                              }
                              onChange={(event) =>
                                void updateService(service, {
                                  allows_multiple_norms:
                                    event.target.checked,
                                })
                              }
                            />
                            Varias normas
                          </label>

                          <label className="flex items-center gap-1.5">
                            <input
                              type="checkbox"
                              checked={
                                service.allows_cycle_complete ??
                                false
                              }
                              onChange={(event) =>
                                void updateService(service, {
                                  allows_cycle_complete:
                                    event.target.checked,
                                })
                              }
                            />
                            Permite ciclo completo
                          </label>

                          <button
                            type="button"
                            onClick={() =>
                              void updateService(service, {
                                active: !service.active,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 hover:bg-slate-200"
                          >
                            <Power className="h-3.5 w-3.5" />
                            {service.active
                              ? 'Desactivar'
                              : 'Activar'}
                          </button>

                          {!service.active && (
                            <span className="text-slate-400">
                              Inactivo
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {mainServices.length === 0 && (
            <p className="rounded-lg border border-slate-200 p-4 text-center text-sm text-slate-500">
              No hay servicios registrados.
            </p>
          )}
        </div>

        <form
          onSubmit={addService}
          className="space-y-3 rounded-lg border border-dashed border-slate-300 p-3"
        >
          <p className="text-xs font-semibold text-slate-700">
            Agregar servicio
          </p>

          <div className="grid gap-2 md:grid-cols-3">
            <input
              required
              maxLength={120}
              value={newServiceName}
              onChange={(event) =>
                setNewServiceName(event.target.value)
              }
              placeholder="Nombre del servicio"
              className={inputCls}
            />

            <input
              required
              maxLength={120}
              list="catalog-main-services"
              value={newMainService}
              onChange={(event) =>
                setNewMainService(event.target.value)
              }
              placeholder="Línea principal (nueva o existente)"
              className={inputCls}
            />

            <input
              maxLength={120}
              list="catalog-new-subservices"
              value={newSubservice}
              onChange={(event) =>
                setNewSubservice(event.target.value)
              }
              placeholder="Subservicio (nuevo o existente)"
              className={inputCls}
            />
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-slate-600">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={newRequiresNorms}
                onChange={(event) =>
                  setNewRequiresNorms(event.target.checked)
                }
              />
              Requiere normas
            </label>

            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={newMultipleNorms}
                onChange={(event) =>
                  setNewMultipleNorms(event.target.checked)
                }
              />
              Varias normas
            </label>

            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={newCycleComplete}
                onChange={(event) =>
                  setNewCycleComplete(event.target.checked)
                }
              />
              Permite ciclo completo
            </label>

            <button
              type="submit"
              disabled={
                savingService ||
                !newServiceName.trim() ||
                !newMainService.trim()
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-mcqc-petrol px-3 py-2 font-medium text-white disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {savingService ? 'Guardando...' : 'Agregar'}
            </button>
          </div>
        </form>
          </div>
        )}
      </section>

      {/* 3. Opciones de paquetes y periodicidad */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => toggleSection('options')}
          aria-expanded={openSections.options}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-slate-50"
        >
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-bold text-mcqc-dark">
              <Package className="h-4 w-4" />
              3. Opciones de paquetes y periodicidad
            </h2>

            <p className="text-xs text-slate-500">
              Configura productos, paquetes y periodicidades por
              servicio. Cada opción debe incluir al menos un
              producto/paquete o una periodicidad.
            </p>
          </div>
          {openSections.options ? (
            <ChevronDown className="h-5 w-5 shrink-0 text-slate-400" />
          ) : (
            <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
          )}
        </button>

        {openSections.options && (
          <div className="space-y-5 border-t border-slate-100 p-5">

        {optionError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {optionError}
          </div>
        )}

        <datalist id="option-packages-list">
          {existingOptionPackages.map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>

        <datalist id="option-periods-list">
          {existingOptionPeriods.map((item) => (
            <option key={item} value={item} />
          ))}
        </datalist>

        {loadingOptions ? (
          <p className="rounded-lg border border-slate-200 p-4 text-center text-sm text-slate-500">
            Cargando opciones...
          </p>
        ) : groupedServiceOptions.length === 0 ? (
          <p className="rounded-lg border border-slate-200 p-4 text-center text-sm text-slate-500">
            No hay opciones registradas.
          </p>
        ) : (
          <div className="space-y-3">
            {groupedServiceOptions.map((mainGroup) => (
              <div
                key={mainGroup.mainService}
                className="rounded-lg border border-slate-200"
              >
                <div className="border-b border-slate-200 bg-slate-50 px-3 py-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                    {mainGroup.mainService}
                  </span>
                </div>

                <div className="divide-y divide-slate-200">
                  {mainGroup.subservices.map((subGroup) => (
                    <div
                      key={`${mainGroup.mainService}::${subGroup.subservice}`}
                      className="space-y-3 p-3"
                    >
                      <p className="text-xs font-semibold text-slate-500">
                        {subGroup.subservice}
                      </p>

                      <div className="space-y-3">
                        {subGroup.services.map((svcGroup) => (
                          <div
                            key={svcGroup.serviceId}
                            className="rounded-lg border border-slate-200"
                          >
                            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/60 px-3 py-2">
                              <span
                                className={`text-sm font-medium ${
                                  svcGroup.serviceActive
                                    ? 'text-slate-800'
                                    : 'text-slate-400'
                                }`}
                              >
                                {svcGroup.serviceName}
                                {!svcGroup.serviceActive &&
                                  ' (Servicio inactivo)'}
                              </span>

                              <span className="text-xs text-slate-400">
                                {svcGroup.options.length}{' '}
                                {svcGroup.options.length === 1
                                  ? 'opción'
                                  : 'opciones'}
                              </span>
                            </div>

                            <div className="divide-y divide-slate-100">
                              {svcGroup.options.map((option) => {
                                const isEditing =
                                  editingOptionId === option.id;

                                if (isEditing) {
                                  return (
                                    <form
                                      key={option.id}
                                      onSubmit={(event) =>
                                        void saveEditOption(
                                          event,
                                          option
                                        )
                                      }
                                      className="grid gap-2 bg-slate-50/70 p-3 md:grid-cols-[1fr_1fr_100px_auto]"
                                    >
                                      <input
                                        maxLength={120}
                                        list="option-packages-list"
                                        value={editOptionPackage}
                                        onChange={(event) =>
                                          setEditOptionPackage(
                                            event.target.value
                                          )
                                        }
                                        placeholder="Producto o paquete (opcional)"
                                        className={inputCls}
                                        aria-label="Producto o paquete"
                                      />

                                      <input
                                        maxLength={80}
                                        list="option-periods-list"
                                        value={editOptionPeriod}
                                        onChange={(event) =>
                                          setEditOptionPeriod(
                                            event.target.value
                                          )
                                        }
                                        placeholder="Periodicidad (opcional)"
                                        className={inputCls}
                                        aria-label="Periodicidad"
                                      />

                                      <input
                                        type="number"
                                        step={1}
                                        value={editOptionSortOrder}
                                        onChange={(event) =>
                                          setEditOptionSortOrder(
                                            event.target.value
                                          )
                                        }
                                        placeholder="Orden"
                                        className={`${inputCls} font-mono`}
                                        aria-label="Orden"
                                      />

                                      <div className="flex items-center gap-2">
                                        <button
                                          type="submit"
                                          disabled={
                                            savingOptionEdit
                                          }
                                          className="inline-flex items-center gap-1 rounded-lg bg-mcqc-petrol px-3 py-2 text-xs font-medium text-white disabled:opacity-50"
                                        >
                                          <Check className="h-3.5 w-3.5" />
                                          {savingOptionEdit
                                            ? 'Guardando...'
                                            : 'Guardar'}
                                        </button>

                                        <button
                                          type="button"
                                          onClick={
                                            cancelEditOption
                                          }
                                          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-3 py-2 text-xs hover:bg-slate-200"
                                        >
                                          <X className="h-3.5 w-3.5" />
                                          Cancelar
                                        </button>
                                      </div>
                                    </form>
                                  );
                                }

                                return (
                                  <div
                                    key={option.id}
                                    className="flex flex-wrap items-center justify-between gap-3 p-3"
                                  >
                                    <div className="min-w-0 flex-1 space-y-0.5">
                                      <div
                                        className={`flex flex-wrap items-center gap-2 text-sm ${
                                          option.active
                                            ? 'text-slate-800'
                                            : 'text-slate-400'
                                        }`}
                                      >
                                        <span className="font-medium">
                                          {option.product_package ||
                                            'Sin producto/paquete'}
                                        </span>

                                        <span className="text-slate-300">
                                          ·
                                        </span>

                                        <span>
                                          {option.billing_period ||
                                            'Sin periodicidad'}
                                        </span>
                                      </div>

                                      <p className="text-xs text-slate-400">
                                        Orden: {option.sort_order}
                                        {!option.active &&
                                          ' · Inactiva'}
                                      </p>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          startEditOption(option)
                                        }
                                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 hover:bg-slate-200"
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                        Editar
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() =>
                                          void toggleServiceOption(
                                            option
                                          )
                                        }
                                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 hover:bg-slate-200"
                                      >
                                        <Power className="h-3.5 w-3.5" />
                                        {option.active
                                          ? 'Desactivar'
                                          : 'Activar'}
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        <form
          onSubmit={addServiceOption}
          className="space-y-3 rounded-lg border border-dashed border-slate-300 p-3"
        >
          <p className="text-xs font-semibold text-slate-700">
            Agregar opción
          </p>

          <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_100px]">
            <select
              required
              value={newOptionServiceId}
              onChange={(event) =>
                handleNewOptionServiceChange(event.target.value)
              }
              className={`${inputCls} bg-white`}
              aria-label="Servicio activo"
            >
              <option value="">
                Selecciona un servicio activo
              </option>
              {activeServicesByMain.map(([main, items]) => (
                <optgroup key={main} label={main}>
                  {items.map((service) => (
                    <option key={service.id} value={service.id}>
                      {service.subservice
                        ? `${service.subservice} — ${service.name}`
                        : service.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>

            <input
              maxLength={120}
              list="option-packages-list"
              value={newOptionPackage}
              onChange={(event) =>
                setNewOptionPackage(event.target.value)
              }
              placeholder="Producto o paquete"
              className={inputCls}
              aria-label="Producto o paquete"
            />

            <input
              maxLength={80}
              list="option-periods-list"
              value={newOptionPeriod}
              onChange={(event) =>
                setNewOptionPeriod(event.target.value)
              }
              placeholder="Periodicidad (opcional)"
              className={inputCls}
              aria-label="Periodicidad"
            />

            <input
              type="number"
              step={1}
              value={newOptionSortOrder}
              onChange={(event) =>
                setNewOptionSortOrder(event.target.value)
              }
              placeholder="Orden"
              className={`${inputCls} font-mono`}
              aria-label="Orden"
            />
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={newOptionActive}
                onChange={(event) =>
                  setNewOptionActive(event.target.checked)
                }
              />
              Activa
            </label>

            <button
              type="submit"
              disabled={
                savingNewOption ||
                !newOptionServiceId ||
                (!newOptionPackage.trim() &&
                  !newOptionPeriod.trim())
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-mcqc-petrol px-3 py-2 font-medium text-white disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {savingNewOption ? 'Guardando...' : 'Agregar'}
            </button>
          </div>
        </form>
          </div>
        )}
      </section>

      {/* 4. Normas y temas */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => toggleSection('norms')}
          aria-expanded={openSections.norms}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-slate-50"
        >
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-bold text-mcqc-dark">
              <ListChecks className="h-4 w-4" />
              4. Normas y temas
            </h2>

            <p className="text-xs text-slate-500">
              Define qué normas pueden aparecer en el catálogo y si
              son certificables.
            </p>
          </div>
          {openSections.norms ? (
            <ChevronDown className="h-5 w-5 shrink-0 text-slate-400" />
          ) : (
            <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
          )}
        </button>

        {openSections.norms && (
          <div className="space-y-4 border-t border-slate-100 p-5">

        {normError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {normError}
          </div>
        )}

        <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {norms.map((norm) => (
            <div
              key={norm.id}
              className="flex flex-wrap items-center justify-between gap-3 p-3"
            >
              <div>
                <p
                  className={
                    norm.active
                      ? 'text-sm font-medium text-slate-800'
                      : 'text-sm text-slate-400'
                  }
                >
                  {norm.name}
                </p>

                {!norm.active && (
                  <p className="text-xs text-slate-400">
                    Inactiva
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={norm.certifiable ?? false}
                    onChange={(event) =>
                      void updateNorm(norm, {
                        certifiable: event.target.checked,
                      })
                    }
                  />
                  Certificable
                </label>

                <button
                  type="button"
                  onClick={() =>
                    void updateNorm(norm, {
                      active: !norm.active,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 hover:bg-slate-200"
                >
                  <Power className="h-3.5 w-3.5" />
                  {norm.active ? 'Desactivar' : 'Activar'}
                </button>
              </div>
            </div>
          ))}

          {norms.length === 0 && (
            <p className="p-4 text-center text-sm text-slate-500">
              No hay normas registradas.
            </p>
          )}
        </div>

        <form
          onSubmit={addNorm}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <input
            required
            maxLength={80}
            value={newNorm}
            onChange={(event) => setNewNorm(event.target.value)}
            placeholder="Nueva norma o tema"
            className={inputCls}
          />

          <button
            type="submit"
            disabled={savingNorm || !newNorm.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {savingNorm ? 'Guardando...' : 'Agregar'}
          </button>
        </form>
          </div>
        )}
      </section>

      {/* 5. Departamentos de contactos */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => toggleSection('departments')}
          aria-expanded={openSections.departments}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-slate-50"
        >
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-bold text-mcqc-dark">
              <Users className="h-4 w-4" />
              5. Departamentos de contactos
            </h2>

            <p className="text-xs text-slate-500">
              Agrega, edita o desactiva departamentos.
            </p>
          </div>
          {openSections.departments ? (
            <ChevronDown className="h-5 w-5 shrink-0 text-slate-400" />
          ) : (
            <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
          )}
        </button>

        {openSections.departments && (
          <div className="space-y-4 border-t border-slate-100 p-5">

        {departmentError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {departmentError}
          </div>
        )}

        <form
          onSubmit={saveDepartment}
          className="grid gap-2 sm:grid-cols-[1fr_180px_auto]"
        >
          <input
            required
            value={departmentName}
            onChange={(event) =>
              setDepartmentName(event.target.value)
            }
            placeholder="Nombre"
            className={inputCls}
          />

          <input
            required
            value={departmentCode}
            onChange={(event) =>
              setDepartmentCode(event.target.value)
            }
            placeholder="Código"
            className={inputCls}
          />

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={savingDepartment}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-mcqc-petrol px-3 py-2 text-sm text-white disabled:opacity-50"
            >
              {editingDepartmentId ? (
                <Pencil className="h-4 w-4" />
              ) : (
                <Plus className="h-4 w-4" />
              )}

              {editingDepartmentId
                ? 'Actualizar'
                : 'Agregar'}
            </button>

            {editingDepartmentId && (
              <button
                type="button"
                onClick={clearDepartmentForm}
                className="rounded-lg bg-slate-100 px-3 py-2 text-sm"
              >
                Cancelar
              </button>
            )}
          </div>
        </form>

        <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {departments.map((department) => (
            <div
              key={department.id}
              className="flex flex-wrap items-center justify-between gap-3 p-3"
            >
              <div>
                <p
                  className={
                    department.active
                      ? 'text-sm font-medium'
                      : 'text-sm text-slate-400'
                  }
                >
                  {department.name}
                </p>

                <p className="font-mono text-xs text-slate-400">
                  {department.code}
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => editDepartment(department)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Editar
                </button>

                <button
                  type="button"
                  onClick={() =>
                    void toggleDepartment(department)
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs"
                >
                  <Power className="h-3.5 w-3.5" />
                  {department.active
                    ? 'Desactivar'
                    : 'Activar'}
                </button>
              </div>
            </div>
          ))}

          {departments.length === 0 && (
            <p className="p-4 text-center text-sm text-slate-500">
              No hay departamentos registrados.
            </p>
          )}
        </div>
          </div>
        )}
      </section>

      {/* 6. Motivos de anulación */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => toggleSection('voidReasons')}
          aria-expanded={openSections.voidReasons}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-slate-50"
        >
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-bold text-mcqc-dark">
              <Ban className="h-4 w-4 text-rose-600" />
              6. Motivos de anulación
            </h2>

            <p className="text-xs text-slate-500">
              Opciones usadas al anular ofertas, facturas o recibos.
            </p>
          </div>
          {openSections.voidReasons ? (
            <ChevronDown className="h-5 w-5 shrink-0 text-slate-400" />
          ) : (
            <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
          )}
        </button>

        {openSections.voidReasons && (
          <div className="space-y-4 border-t border-slate-100 p-5">

        {voidReasonError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {voidReasonError}
          </div>
        )}

        <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {voidReasons.map((reason) => (
            <div
              key={reason.id}
              className="flex items-center justify-between gap-3 p-3"
            >
              <span
                className={
                  reason.active
                    ? 'text-sm'
                    : 'text-sm text-slate-400'
                }
              >
                {reason.label}
              </span>

              <button
                type="button"
                onClick={() =>
                  void toggleVoidReason(reason)
                }
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs"
              >
                <Power className="h-3.5 w-3.5" />
                {reason.active ? 'Desactivar' : 'Activar'}
              </button>
            </div>
          ))}
        </div>

        <form
          onSubmit={addVoidReason}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <input
            required
            value={newVoidReason}
            onChange={(event) =>
              setNewVoidReason(event.target.value)
            }
            placeholder="Nuevo motivo"
            className={inputCls}
          />

          <button
            type="submit"
            disabled={
              savingVoidReason || !newVoidReason.trim()
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-mcqc-petrol px-4 py-2 text-sm text-white disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Agregar
          </button>
        </form>
          </div>
        )}
      </section>

      {/* 7. Usuarios y accesos */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <button
          type="button"
          onClick={() => toggleSection('users')}
          aria-expanded={openSections.users}
          className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-slate-50"
        >
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-bold text-mcqc-dark">
              <ShieldCheck className="h-4 w-4" />
              7. Usuarios y accesos
            </h2>

            <p className="text-xs text-slate-500">
              Configura responsables, roles y estado de los usuarios.
            </p>
          </div>
          {openSections.users ? (
            <ChevronDown className="h-5 w-5 shrink-0 text-slate-400" />
          ) : (
            <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
          )}
        </button>

        {openSections.users && (
          <div className="space-y-4 border-t border-slate-100 p-5">

        {userError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {userError}
          </div>
        )}

        <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
          {users.map((user) => {
            const isSelf = user.user_id === currentUserId;
            const inactive = user.active === false;

            return (
              <div
                key={user.user_id}
                className="flex flex-col gap-3 p-3 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <input
                    maxLength={60}
                    value={
                      nameDrafts[user.user_id] ??
                      user.full_name ??
                      ''
                    }
                    onChange={(event) =>
                      setNameDrafts((current) => ({
                        ...current,
                        [user.user_id]: event.target.value,
                      }))
                    }
                    onBlur={() =>
                      void commitUserName(user)
                    }
                    className={`${inputCls} ${
                      inactive ? 'text-slate-400' : ''
                    }`}
                    placeholder="Nombre del responsable"
                  />

                  <p className="mt-1 truncate text-xs text-slate-500">
                    {user.email || user.user_id}
                    {isSelf && ' · tú'}
                    {inactive && ' · Inactivo'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={user.role}
                    disabled={isSelf}
                    onChange={(event) =>
                      void updateUser(user.user_id, {
                        role: event.target.value as
                          | 'admin'
                          | 'user',
                      })
                    }
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs disabled:opacity-50"
                  >
                    <option value="user">Usuario</option>
                    <option value="admin">
                      Administrador
                    </option>
                  </select>

                  <button
                    type="button"
                    disabled={isSelf}
                    onClick={() =>
                      void updateUser(user.user_id, {
                        active: inactive,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs disabled:opacity-50"
                  >
                    <Power className="h-3.5 w-3.5" />
                    {inactive ? 'Activar' : 'Desactivar'}
                  </button>
                </div>
              </div>
            );
          })}

          {users.length === 0 && (
            <p className="p-4 text-center text-sm text-slate-500">
              No hay usuarios registrados.
            </p>
          )}
        </div>
          </div>
        )}
      </section>

      {/* Modal cambio de tipo de cambio */}
      <Modal
        open={confirmRateModal !== null}
        onClose={() => setConfirmRateModal(null)}
        title="Confirmar cambio"
        maxWidth="sm"
      >
        {confirmRateModal && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              El tipo de cambio pasará de{' '}
              <strong>
                C$ {settings.exchangeRate}
              </strong>{' '}
              a{' '}
              <strong>
                C$ {confirmRateModal.rate}
              </strong>
              . ¿Confirmas?
            </p>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRateModal(null)}
                className="rounded-lg bg-slate-100 px-4 py-2 text-sm"
              >
                Cancelar
              </button>

              <button
                type="button"
                onClick={() =>
                  void commitParams(
                    confirmRateModal.rate,
                    confirmRateModal.ivaRate
                  )
                }
                className="rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-medium text-white"
              >
                Confirmar
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}