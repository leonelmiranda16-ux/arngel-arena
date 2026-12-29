/** Objetos de la arena: se rompen, estorban, interactúan y se pueden levantar y lanzar. */
import type { ArenaDefinition, ArenaPillarRuntime } from '../types/schema';

export type PropKind =
  | 'building'
  | 'house'
  | 'car'
  | 'rock'
  | 'tree'
  | 'crate'
  | 'barrel'
  | 'crystal'
  | 'statue';

export const PROP_STATS: Record<PropKind, { radius: number; height: number; hp: number; damage: number; lift: number; minStrength: number }> = {
  building: { radius: 2.3, height: 7.5, hp: 4200, damage: 1500, lift: 1.3, minStrength: 950 },
  house: { radius: 1.7, height: 3.6, hp: 2400, damage: 1150, lift: 1.0, minStrength: 900 },
  car: { radius: 1.35, height: 1.5, hp: 1400, damage: 850, lift: 0.7, minStrength: 0 },
  rock: { radius: 1.2, height: 1.9, hp: 1800, damage: 800, lift: 0.7, minStrength: 0 },
  tree: { radius: 0.9, height: 4.6, hp: 1100, damage: 700, lift: 0.7, minStrength: 0 },
  crate: { radius: 0.75, height: 1.3, hp: 500, damage: 420, lift: 0.4, minStrength: 0 },
  barrel: { radius: 0.7, height: 1.45, hp: 420, damage: 1150, lift: 0.45, minStrength: 0 },     // explosivo en cadena
  crystal: { radius: 0.85, height: 2.3, hp: 650, damage: 680, lift: 0.55, minStrength: 0 },     // recarga energía al romperse
  statue: { radius: 1.4, height: 4.4, hp: 2700, damage: 1320, lift: 1.0, minStrength: 750 },    // pesada, derriba fuerte
};

export const PROP_TUNING = {
  arenaScale: 1.95,  // arenas mucho más amplias para cámara y tácticas
  cooldown: 8.5,     // segundos entre lanzamientos de cada luchador
  reach: 15,         // distancia máxima para ir a buscar un objeto
  minEnemyDistance: 6.5,
  gravity: 24,
};

export interface PropRuntime {
  id: number;
  kind: PropKind;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  rotation: number;
  radius: number; height: number;
  hp: number; maxHp: number;
  state: 'idle' | 'held' | 'thrown' | 'destroyed';
  holder: number;
}

/** Curaduría por escenario: nada al lote, cada arena solo tiene objetos de su mundo. */
const THEME_PROPS: Record<ArenaDefinition['theme'], Array<[PropKind, number]>> = {
  colosseum: [['statue', 6], ['rock', 8], ['barrel', 5], ['crate', 6]],
  ruined_city: [['building', 6], ['house', 5], ['car', 7], ['rock', 6], ['barrel', 6]],
  night_city: [['building', 6], ['car', 8], ['barrel', 6], ['crate', 6], ['crystal', 4]],
  forest: [['tree', 12], ['rock', 8], ['crystal', 6], ['house', 4]],
  desert: [['statue', 5], ['rock', 10], ['crate', 6], ['barrel', 5]],
  inferno: [['rock', 9], ['crystal', 6], ['barrel', 7], ['statue', 4]],
  futuristic: [['crystal', 8], ['barrel', 6], ['car', 5], ['building', 4], ['crate', 5]],
  tournament: [['statue', 4], ['crate', 4], ['rock', 4]], // centro limpio para torneo clásico
  collapsing_planet: [['rock', 10], ['crystal', 7], ['barrel', 8]],
  sky_citadel: [['statue', 6], ['crystal', 8], ['rock', 5]],
  frozen_abyss: [['crystal', 10], ['rock', 8], ['statue', 5]],
  dojo_temple: [['tree', 9], ['statue', 5], ['barrel', 5], ['crate', 6]],
};

export function expandArena(arena: ArenaDefinition): ArenaDefinition {
  const k = PROP_TUNING.arenaScale;
  return {
    ...arena,
    radius: Math.round(arena.radius * k),
    fogDensity: arena.fogDensity / k,
    spawnDistance: arena.spawnDistance + 4,
    hazard: arena.hazard.innerRadius ? { ...arena.hazard, innerRadius: arena.hazard.innerRadius * k } : arena.hazard,
  };
}

/** Distribución fija y coherente por arena (no usa el azar del combate). */
export function createProps(arena: ArenaDefinition, pillars: ArenaPillarRuntime[]): PropRuntime[] {
  let seed = 7;
  for (const c of arena.id) seed = (seed * 31 + c.charCodeAt(0)) % 2147483647;
  const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const wanted = THEME_PROPS[arena.theme] ?? THEME_PROPS.colosseum;
  const isTournament = arena.theme === 'tournament';
  const list: PropRuntime[] = [];
  for (const [kind, count] of wanted) {
    const s = PROP_STATS[kind];
    const big = kind === 'building' || kind === 'house' || kind === 'statue';
    for (let n = 0, tries = 0; n < count && tries < 220; tries++) {
      const angle = rand() * Math.PI * 2;
      const rMin = isTournament ? 0.62 : big ? 0.52 : 0.22;
      const rSpan = isTournament ? 0.28 : big ? 0.38 : 0.68;
      const r = arena.radius * (rMin + rand() * rSpan);
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      if (r + s.radius > arena.radius - 1.5) continue;
      if (Math.abs(z) < 4.5 && Math.abs(x) < arena.spawnDistance + 2) continue; // línea de inicio despejada
      if ([...list, ...pillars].some((o) => Math.hypot(o.x - x, o.z - z) < o.radius + s.radius + 1.8)) continue;
      n++;
      list.push({
        id: list.length,
        kind,
        x,
        y: 0,
        z,
        vx: 0,
        vy: 0,
        vz: 0,
        rotation: rand() * Math.PI * 2,
        radius: s.radius,
        height: s.height,
        hp: s.hp,
        maxHp: s.hp,
        state: 'idle',
        holder: -1,
      });
    }
  }
  return list;
}
