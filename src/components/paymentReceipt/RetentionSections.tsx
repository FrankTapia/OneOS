import { nio } from '../../lib/format';
import DateInput from '../DateInput';
import {
  INPUT_CLASS,
  SELECT_CLASS,
  type Currency,
  type FormState,
  type InvoiceAllocationItem,
  type Municipality,
  type RetentionStatus,
  type SetFormField,
} from './types';

interface RetentionSectionsProps {
  form: FormState;
  setField: SetFormField;
  allocations: InvoiceAllocationItem[];
  automaticMunicipalWithholding: number;
  automaticIncomeTaxWithholding: number;
  municipalWithholdingNio: number;
  incomeTaxWithholdingNio: number;
  municipalitySearch: string;
  onMunicipalitySearchChange: (value: string) => void;
  filteredMunicipalities: Municipality[];
  loadingMunicipalities: boolean;
}

export default function RetentionSections({
  form,
  setField,
  allocations,
  automaticMunicipalWithholding,
  automaticIncomeTaxWithholding,
  municipalWithholdingNio,
  incomeTaxWithholdingNio,
  municipalitySearch,
  onMunicipalitySearchChange,
  filteredMunicipalities,
  loadingMunicipalities,
}: RetentionSectionsProps) {
  return (
    <>
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <label className="flex cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            checked={form.apply_municipal_withholding}
            onChange={(event) => {
              const enabled = event.target.checked;

              setField('apply_municipal_withholding', enabled);

              if (!enabled) {
                setField('municipal_withholding', '');
                setField('municipal_municipality', '');
                setField('municipal_document_code', '');
                setField('municipal_received_date', '');
                onMunicipalitySearchChange('');
              }
            }}
            className="h-4 w-4"
          />

          <span className="text-sm font-semibold text-slate-800">
            Aplicar retención municipal del 1%
          </span>
        </label>

        {form.apply_municipal_withholding && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {allocations.length > 1 && (
                <label className="sm:col-span-2">
                  <span className="mb-1 block text-sm font-medium">
                    Factura asociada a la constancia municipal
                  </span>
                  <select
                    className={SELECT_CLASS}
                    value={form.municipal_invoice_id}
                    onChange={(e) => setField('municipal_invoice_id', e.target.value)}
                  >
                    {allocations.map((a) => (
                      <option key={a.invoice_id} value={a.invoice_id}>
                        Factura #{a.invoice_number}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label>
                <span className="mb-1 block text-sm font-medium">
                  Monto retenido
                </span>

                <input
                  className={INPUT_CLASS}
                  type="text"
                  inputMode="decimal"
                  value={form.municipal_withholding}
                  onChange={(event) =>
                    setField('municipal_withholding', event.target.value)
                  }
                  placeholder="0.00"
                />

                <p className="mt-1 text-xs text-slate-500">
                  Calculado sobre subtotal: {nio(automaticMunicipalWithholding)}
                  . Puedes dejarlo vacío o escribir el monto del documento
                  físico.
                </p>
              </label>

              <label>
                <span className="mb-1 block text-sm font-medium">Moneda</span>

                <select
                  className={SELECT_CLASS}
                  value={form.municipal_withholding_currency}
                  onChange={(event) =>
                    setField(
                      'municipal_withholding_currency',
                      event.target.value as Currency
                    )
                  }
                >
                  <option value="NIO">Córdobas</option>
                  <option value="USD">Dólares</option>
                </select>
              </label>

              <label>
                <span className="mb-1 block text-sm font-medium">
                  Estado de la constancia
                </span>

                <select
                  className={SELECT_CLASS}
                  value={form.municipal_status}
                  onChange={(event) =>
                    setField(
                      'municipal_status',
                      event.target.value as RetentionStatus
                    )
                  }
                >
                  <option value="pendiente">
                    Pendiente de recibir/retirar
                  </option>
                  <option value="recibida">Documento recibido</option>
                </select>
              </label>

              {form.municipal_status === 'pendiente' && (
                <label>
                  <span className="mb-1 block text-sm font-medium">
                    Situación
                  </span>

                  <select
                    className={SELECT_CLASS}
                    value={form.municipal_pending_reason}
                    onChange={(event) =>
                      setField(
                        'municipal_pending_reason',
                        event.target.value as 'por_recibir' | 'por_retirar'
                      )
                    }
                  >
                    <option value="por_recibir">
                      El cliente debe entregarla
                    </option>
                    <option value="por_retirar">Está lista para retirar</option>
                  </select>
                </label>
              )}

              {form.municipal_status === 'recibida' && (
                <label>
                  <span className="mb-1 block text-sm font-medium">
                    Fecha de retención *
                  </span>

                  <DateInput
                    required
                    value={form.municipal_retention_date}
                    onChange={(value) =>
                      setField('municipal_retention_date', value)
                    }
                  />
                </label>
              )}

              <label className="sm:col-span-2">
                <span className="mb-1 block text-sm font-medium">
                  Municipio de la retención *
                </span>

                <input
                  className={INPUT_CLASS}
                  value={form.municipal_municipality || municipalitySearch}
                  onChange={(event) => {
                    onMunicipalitySearchChange(event.target.value);
                    setField('municipal_municipality', '');
                  }}
                  placeholder={
                    loadingMunicipalities
                      ? 'Cargando municipios...'
                      : 'Buscar municipio...'
                  }
                />

                {municipalitySearch && !form.municipal_municipality && (
                  <div className="mt-1 max-h-44 overflow-y-auto rounded-lg border bg-white shadow">
                    {filteredMunicipalities.map((municipality) => (
                      <button
                        key={municipality.id}
                        type="button"
                        onClick={() => {
                          setField('municipal_municipality', municipality.name);
                          onMunicipalitySearchChange(municipality.name);
                        }}
                        className="block w-full px-3 py-2 text-left text-sm hover:bg-slate-50"
                      >
                        <b>{municipality.name}</b>{' '}
                        <span className="text-xs text-slate-500">
                          · {municipality.department}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </label>

              {form.municipal_status === 'recibida' && (
                <>
                  <label>
                    <span className="mb-1 block text-sm font-medium">
                      Código de constancia *
                    </span>

                    <input
                      className={INPUT_CLASS}
                      value={form.municipal_document_code}
                      onChange={(event) =>
                        setField('municipal_document_code', event.target.value)
                      }
                    />
                  </label>

                  <label>
                    <span className="mb-1 block text-sm font-medium">
                      Fecha de recepción de la retención
                      <span className="ml-1 text-xs font-normal text-slate-500">
                        (opcional)
                      </span>
                    </span>

                    <DateInput
                      value={form.municipal_received_date}
                      onChange={(value) =>
                        setField('municipal_received_date', value)
                      }
                    />
                  </label>
                </>
              )}
            </div>

            <p className="text-sm">
              Equivalente en córdobas:{' '}
              <strong>{nio(municipalWithholdingNio)}</strong>
            </p>
          </div>
        )}
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <label className="flex cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            checked={form.apply_income_tax_withholding}
            onChange={(event) => {
              const enabled = event.target.checked;

              setField('apply_income_tax_withholding', enabled);

              if (!enabled) {
                setField('income_tax_withholding', '');
                setField('income_tax_document_code', '');
                setField('income_tax_received_date', '');
              }
            }}
            className="h-4 w-4"
          />

          <span className="text-sm font-semibold text-slate-800">
            Aplicar retención IR del 2%
          </span>
        </label>

        {form.apply_income_tax_withholding && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {allocations.length > 1 && (
                <label className="sm:col-span-2">
                  <span className="mb-1 block text-sm font-medium">
                    Factura asociada a la constancia IR
                  </span>
                  <select
                    className={SELECT_CLASS}
                    value={form.income_tax_invoice_id}
                    onChange={(e) => setField('income_tax_invoice_id', e.target.value)}
                  >
                    {allocations.map((a) => (
                      <option key={a.invoice_id} value={a.invoice_id}>
                        Factura #{a.invoice_number}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label>
                <span className="mb-1 block text-sm font-medium">
                  Monto retenido
                </span>

                <input
                  className={INPUT_CLASS}
                  type="text"
                  inputMode="decimal"
                  value={form.income_tax_withholding}
                  onChange={(event) =>
                    setField('income_tax_withholding', event.target.value)
                  }
                  placeholder="0.00"
                />

                <p className="mt-1 text-xs text-slate-500">
                  Calculado sobre subtotal: {nio(automaticIncomeTaxWithholding)}
                  . Puedes dejarlo vacío o escribir el monto del documento
                  físico.
                </p>
              </label>

              <label>
                <span className="mb-1 block text-sm font-medium">Moneda</span>

                <select
                  className={SELECT_CLASS}
                  value={form.income_tax_withholding_currency}
                  onChange={(event) =>
                    setField(
                      'income_tax_withholding_currency',
                      event.target.value as Currency
                    )
                  }
                >
                  <option value="NIO">Córdobas</option>
                  <option value="USD">Dólares</option>
                </select>
              </label>

              <label>
                <span className="mb-1 block text-sm font-medium">
                  Estado de la constancia
                </span>

                <select
                  className={SELECT_CLASS}
                  value={form.income_tax_status}
                  onChange={(event) =>
                    setField(
                      'income_tax_status',
                      event.target.value as RetentionStatus
                    )
                  }
                >
                  <option value="pendiente">
                    Pendiente de recibir/retirar
                  </option>
                  <option value="recibida">Documento recibido</option>
                </select>
              </label>

              {form.income_tax_status === 'pendiente' && (
                <label>
                  <span className="mb-1 block text-sm font-medium">
                    Situación
                  </span>

                  <select
                    className={SELECT_CLASS}
                    value={form.income_tax_pending_reason}
                    onChange={(event) =>
                      setField(
                        'income_tax_pending_reason',
                        event.target.value as 'por_recibir' | 'por_retirar'
                      )
                    }
                  >
                    <option value="por_recibir">
                      El cliente debe entregarla
                    </option>
                    <option value="por_retirar">Está lista para retirar</option>
                  </select>
                </label>
              )}

              {form.income_tax_status === 'recibida' && (
                <label>
                  <span className="mb-1 block text-sm font-medium">
                    Fecha de retención *
                  </span>

                  <DateInput
                    required
                    value={form.income_tax_retention_date}
                    onChange={(value) =>
                      setField('income_tax_retention_date', value)
                    }
                  />
                </label>
              )}

              {form.income_tax_status === 'recibida' && (
                <>
                  <label>
                    <span className="mb-1 block text-sm font-medium">
                      Código de constancia *
                    </span>

                    <input
                      className={INPUT_CLASS}
                      value={form.income_tax_document_code}
                      onChange={(event) =>
                        setField('income_tax_document_code', event.target.value)
                      }
                    />
                  </label>

                  <label>
                    <span className="mb-1 block text-sm font-medium">
                      Fecha de recepción de la retención
                      <span className="ml-1 text-xs font-normal text-slate-500">
                        (opcional)
                      </span>
                    </span>

                    <DateInput
                      value={form.income_tax_received_date}
                      onChange={(value) =>
                        setField('income_tax_received_date', value)
                      }
                    />
                  </label>
                </>
              )}
            </div>

            <p className="text-sm">
              Equivalente en córdobas:{' '}
              <strong>{nio(incomeTaxWithholdingNio)}</strong>
            </p>
          </div>
        )}
      </div>
    </>
  );
}
