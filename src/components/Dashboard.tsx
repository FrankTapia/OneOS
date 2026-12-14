import { useEffect, useState, type ReactNode } from 'react';
import { Send, Trophy, TrendingUp, UserCheck, Users } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface KpiCardProps {
  label: string;
  value: number | string;
  hint?: string;
  icon: ReactNode;
}

function KpiCard({ label, value, hint, icon }: KpiCardProps) {
  return (
    <div className="bg-white p-5 rounded-xl border shadow-sm flex items-start justify-between gap-3">
      <div>
        <p className="text-sm text-slate-500">{label}</p>
        <p className="text-3xl font-bold text-mcqc-dark mt-1">{value}</p>
        {hint && <p className="text-xs text-slate-400 mt-1">{hint}</p>}
      </div>
      <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
        {icon}
      </div>
    </div>
  );
}

interface OfferStat {
  status: string;
  stage: string;
  subtotal_usd: number;
}

const nf = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

interface DashboardProps {
  activeClients: number;
  totalClients: number;
  totalContacts: number;
}

export default function Dashboard({ activeClients, totalClients, totalContacts }: DashboardProps) {
  const [offers, setOffers] = useState<OfferStat[] | null>(null);
  const [offersError, setOffersError] = useState(false);

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.from('offers').select('status, stage, subtotal_usd');
      if (error) {
        setOffersError(true);
        return;
      }
      setOffers((data || []).map((o) => ({ status: o.status, stage: o.stage, subtotal_usd: Number(o.subtotal_usd) })));
    })();
  }, []);

  const sentCount = offers ? offers.filter((o) => o.status === 'enviada').length : null;
  // Pipeline = suma en US$ de las ofertas en etapa seguimiento + negociación
  const pipelineOffers = offers ? offers.filter((o) => o.stage === 'seguimiento' || o.stage === 'negociacion') : null;
  // Ofertas ganadas = las que están en etapa «aprobado»
  const wonOffers = offers ? offers.filter((o) => o.stage === 'aprobado') : null;
  const wonUsd = wonOffers ? wonOffers.reduce((sum, o) => sum + o.subtotal_usd, 0) : null;
  const pipelineUsd = pipelineOffers ? pipelineOffers.reduce((sum, o) => sum + o.subtotal_usd, 0) : null;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-mcqc-dark">Dashboard</h2>
        <p className="text-sm text-slate-500">Resumen general</p>
      </div>

      {/* Para agregar un KPI nuevo: añade otra <KpiCard /> aquí dentro. */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <KpiCard
          label="Clientes activos"
          value={activeClients}
          hint={`de ${totalClients} clientes registrados`}
          icon={<UserCheck className="w-5 h-5" />}
        />
        <KpiCard
          label="Contactos"
          value={totalContacts}
          hint="en todos los clientes"
          icon={<Users className="w-5 h-5" />}
        />
        <KpiCard
          label="Ofertas enviadas"
          value={sentCount ?? '—'}
          hint={offersError ? 'No se pudieron cargar las ofertas' : offers ? `de ${offers.length} ofertas registradas` : 'Cargando...'}
          icon={<Send className="w-5 h-5" />}
        />
        <KpiCard
          label="Ofertas ganadas"
          value={wonOffers ? wonOffers.length : '—'}
          hint={
            offersError
              ? 'No se pudieron cargar las ofertas'
              : wonUsd !== null
                ? `US$ ${nf.format(wonUsd)} en ofertas aprobadas`
                : 'Cargando...'
          }
          icon={<Trophy className="w-5 h-5" />}
        />
        <KpiCard
          label="Pipeline"
          value={pipelineUsd === null ? '—' : `US$ ${nf.format(pipelineUsd)}`}
          hint={
            offersError
              ? 'No se pudieron cargar las ofertas'
              : pipelineOffers
                ? `${pipelineOffers.length} oferta${pipelineOffers.length === 1 ? '' : 's'} en seguimiento y negociación`
                : 'Cargando...'
          }
          icon={<TrendingUp className="w-5 h-5" />}
        />
      </div>
    </div>
  );
}