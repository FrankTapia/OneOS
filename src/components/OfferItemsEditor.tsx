import { Plus, Trash2 } from 'lucide-react';
import type { NormItem, ServiceItem } from '../lib/types';
import AmountInput, { type Currency } from './AmountInput';
import ServiceNormField from './ServiceNormField';

export interface OfferItemDraft {
  service_id: string;
  norms: string[];
  total: string;
  currency: Currency;
}

interface OfferItemsEditorProps {
  items: OfferItemDraft[];
  services: ServiceItem[];
  norms: NormItem[];
  rate: number;
  inputClassName: string;
  onChange: (items: OfferItemDraft[]) => void;
}

export default function OfferItemsEditor({
  items,
  services,
  norms,
  rate,
  inputClassName,
  onChange,
}: OfferItemsEditorProps) {
  function updateItem(
    index: number,
    changes: Partial<OfferItemDraft>
  ) {
    onChange(
      items.map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, ...changes }
          : item
      )
    );
  }

  function addItem() {
    onChange([
      ...items,
      {
        service_id: '',
        norms: [],
        total: '',
        currency: 'USD',
      },
    ]);
  }

  function removeItem(index: number) {
    if (items.length === 1) return;

    onChange(items.filter((_, itemIndex) => itemIndex !== index));
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold text-mcqc-dark">
            Líneas de servicio
          </p>
          <p className="text-xs text-slate-500">
            Agrega uno o varios productos o servicios.
          </p>
        </div>

        <button
          type="button"
          onClick={addItem}
          className="inline-flex items-center gap-1 text-xs font-medium text-mcqc-petrol hover:underline"
        >
          <Plus className="h-3.5 w-3.5" />
          Agregar línea
        </button>
      </div>

      {items.map((item, index) => (
        <div
          key={index}
          className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3"
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">
              Línea {index + 1}
            </span>

            <button
              type="button"
              onClick={() => removeItem(index)}
              disabled={items.length === 1}
              className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-30"
              title="Eliminar línea"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>

          <ServiceNormField
            label="Producto / Servicio (catálogo) *"
            services={services}
            norms={norms}
            serviceId={item.service_id}
            selectedNorms={item.norms}
            selectClassName={`${inputClassName} bg-white`}
            required
            normRequired
            onServiceChange={(serviceId) =>
              updateItem(index, {
                service_id: serviceId,
                norms: [],
              })
            }
            onNormsChange={(selectedNorms) =>
              updateItem(index, {
                norms: selectedNorms,
              })
            }
          />

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Total de línea *
            </label>

            <AmountInput
              required
              value={item.total}
              currency={item.currency}
              rate={rate}
              nioRounding="nearest"
              onChange={(total, currency) =>
                updateItem(index, {
                  total,
                  currency,
                })
              }
            />
          </div>
        </div>
      ))}
    </div>
  );
}
