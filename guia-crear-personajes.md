# Guía para crear personajes de "Ultimate Battle Arena"

Esta guía está escrita para una IA. Léela completa antes de generar un personaje.

## 0. Cómo usarla (para la persona)

**Lo más fácil:** en el juego, **Importar** → «Crear uno con una IA», escribe tu idea y copia las instrucciones cortas (también están en `prompt-personaje.md`). Las IAs se equivocan mucho menos con esas que con esta guía larga. El juego además corrige solo los errores típicos y te dice qué cambió.

Si quieres más detalle, pega esta guía completa en la IA y añade un pedido como este:

> Siguiendo la guía, crea un personaje original: [idea, por ejemplo "una anciana pescadora, tranquila, que solo se enfada cuando la subestiman"]. Devuelve solo el JSON.

Luego, en el juego: **Importar** → «Pegar una ficha JSON» → pega el resultado. ¿Tienes un modelo 3D? Mira la sección 13. Si aparece un error, cópiaselo a la IA para que lo corrija.

## 1. Reglas de salida

1. Devuelve **solo un objeto JSON válido**: sin texto antes o después, sin comentarios y sin comas sobrantes.
2. Usa **solo los valores listados en esta guía**. Un valor inventado hace que el archivo se rechace.
3. El personaje debe ser **original**: nombre, aspecto, frases y técnicas propias. No copies personajes, transformaciones ni técnicas de series o juegos existentes.
4. Escribe nombres, descripciones y frases en español.
5. **`resistances`, `weaknesses` y `damageType` van en inglés** y solo aceptan: `physical` `fire` `ice` `lightning` `dark` `holy` `arcane` `poison` `true`. No son lo mismo que `element`, que va en español. Mal: `"weaknesses": ["fuego"]`. Bien: `"weaknesses": ["fire"]`.
6. `passives`, `resistances`, `weaknesses`, `traits`, `effects` y `accesorios` son **siempre listas** con corchetes, aunque lleven una sola cosa.
7. Los efectos por piezas se escriben `pieza:movimiento`, con dos puntos, y la segunda palabra depende del campo (sección 9). `pose`, `forma` e `impacto` tienen cada uno su propia lista.

## 2. Orden para diseñar

Diseña en este orden, para que todo sea coherente:

1. **Quién es** y qué lo mueve.
2. **Emoción y carácter** → `personality`.
3. **Cómo pelea** → `visual.weapon` + `fighting_style`.
4. **Cómo llega** → `entrance` + `entrance_line`.
5. **Cómo crece en la pelea** → `transformations`.
6. **Qué técnicas usa** → `abilities`.
7. **Números** → `stats`, `combat`, `ai_profile`.
8. Revisa con la lista de la sección 12.

### Lo que separa a un buen personaje de uno del montón

- **Una idea concreta, no un poder.** "Guerrero de fuego" no dice nada. "Estibador al que le reventó una caldera en la espalda" ya trae el arma, el elemento, el vapor, el estilo y la frase.
- **Todo sale de esa idea**: el arma, los nombres de las técnicas, la entrada, el remate, los colores. La costurera pelea con una aguja de un metro, cose los pies al suelo y remata con "Última Prueba de Vestuario".
- **Una contradicción.** El gigante es paciente, la anciana es la más soberbia, el monstruo era un buen padre.
- **Frases cortas y con voz propia.** Si la frase le sirve a cualquier otro personaje, cámbiala.
- **Cada transformación cuenta algo** y cambia algo que se ve: el pelo, la piel, el arma, el estilo o el tamaño. No repitas "lo mismo pero brillando".
- **Colores: uno que manda, uno oscuro y un acento.** El aura no tiene que ser del mismo color que la ropa.
- **Un defecto en los números.** Si es rápido, que aguante menos; si es enorme, que sea lento.

## 3. Emoción y personalidad (`personality`)

No existe un campo de "emoción" libre. La emoción del personaje se expresa combinando `personality` (gestos y decisiones), `entrance`, `entrance_line`, el estilo de pelea, la pose de sus transformaciones y los nombres de sus técnicas.

| Valor | Emoción que transmite | Al presentarse | Cuando el rival se transforma | Cómo pelea |
|---|---|---|---|---|
| `orgulloso` | soberbia, desprecio | se cruza de brazos | resopla con desdén | Guarda su transformación hasta que lo humillan y no se cura hasta estar muy herido. |
| `calculador` | serenidad, desconfianza | estudia al rival | analiza antes de moverse | Usa coberturas, tiende trampas y arma jugadas de varios pasos. |
| `salvaje` | furia, euforia | ruge | ruge emocionado | Va siempre de frente: no se cubre, no usa escudos y gasta todo su maná. |
| `adaptativo` | curiosidad, concentración | da saltitos | cambia de plan | Aprende muy rápido los movimientos del rival y los esquiva. |
| `equilibrado` | determinación | choca puño y palma | se planta firme | Mezcla ataque y defensa sin extremos. |
| `burlon` | alegría, sarcasmo | le hace señas | aplaude con sorna | Provoca con risas y gestos cuando manda a volar al rival, y eso lo enfurece. |
| `honorable` | respeto, calma | hace una reverencia | inclina la cabeza | Espera a que el rival se reponga antes de atacar. |
| `frio` | indiferencia, rencor contenido | no se mueve | no reacciona | Pega y se retira antes de que le respondan. Aprende rápido. |

Todos, con menos del 20 % de vida, hacen un gesto de "último aliento" (el `burlon` se ríe y el `frio` se sacude).

Combinaciones que funcionan bien:

| personality | ai_profile | aggression | defensive_behavior | combat_intelligence |
|---|---|---|---|---|
| orgulloso | aggressive | 75 | 40 | 75 |
| calculador | tactical | 50 | 75 | 92 |
| salvaje | berserker | 95 | 15 | 40 |
| adaptativo | adaptive | 60 | 60 | 85 |
| equilibrado | balanced | 60 | 55 | 70 |
| burlon | aggressive | 70 | 40 | 70 |
| honorable | balanced | 55 | 65 | 78 |
| frio | tactical | 65 | 60 | 88 |

- `ai_profile`: `"aggressive"` | `"defensive"` | `"tactical"` | `"balanced"` | `"berserker"` | `"adaptive"`
- `combat.preferred_distance`: `"close"` | `"medium"` | `"far"`
- `aggression`, `defensive_behavior`, `combat_intelligence`: de 0 a 100. La inteligencia alta permite bloquear más golpes y aprovechar debilidades.

## 4. Estilo de pelea (`visual.weapon` + `fighting_style`)

El estilo define la guardia, el bloqueo, la esquiva, los golpes y los combos. **Debe corresponder al arma.** Si el estilo no va con el arma, se verá mal.

| `fighting_style` | `visual.weapon` | Sensación | Sus golpes |
|---|---|---|---|
| `boxeo` | none, gauntlets | rápido y preciso | jab, directo, ganchos, uppercut, puño Superman |
| `muay_thai` | none, gauntlets | duro, a corta distancia | teep, codos, rodillas, rodilla voladora |
| `taekwondo` | none | acrobático, patadas | patada lateral, hacha, tornado, metralla |
| `karate` | none, gauntlets | firme y seco | gyaku-zuki, mano de cuchillo, patada de espaldas |
| `kung_fu` | none | fluido y elegante | palmas, grulla, tigre, cola del dragón |
| `capoeira` | none | danza y engaño | queixada, meia lua, rasteira, armada |
| `lucha` | none, gauntlets | pesado y teatral | lazo, embestida, mazazo, patada voladora |
| `bestia` | claws | animal, feroz | zarpazos, salto de depredador |
| `callejero` | none, gauntlets | sucio, desenfadado | bofetada, cabezazo, patada voladora |
| `coloso` | none | pesado, pega desde arriba (para gigantes) | pisotón, aplastón, manotazo, puntapié, derrumbe, mazo de dos puños, barrida, aplauso, embestida, salto sísmico |
| `reptil` | none | a ras del suelo, corre en cuatro patas (cazadores, lagartos, bestias con manos) | lengüetazo que pesca de lejos, zarpa rastrera, salto de presa, giro de caimán, mordida |
| `abominacion` | none | torcido e imprevisible (monstruos, formas corrompidas) | azote de tentáculos, lanzas de carne, brazada deforme, convulsión |
| `rapaz` | none | suspendido en el aire (para criaturas con alas) | garras, picotazo, aletazo, látigo de cola |
| `iaido` | katana | quietud y un corte fulminante | desenvaine, cortes, tormenta de filos |
| `kendo` | katana | disciplinado | cortes verticales, hendedura |
| `esgrima` | rapier | elegante | parada y respuesta, flecha |
| `filo_doble` | dual_blades, daggers, sickles, claws | vertiginoso | tijeras, corte en X, tormenta de filos |
| `espada_pesada` | greatsword, hammer, axe, club, scythe | lento y demoledor | barrido brutal, partetierra |
| `lanza` | spear, trident | mantiene la distancia | lanzada, molinete, salto con pértiga |
| `baston` | staff | versátil | molinete, barridos, rasteira |
| `danza` | fan, whip, scythe | gracia peligrosa | latigazo, paso de danza, armada |
| `filo_y_polvora` | hoja + `offhand` de fuego | un arma en cada mano | corte y disparo, tiro a quemarropa |
| `pistolero` | pistols | móvil | disparos, deslizada, giro y fuego |
| `arquero` | bow | paciente | flecha tensada, flecha en salto |

Valores de `visual.weapon`: `"greatsword"` `"dual_blades"` `"staff"` `"pistols"` `"scythe"` `"spear"` `"gauntlets"` `"daggers"` `"katana"` `"hammer"` `"axe"` `"trident"` `"claws"` `"bow"` `"fan"` `"whip"` `"rapier"` `"club"` `"sickles"` `"none"`

**Escribe siempre `weapon`.** Si falta, se usa un mandoble.

**Cómo empuña cada arma.** Es automático, pero conviene saberlo al elegir: lanza, bastón, tridente, guadaña, mandoble, hacha, martillo, garrote y katana se llevan a dos manos (si no hay `offhand`); al conjurar suelta la izquierda y lanza con ella. Con `iaido` la katana espera en la vaina y sale solo para cortar. El arma se saca al terminar la entrada, y los de escuela de espada o pistola la guardan al ganar.

### Perder el arma, recuperarla o robarla

No hay que escribir nada: le pasa a cualquiera que lleve un arma que se pueda soltar (todas menos `gauntlets` y `claws`, que van puestas).

- **Se pierde** por un golpe a la mano, un crítico, una guardia cansada, un choque de armas o un agarre de desarme. Es más fácil si el rival es más fuerte (`strength`), más hábil (`combat_intelligence`) o usa arma pesada, látigo, estoque o patadas altas.
- **Sin arma cambia de estilo**: pelea a mano limpia con sus golpes y agarres. La de la mano izquierda (`offhand`) la conserva.
- **El arma queda en la arena**, clavada o tirada. Va por ella si le conviene; con el rival encima, primero pelea.
- **El rival puede quedársela** y pelear con el estilo de esa arma. La toman sobre todo quienes también quedaron desarmados y, de los que pelean a mano limpia, los `burlon`, `calculador` y `adaptativo`. Un `orgulloso` o un `honorable` casi nunca usa la ajena.
- **`honorable`** puede bajar la guardia y dejar que el otro la recoja. **`burlon`** y `salvaje` prefieren devolverla lanzándola.
- Con `element` `psiquico`, `gravedad` o `acero` **la llama y vuelve volando a su mano**.
- Una transformación con `weapon` propia se la devuelve: aparece en su mano.

Todo personaje armado conviene que tenga sentido también sin su arma: ponle técnicas que no dependan de ella.

### Gigantes

Con `visual.scale` de **1.65 o más** (o un modelo propio de 3 metros o más) el personaje pelea como coloso. Lo que cambia solo:

- Casi nada lo levanta ni lo empuja, cada paso hace temblar el suelo y pisa autos, barriles y cajas en vez de rodearlos.
- Es más lento para pegar y mucho más fácil de alcanzar.
- Toma al rival con una mano (`puno_coloso`) y remata con `r_coloso`. A él nadie puede abrazarlo ni levantarlo: lo tumban con `r_derribo`.

Usa `fighting_style: "coloso"` para que los golpes bajen hasta el rival; con otros estilos le pega al aire por encima. No le subas también la vida y la fuerza: el tamaño ya es una ventaja. Referencia: **Abuelo Alerce** (`abuelo_alerce.json`: `scale` 2.25, vida 11900, fuerza 910, velocidad 620).

### Pelear en el aire y contra el caído

No hay que escribir nada: le sale a cualquiera que tenga con qué (las criaturas con modelo propio usan sus propias animaciones).

- **Saltos con golpe**: con `agility` desde unos 700 salta sobre el rival y le cae con una patada, un codo, un tajo o una chilena. Mientras más agilidad, más seguido.
- **Persecución en el cielo**: si manda al rival a volar y lo alcanza, le hace una secuencia completa arriba. Depende del estilo: patadas en escalera, partido de uno solo, sacacorchos (lucha y bestias), cortes de golondrina (con filo), tiro al plato (con pistolas).
- **Al caído**: le pega en el suelo o le salta encima. Lo hacen sobre todo los `salvaje`, `burlon` y `frio`; un `honorable` nunca. El de abajo, si es ágil, puede rodar o barrerle las piernas.
- **Caer de pie**: con buena `agility` a veces se da vuelta en el aire y aterriza derrapando.
- **Volar** (`flight`): la forma de flotar sale de la personalidad: `orgulloso` y `frio` quedan de pie sobre nada, `salvaje` agazapado, `burlon` recostado, y los de mucha `intelligence` sentados en el aire.

### Lo que hacen solos (no se escribe, pero conviene saberlo)

Todo esto sale de la ficha que ya escribiste: personalidad, arma, tamaño y estadísticas.

- **Heridas**: el golpe deja huella donde cayó. Con la pierna mala cojea, con el brazo malo lo lleva colgando, con las costillas malas se tapa el costado. Solo se ve: no cambia su fuerza.
- **Estados** (`effects`): aturdido se tambalea, quemado se da manotazos, congelado tirita abrazado, envenenado se dobla, atado forcejea, confundido mira para todos lados. Un `burn`, `freeze`, `poison`, `bind`, `confuse`, `curse` o `seal` ya trae su actuación.
- **Intercambios y defensas**: si los dos atacan a la vez, ráfaga pareja de puños, patadas o filos. Con buena `combat_intelligence` atrapa el puño, detiene la hoja con las palmas o se agacha y contesta.
- **Rayos** (`category: "beam"`): solo de pie o volando firme, con al menos 9 m de por medio y contra alguien que no esté tirado. Si está cerca, primero se aleja de una voltereta. Si lo botan, se corta. Si el otro contesta con su rayo hay choque: si el tiempo se acaba en la franja blanca, nadie gana y la onda lanza a los dos. El rayo barre con velocidad limitada: no va pegado al rival. El que corre de costado se le escapa un momento, sobre todo de cerca, y lo que quede en la línea se lo lleva; el salvaje y el orgulloso suelen aguantarlo de frente.
- **Carrera**: para cerrar distancia todos aceleran, según `speed` (de unos 14 m/s un gigante a 23 los rápidos; `velocista` pasa de 35).
- **Escenario**: se impulsa en pilares y rocas, y arrincona contra la pared al que sale volando. Un `honorable` no lo hace.
- **Armas**: las pesadas (`axe`, `hammer`, `scythe`, `club`) y las de punta (`spear`, `trident`, `daggers`, `sickles`) a veces se lanzan girando y vuelven a la mano. Con distancia, juegan con ella. Un `salvaje`, `orgulloso`, `frio` o `burlon` corre arrastrando el arma pesada y saca chispas.
- **Contra un gigante** (`scale` desde 1.65): el chico le sube por el brazo, se desliza entre sus piernas o le aguanta el pie; el gigante lo barre, lo aplasta entre las palmas o lo manda a volar con un dedo.
- **Antes y después**: algunos se saludan, chocan puños o frentes. Al final, `honorable` y parecidos le dan la mano o se arrodillan junto al caído; `salvaje` y `burlon` le ponen el pie encima; `frio` y `calculador` se van sin mirar.

### Colas y alas

- **Cola** (`look.tail`, o huesos `cola_1`, `cola_2`… en un modelo propio): suma los golpes `coletazo`, `azote_cola` y `aguijon_cola`, el agarre `cola_azote` (presa de cola) y con ella alcanza objetos cercanos y los lanza. No hay que escribir nada.
- **Alas**: dos técnicas pensadas para ellas. `forma: "tornado"` suelta dos tornados que persiguen al rival (tres si la técnica es muy potente) y `forma: "aletazo"` da dos ráfagas que empujan, devuelven proyectiles y arrastran objetos. Las puede usar cualquiera; quien tiene alas las bate. Las alas se mueven solas según el cuerpo: aletean para subir, planean a toda velocidad, se cierran en picada, frenan abiertas, se inclinan al doblar, se pliegan en el suelo y tapan al cubrirse. Cada tipo (`look.wings`) tiene su peso: la membrana de `murcielago` se arruga, las `mecanicas` casi no se doblan, las de `mariposa` baten rápido. Referencia: **Carancho** (`carancho_juez.uba`), y **Candela** (`candela_sietevueltas.json`), a la que le salen alas de mariposa en su última forma.

### Criaturas que vuelan

Pon `flight.enabled: true` y el rasgo `alado`. Va y viene entre el aire y el suelo, toma altura y cae en picada cada 6 a 9 segundos, y si la mandan a volar suele abrir las alas antes de caer. La picada se puede esquivar (deja a la criatura vendida un momento), bloquear o cortar de un buen golpe.

Si es un animal con modelo propio (`hands: false`), usa `fighting_style: "rapaz"`, `grapples: ["rapto"]` y `finisher: "r_rapto"`: se lleva al rival al cielo y lo suelta. Animaciones propias útiles: `volar`, `golpe:picada`, `golpe:garras`, `golpe:aletazo`, `golpe:revez_ala`, `golpe:picotazo`, `golpe:latigo_cola`, `agarre` y `agarre:r_rapto`. Referencia: **Carancho** (`carancho_juez.uba`).

### Forcejeos

Cuando dos golpes de cerca chocan, a veces quedan trabados empujando hasta que uno cede: arma contra arma, puño contra puño, tomados de las manos, o uno le atrapa la muñeca al que viene armado. No hay que escribir nada. Lo que decide:

- **`strength`**, el cansancio, la transformación, las armas pesadas y el rasgo `manos_firmes`.
- **`personality`**: `salvaje` y `orgulloso` empujan siempre a fondo y se gastan; `calculador` y `frio` dosifican. `burlon`, `calculador` y `adaptativo` a veces aflojan de golpe para que el otro se vaya de largo: así un personaje débil puede ganarle a uno fuerte.
- Con la espalda contra el borde cuesta mucho más aguantar.

No participan quienes usan arco, pistolas, látigo o abanico, ni las bestias a cuatro patas.

### Agarres y remates (`grapples`, `finisher`, `finishers`, `finisher_name`)

Son escenas de a dos. Los agarres vencen a quien se cubre demasiado (los de desarme los puede hacer cualquiera, aunque no los pongas); el rival puede zafarse o darles la vuelta. El remate aparece cuando al rival le queda muy poca vida y lo tiene al alcance. Los cuatro campos son opcionales: sin ellos usa los de su estilo.

`grapples` (hasta 6, elige 2 o 3):

| Valor | Qué hace | Necesita |
|---|---|---|
| `suplex` | lo levanta y lo estrella hacia atrás | |
| `cadera` | proyección de judo | |
| `garganta` | lo alza del cuello y lo hunde en el suelo | |
| `clinch` | lo toma de la nuca y le da rodillazos | |
| `amarre` | ganchos a las costillas y uppercut | |
| `molino` | lo gira de las piernas y lo lanza | |
| `cazar` | lo derriba y lo destroza en el suelo | |
| `mordida` | lo toma de la pierna con la boca y lo sacude | solo criaturas sin manos (la usan siempre) |
| `mente` | lo levanta sin tocarlo y lo azota | poder mental o de gravedad, para que tenga sentido |
| `atravesar` | lo clava y lo saca de una patada | arma cuerpo a cuerpo |
| `espalda` | pasa por detrás y le abre la espalda | arma cuerpo a cuerpo |
| `quemarropa` | lo sujeta y le dispara | pistola |
| `placaje` | lo embiste y se lo lleva por delante hasta el suelo | |
| `guillotina` | le encierra el cuello y cae con todo su peso | |
| `puno_coloso` | lo toma con una mano, lo levanta y lo estrella | solo gigantes |
| `fauces` | lo atrapa, lo mastica contra el pecho y lo escupe | mejor con `fauces_pecho` |
| `cola_azote` | le enrosca la cola en la pierna y lo estampa de lado a lado | solo quien tiene cola (sale solo) |
| `rapto` | le clava las garras, se lo lleva al cielo y lo suelta | criatura con alas |
| `arrebatar` | le tuerce la muñeca y le quita el arma | que el rival lleve arma |
| `desarme` | le rompe la muñeca de un rodillazo y el arma sale volando | que el rival lleve arma |

`finisher` (el principal) y `finishers` (lista de hasta 4 para alternar; en cada pelea sale uno al azar, así no termina siempre igual):

| Valor | Qué se ve | Necesita |
|---|---|---|
| `r_golpes` | ráfaga de puños y uppercut final | |
| `r_patada` | rodillazo, patada y giro en el aire | |
| `r_rompe` | lo alza sobre la cabeza y lo parte en la rodilla | |
| `r_mente` | cierra la mano y lo apaga a distancia | |
| `r_filo` | lo cruza de un corte; un segundo después, cae | arma cuerpo a cuerpo |
| `r_aplastar` | lo derriba y salta con el arma encima | arma cuerpo a cuerpo |
| `r_estandarte` | lo ensarta y lo alza como bandera | arma cuerpo a cuerpo |
| `r_polvora` | le da la espalda y dispara | pistola |
| `r_meteoro` | lo manda a las nubes, lo alcanza y baja con él | |
| `r_corazon` | le hunde la mano en el pecho y suelta su poder adentro | |
| `r_tumba` | lo pisa hasta que el suelo se lo traga | |
| `r_arrastre` | lo toma de la cara y lo arrastra por media arena | |
| `r_mordida` | lo arrastra a mordiscos y lo estrella | solo criaturas sin manos |
| `r_poder` | levanta las manos y su elemento lo encierra y lo aplasta | un `element` |
| `r_mil` | lo cruza una y otra vez, cada vez más rápido | arma cuerpo a cuerpo |
| `r_siega` | le siega las piernas, lo engancha y lo entierra | arma cuerpo a cuerpo, ideal guadaña |
| `r_columna` | golpea arriba y abajo, planta el arma y termina con los dos pies | arma cuerpo a cuerpo, ideal asta |
| `r_vals` | baila con él una sola pieza | arma cuerpo a cuerpo |
| `r_flechas` | lo clava al suelo flecha por flecha | arco |
| `r_coloso` | lo levanta, lo suelta y le deja caer el pie encima | solo gigantes |
| `r_rapto` | lo sube, lo suelta y baja detrás en picada | criatura con alas |
| `r_derribo` | le quiebra la rodilla, le corre por el pecho y lo tumba | se usa solo contra gigantes |

`finisher_name`: nombre propio del remate principal, máximo 40 caracteres. Sale en pantalla.

```json
"grapples": ["espalda", "atravesar"],
"finisher": "r_filo",
"finishers": ["r_mil", "r_vals"],
"finisher_name": "Mil pliegues, un corte"
```

### Ensañamiento (`humiliation`, `hate_lines`)

Cuando el rival ya no da más, este personaje puede ir a buscarlo, decirle algo a la cara y arrastrarlo por la arena. No lo mata: lo deja marcado, y el otro puede soltarse a mitad de camino. Los dos se acuerdan en la revancha.

| `humiliation` | Qué se ve |
|---|---|
| `h_pelo` | lo pone de rodillas, le habla de cerca y se lo lleva de la cabeza |
| `h_pierna` | lo pisa, le habla despacio, lo arrastra de una pierna y lo lanza |
| `h_cara` | lo alza, le hunde la cara en el suelo y corre |
| `ninguna` | nunca lo hace |

**También conversan.** Durante la pelea se hablan con globos de cómic sobre la cabeza: al empezar, al transformarse, cuando duele, cuando van ganando. Lo que dicen sale de su `personality`, y si ya pelearon antes recuerdan quién ganó o quién arrastró a quién. No hay que escribir nada; `entrance_line` y `hate_lines` son las que puedes poner tú. Las `criatura` que no hablan siguen en silencio.

**Se pone brutal según la fase.** Sin transformar, lo arrastra caminando. Transformado (o si es de los rápidos) ya no camina: corre, abre una zanja y lo va reventando contra rocas, pilares y casas. Si vuela (`flight.enabled`) y ya subió de nivel, lo lleva volando a ras de suelo de punta a punta, sube y baja en picada con él. Si su `humiliation` es `h_pierna`, por tierra lo lleva de una pierna azotándolo de lado a lado como un trapo, y volando lo cuelga cabeza abajo rozando el suelo. El que vuela siempre termina arriba y lo baja de una de tres maneras: cae en picada con él, lo hace girar y lo arroja, o lo suelta y lo hunde con los dos puños. Mientras más fase, más golpes. Cada golpe le da rabia al otro: puede zafarse de un cabezazo, recuperar algo de vida y seguir peleando.

Sin este campo decide su `personality`: salvaje, burlón y orgulloso casi siempre; frío a veces; los demás solo si tienen algo que cobrarse (un brazo, una burla, derrotas anteriores). El honorable no lo hace nunca: le da un respiro y se lo dice.

**Después del final también cuenta.** Cuando cae el último golpe, el ganador se acerca y reacciona según cómo se trataron: si lo arrastraron, le quitaron un brazo o se burlaron de él, pisotea o le sigue pegando al caído y se lo dice; si se saludaron antes de pelear, si el otro le perdonó un golpe o si ya tienen varias peleas limpias a cuestas, se despide con respeto, se inclina o le da la mano. Su `personality` empuja para un lado u otro (salvaje y orgulloso hacia el odio, honorable y equilibrado hacia el respeto), y con `"humiliation": "ninguna"` nunca golpea a un caído. No hay que escribir nada.

`hate_lines`: hasta 6 frases de 110 letras como máximo. Si no las pones, usa las de su carácter. Si el rival le arrancó algo o ya lo arrastró antes, habla de eso.

```json
"humiliation": "h_pierna",
"hate_lines": ["No grites. Todavía no empiezo.", "Te avisé tres veces."]
```

## 5. Entrada (`entrance`, `entrance_line`)

| `entrance` | Qué se ve | Va bien con |
|---|---|---|
| `caminata` | llega andando sin prisa | seguridad, respeto |
| `carrera` | entra corriendo y frena | entusiasmo, urgencia |
| `salto` | salta desde fuera y aterriza | descaro, agilidad |
| `caida` | cae del cielo y sacude el suelo | furia, poder bruto |
| `relampago` | aparece con un rayo | frialdad, amenaza |
| `humo` | surge entre polvo | misterio, sigilo |
| `suelo` | emerge desde abajo | oscuridad, algo antiguo |
| `descenso` | baja flotando erguido | soberbia, divinidad |
| `meteoro` | cae dentro de una roca en llamas y sale del cráter (el hoyo queda para la pelea) | fuego, bestias, fuerza bruta |
| `portal` | se abre un círculo en el aire y lo cruza | magia, mente, vacío, otro mundo |
| `pilar` | nace dentro de una columna de su elemento | elegidos, espíritus, luz, agua |
| `muro` | atraviesa una pared corriendo | salvajes, brutos, impacientes |
| `trono` | espera sentado en su trono, aburrido, y se levanta | reyes, tiranos, orgullosos |
| `desfile` | alfombra, reflectores y confeti | artistas, burlones, estrellas |
| `enjambre` | miles de fragmentos se juntan y forman su cuerpo | arena, cristal, insectos, máquinas |
| `arrastre` | camina arrastrando el arma y saca chispas; al llegar, apunta al rival | armas grandes, venganza, frialdad |

Cada entrada tiene su propia cámara: planos bajos, contrapicado al plantarse y primer plano del rostro. Por eso vale la pena cuidar la cara y el pecho del personaje. Si no pones `entrance`, se usa una que va con su `personality`.

`entrance_line`: la frase de su presentación, **máximo 120 caracteres**. Debe sonar a su carácter:

- orgulloso: "Procura durar más de un minuto."
- salvaje: "¡Por fin! ¡Pégame con todo lo que tengas!"
- honorable: "Gracias por aceptar. Daré lo mejor de mí."
- frio: "Acabemos."
- burlon: "Tranquilo, prometo no reírme... mucho."

## 6. Cómo avanza un combate (importante)

Las peleas van por fases y cada personaje se suelta a su ritmo. **El reloj no influye**: lo que lo empuja es lo que pasa en la pelea (golpes intercambiados, daño recibido, cómo va el rival, si alguien se transformó) y su personalidad. Un `salvaje` se enciende antes que un `frio`.

| Fase | Golpes | Habilidades permitidas |
|---|---|---|
| Tanteo | sueltos y simples | **ninguna** |
| Se calientan | cadenas de 2, agarres | solo **ligeras**; primera transformación |
| En serio | cadenas de 3, agarres | ligeras y **medias**; entorno |
| Sin límites | cadenas largas, agarres | **todas** |

El motor clasifica cada habilidad así:

- **Definitiva** (cumple alguna): `category` es `beam` o `meteor`; `powerScale` ≥ 1.35; `damage` ≥ 1400; `cooldown` ≥ 14.
- **Media** (si no es definitiva y cumple alguna): tiene `stun`, `freeze`, `time_slow`, `summon` o `invulnerability`; `damage` ≥ 850; `powerScale` ≥ 1.12; `mana_cost` ≥ 220; `cooldown` ≥ 8.5.
- **Ligera**: todo lo demás.

Por eso cada personaje necesita **habilidades de las tres categorías**. Si todas son fuertes, pasará media pelea sin usar ninguna.

### Rivales con memoria

En las peleas uno contra uno, cada luchador guarda lo que vivió contra ese rival y lo usa en la revancha. No hay que escribir nada: funciona con cualquier personaje. Lo que decide cuánto aprende es:

- **`personality`**: el `adaptativo` y el `calculador` son los que más aprenden; `frio`, `honorable` y `equilibrado`, bastante; `burlon` y `orgulloso`, menos; el `salvaje`, casi nada.
- **`combat_intelligence`**: más inteligencia, mejor memoria.
- **El resultado**: perder enseña más que ganar.

Qué cambia: reconoce antes hasta dos técnicas que le dolieron, evita los planes que le salieron mal y prefiere los que funcionaron, ajusta la distancia, cuida el arma si se la quitaron y dice otra frase al entrar. **Consejo**: dale al menos tres habilidades fuertes distintas. A quien depende de una sola, se la van a leer en la revancha.

## 7. Transformaciones (`transformations`)

Opcionales, hasta 10 (recomendado: 1 a 3). Lístalas **de mayor a menor `hpThreshold`**. Representan el cambio emocional del personaje: la calma que se rompe, el orgullo herido, la promesa que se cumple.

| Campo | Valores |
|---|---|
| `id`, `name`, `auraColor` | obligatorios |
| `hpThreshold` | 0.05 a 1: se activa al bajar a esa fracción de vida |
| `powerMultiplier` | 1 a 4 (recomendado 1.2 a 1.7) |
| `speedMultiplier`, `defenseMultiplier` | 0.8 a 3 |
| `healPercent` | 0 a 0.6 (recomendado hasta 0.12) |
| `scaleBoost` | 1 a 2.4. Si el tamaño final llega a **1.65**, en esa fase pelea como gigante |
| `duration` | segundos; 0 u omitido = hasta el final |
| `primaryColor`, `secondaryColor`, `accentColor`, `eyeColor` | color hexadecimal |
| `weapon` | arma de esta fase (cambia también el estilo) |
| `fighting_style` | cambia el estilo en esta fase |
| `addHorns`, `addCrown`, `addHalo`, `addWings` | true/false. Úsalos con moderación: no pongas alas salvo que el personaje las pida. |
| `hairSpikeLevel` | 0, 1 o 2 |
| `trigger` | qué la despierta: `vida` (al bajar de cierta vida), `furia` (cuando la rabia lo desborda), `rival_transformado` (si el rival se transforma primero), `desarmado` (al perder su arma), `humillado` (si le conectan un combo largo). Con cualquiera que no sea `vida`, igual se activa si la vida baja mucho |
| `cost` | qué le cuesta: `ninguno` (sin costo), `consume` (le consume vida), `agota` (lo agota), `descontrol` (pierde el control: no se defiende ni piensa) |

Un cambio de estilo en una transformación es muy expresivo: por ejemplo, de `kendo` (contenido) a `bestia` con `"weapon": "claws"` (desatado).

### Convertirse en otra cosa (`look.mutations`)

Dentro del `look` de una transformación (o en `visual.look` si nació así), hasta 7. Al transformarse le brotan de a una mientras el cuerpo se le quiebra; no hay que animar nada.

`tentaculos` (tentáculos en la espalda: pegan, atraviesan y sujetan) · `brazos_extra` (otro par de brazos) · `fauces_pecho` (fauces en el pecho: mastican al agarrar) · `joroba` (joroba con púas) · `garras` (garras enormes) · `hocico` (hocico con colmillos que se abre al morder) · `cresta` (cresta por el lomo) · `ojos` (más ojos) · `brazo_deforme` (un brazo deforme y gigante)

`mutationColor` es el color de esa carne; conviene cambiar también `skinColor` para que todo el cuerpo combine. Van bien con `"fighting_style": "abominacion"` y el agarre `fauces` (abrazo voraz). `tentaculos` agrega solo los golpes `azote_tentaculos` y `lanzas_carne`.

Para un monstruo que crece: primera forma con 2 a 4 mutaciones y `scaleBoost` 1.15; forma final con más mutaciones y `scaleBoost` 2. Referencia: **Remedio** (`remedio_santos.json`), un boticario flaco que termina convertido en gigante, y **Yacú** (`yacu_barro.json`), que ya nace con hocico, garras y cresta. No funciona con modelos 3D propios: ahí cada forma trae su modelo.

### Efectos de la transformación (`fx`)

- `aura`: `llamas` `liquida` `sombras` `rayos` `cristales` `petalos`
- `particulas`: `chispas` `burbujas` `brasas` `papel` `hojas` `esquirlas`
- `entrada`: `columna` `erupcion` `implosion` `torbellino` `lluvia` `sello`
- `pose`: `rugido` `meditar` `brazos_al_cielo` `punos_cruzados` `rodilla` `desafio` `alzar_arma` `encorvado` `cruz` `saludo` `agazapado` `elevacion`
- `colores`: 1 o 2 colores `"#rrggbb"`

## 8. Habilidades (`abilities`)

Mínimo 1; recomendado **7 a 10**. Cada una necesita `id` (único) y `name`.

| Campo | Valores |
|---|---|
| `category` | `physical` `melee` `ranged` `projectile` `beam` `meteor` `magic` `aoe` `transformation` `regeneration` `summon` `teleport` `defense` `counter` `control` `environment` `passive` `buff` |
| `target` | `enemy` `self` `area` |
| `damage` | 0 en adelante (ligera 300–700, media 850–1300, definitiva 1400–2400) |
| `damageType` | `physical` `fire` `ice` `lightning` `dark` `holy` `arcane` `poison` `true` |
| `range` | metros (cuerpo a cuerpo 4–6, a distancia 16–26) |
| `radius` | metros, para `area` |
| `powerScale` | 0.6 a 4 |
| `cooldown` | segundos |
| `mana_cost`, `stamina_cost` | que quepan en el maná y la energía del personaje |
| `accuracy` | 1 a 100 |
| `condition` | `always`, `low_hp` (65 % o menos), `high_hp` (60 % o más), `enemy_close` (6.5 m o menos), `enemy_far` (8.5 m o más), `enemy_casting` |
| `minStage`, `maxStage` | fase desde/hasta la que está disponible: 0 = base, 1 = primera transformación, 2 = segunda |
| `description` | una frase |

### `effects`

Lista de objetos, por ejemplo `{ "type": "stun", "duration": 1.4 }`.

Tipos: `damage` `heal` `regeneration` `shield` `burn` `freeze` `poison` `stun` `knockback` `teleport` `summon` `transformation` `invisibility` `lifesteal` `invulnerability` `time_slow` `increase_damage` `increase_speed` `defense_up` `counter` `seal` (no puede usar técnicas) `mana_drain` (le roba energía) `copy` (copia la última técnica del rival) `confuse` (falla más) `phase` (los golpes lo atraviesan) `bind` (no puede moverse) `curse` (al atacar se lastima)

Parámetros: `value`, `duration`, `force` (empuje), `multiplier`, `ratio` (0 a 1, robo de vida), `damagePerSecond`, `healPerSecond`, `damageType`, `summonName`, `summonColor`.

### `visual`

- `animation`: `slash` `thrust` `cast` `slam` `dash` `transform` `guard` `shoot` `flurry` `uppercut` `kick` `sprint` `vibrate` `spin` `dive` `clap` `charge` `flyer` `cross_punch` `hammer_fist` `flying_knee` `axe_kick` `rapid_kicks` `backflip` `slide` `super_pose` `energy_push` `warp_strike`
- `effect`: `none` `speed_lines` `speed_clones` `speed_tunnel` `lightning_nova` `sky_lightning` `sonic_ring` `time_distortion` `tornado` `lightning_orb` `wind_gust` `electric_aura` `clone_flurry` `shockwave_dome` `molecular_phase` `time_remnant` `flame_burst` `frost_nova` `arcane_sigil` `black_hole` `solar_flare` `chain_lightning` `speed_storm` `blade_cyclone` `energy_geyser`
- `color`: color hexadecimal
- `gesto`: cómo mueve el cuerpo al lanzarla. Si no lo pones, se elige solo según la habilidad.

| `gesto` | Qué hace | Va bien con |
|---|---|---|
| `lanzar` | arma el brazo atrás y suelta con la palma | proyectiles, orbes |
| `rayo` | junta en la cadera y empuja con las dos manos | rayos sostenidos |
| `canon` | extiende un brazo y se sujeta la muñeca con la otra mano | rayos muy potentes |
| `pecho` | abre los brazos y lo suelta desde el pecho | rayos de criaturas, máquinas o núcleos de energía |
| `dedos` | apunta con dos dedos, el cuerpo de perfil | rayos finos y precisos, villanos elegantes |
| `arma` | levanta el arma y el rayo sale por la punta | rayos de espadachines, lanceros y magos con bastón (sin arma larga usa `canon`) |
| `rugido` | echa la cabeza atrás y lo suelta por la boca | dragones, bestias, cantos y gritos |
| `cielo` | alza los brazos y los baja de golpe | meteoros, lluvias |
| `suelo` | salta el brazo arriba y golpea el piso, de rodillas | espinas, grietas, muros |
| `aura` | se encoge y se abre de pecho | mejoras, curación |
| `mente` | concentra junto a la sien y extiende la mano | telequinesis, control |
| `estallido` | se agacha y se abre en el aire | explosiones alrededor |
| `sello` | junta las manos y llama | invocaciones |
| `barrer` | cruza el brazo de lado a lado | cortes de energía, ventiscas |

Los rayos sostenidos (`category: "beam"`) se cargan un instante antes de salir, y cambian de aspecto según su `elemento`: el fuego hierve, el rayo suelta descargas, el hielo lleva vetas, la sombra tiene el centro oscuro. Si no pones `gesto`, cada rayo elige entre `canon`, `rayo`, `pecho` y `dedos`. Una muralla los detiene.

`voice` (opcional, va junto a `name`) elige la voz de sus gritos: `heroe` `bruto` `heroina` `guerrera` `villano` `criatura`. Si no la pones, el juego elige según cómo es. Solo son gritos: lo que dice con palabras sale escrito en su globo. Si es mujer, pon `heroina` o `guerrera`: por el nombre solo, el juego puede equivocarse.

Los demás sonidos no se escriben: salen del arma que lleva, del elemento de cada técnica y del suelo de la arena.

Todos pueden hacer **parry**: salen al encuentro del golpe en el momento justo, no reciben daño y el rival queda abierto. También pueden devolver un proyectil. Sale más seguido con `combat_intelligence` alta, con el rasgo `lector`, con los estilos `esgrima`, `kendo`, `iaido`, `kung_fu`, `karate` y `boxeo`, y contra golpes que ya vieron varias veces. Los de temperamento salvaje casi no lo usan, y nadie puede con un rival gigantesco.

Si una muralla queda en medio, el luchador decide solo qué hacer según su forma de ser: romperla, saltarla, rodearla, patearla contra el rival o aprovechar para recuperar el aliento.

- `beamWidth`: 0.2 a 4
- `fx`: apariencia propia de la técnica
  - `forma`: `media_luna` `cruz` `balas` `punos` `garras` `lanzas` `orbe` `serpiente` `anillos` `columna` `lluvia` `explosion` `muro` `espiral` `meteoros` `cadenas`
  - `carga`: `esfera` `anillos` `runas` `succion` `chispas` `suelo` `orbitas` `destello`
  - `impacto`: `estallido` `cristales` `rayos` `humo` `ondas` `tajos` `crater` `salpicadura` `sello` `pilar`
  - `elemento`: `psiquico` `hueso` `gravedad` `sonido` `tiempo` `tinta` `naturaleza` `arena` `plasma` `cristal` `fuego` `hielo` `rayo` `agua` `viento` `tierra` `sangre` `veneno` `sombra` `luz` `arcano` `acero` `vacio` `espiritu`. **También decide el sonido**: cada elemento tiene el suyo al salir y al llegar, así que pon el que de verdad se ve
  - `colores`: 1 o 2 colores `"#rrggbb"`

### Técnicas con coreografía (`visual.tecnica`)

Una técnica reemplaza el gesto y el efecto normal de la habilidad por una escena completa: preparación, golpe y remate. **El daño es el mismo de la habilidad**; solo se reparte en los instantes en que se la ve pegar. Los colores salen de `visual.color` y del `elemento` de la habilidad.

| `tecnica` | Cómo se ve | Pide filo |
| --- | --- | --- |
| `desenvaine_fantasma` | Desenvaine fantasma: cruza al rival en un parpadeo; los cortes aparecen después, cuando envaina | sí |
| `sellos` | Sellos encadenados: cuatro gestos con las manos, palma al suelo y una columna de su elemento bajo el rival | no |
| `liberacion` | Liberación del arma: despierta su arma con un gesto, la rodea una columna de energía y suelta un tajo colosal | sí |
| `red_de_cortes` | Red de cortes: dos dedos dibujan en el aire una red de líneas sobre el rival; al cerrar la mano, cortan todas | no |
| `guardian` | Guardián espectral: a su espalda se levanta un gigante de energía que copia su puñetazo y aplasta al rival | no |
| `rueda_de_filos` | Rueda de filos: una rueda de hojas gira a su espalda y sale disparada una por una | no |
| `golpe_eco` | Golpe con eco: un puñetazo seco, un instante de silencio, y el mismo golpe vuelve a estallar por dentro | no |
| `colapso` | Colapso: comprime el aire entre las palmas hasta formar un punto y lo suelta: todo se hunde hacia el rival y revienta | no |
| `mil_pasos` | Mil pasos: desaparece y golpea desde cinco lados; el último cae desde arriba | no |
| `territorio` | Territorio: un gesto, el suelo se tiñe de su elemento y dentro del círculo todo golpea al rival | no |
| `instante_detenido` | Instante detenido: el mundo pierde el color y se queda quieto; solo él camina, golpea y chasquea los dedos: todo el daño llega junto | no |
| `lluvia_de_punos` | Lluvia de puños: se le pega y descarga tantos puñetazos que se le multiplican los brazos; el último lo manda a volar | no |
| `golpe_titan` | Puño del titán: junta toda la fuerza en un brazo que parece crecer; el golpe levanta el suelo en línea hasta el rival | no |
| `taladro` | Taladro de energía: la energía gira alrededor de su brazo en punta; se la clava y sigue girando hasta atravesarlo | no |
| `danza_elemental` | Danza de cortes: encadena cuatro cortes girando sin parar y cada uno deja en el aire una cinta de su elemento | sí |
| `cielo_abierto` | Cielo abierto: levanta la mano, se apilan círculos sobre el rival hasta el cielo y por el centro cae una columna de luz | no |

- Ponla en 1 a 3 habilidades, de las fuertes: con `cooldown` de 6 o más. En un golpe rápido se vuelve repetitiva.
- Sirve en habilidades contra el rival o de área que hagan daño. En `beam`, `meteor`, `transformation` o sobre uno mismo no hace nada.
- Si pide filo y el arma se perdió, sale la versión normal de la habilidad. Lo mismo si faltan los dos brazos, o una pierna en las que corren.
- Mientras la hace recibe menos daño y aguanta un golpe que lo mandaría a volar; el segundo, un aturdimiento o un agarre se la cortan, y la recupera antes.
- Se esquiva moviéndose en el último instante, salvo `mil_pasos`, `desenvaine_fantasma` e `instante_detenido`, que siguen al rival.

`"visual": { "color": "#e11d48", "tecnica": "liberacion", "fx": { "elemento": "sangre" } }`

- Si los dos sueltan su técnica casi a la vez, chocan a medio camino: parejas, se anulan; si una es bastante más fuerte, pasa con lo que le sobró.
- En la pestaña Personajes, «Ensayar» muestra cualquier técnica o el arranque veloz en la vista previa.

### Velocidad (`speed_style`)

Va junto a `name`. Cambia cómo esquiva, cómo cierra la distancia de golpe y el rastro que dejan sus ataques. No cambia el daño. Si no la pones, solo la tienen los muy veloces (promedio de `speed` y `agility` de 965 o más) y se elige por su elemento. Con `"ninguno"` no la usa.

| `speed_style` | Cómo se ve |
| --- | --- |
| `paso_vacio` | Paso vacío: desaparece en un parpadeo y ya está en otro lado; queda un corte vertical en el aire |
| `espejismo` | Espejismo: deja una copia de sí mismo tan nítida que el rival le pega a la equivocada |
| `centella` | Centella: corre como una descarga: un rayo quebrado une donde estaba con donde está |
| `marca` | Salto a la marca: deja un sello en el suelo o en el rival y salta de uno a otro |
| `caldera` | Caldera: la sangre le hierve: echa vapor, se le ve pasar como un manchón y los golpes se le multiplican |
| `compas` | Compás propio: su tiempo corre más rápido que el de los demás: deja una fila de siluetas quietas, una por instante |
| `haz` | Hecho luz: se vuelve una línea de luz y se arma de nuevo al llegar |

### Kit recomendado

- 2–3 ligeras (una a distancia y una cercana).
- 2 medias (una de control).
- 1 defensa o esquiva (`defense`, `counter` o `teleport`).
- 1 curación (`regeneration`, `target: "self"`), si encaja con su carácter.
- 1–2 definitivas (puedes reservarlas con `minStage`).
- En la fase base debe haber **al menos 3 habilidades disponibles**.

## Cómo piensa en combate (`tactics`)

Cada luchador lee la pelea, elige un plan (presionar, mantener distancia, contraatacar, romper el escudo, engañar, cubrirse, salir vivo o todo o nada) y lo cambia si le sale mal. No se guía por el reloj: se va soltando según los golpes que da y recibe.

Con `tactics` eliges cómo usa **el escenario y su ingenio** (hasta 6):

| Valor | Qué hace | Le queda a |
|---|---|---|
| `cobertura` | Corre a esconderse detrás de autos, rocas, edificios o pilares; ese objeto recibe las técnicas por él hasta romperse | casi todos |
| `impulso` | Salta desde una pared u objeto y cae sobre el rival | ágiles, salvajes |
| `muro` | Arrastra un objeto y se cubre; si no hay nada cerca, arranca el suelo del escenario o lo hace con su `element` (huesos, hielo, raíces...) | defensivos, guardianes |
| `telequinesis` | Levanta hasta 3 objetos (incluso autos) y los lanza uno tras otro | psíquicos, gravedad |
| `humo` | Se pierde de vista con polvo, arena, nieve, vapor o reventando un barril, según el lugar | pícaros, asesinos |
| `senuelo` | Deja una copia y se escabulle | astutos, ilusionistas |

Si no lo pones, se deducen de su personalidad, inteligencia y elemento. Con `"tactics": []` pelea sin usar el entorno. Cuanto más inteligente es el rival, menos cae en los engaños.

## 9. Efectos por piezas (opcional, para que sea único)

Se escriben como `"pieza:movimiento"`.

Piezas: `espada` `cristal` `orbe` `anillo` `llama` `hoja` `hueso` `lanza` `engranaje` `pergamino` `escudo` `pluma` `roca` `estrella` `ojo` `rayo`

| Dónde | Movimientos permitidos |
|---|---|
| `transformations[].fx.aura`, `aura2`, `particulas` | `orbita` `ascenso` `caida` `helice` `pulso` `abanico` `cinturon` `tormenta` `suelo` `cupula` |
| `transformations[].fx.accesorios` (hasta 4) | `abanico` `orbita` `corona` `hombros` `brazos` `halo` `cola` `circulo` (o `"alas"`) |
| `transformations[].fx.entrada` y `abilities[].visual.fx.forma` | `recto` `arco` `helice` `boomerang` `lluvia` `estallido` `convergencia` `pilar` `orbita` `zigzag` |

### Piezas y formas disponibles

- Piezas: `espada`, `cristal`, `orbe`, `anillo`, `llama`, `hoja`, `hueso`, `lanza`, `engranaje`, `pergamino`, `escudo`, `pluma`, `roca`, `estrella`, `ojo`, `rayo`, `craneo`, `colmillo`, `petalo`, `gota`, `cadena`, `luna`, `cubo`, `mariposa`, `sierra`, `nota`
- `forma`: `media_luna`, `cruz`, `balas`, `punos`, `garras`, `lanzas`, `orbe`, `serpiente`, `anillos`, `columna`, `lluvia`, `explosion`, `muro`, `espiral`, `meteoros`, `cadenas`, `espinas`, `tentaculos`, `cupula`, `petalos`, `manos`, `escombros`, `grieta`, `cuchillas`, `tornado`, `aletazo`
- `impacto`: `estallido`, `cristales`, `rayos`, `humo`, `ondas`, `tajos`, `crater`, `salpicadura`, `sello`, `pilar`, `implosion`, `espinas`, `petalos`, `huesos`

## Tipos (`visual.element`, `visual.element2`)

Cada tipo le gana a 4, pierde con 4 y tiene un opuesto (los dos se dañan de más). Ninguno es mejor que otro: la tabla cierra exacta y se comprobó con miles de peleas. **No hay que buscar "el tipo más fuerte"; elige el que cuente mejor al personaje.**

- `element`: su tipo. Vale para defenderse, para sus golpes y para las técnicas que no digan otro.
- `element2` (opcional): segundo tipo. Las ventajas y desventajas se promedian: más cobertura, pero también más flancos.
- Cada técnica puede ser de otro tipo con `visual.fx.elemento`. Dos o tres tipos en el repertorio dan respuesta a más rivales.
- Una transformación puede cambiarlo con su propio `element`.
- Ventaja: ×1.12 de daño. Desventaja: ×0.89. Opuestos: ×1.1 los dos. Mismo tipo: ×0.95. Los golpes sin técnica llevan la mitad de ese efecto.
- `resistances` y `weaknesses` son aparte y opcionales. Si pones más resistencias que debilidades, cada una protege menos. Lo sano: una y una, o ninguna.

| Tipo | Le gana a | Pierde con | Opuesto | Por naturaleza |
|---|---|---|---|---|
| `fuego` | naturaleza, acero, tinta, veneno | agua, vacio, tiempo, arena | hielo | pega más fuerte, recibe más daño |
| `agua` | fuego, tierra, tinta, plasma | rayo, naturaleza, veneno, sangre | arena | recibe menos daño, da menos golpes críticos |
| `tierra` | rayo, cristal, hueso, plasma | agua, hielo, naturaleza, espiritu | viento | tiene más vida, se mueve más lento |
| `viento` | arena, veneno, sonido, gravedad | rayo, sombra, vacio, plasma | tierra | se mueve más rápido, tiene menos vida |
| `rayo` | agua, acero, viento, psiquico | tierra, hueso, cristal, arena | gravedad | da más golpes críticos, recibe más daño |
| `hielo` | naturaleza, sangre, tiempo, tierra | luz, sonido, acero, plasma | fuego | recibe menos daño, se mueve más lento |
| `naturaleza` | agua, tierra, arena, luz | fuego, hielo, veneno, acero | tiempo | tiene más vida, pega más suave |
| `veneno` | naturaleza, sangre, agua, psiquico | fuego, viento, luz, espiritu | cristal | pega más fuerte, los golpes lo frenan más |
| `luz` | veneno, hielo, hueso, tiempo | naturaleza, vacio, gravedad, tinta | sombra | se mueve más rápido, pega más suave |
| `sombra` | psiquico, espiritu, viento, sonido | arcano, sangre, cristal, plasma | luz | da más golpes críticos, tiene menos vida |
| `vacio` | luz, sonido, fuego, viento | tinta, sangre, hueso, cristal | espiritu | pega más fuerte, tiene menos vida |
| `espiritu` | tierra, veneno, hueso, gravedad | sombra, arcano, tinta, plasma | vacio | se mueve más rápido, los golpes lo frenan más |
| `arcano` | espiritu, gravedad, sombra, tiempo | psiquico, tinta, sangre, hueso | plasma | pega más fuerte, se mueve más lento |
| `psiquico` | arcano, arena, gravedad, sonido | rayo, veneno, sombra, hueso | acero | da más golpes críticos, los golpes lo frenan más |
| `tiempo` | acero, cristal, fuego, tinta | hielo, luz, arcano, gravedad | naturaleza | se mueve más rápido, da menos golpes críticos |
| `gravedad` | luz, arena, tiempo, plasma | viento, espiritu, arcano, psiquico | rayo | cuesta frenarlo a golpes, se mueve más lento |
| `sonido` | cristal, acero, hielo, hueso | viento, sombra, vacio, psiquico | tinta | da más golpes críticos, pega más suave |
| `tinta` | luz, arcano, vacio, espiritu | fuego, agua, tiempo, arena | sonido | se mueve más rápido, recibe más daño |
| `sangre` | arcano, sombra, vacio, agua | hielo, veneno, acero, arena | hueso | tiene más vida, los golpes lo frenan más |
| `hueso` | rayo, vacio, arcano, psiquico | tierra, luz, espiritu, sonido | sangre | cuesta frenarlo a golpes, tiene menos vida |
| `acero` | naturaleza, hielo, cristal, sangre | fuego, rayo, tiempo, sonido | psiquico | recibe menos daño, pega más suave |
| `cristal` | plasma, rayo, sombra, vacio | tierra, tiempo, sonido, acero | veneno | cuesta frenarlo a golpes, recibe más daño |
| `arena` | fuego, rayo, sangre, tinta | viento, naturaleza, psiquico, gravedad | agua | tiene más vida, da menos golpes críticos |
| `plasma` | hielo, sombra, viento, espiritu | agua, tierra, gravedad, cristal | arcano | pega más fuerte, da menos golpes críticos |

(`sombra` se muestra como "Oscuridad".)

**Modo Equilibrado.** El juego prueba a cada personaje en peleas invisibles y ajusta cuánto pega y cuánto aguanta para que cualquiera tenga oportunidad. Por eso no hace falta inflar los números: exagerarlos solo sirve en modo Original. En un torneo se elige con cuál de los dos se pelea.

## Cuerpo, armas y poder propio (`visual`)

Aquí se arma casi cualquier idea. Todo es opcional.

- `scale` (0.6 a 2.8): estatura. `bulk` (0.65 a 1.6): contextura.
- `weapon`: mano derecha. **`offhand`: mano izquierda**, con cualquier otra arma (`"weapon": "katana", "offhand": "pistols"`). Con arma de fuego o arco en una mano, además dispara entre golpes. `"offhand": "none"` deja esa mano libre.
- `element`: su poder propio. Envuelve sus armas, golpes y disparos en partículas, define sus muros y se usa en las técnicas que no digan otro elemento. Las balas de un `psiquico` persiguen al rival. Valores: `psiquico`, `hueso`, `gravedad`, `sonido`, `tiempo`, `tinta`, `naturaleza`, `arena`, `plasma`, `cristal`, `fuego`, `hielo`, `rayo`, `agua`, `viento`, `tierra`, `sangre`, `veneno`, `sombra`, `luz`, `arcano`, `acero`, `vacio`, `espiritu`. Qué le gana a qué: ver **Tipos**
- `fx`: aura, partículas y accesorios permanentes en la forma base (mismos campos que en las transformaciones).
- `look`: piezas del cuerpo:

| Campo | Valores |
|---|---|
| `hair` | `puntas`, `melena`, `cresta`, `coleta`, `corto`, `liso`, `afro`, `trenzas`, `flequillo`, `llamas`, `calvo` |
| `mask` | `ninguna`, `antifaz`, `venda`, `calavera`, `media`, `oni`, `casco`, `capucha`, `sombrero`, `lentes`, `boca` |
| `outfit` | `armadura`, `ligero`, `tunica`, `abrigo`, `traje`, `gi`, `huesos`, `torso` |
| `cape` | `ninguna`, `clasica`, `rota`, `larga`, `media`, `bufanda`, `doble` |
| `wings` | `ninguna`, `plumas`, `murcielago`, `huesos`, `energia`, `mecanicas`, `cristal`, `mariposa`, `una` |
| `horns` | `ninguno`, `cortos`, `demonio`, `carnero`, `unicornio`, `astas`, `roto` |
| `tail` | `ninguna`, `demonio`, `zorro`, `reptil`, `huesos`, `nueve` |
| `eyes` | `normales`, `rasgados`, `grandes`, `bestia`, `vacios`, `encendidos`, `anillos`, `negros` |
| `brows` | `normales`, `gruesas`, `finas`, `cortada`, `ninguna` |
| `jaw` | `normal`, `cuadrada`, `afilada`, `redonda` |
| `ears` | `normales`, `puntiagudas`, `animal`, `aletas`, `metal` |
| `beard` | `ninguna`, `perilla`, `bigote`, `corta`, `larga` |
| `skin` | `lisa`, `escamas`, `pelaje`, `piedra`, `metal`, `corteza` |
| `marks` (hasta 4) | `cicatriz_ojo`, `cicatriz_mejilla`, `cicatriz_pecho`, `cicatriz_cruz`, `lineas_rostro`, `lagrimas`, `simbolo_frente`, `tatuaje_brazos`, `tatuaje_pecho`, `grietas` |
| `gear` (hasta 5) | `collar`, `cadenas`, `amuleto`, `pendientes`, `banda_frente`, `parche`, `diadema`, `bolsas`, `faja`, `vendas`, `brazales_puas`, `hombrera`, `rodilleras`, `pergamino`, `mochila`, `mecanismo`, `grimorio`, `orbe`, `reloj`, `rosario` |
| `markColor`, `gearColor` | color `#rrggbb` |
| `skinColor`, `hairColor`, `eyeColor`, `capeColor`, `wingColor` | color `#rrggbb` |

- `body`: proporciones por parte, 1 es lo normal: `head` 0.75–1.4, `shoulders` 0.8–1.35, `waist` 0.7–1.35, `arms` 0.7–1.6, `hands` 0.7–1.8, `legs` 0.75–1.45, `feet` 0.75–1.6. Ejemplo: `"body": { "arms": 1.3, "hands": 1.4 }`.
- `weapon_look`: identidad del arma. `name` (el narrador la nombra), `length` 0.7–1.4 (más larga alcanza más lejos y golpea más lento), `width` 0.7–1.6, `blade` y `handle` (color), `glow` 0–1. Una transformación puede traer el suyo.

Las piezas de armadura se rompen y se caen con el daño de la pelea.

Cada transformación acepta también `look`, `weapon`, `offhand` y `element`: **solo cambia lo que escribas**, el resto queda igual. Así una liberación puede sumar alas de huesos, media máscara y otra arma.

```json
"visual": {
  "primaryColor": "#1f1a2b", "secondaryColor": "#121018", "accentColor": "#a5f3fc", "auraColor": "#d946ef",
  "weapon": "katana", "offhand": "pistols", "element": "psiquico", "scale": 1.18,
  "look": { "skinColor": "#f3ded0", "hair": "corto", "outfit": "abrigo", "eyeColor": "#f0abfc" }
},
"tactics": ["cobertura", "telequinesis", "impulso"],
"transformations": [{
  "id": "tercer_ojo", "name": "Tercer Ojo", "hpThreshold": 0.4, "powerMultiplier": 1.4, "speedMultiplier": 1.2, "defenseMultiplier": 1.1, "auraColor": "#d946ef",
  "look": { "cape": "rota", "mask": "venda" },
  "fx": { "aura": "cubo:orbita", "accesorios": ["ojo:corona", "cubo:hombros"], "entrada": "cubo:estallido", "pose": "elevacion" }
}]
```

Ejemplos completos en la carpeta `competidores/`; la sección 11 dice cuál mirar para cada cosa. Dentro del juego, en Personajes, también se puede escribir la idea en español y se arma solo.

## Rasgos y combinaciones propias

`traits`: hasta 3. **Cambian las reglas de la pelea**, así que elige los que expliquen al personaje.

| Rasgo | Qué hace |
|---|---|
| `regeneracion` | Si pasan 3 segundos sin que lo hieran, se va curando solo |
| `adaptacion` | Cada vez que ve la misma técnica, le duele menos |
| `ultimo_aliento` | Una vez por pelea sobrevive a un golpe mortal |
| `sed_de_sangre` | Sus golpes cuerpo a cuerpo le devuelven algo de vida |
| `furia` | Mientras menos vida le queda, más fuerte pega |
| `piel_dura` | Los ataques físicos le hacen menos daño |
| `espinas` | Quien lo golpea de cerca también se lastima |
| `lector` | Ve venir más golpes y se cubre a tiempo |
| `incansable` | Se cansa la mitad |
| `manos_firmes` | Es muy difícil quitarle el arma |
| `ladron_de_armas` | Desarma mucho más seguido |
| `sangre_fria` | Aturdir, atar, sellar o confundirlo dura menos |
| `alado` | Vuela sin gastar energía, ataca en picada y se repone en el aire. Necesita `flight` |
| `cazador` | Pega más a quien está desarmado, sangrando, atado o sellado |
| `velocista` | Corre como un relámpago (unas cuatro veces más que los demás): deja estela de rayos y marcas en el suelo, y a veces da vueltas alrededor del rival hasta armar un remolino |
| `supersonico` | Se lanza rompiendo la barrera del sonido: estampido, cono de vapor, humo, y destruye lo que se le cruza. Con `flight` lo hace volando |

**Cómo hacer a alguien muy veloz**: `velocista` + `speed_style: "centella"` (o `compas`, `haz`) + `speed` y `agility` de 980 a 1000. La estela sale del color de `auraColor`. **Cómo hacer a alguien que vuela y arrasa**: `supersonico` + `flight` + `strength` alta; suma `piel_dura` si además aguanta todo. Ejemplos: `competidores/nahuel_tranco.json` y `competidores/baltasar_noveno.json`.

`combos`: hasta 4 cadenas propias de 2 a 5 golpes, por ejemplo `"combos": [["jab", "cross", "hook"]]`. Usa golpes que calcen con su estilo. **Solo salen con el estilo de la forma base**: si una transformación cambia de estilo, usa los combos de ese estilo. Los de tentáculos (`azote_tentaculos`, `lanzas_carne`) piden la mutación `tentaculos`, los de cola piden cola, y el agarre `fauces` pide `fauces_pecho` u `hocico`; si le falta la parte, el juego los salta. Golpes: `jab`, `cross`, `hook`, `body_hook`, `uppercut`, `overhand`, `superman`, `haymaker`, `elbow`, `spin_elbow`, `knee`, `flying_knee`, `low_kick`, `teep`, `roundhouse`, `front_snap`, `side_kick`, `back_kick`, `crescent`, `axe_kick`, `tornado_kick`, `rapid_kicks`, `reverse_punch`, `knifehand`, `hammerfist`, `palm`, `double_palm`, `crane`, `tiger`, `dragon_tail`, `meia_lua`, `queixada`, `rasteira`, `armada`, `tackle`, `clothesline`, `axhandle`, `headbutt`, `dropkick`, `claw`, `double_claw`, `pounce`, `slap`, `draw_cut`, `kesa`, `rising_cut`, `men`, `side_cut`, `pommel`, `lunge_stab`, `fleche`, `riposte`, `cross_slash`, `twin_fan`, `reverse_slash`, `blade_storm`, `cleave`, `wide_sweep`, `earth_splitter`, `long_thrust`, `shaft_sweep`, `vault`, `twirl`, `lash`, `dance_cut`, `quick_shot`, `twin_shot`, `slide_shot`, `spin_shot`, `gun_kick`, `off_shot`, `cut_and_shoot`, `point_blank`, `guard_shot`, `gunblade_waltz`, `execution`, `mind_push`, `bow_shot`, `sky_shot`.

Más golpes: `pisoton` (pisotón), `aplaston` (aplastón), `manotazo` (manotazo), `puntapie` (puntapié), `derrumbe` (derrumbe), `picotazo` (picotazo), `aletazo` (aletazo), `revez_ala` (revés de ala), `latigo_cola` (látigo de cola), `reves_giro` (revés giratorio), `gancho_pala` (gancho de pala), `martillo_cielo` (puño caído del cielo), `hombro` (golpe de hombro), `huracan` (patada huracán), `tijera` (tijera voladora), `barrido_giro` (barrido giratorio), `rodillas_dobles` (doble rodilla en salto), `talon_giro` (talón giratorio), `media_vuelta` (corte de media vuelta), `caida_filo` (filo desde lo alto), `estocada_baja` (estocada rasante), `molino_pesado` (molino pesado), `alza_rastrera` (arrastre y alza), `clavado` (clavado), `una_pulgada` (golpe de una pulgada), `patada_mortal` (patada mortal), `hacha_rodada` (hacha rodada), `aspa` (aspa), `rodilla_giro` (rodilla giratoria), `gancho_pie` (gancho con el talón), `doble_codo` (codos al hombro), `puno_subida` (puño del salto), `coz` (coz), `zarpa_alza` (zarpazo ascendente), `remolino_garras` (remolino de garras), `corte_mortal` (corte mortal), `luna_creciente` (luna creciente), `desliza_corte` (corte deslizado), `estocada_giro` (estocada en giro), `cruz_alza` (cruz ascendente), `remolino_bajo` (remolino rasante), `martillo_giro` (martillo en órbita), `empellon` (empellón con el arma), `helicoptero` (helicóptero), `zancadilla` (zancadilla con el asta), `culatazo` (culatazo), `mortal_y_fuego` (mortal y fuego), `pirueta` (pirueta), `abanicazo` (reverso cruzado), `coletazo` (coletazo), `azote_cola` (azote desde arriba), `aguijon_cola` (aguijón de cola), `doble_mazo` (mazo de dos puños), `barrida_colosal` (barrida de brazo), `palmada_colosal` (aplauso demoledor), `embestida_titan` (embestida de titán), `salto_sismico` (salto sísmico), `lenguetazo` (lengüetazo), `zarpa_rastrera` (zarpa rastrera), `salto_presa` (salto de presa), `giro_mortal` (giro de caimán), `mordida_salvaje` (mordida al cuello), `azote_tentaculos` (azote de tentáculos), `lanzas_carne` (lanzas de carne), `brazada_deforme` (brazada deforme), `convulsion` (convulsión), `derrumbe_carne` (se le viene encima).

## 10. Estadísticas y aspecto

| `stats` | Rango equilibrado |
|---|---|
| `health` | 11500 – 13400 |
| `mana` | 3000 – 6500 |
| `stamina` | 7400 – 10000 |
| `strength` | 900 – 1020 |
| `speed` | 620 – 970 (1000 solo un velocista) |
| `defense` | 520 – 920 |
| `agility` | 560 – 960 |
| `intelligence` | 750 – 940 |

No pongas todo al máximo: si es muy rápido, que tenga menos defensa. Las ventajas y desventajas ya las da su tipo; si quieres sumar `weaknesses` y `resistances`, pon la misma cantidad de cada una.

`visual`: `primaryColor`, `secondaryColor`, `accentColor`, `auraColor` (obligatorios), `weapon`, `scale` (0.6 a 2.8), `hasCape`, `hasHorns`, `hasCrown`, `hasWings`, `silhouette`: `slender` | `standard` | `heavy` | `mystic`.

`flight` (opcional): `{ "enabled": true, "maxAltitude": 8, "verticalSpeed": 8, "energyCostPerSecond": 14 }`. `maxAltitude` va de 2 a 28. Solo para quien de verdad vuele. Lleva además un campo opcional, `aura` (ver abajo).

**Volar envuelto en un aura** (`flight.aura`): la energía rodea el cuerpo, se afila hacia donde va y deja cola; quieto en el aire, arde despacio alrededor. No es para todos: si no pones el campo, la enciende solo quien tiene poder de sobra (transformado, con el rasgo `supersonico`, o con 6000 de `mana` o más y sin alas; los alados, desde la segunda forma) y el tipo sale de su elemento.

| `flight.aura` | Qué se ve |
|---|---|
| `llama` | cometa de fuego, con lenguas que corren hacia atrás |
| `velo` | burbuja de energía de borde nítido |
| `rayo` | jaula de rayos que saltan de lugar y caen al suelo |
| `torbellino` | hebras de aire en espiral |
| `ninguna` | vuela sin aura, aunque tenga poder |

```json
"flight": { "enabled": true, "maxAltitude": 9, "aura": "llama" }
```

Otros campos: `id` (letras, números, `_` y `-`), `name` (máx. 60), `universe` (máx. 60), `description` (máx. 400), `passives` (solo texto para leer; lo que cambia la pelea son los `traits`).

## 11. Ejemplos completos

Los 16 competidores del juego están en `competidores/`. Mira el que tenga lo que buscas, para entender la estructura; no los copies.

| Quiero hacer… | Mira a |
|---|---|
| arma pesada, cambio de elemento en la última forma | `amparo_badajo.json` |
| velocista | `nahuel_tranco.json` |
| esgrima que cambia de arma y de estilo | `ercilia_hilvan.json` |
| volador con poderes mentales y rayo | `baltasar_noveno.json` |
| un arma en cada mano (hoja y pistola) | `ramona_salitre.json` |
| control del tiempo, dos dagas | `ciro_visperas.json` |
| espada que corta al envainar | `sora_tintanegra.json` |
| boxeador | `bruno_caldera.json` |
| gigante | `abuelo_alerce.json` |
| humano que se vuelve monstruo gigante | `remedio_santos.json` |
| reptil con cola, hocico y garras | `yacu_barro.json` |
| bailarina de patadas a la que le salen alas | `candela_sietevueltas.json` |
| arquera que vuela | `estela_nortina.json` |
| modelo 3D propio, humano, con su arma | `anselmo_brazas.uba` |
| modelo 3D propio, bestia de cuatro patas | `nevasca_cerro.uba` |
| modelo 3D propio, criatura que vuela | `carancho_juez.uba` |

### Ejemplo A: la burlona que hace estallar todo

```json
{
  "id": "ramona_salitre",
  "name": "Ramona Salitre, la Dinamitera",
  "universe": "Copa de la Última Campana",
  "voice": "heroina",
  "description": "Minera del desierto. Le dijeron que la veta estaba agotada y voló medio cerro para demostrar que no. Se ríe antes de cada explosión y también durante.",
  "personality": "burlon",
  "ai_profile": "aggressive",
  "fighting_style": "filo_y_polvora",
  "entrance": "muro",
  "entrance_line": "Perdón por la pared. ¿Era tuya? ¡Era!",
  "stats": {"health": 12300, "mana": 3800, "stamina": 9000, "strength": 980, "speed": 800, "defense": 740, "agility": 790, "intelligence": 800},
  "combat": {"aggression": 76, "defensive_behavior": 36, "preferred_distance": "medium", "combat_intelligence": 74},
  "traits": ["furia", "cazador"],
  "tactics": ["humo", "cobertura", "impulso"],
  "speed_style": "ninguno",
  "grapples": ["quemarropa", "placaje"],
  "finisher": "r_polvora",
  "finishers": ["r_aplastar", "r_arrastre"],
  "finisher_name": "Fuego en el Hoyo",
  "humiliation": "h_pierna",
  "hate_lines": ["Mecha corta, igual que tú.", "¡No te duermas, que falta lo bueno!", "Te voy a sacar brillo contra las piedras."],
  "combos": [["cut_and_shoot", "point_blank"],["cleave", "gun_kick"],["kesa", "gunblade_waltz", "execution"],["culatazo", "cut_and_shoot"]],
  "visual": {
    "primaryColor": "#c98a3c",
    "secondaryColor": "#3a2c22",
    "accentColor": "#f4ede0",
    "auraColor": "#ff9f43",
    "weapon": "axe",
    "offhand": "pistols",
    "element": "arena",
    "element2": "fuego",
    "scale": 1,
    "bulk": 1.05,
    "silhouette": "standard",
    "body": {"arms": 1.12, "hands": 1.1},
    "weapon_look": {"name": "La Porfiada", "length": 0.95, "width": 0.85, "blade": "#8d99a6", "handle": "#7a4a22", "glow": 0.1},
    "look": {
      "hair": "afro",
      "hairColor": "#4a2412",
      "skinColor": "#7d4a2d",
      "eyeColor": "#ffb703",
      "outfit": "ligero",
      "cape": "bufanda",
      "capeColor": "#b23a2e",
      "mask": "boca",
      "gear": ["bolsas", "banda_frente", "mochila", "rodilleras"],
      "gearColor": "#e07a2f",
      "marks": ["cicatriz_ojo"]
    }
  },
  "transformations": [
    {
      "id": "mecha_encendida",
      "name": "Mecha Encendida",
      "hpThreshold": 0.6,
      "powerMultiplier": 1.3,
      "speedMultiplier": 1.16,
      "defenseMultiplier": 1.08,
      "healPercent": 0.04,
      "auraColor": "#ffb347",
      "trigger": "furia",
      "look": {"mask": "ninguna", "eyes": "encendidos"},
      "fx": {"aura": "llamas", "particulas": "chispas", "entrada": "erupcion", "pose": "desafio", "colores": ["#ffb347", "#c98a3c"]}
    },
    {
      "id": "veta_madre",
      "name": "Veta Madre",
      "hpThreshold": 0.3,
      "powerMultiplier": 1.55,
      "speedMultiplier": 1.26,
      "defenseMultiplier": 1.16,
      "healPercent": 0.05,
      "auraColor": "#ff5a1f",
      "weapon": "pistols",
      "offhand": "none",
      "fighting_style": "pistolero",
      "element": "fuego",
      "hairSpikeLevel": 1,
      "look": {"hair": "llamas", "hairColor": "#ff7a2f", "marks": ["cicatriz_ojo", "tatuaje_brazos"], "markColor": "#ffb347"},
      "fx": {"aura": "llama:tormenta", "particulas": "roca:ascenso", "accesorios": ["llama:hombros"], "entrada": "roca:estallido", "pose": "rugido", "colores": ["#ff5a1f", "#ffd166"]}
    }
  ],
  "abilities": [
    {
      "id": "ram_cartucho",
      "name": "Cartucho Suelto",
      "description": "Se le cayó. Dos veces.",
      "category": "projectile",
      "target": "enemy",
      "damage": 540,
      "damageType": "fire",
      "range": 20,
      "cooldown": 3.4,
      "mana_cost": 80,
      "accuracy": 95,
      "effects": [{"type": "burn", "duration": 2, "damagePerSecond": 40}],
      "visual": {"animation": "shoot", "gesto": "lanzar", "color": "#ff9f43", "fx": {"forma": "balas", "impacto": "estallido", "elemento": "fuego"}}
    },
    {
      "id": "ram_picotazo",
      "name": "Picar Piedra",
      "description": "Ocho horas diarias desde los quince.",
      "category": "melee",
      "target": "enemy",
      "damage": 690,
      "damageType": "physical",
      "range": 5,
      "cooldown": 4,
      "mana_cost": 70,
      "accuracy": 95,
      "effects": [{"type": "knockback", "force": 9}],
      "visual": {"animation": "hammer_fist", "color": "#c98a3c", "fx": {"forma": "media_luna", "impacto": "crater", "elemento": "arena"}}
    },
    {
      "id": "ram_camanchaca",
      "name": "Polvo en los Ojos",
      "description": "Un puñado de desierto directo a la cara.",
      "category": "control",
      "target": "enemy",
      "damage": 480,
      "damageType": "physical",
      "range": 11,
      "cooldown": 8.5,
      "mana_cost": 170,
      "accuracy": 95,
      "effects": [{"type": "confuse", "duration": 2.5}],
      "visual": {"animation": "cast", "gesto": "barrer", "color": "#e8c98a", "fx": {"forma": "aletazo", "impacto": "humo", "elemento": "arena"}}
    },
    {
      "id": "ram_barreno",
      "name": "Barreno",
      "description": "Gira hasta que del otro lado se ve la luz.",
      "category": "melee",
      "target": "enemy",
      "damage": 1220,
      "damageType": "physical",
      "range": 6,
      "cooldown": 11,
      "mana_cost": 320,
      "accuracy": 95,
      "powerScale": 1.2,
      "effects": [{"type": "knockback", "force": 13}],
      "visual": {"animation": "thrust", "color": "#ffb347", "tecnica": "taladro", "fx": {"elemento": "arena"}}
    },
    {
      "id": "ram_colacion",
      "name": "Hora de Colación",
      "description": "Pan con algo. En plena pelea.",
      "category": "regeneration",
      "target": "self",
      "cooldown": 17,
      "mana_cost": 230,
      "accuracy": 95,
      "condition": "low_hp",
      "effects": [{"type": "regeneration", "duration": 6, "healPerSecond": 145}],
      "visual": {"animation": "charge", "gesto": "aura", "color": "#f4ede0", "fx": {"elemento": "arena"}}
    },
    {
      "id": "ram_tronadura",
      "name": "Tronadura",
      "description": "Primero la risa, después el ruido.",
      "category": "aoe",
      "target": "area",
      "damage": 1500,
      "damageType": "fire",
      "range": 10,
      "cooldown": 15,
      "mana_cost": 480,
      "accuracy": 95,
      "radius": 7.5,
      "powerScale": 1.4,
      "minStage": 1,
      "effects": [{"type": "knockback", "force": 17}],
      "visual": {"animation": "slam", "gesto": "suelo", "effect": "flame_burst", "color": "#ff5a1f", "fx": {"forma": "explosion", "carga": "suelo", "impacto": "crater", "elemento": "fuego"}}
    },
    {
      "id": "ram_cerro",
      "name": "Medio Cerro",
      "description": "La otra mitad la guarda para la final.",
      "category": "meteor",
      "target": "enemy",
      "damage": 2150,
      "damageType": "fire",
      "range": 26,
      "cooldown": 23,
      "mana_cost": 820,
      "accuracy": 95,
      "powerScale": 1.7,
      "minStage": 2,
      "radius": 6,
      "effects": [{"type": "knockback", "force": 18}],
      "visual": {"animation": "cast", "gesto": "cielo", "color": "#ff9f43", "fx": {"forma": "meteoros", "impacto": "crater", "elemento": "arena"}}
    }
  ]
}
```

### Ejemplo B: la campanera que respeta a su rival

```json
{
  "id": "amparo_badajo",
  "name": "Amparo Badajo, la Campanera",
  "universe": "Copa de la Última Campana",
  "voice": "guerrera",
  "description": "Tocó la campana de su pueblo la noche del derrumbe para que todos salieran. Salieron todos menos ella. Arrancó el badajo de entre los escombros y desde entonces pelea para que nadie vuelva a llegar tarde.",
  "personality": "honorable",
  "ai_profile": "balanced",
  "fighting_style": "espada_pesada",
  "entrance": "arrastre",
  "entrance_line": "Doy tres campanadas. A la tercera, se termina.",
  "stats": {"health": 12200, "mana": 4200, "stamina": 9000, "strength": 980, "speed": 700, "defense": 840, "agility": 640, "intelligence": 840},
  "combat": {"aggression": 58, "defensive_behavior": 62, "preferred_distance": "close", "combat_intelligence": 82},
  "traits": ["manos_firmes", "sangre_fria"],
  "tactics": ["cobertura", "impulso"],
  "speed_style": "ninguno",
  "grapples": ["cadera", "placaje"],
  "finisher": "r_aplastar",
  "finishers": ["r_siega", "r_columna"],
  "finisher_name": "La Última Campanada",
  "humiliation": "ninguna",
  "hate_lines": ["Hasta aquí llega tu ruido.", "No vine a odiarte. No me obligues."],
  "combos": [["wide_sweep", "cleave"],["empellon", "martillo_giro", "earth_splitter"],["pommel", "molino_pesado", "cleave"]],
  "visual": {
    "primaryColor": "#5b3a29",
    "secondaryColor": "#241a16",
    "accentColor": "#d9a441",
    "auraColor": "#f2c14e",
    "weapon": "hammer",
    "element": "sonido",
    "element2": "espiritu",
    "scale": 1.08,
    "bulk": 1.06,
    "silhouette": "standard",
    "body": {"shoulders": 1.06, "arms": 1.06, "hands": 1.1, "waist": 0.94},
    "weapon_look": {"name": "Badajo", "length": 1.15, "width": 1.35, "blade": "#b0893a", "handle": "#3b2a20", "glow": 0.25},
    "look": {
      "hair": "trenzas",
      "hairColor": "#8a8f98",
      "skinColor": "#a86f4c",
      "eyeColor": "#f2c14e",
      "outfit": "abrigo",
      "cape": "media",
      "capeColor": "#7a2e22",
      "brows": "gruesas",
      "jaw": "cuadrada",
      "marks": ["cicatriz_mejilla"],
      "gear": ["hombrera", "faja", "brazales_puas"],
      "gearColor": "#b0893a"
    }
  },
  "transformations": [
    {
      "id": "segunda_campanada",
      "name": "Segunda Campanada",
      "hpThreshold": 0.65,
      "powerMultiplier": 1.28,
      "speedMultiplier": 1.12,
      "defenseMultiplier": 1.2,
      "healPercent": 0.04,
      "auraColor": "#ffd76a",
      "eyeColor": "#fff3c4",
      "trigger": "vida",
      "look": {"cape": "rota", "eyes": "encendidos"},
      "weapon_look": {"name": "Badajo despierto", "length": 1.2, "width": 1.45, "blade": "#ffd76a", "handle": "#3b2a20", "glow": 0.7},
      "fx": {"aura": "anillo:pulso", "particulas": "nota:ascenso", "entrada": "anillo:estallido", "pose": "alzar_arma", "colores": ["#ffd76a", "#8a5a1f"]}
    },
    {
      "id": "pueblo_entero",
      "name": "El Pueblo Entero",
      "hpThreshold": 0.33,
      "powerMultiplier": 1.55,
      "speedMultiplier": 1.22,
      "defenseMultiplier": 1.3,
      "healPercent": 0.07,
      "auraColor": "#a7f3e4",
      "eyeColor": "#ffffff",
      "accentColor": "#a7f3e4",
      "element": "espiritu",
      "look": {"hair": "melena", "hairColor": "#e6fffa", "cape": "larga", "capeColor": "#2b6f69"},
      "fx": {
        "aura": "llama:helice",
        "aura2": "anillo:suelo",
        "particulas": "nota:helice",
        "accesorios": ["anillo:halo", "llama:hombros"],
        "entrada": "llama:pilar",
        "pose": "brazos_al_cielo",
        "colores": ["#a7f3e4", "#ffd76a"]
      }
    }
  ],
  "abilities": [
    {
      "id": "amp_repique",
      "name": "Repique",
      "description": "Golpea el aire y el sonido sale como un anillo.",
      "category": "projectile",
      "target": "enemy",
      "damage": 520,
      "damageType": "arcane",
      "range": 20,
      "cooldown": 3.4,
      "mana_cost": 90,
      "accuracy": 95,
      "effects": [{"type": "knockback", "force": 6}],
      "visual": {"animation": "slash", "gesto": "barrer", "color": "#f2c14e", "fx": {"forma": "anillos", "carga": "chispas", "impacto": "ondas", "elemento": "sonido"}}
    },
    {
      "id": "amp_tanido",
      "name": "Tañido Seco",
      "description": "Un martillazo corto al costado.",
      "category": "melee",
      "target": "enemy",
      "damage": 680,
      "damageType": "physical",
      "range": 5.4,
      "cooldown": 4.2,
      "mana_cost": 80,
      "accuracy": 95,
      "effects": [{"type": "knockback", "force": 9}],
      "visual": {"animation": "hammer_fist", "effect": "sonic_ring", "color": "#d9a441"}
    },
    {
      "id": "amp_escombro",
      "name": "Techo que Cae",
      "description": "Hunde el badajo y el suelo salta en pedazos.",
      "category": "aoe",
      "target": "area",
      "damage": 980,
      "damageType": "physical",
      "range": 7,
      "cooldown": 9,
      "mana_cost": 240,
      "accuracy": 95,
      "radius": 6,
      "effects": [{"type": "knockback", "force": 12}],
      "visual": {"animation": "slam", "gesto": "suelo", "color": "#b0893a", "fx": {"forma": "escombros", "impacto": "crater", "elemento": "tierra"}}
    },
    {
      "id": "amp_eco",
      "name": "Eco de Medianoche",
      "description": "El golpe suena una vez. Duele dos.",
      "category": "melee",
      "target": "enemy",
      "damage": 1180,
      "damageType": "arcane",
      "range": 5.5,
      "cooldown": 10,
      "mana_cost": 300,
      "accuracy": 95,
      "effects": [{"type": "stun", "duration": 1}],
      "visual": {"animation": "cross_punch", "color": "#ffd76a", "tecnica": "golpe_eco", "fx": {"elemento": "sonido"}}
    },
    {
      "id": "amp_amparo",
      "name": "Bajo la Campana",
      "description": "Una campana de luz la cubre.",
      "category": "defense",
      "target": "self",
      "cooldown": 13,
      "mana_cost": 220,
      "accuracy": 95,
      "condition": "low_hp",
      "effects": [{"type": "shield", "value": 1500, "duration": 6}],
      "visual": {"animation": "guard", "gesto": "aura", "color": "#f2c14e", "fx": {"forma": "cupula", "impacto": "sello", "elemento": "sonido"}}
    },
    {
      "id": "amp_vela",
      "name": "Vela por los que Faltan",
      "description": "Baja la cabeza y respira hondo.",
      "category": "regeneration",
      "target": "self",
      "cooldown": 17,
      "mana_cost": 260,
      "accuracy": 95,
      "condition": "low_hp",
      "effects": [{"type": "regeneration", "duration": 6, "healPerSecond": 150}],
      "visual": {"animation": "charge", "gesto": "aura", "color": "#a7f3e4", "fx": {"elemento": "espiritu"}}
    },
    {
      "id": "amp_guardian",
      "name": "El Campanario Responde",
      "description": "Detrás de ella se levanta el campanero que la enseñó y golpea con ella.",
      "category": "magic",
      "target": "enemy",
      "damage": 1700,
      "damageType": "holy",
      "range": 14,
      "cooldown": 17,
      "mana_cost": 560,
      "accuracy": 95,
      "powerScale": 1.5,
      "minStage": 1,
      "effects": [{"type": "knockback", "force": 15}],
      "visual": {"animation": "slam", "color": "#a7f3e4", "tecnica": "guardian", "fx": {"elemento": "espiritu"}}
    },
    {
      "id": "amp_tercera",
      "name": "Tercera Campanada",
      "description": "La que nadie quiere oír.",
      "category": "aoe",
      "target": "area",
      "damage": 2100,
      "damageType": "arcane",
      "range": 13,
      "cooldown": 22,
      "mana_cost": 820,
      "accuracy": 95,
      "radius": 8,
      "powerScale": 1.8,
      "minStage": 2,
      "effects": [{"type": "knockback", "force": 18}, {"type": "stun", "duration": 0.9}],
      "visual": {"animation": "hammer_fist", "gesto": "cielo", "effect": "shockwave_dome", "color": "#ffd76a", "fx": {"forma": "anillo:estallido", "carga": "anillos", "impacto": "ondas", "elemento": "sonido"}}
    }
  ]
}
```

## 12. Revisión antes de entregar

- [ ] Es un solo JSON válido, sin texto extra.
- [ ] Es original.
- [ ] `personality`, `ai_profile` y los números de `combat` cuentan la misma historia.
- [ ] `fighting_style` corresponde a `visual.weapon` (y en cada transformación que cambie arma o estilo).
- [ ] `entrance` y `entrance_line` (máx. 120 caracteres) suenan a su carácter.
- [ ] Las transformaciones van de mayor a menor `hpThreshold`.
- [ ] Hay habilidades ligeras, medias y definitivas.
- [ ] En la fase base hay al menos 3 habilidades.
- [ ] Ningún `mana_cost` supera el `mana` del personaje.
- [ ] Los `id` no se repiten.
- [ ] `traits` tiene 3 o menos y cuentan quién es.
- [ ] Sus `combos`, `grapples` y `finisher` se pueden hacer con el arma y el cuerpo que tiene en la forma base.
- [ ] Ninguna frase le serviría igual a otro personaje.

## 13. Paquetes `.uba`: personaje con su propio modelo 3D

Un `.uba` es un archivo **ZIP con otro nombre**. Trae la ficha de esta guía más los archivos del personaje. Todo es opcional salvo `character.json`.

```text
mi_personaje.uba
├── manifest.json        quién es y qué versión del formato usa
├── character.json       la ficha de esta guía, con "model" y "sounds"
├── models/              cuerpo, y otros cuerpos para las transformaciones (.glb)
├── animations/          animaciones en archivos aparte (.glb)
├── textures/            imágenes para los materiales (.png .jpg .webp)
├── equipment/           arma en 3D (.glb) o su descripción (.json)
├── abilities/           una habilidad por archivo (.json), se suman a la ficha
├── transformations/     una transformación por archivo (.json)
├── effects/             <id de la habilidad>.json con su `fx`
├── sounds/  voices/     .mp3 .ogg .wav .m4a
```

**La forma fácil:** en el juego, Personajes → elige uno → «Modelo 3D propio» → «Agregar modelo .glb». Ajusta altura, giro, animaciones y materiales mirando la vista previa, y luego «Exportar .uba».

**Los modelos los pones tú.** Usa los que hagas o los que tengas permiso para usar, y anota al autor y la licencia en el manifiesto. La regla 3 (personajes originales) también vale aquí.

`manifest.json`:

```json
{ "format": "uba", "version": 1, "id": "mi_personaje", "name": "Mi Personaje", "kind": "completo", "author": "Tu nombre", "license": "Hecho por mí" }
```

`kind` es `completo` si trae modelo o `modular` si usa las piezas del juego.

### `model`

```json
"model": {
  "file": "models/cuerpo.glb",
  "height": 1.9,
  "animations": { "reposo": "Idle", "correr": { "file": "animations/correr.glb" }, "tecnica:pirueta": "Spin", "golpe:jab": "Punch_L" },
  "materials": { "Ropa": { "color": "#8f2f1d", "map": "textures/ropa.png", "roughness": 0.8 }, "Ojos": { "emissive": "#ffb347", "glow": 3 } },
  "forms": { "forma_dos": { "file": "models/forma_dos.glb" }, "forma_tres": { "materials": { "Ropa": { "color": "#111111" } } } }
}
```

| Campo | Para qué |
|---|---|
| `file` | el modelo (obligatorio) |
| `height` | altura en metros, 0.4 a 8. Sin esto se usa la del archivo |
| `yaw` | grados para girarlo si no mira al frente |
| `animations` | qué animación usa en cada momento. Sin esto se reconocen por nombre (`Idle`, `Run`, `Attack`…) |
| `materials` | cambios por nombre de material: `color`, `map`, `normalMap`, `metalness`, `roughness`, `emissive`, `glow` (0–5), `opacity` |
| `forms` | por `id` de transformación: otro modelo, o el mismo con otros materiales |
| `skeleton` | qué hueso es cada articulación, solo si no se reconocen solos |
| `anchors` | `mano_derecha` y `mano_izquierda`: `{ "bone": "...", "position": [x,y,z], "rotation": [x,y,z] }` para acomodar el arma |
| `own_weapon` | `true` si el modelo ya trae su arma |
| `hands` | `false` si no tiene manos: no recogerá ni robará armas |
| `drive` | `auto`, `esqueleto` (lo mueve el juego), `clips` (solo sus animaciones), `rigido` (entero) |

- **Esqueleto humano:** se reconoce el de los programas más usados. Lo que no tenga animación propia lo mueve el juego, incluidos agarres y armas.
- **Criatura:** se mueve con las suyas, y el juego les suma vida: el lomo se curva al girar, la cabeza sigue al rival y la cola y las orejas tienen peso (si sus huesos se llaman `spine`, `neck`, `head`, `tail`, `ear`, o `lomo`, `cuello`, `craneo`, `cola`, `oreja`). Un cuerpo largo se coloca solo para no encimarse al rival, y sin manos usa mordidas en vez de agarres de persona. En `caminar` y `correr`, `"pace": 2.6` dice cuántos metros por segundo avanza la animación, para que las patas no patinen. Dale una animación distinta a cada golpe (`golpe:claw`, `golpe:headbutt`…) y una de `agarre`: si todos usan la misma, se ve repetitivo. Necesita sus animaciones. Las mínimas para que se vea bien son `reposo`, `correr`, `ataque` y `golpeado`. Donde falte una, se mueve entera, sin articularse.

Momentos: `reposo` (reposo), `caminar` (caminar), `correr` (correr), `saltar` (saltar), `caer` (caer), `aterrizar` (aterrizar), `volar` (volar), `esquivar` (esquivar), `bloquear` (bloquear), `golpeado` (recibir un golpe), `derribado` (en el suelo), `levantarse` (levantarse), `ataque` (ataque), `tecnica` (técnica), `disparar` (disparar), `definitiva` (definitiva), `agarre` (agarrar o morder), `transformar` (transformarse), `victoria` (victoria), `derrota` (derrota). Además `golpe:<golpe>`, `agarre:<id del agarre>`, `tecnica:<id de la habilidad>` y `arma:<arma>/<momento>`.

Articulaciones para `skeleton`: `hips` (cadera), `spine` (columna), `chest` (pecho), `head` (cabeza), `upperArmL` (brazo izquierdo), `lowerArmL` (antebrazo izquierdo), `handL` (mano izquierda), `upperArmR` (brazo derecho), `lowerArmR` (antebrazo derecho), `handR` (mano derecha), `upperLegL` (muslo izquierdo), `lowerLegL` (pierna izquierda), `footL` (pie izquierdo), `upperLegR` (muslo derecho), `lowerLegR` (pierna derecha), `footR` (pie derecho).

### Arma en 3D

`"weapon_look": { "name": "Media Luna", "model": "equipment/media_luna.glb" }` junto con el `weapon` que más se le parezca, porque ese decide cómo se pelea. El modelo va con **la mano en el origen, la punta hacia arriba (+Y) y el filo hacia +Z**.

### `sounds`

`"sounds": { "entrada": "voices/entrada.mp3", "tecnica:pirueta": "voices/pirueta.mp3" }`. Momentos: `entrada` (al entrar), `ataque` (al atacar), `tecnica` (al usar una técnica), `golpeado` (al recibir un golpe), `transformacion` (al transformarse), `victoria` (al ganar), `derrota` (al caer), y `tecnica:<id>`. Si los archivos se llaman igual que el momento (`voices/victoria.mp3`), no hace falta escribirlo. En nombres de archivo, `:` se escribe `__`.

### Al importar

El juego revisa todo y explica qué falla: archivos que faltan, huesos o animaciones que no existen, modelos dañados. Requisitos:

- Modelos en **.glb** (o .gltf con sus archivos dentro del paquete). Ni FBX ni OBJ: hay que exportarlos a .glb.
- Sin compresión Draco, Meshopt ni KTX2.
- Hasta 80 MB. Lo cómodo son menos de 60 000 triángulos por modelo.

Por ahora solo se equipa **un** arma por paquete (`"slot": "principal"`), y los efectos se arman con las piezas de la sección 9: no se pueden traer efectos programados.

Ejemplos: `competidores/anselmo_brazas.uba` (humano, usa las poses del juego y trae su ancla en 3D), `competidores/nevasca_cerro.uba` (bestia de cuatro patas: piel de una sola pieza y animaciones propias) y `competidores/carancho_juez.uba` (criatura que vuela). Se crean con `npm run modelos`; su código está en `herramientas/` y sirve de muestra. Las pruebas se corren con `npm test`.
