import type { NormItem } from '../lib/types';

export interface CatalogSelection {
  mainService: string;
  subservice: string;
  topic: string;
  modality: string;
}

interface Props {
  value: CatalogSelection;
  norms: NormItem[];
  onChange: (value: CatalogSelection) => void;
}

const STRUCTURE: Record<string, string[]> = {
  Auditoría: [
    'Diagnóstico',
    'Interna',
    'Certificación',
    'Seguimiento',
    'Recertificación',
    'Proveedores',
  ],
  Implementación: [
    'Sistema de gestión',
    'EOS',
    'Improve',
    'Cierre de brechas',
  ],
  Formación: ['Temas y normas'],
  Licenciamiento: ['Improve', 'Spider'],
};

const MODALITIES = [
  'Presencial',
  'Virtual / remota',
  'Inicial',
  'Seguimiento anual',
  'Recertificación',
  'Planta',
  'Multi-sitio',
];

export default function CatalogSelector({
  value,
  norms,
  onChange,
}: Props) {
  const subservices = value.mainService
    ? STRUCTURE[value.mainService] || []
    : [];

  function changeMain(mainService: string) {
    onChange({
      mainService,
      subservice: '',
      topic: '',
      modality: '',
    });
  }

  function changeSubservice(subservice: string) {
    onChange({
      ...value,
      subservice,
      topic: '',
      modality: '',
    });
  }

  const inputClass =
    'w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm';

  return (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-white p-3">
      <p className="text-xs font-semibold text-mcqc-dark">
        Clasificación del servicio
      </p>

      <div>
        <label className="mb-1 block text-xs font-medium text-slate-700">
          Servicio principal *
        </label>

        <select
          required
          value={value.mainService}
          onChange={(e) => changeMain(e.target.value)}
          className={inputClass}
        >
          <option value="">Selecciona...</option>
          {Object.keys(STRUCTURE).map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-slate-700">
          Subservicio *
        </label>

        <select
          required
          disabled={!value.mainService}
          value={value.subservice}
          onChange={(e) => changeSubservice(e.target.value)}
          className={inputClass}
        >
          <option value="">Selecciona...</option>
          {subservices.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-slate-700">
          Norma o tema
        </label>

        <select
          disabled={!value.subservice}
          value={value.topic}
          onChange={(e) =>
            onChange({
              ...value,
              topic: e.target.value,
              modality: '',
            })
          }
          className={inputClass}
        >
          <option value="">Selecciona...</option>
          {norms
            .filter((norm) => norm.active)
            .map((norm) => (
              <option key={norm.id} value={norm.name}>
                {norm.name}
              </option>
            ))}
        </select>
      </div>

      <div>
        <label className="mb-1 block text-xs font-medium text-slate-700">
          Modalidad o alcance
        </label>

        <select
          disabled={!value.topic}
          value={value.modality}
          onChange={(e) =>
            onChange({
              ...value,
              modality: e.target.value,
            })
          }
          className={inputClass}
        >
          <option value="">Selecciona...</option>
          {MODALITIES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}