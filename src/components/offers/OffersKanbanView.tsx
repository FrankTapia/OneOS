import {
  Ban,
  ExternalLink,
  FileDown,
  FileText,
  Pencil,
  RotateCcw,
} from 'lucide-react';
import { fmtDate, fmtPercent, nio, usd } from '../../lib/format';
import {
  isOlderThanOneMonth,
  OFFER_STATUS,
  STAGE_TEXT,
  STAGES,
  statusBadgeClass,
  type Offer,
  type Stage,
} from './offerUtils';

interface OffersKanbanViewProps {
  offers: Offer[];
  clientName: Map<string, string>;
  collapsedStages: Set<Stage>;
  draggedOfferId: string | null;
  voidingId: string | null;
  reopeningId: string | null;
  onDragStart: (offerId: string) => void;
  onDragEnd: () => void;
  onDropStage: (offerId: string, stage: Stage) => void;
  onToggleStage: (stage: Stage) => void;
  onEdit: (offer: Offer) => void;
  onPrint: (offer: Offer) => void;
  onWord: (offer: Offer) => void | Promise<void>;
  onVoid: (offer: Offer) => void;
  onReopen: (offer: Offer) => void;
}

function OfferActions({
  offer,
  reopeningId,
  voidingId,
  onEdit,
  onPrint,
  onWord,
  onVoid,
  onReopen,
}: {
  offer: Offer;
  reopeningId: string | null;
  voidingId: string | null;
  onEdit: (offer: Offer) => void;
  onPrint: (offer: Offer) => void;
  onWord: (offer: Offer) => void | Promise<void>;
  onVoid: (offer: Offer) => void;
  onReopen: (offer: Offer) => void;
}) {
  return (
    <div className="grid w-[58px] shrink-0 grid-cols-2 gap-1">
      <button
        type="button"
        onClick={() => onEdit(offer)}
        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
        title="Editar oferta"
        aria-label="Editar oferta"
      >
        <Pencil className="h-4 w-4" />
      </button>

      {offer.status === 'anulada' ? (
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
          className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-30"
          title="Anular oferta"
          aria-label="Anular oferta"
        >
          <Ban className="h-4 w-4" />
        </button>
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
    </div>
  );
}

export default function OffersKanbanView({
  offers,
  clientName,
  collapsedStages,
  draggedOfferId,
  voidingId,
  reopeningId,
  onDragStart,
  onDragEnd,
  onDropStage,
  onToggleStage,
  onEdit,
  onPrint,
  onWord,
  onVoid,
  onReopen,
}: OffersKanbanViewProps) {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-4">
      {(Object.keys(STAGES) as Stage[]).map((stage) => {
        const stageOffers = offers.filter(
          (offer) => offer.stage === stage
        );

        const stageUsd = stageOffers
          .filter((offer) => offer.status !== 'anulada')
          .reduce(
            (sum, offer) => sum + offer.subtotal_usd,
            0
          );

        return (
          <section
            key={stage}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();

              if (draggedOfferId) {
                onDropStage(draggedOfferId, stage);
              }
            }}
            className="min-w-0 rounded-xl border border-slate-200 bg-slate-100 p-3"
          >
            <div className="mb-3">
              <div className="flex items-center justify-between gap-2">
                <h2
                  className={`text-sm font-bold ${STAGE_TEXT[stage]}`}
                >
                  {STAGES[stage]}
                </h2>

                <div className="flex items-center gap-2">
                  {(stage === 'aprobado' ||
                    stage === 'perdido') && (
                    <button
                      type="button"
                      onClick={() => onToggleStage(stage)}
                      className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-lg font-bold text-slate-600 hover:bg-slate-200"
                      title={
                        collapsedStages.has(stage)
                          ? 'Expandir'
                          : 'Resumir'
                      }
                    >
                      {collapsedStages.has(stage) ? '+' : '−'}
                    </button>
                  )}

                  <span className="rounded-full bg-white px-2 py-1 text-xs font-semibold text-slate-500">
                    {stageOffers.length}
                  </span>
                </div>
              </div>

              <p className="mt-1 text-xs font-semibold text-mcqc-dark">
                {usd(stageUsd)}
              </p>
            </div>

            <div className="space-y-3">
              {stageOffers.map((offer) =>
                collapsedStages.has(stage) ? (
                  <article
                    key={offer.id}
                    draggable={offer.status !== 'anulada'}
                    onDragStart={() => {
                      if (offer.status !== 'anulada') {
                        onDragStart(offer.id);
                      }
                    }}
                    onDragEnd={onDragEnd}
                    className={`rounded-xl border border-slate-200 p-3 shadow-sm ${
                      offer.status === 'anulada'
                        ? 'bg-slate-50 opacity-75'
                        : 'cursor-grab bg-white active:cursor-grabbing'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p
                          className={`font-mono text-sm font-bold ${
                            offer.status === 'anulada'
                              ? 'line-through text-slate-400'
                              : 'text-mcqc-dark'
                          }`}
                        >
                          {offer.offer_code}

                          <span className="ml-2 text-xs font-normal text-slate-500">
                            {offer.company}
                            {offer.llc_code ? ` · LL-C ${offer.llc_code}` : ''} ·{' '}
                            {fmtDate(offer.prepared_date)}
                          </span>
                        </p>

                        <p className="truncate text-sm text-slate-700">
                          {clientName.get(offer.client_id) ||
                            'Cliente'}
                        </p>
                      </div>

                      <OfferActions
                        offer={offer}
                        reopeningId={reopeningId}
                        voidingId={voidingId}
                        onEdit={onEdit}
                        onPrint={onPrint}
                        onWord={onWord}
                        onVoid={onVoid}
                        onReopen={onReopen}
                      />
                    </div>

                    <p
                      className={`mt-2 font-mono text-sm font-semibold ${
                        offer.status === 'anulada'
                          ? 'line-through text-slate-400'
                          : 'text-mcqc-dark'
                      }`}
                    >
                      {usd(offer.subtotal_usd)}
                    </p>
                  </article>
                ) : (
                  <article
                    key={offer.id}
                    draggable={offer.status !== 'anulada'}
                    onDragStart={() => {
                      if (offer.status !== 'anulada') {
                        onDragStart(offer.id);
                      }
                    }}
                    onDragEnd={onDragEnd}
                    className={`rounded-xl border border-slate-200 p-3 shadow-sm ${
                      offer.status === 'anulada'
                        ? 'bg-slate-50 opacity-75'
                        : 'cursor-grab bg-white active:cursor-grabbing'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p
                          className={`font-mono text-sm font-bold ${
                            offer.status === 'anulada'
                              ? 'line-through text-slate-400'
                              : 'text-mcqc-dark'
                          }`}
                        >
                          {offer.offer_code}

                          <span
                            className={`ml-2 text-xs ${
                              isOlderThanOneMonth(
                                offer.prepared_date
                              ) && offer.status !== 'anulada'
                                ? 'font-semibold text-rose-600'
                                : 'font-normal text-slate-500'
                            }`}
                          >
                            {fmtDate(offer.prepared_date)}
                          </span>
                        </p>

                        {offer.llc_code && (
                          <p className="font-mono text-[11px] font-medium text-sky-700">
                            LL-C {offer.llc_code}
                          </p>
                        )}

                        <p className="truncate text-sm font-medium text-slate-700">
                          {clientName.get(offer.client_id) ||
                            'Cliente'}
                        </p>

                        <span
                          className={`mt-2 inline-flex rounded-full px-2 py-1 text-xs font-semibold ${statusBadgeClass(
                            offer.status
                          )}`}
                        >
                          {OFFER_STATUS[offer.status]}
                        </span>
                      </div>

                      <OfferActions
                        offer={offer}
                        reopeningId={reopeningId}
                        voidingId={voidingId}
                        onEdit={onEdit}
                        onPrint={onPrint}
                        onWord={onWord}
                        onVoid={onVoid}
                        onReopen={onReopen}
                      />
                    </div>

                    <div className="mt-3 border-t border-slate-100 pt-2">
                      <div>
                        <p className="text-[10px] text-slate-400">
                          Subtotal
                        </p>

                        <p className="font-mono text-sm font-semibold text-mcqc-dark">
                          {nio(offer.subtotal_nio)}
                        </p>

                        <p className="font-mono text-xs text-slate-500">
                          {usd(offer.subtotal_usd)}
                        </p>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-2">
                        <div>
                          <p className="text-[10px] text-slate-400">
                            IVA {fmtPercent(offer.iva_rate)}
                          </p>

                          <p className="font-mono text-xs text-slate-600">
                            {nio(offer.iva_nio)}
                          </p>

                          <p className="font-mono text-xs text-slate-500">
                            {usd(offer.iva_usd)}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="text-[10px] text-slate-400">
                            Total
                          </p>

                          <p className="font-mono text-sm font-bold text-mcqc-dark">
                            {nio(offer.total_nio)}
                          </p>

                          <p className="font-mono text-xs font-semibold text-slate-600">
                            {usd(offer.total_usd)}
                          </p>
                        </div>
                      </div>
                    </div>

                    {offer.drive_url && (
                      <a
                        href={offer.drive_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-mcqc-petrol hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Documento
                      </a>
                    )}
                  </article>
                )
              )}

              {stageOffers.length === 0 && (
                <p className="rounded-lg border border-dashed border-slate-300 bg-white/60 p-4 text-center text-xs text-slate-400">
                  No hay ofertas
                </p>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}