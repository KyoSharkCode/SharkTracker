# Mudanza del backend (fase 1) y app nativa (fase 2)

Registro de la mudanza de SharkTracker a un proyecto de Supabase nuevo y plan de la app en Rust.

| | |
|---|---|
| **Fase 1** | ✅ Terminada el 18/12/2026 |
| **Fase 2** | Pendiente de empezar (sección 6) |
| **Proyecto actual** | **SharkTracker** (`fglgafhqugsmdijwsbur`), organización FriendsOrg, East US (North Virginia). Lo creó un amigo del grupo (Owner); Kyo es **Developer**, así no gasta su cupo de proyectos gratis. |
| **Proyecto viejo** | `mvupiohecvoiwuxwjdrt` (organización de Kyo, eu-central-1). **Pausado el 18/12/2026.** Se puede restaurar desde el panel hasta el **18/03/2027** (90 días); después solo queda la copia de seguridad descargable. |

**Por qué:** el proyecto viejo ocupaba una de las dos plazas del plan gratis de Kyo, que necesitaba para otro proyecto. Se mudó a la organización de un amigo y se recortó a lo que usan la app de escritorio y la portada de la web.

---

## 1. Qué hay en el proyecto actual

### Tablas (25) y vistas (2)

| Para | Tablas |
|---|---|
| Jugadores y acceso | `players`, `discord_autorizados`, `admins` |
| Rango y partidas | `rank_snapshots` (vista `rank_latest`), `matches`, `match_participants`, `player_masteries` |
| Pantalla de carga | `carga_partidas`, `carga_rangos`, `ddragon_cache` |
| Referencias por elo | `elo_referencias`, `elo_referencias_partidas` (vista `elo_referencias_promedio`) |
| Meta y plan de partida | `meta_tier`, `meta_estado`, `meta_campeon`, `coach_uso` |
| En partida | `live_games` (lobby completo), `live_status` (quién está jugando) |
| Portada de la web | `weekly_badges`, `events`, `daily_first_win_state`, `best_matches`, `season_king_state`, `season_king_progress`, `ranking_positions` |

### Quién puede leer qué

- **Escritura:** solo las Edge Functions y las funciones SQL (con la clave de servicio). Ni la app ni la web escriben directamente.
- **App (con sesión de Discord):** lee todas las tablas que usa.
- **Web (sin sesión, rol `anon`):** solo lo que enseña la portada:
  - De `players`, únicamente las columnas públicas: Riot ID, servidor, ícono, rol, campeones recientes, campeón y skin favoritos y récord de LP. No se ven `user_id` ni `puuid`.
  - `rank_snapshots`, `rank_latest`, `matches`, `match_participants`, `live_games`, `live_status` y las tablas de la portada (salvo `ranking_positions`).
- **Login:** solo cuentas de Discord de `discord_autorizados`. Lo comprueba el Auth Hook *Before User Created* (`public.hook_antes_de_crear_usuario`), que rechaza el alta de cualquier otra cuenta. Kyo añade los ID ella misma (Discord → Modo desarrollador → clic derecho en el perfil → «Copiar ID de usuario»).
- **Realtime:** la web se suscribe a `players`, `rank_snapshots`, `live_status`, `weekly_badges`, `events`, `matches`, `match_participants`, `best_matches` y `daily_first_win_state`.

### Edge Functions (`supabase-app/functions/`)

| Función | Quién la llama | Verify JWT | Secretos |
|---|---|---|---|
| `vincular-cuenta` | App: vincula la cuenta abierta en el cliente de League | Sí | `RIOT_API_KEY` |
| `pantalla-carga` | App | Sí | `RIOT_API_KEY` |
| `meta` | App (traduce consejos con Claude Haiku 5.5) | Sí | `ANTHROPIC_API_KEY` |
| `plan-partida` | App (plan de partida con Claude Sonnet 5.5) | Sí | `ANTHROPIC_API_KEY` |
| `sync-live-status` | Cron, cada minuto | No | `RIOT_API_KEY`, `CRON_SECRET` |
| `sync-riot-data` | Cron, cada minuto con actividad y cada 15 min sin ella | No | `RIOT_API_KEY`, `CRON_SECRET` |
| `sync-matches` | Cron, cada 3 min con actividad y cada 15 min sin ella | No | `RIOT_API_KEY`, `CRON_SECRET` |
| `referencias-elo` | Cron, cada 10 min (partidas de LAN) | No | `RIOT_API_KEY`, `CRON_SECRET` |
| `meta-tier` | Cron, cada 6 h | No | `CRON_SECRET` |
| `importar-datos` | Nadie: sirvió para copiar los datos y responde 410. Se puede borrar desde el panel. | — | — |

Las funciones del cron comprueban la cabecera `x-cron-secret`. Las que hablan con Riot usan el servidor de cada cuenta (`players.plataforma`) y su región (`americas`, `europe`…); el `match_id` lleva el servidor delante (`LA1_…`, `EUW1_…`).

### Cron (`supabase-app/migrations/20261219000000_cron.sql`)

- `tareas-programadas`, cada minuto, llama a `public.tareas_programadas()`:
  - `sync-live-status` cada minuto.
  - `sync-riot-data` cada minuto si hubo partidas recientes; si no, cada 15 min.
  - `sync-matches` cada 3 min si hubo partidas recientes; si no, cada 15 min.
  - Insignias y Rey de la Temporada (`compute_recent_badges`, `compute_weekly_badges`, `compute_season_king`) cada 3 min.
  - `referencias-elo` cada 10 min.
- `meta-tier-cada-6h`.
- Limpiezas: `cleanup-old-history` (partidas, rangos y eventos de más de 30 días; siempre queda el último rango de cada cuenta), `limpiar-cache-carga`, `limpiar-referencias-elo` y `limpiar-historial-cron`.

### Secretos

`RIOT_API_KEY`, `ANTHROPIC_API_KEY` y `CRON_SECRET` están en los *Secrets* de las Edge Functions; `CRON_SECRET` también en *Vault*, que es de donde lo lee el cron. Ninguno está en el repositorio. Gemini ya no se usa.

### Migraciones (`supabase-app/migrations/`, en orden)

| Archivo | Qué hace |
|---|---|
| `20261218000000_esquema_app.sql` | Esquema de la app, RLS, acceso por Discord y funciones de limpieza |
| `20261218010000_plataforma_partidas.sql` | Servidor en `live_games` y `carga_partidas` |
| `20261219000000_cron.sql` | Tareas programadas |
| `20261219010000_ranking_publico.sql` | Función pública del primer ranking reducido (la borra la siguiente) |
| `20261219020000_portada_web.sql` | Tablas, funciones y lectura pública de la portada de la web |
| `20261219030000_live_status_sin_fk_partida.sql` | Quita una referencia que hacía fallar la primera corrida de cada partida en vivo |

---

## 2. Qué se eliminó

| Grupo | Tablas |
|---|---|
| Pickems | `pickem_events`, `pickem_teams`, `pickem_matches`, `pickem_picks`, `pickem_swiss_picks`, `pickem_bets` |
| Tienda y 🦷 | `shop_items`, `inventory`, `player_cosmetics`, `prize_claims`, `wallet_tx`, vista `wallet_balances`, `reward_settings` |
| Retos | `challenges`, `challenge_participants`, `challenge_results` |
| Misiones | `mission_catalog`, `mission_weeks`, `mission_settings`, `player_missions`, `player_rerolls`, `reroll_grants` |
| Insignias del perfil | `badges`, `player_badges` |
| Discord | `discord_settings`, `discord_outbox`, `discord_sent_keys` |
| Páginas de la web que ya no existen | `match_details`, `match_ai`, `profile_ai_advice`, `rewind_games`, `rank_daily`, `rank_peaks`, `splits`, `split_ranks` |
| Perfil y vinculación web | `player_profiles`, `claim_requests` |

- **Edge Functions:** `partida`, `generate-profile-advice` y `admin-add-player` (la sustituye `vincular-cuenta`).
- **Funciones SQL:** `discord_tick`, `close_due_challenges`, `recalc_missions_rewards` y las RPC de tienda, retos, misiones y Pickems.
- **Web:** perfil, partidas, en vivo, retos, Pickems, tienda, overlay de OBS, login y admin. Quedan la portada del ranking (`index.html`) y la descarga de la app (`descargar.html`).
- **App:** la sección Notificaciones, que dependía de retos, misiones y 🦷.

Todo sigue en el historial de git y en el proyecto viejo mientras se pueda restaurar.

---

## 3. Decisiones

1. **Login con Discord solo para cuentas autorizadas** (`discord_autorizados` + Auth Hook). Riot RSO no es posible: exige una clave de producción.
2. **Vinculación automática de la cuenta de LoL.** La app lee la cuenta abierta en el cliente de League (LCU, `app/src/lcu.js`) y la vincula con `vincular-cuenta`, que la comprueba con Riot. No hay aprobación porque solo entran cuentas autorizadas.
3. **Varias cuentas por persona y varios servidores** (LAN, EUW…):
   - Cada fila de `players` guarda su `plataforma` (`la1`, `euw1`…). La cuenta se identifica por Riot ID + servidor.
   - La app usa la cuenta abierta en el cliente de League; con el cliente cerrado, la última elegida en Ajustes → Cuenta.
   - Los PUUID dependen de la clave de Riot: el del cliente no coincide con el de la API. Por eso la app envía a las funciones el `puuid` guardado en `players`.
   - Las referencias por elo siguen saliendo de partidas de LAN.
4. **IA solo con Anthropic:** `plan-partida` con Claude Sonnet 5.5 y la traducción de `meta` con Claude Haiku 5.5.
5. **Historial de 30 días**, como antes.
6. **Web pública y sin login:** la portada completa del ranking (decisión de Kyo del 18/12/2026: se quedan las insignias, la primera victoria, la partida del mes, la temporada y el historial de logros) y la pestaña de descarga.
7. **Región East US**, lo más cercano al grupo (LAN) y a los servidores de Riot de América.

---

## 4. Cómo se hizo (18/12/2026)

1. El host creó la organización FriendsOrg (plan Free) y el proyecto, e invitó a Kyo como Developer.
2. Esquema nuevo en una sola migración, en lugar de las 43 del proyecto viejo.
3. Datos copiados con una función temporal (`importar-datos`):
   - 6 usuarios y 7 identidades de `auth`, con su mismo `user_id`, para que nadie tuviera que volver a vincular su cuenta.
   - `admins`, `coach_uso`, `discord_autorizados`, `players`, `matches`, `match_participants`, `rank_snapshots`, `player_masteries` y `elo_referencias`.
   - Después, una sola vez, las tablas de la portada (insignias, eventos, primera victoria, partida del mes, Rey de la Temporada, posiciones y estado en partida).
   - `meta_*`, `ddragon_cache`, `live_games`, `carga_*` y `elo_referencias_partidas` no se copiaron: se regeneran solas.
4. Funciones desplegadas, secretos configurados y cron activado. Las pruebas devolvieron 200 y la Meta cargó el parche 16.24.
5. Pasos del host (`docs/checklist-host.md`): proveedor de Discord, URL de retorno, secretos y Auth Hook.
6. App v1.1.0 publicada (Release `v1.1.0`) y probada por Kyo en Windows (login y Mi Perfil).
7. Web nueva unida a `main` (PR #81).
8. Proyecto viejo pausado.

### Pendiente

- **Que el grupo pase a la 1.1.0.** Al pausar el viejo, las 1.0.x ya no pueden conectarse, pero siguen buscando actualizaciones en GitHub al abrirse: descargan la 1.1.0 solas y la instalan al cerrarse; luego cada uno inicia sesión con Discord. Para saber quién ya pasó, mira las sesiones nuevas del proyecto actual (`auth.refresh_tokens` con `created_at` posterior al 18/12/2026 13:48 UTC). Las fechas de `auth.users.last_sign_in_at` anteriores a esa hora vienen copiadas del proyecto viejo.
- **Probar la vinculación de una cuenta de EUW.**
- **Borrar `importar-datos`** desde el panel (opcional: ya no hace nada).
- **Decidir qué hacer con el proyecto viejo antes del 18/03/2027:** dejarlo vencer o descargar su copia de seguridad. Mientras tanto, `supabase/` se queda en el repositorio como referencia.

---

## 5. Si hay que tocar el backend

- **Base de datos:** cada cambio va en un archivo nuevo de `supabase-app/migrations/`, que se ejecuta una vez en el proyecto actual.
- **Edge Functions:** se despliegan desde `supabase-app/functions/`. Las del cron, con Verify JWT apagado; las de la app, encendido.
- Si un cambio lleva SQL y funciones, primero el SQL.
- Kyo es Developer: cambia esquema, funciones y secretos. Si el panel no le deja cambiar algo con ese rol (por ejemplo, ajustes de Auth, miembros o facturación), lo hace el host; ver `docs/checklist-host.md`.

---

## 6. Fase 2: app nativa en Rust (decidida el 18/12/2026)

La app de Electron se sustituye por una app **100 % nativa en Rust con Slint**.

- **Interfaz:** Slint. Su lenguaje declarativo permite trasladar la identidad Abisal, trae animaciones y soporta varias ventanas: la app, el overlay transparente que deja pasar los clics y el editor del overlay.
- **Identidad:** se mantiene Abisal (colores, logo y fuentes Unbounded, Albert Sans y Red Hat Mono). Se rehacen la estructura y la experiencia de las pantallas.
- **Novedad visual:** fondos difuminados con arte de League de Data Dragon (splash arts y pantallas de carga) y CommunityDragon (mapas y escenarios).
  - El difuminado se calcula una vez en Rust y se guarda en caché en el disco.
  - Encima va un degradado oscuro Abisal para que el texto se lea bien.
  - El overlay en partida no lleva fondo.
  - «Acerca de» incluye el aviso de proyecto de fans no respaldado por Riot Games.
- **Incluye desde el diseño:** el login con Discord para cuentas autorizadas, la vinculación automática desde el cliente de League y el selector de cuentas LAN/EUW. Usa el mismo backend que la 1.1.0 (sección 1), sin cambios.
- **Clips:** reproducción con FFmpeg (Slint tiene un ejemplo oficial). La captura y el audio (`nativo/sharkaudio.cpp`) se pasan a Rust.
- **Licencia de Slint:** gratis para apps de escritorio, mencionando Slint en la app.
- **Transición:** la última actualización de la app de Electron descarga el instalador de la versión en Rust.
