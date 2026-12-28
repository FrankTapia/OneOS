import type { FormEvent } from 'react';
import { Download } from 'lucide-react';
import Modal from '../Modal';
import DateInput from '../DateInput';
import type { Company, VoidReasonItem } from '../../lib/types';
import {
  nextReceiptNumberForCompany,
  type CsvCompanyScope,
  type ReceiptRow,
} from './receiptUtils';

interface ReceiptsCsvModalProps {
  open: boolean;
  onClose: () => void;
  totalCount: number;
  mcCount: number;
  qcCount: number;
  csvScope: CsvCompanyScope;
  onCsvScopeChange: (scope: CsvCompanyScope) => void;
  csvApplyFilters: boolean;
  onCsvApplyFiltersChange: (value: boolean) => void;
  previewCount: number;
  onExport: () => void;
}

export function ReceiptsCsvModal({
  open,
  onClose,
  totalCount,
  mcCount,
  qcCount,
  csvScope,
  onCsvScopeChange,
  csvApplyFilters,
  onCsvApplyFiltersChange,
  previewCount,
  onExport,
}: ReceiptsCsvModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Exportar Reporte CSV de Recibos"
    >
      <div className="space-y-4">
        <p className="text-xs text-slate-500">
          Elige qué empresa deseas incluir en el archivo CSV.
        </p>

        <div>
          <span className="block text-xs font-medium text-slate-700 mb-1.5">
            Empresa
          </span>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['TODAS', `Todas (${totalCount})`],
                ['MC', `MC (${mcCount})`],
                ['QC', `QC (${qcCount})`],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => onCsvScopeChange(val)}
                className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors ${
                  csvScope === val
                    ? 'bg-mcqc-dark text-white border-mcqc-dark'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-start gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={csvApplyFilters}
            onChange={(e) => onCsvApplyFiltersChange(e.target.checked)}
            className="mt-0.5"
          />
          <span>
            Aplicar filtros activos de pantalla (estado, período y búsqueda)
          </span>
        </label>

        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-600">
          Se exportarán{' '}
          <span className="font-semibold text-mcqc-dark">{previewCount}</span>{' '}
          {previewCount === 1 ? 'recibo' : 'recibos'}.
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm bg-slate-100 rounded-lg"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={previewCount === 0}
            onClick={onExport}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark disabled:opacity-50"
          >
            <Download className="w-4 h-4" /> Descargar CSV
          </button>
        </div>
      </div>
    </Modal>
  );
}

interface ReceiptVoidModalProps {
  open: boolean;
  onClose: () => void;
  voidTarget: ReceiptRow | null;
  voidCompany: Company;
  onVoidCompanyChange: (c: Company) => void;
  receipts: ReceiptRow[];
  voidNumber: string;
  onVoidNumberChange: (val: string) => void;
  voidDate: string;
  onVoidDateChange: (val: string) => void;
  activeVoidReasons: VoidReasonItem[];
  voidReasonChoice: string;
  onVoidReasonChoiceChange: (val: string) => void;
  voidReasonCustom: string;
  onVoidReasonCustomChange: (val: string) => void;
  voidError: string | null;
  voidSaving: boolean;
  onSubmit: (e: FormEvent) => void;
  inputClass: string;
}

export function ReceiptVoidModal({
  open,
  onClose,
  voidTarget,
  voidCompany,
  onVoidCompanyChange,
  receipts,
  voidNumber,
  onVoidNumberChange,
  voidDate,
  onVoidDateChange,
  activeVoidReasons,
  voidReasonChoice,
  onVoidReasonChoiceChange,
  voidReasonCustom,
  onVoidReasonCustomChange,
  voidError,
  voidSaving,
  onSubmit,
  inputClass,
}: ReceiptVoidModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        voidTarget
          ? `Anular recibo ${voidTarget.receipt_number}`
          : `Registrar recibo anulado · ${voidCompany}`
      }
      maxWidth="2xl"
    >
      <form onSubmit={onSubmit} className="space-y-4">
        {voidError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {voidError}
          </div>
        )}

        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          El número quedará bloqueado para que no se reutilice y no afectará el saldo de ninguna factura.
        </div>

        {!voidTarget && (
          <div>
            <span className="mb-1 block text-xs font-medium text-slate-700">
              Empresa *
            </span>
            <div className="inline-flex gap-1 rounded-xl bg-slate-200/70 p-1">
              {(['MC', 'QC'] as Company[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    onVoidCompanyChange(c);
                    onVoidNumberChange(nextReceiptNumberForCompany(receipts, c));
                  }}
                  className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                    voidCompany === c
                      ? 'bg-mcqc-dark text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-700">
              Número de recibo *
            </span>
            <input
              required
              readOnly={Boolean(voidTarget)}
              value={voidNumber}
              onChange={(e) => onVoidNumberChange(e.target.value.replace(/\D/g, ''))}
              inputMode="numeric"
              className={`${inputClass} font-mono ${
                voidTarget ? 'bg-slate-50 text-slate-500' : ''
              }`}
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-700">
              Fecha de anulación *
            </span>
            <DateInput
              required
              value={voidDate}
              onChange={onVoidDateChange}
              className={inputClass}
            />
          </label>
        </div>

        <label className="block">
          <span className="mb-1 block text-xs font-medium text-slate-700">
            Motivo de anulación *
          </span>

          <select
            required
            className={`${inputClass} bg-white`}
            value={voidReasonChoice}
            onChange={(event) => onVoidReasonChoiceChange(event.target.value)}
          >
            {activeVoidReasons.map((item) => (
              <option key={item.id} value={item.label}>
                {item.label}
              </option>
            ))}

            <option value="__otro__">Otro (especificar)</option>
          </select>

          {voidReasonChoice === '__otro__' && (
            <textarea
              required
              className={`${inputClass} mt-2`}
              rows={3}
              value={voidReasonCustom}
              onChange={(event) => onVoidReasonCustomChange(event.target.value)}
              placeholder="Especifica el motivo de anulación..."
            />
          )}
        </label>

        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
          >
            Cancelar
          </button>

          <button
            type="submit"
            disabled={voidSaving}
            className="rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            {voidSaving ? 'Anulando...' : 'Confirmar anulación'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
