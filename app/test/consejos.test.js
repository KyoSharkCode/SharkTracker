const test = require('node:test');
const assert = require('node:assert/strict');
const { crearEstadoPartida } = require('../src/game-state');
const { crearConsejos } = require('../src/consejos');

const J = (nombre, team, extra = {}) => ({ riotId: `${nombre}#LAN`, summonerName: nombre, championName: nombre, rawChampionName: `game_character_displayname_${nombre}`, team, items: [], scores: {}, level: 6, isDead: false, respawnTimer: 0, ...extra });
function partida({ t = 600, eventos = [], yo = {}, oro = 300, nivel = 6, rivales = {}, aliados = {}, modo = 'CLASSIC', mapa = 11 } = {}) {
  return {
    gameData: { gameTime: t, mapNumber: mapa, gameMode: modo },
    activePlayer: { riotId: 'Kyo#LAN', level: nivel, currentGold: oro },
    allPlayers: [
      J('Kyo', 'ORDER', { position: 'MIDDLE', ...yo }),
      J('Vi', 'ORDER', { position: 'JUNGLE', ...aliados }), J('Jinx', 'ORDER', { position: 'BOTTOM', ...aliados }),
      J('Zed', 'CHAOS', { position: 'MIDDLE', ...rivales.Zed }), J('Lux', 'CHAOS', { position: 'UTILITY', ...rivales.Lux }), J('Darius', 'CHAOS', { position: 'TOP', ...rivales.Darius }),
    ],
    events: { Events: [{ EventID: 0, EventName: 'GameStart', EventTime: 0 }, ...eventos] },
  };
}
const TIPS = { Zed: ['La Armadura es particularmente efectiva contra él.', 'Es vulnerable tras usar Sombra Viviente.'] };
// Una partida que avanza: cada paso es una lectura.
function sesion() {
  const c = crearConsejos();
  const juego = crearEstadoPartida();
  return (datos, extras = {}) => c.procesar(datos, juego.actualizar(datos), { tips: TIPS, ...extras });
}
const muerte = (id, t, asesino = 'Zed') => ({ EventID: id, EventName: 'ChampionKill', EventTime: t, KillerName: asesino, VictimName: 'Kyo' });
const muerta = { isDead: true, respawnTimer: 20 };

test('morir con 2 niveles menos: lo dice, con el campeón y su consejo oficial debajo', () => {
  const paso = sesion();
  paso(partida({ t: 590 }));
  const c = paso(partida({ t: 600, yo: muerta, eventos: [muerte(1, 600)], rivales: { Zed: { level: 8 } } }));
  assert.equal(c.tipo, 'muerte');
  assert.equal(c.titulo, 'Consejo');
  assert.match(c.texto, /^Peleaste con 2 niveles menos que Zed\. Limpia la oleada desde lejos y recupera el nivel/);
  assert.equal(c.pie, 'Contra Zed: La Armadura es particularmente efectiva contra él.');
  assert.deepEqual(c.campeon, { nombre: 'Zed', clave: 'Zed' });
  assert.equal(c.segundos, 16);
});

test('morir sin nada especial: el consejo oficial contra ese campeón, distinto cada vez', () => {
  const paso = sesion();
  paso(partida({ t: 590 }));
  const a = paso(partida({ t: 600, yo: muerta, eventos: [muerte(1, 600)] }));
  assert.equal(a.texto, 'Contra Zed: La Armadura es particularmente efectiva contra él.');
  assert.equal(a.pie, null);
  const b = paso(partida({ t: 700, yo: muerta, eventos: [muerte(1, 600), muerte(2, 700)] }));
  assert.equal(b.texto, 'Contra Zed: Es vulnerable tras usar Sombra Viviente.');
});

test('otras razones de una muerte: desventaja numérica, oro sin gastar, objetivo cerca, tercera vez', () => {
  let paso = sesion();
  paso(partida({ t: 590 }));
  assert.match(paso(partida({ t: 600, yo: muerta, aliados: { isDead: true }, eventos: [muerte(1, 600)] })).texto, /quedaban 0 de los tuyos contra 3 rivales/);

  paso = sesion();
  paso(partida({ t: 590 }));
  assert.match(paso(partida({ t: 600, oro: 1400, yo: muerta, eventos: [muerte(1, 600)] })).texto, /Moriste con 1400 de oro sin gastar/);

  paso = sesion();
  paso(partida({ t: 250 }));
  assert.match(paso(partida({ t: 260, yo: muerta, eventos: [muerte(1, 260)] })).texto, /Moriste a 40 segundos de que salga Dragón/);

  paso = sesion();
  paso(partida({ t: 590 }));
  paso(partida({ t: 600, yo: muerta, eventos: [muerte(1, 600)] }));
  paso(partida({ t: 700, yo: muerta, eventos: [muerte(1, 600), muerte(2, 700)] }));
  const c = paso(partida({ t: 800, yo: muerta, eventos: [muerte(1, 600), muerte(2, 700), muerte(3, 800)] }));
  assert.match(c.texto, /^Zed ya te mató tres veces/);
});

test('si te mata un campeón sin consejo oficial y sin nada que destacar, no sale tarjeta', () => {
  const paso = sesion();
  paso(partida({ t: 590 }));
  assert.equal(paso(partida({ t: 600, yo: muerta, eventos: [muerte(1, 600, 'Lux')] })), null);
});

test('perder la torre de tu línea: el consejo sale una vez; la de otra línea, no', () => {
  const paso = sesion();
  paso(partida({ t: 700 }));
  const torre = (id, t, nombre) => ({ EventID: id, EventName: 'TurretKilled', EventTime: t, TurretKilled: nombre, KillerName: 'Zed' });
  assert.equal(paso(partida({ t: 710, eventos: [torre(1, 709, 'Turret_T1_L_03_A')] })), null); // la de arriba: no es tu línea
  const c = paso(partida({ t: 730, eventos: [torre(1, 709, 'Turret_T1_L_03_A'), torre(2, 729, 'Turret_T1_C_05_A')] }));
  assert.equal(c.tipo, 'partida');
  assert.match(c.texto, /^Perdiste una torre de mid\. Por el centro el rival entra a los dos lados de tu jungla/);
  const otra = [torre(1, 709, 'Turret_T1_L_03_A'), torre(2, 729, 'Turret_T1_C_05_A'), torre(3, 900, 'Turret_T1_C_04_A')];
  assert.equal(paso(partida({ t: 901, eventos: otra })), null);
});

test('no se pisan: tras un consejo, el siguiente espera; y en plena pelea no sale', () => {
  const paso = sesion();
  paso(partida({ t: 1300 }));
  const baron = { EventID: 1, EventName: 'BaronKill', EventTime: 1301, KillerName: 'Zed' };
  const kill = { EventID: 2, EventName: 'ChampionKill', EventTime: 1301, KillerName: 'Zed', VictimName: 'Vi' };
  assert.equal(paso(partida({ t: 1302, eventos: [baron, kill] })), null);      // hay pelea
  assert.match(paso(partida({ t: 1312, eventos: [baron, kill] })).texto, /El rival tiene el Barón/);
  const inhib = { EventID: 3, EventName: 'InhibKilled', EventTime: 1320, InhibKilled: 'Barracks_T1_C1', KillerName: 'Zed' };
  assert.equal(paso(partida({ t: 1321, eventos: [baron, kill, inhib] })), null); // muy seguido
});

test('ventaja numérica y oro acumulado', () => {
  let paso = sesion();
  paso(partida({ t: 700 }));
  const muertos = { Zed: { isDead: true }, Lux: { isDead: true }, Darius: { isDead: true } };
  assert.match(paso(partida({ t: 701, rivales: muertos })).texto, /Hay 3 rivales muertos: es la ventana para ir por Dragón/);

  paso = sesion();
  const compra = { objetivo: { nombre: 'Sombrero mortal de Rabadon', falta: 0 }, componente: null };
  assert.equal(paso(partida({ t: 700, oro: 3700 }), { siguiente: compra }), null); // recién le alcanza
  assert.match(paso(partida({ t: 761, oro: 3750 }), { siguiente: compra }).texto, /Llevas 3750 de oro encima: te alcanza para Sombrero mortal de Rabadon/);
});

test('solo en la Grieta', () => {
  const paso = sesion();
  paso(partida({ t: 590, modo: 'ARAM', mapa: 12 }));
  assert.equal(paso(partida({ t: 600, modo: 'ARAM', mapa: 12, yo: muerta, eventos: [muerte(1, 600)], rivales: { Zed: { level: 9 } } })), null);
});

// ── Por rol: el hecho es el mismo, lo que conviene hacer cambia ──
const torre = (id, t, nombre) => ({ EventID: id, EventName: 'TurretKilled', EventTime: t, TurretKilled: nombre, KillerName: 'Zed' });
const alMorirDe = (rol, extra = {}) => {
  const paso = sesion();
  paso(partida({ t: 590, yo: { position: rol } }));
  return paso(partida({ t: 600, yo: { ...muerta, position: rol }, eventos: [muerte(1, 600)], ...extra }));
};

test('morir con niveles de menos: cada rol recibe su consejo', () => {
  const zed8 = { rivales: { Zed: { level: 8 } } };
  assert.match(alMorirDe('TOP', zed8).texto, /2 niveles menos que Zed\. En top un nivel decide el intercambio/);
  assert.match(alMorirDe('MIDDLE', zed8).texto, /2 niveles menos que Zed\. Limpia la oleada desde lejos y recupera el nivel/);
  assert.match(alMorirDe('JUNGLE', zed8).texto, /2 niveles menos que Zed\. Vuelve a tus campamentos/);
  assert.match(alMorirDe('BOTTOM', zed8).texto, /2 niveles menos que Zed\. Farmea con calma y pelea solo con tu soporte al lado/);
  // Un rol que no existe o un modo sin roles: el texto de siempre.
  assert.match(alMorirDe('NONE', zed8).texto, /céntrate en igualar el nivel con farmeo/);
  assert.match(alMorirDe('', zed8).texto, /céntrate en igualar el nivel con farmeo/);
});

test('soporte: ir 2 niveles por debajo es normal, la regla pesa a partir de 3 y no le pide farmear', () => {
  const dos = alMorirDe('UTILITY', { rivales: { Zed: { level: 8 } } });
  assert.equal(dos.regla, 'oficial');
  const tres = alMorirDe('UTILITY', { rivales: { Zed: { level: 9 } } });
  assert.equal(tres.regla, 'nivel');
  assert.match(tres.texto, /3 niveles menos que Zed\. Como soporte vas a ir por debajo en nivel: no le des la pelea a solas/);
  assert.doesNotMatch(tres.texto, /farme/);
});

test('las demás razones de una muerte también cambian con el rol', () => {
  const solos = { aliados: { isDead: true } };
  assert.match(alMorirDe('JUNGLE', solos).texto, /contra 3 rivales\. Con menos gente viva no se disputa el objetivo/);
  assert.match(alMorirDe('UTILITY', solos).texto, /tu trabajo es sacar a tu tirador de ahí/);
  assert.match(alMorirDe('MIDDLE', solos).texto, /limpia la oleada de mid bajo tu torre/);
  assert.match(alMorirDe('TOP', solos).texto, /no bajes a esa pelea/);
  assert.match(alMorirDe('', solos).texto, /conviene soltar la zona y esperar a que reaparezcan/);
  assert.match(alMorirDe('TOP', { oro: 1400 }).texto, /En top el viaje a base es largo/);
  assert.match(alMorirDe('MIDDLE', { oro: 1400 }).texto, /En mid la base queda cerca/);

  assert.match(alMorirDe('JUNGLE', { oro: 1400 }).texto, /1400 de oro sin gastar.*vuelve a base entre campamentos/);
  assert.match(alMorirDe('UTILITY', { oro: 1400 }).texto, /ese oro también es visión/);

  const cerca = (rol) => { const paso = sesion(); paso(partida({ t: 250, yo: { position: rol } })); return paso(partida({ t: 260, yo: { ...muerta, position: rol }, eventos: [muerte(1, 260)] })).texto; };
  assert.match(cerca('JUNGLE'), /que salga Dragón: tu equipo llega con uno menos\. Sin ti no hay Castigo/);
  assert.match(cerca('UTILITY'), /es para poner y limpiar visión con tu equipo cerca/);
  assert.match(cerca('TOP'), /empieza a bajar con tiempo: desde top, llegar tarde es llegar a solas/);
  assert.match(cerca('MIDDLE'), /empuja mid y muévete con tu jungla/);
  assert.match(cerca('BOTTOM'), /llega junto a tu soporte, no por delante/);
  assert.match(cerca(''), /se juega a no morir: empuja tu oleada y llega con tiempo/);

  const tercera = (rol) => {
    const paso = sesion();
    const yo = { ...muerta, position: rol };
    paso(partida({ t: 590, yo: { position: rol } }));
    paso(partida({ t: 600, yo, eventos: [muerte(1, 600)] }));
    paso(partida({ t: 700, yo, eventos: [muerte(1, 600), muerte(2, 700)] }));
    return paso(partida({ t: 800, yo, eventos: [muerte(1, 600), muerte(2, 700), muerte(3, 800)] })).texto;
  };
  assert.match(tercera('TOP'), /^Zed ya te mató tres veces\. Deja de intercambiar con él/);
  assert.match(tercera('JUNGLE'), /^Zed ya te mató tres veces\. Evita su lado del mapa/);
  assert.match(tercera('UTILITY'), /^Zed ya te mató tres veces\. No vayas a solas a poner visión/);
});

test('jungla: no tiene línea, pero cada torre de su equipo que cae le abre un lado de la jungla', () => {
  const paso = sesion();
  const yo = { position: 'JUNGLE' };
  paso(partida({ t: 700, yo }));
  const a = paso(partida({ t: 710, yo, eventos: [torre(1, 709, 'Turret_T1_L_03_A')] }));
  assert.match(a.texto, /^Tu equipo perdió una torre de top\. Por ahí el rival entra más fácil a tu jungla/);
  // Otra de la misma línea no repite; la de otra línea sí avisa (pasado el tiempo entre consejos).
  const dos = [torre(1, 709, 'Turret_T1_L_03_A'), torre(2, 800, 'Turret_T1_L_02_A')];
  assert.equal(paso(partida({ t: 801, yo, eventos: dos })), null);
  const tres = [...dos, torre(3, 900, 'Turret_T1_R_03_A')];
  assert.match(paso(partida({ t: 901, yo, eventos: tres })).texto, /perdió una torre de bot/);
  // La primera torre rival que cae: una sola vez.
  const cuatro = [...tres, torre(4, 1000, 'Turret_T2_C_05_A')];
  assert.match(paso(partida({ t: 1001, yo, eventos: cuatro })).texto, /^Cayó una torre rival de mid\. Su jungla de ese lado queda abierta/);
  assert.equal(paso(partida({ t: 1100, yo, eventos: [...cuatro, torre(5, 1099, 'Turret_T2_L_03_A')] })), null);
});

test('torre de tu línea: el soporte y el top reciben su versión', () => {
  let paso = sesion();
  let yo = { position: 'UTILITY' };
  paso(partida({ t: 700, yo }));
  assert.match(paso(partida({ t: 710, yo, eventos: [torre(1, 709, 'Turret_T1_R_03_A')] })).texto, /^Perdieron una torre de tu línea\..*no avances sin tu tirador/);
  assert.match(paso(partida({ t: 800, yo, eventos: [torre(1, 709, 'Turret_T1_R_03_A'), torre(2, 799, 'Turret_T2_R_03_A')] })).texto, /^Tiraron la torre de tu línea\..*ve con tu tirador a mid/);

  paso = sesion();
  yo = { position: 'TOP' };
  paso(partida({ t: 700, yo }));
  assert.match(paso(partida({ t: 710, yo, eventos: [torre(1, 709, 'Turret_T2_L_03_A')] })).texto, /^Tiraste la torre de tu línea\. Puedes seguir presionando ese lado/);
});

test('en partida: ventaja numérica, oro y farmeo según el rol', () => {
  const muertos = { Zed: { isDead: true }, Lux: { isDead: true }, Darius: { isDead: true } };
  let paso = sesion();
  paso(partida({ t: 700, yo: { position: 'JUNGLE' } }));
  assert.match(paso(partida({ t: 701, yo: { position: 'JUNGLE' }, rivales: muertos })).texto, /es la ventana para ir por Dragón\. Márcalo y empieza ya/);

  const compra = { objetivo: { nombre: 'Redención', falta: 0 }, componente: null };
  const oroDe = (rol) => { const p = sesion(); p(partida({ t: 700, oro: 2300, yo: { position: rol } }), { siguiente: compra }); return p(partida({ t: 761, oro: 2350, yo: { position: rol } }), { siguiente: compra }).texto; };
  assert.match(oroDe('JUNGLE'), /te alcanza para Redención\. Cuando termines el campamento, vuelve a base: ese oro/);
  assert.match(oroDe('UTILITY'), /Cuando tu tirador esté a salvo o también vuelva, ve a base: ese oro/);
  assert.match(oroDe('BOTTOM'), /Empuja la oleada con tu soporte y vuelvan juntos a base: ese oro/);
  assert.match(oroDe('TOP'), /Empuja la oleada contra su torre y vuelve a base: ese oro/);
  assert.match(oroDe('MIDDLE'), /Empuja mid y vuelve a base, que te queda cerca: ese oro/);
  assert.match(oroDe(''), /Si la oleada lo permite, vuelve a base: ese oro/);

  const ventana = (rol) => { const p = sesion(); p(partida({ t: 700, yo: { position: rol } })); return p(partida({ t: 701, yo: { position: rol }, rivales: muertos })).texto; };
  assert.match(ventana('BOTTOM'), /ir por Dragón\. Pégale a las torres ahora que nadie te amenaza/);
  assert.match(ventana('UTILITY'), /ir por Dragón\. Acompaña a tu equipo y deja visión puesta/);
  assert.match(ventana(''), /ir por Dragón, antes de que reaparezcan\.$/);
});

test('minutos 10 y 15: farmeo para líneas y jungla, visión para el soporte', () => {
  const estado = { objetivos: [], rendimiento: { division: 'Platino', metricas: [{ clave: 'cs', valor: 5.1, referencia: 6.8, arriba: false }] } };
  const en = (rol) => crearConsejos().procesar(partida({ t: 601, yo: { position: rol } }), estado)?.texto ?? null;
  assert.match(en('JUNGLE'), /^Minuto 10: vas en 5\.1 de CS por minuto y la referencia de Platino es 6\.8\. Entre ganks, no dejes campamentos sin limpiar/);
  assert.match(en('MIDDLE'), /Limpia tu oleada antes de rotar/);
  assert.match(en('TOP'), /en top nadie recoge la oleada por ti/);
  assert.match(en('BOTTOM'), /Tu daño sale del farmeo/);
  assert.match(en(''), /Entre jugadas, vuelve a tu línea a recoger la oleada/);
  assert.equal(en('UTILITY'), null); // el farmeo no es cosa del soporte
  // Lo del soporte es la visión: mismo momento, otra métrica.
  const conVision = (arriba) => ({ objetivos: [], rendimiento: { division: 'Platino', metricas: [{ clave: 'cs', valor: 1.0, referencia: 1.2, arriba: false }, { clave: 'vision', valor: '0.90', referencia: '1.60', arriba }] } });
  const soporte = (arriba) => crearConsejos().procesar(partida({ t: 601, yo: { position: 'UTILITY' } }), conVision(arriba))?.texto ?? null;
  assert.match(soporte(false), /^Minuto 10: tu visión va en 0\.90 por minuto y la referencia de Platino es 1\.60\. Usa la baratija/);
  assert.equal(soporte(true), null);
  assert.equal(crearConsejos().procesar(partida({ t: 601, yo: { position: 'MIDDLE' } }), { objetivos: [], rendimiento: { metricas: [{ clave: 'vision', valor: '0.2', referencia: '0.7', arriba: false }] } }), null);
});

test('objetivos y estructuras del equipo: cada rol oye lo que le toca hacer', () => {
  const evento = (rol, e, t = 1310) => { const p = sesion(); p(partida({ t: 1300, yo: { position: rol } })); return p(partida({ t, yo: { position: rol }, eventos: [e] }))?.texto ?? null; };
  const baronRival = { EventID: 1, EventName: 'BaronKill', EventTime: 1301, KillerName: 'Zed' };
  const baronMio = { EventID: 1, EventName: 'BaronKill', EventTime: 1301, KillerName: 'Vi' };
  assert.match(evento('JUNGLE', baronMio), /^Tienen el Barón: acompaña a las oleadas potenciadas en vez de irte a farmear/);
  assert.match(evento('BOTTOM', baronMio), /^Tienen el Barón: quédate detrás de los súbditos potenciados y pégale a las torres/);
  assert.match(evento('', baronMio), /^Tienen el Barón: agrúpense y empujen con las oleadas/);
  assert.match(evento('UTILITY', baronRival), /^El rival tiene el Barón: quédate con quien limpia las oleadas bajo torre/);
  assert.match(evento('TOP', baronRival), /^El rival tiene el Barón: defiende tu línea bajo torre/);
  const inhibPerdido = { EventID: 1, EventName: 'InhibKilled', EventTime: 1301, InhibKilled: 'Barracks_T1_C1', KillerName: 'Zed' };
  const inhibGanado = { EventID: 1, EventName: 'InhibKilled', EventTime: 1301, InhibKilled: 'Barracks_T2_C1', KillerName: 'Vi' };
  assert.match(evento('JUNGLE', inhibPerdido), /^Perdieron un inhibidor:.*No empieces un objetivo hasta que alguien limpie esa oleada/);
  assert.match(evento('BOTTOM', inhibPerdido), /No vayas a limpiarla a solas/);
  assert.match(evento('UTILITY', inhibGanado), /^Tiraron un inhibidor:.*pon visión en Barón o Dragón/);
  assert.match(evento('', inhibGanado), /Es buen momento para ir en grupo por Barón o Dragón\.$/);
});

test('ningún texto por rol queda con huecos: cada regla de muerte da un consejo distinto a cada rol', () => {
  const roles = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];
  const casos = {
    nivel: { rivales: { Zed: { level: 9 } } },
    numeros: { aliados: { isDead: true } },
    oro: { oro: 1400 },
  };
  for (const [regla, extra] of Object.entries(casos)) {
    const textos = roles.map((r) => alMorirDe(r, extra));
    for (const c of textos) assert.equal(c.regla, regla);
    assert.equal(new Set(textos.map((c) => c.texto)).size, roles.length, `${regla}: hay roles que comparten texto`);
    for (const c of textos) assert.doesNotMatch(c.texto, /undefined|—/);
  }
  // Te mató una torre.
  const torreMata = roles.map((rol) => { const p = sesion(); p(partida({ t: 590, yo: { position: rol } })); return p(partida({ t: 600, yo: { ...muerta, position: rol }, eventos: [muerte(1, 600, 'Turret_T2_C_05_A')] })).texto; });
  assert.equal(new Set(torreMata).size, roles.length);
  for (const t of torreMata) assert.match(t, /^Te mató una torre\. /);
});
