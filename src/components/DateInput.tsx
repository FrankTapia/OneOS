import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEventHandler } from 'react';
import { Calendar } from 'lucide-react';
import { fmtDate, parseDMY } from '../lib/format';

interface DateInputProps {
  value: string; // YYYY-MM-DD o ''
  onChange: (iso: string) => void;
  required?: boolean;
  className?: string;
  onKeyDown?: KeyboardEventHandler<HTMLInputElement>;
}

function formatDigits(digits: string): string {
  let out = digits.slice(0, 2);
  if (digits.length > 2) out += '/' + digits.slice(2, 4);
  if (digits.length > 4) out += '/' + digits.slice(4);
  return out;
}

function caretAfterDigits(text: string, n: number): number {
  if (n <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < text.length; i++) {
    if (/\d/.test(text[i])) {
      seen++;
      if (seen === n) return i + 1;
    }
  }
  return text.length;
}

export default function DateInput({ value, onChange, required, className = '', onKeyDown }: DateInputProps) {
  const [text, setText] = useState(value ? fmtDate(value) : '');
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if ((parseDMY(text) ?? '') !== value) setText(value ? fmtDate(value) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  useEffect(() => {
    ref.current?.setCustomValidity(text && !parseDMY(text) ? 'Escribe una fecha válida: dd/mm/yy' : '');
  }, [text]);

  function handle(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const raw = input.value;
    const cursor = input.selectionStart ?? raw.length;
    let digits = raw.replace(/\D/g, '');
    let before = raw.slice(0, cursor).replace(/\D/g, '').length;

    if (raw.length < text.length && digits === text.replace(/\D/g, '') && before > 0) {
      digits = digits.slice(0, before - 1) + digits.slice(before);
      before -= 1;
    }

    digits = digits.slice(0, 8);
    before = Math.min(before, digits.length);
    const out = formatDigits(digits);
    setText(out);
    onChange(parseDMY(out) ?? '');

    const pos = caretAfterDigits(out, before);
    requestAnimationFrame(() => {
      if (document.activeElement === input) input.setSelectionRange(pos, pos);
    });
  }

  return (
    <div className="relative flex items-center">
      <input
        ref={ref}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="dd/mm/yy"
        maxLength={10}
        required={required}
        value={text}
        onChange={handle}
        onKeyDown={onKeyDown}
        className={`${className} pr-9 font-mono tabular-nums`}
      />
      <div
        className="absolute right-2 top-1/2 -translate-y-1/2 w-6 h-6 flex items-center justify-center rounded text-slate-400 hover:text-mcqc-petrol hover:bg-slate-100 transition-colors"
        title="Seleccionar fecha en calendario"
      >
        <Calendar className="w-4 h-4 pointer-events-none" />
        <input
          type="date"
          tabIndex={-1}
          aria-label="Abrir calendario"
          value={/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : ''}
          onChange={(e) => {
            const iso = e.target.value;
            setText(iso ? fmtDate(iso) : '');
            onChange(iso);
          }}
          className="absolute inset-0 opacity-0 cursor-pointer"
        />
      </div>
    </div>
  );
}
