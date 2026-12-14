import { supabase } from './supabase';

// Si ya existe un contacto con el mismo correo o WhatsApp en CUALQUIER cliente, devuelve el mensaje
// para mostrar; si no existe, devuelve null. Consulta la base de datos en el momento de guardar.
export async function findDuplicateContactMessage(opts: {
  email?: string | null;
  whatsapp?: string | null;
  excludeId?: string | null; // el contacto que se está editando
}): Promise<string | null> {
  const mail = (opts.email || '').trim().toLowerCase();
  const wa = (opts.whatsapp || '').trim();
  if (!mail && !wa) return null;

  // Para ilike, los comodines % _ y \ se escriben literales
  const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => '\\' + c);

  const base = () => {
    let q = supabase.from('client_contacts').select('full_name, clients(legal_name)').limit(1);
    if (opts.excludeId) q = q.neq('id', opts.excludeId);
    return q;
  };

  const [byMail, byWa] = await Promise.all([
    mail ? base().ilike('email', escapeLike(mail)) : Promise.resolve(null),
    wa ? base().eq('whatsapp', wa) : Promise.resolve(null),
  ]);

  const failed = byMail?.error || byWa?.error;
  if (failed) return `No se pudo verificar si el contacto ya existe (${failed.message}). Intenta de nuevo.`;

  const row = (byMail?.data?.[0] || byWa?.data?.[0]) as
    | { full_name: string; clients: { legal_name: string } | { legal_name: string }[] | null }
    | undefined;
  if (!row) return null;

  const owner = Array.isArray(row.clients) ? row.clients[0]?.legal_name : row.clients?.legal_name;
  return `Ya existe un contacto con ese correo o WhatsApp: ${row.full_name}${owner ? ` (${owner})` : ''}.`;
}

// Un cliente solo puede tener un contacto principal: quita la marca a los demás.
// Devuelve el mensaje de error, o null si salió bien.
export async function clearOtherPrimaries(clientId: string, excludeId?: string | null): Promise<string | null> {
  let q = supabase
    .from('client_contacts')
    .update({ is_primary: false })
    .eq('client_id', clientId)
    .eq('is_primary', true);
  if (excludeId) q = q.neq('id', excludeId);
  const { error } = await q;
  return error ? error.message : null;
}