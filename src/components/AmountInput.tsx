import { useRef } from 'react';
import { nioToUsd, usdToNio, usdToNioRound } from '../lib/format';

export type Currency = 'USD' | 'NIO';

interface AmountInputProps {
  value: string;
  currency: Currency;
  rate: number;
  nioRounding?: 'ceil' | 'nearest';
  required?: boolean;
  onChange: (value: string, currency: Currency) => void;
}

function hasMaximumTwoDecimals(value: string): boolean {
  return /^\d*(\.\d{0,2})?$/.test(value);
}

function normalizeAmount(value: string): string {
  return value.replace(',', '.');
}

export default function AmountInput({
  value,
  currency,
  rate,
  nioRounding = 'ceil',
  required,
  onChange,
}: AmountInputProps) {
  const lastSwitch = useRef<{
    from: Currency;
    valueBefore: string;
    valueAfter: string;
  } | null>(null);

  function switchTo(next: Currency) {
    if (next === currency) return;

    const prev = lastSwitch.current;

    if (prev && prev.from === next && prev.valueAfter === value) {
      lastSwitch.current = {
        from: currency,
        valueBefore: value,
        valueAfter: prev.valueBefore,
      };

      onChange(prev.valueBefore, next);
      return;
    }

    const num = Number(value);
    let result = value;

    if (value.trim() !== '' && Number.isFinite(num) && num >= 0) {
      const converted =
        next === 'NIO'
          ? nioRounding === 'nearest'
            ? usdToNioRound(num, rate)
            : usdToNio(num, rate)
          : nioToUsd(num, rate);

      result = converted.toFixed(2);

      lastSwitch.current = {
        from: currency,
        valueBefore: value,
        valueAfter: result,
      };
    }

    onChange(result, next);
  }

  function handleChange(valueFromInput: string) {
    const normalized = normalizeAmount(valueFromInput);

    if (!hasMaximumTwoDecimals(normalized)) {
      return;
    }

    onChange(normalized, currency);
  }

  return (
    <div className="flex gap-2">
      <div
        className="inline-flex shrink-0 overflow-hidden rounded-lg border border-slate-200"
        role="group"
        aria-label="Moneda del monto"
      >
        {(['USD', 'NIO'] as const).map((c) => (
          <button
            key={c}
            type="button"
            aria-pressed={c === currency}
            onClick={() => switchTo(c)}
            className={`whitespace-nowrap px-3 py-2 text-sm font-medium transition-colors ${
              c === currency
                ? 'bg-mcqc-petrol text-white'
                : 'bg-white text-slate-600 hover:bg-slate-50'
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
        onChange={(event) => handleChange(event.target.value)}
        className="w-full min-w-0 rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm tabular-nums"
      />
    </div>
  );
}
