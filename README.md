# Ultimate Battle Arena

Peleas automáticas en 3D, estilo anime. Eliges a dos (o armas un torneo) y ellos deciden cómo pelear.

## Cómo abrirlo

1. Instala Node.js (20.19 o superior, o 22.12 o superior) desde https://nodejs.org
2. Windows: doble clic en `iniciar.bat`. Mac o Linux: `sh iniciar.sh`
3. Se abre http://localhost:3000. Para cerrarlo, pulsa Ctrl+C en la ventana.

La primera vez necesita internet para descargar lo que usa. No pide ninguna clave.

## Torneo

Pestaña **Torneos** → elige participantes (de 4 a 16) → **Sortear y empezar**. En «Reglas»:

- **Equilibrado**: cualquiera puede ganar. El juego ajusta cuánto pega y cuánto aguanta cada uno, solo durante el torneo.
- **Originales**: cada uno pelea tal como fue creado.

## Los 16 competidores

| Competidor | Pelea con | Tipo |
|---|---|---|
| Amparo Badajo, la Campanera | el badajo de una campana | sonido y espíritu |
| Nahuel Tranco, el Último Chasqui | patadas a toda velocidad | rayo y viento |
| Ercilia Hilván, Alta Costura | una aguja de un metro | acero y sangre |
| Baltasar Noveno, Rey de Nadie | cetro y gravedad | gravedad y vacío |
| Ramona Salitre, la Dinamitera | picota y pistola | arena y fuego |
| Ciro Vísperas, el Relojero Ciego | dos manecillas | tiempo y oscuridad |
| Sora Tintanegra, la Calígrafa | un pincel con filo | tinta y oscuridad |
| Bruno Caldera, el Estibador | los puños | plasma y fuego |
| Abuelo Alerce | su tamaño | naturaleza y tierra |
| Remedio Santos, el Boticario | frascos, y lo que lleva adentro | veneno y sangre |
| Yacú, el Caimán del Barro | garras, cola y hambre | tierra y agua |
| Candela Sietevueltas | capoeira | fuego y luz |
| Estela Nortina, Cazadora de Fugaces | arco | luz y arcano |
| Anselmo Brazas, el Buzo sin Fondo | un ancla (modelo 3D propio) | agua y acero |
| Nevasca, la Que Baja del Cerro | colmillos (modelo 3D propio) | hielo y cristal |
| Carancho, Juez de los Huesos | garras y alas (modelo 3D propio) | hueso y viento |

## Crear los tuyos

- **Lo más fácil:** Importar → «Crear uno con una IA». Copia las instrucciones, pégalas en la IA que uses y trae el resultado. También están en `prompt-personaje.md`.
- **Con todo el detalle:** `guia-crear-personajes.md`.
- **Con modelo 3D propio:** Personajes → elige uno → «Modelo 3D propio» → agrega un `.glb` → «Exportar .uba» (sección 13 de la guía).
- Si dejas un `.json` o `.uba` en la carpeta `competidores/`, aparece solo al abrir el juego. Si borras uno, desaparece.

## Para quien toque el código

`npm test` corre las pruebas. `npm run modelos` vuelve a crear los tres competidores con modelo propio.
