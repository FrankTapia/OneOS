import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { fmtDateTime, fmtPercent } from '../lib/format';
import type { AppSettings, OfferOwner } from '../lib/settings';
import type { ServiceItem, UserRoleRow, VoidReasonItem } from '../lib/types';
import Modal from './Modal';
import { Ban, Briefcase, Plus, Power, Settings, ShieldCheck, UserPlus } from 'lucide-react';

interface AdminProps {
  settings: AppSettings;
  owners: OfferOwner[];
  services: ServiceItem[];
  voidReasons: VoidReasonItem[];
  onChanged: () => void | Promise<void>;
}

export default function Admin({ settings, owners, services, voidReasons, onChanged }: AdminProps) {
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
  const [serviceErr, setServiceErr] = useState<string | null>(null);
  const [savingService, setSavingService] = useState(false);

  // Responsables de ofertas y proyectos
  const [newOwner, setNewOwner] = useState('');
  const [ownerError, setOwnerError] = useState<string | null>(null);
  const [savingOwner, setSavingOwner] = useState(false);

  // Motivos de anulación de facturas
  const [newVoidReason, setNewVoidReason] = useState('');
  const [voidReasonErr, setVoidReasonErr] = useState<string | null>(null);
  const [savingVoidReason, setSavingVoidReason] = useState(false);

  // Usuarios y accesos
  const [users, setUsers] = useState<UserRoleRow[]>([]);
  const [userModal, setUserModal] = useState(false);
  const [uEmail, setUEmail] = useState('');
  const [uPassword, setUPassword] = useState('');
  const [uRole, setURole] = useState<'admin' | 'user'>('user');
  const [userErr, setUserErr] = useState<string | null>(null);
  const [savingUser, setSavingUser] = useState(false);

  const blocked = settings.fromFallback;

  async function loadUsers() {
    const uRes = await supabase.from('user_roles').select('*').order('created_at', { ascending: false });
    if (!uRes.error && uRes.data) setUsers(uRes.data as UserRoleRow[]);
  }

  useEffect(() => {
    loadUsers();
  }, []);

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

  async function addService(e: FormEvent) {
    e.preventDefault();
    setServiceErr(null);
    const name = newService.trim().replace(/\s+/g, ' ');
    if (!name) return;
    setSavingService(true);
    const { error } = await supabase.from('service_catalog').insert({ name });
    setSavingService(false);
    if (error) {
      return setServiceErr(error.code === '23505' ? `Ya existe "${name}" en el catálogo.` : error.message);
    }
    setNewService('');
    await onChanged();
  }

  async function toggleService(s: ServiceItem) {
    setServiceErr(null);
    const { error } = await supabase.from('service_catalog').update({ active: !s.active }).eq('id', s.id);
    if (error) return setServiceErr(error.message);
    await onChanged();
  }

  async function addOwner(e: FormEvent) {
    e.preventDefault();
    setOwnerError(null);
    const name = newOwner.trim().replace(/\s+/g, ' ');
    if (!name) return;
    setSavingOwner(true);
    const { error } = await supabase.from('offer_owners').insert({ name });
    setSavingOwner(false);
    if (error) {
      return setOwnerError(error.code === '23505' ? `Ya existe "${name}".` : error.message);
    }
    setNewOwner('');
    await onChanged();
  }

  async function toggleOwner(o: OfferOwner) {
    setOwnerError(null);
    const { error } = await supabase.from('offer_owners').update({ active: !o.active }).eq('id', o.id);
    if (error) return setOwnerError(error.message);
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

  async function createUser(e: FormEvent) {
    e.preventDefault();
    setUserErr(null);
    const email = uEmail.trim().toLowerCase();
    if (!email || uPassword.length < 6) {
      return setUserErr('Escribe un correo válido y contraseña de al menos 6 caracteres.');
    }
    setSavingUser(true);
    const { data, error } = await supabase.functions.invoke('admin-users', {
      body: { email, password: uPassword, role: uRole },
    });
    setSavingUser(false);
    if (error || data?.error) {
      return setUserErr(error?.message || data?.error || 'No se pudo crear el usuario.');
    }
    setUserModal(false);
    setUEmail('');
    setUPassword('');
    setURole('user');
    await loadUsers();
  }

  async function updateUserRow(userId: string, patch: Partial<UserRoleRow>) {
    setUserErr(null);
    const { error } = await supabase.from('user_roles').update(patch).eq('user_id', userId);
    if (error) setUserErr(error.message);
    else await loadUsers();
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
        <p className="text-sm text-slate-500">Parámetros económicos, catálogo de servicios, responsables y usuarios.</p>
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

      {/* Catálogo de productos y servicios */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-mcqc-dark flex items-center gap-2">
            <Briefcase className="w-4 h-4" /> Catálogo de Productos y Servicios
          </h2>
          <p className="text-xs text-slate-500">Se usa para normalizar la selección en Ofertas, Prospectos y Facturación.</p>
        </div>
        {serviceErr && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{serviceErr}</div>}
        <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
          {services.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
              <span className={s.active ? 'text-slate-800' : 'text-slate-400'}>
                {s.name} {!s.active && <span className="text-xs">(Inactivo)</span>}
              </span>
              <button
                type="button"
                onClick={() => toggleService(s)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                <Power className="w-3.5 h-3.5" /> {s.active ? 'Desactivar' : 'Activar'}
              </button>
            </li>
          ))}
          {services.length === 0 && <li className="px-3 py-4 text-sm text-slate-500 text-center">Sin servicios registrados.</li>}
        </ul>
        <form onSubmit={addService} className="flex gap-2">
          <input maxLength={120} placeholder="Nombre del servicio o producto..." value={newService} onChange={(e) => setNewService(e.target.value)} className={inputCls} />
          <button type="submit" disabled={savingService || !newService.trim()} className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark disabled:opacity-50 shrink-0">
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

      {/* Responsables de ofertas y proyectos */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-mcqc-dark">Responsables de ofertas y proyectos</h2>
          <p className="text-xs text-slate-500">Al desactivar a alguien deja de aparecer en registros nuevos.</p>
        </div>
        {ownerError && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{ownerError}</div>}
        <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
          {owners.map((o) => (
            <li key={o.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className={o.active ? 'text-slate-800' : 'text-slate-400'}>
                {o.name} {!o.active && <span className="text-xs">(Inactivo)</span>}
              </span>
              <button type="button" onClick={() => toggleOwner(o)} className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-slate-100 hover:bg-slate-200 rounded-lg">
                <Power className="w-3.5 h-3.5" /> {o.active ? 'Desactivar' : 'Activar'}
              </button>
            </li>
          ))}
        </ul>
        <form onSubmit={addOwner} className="flex gap-2">
          <input maxLength={60} placeholder="Nombre del nuevo responsable" value={newOwner} onChange={(e) => setNewOwner(e.target.value)} className={inputCls} />
          <button type="submit" disabled={savingOwner || !newOwner.trim()} className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark disabled:opacity-50 shrink-0">
            <Plus className="w-4 h-4" /> Agregar
          </button>
        </form>
      </div>

      {/* Usuarios y accesos */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-mcqc-dark flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" /> Usuarios y accesos
            </h2>
            <p className="text-xs text-slate-500">Crea usuarios y gestiona su rol o estado de acceso.</p>
          </div>
          <button
            type="button"
            onClick={() => { setUserErr(null); setUserModal(true); }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark"
          >
            <UserPlus className="w-4 h-4" /> Crear usuario
          </button>
        </div>

        {userErr && !userModal && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{userErr}</div>}

        <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
          {users.map((u) => (
            <div key={u.user_id} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
              <div className="min-w-0">
                <p className={`font-medium truncate ${u.active === false ? 'text-slate-400' : 'text-mcqc-dark'}`}>
                  {u.email || u.user_id}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={u.role}
                  onChange={(e) => updateUserRow(u.user_id, { role: e.target.value as 'admin' | 'user' })}
                  className="px-2.5 py-1 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="user">Usuario</option>
                  <option value="admin">Administrador</option>
                </select>
                <button
                  type="button"
                  onClick={() => updateUserRow(u.user_id, { active: u.active === false })}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  <Power className="w-3 h-3" /> {u.active === false ? 'Activar' : 'Desactivar'}
                </button>
              </div>
            </div>
          ))}
          {users.length === 0 && <p className="p-4 text-sm text-slate-500 text-center">No hay usuarios listados.</p>}
        </div>
      </div>

      <Modal open={userModal} onClose={() => setUserModal(false)} title="Crear nuevo usuario">
        <form onSubmit={createUser} className="space-y-3">
          {userErr && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{userErr}</div>}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Correo electrónico *</label>
            <input required type="email" value={uEmail} onChange={(e) => setUEmail(e.target.value)} placeholder="nombre@multiconsultores.com" className={inputCls} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Contraseña inicial * (mínimo 6 caracteres)</label>
            <input required type="password" minLength={6} value={uPassword} onChange={(e) => setUPassword(e.target.value)} className={inputCls} />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Rol</label>
            <select value={uRole} onChange={(e) => setURole(e.target.value as 'admin' | 'user')} className={`${inputCls} bg-white`}>
              <option value="user">Usuario</option>
              <option value="admin">Administrador</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setUserModal(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancelar</button>
            <button type="submit" disabled={savingUser} className="px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg disabled:opacity-60">
              {savingUser ? 'Creando...' : 'Crear usuario'}
            </button>
          </div>
        </form>
      </Modal>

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
