# Configuración del proyecto SharkTracker (para el host)

Proyecto: **SharkTracker** (`fglgafhqugsmdijwsbur`, East US) en FriendsOrg.

> ✅ **Hecho el 18/12/2026.** Esta lista se conserva por si hay que repetir o cambiar alguno de estos ajustes (por ejemplo, renovar el Client Secret de Discord o una clave).

Son los ajustes del proyecto que puede necesitar el rol **Owner** en FriendsOrg. Llevan unos 10 minutos.

Las claves (Discord, Riot, Anthropic) te las pasa Kyo **por mensaje privado**. No las pongas en ningún canal ni en ningún archivo.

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
2. Añade estos tres secretos, con los valores que te pase Kyo:
   - `RIOT_API_KEY`
   - `ANTHROPIC_API_KEY`
   - `CRON_SECRET`

Kyo puede cambiarlos ella misma con su rol Developer.

## 4. Filtro de cuentas autorizadas

1. **Authentication → Auth Hooks**.
2. Añade un hook **Before User Created**.
3. Tipo: **Postgres function**. Función: `public.hook_antes_de_crear_usuario`
4. Guarda.

Con esto, solo pueden iniciar sesión las cuentas de Discord que estén en la lista del grupo (tabla `discord_autorizados`, que lleva Kyo).

---

Cuando termines, avisa a Kyo. Nada de esto cambia tu cuenta ni tus otros proyectos.
