const test = require('node:test');
const assert = require('node:assert/strict');
const { PROPIOS, completar } = require('../src/consejos-rivales');
const { crearEstadoPartida } = require('../src/game-state');
const { crearConsejos } = require('../src/consejos');

test('cada campeón tiene de 2 a 3 consejos cortos, sin guiones largos ni cifras de winrate', () => {
  const claves = Object.keys(PROPIOS);
  assert.ok(claves.length >= 26);
  for (const [clave, lista] of Object.entries(PROPIOS)) {
    assert.match(clave, /^[A-Z][A-Za-z]+$/, `${clave}: la clave es el id de Data Dragon`);
    assert.ok(lista.length >= 2 && lista.length <= 3, `${clave}: ${lista.length} consejos`);
    for (const t of lista) {
      assert.ok(t.length >= 40 && t.length <= 260, `${clave}: ${t.length} caracteres`);
      assert.doesNotMatch(t, /—|\s{2}|winrate|%/i, `${clave}: ${t}`);
      assert.match(t, /[.!]$/, `${clave}: termina la frase`);
    }
    assert.equal(new Set(lista).size, lista.length, `${clave}: repetidos`);
  }
});

test('completar: los oficiales mandan y los propios rellenan a quien no trae ninguno', () => {
  const oficiales = { Zed: ['Oficial de Zed.'], Yone: [], Viego: ['Oficial nuevo de Viego.'] };
  const r = completar(oficiales);
  assert.deepEqual(r.Zed, ['Oficial de Zed.']);
  assert.deepEqual(r.Viego, ['Oficial nuevo de Viego.']); // si Riot publica uno, se usa el de Riot
  assert.equal(r.Yone, PROPIOS.Yone);
  assert.equal(r.Locke, PROPIOS.Locke); // ni siquiera venía en la lista
  assert.deepEqual(oficiales.Yone, []); // no toca lo que recibe
  assert.equal(completar(null).Yone, PROPIOS.Yone); // Data Dragon no respondió
});

test('en la tarjeta: al morir contra un campeón sin consejo oficial sale el propio', () => {
  const J = (nombre, team, extra = {}) => ({ riotId: `${nombre}#LAN`, summonerName: nombre, championName: nombre, rawChampionName: `game_character_displayname_${nombre}`, team, items: [], scores: {}, level: 6, isDead: false, respawnTimer: 0, position: 'MIDDLE', ...extra });
  const partida = (t, eventos = [], yo = {}) => ({
    gameData: { gameTime: t, mapNumber: 11, gameMode: 'CLASSIC' },
    activePlayer: { riotId: 'Kyo#LAN', level: 6, currentGold: 300 },
    allPlayers: [J('Kyo', 'ORDER', yo), J('Vi', 'ORDER'), J('Yone', 'CHAOS'), J('Lux', 'CHAOS')],
    events: { Events: [{ EventID: 0, EventName: 'GameStart', EventTime: 0 }, ...eventos] },
  });
  const c = crearConsejos();
  const juego = crearEstadoPartida();
  const paso = (d) => c.procesar(d, juego.actualizar(d), { tips: completar({ Yone: [] }) });
  paso(partida(590));
  const r = paso(partida(600, [{ EventID: 1, EventName: 'ChampionKill', EventTime: 600, KillerName: 'Yone', VictimName: 'Kyo' }], { isDead: true, respawnTimer: 20 }));
  assert.equal(r.texto, `Contra Yone: ${PROPIOS.Yone[0]}`);
});
