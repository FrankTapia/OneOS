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
  X,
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
      { id: 'clientes', label: 'Clientes', icon: Building2 },
      { id: 'contactos', label: 'Contactos', icon: Users },
      { id: 'prospectos', label: 'Prospectos', icon: Target },
      { id: 'ofertas', label: 'Ofertas', icon: FileText },
      { id: 'improve', label: 'Improve', icon: Layers },
    ],
  },
  {
    label: 'Operaciones',
    items: [
      { id: 'operaciones', label: 'Proyectos', icon: ClipboardList },
      { id: 'certificados', label: 'Certificados', icon: Award },
    ],
  },
  {
    label: 'Contabilidad',
    items: [
      { id: 'facturacion', label: 'Facturación', icon: Receipt },
      { id: 'cuentas_por_cobrar', label: 'CxC', icon: HandCoins },
      { id: 'recibos', label: 'Recibos', icon: ScrollText },
      { id: 'retenciones', label: 'Retenciones', icon: FileCheck2 },
    ],
  },
  {
    label: 'Administración',
    items: [
      { id: 'ideas', label: 'Roadmap de Producto', icon: Lightbulb },
      {
        id: 'admin',
        label: 'Administración',
        icon: Settings,
        adminOnly: true,
      },
    ],
  },
];

export const MODULES: ModuleItem[] = [
  DASHBOARD_ITEM,
  ...MENU_SECTIONS.flatMap((section) => section.items),
];

interface SidebarProps {
  active: ModuleId;
  onSelect: (id: ModuleId) => void;
  isAdmin: boolean;
  open: boolean;
  onClose: () => void;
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

export default function Sidebar({
  active,
  onSelect,
  isAdmin,
  open,
  onClose,
}: SidebarProps) {
  const visibleSections = MENU_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter((item) => !item.adminOnly || isAdmin),
  })).filter((section) => section.items.length > 0);

  function selectModule(id: ModuleId) {
    onSelect(id);
    onClose();
  }

  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="Cerrar menú"
          onClick={onClose}
          className="fixed inset-0 z-40 bg-slate-950/50 md:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 overflow-y-auto bg-mcqc-dark p-3 transition-transform duration-200 md:sticky md:top-14 md:z-auto md:h-[calc(100vh-3.5rem)] md:w-56 md:shrink-0 md:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="mb-3 flex items-center justify-between md:hidden">
          <span className="text-sm font-bold text-white">Menú</span>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-sky-100 hover:bg-white/10"
            aria-label="Cerrar menú"
          >
            <X size={20} />
          </button>
        </div>

        <nav className="flex flex-col gap-1">
          <MenuButton
            item={DASHBOARD_ITEM}
            active={active}
            onSelect={selectModule}
          />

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
                    onSelect={selectModule}
                  />
                ))}
              </div>
            </div>
          ))}
        </nav>
      </aside>
    </>
  );
}
