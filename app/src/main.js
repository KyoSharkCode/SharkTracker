const { app, BrowserWindow, ipcMain, screen, dialog, Tray, Menu, protocol, shell } = require('electron');
const path = require('path');
const os = require('os');
const https = require('https');
const { execFile } = require('child_process');
const cfg = require('./config');
const auth = require('./auth');
const { crearEstadoPartida } = require('./game-state');
const { siguienteCompra } = require('./build-adaptada');
const { siguienteHabilidad } = require('./habilidades');
const ajustesOverlay = require('./overlay-config');
const ajustesApp = require('./ajustes-app');
const clips = require('./clips');
const { crearDetector } = require('./clips-eventos');
const { crearRegistro } = require('./registro');
const { crearConsejos } = require('./consejos');

// ── Registro de errores (userData/registro-app.txt; Ajustes → Cuenta → Diagnóstico) ──
// Lo que falla en el proceso main, en la ventana, en el overlay o en el editor queda anotado.
const registro = crearRegistro({ dir: () => app.getPath('userData') });
process.on('uncaughtException', (e) => registro.anotar('main', e));
process.on('unhandledRejection', (e) => registro.anotar('main', e));
const consolaError = console.error.bind(console);
console.error = (...partes) => {
  consolaError(...partes);
  registro.anotar('main', partes.map((p) => (p instanceof Error ? p.stack || p.message : typeof p === 'string' ? p : JSON.stringify(p))).join(' '));
};
// Errores de las ventanas (la app, el overlay, el editor): llegan como mensajes de consola.
const origenVentana = (wc) => (/\/overlay\//.test(wc.getURL()) ? 'overlay' : /\/editor\//.test(wc.getURL()) ? 'editor' : 'ventana');
app.on('web-contents-created', (_e, wc) => {
  wc.on('console-message', (ev, nivelViejo, mensajeViejo, lineaVieja, origenViejo) => {
    const nivel = ev?.level ?? nivelViejo;
    if (nivel !== 'error' && nivel !== 3) return;
    const linea = ev?.lineNumber ?? lineaVieja;
    const archivo = String(ev?.sourceId ?? origenViejo ?? '').split('/').pop();
    registro.anotar(origenVentana(wc), ev?.message ?? mensajeViejo, archivo ? `${archivo}:${linea}` : '');
  });
  wc.on('render-process-gone', (_ev, d) => { if (d.reason !== 'clean-exit') registro.anotar(origenVentana(wc), `La ventana se cerró de golpe (${d.reason}, código ${d.exitCode})`); });
});
app.on('child-process-gone', (_e, d) => { if (d.reason !== 'clean-exit') registro.anotar('main', `Proceso ${d.type} cerrado de golpe (${d.reason})`, d.name ?? ''); });

// La Live Client Data API de League usa un certificado autofirmado local,
// así que hay que decirle a Node que no lo rechace (127.0.0.1:2999, nunca sale de tu PC).
const liveClientAgent = new https.Agent({ rejectUnauthorized: false });

let mainWindow;
let pendingDeepLink = null; // enlace que llegó antes de que la ventana estuviera lista

// sharkclip:// = los clips y sus miniaturas para la galería (ver clips.servir).
// Tiene que registrarse antes de que la app esté lista.
protocol.registerSchemesAsPrivileged([{ scheme: 'sharkclip', privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true } }]);

// Nombre e identificador de la app en Windows (barra de tareas, notificaciones).
app.setName('SharkTracker');
if (process.platform === 'win32') app.setAppUserModelId('lol.sharktracker.app');

// ── Enlace sharktracker:// (vuelta del login de Discord) ──
// Windows abre el enlace lanzando OTRA copia de la app. Con el candado de
// instancia única, esa segunda copia se cierra y le pasa el enlace a la que
// ya está abierta (evento 'second-instance').
if (process.defaultApp) {
  // Modo desarrollo (npm start): hay que decirle a Windows cómo relanzar "electron ."
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient(cfg.PROTOCOL, process.execPath, [path.resolve(process.argv[1])]);
  }
} else {
  app.setAsDefaultProtocolClient(cfg.PROTOCOL);
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    const link = findDeepLink(argv);
    if (link) handleDeepLink(link);
    focusWindow();
  });
  // macOS entrega el enlace con este evento.
  app.on('open-url', (event, url) => {
    event.preventDefault();
    handleDeepLink(url);
  });

  app.whenReady().then(() => {
    registro.info(`SharkTracker ${app.getVersion()} abierto · Windows ${os.release()}`);
    protocol.handle('sharkclip', (req) => clips.servir(req));
    createWindow();
    aplicarVentana(ajustesApp.leer());
    iniciarActualizaciones();
    auth.onChange(() => sendAuthState());
    // En Windows, si la app estaba cerrada, el enlace llega en los argumentos.
    const link = findDeepLink(process.argv);
    if (link) handleDeepLink(link);
    startGameWatcher();
    let clienteAbierto = null;
    lcu.iniciar((estado) => {
      // Se recuerda la última selección (campeón y rol) para la build en partida.
      if (estado?.fase === 'ChampSelect' && estado.yo?.campeon) ultimaSeleccion = estado;
      mainWindow?.webContents.send('envivo:estado', estado);
      // Al abrir o cerrar el cliente de League cambia la cuenta en uso (o aparece una por vincular).
      if (!!estado?.conectado !== clienteAbierto) {
        clienteAbierto = !!estado?.conectado;
        sendAuthState();
      }
    });
  });
}

function findDeepLink(argv) {
  return (argv ?? []).find((arg) => typeof arg === 'string' && arg.startsWith(`${cfg.PROTOCOL}://`)) ?? null;
}

async function handleDeepLink(url) {
  if (!mainWindow || mainWindow.webContents.isLoading()) {
    pendingDeepLink = url;
    return;
  }
  if (!url.startsWith(cfg.AUTH_REDIRECT)) return;
  try {
    await auth.handleCallback(url);
    await sendAuthState();
  } catch (e) {
    mainWindow.webContents.send('auth:error', e.message ?? String(e));
  }
  focusWindow();
}

function focusWindow() {
  if (!mainWindow) return;
  if (!mainWindow.isVisible()) mainWindow.show();
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
}

// ── Ajustes → Apariencia → Ventana ──
// - Siempre encima: la ventana de la app queda por encima de las demás.
// - Bandeja: al cerrar con × la app se queda junto al reloj (los avisos siguen
//   llegando); "Salir" en el menú del ícono la cierra de verdad.
// - Al iniciar Windows: se abre sola (y si usas la bandeja, empieza escondida ahí).
const ARG_AL_INICIAR = '--al-iniciar';
let tray = null;
let saliendo = false; // true = cerrar de verdad (Salir, actualizar, apagar)
app.on('before-quit', () => { saliendo = true; });

function crearBandeja() {
  if (tray) return;
  tray = new Tray(path.join(__dirname, 'assets', 'icon.png'));
  tray.setToolTip('SharkTracker');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir SharkTracker', click: () => focusWindow() },
    { type: 'separator' },
    { label: 'Salir', click: () => { saliendo = true; app.quit(); } },
  ]));
  tray.on('click', () => focusWindow());
}

function aplicarVentana(ajustes) {
  const v = ajustes.ventana;
  mainWindow?.setAlwaysOnTop(v.siempreEncima);
  if (v.bandeja) crearBandeja();
  else { tray?.destroy(); tray = null; }
  // Solo en la app instalada (con npm start registraría Electron, no SharkTracker).
  if (app.isPackaged && process.platform === 'win32') {
    app.setLoginItemSettings({ openAtLogin: v.alIniciar, args: [ARG_AL_INICIAR] });
  }
}

ipcMain.handle('ajustes:get', () => ajustesApp.leer());
ipcMain.handle('ajustes:set', (_e, cambios) => {
  const antes = ajustesApp.leer().clips;
  const ajustes = ajustesApp.guardar(cambios);
  aplicarVentana(ajustes);
  if (cambios?.clips) aplicarClips(antes, ajustes.clips);
  mainWindow?.webContents.send('ajustes:changed', ajustes);
  return ajustes;
});

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 720,
    minWidth: 960,
    minHeight: 600,
    frame: false, // dibujamos nuestra propia barra de título, como en el mockup
    title: 'SharkTracker',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    backgroundColor: ajustesApp.leer().tema === 'claro' ? '#EEF4F5' : '#03111A',
    // Abierta por Windows al iniciar sesión y con la bandeja activada: empieza escondida.
    show: !(process.argv.includes(ARG_AL_INICIAR) && ajustesApp.leer().ventana.bandeja),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  // El tema va en la dirección para pintarlo desde el primer instante (sin destello oscuro).
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'), { query: { tema: ajustesApp.leer().tema } });
  // Con la bandeja activada, la × solo esconde la ventana.
  mainWindow.on('close', (e) => {
    if (!saliendo && tray && ajustesApp.leer().ventana.bandeja) {
      e.preventDefault();
      mainWindow.hide();
    }
  });
  // Al cerrar la ventana principal se cierra también el overlay (si no, la app seguiría viva).
  mainWindow.on('closed', () => {
    mainWindow = null;
    overlayWindow?.destroy();
    overlayWindow = null;
    editorWindow?.destroy();
    editorWindow = null;
  });
  mainWindow.webContents.on('did-finish-load', () => {
    if (pendingDeepLink) {
      const link = pendingDeepLink;
      pendingDeepLink = null;
      handleDeepLink(link);
    }
  });
}

// --- Versión y actualizaciones automáticas ---
// La versión sale de package.json. Las actualizaciones llegan desde GitHub
// Releases (electron-updater): al abrir la app y cada 4 h se busca una versión
// nueva, se descarga sola y se instala al cerrar la app (o al pulsar
// "Reiniciar y actualizar" en Ajustes → Cuenta). Con `npm start` no se busca nada.
ipcMain.handle('app:version', () => app.getVersion());
// Ajustes → Cuenta → Diagnóstico: abre el registro de errores (lo crea si todavía no hay nada).
ipcMain.handle('registro:abrir', async () => {
  if (!registro.leer()) registro.info('Registro de errores de SharkTracker: todavía no hubo ningún error.');
  return (await shell.openPath(registro.ruta())) === '';
});
let estadoActualizacion = { estado: app.isPackaged ? 'buscando' : 'desarrollo' };
function avisarActualizacion(estado) {
  estadoActualizacion = estado;
  mainWindow?.webContents.send('update:estado', estado);
}
function iniciarActualizaciones() {
  if (!app.isPackaged) return;
  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('checking-for-update', () => avisarActualizacion({ estado: 'buscando' }));
  autoUpdater.on('update-not-available', () => avisarActualizacion({ estado: 'al_dia' }));
  autoUpdater.on('update-available', (info) => avisarActualizacion({ estado: 'descargando', version: info.version, porcentaje: 0 }));
  autoUpdater.on('download-progress', (p) => avisarActualizacion({ ...estadoActualizacion, estado: 'descargando', porcentaje: Math.round(p.percent) }));
  autoUpdater.on('update-downloaded', (info) => avisarActualizacion({ estado: 'lista', version: info.version }));
  autoUpdater.on('error', () => avisarActualizacion({ estado: 'error' }));
  const buscar = () => autoUpdater.checkForUpdates().catch(() => avisarActualizacion({ estado: 'error' }));
  buscar();
  setInterval(buscar, 4 * 3600 * 1000);
  // Botón "Buscar actualizaciones" (Ajustes → Cuenta): no hace falta cerrar y abrir la app.
  // Si ya está buscando, descargando o lista, no se vuelve a pedir.
  ipcMain.handle('update:buscar', () => {
    if (!['buscando', 'descargando', 'lista'].includes(estadoActualizacion.estado)) buscar();
    return estadoActualizacion;
  });
  ipcMain.on('update:instalar', () => { saliendo = true; autoUpdater.quitAndInstall(); });
}
ipcMain.handle('update:estado', () => estadoActualizacion);

// --- Controles de la barra de título propia (–  □  ×) ---
ipcMain.on('window:minimize', () => mainWindow?.minimize());
ipcMain.on('window:maximize', () => {
  if (!mainWindow) return;
  mainWindow.isMaximized() ? mainWindow.unmaximize() : mainWindow.maximize();
});
ipcMain.on('window:close', () => mainWindow?.close());

// --- Sesión de Discord ---
async function sendAuthState() {
  if (!mainWindow) return;
  try {
    mainWindow.webContents.send('auth:changed', await auth.getState());
  } catch (e) {
    mainWindow.webContents.send('auth:error', e.message ?? String(e));
  }
}
ipcMain.handle('auth:getState', () => auth.getState());
ipcMain.handle('auth:signIn', async () => {
  try {
    await auth.signIn();
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message ?? String(e) };
  }
});
ipcMain.handle('auth:signOut', async () => {
  await auth.signOut();
  return auth.getState();
});
ipcMain.handle('auth:vincular', () => auth.vincularCuentaAbierta().catch((e) => ({ estado: 'error', mensaje: e.message ?? null })));
ipcMain.handle('auth:elegirCuenta', async (_e, id) => {
  await auth.elegirCuenta(id);
  return auth.getState();
});

// --- Live Client Data API ---
// Pide una ruta de la API local de League. Si no hay partida, el puerto 2999
// no responde: eso es lo normal fuera de partida, no un error.
function liveClientGet(route, timeout = 1500) {
  return new Promise((resolve) => {
    const req = https.get(
      `https://127.0.0.1:2999/liveclientdata/${route}`,
      { agent: liveClientAgent, timeout },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          try {
            resolve({ inGame: res.statusCode === 200, data: JSON.parse(body) });
          } catch (e) {
            resolve({ inGame: false, error: 'Respuesta inesperada del cliente de LoL' });
          }
        });
      }
    );
    req.on('timeout', () => {
      req.destroy();
      resolve({ inGame: false, error: 'Sin respuesta — ¿está el cliente de LoL abierto y en partida?' });
    });
    req.on('error', () => {
      resolve({ inGame: false, error: 'No hay partida activa (o el cliente de LoL está cerrado)' });
    });
  });
}

// ¿Hay una partida en curso ahora mismo? (botón "Comprobar ahora")
ipcMain.handle('lcdata:check', () => liveClientGet('allgamedata'));
// Diagnóstico: guarda TODO lo que da el juego en este momento en un archivo y lo muestra
// en la carpeta, para poder mandarlo (sirve para ver qué datos trae cada modo de juego).
// Con la partida ya terminada el juego no responde: se guarda la última lectura que hizo
// la app de esa partida (se conserva en memoria hasta cerrar la app o jugar otra).
let ultimaLectura = null; // { datos, cuando }
ipcMain.handle('lcdata:guardar', async () => {
  const r = await liveClientGet('allgamedata', 3000);
  const datos = r.inGame ? r.data : ultimaLectura?.datos;
  if (!datos) return { ok: false };
  try {
    const archivo = path.join(app.getPath('userData'), 'datos-partida.json');
    require('fs').writeFileSync(archivo, JSON.stringify(datos, null, 2));
    shell.showItemInFolder(archivo);
    return { ok: true, archivo, anterior: !r.inGame, cuando: r.inGame ? Date.now() : ultimaLectura.cuando };
  } catch (e) {
    return { ok: false, error: e.message ?? String(e) };
  }
});

// Detección automática: cada 5 s se mira si hay partida y se avisa a la
// interfaz SOLO cuando cambia (entra o sale de partida).
let lastInGame = null;
let partidaTerminada = false; // acabó una partida y el juego sigue abierto: no es pantalla de carga
function startGameWatcher() {
  const tick = async () => {
    // La API local ya responde DURANTE la pantalla de carga (y hasta el reloj
    // avanza). La partida empieza de verdad con el evento "GameStart" (cuando
    // aparecen los campeones en el mapa). Por si faltara el evento, a los 3 min
    // de reloj también cuenta como empezada.
    const stats = await liveClientGet('gamestats', 1200);
    let inGame = false;
    if (stats.inGame) {
      if ((stats.data?.gameTime ?? 0) > 180) {
        inGame = true;
      } else {
        const ev = await liveClientGet('eventdata', 1200);
        inGame = !!ev.data?.Events?.some((e) => e.EventName === 'GameStart');
      }
    }
    if (inGame !== lastInGame) {
      if (lastInGame === true && !inGame) partidaTerminada = true;
      lastInGame = inGame;
      mainWindow?.webContents.send('game:status', { inGame });
      if (inGame) { detenerCarga(); startOverlay(); clips.iniciarPartida(ajustesApp.leer().clips); } else { stopOverlay(); clips.detenerPartida(); }
    }
    // Pantalla de carga: el juego ya está abierto pero el reloj de la partida no arrancó.
    if (!inGame) {
      const abierto = await juegoAbierto();
      if (!abierto) {
        partidaTerminada = false;
        if (cargaActiva) detenerCarga();
      } else if (!partidaTerminada && !cargaActiva) {
        iniciarCarga();
      }
    }
  };
  tick();
  setInterval(tick, 5000);
}

// ¿Está abierto el juego? (el proceso de la partida, no el cliente de LoL).
// Se abre justo al empezar la pantalla de carga.
function juegoAbierto() {
  if (process.platform !== 'win32') return Promise.resolve(false);
  return new Promise((resolve) => {
    execFile('tasklist', ['/FI', 'IMAGENAME eq League of Legends.exe', '/NH', '/FO', 'CSV'],
      { windowsHide: true, timeout: 3000 },
      (err, salida) => resolve(!err && /League of Legends\.exe/i.test(salida ?? '')));
  });
}

// ── Pantalla de carga ──
// Mientras carga la partida se pide el panel a la Edge Function pantalla-carga.
// Si llega incompleto (Riot ocupado, algún rango pendiente) se vuelve a pedir
// cada 15 s hasta completarlo o hasta que empiece la partida.
let cargaActiva = false;
let cargaTimer = null;
let cargaInicio = 0;
let ultimaCarga = null;
const CARGA_REINTENTO_MS = 15000;
const CARGA_MAX_MS = 5 * 60 * 1000;

function enviarCarga(datos) {
  ultimaCarga = datos ? { ...datos, ddVersion } : null;
  overlayWindow?.webContents.send('overlay:carga', ultimaCarga);
  // La app la sigue mostrando durante la partida (útil con un segundo monitor).
  if (ultimaCarga?.aliados?.length) avisarPartidaApp({ carga: ultimaCarga });
}
function iniciarCarga() {
  cargaActiva = true;
  reiniciarPartidaApp();
  cargaInicio = Date.now();
  cargarVersionDD();
  if (!overlayWindow) createOverlayWindow();
  limpiarOverlay(); // que no quede nada de la partida anterior (p. ej. "Tu rendimiento")
  overlayWindow.showInactive();
  iniciarTeclado(); // para el atajo Ctrl + X
  enviarCarga({ estado: 'buscando' });
  pedirCarga();
}
async function pedirCarga() {
  clearTimeout(cargaTimer);
  if (!cargaActiva) return;
  let res;
  try {
    res = await auth.getPantallaCarga();
  } catch (e) {
    res = { estado: 'error' };
  }
  if (!cargaActiva) return; // empezó la partida mientras tanto
  // Si ya teníamos jugadores y esta vez Riot estaba ocupado, se mantiene lo que había.
  if (res?.estado !== 'ok' && ultimaCarga?.aliados) res = { ...ultimaCarga, estado: res?.estado ?? 'error' };
  enviarCarga(res);
  const terminado = (res?.estado === 'ok' && res.completo) || ['sin_sesion', 'sin_cuenta'].includes(res?.estado);
  if (!terminado && Date.now() - cargaInicio < CARGA_MAX_MS) {
    cargaTimer = setTimeout(pedirCarga, res?.estado === 'esperando' ? 5000 : CARGA_REINTENTO_MS);
  }
}
function detenerCarga() {
  cargaActiva = false;
  clearTimeout(cargaTimer);
  enviarCarga(null);
  if (!lastInGame) { overlayWindow?.hide(); detenerTeclado(); }
}

// ── Overlay en partida ──
// Ventana transparente del tamaño de la pantalla, siempre encima del juego y
// sin recibir clics (pasan al juego). League tiene que estar en modo
// "Sin bordes": en pantalla completa exclusiva Windows no deja dibujar encima.
let overlayWindow = null;
let overlayTimer = null;
let estadoPartida = null;

function createOverlayWindow() {
  const { bounds } = screen.getPrimaryDisplay();
  overlayWindow = new BrowserWindow({
    ...bounds,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    resizable: false,
    movable: false,
    focusable: false,     // nunca le quita el foco al juego
    skipTaskbar: true,
    hasShadow: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload-overlay.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  overlayWindow.setIgnoreMouseEvents(true);
  overlayWindow.setAlwaysOnTop(true, 'screen-saver');
  protegerOverlay(ajustesApp.leer().clips);
  // Toda la pantalla, incluida la zona de la barra de tareas (el juego la tapa en "Sin bordes").
  overlayWindow.setBounds(bounds);
  overlayWindow.loadFile(path.join(__dirname, 'overlay', 'index.html'));
  // Si el panel de carga se pidió antes de que el overlay terminara de abrir, se reenvía.
  overlayWindow.webContents.on('did-finish-load', () => {
    if (ultimaCarga) overlayWindow?.webContents.send('overlay:carga', ultimaCarga);
  });
  overlayWindow.on('closed', () => { overlayWindow = null; });
}

// Versión actual de Data Dragon (para los retratos de campeones del overlay).
// Se pide una vez por sesión de la app.
let ddVersion = null;
let preciosItems = null; // itemID → coste total (DDragon), para el oro
function cargarVersionDD() {
  if (ddVersion) { if (!preciosItems) cargarPrecios(); cargarConsejosCampeones(); return; }
  https.get('https://ddragon.leagueoflegends.com/api/versions.json', { timeout: 5000 }, (res) => {
    let body = '';
    res.on('data', (c) => (body += c));
    res.on('end', () => {
      try { ddVersion = JSON.parse(body)[0] ?? null; } catch { /* sin retratos: se usan iniciales */ }
      if (ddVersion) { cargarPrecios(); cargarConsejosCampeones(); }
    });
  }).on('error', () => { /* sin retratos: se usan iniciales */ });
}
// Consejos oficiales de Riot "cómo jugar contra" cada campeón (enemytips), en español.
// Para la tarjeta de consejos al morir. Una vez por sesión; si falla, la tarjeta sale sin ellos.
function cargarConsejosCampeones() {
  if (consejosCampeones || !ddVersion) return;
  https.get(`https://ddragon.leagueoflegends.com/cdn/${ddVersion}/data/es_MX/championFull.json`, { timeout: 15000 }, (res) => {
    let body = '';
    res.on('data', (c) => (body += c));
    res.on('end', () => {
      try {
        const data = JSON.parse(body).data ?? {};
        // A los campeones sin consejo oficial (los más nuevos) se les ponen los propios (consejos-rivales.js).
        consejosCampeones = consejosRivales.completar(Object.fromEntries(Object.entries(data).map(([id, c]) => [id, (c.enemytips ?? []).filter((x) => typeof x === 'string' && x.length <= 260)])));
      } catch { /* sin consejos oficiales */ }
    });
  }).on('error', () => { /* sin consejos oficiales */ });
}
// Coste total de cada objeto: la API del juego solo da el último paso de la receta.
function cargarPrecios() {
  https.get(`https://ddragon.leagueoflegends.com/cdn/${ddVersion}/data/en_US/item.json`, { timeout: 8000 }, (res) => {
    let body = '';
    res.on('data', (c) => (body += c));
    res.on('end', () => {
      try {
        const items = JSON.parse(body).data ?? {};
        preciosItems = Object.fromEntries(Object.entries(items).map(([id, it]) => [id, it.gold?.total ?? 0]));
      } catch { /* se usa el precio de la API del juego */ }
    });
  }).on('error', () => { /* se usa el precio de la API del juego */ });
}

// ── Teclado: Tab (diferencia de oro) y Ctrl + X (panel de carga / build en partida) ──
// uiohook-napi "escucha" el teclado sin quitarle las teclas al juego (como el
// pulsar-para-hablar de Discord). Solo se enciende durante la pantalla de carga
// y la partida, y solo mira esas dos combinaciones: el resto de teclas se ignoran
// y no se guardan.
let hook = null;
let hookEncendido = false;
let tabPulsado = false;
let xPulsada = false;
let f8Pulsada = false;
let ultiPulsada = false;
let teclaUlti = ajustesApp.leer().clips.teclaUlti; // se actualiza al cambiar los ajustes
function iniciarTeclado() {
  try {
    if (!hook) {
      const { uIOhook, UiohookKey } = require('uiohook-napi');
      const avisarTab = (pulsado) => {
        if (pulsado === tabPulsado) return;
        tabPulsado = pulsado;
        overlayWindow?.webContents.send('overlay:tab', pulsado);
      };
      uIOhook.on('keydown', (e) => {
        if (e.keycode === UiohookKey.Tab) avisarTab(true);
        // Ctrl + X (una vez por pulsación, aunque se mantenga): en la carga, el panel de
        // rangos; en partida, la build completa.
        if (e.keycode === UiohookKey.X && e.ctrlKey && !xPulsada) {
          xPulsada = true;
          if (cargaActiva) alternarPanelCarga();
          else if (overlayTimer) alternarBuild();
        }
        // Ctrl + F8: guardar un clip (solo en partida).
        if (e.keycode === UiohookKey.F8 && e.ctrlKey && !f8Pulsada) {
          f8Pulsada = true;
          if (overlayTimer) guardarClip();
        }
        // Tecla de la R (clips automáticos de ulti). Sin Ctrl ni Alt: así no cuenta un atajo.
        if (e.keycode === UiohookKey[teclaUlti] && !e.ctrlKey && !e.altKey && !ultiPulsada) {
          ultiPulsada = true;
          if (overlayTimer) marcarUlti();
        }
      });
      uIOhook.on('keyup', (e) => {
        if (e.keycode === UiohookKey.Tab) avisarTab(false);
        if (e.keycode === UiohookKey.X) xPulsada = false;
        if (e.keycode === UiohookKey.F8) f8Pulsada = false;
        if (e.keycode === UiohookKey[teclaUlti]) ultiPulsada = false;
      });
      hook = uIOhook;
    }
    if (!hookEncendido) { hook.start(); hookEncendido = true; }
  } catch (e) {
    console.error('No se pudo activar la lectura de Tab / Ctrl+X (el oro y el atajo del panel de carga no funcionarán):', e);
    hook = null;
  }
}
function detenerTeclado() {
  try { if (hookEncendido) hook?.stop(); } catch { /* ya estaba detenido */ }
  hookEncendido = false;
  tabPulsado = false;
  xPulsada = false;
  f8Pulsada = false;
  ultiPulsada = false;
}
// Guarda la decisión (visible u oculto) para las próximas partidas.
function alternarPanelCarga() {
  const visible = ajustesOverlay.leer().visible.carga !== false;
  avisarConfig(ajustesOverlay.guardar({ visible: { carga: !visible } }));
}

function startOverlay() {
  cargarVersionDD();
  if (!overlayWindow) createOverlayWindow();
  iniciarTeclado();
  estadoPartida = crearEstadoPartida();
  detectorJugadas = crearDetector();
  datosPartida = null;
  reiniciarBuild();
  motorConsejos = crearConsejos();
  // "Tu rendimiento": promedios de la división de arriba (una vez por partida).
  const partida = estadoPartida;
  auth.getReferencia()
    .then((ref) => partida.setReferencia(ref))
    .catch((e) => console.error('No se pudieron cargar las referencias de rendimiento:', e));
  overlayWindow.showInactive();
  clearInterval(overlayTimer);
  // Cada segundo: leer la partida, calcular qué mostrar y mandárselo al overlay.
  overlayTimer = setInterval(async () => {
    const res = await liveClientGet('allgamedata');
    if (!res.inGame || !overlayWindow) return;
    estadoPartida.setPrecios(preciosItems);
    const yo = jugadorPropio(res.data);
    campeonActual = yo?.championName ?? campeonActual;
    datosPartida = res.data;
    ultimaLectura = { datos: res.data, cuando: Date.now() }; // para "Guardar datos de la partida" al terminar
    revisarJugadas(res.data);
    if (yo && !buildPreparando && (!buildPartida || buildPartida.estado === 'error') && Date.now() - buildIntento > 30000) {
      prepararBuild(res.data, yo);
    }
    const misObjetos = (yo?.items ?? []).map((i) => i.itemID); // para marcar lo ya comprado en la build
    // Siguiente compra según la build (junto al minimapa).
    const siguiente = buildPartida?.estado === 'ok' && objetosBuild
      ? siguienteCompra(buildOrden, misObjetos, res.data?.activePlayer?.currentGold, objetosBuild) : null;
    // Punto de habilidad sin gastar → cuál subir según el orden de OP.GG (flecha en el overlay).
    const habilidad = ordenHabilidades ? siguienteHabilidad(res.data?.activePlayer, ordenHabilidades) : null;
    const estado = estadoPartida.actualizar(res.data);
    overlayWindow.webContents.send('overlay:state', { ...estado, ddVersion, misObjetos, siguiente, habilidad });
    // Consejos en pantalla (reglas, sin IA): la tarjeta de la izquierda.
    const consejo = motorConsejos?.procesar(res.data, estado, { tips: consejosCampeones ?? consejosRivales.PROPIOS, siguiente });
    if (consejo) overlayWindow.webContents.send('overlay:consejo', consejo);
    avisarPartidaApp({ misObjetos, siguiente });
  }, 1000);
}

// Borra lo que dibuja el overlay de la partida (buffs, anuncios, oro, Tu rendimiento).
function limpiarOverlay() {
  overlayWindow?.webContents.send('overlay:state', {});
}

function stopOverlay() {
  campeonActual = null;
  datosPartida = null;
  if (!cargaActiva) detenerTeclado();
  reiniciarBuild();
  motorConsejos = null;
  overlayWindow?.webContents.send('overlay:consejo', null);
  reiniciarPartidaApp(); // terminó la partida: la app deja de mostrarla
  clearInterval(overlayTimer);
  overlayTimer = null;
  estadoPartida = null;
  limpiarOverlay();
  if (!cargaActiva) overlayWindow?.hide();
}
ipcMain.handle('game:getStatus', () => ({ inGame: !!lastInGame }));

// ── Consejos en pantalla (ver consejos.js): la tarjeta de la izquierda ──
let motorConsejos = null;     // uno por partida
let consejosCampeones = null; // campeón → consejos oficiales "contra" (Data Dragon)

// ── Clips: búfer durante la partida, jugadas automáticas y Ctrl + F8 (ver clips.js) ──
let campeonActual = null;
let datosPartida = null;     // último allgamedata (para la tecla de la R)
let detectorJugadas = null;  // clips-eventos.js, uno por partida
// El overlay de SharkTracker no sale en los clips (salvo que se pida en Ajustes → Clips).
function protegerOverlay(c) {
  overlayWindow?.setContentProtection(!!c?.activo && !c.overlayEnClip);
}
function avisarClip(datos) {
  overlayWindow?.webContents.send('overlay:clip', datos);
}
// Cada segundo, con allgamedata: ¿hubo una jugada tuya que merezca clip?
function revisarJugadas(datos) {
  clips.ponerReloj(Number(datos?.gameData?.gameTime));
  const c = ajustesApp.leer().clips;
  if (!c.activo || !detectorJugadas || !clips.grabando()) return;
  clips.ponerCampeon(campeonActual);
  const ahora = Date.now();
  for (const j of detectorJugadas.procesar(datos, ahora, c.eventos)) {
    avisarJugada(clips.marcar({ desde: j.t, hasta: ahora, etiqueta: j.etiqueta }, c), j.etiqueta, c);
  }
}
function marcarUlti() {
  const c = ajustesApp.leer().clips;
  if (!c.activo || !detectorJugadas || !clips.grabando()) return;
  for (const j of detectorJugadas.ulti(Date.now(), datosPartida, c.eventos)) {
    avisarJugada(clips.marcar({ desde: j.t, etiqueta: j.etiqueta }, c), j.etiqueta, c);
  }
}
// Un solo aviso por clip, en el momento de la jugada: "Clip creado". Si la jugada se
// suma a un clip que ya estaba en marcha (jugadas seguidas), no se repite.
function avisarJugada(r, etiqueta, c) {
  if (r === 'nueva' && c.avisoAuto) avisarClip({ estado: 'creado', detalle: etiqueta });
}
async function guardarClip() {
  const c = ajustesApp.leer().clips;
  clips.ponerCampeon(campeonActual);
  const r = c.activo ? clips.marcar({ desde: Date.now(), etiqueta: 'Clip', manual: true }, c) : null;
  avisarClip(r ? { estado: 'creado', detalle: 'Ctrl + F8' } : { estado: 'apagado' });
}
// Al guardarse el archivo (unos segundos después): solo se avisa en partida si falló.
clips.alGuardado((r) => {
  if (!r.ok && r.motivo !== 'sin-grabar') avisarClip({ estado: 'error' });
  mainWindow?.webContents.send('clips:guardado', r);
});
// Al cambiar los ajustes: protección del overlay y, si hay partida, empezar o parar el búfer
// (también se reinicia si cambió la calidad o el audio).
function aplicarClips(antes, ahora) {
  teclaUlti = ahora.teclaUlti;
  protegerOverlay(ahora);
  clips.aplicarLimite(ahora.limiteGB);
  if (!lastInGame) return;
  const reiniciar = antes.calidad !== ahora.calidad || JSON.stringify(antes.audio) !== JSON.stringify(ahora.audio);
  if (ahora.activo && (!antes.activo || reiniciar)) {
    clips.detenerPartida().then(() => clips.iniciarPartida(ahora));
  } else if (!ahora.activo && antes.activo) {
    clips.detenerPartida();
  }
}
ipcMain.handle('clips:estado', () => clips.estado());
ipcMain.handle('clips:preparar', () => clips.preparar((p) => mainWindow?.webContents.send('clips:progreso', p)));
ipcMain.handle('clips:abrirCarpeta', (_e, carpeta) => clips.abrirCarpeta(carpeta));
ipcMain.handle('clips:dispositivos', () => clips.dispositivos());
ipcMain.handle('clips:probarAudio', () => clips.probarAudio(ajustesApp.leer().clips.audio));
// Galería: la lista y, de fondo, las miniaturas que falten (avisa cuando estén).
ipcMain.handle('clips:galeria', () => {
  clips.completarMiniaturas(() => mainWindow?.webContents.send('clips:cambio'));
  return clips.galeria(ajustesApp.leer().clips);
});
ipcMain.handle('clips:favorito', (_e, archivo, valor) => clips.favorito(archivo, valor));
ipcMain.handle('clips:renombrar', (_e, archivo, nombre) => clips.renombrar(archivo, nombre));
ipcMain.handle('clips:borrar', (_e, archivo) => clips.borrar(archivo));
ipcMain.handle('clips:borrarNoFavoritos', (_e, archivos) => clips.borrarNoFavoritos(archivos));
ipcMain.handle('clips:mostrar', (_e, archivo) => clips.mostrarEnCarpeta(archivo));

// ── Mi Perfil (datos de SharkTracker + copia local para "sin conexión") ──
const perfil = require('./perfil');
ipcMain.handle('perfil:get', () => perfil.cargarPerfil());
ipcMain.handle('perfil:cache', () => perfil.leerCache());

// ── Meta (tier list de Supabase + ficha de cada campeón vía la Edge Function "meta") ──
const meta = require('./meta');
const { esAramCaos } = require('./aumentos');
const consejosRivales = require('./consejos-rivales');
ipcMain.handle('meta:tier', () => meta.cargarTier());
ipcMain.handle('meta:campeon', (_e, championId, posicion) => meta.cargarCampeon(championId, posicion));
ipcMain.handle('meta:matchup', (_e, championId, posicion, rivalId) => meta.cargarMatchup(championId, posicion, rivalId).catch(() => ({ estado: 'error' })));
ipcMain.handle('meta:plan', (_e, datos) => meta.pedirPlan(datos).catch(() => ({ estado: 'error' })));
ipcMain.handle('meta:aumentos', (_e, championId) => meta.cargarAumentos(championId).catch(() => ({ estado: 'error' })));
ipcMain.handle('meta:aumentosIA', () => pedirAumentosIA());
ipcMain.handle('meta:adaptar', (_e, ficha, miCampeon, rivales) => meta.adaptarBuild(ficha, miCampeon, rivales).catch(() => null));

// ── En Vivo (selección de campeones, vía la API local del cliente de LoL) ──
// Las acciones (runas, build, hechizos) solo se hacen cuando el usuario pulsa su botón.
const lcu = require('./lcu');
ipcMain.handle('envivo:estado', () => lcu.estado());
ipcMain.handle('envivo:amigos', () => meta.cargarAmigos().catch(() => []));
ipcMain.handle('envivo:runas', (_e, datos) => lcu.importarRunas(datos));
ipcMain.handle('envivo:build', (_e, datos) => lcu.importarBuild(datos));
ipcMain.handle('envivo:hechizos', (_e, ids) => lcu.ponerHechizos(ids));

// ── Partida en la ventana de la app (para un segundo monitor) ──
// Lo de la pantalla de carga (aliados y rivales con rango) + tu build y la siguiente compra,
// desde la carga hasta que termina la partida. Solo se avisa a la ventana si algo cambió.
const PARTIDA_VACIA = { carga: null, build: null, aumentos: null, misObjetos: [], siguiente: null };
let partidaApp = PARTIDA_VACIA;
let firmaPartidaApp = '';
function avisarPartidaApp(cambios) {
  partidaApp = { ...partidaApp, ...cambios };
  const firma = JSON.stringify(partidaApp);
  if (firma === firmaPartidaApp) return;
  firmaPartidaApp = firma;
  mainWindow?.webContents.send('partida:datos', partidaApp);
}
function reiniciarPartidaApp() { partidaApp = PARTIDA_VACIA; avisarPartidaApp({}); }
ipcMain.handle('partida:datos', () => partidaApp);

// ── Build en partida (Ctrl + X): la build completa en orden, adaptada a los rivales ──
// Se arma una vez por partida con la ficha de Meta de tu campeón y los 5 rivales
// (Live Client Data API). Solo en la Grieta: las builds de OP.GG son de ranked.
const POS_PARTIDA = { TOP: 'top', JUNGLE: 'jungle', MIDDLE: 'mid', BOTTOM: 'adc', UTILITY: 'support' };
let ultimaSeleccion = null;   // último estado de selección de campeones (lcu.js)
let buildPartida = null;      // lo que dibuja el overlay
let buildPreparando = false;
let buildIntento = 0;
let buildVisible = false;     // Ctrl + X; empieza oculta en cada partida
let buildOrden = [];          // ids de la build sin el inicio (para "siguiente compra")
let objetosBuild = null;      // catálogo de objetos (recetas y precios)
let ordenHabilidades = null;  // orden de OP.GG nivel por nivel (para la flecha "sube esta")

function jugadorPropio(datos) {
  const a = datos?.activePlayer ?? {};
  const nombres = [a.riotId, a.summonerName, a.riotIdGameName].filter(Boolean);
  return (datos?.allPlayers ?? []).find((p) => [p.riotId, p.summonerName, p.riotIdGameName].some((n) => n && nombres.includes(n))) ?? null;
}
function enviarBuild() {
  overlayWindow?.webContents.send('overlay:build', { datos: buildPartida, visible: buildVisible, aumentos: aumentosPartida });
  avisarPartidaApp({ build: buildPartida, aumentos: aumentosPartida });
}
function reiniciarBuild() {
  buildPartida = null;
  aumentosPartida = null;
  aumentosPedido = null;
  aumentosTanda++;
  buildOrden = [];
  ordenHabilidades = null;
  buildVisible = false;
  buildIntento = 0;
  enviarBuild();
}
function alternarBuild() {
  buildVisible = !buildVisible;
  enviarBuild();
}
// ── Aumentos de ARAM Caos (modo KIWI) ──
// La API local no dice qué aumentos te ofrecen ni cuáles llevas: se enseñan los más elegidos con
// tu campeón, por rareza (panel de Ctrl + X y En Vivo). Con sesión, cuenta vinculada y el plan
// automático encendido, la IA marca una vez por partida los que encajan con los dos equipos.
let aumentosPartida = null;   // { estado, campeon, lista, ia, iaEstado } → overlay y En Vivo
let aumentosPedido = null;    // lo que hace falta para pedirle a la IA (campeón y equipos)
let aumentosTanda = 0;        // cambia en cada partida: lo que llegue de la anterior se descarta
async function prepararAumentos(miCampeon, nombre, aliados, rivales, intento = 1) {
  const tanda = aumentosTanda;
  const fijar = (d) => { if (tanda !== aumentosTanda) return; aumentosPartida = d; enviarBuild(); };
  try {
    const r = await meta.cargarAumentos(miCampeon).catch(() => ({ estado: 'error' }));
    if (tanda !== aumentosTanda) return;
    if (r.estado !== 'ok') {
      // Fallo pasajero (sin red, OP.GG caído): dos reintentos, cada 20 s.
      if (['error', 'opgg_caido'].includes(r.estado) && intento < 3) {
        setTimeout(() => { if (tanda === aumentosTanda) prepararAumentos(miCampeon, nombre, aliados, rivales, intento + 1); }, 20000);
        return fijar({ estado: 'cargando', campeon: nombre });
      }
      return fijar({ estado: r.estado, campeon: nombre });
    }
    aumentosPedido = { championId: miCampeon, campeon: nombre, aliados, rivales, lista: r.lista };
    fijar({ estado: 'ok', campeon: nombre, lista: r.lista, ia: null, iaEstado: null });
    // Si la lista llegó, hay sesión y cuenta vinculada (la función `meta` lo exige): la IA puede usarse.
    if (ajustesApp.leer().plan?.solo !== false) pedirAumentosIA();
  } catch (e) {
    console.error('[aumentos]', e);
    fijar({ estado: 'error', campeon: nombre });
  }
}
// Una consulta a la IA por partida (o las que pidas con el botón de En Vivo, de una en una).
async function pedirAumentosIA() {
  const tanda = aumentosTanda;
  const pedido = aumentosPedido;
  if (!pedido || aumentosPartida?.estado !== 'ok' || aumentosPartida.iaEstado === 'cargando') return aumentosPartida;
  const fijar = (cambios) => { if (tanda !== aumentosTanda) return; aumentosPartida = { ...aumentosPartida, ...cambios }; enviarBuild(); };
  fijar({ iaEstado: 'cargando' });
  const r = await meta.pedirAumentosIA(pedido).catch((e) => { console.error('[aumentos · IA]', e); return { estado: 'error' }; });
  fijar(r.estado === 'ok' ? { ia: r.ia, iaEstado: 'ok' } : { iaEstado: r.estado });
  return aumentosPartida;
}

async function prepararBuild(datos, yo) {
  buildPreparando = true;
  buildIntento = Date.now();
  const fijar = (d) => { buildPartida = d; enviarBuild(); };
  try {
    // Grieta (mapa 11) o Abismo de los Lamentos (12: ARAM y ARAM Caos, con la build de ARAM).
    const mapa = datos?.gameData?.mapNumber ?? 11;
    if (mapa !== 11 && mapa !== 12) return fijar({ estado: 'sin_modo' });
    const cat = await meta.cargarCatalogos();
    const porClave = Object.fromEntries(Object.entries(cat.campeones).map(([key, c]) => [c.id.toLowerCase(), Number(key)]));
    const idDe = (p) => porClave[(p.rawChampionName ?? '').replace(/^game_character_displayname_/, '').toLowerCase()];
    const miCampeon = idDe(yo);
    if (!miCampeon) return fijar({ estado: 'error' });
    const rolSeleccion = ultimaSeleccion?.yo?.campeon === miCampeon ? ultimaSeleccion.yo.rol : null;
    const rol = mapa === 12 ? 'aram' : (POS_PARTIDA[yo.position] ?? rolSeleccion ?? (await meta.rolDeCampeon(miCampeon)));
    if (!rol) return fijar({ estado: 'error' });
    const rivales = (datos.allPlayers ?? []).filter((p) => p.team !== yo.team).map(idDe).filter(Boolean);
    // ARAM Caos: los aumentos van aparte de la build (si la build falla y se reintenta, no se repiten).
    if (esAramCaos(datos.gameData) && !aumentosPartida && !aumentosPedido) {
      const nombreDe = (id) => cat.campeones[id]?.nombre ?? '';
      const aliados = (datos.allPlayers ?? []).filter((p) => p.team === yo.team && p !== yo).map(idDe).filter(Boolean);
      aumentosPartida = { estado: 'cargando', campeon: nombreDe(miCampeon) };
      prepararAumentos(miCampeon, nombreDe(miCampeon), aliados.map(nombreDe).filter(Boolean), rivales.map(nombreDe).filter(Boolean));
    }
    const ficha = await meta.cargarCampeon(miCampeon, rol);
    if (ficha?.estado === 'sin_sesion') return fijar({ estado: 'sin_sesion' });
    if (ficha?.estado !== 'ok') return fijar({ estado: 'error' });
    const a = await meta.adaptarBuild(ficha.datos, miCampeon, rivales);
    objetosBuild = cat.objetos;
    ordenHabilidades = ficha.datos.habilidades?.orden?.length ? ficha.datos.habilidades.orden.slice(0, 18) : null;
    buildOrden = a.orden.filter((p) => p.titulo !== 'Inicio').flatMap((p) => p.items);
    const objeto = (id) => ({ id, nombre: cat.objetos[id]?.nombre ?? '', img: cat.objetos[id]?.img ?? null });
    fijar({
      estado: 'ok',
      campeon: cat.campeones[miCampeon]?.nombre ?? '',
      rol,
      resumen: a.resumen,
      pasos: a.orden.map((p) => ({ titulo: p.titulo, adaptado: !!p.adaptado, items: p.items.map(objeto) })),
      motivos: [
        ...a.sugerencias.map((x) => ({ ...objeto(x.item), motivo: x.motivo })),
        ...(a.botas ? [{ ...objeto(a.botas.item), motivo: a.botas.motivo }] : []),
      ],
    });
  } catch (e) {
    console.error('[build en partida]', e);
    fijar({ estado: 'error' });
  } finally {
    buildPreparando = false;
  }
}

// ── Ajustes → Overlay (qué piezas se ven y dónde van) ──
// Al guardar se avisa a todas las ventanas: el overlay se actualiza al instante,
// aunque estés en partida.
function avisarConfig(config) {
  overlayWindow?.webContents.send('overlay:config', config);
  mainWindow?.webContents.send('overlay:config', config);
}
ipcMain.handle('overlay-config:get', () => ajustesOverlay.leer());
ipcMain.handle('overlay-config:set', (_e, cambios) => {
  const config = ajustesOverlay.guardar(cambios);
  avisarConfig(config);
  return config;
});
ipcMain.handle('overlay-config:fabrica', () => ajustesOverlay.fabrica());

// ── Ventana "Reposicionar elementos" ──
// Emula la pantalla del juego para acomodar las piezas sin abrir una partida.
let editorWindow = null;
ipcMain.on('editor:abrir', () => {
  if (editorWindow) { editorWindow.focus(); return; }
  editorWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    title: 'SharkTracker — Reposicionar elementos',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    backgroundColor: '#03111A',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload-editor.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  editorWindow.loadFile(path.join(__dirname, 'editor', 'index.html'));
  editorWindow.on('closed', () => { editorWindow = null; });
});
ipcMain.on('editor:cerrar', () => editorWindow?.close());
ipcMain.handle('editor:getFondo', () => ajustesOverlay.leerFondo());
ipcMain.handle('editor:elegirFondo', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(editorWindow, {
    title: 'Elige una captura de tu partida',
    properties: ['openFile'],
    filters: [{ name: 'Imágenes', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
  });
  if (canceled || !filePaths[0]) return { cancelado: true };
  try {
    return { fondo: ajustesOverlay.guardarFondo(filePaths[0]) };
  } catch (e) {
    return { error: e.message ?? String(e) };
  }
});
ipcMain.handle('editor:quitarFondo', () => { ajustesOverlay.quitarFondo(); return null; });

app.on('will-quit', () => { detenerTeclado(); clips.detenerPartida(); });

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
