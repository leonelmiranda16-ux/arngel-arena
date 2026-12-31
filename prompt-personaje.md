Crea un personaje original para un juego de peleas. 

RESPONDE SOLO CON UN JSON. Copia la estructura de la FICHA DE EJEMPLO y cambia los valores. No agregues campos nuevos ni expliques nada.

REGLA MÁS IMPORTANTE: los campos con lista cerrada solo aceptan palabras copiadas LETRA POR LETRA de su lista. Si ninguna calza, usa la más parecida o quita el campo. No traduzcas, no inventes, no combines.

ERRORES QUE COMETEN CASI TODAS LAS IAS (evítalos):
1. "resistances", "weaknesses" y "damageType" van EN INGLÉS y solo aceptan: physical fire ice lightning dark holy arcane poison true
   No son lo mismo que "element", que va EN ESPAÑOL. Mal: "weaknesses": ["fuego"]. Bien: "weaknesses": ["fire"].
2. "passives", "resistances", "weaknesses", "traits", "effects" y "accesorios" son SIEMPRE listas con corchetes, aunque lleven una sola cosa.
3. En "fx", los efectos se arman como pieza:movimiento, con dos puntos. La segunda palabra depende del campo (ver abajo). Mal: "alas_de_fuego". Bien: "llama:abanico".
4. "pose" solo acepta su lista; no sirve ninguna otra pose.
5. "forma" e "impacto" son listas distintas: no las mezcles.

LISTAS CERRADAS
element, element2 y fx.elemento: fuego hielo rayo sombra agua viento tierra sangre luz veneno arcano acero psiquico hueso cristal gravedad sonido tiempo tinta naturaleza arena plasma vacio espiritu
category: physical melee ranged projectile beam meteor magic aoe transformation regeneration summon teleport defense counter control environment passive buff
effects: damage heal regeneration shield burn freeze poison stun knockback teleport summon transformation invisibility lifesteal invulnerability time_slow increase_damage increase_speed defense_up counter seal mana_drain copy confuse phase bind curse
target: enemy self area
condition: always low_hp high_hp enemy_close enemy_far enemy_casting
preferred_distance: close medium far
ai_profile: aggressive defensive tactical balanced berserker adaptive
fighting_style: boxeo muay_thai taekwondo karate kung_fu capoeira lucha bestia callejero coloso rapaz reptil abominacion iaido kendo esgrima filo_doble espada_pesada lanza baston danza pistolero arquero filo_y_polvora
personality: orgulloso calculador salvaje adaptativo equilibrado burlon honorable frio
entrance: caminata carrera salto caida relampago humo suelo descenso meteoro portal pilar muro trono desfile enjambre arrastre
voice: heroe bruto heroina guerrera villano criatura
weapon y offhand: greatsword dual_blades staff pistols scythe spear gauntlets daggers katana hammer axe trident claws bow fan whip rapier club sickles none
traits (máximo 3): regeneracion adaptacion ultimo_aliento sed_de_sangre furia piel_dura espinas lector incansable manos_firmes ladron_de_armas sangre_fria alado cazador velocista supersonico
flight.aura (solo si vuela rodeado de energía; quita el campo si no se sabe): ninguna llama velo rayo torbellino
Velocista de rayo: traits velocista + speed_style centella + speed 1000. Volador que arrasa: traits supersonico + flight + strength 1000.
tactics (máximo 6): muro cobertura senuelo humo telequinesis impulso
grapples (máximo 6): suplex cadera garganta arrebatar desarme clinch amarre molino atravesar espalda quemarropa cazar mente placaje guillotina mordida cola_azote fauces puno_coloso rapto
finisher: r_rapto r_coloso r_derribo r_mordida r_golpes r_patada r_rompe r_filo r_aplastar r_estandarte r_polvora r_mente r_meteoro r_mil r_siega r_flechas r_columna r_vals r_corazon r_tumba r_poder r_arrastre
humiliation (cómo se ensaña con un rival ya vencido; quita el campo si dependerá de su carácter): ninguna h_pelo h_pierna h_cara
hate_lines (lista, máximo 6 frases de hasta 110 letras): lo que le dice a la cara a un rival que ya no puede más, con su forma de hablar
visual.gesto (en habilidades): lanzar rayo canon pecho dedos cielo suelo aura mente estallido sello arma rugido barrer palmada levantar latigo estrella patear tensar
visual.tecnica (escena completa, solo en 1 a 3 habilidades fuertes que no sean beam; desenvaine_fantasma, liberacion y danza_elemental piden un arma con filo): desenvaine_fantasma sellos liberacion red_de_cortes guardian rueda_de_filos golpe_eco colapso mil_pasos territorio instante_detenido lluvia_de_punos golpe_titan taladro danza_elemental cielo_abierto
speed_style (solo si es muy rápido): ninguno paso_vacio espejismo centella marca caldera compas haz

EFECTOS (fx)
PIEZAS: espada cristal orbe anillo llama hoja hueso lanza engranaje pergamino escudo pluma roca estrella ojo rayo craneo colmillo petalo gota cadena luna cubo mariposa sierra nota
aura, aura2 y particulas = PIEZA:orbita|ascenso|caida|helice|pulso|abanico|cinturon|tormenta|suelo|cupula
accesorios (lista, máximo 4) = PIEZA:abanico|orbita|corona|hombros|brazos|halo|cola|circulo
entrada = PIEZA:recto|arco|helice|boomerang|lluvia|estallido|convergencia|pilar|orbita|zigzag
pose: rugido meditar brazos_al_cielo punos_cruzados rodilla desafio alzar_arma encorvado cruz saludo agazapado elevacion
forma (en habilidades): media_luna cruz balas punos garras lanzas orbe serpiente anillos columna lluvia explosion muro espiral meteoros cadenas espinas tentaculos cupula petalos manos escombros grieta cuchillas tornado aletazo
impacto (en habilidades): estallido cristales rayos humo ondas tajos crater salpicadura sello pilar implosion espinas petalos huesos
carga (en habilidades, opcional): esfera anillos runas succion chispas suelo orbitas destello

ASPECTO (visual.look, todo opcional)
hair: puntas melena cresta coleta corto liso afro trenzas flequillo llamas calvo
eyes: normales rasgados grandes bestia vacios encendidos anillos negros
brows: normales gruesas finas cortada ninguna
jaw: normal cuadrada afilada redonda
ears: normales puntiagudas animal aletas metal
beard: ninguna perilla bigote corta larga
skin: lisa escamas pelaje piedra metal corteza
mask: ninguna antifaz venda calavera media oni casco capucha sombrero lentes boca
outfit: armadura ligero tunica abrigo traje gi huesos torso
cape: ninguna clasica rota larga media bufanda doble
wings: ninguna plumas murcielago huesos energia mecanicas cristal mariposa una
horns: ninguno cortos demonio carnero unicornio astas roto
tail: ninguna demonio zorro reptil huesos nueve
marks (lista, máximo 4): cicatriz_ojo cicatriz_mejilla cicatriz_pecho cicatriz_cruz lineas_rostro lagrimas simbolo_frente tatuaje_brazos tatuaje_pecho grietas
gear (lista, máximo 6): collar cadenas amuleto pendientes banda_frente parche diadema bolsas faja vendas brazales_puas hombrera rodilleras pergamino mochila mecanismo grimorio orbe reloj rosario
mutations (lista, máximo 7; para monstruos, reptiles y abominaciones, sobre todo dentro de transformations[].look): tentaculos brazos_extra fauces_pecho joroba garras hocico cresta ojos brazo_deforme

NÚMEROS
stats: health 11500-13400; mana 3000-6500; stamina 7400-10000; el resto 500-1000. No todo alto: si es rápido, que aguante menos. combat: 0-100. Colores siempre "#rrggbb".
transformations: 1 a 3; hpThreshold de 0 a 1 (0.6 = 60 % de vida); powerMultiplier 1.2-1.6; scaleBoost 1-2.4 (1.65 o más = se vuelve gigante).
abilities: 6 a 8, de tres pesos: 2 o 3 ligeras (damage 400-700, cooldown 3-5), 2 o 3 medias (850-1300, cooldown 8-12) y 1 o 2 definitivas (1400-2200, cooldown 15-24). Al menos 3 sin minStage. "minStage": 1 = solo desde la primera transformación.

PARA QUE QUEDE BIEN
- Parte de una idea concreta, no de un poder: "costurera que pelea con una aguja de un metro", no "guerrera de acero". De ahí salen el arma, los colores, la entrada y los nombres de las técnicas.
- Dale una contradicción (el gigante paciente, la anciana soberbia) y frases que no le servirían a nadie más.
- Cada transformación tiene que cambiar algo que se vea: pelo, piel, arma, estilo o tamaño.

FICHA DE EJEMPLO (válida tal como está)
{
 "id": "nombre_en_minusculas",
 "name": "Nombre propio",
 "universe": "De dónde viene",
 "description": "Quién es, en una o dos frases.",
 "stats": {
  "health": 12000,
  "mana": 6000,
  "stamina": 9000,
  "strength": 930,
  "speed": 920,
  "defense": 900,
  "agility": 930,
  "intelligence": 940
 },
 "combat": {
  "aggression": 65,
  "defensive_behavior": 50,
  "preferred_distance": "medium",
  "combat_intelligence": 85
 },
 "ai_profile": "tactical",
 "fighting_style": "lanza",
 "personality": "calculador",
 "entrance": "caminata",
 "entrance_line": "Frase corta al llegar.",
 "voice": "heroe",
 "speed_style": "espejismo",
 "passives": [
  "Nombre de una cualidad"
 ],
 "traits": [
  "lector"
 ],
 "tactics": [
  "cobertura"
 ],
 "resistances": [
  "ice"
 ],
 "weaknesses": [
  "fire"
 ],
 "grapples": [
  "suplex"
 ],
 "finisher": "r_estandarte",
 "finisher_name": "Nombre del remate",
 "hate_lines": [
  "Frase cruel y corta, con su forma de hablar."
 ],
 "visual": {
  "primaryColor": "#334155",
  "secondaryColor": "#0f172a",
  "accentColor": "#f59e0b",
  "auraColor": "#38bdf8",
  "weapon": "spear",
  "element": "agua",
  "bulk": 1,
  "look": {
   "hair": "puntas",
   "hairColor": "#1e293b",
   "skinColor": "#c68642",
   "eyeColor": "#38bdf8",
   "eyes": "normales",
   "outfit": "armadura"
  },
  "fx": {
   "particulas": "gota:ascenso"
  }
 },
 "transformations": [
  {
   "id": "forma_1",
   "name": "Primera forma",
   "hpThreshold": 0.6,
   "auraColor": "#22d3ee",
   "powerMultiplier": 1.3,
   "speedMultiplier": 1.2,
   "defenseMultiplier": 1.15,
   "fx": {
    "aura": "gota:helice",
    "particulas": "orbe:pulso",
    "accesorios": [
     "anillo:halo"
    ],
    "entrada": "gota:estallido",
    "pose": "rugido"
   }
  },
  {
   "id": "forma_2",
   "name": "Segunda forma",
   "hpThreshold": 0.3,
   "auraColor": "#818cf8",
   "powerMultiplier": 1.6,
   "speedMultiplier": 1.3,
   "defenseMultiplier": 1.25,
   "fx": {
    "aura": "cristal:orbita",
    "particulas": "gota:caida",
    "accesorios": [
     "lanza:abanico",
     "cristal:corona"
    ],
    "entrada": "lanza:pilar",
    "pose": "brazos_al_cielo"
   }
  }
 ],
 "abilities": [
  {
   "id": "tecnica_rapida",
   "name": "Técnica rápida",
   "category": "physical",
   "target": "enemy",
   "damage": 650,
   "damageType": "physical",
   "range": 5,
   "cooldown": 4,
   "mana_cost": 80,
   "stamina_cost": 200,
   "effects": [
    "knockback"
   ],
   "visual": {
    "fx": {
     "forma": "media_luna",
     "impacto": "tajos",
     "elemento": "agua"
    }
   }
  },
  {
   "id": "disparo",
   "name": "Disparo",
   "category": "projectile",
   "target": "enemy",
   "damage": 520,
   "damageType": "ice",
   "range": 22,
   "cooldown": 3.5,
   "mana_cost": 100,
   "effects": [],
   "visual": {
    "gesto": "lanzar",
    "fx": {
     "forma": "orbe",
     "impacto": "salpicadura",
     "elemento": "agua"
    }
   }
  },
  {
   "id": "rayo_grande",
   "name": "Rayo grande",
   "category": "beam",
   "target": "enemy",
   "damage": 1700,
   "damageType": "ice",
   "range": 30,
   "cooldown": 14,
   "mana_cost": 900,
   "effects": [],
   "minStage": 1,
   "visual": {
    "gesto": "canon",
    "fx": {
     "elemento": "agua"
    }
   }
  },
  {
   "id": "en_area",
   "name": "Técnica de área",
   "category": "aoe",
   "target": "area",
   "damage": 1300,
   "damageType": "ice",
   "range": 10,
   "radius": 7,
   "cooldown": 11,
   "mana_cost": 650,
   "effects": [
    "stun"
   ],
   "visual": {
    "tecnica": "sellos",
    "gesto": "suelo",
    "fx": {
     "forma": "columna",
     "impacto": "ondas",
     "elemento": "agua"
    }
   }
  },
  {
   "id": "defensa",
   "name": "Recuperación",
   "category": "regeneration",
   "target": "self",
   "duration": 6,
   "cooldown": 20,
   "mana_cost": 500,
   "condition": "low_hp",
   "effects": [
    "regeneration",
    "shield"
   ]
  }
 ]
}

ANTES DE RESPONDER, revisa cada palabra contra su lista. Nombre, aspecto, frases y técnicas deben ser originales, en español. Entrega solo el JSON completo.
