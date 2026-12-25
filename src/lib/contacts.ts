import { supabase } from './supabase';
import { escapeLike } from './validators';

export async function findDuplicateContactMessage(opts: {
  email?: string | null;
  whatsapp?: string | null;
  excludeId?: string | null;
}): Promise<string | null> {
  const mail = (opts.email || '').trim().toLowerCase();
  const wa = (opts.whatsapp || '').trim();
  if (!mail && !wa) return null;

  const base = () => {
    let q = supabase
      .from('contact_people')
      .select(
        'id, first_name, last_name, client_contact_links(clients(legal_name))'
      )
      .limit(1);
    if (opts.excludeId) q = q.neq('id', opts.excludeId);
    return q;
  };

  const [byMail, byWa] = await Promise.all([
    mail ? base().ilike('email', escapeLike(mail)) : Promise.resolve(null),
    wa ? base().eq('whatsapp', wa) : Promise.resolve(null),
  ]);

  const failed = byMail?.error || byWa?.error;
  if (failed) {
    return `No se pudo verificar si el contacto ya existe (${failed.message}).`;
  }

  const row = (byMail?.data?.[0] || byWa?.data?.[0]) as
    | {
        id: string;
        first_name: string;
        last_name: string;
        client_contact_links:
          | {
              clients:
                | { legal_name: string }
                | { legal_name: string }[]
                | null;
            }[]
          | null;
      }
    | undefined;

  if (!row) return null;

  const fullName = `${row.first_name} ${row.last_name}`.trim();
  const companyNames = Array.from(
    new Set(
      (row.client_contact_links || [])
        .map((link) =>
          Array.isArray(link.clients)
            ? link.clients[0]?.legal_name
            : link.clients?.legal_name
        )
        .filter((name): name is string => Boolean(name))
    )
  );

  return `Ya existe un contacto con ese correo o WhatsApp: ${fullName}${
    companyNames.length > 0 ? ` (${companyNames.join(', ')})` : ''
  }.`;
}

export async function clearOtherPrimaries(
  clientId: string,
  excludePersonId?: string | null
): Promise<string | null> {
  let q = supabase
    .from('client_contact_links')
    .update({ is_primary: false })
    .eq('client_id', clientId)
    .eq('is_primary', true);

  if (excludePersonId) q = q.neq('person_id', excludePersonId);

  const { error } = await q;
  return error ? error.message : null;
}
