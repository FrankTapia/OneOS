import { useState, type FormEvent } from 'react';
import { Ban, Plus, Power } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { VoidReasonItem } from '../../lib/types';
import { AdminSectionCard, INPUT_CLS, normalizeName } from './adminUtils';

interface VoidReasonsSectionProps {
  voidReasons: VoidReasonItem[];
  open: boolean;
  onToggle: () => void;
  onChanged: () => void | Promise<void>;
}

export default function VoidReasonsSection({
  voidReasons,
  open,
  onToggle,
  onChanged,
}: VoidReasonsSectionProps) {
  const [newVoidReason, setNewVoidReason] = useState('');
  const [voidReasonError, setVoidReasonError] = useState<string | null>(null);
  const [savingVoidReason, setSavingVoidReason] = useState(false);

  async function addVoidReason(event: FormEvent) {
    event.preventDefault();
    setVoidReasonError(null);

    const label = normalizeName(newVoidReason);

    if (!label) return;

    setSavingVoidReason(true);

    const { error } = await supabase.from('void_reasons').insert({ label });

    setSavingVoidReason(false);

    if (error) {
      setVoidReasonError(error.message);
      return;
    }

    setNewVoidReason('');
    await onChanged();
  }

  async function toggleVoidReason(reason: VoidReasonItem) {
    const { error } = await supabase
      .from('void_reasons')
      .update({ active: !reason.active })
      .eq('id', reason.id);

    if (error) {
      setVoidReasonError(error.message);
      return;
    }

    await onChanged();
  }

  return (
    <AdminSectionCard
      title={
        <>
          <Ban className="h-4 w-4 text-rose-600" />
          6. Motivos de anulación
        </>
      }
      description="Opciones usadas al anular ofertas, facturas o recibos."
      open={open}
      onToggle={onToggle}
    >
      {voidReasonError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {voidReasonError}
        </div>
      )}

      <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {voidReasons.map((reason) => (
          <div
            key={reason.id}
            className="flex items-center justify-between gap-3 p-3"
          >
            <span className={reason.active ? 'text-sm' : 'text-sm text-slate-400'}>
              {reason.label}
            </span>

            <button
              type="button"
              onClick={() => void toggleVoidReason(reason)}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs"
            >
              <Power className="h-3.5 w-3.5" />
              {reason.active ? 'Desactivar' : 'Activar'}
            </button>
          </div>
        ))}
      </div>

      <form onSubmit={addVoidReason} className="flex flex-col gap-2 sm:flex-row">
        <input
          required
          value={newVoidReason}
          onChange={(event) => setNewVoidReason(event.target.value)}
          placeholder="Nuevo motivo"
          className={INPUT_CLS}
        />

        <button
          type="submit"
          disabled={savingVoidReason || !newVoidReason.trim()}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-mcqc-petrol px-4 py-2 text-sm text-white disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Agregar
        </button>
      </form>
    </AdminSectionCard>
  );
}
