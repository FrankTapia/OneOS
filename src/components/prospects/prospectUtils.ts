import type { OfferOwner } from '../../lib/settings';
import type {
  Client,
  NormItem,
  ServiceCatalogOption,
  ServiceItem,
} from '../../lib/types';

export type ProspectStatus =
  | 'nuevo'
  | 'contactado'
  | 'calificado'
  | 'descartado';

export interface Prospect {
  id: string;
  company_name: string;
  country: string;
  contact_first_name: string | null;
  contact_last_name: string | null;
  contact_department: string | null;
  email: string | null;
  whatsapp: string | null;
  owner: string | null;
  service_id: string | null;
  norms: string[] | null;
  product_package: string | null;
  billing_period: string | null;
  cycle_complete: boolean;
  status: ProspectStatus;
  notes: string | null;
  client_id: string | null;
  offer_id: string | null;
  created_at: string;
}

export interface CatalogState {
  serviceId: string;
  mainService: string;
  subservice: string;
  productPackage: string;
  billingPeriod: string;
  norms: string[];
  cycleComplete: boolean;
}

export interface CatalogTag {
  type:
    | 'service'
    | 'subservice'
    | 'package'
    | 'norm'
    | 'period'
    | 'cycle';
  value: string;
}

export interface ProspectsProps {
  clients: Client[];
  owners: OfferOwner[];
  services: ServiceItem[];
  norms: NormItem[];
  catalogOptions?: ServiceCatalogOption[];
  onDataChanged: () => Promise<void>;
  onCreateOfferFromProspect: (opts: {
    clientId: string;
    serviceId?: string;
    norms?: string[];
    description?: string;
  }) => void;
}

export const INPUT_CLS =
  'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm';

export const STATUS_LABEL: Record<ProspectStatus, string> = {
  nuevo: 'Nuevo',
  contactado: 'Contactado',
  calificado: 'Calificado',
  descartado: 'Descartado',
};

export const STATUS_COLOR: Record<ProspectStatus, string> = {
  nuevo: 'text-sky-700',
  contactado: 'text-amber-700',
  calificado: 'text-emerald-700',
  descartado: 'text-slate-400',
};

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function emptyCatalog(): CatalogState {
  return {
    serviceId: '',
    mainService: '',
    subservice: '',
    productPackage: '',
    billingPeriod: '',
    norms: [],
    cycleComplete: false,
  };
}

export function serviceMain(service: ServiceItem): string {
  return service.main_service || service.category || '';
}

export function serviceSub(service: ServiceItem): string {
  return service.subservice || '';
}
