# Juego de guerra para BoardGames

Juego de estrategia y conquista para [Boardgames-host](https://github.com/calli97/Boardgames-host).
Se instala desde el panel del admin con `calli97/boardgame-JDG`.

## Reglas (tal como están implementadas)

- **Jugadores:** 2 a 6. El color es el elegido en la sala; a quien no eligió le
  toca uno libre.
- **Mapa:** 50 países en 6 continentes, con los límites de `src/logic/map.ts`.
  Las líneas punteadas son límites por mar. Alaska limita con Kamchatka y Chile
  con Australia dando la vuelta.
- **Preparación:** se reparten todos los países con 1 ejército (los que sobran
  se sortean). Por turnos, cada uno pone 5 ejércitos y después 3. Al final se
  tira un dado por jugador: empieza el más alto y los empates se desempatan.
- **Vuelta:** una ronda de ataque y después una de incorporación. El mismo
  jugador abre las dos, y en la vuelta siguiente abre el que sigue.
- **Ataque:** desde un país con 2 ejércitos o más a un limítrofe. El atacante
  tira un dado por ejército menos uno y el defensor uno por ejército, hasta 3.
  Se comparan en pares, de mayor a menor; el empate es del defensor.
- **Conquista:** pasan de 1 a 3 ejércitos y siempre queda 1 en el de origen.
- **Reagrupar:** al terminar los ataques, entre países propios limítrofes. Un
  ejército que ya se movió no se mueve otra vez en ese turno.
- **Tarjetas:** quien conquistó algo levanta una al terminar. Si el país es
  suyo puede poner 2 ejércitos ahí, en ese momento o en una incorporación
  posterior, una sola vez por tarjeta mientras la tenga.
- **Incorporación:** la mitad de los países (hacia abajo), el bonus de cada
  continente completo, que va en ese continente, y los canjes.
- **Canjes:** 3 símbolos iguales o 3 distintos; el comodín vale por cualquiera.
  Dan 4, 7, 10, 15, 20 y después 5 más cada vez, contando los de cada jugador.
  Las tarjetas vuelven al mazo.
- **Objetivos:** 9 de ocupación y 6 de destruir un color. Si el reparto inicial
  ya cumple el que salió, se cambia por otro.
  - En el objetivo 2, los "3 países limítrofes entre sí" se tocan los tres
    entre ellos y van aparte de América del Sur y de los 7 de Europa.
  - Si a tu objetivo lo elimina otro, el tuyo pasa a ser ocupar 24 países.
- **Eliminación:** quien saca el último país se queda con las tarjetas.
- **Fin:** apenas alguien cumple su objetivo u ocupa 30 países, aunque sea en
  medio de un ataque. Ahí se muestran los objetivos de todos.
- **Pactos:** se hablan; el juego no los registra ni los controla.

El reglamento no dice qué símbolo lleva cada país ni cuántos comodines hay: acá
van 17 globos, 17 cañones, 16 galeones y 2 comodines.

### Opciones de la sala

| Opción | Por defecto |
|---|---|
| Incorporar al menos 3 ejércitos por ronda | sí |
| Canje obligatorio con 5 tarjetas o más | no |
| Si te toca destruir tu color o uno que no juega | destruir al jugador de tu derecha (o: ocupar 24 países) |

De a 2 cada uno arranca con 25 países, así que la última opción siempre es
"destruir al de la derecha".

Cada jugador ve solo sus tarjetas y su objetivo; de los demás, cuántas tienen.

## En la mesa

Lo que en el tablero se hace con la mano, lo hace cada jugador, y todos lo ven:

- **Dados:** nadie tira solo. En un ataque, el atacante y el defensor tocan
  "Tirar los dados", en cualquier orden,
  y al empezar tiran todos para ver quién abre. Si
  alguien no está, a los 10 segundos cualquier otro que siga en juego puede
  tirar por él, y queda anotado en las últimas jugadas.
- **Colocar:** cada ejército cae en el mapa al tocar el país, a la vista de
  todos. Se puede sacar hasta tocar "Listo".

## Animaciones

Hay carteles grandes cuando empieza un turno o una etapa y cuando alguien ataca
(quién a quién, y los dos países). Repetir el mismo ataque va directo a los
dados. Qué se anima sale de los sucesos de la última jugada y de comparar el
estado anterior con el nuevo (`src/client/effects.ts`). Con "reducir movimiento"
en el sistema no se anima, pero los dados se tiran igual con el botón.

El mapa se dibuja a partir de `src/client/grid.ts`, donde cada letra es un país.
Los tests controlan que solo se toquen los que limitan.

## Sonido

Al lado del mapa hay dos botones: uno apaga la música y otro los efectos. Todo
arranca con el primer toque, porque el navegador no deja sonar nada antes. Lo
que se apaga vuelve a estar prendido al recargar: el juego corre sin acceso al
almacenamiento del navegador. Con "reducir movimiento" no hay animaciones, así
que solo suenan la música y las tropas que se colocan.

Qué suena en cada paso está en `src/client/sound/cues.ts`. Las dos piezas de
música y los efectos son originales y se generan con los scripts de
`scripts/sonidos/` de [boardgame-JDG2](https://github.com/calli97/boardgame-JDG2). Los instrumentos salen de FluidR3 GM, de Frank
Wen (licencia MIT).

## Desarrollo

```bash
npm install
npm run dev      # host de prueba: cambiá de jugador arriba
npm test
npm run build    # dist/ + chequeo de logic.js
```

Publicar: subir `version` en `boardgame.json` y `package.json` y pushear el tag
`vX.Y.Z`; la Action arma el zip y crea el release.
