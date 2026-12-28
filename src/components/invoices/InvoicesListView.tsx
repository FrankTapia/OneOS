import { Ban, Pencil, RotateCcw } from 'lucide-react';
import { fmtDate, nio, usd } from '../../lib/format';
import { effectiveInvoiceDate, type Invoice } from './invoiceUtils';

interface InvoicesListViewProps {
  invoices: Invoice[];
  isAdmin: boolean;
  onVoid: (invoice: Invoice) => void;
  onEdit: (invoice: Invoice) => void;
}

export default function InvoicesListView({
  invoices,
  isAdmin,
  onVoid,
  onEdit,
}: InvoicesListViewProps) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
      <div className="hidden lg:grid lg:grid-cols-[90px_84px_1fr_118px_108px_132px_76px] gap-3 px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
        <span>N.º</span>
        <span>Fecha</span>
        <span>Cliente / Concepto</span>
        <span className="text-right">Subtotal</span>
        <span className="text-right">IVA</span>
        <span className="text-right">Total</span>
        <span className="text-right">Acciones</span>
      </div>

      <div className="divide-y divide-slate-100">
        {invoices.map((i) => {
          const isVoid = i.status === 'anulada';
          const displayDate = fmtDate(effectiveInvoiceDate(i));
          return (
            <div key={i.id} className="hover:bg-slate-50/70 transition-colors">
              {/* Escritorio */}
              <div className="hidden lg:grid lg:grid-cols-[90px_84px_1fr_118px_108px_132px_76px] gap-3 px-4 py-2.5 items-center text-sm">
                <div className="min-w-0">
                  <span className={`font-mono font-semibold ${isVoid ? 'text-rose-700 line-through' : 'text-mcqc-dark'}`}>
                    {i.invoice_number}
                  </span>
                  {!isVoid && i.iva_rate === 0 && (
                    <p className="text-[10px] font-medium text-amber-700 leading-tight">Exonerada</p>
                  )}
                </div>

                <span className="text-xs text-slate-500 font-mono tabular-nums">{displayDate}</span>

                <div className="min-w-0">
                  {isVoid ? (
                    <p className="text-xs font-medium text-rose-700 truncate">
                      ANULADA — {i.void_reason || 'Sin motivo'}
                    </p>
                  ) : (
                    <>
                      <p className="font-medium text-mcqc-dark truncate">{i.legal_name}</p>
                      {i.concept && (
                        <p className="text-xs text-slate-500 truncate">
                          {i.concept}
                          {i.norms && i.norms.length > 0 && <span> · {i.norms.join(', ')}</span>}
                        </p>
                      )}
                    </>
                  )}
                </div>

                <div className="text-right font-mono tabular-nums">
                  {isVoid ? (
                    <span className="text-xs text-slate-400">—</span>
                  ) : (
                    <>
                      <p className="text-xs font-medium text-slate-700 leading-tight">{nio(i.subtotal_nio)}</p>
                      <p className="text-[11px] text-slate-400 leading-tight">{usd(i.subtotal_usd)}</p>
                    </>
                  )}
                </div>

                <div className="text-right font-mono tabular-nums">
                  {isVoid ? (
                    <span className="text-xs text-slate-400">—</span>
                  ) : (
                    <>
                      <p className="text-xs font-medium text-slate-700 leading-tight">{nio(i.iva_nio)}</p>
                      <p className="text-[11px] text-slate-400 leading-tight">{usd(i.iva_usd)}</p>
                    </>
                  )}
                </div>

                <div className="text-right font-mono tabular-nums">
                  {isVoid ? (
                    <span className="text-xs text-slate-400">—</span>
                  ) : (
                    <>
                      <p className="text-sm font-semibold text-mcqc-dark leading-tight">{nio(i.total_nio)}</p>
                      <p className="text-[11px] text-slate-400 leading-tight">{usd(i.total_usd)}</p>
                    </>
                  )}
                </div>

                <div className="flex items-center justify-end gap-1">
                  {!isVoid ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onVoid(i)}
                        className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                        title="Anular factura"
                      >
                        <Ban className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(i)}
                        className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg"
                        title="Editar"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                    </>
                  ) : (
                    isAdmin && (
                      <button
                        type="button"
                        onClick={() => onEdit(i)}
                        className="p-1.5 text-mcqc-petrol hover:bg-slate-100 rounded-lg"
                        title="Reabrir factura (solo administrador)"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Móvil / Tablet */}
              <div className="lg:hidden p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm min-w-0">
                    <span className={`font-mono font-semibold ${isVoid ? 'text-rose-700 line-through' : 'text-mcqc-dark'}`}>
                      #{i.invoice_number}
                    </span>
                    <span className="text-xs text-slate-500 font-mono tabular-nums">{displayDate}</span>
                    {!isVoid && i.iva_rate === 0 && (
                      <span className="text-[11px] font-medium text-amber-700">· Exonerada</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {!isVoid ? (
                      <>
                        <button type="button" onClick={() => onVoid(i)} className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg" title="Anular">
                          <Ban className="w-4 h-4" />
                        </button>
                        <button type="button" onClick={() => onEdit(i)} className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg" title="Editar">
                          <Pencil className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      isAdmin && (
                        <button type="button" onClick={() => onEdit(i)} className="p-1.5 text-mcqc-petrol hover:bg-slate-100 rounded-lg" title="Reabrir">
                          <RotateCcw className="w-4 h-4" />
                        </button>
                      )
                    )}
                  </div>
                </div>
                <div className="min-w-0">
                  {isVoid ? (
                    <p className="text-xs font-medium text-rose-700 truncate">ANULADA — {i.void_reason || 'Sin motivo'}</p>
                  ) : (
                    <>
                      <p className="text-sm font-medium text-mcqc-dark truncate">{i.legal_name}</p>
                      {i.concept && (
                        <p className="text-xs text-slate-500 truncate">
                          {i.concept}
                          {i.norms && i.norms.length > 0 && <span> · {i.norms.join(', ')}</span>}
                        </p>
                      )}
                    </>
                  )}
                </div>
                {!isVoid && (
                  <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-slate-100 font-mono tabular-nums text-right">
                    <div className="text-left">
                      <p className="font-sans text-[10px] text-slate-400">Subtotal</p>
                      <p className="text-xs font-medium text-slate-700">{nio(i.subtotal_nio)}</p>
                      <p className="text-[11px] text-slate-400">{usd(i.subtotal_usd)}</p>
                    </div>
                    <div>
                      <p className="font-sans text-[10px] text-slate-400">IVA</p>
                      <p className="text-xs font-medium text-slate-700">{nio(i.iva_nio)}</p>
                      <p className="text-[11px] text-slate-400">{usd(i.iva_usd)}</p>
                    </div>
                    <div>
                      <p className="font-sans text-[10px] text-slate-400">Total</p>
                      <p className="text-xs font-bold text-mcqc-dark">{nio(i.total_nio)}</p>
                      <p className="text-[11px] text-slate-400">{usd(i.total_usd)}</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {invoices.length === 0 && (
          <p className="text-sm text-slate-500 p-8 text-center">No hay facturas en esta vista.</p>
        )}
      </div>
    </div>
  );
}
