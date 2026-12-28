import { Ban, ExternalLink, Pencil, RotateCcw } from 'lucide-react';
import { fmtDate, nio, usd } from '../../lib/format';
import {
  isOlderThanOneMonth,
  OFFER_STATUS,
  STAGE_TEXT,
  STAGES,
  statusBadgeClass,
  type Offer,
} from './offerUtils';

interface OffersListViewProps {
  offers: Offer[];
  clientName: Map<string, string>;
  describeOfferLines: (offer: Offer) => string[];
  voidingId: string | null;
  reopeningId: string | null;
  onEdit: (offer: Offer) => void;
  onVoid: (offer: Offer) => void;
  onReopen: (offer: Offer) => void;
}

export default function OffersListView({
  offers,
  clientName,
  describeOfferLines,
  voidingId,
  reopeningId,
  onEdit,
  onVoid,
  onReopen,
}: OffersListViewProps) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
      <div className="hidden lg:grid lg:grid-cols-[110px_84px_1fr_125px_140px_130px_96px] gap-3 px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        <span>Código</span>
        <span>Fecha</span>
        <span>Cliente / Descripción</span>
        <span className="text-right">Subtotal</span>
        <span>Estado / Etapa</span>
        <span>Responsable</span>
        <span className="text-right">Acciones</span>
      </div>

      <div className="divide-y divide-slate-100">
        {offers.map((offer) => {
          const serviceLines = describeOfferLines(offer);
          const primaryLine = serviceLines[0] || '';
          const extraLinesCount = Math.max(0, serviceLines.length - 1);
          const scopeNote = offer.description?.trim() || '';
          const clientLabel = clientName.get(offer.client_id) || 'Cliente';
          const isVoided = offer.status === 'anulada';
          const badgeCls = statusBadgeClass(offer.status);

          return (
            <div
              key={offer.id}
              className={`transition-colors ${
                isVoided ? 'bg-slate-50/70 opacity-75' : 'hover:bg-slate-50/70'
              }`}
            >
              {/* Escritorio */}
              <div className="hidden lg:grid lg:grid-cols-[110px_84px_1fr_125px_140px_130px_96px] gap-3 px-4 py-2.5 items-center text-sm">
                <div className="min-w-0">
                  <span
                    className={`font-mono font-semibold text-mcqc-dark ${
                      isVoided ? 'line-through text-slate-400' : ''
                    }`}
                  >
                    {offer.offer_code}
                  </span>
                  <p className="text-[10px] font-medium text-slate-400 leading-tight">
                    {offer.company}
                    {offer.iva_rate === 0 && (
                      <span className="text-amber-700"> · Exonerada</span>
                    )}
                  </p>
                </div>

                <span
                  className={`text-xs font-mono tabular-nums ${
                    isOlderThanOneMonth(offer.prepared_date) && !isVoided
                      ? 'font-semibold text-rose-600'
                      : 'text-slate-500'
                  }`}
                >
                  {fmtDate(offer.prepared_date)}
                </span>

                <div className="min-w-0">
                  <p className="font-medium text-mcqc-dark truncate">
                    {clientLabel}
                  </p>
                  {primaryLine && (
                    <p
                      className="text-xs text-slate-600 truncate"
                      title={serviceLines.join('\n')}
                    >
                      {primaryLine}
                      {extraLinesCount > 0 && (
                        <span className="ml-1 text-mcqc-petrol font-medium">
                          (+{extraLinesCount} más)
                        </span>
                      )}
                    </p>
                  )}
                  {scopeNote && (
                    <p className="text-[11px] text-slate-400 truncate italic">
                      {scopeNote}
                    </p>
                  )}
                </div>

                <div className="text-right font-mono tabular-nums">
                  <p
                    className={`text-sm font-semibold leading-tight ${
                      isVoided ? 'line-through text-slate-400' : 'text-mcqc-dark'
                    }`}
                  >
                    {usd(offer.subtotal_usd)}
                  </p>
                  <p className="text-[11px] text-slate-400 leading-tight">
                    {nio(offer.subtotal_nio)}
                  </p>
                </div>

                <div className="min-w-0 space-y-1">
                  <p
                    className={`text-xs font-semibold ${STAGE_TEXT[offer.stage]}`}
                  >
                    {STAGES[offer.stage]}
                  </p>
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${badgeCls}`}
                  >
                    {OFFER_STATUS[offer.status]}
                  </span>
                </div>

                <span className="text-xs text-slate-600 truncate">
                  {offer.owner}
                </span>

                <div className="flex items-center justify-end gap-1">
                  {offer.drive_url && (
                    <a
                      href={offer.drive_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 text-mcqc-petrol hover:bg-slate-100 rounded-lg"
                      title="Abrir documento"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => onEdit(offer)}
                    className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
                    title="Editar oferta"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  {isVoided ? (
                    <button
                      type="button"
                      onClick={() => onReopen(offer)}
                      disabled={reopeningId === offer.id}
                      className="p-1.5 text-mcqc-petrol hover:bg-slate-100 rounded-lg disabled:opacity-50"
                      title="Reabrir oferta"
                      aria-label="Reabrir oferta"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onVoid(offer)}
                      disabled={voidingId === offer.id}
                      className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg disabled:cursor-not-allowed disabled:opacity-30"
                      title="Anular oferta"
                      aria-label="Anular oferta"
                    >
                      <Ban className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Móvil */}
              <div className="lg:hidden p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm min-w-0">
                    <span
                      className={`font-mono font-semibold text-mcqc-dark ${
                        isVoided ? 'line-through text-slate-400' : ''
                      }`}
                    >
                      {offer.offer_code}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {offer.company}
                    </span>
                    <span
                      className={`text-xs font-mono tabular-nums ${
                        isOlderThanOneMonth(offer.prepared_date) && !isVoided
                          ? 'font-semibold text-rose-600'
                          : 'text-slate-500'
                      }`}
                    >
                      {fmtDate(offer.prepared_date)}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {offer.drive_url && (
                      <a
                        href={offer.drive_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1.5 text-mcqc-petrol hover:bg-slate-100 rounded-lg"
                        title="Abrir documento"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => onEdit(offer)}
                      className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
                      title="Editar oferta"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    {isVoided ? (
                      <button
                        type="button"
                        onClick={() => onReopen(offer)}
                        disabled={reopeningId === offer.id}
                        className="p-1.5 text-mcqc-petrol hover:bg-slate-100 rounded-lg disabled:opacity-50"
                        title="Reabrir oferta"
                        aria-label="Reabrir oferta"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onVoid(offer)}
                        disabled={voidingId === offer.id}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg disabled:cursor-not-allowed disabled:opacity-30"
                        title="Anular oferta"
                        aria-label="Anular oferta"
                      >
                        <Ban className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-baseline justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-mcqc-dark truncate">
                      {clientLabel}
                    </p>
                    {primaryLine && (
                      <p
                        className="text-xs text-slate-600 truncate"
                        title={serviceLines.join('\n')}
                      >
                        {primaryLine}
                        {extraLinesCount > 0 && (
                          <span className="ml-1 text-mcqc-petrol font-medium">
                            (+{extraLinesCount} más)
                          </span>
                        )}
                      </p>
                    )}
                    {scopeNote && (
                      <p className="text-[11px] text-slate-400 truncate italic">
                        {scopeNote}
                      </p>
                    )}
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <p
                      className={`text-sm font-bold ${
                        isVoided ? 'line-through text-slate-400' : 'text-mcqc-dark'
                      }`}
                    >
                      {usd(offer.subtotal_usd)}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {nio(offer.subtotal_nio)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-semibold ${STAGE_TEXT[offer.stage]}`}
                    >
                      {STAGES[offer.stage]}
                    </span>
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${badgeCls}`}
                    >
                      {OFFER_STATUS[offer.status]}
                    </span>
                  </div>
                  <span className="text-slate-500 truncate">
                    {offer.owner}
                  </span>
                </div>
              </div>
            </div>
          );
        })}

        {offers.length === 0 && (
          <p className="text-sm text-slate-500 p-8 text-center">
            No hay ofertas en esta vista.
          </p>
        )}
      </div>
    </div>
  );
}
