import type { VoidReasonItem } from '../../lib/types';
import Modal from '../Modal';
import { INPUT_CLS, type Offer } from './offerUtils';

interface OfferStatusModalsProps {
  voidTarget: Offer | null;
  voidingId: string | null;
  voidReasonChoice: string;
  voidReasonCustom: string;
  voidError: string | null;
  activeVoidReasons: VoidReasonItem[];
  onCloseVoid: () => void;
  onVoidReasonChoiceChange: (value: string) => void;
  onVoidReasonCustomChange: (value: string) => void;
  onConfirmVoid: () => void;
  reopenTarget: Offer | null;
  reopeningId: string | null;
  reopenError: string | null;
  onCloseReopen: () => void;
  onConfirmReopen: () => void;
}

export default function OfferStatusModals({
  voidTarget,
  voidingId,
  voidReasonChoice,
  voidReasonCustom,
  voidError,
  activeVoidReasons,
  onCloseVoid,
  onVoidReasonChoiceChange,
  onVoidReasonCustomChange,
  onConfirmVoid,
  reopenTarget,
  reopeningId,
  reopenError,
  onCloseReopen,
  onConfirmReopen,
}: OfferStatusModalsProps) {
  return (
    <>
      <Modal
        open={Boolean(voidTarget)}
        onClose={() => {
          if (!voidingId) onCloseVoid();
        }}
        title="Anular oferta"
        maxWidth="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-700">
            ¿Deseas anular la oferta{' '}
            <span className="font-mono font-semibold text-mcqc-dark">
              {voidTarget?.offer_code}
            </span>
            ? Su número consecutivo se conservará y no se volverá a usar.
          </p>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Motivo de anulación *
            </label>
            <select
              required
              value={voidReasonChoice}
              onChange={(e) => onVoidReasonChoiceChange(e.target.value)}
              className={`${INPUT_CLS} bg-white`}
            >
              {activeVoidReasons.map((vr) => (
                <option key={vr.id} value={vr.label}>
                  {vr.label}
                </option>
              ))}
              <option value="__otro__">Otro (escribir)</option>
            </select>
          </div>
          {voidReasonChoice === '__otro__' && (
            <input
              required
              placeholder="Describe el motivo *"
              value={voidReasonCustom}
              onChange={(e) => onVoidReasonCustomChange(e.target.value)}
              className={INPUT_CLS}
            />
          )}

          {voidError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              {voidError}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={Boolean(voidingId)}
              onClick={onCloseVoid}
              className="rounded-lg bg-slate-100 px-4 py-2 text-sm text-slate-700 hover:bg-slate-200 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={Boolean(voidingId)}
              onClick={onConfirmVoid}
              className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700 disabled:opacity-50"
            >
              {voidingId ? 'Anulando...' : 'Anular oferta'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(reopenTarget)}
        onClose={() => {
          if (!reopeningId) onCloseReopen();
        }}
        title="Reabrir oferta"
        maxWidth="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-700">
            ¿Deseas volver a abrir la oferta{' '}
            <span className="font-mono font-semibold text-mcqc-dark">
              {reopenTarget?.offer_code}
            </span>
            ? Volverá al estado <strong>Pendiente</strong> conservando su
            mismo número consecutivo y se dejará nota en observaciones.
          </p>

          {reopenError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              {reopenError}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={Boolean(reopeningId)}
              onClick={onCloseReopen}
              className="rounded-lg bg-slate-100 px-4 py-2 text-sm text-slate-700 hover:bg-slate-200 disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={Boolean(reopeningId)}
              onClick={onConfirmReopen}
              className="rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-medium text-white hover:bg-mcqc-dark disabled:opacity-50"
            >
              {reopeningId ? 'Reabriendo...' : 'Reabrir oferta'}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
