import { useRef } from 'react';
import { nioToUsd, usdToNio, usdToNioRound } from '../lib/format';

export type Currency = 'USD' | 'NIO';

interface AmountInputProps {
  value: string; // lo que está escrito, en la moneda elegida
  currency: Currency;
  rate: number; // C$ por US$ 1
  nioRounding: 'up' | 'nearest'; // cómo se redondea al pasar de US$ a C$ (ofertas: 'up'; facturas: 'nearest')
  onChange: (value: string, currency: Currency) => void;
  required?: boolean;
}

// Monto con selector de moneda (US$ / C$). Al cambiar de moneda convierte lo ya escrito para no perderlo.
// Si se cambia de moneda y se vuelve sin tocar el monto, regresa al número original (sin pérdida por redondeo).
export default function AmountInput({ value, currency, rate, nioRounding, onChange, required }: AmountInputProps) {
  const lastSwitch = useRef<{ from: Currency; valueBefore: string; valueAfter: string } | null>(null);

  function switchTo(next: Currency) {
    if (next === currency) return;
    const n = Number(value);
    let result = value;
    if (value.trim() !== '' && Number.isFinite(n) && n >= 0) {
      const prev = lastSwitch.current;
      if (prev && prev.from === next && prev.valueAfter === value) {
        result = prev.valueBefore;
      } else if (next === 'NIO') {
        result = (nioRounding === 'up' ? usdToNio(n, rate) : usdToNioRound(n, rate)).toFixed(2);
      } else {
        result = nioToUsd(n, rate).toFixed(2);
      }
      lastSwitch.current = { from: currency, valueBefore: value, valueAfter: result };
    }
    onChange(result, next);
  }

  return (
    <div className="flex gap-2">
      <div className="inline-flex shrink-0 rounded-lg border overflow-hidden" role="group" aria-label="Moneda del monto">
        {(['USD', 'NIO'] as const).map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={c === currency}
            onClick={() => switchTo(c)}
            className={`px-3 py-2 text-sm font-medium ${
              c === currency ? 'bg-mcqc-petrol text-white' : 'bg-white text-slate-600 hover:bg-slate-50'
            }`}
          >
            {c === 'USD' ? 'US$' : 'C$'}
          </button>
        ))}
      </div>
      <input
        required={required}
        type="number"
        min="0"
        step="0.01"
        inputMode="decimal"
        placeholder={currency === 'USD' ? 'Monto en US$ *' : 'Monto en C$ *'}
        value={value}
        onChange={(e) => onChange(e.target.value, currency)}
        className="w-full min-w-0 px-3 py-2 text-sm border rounded-lg"
      />
    </div>
  );
}