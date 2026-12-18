# SharkTracker 🦈

Tracker de League of Legends para un grupo de amigos: ranking de SoloQ en vivo en la web y una app de escritorio con overlay en partida, pantalla de carga, Meta, En Vivo y clips.

Proyecto personal, sin fines comerciales. No está respaldado por Riot Games.

---

## Qué tiene

| Página | Para qué sirve |
|---|---|
| `index.html` | Portada del ranking de SoloQ del grupo: podio con la skin favorita de cada uno, primera victoria del día, partida del mes, insignias de las últimas 10 partidas y de la semana, tabla (racha, quién está en partida, rol, rango y winrate), historial individual, Rey de la Temporada, cuenta regresiva del split e historial de logros. Se actualiza en vivo. Pública, sin login. |
| `descargar.html` | App de escritorio: descarga del instalador (la publicación más reciente de GitHub que lo tenga), vista previa, notas del parche y guía. |

Desde diciembre de 2026 la web es solo eso. La tienda, los retos, las misiones, los Pickems, los perfiles, las páginas de partidas y el overlay de OBS se quitaron; siguen en el historial de git.

---

## Cómo funciona

```
Riot ──► Edge Functions (cron cada 1–15 min) ──► Base de datos (Supabase) ──► App de escritorio (con sesión)
                                                        └──► lectura pública + Realtime ──► Web (sin login, en vivo)
```

- **Backend**: un proyecto de Supabase **solo para la app** (`supabase-app/`), en la organización FriendsOrg. Plan y decisiones en `docs/migracion-solo-app.md`.
  - **Base de datos PostgreSQL** con RLS: las tablas solo se leen con sesión de Discord, y solo pueden iniciar sesión las cuentas autorizadas (`discord_autorizados` + Auth Hook *Before User Created*).
  - **La web** lee sin sesión solo lo que enseña la portada: de `players`, las columnas públicas (Riot ID, servidor, ícono, rol, campeón y skin favoritos), más rangos, partidas, estado en partida, insignias, eventos, primera victoria y partida del mes. Lo demás (usuarios, Discord, IA, caché) sigue cerrado. Realtime avisa de cada cambio.
  - **Edge Functions** (`supabase-app/functions/`): hablan con Riot, OP.GG y Claude. Las automáticas las dispara `pg_cron` con una sola tarea, `tareas-programadas`, cada minuto; sin actividad, el rango y las partidas se consultan cada 15 minutos.
  - **Varias cuentas por persona** (LAN, EUW…): cada cuenta guarda su servidor (`players.plataforma`).
- **Historial de 30 días**: la limpieza diaria borra partidas y rangos más antiguos (siempre se conserva el último rango de cada cuenta).
- El proyecto viejo (`supabase/`) está **pausado** desde el 18/12/2026 (se puede restaurar durante 90 días). Su carpeta queda como referencia.

### Claves y seguridad

Las claves privadas (Riot, Anthropic) y el secreto del cron **no están en este repositorio**: viven en los *Secrets* de las Edge Functions y en *Vault*. En el código solo aparecen la URL del proyecto y su *anon key* (`assets/supabase.js`, `app/src/config.js`), que son públicas por diseño.

Nunca subas archivos `.env` ni claves al repositorio (ya están excluidos en `.gitignore`).

---

## SharkTracker para escritorio

La carpeta `app/` contiene **la app de escritorio** (Electron). Tiene su propio `CLAUDE.md` con el contexto. Para probarla: `cd app`, `npm install` y `npm start`. La siguiente versión se rehace en Rust con Slint (`docs/migracion-solo-app.md`, sección 6).

## Estructura del repositorio

```
index.html, descargar.html  Páginas de la web
assets/
  supabase.js             Conexión a Supabase (URL, anon key y versión de supabase-js)
  lol-data.js             Datos de LoL compartidos (Data Dragon, rangos, roles, esc())
  tema.css                Tema común: paleta y fuentes de la identidad «Abisal»
  partida-del-mes.js      Tarjeta «Partida del mes» de la portada
  nav-menu.js, iconos.js, esqueletos.js, lol-icons.js
  app/                    Capturas de la app para descargar.html
  iconos/                 Íconos Abisal (SVG 24×24 con currentColor)
logo/                     Logo «Tiburón sonar» (símbolo, logotipos, favicon)
app/                      App de escritorio (Electron)
supabase-app/             Backend actual (proyecto solo para la app)
  functions/<nombre>/     Edge Functions (una carpeta por función, con su index.ts)
  migrations/             Cambios de la base de datos, en orden de fecha
supabase/                 Proyecto viejo (pausado, solo referencia)
docs/                     Mudanza del backend y lista del host
```

---

## Cómo aplicar cambios

- **Web**: los cambios en `*.html` y `assets/` se publican al unirse a `main` (GitHub Pages).
- **Base de datos**: cada archivo nuevo de `supabase-app/migrations/` se ejecuta **una vez**, en orden, en el proyecto nuevo.
- **Edge Functions**: se despliegan desde `supabase-app/functions/` (CLI de Supabase o el conector). Las del cron van con «Verify JWT» apagado; las de la app, encendido.
- Cuando un cambio incluye SQL y funciones, primero se ejecuta el SQL y después se actualizan las funciones.
