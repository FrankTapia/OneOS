// Tipos de dominio compartidos en OS (MCQC)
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

export interface Contact {
  id: string;
  client_id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  department: string;
  email: string | null;
  whatsapp: string | null;
  is_primary: boolean;
  status: 'active' | 'inactive';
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
  sort_order: number;
  requires_norm: boolean;
}

export interface NormItem {
  id: string;
  name: string;
  active: boolean;
  sort_order: number;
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
  'Boaco', 'Carazo', 'Chinandega', 'Chontales', 'Estelí', 'Granada', 'Jinotega',
  'León', 'Madriz', 'Managua', 'Masaya', 'Matagalpa', 'Nueva Segovia', 'Río San Juan', 'Rivas',
  'RACCN', 'RACCS',
];
