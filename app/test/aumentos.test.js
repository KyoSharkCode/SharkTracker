const test = require('node:test');
const assert = require('node:assert/strict');
const { esAramCaos, limpiar, validarIA } = require('../src/aumentos');

const CD = 'https://raw.communitydragon.org/latest/x.png';
const datos = {
  modo: 'aumentos',
  aumentos: [
    { id: 3055, nombre: 'Recursividad Definitiva', desc: 'Obtienes 50 de Aceleración de Habilidad para la definitiva.', rareza: 'plata', icono: CD },
    { id: 3118, nombre: 'Axioma Arcano', desc: 'Restaura parte del enfriamiento.', rareza: 'oro', icono: CD },
    { id: 3262, nombre: 'Hora del Slime', desc: 'Lanza baba.', rareza: 'plata', icono: 'https://otro.sitio/x.png' },
    { id: 1046, nombre: 'Alma Infernal', desc: 'Daño.', rareza: 'plata', icono: null },
    { id: 1392, nombre: 'Santa Bola de Nieve', desc: 'Invulnerable.', rareza: 'prismatico', icono: CD, performance: 80.6, popular: 0.2, tier: 3 },
    { id: 3055, nombre: 'Repetido', desc: '', rareza: 'plata' },
    { id: 'x', nombre: 'Sin id', rareza: 'oro' },
    { id: 7, nombre: '', rareza: 'oro' },
    { id: 8, nombre: 'Rareza nueva', desc: '', rareza: 'kMythic' },
  ],
};

test('ARAM Caos se reconoce por el modo KIWI de la API local', () => {
  assert.equal(esAramCaos({ gameMode: 'KIWI', mapNumber: 12 }), true);
  assert.equal(esAramCaos({ gameMode: 'ARAM', mapNumber: 12 }), false);
  assert.equal(esAramCaos({ gameMode: 'CLASSIC', mapNumber: 11 }), false);
  assert.equal(esAramCaos(null), false);
});

test('limpiar: sin repetidos ni incompletos, y sin ninguna cifra', () => {
  const lista = limpiar(datos);
  assert.deepEqual(lista.map((a) => a.id), [3055, 3118, 3262, 1046, 1392, 8]);
  // Riot no permite enseñar winrates de aumentos: de cada uno solo quedan estos campos.
  for (const a of lista) assert.deepEqual(Object.keys(a).sort(), ['desc', 'icono', 'id', 'nombre', 'rareza']);
  assert.equal(lista.find((a) => a.id === 3262).icono, null); // ícono de un sitio que no es CommunityDragon
  assert.equal(lista.find((a) => a.id === 8).rareza, 'otros');
  assert.deepEqual(limpiar(null), []);
  assert.deepEqual(limpiar({ aumentos: 'x' }), []);
});

test('validarIA: la IA elige, no inventa', () => {
  const lista = limpiar(datos);
  const ia = validarIA({
    busca: 'Tienen tres magos de poke: busca movilidad y curación.',
    destacados: [
      { id: 3055, motivo: 'Más definitivas contra un equipo sin escapes.' },
      { id: 3262, motivo: 'Curación en peleas largas.' },
      { id: 1046, motivo: 'Tercero de plata: sobra.' },
      { id: 9999, motivo: 'No está en la lista.' },
      { id: 3055, motivo: 'Repetido.' },
      { id: 3118, motivo: '' },
      { id: '1392', motivo: 'Entras sin que te frenen.' },
    ],
  }, lista);
  assert.equal(ia.busca, 'Tienen tres magos de poke: busca movilidad y curación.');
  assert.deepEqual(ia.destacados.map((d) => d.id), [3055, 3262, 1392]);
});

test('validarIA: textos largos se cortan al final de una frase y lo vacío no vale', () => {
  const lista = limpiar(datos);
  const largo = `${'Busca aumentos de daño sostenido para las peleas largas. '.repeat(8)}Y al final algo más`;
  const ia = validarIA({ busca: largo, destacados: [] }, lista);
  assert.ok(ia.busca.length <= 320);
  assert.ok(ia.busca.endsWith('.'));
  assert.equal(validarIA({ busca: '', destacados: [{ id: 9999, motivo: 'x' }] }, lista), null);
  assert.equal(validarIA(null, lista), null);
  assert.deepEqual(validarIA({ busca: 'Solo texto.', destacados: 'x' }, lista), { busca: 'Solo texto.', destacados: [] });
});
