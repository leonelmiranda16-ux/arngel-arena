/** Objetos de la arena: se rompen, estorban y se pueden levantar y lanzar. */
import type { ArenaDefinition, ArenaPillarRuntime, FighterRuntime } from '../types/schema';

export type PropKind = 'building' | 'house' | 'car' | 'rock' | 'tree' | 'crate';

export const PROP_STATS: Record<PropKind, { radius: number; height: number; hp: number; damage: number; lift: number; minStrength: number }> = {
  building: { radius: 2.3, height: 7.5, hp: 4200, damage: 1500, lift: 1.3, minStrength: 950 },
  house: { radius: 1.7, height: 3.6, hp: 2400, damage: 1150, lift: 1.0, minStrength: 900 },
  car: { radius: 1.35, height: 1.5, hp: 1400, damage: 850, lift: 0.7, minStrength: 0 },
  rock: { radius: 1.2, height: 1.9, hp: 1800, damage: 800, lift: 0.7, minStrength: 0 },
  tree: { radius: 0.9, height: 4.6, hp: 1100, damage: 700, lift: 0.7, minStrength: 0 },
  crate: { radius: 0.75, height: 1.3, hp: 500, damage: 420, lift: 0.4, minStrength: 0 },
};

export const PROP_TUNING = {
  arenaScale: 1.6,   // cuánto crecen las arenas
  cooldown: 9,       // segundos entre lanzamientos de cada luchador
  reach: 13,         // distancia máxima para ir a buscar un objeto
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

export function expandArena(arena: ArenaDefinition): ArenaDefinition {
  const k = PROP_TUNING.arenaScale;
  return {
    ...arena,
    radius: Math.round(arena.radius * k),
    fogDensity: arena.fogDensity / k,
    spawnDistance: arena.spawnDistance + 3,
    hazard: arena.hazard.innerRadius ? { ...arena.hazard, innerRadius: arena.hazard.innerRadius * k } : arena.hazard,
  };
}

/** Distribución fija por arena (no usa el azar del combate). */
export function createProps(arena: ArenaDefinition, pillars: ArenaPillarRuntime[]): PropRuntime[] {
  let seed = 7;
  for (const c of arena.id) seed = (seed * 31 + c.charCodeAt(0)) % 2147483647;
  const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const wanted: Array<[PropKind, number]> = [['building', 6], ['house', 7], ['car', 7], ['rock', 8], ['tree', 9], ['crate', 9]];
  const list: PropRuntime[] = [];
  for (const [kind, count] of wanted) {
    const s = PROP_STATS[kind];
    const big = kind === 'building' || kind === 'house';
    for (let n = 0, tries = 0; n < count && tries < 200; tries++) {
      const angle = rand() * Math.PI * 2;
      const r = arena.radius * (big ? 0.5 + rand() * 0.4 : 0.18 + rand() * 0.72);
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      if (r + s.radius > arena.radius - 1) continue;
      if (Math.abs(z) < 3.5 && Math.abs(x) < arena.spawnDistance) continue; // zona de salida libre
      if ([...list, ...pillars].some((o) => Math.hypot(o.x - x, o.z - z) < o.radius + s.radius + 1.2)) continue;
      n++;
      list.push({ id: list.length, kind, x, y: 0, z, vx: 0, vy: 0, vz: 0, rotation: rand() * Math.PI * 2,
        radius: s.radius, height: s.height, hp: s.hp, maxHp: s.hp, state: 'idle', holder: -1 });
    }
  }
  return list;
}
