import { useState, type FormEvent } from 'react';
import { ListChecks, Plus, Power } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { NormItem } from '../../lib/types';
import { AdminSectionCard, INPUT_CLS, normalizeName } from './adminUtils';

interface NormsSectionProps {
  norms: NormItem[];
  open: boolean;
  onToggle: () => void;
  onChanged: () => void | Promise<void>;
}

export default function NormsSection({
  norms,
  open,
  onToggle,
  onChanged,
}: NormsSectionProps) {
  const [newNorm, setNewNorm] = useState('');
  const [normError, setNormError] = useState<string | null>(null);
  const [savingNorm, setSavingNorm] = useState(false);

  async function addNorm(event: FormEvent) {
    event.preventDefault();
    setNormError(null);

    const name = normalizeName(newNorm);

    if (!name) {
      setNormError('Escribe el nombre de la norma o tema.');
      return;
    }

    const nextOrder =
      Math.max(0, ...norms.map((norm) => norm.sort_order)) + 10;

    setSavingNorm(true);

    const { error } = await supabase.from('norms').insert({
      name,
      sort_order: nextOrder,
      certifiable: false,
    });

    setSavingNorm(false);

    if (error) {
      setNormError(
        error.code === '23505' ? `Ya existe "${name}".` : error.message
      );
      return;
    }

    setNewNorm('');
    await onChanged();
  }

  async function updateNorm(
    norm: NormItem,
    patch: Record<string, unknown>
  ) {
    setNormError(null);

    const { error } = await supabase
      .from('norms')
      .update(patch)
      .eq('id', norm.id);

    if (error) {
      setNormError(error.message);
      return;
    }

    await onChanged();
  }

  return (
    <AdminSectionCard
      title={
        <>
          <ListChecks className="h-4 w-4" />
          4. Normas y temas
        </>
      }
      description="Define qué normas pueden aparecer en el catálogo y si son certificables."
      open={open}
      onToggle={onToggle}
    >
      {normError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {normError}
        </div>
      )}

      <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {norms.map((norm) => (
          <div
            key={norm.id}
            className="flex flex-wrap items-center justify-between gap-3 p-3"
          >
            <div>
              <p
                className={
                  norm.active
                    ? 'text-sm font-medium text-slate-800'
                    : 'text-sm text-slate-400'
                }
              >
                {norm.name}
              </p>

              {!norm.active && (
                <p className="text-xs text-slate-400">Inactiva</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
              <label className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={norm.certifiable ?? false}
                  onChange={(event) =>
                    void updateNorm(norm, {
                      certifiable: event.target.checked,
                    })
                  }
                />
                Certificable
              </label>

              <button
                type="button"
                onClick={() =>
                  void updateNorm(norm, {
                    active: !norm.active,
                  })
                }
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 hover:bg-slate-200"
              >
                <Power className="h-3.5 w-3.5" />
                {norm.active ? 'Desactivar' : 'Activar'}
              </button>
            </div>
          </div>
        ))}

        {norms.length === 0 && (
          <p className="p-4 text-center text-sm text-slate-500">
            No hay normas registradas.
          </p>
        )}
      </div>

      <form onSubmit={addNorm} className="flex flex-col gap-2 sm:flex-row">
        <input
          required
          maxLength={80}
          value={newNorm}
          onChange={(event) => setNewNorm(event.target.value)}
          placeholder="Nueva norma o tema"
          className={INPUT_CLS}
        />

        <button
          type="submit"
          disabled={savingNorm || !newNorm.trim()}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          {savingNorm ? 'Guardando...' : 'Agregar'}
        </button>
      </form>
    </AdminSectionCard>
  );
}
