// Consejos "cómo jugar contra" de los campeones que no traen consejo oficial en Data Dragon
// (enemytips vacío: los más nuevos y algunos rehechos). Sin Electron, se prueba en Node.
//
// Son un archivo fijo (decisión de Kyo, 16/12/2026: sin IA en cada partida): se escribieron una
// vez a partir de la descripción oficial de las habilidades de cada campeón (Data Dragon 16.24,
// es_MX) y Kyo los revisa. Para la tarjeta de consejos son iguales que los oficiales.
//
// Mantenimiento: si sale un campeón nuevo sin consejo oficial, o un rework cambia un kit, se
// edita aquí. Clave = id del campeón en Data Dragon (Belveth, AurelionSol…). Cada consejo, una o
// dos frases de 260 caracteres como mucho, con los nombres de habilidad tal como salen en el juego.
// Si Riot publica consejos oficiales de un campeón, mandan los oficiales (ver `completar`).

const PROPIOS = {
  Akshan: [
    'Si Akshan mata a quien mató a un aliado suyo, lo revive: después de conseguir una baja eres su objetivo. No pelees a solas hasta que pase el peligro.',
    'Tu Merecido se detiene en el primer campeón, súbdito o estructura que alcanza: ponte detrás de uno mientras carga las balas.',
    'Con Pirueta Heroica se balancea desde el terreno y se suelta si choca contra un campeón: lejos de los muros pierde casi toda su movilidad.',
  ],
  Ambessa: [
    'Ejecución Pública salta hacia el campeón más lejano de la línea que elige: si eres frágil, no te quedes al fondo y alineado con tu equipo cuando la tenga lista.',
    'Repudio hace más daño si bloquea golpes mientras se prepara: no le lances tus habilidades durante ese momento.',
    'Ambessa se desplaza después de cada habilidad: cuando las tiene todas en enfriamiento pierde su movilidad, y ese es el momento de castigarla.',
  ],
  AurelionSol: [
    'Aurelion Sol mejora sus habilidades para siempre con cada acumulación de Polvo Estelar: es débil al principio, así que hay que presionarlo antes de que escale.',
    'Aliento Luminoso lo obliga a canalizar hacia ti: salir de su alcance o cortarle la canalización con control de masas le quita casi todo su daño.',
    'Sal de Singularidad cuanto antes: te atrae hacia el centro y cada segundo que pasas dentro le da más Polvo Estelar.',
  ],
  Aurora: [
    'Maleficio Doble hace daño dos veces: al volver a lanzarla, las maldiciones regresan hacia ella. Apártate de esa trayectoria.',
    'A Través del Velo es su único salto: si lo usa para entrar, se queda sin forma de salir hasta que vuelva a estar disponible.',
    'Dentro del área de Entre mundos peleas en su terreno: te ralentiza y ella se teletransporta de un lado al otro. Sal de ahí o espera a que termine.',
  ],
  Belveth: [
    "Durante Vorágine Imperial Bel'Veth recibe menos daño y roba vida, pero no se mueve: aléjate o córtale la canalización con control de masas.",
    "Bel'Veth gana velocidad de ataque permanente con cada campeón y cada monstruo grande que derriba: mientras más dure la partida, más fuerte es.",
    'Su forma verdadera sale del Coral del Vacío que dejan los campeones que mueren y los monstruos épicos del Vacío: no le regales bajas antes de un objetivo.',
  ],
  Briar: [
    'En Frenesí Sangriento persigue al enemigo más cercano sin poder elegir: que el más cercano sea tu tanque, y guarda el control de masas para frenarla.',
    'Briar no regenera vida por sí sola: solo se cura haciendo daño. Hostígala cuando no pueda pegarte y compra Heridas Graves.',
    'Muerte Certera marca al primer campeón que impacta: ponte detrás de un aliado más resistente para que no llegue hasta ti.',
  ],
  Fiddlesticks: [
    'Tormenta de Cuervos casi siempre sale desde donde no hay visión: pon wards de control y revisa los arbustos antes de cada pelea y de cada objetivo.',
    'Extracción Abundante lo obliga a quedarse canalizando: sal de su alcance o córtala con control de masas.',
    'Sus efigies se parecen a él: si ves a un Fiddlesticks quieto, desconfía antes de gastar tus habilidades.',
  ],
  Lillia: [
    'Lillia gana velocidad cada vez que te alcanza con un hechizo: si fallas tu control de masas, ya no la alcanzas. Guárdalo para cuando entre.',
    'Golpes Florecedores hace daño verdadero solo en el borde: pégate a ella o aléjate del todo, pero no te quedes a media distancia.',
    'Arrullo Rítmico adormece a todos los que haya tocado con sus habilidades: en las peleas no se agrupen, para que no los alcance a todos.',
  ],
  Locke: [
    'El daño de los ataques de Locke crece con la vida que te falta, y Purgatorio ejecuta a quien tiene poca vida: no te quedes a pelear herido contra él.',
    'Clavos de la Expiación te marca, y sus ataques siguientes consumen las marcas para hacer más daño: si te alcanza, aléjate antes de que te pegue.',
    'Salto de Ceniza es su forma de llegar a ti: si lo usa para entrar, se queda unos segundos sin poder teletransportarse para salir.',
  ],
  Naafiri: [
    'Los Compañeros de Naafiri hacen buena parte de su daño: mátalos con habilidades de área antes de pelear contra ella.',
    'Las Dagas Darkin hacen más daño si ya estás sangrando: la que hay que esquivar es la segunda.',
    'El Llamado de la Manada la vuelve inalcanzable un momento: no gastes tu control de masas ni tu definitiva justo cuando lo activa.',
  ],
  Nilah: [
    'Velo de Júbilo esquiva todos los ataques básicos, pero no las habilidades: pégale con habilidades mientras dura y guarda los ataques para después.',
    'Nilah gana más experiencia que tú con los súbditos y mejora las curaciones y escudos que recibe: si no la castigas temprano, te pasa de nivel.',
    'Apoteosis atrae hacia ella a los enemigos cercanos: no peleen agrupados y aléjate cuando empiece a girar.',
  ],
  Qiyana: [
    'Talento Supremo aturde al detonar los elementos que alcanza: cuando Qiyana tenga la definitiva, pelea lejos de muros, arbustos y río.',
    'El elemento que lleva en el arma cambia su siguiente golpe: con el río te inmoviliza, con el muro pega más a quien tiene poca vida y con el arbusto se esconde.',
    'Sin un elemento en el arma hace mucho menos daño: después de gastar su Q encantada tiene que volver a buscar uno.',
  ],
  Rell: [
    'Rell queda ralentizada al desmontarse: si falla Desplome, es el momento de alejarte o de castigarla.',
    'Golpe Devastador rompe los escudos: no cuentes con el tuyo para aguantar su entrada.',
    'Tormenta Magnética arrastra hacia ella a todos los que estén cerca: no peleen agrupados cuando Rell esté montada y a distancia de salto.',
  ],
  Renata: [
    'Préstamo deja a su aliado seguir peleando después de caer, y lo salva si consigue una baja: aléjate de él esos segundos en vez de quedarte cerca.',
    'Asuntos Pendientes hace que tu equipo se ataque entre sí: no avancen agrupados por pasillos estrechos y esquiva la ola hacia los lados.',
    'Apretón se detiene en el primer enemigo que alcanza: quédate detrás de tus súbditos para que no te enganche.',
  ],
  Samira: [
    'Samira necesita llenar su combo para usar Gatillo Infernal: guarda tu control de masas para cortarla cuando empiece a disparar.',
    'Corte Torbellino destruye los proyectiles: no lances tu habilidad clave mientras gira, espera a que termine.',
    'Si consigue una baja, Carrera Salvaje se reinicia y vuelve a entrar: no le regales la primera muerte de la pelea.',
  ],
  Senna: [
    'Senna es frágil y no tiene desplazamientos: si llegas hasta ella, cae rápido.',
    'Senna gana daño y alcance con cada alma que recoge, sin límite: mientras más dure la partida, más lejos te pega. No la dejes recoger almas gratis.',
    'Abrazo Final inmoviliza, tras un momento, al objetivo y a quienes estén cerca: sepárate del aliado al que alcanzó.',
  ],
  Seraphine: [
    '¡Otra! vuelve a ganar alcance con cada campeón que toca, aliado o enemigo: no se pongan en fila frente a ella.',
    'Cada tercer hechizo de Seraphine sale doble: aléjate cuando le toque el doble.',
    'Seraphine es lenta y no tiene desplazamientos: los campeones que le saltan encima la matan antes de que sus escudos importen.',
  ],
  Sett: [
    'Mi Turno devuelve el daño que Sett recibió: cuando lleve la barra de Determinación llena, sal de la franja central del golpe, que es la que más duele.',
    'Ahora Bésense solo aturde si hay enemigos a los dos lados de Sett: no lo rodeen, quédense todos del mismo lado.',
    'Hora del Show hace más daño cuanto más resistente es el campeón que agarra: no dejes que caiga con tu tanque sobre los más frágiles.',
  ],
  Vex: [
    'Vex castiga los desplazamientos: cada salto cerca de ella te marca, y su miedo los interrumpe. Si tu campeón depende de saltos, espera a que gaste el miedo.',
    'Cuando su barra de Pena está llena, su siguiente habilidad básica asusta: no entres hasta que la use.',
    'Si participa en la muerte de quien marcó con su definitiva, puede lanzarla otra vez: no te quedes con poca vida dentro de su alcance.',
  ],
  Viego: [
    'Cuando un campeón muere frente a Viego, puede poseer su cuerpo y se cura: no mueran de uno en uno delante de él.',
    'Fauces Espectrales aturde solo al primer enemigo que alcanza: quédate detrás de tus súbditos.',
    'Dentro de su niebla (Sendero Arruinado) va camuflado y más rápido: un ward de control en la zona lo delata.',
  ],
  Volibear: [
    'Invocador de Tormentas desactiva las torres cercanas: tu torre no te protege mientras dura. Aléjate en vez de pelear debajo de ella.',
    'El segundo Zarpazo Frenético sobre el mismo objetivo hace más daño y cura a Volibear: si ya te marcó, aléjate antes de que te dé el segundo.',
    'Con Choque Estruendoso corre hacia ti y aturde al primero que ataca: ralentízalo o guarda tu escape para ese momento.',
  ],
  Yone: [
    'Al terminar Alma Desatada, Yone vuelve al punto donde la activó: ya sabes dónde va a estar, guarda tu control de masas para ese momento.',
    'Con 2 acumulaciones, su siguiente Acero Letal lo desplaza y te lanza por el aire: cuando tenga el remolino listo, muévete de lado.',
    'Destino Sellado atrae hacia él a todos los que estén en su línea: no se pongan en fila frente a Yone.',
  ],
  Yunara: [
    'Con Cultivo de Espíritu activo, los ataques de Yunara se propagan a quienes estén cerca de su objetivo: no se agrupen junto a quien está atacando.',
    'Trascendencia Espiritual mejora todas sus habilidades durante unos segundos: retrocede mientras dura y pelea cuando se le acabe.',
    'Yunara es una tiradora frágil: los campeones que le saltan encima la obligan a huir en vez de atacar.',
  ],
  Yuumi: [
    'Mientras está unida a un aliado, a Yuumi solo la alcanzan las torres: mata o controla a su compañero y Yuumi queda expuesta.',
    'Proyectil Acechador pega y ralentiza más si viaja un buen tramo, y se detiene en el primer enemigo: ponte detrás de tus súbditos.',
    'Casi todo lo que aporta Yuumi son curaciones y escudos: compra Heridas Graves para reducir sus curaciones.',
  ],
  Zaahen: [
    'Zaahen acumula Determinación cada vez que te pega, y con el máximo puede revivir: evita los intercambios largos y aléjate antes de que llegue al tope.',
    'Ominoso Retorno te atrae hacia él: muévete de lado para esquivar la estocada, porque así empieza sus peleas.',
    'El segundo lanzamiento de La Guja Darkin te lanza por el aire: después del primer corte, sal de su alcance.',
  ],
  Zeri: [
    'Chispazo le deja saltar y deslizarse sobre el terreno: no la des por atrapada contra un muro.',
    'Con Estallido Eléctrico gana velocidad cada vez que le pega a un campeón: en una pelea larga no la alcanzas. Mátala rápido o aléjate.',
    'Láser Ultracargado se alarga cuando pasa por una pared: detrás de un muro y con poca vida no estás a salvo.',
  ],
};

// Junta los consejos oficiales (Data Dragon) con los propios: los oficiales mandan, y los propios
// rellenan a los campeones que no traen ninguno. Si Data Dragon no respondió, quedan los propios.
function completar(oficiales) {
  const res = { ...(oficiales ?? {}) };
  for (const [clave, lista] of Object.entries(PROPIOS)) {
    if (!Array.isArray(res[clave]) || !res[clave].length) res[clave] = lista;
  }
  return res;
}

module.exports = { PROPIOS, completar };
