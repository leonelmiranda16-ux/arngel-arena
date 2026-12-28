import { abilityUnlocked } from '../types/schema';
import type { RandomGenerator } from '../core/RandomGenerator';
import type {
  AbilityDefinition,
  AIStateName,
  FighterRuntime,
  ProjectileRuntime,
} from '../types/schema';

export type AIAction =
  | { type: 'use_ability'; ability: AbilityDefinition }
  | { type: 'basic_attack' }
  | { type: 'dodge'; dirX: number; dirZ: number }
  | { type: 'guard'; duration: number }
  | { type: 'move'; moveX: number; moveZ: number; targetAltitude?: number };

export interface AIContext {
  self: FighterRuntime;
  enemy: FighterRuntime;
  distance: number;
  arenaRadius: number;
  projectiles: ProjectileRuntime[];
  rng: RandomGenerator;
  intensityPhase?: 'warmup' | 'escalation' | 'climax';
}

function getPreferredRange(self: FighterRuntime): number {
  switch (self.definition.combat.preferred_distance) {
    case 'close':
      return 3.8;
    case 'medium':
      return 8.5;
    case 'far':
      return 13.5;
  }
}

function checkCondition(ability: AbilityDefinition, self: FighterRuntime, enemy: FighterRuntime, dist: number): boolean {
  const hpPct = self.hp / Math.max(1, self.maxHp);
  switch (ability.condition) {
    case 'low_hp':
      return hpPct <= 0.65;
    case 'high_hp':
      return hpPct >= 0.6;
    case 'enemy_close':
      return dist <= 6.5;
    case 'enemy_far':
      return dist >= 8.5;
    case 'enemy_casting':
      return enemy.attackLockRemaining > 0.1 || enemy.animState === 'cast';
    default:
      return true;
  }
}

function scoreAbility(ability: AbilityDefinition, ctx: AIContext): number {
  const { self, enemy, distance } = ctx;
  if ((self.cooldowns[ability.id] ?? 0) > 0) return -1;
  if (self.mana < ability.mana_cost) return -1;
  if (self.stamina < (ability.stamina_cost ?? 0)) return -1;
  if (!checkCondition(ability, self, enemy, distance)) return -1;

  const phase = ctx.intensityPhase ?? 'climax';
  const isUltimate =
    ability.category === 'beam' ||
    ability.category === 'meteor' ||
    (ability.powerScale ?? 1) >= 1.38 ||
    (ability.damage ?? 0) >= 1450;
  const isHeavyTransform = ability.effects.some((e) => e.type === 'transformation');

  // Fase de calentamiento: sin ultimates ni transformaciones completas todavía
  if (phase === 'warmup') {
    if (isUltimate || isHeavyTransform) return -1;
  } else if (phase === 'escalation') {
    // En escalada se reservan meteoros y rayos máximos para el clímax o ventaja clara
    if ((ability.category === 'meteor' || ability.category === 'beam') && !self.transformed) {
      return -1;
    }
  }

  const hpPct = self.hp / Math.max(1, self.maxHp);
  const enemyHpPct = enemy.hp / Math.max(1, enemy.maxHp);
  const profile = self.definition.ai_profile;
  const aggression = self.definition.combat.aggression / 100;
  const defBias = self.definition.combat.defensive_behavior / 100;
  const intel = self.definition.combat.combat_intelligence / 100;

  let score = 0;

  // Habilidades personales / de soporte
  if (ability.target === 'self') {
    const hasTransform = ability.effects.some((e) => e.type === 'transformation');
    const hasHeal = ability.effects.some((e) => e.type === 'heal' || e.type === 'regeneration');
    const hasShield = ability.effects.some((e) => e.type === 'shield' || e.type === 'invulnerability' || e.type === 'counter');
    const hasSummon = ability.effects.some((e) => e.type === 'summon');

    if (hasTransform) {
      if (self.transformed) return -1;
      score = hpPct < 0.72 ? 120 : 65;
      if (profile === 'berserker' && hpPct < 0.55) score += 45;
      if (profile === 'aggressive') score += 15;
    } else if (hasHeal) {
      if (hpPct > 0.88) return -1;
      score = (1 - hpPct) * 145 * (0.7 + defBias * 0.6);
    } else if (hasShield) {
      if (self.shield > self.maxHp * 0.14 && hpPct > 0.45) return -1;
      score = (enemy.attackLockRemaining > 0.1 ? 95 : 42) + (1 - hpPct) * 70 + defBias * 30;
      if (profile === 'defensive') score += 30;
    } else if (hasSummon) {
      score = 78 + intel * 22;
    } else {
      score = 45;
    }
    return score;
  }

  // Habilidades ofensivas / de control
  const outOfRangePenalty = distance > ability.range ? (distance - ability.range) * 14 : 0;
  if (distance > ability.range + 2.2) return -1;

  const baseDmg = ability.damage ?? 0;
  score = 42 + baseDmg / 28 + aggression * 24 - outOfRangePenalty;

  // Evaluar debilidades y resistencias según inteligencia de combate
  if (ability.damageType && intel > 0.4) {
    if (enemy.definition.weaknesses.includes(ability.damageType)) {
      score += 46 * intel;
    }
    if (enemy.definition.resistances.includes(ability.damageType)) {
      score -= 34 * intel;
    }
  }

  // Bonus fuerte para responder con un rayo si el enemigo lanzó uno (¡choque de energía!)
  if (ability.category === 'beam' && enemy.activeBeamId) {
    score += 130;
  } else if (ability.category === 'beam') {
    score += distance >= 5.5 && distance <= ability.range ? 42 : -8;
  }

  // Bonus para meteoros colosales a media/larga distancia
  if (ability.category === 'meteor') {
    score += distance >= 5 && distance <= ability.range ? 46 : -12;
  }

  // Teletransporte táctico si el rival está lejos
  if (ability.effects.some((e) => e.type === 'teleport')) {
    score = distance > 7.5 ? 92 : 34;
    if (enemy.definition.combat.preferred_distance === 'far') score += 28;
  }

  // Control / aturdimiento / congelación / ralentización
  if (ability.effects.some((e) => e.type === 'stun' || e.type === 'freeze' || e.type === 'time_slow')) {
    score += 24 + intel * 18;
    if (profile === 'tactical') score += 22;
  }

  // Robo de vida con poca salud
  if (ability.effects.some((e) => e.type === 'lifesteal') && hpPct < 0.75) {
    score += (1 - hpPct) * 58;
  }

  // Remate cuando el rival tiene poca salud
  if (enemyHpPct < 0.28 && baseDmg > 800) {
    score += 36;
  }

  // Adaptativo: premia el tipo de daño que el rival NO resiste y cambia ritmo
  if (profile === 'adaptive' && enemy.invisibleRemaining <= 0) {
    score += ability.damageType && !enemy.definition.resistances.includes(ability.damageType) ? 16 : -10;
  }

  // Penalización si el enemigo está invulnerable
  if (enemy.invulnerableRemaining > 0.35 && baseDmg > 0) {
    score -= 60;
  }

  // Penalización leve por gastar casi todo el maná
  if (self.mana - ability.mana_cost < self.maxMana * 0.1 && ability.mana_cost > 0) {
    score -= 14;
  }

  return score;
}

function updateAIState(ctx: AIContext): AIStateName {
  const { self, enemy, distance, projectiles } = ctx;
  const hpPct = self.hp / Math.max(1, self.maxHp);
  const enemyHpPct = enemy.hp / Math.max(1, enemy.maxHp);
  const profile = self.definition.ai_profile;
  const preferred = getPreferredRange(self);

  // Detectar proyectil enemigo entrante peligroso
  const incomingThreat = projectiles.some((p) => {
    if (p.ownerIndex === self.index) return false;
    const dx = self.x - p.x;
    const dz = self.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d > 8.5) return false;
    const dot = dx * p.vx + dz * p.vz;
    return dot > 0.2;
  });

  // Persecución: si el rival huye, no le dejes respirar
  if (enemy.flee && !incomingThreat) return distance > 3.5 ? 'APPROACH' : 'PRESSURE';

  if (incomingThreat) {
    return ctx.rng.chance(0.55) ? 'DODGE' : 'DEFEND';
  }

  if (enemyHpPct < 0.22 && (profile === 'aggressive' || profile === 'berserker' || (self.stamina >= 300 && hpPct > 0.25))) {
    return 'FINISHER';
  }

  if (hpPct < 0.28 && profile === 'defensive') {
    return distance < 7 ? 'RETREAT' : 'RECOVER';
  }

  if (hpPct < 0.35 && profile === 'berserker') {
    return 'PRESSURE';
  }

  if (profile === 'tactical' && enemy.attackLockRemaining > 0.15 && distance < 6.5) {
    return 'COUNTER';
  }

  if (distance > preferred + 2.8) return 'APPROACH';
  if (distance < preferred - 2.6 && self.definition.combat.preferred_distance !== 'close') {
    return 'RETREAT';
  }
  if (profile === 'aggressive' || profile === 'berserker') return 'PRESSURE';
  return ctx.rng.chance(0.52) ? 'STRAFE' : 'PRESSURE';
}

export function evaluateCombatAI(ctx: AIContext): AIAction {
  const { self, enemy, distance, arenaRadius, rng } = ctx;
  const prevState = self.aiState;
  const newState = updateAIState(ctx);
  if (newState !== prevState) {
    self.aiState = newState;
    self.metrics.strategySwitches += 1;
    self.metrics.aiDecisionCounts[newState] = (self.metrics.aiDecisionCounts[newState] ?? 0) + 1;
  }

  const dx = enemy.x - self.x;
  const dz = enemy.z - self.z;
  const len = Math.max(0.001, Math.hypot(dx, dz));
  const nx = dx / len;
  const nz = dz / len;

  // Esquiva reactiva ante proyectiles
  if (newState === 'DODGE' && self.stamina >= 250 && self.dodgeRemaining <= 0) {
    const side = rng.chance(0.5) ? 1 : -1;
    return { type: 'dodge', dirX: -nz * side, dirZ: nx * side };
  }

  // Defensa activa ante amenaza o contraataque táctico
  if ((newState === 'DEFEND' || newState === 'COUNTER') && !self.guarding && self.guardRemaining <= 0) {
    if (rng.chance(0.35 + self.definition.combat.defensive_behavior / 200)) {
      return { type: 'guard', duration: newState === 'COUNTER' ? 0.9 : 1.1 };
    }
  }

  // Evaluar todas las habilidades mediante puntuación de utilidad
  let bestAbility: AbilityDefinition | null = null;
  let bestScore = 36; // Umbral mínimo
  for (const ab of self.definition.abilities) {
    if (!abilityUnlocked(self, ab)) continue;
    const s = scoreAbility(ab, ctx) + rng.range(-6, 6);
    if (s > bestScore) {
      bestScore = s;
      bestAbility = ab;
    }
  }

  if (bestAbility && (bestAbility.target === 'self' || distance <= bestAbility.range)) {
    // Si el enemigo está invisible, menor probabilidad de acertar el momento óptimo
    if (enemy.invisibleRemaining > 0 && bestAbility.target !== 'self' && rng.chance(0.45)) {
      return { type: 'move', moveX: -nz * self.aiStrafeDir, moveZ: nx * self.aiStrafeDir };
    }
    return { type: 'use_ability', ability: bestAbility };
  }

  // En calentamiento priorizar golpes rápidos y fintas fluidas
  const basicChance = ctx.intensityPhase === 'warmup' ? 0.62 : 0.42;
  if (distance <= 3.9 && self.attackLockRemaining <= 0 && rng.chance(basicChance)) {
    return { type: 'basic_attack' };
  }

  // Desplazamiento inteligente evitando quedar arrinconado contra el borde
  const radialDist = Math.hypot(self.x, self.z);
  let moveX = 0;
  let moveZ = 0;

  if (newState === 'APPROACH' || newState === 'PRESSURE' || newState === 'FINISHER') {
    moveX = nx;
    moveZ = nz;
    if (distance < 5.5 && rng.chance(0.4)) {
      moveX += -nz * self.aiStrafeDir * 0.4;
      moveZ += nx * self.aiStrafeDir * 0.4;
    }
  } else if (newState === 'RETREAT' || newState === 'RECOVER') {
    moveX = -nx + -nz * self.aiStrafeDir * 0.55;
    moveZ = -nz + nx * self.aiStrafeDir * 0.55;
  } else {
    // STRAFE alrededor del rival
    const preferred = getPreferredRange(self);
    const pull = THREE_CLAMP((distance - preferred) * 0.25, -0.6, 0.6);
    moveX = -nz * self.aiStrafeDir + nx * pull;
    moveZ = nx * self.aiStrafeDir + nz * pull;
  }

  // Empuje suave hacia el centro si está muy cerca de la zona peligrosa o muro
  if (radialDist > arenaRadius - 3.8) {
    moveX += -self.x / Math.max(1, radialDist) * 0.85;
    moveZ += -self.z / Math.max(1, radialDist) * 0.85;
  }

  const mLen = Math.hypot(moveX, moveZ);
  if (mLen > 0.001) {
    moveX /= mLen;
    moveZ /= mLen;
  }

  // Control de altitud para luchadores con vuelo
  let targetAltitude: number | undefined;
  if (self.definition.flight?.enabled && self.mana > self.maxMana * 0.12) {
    const maxAlt = self.definition.flight.maxAltitude;
    const baseHover = self.definition.flight.hoverAltitude ?? 0;
    if (enemy.y > 2.2) {
      targetAltitude = Math.min(maxAlt, Math.max(baseHover, enemy.y));
    } else if (self.transformed || self.definition.combat.preferred_distance === 'far') {
      targetAltitude = Math.min(maxAlt, Math.max(baseHover, 3.6 + Math.sin(self.aiDecisionTimer * 2) * 1.1));
    } else if (baseHover > 0.5) {
      targetAltitude = Math.min(maxAlt, baseHover);
    } else {
      targetAltitude = 0;
    }
  }

  return { type: 'move', moveX, moveZ, targetAltitude };
}

function THREE_CLAMP(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
