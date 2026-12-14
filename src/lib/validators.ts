// Reglas compartidas entre pantallas. Deben coincidir con las restricciones de la base de datos.
export const RUC_RE = /^[A-Z0-9]{14}$/;
export const WA_RE = /^\+[1-9][0-9]{7,14}$/;

// Convierte lo que escriba el usuario a formato internacional: +50588758899
export function normalizeWhatsapp(raw: string): string {
  const s = raw.replace(/[\s\-().]/g, '');
  if (!s) return '';
  if (s.startsWith('+')) return s;
  if (s.startsWith('00')) return '+' + s.slice(2);
  if (/^\d{8}$/.test(s)) return '+505' + s; // número local de Nicaragua
  if (/^505\d{8}$/.test(s)) return '+' + s;
  return s; // no se reconoce: la validación lo rechazará
}