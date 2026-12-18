# SharkTracker para escritorio: guía rápida (v1.1)

App de SharkTracker para League of Legends: overlay en partida, pantalla de carga con
los rangos de todos y tu perfil. Solo para el grupo de SharkTracker.

## Instalar
1. Entra en **https://sharktracker.lol/descargar.html** (menú ☰ → "App de escritorio")
   y pulsa **Descargar**.
2. Abre **`SharkTracker-Setup.exe`**. Como la app no está firmada, Windows puede mostrar **"Windows protegió tu PC"**:
   pulsa **"Más información" → "Ejecutar de todas formas"**. Es normal en apps entre amigos.
3. Se instala sola y crea un acceso directo en el escritorio.

## Si ya tenías la 1.0
La 1.0 dejó de conectarse en diciembre de 2026, cuando SharkTracker se mudó de servidor. Para pasarte a la 1.1:
1. Abre la app: descarga la actualización sola (también en **Ajustes → Cuenta → Buscar actualizaciones**).
2. Ciérrala y vuelve a abrirla: se instala al cerrarse.
3. Inicia sesión otra vez con Discord. Tu cuenta de LoL sigue vinculada.

## Primera vez
1. **Inicia sesión con Discord** (se abre el navegador; al volver, la app se abre sola).
   Solo entran las cuentas de Discord que Kyo autorizó: si te dice "no autorizada", pídele acceso.
2. **Vincula tu cuenta de LoL**: abre el cliente de League con tu cuenta y, en **Ajustes → Cuenta**,
   pulsa **Vincular**. Puedes vincular varias (LAN, EUW…): la app usa la que tengas abierta en el
   cliente y, con el cliente cerrado, la que elijas con "Usar esta".
3. En League of Legends: Configuración → Vídeo → Modo de ventana: **"Sin bordes"**.
   En pantalla completa el overlay no se puede dibujar encima del juego.
4. En **Mi Perfil**, arriba a la derecha, la app te ofrece activar los **clips** una sola vez:
   "Activar" o "No volver a mostrar". Nunca te pregunta nada durante la partida. Puedes
   activarlos más tarde en Ajustes → Clips.

## En selección de campeones
- **En Vivo** se abre sola: picks y bans recomendados; al fijar, runas, hechizos y build con
  botones para importarlos (nada se cambia sin que pulses el botón).
- **Contra tu rival de línea**: quién gana la línea, un consejo de OP.GG y hasta 3 páginas de
  runas para elegir.

- **ARAM y ARAM Caos**: En Vivo te muestra la build de ARAM del campeón que te tocó (y las runas, salvo en ARAM
  Caos, que no lleva). En partida también tienes tu build con Ctrl + X y la siguiente compra.
- **Aumentos de ARAM Caos**: En Vivo y el panel de Ctrl + X muestran los aumentos que más se eligen con tu
  campeón, en tres columnas (Plata, Oro y Prismático). El juego te ofrece tres de la misma rareza: búscalos en
  su columna. La app no puede ver cuáles te salieron, así que es una lista para consultar. Con sesión iniciada,
  al empezar la partida una IA marca con ★ los que mejor encajan con los dos equipos y te dice qué tipo buscar.
  No verás porcentajes de victoria de aumentos: Riot no lo permite.
- **Plan de partida (IA)**: al fijar tu campeón, la tarjeta "Plan de partida" tiene el botón "Generar plan":
  una IA cruza las dos composiciones con tus números de los últimos 30 días y te dice cómo jugar la línea,
  cómo gana tu equipo y qué evitar, y elige runas, botas y objetos entre los de OP.GG, con su motivo. Tú decides
  si importas algo. Tiene un límite de gasto por día.

## Durante la partida
- **Pantalla de carga**: rango, winrate y etiquetas de los 10. **Ctrl + X** lo oculta o lo muestra.
- **Ctrl + X en partida**: tu build completa en orden, arriba a la izquierda (lo que ya
  compraste sale con ✓; lo marcado con ★ está adaptado a los rivales). Solo en la Grieta.
- **Junto al minimapa**: el siguiente objeto de tu build (o el componente que toca) y el oro que te falta.
- **Al subir de nivel**: encima de las flechitas doradas del juego aparece una flecha hacia abajo
  sobre la habilidad que toca según el orden de OP.GG. Se va en cuanto la subes. En En Vivo también está el orden completo
  nivel por nivel.
- **Con un segundo monitor**: la página **En Vivo** de la app muestra durante toda la partida a los 10
  jugadores (como en la pantalla de carga) y tu build, sin tener que pulsar Ctrl + X.
- **Tab**: diferencia de oro por fila (la flecha apunta a quien tiene más oro).
- Arriba a la derecha, **Tu rendimiento** contra la división de arriba de la tuya.
- **Ajustes → Overlay**: apagar piezas y moverlas ("Reposicionar elementos").
- **Clips** (si los activaste en Ajustes → Clips): tus kills, asistencias, muertes, objetivos,
  torres y ultis que terminan en algo se guardan solos. **Ctrl + F8** guarda lo que quieras (20 s
  antes y 15 s después). Jugadas seguidas van en un solo clip. Arriba a la derecha sale "Clip creado".

## Ajustes a tu gusto
- **Ajustes → Apariencia**: tema **oscuro o claro** (el overlay en partida siempre va en oscuro), color de acento de la app, tamaño y opacidad del overlay en partida
  (80 % de fábrica), y la ventana: siempre encima, **cerrar a la bandeja** (la × la esconde junto
  al reloj; para salir, clic derecho en el ícono → Salir) y abrir al iniciar Windows.

- **Ajustes → Clips** (apagado de fábrica): al activarlo, la primera vez descarga FFmpeg (unos
  80 MB) y prueba tu tarjeta gráfica. Desde ahí graba solo durante la partida, sin llenar el disco.
  Ahí eliges qué jugadas se guardan solas, cuántos segundos antes y después, el audio (juego,
  Discord, micrófono o todo el PC, cada uno con su volumen; si grabas Discord, avisa al grupo) y el
  espacio máximo (10 GB de fábrica; los favoritos ★ no cuentan).
- **Clips** (menú lateral): una carpeta por partida ("Briar 2026-10-08", también en **Videos ›
  SharkTracker**). Al abrir una partida, sus clips se ven **uno tras otro**, con una línea de los
  minutos de la partida y el ícono de cada jugada en su minuto: pulsa un ícono para ir a esa jugada.
  Al terminar un clip sale "Siguiente clip en 5" (puedes cancelarlo). **"Ver como lista"** muestra
  la cuadrícula de siempre. ★ guarda un clip para siempre; también puedes renombrar, mostrar en la
  carpeta o borrar (va a la papelera).
- **Audio de los clips**: en Ajustes → Clips → Audio, "Probar audio" dice qué fuente se oye. Si usas
  Wave Link o Voicemeeter, usa "Juego", "Discord" y "Música" (Spotify; graban el programa, sin
  importar por dónde sale) en lugar de "Todo el PC".

- **Consejos**: una tarjeta a la izquierda que reacciona a tu partida. Al morir te dice qué pasó (te llevaban
  niveles, peleaste con menos gente, tenías oro sin gastar) y cómo jugar contra quien te mató; también avisa si
  cae la torre de tu línea, si llevas oro encima o si hay ventana para un objetivo. El consejo cambia según tu
  rol: no le dice lo mismo a un soporte, a una jungla o a quien juega una línea. Todos los campeones tienen
  ya su consejo de "cómo jugar contra", también los más nuevos. Se apaga en Ajustes → Overlay
  y se mueve con "Reposicionar elementos".

- **Clips, limpiar**: "Borrar no favoritos" (arriba, en Clips) borra de una vez todo lo que no marcaste con ★, de
  todas tus partidas o solo de la que tengas abierta. Te pide confirmar y manda los clips a la papelera.
- **Clips, el reproductor**: debajo del video tienes clip anterior y siguiente, el botón **Favorito**, el volumen
  y la velocidad (un menú para ir más lento, hasta 0,25×, o más rápido, hasta 4×). La marca dorada de la barra es el momento de la
  jugada. Con el teclado: Espacio, ← →, Mayús + ← → para cambiar de clip, F favorito y M silenciar.

## Si algo falla
En **Ajustes → Cuenta → Diagnóstico**, "Abrir registro" abre el archivo donde la app anota sus
errores. Si avisas de un problema, mándalo junto con lo que estabas haciendo.

## Actualizaciones
Son **automáticas**: la app busca versiones nuevas al abrirse (y cada 4 h), las descarga sola y las
instala al cerrarla. En **Ajustes → Cuenta** ves tu versión, puedes pulsar **"Buscar actualizaciones"**
si sabes que salió una nueva, y reiniciar para actualizar al momento.
