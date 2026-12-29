import { abilityUnlocked } from '../types/schema';
import type { RandomGenerator } from '../core/RandomGenerator';
import type {
  AbilityDefinition,
  AIStateName,
  ArenaPillarRuntime,
  FighterRuntime,
  ProjectileRuntime,
} from '../types/schema';

export type BattleStage = 'tanteo' | 'warmup' | 'escalation' | 'climax';
export type FighterTemperament = 'orgulloso' | 'calculador' | 'salvaje' | 'adaptativo' | 'equilibrado';

export function getFighterTemperament(f: FighterRuntime): FighterTemperament {
  switch (f.definition.ai_profile) {
    case 'berserker':
      return 'salvaje';
    case 'tactical':
    case 'defensive':
      return 'calculador';
    case 'aggressive':
      return 'orgulloso';
    case 'adaptive':
      return 'adaptativo';
    default:
      return 'equilibrado';
  }
}

export function getMemoryAdaptThreshold(f: FighterRuntime): number {
  const temp = getFighterTemperament(f);
  if (temp === 'salvaje') return 99; // un salvaje ataca sin pensar y sigue cayendo
  if (temp === 'adaptativo') return 2; // aprende rapidísimo
  return 3; // tras 3 repeticiones, a la cuarta ya lo lee
}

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
  pillars?: ArenaPillarRuntime[];
  coverProps?: Array<{ x: number; z: number; radius: number }>;
  nearbyProp?: { x: number; z: number } | null;
  rng: RandomGenerator;
  intensityPhase?: BattleStage;
  readiness?: number;
  battleTime?: number;
}

function getStage(ctx: AIContext): BattleStage {
  return ctx.intensityPhase ?? 'climax';
}

function getPreferredRange(self: FighterRuntime, stage: BattleStage): number {
  const temp = getFighterTemperament(self);
  let base: number;
  switch (self.definition.combat.preferred_distance) {
    case 'close':
      base = 3.8;
      break;
    case 'medium':
      base = 8.2;
      break;
    case 'far':
      base = 13.0;
      break;
  }
  if (temp === 'salvaje') return Math.min(base, 4.2);
  if (stage === 'tanteo') return Math.min(base + 0.8, 5.2);
  return base;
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

function classifyAbilityTier(ability: AbilityDefinition): 'light' | 'mid' | 'ultimate' | 'transform' {
  if (ability.effects.some((e) => e.type === 'transformation')) return 'transform';
  const dmg = ability.damage ?? 0;
  const scale = ability.powerScale ?? 1;
  if (
    ability.category === 'beam' ||
    ability.category === 'meteor' ||
    scale >= 1.35 ||
    dmg >= 1400 ||
    (ability.cooldown ?? 0) >= 14
  ) {
    return 'ultimate';
  }
  const hasHeavyControl = ability.effects.some(
    (e) =>
      e.type === 'stun' ||
      e.type === 'freeze' ||
      e.type === 'time_slow' ||
      e.type === 'summon' ||
      e.type === 'invulnerability'
  );
  if (hasHeavyControl || dmg >= 850 || scale >= 1.12 || ability.mana_cost >= 220 || (ability.cooldown ?? 0) >= 8.5) {
    return 'mid';
  }
  return 'light';
}

function isEnemyHumiliated(self: FighterRuntime, enemy: FighterRuntime, now: number): boolean {
  const hpPct = self.hp / Math.max(1, self.maxHp);
  const recentComboHit = self.aiLastComboHitAt !== undefined && now - self.aiLastComboHitAt < 6;
  return hpPct < 0.48 || enemy.transformed || recentComboHit || self.rage >= 72;
}

function canUseAbilityNow(
  ability: AbilityDefinition,
  ctx: AIContext
): boolean {
  const { self, enemy, distance } = ctx;
  if (!abilityUnlocked(self, ability)) return false;
  if ((self.cooldowns[ability.id] ?? 0) > 0) return false;
  if (self.mana < ability.mana_cost) return false;
  if (self.stamina < (ability.stamina_cost ?? 0)) return false;
  if (!checkCondition(ability, self, enemy, distance)) return false;
  if (ability.target !== 'self' && distance > ability.range + 2.2) return false;

  const stage = getStage(ctx);
  const tier = classifyAbilityTier(ability);
  if (stage === 'tanteo') return false;
  if (stage === 'warmup') {
    if (tier === 'ultimate' || tier === 'mid') return false;
    if (tier === 'transform' && self.transformStage >= 1) return false;
  }
  if (stage === 'escalation') {
    const beamClashResponse = ability.category === 'beam' && !!enemy.activeBeamId;
    if (tier === 'ultimate' && !beamClashResponse) return false;
  }
  // Personalidad Orgulloso: se guarda la transformación hasta que lo humillan
  if (tier === 'transform' && getFighterTemperament(self) === 'orgulloso') {
    if (!isEnemyHumiliated(self, enemy, ctx.battleTime ?? 0)) return false;
  }
  return true;
}

function scoreAbility(ability: AbilityDefinition, ctx: AIContext): number {
  const { self, enemy, distance } = ctx;
  if (!canUseAbilityNow(ability, ctx)) return -1;

  const stage = getStage(ctx);
  const temp = getFighterTemperament(self);
  const hpPct = self.hp / Math.max(1, self.maxHp);
  const enemyHpPct = enemy.hp / Math.max(1, enemy.maxHp);
  const enemyManaPct = enemy.mana / Math.max(1, enemy.maxMana);
  const enemyStaminaPct = enemy.stamina / Math.max(1, enemy.maxStamina);
  const enemyTired = enemyManaPct < 0.30 || enemyStaminaPct < 0.28;
  const aggression = self.definition.combat.aggression / 100;
  const defBias = self.definition.combat.defensive_behavior / 100;
  const intel = self.definition.combat.combat_intelligence / 100;
  const stageReadFactor = stage === 'warmup' ? 0.65 : stage === 'escalation' ? 0.85 : 1;

  let score = 0;

  if (ability.target === 'self') {
    const hasTransform = ability.effects.some((e) => e.type === 'transformation');
    const hasHeal = ability.effects.some((e) => e.type === 'heal' || e.type === 'regeneration');
    const hasShield = ability.effects.some((e) => e.type === 'shield' || e.type === 'invulnerability' || e.type === 'counter');
    const hasSummon = ability.effects.some((e) => e.type === 'summon');

    if (hasTransform) {
      if (self.transformed) return -1;
      score = hpPct < 0.72 ? 120 : 68;
      if (temp === 'salvaje') score += 45;
      if (temp === 'orgulloso' && isEnemyHumiliated(self, enemy, ctx.battleTime ?? 0)) score += 60;
      if (enemy.transformed) score += 28;
    } else if (hasHeal) {
      if (hpPct > 0.88) return -1;
      if (temp === 'orgulloso' && hpPct > 0.35) return -1; // demasiado orgulloso para curarse pronto
      score = (1 - hpPct) * 145 * (0.7 + defBias * 0.6);
    } else if (hasShield) {
      if (temp === 'salvaje') return -1; // no pierde tiempo cubriéndose
      if (self.shield > self.maxHp * 0.14 && hpPct > 0.45) return -1;
      score = (enemy.attackLockRemaining > 0.1 ? 95 : 42) + (1 - hpPct) * 70 + defBias * 30;
      if (temp === 'calculador') score += 32;
    } else if (hasSummon) {
      score = 78 + intel * 22;
    } else {
      score = 45;
    }
    return score;
  }

  const outOfRangePenalty = distance > ability.range ? (distance - ability.range) * 14 : 0;
  const baseDmg = ability.damage ?? 0;
  score = 42 + baseDmg / 28 + aggression * 24 - outOfRangePenalty;

  // Memoria: no repetir el mismo movimiento si el enemigo ya nos lo leyó
  if (temp !== 'salvaje') {
    const timesEnemySaw = enemy.aiMoveMemory?.[ability.name] ?? 0;
    const enemyAdapt = getMemoryAdaptThreshold(enemy);
    if (timesEnemySaw >= enemyAdapt) {
      score -= temp === 'calculador' || temp === 'adaptativo' ? 38 : 22;
    }
  }

  // Calculador: explota cuando el rival se queda sin energía
  if (temp === 'calculador' && enemyTired) {
    score += 36;
  } else if (temp === 'calculador' && !enemyTired && hpPct > 0.55 && ability.mana_cost > self.maxMana * 0.28) {
    score -= 22;
  }

  // Debilidades y resistencias
  if (ability.damageType && intel > 0.35) {
    if (enemy.definition.weaknesses.includes(ability.damageType)) {
      score += 46 * intel * stageReadFactor;
    }
    if (enemy.definition.resistances.includes(ability.damageType)) {
      score -= 34 * intel * stageReadFactor;
    }
  }

  if (ability.category === 'beam' && enemy.activeBeamId) {
    score += 130;
  } else if (ability.category === 'beam') {
    score += distance >= 5.5 && distance <= ability.range ? 42 : -8;
  }

  if (ability.category === 'meteor') {
    score += distance >= 5 && distance <= ability.range ? 46 : -12;
  }

  if (ability.effects.some((e) => e.type === 'teleport')) {
    score = distance > 7.5 ? 92 : 34;
    if (enemy.definition.combat.preferred_distance === 'far') score += 28;
  }

  if (ability.effects.some((e) => e.type === 'stun' || e.type === 'freeze' || e.type === 'time_slow')) {
    score += (24 + intel * 18) * stageReadFactor;
    if (temp === 'calculador') score += 26;
  }

  if (ability.effects.some((e) => e.type === 'lifesteal') && hpPct < 0.75) {
    score += (1 - hpPct) * 58;
  }

  if (enemyHpPct < 0.28 && baseDmg > 800) {
    score += 36;
  }

  if (temp === 'adaptativo' && enemy.invisibleRemaining <= 0) {
    score += ability.damageType && !enemy.definition.resistances.includes(ability.damageType) ? 16 : -10;
  }

  if (enemy.invulnerableRemaining > 0.35 && baseDmg > 0) {
    score -= 60;
  }

  // El salvaje quema todo su maná sin pensar
  const reservePct = temp === 'salvaje' ? 0 : stage === 'warmup' ? 0.22 : stage === 'escalation' ? 0.14 : 0.08;
  if (self.mana - ability.mana_cost < self.maxMana * reservePct && ability.mana_cost > 0) {
    score -= stage === 'warmup' ? 22 : 12;
  }

  return score;
}

/** Busca un pilar o edificio cercano para usarlo como cobertura entre el luchador y su rival. */
function findCoverVector(
  self: FighterRuntime,
  enemy: FighterRuntime,
  pillars: ArenaPillarRuntime[],
  coverProps?: Array<{ x: number; z: number; radius: number }>
): { x: number; z: number } | null {
  let bestVec: { x: number; z: number } | null = null;
  let bestDist = 22;
  const edx = self.x - enemy.x;
  const edz = self.z - enemy.z;
  const eLen = Math.max(0.01, Math.hypot(edx, edz));
  const evalCandidate = (x: number, z: number, radius: number) => {
    const dSelf = Math.hypot(x - self.x, z - self.z);
    if (dSelf > bestDist || dSelf < radius + 0.9) return;
    const coverX = x + (edx / eLen) * (radius + 2.0);
    const coverZ = z + (edz / eLen) * (radius + 2.0);
    const cx = coverX - self.x;
    const cz = coverZ - self.z;
    const cLen = Math.hypot(cx, cz);
    if (cLen < 0.7) return;
    bestDist = dSelf;
    bestVec = { x: cx / cLen, z: cz / cLen };
  };
  for (const p of pillars) {
    if (p.destroyed || p.hp <= 0) continue;
    evalCandidate(p.x, p.z, p.radius);
  }
  if (coverProps) {
    for (const o of coverProps) {
      evalCandidate(o.x, o.z, o.radius);
    }
  }
  return bestVec;
}

/** Decide si el luchador con alas/vuelo necesita despegar ahora mismo (en vez de flotar siempre). */
function decideTargetAltitude(
  ctx: AIContext,
  newState: AIStateName,
  incomingThreat: boolean
): number {
  const { self, enemy, distance } = ctx;
  if (!self.definition.flight?.enabled || self.mana <= self.maxMana * 0.14) return 0;

  const now = ctx.battleTime ?? 0;
  const stage = getStage(ctx);
  const maxAlt = self.definition.flight.maxAltitude;
  const safeAlt = (a: number) => Math.max(0, Math.min(maxAlt, a));

  // 1. Perseguir a un rival que está volando
  if (enemy.y > 2.2) {
    self.aiFlightUntil = now + 2.5;
    return safeAlt(Math.max(3.0, enemy.y));
  }

  // 2. Esquivar un rayo / proyectil / peligro o retirarse en apuros (no en Tanteo salvo peligro real)
  if (incomingThreat || enemy.activeBeamId || (stage !== 'tanteo' && newState === 'RETREAT' && self.hp / Math.max(1, self.maxHp) < 0.5)) {
    if ((self.aiFlightCooldown ?? 0) <= now) {
      self.aiFlightUntil = now + 3.6;
      self.aiFlightCooldown = now + 9.0;
    }
    if ((self.aiFlightUntil ?? 0) > now) {
      return safeAlt(3.8);
    }
  }

  // 3. Tomar altura brevemente al lanzar un rayo, meteoro o técnica aérea en En serio / Sin límites
  if (
    (stage === 'escalation' || stage === 'climax') &&
    (self.activeBeamId || (self.animState === 'cast' && distance > 6.5))
  ) {
    self.aiFlightUntil = Math.max(self.aiFlightUntil ?? 0, now + 2.8);
    return safeAlt(4.2);
  }

  // 4. Si ya tiene una ventana de vuelo activa por una necesidad reciente, mantenerla un instante y luego aterrizar
  if ((self.aiFlightUntil ?? 0) > now) {
    return safeAlt(3.4);
  }

  // En cualquier otro momento: ¡aterriza y pelea en el suelo!
  return 0;
}

/** Intenta armar una jugada de varios pasos según la situación y personalidad. */
function maybeStartPlan(ctx: AIContext): void {
  const { self, enemy, distance, rng, pillars, nearbyProp } = ctx;
  const stage = getStage(ctx);
  const now = ctx.battleTime ?? 0;
  const temp = getFighterTemperament(self);
  if (stage === 'tanteo' || self.aiPlan || (self.aiPlanCooldown ?? 0) > now) return;
  if (temp === 'salvaje') return; // un salvaje no arma jugadas, va de frente

  const canUseEnv = stage === 'escalation' || stage === 'climax';
  const hpPct = self.hp / Math.max(1, self.maxHp);
  const enemyHpPct = enemy.hp / Math.max(1, enemy.maxHp);

  // 1. Si hay habilidad de aturdimiento/control lista: "lo aturdo -> me acerco -> remate/contra muro"
  const controlAb = self.definition.abilities.find(
    (ab) =>
      canUseAbilityNow(ab, ctx) &&
      ab.effects.some((e) => e.type === 'stun' || e.type === 'freeze' || e.type === 'time_slow')
  );
  if (controlAb && rng.chance(temp === 'calculador' ? 0.35 : 0.22)) {
    self.aiPlan = {
      kind: 'stun_rush_slam',
      step: 0,
      expiresAt: now + 5.0,
      label: 'Jugada: aturdir y lanzar',
      targetAbilityId: controlAb.id,
    };
    return;
  }

  // 2. Calculador o en desventaja con pilares o edificios intactos: "me cubro -> objeto / contraataque"
  const hasIntactCover =
    Boolean(pillars && pillars.some((p) => !p.destroyed && p.hp > 0)) ||
    Boolean(ctx.coverProps && ctx.coverProps.length > 0);
  if (
    canUseEnv &&
    hasIntactCover &&
    (temp === 'calculador' || hpPct < 0.65) &&
    (nearbyProp || distance > 6) &&
    rng.chance(temp === 'calculador' ? 0.32 : 0.16)
  ) {
    self.aiPlan = {
      kind: 'pillar_corner',
      step: 0,
      expiresAt: now + 5.5,
      label: 'Jugada: cobertura y entorno',
    };
    return;
  }

  // 3. Finta / esperar el error del rival (ideal contra salvajes)
  if ((temp === 'calculador' || temp === 'adaptativo') && distance < 7.5 && rng.chance(0.24)) {
    self.aiPlan = {
      kind: 'bait_counter',
      step: 0,
      expiresAt: now + 3.4,
      label: 'Jugada: trampa y contraataque',
    };
    return;
  }

  // 4. Presión -> remate cuando el rival está bajo de vida en Sin límites
  if (stage === 'climax' && enemyHpPct < 0.36 && rng.chance(0.32)) {
    self.aiPlan = {
      kind: 'pressure_finisher',
      step: 0,
      expiresAt: now + 4.5,
      label: 'Jugada: presión y remate',
    };
  }
}

function updateAIState(ctx: AIContext): AIStateName {
  const { self, enemy, distance, projectiles } = ctx;
  const stage = getStage(ctx);
  const temp = getFighterTemperament(self);
  const hpPct = self.hp / Math.max(1, self.maxHp);
  const enemyHpPct = enemy.hp / Math.max(1, enemy.maxHp);
  const enemyTired =
    enemy.mana / Math.max(1, enemy.maxMana) < 0.28 ||
    enemy.stamina / Math.max(1, enemy.maxStamina) < 0.28;
  const preferred = getPreferredRange(self, stage);

  const incomingThreat = projectiles.some((p) => {
    if (p.ownerIndex === self.index) return false;
    const dx = self.x - p.x;
    const dz = self.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d > 8.5) return false;
    return dx * p.vx + dz * p.vz > 0.2;
  });

  if (incomingThreat) {
    // El salvaje ni esquiva: se lo come o embiste directo
    if (temp === 'salvaje') return 'PRESSURE';
    const dodgeBias = stage === 'climax' || stage === 'escalation' ? 0.64 : 0.50;
    return ctx.rng.chance(dodgeBias) ? 'DODGE' : 'DEFEND';
  }

  // Etapa 1 — Tanteo: se rodean, amagan, se cubren y usan golpes básicos
  if (stage === 'tanteo') {
    if (temp === 'salvaje') {
      return distance > 3.6 ? 'APPROACH' : 'PRESSURE';
    }
    if (distance > preferred + 1.8) return 'APPROACH';
    if (distance < 4.4 && enemy.attackLockRemaining > 0.08 && ctx.rng.chance(0.58)) {
      return 'DEFEND';
    }
    if (distance < 3.6 && ctx.rng.chance(0.28)) return 'RETREAT';
    return ctx.rng.chance(0.68) ? 'PROBE' : 'STRAFE';
  }

  // Salvaje: siempre hacia delante, sin pensar en curarse ni cubrirse
  if (temp === 'salvaje') {
    if (enemyHpPct < 0.28) return 'FINISHER';
    return distance > 3.6 ? 'APPROACH' : 'PRESSURE';
  }

  // Persecución si el rival huye
  if (enemy.flee) {
    return distance > 3.5 ? 'APPROACH' : 'PRESSURE';
  }

  // Cambio táctico activo: entendió que de cerca pierde, toma distancia hacia cobertura
  const now = ctx.battleTime ?? 0;
  if ((self.aiCoverSeekingUntil ?? 0) > now) {
    return distance < 10.5 ? 'RETREAT' : 'RECOVER';
  }

  // Calculador: si el rival aún tiene mucha energía y nosotros no tenemos prisa, aguanta tras cobertura
  if (temp === 'calculador' && !enemyTired && hpPct > 0.35 && stage !== 'climax' && distance > 4.5 && ctx.rng.chance(0.32)) {
    return 'RETREAT';
  }

  if (stage === 'climax' && (enemyHpPct < 0.26 || (temp === 'calculador' && enemyTired && enemyHpPct < 0.45))) {
    return 'FINISHER';
  }

  if (hpPct < 0.30 && temp === 'calculador') {
    return distance < 8 ? 'RETREAT' : 'RECOVER';
  }

  const counterChance = stage === 'warmup' ? 0.44 : stage === 'escalation' ? 0.66 : 0.80;
  if (
    (temp === 'calculador' || temp === 'adaptativo' || stage === 'escalation' || stage === 'climax') &&
    enemy.attackLockRemaining > 0.14 &&
    distance < 6.5 &&
    ctx.rng.chance(counterChance)
  ) {
    return 'COUNTER';
  }

  if (distance > preferred + 2.8) return 'APPROACH';
  if (distance < preferred - 2.6 && self.definition.combat.preferred_distance !== 'close') {
    return 'RETREAT';
  }
  if (temp === 'orgulloso') return 'PRESSURE';
  return ctx.rng.chance(stage === 'climax' ? 0.42 : 0.56) ? 'STRAFE' : 'PRESSURE';
}

export function evaluateCombatAI(ctx: AIContext): AIAction {
  const { self, enemy, distance, arenaRadius, rng } = ctx;
  const stage = getStage(ctx);
  const now = ctx.battleTime ?? 0;
  const temp = getFighterTemperament(self);
  const canUseEnv = stage === 'escalation' || stage === 'climax';
  const hpPct = self.hp / Math.max(1, self.maxHp);

  const incomingThreat = ctx.projectiles.some((p) => {
    if (p.ownerIndex === self.index) return false;
    const dx = self.x - p.x;
    const dz = self.z - p.z;
    const d = Math.hypot(dx, dz);
    return d <= 8.5 && dx * p.vx + dz * p.vz > 0.2;
  });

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
  const targetAltitude = decideTargetAltitude(ctx, newState, incomingThreat);

  // 1. Memoria: contraataque inmediato justo después de esquivar un ataque repetido
  if (self.aiCounterReady && self.aiCounterReady.until > now && self.aiCounterReady.targetIndex === enemy.index) {
    self.aiCounterReady = null;
    if (stage !== 'tanteo') {
      const punish = self.definition.abilities
        .filter((ab) => ab.target !== 'self' && canUseAbilityNow(ab, ctx) && distance <= ab.range)
        .sort((a, b) => (b.damage ?? 0) - (a.damage ?? 0))[0];
      if (punish) {
        self.lastActionLabel = 'Contraataque aprendido';
        return { type: 'use_ability', ability: punish };
      }
    }
    if (distance <= 4.8 && self.attackLockRemaining <= 0) {
      self.lastActionLabel = 'Contraataque aprendido';
      return { type: 'basic_attack' };
    }
    return { type: 'move', moveX: nx, moveZ: nz, targetAltitude };
  }

  // 2. Memoria preventiva: si el rival está casteando un movimiento que ya nos sabemos, esquivar antes
  if (
    temp !== 'salvaje' &&
    enemy.lastAbilityUsed &&
    (enemy.animState === 'cast' || enemy.activeBeamId) &&
    (self.aiMoveMemory?.[enemy.lastAbilityUsed] ?? 0) >= getMemoryAdaptThreshold(self) &&
    self.stamina >= 220 &&
    self.dodgeRemaining <= 0 &&
    rng.chance(temp === 'adaptativo' ? 0.65 : 0.45)
  ) {
    const side = rng.chance(0.5) ? 1 : -1;
    self.lastActionLabel = 'Lectura de ataque';
    return { type: 'dodge', dirX: -nz * side, dirZ: nx * side };
  }

  // 3. Esquiva reactiva ante proyectiles
  if (newState === 'DODGE' && self.stamina >= 250 && self.dodgeRemaining <= 0) {
    const side = rng.chance(0.5) ? 1 : -1;
    return { type: 'dodge', dirX: -nz * side, dirZ: nx * side };
  }

  // 4. Defensa activa ante amenaza, contraataque o cautela en Tanteo
  if ((newState === 'DEFEND' || newState === 'COUNTER') && temp !== 'salvaje' && !self.guarding && self.guardRemaining <= 0) {
    const guardProb =
      (stage === 'tanteo' ? 0.56 : 0.36) + self.definition.combat.defensive_behavior / 200;
    if (rng.chance(Math.min(0.92, guardProb))) {
      return { type: 'guard', duration: newState === 'COUNTER' ? 0.85 : stage === 'tanteo' ? 0.72 : 1.05 };
    }
  }

  // 5. En Tanteo: amagues rápidos (menos el salvaje)
  if (
    stage === 'tanteo' &&
    temp !== 'salvaje' &&
    distance < 5.0 &&
    !self.guarding &&
    self.stamina >= 220 &&
    rng.chance(0.18)
  ) {
    const side = rng.chance(0.5) ? 1 : -1;
    self.lastActionLabel = 'Amague';
    return { type: 'dodge', dirX: -nx * 0.45 - nz * side * 0.85, dirZ: -nz * 0.45 + nx * side * 0.85 };
  }

  // 6. Intenciones (jugadas de varios pasos que pueden completarse o romperse)
  if (self.aiPlan && now > self.aiPlan.expiresAt) {
    self.aiPlan = null;
    self.aiPlanCooldown = now + 4.0;
  }
  maybeStartPlan(ctx);

  if (self.aiPlan) {
    const plan = self.aiPlan;
    self.lastActionLabel = plan.label;

    if (plan.kind === 'stun_rush_slam') {
      if (plan.step === 0) {
        const ab = self.definition.abilities.find((a) => a.id === plan.targetAbilityId);
        if (ab && canUseAbilityNow(ab, ctx)) {
          plan.step = 1;
          plan.expiresAt = now + 3.2;
          return { type: 'use_ability', ability: ab };
        }
        // Si ya no puede lanzarla, falla la jugada
        self.aiPlan = null;
        self.aiPlanCooldown = now + 3.5;
      } else if (plan.step === 1) {
        if (distance <= 4.3) {
          plan.step = 2;
        } else {
          return { type: 'move', moveX: nx, moveZ: nz, targetAltitude };
        }
      }
      if (self.aiPlan && plan.step === 2) {
        // Remate fuerte intentando mandarlo contra pilar/muro
        const heavy = self.definition.abilities
          .filter((a) => a.target !== 'self' && canUseAbilityNow(a, ctx) && distance <= a.range)
          .sort((a, b) => (b.damage ?? 0) - (a.damage ?? 0))[0];
        self.aiPlan = null;
        self.aiPlanCooldown = now + 5.5;
        if (heavy) return { type: 'use_ability', ability: heavy };
        if (self.attackLockRemaining <= 0) return { type: 'basic_attack' };
      }
    } else if (plan.kind === 'bait_counter') {
      if (enemy.attackLockRemaining > 0.08 && distance <= 5.8) {
        // ¡Mordió el anzuelo! (los salvajes caen casi siempre)
        self.aiPlan = null;
        self.aiPlanCooldown = now + 5.0;
        const punish = self.definition.abilities.find(
          (a) => a.target !== 'self' && canUseAbilityNow(a, ctx) && distance <= a.range
        );
        self.lastActionLabel = '¡Trampa perfecta!';
        if (punish) return { type: 'use_ability', ability: punish };
        if (self.attackLockRemaining <= 0) return { type: 'basic_attack' };
      }
      // Espera y rodea invitando al rival a atacar
      if (distance < 5.6 && !self.guarding && rng.chance(0.45)) {
        return { type: 'guard', duration: 0.75 };
      }
      return { type: 'move', moveX: -nz * self.aiStrafeDir, moveZ: nx * self.aiStrafeDir, targetAltitude };
    } else if (plan.kind === 'pillar_corner') {
      const cover = findCoverVector(self, enemy, ctx.pillars ?? [], ctx.coverProps);
      if (plan.step === 0 && cover) {
        plan.step = 1;
        return { type: 'move', moveX: cover.x, moveZ: cover.z, targetAltitude: 0 };
      }
      if (ctx.nearbyProp && (self.throwCooldown ?? 0) <= 0.4) {
        const px = ctx.nearbyProp.x - self.x;
        const pz = ctx.nearbyProp.z - self.z;
        const pLen = Math.hypot(px, pz);
        if (pLen > 1.5 && pLen < 12) {
          return { type: 'move', moveX: px / pLen, moveZ: pz / pLen, targetAltitude: 0 };
        }
      }
      self.aiPlan = null;
      self.aiPlanCooldown = now + 5.0;
    } else if (plan.kind === 'pressure_finisher') {
      if (distance > 5.5 && plan.step === 0) {
        return { type: 'move', moveX: nx, moveZ: nz, targetAltitude };
      }
      const fin = self.definition.abilities
        .filter((a) => a.target !== 'self' && canUseAbilityNow(a, ctx) && distance <= a.range)
        .sort((a, b) => (b.damage ?? 0) - (a.damage ?? 0))[0];
      if (fin) {
        self.aiPlan = null;
        self.aiPlanCooldown = now + 5.0;
        return { type: 'use_ability', ability: fin };
      }
      if (distance <= 4.3 && self.attackLockRemaining <= 0) return { type: 'basic_attack' };
    }
  }

  // 7. Evaluar habilidades permitidas para la etapa actual
  if (stage !== 'tanteo') {
    const scoreThreshold = stage === 'warmup' ? 46 : stage === 'escalation' ? 40 : 34;
    let bestAbility: AbilityDefinition | null = null;
    let bestScore = scoreThreshold;
    for (const ab of self.definition.abilities) {
      const s = scoreAbility(ab, ctx) + rng.range(-6, 6);
      if (s > bestScore) {
        bestScore = s;
        bestAbility = ab;
      }
    }
    if (bestAbility && (bestAbility.target === 'self' || distance <= bestAbility.range)) {
      if (enemy.invisibleRemaining > 0 && bestAbility.target !== 'self' && rng.chance(0.45)) {
        return { type: 'move', moveX: -nz * self.aiStrafeDir, moveZ: nx * self.aiStrafeDir, targetAltitude };
      }
      return { type: 'use_ability', ability: bestAbility };
    }
  }

  // 8. Ataques básicos
  const basicChance =
    temp === 'salvaje' ? 0.68 : stage === 'tanteo' ? 0.60 : stage === 'warmup' ? 0.50 : stage === 'escalation' ? 0.44 : 0.40;
  const meleeReach = stage === 'tanteo' ? 4.5 : 4.1;
  if (distance <= meleeReach && self.attackLockRemaining <= 0 && rng.chance(basicChance)) {
    return { type: 'basic_attack' };
  }

  // 9. Desplazamiento inteligente
  const radialDist = Math.hypot(self.x, self.z);
  let moveX = 0;
  let moveZ = 0;

  if (newState === 'PROBE') {
    const preferred = getPreferredRange(self, stage);
    const pull = THREE_CLAMP((distance - preferred) * 0.38, -0.55, 0.55);
    moveX = -nz * self.aiStrafeDir * 0.90 + nx * pull;
    moveZ = nx * self.aiStrafeDir * 0.90 + nz * pull;
    if (self.attackLockRemaining <= 0 && !self.guarding && rng.chance(0.28)) {
      self.lastActionLabel = distance > 5.0 ? 'Midiendo al rival' : 'Rodeando al rival';
    }
  } else if (newState === 'APPROACH' || newState === 'PRESSURE' || newState === 'FINISHER') {
    moveX = nx;
    moveZ = nz;
    if (distance < 5.5 && temp !== 'salvaje' && rng.chance(0.42)) {
      moveX += -nz * self.aiStrafeDir * 0.44;
      moveZ += nx * self.aiStrafeDir * 0.44;
    }
  } else if (newState === 'RETREAT' || newState === 'RECOVER') {
    moveX = -nx + -nz * self.aiStrafeDir * 0.55;
    moveZ = -nz + nx * self.aiStrafeDir * 0.55;
    const activeCoverShift = (self.aiCoverSeekingUntil ?? 0) > now;
    const hasCoverOption =
      (ctx.pillars && ctx.pillars.length > 0) || (ctx.coverProps && ctx.coverProps.length > 0);
    // Calculador o cambio táctico a cobertura (nunca el salvaje)
    if (
      (activeCoverShift || canUseEnv) &&
      temp !== 'salvaje' &&
      hasCoverOption &&
      (activeCoverShift || temp === 'calculador' || hpPct < 0.72)
    ) {
      const cover = findCoverVector(self, enemy, ctx.pillars ?? [], ctx.coverProps);
      if (cover) {
        moveX = moveX * 0.25 + cover.x * 1.15;
        moveZ = moveZ * 0.25 + cover.z * 1.15;
        if (activeCoverShift) {
          self.lastActionLabel = 'Buscando cobertura';
        }
      }
    }
  } else {
    const preferred = getPreferredRange(self, stage);
    const pull = THREE_CLAMP((distance - preferred) * 0.25, -0.6, 0.6);
    moveX = -nz * self.aiStrafeDir + nx * pull;
    moveZ = nx * self.aiStrafeDir + nz * pull;
  }

  // Uso del entorno (En serio / Sin límites)
  if (
    canUseEnv &&
    temp !== 'salvaje' &&
    ctx.nearbyProp &&
    (self.throwCooldown ?? 0) <= 0.4 &&
    (distance > 6.5 || enemy.animState === 'cast' || enemy.flee)
  ) {
    const px = ctx.nearbyProp.x - self.x;
    const pz = ctx.nearbyProp.z - self.z;
    const pLen = Math.hypot(px, pz);
    if (pLen > 1.8 && pLen < 12) {
      const weight = stage === 'climax' ? 0.65 : 0.48;
      moveX += (px / pLen) * weight;
      moveZ += (pz / pLen) * weight;
    }
  }

  if (radialDist > arenaRadius - 3.8) {
    moveX += (-self.x / Math.max(1, radialDist)) * 0.85;
    moveZ += (-self.z / Math.max(1, radialDist)) * 0.85;
  }

  const mLen = Math.hypot(moveX, moveZ);
  if (mLen > 0.001) {
    moveX /= mLen;
    moveZ /= mLen;
  }

  return { type: 'move', moveX, moveZ, targetAltitude };
}

function THREE_CLAMP(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}
