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
| `meta` | La llama la app | `GEMINI_API_KEY` |
| `plan-partida` | La llama la app | `ANTHROPIC_API_KEY` |
| `sync-riot-data` | Cron: cada 1 min con actividad, cada 15 min sin ella | `RIOT_API_KEY`, `CRON_SECRET` |
| `sync-matches` | Cron: cada 3 min con actividad, cada 15 min sin ella | `RIOT_API_KEY`, `CRON_SECRET` |
| `sync-live-status` | Cron: cada minuto | `RIOT_API_KEY`, `CRON_SECRET` |
| `referencias-elo` | Cron: cada 10 min | `RIOT_API_KEY`, `CRON_SECRET` |
| `meta-tier` | Cron: cada 6 h | `CRON_SECRET` |

Simplificaciones al mudarlas:
- **`sync-riot-data`:** quitar los «adelantamientos de ranking» (`ranking_positions`) y los `events`, que solo servían para la web y Discord.
- **`sync-matches`:** quitar `events` y `daily_first_win_state` (primera victoria del día de la web).
- **`sync-live-status`:** dejar solo lo que necesita `live_games`, sin `live_status` ni `events`.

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

**Edge Functions (3):** `partida`, `generate-profile-advice` y `admin-add-player` (ver el punto 4.1).

**Funciones SQL:** `discord_tick`, `compute_recent_badges`, `compute_weekly_badges`, `compute_season_king`, `close_due_challenges` y `recalc_missions_rewards`, junto con las RPC de tienda, retos, misiones y pickems que solo llamaba la web.

**Web:** se quedan solo las páginas que no usan backend (por ejemplo, `descargar.html`). El instalador sigue en GitHub Releases.

## 4. Decisiones pendientes

1. **Alta de jugadores.** Hoy se hace desde la web: `admin.html` añade la cuenta de LoL (`admin-add-player`) y `login.html` la vincula a Discord con aprobación (`claim_requests`). Sin web hay dos opciones:
   - **A.** La administradora da de alta con un script o SQL (el grupo es pequeño: 6 jugadores).
   - **B.** Añadir a la app una pantalla «Vincular mi cuenta de LoL».
2. **Notificaciones de la app.** Dependen de retos, misiones y 🦷, que desaparecen. Hay que quitar la sección o dejar solo avisos locales.
3. **IA.** `meta` usa Gemini y `plan-partida` usa Anthropic. Decidir si se mantienen y quién pone las claves.
4. **Historial.** Mantener los 30 días actuales o reducirlo.

## 5. Pasos de la mudanza

1. **El host** crea la organización en el plan Free y un proyecto, en la región `eu-central-1` como el actual, e invita a Kyo con el rol **Developer** (no Owner ni Admin, para no gastar su cupo de proyectos gratis).
2. **Esquema:** una sola migración nueva con lo que se queda, en lugar de las 43 actuales.
3. **Datos:** copiar solo las tablas que se quedan.
4. **Usuarios:** copiar también `auth.users` y `auth.identities`, para que cada cuenta de Discord conserve su `user_id` y siga vinculada a su jugador sin volver a vincularla.
5. **Funciones y secretos:** desplegar las 8 Edge Functions y configurar `RIOT_API_KEY`, `GEMINI_API_KEY`, `ANTHROPIC_API_KEY` y `CRON_SECRET` (y el secreto del cron en Vault).
6. **Login con Discord:**
   - Activar el proveedor en el proyecto nuevo.
   - En el Discord Developer Portal, añadir la URL de retorno `https://<proyecto-nuevo>.supabase.co/auth/v1/callback`.
   - En Supabase, añadir `sharktracker://auth-callback` a las Redirect URLs.
7. **Cron:** crear `tareas-programadas` reducido, `meta-tier-cada-6h` y las limpiezas.
8. **App:** publicar una versión con la nueva `SUPABASE_URL` y `SUPABASE_ANON_KEY` en `app/src/config.js`, sin Notificaciones (o adaptada) y con la decisión del punto 4.1.
9. **Comprobar** login, Mi Perfil, pantalla de carga, Meta y plan de partida en partidas reales.
10. **Pausar** el proyecto viejo una vez que todo el grupo tenga la versión nueva.
