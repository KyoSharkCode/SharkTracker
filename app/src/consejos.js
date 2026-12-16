// Consejos en pantalla: una tarjeta que reacciona a lo que pasa en TU partida
// (idea de Kyo, nov 2026: como los consejos de Overwatch al morir). Sin IA, sin
// coste y al instante: son reglas sobre lo que ya lee el overlay. Sin Electron
// (se prueba en Node).
//
// Fuente: la Live Client Data API (allgamedata) + lo que calcula game-state.js.
// De los rivales solo se usa lo que el juego ya te enseña: quién te mató y su
// nivel (marcador), cuántos están vivos, y los objetivos y estructuras que caen.
// Los consejos "contra {campeón}" son los oficiales de Riot (Data Dragon,
// enemytips): datos fijos, iguales para todos.
//
// Cada consejo: { tipo: 'muerte' | 'partida', titulo, texto, pie, campeon, segundos }.
//
// Por rol (pedido de Kyo, 29/11/2026): el hecho que se cuenta es el mismo para todos, pero qué
// hacer con él depende de si juegas una línea, la jungla o de soporte. `segun(rol, variantes)`
// elige el texto de tu rol (`yo.position` de la API) y, si no hay uno o el modo no tiene roles,
// el de `otro`. La API no da posiciones, oleadas ni campamentos: los textos de jungla hablan de
// qué priorizar, no de qué campamento está vivo.


// Tu línea según tu rol, como la nombra el juego en las torres (L arriba, C medio, R abajo).
const CARRIL_ROL = { TOP: 'L', MIDDLE: 'C', BOTTOM: 'R', UTILITY: 'R' };

// Variante de un texto para tu rol: TOP, JUNGLE, MIDDLE, BOTTOM o UTILITY; `otro` es el de siempre.
const segun = (rol, variantes) => variantes[rol] ?? variantes.otro;
const LINEA = { L: 'top', C: 'mid', R: 'bot' };

const T = {
  entre: 30,          // segundos mínimos entre dos consejos que no sean de muerte (45 llegaba tarde)
  pelea: 8,           // con una kill en los últimos 8 s, espera (hay pelea)
  cola: 30,           // un consejo que no pudo salir espera hasta 30 s; después ya no viene al caso
  niveles: 2,         // diferencia de nivel con quien te mató que ya pesa
  nivelesSoporte: 3,  // el soporte suele ir 1 o 2 niveles por debajo: para él pesa a partir de 3
  oroMuerte: 1200,    // morir con este oro encima = un objeto que no usaste
  objetivoCerca: 75,  // morir a menos de esto de un objetivo
  oro: 1500,          // oro acumulado en vivo (si no se sabe la siguiente compra)
  oroEspera: 60,      // llevas este rato pudiendo comprar
  oroCada: 300,
  ventajaCada: 180,
  ventaja: 3,         // rivales muertos de más para hablar de ventana
  gasto: 40,          // oro que baja de golpe = compraste (estás en base)
  controles: [600, 900], // minutos 10 y 15: farmeo contra tu referencia
  tope: 16,           // consejos por partida, sin contar las muertes
};

const nombresDe = (p) => [p?.riotId, p?.summonerName, p?.riotIdGameName, p?.riotId?.split('#')[0]].filter(Boolean);
function jugadorPropio(datos) {
  const mios = new Set(nombresDe(datos?.activePlayer));
  return (datos?.allPlayers ?? []).find((p) => nombresDe(p).some((n) => mios.has(n))) ?? null;
}
const clave = (p) => (p?.rawChampionName ?? '').replace(/^game_character_displayname_/, '') || (p?.championName ?? '').replace(/[^A-Za-z]/g, '');
const estructura = (nombre = '') => { const m = /_T([12])_([LCR])/.exec(nombre); return m ? { team: m[1] === '1' ? 'ORDER' : 'CHAOS', carril: m[2] } : null; };
const veces = (n) => (n === 2 ? 'dos' : n === 3 ? 'tres' : n === 4 ? 'cuatro' : String(n));

function crearConsejos() {
  let ultimoId = null;
  let ultimoT = -Infinity;      // segundo de partida del último consejo mostrado
  let total = 0;
  let oroAntes = null;
  let alcanzaDesde = null;
  let cola = [];                // consejos de partida que esperan su turno
  const vistos = new Set();     // consejos que salen una sola vez
  const ultimo = {};            // tipo → segundo de la última vez
  const asesinos = {};          // campeón → cuántas veces te mató
  const tipSiguiente = {};      // campeón → qué consejo oficial toca la próxima vez
  const usos = {};              // regla de muerte → cuántas veces se usó (para variar)

  function eventosNuevos(datos) {
    const lista = datos?.events?.Events ?? [];
    const maxId = lista.reduce((m, e) => Math.max(m, Number(e.EventID) || 0), -1);
    if (ultimoId === null || maxId < ultimoId) { ultimoId = maxId; return []; }
    const nuevos = lista.filter((e) => Number(e.EventID) > ultimoId);
    ultimoId = maxId;
    return nuevos;
  }

  // ── Al morir: la regla que mejor explica esta muerte ──
  function alMorir(e, c) {
    const { yo, datos, estado, tips, t } = c;
    const asesino = (datos.allPlayers ?? []).find((p) => nombresDe(p).includes(e.KillerName)) ?? null;
    const campeon = asesino ? { nombre: asesino.championName, clave: clave(asesino) } : null;
    const nivel = Number(datos.activePlayer?.level ?? yo.level) || 1;
    const aliados = (datos.allPlayers ?? []).filter((p) => p.team === yo.team && !p.isDead && p !== yo).length;
    const rivales = (datos.allPlayers ?? []).filter((p) => p.team && p.team !== yo.team && !p.isDead).length;
    const oro = Math.floor(Number(datos.activePlayer?.currentGold) || 0);
    const cerca = (estado?.objetivos ?? []).find((o) => o.falta > 0 && o.falta <= T.objetivoCerca);
    if (campeon) asesinos[campeon.clave] = (asesinos[campeon.clave] ?? 0) + 1;
    const lista = campeon ? (tips?.[campeon.clave] ?? []) : [];
    const oficial = () => { // el consejo oficial contra ese campeón, uno distinto cada vez
      if (!lista.length) return null;
      const i = tipSiguiente[campeon.clave] ?? 0;
      tipSiguiente[campeon.clave] = i + 1;
      return lista[i % lista.length];
    };
    const diferencia = asesino ? (Number(asesino.level) || 0) - nivel : 0;

    const rol = yo.position;
    const reglas = [
      ['nivel', diferencia >= (rol === 'UTILITY' ? T.nivelesSoporte : T.niveles), () => `Peleaste con ${diferencia} niveles menos que ${campeon.nombre}. ${segun(rol, {
        otro: 'Antes de volver a buscar esa pelea, céntrate en igualar el nivel con farmeo.',
        TOP: 'En top un nivel decide el intercambio: farmea cerca de tu torre hasta igualarlo antes de volver a pelearle.',
        MIDDLE: 'Limpia la oleada desde lejos y recupera el nivel antes de volver a intercambiar con él.',
        JUNGLE: 'Vuelve a tus campamentos y recupera el nivel antes de buscarle otra pelea o un gank en su línea.',
        BOTTOM: 'Farmea con calma y pelea solo con tu soporte al lado hasta igualar el nivel.',
        UTILITY: 'Como soporte vas a ir por debajo en nivel: no le des la pelea a solas, espera a tener a tu equipo al lado.',
      })}`],
      ['numeros', rivales - aliados >= 2, () => `Moriste con tu equipo en desventaja: quedaban ${aliados} de los tuyos contra ${rivales} rivales. ${segun(rol, {
        otro: 'Con menos gente viva conviene soltar la zona y esperar a que reaparezcan.',
        TOP: 'Con menos gente viva no bajes a esa pelea: recoge una oleada segura en tu lado y espera a que reaparezcan.',
        MIDDLE: 'Con menos gente viva conviene soltar la zona: limpia la oleada de mid bajo tu torre y espera a que reaparezcan.',
        JUNGLE: 'Con menos gente viva no se disputa el objetivo: suéltalo y limpia tus campamentos mientras reaparecen.',
        BOTTOM: 'Con menos gente viva, tu vida vale más que la zona: retírate y vuelve cuando reaparezcan.',
        UTILITY: 'Con menos gente viva, tu trabajo es sacar a tu tirador de ahí, no pelear.',
      })}`],
      ['repetido', campeon && asesinos[campeon.clave] >= 3, () => `${campeon.nombre} ya te mató ${veces(asesinos[campeon.clave])} veces. ${segun(rol, {
        otro: 'No le des la pelea a solas: juega cerca de tu equipo y deja que sea él quien tenga que entrar.',
        TOP: 'Deja de intercambiar con él: farmea cerca de tu torre, pide ayuda a tu jungla y busca ser útil en las peleas de equipo.',
        JUNGLE: 'Evita su lado del mapa: juega hacia las líneas donde tu equipo va mejor y no entres a su jungla sin visión.',
        MIDDLE: 'No le des la pelea a solas: limpia la oleada desde lejos y rota con tu jungla en vez de pelear la línea.',
        BOTTOM: 'No le des la pelea a solas: quédate detrás de tu frente y pega cuando ya gastó sus habilidades en otro.',
        UTILITY: 'No vayas a solas a poner visión: ve con alguien de tu equipo o pon los wards desde lejos.',
      })}`],
      ['objetivo', !!cerca, () => `Moriste a ${cerca.falta} segundos de que salga ${cerca.nombre}: tu equipo llega con uno menos. ${segun(rol, {
        otro: 'El minuto antes de un objetivo se juega a no morir: empuja tu oleada y llega con tiempo.',
        TOP: 'El minuto antes de un objetivo, empuja tu oleada y empieza a bajar con tiempo: desde top, llegar tarde es llegar a solas.',
        MIDDLE: 'El minuto antes de un objetivo, empuja mid y muévete con tu jungla: desde el centro llegas primero, si llegas con vida.',
        BOTTOM: 'El minuto antes de un objetivo se juega a no morir: empuja tu oleada y llega junto a tu soporte, no por delante.',
        JUNGLE: 'Sin ti no hay Castigo: el minuto antes de un objetivo, tu prioridad es llegar con vida.',
        UTILITY: 'El minuto antes de un objetivo es para poner y limpiar visión con tu equipo cerca, no a solas.',
      })}`],
      ['oro', oro >= T.oroMuerte, () => `Moriste con ${oro} de oro sin gastar: era un objeto que te faltó en esa pelea. ${segun(rol, {
        otro: 'Cuando juntes para un componente grande, vuelve a base antes de pelear.',
        TOP: 'En top el viaje a base es largo: empuja la oleada contra su torre y ve a comprar antes de volver a pelear.',
        MIDDLE: 'En mid la base queda cerca: empuja la oleada y ve a comprar antes de la siguiente pelea.',
        BOTTOM: 'Cuando juntes para un componente grande, vuelve a base con tu soporte antes de la siguiente pelea.',
        JUNGLE: 'Cuando juntes para un componente grande, vuelve a base entre campamentos, antes del siguiente gank u objetivo.',
        UTILITY: 'Como soporte, ese oro también es visión: vuelve a base por tu objeto y un ward de control antes de la siguiente pelea.',
      })}`],
      ['torre', !asesino && /turret/i.test(e.KillerName ?? ''), () => `Te mató una torre. ${segun(rol, {
        otro: 'Sin tu oleada delante, la torre te apunta a ti: entra solo cuando tus súbditos estén recibiendo los golpes.',
        TOP: 'En top la oleada tarda en llegar: si entras sin súbditos delante, la torre te apunta a ti. Espera a que choque la oleada.',
        MIDDLE: 'En mid entra solo con tu oleada recibiendo los golpes, y sal antes de que se acabe.',
        BOTTOM: 'Bajo torre caes antes que nadie: deja que entren primero tu soporte o tu oleada y pega desde el borde.',
        JUNGLE: 'Al gankear, entra bajo torre solo si la oleada aliada ya está ahí o si la kill es segura y tienes cómo salir.',
        UTILITY: 'Si inicias bajo torre, los golpes los recibes tú: hazlo solo con la oleada delante y tu tirador listo para seguirte.',
      })}`],
    ].filter(([, aplica]) => aplica);
    // Entre las que aplican, la menos usada en esta partida (así no sale siempre la misma).
    reglas.sort((a, b) => (usos[a[0]] ?? 0) - (usos[b[0]] ?? 0));
    const regla = reglas[0] ?? null;
    if (regla) usos[regla[0]] = (usos[regla[0]] ?? 0) + 1;
    const tip = oficial();
    const texto = regla ? regla[2]() : (tip ? `Contra ${campeon.nombre}: ${tip}` : null);
    if (!texto) return null;
    return {
      tipo: 'muerte', titulo: 'Consejo', texto,
      pie: regla && tip ? `Contra ${campeon.nombre}: ${tip}` : null,
      campeon, regla: regla?.[0] ?? 'oficial',
      segundos: Math.min(16, Math.max(9, Math.ceil(Number(yo.respawnTimer) || 0))),
      t,
    };
  }

  // ── Lo que cambia en la partida (torres, inhibidores, dragones, Barón) ──
  function alPasar(e, c) {
    const { yo, datos, estado } = c;
    const equipoDe = (nombre) => (datos.allPlayers ?? []).find((p) => nombresDe(p).includes(nombre))?.team ?? null;
    const una = (id, texto) => (vistos.has(id) ? null : { id, texto });
    if (e.EventName === 'TurretKilled') {
      const s = estructura(e.TurretKilled);
      if (!s) return null;
      const rol = yo.position;
      // Jungla: no tiene línea, pero cada torre que cae abre o cierra un lado de su jungla.
      // Las de tu equipo, una vez por línea; la primera rival que cae, una sola vez.
      if (rol === 'JUNGLE') {
        return s.team === yo.team
          ? una(`torre-jungla-${s.carril}`, `Tu equipo perdió una torre de ${LINEA[s.carril]}. Por ahí el rival entra más fácil a tu jungla: farmea ese lado con visión o cuando sepas dónde están.`)
          : una('torre-jungla-rival', `Cayó una torre rival de ${LINEA[s.carril]}. Su jungla de ese lado queda abierta: es buen momento para poner visión profunda y entrar con tu equipo cerca.`);
      }
      if (s.carril !== CARRIL_ROL[rol]) return null;
      return s.team === yo.team
        ? una('torre-perdida', segun(rol, {
          otro: 'Perdiste una torre de tu línea. Eso le da espacio al rival para rotar: mantente pendiente de tus compañeros para apoyarlos y no avances sin visión.',
          TOP: 'Perdiste una torre de tu línea. Ahora la línea es más larga y te pueden cortar el paso: farmea más cerca de tu siguiente torre y con visión en el río.',
          MIDDLE: 'Perdiste una torre de mid. Por el centro el rival entra a los dos lados de tu jungla: pon visión en las entradas y no avances sin saber dónde están.',
          BOTTOM: 'Perdiste una torre de tu línea. Abajo ya no hay dónde farmear a salvo: cambia de línea con tu soporte o farmea donde tu equipo tenga visión.',
          UTILITY: 'Perdieron una torre de tu línea. El rival ya puede rotar y entrar a tu jungla: pon la visión más atrás y no avances sin tu tirador.',
        }))
        : una('torre-ganada', segun(rol, {
          otro: 'Tiraste la torre de tu línea. Ya no hace falta quedarse empujando ahí: lleva esa presión a otra línea o al siguiente objetivo.',
          TOP: 'Tiraste la torre de tu línea. Puedes seguir presionando ese lado para atraer rivales, o rotar al objetivo si tu equipo va a pelear.',
          MIDDLE: 'Tiraste la torre de mid. Con el centro abierto rotas más rápido a los dos lados: acompaña a tu jungla al siguiente objetivo.',
          BOTTOM: 'Tiraste la torre de tu línea. Ya no hace falta quedarse abajo: sube a mid con tu soporte, que hay más oro y quedas cerca de los objetivos.',
          UTILITY: 'Tiraron la torre de tu línea. Ya no hace falta quedarse abajo: ve con tu tirador a mid y pon visión hacia el siguiente objetivo.',
        }));
    }
    if (e.EventName === 'InhibKilled') {
      const s = estructura(e.InhibKilled);
      if (!s) return null;
      return s.team === yo.team
        ? una(`inhib-perdido-${e.EventID}`, `Perdieron un inhibidor: los supersúbditos van a empujar esa línea solos. ${segun(yo.position, {
          otro: 'Alguien tiene que limpiarla antes de salir a pelear por objetivos.',
          TOP: 'Suele tocarle a quien juega una línea lateral: límpiala tú antes de que el equipo salga a pelear.',
          JUNGLE: 'No empieces un objetivo hasta que alguien limpie esa oleada, o entran a la base mientras pelean.',
          MIDDLE: 'Si limpias oleadas rápido, frénalos tú antes de que tu equipo salga a pelear por objetivos.',
          BOTTOM: 'No vayas a limpiarla a solas sin saber dónde está el rival: hazlo con tu soporte o cerca de tu equipo.',
          UTILITY: 'Pon visión en esa entrada a la base y quédate con quien vaya a limpiarla.',
        })}`)
        : una(`inhib-ganado-${e.EventID}`, `Tiraron un inhibidor: los supersúbditos presionan por ustedes. ${segun(yo.position, {
          otro: 'Es buen momento para ir en grupo por Barón o Dragón.',
          TOP: 'Mientras el rival limpia esa línea, presiona la del otro lado o baja con tu equipo al objetivo.',
          JUNGLE: 'El rival tiene que elegir entre defender y disputar: marca Barón o Dragón y ve con tu equipo.',
          MIDDLE: 'Empuja mid a la vez y ve con tu equipo por Barón o Dragón.',
          BOTTOM: 'No hace falta arriesgarse a seguir empujando: ve en grupo por Barón o Dragón.',
          UTILITY: 'Mientras el rival limpia, pon visión en Barón o Dragón para ir en grupo.',
        })}`);
    }
    if (e.EventName === 'DragonKill' && e.DragonType !== 'Elder') {
      const team = equipoDe(e.KillerName);
      if (!team) return null;
      const mio = team === yo.team;
      const n = estado?.dragones?.[team === 'ORDER' ? 'blue' : 'red'] ?? 0;
      if (n === 3) {
        return mio
          ? una('alma-cerca', `Tu equipo lleva 3 dragones: el siguiente les da el alma. ${segun(yo.position, {
            otro: 'Vale la pena llegar todos y con visión puesta antes de que salga.',
            TOP: 'Empieza a bajar un minuto antes: ese dragón vale más que una oleada en top.',
            MIDDLE: 'Empuja mid un minuto antes y llega primero al río con tu jungla.',
            BOTTOM: 'Empuja tu oleada un minuto antes para tener el río controlado cuando salga.',
            JUNGLE: 'Llega con el Castigo listo y pide visión un minuto antes de que salga.',
            UTILITY: 'Empieza a poner y limpiar visión ahí un minuto antes de que salga, con tu equipo cerca.',
          })}`)
          : una('alma-rival-cerca', `El rival lleva 3 dragones: con el siguiente consigue el alma. ${segun(yo.position, {
            otro: 'Ese dragón se disputa con todo el equipo o se cambia por otro objetivo, no se regala.',
            TOP: 'Baja con tiempo para disputarlo; si tu equipo no puede pelearlo, llévate torres en top a cambio.',
            MIDDLE: 'Empuja mid y llega antes al río: si tu equipo llega tarde, ese dragón ya es suyo.',
            BOTTOM: 'No pierdan el río de abajo: empuja la oleada y espera a tu equipo antes de entrar.',
            JUNGLE: 'Ese dragón se disputa con todo el equipo: llega antes y con el Castigo listo, o cámbialo por otro objetivo.',
            UTILITY: 'Ese dragón se disputa con todo el equipo: deja la visión puesta antes de que salga, o cámbienlo por otro objetivo.',
          })}`);
      }
      return null;
    }
    if (e.EventName === 'BaronKill') {
      const team = equipoDe(e.KillerName);
      if (!team) return null;
      return team === yo.team
        ? una(`baron-${e.EventID}`, `Tienen el Barón: ${segun(yo.position, {
          otro: 'agrúpense y empujen con las oleadas mientras dure. Peleen solo donde haya súbditos potenciados delante.',
          TOP: 'empuja una línea lateral con los súbditos potenciados mientras tu equipo presiona otra. No es momento de farmear jungla.',
          JUNGLE: 'acompaña a las oleadas potenciadas en vez de irte a farmear: el Barón dura poco y se cobra en torres.',
          BOTTOM: 'quédate detrás de los súbditos potenciados y pégale a las torres: es tu momento de cobrar el Barón.',
          UTILITY: 've con el grupo que empuja y pon visión por delante de la oleada, para que no los sorprendan por los lados.',
        })}`)
        : una(`baron-rival-${e.EventID}`, `El rival tiene el Barón: ${segun(yo.position, {
          otro: 'limpien oleadas bajo torre y no peleen en campo abierto hasta que se le acabe.',
          TOP: 'defiende tu línea bajo torre y limpia la oleada potenciada. No salgas a pelear hasta que se le acabe.',
          JUNGLE: 'ayuda a limpiar la línea más apurada y no disputes nada en su lado del mapa hasta que se le acabe.',
          MIDDLE: 'limpia las oleadas potenciadas desde lejos, bajo torre, y no pelees en campo abierto hasta que se le acabe.',
          BOTTOM: 'limpia las oleadas bajo torre y desde atrás: si te atrapan en campo abierto, pierden la torre y a ti.',
          UTILITY: 'quédate con quien limpia las oleadas bajo torre y pon la visión cerca de la base, no lejos.',
        })}`);
    }
    return null;
  }

  // ── Situaciones que se sostienen en el tiempo ──
  function situacion(c) {
    const { yo, datos, estado, siguiente, t } = c;
    const hace = (tipo) => t - (ultimo[tipo] ?? -Infinity);
    const oro = Math.floor(Number(datos.activePlayer?.currentGold) || 0);
    const jugadores = datos.allPlayers ?? [];
    const muertosRival = jugadores.filter((p) => p.team && p.team !== yo.team && p.isDead).length;
    const muertosEquipo = jugadores.filter((p) => p.team === yo.team && p.isDead).length;

    // Acabas de comprar y sales de base sin ward de control (soporte y jungla).
    const compro = oroAntes !== null && oroAntes - oro >= T.gasto;
    if (compro && ['UTILITY', 'JUNGLE'].includes(yo.position) && oro >= 75 && t >= 300 && hace('ward') >= 240
      && !(yo.items ?? []).some((i) => Number(i.itemID) === 2055)) {
      return { id: 'ward', texto: `Te quedan ${oro} de oro y sales de base sin ward de control. ${segun(yo.position, {
        otro: 'Por 75 de oro llevas visión para el siguiente objetivo.',
        JUNGLE: 'Por 75 de oro proteges una entrada a tu jungla o el siguiente objetivo.',
      })}` };
    }
    // Ventaja numérica: varios rivales muertos y tú con vida.
    if (!yo.isDead && muertosRival - muertosEquipo >= T.ventaja && hace('ventaja') >= T.ventajaCada) {
      const libre = (estado?.objetivos ?? []).find((o) => o.falta <= 0);
      const que = libre ? `ir por ${libre.nombre}` : 'tirar torres';
      const cierre = segun(yo.position, {
        otro: ', antes de que reaparezcan.',
        TOP: '. Empuja tu línea o baja con el equipo, pero no te quedes farmeando.',
        JUNGLE: libre ? '. Márcalo y empieza ya, antes de que reaparezcan.' : '. Ve con tu equipo a las torres o entra a su jungla, antes de que reaparezcan.',
        MIDDLE: '. Empuja mid y muévete con tu equipo antes de que reaparezcan.',
        BOTTOM: '. Pégale a las torres ahora que nadie te amenaza.',
        UTILITY: '. Acompaña a tu equipo y deja visión puesta para cuando reaparezcan.',
      });
      return { id: 'ventaja', texto: `Hay ${muertosRival} rivales muertos: es la ventana para ${que}${cierre}` };
    }
    // Oro acumulado: llevas un rato pudiendo comprar.
    const alcanza = siguiente?.objetivo ? siguiente.objetivo.falta === 0 : oro >= T.oro;
    alcanzaDesde = alcanza && !yo.isDead ? (alcanzaDesde ?? t) : null;
    if (alcanzaDesde !== null && t - alcanzaDesde >= T.oroEspera && t >= 240 && hace('oro') >= T.oroCada) {
      const que = siguiente?.objetivo ? `te alcanza para ${siguiente.objetivo.nombre}` : 'es un objeto entero';
      const cuando = segun(yo.position, {
        otro: 'Si la oleada lo permite, vuelve a base',
        TOP: 'Empuja la oleada contra su torre y vuelve a base',
        MIDDLE: 'Empuja mid y vuelve a base, que te queda cerca',
        BOTTOM: 'Empuja la oleada con tu soporte y vuelvan juntos a base',
        JUNGLE: 'Cuando termines el campamento, vuelve a base',
        UTILITY: 'Cuando tu tirador esté a salvo o también vuelva, ve a base',
      });
      return { id: 'oro', texto: `Llevas ${oro} de oro encima: ${que}. ${cuando}: ese oro no pelea por ti hasta que lo gastes.` };
    }
    // Farmeo contra tu referencia, en los minutos 10 y 15 (no para soporte).
    const control = T.controles.find((m) => t >= m && t < m + 20 && !vistos.has(`farmeo-${m}`));
    const cs = estado?.rendimiento?.metricas?.find((m) => m.clave === 'cs');
    if (control && yo.position !== 'UTILITY' && cs?.arriba === false) {
      return { id: `farmeo-${control}`, unica: true, texto: `Minuto ${control / 60}: vas en ${cs.valor} de CS por minuto y la referencia de ${estado.rendimiento.division ?? 'tu división'} es ${cs.referencia}. ${segun(yo.position, {
        otro: 'Entre jugadas, vuelve a tu línea a recoger la oleada antes de rotar otra vez.',
        TOP: 'Entre jugadas, vuelve a tu línea: en top nadie recoge la oleada por ti.',
        JUNGLE: 'Entre ganks, no dejes campamentos sin limpiar: que siempre haya uno reapareciendo.',
        MIDDLE: 'Limpia tu oleada antes de rotar: no pierdes súbditos y además llegas primero.',
        BOTTOM: 'Tu daño sale del farmeo: no dejes oleadas por ir a peleas que no cambian nada.',
      })}` };
    }
    // El soporte no farmea: lo suyo es la visión, en los mismos minutos.
    const vision = estado?.rendimiento?.metricas?.find((m) => m.clave === 'vision');
    if (control && yo.position === 'UTILITY' && vision?.arriba === false) {
      return { id: `farmeo-${control}`, unica: true, texto: `Minuto ${control / 60}: tu visión va en ${vision.valor} por minuto y la referencia de ${estado.rendimiento.division ?? 'tu división'} es ${vision.referencia}. Usa la baratija cada vez que esté lista y lleva siempre un ward de control.` };
    }
    return null;
  }

  // Cada segundo, con lo que leyó el overlay. Devuelve el consejo a mostrar o null.
  // extras: { tips: { Zed: ['…'] } (consejos oficiales contra cada campeón), siguiente (siguiente compra) }.
  function procesar(datos, estado, { tips = {}, siguiente = null } = {}) {
    const nuevos = eventosNuevos(datos);
    const yo = jugadorPropio(datos);
    const esGrieta = (datos?.gameData?.mapNumber ?? 11) === 11 && (datos?.gameData?.gameMode ?? 'CLASSIC') === 'CLASSIC';
    if (!yo || !esGrieta) return null;
    const t = Number(datos.gameData?.gameTime) || 0;
    const c = { yo, datos, estado, tips, siguiente, t };
    const mios = new Set(nombresDe(yo));
    const oro = Math.floor(Number(datos.activePlayer?.currentGold) || 0);

    let muerte = null;
    for (const e of nuevos) {
      if (e.EventName === 'ChampionKill' && mios.has(e.VictimName)) { muerte = alMorir(e, c) ?? muerte; continue; }
      const x = alPasar(e, c);
      if (x) cola.push({ ...x, unica: true, caduca: t + T.cola });
    }
    const pelea = (datos.events?.Events ?? []).some((e) => e.EventName === 'ChampionKill' && Number(e.EventTime) > t - T.pelea);
    const s = situacion(c);
    oroAntes = oro;
    if (muerte) { ultimoT = t; return muerte; }      // al morir puedes leer: sale siempre
    if (s && !cola.some((x) => x.id === s.id)) cola.push({ ...s, caduca: t + (s.id === 'ward' ? 10 : T.cola) });
    cola = cola.filter((x) => x.caduca > t && !vistos.has(x.id));
    if (!cola.length || total >= T.tope || t - ultimoT < T.entre) return null;
    const x = cola.find((k) => k.id === 'ward' || !pelea); // en base puedes leer aunque haya pelea lejos
    if (!x) return null;
    cola = cola.filter((k) => k !== x);
    if (x.unica) vistos.add(x.id);
    ultimo[x.id] = t;
    ultimoT = t;
    total++;
    return { tipo: 'partida', titulo: 'Consejo', texto: x.texto, pie: null, campeon: null, regla: x.id, segundos: 11, t };
  }

  return { procesar };
}

module.exports = { crearConsejos, T };
