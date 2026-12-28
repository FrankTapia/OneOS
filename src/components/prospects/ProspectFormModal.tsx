import type { FormEvent } from 'react';
import { X } from 'lucide-react';
import { COUNTRIES, normalizeWhatsapp } from '../../lib/validators';
import { DEPARTMENTS } from '../../lib/types';
import Modal from '../Modal';
import {
  INPUT_CLS,
  STATUS_LABEL,
  type CatalogState,
  type CatalogTag,
  type Prospect,
  type ProspectStatus,
} from './prospectUtils';

interface ProspectFormModalProps {
  open: boolean;
  onClose: () => void;
  editing: Prospect | null;
  formErr: string | null;
  saving: boolean;
  onSubmit: (event: FormEvent) => void;
  company: string;
  onCompanyChange: (val: string) => void;
  country: string;
  onCountryChange: (val: string) => void;
  status: ProspectStatus;
  onStatusChange: (val: ProspectStatus) => void;
  firstName: string;
  onFirstNameChange: (val: string) => void;
  lastName: string;
  onLastNameChange: (val: string) => void;
  department: string;
  onDepartmentChange: (val: string) => void;
  email: string;
  onEmailChange: (val: string) => void;
  whatsapp: string;
  onWhatsappChange: (val: string) => void;
  catalog: CatalogState;
  tags: CatalogTag[];
  suggestions: CatalogTag[];
  query: string;
  onQueryChange: (val: string) => void;
  catalogFocused: boolean;
  onCatalogFocusChange: (focused: boolean) => void;
  onSelectTag: (tag: CatalogTag) => void;
  onRemoveTag: (tag: CatalogTag) => void;
  canSelectNorms: boolean;
  owner: string;
  onOwnerChange: (val: string) => void;
  activeOwners: string[];
  notes: string;
  onNotesChange: (val: string) => void;
}

export default function ProspectFormModal({
  open,
  onClose,
  editing,
  formErr,
  saving,
  onSubmit,
  company,
  onCompanyChange,
  country,
  onCountryChange,
  status,
  onStatusChange,
  firstName,
  onFirstNameChange,
  lastName,
  onLastNameChange,
  department,
  onDepartmentChange,
  email,
  onEmailChange,
  whatsapp,
  onWhatsappChange,
  catalog,
  tags,
  suggestions,
  query,
  onQueryChange,
  catalogFocused,
  onCatalogFocusChange,
  onSelectTag,
  onRemoveTag,
  canSelectNorms,
  owner,
  onOwnerChange,
  activeOwners,
  notes,
  onNotesChange,
}: ProspectFormModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Editar Prospecto' : 'Nuevo Prospecto'}
    >
      <form onSubmit={onSubmit} className="space-y-3">
        {formErr && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {formErr}
          </div>
        )}

        <input
          required
          placeholder="Empresa / Prospecto *"
          value={company}
          onChange={(event) => onCompanyChange(event.target.value)}
          className={INPUT_CLS}
        />

        <div className="grid grid-cols-2 gap-2">
          <select
            value={country}
            onChange={(event) => onCountryChange(event.target.value)}
            className={`${INPUT_CLS} bg-white`}
          >
            {COUNTRIES.map((item) => (
              <option key={item.code} value={item.code}>
                {item.label}
              </option>
            ))}
          </select>

          <select
            value={status}
            onChange={(event) =>
              onStatusChange(event.target.value as ProspectStatus)
            }
            className={`${INPUT_CLS} bg-white`}
          >
            {(Object.keys(STATUS_LABEL) as ProspectStatus[]).map((key) => (
              <option key={key} value={key}>
                {STATUS_LABEL[key]}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            placeholder="Nombre del contacto"
            value={firstName}
            onChange={(event) => onFirstNameChange(event.target.value)}
            className={INPUT_CLS}
          />

          <input
            placeholder="Apellido del contacto"
            value={lastName}
            onChange={(event) => onLastNameChange(event.target.value)}
            className={INPUT_CLS}
          />

          <select
            value={department}
            onChange={(event) => onDepartmentChange(event.target.value)}
            className={`${INPUT_CLS} bg-white`}
          >
            {Object.entries(DEPARTMENTS).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <input
            type="email"
            placeholder="Correo"
            value={email}
            onChange={(event) => onEmailChange(event.target.value)}
            className={INPUT_CLS}
          />

          <input
            placeholder="WhatsApp (+505...)"
            value={whatsapp}
            onChange={(event) => onWhatsappChange(event.target.value)}
            onBlur={() => onWhatsappChange(normalizeWhatsapp(whatsapp))}
            className={INPUT_CLS}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700">
            Servicio de interés
          </label>

          <div className="flex min-h-[42px] flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2 py-1.5">
            {tags.map((tag) => (
              <span
                key={`${tag.type}-${tag.value}`}
                className="inline-flex items-center gap-1 rounded-full bg-mcqc-petrol px-2.5 py-1 text-xs font-medium text-white"
              >
                {tag.value}

                <button
                  type="button"
                  onClick={() => onRemoveTag(tag)}
                  className="rounded-full hover:bg-white/20"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}

            <input
              value={query}
              onFocus={() => onCatalogFocusChange(true)}
              onBlur={() => {
                window.setTimeout(() => onCatalogFocusChange(false), 120);
              }}
              onChange={(event) => onQueryChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  if (suggestions[0]) {
                    onSelectTag(suggestions[0]);
                  }
                }

                if (
                  event.key === 'Backspace' &&
                  !query &&
                  tags.length > 0
                ) {
                  event.preventDefault();
                  onRemoveTag(tags[tags.length - 1]);
                }
              }}
              placeholder={
                tags.length === 0
                  ? 'Haz clic para ver opciones'
                  : 'Agregar componente...'
              }
              className="min-w-[140px] flex-1 border-0 px-1 py-1 text-sm outline-none"
            />
          </div>

          {catalogFocused && suggestions.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-1.5 rounded-lg border border-slate-200 bg-white p-2 shadow-sm">
              {suggestions.map((suggestion) => (
                <button
                  key={`${suggestion.type}-${suggestion.value}`}
                  type="button"
                  onMouseDown={(event) => {
                    event.preventDefault();
                    onSelectTag(suggestion);
                  }}
                  className="rounded-full border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700 hover:border-mcqc-petrol hover:text-mcqc-petrol"
                >
                  {suggestion.value}
                </button>
              ))}
            </div>
          )}
        </div>

        {canSelectNorms && (
          <p className="text-xs text-slate-600">
            Normas seleccionadas:{' '}
            {catalog.norms.length ? catalog.norms.join(', ') : 'ninguna'}
          </p>
        )}

        <select
          value={owner}
          onChange={(event) => onOwnerChange(event.target.value)}
          className={`${INPUT_CLS} bg-white`}
        >
          <option value="">Responsable</option>
          {activeOwners.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>

        <textarea
          rows={2}
          placeholder="Notas o necesidad inicial..."
          value={notes}
          onChange={(event) => onNotesChange(event.target.value)}
          className={INPUT_CLS}
        />

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-slate-100 px-4 py-2 text-sm"
          >
            Cancelar
          </button>

          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
