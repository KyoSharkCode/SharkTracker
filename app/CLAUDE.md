# SharkTracker (app de escritorio) — contexto del proyecto

App de escritorio personal (Electron) estilo Porofessor para League of Legends,
con la marca **SharkTracker** (mismo nombre y logo que la web `sharktracker.lol`).
Vive en la carpeta `app/` del **repo de SharkTracker** (monorepo). Desde la v1.1.0 usa el proyecto
de Supabase `fglgafhqugsmdijwsbur` (organización FriendsOrg), cuyas Edge Functions y migraciones están en
`supabase-app/` en la raíz del repo; `supabase/` es el proyecto viejo, pausado el 18/12/2026 y guardado
solo como referencia. Construida por Alex (streamer, sabe desarrollo web, primera
vez haciendo una app de escritorio).

## Decisiones ya tomadas (no las re-abras sin que la usuaria lo pida)

- **Fase 2 decidida (18/12/2026):** la app se reescribe 100 % nativa en **Rust con Slint**, tras mudar el backend a un proyecto de Supabase solo para la app. Hasta entonces sigue la app de Electron. Backend, decisiones y plan en `docs/migracion-solo-app.md` (secciones 1, 3 y 6).
- **Stack (hasta la fase 2):** Electron, no Tauri — se reutiliza el mockup en HTML/CSS/JS tal cual
  como las vistas de la app, y ella no tiene experiencia en Rust.
- **Arquitectura de datos:**
  - El overlay en partida y la pantalla de carga son **100% locales**, vía la
    Live Client Data API de League (`https://127.0.0.1:2999`, certificado
    autofirmado — hay que pasar `rejectUnauthorized: false`). Cero dependencia
    del backend web.
  - "Mi Perfil" (historial, elo, tags de comportamiento, maestrías) reutiliza
    el **backend de Supabase de SharkTracker** en vez de duplicar la
    integración con la API de Riot.
  - La key de Riot para búsquedas de rango/WR de rivales en la pantalla de
    carga es la **misma key compartida de SharkTracker** (cómoda hasta
    ~20-30 jugadores) — no se pide una key de producción aparte.
  - **La key NUNCA va dentro de la app** (cualquiera puede extraer el código de
    una app de Electron). La app llama a una Edge Function de Supabase que
    guarda la key, exige sesión de Discord y cachea resultados unos minutos.
- **Login:** Discord vía Supabase Auth. El proveedor Discord **ya está
  activado** en el proyecto de Supabase de SharkTracker (Client ID/Secret ya
  cargados) — no hace falta crear una app nueva en el Discord Developer
  Portal. Configurado y funcionando:
  1. Redirect URL propio `sharktracker://auth-callback` en Supabase →
     Authentication → URL Configuration → Redirect URLs.
  2. Esquema registrado en Electron (`app.setAsDefaultProtocolClient`, main.js).
  3. El deep link entrante lo recibe el proceso main y se lo pasa al cliente
     de Supabase.
  - Usar el flujo **PKCE** de Supabase Auth: por el deep link llega un código
    de un solo uso (`exchangeCodeForSession`), no el token en la URL.
  - En Windows el deep link abre una segunda instancia: usar
    `app.requestSingleInstanceLock()` + evento `second-instance` para que lo
    reciba la ventana ya abierta.
- **Motor de clips (autoclipper):** se construye **propio**, no se depende de
  OBS — solo Alex usa OBS, el resto del grupo de SharkTracker no, y la función
  debe funcionar para todo el grupo. Arquitectura decidida: Electron como
  orquestador/UI + un proceso nativo aparte (FFmpeg con codificación por
  hardware, o un módulo nativo) que hace la captura + buffer circular,
  disparado por eventos de la Live Client Data API. En curso (fase C0): ver
  "Motor de clips (Fase 2, bloque 5)".

## Alcance de la Fase 1 (lo único que se construye ahora)

**Sí entra:**
- Login con Discord (Supabase Auth) + detección automática del cliente de LoL.
- Ventana flotante + navegación entre secciones (ya hecho, ver abajo).
- ✅ "En partida": overlay real vía Live Client Data API — oro, timers, indicador
  Barón/Ancestral, objetivos, rendimiento propio ("Tu build" pasa a la Fase 2 con Meta).
- ✅ "Pantalla de carga": rango/LP propio y rival vía la key de Riot de SharkTracker.
- ✅ "Mi Perfil" completo, incluido el estado "sin conexión" (tira del backend
  de SharkTracker/Supabase).
- ✅ "Ajustes → Overlay": toggles reales + reposicionar elementos.

**Se deja para después (no construir todavía):**
- ~~"En Vivo" (selección de campeones)~~ — hecho en la v0.4.0 (Fase 2, bloque 3; LCU en `src/lcu.js`).
- ~~"Meta" (tier list, counters, tendencias)~~ — hecho en la v0.3.0 (Fase 2, bloque 2; datos de OP.GG).
- ~~"Ajustes → Apariencia" y "Ajustes → Notificaciones"~~ — hechas en la v0.8.0 (Fase 2, bloque 4).
- ~~El motor de clips~~: en curso (Fase 2, bloque 5; fase C0).

## Referencia visual

El diseño completo de todas las pantallas (13 tableros) está en un Claude
Artifact (tipo Design/canvas), no en este repo:
`https://claude.ai/artifact/46xGEAX3s83srpnFYK4rr4`

Incluye: ventana flotante, pantalla de carga, en partida, login, Mi Perfil +
su estado sin conexión, En Vivo (selección y ya-elegiste), Meta, y los 4
sub-tabs de Ajustes (Cuenta/Overlay/Apariencia/Notificaciones). Usa esos
mockups como referencia de estilo (colores, tipografías Inter/Rajdhani,
tono oscuro con acento turquesa `#00e5c7`) al construir cada pantalla real.

## Diseño y marca (decisiones de Alex, oct 2026)

- **Las decisiones de este archivo mandan sobre las skills de diseño** de `.claude/skills/`
  (taste, impeccable, emil…): las skills aportan criterio y técnica, pero no cambian el stack ni
  la marca por su cuenta.
- **Stack**: web y app en HTML, CSS y JavaScript sin frameworks (nada de React/Next/Tailwind).
  Alex lo conoce y aporta lógica e ideas en ese formato.
- **Identidad «Abisal» (v0.9.0, publicada con notas del parche en descargar.html)**. La guía oficial es el brandkit
  `https://claude.ai/artifact/YcCHQQLcgoXPxHes6AB3UH` (tokens, logo, íconos, voz, vocabulario y
  componentes de muestra): **leerla antes de diseñar algo nuevo**. Resumen en `PRODUCT.md` (raíz);
  tableros del proceso en el canvas `https://claude.ai/artifact/TXBprLRBTFAGZVEA5SGcnG`.
  - **Se conserva el layout** de la web y la app. Cambiaron colores, vocabulario, fuentes, íconos y logo.
  - **Fuentes**: Unbounded en títulos (mayúsculas), Albert Sans en la interfaz y Red Hat Mono en las
    cifras (LP, KDA, winrate, tiempos, versión). Los nombres de rango («Oro II») van en Albert Sans 800.
  - **Fases**: 1 brief, 2 dirección, 3 logo + íconos + brandkit y 4 aplicado en el código (hechas).
    5 (auditoría y release) también hecha.
  - **En la app**: los tokens de `:root` de `renderer/style.css` tienen los valores Abisal y al final
    del archivo está el bloque «v0.9 — identidad Abisal». Los acentos de Apariencia conservan sus
    claves (`turquesa`, `lila`…) con los tonos nuevos.
  - **Mi Perfil**: sin la etiqueta «Conectado a SharkTracker». El punto del chip de Discord
    (`.discordchip .dcdot`) es el indicador de conexión: `marcarConexion()` en `renderer/perfil.js`
    le pone la clase `offline` (salmón, tooltip «Sin conexión: mostrando datos guardados»). Sin
    conexión, el botón junto al rango dice «Reintentar conexión».
  - **Rachas**: «Frenesí» (ícono de fuego, `--frenesi`) y «Marea baja» (hielo, `--helado`), en
    `perfil-calculos.js` (íconos `fuego` / `hielo`) y en las etiquetas de En Vivo y la pantalla de carga.
- **Íconos**: SVG propios para lo que no existe en librerías (íconos de LoL: dragón, Barón, torre…) y
  para lo que es identidad; para íconos utilitarios se puede usar una librería con el mismo trazo.
  Figma (conectado) se usa cuando ayuda a diseñar mejor (íconos en grilla, logo, tableros).
- **Íconos Abisal**: siluetas en `assets/iconos/*.svg` (raíz del repo); los de objetivos están
  copiados en `src/overlay/icons.js` y en `assets/lol-icons.js` de la web.
- **SharkTracker es independiente de la marca personal "KyoSumi"** (skill `marca-kyosumi`, Marea
  Nocturna): no se usa esa guía para la web ni para la app.

## Estado actual del código

**Fase 1 completa y validada por Alex en partidas reales (29/09/2026)**: login con
Discord, overlay en partida (Barón/Ancestral, avisos, oro con Tab, Tu rendimiento),
pantalla de carga (con Ctrl + X), Ajustes → Overlay con editor y Mi Perfil.
**Fase 2 en curso** (plan acordado): Bloque 0 puesta a punto ✅ · Bloque 1 early access ✅
(instalador + actualizaciones automáticas) · Bloque 2 Meta (v0.3.0, datos del MCP de OP.GG
guardados en Supabase; ver sección "Meta") ✅ · Bloque 3 En Vivo ✅ · Bloque 4 Ajustes Apariencia/Notificaciones ✅ (v0.8.0, ver abajo) · Bloque 5 motor
de clips (los timers de campamentos se descartaron). La app es **solo para el grupo de amigos** (no pública).

## Versión, empaquetado y publicación (Fase 2, bloques 0 y 1)

- **Versión**: sale de `package.json` (`app.getVersion()`); la barra de título muestra
  "vX.Y.Z" y Ajustes → Cuenta → "Acerca de" la versión completa + el aviso legal de Riot
  (también en el pie de index.html de la web).
- **Electron 44**. supabase-js sigue recibiendo `ws` como
  transporte de realtime.
- **Empaquetado**: electron-builder (campo `build` de package.json): instalador NSIS de un
  clic por usuario, `SharkTracker-Setup.exe` (nombre fijo, sin versión: así
  `releases/latest/download/SharkTracker-Setup.exe` siempre es el último), registra `sharktracker://`.
  `npmRebuild: false` (uiohook-napi trae binarios N-API precompilados; quedan fuera del
  asar solos). Sin firma de código: Windows avisa "Windows protegió tu PC" la primera vez.
- **Actualizaciones**: electron-updater desde **GitHub Releases** (repo público): busca al
  abrir y cada 4 h, descarga sola, instala al cerrar o con "Reiniciar y actualizar". Cuando la
  versión nueva está descargada, la barra de título muestra "vX.Y.Z lista · Reiniciar" (`#update-chip`).
  Solo en la app instalada (con `npm start` no). En Ajustes → Cuenta → "Acerca de" hay un botón
  **"Buscar actualizaciones"** (IPC `update:buscar`; se ve cuando está al día o falló) para no tener
  que cerrar y abrir la app.
- **Publicar una versión**: subir `version` en app/package.json (merge) → pestaña Actions
  del repo → **"App: publicar versión"** → Run workflow (`.github/workflows/app-publicar.yml`,
  arma en windows-latest, sube a un Release en borrador y lo publica como `vX.Y.Z`; GitHub
  no deja crear un Release ya publicado sin etiqueta). Probar local: `npm run dist`.
  **Notas del parche**: al publicar, agregar la versión arriba del todo en `NOTAS` de
  `descargar.html` (sección "Notas del parche", visible para todos).
- **Build de prueba** (sin publicar): Actions → **"App: build de prueba"** → Run workflow → elegir la rama
  (`.github/workflows/app-build-prueba.yml`; en ramas `claude/…` también con un commit que diga `[build]`).
  Deja el instalador como *Artifact* de esa ejecución (.zip con `SharkTracker-Setup.exe`, 14 días). No crea
  Release: los demás no se actualizan. Lleva la versión de package.json, así que la reemplaza la próxima publicada.
- **Descarga desde la web**: `descargar.html` (menú ☰ → "App de escritorio"). El botón usa
  el enlace de descarga de la última publicación y muestra versión/fecha/tamaño leyendo la API pública de GitHub
  (`api.github.com` está en su CSP). Sin versión publicada, el botón dice "Muy pronto".
  Solo para miembros: sin sesión el botón lleva a login.html; con sesión pero sin cuenta de
  LoL vinculada, no descarga. La guía y el enlace del instalador solo aparecen a miembros.
  Ojo: es un candado de la web; el Release de GitHub es público (repo público). El candado
  real es la app, que exige Discord + cuenta vinculada.
- **Vista previa** en descargar.html (visible para todos): capturas en `assets/app/*.webp`
  (lista `CAPTURAS` en la página). Son capturas reales con los nombres de otros jugadores
  y el chat difuminados: al cambiar una, difuminar igual.
- `app/GUIA.md`: guía para los amigos (instalar, primera vez, atajos, actualizaciones).

```
app/
  package.json           → Electron (dev) + @supabase/supabase-js 2.117.2 + ws + uiohook-napi
  package-lock.json      → versiones exactas (npm install las respeta)
  CLAUDE.md              → este archivo
  src/
    config.js            → URL y anon key de Supabase (públicas), protocolo sharktracker://
    auth.js              → sesión de Discord en el proceso main: PKCE, sesión cifrada
                           con safeStorage (userData/session.bin), tus cuentas de LoL
                           (players.user_id; la activa y vincular la del cliente), cierre de sesión local
    main.js              → ventana, instancia única + deep link sharktracker://auth-callback,
                           IPC de sesión, Live Client Data API y detección automática
                           de partida (cada 5 s, avisa solo al cambiar)
    preload.js           → contextBridge (window.sharkTracker): ventana, checkLiveGame,
                           estado de partida, auth
    rendimiento.js       → "Tu rendimiento": división objetivo y comparación con la referencia
    perfil.js            → Mi Perfil: lee SharkTracker, íconos de DDragon, copia local (sin conexión)
    perfil-calculos.js   → Mi Perfil: radar, etiquetas, historial de elo y de partidas
    game-state.js        → "cerebro" del overlay (sin Electron, se prueba en Node):
                           buff de Barón/Ancestral y titulares, anuncios de objetivos
                           e inhibidores por reaparecer, toasts de dragón/alma,
                           Vacuolarvas, Heraldo, torres e inhibidores, diferencia de oro
                           por fila del Tab. Tiempos en TIEMPOS
    preload-overlay.js   → contextBridge (window.overlay): recibe el estado, Tab y los ajustes
    ajustes-app.js       → Ajustes → Apariencia (acento, ventana), clips y plan, en userData/ajustes.json
    overlay-config.js    → ajustes del overlay (qué se ve, dónde, tamaño y opacidad) en userData/overlay.json,
                           y la captura de fondo opcional del editor
    preload-editor.js    → contextBridge (window.editor) de la ventana "Reposicionar elementos"
    lcu.js               → API local del cliente de LoL (En Vivo): fase, selección, runas, build, hechizos,
                           y la cuenta abierta (Riot ID y servidor)
    plan.js              → plan de partida con IA: opciones reales y validación de la respuesta (sin Electron)
    aumentos.js          → ARAM Caos: lista de aumentos más elegidos y validación de lo que marca la IA (sin Electron)
    consejos.js          → tarjeta de consejos: reglas que reaccionan a la partida (sin IA, sin Electron)
    consejos-rivales.js  → consejos "contra" de los campeones sin consejo oficial (archivo fijo, sin Electron)
    meta.js              → Meta: catálogos de DDragon y llamadas a la Edge Function `meta`
    build-adaptada.js    → build contra el equipo rival y "siguiente compra" (sin Electron, se prueba en Node)
    editor/              → ventana "Reposicionar elementos" (pantalla emulada del juego)
    overlay/             → ventana transparente sobre el juego (index.html, overlay.css,
                           overlay.js, icons.js). Coordenadas a 1920×1080 escaladas con
                           --s; zona central anclada a la barra de objetivos y zona
                           derecha al borde derecho
    assets/icon.png      → ícono de la ventana (logo del tiburón)
    renderer/
      img/               → logos (copias de /logo; la app empaquetada no ve la raíz del repo)
      index.html         → CSP estricta, barra de título (chip de partida + chip de Discord), login,
                           sidebar, secciones; Ajustes → Cuenta y Ajustes → Overlay
      style.css          → estilos del mockup (Login y Ajustes → Cuenta incluidos)
      app.js             → navegación, login/cierre de sesión, chips, Ajustes, diagnóstico
      perfil.js          → dibuja Mi Perfil (y su estado "sin conexión")
      envivo.js          → dibuja En Vivo (selección de campeones y partida en curso)
      meta.js            → dibuja Meta (tier list, ficha, tendencias)
  pruebas/
    prueba-clips-C0.bat  → prueba C0 del motor de clips (ver "Motor de clips")
  src/clips-motor.js     → motor de clips: codificador, búfer en anillo, audio y guardar (sin Electron)
  src/clips-eventos.js   → qué jugadas hacen clip (Live Client API + tecla de la R; sin Electron)
  src/clips-agenda.js    → junta jugadas seguidas en un clip y decide cuándo guardar (sin Electron)
  src/clips.js           → clips en la app: FFmpeg, partida, audio, índice, galería, sharkclip://, registro
  src/renderer/clips.js  → sección Clips (galería y visor)
  nativo/sharkaudio.cpp  → ayudante de audio (WASAPI); compilar.cmd lo compila en "App: publicar versión"
```

Para correrla: abrir el repo en VS Code, y en la terminal `cd app`,
`npm install` (una vez, y cada vez que cambien las dependencias) y `npm start`.

Notas técnicas:
- Nombre visible "SharkTracker" (`productName`), AppUserModelId `lol.sharktracker.app`.
- El renderer tiene una CSP estricta (sin scripts inline): no usar `onclick="…"` ni
  `<script>` dentro del HTML; los eventos se enganchan desde `app.js`.
- supabase-js recibe `ws` como `realtime.transport` (ver "Electron 44" arriba).
- Live Client Data API: `activePlayer.summonerName` trae el Riot ID completo
  (`Nombre#TAG`); los bots no tienen `#tag` (ignorarlos al buscar rangos).
- Íconos de invocador sin versión de parche: CommunityDragon `latest`.
- Overlay: ventana transparente, `focusable: false`, `setIgnoreMouseEvents(true)`,
  `alwaysOnTop 'screen-saver'`. Se muestra cuando la detección ve partida y lee
  `allgamedata` cada 1 s. **LoL debe estar en modo "Sin bordes"** (en pantalla
  completa exclusiva no se puede dibujar encima).
- El overlay solo usa información que el juego ya muestra (regla de Riot/Vanguard).
- Los buffs se aproximan: titulares = vivos del equipo al detectar el evento,
  y se pierden al morir (ChampionKill). Barón 180 s, Ancestral 150 s.

## Meta (Fase 2, bloque 2 — v0.3.0)

Fuente: MCP público de OP.GG (`https://mcp-api.op.gg/mcp`, JSON-RPC; responde en un formato
propio "class X: campos" + `X(valores)` que traduce `leerOpgg`). **La app nunca llama a OP.GG**:
- Edge Function `meta-tier` (cron `meta-tier-cada-6h`, Verify JWT APAGADO + x-cron-secret):
  `lol_list_lane_meta_champions` con position "all" (1 consulta = 5 roles) → tabla `meta_tier`
  (champion_id sacado de DDragon por nombre en inglés). Anota el parche en `meta_estado`.
  La tier list de OP.GG NO tiene filtro de elo (usa el suyo por defecto).
- Edge Function `meta` (Verify JWT encendido, solo cuentas vinculadas): body
  `{champion_id, posicion}` → `lol_get_champion_analysis` en **Esmeralda+** (`tier: emerald_plus`)
  → ficha normalizada (inicio, core, botas, 4.º/5.º/6.º, runas, hechizos, subir primero, orden
  por nivel, counters). Caché en `meta_campeon`: 24 h o hasta que cambie el parche; si OP.GG no
  responde, devuelve la guardada. OP.GG pide el campeón en MAYÚSCULAS ("LEE_SIN"): se prueban
  nombre en snake, id de DDragon en mayúsculas y nombre sin guiones.
- Parche: DDragon/OP.GG dicen "16.19"; en el juego se ve con el año ("26.19" = +10). La app
  muestra el del juego; en la base se guarda el de DDragon.
- Winrates = victorias ÷ partidas (OP.GG redondea los suyos a 2 decimales).
- App: `src/meta.js` (main; catálogos es_MX de campeones, objetos, runas y hechizos) +
  `renderer/meta.js`. Rol por defecto = rol principal de la web; campeón por defecto = tu más
  jugado (maestrías) si se juega en ese rol (role_rate ≥ 15 %), si no el #1. Tier 1–5 de OP.GG
  se muestra como S+/S/A/B/C. Tendencias = puestos ganados/perdidos vs el parche anterior
  (`rank_prev_patch`, solo campeones con 1000+ partidas). Los counters muestran tu winrate
  contra ese campeón y la diferencia con tu winrate medio en el rol.
- Meta validado por Alex (30/09/2026) con datos reales; la función de prueba `meta-prueba` se borró.
- Pendiente para después con estos datos: "Tu build" en partida y counters en En Vivo.

## En Vivo (Fase 2, bloque 3 — v0.4.0, partes A + B)

Regla de Alex: **el usuario decide SIEMPRE**. Nada se importa ni se cambia en el cliente sin
que pulse un botón.

- `src/lcu.js` (main): API local del cliente de LoL (LCU). Puerto y contraseña salen de la
  línea de comandos de `LeagueClientUx.exe` (PowerShell `Get-CimInstance`) o del `lockfile` en
  `C:\Riot Games\League of Legends`. Sondeo: fase del cliente cada 3 s (5 s sin cliente); en
  selección, `/lol-champ-select/v1/session` cada 1 s. Solo avisa a la ventana si algo cambió.
- Privacidad: el nombre de un aliado solo se pasa si el cliente lo marca visible
  (`nameVisibilityType === 'VISIBLE'`); en ranked suele estar oculto → no se muestra. Los
  amigos de SharkTracker se reconocen por Riot ID (solo si es visible) con su rango de la base
  (0 peticiones a Riot).
- Botones (`lcu.js`):
  - **Importar runas**: borra las páginas "SharkTracker · …" y crea una nueva (current: true).
    Tus páginas no se tocan; si no hay hueco, avisa que borres una.
  - **Importar build**: set de objetos "SharkTracker · Campeón Rol" en
    `/lol-item-sets/v1/item-sets/{summonerId}/sets` (reemplaza el anterior de SharkTracker).
  - **Poner hechizos**: `PATCH my-selection`; si ya llevas Destello en D o F, se queda en esa tecla.
- `renderer/envivo.js`: salta sola a En Vivo al entrar a selección (el nav muestra "ON").
  Antes de fijar: picks (tus más jugados en el rol, meta del rol, y "le ganan a" tu rival de
  línea) y bans (los que le cuestan a tu campeón en mente, y los más baneados sin incluir tus
  campeones). Al fijar: runas, hechizos y build de tu campeón (ficha de Meta) con los botones.
  Rol de los rivales: el cliente no lo da → se estima con el role_rate de la tier list.
  Colas sin roles (ARAM, Arena, URF): sin recomendaciones de Meta.
- ✅ Parte C (v0.5.0): build adaptada al equipo rival. Ver "Build adaptada y build en partida".
- ✅ "Contra {rival}" (v0.6.0): guía de enfrentamiento de OP.GG (`lol_get_lane_matchup_guide`)
  contra tu rival de línea. La pide la función `meta` con `rival_id` (caché en `meta_campeon` con
  elo = `vs_<rival_id>`). Esa herramienta solo acepta `lang` en_US / ko_KR (el consejo llega en
  inglés) y no filtra por elo (todos los elos). Trae: quién gana la línea y quién mata más en
  solitario, estilo recomendado, consejo, hechizos/botas/inicio/core, orden de habilidades y
  **varias páginas de runas** (hasta 3, cada una con su botón "Importar"): es el selector de runas
  alternativas (`lol_get_champion_analysis` solo da una página).
  Bloque 3 cerrado.

## Build adaptada y build en partida (Fase 2, bloque 3 parte C — v0.5.0)

- `src/build-adaptada.js` (main, sin Electron, se prueba en Node): parte de la ficha de Meta y
  de los campeones rivales. Perfil del rival: tipo de daño por `info.attack`/`info.magic` de
  DDragon (diferencia < 2 = mixto, cuenta 0,5 y 0,5), tanques/asesinos por el primer tag, y
  listas escritas a mano de los que se curan (`CURAN`) y de mucho control (`CONTROL`).
  Reglas: se curan → Heridas Graves; 3+ físico → armadura; 3+ mágico → resistencia mágica;
  2+ tanques → penetración; 2+ asesinos → defensivo; botas: Mercurios (3+ mágico o 2+ de
  control) o Botas de acero (3+ físico). El objeto sale primero de los situacionales de OP.GG
  (⭐ en En Vivo), luego de `PREFERIDOS` (por tipo de tu campeón: ad/ap/tanque, deducido de los
  objetos de su build) y si no, del catálogo (etiquetas de DDragon: objetos terminados de la
  Grieta, `final`; Heridas Graves = la descripción lo dice). Máximo 3 sugerencias + botas.
- En Vivo: sección "Contra este equipo" en la tarjeta de build (se recalcula al fijar cada
  rival) y botón **"Importar build adaptada"** (set con un bloque "Contra este equipo" al
  principio; reemplaza el set anterior de SharkTracker, como "Importar build").
- **Build en partida**: en partida, **Ctrl + X** muestra/oculta la build completa en orden
  (inicio, core, botas, 4.º–6.º con lo adaptado ⭐ y su motivo), panel `#build` en la zona
  izquierda del overlay (x 16, y 16; 430 px; movible en el editor). Empieza oculta en cada
  partida; al estar lista sale 12 s la pista "Ctrl + X: tu build". Lo comprado sale con ✓
  (`misObjetos` en `overlay:state`). main.js `prepararBuild`: una vez por partida (reintento a
  los 30 s si falla), solo en la Grieta (mapa 11). Campeón por `rawChampionName`; rol: el de la
  partida (`position`), si no el de la última selección (lcu) con ese campeón, si no el rol
  donde más se juega (`meta_tier.role_rate`). Interruptor "Tu build" en Ajustes → Overlay.
- **Habilidades**: En Vivo muestra "Subir primero" y el **orden por nivel** (cuadrícula de 18, la
  misma de Meta) en la tarjeta de runas y hechizos de tu campeón. En partida, la pieza **"Sube esta"**
  (`#habilidad`, zona centro, x 744 y 902; movible en el editor e interruptor en Ajustes → Overlay)
  aparece solo con un punto de habilidad sin gastar: una flecha hacia abajo justo encima de las
  flechitas doradas de subir nivel del juego, sobre la habilidad que toca (como pidió Alex, sin
  panel ni texto; "×2" al lado si hay más de un punto). Son 4 huecos de 44 px (separación de Q W E R
  medida en una captura del HUD de Alex); en el editor se ven los 4 huecos punteados para alinearlos.
  La flecha rebota suave (1,1 s, solo transform, nada con reduced motion): **única excepción**
  pedida por Alex a la regla de "sin bucles" del overlay.
  Editor (v0.9.3): las 3 `.zona` ocupan 1920×1080 y se apilan, así que la derecha se quedaba con el
  clic y no se podían arrastrar las piezas del centro ni de la izquierda (habilidad, barón, ancestral,
  build). `editor.css`: `.editor .zona { pointer-events: none }` y `> * { auto }`. `habilidades.js` (`siguienteHabilidad`, se prueba en Node): con
  `activePlayer.level` y `abilities.{Q,W,E,R}.abilityLevel`, recorre el orden de OP.GG
  (`ficha.habilidades.orden`, guardado en main.js `ordenHabilidades` al preparar la build) y elige
  la primera que va atrasada y se puede subir (R a los 6/11/16; básicas hasta 5 y la mitad del
  nivel redondeada hacia arriba). Si te desviaste del orden, señala la que quedó pendiente. Solo en
  la Grieta (como la build en partida).

## Feedback de la v0.5 (v0.6.0)

- **Vacuolarvas del rival**: la API avisa de cada una aunque no haya visión (Riot/Vanguard: solo
  info que el juego te da). La API no dice qué ves, así que las del rival solo se muestran cuando
  terminan el grupo (las 3, o `LARVAS_TANDA` = 15 s sin otra), de golpe, como el anuncio del juego.
  Las de tu equipo siguen una a una.
- **Importar runas sin hueco**: reemplaza la página seleccionada en el cliente (si no se puede
  borrar, tu primera página propia) y el aviso dice cuál. Solo hay UNA página de runas por
  campeón/rol (la más usada en OP.GG Esmeralda+); no hay selector de alternativas todavía.
- **Siguiente compra** (`siguienteCompra` en build-adaptada.js): primer objeto de la build que no
  tienes, coste restante descontando componentes que ya llevas (receta `desde` de DDragon) y, si
  no te alcanza, el componente más caro que te falta; oro = `activePlayer.currentGold`. Pieza
  `#siguiente` del overlay (x 1395, y 1000; 240 px, a la izquierda del minimapa), interruptor
  "Siguiente compra" y movible en el editor.
- **Partida en la app** (segundo monitor): main.js `avisarPartidaApp` manda a la ventana
  (`partida:datos`) el panel de carga, la build, lo comprado y la siguiente compra, desde la carga
  hasta que termina la partida. `renderer/envivo.js` los dibuja en En Vivo (salta sola al empezar
  la carga).

## Overlay por mapa (feedback de partidas en ARAM, 01/10/2026)

- `game-state.js` mira `gameData.mapNumber` (11 Grieta/URF, 12 ARAM, 30 Arena; si falta, `gameMode`):
  - Barón, dragones, Ancestral, Heraldo y Vacuolarvas (anuncios, buffs y toasts): solo en la Grieta.
  - Torres e inhibidores: Grieta y ARAM. El inhibidor reaparece a los 5:00 en la Grieta y a los
    4:00 en ARAM (`INHIB_REAPARECE`; si en partida real sale desfasado, se ajusta ahí).
  - Arena: sin objetivos, sin estructuras y sin diferencia de oro en el Tab.
  - Los "packs de vida" de ARAM no salen en la API del juego: no se pueden anunciar.
- Al terminar una partida y al empezar cada pantalla de carga se limpia el overlay
  (`limpiarOverlay`): antes "Tu rendimiento" de la partida anterior aparecía en la siguiente carga.
- Pantalla de carga: en ARAM / Arena / URF no hay etiquetas de main (Jugando su Main, Fuera de su main…)
  y no se piden maestrías a Riot.
- ARAM de temporada (cola 2400) cuenta como ARAM en Mi Perfil, En Vivo y la pantalla de carga.

## Rediseño visual (v0.7.0, oct 2026 — mockup "SharkTracker — mejoras visuales")

Mockup: `https://claude.ai/artifact/6gK8Gg31m9YjTo1ptqaLt8`. Un solo PR con app + web + overlay OBS.
- **App** (`renderer/style.css`, bloque "v0.7" al final): tarjetas sólidas `#0c131d` sin la franja de
  color de arriba ni brillos; títulos sin degradado; grises más claros (texto mínimo: ver v0.8.1)
  (`#8696a8` / `#7d8ea0` / `#a9b7c6`); números tabulares; íconos SVG en el menú lateral (`.navico`);
  foco visible (`:focus-visible` turquesa); siluetas `.esqueleto` mientras carga Mi Perfil.
  Mi Perfil: las etiquetas van en fila debajo del nombre (ya no hay tarjeta "Etiquetas") y el radar
  es más grande (260×240).
- **Overlay en partida** (`overlay/overlay.css`): todos los textos +1 px, números tabulares, `--tenue`
  más claro. **La transparencia del panel sigue en 0.8** (Alex no la quiere más opaca). Las piezas
  se ensancharon un poco y sus posiciones de fábrica se movieron para que sigan cabiendo
  (rendimiento x 1676 / 234 px, avisos x 1634 / 276 px, carga x 1484 / 420 px, build 452 px,
  siguiente x 1385 y 996 / 250 px; quien ya movió una pieza conserva la suya). El Alma ya no
  brilla: solo borde dorado. ⭐ de lo adaptado pasó a "★" (toma el color dorado del texto).
- **Web** (histórico: desde el 18/12/2026 la web solo tiene `index.html` y `descargar.html`; lo que se dice aquí de tienda, perfil, partidas, en vivo, retos, rewind y overlay de OBS ya no existe): `assets/tema.css` (se carga después del `<style>` de cada página)
  - **Paleta única** en el `:root` de `tema.css` (`--bg`, `--panel`, `--field`, `--placeholder`, `--text-soft`, `--accent`, `--on-accent`, `--danger`, `--green`, `--gold`/`--gold-soft`, `--blue`/`--blue-soft`, `--red`/`--red-soft`, `--discord`…). En el CSS de las páginas se usa `var(--…)`, nunca hex sueltos; el `:root` de cada página solo guarda sus colores propios (p. ej. `--a`/`--b` de Versus). Rojos: `--danger` (#ff5f3d, en vivo/errores) ≠ `--red` (#ff5f6d, equipo rojo).
  - Texto mínimo 12 px; 11 px solo para etiquetas en MAYÚSCULAS / con letter-spacing. Imágenes que rellena el JS van sin `src` (tema.css las oculta hasta tenerlo), nunca `src=""`.
  - Imágenes generadas por JS con `loading="lazy" decoding="async"`.
  - **Esqueletos de carga**: `.sk-stack` (contenido real + `.sk` en la misma celda) + `assets/esqueletos.js`; fundido cruzado de 300 ms cuando llegan los datos, y `document.dispatchEvent(new Event('sharktracker:listo'))` al terminar la primera carga para soltar los que queden. Dos formas: (1) junto a un contenedor que el JS rellena (inicio, rewind) y (2) `data-sk-de="main"` en el propio `#loading`, que se funde cuando `#main` se hace visible (tienda, versus, estadísticas, partidas, en vivo, reto, perfil; `data-sk-error` = aviso de error que lo quita). Piezas en tema.css: `.sk-pagina`, `.sk-panel`, `.sk-fila`, `.sk-col`, `.sk-rejilla.sk-cN`, `.sk-solo-pc`. Las animaciones del inicio (podio, LP, ranking) son solo del inicio. Para desplegar algo, animar `grid-template-rows`/`opacity`, no márgenes.
  y `assets/iconos.js` (`icono(nombre, {size, color, title})`, reemplaza a los emoji). ❄️ es el
  indicador de **mala racha** (no un cosmético): en el ranking va en su propia columna
  "Racha · últimas 5". Los emoji de la tienda (cosméticos que eligió cada jugador) e insignias
  (vienen de la base) se quedan.
- **Web, segunda pasada (pulido para la 1.0, oct 2026)**: en el primer PR solo el inicio se había
  reestructurado; las demás páginas solo tenían el tema común. Ahora cada una sigue su tablero:
  tienda (saldo con "esta semana" e insignias, pestañas subrayadas, premios compactos, precio en el botón),
  perfil (banner de 300 px con degradado lateral, rango a la derecha, objetivo + estado de partida lado
  a lado, historial junto a LP y Rewind), versus (los dos jugadores en un panel, azul vs rojo), estadísticas
  (filtros en panel, totales en una franja), partida (resumen azul | marcador | rojo), en vivo (filas en dos
  columnas en vez de cartas), reto (cabecera compacta con cuenta atrás a la derecha) y rewind (tarjetas con
  ícono). Destacados del inicio: el JS elige 5, 4 o 3 columnas para que las filas queden parejas.
- **Overlay OBS** (`overlay.html`): panel sólido `rgba(8,16,26,.94)`, borde fino y sombra, sin barra
  lateral ni brillos; etiquetas en minúsculas a 14 px; íconos SVG. Mismo tamaño y parámetros.

## Ajustes → Apariencia y Notificaciones (Fase 2, bloque 4 — v0.8.0; los avisos se quitaron en la v1.1.0)

Mockup: tableros "Ajustes — Apariencia" y "Ajustes — Notificaciones" del canvas de la app.
Decidido con Alex: color de acento + overlay + ventana; tema claro y "Versiones temáticas"
quedan como "Próximamente" (el tema claro llegó en la v0.9.8, ver "Tema claro"). Avisos = los del
grupo del mockup (no los de la app).
- `ajustes-app.js` (main): `userData/ajustes.json` → `acento` (turquesa/lila/dorado/azul/rojo),
  `ventana` (`siempreEncima`, `bandeja`, `alIniciar`, todo apagado de fábrica) y `avisos`
  (`dientes`, `misiones`, `semana`, `retos`, encendidos de fábrica). IPC `ajustes:get/set`,
  `ajustes:changed`, `ajustes:probarAviso`.
- **Acento**: `renderer/style.css` usa `--acento` (y `--acento-claro`/`--acento-oscuro` con
  color-mix) en lugar del turquesa fijo; app.js la cambia. **El overlay en partida sigue en
  turquesa** (azul y rojo ahí son los equipos).
- **Overlay**: `overlay-config.js` guarda `apariencia: { escala (0.8–1.2), opacidad (0.5–0.95, 0.8 de
  fábrica) }`; overlay.js multiplica `--s` por la escala y pone `--op` (alfa de `--panel` y de los avisos).
- **Ventana** (main.js `aplicarVentana`): `setAlwaysOnTop`; bandeja con `Tray` (Abrir / Salir) y la ×
  solo esconde (`saliendo` = true al Salir, al actualizar y en `before-quit`); `setLoginItemSettings`
  con `--al-iniciar` (solo app instalada): con bandeja activada arranca escondida.
- **Avisos** (`notificaciones.js` + `notificaciones-calculos.js`, este último se prueba en Node): cada
  60 s, con sesión y cuenta vinculada, lee con tu sesión (tablas de lectura pública, **sin SQL nuevo**)
  lo que pasó desde la última vuelta (`userData/avisos.json`: `desde` y `semana`; al abrir, nunca más
  de 12 h atrás; la primera vez empieza "desde ahora"): `wallet_tx` (dientes > 0, juntos en un aviso)
  y `prize_claims.resolved_at` (premio entregado/rechazado); `player_missions.completed_at` y
  `mission_weeks.group_completed_at`; `challenges` que empiezan o terminan (+ ganador y tu puesto de
  `challenge_results`); resumen de tu semana el lunes ≥ 6:00 Madrid (hasta 3 días después): misiones,
  dientes y Top N (`wallet_tx` reason `top`, detalle "Top N de la semana"). Máx. 4 avisos por vuelta.
  Clic → abre la página en sharktracker.lol. Solo llegan con la app abierta o en la bandeja.

## Motor de clips (Fase 2, bloque 5) — C0, C1 (v0.9.1), C2 + C1b + C3 (v0.9.3)

Decisiones de Alex (oct 2026).
- **Arquitectura**: FFmpeg (build LGPL recortado, ~20–30 MB) como proceso aparte e invisible dentro de la
  carpeta de la app (como PowerShell para el LCU): la app lo abre al `GameStart` y lo cierra al terminar.
  Captura por GPU (`ddagrab`, Desktop Duplication) + codificación por **hardware** (NVENC / AMF / QuickSync),
  prioridad baja. Búfer en anillo de trozos de 2 s en disco (`-f segment -segment_wrap`), con margen para
  30 s antes + 30 s después. Guardar = pegar trozos sin recodificar (`-c copy`): instantáneo, sin pérdida.
  El overlay se excluye de la captura con `setContentProtection(true)` (opción para incluirlo).
- **Audio** (Ajustes → Clips → Audio): juego (solo League), Discord, micrófono (elegir dispositivo) o todo el
  PC (elegir salida), cada uno con on/off y volumen; opción de pistas separadas en el .mp4. Captura por
  aplicación (WASAPI process loopback, Windows 10 2004+/11) con un ayudante nativo pequeño, también invisible
  (FFmpeg no la trae). Avisar al grupo que se graban voces de Discord.
- **Calidad**: Máxima (resolución de la pantalla hasta 1440p, 60 fps) · **Alta de fábrica (1080p60, H.264)** ·
  Ligera (720p30). Sin GPU compatible → Ligera por defecto. HEVC/AV1 como opción si la GPU lo soporta.
- **Todo opcional**: interruptor general en Ajustes → Clips, **apagado de fábrica**. Apagado = no se graba nada.
  La invitación a activarlos sale en **Mi Perfil** (v1.0, decisión de Kyo: nunca en partida ni en la carga), ver "v1.0".
- **Eventos (de fábrica, cada uno con interruptor)**, solo si participaste (autor, asistencia o víctima, según
  la Live Client Data API): kill, multikill, muerte, objetivos (dragón, Barón, Heraldo, larvas) y estructuras
  (torres, inhibidores). **Ulti**: la API no la avisa; se detecta la tecla de la R (uiohook, configurable si la
  cambiaste) y cuenta solo si en los **10 s siguientes participas en una kill u objetivo**. Opción "cada ulti"
  apagada de fábrica (Elise, Jayce, Nidalee, Karma la usan a cada rato).
- **Duración**: **20 s antes y 15 s después** de fábrica; ajustable de 10 a 30 s en cada lado. Eventos
  encadenados = un solo clip (del primero −antes al último +después), tope 2 min.
- **Atajo manual: Ctrl + F8**.
- **Espacio**: límite de **10 GB** para clips normales (se borran los más viejos); los **favoritos (★) no cuentan
  ni se borran solos**. Aviso si el disco queda con menos de 15 GB libres.
- **UI**: sección "Clips" (galería por partida con miniaturas, reproducir, renombrar, favorito, borrar, abrir
  carpeta) + Ajustes → Clips.
- **Fases**: C0 prueba (script que mide FPS/CPU/RAM con y sin grabar en la PC de Alex y la de un amigo, y valida
  el audio por aplicación) → C1 búfer + Ctrl+F8 → C2 eventos automáticos → C3 sección Clips + ajustes →
  C4 extras (resumen de la partida = timeline de la galería, v0.9.7; los timers de campamentos se descartaron).
  Meta: < 3 % de FPS, < 200 MB de RAM (antes 150: abrir el codificador de la GPU ya pesa ~120–150 MB), < 5 % de CPU.
- **C0 (prueba)**: `app/pruebas/prueba-clips-C0.bat` (un solo archivo: .bat + PowerShell embebido tras `#PS-INICIO`).
  Pide admin (PresentMon lo necesita), baja FFmpeg LGPL (BtbN) y PresentMon a `%LOCALAPPDATA%\SharkTracker-prueba-clips`,
  prueba qué codificador funciona (NVENC directo / con copia a memoria para laptops híbridas, AMF, QuickSync),
  espera la partida (Live Client API, `gameTime` > 15 s) y mide 4 tramos de 75 s (sin / con / sin / con grabar):
  FPS y 1 % bajo (PresentMon), CPU, GPU 3D y codificador (CIM, independiente del idioma de Windows), CPU y RAM de
  FFmpeg. Graba como la app: `ddagrab` + trozos de 2 s en anillo; al final arma un clip con `-c copy`. Deja
  `resultados-clips-C0.txt` y `clip-prueba-C0.mp4` junto al .bat. El audio por programa solo se comprueba por
  versión de Windows (la prueba real va en C1 con el ayudante nativo). Equipos de prueba: RTX 3060 12 GB (Alex)
  y RTX 4060 laptop (amigo); en el grupo hay una AMD (AMF), todos con Windows 11.
- **Resultados C0 (07/10/2026)**, los dos clips fluidos:
  - Alex (Ryzen 7 5800X + RTX 3060): NVENC directo. FPS sin cambio, +0,7 puntos de CPU, 178 MB de RAM
    (con los clips de Discord grabando a la vez).
  - Ostia (laptop i7-13620H + RTX 4060, híbrida: la pantalla va por la Intel): NVENC directo FALLA; NVENC
    con copia a memoria costó −28 % de FPS, +7,6 de CPU y 498 MB. QuickSync (sin copia, `hwmap`) funcionó.
    Alex decidió: en laptops híbridas, **QuickSync sin copia** (sin prueba C0b). Overwolf de Ostia no graba.
- **C1 (v0.9.1): búfer + Ctrl + F8**. Sin audio todavía (necesita el ayudante nativo WASAPI).
  - `src/clips-motor.js` (sin Electron, se prueba en Node con `testsrc2` y un codificador por software):
    detecta el codificador (orden: NVENC directo, AMF directo, **QuickSync sin copia**, NVENC con copia,
    AMF con copia; guarda el elegido en `userData/clips/codificador.json` y lo vuelve a detectar si deja
    de arrancar), graba `ddagrab` en trozos de 2 s en anillo de 40 (80 s) con lista csv
    (`-segment_list`; el trozo más viejo de la lista nunca se usa porque es el que se está reescribiendo),
    y guarda esperando los segundos de "después" + 2,5 s y pegando con `-f concat -c copy -movflags +faststart`.
    Un guardado a la vez; al detener espera el guardado pendiente. Prioridad baja (`os.setPriority`).
    Calidad: Alta 60 fps 15 Mbps · Ligera 30 fps 6 Mbps (resolución de la pantalla; el escalado por GPU
    queda para después).
  - `src/clips.js` (Electron): FFmpeg **no viene en el instalador**: se descarga al activar
    (`ffmpeg-master-latest-win64-lgpl-shared.zip` de BtbN, ~80 MB) a `userData/clips/ffmpeg`
    (solo ffmpeg.exe + DLL). Búfer en `userData/clips/bufer` (se borra al terminar la partida). Clips en
    `Videos\SharkTracker`, nombre "AAAA-MM-DD HH-MM-SS Campeón.mp4". Registro en
    `userData/clips/registro.txt`: codificador elegido (con los intentos), RAM de FFmpeg cada minuto,
    clips guardados y errores. Sirve para comprobar el consumo en la laptop de Ostia.
  - main.js: empieza el búfer con `GameStart` y lo para al terminar; **Ctrl + F8** por uiohook (mismo
    hook que Tab y Ctrl + X); el overlay avisa "Guardando clip…" → "Clip guardado" (`overlay:clip`, pieza
    `#clip` en la columna de avisos). `setContentProtection(true)` en el overlay mientras los clips estén
    activos y no se pida "Incluir el overlay".
  - Ajustes → Clips (`ajustes.json` → `clips`: activo, calidad, antes 20, despues 15, overlayEnClip),
    apagado de fábrica. Al activar descarga FFmpeg con barra de progreso y prueba la gráfica.
  - (C2, C1b y C3 llegaron en v0.9.3: ver abajo.)
  - **Prueba real de v0.9.1 (Alex y Ostia, una partida cada uno)**: sin bajón de rendimiento, clips fluidos,
    Ctrl + F8 bien. PC de Alex: NVENC directo, 7 clips de 36 s (45–65 MB) guardados en 0,6–0,8 s; el
    último, pulsado justo al final, se terminó antes de parar el búfer. Laptop de Ostia: NVENC y AMF fallan
    ("no packets", la pantalla está en la Intel) y gana QuickSync sin copia; 1 clip de 63,5 MB en 1,4 s.
    La línea de RAM no salía: el regex de `tasklist` buscaba "K" y Windows en español escribe "KB"
    (corregido en v0.9.2: acepta cualquier unidad). v0.9.2: RAM estable toda la partida (Alex ~180 MB
    con NVENC, Ostia ~260→294 MB con QuickSync).
- **C2 + C1b + C3 (v0.9.3)**: jugadas automáticas, audio y galería. Sin probar todavía en Windows.
  - **Jugadas** (`clips-eventos.js`, `crearDetector`): main.js le pasa `allgamedata` cada 1 s
    (`revisarJugadas`). Solo eventos nuevos (la primera lectura y una partida nueva, por el EventTime
    del GameStart, no hacen clip). Tuyo = tu nombre (riotId, summonerName, riotIdGameName, sin #tag)
    como autor, en `Assisters` o como víctima: kill (y multikill: Doble…Pentakill), asistencia, muerte,
    objetivo (dragón/Ancestral, Barón, Heraldo, larvas `/horde|grub|larva/`, Atakhan; "Robo de …" con
    `Stolen`) y estructura (torre, inhibidor). **Ulti**: uiohook escucha la tecla de `clips.teclaUlti`
    (R de fábrica, sin Ctrl/Alt) y solo cuenta si ya tienes la R (nivel ≥ 1); con una kill/asistencia/
    objetivo en los 10 s siguientes el clip empieza en la ulti (y con "Ultis que terminan en algo" vale
    aunque kills/asistencias estén apagadas). "Cada ulti" (apagado) hace clip siempre.
  - **Agenda** (`clips-agenda.js`): cada jugada pide `antes`/`despues`; si llega otra antes de que se
    guarde la anterior se alarga el mismo clip (tope 2 min; si se pasa, empieza otro). Se guarda
    `despues` s tras la última + 2,5 s. Ctrl + F8 es una jugada más ("Clip"). Al terminar la partida,
    lo pendiente se guarda ya. Nombre: "AAAA-MM-DD HH-MM-SS Campeón - Triple kill + Barón.mp4" (las
    2 etiquetas más vistosas, `PRIORIDAD`).
  - **Motor**: anillo de 70 trozos (140 s, para el tope de 2 min). `guardar({segundos, fin})` elige los
    trozos cerrados hasta `fin` por la hora del archivo (mtime), en cola (de a uno). **Los trozos ya no
    reinician sus marcas de tiempo y se pegan byte a byte con el protocolo `concat:`**: el concat por
    lista recolocaba cada trozo por su duración y el audio se corría ~20 ms por trozo (medido).
    Miniatura con `motor.miniatura` (en el segundo `antes`, 384 px).
  - **Audio** (`app/nativo/sharkaudio.cpp`, C++ sin dependencias, ~1 MB): `sharkaudio dispositivos` (JSON
    de salidas y micrófonos) y `sharkaudio capturar --fuente tipo:vol:valor … [--separadas]`. Tipos:
    `programa` (captura por proceso con el árbol incluido, raíces por nombre de .exe; reintenta cada 3 s si
    no está abierto: Discord), `mic` y `pc` (loopback del dispositivo; "defecto" o id). Todo pedido en PCM
    16 bits 48 kHz estéreo (AUTOCONVERTPCM) y sale como float por stdout **al ritmo del reloj del PC**
    (la hora del PC desde la v1.0.1; antes QPC) con 50 ms de retraso fijo: lo que no llegó va en silencio, lo que sobra (>200 ms) se descarta.
    Con `--separadas`: mezcla + un par estéreo por fuente. "Todo el PC" reemplaza a Juego y Discord.
    La app pasa su stdout a la entrada de FFmpeg (la "q" para cerrar ya no sirve: con audio se mata).
    **Sincronía** (el audio cambió en v0.9.6, ver más abajo): video (`setpts` dentro de lavfi, pegado a ddagrab) y audio (`asetpts`, menos lo que
    dura el bloque y los 50 ms) llevan la hora real desde un origen común (`RTCTIME-origen`; la hora
    completa no cabe en MPEG-TS). Video con `-fps_mode passthrough`. Medido en Linux con un destello y
    un pitido en cada segundo: sin deriva, dentro de 1–2 cuadros. `-use_wallclock_as_timestamps` NO sirve
    (lavfi lo ignora y rompe el audio en crudo). Pistas con nombre (title y handler_name). Si con audio
    no arranca, se graba sin audio (registro.txt lo dice).
  - **Compilación**: `app/nativo/compilar.cmd` (Visual Studio vía vswhere, `/MT`) corre en el workflow
    de publicar antes de electron-builder; `extraResources` lo copia a `resources/sharkaudio.exe`. El .exe
    no se sube al repo. Se probó con MinGW + Wine (arranca, argumentos, silencio al ritmo justo, tubería
    con FFmpeg); la captura real de WASAPI solo se puede probar en Windows.
  - **Galería** (sección Clips, `renderer/clips.js`): por partida (`indice.json` en userData/clips: partida,
    campeón, título, manual, favorito, renombrado), clips sueltos por día. Miniaturas en
    `userData/clips/miniaturas` (las que falten se hacen de fondo, `clips:cambio`). Visor `<dialog>`
    con video, favorito, renombrar (limpia el nombre; avisa si existe), mostrar en la carpeta y borrar
    (dos clics, a la papelera). Antes de renombrar/borrar se suelta el video (Windows bloquea el archivo).
    **Protocolo `sharkclip://video|mini/<archivo>`** (registrado como privilegiado, con rangos para
    adelantar): solo nombres .mp4 de la carpeta, sin rutas. CSP: `img-src sharkclip:` y `media-src sharkclip:`.
  - **Espacio**: `limiteGB` (5/10/20/50, 10 de fábrica) sin contar favoritos; al guardar y al cambiar el
    límite se borran (para siempre) los normales más viejos. Aviso con < 15 GB libres (`fs.statfsSync`).
  - **Ajustes → Clips**: duración antes/después (10–30 s), tarjeta "Clips automáticos" (interruptor por
    tipo, tecla de la ulti, aviso en partida `avisoAuto`), "Audio" (juego/Discord/micrófono/PC con volumen
    0–200 % y dispositivo; pistas separadas) y "Espacio". Cambiar calidad o audio en partida reinicia el búfer.
- **Prueba de v0.9.3 (Alex, 08/10/2026)**: clips fluidos, sin impacto en el juego, 23 clips automáticos en una
  partida, guardados en 0,25–0,46 s, RAM ~190 MB. **El audio no se oía**: Alex usa Wave Link (micrófono "Chat Mix
  (Elgato Virtual Audio)" + "Todo el PC" en los auriculares G733) y el ayudante no dejaba rastro en el registro.
- **v0.9.4 (feedback de esa prueba)**:
  - **Audio**: el micrófono y "Todo el PC" se capturan en el formato propio del dispositivo (`GetMixFormat`, sin
    AUTOCONVERTPCM) y el ayudante convierte: 16/24/32 bits o float, mono/estéreo/cuadra/5.1/7.1 a estéreo, y
    otra frecuencia a 48 kHz (lineal). La captura por proceso sigue en PCM 16 bits 48 kHz. Todo lo que dice el
    ayudante va a registro.txt ("Audio · PC: capturando Speakers (…) (48000 Hz, 2 canales, float)", errores
    con la fuente delante) y cada 30 s "Niveles (30 s): League of Legends -18 dB · Micrófono silencio · PC no
    llega nada" (`--niveles N`). **Probar audio** (Ajustes → Clips → Audio, `clips.probarAudio`): abre el
    ayudante con las fuentes de ahora y `--niveles 4`, y muestra por fuente se oye / silencio / no llega nada /
    sin capturar. Con Wave Link o Voicemeeter se recomienda "Juego", "Discord" y "Música" (por proceso, no
    dependen del dispositivo de salida).
  - **Música** (pedido de Alex, que usaba "Todo el PC" solo por la música): fuente `musica` = proceso
    `Spotify.exe`, volumen 60 % de fábrica, apagada de fábrica; "Todo el PC" la reemplaza como a Juego y Discord.
  - **Aviso único**: "Clip creado" en el overlay al pasar la jugada (`avisarJugada`, solo si abre un clip
    nuevo, no al alargar uno) o al pulsar Ctrl + F8; al guardarse el archivo solo se avisa si falló.
  - **Carpetas por partida**: cada partida guarda en `Videos\SharkTracker\<Campeón AAAA-MM-DD>` (con
    " (2)", " (3)" si ese día ya hubo otra con ese campeón); se elige con el primer clip. Los clips se
    nombran relativos ("Carpeta/archivo.mp4", un nivel; `nombreSeguro` rechaza "..", unidades y más
    niveles); miniaturas en la misma estructura. `migrarSueltos`: al abrir la galería, los clips sueltos de
    la v0.9.3 con partida en el índice se mueven a su carpeta (una vez por arranque). Al quedar vacía, la
    carpeta se borra. "Abrir carpeta" abre la de la partida abierta.
  - **Galería**: portada de cada partida (la del primer favorito o del último clip, con "pila" de hojas
    detrás, ★ y cantidad de clips); al entrar, sus clips con "‹ Partidas". Al pasar el mouse el clip se levanta
    4 px y, tras 350 ms, reproduce sin sonido ~8 s desde el momento de la jugada (`momento` en el índice; el
    video se suelta al salir). "★ Favoritos" muestra todos los favoritos juntos.
  - **En Vivo / Meta, "tus campeones"**: antes salían solo de las top maestrías (`player_masteries`, 3) con
    role_rate ≥ 15 % en tu rol, así que a Alex (Poppy/Akali/Lillia, jungla) le salía uno. `meta.cargarTier`
    devuelve también `jugadosPorRol` (tus partidas de los últimos 30 días por `teamPosition` → rol de Meta,
    de más a menos); `misCampeonesEn(rol)` en envivo.js = jugados en ese rol + maestrías del rol. Se usa en
    "Tus campeones", la referencia de "Bans recomendados" (y para no sugerir banearlos) y el campeón por
    defecto de Meta.
  - **Mi Perfil**: tarjeta "Más jugados · 30 días" a la derecha de las maestrías (`calc.masJugados`, top 5 de
    las partidas guardadas en todas las colas, sin remakes; ícono, nombre y partidas; el winrate en el title).

- **Audio sin sonido en los clips (prueba de v0.9.4, Kyo, 10/10/2026)**: el registro mostraba al ayudante
  capturando con nivel (Spotify −31 dB, Micrófono −14 dB) pero los clips salían sin sonido. En Linux (FFmpeg 6.1
  y el master de BtbN, con un ayudante falso que manda un seno al ritmo real) el clip sale con sonido: el fallo
  es de Windows y falta ver dónde. Para saberlo, `clips-motor.js` ahora: graba con `-loglevel warning` y pasa
  al registro los primeros 20 avisos de FFmpeg ("FFmpeg · …"); mide el sonido de los 3 primeros clips de cada
  partida (`revisarAudio`, volumedetect de la mezcla: "Audio del clip: 41.8 s de 42 s, nivel medio −30 dB,
  máx −9 dB" / "en silencio" / "pista vacía" / "el archivo no tiene pista de audio"), además del último trozo del
  búfer y cuántos segundos de audio le llegaron a FFmpeg por la tubería; y el ayudante agrega a su línea de
  niveles "Mezcla enviada −X dB" (lo que sale por la tubería, ya con volúmenes). Con eso se ve en qué tramo se
  pierde: ayudante → tubería → trozos → clip. Kyo vio en VLC que el clip trae la pista "Mezcla" pero a 2 kb/s
  (AAC casi vacío). Ráfagas de audio (entregar 1 s de golpe) no lo reproducen en Linux.
  **`-thread_queue_size` no se puede usar en la entrada**: en el FFmpeg master ya es opción de salida y la
  grabación con audio no arranca.
- **Causa y arreglo (v0.9.6, registro de Kyo del 14/10/2026)**: "a FFmpeg le llegaron 17 s de audio en 96 s" y
  los informes de niveles del ayudante salían cada varios minutos en vez de cada 30 s: el ayudante pasaba casi
  todo el tiempo **bloqueado escribiendo en la tubería**. FFmpeg 7+ (planificador por hilos) deja de leer una
  entrada cuando su flujo va más de 100 ms por delante del otro en la salida. El audio llevaba la hora a la que
  FFmpeg lo procesaba (`asetpts` con RTCTIME), o sea "ahora", y el video de NVENC llega al muxer unos cientos de
  ms tarde: el audio siempre iba "por delante", FFmpeg casi no lo leía, el ayudante se bloqueaba, su cola se
  vaciaba (máx. 200 ms) y al desbloquearse mandaba de golpe segundos de silencio. En Linux no salía porque el
  codificador de prueba casi no tiene retraso; con un codificador lento (SVT-AV1) se reproduce igual.
  Arreglo (solo `clips-motor.js`, el ayudante no cambia): el audio lleva **marcas por cuenta de muestras**
  (`-itsoffset` = en qué segundo del video cae la primera muestra, estimado con la llegada de los primeros
  bloques antes de abrir FFmpeg) y **`-copyts`** (sin él, FFmpeg lleva cada entrada a 0 y el audio se corre
  ~370 ms). La app lee la salida del ayudante siempre, sin frenarlo (lo que FFmpeg aún no tomó espera en
  memoria; el registro dice cuánto y avisa si pasa de 30 s). Sin `asetpts` ni `aresample`. Medido en Linux con
  el master de BtbN, destello y pitido en cada segundo del reloj, codificador con B-frames: 33 s de audio en
  33 s, 0 s esperando, pitido 20–30 ms antes del destello (≈ 1–2 cuadros) y sin deriva; con pistas separadas
  igual.
- **Audio corrido ~1 s (v1.0.1, registro de Kyo del 31/10/2026)**: en la misma partida "esperando a que FFmpeg
  los tome" pasó de 0,0 s (min 4) a 1,0 s (min 8) y 1,3 s (min 9,5), y le llegaban más segundos de audio que de
  reloj ("483 s de audio en 482 s"): el ayudante marcaba el ritmo con **QueryPerformanceCounter** y el video lleva
  la **hora del PC** (RTCTIME); ese día la hora de Windows se estaba corrigiendo (~0,4 %, 1 s cada 4 min) y el
  sonido se adelantaba cada vez más a la imagen. El 30/10 no pasó (relojes de acuerdo). Arreglo en
  `nativo/sharkaudio.cpp`: el ritmo sale de **`GetSystemTimePreciseAsFileTime`** (la misma hora que el video).
  Si la hora retrocede, el ayudante espera; si salta hacia delante, rellena el hueco con silencio de a 1 s
  (> 10 min: no rellena y lo avisa). `clips-motor.js` agrega a "Audio del clip" la **deriva**: "reloj del audio
  +X s respecto a la hora del PC" (audio recibido − hora transcurrida desde la primera muestra); debe quedar
  cerca de 0. Compila con MinGW (`x86_64-w64-mingw32-g++`, `_WIN32_WINNT` 0x0A00).
- **Timeline de la partida (v0.9.7, idea de Kyo, como Outplayed)**: dentro de una partida de la galería los clips
  (archivos sueltos, como siempre) se ven uno tras otro en un reproductor (`crearTimeline` en `renderer/clips.js`) y,
  debajo, **el eje de minutos de la partida** (marca cada minuto, número cada 5) con **los íconos de cada jugada en su
  minuto** (hasta 3 por clip, por `PRIORIDAD`; multikill = espadas con su número; robo = garra dorada sobre el objetivo;
  ★ si es favorito), el tramo que cubre cada clip sobre el eje y una línea que avanza con el video. Si dos clips quedan
  pegados, el segundo sube de carril (hasta 3). Gris claro; el clip actual en acento. Íconos: los Abisal de la web y el
  overlay más muerte, asistencia, ulti y robo, diseñados en Figma (`https://www.figma.com/design/I9Q8v5I1sQScAOZ8TEnbpD`)
  y copiados en `ICONOS` de `renderer/clips.js`.
  - **Datos**: main.js pasa cada segundo `gameData.gameTime` a `clips.ponerReloj`; al guardar un clip, el índice guarda
    `juego: { inicio, jugada }` (segundo de la partida en que empieza el clip y en que pasó la primera jugada) y
    `etiquetas` (todas sus jugadas). Al terminar la partida, `indice.partidas[id].duracion` = largo del eje.
  - **Solo clips nuevos** (decisión de Kyo): las partidas de antes de la v0.9.7 no tienen `juego` y se ven en cuadrícula,
    como siempre (sin botón de timeline). No se estima nada para los viejos.
  - **No salta solo al terminar**: abajo a la izquierda del video sale "Siguiente clip en 5" (5 → 1, con "Ver ahora" y
    "Cancelar"); darle al play o moverse por el video también la cancela. "Ver como lista" vuelve a la cuadrícula
    (se recuerda en localStorage `clips.vista`); "★ Favoritos" sigue en cuadrícula (son de partidas distintas).
  - Renombrar/favorito/mostrar/borrar salen de `crearControles` (los usan el visor y la timeline). Al refrescar la
    galería (miniaturas nuevas, favorito…) la timeline se actualiza sin cortar el video; al cambiar de sección se pausa.

## v1.1.0 (dic 2026): backend propio de la app, varias cuentas y sin Notificaciones

Kyo mudó SharkTracker a un **proyecto de Supabase solo para la app** (`fglgafhqugsmdijwsbur`, East US, en la
organización FriendsOrg de un amigo; Kyo es Developer) para liberar su hueco del plan gratis. La web se queda
con la portada del ranking (pública, sin login, con lectura `anon` solo de lo que enseña) y Descargar. Plan, estado y decisiones: `docs/migracion-solo-app.md`;
lo que solo puede tocar el Owner: `docs/checklist-host.md`. **Esto deja sin efecto lo dicho más abajo sobre
`supabase/` y la web** (tienda, misiones, retos, pickems y avisos de Discord ya no existen en el backend nuevo).
- **Backend nuevo**: migraciones y funciones en `supabase-app/` (raíz del repo); `supabase/` es el proyecto viejo.
  Lectura solo con sesión (RLS para `authenticated`), nada se escribe desde la app.
- **Login solo para cuentas autorizadas**: tabla `discord_autorizados` (ID de usuario de Discord) + Auth Hook
  *Before User Created* `hook_antes_de_crear_usuario`. Para añadir a alguien: su ID (Discord → Modo
  desarrollador → clic derecho → Copiar ID de usuario) en `discord_autorizados`.
- **Varias cuentas por persona (LAN, EUW…)**: `players.plataforma` (la1, euw1…); ya no hay `unique(user_id)`.
  Las Edge Functions usan la plataforma de cada cuenta para hablar con Riot. En la app, `auth.cuentas()`:
  la **cuenta activa** es la abierta en el cliente de League (`lcu.cuentaActual()`: Riot ID de
  `/lol-summoner/v1/current-summoner` y servidor de `/riotclient/region-locale`); con el cliente cerrado, la
  elegida en Ajustes → Cuenta ("Usar esta", guardada junto a la sesión) o la primera. Mi Perfil, Meta,
  "Tu rendimiento", la pantalla de carga y el plan usan la activa (a la carga y al plan se les manda su `puuid`).
  **Ojo: el PUUID del cliente (LCU) no es el de la API** (Riot lo cifra por key): la cuenta se reconoce por
  Riot ID + servidor, y a las funciones se les manda el `puuid` guardado en `players`.
- **Vincular desde la app** (Ajustes → Cuenta → "Vincular", sin web): IPC `auth:vincular` → Edge Function
  `vincular-cuenta` (comprueba la cuenta con Riot, crea o vincula el jugador; `de_otra_persona` si ya es de
  otro). La lista se refresca al abrir o cerrar el cliente de League.
- **Notificaciones quitadas** (`notificaciones.js`, `notificaciones-calculos.js`, su prueba y la pestaña): eran
  todas del grupo (dientes, misiones, retos). `ajustes.json` conserva `avisos` sin uso.
- **IA**: `meta` traduce el consejo de enfrentamiento con **Claude Haiku 5.5** (antes Gemini); una sola clave,
  `ANTHROPIC_API_KEY`, para eso y el plan de partida.
- **Publicada el 18/12/2026** (Release `v1.1.0`, workflow "App: publicar versión"). Kyo la probó en Windows:
  login contra el proyecto nuevo y Mi Perfil funcionan. **Falta probar** vincular una cuenta de EUW y el cambio
  de cuenta con el cliente de League real (los valores de `region-locale` están en `PLATAFORMAS` de lcu.js).
- El mismo día se **pausó el proyecto viejo**: las 1.0.x ya no se conectan, pero buscan la actualización en
  GitHub al arrancar (sin pasar por Supabase), descargan la 1.1.0 y la instalan al cerrarse.

## v1.0.6 (dic 2026): consejos contra todos los campeones

Consejos por rival propios (los 26 campeones sin consejo oficial), segunda pasada de textos por rol y aviso de
visión para el soporte. Detalle en "Consejos en pantalla". Es la última versión con funciones nuevas: ver abajo.

## Modo mantenimiento (desde el 16/12/2026)

Kyo: "el hype se ha perdido con el tiempo, me gustaría simplificar más las cosas". La app se da por terminada:
**sin funciones nuevas**; solo se arregla lo que rompa un parche del juego. No se borra nada de lo que funciona.
Qué revisar cuando se retome o cambie la temporada:
- **Campeón nuevo o rework**: `src/consejos-rivales.js` (si Data Dragon no trae `enemytips`) y las listas
  `CURAN` / `CONTROL` de `build-adaptada.js`.
- **Objetivos y tiempos**: `TIEMPOS` de `game-state.js` (Barón, dragones, inhibidores, Vacuolarvas) y `T` de
  `consejos.js`.
- **Fuentes externas**: OP.GG (formato del MCP y nombres de herramientas), CommunityDragon
  (`cherry-augments.json`), Data Dragon y la key de Riot. Si algo deja de salir, empezar por
  Ajustes → Cuenta → Diagnóstico → "Abrir registro".
- **IA**: modelo y precios en `plan-partida/index.ts` (`MODELO`, `PRECIO`), y el gasto real en la Console.
- **Ideas sin fecha**: estilo con la línea de tiempo de Riot, contexto visual para los consejos, interruptor
  propio de los aumentos en el overlay, escalado de la calidad de los clips, "Versiones temáticas".
- **Fuera del código**: declarar las funciones nuevas en el portal de desarrolladores de Riot.

## v1.0.5 (nov 2026): aumentos de ARAM Caos y consejos por rol

Los consejos por rol están en "Consejos en pantalla" (más abajo). Lo de aumentos:

Pedido de Kyo: que la app recomiende aumentos "mientras van saliendo". **No se puede tal cual**: con tres
`datos-partida.json` de la misma partida real (28/11/2026: segundo 15, minuto 2:43 y **final, minuto 20:23 con
todos a nivel 18**) quedó comprobado que **la API local no trae ningún campo de aumentos**, ni los que llevas ni
los tres que te ofrecen, y tampoco hay eventos de aumentos (solo kills, multikills, torres, inhibidores y aces).
El único rastro es indirecto: un hechizo de invocador cambiado por un aumento sale con otro nombre interno
(`SummonerSpell_Augment_ARAM_FlashySpell`, `Spell_Augment_GetJinxed`). El modo llega como `gameMode: "KIWI"`,
mapa 12, sin runas (`fullRunes: {}`).
- **Qué se hizo**: la lista de los **más elegidos con tu campeón, una columna por rareza** (Plata / Oro /
  Prismático: en la partida te ofrecen tres de la misma), para consultarla cuando te salgan.
- **Regla de Riot** ("Products cannot display win rates for Augments"): de OP.GG (`lol_list_aram_augments`) solo
  se pide `id, name, desc, popular`; la popularidad se usa para ordenar y **no se guarda ni sale de la función**.
  Ni `performance` ni `tier` se piden. En la app no hay ninguna cifra de aumentos (`aumentos.js` `limpiar` deja
  solo id, nombre, desc, rareza e ícono; con prueba).
- **Edge Function `meta`**, `posicion: 'aumentos'`: junta OP.GG (es_MX) con el catálogo de CommunityDragon
  (`cherry-augments.json`: rareza e ícono por id; los ids coinciden). Descarta los que nadie elige, deja 8 por
  rareza, limpia las etiquetas del texto y quita la letra pequeña (`<rules>`). Caché en `meta_campeon`
  (posicion `aumentos`, elo `todos`), 24 h como las fichas.
- **IA** (`plan-partida`, `accion: 'aumentos'`, Sonnet 5.5 con `effort: low`): con tu campeón, tus aliados y los
  rivales devuelve `busca` (qué tipo de aumento conviene en esta partida) y hasta 2 destacados por rareza con su
  motivo. **Las opciones las lee la función de `meta_campeon`**, no de la app; lo que no esté en la lista se
  descarta (allí y en `validarIA`). El prompt prohíbe hablar de rendimiento. Mismo tope de gasto (`coach_uso`).
- **En partida** (`main.js` `prepararAumentos` / `pedirAumentosIA`): con `gameMode` KIWI, al preparar la build
  se carga la lista (2 reintentos) y, si el plan automático está encendido (`plan.solo`), **una consulta a la IA
  por partida**, normalmente durante la pantalla de carga. Va en `overlay:build` (`aumentos`) y en `partida:datos`.
- **Dónde se ve**: En Vivo en la selección de cola 2400 (tarjeta "Aumentos más elegidos · Campeón", a todo el
  ancho, con ícono y descripción); En Vivo en partida (lo mismo + "Busca" y ★ con el motivo; sin plan automático,
  botón "Pedir a la IA los de esta partida"); y el panel de **Ctrl + X** del overlay (solo nombres, 6 por rareza,
  ★ = marcados por la IA; el overlay no carga íconos de CommunityDragon por su CSP).
- Probado: las dos funciones contra OP.GG y CommunityDragon reales (Claude simulado), y las tarjetas y el panel
  en Chromium. **Sin probar en una partida real ni con la API de Claude real** (coste estimado ≈ US$ 0.01 por partida).
- Ojo con el nombre de clase `.oro` en el overlay: ya existe (diferencia de oro del Tab). Las columnas usan `aum-oro`.

## v1.0.4 (nov 2026): arreglos tras las primeras partidas con la 1.0.3

Reporte de Kyo (28/11/2026), ya con partidas reales: ARAM Caos, los consejos y el plan **funcionan** ("los consejos
son útiles, algunos llegan algo tarde").
- **"Sube esta" a nivel 16+** (`habilidades.js`): el orden de OP.GG trae **solo 15 niveles**; agotado, el respaldo
  elegía la primera básica que se pudiera subir (la E) en vez de la R. Ahora: primero la R (su 3.er punto es del
  16) y después la básica con más puntos. Con prueba.
- **Plan de partida**: `planes.clear()` al entrar a cada selección (antes, repitiendo campeón y rol, se veía el
  plan de la partida anterior y había que pulsar "Actualizar"). **Automático de fábrica**: `ajustes.json` →
  `plan.solo` (true; la clave vieja `plan.auto`, apagada, ya no se lee). Se pide al fijar campeón y una vez más
  con los 5 rivales. Interruptor en la tarjeta: "Generarlo solo en cada selección".
- **Textos del plan**: `frase()` de `plan.js` cortaba a 260 caracteres a media palabra; ahora el tope es 460 (260
  en motivos) y corta al final de una frase. El prompt de `plan-partida` pide 45 palabras por campo y explica que
  en jungla el campo `linea` es el plan de jungla (la tarjeta lo rotula "Jungla").
- **Consejos**: destello de 1,2 s al entrar (`.consejo.destello::after`, solo opacidad, una vez: sigue la regla de
  "sin bucles") y **sonido** opcional, dos notas hechas con WebAudio en `overlay.js` (sin archivos; no es un
  sonido de Riot). Interruptor "Sonido de los consejos" en Ajustes → Overlay (pieza `consejosSonido`, encendida
  de fábrica). `T.entre` bajó de 45 a 30 s.
- **Reproductor de clips, velocidad** (pedido de Kyo): el botón ya no va rotando; abre un **menú** encima
  (`.rep-menu`, crece desde el botón, 140 ms) con **4× · 2× · 1× · 0,5× · 0,25×** ("lo mismo hacia los dos lados").
  Se cierra al elegir, con Escape o con un clic fuera; con teclado, ↑ ↓ dentro del menú. Cada clip vuelve a 1×.
- **ARAM**: textos de rivales acordes al modo. **Diagnóstico**: `lcdata:guardar` guarda la última lectura de la
  partida aunque ya haya terminado (`ultimaLectura` en main.js).

## v1.0.3 (nov 2026): build de ARAM y ARAM Caos

Pedido de Kyo tras lanzar la 1.0.2. **ARAM (cola 450) y ARAM Caos (cola 2400) son dos colas distintas**: las dos
usan la build de ARAM; **ARAM Caos no lleva runas** (se juega con aumentos).
- **Datos** (comprobado contra OP.GG el 27/11/2026): `lol_get_champion_analysis` con `game_mode: 'aram'` da build,
  runas, hechizos y habilidades (Ahri: 67.943 partidas). Exige `position` pero no la usa; **sin filtro de elo**
  (con `emerald_plus` quedan muy pocas partidas). No hay `game_mode` de ARAM Caos: usa la de ARAM normal.
- **Edge Function `meta`**: `posicion: 'aram'` → esa ficha, guardada en `meta_campeon` con posicion `aram` y elo
  `todos` (`datos.modo = 'aram'`). El resto de la función no cambia.
- **En Vivo** (`renderer/envivo.js`): en esas dos colas, "Build de ARAM" + "Runas y hechizos" del campeón que
  tienes (cambia si lo cambias en el banquillo). En ARAM Caos la tarjeta es "Hechizos y habilidades", sin runas,
  y la build avisa de que es la de ARAM normal. Los sets importados van al mapa 12 (`lcu.importarBuild` → `mapa`).
- **En partida** (`main.js` `prepararBuild`): mapa 12 → rol `aram`: "Tu build" (Ctrl + X), "Siguiente compra" y
  "Sube esta" también en ARAM. La tarjeta de consejos sigue solo en la Grieta (Kyo: en ARAM no valen).
- **Clips → "Borrar no favoritos"** (pedido de Kyo antes de publicar): botón en la barra de arriba de Clips. Borra
  todos los clips sin ★: de todas las partidas o, con una partida abierta, solo de esa ("… de esta partida"). Pide
  confirmación con las cifras (cuántos se van y su peso, cuántos favoritos se quedan) y el foco cae en "Cancelar".
  Van a la **papelera de Windows** (`shell.trashItem`, como al borrar un clip). `clips.borrarNoFavoritos(archivos)`
  vuelve a mirar el índice: **un favorito nunca se borra aunque la ventana lo pida** (prueba `clips-borrar.test.js`,
  con archivos reales en una carpeta temporal; `electron-falso.js` ahora trae `shell` y `ST_PRUEBA_DIR`).
  Desactivado en "Solo favoritos" y cuando no hay nada que borrar. Antes de borrar se sueltan la timeline y el visor.
- **Diagnóstico**: botón "Guardar datos de la partida" (IPC `lcdata:guardar`): `allgamedata` completo a
  `userData/datos-partida.json` y abre la carpeta. Sirve para ver qué trae la API local en cada modo.
- **Aumentos de ARAM Caos**: hechos después, ver la sección "Aumentos de ARAM Caos".
- Sin probar en una partida real de ARAM (sí En Vivo en Chromium para las colas 450, 2400 y 1700, y la función
  contra OP.GG real).

## v1.0.2 (nov 2026): reproductor propio de clips + consejos + plan de partida

- **Reproductor de clips propio** (`renderer/reproductor.js`, `window.crearReproductor`; pedido de Kyo: el del
  navegador "se ve raro", no dejaba pasar al clip siguiente y el favorito estaba escondido). Lo usan la timeline
  y el visor (`clips.js`). Barra sobre el video: clip anterior · reproducir/pausa · siguiente · tiempo ·
  **Favorito** (botón con nombre; dorado relleno = guardado) · volumen (se recuerda, `localStorage`
  `clips.volumen` / `clips.mudo`) · velocidad (menú desde la 1.0.4; vuelve a 1× en cada clip) · pantalla completa
  (del reproductor entero). La barra de avance lleva una **marca dorada en el momento de la jugada** (`momento`).
  La barra se esconde a los 2,4 s reproduciendo sin mover el ratón. Clic en el video = pausa; doble clic = completa.
  - **Teclado** (sección Clips a la vista, sin estar escribiendo; sin animaciones): Espacio/K, ← → (5 s),
    Mayús + ← → (clip anterior/siguiente), F (favorito), M (silenciar).
  - El favorito salió de la fila de acciones (quedan Renombrar, Mostrar en la carpeta, Borrar): ahora vive solo
    en el reproductor y en la estrella de cada tarjeta. La estrella cambia al instante y luego se confirma.
  - El visor de clips sueltos también tiene anterior/siguiente (recorre la lista desde la que se abrió).
  - El filtro de arriba pasó de "★ Favoritos" a **"Solo favoritos"** (Kyo lo pulsaba creyendo que marcaba el clip).
  - Estilos `.rep*` al final de `style.css` (claro sobre oscuro en los dos temas, como todo lo que va sobre video).
  - Probado en Chromium con un video de ejemplo (reproducir, saltar, teclado, favorito, velocidad, visor).
    **Sin probar en Windows con clips reales** (H.264 por `sharkclip://`).
- Además entran en la 1.0.2 la **tarjeta de consejos** y el **plan de partida con IA** (secciones de abajo).

## Consejos en pantalla (nov 2026): la tarjeta que reacciona a la partida

Decisión de Kyo (27/11/2026) tras probar el coach por voz: "con audio no hace la diferencia; mejor un sistema de
notificaciones acorde a la partida, como los consejos de Overwatch al morir". **Reemplaza al coach de IA, que se quitó (ver más abajo).**
- **Qué es**: una tarjeta (`#consejo`, zona izquierda, x 16 y 560, 400 px; entra y sale por la izquierda) con
  "CONSEJO", el texto y, al morir, el retrato de quien te mató y debajo el consejo oficial contra ese campeón.
  Interruptor "Consejos" en Ajustes → Overlay (pieza `consejos`, encendida de fábrica) y movible en el editor.
- **Sin IA, sin coste, al instante**: `src/consejos.js` (`crearConsejos`, sin Electron, con prueba) son reglas sobre
  `allgamedata` + `game-state.js`. Todos los roles, solo en la Grieta. main.js lo llama cada segundo
  (`motorConsejos.procesar`) y manda `overlay:consejo`.
  - **Al morir** (sale siempre; dura lo que tardas en reaparecer, 9–16 s). Entre las reglas que aplican, la menos
    usada en la partida: `nivel` (quien te mató te lleva 2+ niveles), `numeros` (quedaban 2+ rivales vivos más
    que aliados), `repetido` (el mismo campeón por 3.ª vez), `objetivo` (moriste a < 75 s de un objetivo), `oro`
    (≥ 1200 sin gastar) y `torre`. Si no aplica ninguna: el consejo oficial contra ese campeón (uno distinto cada vez).
  - **En partida** (mínimo 45 s entre consejos, no en plena pelea, tope 16): torre de TU línea perdida o tirada
    (una vez cada una), inhibidor, 3.er dragón de cada equipo, Barón, ventaja numérica (3+ rivales muertos de
    más), oro acumulado (60 s pudiendo comprar), salir de base sin ward de control (soporte/jungla) y farmeo por
    debajo de tu referencia en los minutos 10 y 15. Tiempos y umbrales en `T`; los textos están en el mismo archivo.
- **Por rol** (pedido de Kyo, 29/11/2026, tras preguntar si los consejos estaban pensados para cada rol: no lo
  estaban, solo tres reglas miraban el rol). El hecho que se cuenta es el mismo; lo que conviene hacer sale de
  `segun(yo.position, { otro, TOP, JUNGLE, MIDDLE, BOTTOM, UTILITY })`. Sin rol (o un modo sin roles) vale `otro`,
  que conserva los textos originales de Kyo. **Top y Mid tienen texto propio** donde jugar una u otra línea cambia
  el consejo (niveles, desventaja, objetivo cerca, oro al morir, torre perdida y tirada, mismo rival 3 veces);
  comparten el de `otro` donde el consejo es de verdad el mismo (te mató una torre, oro acumulado, farmeo). Cambian: las seis reglas de muerte, torre de tu línea, 3.er dragón,
  ventaja numérica (jungla), oro acumulado y farmeo.
  - **Soporte**: la regla `nivel` pesa a partir de 3 niveles (`T.nivelesSoporte`; ir 1 o 2 por debajo es lo
    normal) y nunca le pide farmear.
  - **Jungla**: no tiene línea, así que antes no recibía nada de torres. Ahora: torre de su equipo que cae, una
    vez por línea ("por ahí el rival entra más fácil a tu jungla"), y la primera torre rival, una vez. Sigue sin
    haber nada de campamentos vivos, rutas ni ganks: la API local no da esos datos.
- **Consejos oficiales**: `enemytips` de Data Dragon (`championFull.json` es_MX, una vez por sesión, main.js
  `cargarConsejosCampeones`). 147 de 173 campeones los traen (los más nuevos no: Yone, Viego, Ambessa…).
- **Consejos por rival propios** (16/12/2026, `src/consejos-rivales.js`, con prueba): los 26 campeones sin
  consejo oficial tienen 3 cada uno, en un **archivo fijo**. Decisión de Kyo: nada de IA en cada partida para
  esto ("así lo hace Porofessor"). Se escribieron una vez a partir de la descripción oficial de las
  habilidades (Data Dragon 16.24) y Kyo los revisa; `completar()` los pone solo donde Riot no trae ninguno
  (si Riot publica los suyos, mandan los de Riot). **Si sale un campeón nuevo o un rework, se edita ese archivo.**
  Locke es posterior a lo que sabe el modelo que los escribió: sus consejos salen solo de la descripción de su kit.
- **Segunda pasada por rol** (16/12/2026, pedido de Kyo: "más distintivo para cada situación de rol"): ya no
  queda ninguna regla con texto compartido entre los cinco roles. Se sumaron variantes en "te mató una torre",
  torre perdida y tirada (ADC), inhibidor, 3.er dragón, Barón, ventaja numérica, oro acumulado, ward y farmeo.
  Nuevo: el **soporte** recibe a los minutos 10 y 15 el aviso de **visión** por debajo de la referencia (la
  métrica `vision` de "Tu rendimiento"), en lugar del de farmeo. La prueba comprueba que cada regla de muerte
  da un texto distinto a cada rol.
- **La IA se queda donde está** (Kyo, 16/12/2026): plan de partida y aumentos de ARAM Caos. Los consejos en
  partida siguen siendo reglas, sin IA.
- **Excepción aprobada por Kyo a "nunca campeones rivales"**: la tarjeta nombra a quien te mató y usa su nivel
  (lo enseña el marcador). No rastrea a nadie. 

## Plan de partida con IA (En Vivo, nov 2026) — paso 1

Decisión de Kyo (27/11/2026): la IA va donde hay tiempo para leer y datos que cruzar, antes de la partida.
- **Regla: la IA elige, no inventa.** `src/plan.js` (`armarPedido`, sin Electron, con prueba) arma las OPCIONES
  reales: runas (la de la ficha + las del enfrentamiento, sin repetir), botas (ficha, enfrentamiento y build
  adaptada) y situacionales (4.º–6.º de OP.GG con winrate + lo que sugiere `build-adaptada.js`). `validarPlan`
  descarta cualquier objeto o página que no esté en esas opciones (la Edge Function ya lo filtra antes).
- **Edge Function `plan-partida`** ("Verify JWT" ENCENDIDO, solo cuentas vinculadas): le suma **tu estilo**,
  calculado en el servidor con `matches` + `match_participants` de 30 días (normales y ranked de la Grieta, sin
  remakes): en el rol y con el campeón → partidas, WR, KDA, CS/min, visión/min, KP, parte del daño y wards de
  control (`extra_stats`), con la referencia de la división de arriba (`elo_referencias_promedio`). Modelo
  **Claude Sonnet 5.5** (`claude-sonnet-5-5`, `thinking: adaptive`, `effort: medium`, salida JSON con esquema,
  system prompt en caché). Devuelve línea / equipo / evita, runas, botas, hasta 3 situacionales en orden y una alternativa.
- **Gasto**: reutiliza la tabla `coach_uso` y `coach_registrar_uso`. Límites `IA_LIMITE_MES_USD` (50, todo el
  grupo) y `IA_LIMITE_DIA_USD` (3 por persona), subidos por Kyo el 27/11/2026 (antes 15 y 0.75). Coste estimado con `PRECIO` (≈ US$ 0.02 por plan, sin medir en real).
- **Solo con sesión de Discord y cuenta de LoL vinculada**: la función lo exige y `cardPlan` no dibuja la
  tarjeta sin eso (`iaDisponible`); En Vivo queda como siempre, con las tarjetas de OP.GG.
- **App**: `meta.pedirPlan` (IPC `meta:plan`) → tarjeta **"Plan de partida · IA"** en En Vivo (`cardPlan` en
  `renderer/envivo.js`), la primera al fijar campeón. Se genera **con el botón**; el interruptor de la tarjeta
  ("Generarlo solo al fijar campeón", `ajustes.json` → `plan.auto`, apagado de fábrica) lo pide solo y una vez
  más cuando ya eligieron los 5 rivales. Botones "Importar runas del plan" y "Importar build del plan" (bloque
  "Plan de partida" arriba del set): **nada se importa solo**. El pie muestra con cuántas partidas se calculó
  tu estilo, el coste de ese plan y el gasto del mes.
- **Sin probar con la API real** (sí con Claude y Supabase simulados, y la tarjeta en Chromium).
- **Siguientes pasos**: (2) el consejo por rival se hizo sin IA, como archivo fijo (ver "Consejos por rival
  propios"); (3) sin empezar y sin fecha: mejorar el estilo con la línea de
  tiempo de Riot (dónde y cuándo mueres, diferencias de oro/CS al 10 y 15) y un resumen por campeón que no se
  borre a los 30 días.

## Coach de IA por voz: probado y descartado (nov 2026)

Se construyó y se probó en partida un coach de macro con la API de Claude (filtro Haiku 5.5 + Sonnet 5.5, voz de
Windows, Edge Function `coach`, bitácora de la partida, Ctrl + F9 / F10). **Kyo lo descartó el 27/11/2026**: con
audio "no hace la diferencia" y a la larga molesta; los consejos sonaban a notificaciones porque la API local no
dice dónde estás, las oleadas ni los campamentos. Lo reemplaza la tarjeta de consejos de arriba (reglas, sin IA).
- Se quitó de la app y del repo: `coach.js`, `coach-cerebro.js`, `voz.js`, la pestaña Ajustes → Coach, los atajos
  y `supabase/functions/coach` (también borrada en Supabase). El código queda en el historial de git (rama
  `claude/festive-thompson-fxlnal`, commits "Coach de macro por voz" y "Coach v2").
- Queda en la base la tabla `coach_uso` con su función `coach_registrar_uso` (migración `20261120000000_coach.sql`,
  contadores de gasto por persona y día): ahora la usa `plan-partida` como tope de gasto. El secreto `ANTHROPIC_API_KEY` sigue en los Secrets de Edge Functions.
- Aprendido, por si se retoma: política de Riot revisada el 20/11/2026 (no aprueban "apps that dictate player
  decisions" ni que "draw conclusions for you during gameplay"; analizar después de jugar sí); coste real medido
  ≈ US$ 0.04 por partida; sin razonamiento Sonnet recitaba la guía y leyó "2 min 53 s" como "53 segundos".

## Estilo visual del overlay (acordado con Alex — tableros "Overlay — estilo
visual" y "Overlay — estructuras" del canvas)

- TODO el estilo de sharktracker.lol: paleta (#030812, paneles rgba(8,18,29,.9),
  borde #16324a, acento #00e5c7, dorado #facc15), Rajdhani para tiempos/etiquetas
  (etiquetas en MAYÚSCULAS) e Inter para texto.
- **Regla de color única: lo hace o lo tiene tu equipo → azul #4c9dff; el enemigo →
  rojo #ff5f6d** (colores relativos de LoL). Objetivos con su color propio (dragón
  por elemento), Alma en dorado (desde v0.7 sin brillo, solo el borde).
- Íconos: SVG propios (mismo set que assets/lol-icons.js de la web), sin imágenes
  externas. Fichas de campeón **variante B**: cuadrado redondeado con borde del
  equipo y retrato de DDragon (respaldo: iniciales).
- Animación: **solo entrada y salida** (250 ms, opacidad + posición), una vez por
  aviso. Nada en bucle. Urgencia (últimos 10 s) solo cambia el color.

## Plan del overlay "En partida" (acordado con Alex)

1. ✅ Ventana del overlay + Barón/Ancestral + anuncios de objetivos + toasts de
   dragón/alma, Vacuolarvas (x de 3, una sola aparición a las 8:00) y Heraldo.
   Probado en partida real. Atakhan ya no existe en el juego (quitado). **Barón aparece a
   las 20:00** (visto en partida real).
   ✅ Estructuras: toast de torre/inhibidor destruido (qué nivel y carril) y aviso
   1:00 antes de que reaparezca un inhibidor (5:00 tras caer).
2. ✅ Diferencia de oro **solo con Tab pulsado**:
   `uiohook-napi` en el proceso main escucha SOLO la tecla Tab mientras hay partida.
   Oro = suma de `items[].price × count` (lo visible en el Tab). Fila i = i-ésimo
   aliado vs i-ésimo enemigo (orden de `allPlayers`). La flecha **apunta al jugador
   con más oro** ("◀ 425" = el de la izquierda, "425 ▶" = el de la derecha) y el color dice de quién es: azul tu equipo, rojo el rival. Filas a y = 352/428/501/577/653 (1920×1080),
   medidas sobre una captura real del Tab.
   En el Tab el **lado azul va siempre a la izquierda** y el rojo a la derecha
   (confirmado por Alex): si juegas en rojo, la flecha se invierte (sigue apuntando a
   la columna que va por delante); el color sigue siendo azul = tu equipo.
   **Verificado en partida real: `items[].price` NO es el coste total** (solo el último
   paso de la receta). Se usa `gold.total` de DDragon `item.json` (main.js `cargarPrecios`,
   `estadoPartida.setPrecios`); `price` queda solo de respaldo.
3. ✅ "Tu rendimiento" **contra la división de
   ARRIBA de la tuya** (Oro → Platino; Diamante y Master+ → Master+; sin rango → Oro),
   por rol. **Siempre a la vista desde que empieza la partida**, arriba a la derecha
   (y = 72, encima de los avisos; como en el mockup). Oro/min, CS/min, visión/min y KP;
   azul ▲ = por encima de la referencia, rojo ▼ = por debajo. Antes del minuto 5 no se
   colorea (los números por minuto saltan mucho al principio).
   - Datos propios (no OP.GG): Edge Function `referencias-elo` (cron cada 10 min, ≤ 11
     llamadas a Riot por corrida). Key **personal** (100 peticiones / 2 min) compartida
     con la web, que con 7 jugadores gasta ~33 cada 2 min: el recolector empieza 30 s
     tarde, pide de a una cada 1.5 s y se corta si la key pasa del 60 % (lo lee de las
     cabeceras de Riot) o si hay 429. Responde 202 y trabaja en segundo plano
     (EdgeRuntime.waitUntil; el log sale en Logs de la Function). Toma 2 jugadores al azar de una
     división de LAN (rota Bronce…Master+), baja sus partidas de SoloQ y suma los 10
     jugadores en `elo_referencias` (sumas por división + rol + día, sin guardar partidas).
   - **Rotación de 14 días** (≈ un parche): la vista `elo_referencias_promedio` solo mira
     los últimos 14 días y `limpiar_referencias_elo()` borra lo demás cada madrugada.
   - Oro/min en partida = valor de objetos + oro sin gastar (el juego no da el oro
     ganado): sale algo por debajo del `goldEarned` real. Con < 30 muestras en ese
     rol/división (o sin sesión) se ven tus números sin comparar, con el aviso arriba.
   - Lógica en `rendimiento.js`; `auth.getReferencia()` lee rango (rank_latest), rol
     principal y promedios al empezar la partida.
4. ✅ Ajustes → Overlay (pestañas Cuenta / Overlay en Ajustes):
   - Interruptores reales: diferencia de oro, Barón/Ancestral, anuncios de objetivos,
     avisos de lo que pasó (toasts), Tu rendimiento y Tu build (Ctrl + X). Se aplican al instante (IPC
     `overlay:config`), también en partida. ("Timers de campamentos" se quitó: descartado.)
   - "Reposicionar elementos" abre una **ventana aparte** (`editor/`) que emula la
     pantalla del juego: esquema del HUD de LoL (siluetas propias, sin imágenes de Riot)
     o una captura propia de fondo (se copia a userData, solo en este PC). Reutiliza
     overlay.css/icons.js/overlay.js con datos de ejemplo (editor-puente.js imita
     window.overlay). Se arrastran Barón, Ancestral, Tu rendimiento y la columna de
     avisos; flechas = 1 px (Shift 10 px); "Ver Tab" muestra la silueta del marcador
     con el oro (que no se mueve). Guardar / Restablecer / Cancelar (Esc).
   - Todo en `userData/overlay.json` (overlay-config.js), posiciones en 1920×1080
     (esquina superior izquierda de cada pieza).

## Pantalla de carga (acordado con Alex)

✅ Validado en normales reales (la herramienta de práctica y algunas partidas contra bots
no salen en el "espectador" de Riot).
- Detección: el proceso `League of Legends.exe` abierto (tasklist) y la partida sin
  empezar = pantalla de carga. **Ojo: la API local YA responde durante la carga, y hasta
  el reloj avanza** (visto en dos pruebas reales), así que "en partida" = existe el evento
  **`GameStart`** en `/eventdata` (o más de 3 min de reloj, por si faltara el evento). Tras una partida, el juego abierto no cuenta como
  carga hasta que el proceso se cierra (`partidaTerminada`).
- Datos: Edge Function `pantalla-carga` (**"Verify JWT" ENCENDIDO**: exige sesión de
  Discord y cuenta de LoL vinculada; la key de Riot vive allí). 1 petición al espectador
  (los 10 jugadores) + liga por jugador (rango, LP, V/D, racha) + maestrías de Riot (lista
  completa, 1 petición por jugador) para la etiqueta de su relación con el campeón. Los de SharkTracker
  salen de la base (0 peticiones de rango; la maestría de Riot solo si la base no basta para decidir).
  - **Etiquetas de main** (oct 2026, a pedido de Alex: el top 3 por puntos no dice quién es main hoy,
  porque los puntos son de toda la vida). Se calculan en la Edge Function y viajan como `relacion`
  (`main` queda como booleano para versiones viejas de la app). Constantes arriba de `pantalla-carga/index.ts`:
  `MAESTRIA_TOP` 10, `MAESTRIA_PUNTOS_NUEVO` 2000, `DIAS_RECIENTE` 30, `PARTIDAS_MAIN` 5, `COLAS_MAIN`.
  - Jugadores de fuera (`relacionRiot`, lista completa de `champion-masteries/by-puuid`, con puntos y
    `lastPlayTime`; la maestría no dice la cola ni cuántas partidas): sin el campeón en la lista →
    **Primera vez**; menos de 2.000 puntos → **Nuevo con el campeón**; en su top 10 y jugado en los últimos
    30 días → **Jugando su Main**; en su top 10 pero hace más de 30 días → **Volviendo a su main**; si no →
    **Fuera de su main**.
  - SharkTracker (`relacionST`): 5+ partidas del último mes con ese campeón en normales/ranked/Clash
    (`match_participants`, sin ARAM) → **Jugando su Main**; si no y está en su top 3 (`player_masteries`)
    → **Volviendo a su main**; si no, se pide la lista de Riot y vale la regla de arriba (sin lista, sin etiqueta).
  - La caché `carga_rangos` guarda la lista compacta `maestrias: [[campeón, puntos, última partida]]`
    (los datos viejos, con `maestria`, se ignoran solos y se vuelven a pedir). Misma cantidad de peticiones
    que antes, y siempre bajo el cupo del 60 %.
Ojo: en league-v4 la división viene en el campo **`rank`** (no `division`).
- Cupo (la key es la personal, compartida con la web): lo esencial hasta el 85 % de la
  ventana de 2 min, la maestría solo por debajo del 60 %; rivales primero. Lo que falte
  queda "Rango pendiente…" y la app reintenta cada 15 s (hasta 5 min). Caché: panel por
  partida 10 min (`carga_partidas`, con "bloqueo" para que en una premade se arme una sola
  vez) y rango por jugador 30 min (`carga_rangos`); limpieza cada hora.
- Winrate con ese campeón concreto y "Autorrelleno" (del mockup) NO: costarían ~200
  peticiones o necesitan la selección de campeones (LCU). Se muestra el winrate de la temporada.
- Overlay: panel `#carga` arriba a la derecha (x 1500, y 60; 400 px). Tapa la última
  columna de cartas **a propósito**: Alex prefirió mantener el panel grande y ocultarlo
  con un atajo antes que una columna angosta. **Ctrl + X** (durante la carga) lo muestra u
  oculta; la decisión se guarda (`visible.carga`) y oculto queda una pastilla mini
  "Ctrl + X: rangos". El atajo usa el mismo uiohook-napi que Tab (encendido en carga y
  partida; solo mira Tab y Ctrl+X). También hay interruptor en Ajustes → Overlay.
  Medidas de la pantalla de carga real a 1920×1080 (esquema del editor): cartas de x 233
  a 1671 (5 por fila, 254 px + 42), filas en y 68–528 y 591–1051. Movible en el editor
  ("Ver pantalla de carga"). Interruptores en Ajustes → Overlay (rango/winrate de cada
  equipo y etiquetas). "Counters del rival" se quitó en la v0.9.8: ya lo cubre En Vivo ("Le ganan a
  {rival}" en los picks y la guía "Contra {rival}").

## Mi Perfil (mockup "La cara de la app" + su estado "sin conexión")

✅ Validado con datos reales.
- `perfil.js` (main) lee con tu sesión (RLS: lectura pública) players, rank_latest,
  rank_snapshots (SoloQ, 30 días), player_masteries y matches + match_participants
  (150 más recientes; la base guarda 30 días). Íconos y nombres en español de DDragon
  (summoner.json, runesReforged.json, champion.json; una vez por sesión).
- **El radar sigue la pestaña de cola** (la comparte con el historial: cambiar una cambia
  las dos). SoloQ/Flex/Normal/Partida Rápida se comparan con la división de arriba; ARAM y
  Arena, sin comparar. (`rendimientoPorCola`.)
- Cálculos en `perfil-calculos.js` (se prueba en Node): radar de las últimas 20 partidas con
  los 4 ejes de "Tu rendimiento" (CS/min, oro/min, visión/min, KP) contra la división de
  arriba de tu rol (`auth.getReferencia`, ≥ 30 muestras); KDA, daño/min y WR aparte.
  Etiquetas (últimas 30 SoloQ, sin remakes): buena/mala racha (3+), Tilteado (misma idea
  que la web), mejor en lado azul/rojo (4+ por lado, 10+ pts), amante (5+ con un campeón),
  bueno/malo con (4+ partidas, ≥ 60 % / ≤ 40 %). Historial de elo = elo_score de
  rank_snapshots. Historial por cola: SoloQ, Flex, Normal, Partida Rápida, ARAM, Arena
  (últimas 10; remake < 5 min; LP y Égida de extra_stats).
- "Sin conexión": copia en `userData/perfil.json`; si falla SharkTracker se ve tu identidad
  y último rango guardado + el aviso del mockup con "Reintentar conexión". Se recarga al
  iniciar sesión y al volver a Mi Perfil (si pasaron 2+ min), o con "Actualizar".
- El panel de prueba "Comprobar ahora" pasó a Ajustes → Cuenta ("Diagnóstico").
- "Nivel" del mockup no está (la base no lo guarda); "Autorrelleno" tampoco (LCU).

Decisiones:
- **"Tu build"** y **Meta**: hechos con el MCP de OP.GG (ver "Meta" y "Build adaptada y build en partida").
- **Timers de campamentos: descartados** (Kyo, oct 2026). Habría que leer el minimapa por captura
  de pantalla (la API local no da campamentos) y costaría rendimiento; no se hacen.

## v1.0 (oct 2026): invitación a los clips, registro de errores y pruebas automáticas

- **Invitación a los clips** (`#invitacion-clips` en Mi Perfil, arriba a la derecha): sale mientras los clips
  estén apagados y `clips.invitacion` (ajustes.json) siga en `true`. **Activar** lleva a Ajustes → Clips y
  enciende el interruptor (ahí se ve la descarga de FFmpeg); **No volver a mostrar** guarda `invitacion: false`.
  Regla de Kyo: **nada de ventanas emergentes en partida ni en la pantalla de carga**; lo que pida una decisión
  va dentro de la app.
- **Registro de errores** (`src/registro.js`, se prueba en Node): `userData/registro-app.txt`. main.js anota
  `uncaughtException`, `unhandledRejection`, todo `console.error` del proceso main, los errores de consola de
  cada ventana (app = `ventana`, `overlay`, `editor`; evento `console-message`), ventanas o procesos que se
  cierran de golpe, y una línea al abrir (versión y Windows). El mismo error seguido (mismo origen y primera
  línea, < 1 min) se cuenta en vez de repetirse; el archivo se recorta solo (máx. 512 KB). Ajustes → Cuenta →
  Diagnóstico → **"Abrir registro"** (IPC `registro:abrir`). Los clips siguen con su `clips/registro.txt`.
- **Pruebas automáticas** (`app/test/*.test.js`, `node:test`, sin dependencias): `npm test` en `app/`. Cubren
  habilidades, rendimiento, siguiente compra, avisos, Mi Perfil, registro, ajustes, jugadas y agenda de los
  clips, argumentos de audio de FFmpeg y el cerebro del overlay. `test/electron-falso.js` reemplaza a
  `electron` para los módulos que lo importan. Corren en cada PR que toque `app/` (workflow **"App: pruebas"**)
  y antes de armar el instalador en "App: publicar versión" (si fallan, no se publica). **Al cambiar un
  módulo que "se prueba en Node", actualizar o agregar su prueba.**
- `app/GUIA.md` (guía de los amigos) actualizada con la timeline, el tema claro, la invitación y el registro.

## Tema claro (v0.9.8, pedido de Kyo)

- Ajustes → Apariencia → Tema: Oscuro (de fábrica) / Claro. `ajustes.json` → `tema` (`TEMAS` en
  ajustes-app.js). app.js pone `data-tema="claro"` en `<html>`; main.js pasa el tema en la dirección
  (`?tema=claro`, para pintarlo desde el principio) y usa su fondo como `backgroundColor` de la ventana.
- **Solo variables**: el bloque «Tema claro» al final de `renderer/style.css` redefine la paleta en
  `:root[data-tema="claro"]`. Para eso los colores sueltos pasaron a variables nuevas en el primer `:root`
  (`--campo`, `--panel-3`, `--sobre-acento`, `--fondo-main`, `--card-a/b`, `--destacado-a/b`, `--pila-1/2`,
  `--texto-chip/gris/azul/rojo/oro/oro-suave/discord`) y los bordes/realces usan `rgba(var(--linea-rgb), a)`;
  los tintes del acento, `color-mix(in srgb, var(--acento) N%, transparent)`. **Al agregar CSS nuevo: nada de
  hex sueltos ni `rgba(120,220,210,…)`; usar estas variables** para que funcione en los dos temas.
- **Acento en claro**: cada acento tiene su tono oscurecido (`ACENTOS` en app.js, 4.º valor; contraste ≥ 4.5
  sobre blanco) y `--acento-claro` se vuelve más oscuro. Texto sobre el acento = blanco (`--sobre-acento`).
- Lo que va sobre imágenes o el video (cartas de la carga, portadas y controles de la galería, "Siguiente
  clip") sigue en claro sobre oscuro en los dos temas. Logo del login: `img/logotipo-vertical-claro.svg`.
- El **overlay en partida y el editor siguen siempre en oscuro**. "Versiones temáticas" sigue en Próximamente.

## v0.8.1: auditoría visual de la app (accesibilidad y pulido)
- Paleta en el `:root` de `renderer/style.css` (`--fondo`, `--panel`, `--texto`, `--texto-tenue`, `--texto-apagado`, `--texto-mudo`, `--verde`, `--en-vivo`, `--dorado`, `--rojo-suave`, `--salmon`, `--lila`, `--azul`, `--rojo`, `--discord`, además de `--acento`). En el CSS se usa `var(--…)`; los hex sueltos que quedan son tonos únicos. `editor.css` usa las variables del overlay más `--ed-*`.
- Texto mínimo 12 px en la app (11 px solo en etiquetas en MAYÚSCULAS); en el overlay, mínimo 11 px (se agranda con la escala de Apariencia).
- Menú lateral = `<nav>` con `<button class="navitem">` y `aria-current="page"` (se usa con Tab + Enter).
- `prefers-reduced-motion`: todo lo que late en bucle da una sola pasada.
- Íconos (`icono()` en meta.js, envivo.js y perfil.js) con `loading="lazy"`.
- Nada de guiones largos (—) en los textos; se usa `:`, `·` o una coma. "—" solo como valor vacío en números.
- **Movimiento** (sección final de style.css, criterio Emil Kowalski): curvas `--ease-out` / `--ease-in-out`; todo < 300 ms salvo el acento.
  - Botones: hover 150 ms y `scale: .97` al presionar (`:where(button)`, sin especificidad). Interruptores: la bolita se desliza con `transform`.
  - Menú lateral y pestañas de Ajustes: un indicador (`.nav-indicador` / `.stab-indicador`, creado en app.js) se desliza al activo; el contenido cambia al instante.
  - `--acento` registrado con `@property`: se funde 300 ms al cambiarlo.
  - En Vivo: `cascada()` hace entrar las tarjetas en cascada (al entrar a selección, fijar campeón o empezar la carga) y sigue donde iba si la vista se repinta; los botones de importar cambian de texto dentro del propio botón.
  - Chip de estado con fundido al cambiar; chips que aparecen con `scale(.95)`; avisos que suben 4 px.
  - Con reducir movimiento: sin desplazamientos, solo fundidos.
  - No se animan: el contenido al cambiar de sección, las filas de la tier list, los relojes ni nada del teclado.

## Key de Riot y PUUID

Riot cifra los PUUID **por key**: al pasar de la key de desarrollo a la personal
(30/09/2026) los guardados en `players.puuid` dejaron de valer (Riot responde **400**).
`sync-riot-data` lo cura solo: si la liga responde 400 con un PUUID guardado, lo vuelve a
sacar con el Riot ID (account-v1) y lo guarda. Las demás Functions leen `players.puuid`, así
que se arreglan en cuanto corre (cada minuto). Si algún día se cambia la key, pasa lo mismo.

## Pendiente fuera de la app

- ✅ Dominio `sharktracker.lol` (GitHub Pages, HTTPS) activo; Site URL de Supabase y
  SQL de Discord aplicados. `kyosharkcode.github.io` ya se quitó del CORS de las Edge Functions (v0.2.0).
- ✅ Electron actualizado a la v44.

## Estilo de comunicación de Alex

- Español (LatAm), directa, respuestas concisas.
- Prefiere que se le den decisiones tomadas con su razonamiento breve, no
  listas de opciones genéricas.
- Sabe desarrollo web pero es su primera app de escritorio — explica términos
  nuevos (terminal, IPC, etc.) sin asumir que los conoce, pero sin ser
  condescendiente.
