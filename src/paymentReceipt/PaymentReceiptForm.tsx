import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase } from '../../lib/supabase';
import { nio } from '../../lib/format';
import type { Company } from '../../lib/types';
import ReceiptHeaderSection from './ReceiptHeaderSection';
import RetentionSections from './RetentionSections';
import PaymentMethodSection from './PaymentMethodSection';
import {
  AMOUNT_FIELDS,
  emptyForm,
  INPUT_CLASS,
  isValidAmountInput,
  MAX_ADJUSTMENT_NIO,
  moneyValue,
  normalizeText,
  roundCents,
  SELECT_CLASS,
  toNio,
  type CandidateInvoice,
  type ClientOption,
  type Currency,
  type FormState,
  type InvoiceAllocationItem,
  type Municipality,
  type PaymentReceiptFormProps,
} from './types';
import {
  buildExistingAllocationsNote,
  validateAdjustment,
  validateBankData,
  validateRetentionData,
} from './validation';

export default function PaymentReceiptForm({
  open,
  invoice = null,
  defaultCompany = 'MC',
  exchangeRate,
  existingReceipt = null,
  onClose,
  onSaved,
}: PaymentReceiptFormProps) {
  const [form, setForm] = useState<FormState>(emptyForm());
  const [receiptNumber, setReceiptNumber] = useState('');
  const [company, setCompany] = useState<Company>(defaultCompany);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [clients, setClients] = useState<ClientOption[]>([]);
  const [candidateInvoices, setCandidateInvoices] = useState<CandidateInvoice[]>([]);
  const [loadingInvoices, setLoadingInvoices] = useState(false);
  const [allocations, setAllocations] = useState<InvoiceAllocationItem[]>([]);

  const [municipalities, setMunicipalities] = useState<Municipality[]>([]);
  const [municipalitySearch, setMunicipalitySearch] = useState('');
  const [loadingNumber, setLoadingNumber] = useState(false);
  const [loadingMunicipalities, setLoadingMunicipalities] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isStandaloneOrMulti = !invoice || Boolean(existingReceipt);

  useEffect(() => {
    if (!open) return;

    const initialCompany =
      existingReceipt?.company || invoice?.company || defaultCompany;
    const initialClientId =
      existingReceipt?.client_id ?? invoice?.client_id ?? '';

    setCompany(initialCompany);
    setSelectedClientId(initialClientId || '');

    if (existingReceipt) {
      const existingAllocs: InvoiceAllocationItem[] =
        existingReceipt.allocations && existingReceipt.allocations.length > 0
          ? existingReceipt.allocations.map((a) => ({
              invoice_id: a.invoice_id,
              invoice_number: a.invoice_number,
              invoice_total: a.invoice_total,
              subtotal_nio: a.subtotal_nio,
              available_balance: roundCents(a.balance_due + a.applied_amount_nio),
              applied_amount: a.applied_amount_nio.toFixed(2),
            }))
          : invoice
            ? [
                {
                  invoice_id: invoice.id,
                  invoice_number: invoice.invoice_number,
                  invoice_total: invoice.invoice_total,
                  subtotal_nio: invoice.subtotal_nio,
                  available_balance: roundCents(
                    invoice.balance_due + existingReceipt.total_applied
                  ),
                  applied_amount: existingReceipt.total_applied.toFixed(2),
                },
              ]
            : [];

      setAllocations(existingAllocs);

      setForm({
        receipt_date: existingReceipt.receipt_date,

        apply_municipal_withholding:
          existingReceipt.municipal_withholding > 0,

        apply_income_tax_withholding:
          existingReceipt.income_tax_withholding > 0,

        amount_received:
          existingReceipt.amount_received > 0
            ? existingReceipt.amount_received.toFixed(2)
            : '',
        payment_currency: existingReceipt.payment_currency,

        municipal_withholding:
          existingReceipt.municipal_withholding > 0
            ? existingReceipt.municipal_withholding.toFixed(2)
            : '',

        municipal_withholding_currency:
          existingReceipt.municipal_withholding_currency,

        municipal_status: existingReceipt.municipal_status,
        municipal_pending_reason:
          existingReceipt.municipal_pending_reason,

        municipal_document_code:
          existingReceipt.municipal_document_code,

        municipal_retention_date:
          existingReceipt.municipal_retention_date,

        municipal_received_date:
          existingReceipt.municipal_received_date,

        municipal_municipality:
          existingReceipt.municipal_municipality,

        municipal_invoice_id:
          existingReceipt.municipal_invoice_id ||
          existingAllocs[0]?.invoice_id ||
          '',

        income_tax_withholding:
          existingReceipt.income_tax_withholding > 0
            ? existingReceipt.income_tax_withholding.toFixed(2)
            : '',

        income_tax_withholding_currency:
          existingReceipt.income_tax_withholding_currency,

        income_tax_status: existingReceipt.income_tax_status,

        income_tax_pending_reason:
          existingReceipt.income_tax_pending_reason,

        income_tax_document_code:
          existingReceipt.income_tax_document_code,

        income_tax_retention_date:
          existingReceipt.income_tax_retention_date,

        income_tax_received_date:
          existingReceipt.income_tax_received_date,

        income_tax_invoice_id:
          existingReceipt.income_tax_invoice_id ||
          existingAllocs[0]?.invoice_id ||
          '',

        payment_method: existingReceipt.payment_method,

        transfer_bank: existingReceipt.transfer_bank,
        transfer_currency: existingReceipt.transfer_currency,

        check_issuer_bank: existingReceipt.check_issuer_bank,
        check_number: existingReceipt.check_number ?? '',

        check_deposit_bank: existingReceipt.check_deposit_bank,

        check_deposit_currency:
          existingReceipt.check_deposit_currency,

        apply_adjustment: existingReceipt.adjustment_nio > 0,
        adjustment_nio:
          existingReceipt.adjustment_nio > 0
            ? existingReceipt.adjustment_nio.toFixed(2)
            : '',

        reference: existingReceipt.reference,
        notes: existingReceipt.notes,
      });

      setReceiptNumber(existingReceipt.receipt_number);
    } else if (invoice) {
      setAllocations([
        {
          invoice_id: invoice.id,
          invoice_number: invoice.invoice_number,
          invoice_total: invoice.invoice_total,
          subtotal_nio: invoice.subtotal_nio,
          available_balance: invoice.balance_due,
          applied_amount: '',
        },
      ]);
      setForm(emptyForm(invoice.invoice_number));
      setReceiptNumber('');
    } else {
      setAllocations([]);
      setForm(emptyForm());
      setReceiptNumber('');
    }

    setMunicipalitySearch('');
    setErrorMessage(null);

    void loadMunicipalities();
    void loadClients();

    if (!existingReceipt) {
      void loadReceiptNumber();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, invoice?.id, existingReceipt?.id, defaultCompany]);

  useEffect(() => {
    if (!open || !selectedClientId) {
      setCandidateInvoices([]);
      return;
    }

    let cancelled = false;

    async function loadClientInvoices() {
      setLoadingInvoices(true);

      const { data: summaryData, error: summaryError } = await supabase
        .from('invoice_payment_summary')
        .select('invoice_id, invoice_number, invoice_date, invoice_total, balance_due, payment_status')
        .eq('company', company)
        .eq('client_id', selectedClientId)
        .neq('payment_status', 'anulada')
        .order('invoice_date', { ascending: false });

      if (cancelled) return;

      if (summaryError) {
        setLoadingInvoices(false);
        setErrorMessage(`No se pudieron cargar las facturas del cliente: ${summaryError.message}`);
        return;
      }

      const ids = (summaryData || []).map((r: any) => r.invoice_id);
      let subtotalMap = new Map<string, number>();

      if (ids.length > 0) {
        const { data: invData } = await supabase
          .from('invoices')
          .select('id, subtotal_nio')
          .in('id', ids);

        subtotalMap = new Map(
          (invData || []).map((r: any) => [r.id, Number(r.subtotal_nio || 0)])
        );
      }

      if (cancelled) return;

      const existingMap = new Map(
        (existingReceipt?.allocations || []).map((a) => [
          a.invoice_id,
          a.applied_amount_nio,
        ])
      );

      if (
        existingMap.size === 0 &&
        existingReceipt &&
        invoice &&
        existingReceipt.total_applied > 0
      ) {
        existingMap.set(invoice.id, existingReceipt.total_applied);
      }

      const list: CandidateInvoice[] = (summaryData || [])
        .map((row: any) => {
          const prevApplied = existingMap.get(row.invoice_id) || 0;
          const available = roundCents(Number(row.balance_due || 0) + prevApplied);

          return {
            id: row.invoice_id,
            invoice_number: String(row.invoice_number),
            invoice_date: row.invoice_date,
            invoice_total: Number(row.invoice_total || 0),
            subtotal_nio: subtotalMap.get(row.invoice_id) || 0,
            available_balance: available,
          };
        })
        .filter((inv: CandidateInvoice) => inv.available_balance > 0 || existingMap.has(inv.id));

      setCandidateInvoices(list);
      setLoadingInvoices(false);
    }

    void loadClientInvoices();

    return () => {
      cancelled = true;
    };
  }, [open, company, selectedClientId, existingReceipt, invoice]);

  async function loadClients() {
    const { data, error } = await supabase
      .from('clients')
      .select('id, legal_name, trade_name, country, ruc')
      .order('legal_name');

    if (!error) {
      setClients((data || []) as ClientOption[]);
    }
  }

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

    setReceiptNumber(String(data || ''));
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
    if (AMOUNT_FIELDS.has(field)) {
      const amount = String(value).replace(',', '.');

      if (!isValidAmountInput(amount)) {
        return;
      }

      setForm((current) => ({
        ...current,
        [field]: amount,
      }));

      return;
    }

    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  function toggleInvoiceSelection(inv: CandidateInvoice) {
    setAllocations((current) => {
      const exists = current.some((a) => a.invoice_id === inv.id);
      let next: InvoiceAllocationItem[];

      if (exists) {
        next = current.filter((a) => a.invoice_id !== inv.id);
      } else {
        next = [
          ...current,
          {
            invoice_id: inv.id,
            invoice_number: inv.invoice_number,
            invoice_total: inv.invoice_total,
            subtotal_nio: inv.subtotal_nio,
            available_balance: inv.available_balance,
            applied_amount: '',
          },
        ];
      }

      setForm((f) => ({
        ...f,
        municipal_invoice_id: next.some((a) => a.invoice_id === f.municipal_invoice_id)
          ? f.municipal_invoice_id
          : next[0]?.invoice_id || '',
        income_tax_invoice_id: next.some((a) => a.invoice_id === f.income_tax_invoice_id)
          ? f.income_tax_invoice_id
          : next[0]?.invoice_id || '',
        reference:
          !existingReceipt && next.length > 0
            ? buildExistingAllocationsNote(next)
            : f.reference,
      }));

      return next;
    });
  }

  function updateAllocationAmount(invoiceId: string, raw: string) {
    const clean = raw.replace(',', '.');
    if (!isValidAmountInput(clean)) return;
    setAllocations((current) =>
      current.map((a) =>
        a.invoice_id === invoiceId ? { ...a, applied_amount: clean } : a
      )
    );
  }

  const amountReceived = moneyValue(form.amount_received);

  const municipalWithholding = form.apply_municipal_withholding
    ? moneyValue(form.municipal_withholding)
    : 0;

  const incomeTaxWithholding = form.apply_income_tax_withholding
    ? moneyValue(form.income_tax_withholding)
    : 0;

  const adjustmentNio = form.apply_adjustment
    ? moneyValue(form.adjustment_nio)
    : 0;

  const totalSelectedSubtotal = useMemo(
    () =>
      roundCents(
        allocations.reduce((sum, item) => sum + item.subtotal_nio, 0)
      ),
    [allocations]
  );

  const totalSelectedInvoiceAmount = useMemo(
    () =>
      roundCents(
        allocations.reduce((sum, item) => sum + item.invoice_total, 0)
      ),
    [allocations]
  );

  const totalAvailableBalance = useMemo(
    () =>
      roundCents(
        allocations.reduce((sum, item) => sum + item.available_balance, 0)
      ),
    [allocations]
  );

  const automaticMunicipalWithholding = roundCents(totalSelectedSubtotal * 0.01);
  const automaticIncomeTaxWithholding = roundCents(totalSelectedSubtotal * 0.02);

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

  const totalWithoutAdjustment = useMemo(
    () =>
      roundCents(
        amountReceivedNio + municipalWithholdingNio + incomeTaxWithholdingNio
      ),
    [amountReceivedNio, municipalWithholdingNio, incomeTaxWithholdingNio]
  );

  const remainingBeforeAdjustment =
    allocations.length > 0
      ? roundCents(totalAvailableBalance - totalWithoutAdjustment)
      : 0;

  const adjustmentEligible =
    allocations.length > 0 &&
    totalWithoutAdjustment > 0 &&
    remainingBeforeAdjustment > 0 &&
    remainingBeforeAdjustment <= MAX_ADJUSTMENT_NIO;

  const suggestedAdjustment = adjustmentEligible
    ? Math.min(roundCents(remainingBeforeAdjustment), MAX_ADJUSTMENT_NIO)
    : 0;

  const totalApplied = useMemo(
    () => roundCents(totalWithoutAdjustment + adjustmentNio),
    [totalWithoutAdjustment, adjustmentNio]
  );

  const balanceAfterPayment =
    allocations.length > 0
      ? Math.max(roundCents(totalAvailableBalance - totalApplied), 0)
      : 0;

  useEffect(() => {
    if (!adjustmentEligible) {
      setForm((current) => {
        if (!current.apply_adjustment && current.adjustment_nio === '') {
          return current;
        }

        return {
          ...current,
          apply_adjustment: false,
          adjustment_nio: '',
        };
      });

      return;
    }

    setForm((current) => {
      if (current.apply_adjustment) {
        return current;
      }

      return {
        ...current,
        adjustment_nio: suggestedAdjustment.toFixed(2),
      };
    });
  }, [adjustmentEligible, suggestedAdjustment]);

  // Si hay exactamente 1 factura seleccionada, sincronizar su monto aplicado automáticamente
  useEffect(() => {
    if (allocations.length !== 1) return;
    const formatted = totalApplied > 0 ? totalApplied.toFixed(2) : '';
    setAllocations((current) => {
      if (current.length !== 1 || current[0].applied_amount === formatted) {
        return current;
      }
      return [{ ...current[0], applied_amount: formatted }];
    });
  }, [allocations.length, totalApplied]);

  function distributeAutomatically() {
    let remaining = totalApplied;
    setAllocations((current) =>
      current.map((item) => {
        const assign = Math.min(roundCents(remaining), item.available_balance);
        remaining = Math.max(roundCents(remaining - assign), 0);
        return {
          ...item,
          applied_amount: assign > 0 ? assign.toFixed(2) : '0.00',
        };
      })
    );
  }

  const totalDistributed = useMemo(
    () =>
      roundCents(
        allocations.reduce((sum, item) => sum + moneyValue(item.applied_amount), 0)
      ),
    [allocations]
  );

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

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const cleanReceiptNumber = receiptNumber.trim();

    if (!cleanReceiptNumber) {
      setErrorMessage('Escribe el número de recibo.');
      return;
    }

    if (!/^\d+$/.test(cleanReceiptNumber)) {
      setErrorMessage('El número de recibo debe contener únicamente números.');
      return;
    }

    if (!form.receipt_date) {
      setErrorMessage('Selecciona la fecha del recibo.');
      return;
    }

    const hasLinkedInvoices = allocations.length > 0;

    if (hasLinkedInvoices) {
      if (!selectedClientId) {
        setErrorMessage('Selecciona el cliente.');
        return;
      }

      if (totalApplied <= 0) {
        setErrorMessage(
          'Ingresa un monto recibido, una retención o un ajuste válido.'
        );
        return;
      }

      if (totalWithoutAdjustment > totalAvailableBalance) {
        setErrorMessage(
          `El total aplicado antes del ajuste (${nio(
            totalWithoutAdjustment
          )}) no puede superar el saldo disponible (${nio(
            totalAvailableBalance
          )}).`
        );
        return;
      }

      const adjustmentError = validateAdjustment({
        form,
        adjustmentEligible,
        adjustmentNio,
        remainingBeforeAdjustment,
      });
      if (adjustmentError) {
        setErrorMessage(adjustmentError);
        return;
      }

      if (totalApplied > totalAvailableBalance) {
        setErrorMessage(
          `El total aplicado (${nio(
            totalApplied
          )}) no puede superar el saldo disponible (${nio(
            totalAvailableBalance
          )}).`
        );
        return;
      }

      if (allocations.length > 1) {
        for (const item of allocations) {
          const val = moneyValue(item.applied_amount);
          if (val <= 0) {
            setErrorMessage(
              `Indica el monto aplicado a la factura #${item.invoice_number} (o desmárcala).`
            );
            return;
          }
          if (val > item.available_balance) {
            setErrorMessage(
              `El monto aplicado a la factura #${item.invoice_number} (${nio(
                val
              )}) supera su saldo disponible (${nio(item.available_balance)}).`
            );
            return;
          }
        }

        if (Math.abs(totalDistributed - totalApplied) > 0.01) {
          setErrorMessage(
            `La suma aplicada por factura (${nio(
              totalDistributed
            )}) debe coincidir con el total del recibo (${nio(
              totalApplied
            )}). Usa "Distribuir automático" o ajusta los montos.`
          );
          return;
        }
      }
    }

    const bankError = validateBankData(form, hasLinkedInvoices || totalApplied > 0);
    if (bankError) {
      setErrorMessage(bankError);
      return;
    }

    const retentionError = validateRetentionData({
      form,
      allocationsCount: allocations.length,
      municipalWithholding,
      incomeTaxWithholding,
    });
    if (retentionError) {
      setErrorMessage(retentionError);
      return;
    }

    setSaving(true);

    // Con 1 sola factura se guarda invoice_id para que el trigger sync_receipt_allocation la sincronice;
    // con 0 o con 2+ facturas se guarda NULL para que el trigger no asigne todo a una sola factura.
    const singleInvoiceId =
      allocations.length === 1 ? allocations[0].invoice_id : null;
    const fallbackRetentionInvoiceId = allocations[0]?.invoice_id || null;

    const receiptPayload = {
      company,
      receipt_number: cleanReceiptNumber,
      invoice_id: singleInvoiceId,
      client_id: selectedClientId || null,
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

      adjustment_nio: adjustmentNio,

      payment_method: form.payment_method || null,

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
        form.payment_method === 'cheque'
          ? form.check_number.trim() || null
          : null,

      check_deposit_bank:
        form.payment_method === 'cheque'
          ? form.check_deposit_bank || null
          : null,

      check_deposit_currency:
        form.payment_method === 'cheque' ? form.check_deposit_currency : null,

      reference: form.reference.trim() || null,
      notes: form.notes.trim() || null,
    };

    const receiptResult = existingReceipt
      ? await supabase
          .from('payment_receipts')
          .update(receiptPayload)
          .eq('id', existingReceipt.id)
          .select('id')
          .single()
      : await supabase
          .from('payment_receipts')
          .insert(receiptPayload)
          .select('id')
          .single();

    const receipt = receiptResult.data;
    const receiptError = receiptResult.error;

    if (receiptError || !receipt) {
      setSaving(false);
      setErrorMessage(
        receiptError?.code === '23505'
          ? `Ese número de recibo ya existe en ${company}.`
          : receiptError?.message || 'No se pudo guardar el recibo.'
      );
      return;
    }

    // Sincronizar payment_receipt_allocations:
    // - Si es edición y pasó a 0 o 2+ facturas, limpiar asignaciones previas antes de insertar las nuevas.
    // - Si pasó de 2+ facturas a 1 factura, limpiar las demás facturas distintas de singleInvoiceId.
    if (existingReceipt) {
      if (allocations.length === 1 && singleInvoiceId) {
        const { error: cleanOtherError } = await supabase
          .from('payment_receipt_allocations')
          .delete()
          .eq('receipt_id', existingReceipt.id)
          .neq('invoice_id', singleInvoiceId);

        if (cleanOtherError) {
          setSaving(false);
          setErrorMessage(
            `El recibo se actualizó, pero no se pudieron limpiar las facturas anteriores: ${cleanOtherError.message}`
          );
          return;
        }
      } else {
        const { error: deleteAllocError } = await supabase
          .from('payment_receipt_allocations')
          .delete()
          .eq('receipt_id', existingReceipt.id);

        if (deleteAllocError) {
          setSaving(false);
          setErrorMessage(
            `El recibo se actualizó, pero no se pudieron actualizar sus facturas: ${deleteAllocError.message}`
          );
          return;
        }
      }
    }

    if (allocations.length > 1) {
      const allocRows = allocations.map((item) => ({
        receipt_id: receipt.id,
        invoice_id: item.invoice_id,
        applied_amount_nio: moneyValue(item.applied_amount),
      }));

      const { error: allocError } = await supabase
        .from('payment_receipt_allocations')
        .insert(allocRows);

      if (allocError) {
        setSaving(false);
        setErrorMessage(
          `El recibo se guardó, pero falló la vinculación de facturas: ${allocError.message}`
        );
        return;
      }
    }

    const retentionRows = [];

    if (
      form.apply_municipal_withholding &&
      municipalWithholding > 0 &&
      selectedClientId &&
      fallbackRetentionInvoiceId
    ) {
      retentionRows.push({
        invoice_id: form.municipal_invoice_id || fallbackRetentionInvoiceId,
        client_id: selectedClientId,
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
            ? form.municipal_received_date || null
            : null,
        notes: form.notes.trim() || null,
      });
    }

    if (
      form.apply_income_tax_withholding &&
      incomeTaxWithholding > 0 &&
      selectedClientId &&
      fallbackRetentionInvoiceId
    ) {
      retentionRows.push({
        invoice_id: form.income_tax_invoice_id || fallbackRetentionInvoiceId,
        client_id: selectedClientId,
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
            ? form.income_tax_received_date || null
            : null,
        notes: form.notes.trim() || null,
      });
    }

    if (existingReceipt) {
      const { error: deleteRetentionError } = await supabase
        .from('retention_documents')
        .delete()
        .eq('receipt_id', existingReceipt.id);

      if (deleteRetentionError) {
        setSaving(false);
        setErrorMessage(
          `El recibo se actualizó, pero no se pudieron reemplazar sus retenciones: ${deleteRetentionError.message}`
        );
        return;
      }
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

  const totalIvaNio = roundCents(
    totalSelectedInvoiceAmount - totalSelectedSubtotal
  );

  const selectedClientName =
    clients.find((c) => c.id === selectedClientId)?.legal_name ||
    invoice?.legal_name ||
    '';

  return (
    <form onSubmit={save} className="space-y-4 overflow-y-auto">
      <ReceiptHeaderSection
        company={company}
        onCompanyChange={(c) => {
          if (c !== company) {
            setCompany(c);
            setAllocations([]);
          }
        }}
        invoice={invoice}
        existingReceipt={existingReceipt}
        receiptNumber={receiptNumber}
        onReceiptNumberChange={setReceiptNumber}
        loadingNumber={loadingNumber}
        form={form}
        setField={setField}
        isStandaloneOrMulti={isStandaloneOrMulti}
        clients={clients}
        selectedClientId={selectedClientId}
        selectedClientName={selectedClientName}
        onClientChange={(id) => {
          setSelectedClientId(id);
          setAllocations([]);
        }}
        candidateInvoices={candidateInvoices}
        loadingInvoices={loadingInvoices}
        allocations={allocations}
        onToggleInvoice={toggleInvoiceSelection}
        onUpdateAllocationAmount={updateAllocationAmount}
        onDistributeAutomatically={distributeAutomatically}
        totalApplied={totalApplied}
        totalDistributed={totalDistributed}
        totalSelectedSubtotal={totalSelectedSubtotal}
        totalIvaNio={totalIvaNio}
        totalSelectedInvoiceAmount={totalSelectedInvoiceAmount}
        totalAvailableBalance={totalAvailableBalance}
      />

      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-800">
          Monto recibido
        </h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_150px]">
          <label>
            <span className="mb-1 block text-sm font-medium">
              Importe recibido {allocations.length > 0 ? '*' : ''}
            </span>

            <input
              className={INPUT_CLASS}
              type="text"
              inputMode="decimal"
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
              className={SELECT_CLASS}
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

      <RetentionSections
        form={form}
        setField={setField}
        allocations={allocations}
        automaticMunicipalWithholding={automaticMunicipalWithholding}
        automaticIncomeTaxWithholding={automaticIncomeTaxWithholding}
        municipalWithholdingNio={municipalWithholdingNio}
        incomeTaxWithholdingNio={incomeTaxWithholdingNio}
        municipalitySearch={municipalitySearch}
        onMunicipalitySearchChange={setMunicipalitySearch}
        filteredMunicipalities={filteredMunicipalities}
        loadingMunicipalities={loadingMunicipalities}
      />

      <PaymentMethodSection
        form={form}
        setField={setField}
        adjustmentEligible={adjustmentEligible}
        remainingBeforeAdjustment={remainingBeforeAdjustment}
        suggestedAdjustment={suggestedAdjustment}
      />

      <label className="block">
        <span className="mb-1 block text-sm font-medium">Referencia</span>

        <input
          className={INPUT_CLASS}
          value={form.reference}
          onChange={(event) => setField('reference', event.target.value)}
          placeholder="Pago de factura"
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-sm font-medium">Observaciones</span>

        <textarea
          className={INPUT_CLASS}
          rows={3}
          value={form.notes}
          onChange={(event) => setField('notes', event.target.value)}
          placeholder="Observaciones opcionales"
        />
      </label>

      <div className="rounded-lg border border-teal-200 bg-teal-50 p-4">
        <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-4">
          <div>
            <div className="text-slate-500">Total sin ajuste</div>

            <div className="font-bold text-slate-800">
              {nio(totalWithoutAdjustment)}
            </div>
          </div>

          <div>
            <div className="text-slate-500">Ajuste</div>

            <div className="font-bold text-violet-700">
              {nio(adjustmentNio)}
            </div>
          </div>

          <div>
            <div className="text-slate-500">Total aplicado</div>

            <div className="font-bold text-teal-800">{nio(totalApplied)}</div>
          </div>

          <div>
            <div className="text-slate-500">Saldo después del pago</div>

            <div className="font-bold text-slate-800">
              {allocations.length > 0 ? nio(balanceAfterPayment) : 'Por vincular'}
            </div>
          </div>
        </div>

        <div className="mt-3 border-t border-teal-200 pt-3 text-xs text-slate-600">
          Tipo de cambio: <strong>C$ {exchangeRate.toFixed(4)}</strong>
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
          {saving
            ? 'Guardando...'
            : existingReceipt
              ? 'Guardar cambios'
              : 'Guardar recibo'}
        </button>
      </div>
    </form>
  );
}
