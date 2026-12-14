import { createClient } from '@supabase/supabase-js';

const envUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// Si hay un problema con la configuración, aquí queda el mensaje para mostrarlo en pantalla.
export const envProblem: string | null = (() => {
  if (!envUrl || !envKey) {
    return 'No se encontró el archivo .env en la raíz del proyecto (al mismo nivel que package.json) con VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY. Después de crearlo, reinicia la aplicación.';
  }
  if (!/^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test(envUrl.trim())) {
    return 'VITE_SUPABASE_URL no parece una dirección de Supabase. Debe verse así: https://xxxxxxxxxxxxxxxxxxxx.supabase.co (cópiala de Project Settings → API).';
  }
  return null;
})();

// createClient exige valores no vacíos, por eso se usan valores de relleno si falta la configuración.
export const supabase = createClient(
  envUrl || 'https://placeholder.supabase.co',
  envKey || 'placeholder-key'
);