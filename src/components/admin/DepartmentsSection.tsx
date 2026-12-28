import { useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, Power, Users } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { AdminSectionCard, INPUT_CLS, normalizeName } from './adminUtils';

interface ContactDepartment {
  id: string;
  code: string;
  name: string;
  active: boolean;
  sort_order: number;
}

interface DepartmentsSectionProps {
  open: boolean;
  onToggle: () => void;
}

export default function DepartmentsSection({
  open,
  onToggle,
}: DepartmentsSectionProps) {
  const [departments, setDepartments] = useState<ContactDepartment[]>([]);
  const [departmentName, setDepartmentName] = useState('');
  const [departmentCode, setDepartmentCode] = useState('');
  const [departmentError, setDepartmentError] = useState<string | null>(null);
  const [editingDepartmentId, setEditingDepartmentId] = useState<string | null>(
    null
  );
  const [savingDepartment, setSavingDepartment] = useState(false);

  async function loadDepartments() {
    const { data, error } = await supabase
      .from('contact_departments')
      .select('id, code, name, active, sort_order')
      .order('sort_order')
      .order('name');

    if (error) {
      setDepartmentError(error.message);
      return;
    }

    setDepartments((data || []) as ContactDepartment[]);
  }

  useEffect(() => {
    void loadDepartments();
  }, []);

  function clearDepartmentForm() {
    setDepartmentName('');
    setDepartmentCode('');
    setEditingDepartmentId(null);
    setDepartmentError(null);
  }

  function editDepartment(department: ContactDepartment) {
    setEditingDepartmentId(department.id);
    setDepartmentName(department.name);
    setDepartmentCode(department.code);
    setDepartmentError(null);
  }

  async function saveDepartment(event: FormEvent) {
    event.preventDefault();
    setDepartmentError(null);

    const name = normalizeName(departmentName);
    const code = departmentCode.trim().toLowerCase().replace(/\s+/g, '_');

    if (!name || !code) {
      setDepartmentError('Completa nombre y código.');
      return;
    }

    setSavingDepartment(true);

    const result = editingDepartmentId
      ? await supabase
          .from('contact_departments')
          .update({
            name,
            code,
            updated_at: new Date().toISOString(),
          })
          .eq('id', editingDepartmentId)
      : await supabase.from('contact_departments').insert({
          name,
          code,
          active: true,
          sort_order: departments.length * 10 + 10,
        });

    setSavingDepartment(false);

    if (result.error) {
      setDepartmentError(
        result.error.code === '23505'
          ? 'Ese código ya existe.'
          : result.error.message
      );
      return;
    }

    clearDepartmentForm();
    await loadDepartments();
  }

  async function toggleDepartment(department: ContactDepartment) {
    const { error } = await supabase
      .from('contact_departments')
      .update({
        active: !department.active,
        updated_at: new Date().toISOString(),
      })
      .eq('id', department.id);

    if (error) {
      setDepartmentError(error.message);
      return;
    }

    await loadDepartments();
  }

  return (
    <AdminSectionCard
      title={
        <>
          <Users className="h-4 w-4" />
          5. Departamentos de contactos
        </>
      }
      description="Agrega, edita o desactiva departamentos."
      open={open}
      onToggle={onToggle}
    >
      {departmentError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {departmentError}
        </div>
      )}

      <form
        onSubmit={saveDepartment}
        className="grid gap-2 sm:grid-cols-[1fr_180px_auto]"
      >
        <input
          required
          value={departmentName}
          onChange={(event) => setDepartmentName(event.target.value)}
          placeholder="Nombre"
          className={INPUT_CLS}
        />

        <input
          required
          value={departmentCode}
          onChange={(event) => setDepartmentCode(event.target.value)}
          placeholder="Código"
          className={INPUT_CLS}
        />

        <div className="flex gap-2">
          <button
            type="submit"
            disabled={savingDepartment}
            className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-mcqc-petrol px-3 py-2 text-sm text-white disabled:opacity-50"
          >
            {editingDepartmentId ? (
              <Pencil className="h-4 w-4" />
            ) : (
              <Plus className="h-4 w-4" />
            )}
            {editingDepartmentId ? 'Actualizar' : 'Agregar'}
          </button>

          {editingDepartmentId && (
            <button
              type="button"
              onClick={clearDepartmentForm}
              className="rounded-lg bg-slate-100 px-3 py-2 text-sm"
            >
              Cancelar
            </button>
          )}
        </div>
      </form>

      <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {departments.map((department) => (
          <div
            key={department.id}
            className="flex flex-wrap items-center justify-between gap-3 p-3"
          >
            <div>
              <p
                className={
                  department.active
                    ? 'text-sm font-medium'
                    : 'text-sm text-slate-400'
                }
              >
                {department.name}
              </p>

              <p className="font-mono text-xs text-slate-400">
                {department.code}
              </p>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => editDepartment(department)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs"
              >
                <Pencil className="h-3.5 w-3.5" />
                Editar
              </button>

              <button
                type="button"
                onClick={() => void toggleDepartment(department)}
                className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs"
              >
                <Power className="h-3.5 w-3.5" />
                {department.active ? 'Desactivar' : 'Activar'}
              </button>
            </div>
          </div>
        ))}

        {departments.length === 0 && (
          <p className="p-4 text-center text-sm text-slate-500">
            No hay departamentos registrados.
          </p>
        )}
      </div>
    </AdminSectionCard>
  );
}
