import { useEffect, useState, type ReactNode } from 'react';
import {
  Send,
  Trophy,
  TrendingUp,
  UserCheck,
  Users,
  Target,
  ClipboardList,
  Layers,
  ArrowUpRight,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { usd } from '../lib/format';
import type { ModuleId } from './Sidebar';

interface KpiCardProps {
  label: string;
  value: number | string;
  hint?: string;
  icon: ReactNode;
  onClick: () => void;
}

function KpiCard({ label, value, hint, icon, onClick }: KpiCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group text-left bg-white p-5 rounded-xl border border-slate-200 hover:border-mcqc-petrol/40 hover:shadow-sm transition-all flex items-start justify-between gap-3 w-full cursor-pointer"
    >
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500 flex items-center gap-1">
          <span>{label}</span>
          <ArrowUpRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 text-mcqc-petrol transition-opacity" />
        </p>
        <p className="text-2xl font-bold text-mcqc-dark mt-1.5 tabular-nums">{value}</p>
        {hint && <p className="text-xs text-slate-400 mt-1 truncate">{hint}</p>}
      </div>
      <div className="w-10 h-10 rounded-lg bg-slate-100 text-mcqc-petrol group-hover:bg-mcqc-petrol group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
        {icon}
      </div>
    </button>
  );
}

interface OfferStat {
  status: string;
  stage: string;
  subtotal_usd: number;
}

interface DashboardProps {
  activeClients: number;
  totalClients: number;
  totalContacts: number;
  onNavigate: (module: ModuleId) => void;
}

export default function Dashboard({ activeClients, totalClients, totalContacts, onNavigate }: DashboardProps) {
  const [offers, setOffers] = useState<OfferStat[] | null>(null);
  const [prospectCount, setProspectCount] = useState<number | null>(null);
  const [osActiveCount, setOsActiveCount] = useState<number | null>(null);
  const [improvePendingCount, setImprovePendingCount] = useState<number | null>(null);
  const [loadErr, setLoadErr] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [offRes, prosRes, osRes, impRes] = await Promise.all([
        supabase.from('offers').select('status, stage, subtotal_usd'),
        supabase.from('prospects').select('status').neq('status', 'descartado').neq('status', 'calificado'),
        supabase.from('service_orders').select('status').neq('status', 'facturado'),
        supabase.from('improve_accounts').select('payment_status').eq('payment_status', 'pendiente'),
      ]);
      if (cancelled) return;
      if (offRes.error) setLoadErr(true);
      else {
        setOffers(
          (offRes.data || []).map((o: any) => ({
            status: o.status,
            stage: o.stage,
            subtotal_usd: Number(o.subtotal_usd),
          }))
        );
      }
      setProspectCount(prosRes.error ? null : (prosRes.data || []).length);
      setOsActiveCount(osRes.error ? null : (osRes.data || []).length);
      setImprovePendingCount(impRes.error ? null : (impRes.data || []).length);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const sentCount = offers ? offers.filter((o) => o.status === 'enviada').length : null;
  const pipelineOffers = offers ? offers.filter((o) => o.stage === 'seguimiento' || o.stage === 'negociacion') : null;
  const wonOffers = offers ? offers.filter((o) => o.stage === 'aprobado') : null;
  const wonUsd = wonOffers ? wonOffers.reduce((sum, o) => sum + o.subtotal_usd, 0) : null;
  const pipelineUsd = pipelineOffers ? pipelineOffers.reduce((sum, o) => sum + o.subtotal_usd, 0) : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-mcqc-dark">Dashboard</h1>
        <p className="text-sm text-slate-500">Haz clic en cualquier indicador para ir directo al módulo.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Clientes activos"
          value={activeClients}
          hint={`de ${totalClients} registrados`}
          icon={<UserCheck className="w-5 h-5" />}
          onClick={() => onNavigate('clientes')}
        />
        <KpiCard
          label="Contactos"
          value={totalContacts}
          hint="en todos los clientes"
          icon={<Users className="w-5 h-5" />}
          onClick={() => onNavigate('contactos')}
        />
        <KpiCard
          label="Prospectos abiertos"
          value={prospectCount ?? '—'}
          hint="por calificar"
          icon={<Target className="w-5 h-5" />}
          onClick={() => onNavigate('prospectos')}
        />
        <KpiCard
          label="Ofertas enviadas"
          value={sentCount ?? '—'}
          hint={loadErr ? 'Sin datos' : offers ? `de ${offers.length} registradas` : 'Cargando...'}
          icon={<Send className="w-5 h-5" />}
          onClick={() => onNavigate('ofertas')}
        />
        <KpiCard
          label="Pipeline activo"
          value={pipelineUsd === null ? '—' : usd(pipelineUsd)}
          hint={pipelineOffers ? `${pipelineOffers.length} en seguimiento / negociación` : 'Cargando...'}
          icon={<TrendingUp className="w-5 h-5" />}
          onClick={() => onNavigate('ofertas')}
        />
        <KpiCard
          label="Ofertas ganadas"
          value={wonOffers ? wonOffers.length : '—'}
          hint={wonUsd !== null ? `${usd(wonUsd)} aprobados` : 'Cargando...'}
          icon={<Trophy className="w-5 h-5" />}
          onClick={() => onNavigate('ofertas')}
        />
        <KpiCard
          label="Proyectos en curso"
          value={osActiveCount ?? '—'}
          hint="proyectos por ejecutar o facturar"
          icon={<ClipboardList className="w-5 h-5" />}
          onClick={() => onNavigate('operaciones')}
        />
        <KpiCard
          label="Improve por cobrar"
          value={improvePendingCount ?? '—'}
          hint="licencias anuales pendientes"
          icon={<Layers className="w-5 h-5" />}
          onClick={() => onNavigate('improve')}
        />
      </div>
    </div>
  );
}
