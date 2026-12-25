import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { fmtDateTime, fmtPercent } from '../lib/format';
import type { AppSettings } from '../lib/settings';
import type { NormItem, ServiceItem, UserRoleRow, VoidReasonItem } from '../lib/types';
import Modal from './Modal';
import {
  ArrowDown,
  ArrowUp,
  Ban,
  Briefcase,
  ListChecks,
  Plus,
  Power,
  Settings,
  ShieldCheck,
  Users,
  Pencil,
} from 'lucide-react';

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

export default function Admin({ settings, currentUserId, services, norms, voidReasons, onChanged }: AdminProps) {
  // Parámetros económicos
  const [rateText, setRateText] = useState(String(settings.exchangeRate));
  const [ivaText, setIvaText] = useState(fmtPercent(settings.ivaRate));
  const [paramError, setParamError] = useState<string | null>(null);
  const [paramOk, setParamOk] = useState(false);
  const [savingParams, setSavingParams] = useState(false);
  const [confirmRateModal, setConfirmRateModal] = useState<{ rate: number; ivaRate: number } | null>(null);

  useEffect(() => {
    setRateText(String(settings.exchangeRate));
    setIvaText(fmtPercent(settings.ivaRate));
  }, [settings.exchangeRate, settings.ivaRate]);

  // Catálogo de productos / servicios
  const [newService, setNewService] = useState('');
  const [newServiceCategory, setNewServiceCategory] = useState('');
  const [newServiceRequiresNorm, setNewServiceRequiresNorm] = useState(false);
  const [serviceErr, setServiceErr] = useState<string | null>(null);
  const [savingService, setSavingService] = useState(false);
  const [serviceDrafts, setServiceDrafts] = useState<Record<string, { name?: string; category?: string }>>({});

  // Normas (se eligen en ofertas, facturas y prospectos)
  const [newNorm, setNewNorm] = useState('');
  const [normErr, setNormErr] = useState<string | null>(null);
  const [savingNorm, setSavingNorm] = useState(false);

  // Motivos de anulación de facturas
  const [newVoidReason, setNewVoidReason] = useState('');
  const [voidReasonErr, setVoidReasonErr] = useState<string | null>(null);
  const [savingVoidReason, setSavingVoidReason] = useState(false);

  // Usuarios, accesos y responsables (los usuarios se crean en Supabase)
  const [users, setUsers] = useState<UserRoleRow[]>([]);
  const [nameDrafts, setNameDrafts] = useState<Record<string, string>>({});
  const [userErr, setUserErr] = useState<string | null>(null);

  const [departments, setDepartments] = useState<ContactDepartment[]>([]);
  const [departmentName, setDepartmentName] = useState('');
  const [departmentCode, setDepartmentCode] = useState('');
  const [departmentError, setDepartmentError] = useState<string | null>(null);
  const [editingDepartmentId, setEditingDepartmentId] = useState<string | null>(
    null
  );
  const [savingDepartment, setSavingDepartment] = useState(false);

  const blocked = settings.fromFallback;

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

  async function loadUsers() {
    const uRes = await supabase.from('user_roles').select('*').order('created_at', { ascending: false });
    if (!uRes.error && uRes.data) setUsers(uRes.data as UserRoleRow[]);
  }

  useEffect(() => {
    loadUsers();
    loadDepartments();
  }, []);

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

    const name = departmentName.trim();
    const code = departmentCode.trim().toLowerCase().replace(/\s+/g, '_');

    if (!name || !code) {
      setDepartmentError('Escribe el nombre y el código.');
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

  async function toggleDepartment(department: ContactDepartment) {
    setDepartmentError(null);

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

  async function commitParams(rate: number, ivaRate: number) {
    setSavingParams(true);
    const { error } = await supabase
      .from('app_settings')
      .update({ exchange_rate: rate, default_iva_rate: ivaRate })
      .eq('id', 1)
      .select('id')
      .single();
    setSavingParams(false);
    setConfirmRateModal(null);
    if (error) return setParamError('No se pudo guardar: ' + error.message);
    setParamOk(true);
    await onChanged();
  }

  async function saveParams(e: FormEvent) {
    e.preventDefault();
    setParamError(null);
    setParamOk(false);

    const rateStr = rateText.trim().replace(',', '.');
    const rate = Number(rateStr);
    if (!rateStr || !Number.isFinite(rate) || rate <= 0) return setParamError('El tipo de cambio debe ser mayor que 0.');
    if (!/^\d+(\.\d{1,4})?$/.test(rateStr)) return setParamError('Hasta 4 decimales (ej. 36.6243).');

    const ivaStr = ivaText.trim().replace(',', '.');
    const pct = Number(ivaStr);
    if (!ivaStr || !Number.isFinite(pct) || pct < 0 || pct > 100) return setParamError('El IVA debe estar entre 0 y 100.');
    if (!/^\d+(\.\d{1,2})?$/.test(ivaStr)) return setParamError('Hasta 2 decimales (ej. 15).');

    const ivaRate = Math.round(pct * 100) / 10000;
    if (Math.abs(rate - settings.exchangeRate) / settings.exchangeRate > 0.2) {
      setConfirmRateModal({ rate, ivaRate });
      return;
    }
    await commitParams(rate, ivaRate);
  }

  // Categorías en el orden en que aparecen en el catálogo (por el menor sort_order de cada una)
  const categories: string[] = [];
  [...services]
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, 'es'))
    .forEach((s) => {
      if (!categories.includes(s.category)) categories.push(s.category);
    });

  async function addService(e: FormEvent) {
    e.preventDefault();
    setServiceErr(null);
    const name = newService.trim().replace(/\s+/g, ' ');
    const category = newServiceCategory.trim().replace(/\s+/g, ' ');
    if (!name) return;
    if (!category) return setServiceErr('Elige o escribe una categoría.');
    const inCategory = services.filter((s) => s.category === category);
    const sortOrder = inCategory.length
      ? Math.max(...inCategory.map((s) => s.sort_order)) + 10
      : (services.length ? Math.max(...services.map((s) => s.sort_order)) : 0) + 100;
    setSavingService(true);
    const { error } = await supabase
      .from('service_catalog')
      .insert({ name, category, sort_order: sortOrder, requires_norm: newServiceRequiresNorm });
    setSavingService(false);
    if (error) {
      return setServiceErr(error.code === '23505' ? `Ya existe "${name}" en el catálogo.` : error.message);
    }
    setNewService('');
    setNewServiceRequiresNorm(false);
    await onChanged();
  }

  async function updateService(
    id: string,
    patch: Partial<Pick<ServiceItem, 'name' | 'category' | 'active' | 'requires_norm' | 'sort_order'>>,
  ) {
    setServiceErr(null);
    const { error } = await supabase.from('service_catalog').update(patch).eq('id', id);
    if (error) {
      setServiceErr(error.code === '23505' ? 'Ya existe un servicio con ese nombre.' : error.message);
    }
    await onChanged();
  }

  function commitServiceDraft(s: ServiceItem, field: 'name' | 'category') {
    const draft = serviceDrafts[s.id]?.[field];
    if (draft === undefined) return;
    const clean = draft.trim().replace(/\s+/g, ' ');
    setServiceDrafts((prev) => {
      const next = { ...prev, [s.id]: { ...prev[s.id] } };
      delete next[s.id][field];
      return next;
    });
    if (!clean || clean === s[field]) return;
    updateService(s.id, { [field]: clean });
  }

  async function moveService(s: ServiceItem, dir: -1 | 1) {
    const group = services
      .filter((x) => x.category === s.category)
      .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, 'es'));
    const idx = group.findIndex((x) => x.id === s.id);
    const other = group[idx + dir];
    if (!other) return;
    setServiceErr(null);
    // Se reasigna el orden de todo el grupo para evitar empates
    const base = Math.min(...group.map((x) => x.sort_order));
    const reordered = [...group];
    reordered[idx] = other;
    reordered[idx + dir] = s;
    const results = await Promise.all(
      reordered.map((x, i) => supabase.from('service_catalog').update({ sort_order: base + i * 10 }).eq('id', x.id)),
    );
    const failed = results.find((r: { error: { message: string } | null }) => r.error);
    if (failed?.error) setServiceErr(failed.error.message);
    await onChanged();
  }

  async function addNorm(e: FormEvent) {
    e.preventDefault();
    setNormErr(null);
    const name = newNorm.trim().replace(/\s+/g, ' ');
    if (!name) return;
    const sortOrder = norms.filter((n) => n.name !== 'Otra').reduce((m, n) => Math.max(m, n.sort_order), 0) + 10;
    setSavingNorm(true);
    const { error } = await supabase.from('norms').insert({ name, sort_order: Math.min(sortOrder, 98) });
    setSavingNorm(false);
    if (error) {
      return setNormErr(error.code === '23505' ? `Ya existe "${name}".` : error.message);
    }
    setNewNorm('');
    await onChanged();
  }

  async function toggleNorm(n: NormItem) {
    setNormErr(null);
    const { error } = await supabase.from('norms').update({ active: !n.active }).eq('id', n.id);
    if (error) return setNormErr(error.message);
    await onChanged();
  }

  async function addVoidReason(e: FormEvent) {
    e.preventDefault();
    setVoidReasonErr(null);
    const label = newVoidReason.trim().replace(/\s+/g, ' ');
    if (!label) return;
    setSavingVoidReason(true);
    const { error } = await supabase.from('void_reasons').insert({ label });
    setSavingVoidReason(false);
    if (error) {
      return setVoidReasonErr(error.code === '23505' ? `Ya existe "${label}".` : error.message);
    }
    setNewVoidReason('');
    await onChanged();
  }

  async function toggleVoidReason(r: VoidReasonItem) {
    setVoidReasonErr(null);
    const { error } = await supabase.from('void_reasons').update({ active: !r.active }).eq('id', r.id);
    if (error) return setVoidReasonErr(error.message);
    await onChanged();
  }

  async function updateUserRow(userId: string, patch: Partial<Pick<UserRoleRow, 'role' | 'active' | 'full_name'>>) {
    setUserErr(null);
    const { error } = await supabase.from('user_roles').update(patch).eq('user_id', userId);
    if (error) {
      setUserErr(error.code === '23505' ? 'Ya hay otro usuario con ese nombre.' : error.message);
      await loadUsers();
      return;
    }
    await loadUsers();
    await onChanged();
  }

  function commitName(u: UserRoleRow) {
    const draft = nameDrafts[u.user_id];
    if (draft === undefined) return;
    const clean = draft.trim().replace(/\s+/g, ' ');
    setNameDrafts((prev) => {
      const next = { ...prev };
      delete next[u.user_id];
      return next;
    });
    if (clean === (u.full_name ?? '')) return;
    updateUserRow(u.user_id, { full_name: clean || null });
  }

  const inputCls = 'w-full px-3 py-2 text-sm border border-slate-200 rounded-lg';
  const rateNum = Number(rateText.trim().replace(',', '.'));
  const ivaNum = Number(ivaText.trim().replace(',', '.'));
  const unchanged = rateNum === settings.exchangeRate && Math.round(ivaNum * 100) / 10000 === settings.ivaRate;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-mcqc-dark flex items-center gap-2">
          <Settings className="w-6 h-6" /> Administración
        </h1>
        <p className="text-sm text-slate-500">Parámetros económicos, catálogo de servicios y usuarios.</p>
      </div>

      {/* Parámetros económicos */}
      <form onSubmit={saveParams} className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-mcqc-dark">Parámetros económicos</h2>
          <p className="text-xs text-slate-500">Aplican a ofertas y facturas nuevas. Los registros existentes conservan sus tasas.</p>
        </div>
        {paramError && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{paramError}</div>}
        {paramOk && <div className="p-3 text-sm bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg">Parámetros guardados.</div>}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tipo de cambio (C$ por US$ 1)</label>
            <input inputMode="decimal" disabled={blocked} value={rateText} onChange={(e) => { setRateText(e.target.value); setParamOk(false); }} className={`${inputCls} font-mono`} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">IVA por defecto (%)</label>
            <input inputMode="decimal" disabled={blocked} value={ivaText} onChange={(e) => { setIvaText(e.target.value); setParamOk(false); }} className={`${inputCls} font-mono`} />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">{settings.updatedAt ? `Actualizado: ${fmtDateTime(settings.updatedAt)}` : ''}</p>
          <button type="submit" disabled={savingParams || blocked || unchanged} className="px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark disabled:opacity-50">
            {savingParams ? 'Guardando...' : 'Guardar parámetros'}
          </button>
        </div>
      </form>

      {/* Departamentos de contactos */}
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-mcqc-dark">
            <Users className="h-4 w-4" />
            Departamentos de contactos
          </h2>

          <p className="text-xs text-slate-500">
            Agrega, edita o desactiva departamentos usados en los contactos.
          </p>
        </div>

        {departmentError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {departmentError}
          </div>
        )}

        <form
          onSubmit={saveDepartment}
          className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_180px_auto]"
        >
          <input
            required
            value={departmentName}
            onChange={(event) => setDepartmentName(event.target.value)}
            placeholder="Nombre: Calidad"
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />

          <input
            required
            value={departmentCode}
            onChange={(event) => setDepartmentCode(event.target.value)}
            placeholder="Código: calidad"
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={savingDepartment}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-mcqc-petrol px-3 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              {editingDepartmentId ? (
                <Pencil className="h-4 w-4" />
              ) : (
                <Plus className="h-4 w-4" />
              )}

              {savingDepartment
                ? 'Guardando...'
                : editingDepartmentId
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
                      ? 'text-sm font-medium text-slate-800'
                      : 'text-sm font-medium text-slate-400'
                  }
                >
                  {department.name}
                </p>

                <p className="font-mono text-xs text-slate-400">
                  {department.code}
                  {!department.active && ' · Inactivo'}
                </p>
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => editDepartment(department)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs hover:bg-slate-200"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Editar
                </button>

                <button
                  type="button"
                  onClick={() => toggleDepartment(department)}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs hover:bg-slate-200"
                >
                  <Power className="h-3.5 w-3.5" />
                  {department.active ? 'Desactivar' : 'Activar'}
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

      {/* Catálogo de productos y servicios */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-mcqc-dark flex items-center gap-2">
            <Briefcase className="w-4 h-4" /> Catálogo de Productos y Servicios
          </h2>
          <p className="text-xs text-slate-500">
            Se usa para normalizar la selección en Ofertas, Prospectos y Facturación, y llega a Proyectos desde la oferta.
            Renombrar un servicio es seguro: los registros lo enlazan por identificador. Si marcas «Lleva norma», al elegirlo
            se podrán seleccionar una o varias normas.
          </p>
        </div>
        {serviceErr && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{serviceErr}</div>}

        <datalist id="service-categories">
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>

        {categories.map((category) => {
          const group = services
            .filter((s) => s.category === category)
            .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, 'es'));
          return (
            <div key={category} className="space-y-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {category} <span className="font-normal text-slate-400">({group.length})</span>
              </h3>
              <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                {group.map((s, idx) => (
                  <li key={s.id} className="p-2.5 flex flex-col xl:flex-row xl:items-center justify-between gap-2 text-sm">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <div className="flex flex-col shrink-0">
                        <button
                          type="button"
                          title="Subir"
                          aria-label={`Subir ${s.name}`}
                          disabled={idx === 0}
                          onClick={() => moveService(s, -1)}
                          className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          title="Bajar"
                          aria-label={`Bajar ${s.name}`}
                          disabled={idx === group.length - 1}
                          onClick={() => moveService(s, 1)}
                          className="p-0.5 text-slate-400 hover:text-slate-700 disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <input
                        maxLength={120}
                        aria-label="Nombre del servicio"
                        value={serviceDrafts[s.id]?.name ?? s.name}
                        onChange={(e) => setServiceDrafts((prev) => ({ ...prev, [s.id]: { ...prev[s.id], name: e.target.value } }))}
                        onBlur={() => commitServiceDraft(s, 'name')}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                        }}
                        className={`${inputCls} ${s.active ? '' : 'text-slate-400'}`}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <input
                        list="service-categories"
                        maxLength={60}
                        aria-label="Categoría"
                        title="Categoría (escribe una nueva para crearla)"
                        value={serviceDrafts[s.id]?.category ?? s.category}
                        onChange={(e) => setServiceDrafts((prev) => ({ ...prev, [s.id]: { ...prev[s.id], category: e.target.value } }))}
                        onBlur={() => commitServiceDraft(s, 'category')}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                        }}
                        className="w-40 px-2.5 py-1 text-xs border border-slate-200 rounded-lg"
                      />
                      <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={s.requires_norm}
                          onChange={(e) => updateService(s.id, { requires_norm: e.target.checked })}
                        />
                        Lleva norma
                      </label>
                      {!s.active && <span className="text-xs text-slate-400">(Inactivo)</span>}
                      <button
                        type="button"
                        onClick={() => updateService(s.id, { active: !s.active })}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-slate-100 hover:bg-slate-200 rounded-lg"
                      >
                        <Power className="w-3.5 h-3.5" /> {s.active ? 'Desactivar' : 'Activar'}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
        {services.length === 0 && (
          <p className="px-3 py-4 text-sm text-slate-500 text-center border border-slate-200 rounded-lg">Sin servicios registrados.</p>
        )}

        <form onSubmit={addService} className="flex flex-col lg:flex-row gap-2 lg:items-center pt-1">
          <input maxLength={120} placeholder="Nombre del servicio o producto..." value={newService} onChange={(e) => setNewService(e.target.value)} className={inputCls} />
          <input
            list="service-categories"
            maxLength={60}
            placeholder="Categoría..."
            value={newServiceCategory}
            onChange={(e) => setNewServiceCategory(e.target.value)}
            className={`${inputCls} lg:w-56`}
          />
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none whitespace-nowrap">
            <input type="checkbox" checked={newServiceRequiresNorm} onChange={(e) => setNewServiceRequiresNorm(e.target.checked)} />
            Lleva norma
          </label>
          <button type="submit" disabled={savingService || !newService.trim() || !newServiceCategory.trim()} className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark disabled:opacity-50 shrink-0">
            <Plus className="w-4 h-4" /> Agregar
          </button>
        </form>
      </div>

      {/* Normas */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-mcqc-dark flex items-center gap-2">
            <ListChecks className="w-4 h-4" /> Normas
          </h2>
          <p className="text-xs text-slate-500">
            Opciones del selector de normas en los servicios que «llevan norma». Los registros guardan el nombre de la norma como
            texto, por eso no se renombran ni se borran: si una ya no se usa, desactívala y deja de ofrecerse en registros nuevos.
          </p>
        </div>
        {normErr && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{normErr}</div>}
        <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
          {norms.map((n) => (
            <li key={n.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className={n.active ? 'text-slate-800' : 'text-slate-400'}>
                {n.name} {!n.active && <span className="text-xs">(Inactiva)</span>}
              </span>
              <button
                type="button"
                onClick={() => toggleNorm(n)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                <Power className="w-3.5 h-3.5" /> {n.active ? 'Desactivar' : 'Activar'}
              </button>
            </li>
          ))}
          {norms.length === 0 && <li className="px-3 py-4 text-sm text-slate-500 text-center">Sin normas registradas.</li>}
        </ul>
        <form onSubmit={addNorm} className="flex gap-2">
          <input maxLength={60} placeholder="Nueva norma (ej. ISO 22000)..." value={newNorm} onChange={(e) => setNewNorm(e.target.value)} className={inputCls} />
          <button type="submit" disabled={savingNorm || !newNorm.trim()} className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark disabled:opacity-50 shrink-0">
            <Plus className="w-4 h-4" /> Agregar
          </button>
        </form>
      </div>

      {/* Motivos de anulación de facturas */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-mcqc-dark flex items-center gap-2">
            <Ban className="w-4 h-4 text-rose-600" /> Motivos de anulación de facturas
          </h2>
          <p className="text-xs text-slate-500">Opciones predefinidas al anular una factura. La opción «Otro» siempre está disponible para casos puntuales.</p>
        </div>
        {voidReasonErr && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{voidReasonErr}</div>}
        <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
          {voidReasons.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className={r.active ? 'text-slate-800' : 'text-slate-400'}>
                {r.label} {!r.active && <span className="text-xs">(Inactivo)</span>}
              </span>
              <button
                type="button"
                onClick={() => toggleVoidReason(r)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                <Power className="w-3.5 h-3.5" /> {r.active ? 'Desactivar' : 'Activar'}
              </button>
            </li>
          ))}
          {voidReasons.length === 0 && <li className="px-3 py-4 text-sm text-slate-500 text-center">Sin motivos registrados.</li>}
        </ul>
        <form onSubmit={addVoidReason} className="flex gap-2">
          <input maxLength={120} placeholder="Nuevo motivo de anulación..." value={newVoidReason} onChange={(e) => setNewVoidReason(e.target.value)} className={inputCls} />
          <button type="submit" disabled={savingVoidReason || !newVoidReason.trim()} className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark disabled:opacity-50 shrink-0">
            <Plus className="w-4 h-4" /> Agregar
          </button>
        </form>
      </div>

      {/* Usuarios, accesos y responsables */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-mcqc-dark flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" /> Usuarios y accesos
          </h2>
          <p className="text-xs text-slate-500">
            Los usuarios se crean en Supabase (Authentication → Users). Aquí defines el nombre con que aparecen como responsables de ofertas y proyectos, su rol y su estado. Al desactivar a alguien deja de aparecer en registros nuevos.
          </p>
        </div>

        {userErr && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{userErr}</div>}

        <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
          {users.map((u) => {
            const isSelf = u.user_id === currentUserId;
            const inactive = u.active === false;
            return (
              <div key={u.user_id} className="p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-sm">
                <div className="min-w-0 flex-1 space-y-1">
                  <input
                    maxLength={60}
                    placeholder="Nombre del responsable"
                    value={nameDrafts[u.user_id] ?? u.full_name ?? ''}
                    onChange={(e) => setNameDrafts((prev) => ({ ...prev, [u.user_id]: e.target.value }))}
                    onBlur={() => commitName(u)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    }}
                    className={`${inputCls} ${inactive ? 'text-slate-400' : ''}`}
                  />
                  <p className="text-xs text-slate-500 truncate">
                    {u.email || u.user_id}
                    {isSelf && ' · tú'}
                    {inactive && ' · Inactivo'}
                  </p>
                  {!u.full_name?.trim() && (
                    <p className="text-xs text-amber-600">Sin nombre: no aparece como responsable.</p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={u.role}
                    disabled={isSelf}
                    onChange={(e) => updateUserRow(u.user_id, { role: e.target.value as 'admin' | 'user' })}
                    className="px-2.5 py-1 text-xs border border-slate-200 rounded-lg bg-white disabled:opacity-50"
                  >
                    <option value="user">Usuario</option>
                    <option value="admin">Administrador</option>
                  </select>
                  <button
                    type="button"
                    disabled={isSelf}
                    onClick={() => updateUserRow(u.user_id, { active: inactive })}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-slate-100 hover:bg-slate-200 rounded-lg disabled:opacity-50"
                  >
                    <Power className="w-3 h-3" /> {inactive ? 'Activar' : 'Desactivar'}
                  </button>
                </div>
              </div>
            );
          })}
          {users.length === 0 && <p className="p-4 text-sm text-slate-500 text-center">No hay usuarios listados.</p>}
        </div>
      </div>

      <Modal open={confirmRateModal !== null} onClose={() => setConfirmRateModal(null)} title="Confirmar cambio de tipo de cambio" maxWidth="sm">
        {confirmRateModal && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              El tipo de cambio pasará de <span className="font-mono font-semibold">C$ {settings.exchangeRate}</span> a{' '}
              <span className="font-mono font-semibold">C$ {confirmRateModal.rate}</span> (más de 20 % de diferencia). ¿Confirmas este cambio?
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmRateModal(null)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancelar</button>
              <button
                type="button"
                onClick={() => commitParams(confirmRateModal.rate, confirmRateModal.ivaRate)}
                className="px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg"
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