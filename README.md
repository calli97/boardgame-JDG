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
- **Reagrupar:** al terminar los ataques, entre países propios limítrofes. De
  cada país salen, como mucho, los ejércitos que tenía al empezar a reagrupar
  menos uno. Los que llegan no se mueven otra vez ni liberan al que tiene que
  quedar.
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
  y al empezar tiran todos para ver quién abre. Cada
  uno tira solo los suyos. Si alguien tarda, a los 10 segundos al admin de la
  sala, y a nadie más, le aparece "Tirar por…"; queda anotado en las últimas
  jugadas. Lo controla el servidor.
- **Alguien se desconectó y no vuelve:** el admin puede sacarlo desde la barra
  de arriba del juego. Sus países quedan en el mapa con sus ejércitos: no
  atacan ni reciben más, pero se defienden y se pueden conquistar (sus dados se
  tiran solos). Sus tarjetas vuelven al mazo. Quien tenía que destruirlo pasa
  a tener que ocupar 24 países. Si queda uno solo en juego, gana. No se puede
  deshacer.
- **Colocar:** cada ejército cae en el mapa al tocar el país, a la vista de
  todos. Se puede sacar hasta tocar "Listo".

Tirar por otro y sacar a un jugador necesitan un host 0.4.3 o más nuevo; en uno
anterior el juego anda igual, sin esos botones.

## Animaciones

Hay carteles grandes cuando empieza un turno o una etapa y cuando alguien ataca
(quién a quién, y los dos países). Repetir el mismo ataque va directo a los
dados. Qué se anima sale de los sucesos de la última jugada y de comparar el
estado anterior con el nuevo (`src/client/effects.ts`). El botón "Animar" las
apaga. Se anima aunque el sistema pida "reducir movimiento", porque un escritorio
remoto lo pide solo (`animated.ts`).

Cada animación empieza cuando el navegador está dibujando la ventana
(`drawing.ts`). Si otra ventana la tapa, espera y se ve al volver. Si la partida
avanzó más de tres jugadas mientras tanto, va directo a las últimas.

El mapa imita una carta antigua: papel viejo, montañas dibujadas y líneas de mar
alrededor de las costas. Cada continente tiene su costa de un color, con guiones,
y su nombre con el bono al lado; donde dos se tocan por tierra, la línea alterna
los dos colores. Lo genera `scripts/mapa/mapa.py` a partir de `datos.py`, donde
cada letra es un país. Los tests controlan que solo se toquen los que limitan.

```bash
pip install numpy scipy pillow
python3 scripts/mapa/mapa.py
```

## Pantalla

El mapa se ve siempre entero, sin barras para desplazarlo: se achica o se
agranda con el ancho que hay, y el juego le pide al host un marco de su alto.
El botón "Pantalla" lo pone a pantalla completa (Esc o "Salir" para volver).
Aparece si el navegador y el host lo permiten: el host tiene que poner
`allow="fullscreen"` en el iframe, y en iPhone no existe.

## Sonido

Al lado del mapa, la música y los efectos tienen cada uno un botón para
apagarlos y una barra de volumen. Todo arranca con el primer toque, porque el
navegador no deja sonar nada antes. Al recargar vuelven prendidos y al máximo: el
juego corre sin acceso al almacenamiento del navegador. Con las animaciones
apagadas solo suenan la música y las tropas que se colocan.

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
