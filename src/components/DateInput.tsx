import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEventHandler } from 'react';
import { fmtDate, parseDMY } from '../lib/format';

interface DateInputProps {
  value: string; // YYYY-MM-DD o ''
  onChange: (iso: string) => void; // '' mientras la fecha esté incompleta o no sea válida
  required?: boolean;
  className?: string;
  onKeyDown?: KeyboardEventHandler<HTMLInputElement>;
}

// 141226 -> 14/12/26
function formatDigits(digits: string): string {
  let out = digits.slice(0, 2);
  if (digits.length > 2) out += '/' + digits.slice(2, 4);
  if (digits.length > 4) out += '/' + digits.slice(4);
  return out;
}

// Posición del cursor justo después del dígito número n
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

// Campo de fecha en formato dd/mm/yy (el <input type="date"> del navegador no permite fijar el formato).
// Se escriben solo los números y las diagonales se agregan solas: 141226 -> 14/12/26.
export default function DateInput({ value, onChange, required, className, onKeyDown }: DateInputProps) {
  const [text, setText] = useState(value ? fmtDate(value) : '');
  const ref = useRef<HTMLInputElement>(null);

  // Si la fecha cambia desde fuera (p. ej. se abre otro registro), se actualiza el texto.
  useEffect(() => {
    if ((parseDMY(text) ?? '') !== value) setText(value ? fmtDate(value) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  // Mensaje de validación del navegador cuando hay algo escrito pero la fecha no es válida.
  useEffect(() => {
    ref.current?.setCustomValidity(text && !parseDMY(text) ? 'Escribe una fecha válida: dd/mm/yy' : '');
  }, [text]);

  function handle(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const raw = input.value;
    const cursor = input.selectionStart ?? raw.length;
    let digits = raw.replace(/\D/g, '');
    let before = raw.slice(0, cursor).replace(/\D/g, '').length; // dígitos a la izquierda del cursor

    // Si solo se borró una «/», se quita también el número que está antes de ella.
    // Si no, la «/» se volvería a poner sola y no dejaría seguir borrando.
    if (raw.length < text.length && digits === text.replace(/\D/g, '') && before > 0) {
      digits = digits.slice(0, before - 1) + digits.slice(before);
      before -= 1;
    }

    digits = digits.slice(0, 8);
    before = Math.min(before, digits.length);
    const out = formatDigits(digits);
    setText(out);
    onChange(parseDMY(out) ?? '');

    // Deja el cursor donde estaba (si se edita en medio, no salta al final)
    const pos = caretAfterDigits(out, before);
    requestAnimationFrame(() => {
      if (document.activeElement === input) input.setSelectionRange(pos, pos);
    });
  }

  return (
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
      className={className}
    />
  );
}