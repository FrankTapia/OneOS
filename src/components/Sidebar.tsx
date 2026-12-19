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
  HandCoins,
  ScrollText,
  FileCheck2,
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
  | 'cuentas_por_cobrar'
  | 'recibos'
  | 'retenciones'
  | 'improve'
  | 'ideas'
  | 'admin';

export interface ModuleItem {
  id: ModuleId;
  label: string;
  icon: typeof LayoutDashboard;
  adminOnly?: boolean;
}

interface MenuSection {
  label: string;
  items: ModuleItem[];
}

const DASHBOARD_ITEM: ModuleItem = {
  id: 'dashboard',
  label: 'Dashboard',
  icon: LayoutDashboard,
};

const MENU_SECTIONS: MenuSection[] = [
  {
    label: 'Comercial',
    items: [
      {
        id: 'clientes',
        label: 'Clientes',
        icon: Building2,
      },
      {
        id: 'contactos',
        label: 'Contactos',
        icon: Users,
      },
      {
        id: 'prospectos',
        label: 'Prospectos',
        icon: Target,
      },
      {
        id: 'ofertas',
        label: 'Ofertas',
        icon: FileText,
      },
      {
        id: 'improve',
        label: 'Improve',
        icon: Layers,
      },
    ],
  },
  {
    label: 'Operaciones',
    items: [
      {
        id: 'operaciones',
        label: 'Proyectos',
        icon: ClipboardList,
      },
      {
        id: 'certificados',
        label: 'Certificados',
        icon: Award,
      },
    ],
  },
  {
    label: 'Contabilidad',
    items: [
      {
        id: 'facturacion',
        label: 'Facturación',
        icon: Receipt,
      },
      {
        id: 'cuentas_por_cobrar',
        label: 'CxC',
        icon: HandCoins,
      },
      {
        id: 'recibos',
        label: 'Recibos',
        icon: ScrollText,
      },
      {
        id: 'retenciones',
        label: 'Retenciones',
        icon: FileCheck2,
      },
    ],
  },
  {
    label: 'Administración',
    items: [
      {
        id: 'ideas',
        label: 'Ideas y seguimiento',
        icon: Lightbulb,
      },
      {
        id: 'admin',
        label: 'Administración',
        icon: Settings,
        adminOnly: true,
      },
    ],
  },
];

/*
  App.tsx utiliza MODULES para encontrar el módulo activo
  y mostrar su icono y título. Por eso debe seguir exportándose.
*/
export const MODULES: ModuleItem[] = [
  DASHBOARD_ITEM,
  ...MENU_SECTIONS.flatMap((section) => section.items),
];

interface SidebarProps {
  active: ModuleId;
  onSelect: (id: ModuleId) => void;
  isAdmin: boolean;
}

function MenuButton({
  item,
  active,
  onSelect,
}: {
  item: ModuleItem;
  active: ModuleId;
  onSelect: (id: ModuleId) => void;
}) {
  const Icon = item.icon;
  const isActive = item.id === active;

  return (
    <button
      type="button"
      onClick={() => onSelect(item.id)}
      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
        isActive
          ? 'bg-white/15 text-teal-300'
          : 'text-sky-100/80 hover:bg-white/10 hover:text-white'
      }`}
    >
      <Icon size={18} />
      <span>{item.label}</span>
    </button>
  );
}

export default function Sidebar({ active, onSelect, isAdmin }: SidebarProps) {
  const visibleSections = MENU_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => !item.adminOnly || isAdmin),
  })).filter((section) => section.items.length > 0);

  return (
    <aside className="min-h-[calc(100vh-3.5rem)] w-56 shrink-0 bg-mcqc-dark p-3">
      <nav className="flex flex-col gap-1">
        <MenuButton item={DASHBOARD_ITEM} active={active} onSelect={onSelect} />

        {visibleSections.map((section) => (
          <div key={section.label} className="mt-4 first:mt-3">
            <div className="mb-1 px-3 text-[10px] font-bold uppercase tracking-wider text-sky-300/60">
              {section.label}
            </div>

            <div className="flex flex-col gap-1">
              {section.items.map((item) => (
                <MenuButton
                  key={item.id}
                  item={item}
                  active={active}
                  onSelect={onSelect}
                />
              ))}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  );
}
