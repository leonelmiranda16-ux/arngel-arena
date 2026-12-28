import type { RandomGenerator } from '../core/RandomGenerator';
import type { CharacterStats, DamageType, FighterRuntime } from '../types/schema';

export interface DamageCalculationResult {
  finalDamage: number;
  absorbedByShield: number;
  isCrit: boolean;
  isWeakness: boolean;
  isResisted: boolean;
  blocked: boolean;
  dodged: boolean;
  invulnerable: boolean;
  counterTriggered: boolean;
  counterDamage: number;
}

/**
 * Normaliza estadísticas cuando el modo "equilibrado" está activo
 * sin alterar nunca las definiciones JSON originales.
 */
export function resolveBattleStats(base: CharacterStats, balanced: boolean): CharacterStats {
  if (!balanced) return { ...base };
  const totalPower = Math.max(
    1,
    base.strength + base.speed + base.defense + base.agility + base.intelligence
  );
  const targetPool = 4600;
  const scale = targetPool / totalPower;
  return {
    health: 10000,
    mana: 6000,
    stamina: 10000,
    strength: Math.max(200, Math.round(base.strength * scale)),
    speed: Math.max(200, Math.round(base.speed * scale)),
    defense: Math.max(200, Math.round(base.defense * scale)),
    agility: Math.max(200, Math.round(base.agility * scale)),
    intelligence: Math.max(200, Math.round(base.intelligence * scale)),
  };
}

export function getEffectiveDamageMultiplier(fighter: FighterRuntime): number {
  let mult = 1.0;
  if (fighter.transformed) mult *= 1.18;
  for (const s of fighter.statuses) {
    if (s.type === 'increase_damage') mult *= s.value || 1.3;
  }
  return mult;
}

export function getEffectiveSpeedMultiplier(fighter: FighterRuntime): number {
  let mult = 1.0;
  if (fighter.transformed) mult *= 1.15;
  for (const s of fighter.statuses) {
    if (s.type === 'increase_speed') mult *= s.value || 1.25;
    if (s.type === 'freeze') mult *= s.value || 0.45;
    if (s.type === 'time_slow') mult *= s.value || 0.5;
  }
  return Math.max(0.2, Math.min(2.6, mult));
}

export function getEffectiveDefenseMultiplier(fighter: FighterRuntime): number {
  let mult = 1.0;
  for (const s of fighter.statuses) {
    if (s.type === 'defense_up') mult *= s.value || 1.35;
  }
  return mult;
}

/**
 * Calcula daño final considerando fuerza/inteligencia, defensa, resistencias,
 * debilidades, críticos, esquiva, bloqueo, invulnerabilidad, contraataque y escudo.
 */
export function computeDamage(
  attacker: FighterRuntime | null,
  defender: FighterRuntime,
  baseDamage: number,
  damageType: DamageType,
  rng: RandomGenerator,
  options?: { allowDodge?: boolean; allowBlock?: boolean; isDot?: boolean }
): DamageCalculationResult {
  const allowDodge = options?.allowDodge ?? true;
  const allowBlock = options?.allowBlock ?? true;
  const isDot = options?.isDot ?? false;

  if (defender.invulnerableRemaining > 0 && damageType !== 'true') {
    return {
      finalDamage: 0,
      absorbedByShield: 0,
      isCrit: false,
      isWeakness: false,
      isResisted: false,
      blocked: false,
      dodged: false,
      invulnerable: true,
      counterTriggered: false,
      counterDamage: 0,
    };
  }

  // Esquiva activa o por agilidad
  if (!isDot && allowDodge && defender.dodgeRemaining > 0) {
    return {
      finalDamage: 0,
      absorbedByShield: 0,
      isCrit: false,
      isWeakness: false,
      isResisted: false,
      blocked: false,
      dodged: true,
      invulnerable: false,
      counterTriggered: false,
      counterDamage: 0,
    };
  }

  let dmg = baseDamage;
  if (attacker && !isDot) {
    const offensiveStat =
      damageType === 'arcane' || damageType === 'fire' || damageType === 'ice' || damageType === 'lightning' || damageType === 'holy' || damageType === 'dark'
        ? (attacker.stats.intelligence * 0.65 + attacker.stats.strength * 0.35)
        : attacker.stats.strength;
    const statFactor = 0.65 + offensiveStat / 1400;
    dmg *= statFactor * getEffectiveDamageMultiplier(attacker);
  }

  // Mitigación por defensa (el daño puro la ignora)
  if (damageType !== 'true') {
    const effectiveDef = defender.stats.defense * getEffectiveDefenseMultiplier(defender);
    const mitigation = 1 / (1 + effectiveDef / 1600);
    dmg *= Math.max(0.28, mitigation);
  }

  // Resistencias y debilidades declaradas en el JSON
  const isWeakness = defender.definition.weaknesses.includes(damageType);
  const isResisted = defender.definition.resistances.includes(damageType);
  if (isWeakness) dmg *= 1.38;
  if (isResisted) dmg *= 0.62;

  // Crítico
  let isCrit = false;
  if (!isDot && attacker) {
    const critChance = Math.min(0.32, 0.08 + attacker.stats.agility / 7000);
    if (rng.chance(critChance)) {
      isCrit = true;
      dmg *= 1.48;
    }
  }

  // Variación ligera determinista
  dmg *= rng.range(0.93, 1.07);

  // Bloqueo y postura de contraataque
  let blocked = false;
  let counterTriggered = false;
  let counterDamage = 0;
  if (!isDot && allowBlock && defender.guarding) {
    blocked = true;
    const counterStatus = defender.statuses.find((s) => s.type === 'counter');
    if (counterStatus) {
      counterTriggered = true;
      counterDamage = Math.round(dmg * (counterStatus.value || 0.75) * 0.65);
      dmg *= 0.12;
    } else {
      dmg *= 0.3;
    }
  }

  const rounded = Math.max(isDot ? 8 : 25, Math.round(dmg));
  let absorbedByShield = 0;
  let remaining = rounded;

  if (defender.shield > 0) {
    absorbedByShield = Math.min(defender.shield, remaining);
    defender.shield -= absorbedByShield;
    remaining -= absorbedByShield;
  }

  return {
    finalDamage: remaining,
    absorbedByShield,
    isCrit,
    isWeakness,
    isResisted,
    blocked,
    dodged: false,
    invulnerable: false,
    counterTriggered,
    counterDamage,
  };
}
