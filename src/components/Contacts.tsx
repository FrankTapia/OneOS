import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import {
  clearOtherPrimaries,
  findDuplicateContactMessage,
} from '../lib/contacts';
import {
  Search,
  Mail,
  MessageCircle,
  Building2,
  Plus,
  Pencil,
  Copy,
} from 'lucide-react';
import { WA_RE, normalizeWhatsapp } from '../lib/validators';
import Modal from './Modal';
import ClientSearchInput from './ClientSearchInput';

interface ClientOption {
  id: string;
  legal_name: string;
  status?: string;
}

interface CompanyLink {
  id: string;
  client_id: string;
  company_name: string;
  department: string;
  is_primary: boolean;
  status: 'active' | 'inactive';
}

interface ContactCard {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  whatsapp: string | null;
  status: 'active' | 'inactive';
  links: CompanyLink[];
}

interface ContactsProps {
  clients: ClientOption[];
  departments: Record<string, string>;
  onOpenClient: (clientId: string) => void;
  onSaved?: () => void;
}

interface FormState {
  personId: string;
  firstName: string;
  lastName: string;
  email: string;
  whatsapp: string;
  primaryClientId: string;
  additionalClientIds: string[];
  department: string;
  isPrimary: boolean;
  status: 'active' | 'inactive';
}

const emptyForm = (): FormState => ({
  personId: '',
  firstName: '',
  lastName: '',
  email: '',
  whatsapp: '',
  primaryClientId: '',
  additionalClientIds: [],
  department: 'administracion',
  isPrimary: false,
  status: 'active',
});

function formatWhatsappDisplay(value: string): string {
  const clean = value.replace(/[^\d+]/g, '');
  const caMatch = /^(\+50[2-7])(\d{4})(\d{4})$/.exec(clean);

  if (caMatch) {
    return `${caMatch[1]} ${caMatch[2]} ${caMatch[3]}`;
  }

  const localMatch = /^(\d{4})(\d{4})$/.exec(clean);

  if (localMatch) {
    return `${localMatch[1]} ${localMatch[2]}`;
  }

  return value;
}

export default function Contacts({
  clients,
  departments,
  onOpenClient,
  onSaved,
}: ContactsProps) {
  const [contacts, setContacts] = useState<ContactCard[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [sortBy, setSortBy] =
    useState<'last_name' | 'company'>('company');

  const [modal, setModal] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showAdditionalClients, setShowAdditionalClients] =
    useState(false);
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);

  const clientMap = useMemo(
    () =>
      new Map(
        clients.map((client) => [client.id, client.legal_name])
      ),
    [clients]
  );

  const setField = <K extends keyof FormState>(
    field: K,
    value: FormState[K]
  ) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  async function loadContacts() {
    setLoading(true);
    setError(null);

    const { data, error: queryError } = await supabase
      .from('client_contact_links')
      .select(`
        id,
        person_id,
        client_id,
        department,
        is_primary,
        status,
        contact_people (
          id,
          first_name,
          last_name,
          email,
          whatsapp,
          status
        )
      `)
      .order('is_primary', { ascending: false })
      .order('client_id', { ascending: true });

    if (queryError) {
      setError(queryError.message);
      setContacts([]);
      setLoading(false);
      return;
    }

    const people = new Map<string, ContactCard>();

    (data || []).forEach((row: any) => {
      const person = Array.isArray(row.contact_people)
        ? row.contact_people[0]
        : row.contact_people;

      if (!person) return;

      const link: CompanyLink = {
        id: row.id,
        client_id: row.client_id,
        company_name:
          clientMap.get(row.client_id) ||
          'Empresa desconocida',
        department: row.department,
        is_primary: row.is_primary,
        status: row.status,
      };

      const existing = people.get(person.id);

      if (existing) {
        existing.links.push(link);
        return;
      }

      people.set(person.id, {
        id: person.id,
        first_name: person.first_name,
        last_name: person.last_name,
        email: person.email,
        whatsapp: person.whatsapp,
        status: person.status,
        links: [link],
      });
    });

    setContacts(Array.from(people.values()));
    setLoading(false);
  }

  useEffect(() => {
    loadContacts();
  }, [clientMap]);

  async function copyEmail(email: string) {
    try {
      await navigator.clipboard.writeText(email);
      setCopiedEmail(email);

      window.setTimeout(() => {
        setCopiedEmail((current) =>
          current === email ? null : current
        );
      }, 1800);
    } catch {
      setError('No se pudo copiar el correo.');
    }
  }

  function openNewContact() {
    setForm(emptyForm());
    setFormError(null);
    setShowAdditionalClients(false);
    setModal(true);
  }

  function openEditContact(contact: ContactCard) {
    const primaryLink =
      contact.links.find((link) => link.is_primary) ||
      contact.links[0];

    const additionalClientIds = contact.links
      .filter((link) => link.client_id !== primaryLink?.client_id)
      .map((link) => link.client_id);

    setForm({
      personId: contact.id,
      firstName: contact.first_name,
      lastName: contact.last_name,
      email: contact.email || '',
      whatsapp: contact.whatsapp || '',
      primaryClientId: primaryLink?.client_id || '',
      additionalClientIds,
      department: primaryLink?.department || 'administracion',
      isPrimary: Boolean(primaryLink?.is_primary),
      status: contact.status,
    });

    setFormError(null);
    setShowAdditionalClients(additionalClientIds.length > 0);
    setModal(true);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    if (!form.primaryClientId) {
      setFormError('Selecciona la empresa principal.');
      return;
    }

    const firstName = form.firstName.trim();
    const lastName = form.lastName.trim();
    const email = form.email.trim().toLowerCase();
    const whatsapp = normalizeWhatsapp(form.whatsapp);

    if (!firstName || !lastName) {
      setFormError('Escribe nombre y apellido.');
      return;
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFormError('El correo no es válido.');
      return;
    }

    if (whatsapp && !WA_RE.test(whatsapp)) {
      setFormError('WhatsApp inválido (+50588758899).');
      return;
    }

    setSaving(true);

    const dupMsg = await findDuplicateContactMessage({
      email: email || null,
      whatsapp: whatsapp || null,
      excludeId: form.personId || null,
    });

    if (dupMsg) {
      setSaving(false);
      setFormError(dupMsg);
      return;
    }

    const desiredClientIds = Array.from(
      new Set([
        form.primaryClientId,
        ...form.additionalClientIds,
      ])
    );

    let personId = form.personId;

    if (personId) {
      const { error: personError } = await supabase
        .from('contact_people')
        .update({
          first_name: firstName,
          last_name: lastName,
          email: email || null,
          whatsapp: whatsapp || null,
          status: form.status,
        })
        .eq('id', personId);

      if (personError) {
        setSaving(false);
        setFormError(personError.message);
        return;
      }

      const { data: existingLinks, error: existingError } = await supabase
        .from('client_contact_links')
        .select('client_id')
        .eq('person_id', personId);

      if (existingError) {
        setSaving(false);
        setFormError(existingError.message);
        return;
      }

      const existingIds = new Set<string>(
        (existingLinks || []).map((row: { client_id: string }) => row.client_id)
      );

      const removedIds = Array.from(existingIds).filter(
        (clientId) => !desiredClientIds.includes(clientId)
      );

      if (removedIds.length > 0) {
        const { error: deleteLinksError } = await supabase
          .from('client_contact_links')
          .delete()
          .eq('person_id', personId)
          .in('client_id', removedIds);

        if (deleteLinksError) {
          setSaving(false);
          setFormError(
            deleteLinksError.code === '23503'
              ? 'No puedes desvincular este contacto de una empresa porque ya tiene ofertas asociadas en ella.'
              : deleteLinksError.message
          );
          return;
        }
      }

      if (form.isPrimary) {
        const clearError = await clearOtherPrimaries(
          form.primaryClientId,
          personId
        );

        if (clearError) {
          setSaving(false);
          setFormError(clearError);
          return;
        }
      }

      const { error: primaryLinkError } = await supabase
        .from('client_contact_links')
        .upsert(
          {
            person_id: personId,
            client_id: form.primaryClientId,
            department: form.department,
            is_primary: form.isPrimary,
            status: 'active',
          },
          { onConflict: 'person_id,client_id' }
        );

      if (primaryLinkError) {
        setSaving(false);
        setFormError(primaryLinkError.message);
        return;
      }

      const newAdditionalIds = desiredClientIds.filter(
        (clientId) =>
          clientId !== form.primaryClientId && !existingIds.has(clientId)
      );

      if (newAdditionalIds.length > 0) {
        const { error: addLinksError } = await supabase
          .from('client_contact_links')
          .insert(
            newAdditionalIds.map((clientId) => ({
              person_id: personId,
              client_id: clientId,
              department: form.department,
              is_primary: false,
              status: 'active',
            }))
          );

        if (addLinksError) {
          setSaving(false);
          setFormError(addLinksError.message);
          return;
        }
      }
    } else {
      const { data, error: personError } = await supabase
        .from('contact_people')
        .insert({
          first_name: firstName,
          last_name: lastName,
          email: email || null,
          whatsapp: whatsapp || null,
          status: 'active',
        })
        .select('id')
        .single();

      if (personError || !data) {
        setSaving(false);
        setFormError(
          personError?.message || 'No se pudo crear el contacto.'
        );
        return;
      }

      personId = data.id;

      if (form.isPrimary) {
        const clearError = await clearOtherPrimaries(
          form.primaryClientId,
          personId
        );

        if (clearError) {
          setSaving(false);
          setFormError(clearError);
          return;
        }
      }

      const links = desiredClientIds.map((clientId) => ({
        person_id: personId,
        client_id: clientId,
        department: form.department,
        is_primary:
          form.isPrimary && clientId === form.primaryClientId,
        status: 'active',
      }));

      const { error: linksError } = await supabase
        .from('client_contact_links')
        .insert(links);

      if (linksError) {
        await supabase
          .from('contact_people')
          .delete()
          .eq('id', personId);

        setSaving(false);
        setFormError(linksError.message);
        return;
      }
    }

    setSaving(false);
    setModal(false);
    await loadContacts();
    onSaved?.();
  }

  const filteredContacts = useMemo(() => {
    const query = search.trim().toLowerCase();

    const result = contacts.filter((contact) => {
      const matchesDepartment =
        !departmentFilter ||
        contact.links.some(
          (link) => link.department === departmentFilter
        );

      if (!matchesDepartment) return false;
      if (!query) return true;

      const companies = contact.links
        .map((link) => link.company_name)
        .join(' ')
        .toLowerCase();

      return (
        `${contact.first_name} ${contact.last_name}`
          .toLowerCase()
          .includes(query) ||
        (contact.email || '').toLowerCase().includes(query) ||
        (contact.whatsapp || '').includes(query) ||
        companies.includes(query)
      );
    });

    return result.sort((first, second) => {
      if (sortBy === 'company') {
        return (
          first.links[0]?.company_name || ''
        ).localeCompare(
          second.links[0]?.company_name || '',
          'es'
        );
      }

      return first.last_name.localeCompare(
        second.last_name,
        'es'
      );
    });
  }, [
    contacts,
    search,
    departmentFilter,
    sortBy,
  ]);

  if (loading) {
    return (
      <p className="text-sm text-slate-500">
        Cargando contactos...
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-mcqc-dark">
            Contactos
          </h1>

          <p className="text-sm text-slate-500">
            Directorio de personas, datos de contacto y empresas que atienden.
          </p>
        </div>

        <button
          type="button"
          onClick={openNewContact}
          className="inline-flex items-center gap-1.5 self-start rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-medium text-white hover:bg-mcqc-dark"
        >
          <Plus className="h-4 w-4" />
          Nuevo contacto
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <div className="flex flex-col gap-2 lg:flex-row">
        <div className="relative flex-1 rounded-xl border border-slate-200 bg-white">
          <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />

          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por apellido, nombre, correo, WhatsApp o empresa..."
            className="w-full rounded-xl py-2.5 pl-10 pr-4 text-sm focus:outline-none"
          />
        </div>

        <select
          value={departmentFilter}
          onChange={(event) => setDepartmentFilter(event.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
        >
          <option value="">Todos los departamentos</option>

          {Object.entries(departments).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>

        <select
          value={sortBy}
          onChange={(event) =>
            setSortBy(
              event.target.value as 'last_name' | 'company'
            )
          }
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
        >
          <option value="last_name">Ordenar por apellido</option>
          <option value="company">Ordenar por empresa</option>
        </select>
      </div>

      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
        {filteredContacts.map((contact) => {
          const primaryLink =
            contact.links.find((link) => link.is_primary) ||
            contact.links.find((link) =>
              link.company_name.toLowerCase().includes('montelimar')
            ) ||
            contact.links[0];

          return (
            <article
              key={contact.id}
              className="px-3 py-3 transition-colors hover:bg-slate-50 sm:px-4"
            >
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1.4fr_1fr_auto] lg:items-center">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <h2 className="font-bold text-mcqc-dark">
                      {contact.first_name} {contact.last_name}
                    </h2>

                    {contact.status === 'inactive' && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                        Inactivo
                      </span>
                    )}

                    {contact.email && (
                      <div className="flex min-w-0 items-center gap-1 text-sm text-slate-600">
                        <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />

                        <span className="truncate">
                          {contact.email}
                        </span>

                        <button
                          type="button"
                          onClick={() => void copyEmail(contact.email || '')}
                          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-mcqc-petrol"
                          title={
                            copiedEmail === contact.email
                              ? 'Correo copiado'
                              : 'Copiar correo'
                          }
                          aria-label="Copiar correo"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>

                        {copiedEmail === contact.email && (
                          <span className="text-xs text-emerald-600">
                            Copiado
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                    {contact.whatsapp && (
                      <a
                        href={`https://wa.me/${contact.whatsapp.replace(/\D/g, '')}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-medium text-emerald-700 hover:underline"
                      >
                        <MessageCircle className="h-4 w-4" />
                        {formatWhatsappDisplay(contact.whatsapp)}
                      </a>
                    )}

                    {primaryLink && (
                      <span className="text-slate-500">
                        {departments[primaryLink.department] ||
                          primaryLink.department}
                      </span>
                    )}
                  </div>
                </div>

                <div className="min-w-0 space-y-1">
                  {contact.links.map((link) => (
                    <button
                      key={link.id}
                      type="button"
                      onClick={() => onOpenClient(link.client_id)}
                      className="flex w-full min-w-0 items-center gap-1.5 truncate text-left text-sm font-medium text-mcqc-petrol hover:underline"
                      title={link.company_name}
                    >
                      <Building2 className="h-4 w-4 shrink-0" />

                      <span className="truncate">
                        {link.company_name}
                      </span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => openEditContact(contact)}
                  className="self-start rounded-lg p-2 text-slate-500 hover:bg-slate-200 lg:self-center"
                  title="Editar contacto"
                  aria-label="Editar contacto"
                >
                  <Pencil className="h-4 w-4" />
                </button>
              </div>
            </article>
          );
        })}

        {filteredContacts.length === 0 && (
          <p className="p-8 text-center text-sm text-slate-500">
            No se encontraron contactos.
          </p>
        )}
      </div>

      <Modal
        open={modal}
        onClose={() => setModal(false)}
        title={form.personId ? 'Editar contacto' : 'Nuevo contacto'}
      >
        <form onSubmit={save} className="space-y-3">
          {formError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              required
              placeholder="Nombre *"
              value={form.firstName}
              onChange={(event) =>
                setField('firstName', event.target.value)
              }
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />

            <input
              required
              placeholder="Apellido *"
              value={form.lastName}
              onChange={(event) =>
                setField('lastName', event.target.value)
              }
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <input
            type="email"
            placeholder="Correo electrónico"
            value={form.email}
            onChange={(event) =>
              setField('email', event.target.value)
            }
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />

          <input
            placeholder="WhatsApp (+50588758899)"
            value={form.whatsapp}
            onChange={(event) =>
              setField('whatsapp', event.target.value)
            }
            onBlur={() =>
              setField(
                'whatsapp',
                normalizeWhatsapp(form.whatsapp)
              )
            }
            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Empresa principal *
            </label>

            <ClientSearchInput
              clients={clients}
              value={form.primaryClientId}
              onChange={(clientId) =>
                setForm((current) => ({
                  ...current,
                  primaryClientId: clientId,
                  additionalClientIds:
                    current.additionalClientIds.filter(
                      (id) => id !== clientId
                    ),
                }))
              }
              placeholder="Buscar empresa principal..."
              required
            />
          </div>

          <button
            type="button"
            onClick={() =>
              setShowAdditionalClients((current) => !current)
            }
            className="text-left text-sm font-medium text-mcqc-petrol hover:underline"
          >
            {showAdditionalClients
              ? 'Ocultar vinculación adicional'
              : '¿Vincular con otra empresa?'}
          </button>

          {showAdditionalClients && (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs text-slate-500">
                Opcional. Selecciona las empresas adicionales que también
                atiende esta persona.
              </p>

              <div className="max-h-40 space-y-2 overflow-y-auto">
                {clients
                  .filter(
                    (client) =>
                      client.id !== form.primaryClientId
                  )
                  .map((client) => {
                    const selected =
                      form.additionalClientIds.includes(
                        client.id
                      );

                    return (
                      <label
                        key={client.id}
                        className="flex cursor-pointer items-center gap-2 rounded-lg bg-white p-2 text-sm hover:bg-slate-100"
                      >
                        <input
                          type="checkbox"
                          checked={selected}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              additionalClientIds:
                                event.target.checked
                                  ? [
                                      ...current.additionalClientIds,
                                      client.id,
                                    ]
                                  : current.additionalClientIds.filter(
                                      (id) =>
                                        id !== client.id
                                    ),
                            }))
                          }
                        />

                        <span>{client.legal_name}</span>
                      </label>
                    );
                  })}
              </div>
            </div>
          )}

          <select
            value={form.department}
            onChange={(event) =>
              setField('department', event.target.value)
            }
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            {Object.entries(departments).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>

          {form.personId && (
            <select
              value={form.status}
              onChange={(event) =>
                setField(
                  'status',
                  event.target.value as 'active' | 'inactive'
                )
              }
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="active">Activo</option>
              <option value="inactive">Inactivo</option>
            </select>
          )}

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={form.isPrimary}
              onChange={(event) =>
                setField('isPrimary', event.target.checked)
              }
            />
            Contacto principal para la empresa principal
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModal(false)}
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
    </div>
  );
}
