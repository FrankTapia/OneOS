import type { Dispatch, FormEvent, MutableRefObject, SetStateAction } from 'react';
import { fmtPercent, nio, usd } from '../../lib/format';
import { COUNTRIES, formatRucInput } from '../../lib/validators';
import type {
  Company,
  NormItem,
  ServiceCatalogOption,
  ServiceItem,
} from '../../lib/types';
import DateInput from '../DateInput';
import ClientSearchInput from '../ClientSearchInput';
import Modal from '../Modal';
import OfferItemsEditor from '../OfferItemsEditor';
import {
  buildItemsConcept,
  INPUT_CLS,
  nextInvoiceNumber,
  type FormState,
  type Invoice,
  type InvoiceClient,
} from './invoiceUtils';

interface InvoiceFormModalProps {
  open: boolean;
  onClose: () => void;
  editing: Invoice | null;
  form: FormState;
  setForm: Dispatch<SetStateAction<FormState>>;
  setField: <K extends keyof FormState>(key: K, value: FormState[K]) => void;
  formError: string | null;
  saving: boolean;
  onSubmit: (e: FormEvent) => void;
  invoices: Invoice[];
  numberEdited: MutableRefObject<boolean>;
  formSuggestedNumber: string;
  clients: InvoiceClient[];
  selectedClient?: InvoiceClient;
  onPickClient: (id: string) => void;
  services: ServiceItem[];
  catalogOptions: ServiceCatalogOption[];
  norms: NormItem[];
  previewRate: number;
  previewIva: number;
  previewIvaOverride: number | null;
  pv: {
    subtotal: number;
    iva: number;
    total: number;
    subtotalUsd: number;
    ivaUsd: number;
    totalUsd: number;
  };
}

export default function InvoiceFormModal({
  open,
  onClose,
  editing,
  form,
  setForm,
  setField,
  formError,
  saving,
  onSubmit,
  invoices,
  numberEdited,
  formSuggestedNumber,
  clients,
  selectedClient,
  onPickClient,
  services,
  catalogOptions,
  norms,
  previewRate,
  previewIva,
  previewIvaOverride,
  pv,
}: InvoiceFormModalProps) {
  const formCompany = form.company;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`${editing ? (editing.status === 'anulada' ? 'Reabrir Factura Anulada' : 'Editar Factura') : 'Nueva Factura'} · ${formCompany}`}
      maxWidth="lg"
    >
      <form onSubmit={onSubmit} className="space-y-3">
        {editing?.status === 'anulada' && (
          <div className="p-3 text-xs bg-amber-50 text-amber-800 border border-amber-200 rounded-lg">
            Estás reabriendo una factura anulada por error. Al guardar con los datos completos volverá al estado Emitida.
          </div>
        )}
        {formError && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{formError}</div>}

        <div>
          <span className="block text-xs font-medium text-slate-700 mb-1">Empresa *</span>
          <div className="inline-flex p-1 bg-slate-200/70 rounded-xl gap-1">
            {(['MC', 'QC'] as Company[]).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setForm((f) => ({
                    ...f,
                    company: c,
                    invoice_number:
                      !editing && !numberEdited.current
                        ? nextInvoiceNumber(invoices, c)
                        : f.invoice_number,
                  }));
                }}
                className={`px-4 py-1.5 text-sm font-semibold rounded-lg transition-colors ${
                  form.company === c ? 'bg-mcqc-dark text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs text-slate-500">
            Fecha *
            <DateInput required value={form.invoice_date} onChange={(iso) => setField('invoice_date', iso)} className={`mt-0.5 ${INPUT_CLS} text-slate-800`} />
          </label>
          <label className="text-xs text-slate-500">
            Número * (único en {formCompany})
            <input
              required
              placeholder={formSuggestedNumber}
              value={form.invoice_number}
              onChange={(e) => {
                numberEdited.current = true;
                setField('invoice_number', e.target.value);
              }}
              className={`mt-0.5 ${INPUT_CLS} font-mono text-slate-800`}
            />
          </label>
        </div>

        <div>
          <label className="block text-xs text-slate-500 mb-1">
            Cliente (rellena país, RUC, razón social y exoneración de IVA)
          </label>
          <ClientSearchInput
            clients={clients}
            value={form.client_id}
            onChange={onPickClient}
            placeholder="Buscar cliente por nombre o RUC"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <select
            value={form.country}
            onChange={(e) => {
              const next = e.target.value;
              setForm((f) => ({ ...f, country: next, ruc: next === 'NI' ? formatRucInput(f.ruc, 'NI') : f.ruc }));
            }}
            className={`${INPUT_CLS} bg-white`}
          >
            {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
          </select>
          <input
            required
            placeholder={form.country === 'NI' ? 'RUC (14 chars) *' : 'RUC / ID fiscal *'}
            value={form.ruc}
            maxLength={form.country === 'NI' ? 14 : 40}
            onChange={(e) => setField('ruc', formatRucInput(e.target.value, form.country))}
            className={`${INPUT_CLS} font-mono`}
          />
        </div>

        <input required placeholder="Razón social *" value={form.legal_name} onChange={(e) => setField('legal_name', e.target.value)} className={INPUT_CLS} />

        <OfferItemsEditor
          items={form.items}
          services={services}
          catalogOptions={catalogOptions}
          norms={norms}
          rate={previewRate}
          inputClassName={INPUT_CLS}
          onChange={(items) =>
            setForm((current) => {
              const prevAuto = buildItemsConcept(current.items, services);
              const nextAuto = buildItemsConcept(items, services);
              const shouldSync =
                !current.concept.trim() ||
                current.concept.trim() === prevAuto.trim();
              return {
                ...current,
                items,
                concept:
                  prevAuto !== nextAuto && shouldSync
                    ? nextAuto
                    : current.concept,
              };
            })
          }
        />

        <textarea
          rows={2}
          placeholder="Descripción de la factura (se llena desde el catálogo, puedes editarla)"
          value={form.concept}
          onChange={(e) => setField('concept', e.target.value)}
          className={INPUT_CLS}
        />

        <div className="space-y-1.5">
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={form.iva_exempt}
              onChange={(e) => {
                const checked = e.target.checked;
                setForm((f) => ({
                  ...f,
                  iva_exempt: checked,
                  iva_override: checked ? '' : f.iva_override,
                }));
              }}
            />
            Factura exonerada de IVA (IVA 0 %)
          </label>
          {selectedClient?.is_iva_exempt && (
            <p className="text-xs text-amber-700">
              Este cliente está configurado como exonerado de IVA en su perfil.
            </p>
          )}
        </div>

        {!form.iva_exempt && (
          <div>
            <label className="block text-xs text-slate-500 mb-1">
              IVA manual en C$ (opcional — dejar vacío para cálculo automático del {fmtPercent(previewIva)} %)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              placeholder="Automático"
              value={form.iva_override}
              onChange={(e) => setField('iva_override', e.target.value)}
              className={`${INPUT_CLS} font-mono`}
            />
          </div>
        )}

        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2 text-sm font-mono tabular-nums">
          <div className="grid grid-cols-3 gap-2">
            <div>
              <p className="text-[11px] font-sans text-slate-400">Subtotal</p>
              <p className="font-medium">{nio(pv.subtotal)}</p>
            </div>
            <div>
              <p className="text-[11px] font-sans text-slate-400">
                IVA {fmtPercent(previewIva)} %{previewIvaOverride !== null ? ' (manual)' : ''}
              </p>
              <p className="font-medium">{nio(pv.iva)}</p>
            </div>
            <div>
              <p className="text-[11px] font-sans text-slate-400">Total</p>
              <p className="font-bold text-mcqc-dark">{nio(pv.total)}</p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs text-slate-500 border-t border-slate-200 pt-2">
            <p>{usd(pv.subtotalUsd)}</p>
            <p>{usd(pv.ivaUsd)}</p>
            <p className="font-semibold text-slate-600">{usd(pv.totalUsd)}</p>
          </div>
        </div>

        {formError && <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{formError}</div>}

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancelar</button>
          <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg disabled:opacity-60">
            {saving ? 'Guardando...' : editing?.status === 'anulada' ? 'Reabrir y emitir' : 'Guardar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
