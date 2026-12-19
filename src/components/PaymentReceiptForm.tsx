import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { nio, todayISO } from '../lib/format';
import DateInput from './DateInput';
import type { Company } from '../lib/types';

type Currency = 'NIO' | 'USD';
type PaymentMethod = 'transferencia' | 'cheque';
type RetentionStatus = 'pendiente' | 'recibida';
type TransferBank = 'BANPRO' | 'AVANZ';

type CheckIssuerBank =
  | 'BAC'
  | 'BANPRO'
  | 'AVANZ'
  | 'LAFISE'
  | 'BDF'
  | 'FICOHSA';

interface PaymentInvoice {
  id: string;
  company: Company;
  invoice_number: string;
  client_id: string | null;
  legal_name: string | null;
  invoice_total: number;
  balance_due: number;
}

interface Municipality {
  id: string;
  department: string;
  name: string;
  normalized_name: string;
}

interface PaymentReceiptFormProps {
  open: boolean;
  invoice: PaymentInvoice | null;
  exchangeRate: number;
  onClose: () => void;
  onSaved: () => void;
}

interface FormState {
  receipt_date: string;

  apply_municipal_withholding: boolean;
  apply_income_tax_withholding: boolean;

  amount_received: string;
  payment_currency: Currency;

  municipal_withholding: string;
  municipal_withholding_currency: Currency;
  municipal_status: RetentionStatus;
  municipal_pending_reason: 'por_recibir' | 'por_retirar';
  municipal_document_code: string;
  municipal_retention_date: string;
  municipal_received_date: string;
  municipal_municipality: string;

  income_tax_withholding: string;
  income_tax_withholding_currency: Currency;
  income_tax_status: RetentionStatus;
  income_tax_pending_reason: 'por_recibir' | 'por_retirar';
  income_tax_document_code: string;
  income_tax_retention_date: string;
  income_tax_received_date: string;

  payment_method: PaymentMethod | '';

  transfer_bank: TransferBank | '';
  transfer_currency: Currency;

  check_issuer_bank: CheckIssuerBank | '';
  check_number: string;
  check_deposit_bank: TransferBank | '';
  check_deposit_currency: Currency;

  reference: string;
  notes: string;
}

const emptyForm = (): FormState => ({
  receipt_date: todayISO(),

  apply_municipal_withholding: false,
  apply_income_tax_withholding: false,

  amount_received: '',
  payment_currency: 'NIO',

  municipal_withholding: '',
  municipal_withholding_currency: 'NIO',
  municipal_status: 'pendiente',
  municipal_pending_reason: 'por_recibir',
  municipal_document_code: '',
  municipal_retention_date: todayISO(),
  municipal_received_date: '',
  municipal_municipality: '',

  income_tax_withholding: '',
  income_tax_withholding_currency: 'NIO',
  income_tax_status: 'pendiente',
  income_tax_pending_reason: 'por_recibir',
  income_tax_document_code: '',
  income_tax_retention_date: todayISO(),
  income_tax_received_date: '',

  payment_method: '',

  transfer_bank: '',
  transfer_currency: 'NIO',

  check_issuer_bank: '',
  check_number: '',
  check_deposit_bank: '',
  check_deposit_currency: 'NIO',

  reference: 'Pago de factura',
  notes: '',
});

function moneyValue(value: string): number {
  if (!value.trim()) return 0;

  const number = Number(value);

  if (!Number.isFinite(number) || number < 0) {
    return 0;
  }

  return Math.round(number * 100) / 100;
}

function toNio(
  amount: number,
  currency: Currency,
  exchangeRate: number
): number {
  return currency === 'USD'
    ? Math.round(amount * exchangeRate * 100) / 100
    : Math.round(amount * 100) / 100;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function currencyLabel(currency: Currency): string {
  return currency === 'USD' ? 'US$' : 'C$';
}

export default function PaymentReceiptForm({
  open,
  invoice,
  exchangeRate,
  onClose,
  onSaved,
}: PaymentReceiptFormProps) {
  const [form, setForm] = useState<FormState>(emptyForm());
  const [receiptNumber, setReceiptNumber] = useState('');
  const [municipalities, setMunicipalities] = useState<Municipality[]>([]);
  const [municipalitySearch, setMunicipalitySearch] = useState('');
  const [loadingNumber, setLoadingNumber] = useState(false);
  const [loadingMunicipalities, setLoadingMunicipalities] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !invoice) return;

    setForm(emptyForm());
    setReceiptNumber('');
    setMunicipalitySearch('');
    setErrorMessage(null);

    void loadReceiptNumber();
    void loadMunicipalities();
  }, [open, invoice?.id]);

  async function loadReceiptNumber() {
    setLoadingNumber(true);

    const { data, error } = await supabase.rpc('next_receipt_number');

    setLoadingNumber(false);

    if (error) {
      setErrorMessage(
        `No se pudo obtener el número de recibo: ${error.message}`
      );
      return;
    }

    setReceiptNumber(String(data || '').padStart(4, '0'));
  }

  async function loadMunicipalities() {
    setLoadingMunicipalities(true);

    const { data, error } = await supabase
      .from('nicaragua_municipalities')
      .select('id, department, name, normalized_name')
      .eq('active', true)
      .order('name');

    setLoadingMunicipalities(false);

    if (error) {
      setErrorMessage(`No se pudieron cargar los municipios: ${error.message}`);
      return;
    }

    setMunicipalities((data || []) as Municipality[]);
  }

  function setField<K extends keyof FormState>(field: K, value: FormState[K]) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  const amountReceived = moneyValue(form.amount_received);

  const municipalWithholding = form.apply_municipal_withholding
    ? moneyValue(form.municipal_withholding)
    : 0;

  const incomeTaxWithholding = form.apply_income_tax_withholding
    ? moneyValue(form.income_tax_withholding)
    : 0;

  const amountReceivedNio = toNio(
    amountReceived,
    form.payment_currency,
    exchangeRate
  );

  const municipalWithholdingNio = toNio(
    municipalWithholding,
    form.municipal_withholding_currency,
    exchangeRate
  );

  const incomeTaxWithholdingNio = toNio(
    incomeTaxWithholding,
    form.income_tax_withholding_currency,
    exchangeRate
  );

  const totalApplied = useMemo(
    () =>
      Math.round(
        (amountReceivedNio +
          municipalWithholdingNio +
          incomeTaxWithholdingNio) *
          100
      ) / 100,
    [amountReceivedNio, municipalWithholdingNio, incomeTaxWithholdingNio]
  );

  const balanceAfterPayment = invoice
    ? Math.max(Math.round((invoice.balance_due - totalApplied) * 100) / 100, 0)
    : 0;

  const filteredMunicipalities = useMemo(() => {
    const query = normalizeText(municipalitySearch);

    return municipalities
      .filter((municipality) =>
        !query
          ? true
          : normalizeText(
              `${municipality.name} ${municipality.department}`
            ).includes(query)
      )
      .slice(0, 12);
  }, [municipalities, municipalitySearch]);

  function validateRetentionData(): string | null {
    if (form.apply_municipal_withholding && municipalWithholding > 0) {
      if (!form.municipal_municipality.trim()) {
        return 'Selecciona el municipio de la retención municipal.';
      }

      if (
        form.municipal_status === 'recibida' &&
        !form.municipal_document_code.trim()
      ) {
        return 'Escribe el código de la constancia municipal.';
      }

      if (
        form.municipal_status === 'recibida' &&
        !form.municipal_received_date
      ) {
        return 'Indica la fecha de recepción municipal.';
      }
    }

    if (form.apply_income_tax_withholding && incomeTaxWithholding > 0) {
      if (
        form.income_tax_status === 'recibida' &&
        !form.income_tax_document_code.trim()
      ) {
        return 'Escribe el código de la constancia IR.';
      }

      if (
        form.income_tax_status === 'recibida' &&
        !form.income_tax_received_date
      ) {
        return 'Indica la fecha de recepción de la constancia IR.';
      }
    }

    return null;
  }

  function validateBankData(): string | null {
    if (!form.payment_method) {
      return 'Selecciona la forma de pago.';
    }

    if (form.payment_method === 'transferencia') {
      if (!form.transfer_bank) {
        return 'Selecciona el banco receptor.';
      }

      if (form.transfer_currency !== form.payment_currency) {
        return 'La moneda de la cuenta debe coincidir con la moneda recibida.';
      }
    }

    if (form.payment_method === 'cheque') {
      if (!form.check_issuer_bank) {
        return 'Selecciona el banco emisor del cheque.';
      }

      if (!form.check_number.trim()) {
        return 'Escribe el número de cheque.';
      }

      if (!form.check_deposit_bank) {
        return 'Selecciona el banco donde se depositó.';
      }

      if (form.check_deposit_currency !== form.payment_currency) {
        return 'La moneda de depósito debe coincidir con la moneda del cheque.';
      }
    }

    return null;
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    if (!invoice) {
      setErrorMessage('No se seleccionó una factura.');
      return;
    }

    if (!invoice.client_id) {
      setErrorMessage('Esta factura no tiene un cliente asociado.');
      return;
    }

    if (!/^\d{4}$/.test(receiptNumber)) {
      setErrorMessage(
        'El número de recibo debe tener exactamente cuatro dígitos.'
      );
      return;
    }

    if (!form.receipt_date) {
      setErrorMessage('Selecciona la fecha del recibo.');
      return;
    }

    if (totalApplied <= 0) {
      setErrorMessage('Ingresa un monto recibido o una retención activa.');
      return;
    }

    if (totalApplied > invoice.balance_due) {
      setErrorMessage(
        `El total aplicado (${nio(
          totalApplied
        )}) no puede superar el saldo pendiente (${nio(invoice.balance_due)}).`
      );
      return;
    }

    const bankError = validateBankData();

    if (bankError) {
      setErrorMessage(bankError);
      return;
    }

    const retentionError = validateRetentionData();

    if (retentionError) {
      setErrorMessage(retentionError);
      return;
    }

    setSaving(true);

    const { data: receipt, error: receiptError } = await supabase
      .from('payment_receipts')
      .insert({
        company: invoice.company,
        receipt_number: receiptNumber,
        invoice_id: invoice.id,
        client_id: invoice.client_id,
        receipt_date: form.receipt_date,

        payment_currency: form.payment_currency,
        exchange_rate: exchangeRate,

        amount_received: amountReceived,
        amount_received_nio: amountReceivedNio,

        municipal_withholding: municipalWithholding,
        municipal_withholding_currency: form.municipal_withholding_currency,
        municipal_withholding_nio: municipalWithholdingNio,

        income_tax_withholding: incomeTaxWithholding,
        income_tax_withholding_currency: form.income_tax_withholding_currency,
        income_tax_withholding_nio: incomeTaxWithholdingNio,

        payment_method: form.payment_method,

        transfer_bank:
          form.payment_method === 'transferencia'
            ? form.transfer_bank || null
            : null,

        transfer_currency:
          form.payment_method === 'transferencia'
            ? form.transfer_currency
            : null,

        check_issuer_bank:
          form.payment_method === 'cheque'
            ? form.check_issuer_bank || null
            : null,

        check_number:
          form.payment_method === 'cheque' ? form.check_number.trim() : null,

        check_deposit_bank:
          form.payment_method === 'cheque'
            ? form.check_deposit_bank || null
            : null,

        check_deposit_currency:
          form.payment_method === 'cheque' ? form.check_deposit_currency : null,

        reference: form.reference.trim() || null,
        notes: form.notes.trim() || null,
      })
      .select('id')
      .single();

    if (receiptError || !receipt) {
      setSaving(false);
      setErrorMessage(
        receiptError?.code === '23505'
          ? 'Ese número de recibo ya existe.'
          : receiptError?.message || 'No se pudo guardar el recibo.'
      );
      return;
    }

    const retentionRows = [];

    if (form.apply_municipal_withholding && municipalWithholding > 0) {
      retentionRows.push({
        invoice_id: invoice.id,
        client_id: invoice.client_id,
        receipt_id: receipt.id,
        retention_type: 'municipal',
        amount: municipalWithholding,
        currency: form.municipal_withholding_currency,
        exchange_rate: exchangeRate,
        document_code:
          form.municipal_status === 'recibida'
            ? form.municipal_document_code.trim()
            : null,
        municipality: form.municipal_municipality.trim(),
        document_status: form.municipal_status,
        pending_reason:
          form.municipal_status === 'pendiente'
            ? form.municipal_pending_reason
            : null,
        retention_date: form.municipal_retention_date || null,
        received_date:
          form.municipal_status === 'recibida'
            ? form.municipal_received_date
            : null,
        notes: form.notes.trim() || null,
      });
    }

    if (form.apply_income_tax_withholding && incomeTaxWithholding > 0) {
      retentionRows.push({
        invoice_id: invoice.id,
        client_id: invoice.client_id,
        receipt_id: receipt.id,
        retention_type: 'ir',
        amount: incomeTaxWithholding,
        currency: form.income_tax_withholding_currency,
        exchange_rate: exchangeRate,
        document_code:
          form.income_tax_status === 'recibida'
            ? form.income_tax_document_code.trim()
            : null,
        municipality: null,
        document_status: form.income_tax_status,
        pending_reason:
          form.income_tax_status === 'pendiente'
            ? form.income_tax_pending_reason
            : null,
        retention_date: form.income_tax_retention_date || null,
        received_date:
          form.income_tax_status === 'recibida'
            ? form.income_tax_received_date
            : null,
        notes: form.notes.trim() || null,
      });
    }

    if (retentionRows.length > 0) {
      const { error } = await supabase
        .from('retention_documents')
        .insert(retentionRows);

      if (error) {
        setSaving(false);
        setErrorMessage(
          `El recibo se guardó, pero falló la retención: ${error.message}`
        );
        return;
      }
    }

    setSaving(false);
    onSaved();
    onClose();
  }

  if (!invoice) return null;

  const inputClass =
    'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-mcqc-petrol';

  const selectClass =
    'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-mcqc-petrol';

  return (
    <form onSubmit={save} className="space-y-4 overflow-y-auto">
      <div className="grid grid-cols-1 gap-3 rounded-lg bg-slate-50 p-4 sm:grid-cols-3">
        <div>
          <div className="text-xs text-slate-500">Empresa</div>
          <div className="font-semibold text-slate-800">{invoice.company}</div>
        </div>

        <div>
          <div className="text-xs text-slate-500">Factura</div>
          <div className="font-semibold text-slate-800">
            {invoice.invoice_number}
          </div>
        </div>

        <div>
          <div className="text-xs text-slate-500">Cliente</div>
          <div className="font-semibold text-slate-800">
            {invoice.legal_name || 'Sin razón social'}
          </div>
        </div>

        <div>
          <div className="text-xs text-slate-500">Total factura</div>
          <div className="font-semibold text-slate-800">
            {nio(invoice.invoice_total)}
          </div>
        </div>

        <div>
          <div className="text-xs text-slate-500">Saldo pendiente</div>
          <div className="font-semibold text-rose-700">
            {nio(invoice.balance_due)}
          </div>
        </div>

        <label className="block">
          <span className="text-xs text-slate-500">Número de recibo *</span>

          <input
            className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 font-mono text-sm font-semibold text-mcqc-dark outline-none focus:border-mcqc-petrol"
            value={receiptNumber}
            onChange={(event) =>
              setReceiptNumber(
                event.target.value.replace(/\D/g, '').slice(0, 4)
              )
            }
            placeholder={loadingNumber ? 'Generando...' : '0001'}
            inputMode="numeric"
            maxLength={4}
            required
          />
        </label>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-800">
          Monto recibido
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_150px]">
          <label>
            <span className="mb-1 block text-sm font-medium">
              Importe recibido *
            </span>

            <input
              className={inputClass}
              type="number"
              min="0"
              step="0.01"
              value={form.amount_received}
              onChange={(event) =>
                setField('amount_received', event.target.value)
              }
              placeholder="0.00"
            />
          </label>

          <label>
            <span className="mb-1 block text-sm font-medium">Moneda</span>

            <select
              className={selectClass}
              value={form.payment_currency}
              onChange={(event) =>
                setField('payment_currency', event.target.value as Currency)
              }
            >
              <option value="NIO">Córdobas</option>
              <option value="USD">Dólares</option>
            </select>
          </label>
        </div>

        <p className="mt-3 text-xs text-slate-500">
          Tipo de cambio: <strong>C$ {exchangeRate.toFixed(4)}</strong>
        </p>

        <p className="mt-1 text-sm">
          Equivalente en córdobas: <strong>{nio(amountReceivedNio)}</strong>
        </p>
      </div>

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
                setMunicipalitySearch('');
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
              <label>
                <span className="mb-1 block text-sm font-medium">
                  Monto retenido
                </span>

                <input
                  className={inputClass}
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.municipal_withholding}
                  onChange={(event) =>
                    setField('municipal_withholding', event.target.value)
                  }
                  placeholder="0.00"
                />
              </label>

              <label>
                <span className="mb-1 block text-sm font-medium">Moneda</span>

                <select
                  className={selectClass}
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
                  className={selectClass}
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
                    className={selectClass}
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

              <label>
                <span className="mb-1 block text-sm font-medium">
                  Fecha de retención
                </span>

                <DateInput
                  value={form.municipal_retention_date}
                  onChange={(value) =>
                    setField('municipal_retention_date', value)
                  }
                />
              </label>

              <label className="sm:col-span-2">
                <span className="mb-1 block text-sm font-medium">
                  Municipio de la retención *
                </span>

                <input
                  className={inputClass}
                  value={form.municipal_municipality || municipalitySearch}
                  onChange={(event) => {
                    setMunicipalitySearch(event.target.value);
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
                          setMunicipalitySearch(municipality.name);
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
                      className={inputClass}
                      value={form.municipal_document_code}
                      onChange={(event) =>
                        setField('municipal_document_code', event.target.value)
                      }
                    />
                  </label>

                  <label>
                    <span className="mb-1 block text-sm font-medium">
                      Fecha de recepción *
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
              <label>
                <span className="mb-1 block text-sm font-medium">
                  Monto retenido
                </span>

                <input
                  className={inputClass}
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.income_tax_withholding}
                  onChange={(event) =>
                    setField('income_tax_withholding', event.target.value)
                  }
                  placeholder="0.00"
                />
              </label>

              <label>
                <span className="mb-1 block text-sm font-medium">Moneda</span>

                <select
                  className={selectClass}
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
                  className={selectClass}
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
                    className={selectClass}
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

              <label>
                <span className="mb-1 block text-sm font-medium">
                  Fecha de retención
                </span>

                <DateInput
                  value={form.income_tax_retention_date}
                  onChange={(value) =>
                    setField('income_tax_retention_date', value)
                  }
                />
              </label>

              {form.income_tax_status === 'recibida' && (
                <>
                  <label>
                    <span className="mb-1 block text-sm font-medium">
                      Código de constancia *
                    </span>

                    <input
                      className={inputClass}
                      value={form.income_tax_document_code}
                      onChange={(event) =>
                        setField('income_tax_document_code', event.target.value)
                      }
                    />
                  </label>

                  <label>
                    <span className="mb-1 block text-sm font-medium">
                      Fecha de recepción *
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

      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-800">
          Forma de pago
        </h2>

        <select
          className={selectClass}
          value={form.payment_method}
          onChange={(event) =>
            setField('payment_method', event.target.value as PaymentMethod | '')
          }
        >
          <option value="">Selecciona una forma de pago</option>
          <option value="transferencia">Transferencia</option>
          <option value="cheque">Cheque</option>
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
                className={selectClass}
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
              </select>
            </label>

            <label>
              <span className="mb-1 block text-sm font-medium">
                Moneda de la cuenta *
              </span>

              <select
                className={selectClass}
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
                className={selectClass}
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
              </select>
            </label>

            <label>
              <span className="mb-1 block text-sm font-medium">
                Número de cheque *
              </span>

              <input
                className={inputClass}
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
                className={selectClass}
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
              </select>
            </label>

            <label>
              <span className="mb-1 block text-sm font-medium">
                Moneda de depósito *
              </span>

              <select
                className={selectClass}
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

      <label className="block">
        <span className="mb-1 block text-sm font-medium">Referencia</span>

        <input
          className={inputClass}
          value={form.reference}
          onChange={(event) => setField('reference', event.target.value)}
          placeholder="Pago de factura"
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium">Observaciones</span>

        <textarea
          className={inputClass}
          rows={3}
          value={form.notes}
          onChange={(event) => setField('notes', event.target.value)}
          placeholder="Observaciones opcionales"
        />
      </label>

      <div className="rounded-lg border border-teal-200 bg-teal-50 p-4">
        <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
          <div>
            <div className="text-slate-500">Total aplicado</div>
            <div className="font-bold text-teal-800">{nio(totalApplied)}</div>
          </div>

          <div>
            <div className="text-slate-500">Saldo después del pago</div>
            <div className="font-bold text-slate-800">
              {nio(balanceAfterPayment)}
            </div>
          </div>

          <div>
            <div className="text-slate-500">Tipo de cambio</div>
            <div className="font-bold text-slate-800">
              C$ {exchangeRate.toFixed(4)}
            </div>
          </div>
        </div>
      </div>

      {errorMessage && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {errorMessage}
        </div>
      )}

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
          disabled={saving || loadingNumber}
          className="rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-semibold text-white hover:bg-mcqc-dark disabled:cursor-not-allowed disabled:opacity-60"
        >
          {saving ? 'Guardando...' : 'Guardar recibo'}
        </button>
      </div>
    </form>
  );
}
