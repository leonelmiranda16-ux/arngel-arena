# Instrucciones para crear un personaje de "Ultimate Battle Arena"

Devuelve SOLO un objeto JSON válido, sin texto ni comentarios. El personaje debe ser original, con estilo visual y habilidades propios.

## Valores permitidos
- damageType, resistances, weaknesses: "physical" | "fire" | "ice" | "lightning" | "dark" | "holy" | "arcane" | "poison" | "true"
- category: "physical" | "melee" | "ranged" | "projectile" | "beam" | "meteor" | "magic" | "aoe" | "transformation" | "regeneration" | "summon" | "teleport" | "defense" | "counter" | "control" | "environment" | "passive" | "buff"
- target: "enemy" | "self" | "area"
- condition: "always" | "low_hp" | "high_hp" | "enemy_close" | "enemy_far" | "enemy_casting"
- effects[].type: "damage" | "heal" | "regeneration" | "shield" | "burn" | "freeze" | "poison" | "stun" | "knockback" | "teleport" | "summon" | "transformation" | "invisibility" | "lifesteal" | "invulnerability" | "time_slow" | "increase_damage" | "increase_speed" | "defense_up" | "counter"
- ai_profile: "aggressive" | "defensive" | "tactical" | "balanced" | "berserker" | "adaptive"
- preferred_distance: "close" | "medium" | "far"
- visual.weapon (y transformations[].weapon): "greatsword" | "dual_blades" | "staff" | "pistols" | "scythe" | "spear" | "gauntlets" | "daggers" | "katana" | "hammer" | "axe" | "trident" | "claws" | "bow" | "fan" | "whip" | "rapier" | "club" | "sickles" | "none"
- visual.silhouette: "slender" | "standard" | "heavy" | "mystic"
- abilities[].visual.animation: "slash" | "thrust" | "cast" | "slam" | "dash" | "transform" | "guard" | "shoot" | "flurry" | "uppercut" | "kick" | "sprint" | "vibrate" | "spin" | "dive" | "clap" | "charge" | "flyer" | "cross_punch" | "hammer_fist" | "flying_knee" | "axe_kick" | "rapid_kicks" | "backflip" | "slide" | "super_pose" | "energy_push" | "warp_strike"
- abilities[].visual.effect (opcional, efecto extra del juego): "none" | "speed_lines" | "speed_clones" | "speed_tunnel" | "lightning_nova" | "sky_lightning" | "sonic_ring" | "time_distortion" | "tornado" | "lightning_orb" | "wind_gust" | "electric_aura" | "clone_flurry" | "shockwave_dome" | "molecular_phase" | "time_remnant" | "flame_burst" | "frost_nova" | "arcane_sigil" | "black_hole" | "solar_flare" | "chain_lightning" | "speed_storm" | "blade_cyclone" | "energy_geyser"

## Efecto propio de cada habilidad (abilities[].visual.fx)
- forma: "media_luna" | "cruz" | "balas" | "punos" | "garras" | "lanzas" | "orbe" | "serpiente" | "anillos" | "columna" | "lluvia" | "explosion" | "muro" | "espiral" | "meteoros" | "cadenas"
- carga: "esfera" | "anillos" | "runas" | "succion" | "chispas" | "suelo" | "orbitas" | "destello"
- impacto: "estallido" | "cristales" | "rayos" | "humo" | "ondas" | "tajos" | "crater" | "salpicadura" | "sello" | "pilar"
- elemento: "fuego" | "hielo" | "rayo" | "sombra" | "agua" | "viento" | "tierra" | "sangre" | "luz" | "veneno" | "arcano" | "acero"
- colores: 1 o 2 colores en formato "#rrggbb"

## Efecto de cada transformación (transformations[].fx)
- aura: "llamas" | "liquida" | "sombras" | "rayos" | "cristales" | "petalos"
- particulas: "chispas" | "burbujas" | "brasas" | "papel" | "hojas" | "esquirlas"
- entrada: "columna" | "erupcion" | "implosion" | "torbellino" | "lluvia" | "sello"
- colores: 1 o 2 colores en formato "#rrggbb"

## Fases
- transformations[].weapon (opcional): arma que empuña en esa fase, con los mismos valores que visual.weapon.
- abilities[].minStage (opcional): fase desde la que se desbloquea. 0 = base, 1 = primera transformación (la de hpThreshold más alto), 2 = segunda.
- abilities[].maxStage (opcional): última fase en la que se puede usar.
- En la fase base debe haber al menos 3 habilidades disponibles. La animación y la forma de cada habilidad deben concordar con el arma de su fase.

## Efectos por piezas (se combinan como "pieza:movimiento")
Piezas: espada, cristal, orbe, anillo, llama, hoja, hueso, lanza, engranaje, pergamino, escudo, pluma, roca, estrella, ojo, rayo
- transformations[].fx.aura, aura2, particulas: pieza + uno de: orbita, ascenso, caida, helice, pulso, abanico, cinturon, tormenta, suelo, cupula
- transformations[].fx.accesorios (lista de hasta 4): pieza + uno de: abanico, orbita, corona, hombros, brazos, halo, cola, circulo (o "alas")
- transformations[].fx.entrada y abilities[].visual.fx.forma: pieza + uno de: recto, arco, helice, boomerang, lluvia, estallido, convergencia, pilar, orbita, zigzag
- transformations[].fx.pose: rugido, meditar, brazos_al_cielo, punos_cruzados, rodilla, desafio, alzar_arma, encorvado, cruz, saludo, agazapado, elevacion
Ejemplo: "fx": { "aura": "llama:suelo", "accesorios": ["espada:abanico", "ojo:corona"], "entrada": "roca:estallido", "pose": "rugido" }

## Reglas de diseño
- Entre 5 y 7 habilidades variadas, con al menos una cuerpo a cuerpo, una a distancia, una de área y una definitiva.
- De 1 a 10 transformaciones, con "hpThreshold" entre 0 y 1 (por ejemplo 0.65 y 0.30).
- El arma, las animaciones y la forma de los efectos deben concordar (con "pistols" usa "balas"; con "gauntlets", "punos"; con "katana" o "daggers", "media_luna", "cruz" o "garras").
- No repitas la misma combinación de forma, carga e impacto en dos habilidades. Cada transformación debe tener aura y entrada distintas.
- Todas las habilidades de un personaje comparten una paleta de colores reconocible.
- Cada evolución debe cambiar de arma, accesorios, aura y pose. No uses "alas" salvo que se pida. Reparte los hpThreshold de 0.9 a 0.1.
- No pongas habilidades de categoría "transformation": la IA casi no las usa cuando ya hay fases en "transformations". Para curarse usa "regeneration".
- Para equilibrio: health 9500-11500; demás estadísticas 850-1100; daño cuerpo a cuerpo 1000-1400, proyectil 850-1100, área 1300-1600, definitiva 1800-2400; cooldown 2-3 s en ataques básicos y 8-14 s en definitivas.

## Ejemplo completo y válido

{
  "id": "maren_coral",
  "name": "Maren, Guardiana de las Mareas",
  "universe": "Arena Original",
  "description": "Lancera que convierte el aire en mar.",
  "stats": {
    "health": 11000,
    "mana": 6500,
    "stamina": 10000,
    "strength": 960,
    "speed": 970,
    "defense": 900,
    "agility": 960,
    "intelligence": 920
  },
  "combat": {
    "aggression": 78,
    "defensive_behavior": 52,
    "preferred_distance": "close",
    "combat_intelligence": 90
  },
  "visual": {
    "primaryColor": "#0f766e",
    "secondaryColor": "#134e4a",
    "accentColor": "#f0abfc",
    "auraColor": "#2dd4bf",
    "weapon": "spear",
    "scale": 1,
    "hasCape": false,
    "silhouette": "slender"
  },
  "transformations": [
    {
      "id": "marea_viva",
      "name": "Marea Viva",
      "hpThreshold": 0.65,
      "powerMultiplier": 1.22,
      "speedMultiplier": 1.15,
      "defenseMultiplier": 1.11,
      "healPercent": 0.05,
      "scaleBoost": 1.08,
      "primaryColor": "#155e75",
      "accentColor": "#e0f2fe",
      "auraColor": "#22d3ee",
      "eyeColor": "#e0f2fe",
      "fx": {
        "aura": "liquida",
        "particulas": "burbujas",
        "entrada": "columna",
        "colores": [
          "#22d3ee",
          "#e0f2fe"
        ]
      }
    },
    {
      "id": "corazon_abisal",
      "name": "Corazón Abisal",
      "hpThreshold": 0.3,
      "powerMultiplier": 1.45,
      "speedMultiplier": 1.31,
      "defenseMultiplier": 1.23,
      "healPercent": 0.05,
      "scaleBoost": 1.08,
      "primaryColor": "#1e1b4b",
      "accentColor": "#f0abfc",
      "auraColor": "#4f46e5",
      "eyeColor": "#f0abfc",
      "addCrown": true,
      "fx": {
        "aura": "cristales",
        "particulas": "burbujas",
        "entrada": "lluvia",
        "colores": [
          "#4f46e5",
          "#f0abfc"
        ]
      }
    }
  ],
  "abilities": [
    {
      "id": "arpon",
      "name": "Arpón de Coral",
      "category": "melee",
      "target": "enemy",
      "damage": 1516,
      "damageType": "physical",
      "range": 6,
      "cooldown": 2.6,
      "mana_cost": 90,
      "effects": [
        {
          "type": "damage",
          "value": 1516,
          "damageType": "physical"
        },
        {
          "type": "knockback",
          "force": 11
        }
      ],
      "visual": {
        "animation": "thrust",
        "color": "#f0abfc",
        "fx": {
          "forma": "lanzas",
          "carga": "destello",
          "impacto": "salpicadura",
          "elemento": "agua",
          "colores": [
            "#f0abfc",
            "#e0f2fe"
          ]
        }
      },
      "description": "Estocada.",
      "condition": "always",
      "accuracy": 95
    },
    {
      "id": "latigo",
      "name": "Látigo de Marea",
      "category": "projectile",
      "target": "enemy",
      "damage": 1213,
      "damageType": "ice",
      "range": 20,
      "cooldown": 2.8,
      "mana_cost": 130,
      "effects": [
        {
          "type": "damage",
          "value": 1213,
          "damageType": "ice"
        }
      ],
      "visual": {
        "animation": "spin",
        "color": "#22d3ee",
        "effect": "wind_gust",
        "fx": {
          "forma": "serpiente",
          "carga": "succion",
          "impacto": "salpicadura",
          "elemento": "agua",
          "colores": [
            "#22d3ee",
            "#e0f2fe"
          ]
        }
      },
      "description": "Ola cortante.",
      "condition": "always",
      "accuracy": 95
    },
    {
      "id": "remolino",
      "name": "Remolino",
      "category": "aoe",
      "target": "area",
      "damage": 1860,
      "damageType": "arcane",
      "range": 7,
      "cooldown": 6,
      "mana_cost": 280,
      "effects": [
        {
          "type": "damage",
          "value": 1860,
          "damageType": "arcane"
        },
        {
          "type": "knockback",
          "force": 14
        }
      ],
      "visual": {
        "animation": "spin",
        "color": "#2dd4bf",
        "effect": "tornado",
        "fx": {
          "forma": "espiral",
          "carga": "anillos",
          "impacto": "ondas",
          "elemento": "agua",
          "colores": [
            "#2dd4bf",
            "#e0f2fe"
          ]
        }
      },
      "description": "Torbellino de agua.",
      "radius": 7,
      "condition": "always",
      "accuracy": 95
    },
    {
      "id": "prision",
      "name": "Prisión de Escarcha",
      "category": "control",
      "target": "enemy",
      "damage": 965,
      "damageType": "ice",
      "range": 14,
      "cooldown": 11,
      "mana_cost": 340,
      "effects": [
        {
          "type": "damage",
          "value": 965,
          "damageType": "ice"
        },
        {
          "type": "freeze",
          "duration": 1.4
        }
      ],
      "visual": {
        "animation": "cast",
        "color": "#bae6fd",
        "effect": "frost_nova",
        "fx": {
          "forma": "cadenas",
          "carga": "runas",
          "impacto": "cristales",
          "elemento": "hielo",
          "colores": [
            "#bae6fd",
            "#e0f2fe"
          ]
        }
      },
      "description": "Congela.",
      "condition": "always",
      "accuracy": 95
    },
    {
      "id": "leviatan",
      "name": "Canto del Leviatán",
      "category": "beam",
      "target": "enemy",
      "damage": 2618,
      "damageType": "arcane",
      "range": 28,
      "cooldown": 9,
      "mana_cost": 450,
      "effects": [
        {
          "type": "damage",
          "value": 2618,
          "damageType": "arcane"
        },
        {
          "type": "knockback",
          "force": 17
        }
      ],
      "visual": {
        "animation": "energy_push",
        "color": "#4f46e5",
        "fx": {
          "forma": "espiral",
          "carga": "esfera",
          "impacto": "salpicadura",
          "elemento": "agua",
          "colores": [
            "#4f46e5",
            "#e0f2fe"
          ]
        }
      },
      "description": "Torrente abisal.",
      "duration": 2.4,
      "powerScale": 2,
      "condition": "always",
      "accuracy": 95
    }
  ],
  "ai_profile": "balanced",
  "flight": {
    "enabled": true,
    "maxAltitude": 9,
    "hoverAltitude": 0,
    "verticalSpeed": 8,
    "energyCostPerSecond": 35
  }
}


Ahora crea un personaje nuevo , devuele un .json para descargar
