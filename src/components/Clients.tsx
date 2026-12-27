import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import {
  clearOtherPrimaries,
  findDuplicateContactMessage,
} from '../lib/contacts';
import {
  COUNTRIES,
  countryLabel,
  formatRucInput,
  validateLegalNameFormat,
  validateRuc,
  WA_RE,
  normalizeWhatsapp,
} from '../lib/validators';
import { ADDRESS_TYPES, GEO_DEPARTMENTS } from '../lib/types';
import Modal from './Modal';
import {
  ArrowLeft,
  Globe,
  Mail,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Users,
} from 'lucide-react';

type ClientStatus = 'active' | 'inactive';
type ContactStatus = 'active' | 'inactive';

interface Client {
  id: string;
  legal_name: string;
  trade_name: string | null;
  country: string;
  ruc: string;
  status: ClientStatus;
  is_iva_exempt?: boolean;
  notes: string | null;
}

interface SharedContact {
  person_id: string;
  client_id: string;
  first_name: string;
  last_name: string;
  full_name: string;
  department: string;
  email: string | null;
  whatsapp: string | null;
  is_primary: boolean;
  status: ContactStatus;
}

interface Address {
  id: string;
  client_id: string;
  type: 'proyecto' | 'contabilidad' | 'otra';
  address: string;
  geo_department: string | null;
  maps_url: string | null;
  schedule_notes: string | null;
  is_primary: boolean;
}

interface ClientsProps {
  clients: Client[];
  selectedClient: Client | null;
  departments?: Record<string, string>;
  onSelectClient: (client: Client | null) => void;
  onClientsChanged: () => Promise<void>;
  onContactCountChanged: () => Promise<void>;
}

const DEFAULT_DEPARTMENTS: Record<string, string> = {
  contabilidad: 'Contabilidad',
  RRHH: 'RRHH',
  tesoreria: 'Tesorería',
  compras: 'Compras',
  tecnico: 'Técnico',
  administracion: 'Administración',
};

const inputClass =
  'w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-mcqc-petrol focus:outline-none';

export default function Clients({
  clients,
  selectedClient,
  departments,
  onSelectClient,
  onClientsChanged,
  onContactCountChanged,
}: ClientsProps) {
  const [search, setSearch] = useState('');
  const [contacts, setContacts] = useState<SharedContact[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);

  const [clientModal, setClientModal] = useState(false);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [clientError, setClientError] = useState<string | null>(null);
  const [savingClient, setSavingClient] = useState(false);

  const [legalName, setLegalName] = useState('');
  const [tradeName, setTradeName] = useState('');
  const [country, setCountry] = useState('NI');
  const [ruc, setRuc] = useState('');
  const [clientStatus, setClientStatus] = useState<ClientStatus>('active');
  const [ivaExempt, setIvaExempt] = useState(false);
  const [notes, setNotes] = useState('');

  const [contactModal, setContactModal] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);
  const [savingContact, setSavingContact] = useState(false);
  const [contactPersonId, setContactPersonId] = useState('');
  const [contactFirstName, setContactFirstName] = useState('');
  const [contactLastName, setContactLastName] = useState('');
  const [contactDepartment, setContactDepartment] =
    useState('administracion');
  const [contactEmail, setContactEmail] = useState('');
  const [contactWhatsapp, setContactWhatsapp] = useState('');
  const [contactPrimary, setContactPrimary] = useState(false);
  const [contactStatus, setContactStatus] = useState<ContactStatus>('active');

  const [addressModal, setAddressModal] = useState(false);
  const [addressError, setAddressError] = useState<string | null>(null);
  const [savingAddress, setSavingAddress] = useState(false);
  const [editingAddress, setEditingAddress] = useState<Address | null>(null);
  const [addressType, setAddressType] =
    useState<Address['type']>('proyecto');
  const [addressText, setAddressText] = useState('');
  const [geoDepartment, setGeoDepartment] = useState('');
  const [mapsUrl, setMapsUrl] = useState('');
  const [scheduleNotes, setScheduleNotes] = useState('');
  const [addressPrimary, setAddressPrimary] = useState(false);

  const activeDepartments =
    departments && Object.keys(departments).length > 0
      ? departments
      : DEFAULT_DEPARTMENTS;

  const filteredClients = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return clients;

    return clients.filter(
      (client) =>
        client.legal_name.toLowerCase().includes(query) ||
        (client.trade_name || '').toLowerCase().includes(query) ||
        client.ruc.toLowerCase().includes(query) ||
        countryLabel(client.country).toLowerCase().includes(query)
    );
  }, [clients, search]);

  async function loadClientDetail(clientId: string) {
    setLoadingDetail(true);
    setPageError(null);

    const [contactsResult, addressesResult] = await Promise.all([
      supabase
        .from('client_contact_links')
        .select(`
          person_id,
          client_id,
          department,
          is_primary,
          status,
          contact_people (
            first_name,
            last_name,
            email,
            whatsapp,
            status
          )
        `)
        .eq('client_id', clientId)
        .order('is_primary', { ascending: false }),

      supabase
        .from('client_addresses')
        .select('*')
        .eq('client_id', clientId)
        .order('is_primary', { ascending: false })
        .order('created_at'),
    ]);

    if (contactsResult.error) {
      setPageError(contactsResult.error.message);
    } else {
      const mapped = (contactsResult.data || [])
        .map((row: any) => {
          const person = Array.isArray(row.contact_people)
            ? row.contact_people[0]
            : row.contact_people;

          if (!person) return null;

          const effectiveStatus: ContactStatus =
            person.status === 'active' && row.status === 'active'
              ? 'active'
              : 'inactive';

          return {
            person_id: row.person_id,
            client_id: row.client_id,
            first_name: person.first_name,
            last_name: person.last_name,
            full_name: `${person.first_name} ${person.last_name}`.trim(),
            department: row.department,
            email: person.email,
            whatsapp: person.whatsapp,
            is_primary: row.is_primary,
            status: effectiveStatus,
          };
        })
        .filter(Boolean) as SharedContact[];

      setContacts(mapped);
    }

    if (addressesResult.error) {
      setPageError(addressesResult.error.message);
    } else {
      setAddresses((addressesResult.data || []) as Address[]);
    }

    setLoadingDetail(false);
  }

  useEffect(() => {
    if (selectedClient) {
      void loadClientDetail(selectedClient.id);
    } else {
      setContacts([]);
      setAddresses([]);
    }
  }, [selectedClient?.id]);

  function openClientForm(client?: Client) {
    setEditingClient(client || null);
    setClientError(null);
    setLegalName(client?.legal_name || '');
    setTradeName(client?.trade_name || '');
    setCountry(client?.country || 'NI');
    setRuc(client?.ruc || '');
    setClientStatus(client?.status || 'active');
    setIvaExempt(Boolean(client?.is_iva_exempt));
    setNotes(client?.notes || '');
    setClientModal(true);
  }

  async function saveClient(event: FormEvent) {
    event.preventDefault();
    setClientError(null);

    const cleanLegal = legalName.trim().toUpperCase();
    const cleanTrade = tradeName.trim().toUpperCase();
    const cleanRuc = ruc.trim().toUpperCase();

    const legalError = validateLegalNameFormat(cleanLegal);
    if (legalError) {
      setClientError(legalError);
      return;
    }

    const validationError = validateRuc(cleanRuc, country);

    if (validationError) {
      setClientError(validationError);
      return;
    }

    setSavingClient(true);

    const payload = {
      legal_name: cleanLegal,
      trade_name: cleanTrade || null,
      country,
      ruc: cleanRuc,
      status: clientStatus,
      is_iva_exempt: ivaExempt,
      notes: notes.trim() || null,
    };

    const result = editingClient
      ? await supabase
          .from('clients')
          .update(payload)
          .eq('id', editingClient.id)
          .select()
          .single()
      : await supabase.from('clients').insert(payload).select().single();

    setSavingClient(false);

    if (result.error) {
      setClientError(
        result.error.code === '23505'
          ? 'Ese RUC / identificación fiscal ya está registrado en otro cliente.'
          : result.error.message
      );
      return;
    }

    setClientModal(false);
    await onClientsChanged();

    if (selectedClient && editingClient?.id === selectedClient.id) {
      onSelectClient(result.data as Client);
    }
  }

  function openContactForm(contact?: SharedContact) {
    setContactError(null);

    if (contact) {
      setContactPersonId(contact.person_id);
      setContactFirstName(contact.first_name);
      setContactLastName(contact.last_name);
      setContactDepartment(contact.department);
      setContactEmail(contact.email || '');
      setContactWhatsapp(contact.whatsapp || '');
      setContactPrimary(contact.is_primary);
      setContactStatus(contact.status);
    } else {
      setContactPersonId('');
      setContactFirstName('');
      setContactLastName('');
      setContactDepartment('administracion');
      setContactEmail('');
      setContactWhatsapp('');
      setContactPrimary(false);
      setContactStatus('active');
    }

    setContactModal(true);
  }

  async function saveContact(event: FormEvent) {
    event.preventDefault();

    if (!selectedClient) return;

    setContactError(null);

    const first = contactFirstName.trim();
    const last = contactLastName.trim();
    const email = contactEmail.trim().toLowerCase();
    const whatsapp = normalizeWhatsapp(contactWhatsapp);

    if (!first || !last) {
      setContactError('Escribe nombre y apellido.');
      return;
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setContactError('El correo no es válido.');
      return;
    }

    if (whatsapp && !WA_RE.test(whatsapp)) {
      setContactError('WhatsApp inválido (+50588758899).');
      return;
    }

    setSavingContact(true);

    const dupMsg = await findDuplicateContactMessage({
      email: email || null,
      whatsapp: whatsapp || null,
      excludeId: contactPersonId || null,
    });

    if (dupMsg) {
      setSavingContact(false);
      setContactError(dupMsg);
      return;
    }

    let personId = contactPersonId;

    if (personId) {
      const { error } = await supabase
        .from('contact_people')
        .update({
          first_name: first,
          last_name: last,
          email: email || null,
          whatsapp: whatsapp || null,
        })
        .eq('id', personId);

      if (error) {
        setSavingContact(false);
        setContactError(error.message);
        return;
      }
    } else {
      const { data, error } = await supabase
        .from('contact_people')
        .insert({
          first_name: first,
          last_name: last,
          email: email || null,
          whatsapp: whatsapp || null,
          status: 'active',
        })
        .select('id')
        .single();

      if (error || !data) {
        setSavingContact(false);
        setContactError(error?.message || 'No se pudo crear el contacto.');
        return;
      }

      personId = data.id;
    }

    if (contactPrimary) {
      const clearError = await clearOtherPrimaries(
        selectedClient.id,
        personId
      );

      if (clearError) {
        setSavingContact(false);
        setContactError(clearError);
        return;
      }
    }

    const { error: linkError } = await supabase
      .from('client_contact_links')
      .upsert(
        {
          person_id: personId,
          client_id: selectedClient.id,
          department: contactDepartment,
          is_primary: contactPrimary,
          status: contactStatus,
        },
        { onConflict: 'person_id,client_id' }
      );

    setSavingContact(false);

    if (linkError) {
      setContactError(linkError.message);
      return;
    }

    setContactModal(false);
    await loadClientDetail(selectedClient.id);
    await onContactCountChanged();
  }

  function openAddressForm(address?: Address) {
    setAddressError(null);
    setEditingAddress(address || null);
    setAddressType(address?.type || 'proyecto');
    setAddressText(address?.address || '');
    setGeoDepartment(address?.geo_department || '');
    setMapsUrl(address?.maps_url || '');
    setScheduleNotes(address?.schedule_notes || '');
    setAddressPrimary(
      address
        ? address.is_primary
        : !addresses.some((item) => item.type === 'proyecto')
    );
    setAddressModal(true);
  }

  async function saveAddress(event: FormEvent) {
    event.preventDefault();

    if (!selectedClient) return;

    setAddressError(null);

    if (mapsUrl && !/^https?:\/\//i.test(mapsUrl.trim())) {
      setAddressError('El enlace debe empezar con http:// o https://');
      return;
    }

    setSavingAddress(true);

    if (addressPrimary) {
      const { error } = await supabase
        .from('client_addresses')
        .update({ is_primary: false })
        .eq('client_id', selectedClient.id)
        .eq('type', addressType)
        .eq('is_primary', true);

      if (error) {
        setSavingAddress(false);
        setAddressError(error.message);
        return;
      }
    }

    const payload = {
      client_id: selectedClient.id,
      type: addressType,
      address: addressText.trim(),
      geo_department: geoDepartment || null,
      maps_url: mapsUrl.trim() || null,
      schedule_notes: scheduleNotes.trim() || null,
      is_primary: addressPrimary,
    };

    const result = editingAddress
      ? await supabase
          .from('client_addresses')
          .update(payload)
          .eq('id', editingAddress.id)
      : await supabase.from('client_addresses').insert(payload);

    setSavingAddress(false);

    if (result.error) {
      setAddressError(result.error.message);
      return;
    }

    setAddressModal(false);
    await loadClientDetail(selectedClient.id);
  }

  if (selectedClient) {
    return (
      <div className="space-y-5">
        {pageError && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {pageError}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onSelectClient(null)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-mcqc-petrol hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a empresas
          </button>

          <button
            type="button"
            onClick={() => openClientForm(selectedClient)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
          >
            <Pencil className="h-4 w-4" />
            Editar empresa
          </button>
        </div>

        <section className="space-y-2 rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-bold text-mcqc-dark">
              {selectedClient.legal_name}
            </h2>

            <span
              className={`text-xs font-semibold ${
                selectedClient.status === 'active'
                  ? 'text-emerald-700'
                  : 'text-slate-500'
              }`}
            >
              {selectedClient.status === 'active' ? 'Activo' : 'Inactivo'}
            </span>
          </div>

          <p className="flex flex-wrap items-center gap-2 text-sm text-slate-500">
            <span>{selectedClient.trade_name || 'Sin nombre comercial'}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Globe className="h-3.5 w-3.5" />
              {countryLabel(selectedClient.country)}
            </span>
            <span>·</span>
            <span className="font-mono">RUC: {selectedClient.ruc}</span>
          </p>

          {selectedClient.notes && (
            <p className="border-t border-slate-100 pt-2 text-sm text-slate-600">
              {selectedClient.notes}
            </p>
          )}
        </section>

        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-base font-bold text-mcqc-dark">
            <Users className="h-4 w-4" />
            Contactos ({contacts.length})
          </h3>

          <button
            type="button"
            onClick={() => openContactForm()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-mcqc-petrol px-3.5 py-2 text-sm font-medium text-white hover:bg-mcqc-dark"
          >
            <Plus className="h-4 w-4" />
            Nuevo contacto
          </button>
        </div>

        {loadingDetail ? (
          <p className="text-sm text-slate-500">Cargando información...</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {contacts.map((contact) => (
              <article
                key={`${contact.client_id}-${contact.person_id}`}
                className="space-y-2 rounded-xl border border-slate-200 bg-white p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-mcqc-dark">
                        {contact.full_name}
                      </p>

                      {contact.status === 'inactive' && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                          Inactivo
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-500">
                      {activeDepartments[contact.department] ||
                        contact.department}

                      {contact.is_primary && (
                        <span className="font-medium text-teal-700">
                          {' '}
                          · Principal
                        </span>
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => openContactForm(contact)}
                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                    title="Editar contacto"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                </div>

                {contact.email && (
                  <p className="flex items-center gap-1.5 text-xs text-slate-600">
                    <Mail className="h-3.5 w-3.5 text-slate-400" />
                    {contact.email}
                  </p>
                )}

                {contact.whatsapp && (
                  <a
                    href={`https://wa.me/${contact.whatsapp.replace(/\D/g, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:underline"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    WhatsApp: {contact.whatsapp}
                  </a>
                )}
              </article>
            ))}

            {contacts.length === 0 && (
              <p className="col-span-full rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
                Esta empresa aún no tiene contactos.
              </p>
            )}
          </div>
        )}

        <div className="flex items-center justify-between pt-2">
          <h3 className="flex items-center gap-2 text-base font-bold text-mcqc-dark">
            <MapPin className="h-4 w-4" />
            Direcciones ({addresses.length})
          </h3>

          <button
            type="button"
            onClick={() => openAddressForm()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-mcqc-petrol px-3.5 py-2 text-sm font-medium text-white hover:bg-mcqc-dark"
          >
            <Plus className="h-4 w-4" />
            Nueva dirección
          </button>
        </div>

        {(['proyecto', 'contabilidad', 'otra'] as const).map((type) => {
          const list = addresses.filter((address) => address.type === type);

          if (list.length === 0) return null;

          return (
            <div key={type} className="space-y-2">
              <p className="text-xs font-semibold text-slate-500">
                {ADDRESS_TYPES[type]}
              </p>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {list.map((address) => (
                  <article
                    key={address.id}
                    className="space-y-2 rounded-xl border border-slate-200 bg-white p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-mcqc-dark">
                          {address.address}

                          {address.is_primary && (
                            <span className="ml-2 text-xs font-medium text-teal-700">
                              · Principal
                            </span>
                          )}
                        </p>

                        {address.geo_department && (
                          <p className="text-xs text-slate-500">
                            {address.geo_department}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => openAddressForm(address)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                        title="Editar dirección"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    </div>

                    {address.schedule_notes && (
                      <p className="text-xs text-slate-500">
                        Horario/notas: {address.schedule_notes}
                      </p>
                    )}

                    {address.maps_url && (
                      <a
                        href={address.maps_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-mcqc-petrol hover:underline"
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        Abrir en Google Maps
                      </a>
                    )}
                  </article>
                ))}
              </div>
            </div>
          );
        })}

        {addresses.length === 0 && (
          <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500">
            Esta empresa aún no tiene direcciones.
          </p>
        )}

        <Modal
          open={contactModal}
          onClose={() => setContactModal(false)}
          title={contactPersonId ? 'Editar contacto' : 'Nuevo contacto'}
        >
          <form onSubmit={saveContact} className="space-y-3">
            {contactError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                {contactError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <input
                required
                placeholder="Nombre *"
                value={contactFirstName}
                onChange={(event) =>
                  setContactFirstName(event.target.value)
                }
                className={inputClass}
              />

              <input
                required
                placeholder="Apellido *"
                value={contactLastName}
                onChange={(event) =>
                  setContactLastName(event.target.value)
                }
                className={inputClass}
              />
            </div>

            <select
              value={contactDepartment}
              onChange={(event) =>
                setContactDepartment(event.target.value)
              }
              className={`${inputClass} bg-white`}
            >
              {Object.entries(activeDepartments).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>

            <input
              type="email"
              placeholder="Correo electrónico"
              value={contactEmail}
              onChange={(event) => setContactEmail(event.target.value)}
              className={inputClass}
            />

            <input
              placeholder="WhatsApp (+50588758899)"
              value={contactWhatsapp}
              onChange={(event) =>
                setContactWhatsapp(event.target.value)
              }
              onBlur={() =>
                setContactWhatsapp(normalizeWhatsapp(contactWhatsapp))
              }
              className={inputClass}
            />

            {contactPersonId && (
              <select
                value={contactStatus}
                onChange={(event) =>
                  setContactStatus(event.target.value as ContactStatus)
                }
                className={`${inputClass} bg-white`}
              >
                <option value="active">Activo en esta empresa</option>
                <option value="inactive">Inactivo en esta empresa</option>
              </select>
            )}

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={contactPrimary}
                onChange={(event) =>
                  setContactPrimary(event.target.checked)
                }
              />
              Contacto principal para esta empresa
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setContactModal(false)}
                className="rounded-lg bg-slate-100 px-4 py-2 text-sm"
              >
                Cancelar
              </button>

              <button
                type="submit"
                disabled={savingContact}
                className="rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
              >
                {savingContact ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        </Modal>

        <Modal
          open={addressModal}
          onClose={() => setAddressModal(false)}
          title={editingAddress ? 'Editar dirección' : 'Nueva dirección'}
        >
          <form onSubmit={saveAddress} className="space-y-3">
            {addressError && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                {addressError}
              </div>
            )}

            <select
              value={addressType}
              onChange={(event) =>
                setAddressType(event.target.value as Address['type'])
              }
              className={`${inputClass} bg-white`}
            >
              {Object.entries(ADDRESS_TYPES).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>

            <textarea
              required
              rows={2}
              placeholder="Dirección *"
              value={addressText}
              onChange={(event) => setAddressText(event.target.value)}
              className={inputClass}
            />

            <select
              value={geoDepartment}
              onChange={(event) => setGeoDepartment(event.target.value)}
              className={`${inputClass} bg-white`}
            >
              <option value="">Departamento (opcional)</option>

              {GEO_DEPARTMENTS.map((department) => (
                <option key={department} value={department}>
                  {department}
                </option>
              ))}
            </select>

            <input
              placeholder="Enlace de Google Maps"
              value={mapsUrl}
              onChange={(event) => setMapsUrl(event.target.value)}
              className={inputClass}
            />

            <input
              placeholder="Horario / notas"
              value={scheduleNotes}
              onChange={(event) => setScheduleNotes(event.target.value)}
              className={inputClass}
            />

            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={addressPrimary}
                onChange={(event) =>
                  setAddressPrimary(event.target.checked)
                }
              />
              Dirección principal
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddressModal(false)}
                className="rounded-lg bg-slate-100 px-4 py-2 text-sm"
              >
                Cancelar
              </button>

              <button
                type="submit"
                disabled={savingAddress}
                className="rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
              >
                {savingAddress ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {pageError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {pageError}
        </div>
      )}

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-mcqc-dark">
            Empresas Clientes
          </h1>

          <p className="text-sm text-slate-500">
            Clientes, contactos compartidos y direcciones.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openClientForm()}
          className="inline-flex items-center gap-1.5 self-start rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-medium text-white hover:bg-mcqc-dark"
        >
          <Plus className="h-4 w-4" />
          Nuevo cliente
        </button>
      </div>

      <div className="relative rounded-xl border border-slate-200 bg-white">
        <Search className="absolute left-3.5 top-3.5 h-4 w-4 text-slate-400" />

        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Buscar por razón social, nombre comercial, país o RUC..."
          className="w-full rounded-xl py-2.5 pl-10 pr-4 text-sm focus:outline-none"
        />
      </div>

      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
        {filteredClients.map((client) => (
          <div
            key={client.id}
            onClick={() => onSelectClient(client)}
            className="flex cursor-pointer items-center justify-between gap-3 p-4 transition-colors hover:bg-slate-50"
          >
            <div className="min-w-0">
              <p className="truncate font-semibold text-mcqc-dark">
                {client.legal_name}
              </p>

              <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                <span>{client.trade_name || 'Sin nombre comercial'}</span>
                <span>·</span>
                <span>{countryLabel(client.country)}</span>
                <span>·</span>
                <span className="font-mono">RUC: {client.ruc}</span>
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-3">
              {client.is_iva_exempt && (
                <span className="text-xs font-medium text-amber-700">
                  Exonerado IVA
                </span>
              )}

              <span
                className={`text-xs font-medium ${
                  client.status === 'active'
                    ? 'text-emerald-700'
                    : 'text-slate-400'
                }`}
              >
                {client.status === 'active' ? 'Activo' : 'Inactivo'}
              </span>

              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  openClientForm(client);
                }}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200"
                title="Editar"
              >
                <Pencil className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}

        {filteredClients.length === 0 && (
          <p className="p-8 text-center text-sm text-slate-500">
            No hay clientes que coincidan.
          </p>
        )}
      </div>

      <Modal
        open={clientModal}
        onClose={() => setClientModal(false)}
        title={editingClient ? 'Editar Cliente' : 'Nuevo Cliente'}
      >
        <form onSubmit={saveClient} className="space-y-3">
          {clientError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
              {clientError}
            </div>
          )}

          <div className="space-y-1">
            <input
              required
              placeholder="Razón social * (ej: EMPRESA, S. A.)"
              value={legalName}
              onChange={(event) =>
                setLegalName(event.target.value.toUpperCase())
              }
              className={`${inputClass} uppercase`}
            />
            <p className="text-[11px] text-slate-500">
              Solo mayúsculas. Para S. A. usa el formato exacto:{' '}
              <span className="font-mono font-medium text-slate-700">
                EMPRESA, S. A.
              </span>{' '}
              (coma, espacio, S., espacio, A.).
            </p>
          </div>

          <input
            placeholder="Nombre comercial"
            value={tradeName}
            onChange={(event) =>
              setTradeName(event.target.value.toUpperCase())
            }
            className={`${inputClass} uppercase`}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <select
              value={country}
              onChange={(event) => {
                const next = event.target.value;
                setCountry(next);

                if (next === 'NI') {
                  setRuc((current) => formatRucInput(current, 'NI'));
                }
              }}
              className={`${inputClass} bg-white`}
            >
              {COUNTRIES.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label}
                </option>
              ))}
            </select>

            <select
              value={clientStatus}
              onChange={(event) =>
                setClientStatus(event.target.value as ClientStatus)
              }
              className={`${inputClass} bg-white`}
            >
              <option value="active">Activo</option>
              <option value="inactive">Inactivo</option>
            </select>
          </div>

          <input
            required
            placeholder={
              country === 'NI'
                ? 'RUC (14 caracteres) *'
                : 'RUC / Identificación fiscal *'
            }
            value={ruc}
            maxLength={country === 'NI' ? 14 : 40}
            onChange={(event) =>
              setRuc(formatRucInput(event.target.value, country))
            }
            className={`${inputClass} font-mono uppercase`}
          />

          <textarea
            rows={2}
            placeholder="Notas"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            className={inputClass}
          />

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={ivaExempt}
              onChange={(event) => setIvaExempt(event.target.checked)}
            />
            Cliente exonerado de IVA
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setClientModal(false)}
              className="rounded-lg bg-slate-100 px-4 py-2 text-sm"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={savingClient}
              className="rounded-lg bg-mcqc-petrol px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              {savingClient ? 'Guardando...' : 'Guardar'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
