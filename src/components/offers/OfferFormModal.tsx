import type { FormEvent } from 'react';
import { Building2, UserPlus } from 'lucide-react';
import { fmtPercent, nio, usd } from '../../lib/format';
import { COUNTRIES, formatRucInput } from '../../lib/validators';
import type {
  Company,
  NormItem,
  ServiceCatalogOption,
  ServiceItem,
} from '../../lib/types';
import ClientSearchInput from '../ClientSearchInput';
import DateInput from '../DateInput';
import Modal from '../Modal';
import OfferItemsEditor from '../OfferItemsEditor';
import {
  INPUT_CLS,
  noEnter,
  OFFER_STATUS,
  STAGES,
  type ContactOption,
  type DiscountType,
  type FormState,
  type Offer,
  type OfferClient,
  type OfferDiscountBreakdown,
  type OfferStatus,
  type Stage,
} from './offerUtils';

interface OfferFormModalProps {
  open: boolean;
  editing: Offer | null;
  form: FormState;
  formError: string | null;
  saving: boolean;
  loadingItems: boolean;
  suggestedCode: string | null;
  formOwnerNames: string[];
  clients: OfferClient[];
  contactOptions: ContactOption[];
  departments: Record<string, string>;
  services: ServiceItem[];
  catalogOptions: ServiceCatalogOption[];
  norms: NormItem[];
  previewRate: number;
  previewIvaRate: number;
  previewDiscount: OfferDiscountBreakdown;
  previewSubtotalNio: number;
  previewIvaNio: number;
  previewTotalNio: number;
  previewUsd: number;
  previewIvaUsd: number;
  previewTotalUsd: number;
  clientPanel: boolean;
  ncLegal: string;
  ncTrade: string;
  ncCountry: string;
  ncRuc: string;
  contactPanel: boolean;
  nkFirst: string;
  nkLast: string;
  nkDept: string;
  nkEmail: string;
  nkWhatsapp: string;
  miniError: string | null;
  miniSaving: boolean;
  onClose: () => void;
  onSubmit: (e: FormEvent) => void;
  onSetField: <K extends keyof FormState>(key: K, value: FormState[K]) => void;
  onDateChange: (iso: string) => void;
  onCodeChange: (code: string) => void;
  onSelectClient: (clientId: string) => void;
  onIvaExemptChange: (checked: boolean) => void;
  onToggleClientPanel: () => void;
  onToggleContactPanel: () => void;
  onNcLegalChange: (v: string) => void;
  onNcTradeChange: (v: string) => void;
  onNcCountryChange: (v: string) => void;
  onNcRucChange: (v: string) => void;
  onSaveNewClient: () => void;
  onNkFirstChange: (v: string) => void;
  onNkLastChange: (v: string) => void;
  onNkDeptChange: (v: string) => void;
  onNkEmailChange: (v: string) => void;
  onNkWhatsappChange: (v: string) => void;
  onSaveNewContact: () => void;
}

export default function OfferFormModal({
  open,
  editing,
  form,
  formError,
  saving,
  loadingItems,
  suggestedCode,
  formOwnerNames,
  clients,
  contactOptions,
  departments,
  services,
  catalogOptions,
  norms,
  previewRate,
  previewIvaRate,
  previewDiscount,
  previewSubtotalNio,
  previewIvaNio,
  previewTotalNio,
  previewUsd,
  previewIvaUsd,
  previewTotalUsd,
  clientPanel,
  ncLegal,
  ncTrade,
  ncCountry,
  ncRuc,
  contactPanel,
  nkFirst,
  nkLast,
  nkDept,
  nkEmail,
  nkWhatsapp,
  miniError,
  miniSaving,
  onClose,
  onSubmit,
  onSetField,
  onDateChange,
  onCodeChange,
  onSelectClient,
  onIvaExemptChange,
  onToggleClientPanel,
  onToggleContactPanel,
  onNcLegalChange,
  onNcTradeChange,
  onNcCountryChange,
  onNcRucChange,
  onSaveNewClient,
  onNkFirstChange,
  onNkLastChange,
  onNkDeptChange,
  onNkEmailChange,
  onNkWhatsappChange,
  onSaveNewContact,
}: OfferFormModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Editar Oferta' : 'Nueva Oferta'}
      maxWidth="lg"
    >
      <form onSubmit={onSubmit} className="space-y-3">
        {formError && (
          <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">
            {formError}
          </div>
        )}

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Empresa *
          </label>

          <div className="inline-flex gap-1 rounded-xl bg-slate-200/70 p-1">
            {(['MC', 'QC'] as Company[]).map((company) => (
              <button
                key={company}
                type="button"
                onClick={() => onSetField('company', company)}
                className={`rounded-lg px-4 py-1.5 text-sm font-semibold transition-colors ${
                  form.company === company
                    ? 'bg-mcqc-dark text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {company}
              </button>
            ))}
          </div>
        </div>

        <div
          className={`grid gap-2 ${
            form.company === 'QC' || form.llc_code.trim() !== ''
              ? 'grid-cols-1 sm:grid-cols-3'
              : 'grid-cols-2'
          }`}
        >
          <label className="text-xs text-slate-500">
            Fecha *
            <DateInput
              required
              value={form.prepared_date}
              onChange={onDateChange}
              className={`mt-0.5 ${INPUT_CLS} text-slate-800`}
            />
          </label>

          <label className="text-xs text-slate-500">
            Código *
            <input
              required
              placeholder={suggestedCode || 'OTF_26001'}
              value={form.offer_code}
              onChange={(event) => onCodeChange(event.target.value)}
              className={`mt-0.5 ${INPUT_CLS} font-mono text-slate-800`}
            />
          </label>

          {(form.company === 'QC' || form.llc_code.trim() !== '') && (
            <label className="text-xs text-slate-500">
              Código LL-C (opcional)
              <input
                type="text"
                inputMode="numeric"
                maxLength={7}
                pattern="\d{7}"
                placeholder="Ej. 5050331"
                value={form.llc_code}
                onChange={(event) =>
                  onSetField(
                    'llc_code',
                    event.target.value.replace(/\D/g, '').slice(0, 7)
                  )
                }
                className={`mt-0.5 ${INPUT_CLS} font-mono text-slate-800`}
              />
            </label>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Responsable *
            </label>
            <select
              required
              value={form.owner}
              onChange={(e) => onSetField('owner', e.target.value)}
              className={`${INPUT_CLS} bg-white`}
            >
              <option value="">Selecciona...</option>
              {formOwnerNames.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Estado
            </label>
            <select
              value={form.status}
              onChange={(e) =>
                onSetField('status', e.target.value as OfferStatus)
              }
              className={`${INPUT_CLS} bg-white`}
            >
              {(Object.keys(OFFER_STATUS) as OfferStatus[])
                .filter((k) => k !== 'anulada' || form.status === 'anulada')
                .map((k) => (
                  <option key={k} value={k}>
                    {OFFER_STATUS[k]}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Etapa
            </label>
            <select
              value={form.stage}
              onChange={(e) => onSetField('stage', e.target.value as Stage)}
              className={`${INPUT_CLS} bg-white`}
            >
              {(Object.keys(STAGES) as Stage[]).map((k) => (
                <option key={k} value={k}>
                  {STAGES[k]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-medium text-slate-700">
                Cliente *
              </span>
              <button
                type="button"
                onClick={onToggleClientPanel}
                className="inline-flex items-center gap-1 text-xs text-mcqc-petrol hover:underline"
              >
                <Building2 className="w-3 h-3" />{' '}
                {clientPanel ? 'Cancelar' : '+ Nuevo cliente'}
              </button>
            </div>
            <ClientSearchInput
              clients={clients}
              value={form.client_id}
              onChange={onSelectClient}
              placeholder="Buscar cliente por nombre o RUC"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-medium text-slate-700">
                Contacto *
              </span>
              {form.client_id && (
                <button
                  type="button"
                  onClick={onToggleContactPanel}
                  className="inline-flex items-center gap-1 text-xs text-mcqc-petrol hover:underline"
                >
                  <UserPlus className="w-3 h-3" />{' '}
                  {contactPanel ? 'Cancelar' : '+ Nuevo contacto'}
                </button>
              )}
            </div>
            <select
              required
              disabled={!form.client_id}
              value={form.contact_id}
              onChange={(e) => onSetField('contact_id', e.target.value)}
              className={`${INPUT_CLS} bg-white disabled:bg-slate-50`}
            >
              <option value="">
                {form.client_id
                  ? 'Selecciona contacto...'
                  : 'Elige primero un cliente'}
              </option>
              {contactOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.full_name} ({departments[c.department] || c.department})
                  {c.is_primary ? ' ★' : ''}
                </option>
              ))}
            </select>
          </div>
        </div>

        {clientPanel && (
          <div
            onKeyDown={noEnter}
            className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2"
          >
            <p className="text-xs font-semibold text-mcqc-dark">
              Alta rápida de cliente
            </p>
            {miniError && (
              <p className="text-xs text-rose-700">{miniError}</p>
            )}
            <div className="space-y-1">
              <input
                placeholder="Razón social * (ej: EMPRESA, S. A.)"
                value={ncLegal}
                onChange={(e) => onNcLegalChange(e.target.value.toUpperCase())}
                className={`${INPUT_CLS} uppercase`}
              />
              <p className="text-[11px] text-slate-500">
                Solo mayúsculas. Para S. A. usa el formato exacto:{' '}
                <span className="font-mono font-medium text-slate-700">
                  EMPRESA, S. A.
                </span>{' '}
                (coma, espacio, S., espacio, A.).
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={ncCountry}
                onChange={(e) => {
                  const next = e.target.value;
                  onNcCountryChange(next);
                  if (next === 'NI')
                    onNcRucChange(formatRucInput(ncRuc, 'NI'));
                }}
                className={`${INPUT_CLS} bg-white`}
              >
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
              <input
                placeholder={
                  ncCountry === 'NI'
                    ? 'RUC (14 chars) *'
                    : 'RUC / ID fiscal *'
                }
                value={ncRuc}
                maxLength={ncCountry === 'NI' ? 14 : 40}
                onChange={(e) =>
                  onNcRucChange(formatRucInput(e.target.value, ncCountry))
                }
                className={`${INPUT_CLS} font-mono uppercase`}
              />
            </div>
            <input
              placeholder="Nombre comercial"
              value={ncTrade}
              onChange={(e) => onNcTradeChange(e.target.value.toUpperCase())}
              className={`${INPUT_CLS} uppercase`}
            />
            <div className="flex justify-end">
              <button
                type="button"
                disabled={miniSaving}
                onClick={onSaveNewClient}
                className="px-3 py-1.5 text-xs font-medium bg-mcqc-petrol text-white rounded-lg"
              >
                {miniSaving ? 'Guardando...' : 'Crear cliente'}
              </button>
            </div>
          </div>
        )}

        {contactPanel && (
          <div
            onKeyDown={noEnter}
            className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2"
          >
            <p className="text-xs font-semibold text-mcqc-dark">
              Alta rápida de contacto
            </p>
            {miniError && (
              <p className="text-xs text-rose-700">{miniError}</p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <input
                placeholder="Nombre *"
                value={nkFirst}
                onChange={(e) => onNkFirstChange(e.target.value)}
                className={INPUT_CLS}
              />
              <input
                placeholder="Apellido *"
                value={nkLast}
                onChange={(e) => onNkLastChange(e.target.value)}
                className={INPUT_CLS}
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={nkDept}
                onChange={(e) => onNkDeptChange(e.target.value)}
                className={`${INPUT_CLS} bg-white`}
              >
                {Object.entries(departments).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              <input
                placeholder="Correo"
                value={nkEmail}
                onChange={(e) => onNkEmailChange(e.target.value)}
                className={INPUT_CLS}
              />
              <input
                placeholder="WhatsApp"
                value={nkWhatsapp}
                onChange={(e) => onNkWhatsappChange(e.target.value)}
                className={INPUT_CLS}
              />
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={miniSaving}
                onClick={onSaveNewContact}
                className="px-3 py-1.5 text-xs font-medium bg-mcqc-petrol text-white rounded-lg"
              >
                {miniSaving ? 'Guardando...' : 'Crear contacto'}
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2">
          <OfferItemsEditor
            items={form.items}
            services={services}
            catalogOptions={catalogOptions}
            norms={norms}
            rate={previewRate}
            company={form.company}
            inputClassName={INPUT_CLS}
            compactLayout
            onChange={(items) => onSetField('items', items)}
          />
          {loadingItems && (
            <p className="text-xs text-slate-500">
              Cargando líneas de servicio...
            </p>
          )}
        </div>

        <div className="space-y-3">
          {!form.discount_enabled ? (
            <div>
              <button
                type="button"
                onClick={() =>
                  onSetField('discount_enabled', true)
                }
                className="text-xs font-medium text-mcqc-petrol hover:text-mcqc-dark hover:underline"
              >
                + Agregar descuento
              </button>
            </div>
          ) : (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-mcqc-dark">
                  Descuento sobre subtotal
                </p>

                <button
                  type="button"
                  onClick={() => {
                    onSetField('discount_enabled', false);
                    onSetField('discount_value', '');
                  }}
                  className="text-xs font-medium text-rose-600 hover:underline"
                >
                  Quitar descuento
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[11px] text-slate-500">
                    Tipo
                  </label>
                  <select
                    value={form.discount_type}
                    onChange={(e) =>
                      onSetField(
                        'discount_type',
                        e.target.value as DiscountType
                      )
                    }
                    className={`${INPUT_CLS} bg-white`}
                  >
                    <option value="percent">Porcentaje (%)</option>
                    <option value="usd">Monto fijo (US$)</option>
                    <option value="nio">Monto fijo (C$)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] text-slate-500">
                    {form.discount_type === 'percent'
                      ? 'Porcentaje'
                      : form.discount_type === 'usd'
                        ? 'Monto en US$'
                        : 'Monto en C$'}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max={form.discount_type === 'percent' ? 100 : undefined}
                    placeholder={
                      form.discount_type === 'percent'
                        ? 'Ej. 10'
                        : 'Ej. 50.00'
                    }
                    value={form.discount_value}
                    onChange={(e) =>
                      onSetField('discount_value', e.target.value)
                    }
                    className={`${INPUT_CLS} bg-white font-mono`}
                  />
                </div>
              </div>

              {previewDiscount.hasDiscount && (
                <p className="text-[11px] text-slate-500">
                  Equivale a{' '}
                  <span className="font-mono font-medium text-slate-700">
                    -{usd(previewDiscount.discountUsd)}
                  </span>{' '}
                  /{' '}
                  <span className="font-mono font-medium text-slate-700">
                    -{nio(previewDiscount.discountNio)}
                  </span>{' '}
                  <span className="text-slate-400">
                    ({previewDiscount.percentLabel})
                  </span>
                </p>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={form.iva_exempt}
                onChange={(e) => onIvaExemptChange(e.target.checked)}
              />
              Oferta exonerada de IVA (IVA 0 %)
            </label>

            {clients.find((c) => c.id === form.client_id)?.is_iva_exempt && (
              <p className="text-xs text-amber-700">
                Este cliente está configurado como exonerado de IVA.
              </p>
            )}
          </div>

          {!form.iva_exempt && (
            <div>
              <label className="mb-1 block text-xs text-slate-500">
                IVA manual en C$ (opcional — dejar vacío para cálculo
                automático del {fmtPercent(previewIvaRate)} %)
              </label>

              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="Automático"
                value={form.iva_override}
                onChange={(e) => onSetField('iva_override', e.target.value)}
                className={`${INPUT_CLS} font-mono`}
              />
            </div>
          )}

          {previewDiscount.hasDiscount ? (
            <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm tabular-nums">
              <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 text-xs text-slate-500">
                <span>Subtotal</span>
                <span className="text-right font-mono">
                  {usd(previewDiscount.grossUsd)}
                </span>
                <span className="text-right font-mono">
                  {nio(previewDiscount.grossNio)}
                </span>
              </div>

              <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 text-xs text-rose-700">
                <span>
                  Descuento{' '}
                  <span className="text-[11px] text-slate-400">
                    ({previewDiscount.percentLabel})
                  </span>
                </span>
                <span className="text-right font-mono">
                  -{usd(previewDiscount.discountUsd)}
                </span>
                <span className="text-right font-mono">
                  -{nio(previewDiscount.discountNio)}
                </span>
              </div>

              <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 border-t border-slate-200 pt-1.5 text-xs font-medium text-slate-700">
                <span>Subtotal con descuento</span>
                <span className="text-right font-mono">
                  {usd(previewUsd)}
                </span>
                <span className="text-right font-mono">
                  {nio(previewSubtotalNio)}
                </span>
              </div>

              <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 text-xs text-slate-500">
                <span>IVA {fmtPercent(previewIvaRate)} %</span>
                <span className="text-right font-mono">
                  {usd(previewIvaUsd)}
                </span>
                <span className="text-right font-mono">
                  {nio(previewIvaNio)}
                </span>
              </div>

              <div className="grid grid-cols-[1fr_auto_auto] items-center gap-x-4 border-t border-slate-300 pt-1.5 font-bold text-mcqc-dark">
                <span>Total</span>
                <span className="text-right font-mono text-xs text-slate-600">
                  {usd(previewTotalUsd)}
                </span>
                <span className="text-right font-mono">
                  {nio(previewTotalNio)}
                </span>
              </div>
            </div>
          ) : (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-sm tabular-nums">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <p className="font-sans text-[11px] text-slate-400">
                    Subtotal
                  </p>
                  <p className="font-medium">{nio(previewSubtotalNio)}</p>
                </div>

                <div>
                  <p className="font-sans text-[11px] text-slate-400">
                    IVA {fmtPercent(previewIvaRate)} %
                  </p>
                  <p className="font-medium">{nio(previewIvaNio)}</p>
                </div>

                <div>
                  <p className="font-sans text-[11px] text-slate-400">Total</p>
                  <p className="font-bold text-mcqc-dark">
                    {nio(previewTotalNio)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 border-t border-slate-200 pt-2 text-xs text-slate-500">
                <p>{usd(previewUsd)}</p>
                <p>{usd(previewIvaUsd)}</p>
                <p className="font-semibold text-slate-600">
                  {usd(previewTotalUsd)}
                </p>
              </div>
            </div>
          )}
        </div>

        <input
          placeholder="Detalle / alcance específico (opcional)"
          value={form.description}
          onChange={(e) => onSetField('description', e.target.value)}
          className={INPUT_CLS}
        />
        <input
          placeholder="Enlace Drive / carpeta de oferta (https://...)"
          value={form.drive_url}
          onChange={(e) => onSetField('drive_url', e.target.value)}
          className={INPUT_CLS}
        />
        <textarea
          rows={2}
          placeholder="Observaciones"
          value={form.observations}
          onChange={(e) => onSetField('observations', e.target.value)}
          className={INPUT_CLS}
        />

        {formError && (
          <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">
            {formError}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm bg-slate-100 rounded-lg"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving || loadingItems}
            className="px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark disabled:opacity-60"
          >
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
