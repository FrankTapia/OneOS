import {
  Ban,
  ExternalLink,
  FileDown,
  FileText,
  Pencil,
  RotateCcw,
} from 'lucide-react';
import { fmtDate, nio, usd } from '../../lib/format';
import {
  getOfferDiscountBreakdown,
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
  onPrint: (offer: Offer) => void;
  onWord: (offer: Offer) => void | Promise<void>;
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
  onPrint,
  onWord,
  onVoid,
  onReopen,
}: OffersListViewProps) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="hidden gap-3 border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 lg:grid lg:grid-cols-[110px_84px_1fr_125px_140px_130px_120px]">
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
          const extraLinesCount = Math.max(
            0,
            serviceLines.length - 1
          );
          const scopeNote = offer.description?.trim() || '';
          const clientLabel =
            clientName.get(offer.client_id) || 'Cliente';
          const isVoided = offer.status === 'anulada';
          const badgeCls = statusBadgeClass(offer.status);

          return (
            <div
              key={offer.id}
              className={`transition-colors ${
                isVoided
                  ? 'bg-slate-50/70 opacity-75'
                  : 'hover:bg-slate-50/70'
              }`}
            >
              <div className="hidden items-center gap-3 px-4 py-2.5 text-sm lg:grid lg:grid-cols-[110px_84px_1fr_125px_140px_130px_120px]">
                <div className="min-w-0">
                  <span
                    className={`font-mono font-semibold text-mcqc-dark ${
                      isVoided
                        ? 'text-slate-400 line-through'
                        : ''
                    }`}
                  >
                    {offer.offer_code}
                  </span>

                  <p className="text-[10px] font-medium leading-tight text-slate-400">
                    {offer.company}

                    {offer.llc_code && (
                      <span className="font-mono text-sky-700">
                        {' '}
                        · LL-C {offer.llc_code}
                      </span>
                    )}

                    {offer.iva_rate === 0 && (
                      <span className="text-amber-700">
                        {' '}
                        · Exonerada
                      </span>
                    )}

                    {(() => {
                      const d = getOfferDiscountBreakdown(offer);
                      return d.hasDiscount ? (
                        <span className="text-rose-600">
                          {' '}
                          · Desc. {d.percentLabel}
                        </span>
                      ) : null;
                    })()}
                  </p>
                </div>

                <span
                  className={`font-mono text-xs tabular-nums ${
                    isOlderThanOneMonth(offer.prepared_date) &&
                    !isVoided
                      ? 'font-semibold text-rose-600'
                      : 'text-slate-500'
                  }`}
                >
                  {fmtDate(offer.prepared_date)}
                </span>

                <div className="min-w-0">
                  <p className="truncate font-medium text-mcqc-dark">
                    {clientLabel}
                  </p>

                  {primaryLine && (
                    <p
                      className="truncate text-xs text-slate-600"
                      title={serviceLines.join('\n')}
                    >
                      {primaryLine}

                      {extraLinesCount > 0 && (
                        <span className="ml-1 font-medium text-mcqc-petrol">
                          (+{extraLinesCount} más)
                        </span>
                      )}
                    </p>
                  )}

                  {scopeNote && (
                    <p className="truncate text-[11px] italic text-slate-400">
                      {scopeNote}
                    </p>
                  )}
                </div>

                <div className="text-right font-mono tabular-nums">
                  <p
                    className={`text-sm font-semibold leading-tight ${
                      isVoided
                        ? 'text-slate-400 line-through'
                        : 'text-mcqc-dark'
                    }`}
                  >
                    {usd(offer.subtotal_usd)}
                  </p>

                  <p className="text-[11px] leading-tight text-slate-400">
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

                <span className="truncate text-xs text-slate-600">
                  {offer.owner}
                </span>

                <div className="flex items-center justify-end gap-1">
                  {offer.drive_url && (
                    <a
                      href={offer.drive_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg p-1.5 text-mcqc-petrol hover:bg-slate-100"
                      title="Abrir documento"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => onPrint(offer)}
                    className="rounded-lg p-1.5 text-mcqc-petrol hover:bg-slate-100"
                    title="Generar oferta en PDF"
                    aria-label="Generar oferta en PDF"
                  >
                    <FileDown className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => void onWord(offer)}
                    className="rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-50"
                    title="Descargar oferta en Word"
                    aria-label="Descargar oferta en Word"
                  >
                    <FileText className="h-4 w-4" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onEdit(offer)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                    title="Editar oferta"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>

                  {isVoided ? (
                    <button
                      type="button"
                      onClick={() => onReopen(offer)}
                      disabled={reopeningId === offer.id}
                      className="rounded-lg p-1.5 text-mcqc-petrol hover:bg-slate-100 disabled:opacity-50"
                      title="Reabrir oferta"
                      aria-label="Reabrir oferta"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onVoid(offer)}
                      disabled={voidingId === offer.id}
                      className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-30"
                      title="Anular oferta"
                      aria-label="Anular oferta"
                    >
                      <Ban className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-2 p-3.5 lg:hidden">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2 text-sm">
                    <span
                      className={`font-mono font-semibold text-mcqc-dark ${
                        isVoided
                          ? 'text-slate-400 line-through'
                          : ''
                      }`}
                    >
                      {offer.offer_code}
                    </span>

                    <span className="text-[11px] text-slate-400">
                      {offer.company}
                    </span>

                    {offer.llc_code && (
                      <span className="font-mono text-[11px] font-medium text-sky-700">
                        LL-C {offer.llc_code}
                      </span>
                    )}

                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isOlderThanOneMonth(
                          offer.prepared_date
                        ) && !isVoided
                          ? 'font-semibold text-rose-600'
                          : 'text-slate-500'
                      }`}
                    >
                      {fmtDate(offer.prepared_date)}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {offer.drive_url && (
                      <a
                        href={offer.drive_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-lg p-1.5 text-mcqc-petrol hover:bg-slate-100"
                        title="Abrir documento"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => onPrint(offer)}
                      className="rounded-lg p-1.5 text-mcqc-petrol hover:bg-slate-100"
                      title="Generar oferta en PDF"
                      aria-label="Generar oferta en PDF"
                    >
                      <FileDown className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => void onWord(offer)}
                      className="rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-50"
                      title="Descargar oferta en Word"
                      aria-label="Descargar oferta en Word"
                    >
                      <FileText className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onEdit(offer)}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                      title="Editar oferta"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>

                    {isVoided ? (
                      <button
                        type="button"
                        onClick={() => onReopen(offer)}
                        disabled={reopeningId === offer.id}
                        className="rounded-lg p-1.5 text-mcqc-petrol hover:bg-slate-100 disabled:opacity-50"
                        title="Reabrir oferta"
                        aria-label="Reabrir oferta"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onVoid(offer)}
                        disabled={voidingId === offer.id}
                        className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-30"
                        title="Anular oferta"
                        aria-label="Anular oferta"
                      >
                        <Ban className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-baseline justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-mcqc-dark">
                      {clientLabel}
                    </p>

                    {primaryLine && (
                      <p
                        className="truncate text-xs text-slate-600"
                        title={serviceLines.join('\n')}
                      >
                        {primaryLine}

                        {extraLinesCount > 0 && (
                          <span className="ml-1 font-medium text-mcqc-petrol">
                            (+{extraLinesCount} más)
                          </span>
                        )}
                      </p>
                    )}

                    {scopeNote && (
                      <p className="truncate text-[11px] italic text-slate-400">
                        {scopeNote}
                      </p>
                    )}
                  </div>

                  <div className="shrink-0 text-right font-mono tabular-nums">
                    <p
                      className={`text-sm font-bold ${
                        isVoided
                          ? 'text-slate-400 line-through'
                          : 'text-mcqc-dark'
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

                  <span className="truncate text-slate-500">
                    {offer.owner}
                  </span>
                </div>
              </div>
            </div>
          );
        })}

        {offers.length === 0 && (
          <p className="p-8 text-center text-sm text-slate-500">
            No hay ofertas en esta vista.
          </p>
        )}
      </div>
    </div>
  );
}