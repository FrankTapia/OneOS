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
  DollarSign,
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

function KpiCard({
  label,
  value,
  hint,
  icon,
  onClick,
}: KpiCardProps) {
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

        {hint && (
          <p className="mt-1 whitespace-pre-line text-xs text-slate-400">
            {hint}
          </p>
        )}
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

interface InvoiceRow {
  id: string;
  company: 'MC' | 'QC';
  invoice_date: string;
  subtotal_usd: number;
  exchange_rate: number;
  status: string;
}

interface PaymentSummaryRow {
  invoice_id: string;
  balance_due: number;
  payment_status: string;
}

interface DashboardProps {
  activeClients: number;
  totalClients: number;
  totalContacts: number;
  onNavigate: (module: ModuleId) => void;
}

const ANNUAL_GOAL_USD = 75000;

type BillingPeriod =
  | 'year'
  | 'current_month'
  | 'current_quarter'
  | 'month'
  | 'range';

function isInvoiceInPeriod(
  date: string,
  period: BillingPeriod,
  month: string,
  from: string,
  to: string
): boolean {
  if (period === 'year') {
    return date.startsWith(String(new Date().getFullYear()));
  }

  if (period === 'current_month') {
    return date.slice(0, 7) === new Date().toISOString().slice(0, 7);
  }

  if (period === 'current_quarter') {
    const now = new Date();
    const year = now.getFullYear();
    const quarterStart = Math.floor(now.getMonth() / 3) * 3 + 1;
    const start = `${year}-${String(quarterStart).padStart(2, '0')}`;
    const end = `${year}-${String(quarterStart + 2).padStart(2, '0')}`;

    return date.slice(0, 7) >= start && date.slice(0, 7) <= end;
  }

  if (period === 'month') {
    return Boolean(month) && date.startsWith(month);
  }

  if (period === 'range') {
    return Boolean(from && to && date >= from && date <= to);
  }

  return true;
}

function percent(value: number, goal: number): string {
  if (goal <= 0) return '0%';

  return `${Math.round((value / goal) * 100)}%`;
}

export default function Dashboard({
  activeClients,
  totalClients,
  totalContacts,
  onNavigate,
}: DashboardProps) {
  const [offers, setOffers] = useState<OfferStat[] | null>(null);
  const [prospectCount, setProspectCount] =
    useState<number | null>(null);
  const [osActiveCount, setOsActiveCount] =
    useState<number | null>(null);
  const [improvePendingCount, setImprovePendingCount] =
    useState<number | null>(null);

  const [invoices, setInvoices] = useState<InvoiceRow[]>([]);
  const [paymentSummary, setPaymentSummary] =
    useState<PaymentSummaryRow[]>([]);

  const [loadErr, setLoadErr] = useState(false);

  const [billingPeriod, setBillingPeriod] =
    useState<BillingPeriod>('year');

  const [billingMonth, setBillingMonth] = useState('');
  const [billingFrom, setBillingFrom] = useState('');
  const [billingTo, setBillingTo] = useState('');

  useEffect(() => {
    let cancelled = false;

    async function loadDashboard() {
      const [
        offersResult,
        prospectsResult,
        operationsResult,
        improveResult,
        invoicesResult,
        paymentsResult,
      ] = await Promise.all([
        supabase
          .from('offers')
          .select('status, stage, subtotal_usd'),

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

        supabase
          .from('invoices')
          .select(
            'id, company, invoice_date, subtotal_usd, exchange_rate, status'
          ),

        supabase
          .from('invoice_payment_summary')
          .select('invoice_id, balance_due, payment_status'),
      ]);

      if (cancelled) return;

      if (offersResult.error) {
        setLoadErr(true);
      } else {
        setOffers(
          (offersResult.data || []).map((offer: any) => ({
            status: offer.status,
            stage: offer.stage,
            subtotal_usd: Number(offer.subtotal_usd || 0),
          }))
        );
      }

      setProspectCount(
        prospectsResult.error
          ? null
          : (prospectsResult.data || []).length
      );

      setOsActiveCount(
        operationsResult.error
          ? null
          : (operationsResult.data || []).length
      );

      setImprovePendingCount(
        improveResult.error
          ? null
          : (improveResult.data || []).length
      );

      if (invoicesResult.error) {
        setLoadErr(true);
        setInvoices([]);
      } else {
        setInvoices(
          (invoicesResult.data || []).map((invoice: any) => ({
            id: invoice.id,
            company: invoice.company,
            invoice_date: invoice.invoice_date,
            subtotal_usd: Number(invoice.subtotal_usd || 0),
            exchange_rate: Number(
              invoice.exchange_rate || 0
            ),
            status: invoice.status,
          }))
        );
      }

      if (paymentsResult.error) {
        setLoadErr(true);
        setPaymentSummary([]);
      } else {
        setPaymentSummary(
          (paymentsResult.data || []).map((row: any) => ({
            invoice_id: row.invoice_id,
            balance_due: Number(row.balance_due || 0),
            payment_status: row.payment_status,
          }))
        );
      }
    }

    void loadDashboard();

    return () => {
      cancelled = true;
    };
  }, []);

  const billingInvoices = invoices.filter(
    (invoice) =>
      invoice.status === 'emitida' &&
      isInvoiceInPeriod(
        invoice.invoice_date,
        billingPeriod,
        billingMonth,
        billingFrom,
        billingTo
      )
  );

  const billingMc = billingInvoices
    .filter((invoice) => invoice.company === 'MC')
    .reduce((sum, invoice) => sum + invoice.subtotal_usd, 0);

  const billingQc = billingInvoices
    .filter((invoice) => invoice.company === 'QC')
    .reduce((sum, invoice) => sum + invoice.subtotal_usd, 0);

  const billingTotal = billingMc + billingQc;
  const totalBillingGoal = ANNUAL_GOAL_USD * 2;

  const paymentByInvoice = new Map(
    paymentSummary.map((row) => [
      row.invoice_id,
      row,
    ])
  );

  const receivableByCompany = (
    company: 'MC' | 'QC'
  ) =>
    invoices
      .filter((invoice) => {
        const payment = paymentByInvoice.get(invoice.id);

        return (
          invoice.company === company &&
          invoice.status === 'emitida' &&
          payment &&
          payment.balance_due > 0 &&
          payment.payment_status !== 'anulada'
        );
      })
      .reduce((sum, invoice) => {
        const payment = paymentByInvoice.get(invoice.id);

        if (!payment || invoice.exchange_rate <= 0) {
          return sum;
        }

        return (
          sum +
          payment.balance_due / invoice.exchange_rate
        );
      }, 0);

  const cxcMcUsd = receivableByCompany('MC');
  const cxcQcUsd = receivableByCompany('QC');
  const totalCxcUsd = cxcMcUsd + cxcQcUsd;

  const sentCount = offers
    ? offers.filter(
        (offer) => offer.status === 'enviada'
      ).length
    : null;

  const pipelineOffers = offers
    ? offers.filter(
        (offer) =>
          offer.stage === 'seguimiento' ||
          offer.stage === 'negociacion'
      )
    : null;

  const wonOffers = offers
    ? offers.filter(
        (offer) => offer.stage === 'aprobado'
      )
    : null;

  const pipelineUsd = pipelineOffers
    ? pipelineOffers.reduce(
        (sum, offer) => sum + offer.subtotal_usd,
        0
      )
    : null;

  const wonPercentage =
    sentCount !== null &&
    sentCount > 0 &&
    wonOffers
      ? Math.round(
          (wonOffers.length / sentCount) * 100
        )
      : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-mcqc-dark">
          Dashboard
        </h1>

        <p className="text-sm text-slate-500">
          Indicadores principales y seguimiento comercial.
        </p>
      </div>

      <section>
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">
            Facturación sin IVA
          </h2>

          <div className="flex flex-wrap gap-2">
            <select
              value={billingPeriod}
              onChange={(e) =>
                setBillingPeriod(e.target.value as BillingPeriod)
              }
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
            >
              <option value="year">Año completo</option>
              <option value="current_month">Mes actual</option>
              <option value="current_quarter">Trimestre actual</option>
              <option value="month">Mes específico</option>
              <option value="range">Rango personalizado</option>
            </select>

            {billingPeriod === 'month' && (
              <input
                type="month"
                value={billingMonth}
                onChange={(e) => setBillingMonth(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
              />
            )}

            {billingPeriod === 'range' && (
              <>
                <input
                  type="date"
                  value={billingFrom}
                  onChange={(e) => setBillingFrom(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                />

                <input
                  type="date"
                  value={billingTo}
                  onChange={(e) => setBillingTo(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"
                />
              </>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <KpiCard
            label="Facturación MC"
            value={usd(billingMc)}
            hint={`Meta: ${usd(
              ANNUAL_GOAL_USD
            )}\nCumplimiento: ${percent(
              billingMc,
              ANNUAL_GOAL_USD
            )}`}
            icon={<DollarSign className="h-5 w-5" />}
            onClick={() => onNavigate('facturacion')}
          />

          <KpiCard
            label="Facturación QC"
            value={usd(billingQc)}
            hint={`Meta: ${usd(
              ANNUAL_GOAL_USD
            )}\nCumplimiento: ${percent(
              billingQc,
              ANNUAL_GOAL_USD
            )}`}
            icon={<DollarSign className="h-5 w-5" />}
            onClick={() => onNavigate('facturacion')}
          />

          <KpiCard
            label="Facturación total"
            value={usd(billingTotal)}
            hint={`Meta: ${usd(
              totalBillingGoal
            )}\nCumplimiento: ${percent(
              billingTotal,
              totalBillingGoal
            )}`}
            icon={<DollarSign className="h-5 w-5" />}
            onClick={() => onNavigate('facturacion')}
          />
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">
          Cuentas por cobrar
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <KpiCard
            label="CxC MC"
            value={usd(cxcMcUsd)}
            hint="Saldo pendiente en dólares"
            icon={<HandCoins className="h-5 w-5" />}
            onClick={() =>
              onNavigate('cuentas_por_cobrar')
            }
          />

          <KpiCard
            label="CxC QC"
            value={usd(cxcQcUsd)}
            hint="Saldo pendiente en dólares"
            icon={<HandCoins className="h-5 w-5" />}
            onClick={() =>
              onNavigate('cuentas_por_cobrar')
            }
          />

          <KpiCard
            label="Total CxC"
            value={usd(totalCxcUsd)}
            hint="MC + QC"
            icon={<HandCoins className="h-5 w-5" />}
            onClick={() =>
              onNavigate('cuentas_por_cobrar')
            }
          />
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">
          Seguimiento comercial
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="Pipeline activo"
            value={
              pipelineUsd === null
                ? '—'
                : usd(pipelineUsd)
            }
            hint={
              pipelineOffers
                ? `${pipelineOffers.length} en seguimiento / negociación`
                : 'Cargando...'
            }
            icon={<TrendingUp className="h-5 w-5" />}
            onClick={() => onNavigate('ofertas')}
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
                  ? `${offers.length} ofertas registradas`
                  : 'Cargando...'
            }
            icon={<Send className="h-5 w-5" />}
            onClick={() => onNavigate('ofertas')}
          />

          <KpiCard
            label="Ofertas ganadas"
            value={
              wonOffers
                ? `${wonPercentage}%`
                : '—'
            }
            hint={
              wonOffers && sentCount !== null
                ? `${wonOffers.length} aprobadas de ${sentCount} enviadas`
                : 'Cargando...'
            }
            icon={<Trophy className="h-5 w-5" />}
            onClick={() => onNavigate('ofertas')}
          />
        </div>
      </section>

      <section>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">
          Resumen operativo
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="Clientes activos"
            value={`${activeClients} de ${totalClients}`}
            hint={`${Math.max(0, totalClients - activeClients)} inactivos · ${totalClients} registrados`}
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
            label="Proyectos en curso"
            value={osActiveCount ?? '—'}
            hint="por ejecutar o facturar"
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
        </div>
      </section>
    </div>
  );
}