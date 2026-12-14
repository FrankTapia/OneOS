// Formatos compartidos entre pantallas.

// RESPALDO: el tipo de cambio y el IVA vigentes se guardan en Administración (tabla app_settings).
// Estos valores solo se usan mientras cargan o si la configuración no se pudo leer.
export const EXCHANGE_RATE = 36.6243; // C$ por US$ 1
export const DEFAULT_IVA_RATE = 0.15; // fracción: 0.15 = 15 %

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

function isoToUTC(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

// Suma días hábiles (lunes a viernes) a una fecha YYYY-MM-DD. No considera feriados.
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

// "14/12/26" o "14/12/2026" -> "2026-12-14". Devuelve null si no es una fecha completa y real.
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

// ---- Montos ----
// Todas las cuentas se hacen en centavos enteros para evitar errores de decimales (0.1 + 0.2).
// El tipo de cambio tiene 4 decimales (36.6243), por eso se multiplica por 10 000.
const rateInt = (rate: number) => Math.round(rate * 10000);
export const toCents = (amount: number) => Math.round(amount * 100);

// US$ -> C$ hacia arriba al centavo: es exactamente lo que calcula la base de datos en offers.subtotal_nio
export function usdToNio(usd: number, rate: number): number {
  return Math.ceil((toCents(usd) * rateInt(rate)) / 10000) / 100;
}

// US$ -> C$ redondeado al centavo más cercano (facturas)
export function usdToNioRound(usd: number, rate: number): number {
  return Math.round((toCents(usd) * rateInt(rate)) / 10000) / 100;
}

// C$ -> US$ a 2 decimales (monto / tipo de cambio)
export function nioToUsd(nio: number, rate: number): number {
  return Math.round((toCents(nio) * 10000) / rateInt(rate)) / 100;
}