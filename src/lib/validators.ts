// Reglas compartidas entre pantallas. Coinciden con las restricciones de PostgreSQL.
export const RUC_RE = /^[A-Z0-9]{14}$/;
export const WA_RE = /^\+[1-9][0-9]{7,14}$/;

export const COUNTRIES: { code: string; label: string }[] = [
  { code: 'NI', label: 'Nicaragua' },
  { code: 'PA', label: 'Panamá' },
  { code: 'CR', label: 'Costa Rica' },
  { code: 'HN', label: 'Honduras' },
  { code: 'SV', label: 'El Salvador' },
  { code: 'GT', label: 'Guatemala' },
  { code: 'OTRO', label: 'Otro país' },
];

export function countryLabel(code?: string | null): string {
  return COUNTRIES.find((c) => c.code === (code || 'NI'))?.label ?? code ?? 'Nicaragua';
}

export function formatRucInput(raw: string, country: string): string {
  const upper = raw.toUpperCase();
  return country === 'NI' ? upper.replace(/[^A-Z0-9]/g, '').slice(0, 14) : upper.slice(0, 40);
}

export function validateRuc(ruc: string, country: string): string | null {
  const v = ruc.trim().toUpperCase();
  if (!v) return 'Escribe el RUC / identificación fiscal.';
  if (country === 'NI' && !RUC_RE.test(v)) {
    return 'Para Nicaragua el RUC debe tener exactamente 14 caracteres (letras mayúsculas y números, sin espacios ni guiones).';
  }
  return null;
}

// Regla compartida para Razón Social (mayúsculas y formato exacto EMPRESA, S. A.)
export function validateLegalNameFormat(name: string): string | null {
  const upper = name.trim().toUpperCase();
  if (!upper) return 'Escribe la razón social.';
  if (/\bSOCIEDAD\s+AN[OÓ]NIMA\b\.?$/i.test(upper)) {
    return 'No escribas "SOCIEDAD ANONIMA". Usa el formato exacto: EMPRESA, S. A.';
  }
  if (/(?:,\s*|\s+)S\.?\s*A\.?$/i.test(upper)) {
    if (!/, S\. A\.$/.test(upper) || /\s, S\. A\.$/.test(upper)) {
      return 'Para Sociedad Anónima usa el formato exacto: EMPRESA, S. A. (coma, espacio, S., espacio, A., sin espacio antes de la coma).';
    }
  }
  return null;
}

// Escapa comodines % _ y \ para filtros ILIKE en PostgREST
export function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => '\\' + c);
}

// Convierte lo que escriba el usuario a formato internacional: +50588758899
export function normalizeWhatsapp(raw: string): string {
  const s = raw.replace(/[\s\-().]/g, '');
  if (!s) return '';
  if (s.startsWith('+')) return s;
  if (s.startsWith('00')) return '+' + s.slice(2);
  if (/^\d{8}$/.test(s)) return '+505' + s; // número local de Nicaragua
  if (/^505\d{8}$/.test(s)) return '+' + s;
  return s;
}
