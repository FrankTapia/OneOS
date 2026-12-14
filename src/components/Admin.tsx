import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { fmtDateTime, fmtPercent } from '../lib/format';
import type { AppSettings, OfferOwner } from '../lib/settings';
import { Settings, Plus, Users, ShieldCheck, Building2, FolderOpen, ListChecks, Power } from 'lucide-react';

interface AdminProps {
  settings: AppSettings;
  owners: OfferOwner[];
  userEmail: string;
  onChanged: () => void | Promise<void>; // la app vuelve a leer la configuración y los responsables
}

// Ideas y módulos futuros (solo informativo, todavía no hacen nada).
const ROADMAP: { icon: typeof Users; title: string; text: string }[] = [
  {
    icon: Building2,
    title: 'Datos y documentos de MC y QC',
    text: 'Razón social, RUC y datos de referencia de MultiConsultores y Qualitas Certification. Al hacer clic en MC o QC, los usuarios abren los archivos legales: RUC, cédula del representante legal, solvencia fiscal, etc.',
  },
  {
    icon: FolderOpen,
    title: 'Expediente del personal',
    text: 'Cédula, contrato y control de vacaciones de cada colaborador.',
  },
  {
    icon: ListChecks,
    title: 'Catálogos editables',
    text: 'Departamentos de contacto (Contabilidad, RRHH, etc.) y prefijos de códigos (como OTF_ para ofertas).',
  },
];

export default function Admin({ settings, owners, userEmail, onChanged }: AdminProps) {
  // ---- Parámetros económicos ----
  const [rateText, setRateText] = useState(String(settings.exchangeRate));
  const [ivaText, setIvaText] = useState(fmtPercent(settings.ivaRate));
  const [paramError, setParamError] = useState<string | null>(null);
  const [paramOk, setParamOk] = useState(false);
  const [savingParams, setSavingParams] = useState(false);

  // Si la configuración se vuelve a leer, los campos muestran lo guardado.
  useEffect(() => {
    setRateText(String(settings.exchangeRate));
    setIvaText(fmtPercent(settings.ivaRate));
  }, [settings.exchangeRate, settings.ivaRate]);

  // ---- Responsables ----
  const [newOwner, setNewOwner] = useState('');
  const [ownerError, setOwnerError] = useState<string | null>(null);
  const [savingOwner, setSavingOwner] = useState(false);

  const blocked = settings.fromFallback; // no se pudo leer la configuración: no se edita a ciegas

  async function saveParams(e: FormEvent) {
    e.preventDefault();
    setParamError(null);
    setParamOk(false);

    const rateStr = rateText.trim().replace(',', '.');
    const rate = Number(rateStr);
    if (!rateStr || !Number.isFinite(rate) || rate <= 0) {
      return setParamError('El tipo de cambio debe ser un número mayor que 0.');
    }
    if (!/^\d+(\.\d{1,4})?$/.test(rateStr)) {
      return setParamError('El tipo de cambio admite hasta 4 decimales (ejemplo: 36.6243).');
    }

    const ivaStr = ivaText.trim().replace(',', '.');
    const pct = Number(ivaStr);
    if (!ivaStr || !Number.isFinite(pct) || pct < 0 || pct > 100) {
      return setParamError('El IVA debe ser un porcentaje entre 0 y 100.');
    }
    if (!/^\d+(\.\d{1,2})?$/.test(ivaStr)) {
      return setParamError('El IVA admite hasta 2 decimales (ejemplo: 15 o 15.5).');
    }
    const ivaRate = Math.round(pct * 100) / 10000;

    // Evita un error de dedo grande (por ejemplo 366.243 en vez de 36.6243)
    if (Math.abs(rate - settings.exchangeRate) / settings.exchangeRate > 0.2) {
      const ok = window.confirm(
        `El tipo de cambio cambia de C$ ${settings.exchangeRate} a C$ ${rate}, más de un 20 %. ¿Es correcto?`
      );
      if (!ok) return;
    }

    setSavingParams(true);
    const { error } = await supabase
      .from('app_settings')
      .update({ exchange_rate: rate, default_iva_rate: ivaRate })
      .eq('id', 1)
      .select('id')
      .single();
    setSavingParams(false);

    if (error) {
      return setParamError('No se pudo guardar. Verifica que tu usuario sea administrador. (' + error.message + ')');
    }
    setParamOk(true);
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
      return setOwnerError(
        error.code === '23505' ? `Ya existe un responsable llamado "${name}" (puede estar inactivo).` : error.message
      );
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

  const input = 'w-full px-3 py-2 text-sm border rounded-lg';
  const rateNum = Number(rateText.trim().replace(',', '.'));
  const ivaNum = Number(ivaText.trim().replace(',', '.'));
  const unchanged =
    rateNum === settings.exchangeRate && Math.round(ivaNum * 100) / 10000 === settings.ivaRate;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-mcqc-dark flex items-center gap-2">
          <Settings className="w-6 h-6" /> Administración
        </h1>
        <p className="text-sm text-slate-500">Parámetros generales de MCQC One. Solo los administradores entran aquí.</p>
      </div>

      {blocked && (
        <div className="p-3 text-sm bg-amber-50 text-amber-800 border border-amber-200 rounded-lg">
          No se pudo leer la configuración de la base de datos, por eso la edición está desactivada. Recarga la página; si
          sigue igual, revisa tu conexión.
        </div>
      )}

      {/* Parámetros económicos */}
      <form onSubmit={saveParams} className="bg-white rounded-xl border shadow-sm p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-mcqc-dark">Parámetros económicos</h2>
          <p className="text-xs text-slate-500">
            Se aplican solo a ofertas y facturas nuevas. Cada oferta o factura ya creada conserva su propio tipo de cambio
            (y la factura, su propio IVA).
          </p>
        </div>

        {paramError && (
          <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{paramError}</div>
        )}
        {paramOk && (
          <div className="p-3 text-sm bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg">
            Parámetros guardados.
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tipo de cambio (C$ por US$ 1)</label>
            <input
              inputMode="decimal"
              disabled={blocked}
              value={rateText}
              onChange={(e) => { setRateText(e.target.value); setParamOk(false); }}
              className={`${input} font-mono`}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">IVA por defecto (%)</label>
            <input
              inputMode="decimal"
              disabled={blocked}
              value={ivaText}
              onChange={(e) => { setIvaText(e.target.value); setParamOk(false); }}
              className={`${input} font-mono`}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">
            {settings.updatedAt ? `Última actualización: ${fmtDateTime(settings.updatedAt)}` : 'Sin fecha de actualización'}
          </p>
          <button
            type="submit"
            disabled={savingParams || blocked || unchanged}
            className="px-4 py-2 text-sm bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark disabled:opacity-50"
          >
            {savingParams ? 'Guardando...' : 'Guardar parámetros'}
          </button>
        </div>
      </form>

      {/* Responsables de ofertas */}
      <div className="bg-white rounded-xl border shadow-sm p-5 space-y-4">
        <div>
          <h2 className="text-base font-bold text-mcqc-dark">Responsables de ofertas</h2>
          <p className="text-xs text-slate-500">
            Las personas que aparecen al asignar una oferta. Al desactivar a alguien deja de salir en las ofertas nuevas,
            pero sus ofertas anteriores lo siguen mostrando.
          </p>
        </div>

        {ownerError && (
          <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{ownerError}</div>
        )}

        <ul className="divide-y border rounded-lg">
          {owners.map((o) => (
            <li key={o.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
              <span className={o.active ? 'text-slate-800' : 'text-slate-400'}>
                {o.name}
                {!o.active && <span className="ml-2 text-[11px] bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full">Inactivo</span>}
              </span>
              <button
                type="button"
                disabled={blocked}
                onClick={() => toggleOwner(o)}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-slate-100 hover:bg-slate-200 rounded-lg disabled:opacity-50"
              >
                <Power className="w-3.5 h-3.5" /> {o.active ? 'Desactivar' : 'Activar'}
              </button>
            </li>
          ))}
          {owners.length === 0 && <li className="px-3 py-4 text-sm text-slate-500 text-center">Aún no hay responsables.</li>}
        </ul>

        <form onSubmit={addOwner} className="flex gap-2">
          <input
            disabled={blocked}
            maxLength={60}
            placeholder="Nombre del nuevo responsable"
            value={newOwner}
            onChange={(e) => setNewOwner(e.target.value)}
            className={input}
          />
          <button
            type="submit"
            disabled={savingOwner || blocked || !newOwner.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark disabled:opacity-50 shrink-0"
          >
            <Plus className="w-4 h-4" /> Agregar
          </button>
        </form>
      </div>

      {/* Usuarios y accesos (borrador) */}
      <div className="bg-white rounded-xl border border-dashed shadow-sm p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-mcqc-dark flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" /> Usuarios y accesos
          </h2>
          <span className="text-[11px] bg-amber-50 text-amber-700 px-2 py-0.5 rounded-full">Borrador</span>
        </div>
        <p className="text-xs text-slate-500">
          Por ahora existe un solo usuario maestro. Más adelante: invitar usuarios, activar o desactivar accesos, y roles
          (Administrador: entra a Administración; Usuario: solo Clientes, Contactos, Ofertas, Certificados y Facturación).
        </p>
        <div className="flex items-center justify-between border rounded-lg px-3 py-2 text-sm bg-slate-50">
          <span>{userEmail}</span>
          <span className="text-[11px] bg-teal-50 text-teal-700 px-2 py-0.5 rounded-full">Administrador</span>
        </div>
      </div>

      {/* Hoja de ruta */}
      <div className="bg-white rounded-xl border border-dashed shadow-sm p-5 space-y-3">
        <h2 className="text-base font-bold text-mcqc-dark">Próximamente</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {ROADMAP.map(({ icon: Icon, title, text }) => (
            <div key={title} className="rounded-lg border bg-slate-50 p-3 space-y-1">
              <p className="text-sm font-semibold text-mcqc-dark flex items-center gap-1.5">
                <Icon className="w-4 h-4" /> {title}
              </p>
              <p className="text-xs text-slate-500">{text}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
