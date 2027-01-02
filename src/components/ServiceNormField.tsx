import type { NormItem, ServiceItem } from '../lib/types';

interface ServiceNormFieldProps {
  label: string;
  services: ServiceItem[];
  norms: NormItem[];
  serviceId: string;
  selectedNorms: string[];
  onServiceChange: (serviceId: string) => void;
  onNormsChange: (norms: string[]) => void;
  selectClassName: string;
  emptyLabel?: string;
  required?: boolean;
  normRequired?: boolean;
}

// Selector de servicio del catálogo (agrupado por categoría) y, si el servicio "lleva norma",
// selector de una o varias normas.
export default function ServiceNormField({
  label,
  services,
  norms,
  serviceId,
  selectedNorms,
  onServiceChange,
  onNormsChange,
  selectClassName,
  emptyLabel = '— Selecciona un servicio del catálogo —',
  required = false,
  normRequired = false,
}: ServiceNormFieldProps) {
  const visible = services
    .filter((s) => s.active || s.id === serviceId)
    .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, 'es'));
  const categories: string[] = [];
  visible.forEach((s) => {
    if (!categories.includes(s.category)) categories.push(s.category);
  });

  const current = services.find((s) => s.id === serviceId);
  const showNorms = Boolean(
    current?.requires_norms ?? current?.requires_norm
  );

  // Normas activas, más las ya elegidas aunque ya no estén activas o no existan en el catálogo
  const options = [
    ...norms.filter((n) => n.active || selectedNorms.includes(n.name)).map((n) => n.name),
    ...selectedNorms.filter((name) => !norms.some((n) => n.name === name)),
  ];

  function toggle(name: string) {
    onNormsChange(selectedNorms.includes(name) ? selectedNorms.filter((n) => n !== name) : [...selectedNorms, name]);
  }

  return (
    <div className="space-y-2">
      <div>
        <span className="block text-xs font-medium text-slate-700 mb-1">{label}</span>
        <select
          required={required}
          value={serviceId}
          onChange={(e) => onServiceChange(e.target.value)}
          className={selectClassName}
        >
          <option value="">{emptyLabel}</option>
          {categories.map((category) => (
            <optgroup key={category} label={category}>
              {visible
                .filter((s) => s.category === category)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </div>

      {showNorms && (
        <div className="p-3 rounded-lg border border-slate-200 bg-slate-50 space-y-2">
          <p className="text-xs font-medium text-slate-700">
            Normas {normRequired ? '*' : ''}
            <span className="font-normal text-slate-500"> · marca una o varias</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {options.map((name) => {
              const on = selectedNorms.includes(name);
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(name)}
                  className={`px-3 py-1.5 text-xs rounded-full border transition-colors ${
                    on
                      ? 'bg-mcqc-petrol border-mcqc-petrol text-white font-medium'
                      : 'bg-white border-slate-300 text-slate-600 hover:border-mcqc-petrol'
                  }`}
                >
                  {name}
                </button>
              );
            })}
            {options.length === 0 && <span className="text-xs text-slate-500">No hay normas activas. Agrégalas en Administración.</span>}
          </div>
        </div>
      )}
    </div>
  );
}
