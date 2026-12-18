// "Meta": tier list, builds, runas y counters. Corre en el proceso main.
//
// Los datos vienen de OP.GG pero la app nunca le pregunta: la tier list la
// guarda Supabase cada 6 h (Edge Function meta-tier → tabla meta_tier) y la
// ficha de cada campeón la trae la Edge Function "meta", que la guarda 24 h.
// Aquí se juntan con los catálogos de DDragon en español (nombres e íconos
// de campeones, objetos, runas y hechizos).

const https = require('https');
const auth = require('./auth');
const { adaptar } = require('./build-adaptada');
const { armarPedido, validarPlan } = require('./plan');
const aumentos = require('./aumentos');

const DD = 'https://ddragon.leagueoflegends.com/cdn';
// players.primary_role (web) → posición de OP.GG.
const POS_WEB = { TOP: 'top', JUNGLE: 'jungle', MID: 'mid', ADC: 'adc', SUPPORT: 'support' };
// Rol de una partida (teamPosition de Riot) → rol de Meta.
const POS_PARTIDA = { TOP: 'top', JUNGLE: 'jungle', MIDDLE: 'mid', BOTTOM: 'adc', UTILITY: 'support' };

function getJson(url, timeout = 10000) {
  return new Promise((resolve, reject) => {
    https.get(url, { timeout }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => { try { resolve(JSON.parse(body)); } catch (e) { reject(e); } });
    }).on('error', reject).on('timeout', function () { this.destroy(new Error('timeout')); });
  });
}

// Catálogos en español, una vez por sesión.
let catalogos = null;
async function cargarCatalogos() {
  if (catalogos) return catalogos;
  const version = (await getJson('https://ddragon.leagueoflegends.com/api/versions.json'))[0];
  const base = `${DD}/${version}/data/es_MX`;
  const [campeones, objetos, runas, hechizos] = await Promise.all([
    getJson(`${base}/champion.json`), getJson(`${base}/item.json`),
    getJson(`${base}/runesReforged.json`), getJson(`${base}/summoner.json`),
  ]);
  const c = {};
  for (const x of Object.values(campeones.data ?? {})) {
    c[x.key] = { id: x.id, nombre: x.name, img: `${DD}/${version}/img/champion/${x.id}.png`, tags: x.tags ?? [], info: x.info ?? {} };
  }
  const o = {};
  for (const [id, x] of Object.entries(objetos.data ?? {})) {
    o[id] = {
      nombre: x.name, img: `${DD}/${version}/img/item/${id}.png`,
      tags: x.tags ?? [], oro: x.gold?.total ?? 0,
      desde: (x.from ?? []).map(Number), // receta: componentes
      // Objeto terminado que se compra en la Grieta (para buscar alternativas en el catálogo).
      final: !x.into?.length && x.gold?.purchasable !== false && x.maps?.['11'] !== false && x.inStore !== false
        && !x.requiredChampion && !x.requiredAlly && (x.gold?.total ?? 0) >= 2200,
      heridas: /heridas graves|grievous/i.test(x.description ?? ''),
    };
  }
  const r = {};
  for (const estilo of runas ?? []) {
    r[estilo.id] = { nombre: estilo.name, img: `${DD}/img/${estilo.icon}` };
    for (const fila of estilo.slots ?? []) {
      for (const x of fila.runes ?? []) r[x.id] = { nombre: x.name, img: `${DD}/img/${x.icon}` };
    }
  }
  const h = {};
  for (const x of Object.values(hechizos.data ?? {})) {
    h[x.key] = { nombre: x.name, img: `${DD}/${version}/img/spell/${x.image.full}` };
  }
  catalogos = { version, campeones: c, objetos: o, runas: r, hechizos: h };
  return catalogos;
}

// Tier list de los 5 roles + tu rol principal y tus campeones más jugados.
async function cargarTier() {
  const cliente = auth.client();
  const { data: { session } } = await cliente.auth.getSession();
  if (!session) return { estado: 'sin_sesion' };
  try {
    const [tier, estado, jugador, cat] = await Promise.all([
      cliente.from('meta_tier')
        .select('posicion, champion_id, tier, rank, rank_prev_patch, partidas, victorias, pick_rate, ban_rate, role_rate, is_rip')
        .order('rank'),
      cliente.from('meta_estado').select('parche, actualizado').eq('id', 1).maybeSingle(),
      auth.cuentaActiva().then((data) => ({ data }), () => ({ data: null })),
      cargarCatalogos(),
    ]);
    if (tier.error) throw tier.error;
    let misCampeones = [];
    let jugadosPorRol = {};
    if (jugador.data) {
      const hace30 = new Date(Date.now() - 30 * 86400000).toISOString();
      const [maestrias, partidas] = await Promise.all([
        cliente.from('player_masteries').select('champion').eq('player_id', jugador.data.id).order('rank').limit(5),
        cliente.from('matches').select('ended_at, match_participants!inner(champion, role, player_id)')
          .eq('match_participants.player_id', jugador.data.id).gte('ended_at', hace30)
          .order('ended_at', { ascending: false }).limit(150),
      ]);
      // La base guarda el id interno ("MonkeyKing") → id numérico.
      const porId = Object.fromEntries(Object.entries(cat.campeones).map(([key, x]) => [x.id, Number(key)]));
      // Tus más jugados de los últimos 30 días, por rol (de más a menos partidas).
      const cuenta = {};
      for (const m of partidas.data ?? []) {
        const p = m.match_participants?.[0];
        const rol = POS_PARTIDA[p?.role];
        const id = porId[p?.champion];
        if (!rol || !id) continue;
        cuenta[rol] ??= new Map();
        cuenta[rol].set(id, (cuenta[rol].get(id) ?? 0) + 1);
      }
      jugadosPorRol = Object.fromEntries(Object.entries(cuenta).map(([rol, mapa]) =>
        [rol, [...mapa.entries()].sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ id, partidas: n }))]));
      misCampeones = (maestrias.data ?? []).map((m) => porId[m.champion]).filter(Boolean);
    }
    return {
      estado: 'ok',
      parche: estado.data?.parche ?? null,
      actualizado: estado.data?.actualizado ?? null,
      rol: POS_WEB[jugador.data?.primary_role] ?? 'jungle',
      misCampeones,   // top maestrías
      jugadosPorRol,  // { jungle: [{ id, partidas }], … } de los últimos 30 días
      filas: tier.data ?? [],
      catalogos: cat,
    };
  } catch (e) {
    return { estado: 'error', error: e?.message ?? String(e) };
  }
}

// Ficha de un campeón en un rol (build, runas, hechizos, habilidades, counters).
async function cargarCampeon(championId, posicion) {
  const cliente = auth.client();
  const { data: { session } } = await cliente.auth.getSession();
  if (!session) return { estado: 'sin_sesion' };
  const { data, error } = await cliente.functions.invoke('meta', { body: { champion_id: championId, posicion } });
  if (error) {
    // Motivo real (código HTTP + respuesta de la función) para poder diagnosticar.
    const res = error.context;
    let detalle = error.message;
    try { if (res?.text) detalle = `${res.status} ${(await res.text()).slice(0, 200)}`; } catch { /* sin detalle */ }
    return { estado: 'error', detalle };
  }
  return data;
}

// Enfrentamiento contra tu rival de línea (misma función "meta" con rival_id).
async function cargarMatchup(championId, posicion, rivalId) {
  const cliente = auth.client();
  const { data: { session } } = await cliente.auth.getSession();
  if (!session) return { estado: 'sin_sesion' };
  const { data, error } = await cliente.functions.invoke('meta', { body: { champion_id: championId, posicion, rival_id: rivalId } });
  if (error) return { estado: 'error' };
  return data;
}

// Plan de partida con IA (En Vivo). datos: { campeon, rol, rivales, aliados, rivalLinea, ficha,
// matchup, adaptada }. Aquí se arman las opciones reales (plan.js), la Edge Function
// `plan-partida` les suma tu estilo y llama a Claude, y la respuesta se valida contra esas
// opciones. Devuelve { estado, plan, paginas (para importar las runas elegidas), uso, … }.
async function pedirPlan(datos) {
  const cliente = auth.client();
  const { data: { session } } = await cliente.auth.getSession();
  if (!session) return { estado: 'sin_sesion' };
  const armado = armarPedido(datos, await cargarCatalogos());
  if (!armado) return { estado: 'sin_datos' };
  // Tu estilo sale de la cuenta activa (la abierta en el cliente de League).
  const activa = await auth.cuentaActiva().catch(() => null);
  const { data, error } = await cliente.functions.invoke('plan-partida', { body: { accion: 'plan', pedido: armado.pedido, puuid: activa?.puuid ?? null } });
  if (error) return { estado: 'error' };
  if (data?.estado !== 'ok') return { estado: data?.estado ?? 'error', gasto: data?.gasto ?? null };
  const plan = validarPlan(data.plan, armado.pedido);
  if (!plan) return { estado: 'sin_plan' };
  return { estado: 'ok', plan, paginas: armado.paginas, uso: data.uso ?? null, estilo: data.estilo ?? null, gasto: data.gasto ?? null };
}

// Aumentos de ARAM Caos más elegidos con un campeón (función `meta`, posicion 'aumentos'):
// llegan ordenados por popularidad y sin ninguna cifra. Devuelve { estado, lista }.
async function cargarAumentos(championId) {
  const r = await cargarCampeon(championId, 'aumentos');
  if (r?.estado !== 'ok') return { estado: r?.estado ?? 'error' };
  const lista = aumentos.limpiar(r.datos);
  return lista.length ? { estado: 'ok', lista } : { estado: 'sin_datos' };
}

// La IA marca, entre esos aumentos, los que mejor encajan con los dos equipos de la partida.
// Las opciones las lee la Edge Function de la base (no se mandan desde aquí) y la respuesta se
// valida contra la lista. datos: { championId, campeon, aliados: [nombres], rivales: [nombres], lista }.
async function pedirAumentosIA(datos) {
  const cliente = auth.client();
  const { data: { session } } = await cliente.auth.getSession();
  if (!session) return { estado: 'sin_sesion' };
  const { data, error } = await cliente.functions.invoke('plan-partida', {
    body: { accion: 'aumentos', champion_id: datos.championId, campeon: datos.campeon, aliados: datos.aliados ?? [], rivales: datos.rivales ?? [] },
  });
  if (error) return { estado: 'error' };
  if (data?.estado !== 'ok') return { estado: data?.estado ?? 'error' };
  const ia = aumentos.validarIA(data.aumentos, datos.lista ?? []);
  return ia ? { estado: 'ok', ia, uso: data.uso ?? null } : { estado: 'sin_plan' };
}

// Amigos de SharkTracker (para En Vivo): Riot ID + rango de SoloQ, de la base (0 peticiones a Riot).
async function cargarAmigos() {
  const cliente = auth.client();
  const [jugadores, rangos] = await Promise.all([
    cliente.from('players').select('id, riot_game_name, riot_tag_line'),
    cliente.from('rank_latest').select('player_id, tier, division, lp').eq('queue_type', 'RANKED_SOLO_5x5'),
  ]);
  const rango = new Map((rangos.data ?? []).map((r) => [r.player_id, r]));
  return (jugadores.data ?? []).map((j) => ({
    riotId: `${j.riot_game_name}#${j.riot_tag_line}`.toLowerCase(),
    rango: rango.get(j.id) ?? null,
  }));
}

// Build adaptada al equipo rival (ver build-adaptada.js). rivales: ids numéricos de campeón.
async function adaptarBuild(ficha, miCampeon, rivales) {
  if (!ficha) return null;
  return adaptar(ficha, miCampeon, rivales, await cargarCatalogos());
}

// Rol en el que más se juega un campeón (si la partida no lo dice).
async function rolDeCampeon(championId) {
  const { data } = await auth.client().from('meta_tier').select('posicion')
    .eq('champion_id', championId).order('role_rate', { ascending: false }).limit(1).maybeSingle();
  return data?.posicion ?? null;
}

module.exports = { cargarTier, cargarCampeon, cargarMatchup, cargarAmigos, cargarCatalogos, adaptarBuild, rolDeCampeon, pedirPlan, cargarAumentos, pedirAumentosIA };
