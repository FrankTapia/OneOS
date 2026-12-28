import type { Dispatch, FormEvent, SetStateAction } from 'react';
import { COUNTRIES, formatRucInput } from '../../lib/validators';
import { DEPARTMENTS, type Client } from '../../lib/types';
import Modal from '../Modal';
import { INPUT_CLS } from './prospectUtils';

interface ProspectQualifyModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (event: FormEvent) => void;
  qualifyError: string | null;
  qualifySaving: boolean;
  clients: Client[];
  existingClientId: string;
  onExistingClientIdChange: (val: string) => void;
  legalName: string;
  onLegalNameChange: (val: string) => void;
  tradeName: string;
  onTradeNameChange: (val: string) => void;
  qualifyCountry: string;
  onQualifyCountryChange: (val: string) => void;
  ruc: string;
  setRuc: Dispatch<SetStateAction<string>>;
  qualifyFirstName: string;
  onQualifyFirstNameChange: (val: string) => void;
  qualifyLastName: string;
  onQualifyLastNameChange: (val: string) => void;
  qualifyDepartment: string;
  onQualifyDepartmentChange: (val: string) => void;
}

export default function ProspectQualifyModal({
  open,
  onClose,
  onSubmit,
  qualifyError,
  qualifySaving,
  clients,
  existingClientId,
  onExistingClientIdChange,
  legalName,
  onLegalNameChange,
  tradeName,
  onTradeNameChange,
  qualifyCountry,
  onQualifyCountryChange,
  ruc,
  setRuc,
  qualifyFirstName,
  onQualifyFirstNameChange,
  qualifyLastName,
  onQualifyLastNameChange,
  qualifyDepartment,
  onQualifyDepartmentChange,
}: ProspectQualifyModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Calificar prospecto y crear oferta"
    >
      <form onSubmit={onSubmit} className="space-y-3">
        {qualifyError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {qualifyError}
          </div>
        )}

        <p className="text-xs text-slate-500">
          Completa los datos fiscales para registrar al
          cliente y pasar a crear su oferta.
        </p>

        <select
          value={existingClientId}
          onChange={(event) => onExistingClientIdChange(event.target.value)}
          className={`${INPUT_CLS} bg-white`}
        >
          <option value="">Crear nuevo cliente</option>

          {clients.map((client) => (
            <option key={client.id} value={client.id}>
              {client.legal_name} ({client.ruc})
            </option>
          ))}
        </select>

        {!existingClientId && (
          <>
            <input
              required
              placeholder="Razón social *"
              value={legalName}
              onChange={(event) => onLegalNameChange(event.target.value)}
              className={INPUT_CLS}
            />

            <input
              placeholder="Nombre comercial"
              value={tradeName}
              onChange={(event) => onTradeNameChange(event.target.value)}
              className={INPUT_CLS}
            />

            <div className="grid grid-cols-2 gap-2">
              <select
                value={qualifyCountry}
                onChange={(event) => {
                  const next = event.target.value;
                  onQualifyCountryChange(next);

                  if (next === 'NI') {
                    setRuc((current) => formatRucInput(current, 'NI'));
                  }
                }}
                className={`${INPUT_CLS} bg-white`}
              >
                {COUNTRIES.map((item) => (
                  <option key={item.code} value={item.code}>
                    {item.label}
                  </option>
                ))}
              </select>

              <input
                required
                placeholder={
                  qualifyCountry === 'NI'
                    ? 'RUC (14 chars) *'
                    : 'RUC / ID fiscal *'
                }
                value={ruc}
                maxLength={qualifyCountry === 'NI' ? 14 : 40}
                onChange={(event) =>
                  setRuc(formatRucInput(event.target.value, qualifyCountry))
                }
                className={`${INPUT_CLS} font-mono`}
              />
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <input
                placeholder="Nombre contacto"
                value={qualifyFirstName}
                onChange={(event) =>
                  onQualifyFirstNameChange(event.target.value)
                }
                className={INPUT_CLS}
              />

              <input
                placeholder="Apellido contacto"
                value={qualifyLastName}
                onChange={(event) =>
                  onQualifyLastNameChange(event.target.value)
                }
                className={INPUT_CLS}
              />

              <select
                value={qualifyDepartment}
                onChange={(event) =>
                  onQualifyDepartmentChange(event.target.value)
                }
                className={`${INPUT_CLS} bg-white`}
              >
                {Object.entries(DEPARTMENTS).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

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
            disabled={qualifySaving}
            className="rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            {qualifySaving ? 'Convirtiendo...' : 'Continuar a oferta'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
