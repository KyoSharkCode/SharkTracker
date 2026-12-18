// Configuración de la app. Todo lo de acá es PÚBLICO a propósito:
// la URL y la anon key del proyecto de Supabase de SharkTracker (lo que protege
// los datos son las reglas RLS de la base: solo se lee con sesión de Discord, y
// solo pueden iniciar sesión las cuentas de Discord autorizadas).
// Las claves privadas (Riot, etc.) NUNCA van en la app: viven en las
// Edge Functions de Supabase.

module.exports = {
  SUPABASE_URL: 'https://fglgafhqugsmdijwsbur.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZnbGdhZmhxdWdzbWRpandzYnVyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc1NTEwNjEsImV4cCI6MjExMzEyNzA2MX0.iHRF8lb8wrE9_2vntnbGGzG2Z7OuUuXPU5Y9OeJMVPQ',

  // Enlace con el que Discord/Supabase devuelven a la app tras el login.
  // Tiene que estar en Supabase → Authentication → URL Configuration → Redirect URLs.
  PROTOCOL: 'sharktracker',
  AUTH_REDIRECT: 'sharktracker://auth-callback',
};
