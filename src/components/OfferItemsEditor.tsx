import {
  useMemo,
  useState,
  type FocusEvent,
  type KeyboardEvent,
} from 'react';
import { CalendarPlus, Plus, Trash2, X } from 'lucide-react';
import type {
  Company,
  NormItem,
  ServiceCatalogOption,
  ServiceItem,
} from '../lib/types';
import { formatServiceLineDescription } from '../lib/format';
import AmountInput, { type Currency } from './AmountInput';

type CatalogTagType =
  | 'service'
  | 'subservice'
  | 'package'
  | 'norm'
  | 'period'
  | 'cycle';

interface CatalogTag {
  type: CatalogTagType;
  value: string;
}

export interface CatalogSelection {
  serviceId: string;
  mainService: string;
  subservice: string;
  productPackage: string;
  billingPeriod: string;
  norms: string[];
  cycleComplete: boolean;
}

export interface OfferItemDraft {
  service_id: string;
  norms: string[];
  total: string;
  currency: Currency;
  catalog?: CatalogSelection;
}

interface OfferItemsEditorProps {
  items: OfferItemDraft[];
  services: ServiceItem[];
  catalogOptions: ServiceCatalogOption[];
  norms: NormItem[];
  rate: number;
  company?: Company;
  inputClassName: string;
  compactLayout?: boolean;
  onChange: (items: OfferItemDraft[]) => void;
}

type QcAuditStage =
  | 'Certificación'
  | 'Recertificación'
  | 'Seguimiento 1'
  | 'Seguimiento 2'
  | 'Ciclo completo 3 años';

const QC_AUDIT_STAGES: QcAuditStage[] = [
  'Certificación',
  'Recertificación',
  'Seguimiento 1',
  'Seguimiento 2',
  'Ciclo completo 3 años',
];

function isQcCycleAudit(
  service: ServiceItem | null,
  _company?: Company
): boolean {
  if (!service) return false;
  if (!isAudit(service)) return false;
  const sub = normalizeText(serviceSubservice(service));
  const name = normalizeText(service.name || '');
  const hay = `${sub} ${name}`;
  return (
    hay.includes('certificacion') ||
    hay.includes('recertificacion') ||
    hay.includes('seguimiento')
  );
}

function detectQcStage(
  catalog: CatalogSelection,
  service: ServiceItem | null
): QcAuditStage {
  const pkg = normalizeText(catalog.productPackage || '');
  if (catalog.cycleComplete || pkg === 'ciclo completo 3 anos') {
    return 'Ciclo completo 3 años';
  }
  if (pkg === 'seguimiento 1') return 'Seguimiento 1';
  if (pkg === 'seguimiento 2') return 'Seguimiento 2';
  if (pkg === 'recertificacion') return 'Recertificación';
  if (pkg === 'certificacion') return 'Certificación';

  const sub = normalizeText(service ? serviceSubservice(service) : catalog.subservice);
  if (sub.includes('recertificacion')) return 'Recertificación';
  if (sub.includes('seguimiento')) return 'Seguimiento 1';
  return 'Certificación';
}

function extractStartYear(period: string | undefined): number {
  const match = (period || '').match(/(\d{4})/);
  if (match) {
    const parsed = Number(match[1]);
    if (parsed >= 2020 && parsed <= 2099) return parsed;
  }
  return new Date().getFullYear();
}

function formatQcPeriod(stage: QcAuditStage, year: number): string {
  const safeYear = Math.min(2099, Math.max(2020, Math.trunc(year) || new Date().getFullYear()));
  return stage === 'Ciclo completo 3 años'
    ? `${safeYear}–${safeYear + 2}`
    : String(safeYear);
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function emptyCatalog(): CatalogSelection {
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

function emptyItem(): OfferItemDraft {
  return {
    service_id: '',
    norms: [],
    total: '',
    currency: 'USD',
    catalog: emptyCatalog(),
  };
}

function serviceMain(service: ServiceItem): string {
  return service.main_service || service.category || '';
}

function serviceSubservice(service: ServiceItem): string {
  return service.subservice || '';
}

function serviceRequiresNorms(service: ServiceItem | null): boolean {
  return Boolean(
    service && (service.requires_norms ?? service.requires_norm)
  );
}

export function isAudit(service: ServiceItem | null): boolean {
  return Boolean(
    service &&
      normalizeText(serviceMain(service)) ===
        normalizeText('Auditoría')
  );
}

export function isTraining(service: ServiceItem | null): boolean {
  return Boolean(
    service &&
      normalizeText(serviceMain(service)) ===
        normalizeText('Formación')
  );
}

function isTrainingTopics(service: ServiceItem | null): boolean {
  if (!isTraining(service) || !service) return false;
  const sub = normalizeText(serviceSubservice(service));
  return sub === 'tema' || sub === 'temas' || sub === 'temas y normas';
}

function isTrainingNormSubservice(
  service: ServiceItem | null
): boolean {
  if (!isTraining(service) || !service) return false;
  const sub = normalizeText(serviceSubservice(service));
  return sub === 'auditores internos' || sub === 'interpretacion';
}

function isSoftware(service: ServiceItem | null): boolean {
  return Boolean(
    service &&
      normalizeText(serviceMain(service)) ===
        normalizeText('Software')
  );
}

function isManagementSystem(
  service: ServiceItem | null
): boolean {
  return Boolean(
    service &&
      normalizeText(serviceMain(service)) ===
        normalizeText('Implementación') &&
      normalizeText(serviceSubservice(service)) ===
        normalizeText('Sistema de gestión')
  );
}

function isSelected(
  tags: CatalogTag[],
  candidate: CatalogTag
): boolean {
  return tags.some(
    (tag) =>
      tag.type === candidate.type &&
      normalizeText(tag.value) ===
        normalizeText(candidate.value)
  );
}

export default function OfferItemsEditor({
  items,
  services,
  catalogOptions,
  norms,
  rate,
  company,
  inputClassName,
  compactLayout = false,
  onChange,
}: OfferItemsEditorProps) {
  const [queries, setQueries] = useState<
    Record<number, string>
  >({});

  const [focusedIndex, setFocusedIndex] = useState<number | null>(
    null
  );

  const activeServices = useMemo(
    () =>
      services
        .filter((service) => service.active)
        .sort(
          (a, b) =>
            a.sort_order - b.sort_order ||
            a.name.localeCompare(b.name, 'es')
        ),
    [services]
  );

  const activeOptions = useMemo(
    () =>
      catalogOptions
        .filter((option) => option.active)
        .sort(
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
    [catalogOptions]
  );

  const activeNorms = useMemo(
    () =>
      norms
        .filter((norm) => norm.active)
        .sort(
          (a, b) =>
            a.sort_order - b.sort_order ||
            a.name.localeCompare(b.name, 'es')
        ),
    [norms]
  );

  function updateItem(
    index: number,
    changes: Partial<OfferItemDraft>
  ) {
    onChange(
      items.map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, ...changes }
          : item
      )
    );
  }

  function addItem() {
    onChange([...items, emptyItem()]);
  }

  function removeItem(index: number) {
    if (items.length === 1) return;

    onChange(
      items.filter((_, itemIndex) => itemIndex !== index)
    );

    setQueries((current) => {
      const next = { ...current };
      delete next[index];
      return next;
    });
  }

  function findFollowupService(fallback: ServiceItem): ServiceItem {
    return (
      activeServices.find((service) => {
        if (!isAudit(service)) return false;
        const sub = normalizeText(serviceSubservice(service));
        const name = normalizeText(service.name || '');
        return sub.includes('seguimiento') || name.includes('seguimiento');
      }) || fallback
    );
  }

  function applyQcStageYear(
    index: number,
    stage: QcAuditStage,
    year: number
  ) {
    const item = items[index];
    const current = item.catalog || emptyCatalog();
    const isCycle3 = stage === 'Ciclo completo 3 años';
    updateItem(index, {
      catalog: {
        ...current,
        productPackage: stage,
        billingPeriod: formatQcPeriod(stage, year),
        cycleComplete: isCycle3,
      },
    });
  }

  function buildThreeYearCycle(index: number) {
    const item = items[index];
    const current = item.catalog || emptyCatalog();
    const currentService = selectedService(item);
    if (!currentService) return;

    const baseStage = detectQcStage(current, currentService);
    const startStage: QcAuditStage =
      baseStage === 'Recertificación' ? 'Recertificación' : 'Certificación';
    const baseYear = extractStartYear(current.billingPeriod);
    const followupService = findFollowupService(currentService);

    const firstLine: OfferItemDraft = {
      ...item,
      catalog: {
        ...current,
        productPackage: startStage,
        billingPeriod: String(baseYear),
        cycleComplete: false,
      },
    };

    const makeFollowupLine = (
      label: 'Seguimiento 1' | 'Seguimiento 2',
      year: number
    ): OfferItemDraft => ({
      service_id: followupService.id,
      norms: [...item.norms],
      total: '',
      currency: item.currency,
      catalog: {
        serviceId: followupService.id,
        mainService: serviceMain(followupService),
        subservice: serviceSubservice(followupService),
        productPackage: label,
        billingPeriod: String(year),
        norms: [...item.norms],
        cycleComplete: false,
      },
    });

    const nextItems = [...items];
    nextItems.splice(
      index,
      1,
      firstLine,
      makeFollowupLine('Seguimiento 1', baseYear + 1),
      makeFollowupLine('Seguimiento 2', baseYear + 2)
    );
    onChange(nextItems);
  }

  function selectedService(
    item: OfferItemDraft
  ): ServiceItem | null {
    const serviceId = item.catalog?.serviceId;

    if (!serviceId) return null;

    return (
      activeServices.find(
        (service) => service.id === serviceId
      ) || null
    );
  }

  function getTags(item: OfferItemDraft): CatalogTag[] {
    const catalog = item.catalog || emptyCatalog();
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

    if (
      catalog.productPackage &&
      normalizeText(catalog.productPackage) !==
        normalizeText(catalog.subservice)
    ) {
      tags.push({
        type: 'package',
        value: catalog.productPackage,
      });
    }

    catalog.norms.forEach((norm) => {
      tags.push({
        type: 'norm',
        value: norm,
      });
    });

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

  function optionsForCatalog(
    catalog: CatalogSelection
  ): ServiceCatalogOption[] {
    return activeOptions.filter((option) => {
      const service = activeServices.find(
        (item) => item.id === option.service_id
      );

      if (!service) return false;

      return (
        normalizeText(serviceMain(service)) ===
          normalizeText(catalog.mainService) &&
        normalizeText(serviceSubservice(service)) ===
          normalizeText(catalog.subservice)
      );
    });
  }

  function serviceForOption(
    option: ServiceCatalogOption
  ): ServiceItem | null {
    return (
      activeServices.find(
        (service) => service.id === option.service_id
      ) || null
    );
  }

  function packageValuesForCatalog(
    catalog: CatalogSelection
  ): string[] {
    return Array.from(
      new Set(
        optionsForCatalog(catalog)
          .map((option) => option.product_package)
          .filter(Boolean)
      )
    ) as string[];
  }

  function hasSelectablePackages(
    catalog: CatalogSelection
  ): boolean {
    const packageValues = packageValuesForCatalog(catalog);
    if (packageValues.length === 0) return false;
    if (
      packageValues.length === 1 &&
      normalizeText(packageValues[0]) ===
        normalizeText(catalog.subservice)
    ) {
      return false;
    }
    return true;
  }

  function getSuggestions(
    item: OfferItemDraft,
    query: string,
    showAll: boolean
  ): CatalogTag[] {
    const catalog = item.catalog || emptyCatalog();
    const search = normalizeText(query);
    const tags = getTags(item);
    const currentService = selectedService(item);

    let options: CatalogTag[] = [];

    if (!catalog.mainService) {
      options = Array.from(
        new Set(
          activeServices
            .map(serviceMain)
            .filter(Boolean)
        )
      ).map((value) => ({
        type: 'service',
        value,
      }));
    } else if (!catalog.subservice && !currentService) {
      options = Array.from(
        new Set(
          activeServices
            .filter(
              (service) =>
                normalizeText(serviceMain(service)) ===
                normalizeText(catalog.mainService)
            )
            .map(serviceSubservice)
            .filter(Boolean)
        )
      ).map((value) => ({
        type: 'subservice',
        value,
      }));
    } else if (currentService) {
      const catalogOptionsForService =
        optionsForCatalog(catalog);

      const packageValues = packageValuesForCatalog(catalog);
      const shouldSelectPackage =
        hasSelectablePackages(catalog) &&
        !catalog.productPackage;

      if (shouldSelectPackage) {
        options.push(
          ...packageValues.map((value) => ({
            type: 'package' as const,
            value,
          }))
        );
      } else {
        const canSelectNorms = serviceRequiresNorms(currentService);

        if (canSelectNorms) {
          const availableNorms =
            isAudit(currentService) ||
            isManagementSystem(currentService) ||
            isTrainingNormSubservice(currentService)
              ? activeNorms.filter(
                  (norm) => norm.certifiable === true
                )
              : isTrainingTopics(currentService)
                ? activeNorms.filter(
                    (norm) => norm.certifiable !== true
                  )
                : activeNorms;

          options.push(
            ...availableNorms.map((norm) => ({
              type: 'norm' as const,
              value: norm.name,
            }))
          );
        }

        if (isSoftware(currentService)) {
          options.push(
            ...Array.from(
              new Set(
                catalogOptionsForService
                  .map((option) => option.billing_period)
                  .filter(Boolean)
              )
            ).map((value) => ({
              type: 'period' as const,
              value: value as string,
            }))
          );
        }

        if (
          currentService.allows_cycle_complete &&
          !isQcCycleAudit(currentService, company)
        ) {
          options.push({
            type: 'cycle',
            value: 'Ciclo completo',
          });
        }
      }
    }

    return options
      .filter(
        (option) => !isSelected(tags, option)
      )
      .filter((option) =>
        showAll || search
          ? normalizeText(option.value).includes(search)
          : false
      );
  }

  function placeholderFor(
    item: OfferItemDraft
  ): string {
    const catalog = item.catalog || emptyCatalog();
    const currentService = selectedService(item);

    if (!catalog.mainService) {
      return 'Haz clic para ver las líneas disponibles';
    }

    if (!catalog.subservice && !currentService) {
      return 'Haz clic para ver los subservicios disponibles';
    }

    if (
      hasSelectablePackages(catalog) &&
      !catalog.productPackage
    ) {
      return 'Haz clic para ver las opciones disponibles';
    }

    if (currentService && isSoftware(currentService)) {
      return 'Haz clic para ver la periodicidad';
    }

    if (currentService && serviceRequiresNorms(currentService)) {
      if (
        isAudit(currentService) ||
        isTrainingNormSubservice(currentService)
      ) {
        return 'Haz clic para ver las normas certificables';
      }

      if (isTrainingTopics(currentService)) {
        return 'Haz clic para ver los temas disponibles';
      }

      if (isTraining(currentService)) {
        return 'Haz clic para ver las normas y temas disponibles';
      }

      return 'Haz clic para ver las normas disponibles';
    }

    if (
      currentService &&
      currentService.allows_cycle_complete &&
      !isQcCycleAudit(currentService, company)
    ) {
      return 'Buscar componente...';
    }

    if (currentService) {
      return 'Servicio listo (no requiere normas)';
    }

    return 'Buscar componente...';
  }

  function selectTag(index: number, tag: CatalogTag) {
    const item = items[index];
    const current = item.catalog || emptyCatalog();

    if (tag.type === 'service') {
      const matchingByMain = activeServices.filter(
        (service) =>
          normalizeText(serviceMain(service)) ===
          normalizeText(tag.value)
      );
      const uniqueSubservices = Array.from(
        new Set(
          matchingByMain
            .map(serviceSubservice)
            .filter(Boolean)
        )
      );
      const autoService =
        matchingByMain.length === 1 &&
        (uniqueSubservices.length === 0 ||
          normalizeText(tag.value) ===
            normalizeText('Formación'))
          ? matchingByMain[0]
          : null;

      updateItem(index, {
        service_id: autoService?.id || '',
        norms: [],
        catalog: {
          ...current,
          serviceId: autoService?.id || '',
          mainService: tag.value,
          subservice: autoService
            ? serviceSubservice(autoService)
            : '',
          productPackage: '',
          billingPeriod: '',
          norms: [],
          cycleComplete: false,
        },
      });
    }

    if (tag.type === 'subservice') {
      const matchingService = activeServices.find(
        (service) =>
          normalizeText(serviceMain(service)) ===
            normalizeText(current.mainService) &&
          normalizeText(serviceSubservice(service)) ===
            normalizeText(tag.value)
      );

      const nextCatalogBase: CatalogSelection = {
        ...current,
        serviceId: matchingService?.id || '',
        subservice: tag.value,
        productPackage: '',
        billingPeriod: '',
        norms: [],
        cycleComplete: false,
      };
      const packageValues =
        packageValuesForCatalog(nextCatalogBase);
      const redundantPackage =
        packageValues.length === 1 &&
        normalizeText(packageValues[0]) ===
          normalizeText(tag.value)
          ? packageValues[0]
          : '';
      const matchedOption = redundantPackage
        ? optionsForCatalog(nextCatalogBase).find(
            (itemOption) =>
              normalizeText(itemOption.product_package || '') ===
              normalizeText(redundantPackage)
          )
        : undefined;
      const resolvedServiceId =
        matchedOption?.service_id ||
        matchingService?.id ||
        '';

      const resolvedService =
        activeServices.find((s) => s.id === resolvedServiceId) || null;
      const isQcAudit = isQcCycleAudit(resolvedService, company);
      const defaultStage = isQcAudit
        ? detectQcStage(nextCatalogBase, resolvedService)
        : '';
      const defaultYear = isQcAudit ? String(new Date().getFullYear()) : '';

      updateItem(index, {
        service_id: resolvedServiceId,
        norms: [],
        catalog: {
          ...nextCatalogBase,
          serviceId: resolvedServiceId,
          productPackage: isQcAudit ? defaultStage : redundantPackage,
          billingPeriod: isQcAudit ? defaultYear : '',
          cycleComplete: false,
        },
      });
    }

    if (tag.type === 'package') {
      const option = optionsForCatalog(current).find(
        (itemOption) =>
          normalizeText(itemOption.product_package || '') ===
          normalizeText(tag.value)
      );

      const optionService = option
        ? serviceForOption(option)
        : null;

      updateItem(index, {
        service_id:
          option?.service_id ||
          optionService?.id ||
          current.serviceId,
        norms: [],
        catalog: {
          ...current,
          serviceId:
            option?.service_id ||
            optionService?.id ||
            current.serviceId,
          productPackage: tag.value,
          billingPeriod: '',
          norms: [],
          cycleComplete: false,
        },
      });
    }

    if (tag.type === 'norm') {
      const currentService = selectedService(item);

      const allowsMultiple = Boolean(currentService?.allows_multiple_norms);

      const nextNorms = allowsMultiple
        ? current.norms.includes(tag.value)
          ? current.norms
          : [...current.norms, tag.value]
        : [tag.value];

      updateItem(index, {
        norms: nextNorms,
        catalog: {
          ...current,
          norms: nextNorms,
        },
      });
    }

    if (tag.type === 'period') {
      updateItem(index, {
        catalog: {
          ...current,
          billingPeriod: tag.value,
        },
      });
    }

    if (tag.type === 'cycle') {
      updateItem(index, {
        catalog: {
          ...current,
          cycleComplete: true,
        },
      });
    }

    setQueries((currentQueries) => ({
      ...currentQueries,
      [index]: '',
    }));
  }

  function removeTag(index: number, tag: CatalogTag) {
    const item = items[index];
    const current = item.catalog || emptyCatalog();

    if (tag.type === 'service') {
      updateItem(index, {
        service_id: '',
        norms: [],
        catalog: emptyCatalog(),
      });
      return;
    }

    if (tag.type === 'subservice') {
      updateItem(index, {
        service_id: '',
        norms: [],
        catalog: {
          ...current,
          serviceId: '',
          subservice: '',
          productPackage: '',
          billingPeriod: '',
          norms: [],
          cycleComplete: false,
        },
      });
      return;
    }

    if (tag.type === 'package') {
      updateItem(index, {
        service_id: '',
        norms: [],
        catalog: {
          ...current,
          serviceId: '',
          productPackage: '',
          billingPeriod: '',
          norms: [],
          cycleComplete: false,
        },
      });
      return;
    }

    if (tag.type === 'norm') {
      const nextNorms = current.norms.filter(
        (norm) => norm !== tag.value
      );

      updateItem(index, {
        norms: nextNorms,
        catalog: {
          ...current,
          norms: nextNorms,
        },
      });
      return;
    }

    if (tag.type === 'period') {
      updateItem(index, {
        catalog: {
          ...current,
          billingPeriod: '',
        },
      });
      return;
    }

    if (tag.type === 'cycle') {
      updateItem(index, {
        catalog: {
          ...current,
          cycleComplete: false,
        },
      });
    }
  }

  function handleKeyDown(
    event: KeyboardEvent<HTMLInputElement>,
    index: number,
    suggestions: CatalogTag[]
  ) {
    const item = items[index];
    const query = queries[index] || '';

    if (event.key === 'Enter') {
      event.preventDefault();

      if (suggestions[0]) {
        selectTag(index, suggestions[0]);
      }

      return;
    }

    if (
      event.key === 'Backspace' &&
      !query &&
      getTags(item).length > 0
    ) {
      event.preventDefault();

      const tags = getTags(item);
      removeTag(index, tags[tags.length - 1]);
    }
  }

  function handleFocus(
    index: number,
    event: FocusEvent<HTMLInputElement>
  ) {
    setFocusedIndex(index);
    event.currentTarget.select();
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-mcqc-dark">
            Líneas de servicio
          </p>

          <p className="text-xs text-slate-500">
            Escribe cada componente y presiona Enter.
          </p>
        </div>
      </div>

      {items.map((item, index) => {
        const catalog = item.catalog || emptyCatalog();
        const query = queries[index] || '';
        const tags = getTags(item);
        const isFocused = focusedIndex === index;
        const suggestions = getSuggestions(
          item,
          query,
          isFocused
        );
        const currentService = selectedService(item);

        const canSelectNorms = serviceRequiresNorms(currentService);

        const searchField = (
          <div
            className={`flex min-h-[42px] flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5 ${
              compactLayout ? 'min-w-0 flex-1' : ''
            }`}
          >
            {tags.map((tag) => (
              <span
                key={`${tag.type}-${tag.value}`}
                className="inline-flex items-center gap-1 rounded-full bg-mcqc-petrol px-2.5 py-1 text-xs font-medium text-white"
              >
                {tag.value}

                <button
                  type="button"
                  onClick={() => removeTag(index, tag)}
                  className="rounded-full hover:bg-white/20"
                  title="Quitar"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}

            <input
              value={query}
              onFocus={(event) =>
                handleFocus(index, event)
              }
              onBlur={() => {
                window.setTimeout(() => {
                  setFocusedIndex((current) =>
                    current === index ? null : current
                  );
                }, 120);
              }}
              onChange={(event) =>
                setQueries((current) => ({
                  ...current,
                  [index]: event.target.value,
                }))
              }
              onKeyDown={(event) =>
                handleKeyDown(event, index, suggestions)
              }
              placeholder={placeholderFor(item)}
              className="min-w-[130px] flex-1 border-0 px-1 py-1 text-sm outline-none"
            />
          </div>
        );

        const deleteButton = (
          <button
            type="button"
            onClick={() => removeItem(index)}
            disabled={items.length === 1}
            className={
              compactLayout
                ? 'inline-flex min-h-[42px] w-[42px] shrink-0 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-30'
                : 'rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-30'
            }
            title="Eliminar línea"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        );

        return (
          <div
            key={index}
            className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3"
          >
            {!compactLayout && (
              <div className="flex justify-end">
                {deleteButton}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Buscar servicio
              </label>

              {compactLayout ? (
                <div className="flex items-stretch gap-2">
                  {searchField}
                  {deleteButton}
                </div>
              ) : (
                searchField
              )}

              {isFocused && suggestions.length > 0 && (
                <div
                  className={`mt-1 flex max-h-56 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-slate-200 bg-white p-2 shadow-sm ${
                    compactLayout ? 'relative z-10' : ''
                  }`}
                >
                  {suggestions.map((suggestion) => (
                    <button
                      key={`${suggestion.type}-${suggestion.value}`}
                      type="button"
                      onMouseDown={(event) => {
                        event.preventDefault();
                        selectTag(index, suggestion);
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
                {isTrainingTopics(currentService)
                  ? 'Temas seleccionados: '
                  : 'Normas seleccionadas: '}
                {catalog.norms.length
                  ? catalog.norms.join(', ')
                  : isTrainingTopics(currentService)
                    ? 'ninguno'
                    : 'ninguna'}
              </p>
            )}

            {isQcCycleAudit(currentService, company) && (() => {
              const stage = detectQcStage(catalog, currentService);
              const year = extractStartYear(catalog.billingPeriod);
              const canBuildCycle =
                stage === 'Certificación' || stage === 'Recertificación';
              const previewText = formatServiceLineDescription({
                serviceName: currentService?.name || '',
                mainService: catalog.mainService || serviceMain(currentService!),
                subservice: catalog.subservice || serviceSubservice(currentService!),
                productPackage: catalog.productPackage || stage,
                billingPeriod:
                  catalog.billingPeriod || formatQcPeriod(stage, year),
                norms: catalog.norms,
                cycleComplete: stage === 'Ciclo completo 3 años',
              });

              return (
                <div className="space-y-2.5 rounded-lg border border-sky-200/80 bg-white p-3">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                    <div className="min-w-0 flex-1">
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        Etapa del ciclo
                      </label>
                      <select
                        value={stage}
                        onChange={(event) =>
                          applyQcStageYear(
                            index,
                            event.target.value as QcAuditStage,
                            year
                          )
                        }
                        className="min-h-[38px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm"
                      >
                        {QC_AUDIT_STAGES.map((option) => (
                          <option key={option} value={option}>
                            {option === 'Ciclo completo 3 años'
                              ? 'Ciclo completo 3 años (opcional)'
                              : option}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="w-full sm:w-28">
                      <label className="mb-1 block text-xs font-medium text-slate-700">
                        {stage === 'Ciclo completo 3 años'
                          ? 'Año inicio'
                          : 'Año'}
                      </label>
                      <input
                        type="number"
                        min={2020}
                        max={2099}
                        value={year}
                        onChange={(event) => {
                          const parsed = Number(event.target.value);
                          if (Number.isFinite(parsed)) {
                            applyQcStageYear(index, stage, parsed);
                          }
                        }}
                        className="min-h-[38px] w-full rounded-lg border border-slate-200 px-2.5 font-mono text-sm"
                      />
                    </div>

                    {canBuildCycle && (
                      <button
                        type="button"
                        onClick={() => buildThreeYearCycle(index)}
                        className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-mcqc-petrol/40 bg-mcqc-surface px-3 text-xs font-semibold text-mcqc-petrol hover:bg-mcqc-petrol hover:text-white"
                      >
                        <CalendarPlus className="h-3.5 w-3.5" />
                        Armar ciclo 3 años
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-slate-500">
                    Vista en oferta:{' '}
                    <span className="font-medium text-mcqc-dark">
                      {previewText}
                    </span>
                  </p>
                </div>
              );
            })()}

            {!isQcCycleAudit(currentService, company) &&
              catalog.billingPeriod && (
                <p className="text-xs text-slate-600">
                  Periodicidad:{' '}
                  {catalog.billingPeriod}
                </p>
              )}

            {!isQcCycleAudit(currentService, company) &&
              catalog.cycleComplete && (
                <p className="text-xs text-slate-600">
                  Tipo: Ciclo completo
                </p>
              )}

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Total de línea *
              </label>

              <AmountInput
                required
                value={item.total}
                currency={item.currency}
                rate={rate}
                nioRounding="nearest"
                onChange={(total, currency) =>
                  updateItem(index, {
                    total,
                    currency,
                  })
                }
              />
            </div>
          </div>
        );
      })}

      <button
        type="button"
        onClick={addItem}
        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-mcqc-petrol bg-white px-4 py-2.5 text-sm font-semibold text-mcqc-petrol hover:bg-slate-50"
      >
        <Plus className="h-4 w-4" />
        Agregar línea de servicio
      </button>
    </div>
  );
}
