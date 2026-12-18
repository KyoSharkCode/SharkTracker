# SharkTracker solo para la app: qué se muda y qué se elimina

Inventario del proyecto de Supabase actual (`mvupiohecvoiwuxwjdrt`) para mudarlo a un proyecto nuevo, que será propiedad de otra persona del grupo, y dejar solo lo que usa la app de escritorio. Revisado el 18/12/2026 con el código de `app/src/`, las Edge Functions de `supabase/functions/` y la base de datos en producción.

**Tamaño actual:** 28 MB de base de datos, 60 tablas, 3 vistas, 11 Edge Functions y 6 cron jobs.

---

## 1. Qué usa la app hoy

| Sección de la app | Archivo | Lee directamente | Edge Function |
|---|---|---|---|
| Login y cuenta | `auth.js` | `players` (por `user_id`) | — |
| Mi Perfil | `perfil.js` | `players`, `matches` + `match_participants`, `rank_snapshots`, `rank_latest` (vista), `player_masteries` | — |
| Pantalla de carga | `auth.js` | — | `pantalla-carga` |
| Rendimiento frente a tu elo | `auth.js` | `rank_latest`, `elo_referencias_promedio` (vista) | — |
| Meta | `meta.js` | `meta_tier`, `meta_estado`, `matches` + `match_participants`, `players`, `rank_latest`, `player_masteries` | `meta`, `plan-partida` |
| Notificaciones | `notificaciones.js` | `challenges`, `challenge_results`, `mission_weeks`, `player_missions`, `prize_claims`, `wallet_tx`, `players` | — |

Las secciones **En partida, En Vivo, Clips, Ajustes, consejos, aumentos y habilidades** son 100 % locales y no tocan el backend.

## 2. Lo que se queda

### Tablas (16) y vistas (2)

| Tabla | Para qué |
|---|---|
| `players` | Jugadores del grupo y su cuenta de Discord (`user_id`) |
| `rank_snapshots` | Historial de rango; la vista `rank_latest` sale de aquí |
| `matches`, `match_participants` | Historial de partidas (Mi Perfil y Meta) |
| `player_masteries` | Maestrías |
| `live_games` | `sync-matches` la usa para saber cuándo hay partidas en curso |
| `carga_partidas`, `carga_rangos` | Caché de la pantalla de carga |
| `ddragon_cache` | Datos estáticos de campeones |
| `elo_referencias`, `elo_referencias_partidas` | Referencias por elo; la vista `elo_referencias_promedio` sale de aquí |
| `meta_tier`, `meta_estado`, `meta_campeon` | Meta y tier list |
| `coach_uso` | Límite de uso del plan de partida con IA |
| `admins` | Quién puede administrar |

Vistas: `rank_latest`, `elo_referencias_promedio`.

### Edge Functions (8)

| Función | Cuándo corre | Secretos |
|---|---|---|
| `pantalla-carga` | La llama la app | `RIOT_API_KEY` |
| `meta` | La llama la app | `ANTHROPIC_API_KEY` (traducción con Claude Haiku 5.5) |
| `plan-partida` | La llama la app | `ANTHROPIC_API_KEY` |
| `sync-riot-data` | Cron: cada 1 min con actividad, cada 15 min sin ella | `RIOT_API_KEY`, `CRON_SECRET` |
| `sync-matches` | Cron: cada 3 min con actividad, cada 15 min sin ella | `RIOT_API_KEY`, `CRON_SECRET` |
| `sync-live-status` | Cron: cada minuto | `RIOT_API_KEY`, `CRON_SECRET` |
| `referencias-elo` | Cron: cada 10 min | `RIOT_API_KEY`, `CRON_SECRET` |
| `meta-tier` | Cron: cada 6 h | `CRON_SECRET` |

Al mudarlas se adaptaron a cuentas de varios servidores (cada llamada a Riot usa el servidor y la región de la cuenta). Como la portada de la web se queda (decisión del 18/12/2026), conservan los adelantamientos (`ranking_positions`), los `events`, la primera victoria del día (`daily_first_win_state`) y `live_status`.

### Cron

- `tareas-programadas`, reducido a: `sync-live-status`, `sync-riot-data`, `sync-matches` y `referencias-elo`. Se quitan Discord, insignias, Rey de la Temporada, retos y misiones.
- `meta-tier-cada-6h`.
- Limpiezas: `cleanup-old-history`, `limpiar-cache-carga`, `limpiar-referencias-elo` y `limpiar-historial-cron`. Hay que adaptar `cleanup_old_history()` a las tablas que quedan.

## 3. Lo que se elimina

**Tablas (44) y vista (1):**

| Grupo | Tablas |
|---|---|
| Pickems | `pickem_events`, `pickem_teams`, `pickem_matches`, `pickem_picks`, `pickem_swiss_picks`, `pickem_bets` |
| Tienda y 🦷 | `shop_items`, `inventory`, `player_cosmetics`, `prize_claims`, `wallet_tx`, vista `wallet_balances`, `reward_settings` |
| Retos | `challenges`, `challenge_participants`, `challenge_results` |
| Misiones | `mission_catalog`, `mission_weeks`, `mission_settings`, `player_missions`, `player_rerolls`, `reroll_grants` |
| Insignias y Rey | `badges`, `player_badges`, `weekly_badges`, `season_king_progress`, `season_king_state` |
| Discord | `discord_settings`, `discord_outbox`, `discord_sent_keys` |
| Páginas de la web | `match_details`, `match_ai`, `best_matches`, `profile_ai_advice`, `rewind_games`, `events`, `live_status`, `ranking_positions`, `daily_first_win_state`, `rank_daily`, `rank_peaks`, `splits`, `split_ranks` |
| Perfil y vinculación web | `player_profiles`, `claim_requests` |

**Edge Functions (3):** `partida`, `generate-profile-advice` y `admin-add-player` (la sustituye la vinculación automática, ver el punto 4).

**Funciones SQL:** `discord_tick`, `compute_recent_badges`, `compute_weekly_badges`, `compute_season_king`, `close_due_challenges` y `recalc_missions_rewards`, junto con las RPC de tienda, retos, misiones y pickems que solo llamaba la web.

**Web:** se quedan solo las páginas que no usan backend (por ejemplo, `descargar.html`). El instalador sigue en GitHub Releases.

## 4. Decisiones

### Tomadas

1. **Acceso solo para cuentas autorizadas.** El login sigue siendo con Discord. Una tabla `discord_autorizados` guarda los ID de usuario de Discord permitidos, y un Auth Hook *before user created* rechaza a cualquiera que no esté en la lista. La administradora copia los ID ella misma (Discord → Modo desarrollador → clic derecho en el perfil → «Copiar ID de usuario»), así que los demás no tienen que hacer nada.
2. **Vinculación automática de la cuenta de LoL.** La app lee la cuenta abierta en el cliente de League (LCU, `app/src/lcu.js`) y ofrece vincularla. Una Edge Function la comprueba con Riot y crea o vincula el jugador. No hay aprobación porque solo entran cuentas autorizadas. Sustituye a `admin-add-player` y `claim_requests`.
3. **Varias cuentas por persona y varios servidores (LAN y EUW).**
   - `players` añade la columna `plataforma` (`la1`, `euw1`…). La ruta regional (`americas`, `europe`) se deduce de ella.
   - Las Edge Functions dejan de usar las constantes fijas `REGION_API` / `REGION_GAME` / `REGION_PARTIDA` (hoy `la1` y `americas`) y usan la plataforma de cada jugador.
   - Un usuario de Discord puede tener varias filas en `players`. La app muestra la cuenta abierta en el cliente de League y, con el cliente cerrado, un selector. Hay que cambiar las consultas que hoy esperan una sola cuenta (`.eq('user_id', …).maybeSingle()` en `auth.js`, `perfil.js` y `meta.js`).
   - Las referencias por elo siguen saliendo de partidas de LAN.
4. **Región del proyecto:** East US (North Virginia), lo más cercano al grupo (LAN) y a los servidores de Riot de América.

### Pendientes

1. **Notificaciones de la app.** Dependen de retos, misiones y 🦷, que desaparecen. Hay que quitar la sección o dejar solo avisos locales.
2. ✅ **IA:** todo con la clave de Anthropic. `plan-partida` usa Claude Sonnet 5.5 y `meta` traduce con Claude Haiku 5.5. Gemini se elimina.
3. **Historial.** Mantener los 30 días actuales o reducirlo.
4. ✅ **Web:** portada del ranking (pública, sin login, con todas sus secciones) + pestaña de descarga. La portada lee sin sesión solo las tablas y columnas que enseña; el resto de la base sigue cerrado.

## 5. Pasos de la mudanza

1. **El host** crea la organización en el plan Free y un proyecto, en la región East US (North Virginia), e invita a Kyo con el rol **Developer** (no Owner ni Admin, para no gastar su cupo de proyectos gratis).
2. **Esquema:** una sola migración nueva con lo que se queda, en lugar de las 43 actuales.
3. **Datos:** copiar solo las tablas que se quedan.
4. **Usuarios:** copiar también `auth.users` y `auth.identities`, para que cada cuenta de Discord conserve su `user_id` y siga vinculada a su jugador sin volver a vincularla.
5. **Funciones y secretos:** desplegar las 8 Edge Functions y configurar `RIOT_API_KEY`, `ANTHROPIC_API_KEY` y `CRON_SECRET` (y el secreto del cron en Vault).
6. **Login con Discord:**
   - Crear `discord_autorizados` con los ID del grupo y activar el Auth Hook *before user created*.
   - Activar el proveedor en el proyecto nuevo.
   - En el Discord Developer Portal, añadir la URL de retorno `https://<proyecto-nuevo>.supabase.co/auth/v1/callback`.
   - En Supabase, añadir `sharktracker://auth-callback` a las Redirect URLs.
7. **Cron:** crear `tareas-programadas` reducido, `meta-tier-cada-6h` y las limpiezas.
8. **App:** publicar una versión con la nueva `SUPABASE_URL` y `SUPABASE_ANON_KEY` en `app/src/config.js`, sin Notificaciones (o adaptada) y con la vinculación automática y el selector de cuentas del punto 4.
9. **Comprobar** login, Mi Perfil, pantalla de carga, Meta y plan de partida en partidas reales.
10. **Pausar** el proyecto viejo una vez que todo el grupo tenga la versión nueva.

---

## 6. Fase 2: app nativa en Rust (decidida el 18/12/2026)

Después de la mudanza del backend (fase 1), la app de Electron se sustituye por una app **100 % nativa en Rust con Slint**.

- **Interfaz:** Slint. Su lenguaje declarativo permite trasladar la identidad Abisal, trae animaciones y soporta varias ventanas: la app, el overlay transparente que deja pasar los clics y el editor del overlay.
- **Identidad:** se mantiene Abisal (colores, logo y fuentes Unbounded, Albert Sans y Red Hat Mono). Se rehacen la estructura y la experiencia de las pantallas.
- **Novedad visual:** fondos difuminados con arte de League de Data Dragon (splash arts y pantallas de carga) y CommunityDragon (mapas y escenarios).
  - El difuminado se calcula una vez en Rust y se guarda en caché en el disco.
  - Encima va un degradado oscuro Abisal para que el texto se lea bien.
  - El overlay en partida no lleva fondo.
  - «Acerca de» incluye el aviso de proyecto de fans no respaldado por Riot Games.
- **Incluye desde el diseño:** el login con Discord para cuentas autorizadas, la vinculación automática desde el cliente de League y el selector de cuentas LAN/EUW.
- **Clips:** reproducción con FFmpeg (Slint tiene un ejemplo oficial). La captura y el audio (`nativo/sharkaudio.cpp`) se pasan a Rust.
- **Licencia de Slint:** gratis para apps de escritorio, mencionando Slint en la app.
- **Transición:** la última actualización de la app de Electron descarga el instalador de la versión en Rust.

---

## 7. Estado de la fase 1 (actualizado el 19/12/2026)

Proyecto nuevo: **SharkTracker** (`fglgafhqugsmdijwsbur`, East US) en FriendsOrg. Kyo es Developer.

- ✅ **Esquema aplicado:** `supabase-app/migrations/20261218000000_esquema_app.sql` y `20261218010000_plataforma_partidas.sql`. Incluye `discord_autorizados`, `players.plataforma`, RLS de solo lectura con sesión y el hook `hook_antes_de_crear_usuario` (probado).
- ✅ **Datos copiados:** 6 usuarios y 7 identidades (con su mismo `user_id`), `admins`, `coach_uso`, `discord_autorizados` (los 6 del grupo), `players`, `matches` (32), `match_participants` (54), `rank_snapshots` (21), `player_masteries` (18) y `elo_referencias` (510).
  - No se copian `meta_*`, `ddragon_cache`, `live_games`, `carga_*` ni `elo_referencias_partidas`: se regeneran solos.
  - La función temporal `importar-datos` quedó desactivada (responde 410). Se puede borrar desde el panel.
- ✅ **Funciones adaptadas** en `supabase-app/functions/` (todas pasan `deno check`): sync-riot-data, sync-matches, sync-live-status, pantalla-carga, meta, plan-partida, meta-tier, referencias-elo y la nueva vincular-cuenta.
- ⏳ **Pendiente:**
  1. ✅ Las 9 funciones están desplegadas. `verify_jwt` desactivado en las del cron (sync-*, referencias-elo, meta-tier) y activado en las de la app. Se creó la fila `meta_estado` (id 1).
  2. Secretos `RIOT_API_KEY`, `ANTHROPIC_API_KEY` y `CRON_SECRET` (Gemini ya no se usa: `meta` traduce el consejo de enfrentamiento con Claude Haiku 5.5). ✅ `CRON_SECRET` ya está en Vault (generado en el servidor). El mismo valor se copia al secreto de las funciones desde el SQL Editor: `select decrypted_secret from vault.decrypted_secrets where name = 'CRON_SECRET';`
  3. Pasos del host (`docs/checklist-host.md`) y nueva URL de retorno en el Discord Developer Portal.
  4. ✅ Cron activo (`supabase-app/migrations/20261219000000_cron.sql`): `tareas-programadas` cada minuto, `meta-tier` cada 6 h y las limpiezas. Probado: las funciones responden 200 con los secretos nuevos y la Meta cargó el parche 16.24.
  5. ✅ App v1.1.0 **publicada el 18/12/2026** (Release `v1.1.0` con instalador y `latest.yml`): proyecto nuevo, varias cuentas con la activa según el cliente de League, "Vincular" en Ajustes → Cuenta, `puuid` guardado hacia pantalla-carga y plan-partida, y sin Notificaciones. Probada en Windows (login y Mi Perfil). Las 1.0.x la descargan solas al abrirse o cada 4 h, y se instala al cerrar la app.
  6. ✅ Web: portada del ranking + Descargar. `supabase-app/migrations/20261219020000_portada_web.sql` recupera del proyecto viejo las tablas y funciones de la portada (insignias, Rey de la Temporada, partida del mes, eventos, estado en partida) con lectura pública; sus datos se copiaron una vez. `20261219030000_live_status_sin_fk_partida.sql` quita una referencia que hacía fallar la primera corrida de cada partida.
  7. ⏳ Pausar el proyecto viejo cuando el grupo use la 1.1.0. Se comprueba con las sesiones nuevas del proyecto nuevo (`auth.refresh_tokens` con `created_at` posterior al 18/12/2026 13:48 UTC); las fechas de `auth.users.last_sign_in_at` anteriores a esa hora vienen copiadas del proyecto viejo. Esta semana usaron la 1.0.x Kyo, Ostia, ADR14NCHO y Pinea. En el plan gratis, un proyecto pausado no ocupa plaza y se puede restaurar durante 90 días.
