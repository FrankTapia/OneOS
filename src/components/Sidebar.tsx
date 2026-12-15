import {
  LayoutDashboard,
  Building2,
  Users,
  Target,
  FileText,
  ClipboardList,
  Award,
  Receipt,
  Layers,
  Lightbulb,
  Settings,
} from 'lucide-react';

export type ModuleId =
  | 'dashboard'
  | 'clientes'
  | 'contactos'
  | 'prospectos'
  | 'ofertas'
  | 'operaciones'
  | 'certificados'
  | 'facturacion'
  | 'improve'
  | 'ideas'
  | 'admin';

export interface ModuleItem {
  id: ModuleId;
  label: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
}

export const MODULES: ModuleItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'clientes', label: 'Clientes', icon: Building2 },
  { id: 'contactos', label: 'Contactos', icon: Users },
  { id: 'prospectos', label: 'Prospectos', icon: Target },
  { id: 'ofertas', label: 'Ofertas', icon: FileText },
  { id: 'operaciones', label: 'Proyectos', icon: ClipboardList },
  { id: 'certificados', label: 'Certificados', icon: Award },
  { id: 'facturacion', label: 'Facturación', icon: Receipt },
  { id: 'improve', label: 'Improve', icon: Layers },
  { id: 'ideas', label: 'Ideas y seguimiento', icon: Lightbulb },
  { id: 'admin', label: 'Administración', icon: Settings, adminOnly: true },
];

interface SidebarProps {
  active: ModuleId;
  onSelect: (id: ModuleId) => void;
  isAdmin: boolean;
}

export default function Sidebar({ active, onSelect, isAdmin }: SidebarProps) {
  const visible = MODULES.filter((m) => !m.adminOnly || isAdmin);

  return (
    <nav
      aria-label="Módulos"
      className="sticky top-14 self-start h-[calc(100vh-3.5rem)] w-14 md:w-52 shrink-0 bg-mcqc-dark border-r border-white/10 flex flex-col gap-1 p-2 md:p-3 overflow-y-auto"
    >
      {visible.map(({ id, label, icon: Icon }) => {
        const isActive = id === active;
        return (
          <button
            key={id}
            type="button"
            title={label}
            aria-label={label}
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onSelect(id)}
            className={`flex items-center gap-3 px-2.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
              isActive
                ? 'bg-white/15 text-teal-300'
                : 'text-sky-100/80 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span className="hidden md:inline truncate">{label}</span>
          </button>
        );
      })}
    </nav>
  );
}
