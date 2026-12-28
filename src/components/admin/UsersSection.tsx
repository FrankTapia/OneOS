import { useEffect, useState } from 'react';
import { Power, ShieldCheck } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import type { UserRoleRow } from '../../lib/types';
import { AdminSectionCard, INPUT_CLS, normalizeName } from './adminUtils';

interface UsersSectionProps {
  currentUserId: string;
  open: boolean;
  onToggle: () => void;
  onChanged: () => void | Promise<void>;
}

export default function UsersSection({
  currentUserId,
  open,
  onToggle,
  onChanged,
}: UsersSectionProps) {
  const [users, setUsers] = useState<UserRoleRow[]>([]);
  const [nameDrafts, setNameDrafts] = useState<Record<string, string>>({});
  const [userError, setUserError] = useState<string | null>(null);

  async function loadUsers() {
    const { data, error } = await supabase
      .from('user_roles')
      .select('*')
      .order('created_at', { ascending: false });

    if (!error && data) {
      setUsers(data as UserRoleRow[]);
    }
  }

  useEffect(() => {
    void loadUsers();
  }, []);

  async function updateUser(
    userId: string,
    patch: Partial<Pick<UserRoleRow, 'role' | 'active' | 'full_name'>>
  ) {
    setUserError(null);

    const { error } = await supabase
      .from('user_roles')
      .update(patch)
      .eq('user_id', userId);

    if (error) {
      setUserError(error.message);
      return;
    }

    await loadUsers();
    await onChanged();
  }

  async function commitUserName(user: UserRoleRow) {
    const draft = nameDrafts[user.user_id];

    if (draft === undefined) return;

    const fullName = normalizeName(draft);

    setNameDrafts((current) => {
      const next = { ...current };
      delete next[user.user_id];
      return next;
    });

    if (fullName === (user.full_name || '')) return;

    await updateUser(user.user_id, {
      full_name: fullName || null,
    });
  }

  return (
    <AdminSectionCard
      title={
        <>
          <ShieldCheck className="h-4 w-4" />
          7. Usuarios y accesos
        </>
      }
      description="Configura responsables, roles y estado de los usuarios."
      open={open}
      onToggle={onToggle}
    >
      {userError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {userError}
        </div>
      )}

      <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
        {users.map((user) => {
          const isSelf = user.user_id === currentUserId;
          const inactive = user.active === false;

          return (
            <div
              key={user.user_id}
              className="flex flex-col gap-3 p-3 lg:flex-row lg:items-center lg:justify-between"
            >
              <div className="min-w-0 flex-1">
                <input
                  maxLength={60}
                  value={nameDrafts[user.user_id] ?? user.full_name ?? ''}
                  onChange={(event) =>
                    setNameDrafts((current) => ({
                      ...current,
                      [user.user_id]: event.target.value,
                    }))
                  }
                  onBlur={() => void commitUserName(user)}
                  className={`${INPUT_CLS} ${inactive ? 'text-slate-400' : ''}`}
                  placeholder="Nombre del responsable"
                />

                <p className="mt-1 truncate text-xs text-slate-500">
                  {user.email || user.user_id}
                  {isSelf && ' · tú'}
                  {inactive && ' · Inactivo'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={user.role}
                  disabled={isSelf}
                  onChange={(event) =>
                    void updateUser(user.user_id, {
                      role: event.target.value as 'admin' | 'user',
                    })
                  }
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs disabled:opacity-50"
                >
                  <option value="user">Usuario</option>
                  <option value="admin">Administrador</option>
                </select>

                <button
                  type="button"
                  disabled={isSelf}
                  onClick={() =>
                    void updateUser(user.user_id, {
                      active: inactive,
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs disabled:opacity-50"
                >
                  <Power className="h-3.5 w-3.5" />
                  {inactive ? 'Activar' : 'Desactivar'}
                </button>
              </div>
            </div>
          );
        })}

        {users.length === 0 && (
          <p className="p-4 text-center text-sm text-slate-500">
            No hay usuarios registrados.
          </p>
        )}
      </div>
    </AdminSectionCard>
  );
}
