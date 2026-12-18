// Conexión con Supabase — un solo lugar para toda la web.
//
// Proyecto de Supabase de la app (desde dic 2026). La web solo llama a la función
// pública ranking_publico(): las tablas se leen únicamente con sesión, desde la app.
// La URL y la anon key son PÚBLICAS a propósito (cualquiera las ve con F12):
// lo que protege los datos son las reglas RLS y los permisos de la base.
//
// La versión de supabase-js está FIJADA (no "@2" = "la última que salga"),
// para que una versión nueva con fallos no entre sola en la web. Para
// actualizarla, cambiar el número acá y probar la web.
//
// Uso:  import { createSupabase } from './assets/supabase.js';
//       const supabase = createSupabase();

import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/+esm';

export const SUPABASE_URL = 'https://fglgafhqugsmdijwsbur.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZnbGdhZmhxdWdzbWRpandzYnVyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc1NTEwNjEsImV4cCI6MjExMzEyNzA2MX0.iHRF8lb8wrE9_2vntnbGGzG2Z7OuUuXPU5Y9OeJMVPQ';

export function createSupabase(options) {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, options);
}
