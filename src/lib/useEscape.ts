import { useEffect, useRef } from 'react';

// Esc hace lo mismo que el botón «Cancelar» del formulario abierto.
// Uso: useEscape(modalAbierto, () => setModalAbierto(false));
export function useEscape(active: boolean, onEscape: () => void) {
  const handler = useRef(onEscape);
  useEffect(() => {
    handler.current = onEscape;
  });

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing) return;
      e.preventDefault();
      handler.current();
    };
    // En fase de captura para que funcione aunque el foco esté dentro de un campo.
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [active]);
}