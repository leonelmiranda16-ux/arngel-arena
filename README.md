# Ultimate Battle Arena (local)

1. Instala Node.js (20.19 o superior, o 22.12 o superior) desde https://nodejs.org
2. Windows: doble clic en `iniciar.bat`. Mac/Linux: `sh iniciar.sh`
3. Se abre http://localhost:3000. Para cerrarlo, pulsa Ctrl+C en la ventana.

La primera vez necesita internet para descargar las dependencias. No necesita clave de Gemini.

## Sistema extendido de animaciones y efectos (nuevo)

Además de las 8 animaciones originales (`slash`, `thrust`, `cast`, `slam`, `dash`, `transform`, `guard`, `shoot`), cada habilidad puede usar **10 animaciones corporales nuevas** en `visual.animation`:

| Animación | Efecto en combate |
| --- | --- |
| `flurry` | Ráfaga de golpes alternados a velocidad absurda (brazos en blur) |
| `uppercut` | Agacharse y gancho ascendente que eleva al rival |
| `kick` | Patada giratoria con contrapeso de brazos |
| `sprint` | Arranque supersónico, cuerpo volcado hacia delante |
| `vibrate` | Vibración molecular (intangibilidad) con temblor del cuerpo |
| `spin` | Giro tornado con brazos extendidos |
| `dive` | Picado aéreo en diagonal |
| `clap` | Aplauso sónico: brazos abiertos y choque con onda expansiva |
| `charge` | Carga de energía arrodillado absorbiendo el entorno |
| `flyer` | Vuelo horizontal con puño al frente (pose clásica de Superman) |

### Efectos visuales por habilidad (`visual.effect`)

El campo `visual.effect` (antes sin uso) ahora dispara uno de estos **12 VFX dedicados** en el momento del lanzamiento:

`speed_lines` (líneas de velocidad), `speed_clones` (abanico de imágenes fantasma), `speed_tunnel` (túnel de warp), `lightning_nova` (nova de relámpagos), `sky_lightning` (rayo del cielo), `sonic_ring` (anillo sónico), `time_distortion` (burbuja de distorsión temporal), `tornado` (torbellino), `lightning_orb` (orbe eléctrico orbital), `wind_gust` (ráfaga de viento), `electric_aura` (jaula de chispas) y `clone_flurry` (clones golpeando al objetivo). El valor `none` (o ausente) deja que el motor elija automáticamente.

### VFX automáticos

Aunque no declares `visual.effect`, el motor deduce VFX por semántica:
- Animaciones `sprint`/`dash` → líneas de velocidad + imágenes fantasma.
- `flurry` → clones golpeando al objetivo; `spin` → torbellino; `clap` → anillo sónico; `flyer` → túnel de velocidad + ráfaga; `vibrate` → jaula eléctrica + posimagen; `dive` → onda expansiva y polvo.
- Efecto `time_slow` → burbuja de distorsión temporal sobre el enemigo.
- Daño `lightning` en proyectiles → orbe eléctrico al lanzar.

Además, los luchadores con velocidad alta (o sin arma) encadenan ráfagas, patadas y ganchos en su golpe básico.

### Ejemplo de bloque visual

```json
"visual": { "animation": "sprint", "effect": "speed_clones", "color": "#22d3ee" }
```

El editor visual (pestaña Personajes) incluye selectores de **Animación** y **Efecto visual** para cada habilidad, y la vista previa 3D permite inspeccionar las poses nuevas (Ráfaga, Carrera, Vuelo, Giro, Vibración).

## Motor Gráfico 2.0 (nuevo)

Tres tecnologías nuevas conviven con el motor original:

### 1) Partículas GPU agrupadas (`GpuParticleSystem.ts`)

Todas las chispas de un estallido viven en un único `THREE.Points` con atributos por partícula: **un solo draw call para miles de chispas** (antes, una malla individual por chispa). La simulación corre sobre arrays planos (velocidad, gravedad, arrastre, turbulencia sinusoidal, rebote contra el suelo y **atractor puntual** tipo agujero negro) y se sube al GPU una vez por fotograma. Se usa en las explosiones ígneas (110 brasas), tormentas de relámpagos (110 chispas), géiseres (130 partículas), agujeros negros (168 partículas espiralando hacia el núcleo) y novae de escarcha.

### 2) Pase cinematográfico compuesto (`CinematicPass.ts`)

Un único pase de pantalla completa insertado entre el bloom y la salida que añade:

- **Desenfoque radial de velocidad** ("speed rush") en arranques, túneles de warp y tormentas de velocidad.
- **Aberración cromática radial** que se intensifica con los impactos.
- **Viñeta cinematográfica** que se profundiza en KO y remates.
- **Grano de película** animado.
- **Tinte azul de cámara lenta** durante los fotogramas de impacto, remates y burbujas de distorsión temporal.

### 3) Diez animaciones corporales nuevas

| Animación | Efecto en combate |
| --- | --- |
| `cross_punch` | Directo cruzado con rotación de cadera (abre domo de onda expansiva) |
| `hammer_fist` | Martillazo doble descendente |
| `flying_knee` | Rodilla voladora en salto |
| `axe_kick` | Patada descendente tipo hacha |
| `rapid_kicks` | Patadas ametralladora alternadas |
| `backflip` | Voltereta atrás evasiva |
| `slide` | Deslizamiento bajo por el suelo |
| `super_pose` | Pose heroica de aterrizaje (puños en cadera) |
| `energy_push` | Empuje de energía con ambas palmas |
| `warp_strike` | Desaparición y reaparición golpeando |

Con ellas, la biblioteca completa pasa de 8 a **28 animaciones**.

### Doce VFX nuevos con partículas GPU (`visual.effect`)

`shockwave_dome` (domo de onda expansiva), `molecular_phase` (vibración con ecos fantasma), `time_remnant` (remanentes temporales estáticos), `flame_burst` (explosión ígnea con brasas GPU), `frost_nova` (nova de escarcha con cristales), `arcane_sigil` (sigilo arcano contrarrotatorio), `black_hole` (implosión que succiona partículas hacia el núcleo), `solar_flare` (destello solar colosal), `chain_lightning` (relámpago encadenado usuario → rival → alrededores), `speed_storm` (tormenta circular de relámpagos), `blade_cyclone` (ciclón de filos girando) y `energy_geyser` (géiser de energía eruptante).

En total la biblioteca de VFX declarables pasa de 12 a **24 efectos** (más `none`).

### VFX automáticos de las animaciones nuevas

- `cross_punch` → domo de onda expansiva + líneas de velocidad; `hammer_fist` → domo + polvo; `flying_knee` → líneas de velocidad + clones; `axe_kick` → onda expansiva en el suelo.
- `rapid_kicks` → ráfaga de impactos con flashes; `backflip`/`slide` → posimagen; `super_pose` → anillo heroico; `warp_strike` → desaparición con chispas y reaparición golpeando.
- Efecto `time_slow` → burbuja de distorsión + tinte de cámara lenta en pantalla.

### Referencia rápida de las dos tecnologías

```json
"visual": { "animation": "sprint", "effect": "speed_tunnel", "color": "#22d3ee" }
```

- `speed_tunnel`, `speed_lines`, `warp_strike` y `speed_storm` activan el desenfoque radial de velocidad.
- `time_distortion`, `time_remnant` y los remates activan el tinte de cámara lenta.
- Los impactos fuertes (domo, destello solar, explosión ígnea) disparan aberración cromática y sacudida de cámara.
