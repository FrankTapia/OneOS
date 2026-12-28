import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '../../lib/supabase';
import { fmtDateTime, fmtPercent } from '../../lib/format';
import type { AppSettings } from '../../lib/settings';
import Modal from '../Modal';
import { AdminSectionCard, INPUT_CLS } from './adminUtils';

interface ParamsSectionProps {
  settings: AppSettings;
  open: boolean;
  onToggle: () => void;
  onChanged: () => void | Promise<void>;
}

export default function ParamsSection({
  settings,
  open,
  onToggle,
  onChanged,
}: ParamsSectionProps) {
  const blocked = settings.fromFallback;

  const [rateText, setRateText] = useState(String(settings.exchangeRate));
  const [ivaText, setIvaText] = useState(fmtPercent(settings.ivaRate));
  const [paramError, setParamError] = useState<string | null>(null);
  const [paramOk, setParamOk] = useState(false);
  const [savingParams, setSavingParams] = useState(false);
  const [confirmRateModal, setConfirmRateModal] = useState<{
    rate: number;
    ivaRate: number;
  } | null>(null);

  useEffect(() => {
    setRateText(String(settings.exchangeRate));
    setIvaText(fmtPercent(settings.ivaRate));
  }, [settings.exchangeRate, settings.ivaRate]);

  async function commitParams(rate: number, ivaRate: number) {
    setSavingParams(true);

    const { error } = await supabase
      .from('app_settings')
      .update({
        exchange_rate: rate,
        default_iva_rate: ivaRate,
      })
      .eq('id', 1)
      .select('id')
      .single();

    setSavingParams(false);
    setConfirmRateModal(null);

    if (error) {
      setParamError(`No se pudo guardar: ${error.message}`);
      return;
    }

    setParamOk(true);
    await onChanged();
  }

  async function saveParams(event: FormEvent) {
    event.preventDefault();
    setParamError(null);
    setParamOk(false);

    const rateValue = rateText.trim().replace(',', '.');
    const rate = Number(rateValue);

    if (!rateValue || !Number.isFinite(rate) || rate <= 0) {
      setParamError('El tipo de cambio debe ser mayor que 0.');
      return;
    }

    if (!/^\d+(\.\d{1,4})?$/.test(rateValue)) {
      setParamError('El tipo de cambio puede tener hasta 4 decimales.');
      return;
    }

    const ivaValue = ivaText.trim().replace(',', '.');
    const ivaPercent = Number(ivaValue);

    if (
      !ivaValue ||
      !Number.isFinite(ivaPercent) ||
      ivaPercent < 0 ||
      ivaPercent > 100
    ) {
      setParamError('El IVA debe estar entre 0 y 100.');
      return;
    }

    if (!/^\d+(\.\d{1,2})?$/.test(ivaValue)) {
      setParamError('El IVA puede tener hasta 2 decimales.');
      return;
    }

    const ivaRate = Math.round(ivaPercent * 100) / 10000;

    if (
      Math.abs(rate - settings.exchangeRate) / settings.exchangeRate >
      0.2
    ) {
      setConfirmRateModal({ rate, ivaRate });
      return;
    }

    await commitParams(rate, ivaRate);
  }

  const rateNum = Number(rateText.replace(',', '.'));
  const ivaNum = Number(ivaText.replace(',', '.'));

  const paramsUnchanged =
    rateNum === settings.exchangeRate &&
    Math.round(ivaNum * 100) / 10000 === settings.ivaRate;

  return (
    <>
      <AdminSectionCard
        title="1. Parámetros económicos"
        description="Aplican a ofertas y facturas nuevas."
        open={open}
        onToggle={onToggle}
      >
        {paramError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {paramError}
          </div>
        )}

        {paramOk && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">
            Parámetros guardados.
          </div>
        )}

        <form onSubmit={saveParams} className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-medium text-slate-700">
            Tipo de cambio
            <input
              inputMode="decimal"
              disabled={blocked}
              value={rateText}
              onChange={(event) => {
                setRateText(event.target.value);
                setParamOk(false);
              }}
              className={`${INPUT_CLS} mt-1 font-mono`}
            />
          </label>

          <label className="text-xs font-medium text-slate-700">
            IVA por defecto (%)
            <input
              inputMode="decimal"
              disabled={blocked}
              value={ivaText}
              onChange={(event) => {
                setIvaText(event.target.value);
                setParamOk(false);
              }}
              className={`${INPUT_CLS} mt-1 font-mono`}
            />
          </label>

          <div className="flex items-center justify-between sm:col-span-2">
            <span className="text-xs text-slate-500">
              {settings.updatedAt
                ? `Actualizado: ${fmtDateTime(settings.updatedAt)}`
                : ''}
            </span>

            <button
              type="submit"
              disabled={savingParams || blocked || paramsUnchanged}
              className="rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {savingParams ? 'Guardando...' : 'Guardar parámetros'}
            </button>
          </div>
        </form>
      </AdminSectionCard>

      <Modal
        open={confirmRateModal !== null}
        onClose={() => setConfirmRateModal(null)}
        title="Confirmar cambio"
        maxWidth="sm"
      >
        {confirmRateModal && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              El tipo de cambio pasará de{' '}
              <strong>C$ {settings.exchangeRate}</strong> a{' '}
              <strong>C$ {confirmRateModal.rate}</strong>. ¿Confirmas?
            </p>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRateModal(null)}
                className="rounded-lg bg-slate-100 px-4 py-2 text-sm"
              >
                Cancelar
              </button>

              <button
                type="button"
                onClick={() =>
                  void commitParams(
                    confirmRateModal.rate,
                    confirmRateModal.ivaRate
                  )
                }
                className="rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-medium text-white"
              >
                Confirmar
              </button>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
