import { nio } from '../../lib/format';
import {
  currencyLabel,
  INPUT_CLASS,
  MAX_ADJUSTMENT_NIO,
  SELECT_CLASS,
  type CheckIssuerBank,
  type Currency,
  type FormState,
  type PaymentMethod,
  type SetFormField,
  type TransferBank,
} from './types';

interface PaymentMethodSectionProps {
  form: FormState;
  setField: SetFormField;
  adjustmentEligible: boolean;
  remainingBeforeAdjustment: number;
  suggestedAdjustment: number;
}

export default function PaymentMethodSection({
  form,
  setField,
  adjustmentEligible,
  remainingBeforeAdjustment,
  suggestedAdjustment,
}: PaymentMethodSectionProps) {
  return (
    <>
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-800">
          Forma de pago
        </h2>

        <select
          className={SELECT_CLASS}
          value={form.payment_method}
          onChange={(event) =>
            setField('payment_method', event.target.value as PaymentMethod | '')
          }
        >
          <option value="">Selecciona una forma de pago</option>
          <option value="transferencia">Transferencia</option>
          <option value="cheque">Cheque</option>
          <option value="efectivo">Efectivo</option>
        </select>
      </div>

      {form.payment_method === 'transferencia' && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
          <h2 className="mb-3 text-sm font-semibold text-blue-900">
            Datos de la transferencia
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label>
              <span className="mb-1 block text-sm font-medium">
                Banco receptor *
              </span>

              <select
                className={SELECT_CLASS}
                value={form.transfer_bank}
                onChange={(event) =>
                  setField(
                    'transfer_bank',
                    event.target.value as TransferBank | ''
                  )
                }
              >
                <option value="">Selecciona el banco</option>
                <option value="BANPRO">Banpro</option>
                <option value="AVANZ">Avanz</option>
                <option value="N/D">N/D</option>
              </select>
            </label>

            <label>
              <span className="mb-1 block text-sm font-medium">
                Moneda de la cuenta *
              </span>

              <select
                className={SELECT_CLASS}
                value={form.transfer_currency}
                onChange={(event) =>
                  setField('transfer_currency', event.target.value as Currency)
                }
              >
                <option value="NIO">Córdobas</option>
                <option value="USD">Dólares</option>
              </select>
            </label>
          </div>

          <p className="mt-3 text-xs text-blue-800">
            Cuenta: {form.transfer_bank || 'Sin banco'}{' '}
            {currencyLabel(form.transfer_currency)}
          </p>
        </div>
      )}

      {form.payment_method === 'cheque' && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
          <h2 className="mb-3 text-sm font-semibold text-amber-900">
            Datos del cheque
          </h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label>
              <span className="mb-1 block text-sm font-medium">
                Banco emisor *
              </span>

              <select
                className={SELECT_CLASS}
                value={form.check_issuer_bank}
                onChange={(event) =>
                  setField(
                    'check_issuer_bank',
                    event.target.value as CheckIssuerBank | ''
                  )
                }
              >
                <option value="">Selecciona el banco emisor</option>
                <option value="BAC">BAC</option>
                <option value="BANPRO">Banpro</option>
                <option value="AVANZ">Avanz</option>
                <option value="LAFISE">Lafise</option>
                <option value="BDF">BDF</option>
                <option value="FICOHSA">Ficohsa</option>
                <option value="BCN">BCN</option>
                <option value="N/D">N/D</option>
              </select>
            </label>

            <label>
              <span className="mb-1 block text-sm font-medium">
                Número de cheque
                <span className="ml-1 text-xs font-normal text-slate-500">
                  (opcional)
                </span>
              </span>

              <input
                className={INPUT_CLASS}
                value={form.check_number}
                onChange={(event) =>
                  setField('check_number', event.target.value)
                }
              />
            </label>

            <label>
              <span className="mb-1 block text-sm font-medium">
                Banco donde se depositó *
              </span>

              <select
                className={SELECT_CLASS}
                value={form.check_deposit_bank}
                onChange={(event) =>
                  setField(
                    'check_deposit_bank',
                    event.target.value as TransferBank | ''
                  )
                }
              >
                <option value="">Selecciona el banco</option>
                <option value="BANPRO">Banpro</option>
                <option value="AVANZ">Avanz</option>
                <option value="N/D">N/D</option>
              </select>
            </label>

            <label>
              <span className="mb-1 block text-sm font-medium">
                Moneda de depósito *
              </span>

              <select
                className={SELECT_CLASS}
                value={form.check_deposit_currency}
                onChange={(event) =>
                  setField(
                    'check_deposit_currency',
                    event.target.value as Currency
                  )
                }
              >
                <option value="NIO">Córdobas</option>
                <option value="USD">Dólares</option>
              </select>
            </label>
          </div>

          <p className="mt-3 text-xs text-amber-800">
            Depósito: {form.check_deposit_bank || 'Sin banco'}{' '}
            {currencyLabel(form.check_deposit_currency)}
          </p>
        </div>
      )}

      {adjustmentEligible && (
        <div className="rounded-lg border border-violet-200 bg-violet-50 p-4">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={form.apply_adjustment}
              onChange={(event) => {
                const enabled = event.target.checked;

                setField('apply_adjustment', enabled);

                if (enabled) {
                  setField('adjustment_nio', suggestedAdjustment.toFixed(2));
                } else {
                  setField('adjustment_nio', '');
                }
              }}
              className="mt-1 h-4 w-4"
            />

            <span>
              <span className="block text-sm font-semibold text-violet-900">
                Aplicar ajuste por diferencia
              </span>

              <span className="mt-1 block text-xs text-violet-800">
                Existe una diferencia de{' '}
                <strong>{nio(remainingBeforeAdjustment)}</strong>. Este ajuste
                es opcional y no se registra como dinero recibido.
              </span>
            </span>
          </label>

          {form.apply_adjustment && (
            <label className="mt-4 block max-w-xs">
              <span className="mb-1 block text-sm font-medium text-violet-900">
                Ajuste en córdobas
              </span>

              <input
                className={INPUT_CLASS}
                type="text"
                inputMode="decimal"
                value={form.adjustment_nio}
                onChange={(event) =>
                  setField('adjustment_nio', event.target.value)
                }
                placeholder="0.00"
              />

              <span className="mt-1 block text-xs text-violet-700">
                Máximo permitido:{' '}
                {nio(Math.min(MAX_ADJUSTMENT_NIO, remainingBeforeAdjustment))}
              </span>
            </label>
          )}
        </div>
      )}
    </>
  );
}
