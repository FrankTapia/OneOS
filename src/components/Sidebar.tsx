import { LayoutDashboard, Building2, Users, FileText, Award, Receipt, Settings, ClipboardList, Lightbulb } from 'lucide-react';

export type ModuleId =
  | 'dashboard' | 'clientes' | 'contactos' | 'ofertas' | 'operaciones' | 'certificados' | 'facturacion' | 'ideas' | 'admin';

interface ModuleItem {
  id: ModuleId;
  label: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean; // solo lo ven los administradores
}

// Para agregar un módulo nuevo: añade su id en ModuleId y una fila aquí.
export const MODULES: ModuleItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'clientes', label: 'Clientes', icon: Building2 },
  { id: 'contactos', label: 'Contactos', icon: Users },
  { id: 'ofertas', label: 'Ofertas', icon: FileText },
  { id: 'operaciones', label: 'Operaciones', icon: ClipboardList },
  { id: 'certificados', label: 'Certificados', icon: Award },
  { id: 'facturacion', label: 'Facturación', icon: Receipt },
  { id: 'ideas', label: 'Ideas y roadmap', icon: Lightbulb },
  { id: 'admin', label: 'Administración', icon: Settings, adminOnly: true },
];

interface SidebarProps {
  active: ModuleId;
  onSelect: (id: ModuleId) => void;
  isAdmin: boolean;
}

export default function Sidebar({ active, onSelect, isAdmin }: SidebarProps) {
  return (
    <nav
      aria-label="Módulos"
      className="sticky top-16 self-start h-[calc(100vh-4rem)] w-16 shrink-0 bg-mcqc-dark flex flex-col items-center gap-2 py-4"
    >
      {MODULES.filter((m) => !m.adminOnly || isAdmin).map(({ id, label, icon: Icon }) => {
        const isActive = id === active;
        return (
          <button
            key={id}
            type="button"
            title={label}
            aria-label={label}
            aria-current={isActive ? 'page' : undefined}
            onClick={() => onSelect(id)}
            className={`w-11 h-11 rounded-xl flex items-center justify-center transition-colors ${
              isActive
                ? 'bg-white/15 text-teal-300'
                : 'text-sky-200 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Icon className="w-5 h-5" />
          </button>
        );
      })}
    </nav>
  );
}