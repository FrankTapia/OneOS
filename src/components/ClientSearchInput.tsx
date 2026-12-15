import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Search, X } from 'lucide-react';

export interface ClientSearchOption {
  id: string;
  legal_name: string;
  trade_name?: string | null;
  ruc?: string | null;
  status?: string;
  is_iva_exempt?: boolean;
}

interface ClientSearchInputProps {
  clients: ClientSearchOption[];
  value: string;
  onChange: (clientId: string) => void;
  required?: boolean;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
}

function norm(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export default function ClientSearchInput({
  clients,
  value,
  onChange,
  required,
  placeholder = 'Buscar cliente por nombre o RUC...',
  disabled,
  className = '',
}: ClientSearchInputProps) {
  const selected = useMemo(() => clients.find((c) => c.id === value) ?? null, [clients, value]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(selected?.legal_name || '');
  const [hasTyped, setHasTyped] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);

  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setQuery(selected?.legal_name || '');
      setHasTyped(false);
    }
  }, [selected, open]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    if (required && !value) {
      el.setCustomValidity('Selecciona un cliente de la lista.');
    } else {
      el.setCustomValidity('');
    }
  }, [required, value]);

  useEffect(() => {
    if (!open) return;
    const onDocDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setHasTyped(false);
        setQuery(selected?.legal_name || '');
      }
    };
    document.addEventListener('mousedown', onDocDown);
    return () => document.removeEventListener('mousedown', onDocDown);
  }, [open, selected]);

  const matches = useMemo(() => {
    const q = hasTyped ? norm(query.trim()) : '';
    const list = q
      ? clients.filter((c) => {
          const hay = norm(`${c.legal_name} ${c.trade_name || ''} ${c.ruc || ''}`);
          return hay.includes(q);
        })
      : clients;
    return list.slice(0, 40);
  }, [clients, query, hasTyped]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query, open]);

  function selectClient(c: ClientSearchOption) {
    onChange(c.id);
    setQuery(c.legal_name);
    setHasTyped(false);
    setOpen(false);
  }

  function clearSelection() {
    onChange('');
    setQuery('');
    setHasTyped(true);
    setOpen(true);
    inputRef.current?.focus();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (!open) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => (matches.length ? (i + 1) % matches.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => (matches.length ? (i - 1 + matches.length) % matches.length : 0));
    } else if (e.key === 'Enter') {
      if (matches[activeIdx]) {
        e.preventDefault();
        e.stopPropagation();
        selectClient(matches[activeIdx]);
      }
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          disabled={disabled}
          autoComplete="off"
          placeholder={placeholder}
          value={query}
          onFocus={(e) => {
            if (disabled) return;
            setOpen(true);
            setHasTyped(false);
            if (selected) e.currentTarget.select();
          }}
          onChange={(e) => {
            const val = e.target.value;
            setQuery(val);
            setHasTyped(true);
            setOpen(true);
            if (val.trim() === '' && value) {
              onChange('');
            }
          }}
          onKeyDown={handleKeyDown}
          className={`w-full pl-9 ${value ? 'pr-8' : 'pr-3'} py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:border-mcqc-petrol disabled:bg-slate-50 ${className}`}
        />
        {value && !disabled && (
          <button
            type="button"
            tabIndex={-1}
            onClick={clearSelection}
            title="Quitar cliente"
            aria-label="Quitar cliente"
            className="absolute right-2 p-1 text-slate-400 hover:text-slate-700 rounded"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {open && !disabled && (
        <div className="absolute z-50 left-0 right-0 mt-1 max-h-56 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-lg divide-y divide-slate-100">
          {matches.map((c, idx) => {
            const isSelected = c.id === value;
            const isActive = idx === activeIdx;
            return (
              <button
                key={c.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  selectClient(c);
                }}
                onMouseEnter={() => setActiveIdx(idx)}
                className={`w-full text-left px-3 py-2 text-sm transition-colors ${
                  isActive ? 'bg-slate-100' : isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                }`}
              >
                <p className="font-medium text-mcqc-dark truncate">
                  {c.legal_name}
                  {c.trade_name && c.trade_name !== c.legal_name && (
                    <span className="text-xs font-normal text-slate-500"> · {c.trade_name}</span>
                  )}
                </p>
                {(c.ruc || c.is_iva_exempt || c.status === 'inactive') && (
                  <p className="text-[11px] text-slate-500 font-mono flex flex-wrap gap-2">
                    {c.ruc && <span>RUC: {c.ruc}</span>}
                    {c.is_iva_exempt && <span className="font-sans text-amber-700">· Exonerado IVA</span>}
                    {c.status === 'inactive' && <span className="font-sans text-slate-400">· Inactivo</span>}
                  </p>
                )}
              </button>
            );
          })}
          {matches.length === 0 && (
            <p className="px-3 py-3 text-xs text-slate-500 text-center">No se encontraron clientes.</p>
          )}
        </div>
      )}
    </div>
  );
}
