# Configuración del proyecto SharkTracker (para el host)

Proyecto: **SharkTracker** (`fglgafhqugsmdijwsbur`, East US) en FriendsOrg.

Son los ajustes que solo puede hacer quien tiene el rol **Owner** en FriendsOrg. Se hacen una vez y llevan unos 10 minutos. Kyo te avisará cuándo hacer el paso 4, porque antes hay que crear una función en la base de datos.

Las claves (Discord, Riot, IA) te las pasa Kyo **por mensaje privado**. No las pongas en ningún canal ni en ningún archivo.

---

## 1. Login con Discord

1. En el panel del proyecto: **Authentication → Sign In / Providers → Discord**.
2. Activa **Enable Sign in with Discord**.
3. Pega el **Client ID** y el **Client Secret** que te pase Kyo.
4. Comprueba que la **Callback URL** de esa pantalla es `https://fglgafhqugsmdijwsbur.supabase.co/auth/v1/callback`. Kyo la añade en el Discord Developer Portal.
5. Guarda.

## 2. Dirección de retorno de la app

1. **Authentication → URL Configuration**.
2. En **Redirect URLs**, añade: `sharktracker://auth-callback`
3. Guarda.

## 3. Claves secretas de las funciones

1. **Edge Functions → Secrets**.
2. Añade estos cuatro secretos, con los valores que te pase Kyo:
   - `RIOT_API_KEY`
   - `GEMINI_API_KEY`
   - `ANTHROPIC_API_KEY`
   - `CRON_SECRET`

Si Kyo puede añadirlos ella misma con su rol Developer, sáltate este paso.

## 4. Filtro de cuentas autorizadas (cuando Kyo te avise)

1. **Authentication → Auth Hooks**.
2. Añade un hook **Before User Created**.
3. Tipo: **Postgres function**. Función: `public.hook_antes_de_crear_usuario`
4. Guarda.

Con esto, solo pueden iniciar sesión las cuentas de Discord que estén en la lista del grupo.

---

Cuando termines, avisa a Kyo. Nada de esto cambia tu cuenta ni tus otros proyectos.
