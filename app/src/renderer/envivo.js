// "En Vivo": selección de campeones en tiempo real (datos del cliente de LoL
// vía el proceso main + tier list y fichas de Meta).
//
// - Antes de fijar: picks recomendados (tus campeones, meta del rol y los que
//   le ganan a tu rival de línea) y bans recomendados.
// - Al fijar: runas, hechizos y build de tu campeón, con botones para
//   importarlos al cliente. SIEMPRE decide el usuario: nada se importa solo.
// - "Contra este equipo": la build adaptada a los rivales que ya fijaron
//   (reglas en src/build-adaptada.js), con su propio botón de importar.
// - Aliados y rivales. En ranked no se muestran los nombres ocultos.
(() => {
  const byId = (id) => document.getElementById(id);
  const el = (tag, cls, texto) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (texto != null) n.textContent = texto;
    return n;
  };
  const pct = (x, dec = 1) => (x == null ? '—' : `${(x * 100).toFixed(dec).replace('.', ',')}%`);
  const api = () => window.sharkTracker.envivo;

  const ROL_ES = { top: 'Top', jungle: 'Jungla', mid: 'Mid', adc: 'ADC', support: 'Support', aram: 'ARAM' };
  // ARAM y ARAM Caos son colas distintas: las dos usan la build de ARAM de OP.GG (no las separa),
  // pero en ARAM Caos no hay runas (se juega con aumentos).
  const COLA_ARAM = 450;
  const COLA_ARAM_CAOS = 2400;
  const esAram = () => estado.cola === COLA_ARAM || estado.cola === COLA_ARAM_CAOS;
  const TIERS = { 1: ['S+', 't1'], 2: ['S', 't2'], 3: ['A', 't3'], 4: ['B', 't4'], 5: ['C', 't5'] };
  const COLAS = {
    420: 'SoloQ', 440: 'Flex', 400: 'Normal (reclutamiento)', 430: 'Normal', 490: 'Partida Rápida',
    450: 'ARAM', 2400: 'ARAM Caos', 700: 'Clash', 1700: 'Arena', 1710: 'Arena', 1720: 'Arena', 1750: 'Arena', 900: 'URF', 1900: 'URF', 0: 'Personalizada',
  };
  const TIER_ES = {
    IRON: 'Hierro', BRONZE: 'Bronce', SILVER: 'Plata', GOLD: 'Oro', PLATINUM: 'Platino', EMERALD: 'Esmeralda',
    DIAMOND: 'Diamante', MASTER: 'Maestro', GRANDMASTER: 'Gran Maestro', CHALLENGER: 'Retador',
  };
  const SIN_ROLES = new Set([450, 2400, 1700, 1710, 1720, 1750, 900, 1900]);
  const FASES = {
    None: 'en el cliente', Lobby: 'en la sala', Matchmaking: 'buscando partida', ReadyCheck: 'partida encontrada',
    GameStart: 'cargando la partida', InProgress: 'en partida', WaitingForStats: 'fin de partida',
    PreEndOfGame: 'fin de partida', EndOfGame: 'fin de partida', Reconnect: 'reconectando',
  };
  const FRAGMENTOS = {
    5008: 'Fuerza adaptativa', 5005: 'Vel. de ataque', 5007: 'Aceleración de habilidad', 5010: 'Vel. de movimiento',
    5001: 'Vida (por nivel)', 5011: 'Vida', 5013: 'Tenacidad', 5002: 'Armadura', 5003: 'Resist. mágica',
  };

  let estado = { conectado: false };
  let clave = '';              // estado sin el reloj: si no cambia, solo se actualiza el tiempo
  let reloj = { segundos: 0, desde: 0 };
  let meta = null;             // respuesta de meta:tier (tier list + catálogos + tus campeones)
  let metaEn = 0;
  let amigos = new Map();      // riotId en minúsculas → rango
  const fichas = new Map();    // `${id}:${rol}` → ficha | 'cargando' | 'error'
  const adaptadas = new Map(); // `${id}:${rol}:${rivales}` → build adaptada | 'cargando'
  let avisos = {};             // resultado de los botones (runas / hechizos / build)
  let campeonAvisos = null;

  const cat = () => meta?.catalogos ?? { campeones: {}, objetos: {}, runas: {}, hechizos: {} };
  const campeon = (id) => cat().campeones[id] ?? { nombre: id ? `#${id}` : '?', img: null };
  const filas = () => meta?.filas ?? [];
  const fila = (id, rol) => filas().find((f) => f.champion_id === id && f.posicion === rol);
  const wr = (f) => (f?.partidas ? f.victorias / f.partidas : null);

  function icono(url, cls, respaldo = '?', titulo = '') {
    const caja = el('div', cls);
    if (titulo) caja.title = titulo;
    if (url) {
      const img = el('img');
      img.alt = '';
      img.loading = 'lazy'; img.decoding = 'async'; // la tier list tiene 100+ íconos: solo se piden los que se ven
      img.addEventListener('error', () => { img.remove(); caja.textContent = respaldo; });
      img.src = url;
      caja.append(img);
    } else caja.textContent = respaldo;
    return caja;
  }
  const iconoCampeon = (id, cls = 'mt-cico') => {
    if (!id) return el('div', `${cls} ev-vacio`, '?');
    const c = campeon(id);
    return icono(c.img, cls, c.nombre.slice(0, 2).toUpperCase(), c.nombre);
  };
  const iconoObjeto = (id) => icono(cat().objetos[id]?.img, 'mt-item', '?', cat().objetos[id]?.nombre ?? `Objeto ${id}`);
  function tarjeta(titulo, dot = '') {
    const c = el('div', 'card mt-card');
    const hd = el('div', 'cardhd');
    hd.append(el('span', `dot ${dot}`), document.createTextNode(titulo));
    c.append(hd);
    return c;
  }

  // ── Datos de Meta (tier list y fichas) ──
  async function cargarMeta() {
    if (meta && Date.now() - metaEn < 10 * 60 * 1000) return;
    const r = await window.sharkTracker.meta.tier();
    if (r?.estado === 'ok') { meta = r; metaEn = Date.now(); }
  }
  function ficha(id, rol) {
    if (!id || !rol) return null;
    const k = `${id}:${rol}`;
    const f = fichas.get(k);
    if (f === undefined) {
      fichas.set(k, 'cargando');
      window.sharkTracker.meta.campeon(id, rol).then((r) => {
        fichas.set(k, r?.estado === 'ok' ? r.datos : 'error');
        pintar(true);
      });
      return null;
    }
    return typeof f === 'object' ? f : null;
  }

  // Build adaptada a los rivales que ya fijaron (se recalcula cuando fija otro).
  function adaptada(id, rol, f) {
    const rivales = (estado.rivales ?? []).map((r) => r.campeon).filter(Boolean);
    if (!f || !rivales.length) return null;
    const k = `${id}:${rol}:${[...rivales].sort().join(',')}`;
    const a = adaptadas.get(k);
    if (a === undefined) {
      adaptadas.set(k, 'cargando');
      window.sharkTracker.meta.adaptar(f, id, rivales).then((r) => { adaptadas.set(k, r ?? 'error'); pintar(true); });
      return null;
    }
    return typeof a === 'object' ? a : null;
  }

  // ── Roles ──
  const miRol = () => estado.yo?.rol ?? meta?.rol ?? null;
  const sinRoles = () => SIN_ROLES.has(estado.cola);
  // Rol estimado de cada rival (el cliente no lo dice): el rol donde más se juega cada campeón.
  function rolesRivales() {
    const libres = new Set(Object.keys(ROL_ES));
    const res = new Map();
    const conCampeon = (estado.rivales ?? []).filter((r) => r.campeon);
    for (const r of conCampeon) if (r.rol) { res.set(r.campeon, r.rol); libres.delete(r.rol); }
    const opciones = [];
    for (const r of conCampeon.filter((x) => !x.rol)) {
      for (const f of filas().filter((x) => x.champion_id === r.campeon)) opciones.push([f.role_rate ?? 0, r.campeon, f.posicion]);
    }
    opciones.sort((a, b) => b[0] - a[0]);
    for (const [, id, pos] of opciones) if (!res.has(id) && libres.has(pos)) { res.set(id, pos); libres.delete(pos); }
    return res;
  }
  const rivalDeLinea = () => {
    const rol = miRol();
    for (const [id, pos] of rolesRivales()) if (pos === rol) return id;
    return null;
  };
  const ocupados = () => new Set([
    ...(estado.bans?.nuestros ?? []), ...(estado.bans?.suyos ?? []),
    ...(estado.aliados ?? []).map((a) => a.campeon), ...(estado.rivales ?? []).map((r) => r.campeon),
  ].filter(Boolean));

  // ── Pintar ──
  function chipCampeon(id, detalle, destacado = false) {
    const c = el('div', `ev-chip${destacado ? ' dest' : ''}`);
    c.append(iconoCampeon(id, 'mt-cico sm'), el('span', 'ev-chipn', campeon(id).nombre), el('span', 'ev-chipd', detalle));
    return c;
  }
  function columna(titulo, hijos, vacio) {
    const col = el('div', 'ev-col');
    col.append(el('div', 'ev-colt', titulo));
    if (hijos.length) col.append(...hijos); else col.append(el('div', 'mt-vacio sm', vacio));
    return col;
  }

  // Tus campeones en ese rol: primero los que más jugaste ahí en los últimos 30 días, después
  // tus top maestrías que se juegan en ese rol (role_rate ≥ 15 %).
  function misCampeonesEn(rol) {
    const jugados = (meta?.jugadosPorRol?.[rol] ?? []).map((x) => x.id);
    const maestrias = (meta?.misCampeones ?? []).filter((id) => (fila(id, rol)?.role_rate ?? 0) >= 0.15);
    return [...new Set([...jugados, ...maestrias])];
  }

  function cardPicks(rol) {
    const c = tarjeta('Picks recomendados');
    const fuera = ocupados();
    const tuyos = misCampeonesEn(rol).filter((id) => !fuera.has(id)).slice(0, 3)
      .map((id, i) => { const f = fila(id, rol); return chipCampeon(id, `${TIERS[f?.tier]?.[0] ?? '–'} · ${pct(wr(f))}`, i === 0); });
    const delMeta = filas().filter((f) => f.posicion === rol && !fuera.has(f.champion_id)).slice(0, 3)
      .map((f) => chipCampeon(f.champion_id, `${TIERS[f.tier]?.[0] ?? '–'} · ${pct(wr(f))}`));
    const grid = el('div', 'ev-cols');
    grid.append(columna('Tus campeones', tuyos, `No jugaste de ${ROL_ES[rol]} en los últimos 30 días.`),
      columna(`Meta · ${ROL_ES[rol]}`, delMeta, 'Sin datos de Meta todavía.'));
    const rival = rivalDeLinea();
    if (rival) {
      const fr = ficha(rival, rol);
      const lista = (fr?.te_cuesta ?? []).filter((x) => !fuera.has(x.champion_id)).slice(0, 3)
        .map((x) => chipCampeon(x.champion_id, `le gana ${pct(1 - x.winrate)}`));
      grid.append(columna(`Le ganan a ${campeon(rival).nombre}`, lista, fr ? 'Pocas partidas para saberlo.' : 'Cargando…'));
    }
    c.append(grid);
    return c;
  }

  function cardBans(rol) {
    const c = tarjeta('Bans recomendados', 'dot-err');
    const fuera = ocupados();
    const ref = estado.yo?.campeon || estado.yo?.intencion
      || misCampeonesEn(rol)[0] || null;
    const grid = el('div', 'ev-cols');
    if (ref) {
      const f = ficha(ref, rol);
      const base = wr(fila(ref, rol)) ?? 0.5;
      const lista = (f?.te_cuesta ?? []).filter((x) => !fuera.has(x.champion_id)).slice(0, 3)
        .map((x) => chipCampeon(x.champion_id, `${((x.winrate - base) * 100).toFixed(1).replace('.', ',')}% vs ti`));
      grid.append(columna(`Le cuestan a tu ${campeon(ref).nombre}`, lista, f ? 'Pocas partidas para saberlo.' : 'Cargando…'));
    }
    // No sugerir banear tu propio campeón (el que tienes en mente o tus más jugados).
    const vistos = new Set([ref, ...misCampeonesEn(rol), ...(meta?.misCampeones ?? [])].filter(Boolean));
    const baneados = [...filas()].sort((a, b) => (b.ban_rate ?? 0) - (a.ban_rate ?? 0))
      .filter((f) => !fuera.has(f.champion_id) && !vistos.has(f.champion_id) && vistos.add(f.champion_id))
      .slice(0, 3).map((f) => chipCampeon(f.champion_id, `${pct(f.ban_rate, 0)} ban`));
    grid.append(columna('Más baneados', baneados, 'Sin datos de Meta todavía.'));
    c.append(grid);
    return c;
  }

  // El aviso entra con un fundido solo justo después de aparecer (la vista se repinta seguido).
  const reciente = (a, ms = 400) => a?.t && Date.now() - a.t < ms;
  function aviso(tipo) {
    const a = avisos[tipo];
    if (!a || a.cargando) return null;
    return el('div', `ev-aviso ${a.ok ? 'ok' : 'mal'}${reciente(a) ? ' entra' : ''}`, a.texto);
  }
  // El botón muestra su propio estado: "Importando…" → "✓ Listo" (2,5 s) → su texto.
  const textoBoton = {}; // último texto pintado por tipo, para animar solo cuando cambia
  function boton(texto, tipo, accion) {
    const a = avisos[tipo];
    const hecho = a?.ok && reciente(a, 2500);
    const etiqueta = a?.cargando ? 'Importando…' : hecho ? '✓ Listo' : texto;
    const b = el('button', `ev-btn${hecho ? ' hecho' : ''}`);
    const span = el('span', textoBoton[tipo] !== undefined && textoBoton[tipo] !== etiqueta ? 'cambia' : null, etiqueta);
    textoBoton[tipo] = etiqueta;
    b.append(span);
    b.type = 'button';
    b.disabled = !!a?.cargando;
    b.addEventListener('click', async () => {
      avisos[tipo] = { cargando: true };
      pintar(true);
      const r = await accion();
      const texto = r?.reemplazada ? `✓ Página de runas creada en lugar de "${r.reemplazada}" (no había hueco).` : (TEXTO_OK[tipo] ?? TEXTO_OK.runas);
      avisos[tipo] = r?.ok ? { ok: true, texto, t: Date.now() } : { ok: false, texto: r?.error ?? 'No se pudo.', t: Date.now() };
      pintar(true);
      if (r?.ok) setTimeout(() => pintar(true), 2600); // vuelve a su texto
    });
    return b;
  }
  const TEXTO_OK = {
    runas: '✓ Página de runas creada y seleccionada en el cliente.',
    hechizos: '✓ Hechizos puestos (tu Destello se queda en su tecla).',
    build: '✓ Set de objetos creado: lo verás en la tienda del juego.',
    buildAdaptada: '✓ Set adaptado creado: arriba del todo verás "Contra este equipo".',
    planRunas: '✓ Página de runas del plan creada y seleccionada en el cliente.',
    planBuild: '✓ Set del plan creado: arriba del todo verás "Plan de partida".',
  };

  // ── Plan de partida con IA ──
  // La IA elige entre las opciones reales (build y runas de OP.GG, enfrentamiento y build
  // adaptada) cruzándolas con las dos composiciones y con tu estilo de los últimos 30 días.
  // Se pide con el botón o, si lo activas, solo al fijar campeón; se puede actualizar una
  // vez cuando terminan de elegir los rivales. Nada se importa sin pulsar su botón.
  // Solo para cuentas con sesión de Discord y cuenta de LoL vinculada (la Edge Function lo
  // exige igual). Sin eso la tarjeta no aparece y En Vivo queda como siempre, con OP.GG.
  let iaDisponible = false;
  const revisarIA = (s) => { iaDisponible = !!s?.loggedIn && !!s.player; };
  const planes = new Map(); // `${id}:${rol}` → { estado, plan, paginas, uso, estilo, gasto, rivales: 'ids' }
  let planAuto = true;
  const TEXTO_PLAN = {
    sin_sesion: 'Inicia sesión para generar el plan.',
    sin_cuenta: 'Tu Discord no tiene una cuenta de LoL vinculada en SharkTracker.',
    sin_key: 'Falta configurar la key de Claude en Supabase.',
    limite_dia: 'Llegaste al límite de gasto de hoy: mañana vuelve a estar disponible.',
    limite_mes: 'El grupo llegó al límite de gasto del mes.',
    sin_plan: 'La IA no devolvió un plan completo. Prueba otra vez.',
    sin_datos: 'Faltan los datos de Meta de tu campeón.',
    ocupado: 'La IA está ocupada. Prueba en unos segundos.',
  };
  const rivalesFijados = () => (estado.rivales ?? []).map((r) => r.campeon).filter(Boolean).sort((a, b) => a - b);
  function pedirPlan(id, rol, f) {
    const k = `${id}:${rol}`;
    const rivales = rivalesFijados();
    const linea = rivalDeLinea();
    const m = linea ? matchups.get(`${id}:${rol}:${linea}`) : null;
    const a = adaptadas.get(`${id}:${rol}:${[...rivales].sort().join(',')}`);
    planes.set(k, { ...(planes.get(k) ?? {}), estado: 'cargando', rivales: rivales.join(',') });
    pintar(true);
    window.sharkTracker.meta.plan({
      campeon: id, rol, rivales, aliados: (estado.aliados ?? []).map((x) => x.campeon).filter(Boolean), rivalLinea: linea,
      ficha: f, matchup: typeof m === 'object' ? m : null, adaptada: typeof a === 'object' ? a : null,
    }).then((r) => {
      const previo = planes.get(k) ?? {};
      // Si falla una actualización, se conserva el plan que ya había.
      planes.set(k, r?.estado === 'ok' ? { ...r, rivales: rivales.join(',') } : { ...previo, estado: previo.plan ? 'ok' : (r?.estado ?? 'error'), fallo: r?.estado ?? 'error' });
      pintar(true);
    });
  }
  function cardPlan(id, rol, f) {
    const k = `${id}:${rol}`;
    const p = planes.get(k);
    if (!iaDisponible || ['sin_sesion', 'sin_cuenta'].includes(p?.estado)) return null;
    const c = tarjeta('Plan de partida · IA', 'dot-carga');
    const rivales = rivalesFijados();
    // ¿Ya están los datos que la IA necesita? (la guía del rival de línea y la build adaptada, si aplican)
    const linea = rivalDeLinea();
    const m = linea ? matchup(id, rol, linea) : null;
    const listo = !!f && !(linea && (m === null || m === 'cargando')) && !(rivales.length && !adaptada(id, rol, f));
    const completo = rivales.length >= 5;
    const hayNuevos = p?.plan && p.rivales !== rivales.join(',');
    // Solo: al fijar campeón y, una vez más, cuando ya eligieron los cinco rivales.
    if (planAuto && listo && p?.estado !== 'cargando' && (!p || (hayNuevos && completo && !p.completo))) {
      setTimeout(() => { if (!planes.get(k) || planes.get(k).estado !== 'cargando') { pedirPlan(id, rol, f); const x = planes.get(k); if (x) x.completo = completo; } }, 0);
    }
    const generar = (texto) => {
      const b = el('button', 'ev-btn', texto);
      b.type = 'button';
      b.disabled = !listo;
      b.addEventListener('click', () => pedirPlan(id, rol, f));
      return b;
    };
    if (!p?.plan) {
      if (p?.estado === 'cargando') { c.append(el('div', 'mt-vacio', 'Preparando tu plan: cruzando las dos composiciones con tu estilo…')); return c; }
      c.append(el('div', 'mt-vacio', p ? (TEXTO_PLAN[p.estado] ?? 'No se pudo generar el plan. Prueba otra vez.')
        : 'La IA cruza tu campeón, las dos composiciones y tu estilo de los últimos 30 días, y elige entre las builds y runas de OP.GG. No inventa objetos: solo escoge y te explica por qué.'));
      const acc = el('div', 'ev-acciones');
      acc.append(generar(listo ? 'Generar plan' : 'Cargando datos…'));
      c.append(acc, filaAuto());
      return c;
    }
    const plan = p.plan;
    const linea3 = (etq, texto) => { const fl = el('div', 'pl-fila'); fl.append(el('div', 'pl-etq', etq), el('div', 'pl-txt', texto)); return fl; };
    c.append(linea3(rol === 'jungle' ? 'Jungla' : 'Línea', plan.linea), linea3('Equipo', plan.composicion), linea3('Evita', plan.evita));
    const eleccion = (nodoIcono, titulo, motivo) => {
      const fl = el('div', 'ev-adapt');
      const t = el('div');
      t.append(el('div', 'ev-adapt-t', titulo), el('div', 'mt-pasod', motivo));
      fl.append(nodoIcono, t);
      return fl;
    };
    const pagina = plan.runas ? p.paginas?.[plan.runas.opcion - 1] : null;
    if (pagina) c.append(eleccion(icono(cat().runas[pagina.runas_principales[0]]?.img, 'mt-item', '?', plan.runas.clave), `Runas: ${plan.runas.clave}`, plan.runas.motivo));
    if (plan.botas) c.append(eleccion(iconoObjeto(plan.botas.id), `Botas: ${plan.botas.nombre}`, plan.botas.motivo));
    plan.objetos.forEach((o, i) => c.append(eleccion(iconoObjeto(o.id), `${i + 1}.º situacional: ${o.nombre}`, o.motivo)));
    if (plan.alternativa) c.append(el('div', 'pl-alt', `Si cambia la partida: ${plan.alternativa}`));

    const acc = el('div', 'ev-acciones');
    if (pagina) {
      acc.append(boton('Importar runas del plan', 'planRunas', () => api().importarRunas({
        nombre: campeon(id).nombre, principal: pagina.principal, secundaria: pagina.secundaria,
        runas: [...pagina.runas_principales, ...(pagina.runas_secundarias ?? []), ...(pagina.fragmentos ?? [])],
      })));
    }
    const elegidos = [plan.botas?.id, ...plan.objetos.map((o) => o.id)].filter(Boolean);
    if (elegidos.length) {
      acc.append(boton('Importar build del plan', 'planBuild', () => api().importarBuild({
        championId: id,
        titulo: `${campeon(id).nombre} ${ROL_ES[rol] ?? ''} (plan)`.replace('  ', ' '),
        bloques: [
          { titulo: 'Plan de partida', items: elegidos },
          { titulo: 'Inicio', items: f?.inicio?.ids ?? [] }, { titulo: 'Core', items: f?.core?.ids ?? [] }, { titulo: 'Botas', items: f?.botas?.ids ?? [] },
          { titulo: '4.º objeto (elige uno)', items: (f?.cuarto ?? []).map((g) => g.ids[0]) },
          { titulo: '5.º objeto (elige uno)', items: (f?.quinto ?? []).map((g) => g.ids[0]) },
          { titulo: '6.º objeto (elige uno)', items: (f?.sexto ?? []).map((g) => g.ids[0]) },
        ],
      })));
    }
    if (p.estado === 'cargando') acc.append(el('span', 'mt-pasod', 'Actualizando…'));
    else if (hayNuevos) acc.append(generar('Actualizar con los rivales nuevos'));
    c.append(acc);
    for (const t of ['planRunas', 'planBuild']) { const av = aviso(t); if (av) c.append(av); }
    const pie = [
      p.estilo ? `Con tus ${p.estilo.rol} partidas en el rol y ${p.estilo.campeon} con ${campeon(id).nombre} (30 días)` : '',
      p.uso ? `US$ ${Number(p.uso.usd).toFixed(3)}` : '',
      p.gasto ? `mes del grupo: US$ ${Number(p.gasto.mes_total).toFixed(2)} de ${p.gasto.limite_mes}` : '',
      p.fallo ? 'la última actualización falló' : '',
    ].filter(Boolean).join(' · ');
    if (pie) c.append(el('div', 'pl-pie', pie));
    c.append(filaAuto());
    return c;
  }
  // Interruptor: generar el plan solo, sin pulsar el botón (gasta en cada selección).
  function filaAuto() {
    const fl = el('div', 'pl-auto');
    const sw = el('button', `sw${planAuto ? ' on' : ''}`);
    sw.type = 'button';
    sw.setAttribute('role', 'switch');
    sw.setAttribute('aria-checked', String(planAuto));
    sw.setAttribute('aria-label', 'Generar el plan solo al fijar campeón');
    sw.addEventListener('click', async () => {
      const aj = await window.sharkTracker.ajustes.set({ plan: { solo: !planAuto } });
      planAuto = aj?.plan?.solo !== false;
      pintar(true);
    });
    fl.append(el('span', 'mt-pasod', 'Generarlo solo en cada selección'), sw);
    return fl;
  }

  // ── Contra tu rival de línea (guía de enfrentamiento de OP.GG, todos los elos) ──
  // Quién gana la línea, el consejo de OP.GG, lo que más funciona contra él y hasta 3
  // páginas de runas para elegir (cada una con su botón).
  const matchups = new Map(); // `${id}:${rol}:${rival}` → datos | 'cargando' | 'error'
  function matchup(id, rol, rival) {
    if (!id || !rol || !rival) return null;
    const k = `${id}:${rol}:${rival}`;
    const m = matchups.get(k);
    if (m === undefined) {
      matchups.set(k, 'cargando');
      window.sharkTracker.meta.matchup(id, rol, rival).then((r) => { matchups.set(k, r?.estado === 'ok' ? r.datos : 'error'); pintar(true); });
      return null;
    }
    return m;
  }
  function cardMatchup(id, rol) {
    const rival = rivalDeLinea();
    if (!rival) return null;
    const c = tarjeta(`Contra ${campeon(rival).nombre}`, 'dot-err');
    const m = matchup(id, rol, rival);
    if (m === null || m === 'cargando') { c.append(el('div', 'mt-vacio', 'Cargando el enfrentamiento…')); return c; }
    if (m === 'error') { c.append(el('div', 'mt-vacio', 'OP.GG no tiene datos de este enfrentamiento.')); return c; }
    const cab = el('div', 'ev-vs');
    cab.append(iconoCampeon(id, 'mt-cico'), el('span', 'ev-vsx', 'vs'), iconoCampeon(rival, 'mt-cico'));
    const info = el('div', 'mt-fnom');
    info.append(el('b', null, m.winrate != null ? `Tu winrate contra él: ${pct(m.winrate)}` : 'Enfrentamiento'),
      el('span', null, `${m.partidas.toLocaleString('es')} partidas · todos los elos`));
    cab.append(info);
    c.append(cab);
    const datos = el('div', 'ev-vsdatos');
    const linea = (t, quien) => {
      const s = el('span', `ev-chip ${quien === 'tu' ? 'tu' : quien === 'rival' ? 'rival' : ''}`, t);
      datos.append(s);
    };
    if (m.ventaja) linea(m.ventaja === 'tu' ? 'Tú ganas la línea' : 'Él gana la línea', m.ventaja);
    if (m.solo_kills) linea(m.solo_kills === 'tu' ? 'Tú matas más en solitario' : 'Él mata más en solitario', m.solo_kills);
    if (m.estilo) linea(`Juega ${m.estilo}`, null);
    if (datos.childNodes.length) c.append(datos);
    if (m.consejo) {
      const tip = el('div', 'ev-tip');
      // v0.9: la función meta lo traduce al español (consejo_idioma: 'es'); si no pudo, queda en inglés.
      tip.append(el('div', 'mt-subt', m.consejo_idioma === 'es' ? 'Consejo de OP.GG' : 'Consejo de OP.GG (en inglés)'), el('div', null, m.consejo));
      c.append(tip);
    }
    // Lo que más se usa contra él.
    const fila = (titulo, g) => {
      if (!g) return;
      const f = el('div', 'mt-situ');
      f.append(el('span', 'mt-situt', titulo));
      const ic = el('div', 'mt-items');
      for (const it of g.ids) ic.append(titulo === 'Hechizos' ? icono(cat().hechizos[it]?.img, 'mt-item', '?', cat().hechizos[it]?.nombre ?? '') : iconoObjeto(it));
      f.append(ic, el('span', 'mt-pasod', `${pct(g.pickrate, 0)} lo usa · ${pct(g.winrate)} WR`));
      c.append(f);
    };
    c.append(el('div', 'mt-subt', 'Contra él se usa'));
    fila('Hechizos', m.hechizos?.[0]);
    fila('Botas', m.botas?.[0]);
    fila('Inicio', m.inicio);
    fila('Core', m.core?.[0]);
    if (m.maximizar) c.append(el('div', 'mt-pasod', `Subir primero: ${m.maximizar.orden.join(' > ')}`));
    // Páginas de runas para elegir.
    if (m.runas?.length) {
      c.append(el('div', 'mt-subt', 'Runas contra él (elige una)'));
      m.runas.forEach((ru, i) => {
        const f = el('div', 'ev-runa');
        const clave = cat().runas[ru.runas_principales[0]];
        f.append(icono(clave?.img, 'mt-rico clave', '?', clave?.nombre ?? ''), icono(cat().runas[ru.secundaria]?.img, 'mt-rico sm', '?', cat().runas[ru.secundaria]?.nombre ?? ''));
        const t = el('div', 'mt-fnom');
        t.append(el('b', null, clave?.nombre ?? 'Runas'), el('span', null, `${cat().runas[ru.principal]?.nombre ?? ''} + ${cat().runas[ru.secundaria]?.nombre ?? ''} · ${pct(ru.pickrate, 0)} · ${pct(ru.winrate)} WR`));
        f.append(t, boton('Importar', `runasVs${i}`, () => api().importarRunas({
          nombre: `${campeon(id).nombre} vs ${campeon(rival).nombre}`, principal: ru.principal, secundaria: ru.secundaria,
          runas: [...ru.runas_principales, ...ru.runas_secundarias, ...(ru.fragmentos ?? [])],
        })));
        c.append(f);
        const a = aviso(`runasVs${i}`); if (a) c.append(a);
      });
    }
    return c;
  }

  function cardRunas(id, rol, f) {
    // ARAM Caos no lleva runas: la tarjeta queda solo con hechizos y habilidades.
    const sinRunas = rol === 'aram' && estado.cola === COLA_ARAM_CAOS;
    const c = tarjeta(sinRunas ? 'Hechizos y habilidades' : 'Runas y hechizos', 'dot-carga');
    if (!f) { c.append(el('div', 'mt-vacio', sinRunas ? 'Cargando…' : 'Cargando runas…')); return c; }
    const ru = sinRunas ? null : f.runas;
    if (ru) {
      const fila1 = el('div', 'mt-runas');
      const rama = (estilo, ids, principal) => {
        const b = el('div', 'mt-rama');
        const t = el('div', 'mt-ramat');
        const e = cat().runas[estilo];
        t.append(icono(e?.img, 'mt-rico sm'), document.createTextNode(e?.nombre ?? ''));
        const ic = el('div', 'mt-ricos');
        ids.forEach((rid, i) => ic.append(icono(cat().runas[rid]?.img, `mt-rico${principal && i === 0 ? ' clave' : ''}`, '?', cat().runas[rid]?.nombre ?? '')));
        b.append(t, ic);
        return b;
      };
      fila1.append(rama(ru.principal, ru.runas_principales, true), rama(ru.secundaria, ru.runas_secundarias, false));
      const frag = el('div', 'mt-frag');
      for (const x of ru.fragmentos ?? []) frag.append(el('span', 'mt-chip', FRAGMENTOS[x] ?? `#${x}`));
      c.append(fila1, frag, el('div', 'mt-pasod', `${pct(ru.winrate)} WR · ${rol === 'aram' ? 'ARAM, todos los elos' : 'Esmeralda+'}`));
      const acc = el('div', 'ev-acciones');
      acc.append(boton('Importar runas', 'runas', () => api().importarRunas({
        nombre: campeon(id).nombre, principal: ru.principal, secundaria: ru.secundaria,
        runas: [...ru.runas_principales, ...ru.runas_secundarias, ...(ru.fragmentos ?? [])],
      })));
      c.append(acc);
      const a = aviso('runas'); if (a) c.append(a);
    }
    if (f.hechizos) {
      const h = el('div', 'ev-hech');
      const ic = el('div', 'mt-items');
      for (const sid of f.hechizos.ids) ic.append(icono(cat().hechizos[sid]?.img, 'mt-item', '?', cat().hechizos[sid]?.nombre ?? ''));
      h.append(ic, el('span', 'mt-pasod', `${f.hechizos.ids.map((s) => cat().hechizos[s]?.nombre ?? s).join(' + ')} · ${pct(f.hechizos.winrate)} WR`));
      h.append(boton('Poner hechizos', 'hechizos', () => api().ponerHechizos(f.hechizos.ids)));
      c.append(h);
      const a = aviso('hechizos'); if (a) c.append(a);
    }
    // Habilidades: cuál subir primero y el orden nivel por nivel (mismo dibujo que Meta).
    // En partida, el overlay señala la que toca al subir de nivel.
    if (f.maximizar) {
      const ord = el('div', 'mt-max');
      f.maximizar.orden.forEach((k, i) => { if (i) ord.append(el('span', 'mt-flecha', '›')); ord.append(el('span', 'mt-tecla', k)); });
      c.append(el('div', 'mt-subt', 'Subir primero'), ord);
    }
    if (f.habilidades?.orden?.length) {
      const niv = el('div', 'mt-niveles');
      f.habilidades.orden.slice(0, 18).forEach((k, i) => {
        const n = el('div', `mt-nivel k${k}`);
        n.append(el('span', null, String(i + 1)), el('b', null, k));
        niv.append(n);
      });
      c.append(el('div', 'mt-subt', 'Orden por nivel'), niv);
    }
    return c;
  }

  function cardBuild(id, rol, f) {
    const c = tarjeta(rol === 'aram' ? 'Build de ARAM' : 'Build recomendada', 'dot-pos');
    if (!f) { c.append(el('div', 'mt-vacio', 'Cargando build…')); return c; }
    if (rol === 'aram') {
      c.append(el('div', 'mt-pasod', estado.cola === COLA_ARAM_CAOS
        ? 'Build de ARAM normal: OP.GG no tiene datos aparte de ARAM Caos, y tus aumentos pueden pedir otros objetos.'
        : 'Lo más usado en ARAM, todos los elos.'));
    }
    const orden = el('div', 'mt-build');
    const paso = (titulo, g) => {
      if (!g) return;
      const col = el('div', 'mt-paso');
      const iconos = el('div', 'mt-items');
      g.ids.forEach((it, i) => { if (i) iconos.append(el('span', 'mt-flecha', '›')); iconos.append(iconoObjeto(it)); });
      col.append(el('div', 'mt-pasot', titulo), iconos, el('div', 'mt-pasod', `${pct(g.winrate)} WR`));
      orden.append(col);
    };
    paso('Inicio', f.inicio); paso('Core', f.core); paso('Botas', f.botas);
    c.append(orden);
    const a = adaptada(id, rol, f);
    const estrella = new Set(a?.estrella ?? []);
    const situ = [['4.º', f.cuarto], ['5.º', f.quinto], ['6.º', f.sexto]].filter(([, l]) => l?.length);
    if (situ.length) {
      c.append(el('div', 'mt-subt', 'Situacionales, según la partida'));
      for (const [t, lista] of situ) {
        const fl = el('div', 'mt-situ');
        fl.append(el('span', 'mt-situt', `${t} objeto`));
        for (const g of lista.slice(0, 3)) {
          const op = el('div', 'mt-op');
          const encaja = estrella.has(Number(g.ids[0]));
          if (encaja) { op.classList.add('ev-estrella'); op.title = 'Encaja con este equipo rival'; }
          op.append(iconoObjeto(g.ids[0]), el('span', null, `${encaja ? '★ ' : ''}${pct(g.winrate)}`));
          fl.append(op);
        }
        c.append(fl);
      }
    }
    // ── Contra este equipo ──
    const rivalesFijados = (estado.rivales ?? []).filter((r) => r.campeon).length;
    const cambios = a ? [...a.sugerencias.map((s) => ({ item: s.item, titulo: s.titulo, motivo: s.motivo, deOpgg: s.deOpgg })),
      ...(a.botas ? [{ item: a.botas.item, titulo: 'Botas', motivo: a.botas.motivo, deOpgg: false }] : [])] : [];
    c.append(el('div', 'mt-subt', 'Contra este equipo'));
    // En ARAM los rivales no se ven en la selección: la build se adapta ya en partida (Ctrl + X).
    if (!rivalesFijados) c.append(el('div', 'mt-pasod', rol === 'aram' ? 'En ARAM los rivales se ven al empezar la partida: ahí tu build (Ctrl + X) se adapta a ellos.' : 'Aparece cuando los rivales fijen su campeón.'));
    else if (!a) c.append(el('div', 'mt-pasod', 'Analizando a los rivales…'));
    else {
      if (a.resumen) c.append(el('div', 'ev-adapt-res', `${a.resumen}${rivalesFijados < 5 ? ` (${rivalesFijados} de 5 rivales)` : ''}`));
      if (!cambios.length) c.append(el('div', 'mt-pasod', 'La build de OP.GG ya encaja con este equipo.'));
      for (const x of cambios) {
        const fl = el('div', 'ev-adapt');
        const txt = el('div');
        txt.append(el('div', 'ev-adapt-t', `${x.titulo}: ${cat().objetos[x.item]?.nombre ?? x.item}`),
          el('div', 'mt-pasod', `${x.motivo}${x.deOpgg ? ' · de los situacionales de OP.GG' : ''}`));
        fl.append(iconoObjeto(x.item), txt);
        c.append(fl);
      }
    }

    const bloquesBase = [
      { titulo: 'Inicio', items: f.inicio?.ids ?? [] },
      { titulo: 'Core', items: f.core?.ids ?? [] },
      { titulo: 'Botas', items: f.botas?.ids ?? [] },
      { titulo: '4.º objeto (elige uno)', items: (f.cuarto ?? []).map((g) => g.ids[0]) },
      { titulo: '5.º objeto (elige uno)', items: (f.quinto ?? []).map((g) => g.ids[0]) },
      { titulo: '6.º objeto (elige uno)', items: (f.sexto ?? []).map((g) => g.ids[0]) },
    ];
    const titulo = `${campeon(id).nombre} ${ROL_ES[rol] ?? ''}`.trim();
    const acc = el('div', 'ev-acciones');
    const mapa = rol === 'aram' ? 12 : 11; // el set aparece en la tienda de ese mapa
    acc.append(boton('Importar build', 'build', () => api().importarBuild({ championId: id, titulo, bloques: bloquesBase, mapa })));
    if (cambios.length) {
      acc.append(boton('Importar build adaptada', 'buildAdaptada', () => api().importarBuild({
        championId: id,
        titulo: `${titulo} (adaptada)`,
        mapa,
        bloques: [{ titulo: 'Contra este equipo', items: cambios.map((x) => x.item) }, ...bloquesBase],
      })));
    }
    c.append(acc);
    for (const t of ['build', 'buildAdaptada']) { const av = aviso(t); if (av) c.append(av); }
    return c;
  }

  function filaJugador(id, arriba, abajo, extra) {
    const f = el('div', 'ev-fila');
    const t = el('div', 'mt-fnom');
    t.append(el('b', null, arriba), el('span', null, abajo));
    f.append(iconoCampeon(id, 'mt-cico'), t);
    if (extra) f.append(extra);
    return f;
  }
  function bansTira(lista) {
    const t = el('div', 'ev-bans');
    for (const id of lista ?? []) t.append(iconoCampeon(id, 'mt-cico sm ev-ban'));
    if (!(lista ?? []).length) t.append(el('span', 'mt-pasod', 'Sin baneos todavía'));
    return t;
  }

  function cardAliados() {
    const c = tarjeta('Tu equipo');
    c.append(el('div', 'ev-colt', 'Baneos'), bansTira(estado.bans?.nuestros));
    for (const a of estado.aliados ?? []) {
      const id = a.campeon || a.intencion;
      const nombreCamp = a.campeon ? campeon(a.campeon).nombre : a.intencion ? `pensando en ${campeon(a.intencion).nombre}` : 'Eligiendo…';
      const amigo = a.nombre ? amigos.get(a.nombre.toLowerCase()) : undefined;
      // Solo se muestra el nombre si el cliente lo deja ver (en ranked suele estar oculto).
      const quien = a.nombre ? a.nombre.split('#')[0] : 'Aliado';
      const detalle = [a.rol ? ROL_ES[a.rol] : null, amigo?.rango ? `${TIER_ES[amigo.rango.tier] ?? amigo.rango.tier} ${['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(amigo.rango.tier) ? '' : amigo.rango.division ?? ''}`.trim() : null].filter(Boolean).join(' · ');
      const extra = amigo !== undefined ? el('span', 'ev-tag', 'SharkTracker') : null;
      const f = filaJugador(id, nombreCamp, [quien, detalle].filter(Boolean).join(' · '), extra);
      if (!a.campeon) f.classList.add('pend');
      c.append(f);
    }
    return c;
  }

  function cardRivales(miF) {
    const c = tarjeta('Rivales', 'dot-err');
    c.append(el('div', 'ev-colt', 'Baneos'), bansTira(estado.bans?.suyos));
    const roles = rolesRivales();
    const rival = rivalDeLinea();
    const conCampeon = (estado.rivales ?? []).filter((r) => r.campeon);
    for (const r of conCampeon) {
      const pos = roles.get(r.campeon);
      let extra = null;
      if (r.campeon === rival && miF) {
        const base = wr(fila(estado.yo.campeon, miRol())) ?? miF.resumen?.winrate ?? 0.5;
        const m = [...(miF.te_cuesta ?? []), ...(miF.le_ganas ?? [])].find((x) => x.champion_id === r.campeon);
        if (m) {
          const dif = m.winrate - base;
          extra = el('span', `mt-dif ${dif >= 0 ? 'sube' : 'baja'}`, `${dif >= 0 ? '+' : '−'}${Math.abs(dif * 100).toFixed(1).replace('.', ',')}% vs ti`);
        }
      }
      const f = filaJugador(r.campeon, campeon(r.campeon).nombre,
        pos ? `${ROL_ES[pos]}${r.campeon === rival ? ' · tu rival directo' : r.rol ? '' : ' (estimado)'}` : 'Rol sin saber', extra);
      if (r.campeon === rival) f.classList.add('rival');
      c.append(f);
    }
    const faltan = (estado.rivales ?? []).length - conCampeon.length;
    if (faltan > 0) {
      const p = el('div', 'ev-pend');
      for (let i = 0; i < faltan; i++) p.append(el('span', 'ev-pendic', '?'));
      p.append(el('span', 'mt-pasod', esAram() ? 'En ARAM se ven al empezar la partida.' : 'Aparecen al fijar su campeón.'));
      c.append(p);
    }
    return c;
  }

  function actualizarReloj() {
    const n = byId('ev-reloj');
    if (!n) return;
    const s = Math.max(0, reloj.segundos - Math.floor((Date.now() - reloj.desde) / 1000));
    n.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} restantes`;
  }

  // ── Partida en curso (para verla en la app, p. ej. en otro monitor) ──
  // Lo de la pantalla de carga (aliados y rivales) + tu build con lo ya comprado, hasta que
  // termina la partida. Los datos llegan del proceso main (los mismos del overlay).
  let partida = { carga: null, build: null, aumentos: null, misObjetos: [], siguiente: null };
  const hayPartida = () => !!(partida.carga?.aliados?.length || partida.build);
  function textoRango(j) {
    if (j.pendiente) return 'Rango pendiente…';
    if (!j.rango) return 'Sin clasificar';
    const r = j.rango;
    const sinDivision = ['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(r.tier);
    return `${TIER_ES[r.tier] ?? r.tier}${sinDivision ? '' : ' ' + r.division} · ${r.lp} LP${r.cola === 'Flex' ? ' (Flex)' : ''}`;
  }
  // Relación del jugador con su campeón (la calcula la Edge Function pantalla-carga).
  const ETIQUETA_RELACION = {
    primera: ['nuevo', 'Primera vez'],
    nuevo: ['nuevo', 'Nuevo con el campeón'],
    main: ['main', 'Jugando su Main'],
    volviendo: ['volviendo', 'Volviendo a su main'],
    fuera: ['fuera', 'Fuera de su main'],
  };
  function cardEquipo(titulo, dot, lista) {
    const c = tarjeta(titulo, dot);
    const v = partida.carga?.ddVersion;
    for (const j of lista ?? []) {
      const f = el('div', 'ev-fila');
      f.append(icono(v && j.clave ? `https://ddragon.leagueoflegends.com/cdn/${v}/img/champion/${j.clave}.png` : null, 'mt-cico', (j.campeon ?? '?').slice(0, 2).toUpperCase(), j.campeon));
      const t = el('div', 'mt-fnom');
      t.append(el('b', null, j.nombre), el('span', null, `${j.campeon} · ${textoRango(j)}`));
      const tags = [];
      const rel = j.relacion ?? (j.main === true ? 'main' : j.main === false ? 'fuera' : null);
      if (ETIQUETA_RELACION[rel]) tags.push(ETIQUETA_RELACION[rel]);
      if (j.rango?.racha) tags.push(['main', 'Frenesí']);
      if (j.sharktracker) tags.push(['st', 'SharkTracker']);
      if (tags.length) {
        const fila = el('div', 'ev-tags');
        for (const [cls, txt] of tags) fila.append(el('span', `ev-tag ${cls}`, txt));
        t.append(fila);
      }
      f.append(t);
      const n = (j.rango?.victorias ?? 0) + (j.rango?.derrotas ?? 0);
      if (n) f.append(el('span', 'ev-wr', `${Math.round(j.rango.victorias / n * 100)}% · ${n}`));
      c.append(f);
    }
    if (!lista?.length) c.append(el('div', 'mt-vacio', 'Cargando…'));
    return c;
  }
  // ── Aumentos de ARAM Caos ──
  // Los más elegidos con tu campeón, por rareza y en orden de popularidad (sin cifras: Riot no
  // permite enseñar winrates de aumentos). El juego no le dice a la app qué tres te ofrecen:
  // es una lista para consultar. En partida, la IA marca (★) los que encajan con los dos equipos.
  const RAREZAS = [['plata', 'Plata'], ['oro', 'Oro'], ['prismatico', 'Prismático'], ['otros', 'Otros']];
  const TEXTO_AUMENTOS = {
    sin_sesion: 'Inicia sesión para ver los aumentos.',
    sin_cuenta: 'Tu Discord no tiene una cuenta de LoL vinculada en SharkTracker.',
    sin_datos: 'Todavía no hay datos de aumentos con este campeón.',
    opgg_caido: 'No se pudieron cargar los aumentos. Se vuelve a intentar en la próxima selección.',
  };
  const TEXTO_AUMENTOS_IA = {
    sin_key: 'Falta configurar la key de Claude en Supabase.',
    limite_dia: 'Llegaste al límite de gasto de hoy: mañana vuelve a estar disponible.',
    limite_mes: 'El grupo llegó al límite de gasto del mes.',
    ocupado: 'La IA está ocupada. Prueba en unos segundos.',
  };
  const aumentosSel = new Map(); // id de campeón → { estado, lista } | 'cargando'
  function aumentosDe(id) {
    const a = aumentosSel.get(id);
    if (a === undefined) {
      aumentosSel.set(id, 'cargando');
      window.sharkTracker.meta.aumentos(id).then((r) => { aumentosSel.set(id, r ?? { estado: 'error' }); pintar(true); });
      return null;
    }
    return typeof a === 'object' ? a : null;
  }
  function columnasAumentos(lista, ia) {
    const motivos = new Map((ia?.destacados ?? []).map((d) => [d.id, d.motivo]));
    const cols = el('div', 'au-cols');
    for (const [clave, titulo] of RAREZAS) {
      const grupo = lista.filter((a) => a.rareza === clave);
      if (!grupo.length) continue;
      const col = el('div', `au-col au-${clave}`);
      col.append(el('div', 'au-rareza', titulo));
      for (const a of grupo) {
        const fila = el('div', `au-fila${motivos.has(a.id) ? ' au-marcado' : ''}`);
        const t = el('div', 'au-txt');
        t.append(el('div', 'au-nombre', motivos.has(a.id) ? `★ ${a.nombre}` : a.nombre));
        if (motivos.has(a.id)) t.append(el('div', 'au-motivo', motivos.get(a.id)));
        if (a.desc) t.append(el('div', 'au-desc', a.desc));
        fila.append(icono(a.icono, 'au-ico', '', ''), t);
        col.append(fila);
      }
      cols.append(col);
    }
    return cols;
  }
  // En la selección: la lista del campeón que tienes ahora (cambia si lo cambias en el banquillo).
  function cardAumentos(id) {
    const c = tarjeta(`Aumentos más elegidos · ${campeon(id).nombre}`, 'dot-pos');
    c.classList.add('au-card');
    const a = aumentosDe(id);
    if (!a) { c.append(el('div', 'mt-vacio', 'Cargando aumentos…')); return c; }
    if (a.estado !== 'ok') { c.append(el('div', 'mt-vacio', TEXTO_AUMENTOS[a.estado] ?? 'No se pudieron cargar los aumentos.')); return c; }
    c.append(el('div', 'mt-pasod', 'En la partida te ofrecen tres de la misma rareza: búscalos en su columna. Van de más a menos elegidos con tu campeón. '
      + (iaDisponible ? (planAuto ? 'Al empezar la partida, la IA marca los que mejor encajan con los dos equipos.' : 'En la partida puedes pedirle a la IA que marque los que mejor encajan.') : '')));
    c.append(columnasAumentos(a.lista, null));
    return c;
  }
  // En partida: la misma lista con lo que marcó la IA para estos dos equipos.
  function cardAumentosPartida() {
    const a = partida.aumentos;
    if (!a) return null;
    const c = tarjeta(a.campeon ? `Aumentos más elegidos · ${a.campeon}` : 'Aumentos más elegidos', 'dot-pos');
    c.classList.add('au-card');
    if (a.estado === 'cargando') { c.append(el('div', 'mt-vacio', 'Cargando aumentos…')); return c; }
    if (a.estado !== 'ok') { c.append(el('div', 'mt-vacio', TEXTO_AUMENTOS[a.estado] ?? 'No se pudieron cargar los aumentos.')); return c; }
    if (a.ia?.busca) {
      const fl = el('div', 'pl-fila');
      fl.append(el('div', 'pl-etq', 'Busca'), el('div', 'pl-txt', a.ia.busca));
      c.append(fl);
    } else if (a.iaEstado === 'cargando') {
      c.append(el('div', 'mt-vacio sm', 'La IA está mirando los dos equipos…'));
    } else if (iaDisponible) {
      if (a.iaEstado) c.append(el('div', 'mt-vacio sm', TEXTO_AUMENTOS_IA[a.iaEstado] ?? 'La IA no pudo responder. Prueba otra vez.'));
      const acc = el('div', 'ev-acciones');
      const b = el('button', 'ev-btn', 'Pedir a la IA los de esta partida');
      b.type = 'button';
      b.addEventListener('click', () => { b.disabled = true; window.sharkTracker.meta.aumentosIA(); });
      acc.append(b);
      c.append(acc);
    }
    c.append(el('div', 'mt-pasod', `Te ofrecen tres de la misma rareza: búscalos en su columna. Van de más a menos elegidos con tu campeón${a.ia ? '; ★ = lo que marcó la IA para esta partida' : ''}. En partida, Ctrl + X muestra esta lista.`));
    c.append(columnasAumentos(a.lista, a.ia));
    return c;
  }

  function cardBuildPartida() {
    const d = partida.build;
    const c = tarjeta(d?.estado === 'ok' ? `Tu build · ${d.campeon}` : 'Tu build', 'dot-pos');
    if (!d || d.estado !== 'ok') {
      const AVISO = { sin_modo: 'En este modo no hay build de Meta (solo en la Grieta).', sin_sesion: 'Inicia sesión para ver tu build.', error: 'No se pudo cargar tu build: reintentando…' };
      c.append(el('div', 'mt-vacio', d ? AVISO[d.estado] ?? AVISO.error : 'Preparando tu build…'));
      return c;
    }
    if (d.resumen) c.append(el('div', 'ev-adapt-res', `Rivales: ${d.resumen}`));
    const tengo = new Set((partida.misObjetos ?? []).map(Number));
    const orden = el('div', 'mt-build');
    for (const p of d.pasos) {
      const col = el('div', 'mt-paso');
      const iconos = el('div', 'mt-items');
      p.items.forEach((o, i) => {
        if (i) iconos.append(el('span', 'mt-flecha', '›'));
        const ic = icono(o.img, `mt-item${tengo.has(Number(o.id)) && p.titulo !== 'Inicio' ? ' ev-comprado' : ''}`, '?', o.nombre);
        iconos.append(ic);
      });
      col.append(el('div', 'mt-pasot', `${p.titulo}${p.adaptado ? ' ★' : ''}`), iconos);
      orden.append(col);
    }
    c.append(orden);
    const s = partida.siguiente;
    if (s) {
      const linea = s.componente
        ? `Siguiente: ${s.componente.nombre} (${s.componente.falta ? `faltan ${s.componente.falta}` : '¡ya puedes!'}) → ${s.objetivo.nombre}`
        : `Siguiente: ${s.objetivo.nombre} (${s.objetivo.falta ? `faltan ${s.objetivo.falta}` : '¡ya puedes!'})`;
      c.append(el('div', 'ev-sig', linea));
    }
    for (const m of d.motivos ?? []) c.append(el('div', 'mt-pasod', `★ ${m.nombre}: ${m.motivo}`));
    return c;
  }
  function pintarPartida(caja, sub) {
    sub.textContent = `Partida en curso${partida.carga?.cola ? ` · ${partida.carga.cola}` : ''}`;
    const arriba = el('div', 'ev-grid');
    arriba.append(cardBuildPartida());
    const aumentos = cardAumentosPartida();
    if (aumentos) arriba.append(aumentos);
    const abajo = el('div', 'ev-grid');
    abajo.append(cardEquipo('Tu equipo', 'dot-pos', partida.carga?.aliados), cardEquipo('Rivales', 'dot-err', partida.carga?.rivales));
    caja.append(arriba, abajo);
    cascada(caja);
  }

  function pintar(forzar = false) {
    const k = JSON.stringify({ ...estado, segundos: undefined });
    if (!forzar && k === clave) { actualizarReloj(); return; }
    clave = k;
    const sub = byId('envivo-sub');
    const caja = byId('envivo-cuerpo');
    caja.replaceChildren();
    const nav = document.querySelector('.navitem[data-page="envivo"]');
    nav?.classList.toggle('live', estado.fase === 'ChampSelect' || hayPartida());

    if (!estado.conectado && hayPartida()) { pintarPartida(caja, sub); return; }
    if (!estado.conectado) {
      sub.textContent = 'Abre el cliente de League of Legends: En Vivo se activa sola al entrar a selección de campeones.';
      return;
    }
    if (estado.fase !== 'ChampSelect' && hayPartida()) { pintarPartida(caja, sub); return; }
    if (estado.fase !== 'ChampSelect') {
      sub.textContent = `Cliente conectado · ${FASES[estado.fase] ?? 'en el cliente'}. Se activa sola al entrar a selección de campeones.`;
      return;
    }
    sub.textContent = 'Selección de campeones en curso';

    // Cambió tu campeón: los avisos de los botones ya no aplican.
    if (estado.yo?.campeon !== campeonAvisos) { avisos = {}; campeonAvisos = estado.yo?.campeon; }

    const rol = sinRoles() ? null : miRol();
    const chips = el('div', 'ev-estado');
    const vivo = el('span', 'ev-st live');
    vivo.append(el('span', 'pd'), document.createTextNode('Selección en curso'));
    chips.append(vivo, el('span', 'ev-st', COLAS[estado.cola] ?? 'Partida'));
    if (rol) chips.append(el('span', 'ev-st', `Tu rol: ${ROL_ES[rol]}${estado.yo?.rol ? '' : ' (el de tu perfil)'}`));
    if (estado.yo?.bloqueado && estado.yo.campeon) {
      const ch = el('span', 'ev-st champ');
      ch.append(iconoCampeon(estado.yo.campeon, 'ev-stic'), document.createTextNode(campeon(estado.yo.campeon).nombre));
      chips.append(ch);
    }
    const rl = el('span', 'ev-st gold');
    rl.id = 'ev-reloj';
    chips.append(rl);
    caja.append(chips);
    actualizarReloj();

    const arriba = el('div', 'ev-grid');
    let miF = null;
    if (!rol && esAram() && estado.yo?.campeon) {
      // ARAM y ARAM Caos: la build del campeón que tienes ahora (cambia si lo cambias en el banquillo).
      miF = ficha(estado.yo.campeon, 'aram');
      arriba.append(cardBuild(estado.yo.campeon, 'aram', miF), cardRunas(estado.yo.campeon, 'aram', miF));
      if (estado.cola === COLA_ARAM_CAOS) arriba.append(cardAumentos(estado.yo.campeon));
    } else if (!rol) {
      const t = tarjeta('Recomendaciones');
      t.append(el('div', 'mt-vacio', `En ${COLAS[estado.cola] ?? 'este modo'} no hay roles: las recomendaciones de Meta son de la Grieta (ranked).`));
      arriba.append(t);
    } else if (estado.yo?.bloqueado && estado.yo.campeon) {
      miF = ficha(estado.yo.campeon, rol);
      const plan = cardPlan(estado.yo.campeon, rol, miF);
      if (plan) arriba.append(plan);
      arriba.append(cardRunas(estado.yo.campeon, rol, miF), cardBuild(estado.yo.campeon, rol, miF));
      const vs = cardMatchup(estado.yo.campeon, rol);
      if (vs) arriba.append(vs);
    } else {
      arriba.append(cardPicks(rol), cardBans(rol));
    }
    const abajo = el('div', 'ev-grid');
    abajo.append(cardAliados(), cardRivales(miF));
    caja.append(arriba, abajo);
    // Fijaste campeón: cambian las tarjetas de arriba (picks → runas y build), también entran.
    const fijado = estado.yo?.bloqueado ? estado.yo.campeon : null;
    if (fijado && fijado !== ultimoFijado) entrar();
    ultimoFijado = fijado;
    cascada(caja);
  }

  // Entrada en cascada de las tarjetas: al entrar a selección, al fijar tu campeón o al
  // empezar la carga. La vista se repinta seguido (llegan datos de Meta, del cliente…):
  // si se repinta durante la cascada, sigue donde iba (retraso negativo), no empieza de cero.
  let cascadaDesde = 0;
  let ultimoFijado = null;
  const entrar = () => { cascadaDesde = performance.now(); };
  function cascada(caja) {
    const pasado = performance.now() - cascadaDesde;
    if (pasado > 700) return;
    [...caja.querySelectorAll(':scope > .ev-estado, :scope > .ev-grid > *')].forEach((c, i) => {
      c.style.animationDelay = `${i * 40 - pasado}ms`;
      c.classList.add('ev-entra');
    });
  }

  let fueSeleccion = false;
  async function recibir(e) {
    const entra = e?.fase === 'ChampSelect' && !fueSeleccion;
    fueSeleccion = e?.fase === 'ChampSelect';
    estado = e ?? { conectado: false };
    if (typeof estado.segundos === 'number') reloj = { segundos: estado.segundos, desde: Date.now() };
    if (entra) {
      // Selección nueva: los planes de la partida anterior ya no valen (aunque repitas campeón y rol).
      planes.clear();
      entrar();
      ultimoFijado = null;
      await cargarMeta();
      // La app salta sola a En Vivo al entrar a selección.
      document.querySelector('.navitem[data-page="envivo"]')?.click();
    }
    pintar();
  }

  let iniciado = false;
  async function iniciar() {
    if (iniciado) return;
    iniciado = true;
    api().onEstado(recibir);
    api().onPartida((datos) => {
      const empieza = !hayPartida() && !!datos?.carga?.aliados?.length;
      partida = datos ?? partida;
      // Al empezar la carga de una partida, la app salta sola a En Vivo (como en la selección).
      if (empieza) { entrar(); document.querySelector('.navitem[data-page="envivo"]')?.click(); }
      pintar(true);
    });
    api().partida().then((d) => { if (d) { partida = d; pintar(true); } });
    window.sharkTracker.auth.getState().then((s) => { revisarIA(s); pintar(true); });
    window.sharkTracker.auth.onChanged((s) => { revisarIA(s); pintar(true); });
    window.sharkTracker.ajustes.get().then((aj) => { planAuto = aj?.plan?.solo !== false; pintar(true); });
    window.sharkTracker.ajustes.onChanged((aj) => { planAuto = aj?.plan?.solo !== false; });
    api().amigos().then((lista) => { amigos = new Map((lista ?? []).map((a) => [a.riotId, a.rango])); pintar(true); });
    await cargarMeta();
    recibir(await api().estado());
    setInterval(actualizarReloj, 1000);
  }

  window.enVivo = { iniciar, cargar: () => { cargarMeta().then(() => pintar(true)); } };
})();
