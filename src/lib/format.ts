// Formatos compartidos entre pantallas.
// RESPALDO: el tipo de cambio y el IVA vigentes se guardan en Administración (tabla app_settings).
export const EXCHANGE_RATE = 36.6243; // C$ por US$ 1
export const DEFAULT_IVA_RATE = 0.15; // fracción: 0.15 = 15 %

const nf = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const nio = (n: number): string => `C$ ${nf.format(n)}`;
export const usd = (n: number): string => `US$ ${nf.format(n)}`;
export const fmtNumber = (n: number): string => nf.format(n);

// 0.15 -> "15", 0.1525 -> "15.25"
export function fmtPercent(rate: number): string {
  return String(Number((rate * 100).toFixed(2)));
}

// ISO con hora -> 14/12/26 18:30 (hora local)
export function fmtDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${p(d.getFullYear() % 100)} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

// 2026-12-14 -> 14/12/26
export function fmtDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y.slice(-2)}`;
}

// Fecha de hoy (hora local) como YYYY-MM-DD
export function todayISO(): string {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

// Suma años a una fecha YYYY-MM-DD
export function addYearsISO(iso: string, years: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(Date.UTC(y + years, m - 1, d));
  return dt.toISOString().slice(0, 10);
}

function isoToUTC(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

// Suma días hábiles (lunes a viernes) a una fecha YYYY-MM-DD.
export function addBusinessDays(iso: string, days: number): string {
  const dt = new Date(isoToUTC(iso));
  let left = days;
  while (left > 0) {
    dt.setUTCDate(dt.getUTCDate() + 1);
    const wd = dt.getUTCDay();
    if (wd !== 0 && wd !== 6) left--;
  }
  return dt.toISOString().slice(0, 10);
}

// Días que faltan desde hoy hasta una fecha YYYY-MM-DD (negativo si ya pasó).
export function daysUntil(iso: string): number {
  return Math.round((isoToUTC(iso) - isoToUTC(todayISO())) / 86400000);
}

// "14/12/26" o "14/12/2026" -> "2026-12-14". Devuelve null si no es válida.
export function parseDMY(text: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{2}|\d{4})$/.exec(text.trim());
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// ---- Montos en centavos enteros ----
const rateInt = (rate: number) => Math.round(rate * 10000);
export const toCents = (amount: number) => Math.round(amount * 100);

// US$ -> C$ hacia arriba al centavo (offers.subtotal_nio)
export function usdToNio(usdAmount: number, rate: number): number {
  return Math.ceil((toCents(usdAmount) * rateInt(rate)) / 10000) / 100;
}

// US$ -> C$ redondeado al centavo más cercano (facturas)
export function usdToNioRound(usdAmount: number, rate: number): number {
  return Math.round((toCents(usdAmount) * rateInt(rate)) / 10000) / 100;
}

// C$ -> US$ a 2 decimales
export function nioToUsd(nioAmount: number, rate: number): number {
  return Math.round((toCents(nioAmount) * 10000) / rateInt(rate)) / 100;
}

export interface CatalogLineInfo {
  serviceName?: string;
  mainService?: string | null;
  subservice?: string | null;
  productPackage?: string | null;
  billingPeriod?: string | null;
  norms?: string[] | null;
  cycleComplete?: boolean | null;
}

function normCatalogKey(value?: string | null): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();
}

export function formatServiceLineDescription(info: CatalogLineInfo): string {
  const parts: string[] = [];
  const main = (info.mainService || '').trim();
  const sub = (info.subservice || '').trim();
  const pkg = (info.productPackage || '').trim();
  const period = (info.billingPeriod || '').trim();

  const mainKey = normCatalogKey(main);
  const subKey = normCatalogKey(sub);
  const pkgKey = normCatalogKey(pkg);
  const isQcYearOrRange = /^\d{4}(\s*[–-]\s*\d{4})?$/.test(period);
  const isFollowupStage = /^seguimiento\s+[12]$/i.test(pkgKey);
  const isCycle3Pkg = pkgKey === 'ciclo completo 3 anos';

  const omitSub =
    !sub ||
    subKey === mainKey ||
    (isFollowupStage && subKey.includes('seguimiento')) ||
    (mainKey === 'formacion' &&
      (subKey === 'tema' ||
        subKey === 'temas' ||
        subKey === 'temas y normas'));

  if (main) parts.push(main);
  if (!omitSub) parts.push(sub);
  if (
    pkg &&
    !isCycle3Pkg &&
    pkgKey !== subKey &&
    pkgKey !== mainKey
  ) {
    parts.push(pkg);
  }
  if (period && !isQcYearOrRange) {
    parts.push(period);
  }

  let base = parts.join(' - ') || (info.serviceName || '').trim();
  if (period && isQcYearOrRange) {
    if (isCycle3Pkg) {
      base = [base, `Ciclo completo 3 años ${period}`].filter(Boolean).join(' - ');
    } else {
      base = [base, period].filter(Boolean).join(' - ');
    }
  } else if (isCycle3Pkg) {
    base = [base, 'Ciclo completo 3 años'].filter(Boolean).join(' - ');
  }

  const extras: string[] = [];

  if (info.norms && info.norms.length > 0) {
    extras.push(info.norms.join(', '));
  }
  if (info.cycleComplete && !isCycle3Pkg) {
    extras.push('Ciclo completo');
  }

  return [base, ...extras].filter(Boolean).join(' · ');
}
