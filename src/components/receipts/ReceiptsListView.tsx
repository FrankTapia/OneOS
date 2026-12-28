import { Ban, Pencil, RotateCcw } from 'lucide-react';
import { fmtDate, nio } from '../../lib/format';
import { PAYMENT_METHOD_LABELS, type ReceiptRow } from './receiptUtils';

interface ReceiptsListViewProps {
  receipts: ReceiptRow[];
  loading: boolean;
  isAdmin: boolean;
  editLoading: boolean;
  onVoid: (receipt: ReceiptRow) => void;
  onEdit: (receipt: ReceiptRow) => void;
  onReopen: (receipt: ReceiptRow) => void;
}

export default function ReceiptsListView({
  receipts,
  loading,
  isAdmin,
  editLoading,
  onVoid,
  onEdit,
  onReopen,
}: ReceiptsListViewProps) {
  return (
    <>
      {/* Escritorio */}
      <div className="hidden overflow-hidden rounded-xl border border-slate-200 bg-white md:block">
        <table className="w-full table-fixed text-sm">
          <colgroup>
            <col className="w-[8%]" />
            <col className="w-[8%]" />
            <col className="w-[9%]" />
            <col className="w-[22%]" />
            <col className="w-[9%]" />
            <col className="w-[10%]" />
            <col className="w-[10%]" />
            <col className="w-[7%]" />
            <col className="w-[10%]" />
            <col className="w-[7%]" />
          </colgroup>

          <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
            <tr>
              <th className="whitespace-nowrap px-2 py-3">N.º</th>
              <th className="whitespace-nowrap px-2 py-3">Fecha</th>
              <th className="whitespace-nowrap px-2 py-3">Factura</th>
              <th className="px-2 py-3">Cliente</th>
              <th className="whitespace-nowrap px-2 py-3">Forma de pago</th>
              <th className="whitespace-nowrap px-2 py-3 text-right">
                Recibido
              </th>
              <th className="whitespace-nowrap px-2 py-3 text-right">
                Retenciones
              </th>
              <th className="whitespace-nowrap px-2 py-3 text-right">
                Ajuste
              </th>
              <th className="whitespace-nowrap px-2 py-3 text-right">
                Acreditado
              </th>
              <th className="whitespace-nowrap px-2 py-3 text-center">
                Acciones
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {receipts.map((receipt) => {
              const isVoided = receipt.status === 'anulado';
              const isLinked =
                receipt.invoice_numbers_list.length > 0 && Boolean(receipt.client_id);

              const totalWithholdings =
                receipt.municipal_withholding + receipt.income_tax_withholding;

              return (
                <tr key={receipt.id} className="hover:bg-slate-50">
                  <td className="max-w-0 px-2 py-2.5">
                    <div
                      className={`truncate font-mono font-semibold ${
                        isVoided
                          ? 'text-rose-700 line-through'
                          : 'text-mcqc-dark'
                      }`}
                      title={receipt.receipt_number}
                    >
                      {receipt.receipt_number}
                    </div>
                    {!isVoided && !isLinked && (
                      <p className="text-[10px] font-medium text-amber-700 leading-tight">
                        Por vincular
                      </p>
                    )}
                  </td>

                  <td className="whitespace-nowrap px-2 py-2.5 font-mono text-xs text-slate-600">
                    {fmtDate(receipt.receipt_date)}
                  </td>

                  <td
                    className="max-w-0 px-2 py-2.5 font-mono text-xs text-slate-600"
                    title={receipt.invoice_number}
                  >
                    <div className="truncate">
                      {isVoided && receipt.invoice_numbers_list.length === 0
                        ? '—'
                        : receipt.invoice_number}
                    </div>
                  </td>

                  <td className="max-w-0 px-2 py-2.5">
                    {isVoided ? (
                      <div
                        className="truncate text-xs font-medium text-rose-700"
                        title={receipt.void_reason || 'Sin motivo'}
                      >
                        ANULADO — {receipt.void_reason || 'Sin motivo'}
                      </div>
                    ) : !isLinked ? (
                      <div className="truncate text-xs font-medium text-amber-700">
                        {receipt.legal_name || 'Pendiente de vincular'}
                      </div>
                    ) : (
                      <div
                        className="truncate font-medium text-slate-700"
                        title={receipt.legal_name}
                      >
                        {receipt.legal_name}
                      </div>
                    )}
                  </td>

                  <td className="px-2 py-2.5 text-xs text-slate-600">
                    {isVoided
                      ? '—'
                      : receipt.payment_method
                        ? PAYMENT_METHOD_LABELS[receipt.payment_method]
                        : '—'}
                  </td>

                  <td className="whitespace-nowrap px-2 py-2.5 text-right font-mono text-slate-700">
                    {isVoided ? '—' : nio(receipt.amount_received)}
                  </td>

                  <td className="px-2 py-2.5 text-right font-mono text-slate-700">
                    {isVoided ? '—' : nio(totalWithholdings)}
                  </td>

                  <td className="whitespace-nowrap px-2 py-2.5 text-right font-mono text-violet-700">
                    {isVoided
                      ? '—'
                      : receipt.adjustment_nio > 0
                        ? nio(receipt.adjustment_nio)
                        : '—'}
                  </td>

                  <td className="px-2 py-2.5 text-right font-mono font-semibold text-mcqc-dark">
                    {isVoided ? '—' : nio(receipt.total_applied)}
                  </td>

                  <td className="px-2 py-2.5">
                    <div className="flex items-center justify-center gap-1">
                      {!isVoided ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onVoid(receipt)}
                            title="Anular recibo"
                            aria-label="Anular recibo"
                            className="rounded-lg p-1.5 text-rose-700 hover:bg-rose-50"
                          >
                            <Ban size={15} />
                          </button>

                          <button
                            type="button"
                            onClick={() => onEdit(receipt)}
                            disabled={editLoading}
                            title={isLinked ? 'Editar recibo' : 'Vincular / Editar recibo'}
                            aria-label="Editar recibo"
                            className="rounded-lg p-1.5 text-mcqc-petrol hover:bg-slate-50 disabled:opacity-50"
                          >
                            <Pencil size={15} />
                          </button>
                        </>
                      ) : (
                        isAdmin && (
                          <button
                            type="button"
                            onClick={() => onReopen(receipt)}
                            title="Reabrir recibo (solo administrador)"
                            aria-label="Reabrir recibo"
                            className="rounded-lg p-1.5 text-mcqc-petrol hover:bg-slate-50"
                          >
                            <RotateCcw size={15} />
                          </button>
                        )
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {!loading && receipts.length === 0 && (
          <div className="px-4 py-10 text-center text-slate-500">
            No hay recibos en esta vista.
          </div>
        )}

        {loading && (
          <div className="px-4 py-10 text-center text-slate-500">
            Cargando recibos...
          </div>
        )}
      </div>

      {/* Móvil */}
      <div className="space-y-3 md:hidden">
        {receipts.map((receipt) => {
          const isVoided = receipt.status === 'anulado';
          const isLinked =
            receipt.invoice_numbers_list.length > 0 && Boolean(receipt.client_id);

          const totalWithholdings =
            receipt.municipal_withholding + receipt.income_tax_withholding;

          return (
            <div
              key={receipt.id}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div
                    className={`font-mono font-semibold ${
                      isVoided ? 'text-rose-700 line-through' : 'text-mcqc-dark'
                    }`}
                  >
                    #{receipt.receipt_number}
                  </div>

                  <div className="text-xs text-slate-500">
                    {fmtDate(receipt.receipt_date)}
                  </div>
                </div>

                {isVoided ? (
                  <span className="rounded-full bg-rose-100 px-2 py-1 text-xs font-semibold text-rose-700">
                    Anulado
                  </span>
                ) : !isLinked ? (
                  <span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-800">
                    Por vincular
                  </span>
                ) : (
                  <span className="rounded-full bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-700">
                    Vigente
                  </span>
                )}
              </div>

              {isVoided ? (
                <p className="mt-3 text-xs font-medium text-rose-700">
                  ANULADO — {receipt.void_reason || 'Sin motivo'}
                </p>
              ) : (
                <div className="mt-3 space-y-1 text-sm">
                  <div>
                    <span className="text-slate-500">Factura(s): </span>
                    <span className="font-mono">{receipt.invoice_number}</span>
                  </div>

                  <div className="truncate">
                    <span className="text-slate-500">Cliente: </span>
                    {receipt.legal_name || 'Pendiente de vincular'}
                  </div>

                  <div>
                    <span className="text-slate-500">Forma de pago: </span>
                    {receipt.payment_method
                      ? PAYMENT_METHOD_LABELS[receipt.payment_method]
                      : '—'}
                  </div>

                  <div className="grid grid-cols-4 gap-2 border-t border-slate-100 pt-3 text-right font-mono text-xs">
                    <div>
                      <div className="text-slate-400">Recibido</div>
                      <div>{nio(receipt.amount_received)}</div>
                    </div>

                    <div>
                      <div className="text-slate-400">Retenciones</div>
                      <div>{nio(totalWithholdings)}</div>
                    </div>

                    <div>
                      <div className="text-slate-400">Ajuste</div>
                      <div className="text-violet-700">
                        {receipt.adjustment_nio > 0
                          ? nio(receipt.adjustment_nio)
                          : '—'}
                      </div>
                    </div>

                    <div>
                      <div className="text-slate-400">Acreditado</div>
                      <div className="font-semibold">
                        {nio(receipt.total_applied)}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-3 flex items-center gap-1">
                {isVoided ? (
                  isAdmin && (
                    <button
                      type="button"
                      onClick={() => onReopen(receipt)}
                      title="Reabrir recibo"
                      aria-label="Reabrir recibo"
                      className="rounded-lg p-1.5 text-mcqc-petrol hover:bg-slate-100"
                    >
                      <RotateCcw size={15} />
                    </button>
                  )
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onVoid(receipt)}
                      title="Anular recibo"
                      aria-label="Anular recibo"
                      className="rounded-lg p-1.5 text-rose-700 hover:bg-rose-50"
                    >
                      <Ban size={15} />
                    </button>

                    <button
                      type="button"
                      onClick={() => onEdit(receipt)}
                      disabled={editLoading}
                      title="Editar / Vincular recibo"
                      aria-label="Editar recibo"
                      className="rounded-lg p-1.5 text-mcqc-petrol hover:bg-slate-100 disabled:opacity-50"
                    >
                      <Pencil size={15} />
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}

        {!loading && receipts.length === 0 && (
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-10 text-center text-slate-500">
            No hay recibos en esta vista.
          </div>
        )}

        {loading && (
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-10 text-center text-slate-500">
            Cargando recibos...
          </div>
        )}
      </div>
    </>
  );
}
