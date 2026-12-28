import { nio } from '../../lib/format';
import {
  MAX_ADJUSTMENT_NIO,
  type FormState,
  type InvoiceAllocationItem,
} from './types';

interface RetentionValidationParams {
  form: FormState;
  allocationsCount: number;
  municipalWithholding: number;
  incomeTaxWithholding: number;
}

export function validateRetentionData({
  form,
  allocationsCount,
  municipalWithholding,
  incomeTaxWithholding,
}: RetentionValidationParams): string | null {
  if (form.apply_municipal_withholding && municipalWithholding > 0) {
    if (allocationsCount === 0) {
      return 'Para registrar una retención municipal primero vincula al menos una factura.';
    }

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
      !form.municipal_retention_date
    ) {
      return 'Indica la fecha de retención municipal.';
    }
  }

  if (form.apply_income_tax_withholding && incomeTaxWithholding > 0) {
    if (allocationsCount === 0) {
      return 'Para registrar una retención IR primero vincula al menos una factura.';
    }

    if (
      form.income_tax_status === 'recibida' &&
      !form.income_tax_document_code.trim()
    ) {
      return 'Escribe el código de la constancia IR.';
    }

    if (
      form.income_tax_status === 'recibida' &&
      !form.income_tax_retention_date
    ) {
      return 'Indica la fecha de retención IR.';
    }
  }

  return null;
}

interface AdjustmentValidationParams {
  form: FormState;
  adjustmentEligible: boolean;
  adjustmentNio: number;
  remainingBeforeAdjustment: number;
}

export function validateAdjustment({
  form,
  adjustmentEligible,
  adjustmentNio,
  remainingBeforeAdjustment,
}: AdjustmentValidationParams): string | null {
  if (!form.apply_adjustment) {
    return null;
  }

  if (!adjustmentEligible) {
    return 'El ajuste solo puede utilizarse para una diferencia de hasta C$ 5.00.';
  }

  if (adjustmentNio <= 0) {
    return 'El monto del ajuste debe ser mayor que cero.';
  }

  if (adjustmentNio > MAX_ADJUSTMENT_NIO) {
    return 'El ajuste no puede superar C$ 5.00.';
  }

  if (adjustmentNio > remainingBeforeAdjustment) {
    return `El ajuste no puede superar la diferencia pendiente de ${nio(
      remainingBeforeAdjustment
    )}.`;
  }

  return null;
}

export function validateBankData(
  form: FormState,
  requireMethod: boolean
): string | null {
  if (!form.payment_method) {
    return requireMethod ? 'Selecciona la forma de pago.' : null;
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

    if (!form.check_deposit_bank) {
      return 'Selecciona el banco donde se depositó.';
    }

    if (form.check_deposit_currency !== form.payment_currency) {
      return 'La moneda de depósito debe coincidir con la moneda del cheque.';
    }
  }

  return null;
}

export function buildExistingAllocationsNote(
  allocations: InvoiceAllocationItem[]
): string {
  const invoiceNums = allocations.map((a) => `#${a.invoice_number}`).join(', ');
  return allocations.length === 1
    ? `Pago de factura ${invoiceNums}`
    : `Pago de facturas ${invoiceNums}`;
}
