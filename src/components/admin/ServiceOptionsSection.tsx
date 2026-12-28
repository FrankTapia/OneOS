import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, Package, Pencil, Plus, Power, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { ServiceItem } from '../../lib/types';
import {
  AdminSectionCard,
  INPUT_CLS,
  normalizeName,
  optionKeysMatch,
  resolveMainService,
  resolveSubservice,
} from './adminUtils';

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

interface ServiceOptionsSectionProps {
  services: ServiceItem[];
  open: boolean;
  onToggle: () => void;
  onChanged: () => void | Promise<void>;
}

export default function ServiceOptionsSection({
  services,
  open,
  onToggle,
  onChanged,
}: ServiceOptionsSectionProps) {
  const [serviceOptions, setServiceOptions] = useState<ServiceCatalogOption[]>(
    []
  );
  const [loadingOptions, setLoadingOptions] = useState(false);
  const [optionError, setOptionError] = useState<string | null>(null);

  const [newOptionServiceId, setNewOptionServiceId] = useState('');
  const [newOptionPackage, setNewOptionPackage] = useState('');
  const [newOptionPeriod, setNewOptionPeriod] = useState('');
  const [newOptionSortOrder, setNewOptionSortOrder] = useState('10');
  const [newOptionActive, setNewOptionActive] = useState(true);
  const [savingNewOption, setSavingNewOption] = useState(false);

  const [editingOptionId, setEditingOptionId] = useState<string | null>(null);
  const [editOptionPackage, setEditOptionPackage] = useState('');
  const [editOptionPeriod, setEditOptionPeriod] = useState('');
  const [editOptionSortOrder, setEditOptionSortOrder] = useState('10');
  const [savingOptionEdit, setSavingOptionEdit] = useState(false);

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

  useEffect(() => {
    void loadServiceOptions();
  }, []);

  const orderedServices = useMemo(() => {
    return [...services].sort(
      (a, b) =>
        a.sort_order - b.sort_order || a.name.localeCompare(b.name, 'es')
    );
  }, [services]);

  const serviceById = useMemo(() => {
    const map = new Map<string, ServiceItem>();
    for (const service of services) {
      map.set(service.id, service);
    }
    return map;
  }, [services]);

  const activeServicesByMain = useMemo(() => {
    const active = orderedServices.filter((service) => service.active);
    const groups = new Map<string, ServiceItem[]>();

    for (const service of active) {
      const main = resolveMainService(service) || 'Sin línea principal';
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
        (service && resolveMainService(service)) || 'Sin línea principal';
      const sub = (service && resolveSubservice(service)) || 'Sin subservicio';
      const svcSort = service?.sort_order ?? Number.MAX_SAFE_INTEGER;

      let mainGroup = mainMap.get(main);
      if (!mainGroup) {
        mainGroup = {
          minSortOrder: svcSort,
          subservices: new Map(),
        };
        mainMap.set(main, mainGroup);
      } else {
        mainGroup.minSortOrder = Math.min(mainGroup.minSortOrder, svcSort);
      }

      let subGroup = mainGroup.subservices.get(sub);
      if (!subGroup) {
        subGroup = {
          minSortOrder: svcSort,
          services: new Map(),
        };
        mainGroup.subservices.set(sub, subGroup);
      } else {
        subGroup.minSortOrder = Math.min(subGroup.minSortOrder, svcSort);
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
      ? Math.max(...existingForService.map((item) => item.sort_order)) + 10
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
      setOptionError('La opción debe tener producto/paquete o periodicidad.');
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

    const { error } = await supabase.from('service_catalog_options').insert({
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
      setOptionError('La opción debe tener producto/paquete o periodicidad.');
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

  async function toggleServiceOption(option: ServiceCatalogOption) {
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

  return (
    <AdminSectionCard
      title={
        <>
          <Package className="h-4 w-4" />
          3. Opciones de paquetes y periodicidad
        </>
      }
      description="Configura productos, paquetes y periodicidades por servicio. Cada opción debe incluir al menos un producto/paquete o una periodicidad."
      open={open}
      onToggle={onToggle}
    >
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
                              {!svcGroup.serviceActive && ' (Servicio inactivo)'}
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
                              const isEditing = editingOptionId === option.id;

                              if (isEditing) {
                                return (
                                  <form
                                    key={option.id}
                                    onSubmit={(event) =>
                                      void saveEditOption(event, option)
                                    }
                                    className="grid gap-2 bg-slate-50/70 p-3 md:grid-cols-[1fr_1fr_100px_auto]"
                                  >
                                    <input
                                      maxLength={120}
                                      list="option-packages-list"
                                      value={editOptionPackage}
                                      onChange={(event) =>
                                        setEditOptionPackage(event.target.value)
                                      }
                                      placeholder="Producto o paquete (opcional)"
                                      className={INPUT_CLS}
                                      aria-label="Producto o paquete"
                                    />

                                    <input
                                      maxLength={80}
                                      list="option-periods-list"
                                      value={editOptionPeriod}
                                      onChange={(event) =>
                                        setEditOptionPeriod(event.target.value)
                                      }
                                      placeholder="Periodicidad (opcional)"
                                      className={INPUT_CLS}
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
                                      className={`${INPUT_CLS} font-mono`}
                                      aria-label="Orden"
                                    />

                                    <div className="flex items-center gap-2">
                                      <button
                                        type="submit"
                                        disabled={savingOptionEdit}
                                        className="inline-flex items-center gap-1 rounded-lg bg-mcqc-petrol px-3 py-2 text-xs font-medium text-white disabled:opacity-50"
                                      >
                                        <Check className="h-3.5 w-3.5" />
                                        {savingOptionEdit
                                          ? 'Guardando...'
                                          : 'Guardar'}
                                      </button>

                                      <button
                                        type="button"
                                        onClick={cancelEditOption}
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

                                      <span className="text-slate-300">·</span>

                                      <span>
                                        {option.billing_period ||
                                          'Sin periodicidad'}
                                      </span>
                                    </div>

                                    <p className="text-xs text-slate-400">
                                      Orden: {option.sort_order}
                                      {!option.active && ' · Inactiva'}
                                    </p>
                                  </div>

                                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                                    <button
                                      type="button"
                                      onClick={() => startEditOption(option)}
                                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 hover:bg-slate-200"
                                    >
                                      <Pencil className="h-3.5 w-3.5" />
                                      Editar
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        void toggleServiceOption(option)
                                      }
                                      className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 hover:bg-slate-200"
                                    >
                                      <Power className="h-3.5 w-3.5" />
                                      {option.active ? 'Desactivar' : 'Activar'}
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
        <p className="text-xs font-semibold text-slate-700">Agregar opción</p>

        <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_100px]">
          <select
            required
            value={newOptionServiceId}
            onChange={(event) =>
              handleNewOptionServiceChange(event.target.value)
            }
            className={`${INPUT_CLS} bg-white`}
            aria-label="Servicio activo"
          >
            <option value="">Selecciona un servicio activo</option>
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
            onChange={(event) => setNewOptionPackage(event.target.value)}
            placeholder="Producto o paquete"
            className={INPUT_CLS}
            aria-label="Producto o paquete"
          />

          <input
            maxLength={80}
            list="option-periods-list"
            value={newOptionPeriod}
            onChange={(event) => setNewOptionPeriod(event.target.value)}
            placeholder="Periodicidad (opcional)"
            className={INPUT_CLS}
            aria-label="Periodicidad"
          />

          <input
            type="number"
            step={1}
            value={newOptionSortOrder}
            onChange={(event) => setNewOptionSortOrder(event.target.value)}
            placeholder="Orden"
            className={`${INPUT_CLS} font-mono`}
            aria-label="Orden"
          />
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={newOptionActive}
              onChange={(event) => setNewOptionActive(event.target.checked)}
            />
            Activa
          </label>

          <button
            type="submit"
            disabled={
              savingNewOption ||
              !newOptionServiceId ||
              (!newOptionPackage.trim() && !newOptionPeriod.trim())
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-mcqc-petrol px-3 py-2 font-medium text-white disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            {savingNewOption ? 'Guardando...' : 'Agregar'}
          </button>
        </div>
      </form>
    </AdminSectionCard>
  );
}
