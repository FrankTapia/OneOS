import type { ReactNode } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { AppSettings } from '../../lib/settings';
import type { NormItem, ServiceItem, VoidReasonItem } from '../../lib/types';

export type AdminSectionKey =
  | 'params'
  | 'services'
  | 'options'
  | 'norms'
  | 'departments'
  | 'voidReasons'
  | 'users';

export const ALL_SECTIONS_CLOSED: Record<AdminSectionKey, boolean> = {
  params: false,
  services: false,
  options: false,
  norms: false,
  departments: false,
  voidReasons: false,
  users: false,
};

export interface AdminProps {
  settings: AppSettings;
  currentUserId: string;
  services: ServiceItem[];
  norms: NormItem[];
  voidReasons: VoidReasonItem[];
  onChanged: () => void | Promise<void>;
}

export const INPUT_CLS =
  'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm';

export function normalizeName(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function resolveMainService(service: ServiceItem): string {
  return normalizeName(service.main_service || service.category || '');
}

export function resolveSubservice(service: ServiceItem): string {
  return normalizeName(service.subservice || '');
}

export function optionKeysMatch(
  aPackage: string | null,
  aPeriod: string | null,
  bPackage: string | null,
  bPeriod: string | null
): boolean {
  return (
    (aPackage || '').trim().toLowerCase() ===
      (bPackage || '').trim().toLowerCase() &&
    (aPeriod || '').trim().toLowerCase() ===
      (bPeriod || '').trim().toLowerCase()
  );
}

interface AdminSectionCardProps {
  title: ReactNode;
  description: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}

export function AdminSectionCard({
  title,
  description,
  open,
  onToggle,
  children,
}: AdminSectionCardProps) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left transition-colors hover:bg-slate-50"
      >
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-bold text-mcqc-dark">
            {title}
          </h2>
          <p className="text-xs text-slate-500">{description}</p>
        </div>
        {open ? (
          <ChevronDown className="h-5 w-5 shrink-0 text-slate-400" />
        ) : (
          <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
        )}
      </button>

      {open && (
        <div className="space-y-4 border-t border-slate-100 p-5">
          {children}
        </div>
      )}
    </section>
  );
}
