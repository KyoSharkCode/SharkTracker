// Aumentos de ARAM Caos: los más elegidos con tu campeón, por rareza (sin Electron, se prueba en Node).
//
// La API local del juego NO dice qué aumentos te ofrecen ni cuáles llevas (comprobado con dos
// lecturas reales de ARAM Caos, 28/11/2026): la app no puede reaccionar a las tres opciones que
// ves en pantalla. Lo que sí hay es la lista de los más elegidos con cada campeón (OP.GG, vía la
// Edge Function `meta` con posicion 'aumentos'), que llega ya ordenada por popularidad.
//
// Regla de Riot: "Products cannot display win rates for Augments". Aquí no hay ninguna cifra:
// la lista solo trae id, nombre, descripción, rareza e ícono, y el orden.
//
// La IA (Edge Function `plan-partida`, accion 'aumentos') elige entre esa lista cuáles encajan
// con los dos equipos de la partida. La IA elige, no inventa: `validarIA` descarta lo que no
// esté en la lista.

// En la partida te ofrecen tres aumentos de la misma rareza: la lista se enseña en una columna por rareza.
const CLAVES = new Set(['plata', 'oro', 'prismatico', 'otros']);
const DESTACADOS_POR_RAREZA = 2;

// ARAM Caos en la API local del juego: gameMode "KIWI" (mapa 12, como el ARAM normal).
const esAramCaos = (gameData) => String(gameData?.gameMode ?? '').toUpperCase() === 'KIWI';

const texto = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
// Corta al final de una frase (como plan.js): nunca a media palabra.
function frase(v, max) {
  const t = texto(v, 2000);
  if (t.length <= max) return t;
  const corte = t.slice(0, max);
  const fin = Math.max(corte.lastIndexOf('. '), corte.lastIndexOf('! '), corte.lastIndexOf('? '));
  if (fin > max * 0.4) return corte.slice(0, fin + 1);
  return `${corte.slice(0, corte.lastIndexOf(' '))}…`;
}

// Lo que devuelve la función `meta`, limpio: sin repetidos, con rareza conocida y sin nada más
// que lo que se dibuja (si algún día llegara una cifra, aquí se queda fuera).
function limpiar(datos) {
  const vistos = new Set();
  const lista = [];
  for (const a of Array.isArray(datos?.aumentos) ? datos.aumentos : []) {
    const id = Number(a?.id);
    const nombre = texto(a?.nombre, 60);
    if (!Number.isInteger(id) || !nombre || vistos.has(id)) continue;
    vistos.add(id);
    lista.push({
      id, nombre, desc: texto(a?.desc, 300),
      rareza: CLAVES.has(a?.rareza) ? a.rareza : 'otros',
      icono: typeof a?.icono === 'string' && a.icono.startsWith('https://raw.communitydragon.org/') ? a.icono : null,
    });
  }
  return lista;
}

// Respuesta de la IA contra la lista: solo ids que existen, sin repetir, 2 por rareza como mucho.
// Devuelve { busca, destacados: [{ id, motivo }] } o null si no hay nada útil.
function validarIA(ia, lista) {
  const busca = frase(ia?.busca, 320);
  const porId = new Map(lista.map((a) => [a.id, a]));
  const cuenta = {};
  const vistos = new Set();
  const destacados = [];
  for (const d of Array.isArray(ia?.destacados) ? ia.destacados : []) {
    const a = porId.get(Number(d?.id));
    const motivo = frase(d?.motivo, 180);
    if (!a || !motivo || vistos.has(a.id)) continue;
    cuenta[a.rareza] = (cuenta[a.rareza] ?? 0) + 1;
    if (cuenta[a.rareza] > DESTACADOS_POR_RAREZA) continue;
    vistos.add(a.id);
    destacados.push({ id: a.id, motivo });
  }
  if (!busca && !destacados.length) return null;
  return { busca, destacados };
}

module.exports = { esAramCaos, limpiar, validarIA };
