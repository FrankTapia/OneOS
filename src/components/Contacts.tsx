import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { Search, Mail, MessageCircle, Building2, Plus } from 'lucide-react';
import { WA_RE, normalizeWhatsapp } from '../lib/validators';
import { useEscape } from '../lib/useEscape';
import { clearOtherPrimaries, findDuplicateContactMessage } from '../lib/contacts';

interface ContactRow {
  id: string;
  client_id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  department: string;
  email: string | null;
  whatsapp: string | null;
  is_primary: boolean;
}

interface ContactsProps {
  clients: { id: string; legal_name: string; status?: string }[];
  departments: Record<string, string>;
  onOpenClient: (clientId: string) => void;
  onSaved?: () => void; // avisa a la app que se creó un contacto (para actualizar el contador del dashboard)
}

export default function Contacts({ clients, departments, onOpenClient, onSaved }: ContactsProps) {
  const [contacts, setContacts] = useState<ContactRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [dept, setDept] = useState('');

  // Formulario de nuevo contacto
  const [modal, setModal] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [fClient, setFClient] = useState('');
  const [fFirst, setFFirst] = useState('');
  const [fLast, setFLast] = useState('');
  const [fDept, setFDept] = useState('administracion');
  const [fEmail, setFEmail] = useState('');
  const [fWhatsapp, setFWhatsapp] = useState('');
  const [fPrimary, setFPrimary] = useState(false);

  // Esc = Cancelar
  useEscape(modal, () => setModal(false));

  async function loadContacts() {
    const { data, error } = await supabase
      .from('client_contacts')
      .select('id, client_id, first_name, last_name, full_name, department, email, whatsapp, is_primary')
      .order('first_name');
    if (error) setError(error.message);
    else setContacts((data || []) as ContactRow[]);
    setLoading(false);
  }

  useEffect(() => {
    loadContacts();
  }, []);

  function openForm() {
    setFormError(null);
    setFClient('');
    setFFirst('');
    setFLast('');
    setFDept('administracion');
    setFEmail('');
    setFWhatsapp('');
    setFPrimary(false);
    setModal(true);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    const whatsapp = normalizeWhatsapp(fWhatsapp);
    if (whatsapp && !WA_RE.test(whatsapp)) {
      setFormError('WhatsApp inválido. Usa el formato +50588758899 (o solo los 8 dígitos y se agrega +505).');
      return;
    }
    const mail = fEmail.trim().toLowerCase();

    setSaving(true);
    // Correo o WhatsApp ya registrados en cualquier cliente
    const dupMsg = await findDuplicateContactMessage({ email: mail, whatsapp });
    if (dupMsg) {
      setFormError(dupMsg);
      setSaving(false);
      return;
    }

    // Solo puede haber un contacto principal por cliente: se quita la marca al anterior
    if (fPrimary) {
      const clearErr = await clearOtherPrimaries(fClient);
      if (clearErr) {
        setFormError(clearErr);
        setSaving(false);
        return;
      }
    }

    const { error } = await supabase.from('client_contacts').insert({
      client_id: fClient,
      first_name: fFirst.trim(),
      last_name: fLast.trim(),
      department: fDept,
      email: mail || null,
      whatsapp: whatsapp || null,
      is_primary: fPrimary,
      status: 'active',
    });
    setSaving(false);
    if (error) {
      setFormError(error.message);
      return;
    }
    setModal(false);
    await loadContacts();
    onSaved?.();
  }

  const clientName = useMemo(() => {
    const map = new Map<string, string>();
    clients.forEach((c) => map.set(c.id, c.legal_name));
    return map;
  }, [clients]);

  const filtered = contacts.filter((c) => {
    if (dept && c.department !== dept) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      c.full_name.toLowerCase().includes(q) ||
      (c.email || '').toLowerCase().includes(q) ||
      (c.whatsapp || '').includes(q) ||
      (clientName.get(c.client_id) || '').toLowerCase().includes(q)
    );
  });

  if (loading) return <p className="text-sm text-slate-500">Cargando contactos...</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-mcqc-dark">Contactos</h1>
          <p className="text-sm text-slate-500">
            Todos los contactos de todos los clientes. Para editar uno, entra al cliente.
          </p>
        </div>
        <button
          onClick={openForm}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium bg-mcqc-petrol text-white rounded-lg hover:bg-mcqc-dark self-start"
        >
          <Plus className="w-4 h-4" /> Nuevo Contacto
        </button>
      </div>

      {error && (
        <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{error}</div>
      )}

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1 bg-white rounded-xl border">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre, correo, WhatsApp o cliente..."
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl focus:outline-none"
          />
        </div>
        <select value={dept} onChange={(e) => setDept(e.target.value)} className="px-3 py-2 text-sm border rounded-xl bg-white">
          <option value="">Todos los departamentos</option>
          {Object.entries(departments).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      <p className="text-xs text-slate-500">
        {filtered.length} contacto{filtered.length === 1 ? '' : 's'}
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((c) => (
          <div key={c.id} className="bg-white p-4 rounded-xl border shadow-sm space-y-2">
            <div>
              <p className="font-semibold text-mcqc-dark">
                {c.first_name} {c.last_name}
                {c.is_primary && <span className="text-[11px] text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full ml-2">Principal</span>}
              </p>
              <p className="text-xs text-slate-500">{departments[c.department] || c.department}</p>
            </div>
            <button
              onClick={() => onOpenClient(c.client_id)}
              className="inline-flex items-center gap-1.5 text-xs text-mcqc-petrol font-medium hover:underline"
            >
              <Building2 className="w-3.5 h-3.5" /> {clientName.get(c.client_id) || 'Ver cliente'}
            </button>
            <div className="text-xs text-slate-600 space-y-1">
              {c.email && <p className="flex items-center gap-1.5"><Mail className="w-3.5 h-3.5" /> {c.email}</p>}
              {c.whatsapp && (
                <a href={`https://wa.me/${c.whatsapp.replace(/\D/g, '')}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-emerald-700 font-medium hover:underline">
                  <MessageCircle className="w-3.5 h-3.5" /> WhatsApp: {c.whatsapp}
                </a>
              )}
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="text-sm text-slate-500 col-span-full bg-white p-8 rounded-xl border text-center">
            {contacts.length === 0 ? 'Aún no hay contactos registrados.' : 'No hay contactos con esos filtros.'}
          </p>
        )}
      </div>

      {modal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={save} className="bg-white w-full max-w-md rounded-xl p-6 space-y-3 shadow-xl max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-mcqc-dark">Nuevo Contacto</h3>

            {formError && (
              <div className="p-3 text-sm bg-rose-50 text-rose-700 border border-rose-200 rounded-lg">{formError}</div>
            )}

            <select required value={fClient} onChange={(e) => setFClient(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg bg-white">
              <option value="">Cliente *</option>
              {clients.filter((c) => c.status !== 'inactive').map((c) => (
                <option key={c.id} value={c.id}>{c.legal_name}</option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Nombre *" value={fFirst} onChange={(e) => setFFirst(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
              <input required placeholder="Apellido *" value={fLast} onChange={(e) => setFLast(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            </div>
            <select value={fDept} onChange={(e) => setFDept(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg bg-white">
              {Object.entries(departments).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <input type="email" placeholder="Correo electrónico" value={fEmail} onChange={(e) => setFEmail(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-lg" />
            <div>
              <input
                placeholder="WhatsApp (+50588758899)"
                value={fWhatsapp}
                onChange={(e) => setFWhatsapp(e.target.value)}
                onBlur={() => setFWhatsapp(normalizeWhatsapp(fWhatsapp))}
                className="w-full px-3 py-2 text-sm border rounded-lg"
              />
              <p className="text-xs text-slate-400 mt-1">Escribe los 8 dígitos y se agrega +505 automáticamente.</p>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={fPrimary} onChange={(e) => setFPrimary(e.target.checked)} /> Contacto principal
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setModal(false)} className="px-4 py-2 text-sm bg-slate-100 rounded-lg">Cancelar</button>
              <button type="submit" disabled={saving} className="px-4 py-2 text-sm bg-mcqc-petrol text-white rounded-lg disabled:opacity-60">
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}