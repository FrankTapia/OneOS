import { fmtDate, nio } from '../../lib/format';
import DateInput from '../DateInput';
import ClientSearchInput from '../ClientSearchInput';
import type { Company } from '../../lib/types';
import type {
  CandidateInvoice,
  ClientOption,
  FormState,
  InvoiceAllocationItem,
  PaymentInvoice,
  ExistingReceipt,
  SetFormField,
} from './types';

interface ReceiptHeaderSectionProps {
  company: Company;
  onCompanyChange: (company: Company) => void;
  invoice: PaymentInvoice | null;
  existingReceipt: ExistingReceipt | null;
  receiptNumber: string;
  onReceiptNumberChange: (value: string) => void;
  loadingNumber: boolean;
  form: FormState;
  setField: SetFormField;
  isStandaloneOrMulti: boolean;
  clients: ClientOption[];
  selectedClientId: string;
  selectedClientName: string;
  onClientChange: (clientId: string) => void;
  candidateInvoices: CandidateInvoice[];
  loadingInvoices: boolean;
  allocations: InvoiceAllocationItem[];
  onToggleInvoice: (inv: CandidateInvoice) => void;
  onUpdateAllocationAmount: (invoiceId: string, raw: string) => void;
  onDistributeAutomatically: () => void;
  totalApplied: number;
  totalDistributed: number;
  totalSelectedSubtotal: number;
  totalIvaNio: number;
  totalSelectedInvoiceAmount: number;
  totalAvailableBalance: number;
}

export default function ReceiptHeaderSection({
  company,
  onCompanyChange,
  invoice,
  existingReceipt,
  receiptNumber,
  onReceiptNumberChange,
  loadingNumber,
  form,
  setField,
  isStandaloneOrMulti,
  clients,
  selectedClientId,
  selectedClientName,
  onClientChange,
  candidateInvoices,
  loadingInvoices,
  allocations,
  onToggleInvoice,
  onUpdateAllocationAmount,
  onDistributeAutomatically,
  totalApplied,
  totalDistributed,
  totalSelectedSubtotal,
  totalIvaNio,
  totalSelectedInvoiceAmount,
  totalAvailableBalance,
}: ReceiptHeaderSectionProps) {
  return (
    <div className="space-y-3 rounded-lg bg-slate-50 p-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <span className="block text-xs text-slate-500">Empresa *</span>
          {invoice && !existingReceipt ? (
            <div className="mt-1 font-semibold text-slate-800">{company}</div>
          ) : (
            <div className="mt-1 inline-flex gap-1 rounded-lg bg-slate-200/70 p-0.5">
              {(['MC', 'QC'] as Company[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onCompanyChange(c)}
                  className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                    company === c
                      ? 'bg-mcqc-dark text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
        </div>

        <label className="block">
          <span className="text-xs text-slate-500">Número de recibo *</span>
          <input
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-sm font-semibold text-mcqc-dark outline-none focus:border-mcqc-petrol"
            value={receiptNumber}
            onChange={(event) =>
              onReceiptNumberChange(event.target.value.replace(/\D/g, ''))
            }
            placeholder={loadingNumber ? 'Generando...' : '1'}
            inputMode="numeric"
            required
          />
        </label>

        <label className="block">
          <span className="text-xs text-slate-500">Fecha del recibo *</span>
          <DateInput
            required
            value={form.receipt_date}
            onChange={(val) => setField('receipt_date', val)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-mcqc-petrol"
          />
        </label>
      </div>

      {isStandaloneOrMulti ? (
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs font-medium text-slate-600">
              Cliente (opcional si lo vincularás después)
            </span>
            {selectedClientId && (
              <button
                type="button"
                onClick={() => onClientChange('')}
                className="text-xs text-rose-600 hover:underline"
              >
                Quitar cliente
              </button>
            )}
          </div>
          <ClientSearchInput
            clients={clients}
            value={selectedClientId}
            onChange={onClientChange}
            placeholder="Buscar cliente por nombre o RUC..."
          />
        </div>
      ) : (
        <div className="text-xs text-slate-600">
          Cliente: <strong className="text-slate-800">{selectedClientName}</strong>
        </div>
      )}

      {/* Selección de 1 o más facturas */}
      {selectedClientId && (
        <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700">
              Facturas a aplicar ({allocations.length} seleccionada
              {allocations.length === 1 ? '' : 's'})
            </span>
            {allocations.length > 1 && totalApplied > 0 && (
              <button
                type="button"
                onClick={onDistributeAutomatically}
                className="text-xs font-medium text-mcqc-petrol hover:underline"
              >
                Distribuir automático ({nio(totalApplied)})
              </button>
            )}
          </div>

          {loadingInvoices ? (
            <p className="text-xs text-slate-400">Cargando facturas pendientes...</p>
          ) : candidateInvoices.length === 0 ? (
            <p className="text-xs text-slate-400">
              Este cliente no tiene facturas pendientes en {company}.
            </p>
          ) : (
            <div className="max-h-48 overflow-y-auto divide-y divide-slate-100">
              {candidateInvoices.map((inv) => {
                const selected = allocations.find((a) => a.invoice_id === inv.id);
                return (
                  <div
                    key={inv.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                  >
                    <label className="flex items-center gap-2 cursor-pointer min-w-0">
                      <input
                        type="checkbox"
                        checked={Boolean(selected)}
                        onChange={() => onToggleInvoice(inv)}
                        className="h-4 w-4 shrink-0"
                      />
                      <span className="font-mono font-semibold text-mcqc-dark">
                        #{inv.invoice_number}
                      </span>
                      <span className="text-slate-400 font-mono">
                        {fmtDate(inv.invoice_date)}
                      </span>
                      <span className="text-slate-500 font-mono">
                        · Saldo: <strong className="text-rose-700">{nio(inv.available_balance)}</strong>
                      </span>
                    </label>

                    {selected && allocations.length > 1 && (
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-400">Aplicar C$</span>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={selected.applied_amount}
                          onChange={(e) =>
                            onUpdateAllocationAmount(inv.id, e.target.value)
                          }
                          placeholder="0.00"
                          className="w-28 rounded-md border border-slate-200 px-2 py-1 text-right font-mono text-xs outline-none focus:border-mcqc-petrol"
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {allocations.length > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 pt-2 text-xs font-mono">
              <span className="text-slate-500">Suma por factura:</span>
              <span
                className={
                  Math.abs(totalDistributed - totalApplied) <= 0.01
                    ? 'font-semibold text-emerald-700'
                    : 'font-semibold text-rose-600'
                }
              >
                {nio(totalDistributed)} / {nio(totalApplied)}
              </span>
            </div>
          )}
        </div>
      )}

      {allocations.length > 0 && (
        <div className="grid grid-cols-2 gap-3 pt-1 sm:grid-cols-4 text-xs">
          <div>
            <div className="text-slate-500">Subtotal</div>
            <div className="font-semibold text-slate-800">
              {nio(totalSelectedSubtotal)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">IVA</div>
            <div className="font-semibold text-slate-800">
              {nio(totalIvaNio)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Total facturas</div>
            <div className="font-semibold text-slate-800">
              {nio(totalSelectedInvoiceAmount)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Saldo pendiente</div>
            <div className="font-semibold text-rose-700">
              {nio(totalAvailableBalance)}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
