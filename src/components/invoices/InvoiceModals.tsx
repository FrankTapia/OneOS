import type { FormEvent } from 'react';
import { Download } from 'lucide-react';
import Modal from '../Modal';
import DateInput from '../DateInput';
import type { Company, VoidReasonItem } from '../../lib/types';
import { INPUT_CLS, type CsvCompanyScope, type Invoice } from './invoiceUtils';

interface InvoicesCsvModalProps {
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

export function InvoicesCsvModal({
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
}: InvoicesCsvModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Exportar Reporte CSV">
      <div className="space-y-4">
        <p className="text-xs text-slate-500">
          Elige qué empresa deseas incluir en el archivo CSV.
        </p>

        <div>
          <span className="block text-xs font-medium text-slate-700 mb-1.5">Empresa</span>
          <div className="grid grid-cols-3 gap-2">
            {([
              ['TODAS', `Todas (${totalCount})`],
              ['MC', `MC (${mcCount})`],
              ['QC', `QC (${qcCount})`],
            ] as const).map(([val, label]) => (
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
          Se exportarán <span className="font-semibold text-mcqc-dark">{previewCount}</span>{' '}
          {previewCount === 1 ? 'factura' : 'facturas'}.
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

interface InvoiceVoidModalProps {
  open: boolean;
  onClose: () => void;
  voidTarget: Invoice | null;
  company: Company;
  voidNumber: string;
  onVoidNumberChange: (val: string) => void;
  suggestedNumber: string;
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
}

export function InvoiceVoidModal({
  open,
  onClose,
  voidTarget,
  company,
  voidNumber,
  onVoidNumberChange,
  suggestedNumber,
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
}: InvoiceVoidModalProps) {
  return (
    <Modal open={open} onClose={onClose} title={voidTarget ? `Anular Factura ${voidTarget.invoice_number}` : `Registrar factura anulada · ${company}`}>
      <form onSubmit={onSubmit} className="space-y-3">
        {voidError && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{voidError}</div>}
        <p className="text-xs text-slate-500">
          El número quedará bloqueado para que no se reutilice. Se limpiarán los datos de cliente y montos, conservando únicamente el número, fecha y motivo para reporte.
        </p>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Número de factura *</label>
          <input
            required
            readOnly={Boolean(voidTarget)}
            value={voidNumber}
            onChange={(e) => onVoidNumberChange(e.target.value)}
            placeholder={suggestedNumber}
            className={`${INPUT_CLS} font-mono ${voidTarget ? 'bg-slate-50 text-slate-500' : ''}`}
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Fecha de anulación *</label>
          <DateInput required value={voidDate} onChange={onVoidDateChange} className={INPUT_CLS} />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Motivo de anulación *</label>
          <select
            required
            value={voidReasonChoice}
            onChange={(e) => onVoidReasonChoiceChange(e.target.value)}
            className={`${INPUT_CLS} bg-white`}
          >
            {activeVoidReasons.map((vr) => (
              <option key={vr.id} value={vr.label}>{vr.label}</option>
            ))}
            <option value="__otro__">Otro (especificar)</option>
          </select>
        </div>
        {voidReasonChoice === '__otro__' && (
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Especifica el motivo *</label>
            <textarea
              required
              rows={2}
              value={voidReasonCustom}
              onChange={(e) => onVoidReasonCustomChange(e.target.value)}
              placeholder="Describe el motivo de la anulación..."
              className={INPUT_CLS}
            />
          </div>
        )}
        {voidError && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{voidError}</div>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancelar</button>
          <button type="submit" disabled={voidSaving} className="px-4 py-2 text-sm font-medium bg-rose-600 text-white rounded-lg hover:bg-rose-700 disabled:opacity-60">
            {voidSaving ? 'Anulando...' : 'Confirmar anulación'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
