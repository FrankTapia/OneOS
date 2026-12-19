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
  HandCoins,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { nio, usd } from '../lib/format';
import type { AccountsReceivableTotals } from '../lib/types';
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
      className="group flex w-full cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5 text-left transition-all hover:border-mcqc-petrol/40 hover:shadow-sm"
    >
      <div className="min-w-0">
        <p className="flex items-center gap-1 text-xs font-medium text-slate-500">
          <span>{label}</span>

          <ArrowUpRight className="h-3.5 w-3.5 text-mcqc-petrol opacity-0 transition-opacity group-hover:opacity-100" />
        </p>

        <p className="mt-1.5 text-2xl font-bold tabular-nums text-mcqc-dark">
          {value}
        </p>

        {hint && <p className="mt-1 truncate text-xs text-slate-400">{hint}</p>}
      </div>

      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-mcqc-petrol transition-colors group-hover:bg-mcqc-petrol group-hover:text-white">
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

export default function Dashboard({
  activeClients,
  totalClients,
  totalContacts,
  onNavigate,
}: DashboardProps) {
  const [offers, setOffers] = useState<OfferStat[] | null>(null);
  const [prospectCount, setProspectCount] = useState<number | null>(null);
  const [osActiveCount, setOsActiveCount] = useState<number | null>(null);
  const [improvePendingCount, setImprovePendingCount] = useState<number | null>(
    null
  );

  const [accountsReceivable, setAccountsReceivable] =
    useState<AccountsReceivableTotals | null>(null);

  const [loadErr, setLoadErr] = useState(false);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      const [offRes, prosRes, osRes, impRes, arRes] = await Promise.all([
        supabase.from('offers').select('status, stage, subtotal_usd'),

        supabase
          .from('prospects')
          .select('status')
          .neq('status', 'descartado')
          .neq('status', 'calificado'),

        supabase
          .from('service_orders')
          .select('status')
          .neq('status', 'facturado'),

        supabase
          .from('improve_accounts')
          .select('payment_status')
          .eq('payment_status', 'pendiente'),

        supabase.from('accounts_receivable_totals').select('*').maybeSingle(),
      ]);

      if (cancelled) return;

      if (offRes.error) {
        setLoadErr(true);
      } else {
        setOffers(
          (offRes.data || []).map((offer: any) => ({
            status: offer.status,
            stage: offer.stage,
            subtotal_usd: Number(offer.subtotal_usd || 0),
          }))
        );
      }

      setProspectCount(prosRes.error ? null : (prosRes.data || []).length);

      setOsActiveCount(osRes.error ? null : (osRes.data || []).length);

      setImprovePendingCount(impRes.error ? null : (impRes.data || []).length);

      if (!arRes.error && arRes.data) {
        setAccountsReceivable({
          mc_balance_due: Number(arRes.data.mc_balance_due || 0),
          qc_balance_due: Number(arRes.data.qc_balance_due || 0),
          total_balance_due: Number(arRes.data.total_balance_due || 0),
          pending_invoice_count: Number(arRes.data.pending_invoice_count || 0),
          partially_paid_invoice_count: Number(
            arRes.data.partially_paid_invoice_count || 0
          ),
        });
      } else {
        setAccountsReceivable(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const sentCount = offers
    ? offers.filter((offer) => offer.status === 'enviada').length
    : null;

  const pipelineOffers = offers
    ? offers.filter(
        (offer) =>
          offer.stage === 'seguimiento' || offer.stage === 'negociacion'
      )
    : null;

  const wonOffers = offers
    ? offers.filter((offer) => offer.stage === 'aprobado')
    : null;

  const wonUsd = wonOffers
    ? wonOffers.reduce((sum, offer) => sum + offer.subtotal_usd, 0)
    : null;

  const pipelineUsd = pipelineOffers
    ? pipelineOffers.reduce((sum, offer) => sum + offer.subtotal_usd, 0)
    : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-mcqc-dark">Dashboard</h1>

        <p className="text-sm text-slate-500">
          Haz clic en cualquier indicador para ir directo al módulo.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Clientes activos"
          value={activeClients}
          hint={`de ${totalClients} registrados`}
          icon={<UserCheck className="h-5 w-5" />}
          onClick={() => onNavigate('clientes')}
        />

        <KpiCard
          label="Contactos"
          value={totalContacts}
          hint="en todos los clientes"
          icon={<Users className="h-5 w-5" />}
          onClick={() => onNavigate('contactos')}
        />

        <KpiCard
          label="Prospectos abiertos"
          value={prospectCount ?? '—'}
          hint="por calificar"
          icon={<Target className="h-5 w-5" />}
          onClick={() => onNavigate('prospectos')}
        />

        <KpiCard
          label="Ofertas enviadas"
          value={sentCount ?? '—'}
          hint={
            loadErr
              ? 'Sin datos'
              : offers
              ? `de ${offers.length} registradas`
              : 'Cargando...'
          }
          icon={<Send className="h-5 w-5" />}
          onClick={() => onNavigate('ofertas')}
        />

        <KpiCard
          label="Pipeline activo"
          value={pipelineUsd === null ? '—' : usd(pipelineUsd)}
          hint={
            pipelineOffers
              ? `${pipelineOffers.length} en seguimiento / negociación`
              : 'Cargando...'
          }
          icon={<TrendingUp className="h-5 w-5" />}
          onClick={() => onNavigate('ofertas')}
        />

        <KpiCard
          label="Ofertas ganadas"
          value={wonOffers ? wonOffers.length : '—'}
          hint={wonUsd !== null ? `${usd(wonUsd)} aprobados` : 'Cargando...'}
          icon={<Trophy className="h-5 w-5" />}
          onClick={() => onNavigate('ofertas')}
        />

        <KpiCard
          label="Proyectos en curso"
          value={osActiveCount ?? '—'}
          hint="proyectos por ejecutar o facturar"
          icon={<ClipboardList className="h-5 w-5" />}
          onClick={() => onNavigate('operaciones')}
        />

        <KpiCard
          label="Improve por cobrar"
          value={improvePendingCount ?? '—'}
          hint="licencias anuales pendientes"
          icon={<Layers className="h-5 w-5" />}
          onClick={() => onNavigate('improve')}
        />

        <KpiCard
          label="CxC MC"
          value={
            accountsReceivable ? nio(accountsReceivable.mc_balance_due) : '—'
          }
          hint={accountsReceivable ? 'saldo pendiente de MC' : 'Cargando...'}
          icon={<HandCoins className="h-5 w-5" />}
          onClick={() => onNavigate('cuentas_por_cobrar')}
        />

        <KpiCard
          label="CxC QC"
          value={
            accountsReceivable ? nio(accountsReceivable.qc_balance_due) : '—'
          }
          hint={accountsReceivable ? 'saldo pendiente de QC' : 'Cargando...'}
          icon={<HandCoins className="h-5 w-5" />}
          onClick={() => onNavigate('cuentas_por_cobrar')}
        />

        <KpiCard
          label="Total CxC"
          value={
            accountsReceivable ? nio(accountsReceivable.total_balance_due) : '—'
          }
          hint={
            accountsReceivable
              ? `${accountsReceivable.pending_invoice_count} facturas pendientes`
              : 'Cargando...'
          }
          icon={<HandCoins className="h-5 w-5" />}
          onClick={() => onNavigate('cuentas_por_cobrar')}
        />

        <KpiCard
          label="Pagos parciales"
          value={
            accountsReceivable
              ? accountsReceivable.partially_paid_invoice_count
              : '—'
          }
          hint="facturas con saldo pendiente"
          icon={<HandCoins className="h-5 w-5" />}
          onClick={() => onNavigate('cuentas_por_cobrar')}
        />
      </div>
    </div>
  );
}
