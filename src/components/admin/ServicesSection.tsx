import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Briefcase,
  Eye,
  EyeOff,
  Plus,
  Power,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { ServiceItem } from '../../lib/types';
import {
  AdminSectionCard,
  INPUT_CLS,
  normalizeName,
  resolveMainService,
  resolveSubservice,
} from './adminUtils';

interface ServiceDraft {
  name?: string;
  main_service?: string;
  subservice?: string;
}

interface ServicesSectionProps {
  services: ServiceItem[];
  open: boolean;
  onToggle: () => void;
  onChanged: () => void | Promise<void>;
}

export default function ServicesSection({
  services,
  open,
  onToggle,
  onChanged,
}: ServicesSectionProps) {
  const [serviceError, setServiceError] = useState<string | null>(null);
  const [savingService, setSavingService] = useState(false);
  const [newServiceName, setNewServiceName] = useState('');
  const [newMainService, setNewMainService] = useState('');
  const [newSubservice, setNewSubservice] = useState('');
  const [newRequiresNorms, setNewRequiresNorms] = useState(false);
  const [newMultipleNorms, setNewMultipleNorms] = useState(false);
  const [newCycleComplete, setNewCycleComplete] = useState(false);

  const [serviceDrafts, setServiceDrafts] = useState<
    Record<string, ServiceDraft>
  >({});

  const [showInactiveServices, setShowInactiveServices] = useState(false);

  const orderedServices = useMemo(() => {
    return [...services].sort(
      (a, b) =>
        a.sort_order - b.sort_order || a.name.localeCompare(b.name, 'es')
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
      const main = resolveMainService(service) || 'Sin línea principal';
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
        resolveMainService(service).toLowerCase() === mainService.toLowerCase()
    );

    const nextOrder = sameMain.length
      ? Math.max(...sameMain.map((service) => service.sort_order)) + 10
      : Math.max(0, ...services.map((service) => service.sort_order)) + 10;

    setSavingService(true);

    const { error } = await supabase.from('service_catalog').insert({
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
        error.code === '23505' ? `Ya existe "${name}".` : error.message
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
      ...(field === 'main_service' ? { category: value } : {}),
    });
  }

  async function moveService(service: ServiceItem, direction: -1 | 1) {
    const targetMain = resolveMainService(service) || 'Sin línea principal';
    const group = visibleServices.filter(
      (item) =>
        (resolveMainService(item) || 'Sin línea principal') === targetMain
    );

    const index = group.findIndex((item) => item.id === service.id);
    const other = group[index + direction];

    if (!other) return;

    const reordered = [...group];
    reordered[index] = other;
    reordered[index + direction] = service;

    const base = Math.min(...reordered.map((item) => item.sort_order));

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

  return (
    <AdminSectionCard
      title={
        <>
          <Briefcase className="h-4 w-4" />
          2. Catálogo de servicios
        </>
      }
      description="Se utiliza en Ofertas, Prospectos, Facturación y Proyectos. Los registros anteriores conservan sus identificadores."
      open={open}
      onToggle={onToggle}
    >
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
          Mostrando {visibleServices.length} de {orderedServices.length}{' '}
          servicios
          {inactiveServicesCount > 0 && !showInactiveServices
            ? ` (${inactiveServicesCount} inactivos ocultos)`
            : ''}
        </p>

        {inactiveServicesCount > 0 && (
          <button
            type="button"
            onClick={() => setShowInactiveServices((current) => !current)}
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
              (resolveMainService(service) || 'Sin línea principal') ===
              mainService
          );

          const groupSubservices =
            subservicesByMain.get(mainService) || allSubserviceSuggestions;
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
                  const draft = serviceDrafts[service.id] || {};

                  return (
                    <div key={service.id} className="space-y-3 p-3">
                      <div className="flex items-start gap-2">
                        <div className="flex flex-col">
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => void moveService(service, -1)}
                            className="p-0.5 text-slate-400 disabled:opacity-30"
                            title="Subir"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>

                          <button
                            type="button"
                            disabled={index === group.length - 1}
                            onClick={() => void moveService(service, 1)}
                            className="p-0.5 text-slate-400 disabled:opacity-30"
                            title="Bajar"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="grid min-w-0 flex-1 gap-2 md:grid-cols-3">
                          <input
                            value={draft.name ?? service.name}
                            onChange={(event) =>
                              setServiceDraft(
                                service.id,
                                'name',
                                event.target.value
                              )
                            }
                            onBlur={() =>
                              void commitServiceDraft(service, 'name')
                            }
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.currentTarget.blur();
                              }
                            }}
                            className={`${INPUT_CLS} ${
                              service.active ? '' : 'text-slate-400'
                            }`}
                            aria-label="Nombre"
                          />

                          <input
                            list="catalog-main-services"
                            value={
                              draft.main_service ?? resolveMainService(service)
                            }
                            onChange={(event) =>
                              setServiceDraft(
                                service.id,
                                'main_service',
                                event.target.value
                              )
                            }
                            onBlur={() =>
                              void commitServiceDraft(service, 'main_service')
                            }
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.currentTarget.blur();
                              }
                            }}
                            placeholder="Línea principal"
                            className={INPUT_CLS}
                            aria-label="Línea principal"
                          />

                          <input
                            list={subDatalistId}
                            value={
                              draft.subservice ?? resolveSubservice(service)
                            }
                            onChange={(event) =>
                              setServiceDraft(
                                service.id,
                                'subservice',
                                event.target.value
                              )
                            }
                            onBlur={() =>
                              void commitServiceDraft(service, 'subservice')
                            }
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.currentTarget.blur();
                              }
                            }}
                            placeholder="Sin subservicio"
                            className={INPUT_CLS}
                            aria-label="Subservicio"
                          />
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 pl-6 text-xs text-slate-600">
                        <label className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={
                              service.requires_norms ?? service.requires_norm
                            }
                            onChange={(event) =>
                              void updateService(service, {
                                requires_norms: event.target.checked,
                                requires_norm: event.target.checked,
                              })
                            }
                          />
                          Requiere normas
                        </label>

                        <label className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={service.allows_multiple_norms ?? false}
                            onChange={(event) =>
                              void updateService(service, {
                                allows_multiple_norms: event.target.checked,
                              })
                            }
                          />
                          Varias normas
                        </label>

                        <label className="flex items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={service.allows_cycle_complete ?? false}
                            onChange={(event) =>
                              void updateService(service, {
                                allows_cycle_complete: event.target.checked,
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
                          {service.active ? 'Desactivar' : 'Activar'}
                        </button>

                        {!service.active && (
                          <span className="text-slate-400">Inactivo</span>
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
            onChange={(event) => setNewServiceName(event.target.value)}
            placeholder="Nombre del servicio"
            className={INPUT_CLS}
          />

          <input
            required
            maxLength={120}
            list="catalog-main-services"
            value={newMainService}
            onChange={(event) => setNewMainService(event.target.value)}
            placeholder="Línea principal (nueva o existente)"
            className={INPUT_CLS}
          />

          <input
            maxLength={120}
            list="catalog-new-subservices"
            value={newSubservice}
            onChange={(event) => setNewSubservice(event.target.value)}
            placeholder="Subservicio (nuevo o existente)"
            className={INPUT_CLS}
          />
        </div>

        <div className="flex flex-wrap gap-4 text-xs text-slate-600">
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={newRequiresNorms}
              onChange={(event) => setNewRequiresNorms(event.target.checked)}
            />
            Requiere normas
          </label>

          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={newMultipleNorms}
              onChange={(event) => setNewMultipleNorms(event.target.checked)}
            />
            Varias normas
          </label>

          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={newCycleComplete}
              onChange={(event) => setNewCycleComplete(event.target.checked)}
            />
            Permite ciclo completo
          </label>

          <button
            type="submit"
            disabled={
              savingService || !newServiceName.trim() || !newMainService.trim()
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-mcqc-petrol px-3 py-2 font-medium text-white disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {savingService ? 'Guardando...' : 'Agregar'}
          </button>
        </div>
      </form>
    </AdminSectionCard>
  );
}
