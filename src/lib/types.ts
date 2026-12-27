export type Company = 'QC' | 'MC';

export interface Client {
  id: string;
  legal_name: string;
  trade_name: string | null;
  country: string;
  ruc: string;
  status: 'active' | 'inactive';
  is_iva_exempt?: boolean;
  notes: string | null;
  created_at?: string;
}

export interface ContactPerson {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  whatsapp: string | null;
  status: 'active' | 'inactive';
  created_at?: string;
  updated_at?: string;
}

export interface ClientContactLink {
  id: string;
  person_id: string;
  client_id: string;
  department: string;
  is_primary: boolean;
  status: 'active' | 'inactive';
  created_at?: string;
  updated_at?: string;
}

export interface Contact extends ContactPerson {
  client_id: string;
  department: string;
  is_primary: boolean;
}

export interface SharedContact extends ContactPerson {
  links: ClientContactLink[];
  clients: Client[];
}

export interface Address {
  id: string;
  client_id: string;
  type: 'proyecto' | 'contabilidad' | 'otra';
  address: string;
  geo_department: string | null;
  maps_url: string | null;
  schedule_notes: string | null;
  is_primary: boolean;
}

export interface ServiceItem {
  id: string;
  name: string;
  active: boolean;
  category: string;

  main_service?: string | null;
  subservice?: string | null;
  product_package?: string | null;
  billing_period?: string | null;

  sort_order: number;

  // Compatibilidad con el catálogo anterior.
  requires_norm: boolean;

  // Reglas del catálogo.
  requires_norms?: boolean;
  allows_multiple_norms?: boolean;
  allows_cycle_complete?: boolean;
}

export interface ServiceCatalogOption {
  id: string;
  service_id: string;
  product_package: string;
  billing_period: string | null;
  active: boolean;
  sort_order: number;
  created_at?: string;
  updated_at?: string;
}

export interface NormItem {
  id: string;
  name: string;
  active: boolean;
  sort_order: number;
  certifiable?: boolean;
}

export interface VoidReasonItem {
  id: string;
  label: string;
  active: boolean;
}

export interface UserRoleRow {
  user_id: string;
  email: string | null;
  full_name: string | null;
  role: 'admin' | 'user';
  active: boolean;
  created_at?: string;
}

export const DEPARTMENTS: Record<string, string> = {
  contabilidad: 'Contabilidad',
  RRHH: 'RRHH',
  tesoreria: 'Tesorería',
  compras: 'Compras',
  tecnico: 'Técnico',
  administracion: 'Administración',
};

export const ADDRESS_TYPES: Record<Address['type'], string> = {
  proyecto: 'Proyecto / Planta',
  contabilidad: 'Contabilidad / Pagos',
  otra: 'Otra',
};

export const GEO_DEPARTMENTS = [
  'Boaco',
  'Carazo',
  'Chinandega',
  'Chontales',
  'Estelí',
  'Granada',
  'Jinotega',
  'León',
  'Madriz',
  'Managua',
  'Masaya',
  'Matagalpa',
  'Nueva Segovia',
  'Río San Juan',
  'Rivas',
  'RACCN',
  'RACCS',
];

export type PaymentReceiptStatus = 'vigente' | 'anulado';

export type PaymentStatus =
  | 'pendiente'
  | 'parcialmente_pagada'
  | 'pagada'
  | 'anulada';

export interface InvoicePaymentSummary {
  invoice_id: string;
  company: Company;
  invoice_number: string;
  invoice_date: string;
  client_id: string | null;
  legal_name: string | null;
  invoice_total: number;
  paid_total: number;
  balance_due: number;
  payment_status: PaymentStatus;
}

export interface PaymentReceipt {
  id: string;
  company: Company;
  receipt_number: string;
  invoice_id: string;
  client_id: string;
  receipt_date: string;
  amount_received: number;
  municipal_withholding: number;
  income_tax_withholding: number;
  total_applied: number;
  reference: string | null;
  notes: string | null;
  status: PaymentReceiptStatus;
  voided_at: string | null;
  voided_by: string | null;
  void_reason: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AccountsReceivableTotals {
  mc_balance_due: number;
  qc_balance_due: number;
  total_balance_due: number;
  pending_invoice_count: number;
  partially_paid_invoice_count: number;
}