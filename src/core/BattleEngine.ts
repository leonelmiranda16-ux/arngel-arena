import { abilityUnlocked } from '../types/schema';
import { PROP_STATS, PROP_TUNING, createProps, type PropRuntime } from './Props';
import { resolveAbilityFx } from '../rendering/AbilityFx';
import { BATTLE_STAGES, TACTICS, fleeDirection } from '../ai/Tactics';
import {
  evaluateCombatAI,
  getFighterTemperament,
  getMemoryAdaptThreshold,
  type BattleStage,
} from '../ai/CombatAI';
import {
  computeDamage,
  getEffectiveSpeedMultiplier,
  resolveBattleStats,
} from '../combat/DamageSystem';
import type {
  AbilityDefinition,
  AbilityEffectDefinition,
  ActiveTransformCinematic,
  ArenaDefinition,
  ArenaPillarRuntime,
  BattleDecalRuntime,
  BattleEvent,
  BattleEventKind,
  BattleMode,
  BattlePhase,
  BattleRecord,
  BattleRules,
  BattleSnapshot,
  BeamClashRuntime,
  BeamRuntime,
  CharacterDefinition,
  CharacterStats,
  CommentaryRuntime,
  CraterRuntime,
  DamageType,
  DomainExpansionRuntime,
  FighterMetrics,
  FighterRuntime,
  FinisherCinematicRuntime,
  FinisherKind,
  ImpactFrameRuntime,
  AbilityCalloutRuntime,
  MeteorRuntime,
  ProjectileRuntime,
  RivalryBanterRuntime,
  ScreenCrackRuntime,
  SummonRuntime,
  TransformationStage,
  VFXTrigger,
} from '../types/schema';
import { buildCommentaryLine, resolveRivalryBanter } from './Narrator';
import { RandomGenerator } from './RandomGenerator';

const FIXED_DT = 1 / 60;
const FIGHTER_RADIUS = 0.85;
const GRAVITY = 24;
const INTRO_DURATION = 3.2;

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

function createEmptyMetrics(): FighterMetrics {
  return {
    damageDealt: 0,
    damageTaken: 0,
    transformedDamageDealt: 0,
    maxCombo: 0,
    abilitiesUsed: 0,
    abilitiesMissed: 0,
    dodges: 0,
    blocks: 0,
    transformations: 0,
    strategySwitches: 0,
    abilityBreakdown: {},
    aiDecisionCounts: {},
  };
}

function effectColor(damageType?: DamageType, fallback = '#f59e0b'): string {
  switch (damageType) {
    case 'fire':
      return '#f97316';
    case 'ice':
      return '#38bdf8';
    case 'lightning':
      return '#facc15';
    case 'dark':
      return '#a855f7';
    case 'holy':
      return '#fde047';
    case 'poison':
      return '#34d399';
    case 'arcane':
      return '#818cf8';
    case 'true':
      return '#f43f5e';
    default:
      return fallback;
  }
}

export class BattleEngine {
  private arena: ArenaDefinition;
  private rules: BattleRules;
  private rng: RandomGenerator;
  private phase: BattlePhase = 'PREPARING';
  private time = 0;
  private introTimer = 0;
  private accumulator = 0;
  private eventCounter = 0;
  private vfxCounter = 0;
  private projectileCounter = 0;
  private beamCounter = 0;
  private meteorCounter = 0;
  private craterCounter = 0;
  private decalCounter = 0;
  private summonCounter = 0;
  private statusCounter = 0;
  private hitStopRemaining = 0;
  private slowMoRemaining = 0;
  private koSlowMoRemaining = 0;
  private lastKillInfo: {
    damageType: DamageType;
    isCrit: boolean;
    heavy: boolean;
    dirX: number;
    dirZ: number;
  } | null = null;
  private transformCinematic: ActiveTransformCinematic | null = null;
  private transformBurstPending: { fighterIndex: number; stageNumber: number; stage: TransformationStage } | null = null;
  private pendingImprovise: { timer: number; transformerName: string; rivalIndex: number } | null = null;
  private intensityPhase: BattleStage = 'tanteo';
  private domainExpansion: DomainExpansionRuntime | null = null;
  private domainCooldown = 0;
  private finisherCinematic: FinisherCinematicRuntime | null = null;
  private abilityCallout: AbilityCalloutRuntime | null = null;
  private impactFrame: ImpactFrameRuntime | null = null;
  private screenCrack: ScreenCrackRuntime | null = null;
  private commentary: CommentaryRuntime | null = null;
  private rivalryBanter: RivalryBanterRuntime | null = null;
  private calloutCounter = 0;
  private impactCounter = 0;
  private crackCounter = 0;
  private commentaryCounter = 0;
  private baseStatsList: CharacterStats[];
  private teamMode: BattleMode;
  private survivalWave?: number;
  private winnerIndex: number | 'draw' | null = null;
  private winnerTeam: number | 'draw' | null = null;
  private victoryReason = '';
  private fighters: FighterRuntime[];
  private projectiles: ProjectileRuntime[] = [];
  private beams: BeamRuntime[] = [];
  private beamClash: BeamClashRuntime | null = null;
  private meteors: MeteorRuntime[] = [];
  private craters: CraterRuntime[] = [];
  private decals: BattleDecalRuntime[] = [];
  private summons: SummonRuntime[] = [];
  private pillars: ArenaPillarRuntime[] = [];
  private props: PropRuntime[] = [];
  private events: BattleEvent[] = [];
  private pendingVfx: VFXTrigger[] = [];
  private paused = false;
  private speedMultiplier = 1;
  private onEvent?: (event: BattleEvent) => void;
  private onVfx?: (vfx: VFXTrigger) => void;
  private onFinish?: (record: BattleRecord) => void;
  private finishedEmitted = false;

  constructor(
    charA: CharacterDefinition,
    charB: CharacterDefinition,
    arena: ArenaDefinition,
    rules: BattleRules,
    callbacks?: {
      onEvent?: (event: BattleEvent) => void;
      onVfx?: (vfx: VFXTrigger) => void;
      onFinish?: (record: BattleRecord) => void;
    },
    extraTeamFighters?: [CharacterDefinition, CharacterDefinition] | CharacterDefinition[]
  ) {
    this.arena = arena;
    const requestedMode: BattleMode =
      rules.teamMode ?? (extraTeamFighters && extraTeamFighters.length > 0 ? '2v2' : '1v1');
    this.teamMode = requestedMode;
    this.survivalWave = requestedMode === 'survival' ? (rules.survivalWave ?? 1) : undefined;
    this.rules = { ...rules, teamMode: this.teamMode };
    this.rng = new RandomGenerator(rules.seed);
    this.onEvent = callbacks?.onEvent;
    this.onVfx = callbacks?.onVfx;
    this.onFinish = callbacks?.onFinish;
    this.pillars = this.createPillars(arena);
    this.props = createProps(arena, this.pillars);

    const extras = extraTeamFighters ?? [];
    const half = arena.spawnDistance * 0.52;

    if (this.teamMode === 'ffa') {
      const f2 = extras[0] ?? charA;
      const f3 = extras[1] ?? charB;
      const ringR = Math.min(arena.radius * 0.58, arena.spawnDistance * 0.58);
      this.fighters = [
        this.createFighter(charA, 0, 0, -ringR, 0),
        this.createFighter(charB, 1, 1, ringR, 0),
        this.createFighter(f2, 2, 2, 0, -ringR),
        this.createFighter(f3, 3, 3, 0, ringR),
      ];
      for (const f of this.fighters) {
        f.facing = Math.atan2(-f.x, -f.z);
      }
    } else if (this.teamMode === 'boss_raid') {
      const ally2 = extras[0] ?? charB;
      const ally3 = extras[1] ?? charB;
      const boss = this.createFighter(charA, 0, 0, -half * 0.9, 0);
      boss.isBoss = true;
      boss.bossPhase = 1;
      boss.bossMaxPhases = 3;
      boss.maxHp = Math.round(boss.maxHp * 3.2);
      boss.hp = boss.maxHp;
      boss.stats = {
        ...boss.stats,
        strength: Math.round(boss.stats.strength * 1.18),
        intelligence: Math.round(boss.stats.intelligence * 1.18),
        defense: Math.round(boss.stats.defense * 1.12),
      };
      this.fighters = [
        boss,
        this.createFighter(charB, 1, 1, half * 0.95, 0),
        this.createFighter(ally2, 2, 1, half * 0.72, -3.4),
        this.createFighter(ally3, 3, 1, half * 0.72, 3.4),
      ];
    } else if (this.teamMode === '2v2' && extras.length >= 2) {
      this.fighters = [
        this.createFighter(charA, 0, 0, -half, -2.6),
        this.createFighter(charB, 1, 1, half, -2.6),
        this.createFighter(extras[0], 2, 0, -half, 2.6),
        this.createFighter(extras[1], 3, 1, half, 2.6),
      ];
    } else {
      const p0 = this.createFighter(charA, 0, 0, -arena.spawnDistance * 0.5, 0);
      if (this.teamMode === 'survival' && rules.startingHpRatio !== undefined) {
        const ratio = Math.max(0.15, Math.min(1, rules.startingHpRatio));
        p0.hp = Math.max(1, Math.round(p0.maxHp * ratio));
      }
      this.fighters = [
        p0,
        this.createFighter(charB, 1, 1, arena.spawnDistance * 0.5, 0),
      ];
    }

    this.baseStatsList = this.fighters.map((f) => ({ ...f.stats }));
    this.rivalryBanter =
      this.teamMode === 'boss_raid'
        ? {
            title: 'Incursión de Jefe',
            lineA: '¡Insensatos! Ninguno saldrá vivo de esta arena.',
            lineB: '¡Todos juntos podremos derribarlo!',
            isIconic: true,
          }
        : this.teamMode === 'ffa'
        ? {
            title: 'Todos contra Todos',
            lineA: 'Solo uno quedará en pie al final.',
            lineB: '¡Que comience el caos total!',
            isIconic: false,
          }
        : resolveRivalryBanter(charA, charB);

    this.phase = 'INTRO';
    this.introTimer = INTRO_DURATION;
    this.intensityPhase = this.rules.warmupEnabled === false ? 'climax' : 'tanteo';
    this.emitEvent('phase', undefined, `Arena preparada: ${arena.name}`);
    const matchLabel =
      this.teamMode === 'ffa'
        ? `${this.fighters.map((f) => f.definition.name).join(' vs ')}`
        : this.teamMode === 'boss_raid'
        ? `JEFE ${charA.name} vs ${this.fighters.slice(1).map((f) => f.definition.name).join(', ')}`
        : this.teamMode === '2v2' && extras.length >= 2
        ? `${charA.name} y ${extras[0].name} vs ${charB.name} y ${extras[1].name}`
        : this.teamMode === 'survival'
        ? `Supervivencia · Oleada ${this.survivalWave}: ${charA.name} vs ${charB.name}`
        : `${charA.name} vs ${charB.name}`;
    this.emitEvent('phase', undefined, `${matchLabel} · Semilla ${rules.seed}`);
  }

  public getGroundHeightAt(x: number, z: number): number {
    let depression = 0;
    for (const c of this.craters) {
      const d = Math.hypot(x - c.x, z - c.z);
      if (d < c.radius) {
        const t = d / Math.max(0.1, c.radius);
        const bowl = (1 - t * t) * Math.min(1.1, c.radius * 0.22);
        depression += bowl;
      }
    }
    return -Math.min(1.1, depression);
  }

  private getEnemies(f: FighterRuntime, includeFallen = false): FighterRuntime[] {
    return this.fighters.filter((other) => other.team !== f.team && (includeFallen || other.hp > 0));
  }

  private getNearestEnemy(f: FighterRuntime): FighterRuntime | null {
    const alive = this.getEnemies(f, false);
    if (alive.length === 0) {
      const any = this.getEnemies(f, true);
      return any[0] ?? null;
    }
    let best = alive[0];
    let bestD = this.dist3D(f, best);
    for (let i = 1; i < alive.length; i++) {
      const d = this.dist3D(f, alive[i]);
      if (d < bestD) {
        bestD = d;
        best = alive[i];
      }
    }
    return best;
  }

  private getLivingTeam(team: number): FighterRuntime[] {
    return this.fighters.filter((f) => f.team === team && f.hp > 0);
  }

  private getLivingTeams(): number[] {
    const set = new Set<number>();
    for (const f of this.fighters) {
      if (f.hp > 0) set.add(f.team);
    }
    return Array.from(set);
  }

  private triggerScreenCrack(x: number, y: number, color: string, intensity = 1, duration = 1.65): void {
    this.screenCrack = {
      id: ++this.crackCounter,
      x: Math.max(15, Math.min(85, x)),
      y: Math.max(15, Math.min(85, y)),
      color,
      intensity: Math.max(0.4, Math.min(1.4, intensity)),
      remaining: duration,
      duration,
    };
  }

  private pushCommentary(
    kind: BattleEventKind,
    context: Parameters<typeof buildCommentaryLine>[1]
  ): void {
    const line = buildCommentaryLine(kind, { ...context, variant: this.commentaryCounter });
    if (!line) return;
    if (this.commentary && this.commentary.remaining > 0.55 && line.priority < this.commentary.priority) {
      return;
    }
    const dur = line.priority >= 4 ? 3.2 : 2.5;
    this.commentary = {
      id: ++this.commentaryCounter,
      text: line.text,
      voiceText: line.voiceText,
      priority: line.priority,
      remaining: dur,
      duration: dur,
    };
  }

  private triggerImpactFrame(color: string, invert: boolean, style: ImpactFrameRuntime['style'], duration = 0.14): void {
    this.impactFrame = {
      id: ++this.impactCounter,
      color,
      invert,
      style,
      remaining: duration,
      duration,
    };
  }

  private triggerAbilityCallout(fighter: FighterRuntime, abilityName: string, color: string, duration = 1.55): void {
    this.abilityCallout = {
      id: ++this.calloutCounter,
      fighterIndex: fighter.index,
      fighterName: fighter.definition.name,
      abilityName,
      color,
      remaining: duration,
      duration,
    };
  }

  private tryOpenDomain(fighter: FighterRuntime, domainName: string, color: string, secondaryColor?: string, force = false): void {
    if (this.domainExpansion || this.domainCooldown > 0) return;
    if (!force && this.intensityPhase !== 'climax') return;
    this.domainExpansion = {
      ownerIndex: fighter.index,
      name: domainName,
      color,
      secondaryColor: secondaryColor ?? '#0f172a',
      remaining: 7.5,
      duration: 7.5,
      x: fighter.x,
      z: fighter.z,
    };
    this.domainCooldown = 14;
    this.slowMoRemaining = Math.max(this.slowMoRemaining, 0.75);
    this.hitStopRemaining = Math.max(this.hitStopRemaining, 0.08);
    this.triggerImpactFrame(color, true, 'speedlines', 0.22);
    this.triggerAbilityCallout(fighter, `DOMINIO: ${domainName}`, color, 2.2);
    this.emitVfx({ kind: 'domain_open', x: fighter.x, y: fighter.y + 1.2, z: fighter.z, color, radius: this.arena.radius });
    this.emitEvent('domain', fighter.index, `¡${fighter.definition.name} despliega su dominio: ${domainName.toUpperCase()}!`, {
      worldX: fighter.x, worldY: fighter.y + 3.2, worldZ: fighter.z,
    });
    this.pushCommentary('domain', { actorName: fighter.definition.name, abilityName: domainName });
  }

  private createPillars(arena: ArenaDefinition): ArenaPillarRuntime[] {
    const list: ArenaPillarRuntime[] = [];
    const ringRadius = arena.radius * 0.72;
    for (let i = 0; i < arena.pillarCount; i++) {
      const angle = (i / arena.pillarCount) * Math.PI * 2 + Math.PI / 6;
      list.push({
        id: i,
        x: Math.cos(angle) * ringRadius,
        z: Math.sin(angle) * ringRadius,
        radius: 1.05,
        height: 4.8,
        hp: 2200,
        maxHp: 2200,
        destroyed: false,
      });
    }
    return list;
  }

  private createFighter(
    def: CharacterDefinition,
    index: number,
    team: number,
    xPos: number,
    zPos = 0
  ): FighterRuntime {
    const stats = resolveBattleStats(def.stats, this.rules.mode === 'balanced');
    // Todos arrancan en el suelo: los que vuelan despegan solo cuando lo necesitan
    const initialHover = 0;
    return {
      index,
      team,
      definition: def,
      x: xPos,
      y: initialHover,
      z: zPos,
      vx: 0,
      vy: 0,
      vz: 0,
      moveDirX: 0,
      moveDirZ: 0,
      grounded: true,
      isFlying: false,
      targetAltitude: 0,
      launched: false,
      facing: Math.atan2(-xPos, -zPos),
      hp: stats.health,
      maxHp: stats.health,
      mana: stats.mana,
      maxMana: Math.max(1, stats.mana),
      stamina: stats.stamina,
      maxStamina: Math.max(1, stats.stamina),
      shield: 0,
      stats,
      cooldowns: {},
      statuses: [],
      transformed: false,
      transformRemaining: 0,
      transformStage: 0,
      transformStageName: '',
      activeForm: null,
      triggeredStageIds: [],
      battleDamageLevel: 0,
      rage: 0,
      detachedParts: [],
      deathStyle: 'none',
      invulnerableRemaining: 0,
      invisibleRemaining: 0,
      guarding: false,
      guardRemaining: 0,
      dodgeRemaining: 0,
      stunnedRemaining: 0,
      hitstunRemaining: 0,
      animState: 'idle',
      animTimer: 0,
      animDuration: 0.35,
      attackLockRemaining: 0,
      activeBeamId: null,
      aiState: this.rules.warmupEnabled === false ? 'APPROACH' : 'PROBE',
      aiDecisionTimer: index * 0.08,
      aiStrafeDir: index % 2 === 0 ? 1 : -1,
      aiThreatMemory: {},
      aiReadiness: this.rules.warmupEnabled === false ? 1 : 0,
      aiReadinessAnnounced: this.rules.warmupEnabled === false,
      aiExchanges: 0,
      aiMoveMemory: {},
      aiMoveMemoryAnnounced: [],
      aiPlan: null,
      aiPlanCooldown: 0,
      aiCounterReady: null,
      aiFlightUntil: 0,
      aiFlightCooldown: 0,
      comboCount: 0,
      comboTimer: 0,
      lastMeleeSwingTime: -10,
      lastAbilityUsed: null,
      lastActionLabel: 'Midiendo al rival',
      metrics: createEmptyMetrics(),
    };
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public setSpeed(mult: number): void {
    this.speedMultiplier = Math.max(0.25, Math.min(8, mult));
  }

  public getSpeed(): number {
    return this.speedMultiplier;
  }

  public startImmediately(): void {
    if (this.phase === 'INTRO') {
      this.introTimer = 0;
      this.phase = 'FIGHTING';
      this.emitEvent('phase', undefined, '¡Comienza el combate!');
    }
  }

  public drainVfx(): VFXTrigger[] {
    if (this.pendingVfx.length === 0) return [];
    const copy = this.pendingVfx;
    this.pendingVfx = [];
    return copy;
  }

  public update(realDt: number): void {
    if (this.paused) return;
    if (this.phase === 'FINISHED') {
      if (this.koSlowMoRemaining > 0) {
        this.koSlowMoRemaining = Math.max(0, this.koSlowMoRemaining - realDt);
      }
      if (this.impactFrame) {
        this.impactFrame.remaining -= realDt;
        if (this.impactFrame.remaining <= 0) this.impactFrame = null;
      }
      if (this.finisherCinematic) {
        this.finisherCinematic.remaining -= realDt;
        if (this.finisherCinematic.remaining <= 0) this.finisherCinematic = null;
      }
      if (this.screenCrack) {
        this.screenCrack.remaining -= realDt;
        if (this.screenCrack.remaining <= 0) this.screenCrack = null;
      }
      if (this.commentary) {
        this.commentary.remaining -= realDt;
        if (this.commentary.remaining <= 0) this.commentary = null;
      }
      return;
    }
    // Micro-pausa dramática de impacto (hit-stop)
    if (this.hitStopRemaining > 0) {
      this.hitStopRemaining = Math.max(0, this.hitStopRemaining - realDt);
      return;
    }
    const slowFactor = this.slowMoRemaining > 0 ? 0.42 : 1.0;
    if (this.slowMoRemaining > 0) {
      this.slowMoRemaining = Math.max(0, this.slowMoRemaining - realDt);
    }
    const clamped = Math.min(0.1, realDt) * this.speedMultiplier * slowFactor;
    this.accumulator += clamped;
    let guard = 0;
    while (this.accumulator >= FIXED_DT && guard < 16) {
      this.step(FIXED_DT);
      this.accumulator -= FIXED_DT;
      guard++;
    }
  }

  /** Ejecuta una batalla completa sin renderizado (torneos y pruebas deterministas). */
  public runToCompletion(maxSeconds = 240): BattleRecord {
    this.startImmediately();
    const maxSteps = Math.floor(maxSeconds / FIXED_DT);
    for (let i = 0; i < maxSteps && this.phase !== 'FINISHED'; i++) {
      this.step(FIXED_DT);
    }
    if (this.phase !== 'FINISHED') {
      this.resolveTimeLimitWinner();
    }
    return this.buildRecord();
  }

  private bumpReadiness(f: FighterRuntime, amount: number): void {
    if (this.rules.warmupEnabled === false) {
      f.aiReadiness = 1;
      return;
    }
    const next = Math.min(1, (f.aiReadiness ?? 0) + amount);
    f.aiReadiness = next;
    if (!f.aiReadinessAnnounced && next >= 0.56 && f.hp > 0) {
      f.aiReadinessAnnounced = true;
      this.emitEvent('status', f.index, `¡${f.definition.name} deja de contenerse y empieza a pelear en serio!`);
    }
  }

  private findNearbyUsableProp(f: FighterRuntime): { x: number; z: number } | null {
    if ((f.throwCooldown ?? 0) > 0.6 || f.grab) return null;
    let best: { x: number; z: number } | null = null;
    let bestDist = PROP_TUNING.reach + 3;
    for (const o of this.props) {
      if (o.state !== 'idle') continue;
      const s = PROP_STATS[o.kind];
      if (f.stats.strength < s.minStrength) continue;
      const d = Math.hypot(o.x - f.x, o.z - f.z);
      if (d < bestDist) {
        bestDist = d;
        best = { x: o.x, z: o.z };
      }
    }
    return best;
  }

  private getPowerUnlockPct(): number {
    if (this.intensityPhase === 'climax') return 100;
    const living = this.fighters.filter((f) => f.hp > 0);
    const minHpPct =
      living.length > 0 ? Math.min(...living.map((f) => f.hp / Math.max(1, f.maxHp))) : 1;

    if (this.intensityPhase === 'tanteo') {
      const byTime = this.time / BATTLE_STAGES.warmup.time;
      const byHp = (1 - minHpPct) / (1 - BATTLE_STAGES.warmup.hpRatio);
      return Math.round(Math.max(0, Math.min(24, Math.max(byTime, byHp) * 24)));
    }
    if (this.intensityPhase === 'warmup') {
      const byTime = (this.time - BATTLE_STAGES.warmup.time) / (BATTLE_STAGES.escalation.time - BATTLE_STAGES.warmup.time);
      const byHp = (BATTLE_STAGES.warmup.hpRatio - minHpPct) / (BATTLE_STAGES.warmup.hpRatio - BATTLE_STAGES.escalation.hpRatio);
      return Math.round(25 + Math.max(0, Math.min(1, Math.max(byTime, byHp))) * 29);
    }
    // escalation ("En serio")
    const byTime = (this.time - BATTLE_STAGES.escalation.time) / (BATTLE_STAGES.climax.time - BATTLE_STAGES.escalation.time);
    const byHp = (BATTLE_STAGES.escalation.hpRatio - minHpPct) / (BATTLE_STAGES.escalation.hpRatio - BATTLE_STAGES.climax.hpRatio);
    return Math.round(55 + Math.max(0, Math.min(1, Math.max(byTime, byHp))) * 39);
  }

  public updateLiveRules(patch: { dismemberChance?: number; warmupEnabled?: boolean }): void {
    if (patch.dismemberChance !== undefined) {
      this.rules.dismemberChance = Math.max(0, Math.min(100, patch.dismemberChance));
    }
    if (patch.warmupEnabled !== undefined) {
      this.rules.warmupEnabled = patch.warmupEnabled;
      if (!patch.warmupEnabled) {
        this.intensityPhase = 'climax';
        for (const f of this.fighters) {
          f.aiReadiness = 1;
          f.aiReadinessAnnounced = true;
        }
      }
    }
  }

  private updateCombatPacing(): void {
    if (this.rules.warmupEnabled === false) {
      this.intensityPhase = 'climax';
      for (const f of this.fighters) f.aiReadiness = 1;
      return;
    }
    const living = this.fighters.filter((f) => f.hp > 0);
    const anyTransformed = living.some((f) => f.transformed);

    // Cada luchador se va soltando de a poco según su personalidad y lo que pasa en la pelea
    for (const f of living) {
      const profile = f.definition.ai_profile;
      const baseRate =
        profile === 'berserker'
          ? 0.022
          : profile === 'aggressive'
          ? 0.018
          : profile === 'tactical' || profile === 'defensive'
          ? 0.012
          : 0.015;
      const hpLoss = 1 - f.hp / Math.max(1, f.maxHp);
      const situationBoost =
        hpLoss * 0.022 +
        (anyTransformed && !f.transformed ? 0.018 : 0) +
        (f.transformed ? 0.022 : 0);
      this.bumpReadiness(f, (baseRate + situationBoost) * FIXED_DT);
    }

    const minHpPct =
      living.length > 0
        ? Math.min(...living.map((f) => f.hp / Math.max(1, f.maxHp)))
        : 1;

    if (this.intensityPhase === 'tanteo') {
      if (this.time >= BATTLE_STAGES.warmup.time || minHpPct <= BATTLE_STAGES.warmup.hpRatio) {
        this.intensityPhase = 'warmup';
        for (const f of living) f.aiReadiness = Math.max(f.aiReadiness ?? 0, 0.36);
        this.emitEvent('phase', undefined, '¡Se calientan! Poderes normales y primeras transformaciones.');
      }
    }
    if (this.intensityPhase === 'warmup') {
      if (this.time >= BATTLE_STAGES.escalation.time || minHpPct <= BATTLE_STAGES.escalation.hpRatio) {
        this.intensityPhase = 'escalation';
        for (const f of living) f.aiReadiness = Math.max(f.aiReadiness ?? 0, 0.65);
        this.emitEvent('phase', undefined, '¡En serio! Ataques fuertes y uso del entorno.');
      }
    }
    if (this.intensityPhase === 'escalation') {
      if (this.time >= BATTLE_STAGES.climax.time || minHpPct <= BATTLE_STAGES.climax.hpRatio) {
        this.intensityPhase = 'climax';
        for (const f of living) f.aiReadiness = 1;
        this.emitEvent('phase', undefined, '¡Sin límites! Definitivas desbloqueadas.');
      }
    }
  }

  public getSnapshot(): BattleSnapshot {
    const countdownValue = this.phase === 'INTRO' ? Math.max(0, Math.ceil(this.introTimer)) : 0;
    return {
      phase: this.phase,
      time: this.time,
      countdownValue,
      teamMode: this.teamMode,
      survivalWave: this.survivalWave,
      intensityPhase: this.intensityPhase,
      powerUnlockPct: this.getPowerUnlockPct(),
      winnerIndex: this.winnerIndex,
      winnerTeam: this.winnerTeam,
      victoryReason: this.victoryReason,
      seed: this.rules.seed,
      arena: this.arena,
      rules: this.rules,
      fighters: this.fighters,
      projectiles: this.projectiles,
      beams: this.beams,
      beamClash: this.beamClash,
      meteors: this.meteors,
      craters: this.craters,
      decals: this.decals,
      transformCinematic: this.transformCinematic,
      domainExpansion: this.domainExpansion,
      finisherCinematic: this.finisherCinematic,
      abilityCallout: this.abilityCallout,
      impactFrame: this.impactFrame,
      screenCrack: this.screenCrack,
      commentary: this.commentary,
      rivalryBanter: this.rivalryBanter,
      summons: this.summons,
      pillars: this.pillars,
      props: this.props,
      hitStopActive: this.hitStopRemaining > 0,
      slowMoActive: this.slowMoRemaining > 0,
      koSlowMoActive: this.koSlowMoRemaining > 0,
      recentEvents: this.events.slice(-40),
      totalEvents: this.events.length,
    };
  }

  public buildRecord(): BattleRecord {
    const teamA = this.fighters.filter((f) => f.team === 0);
    const teamB = this.fighters.filter((f) => f.team === 1);
    const a = teamA[0];
    const b = teamB[0];
    const sumMetrics = (group: FighterRuntime[]): FighterMetrics => {
      const base = createEmptyMetrics();
      for (const f of group) {
        base.damageDealt += f.metrics.damageDealt;
        base.damageTaken += f.metrics.damageTaken;
        base.transformedDamageDealt = (base.transformedDamageDealt ?? 0) + (f.metrics.transformedDamageDealt ?? 0);
        base.maxCombo = Math.max(base.maxCombo ?? 0, f.metrics.maxCombo ?? 0);
        base.abilitiesUsed += f.metrics.abilitiesUsed;
        base.abilitiesMissed += f.metrics.abilitiesMissed;
        base.dodges += f.metrics.dodges;
        base.blocks += f.metrics.blocks;
        base.transformations += f.metrics.transformations;
        base.strategySwitches += f.metrics.strategySwitches;
        for (const [k, v] of Object.entries(f.metrics.abilityBreakdown)) {
          base.abilityBreakdown[k] = (base.abilityBreakdown[k] ?? 0) + v;
        }
      }
      return base;
    };

    const teamAName = teamA.map((f) => f.definition.name).join(' & ');
    const teamBName = teamB.map((f) => f.definition.name).join(' & ');
    const winningFighter =
      this.winnerIndex !== 'draw' && this.winnerIndex !== null
        ? this.fighters[this.winnerIndex]
        : null;
    const winnerId =
      this.winnerTeam === 'draw' || this.winnerTeam === null
        ? 'draw'
        : this.teamMode === '2v2'
        ? this.winnerTeam === 0
          ? teamA[0].definition.id
          : teamB[0].definition.id
        : winningFighter
        ? winningFighter.definition.id
        : 'draw';
    const winnerName =
      this.winnerTeam === 'draw' || this.winnerTeam === null
        ? 'Empate'
        : this.teamMode === '2v2'
        ? `Equipo ${this.winnerTeam === 0 ? teamAName : teamBName}`
        : this.teamMode === 'boss_raid'
        ? this.winnerTeam === 0
          ? `JEFE ${teamA[0].definition.name}`
          : 'Escuadrón de Héroes'
        : winningFighter
        ? winningFighter.definition.name
        : 'Empate';
    return {
      id: `match_${Date.now()}_${this.rules.seed}_${this.rng.next().toString(36).slice(2, 6)}`,
      timestamp: Date.now(),
      teamMode: this.teamMode,
      teamAIds: teamA.map((f) => f.definition.id),
      teamBIds: teamB.map((f) => f.definition.id),
      fighterIds: [a.definition.id, b.definition.id],
      fighterNames: [teamAName, teamBName],
      arenaId: this.arena.id,
      arenaName: this.arena.name,
      winnerId,
      winnerName,
      victoryReason: this.victoryReason || 'KO',
      duration: Math.round(this.time * 10) / 10,
      seed: this.rules.seed,
      ruleMode: this.rules.mode,
      finalHp: [
        Math.round(teamA.reduce((s, f) => s + f.hp, 0)),
        Math.round(teamB.reduce((s, f) => s + f.hp, 0)),
      ],
      maxHp: [
        Math.round(teamA.reduce((s, f) => s + f.maxHp, 0)),
        Math.round(teamB.reduce((s, f) => s + f.maxHp, 0)),
      ],
      metrics: [
        JSON.parse(JSON.stringify(sumMetrics(teamA))),
        JSON.parse(JSON.stringify(sumMetrics(teamB))),
      ],
      keyEvents: this.events.slice(-30),
    };
  }

  private emitEvent(
    kind: BattleEventKind,
    actorIndex: number | undefined,
    message: string,
    extra?: Partial<BattleEvent>
  ): void {
    const ev: BattleEvent = {
      id: ++this.eventCounter,
      time: Math.round(this.time * 10) / 10,
      kind,
      actorIndex,
      message,
      ...extra,
    };
    this.events.push(ev);
    if (this.events.length > 260) {
      this.events.shift();
    }
    this.onEvent?.(ev);
  }

  private emitVfx(trigger: Omit<VFXTrigger, 'id'>): void {
    const item: VFXTrigger = { id: ++this.vfxCounter, ...trigger };
    this.pendingVfx.push(item);
    this.onVfx?.(item);
  }

  /**
   * Emite el VFX declarado en "visual.effect" y, además, los VFX automáticos
   * que corresponden a cada animación del sistema extendido (velocidad, clones,
   * tornados, aplausos sónicos, etc.).
   */
  private emitAbilityVfx(self: FighterRuntime, enemy: FighterRuntime, ability: AbilityDefinition, color: string): void {
    const anim = ability.visual?.animation ?? 'slash';
    const effect = ability.visual?.effect;
    this.emitVfx({
      kind: 'ability_fx',
      x: self.x, y: self.y, z: self.z,
      targetX: ability.target === 'self' ? self.x : enemy.x,
      targetY: ability.target === 'self' ? self.y : enemy.y,
      targetZ: ability.target === 'self' ? self.z : enemy.z,
      color,
      radius: ability.radius ?? 3.5,
      abilityFx: resolveAbilityFx(ability, (self.activeForm?.weapon ?? self.definition.visual?.weapon)),
    });
    const dx = enemy.x - self.x;
    const dz = enemy.z - self.z;
    const len = Math.max(0.01, Math.hypot(dx, dz));
    const nx = dx / len;
    const nz = dz / len;

    // 1) Efecto visual explícito del JSON
    if (effect && effect !== 'none') {
      const targetsEnemy =
        effect === 'sky_lightning' ||
        effect === 'clone_flurry' ||
        effect === 'time_distortion' ||
        effect === 'black_hole' ||
        effect === 'energy_geyser' ||
        effect === 'frost_nova' ||
        effect === 'flame_burst' ||
        effect === 'arcane_sigil';
      this.emitVfx({
        kind: effect,
        x: targetsEnemy ? enemy.x : self.x,
        y: self.y,
        z: targetsEnemy ? enemy.z : self.z,
        targetX: enemy.x,
        targetY: enemy.y,
        targetZ: enemy.z,
        dirX: nx,
        dirZ: nz,
        color,
        radius:
          effect === 'speed_lines'
          ? 2.4
          : effect === 'sonic_ring' || effect === 'tornado' || effect === 'shockwave_dome' || effect === 'frost_nova'
          ? (ability.radius ?? ability.range * 0.4)
          : effect === 'time_distortion'
          ? (ability.radius ?? 3.5)
          : effect === 'lightning_nova' || effect === 'sky_lightning' || effect === 'flame_burst'
          ? (ability.radius ?? Math.max(4.5, ability.range * 0.25))
          : effect === 'speed_storm' || effect === 'blade_cyclone' || effect === 'black_hole'
          ? (ability.radius ?? 5.5)
          : effect === 'energy_geyser'
          ? (ability.radius ?? 2.5)
          : effect === 'arcane_sigil'
          ? (ability.radius ?? 3.2)
          : effect === 'solar_flare'
          ? (ability.radius ?? 9)
          : 1.6,
      });
      return; // el efecto explícito sustituye a los automáticos
    }

    // 2) VFX automáticos por animación extendida
    switch (anim) {
      case 'sprint':
      case 'dash': {
        this.emitVfx({ kind: 'speed_lines', x: self.x, y: self.y, z: self.z, dirX: nx, dirZ: nz, color, radius: 2.4 });
        this.emitVfx({
          kind: 'speed_clones',
          x: self.x,
          y: self.y,
          z: self.z,
          targetX: self.x + nx * Math.min(7, len),
          targetZ: self.z + nz * Math.min(7, len),
          color,
        });
        break;
      }
      case 'flurry': {
        this.emitVfx({ kind: 'clone_flurry', x: self.x, y: self.y, z: self.z, targetX: enemy.x, targetY: enemy.y, targetZ: enemy.z, color, radius: 2.6 });
        break;
      }
      case 'uppercut': {
        this.emitVfx({ kind: 'speed_lines', x: enemy.x, y: enemy.y, z: enemy.z, dirX: nx, dirZ: nz, color, radius: 1.4 });
        this.emitVfx({ kind: 'dust_plume', x: enemy.x, y: 0.2, z: enemy.z, color: this.arena.groundColor, radius: 2.4 });
        break;
      }
      case 'kick': {
        this.emitVfx({ kind: 'slash_arc', x: enemy.x, y: enemy.y + 1.0, z: enemy.z, dirX: nx, dirZ: nz, color, radius: 2.0 });
        break;
      }
      case 'vibrate': {
        this.emitVfx({ kind: 'electric_aura', x: self.x, y: self.y, z: self.z, color, radius: 1.6 });
        this.emitVfx({ kind: 'afterimage', x: self.x, y: self.y, z: self.z, color });
        break;
      }
      case 'spin': {
        this.emitVfx({ kind: 'tornado', x: self.x, y: self.y, z: self.z, color, radius: 2.8 });
        break;
      }
      case 'dive': {
        this.emitVfx({ kind: 'shockwave', x: enemy.x, y: Math.max(0.25, enemy.y + 0.15), z: enemy.z, color, radius: 5.5 });
        this.emitVfx({ kind: 'dust_plume', x: enemy.x, y: 0.2, z: enemy.z, color: this.arena.groundColor, radius: 3.2 });
        break;
      }
      case 'clap': {
        this.emitVfx({ kind: 'sonic_ring', x: self.x, y: self.y, z: self.z, color, radius: ability.radius ?? 8 });
        break;
      }
      case 'flyer': {
        this.emitVfx({ kind: 'speed_tunnel', x: self.x, y: self.y, z: self.z, dirX: nx, dirZ: nz, color });
        this.emitVfx({ kind: 'wind_gust', x: self.x, y: self.y, z: self.z, dirX: nx, dirZ: nz, color });
        break;
      }
      // Motor Gráfico 2.0: VFX automáticos de las animaciones nuevas
      case 'cross_punch': {
        this.emitVfx({ kind: 'shockwave_dome', x: enemy.x, y: enemy.y, z: enemy.z, color, radius: 2.6 });
        this.emitVfx({ kind: 'speed_lines', x: self.x, y: self.y, z: self.z, dirX: nx, dirZ: nz, color, radius: 2.0 });
        break;
      }
      case 'hammer_fist': {
        this.emitVfx({ kind: 'shockwave_dome', x: enemy.x, y: Math.max(0.25, enemy.y + 0.1), z: enemy.z, color, radius: 3.6 });
        this.emitVfx({ kind: 'dust_plume', x: enemy.x, y: 0.2, z: enemy.z, color: this.arena.groundColor, radius: 3.0 });
        break;
      }
      case 'flying_knee': {
        this.emitVfx({ kind: 'speed_lines', x: self.x, y: self.y, z: self.z, dirX: nx, dirZ: nz, color, radius: 2.2 });
        this.emitVfx({
          kind: 'speed_clones',
          x: self.x,
          y: self.y,
          z: self.z,
          targetX: enemy.x,
          targetZ: enemy.z,
          color,
        });
        break;
      }
      case 'axe_kick': {
        this.emitVfx({ kind: 'slash_arc', x: enemy.x, y: enemy.y + 1.1, z: enemy.z, dirX: nx, dirZ: nz, color, radius: 2.2 });
        this.emitVfx({ kind: 'dust_plume', x: enemy.x, y: 0.2, z: enemy.z, color: this.arena.groundColor, radius: 2.2 });
        break;
      }
      case 'rapid_kicks': {
        this.emitVfx({ kind: 'speed_lines', x: enemy.x, y: enemy.y, z: enemy.z, dirX: nx, dirZ: nz, color, radius: 1.8 });
        this.emitVfx({ kind: 'clone_flurry', x: self.x, y: self.y, z: self.z, targetX: enemy.x, targetY: enemy.y, targetZ: enemy.z, color, radius: 2.4 });
        break;
      }
      case 'backflip': {
        this.emitVfx({ kind: 'afterimage', x: self.x, y: self.y, z: self.z, color });
        break;
      }
      case 'slide': {
        this.emitVfx({ kind: 'dust_plume', x: self.x + nx * 1.2, y: 0.2, z: self.z + nz * 1.2, color: this.arena.groundColor, radius: 2.6 });
        break;
      }
      case 'super_pose': {
        this.emitVfx({ kind: 'burst', x: self.x, y: self.y + 0.9, z: self.z, color, radius: 2.2 });
        this.emitVfx({ kind: 'sonic_ring', x: self.x, y: 0.3, z: self.z, color, radius: 4.2 });
        break;
      }
      case 'energy_push': {
        this.emitVfx({ kind: 'speed_tunnel', x: self.x, y: self.y, z: self.z, dirX: nx, dirZ: nz, color });
        this.emitVfx({ kind: 'wind_gust', x: self.x, y: self.y, z: self.z, dirX: nx, dirZ: nz, color });
        break;
      }
      case 'warp_strike': {
        this.emitVfx({ kind: 'teleport', x: self.x, y: self.y, z: self.z, color });
        this.emitVfx({ kind: 'teleport', x: enemy.x, y: enemy.y, z: enemy.z, color });
        this.emitVfx({ kind: 'slash_arc', x: enemy.x, y: enemy.y + 1.0, z: enemy.z, dirX: nx, dirZ: nz, color, radius: 2.4 });
        break;
      }
      case 'charge': {
        if (ability.damageType === 'lightning') {
          this.emitVfx({ kind: 'electric_aura', x: self.x, y: self.y, z: self.z, color, radius: 1.8 });
        } else {
          this.emitVfx({ kind: 'burst', x: self.x, y: self.y + 1.2, z: self.z, color, radius: 1.8 });
        }
        break;
      }
      default:
        break;
    }

    // 3) Semántica de efectos -> VFX automáticos
    if (ability.effects.some((e) => e.type === 'time_slow')) {
      this.emitVfx({ kind: 'time_distortion', x: enemy.x, y: enemy.y, z: enemy.z, color, radius: ability.radius ?? 3.5 });
    }
    if (ability.effects.some((e) => e.type === 'invisibility') && anim !== 'vibrate') {
      this.emitVfx({ kind: 'afterimage', x: self.x, y: self.y, z: self.z, color });
    }
    if (ability.damageType === 'lightning' && (ability.category === 'projectile' || ability.category === 'ranged')) {
      this.emitVfx({ kind: 'lightning_orb', x: self.x + nx * 1.2, y: self.y + 1.35, z: self.z + nz * 1.2, color, radius: 1.4 });
    }
  }

  private emitElementalVfx(
    damageType: DamageType | undefined,
    x: number,
    y: number,
    z: number,
    color: string,
    radius = 2.6,
    originX?: number,
    originY?: number,
    originZ?: number
  ): void {
    switch (damageType) {
      case 'fire':
        this.emitVfx({ kind: 'fire_vortex', x, y: Math.max(0.2, y), z, color, radius });
        break;
      case 'ice':
        this.emitVfx({ kind: 'ice_spikes', x, y: 0.05, z, color, radius });
        break;
      case 'lightning':
        this.emitVfx({
          kind: 'lightning_arc',
          x: originX ?? x + this.rng.range(-1.5, 1.5),
          y: originY ?? Math.max(12, y + 11),
          z: originZ ?? z + this.rng.range(-1.5, 1.5),
          targetX: x,
          targetY: Math.max(0.6, y + 0.9),
          targetZ: z,
          color,
          radius,
        });
        break;
      case 'dark':
      case 'arcane':
        this.emitVfx({ kind: 'void_implosion', x, y: Math.max(0.8, y + 0.6), z, color, radius });
        break;
      case 'holy':
        this.emitVfx({ kind: 'holy_lance', x, y: 0.1, z, color, radius });
        break;
      case 'poison':
        this.emitVfx({ kind: 'poison_cloud', x, y: Math.max(0.4, y + 0.4), z, color, radius });
        break;
      default:
        break;
    }
  }

  private addCrater(x: number, z: number, radius: number, color: string): void {
    const crater: CraterRuntime = {
      id: ++this.craterCounter,
      x,
      z,
      radius: Math.min(7.5, Math.max(1.8, radius)),
      color,
      intensity: 1,
    };
    this.craters.push(crater);
    if (this.craters.length > 14) {
      this.craters.shift();
    }
    this.emitVfx({ kind: 'crater', x, y: 0.05, z, color, radius: crater.radius });
    this.addDecal('crack', x, z, crater.radius * 1.35, color, 0.78);
  }

  private addDecal(
    kind: BattleDecalRuntime['kind'],
    x: number,
    z: number,
    radius: number,
    color: string,
    opacity: number
  ): void {
    const r = Math.hypot(x, z);
    const maxR = this.arena.radius - 1.2;
    const cx = r > maxR ? (x / r) * maxR : x;
    const cz = r > maxR ? (z / r) * maxR : z;
    this.decals.push({
      id: ++this.decalCounter,
      kind,
      x: cx,
      z: cz,
      radius: Math.max(0.7, Math.min(6.2, radius)),
      rotation: this.rng.range(0, Math.PI * 2),
      color,
      opacity,
    });
    if (this.decals.length > 42) {
      this.decals.shift();
    }
  }

  private activateTransformationStage(f: FighterRuntime, stage: TransformationStage, stageNumber: number): void {
    if (f.triggeredStageIds.includes(stage.id)) return;
    f.triggeredStageIds.push(stage.id);
    f.transformStage = stageNumber;
    f.transformStageName = stage.name;
    f.activeForm = stage;
    f.transformed = true;
    f.transformRemaining = stage.duration && stage.duration > 0 ? stage.duration : 999;
    f.invulnerableRemaining = Math.max(f.invulnerableRemaining, 1.8);
    f.stunnedRemaining = 0;
    f.hitstunRemaining = 0;
    f.metrics.transformations += 1;

    // Escalar estadísticas desde las base para evitar acumulación errónea
    const base = this.baseStatsList[f.index];
    f.stats = {
      ...base,
      strength: Math.round(base.strength * stage.powerMultiplier),
      intelligence: Math.round(base.intelligence * stage.powerMultiplier),
      speed: Math.round(base.speed * stage.speedMultiplier),
      agility: Math.round(base.agility * stage.speedMultiplier),
      defense: Math.round(base.defense * stage.defenseMultiplier),
    };

    if (stage.healPercent && stage.healPercent > 0) {
      const healVal = Math.round(f.maxHp * stage.healPercent);
      f.hp = Math.min(f.maxHp, f.hp + healVal);
      this.emitEvent('heal', f.index, `${f.definition.name} libera energía vital (+${healVal} PV).`, {
        value: healVal, worldX: f.x, worldY: f.y + 2.6, worldZ: f.z,
      });
    }
    f.mana = Math.min(f.maxMana, f.mana + f.maxMana * 0.35);
    f.stamina = Math.min(f.maxStamina, f.stamina + f.maxStamina * 0.45);
    f.rage = Math.min(100, f.rage + 30);

    // Impulso breve hacia arriba durante la cinemática de transformación (luego aterriza si no necesita seguir volando)
    if (f.definition.flight?.enabled || stage.addWings) {
      f.vy = Math.max(f.vy, 7.5);
      f.grounded = false;
      f.isFlying = true;
      f.aiFlightUntil = this.time + 3.2;
      f.targetAltitude = Math.min(f.definition.flight?.maxAltitude ?? 5, 2.6);
    }

    // Acto 1 (carga): acumulación de energía y onda contenida antes de la explosión del Acto 2
    this.emitVfx({ kind: 'shockwave', x: f.x, y: Math.max(0.3, f.y + 0.3), z: f.z, color: stage.auraColor, radius: 5.5 });
    this.emitVfx({ kind: 'dust_plume', x: f.x, y: 0.25, z: f.z, color: this.arena.groundColor, radius: 3.4 });

    f.animState = 'transform';
    f.animTimer = 2.6;
    f.animDuration = 2.6;
    f.attackLockRemaining = 2.1;
    f.invulnerableRemaining = Math.max(f.invulnerableRemaining, 2.5);
    f.lastActionLabel = stage.name;

    this.transformCinematic = {
      fighterIndex: f.index,
      name: stage.name,
      color: stage.auraColor,
      stage: stageNumber,
      remaining: 2.6,
      duration: 2.6,
      act: 'charge',
    };
    this.transformBurstPending = { fighterIndex: f.index, stageNumber, stage };
    this.hitStopRemaining = Math.max(this.hitStopRemaining, 0.06);
    this.slowMoRemaining = Math.max(this.slowMoRemaining, 0.55);

    this.emitEvent('transform', f.index, `¡${f.definition.name} concentra poder para despertar ${stage.name.toUpperCase()}!`, {
      worldX: f.x, worldY: f.y + 3.0, worldZ: f.z,
    });
    this.pushCommentary('transform', { actorName: f.definition.name, stage: stageNumber });
  }

  private fireTransformBurst(): void {
    const pending = this.transformBurstPending;
    if (!pending) return;
    this.transformBurstPending = null;
    const f = this.fighters[pending.fighterIndex];
    if (!f) return;
    const { stage, stageNumber } = pending;

    let scheduledImprovise = false;
    for (const enemy of this.getEnemies(f)) {
      const dx = enemy.x - f.x;
      const dz = enemy.z - f.z;
      const dist = Math.max(0.01, Math.hypot(dx, dz));
      if (dist < 15) {
        enemy.vx += (dx / dist) * 21;
        enemy.vz += (dz / dist) * 21;
        enemy.vy = Math.max(enemy.vy, 9.2);
        enemy.grounded = false;
        enemy.launched = true;
      }
      // La transformación rompe las reglas previas: lo aprendido y el plan actual ya no sirven
      const hadReadOrPlan =
        Boolean(enemy.aiPlan) ||
        Object.keys(enemy.aiMoveMemory ?? {}).length > 0 ||
        (enemy.aiCoverSeekingUntil ?? 0) > this.time;
      enemy.aiMoveMemory = {};
      enemy.aiMoveMemoryAnnounced = [];
      enemy.aiPlan = null;
      enemy.aiPlanCooldown = this.time + 2.5;
      enemy.aiCoverSeekingUntil = 0;
      enemy.aiCloseLossScore = 0;
      enemy.metrics.strategySwitches += 1;
      enemy.lastActionLabel = 'Improvisando...';
      if (!scheduledImprovise && enemy.hp > 0 && (hadReadOrPlan || stageNumber === 1)) {
        scheduledImprovise = true;
        this.pendingImprovise = {
          timer: 1.9,
          transformerName: f.definition.name,
          rivalIndex: enemy.index,
        };
      }
    }

    this.addCrater(f.x, f.z, 4.8 + stageNumber * 1.1, stage.auraColor);
    this.damagePillarsInRadius(f.x, f.z, 10.5, 1750 * stageNumber);
    this.emitVfx({ kind: 'transform_pillar', x: f.x, y: 0, z: f.z, color: stage.auraColor, radius: 5.8 + stageNumber });
    this.emitVfx({ kind: 'evolution_burst', x: f.x, y: Math.max(0.8, f.y + 1.1), z: f.z, color: stage.auraColor, secondaryColor: stage.accentColor ?? '#ffffff', radius: 6.8 + stageNumber });
    this.emitVfx({ kind: 'rubble_burst', x: f.x, y: 0.4, z: f.z, color: this.arena.groundColor, radius: 6.8 });
    this.emitVfx({ kind: 'dust_plume', x: f.x, y: 0.3, z: f.z, color: this.arena.groundColor, radius: 6.2 + stageNumber * 0.8 });
    this.emitVfx({ kind: 'shockwave', x: f.x, y: Math.max(0.3, f.y + 0.3), z: f.z, color: stage.auraColor, radius: 11.5 });
    this.triggerImpactFrame(stage.auraColor, stageNumber >= 2, 'speedlines', stageNumber >= 2 ? 0.26 : 0.16);
    if (stageNumber >= 2) {
      this.triggerScreenCrack(50, 50, stage.auraColor, 1.05, 1.8);
      this.tryOpenDomain(f, stage.name, stage.auraColor, stage.secondaryColor ?? stage.accentColor, true);
    }
    this.hitStopRemaining = Math.max(this.hitStopRemaining, 0.085);
    this.slowMoRemaining = Math.max(this.slowMoRemaining, 0.85);
  }

  private checkAutoTransformations(f: FighterRuntime): void {
    if (f.hp <= 0 || this.transformCinematic) return;
    const stages = f.definition.transformations;
    if (!stages || stages.length === 0) return;
    const hpPct = f.hp / Math.max(1, f.maxHp);
    // Tanteo: sin transformaciones
    if (this.intensityPhase === 'tanteo') return;
    // Se calientan: solo la primera transformación
    if (this.intensityPhase === 'warmup' && f.transformStage >= 1) return;
    // Orgulloso: se guarda la transformación hasta que lo humillan
    if (getFighterTemperament(f) === 'orgulloso') {
      const enemyTransformed = this.fighters.some((o) => o.team !== f.team && o.hp > 0 && o.transformed);
      const comboHumiliated = f.aiLastComboHitAt !== undefined && this.time - f.aiLastComboHitAt < 6;
      const humiliated = hpPct < 0.48 || enemyTransformed || comboHumiliated || f.rage >= 72;
      if (!humiliated) return;
    }
    const ordered = stages
      .map((stage, idx) => ({ stage, num: idx + 1 }))
      .sort((a, b) => b.stage.hpThreshold - a.stage.hpThreshold);
    for (const entry of ordered) {
      if (hpPct <= entry.stage.hpThreshold && !f.triggeredStageIds.includes(entry.stage.id)) {
        // Primero intenta alejarse; si ya está lejos o no pudo escapar, se transforma
        const foe = this.getNearestEnemy(f);
        const near = foe && this.dist3D(f, foe) < TACTICS.transformDistance;
        if (near && f.transformFleeStageId !== entry.stage.id) {
          f.transformFleeStageId = entry.stage.id;
          this.startFlee(f, 'transform', TACTICS.transformMaxTime, 'toma distancia para transformarse');
          this.pushCommentary('status', { actorName: f.definition.name, tactic: 'transform' });
        } else if (!near || f.flee?.reason !== 'transform') {
          f.flee = null;
          this.activateTransformationStage(f, entry.stage, entry.num);
        }
        break;
      }
    }
  }

  private startFlee(f: FighterRuntime, reason: 'transform' | 'heal', time: number, text: string): void {
    f.flee = { reason, remaining: time };
    f.guarding = false;
    f.guardRemaining = 0;
    f.lastActionLabel = 'Retirada';
    this.emitEvent('status', f.index, `${f.definition.name} ${text}.`);
  }

  private readyHealAbility(f: FighterRuntime): AbilityDefinition | undefined {
    return f.definition.abilities.find(
      (a) =>
        abilityUnlocked(f, a) &&
        a.target === 'self' &&
        a.effects.some((e) => e.type === 'heal' || e.type === 'regeneration') &&
        !a.effects.some((e) => e.type === 'transformation') &&
        (f.cooldowns[a.id] ?? 0) <= 0 &&
        f.mana >= a.mana_cost &&
        f.stamina >= (a.stamina_cost ?? 0)
    );
  }

  /** Devuelve true mientras el luchador está huyendo (no ataca). */
  private updateFlee(f: FighterRuntime, enemy: FighterRuntime, dt: number): boolean {
    f.healFleeCooldown = Math.max(0, (f.healFleeCooldown ?? 0) - dt);
    const dist = this.dist3D(f, enemy);

    if (!f.flee) {
      const temp = getFighterTemperament(f);
      const hpRatio = f.hp / Math.max(1, f.maxHp);
      // El salvaje nunca huye; el orgulloso solo cede al borde de caer
      if (temp === 'salvaje') return false;
      const healThreshold = temp === 'orgulloso' ? 0.22 : TACTICS.healHpRatio;
      const hurt = hpRatio < healThreshold;
      const canRecover = !f.breathUsed || !!this.readyHealAbility(f);
      if (!hurt || !canRecover || f.healFleeCooldown > 0) return false;
      f.healFleeCooldown = TACTICS.healCooldown;
      this.startFlee(f, 'heal', TACTICS.healMaxTime, 'se retira para curarse');
      this.pushCommentary('status', { actorName: f.definition.name, tactic: 'heal' });
    }

    const flee = f.flee!;
    flee.remaining -= dt;
    const goal = flee.reason === 'heal' ? TACTICS.healDistance : TACTICS.transformDistance;
    if (dist >= goal || flee.remaining <= 0) {
      if (flee.reason === 'heal') {
        f.flee = null;
        const heal = this.readyHealAbility(f);
        if (heal) {
          this.castAbility(f, enemy, heal);
        } else if (!f.breathUsed && dist >= goal) {
          f.breathUsed = true;
          this.pushStatus(f, 'regeneration', 'Tomando aliento', TACTICS.breathSeconds, f.maxHp * TACTICS.breathPerSecond, '#34d399', 'breath');
          f.attackLockRemaining = 1.2; // se detiene a respirar: el rival puede aprovecharlo
          this.pushCommentary('status', { actorName: f.definition.name, tactic: 'breath' });
          this.emitEvent('status', f.index, `${f.definition.name} toma aliento y recupera fuerzas.`);
        }
      }
      // Si es por transformación, checkAutoTransformations la activa en el siguiente paso
      else f.flee = null;
      return false;
    }

    const dir = fleeDirection(f, enemy, this.arena.radius);
    f.moveDirX = dir.x;
    f.moveDirZ = dir.z;
    f.aiState = 'RETREAT';
    return true;
  }

  private checkBossPhase(f: FighterRuntime): void {
    if (!f.isBoss || f.hp <= 0) return;
    const pct = f.hp / Math.max(1, f.maxHp);
    const current = f.bossPhase ?? 1;
    let nextPhase = current;
    if (pct <= 0.33 && current < 3) nextPhase = 3;
    else if (pct <= 0.66 && current < 2) nextPhase = 2;
    if (nextPhase === current) return;

    f.bossPhase = nextPhase;
    const col = f.activeForm?.auraColor ?? f.definition.visual?.auraColor ?? '#ef4444';
    for (const hero of this.getEnemies(f)) {
      const dx = hero.x - f.x;
      const dz = hero.z - f.z;
      const dist = Math.max(0.01, Math.hypot(dx, dz));
      hero.vx += (dx / dist) * 18;
      hero.vz += (dz / dist) * 18;
      hero.vy = Math.max(hero.vy, 8.5);
      hero.grounded = false;
      hero.launched = true;
    }
    this.addCrater(f.x, f.z, 5.2 + nextPhase * 0.8, col);
    this.damagePillarsInRadius(f.x, f.z, 10, 1800);
    this.emitVfx({ kind: 'evolution_burst', x: f.x, y: f.y + 1.5, z: f.z, color: col, radius: 8.5 });
    this.emitVfx({ kind: 'shockwave', x: f.x, y: 0.4, z: f.z, color: col, radius: 13 });
    this.triggerImpactFrame(col, true, 'speedlines', 0.24);
    this.triggerScreenCrack(50, 42, col, 1.15, 1.8);
    this.slowMoRemaining = Math.max(this.slowMoRemaining, 0.85);
    this.emitEvent('boss_phase', f.index, `¡${f.definition.name} desata su Fase ${nextPhase} de Jefe!`, {
      worldX: f.x, worldY: f.y + 3.8, worldZ: f.z,
    });
    this.pushCommentary('boss_phase', { actorName: f.definition.name, bossPhase: nextPhase });
  }

  private step(dt: number): void {
    if (this.phase === 'INTRO') {
      this.introTimer -= dt;
      for (const f of this.fighters) {
        const foe = this.getNearestEnemy(f);
        if (foe) this.faceOpponent(f, foe, 1);
      }
      if (this.introTimer <= 0) {
        this.phase = 'FIGHTING';
        this.emitEvent('phase', undefined, '¡Comienza el combate!');
      }
      return;
    }

    if (this.phase !== 'FIGHTING') return;

    this.time += dt;
    this.domainCooldown = Math.max(0, this.domainCooldown - dt);
    this.updateCombatPacing();

    if (this.transformCinematic) {
      this.transformCinematic.remaining -= dt;
      const elapsedCin = this.transformCinematic.duration - this.transformCinematic.remaining;
      const prevAct = this.transformCinematic.act;
      const nextAct: ActiveTransformCinematic['act'] =
        elapsedCin < 0.85 ? 'charge' : elapsedCin < 1.55 ? 'burst' : 'reveal';
      this.transformCinematic.act = nextAct;
      if (prevAct === 'charge' && nextAct !== 'charge') {
        this.fireTransformBurst();
      }
      if (this.transformCinematic.remaining <= 0) {
        if (this.transformBurstPending) this.fireTransformBurst();
        this.transformCinematic = null;
      }
    }
    if (this.domainExpansion) {
      this.domainExpansion.remaining -= dt;
      if (this.domainExpansion.remaining <= 0) {
        this.domainExpansion = null;
      }
    }
    if (this.abilityCallout) {
      this.abilityCallout.remaining -= dt;
      if (this.abilityCallout.remaining <= 0) {
        this.abilityCallout = null;
      }
    }
    if (this.impactFrame) {
      this.impactFrame.remaining -= dt;
      if (this.impactFrame.remaining <= 0) {
        this.impactFrame = null;
      }
    }
    if (this.finisherCinematic) {
      this.finisherCinematic.remaining -= dt;
      if (this.finisherCinematic.remaining <= 0) {
        this.finisherCinematic = null;
      }
    }
    if (this.screenCrack) {
      this.screenCrack.remaining -= dt;
      if (this.screenCrack.remaining <= 0) {
        this.screenCrack = null;
      }
    }
    if (this.commentary) {
      this.commentary.remaining -= dt;
      if (this.commentary.remaining <= 0) {
        this.commentary = null;
      }
    }
    if (this.pendingImprovise) {
      this.pendingImprovise.timer -= dt;
      if (this.pendingImprovise.timer <= 0) {
        const info = this.pendingImprovise;
        this.pendingImprovise = null;
        const rival = this.fighters[info.rivalIndex];
        if (rival && rival.hp > 0) {
          rival.lastActionLabel = '¡Improvisando!';
          this.emitEvent(
            'ai_shift',
            rival.index,
            `¡Todo cambió! Lo que le servía a ${rival.definition.name} contra ${info.transformerName} ya no funciona: ¡tiene que improvisar!`,
            {
              worldX: rival.x,
              worldY: rival.y + 2.6,
              worldZ: rival.z,
              badge: '¡IMPROVISAR!',
            }
          );
          this.pushCommentary('status', {
            actorName: info.transformerName,
            targetName: rival.definition.name,
            tactic: 'improvise',
          });
        }
      }
    }

    // 1. Temporizadores, regeneración, daño visual y estados
    for (const f of this.fighters) {
      this.updateFighterTimersAndStatuses(f, dt);
      f.aiCloseLossScore = (f.aiCloseLossScore ?? 0) * Math.exp(-0.08 * dt);
      f.battleDamageLevel = Math.max(0, Math.min(1, 1 - f.hp / Math.max(1, f.maxHp)));
      this.checkAutoTransformations(f);
      this.checkBossPhase(f);
    }

    // 2. Evaluar IA independiente de cada luchador con movimiento continuo fluido
    for (const f of this.fighters) {
      if (f.hp <= 0) continue;
      if (f.stunnedRemaining > 0 || f.hitstunRemaining > 0 || f.activeBeamId) {
        f.moveDirX = 0;
        f.moveDirZ = 0;
        continue;
      }
      // Durante el Acto 1 (carga) de una transformación anime, los rivales contienen la guardia
      if (
        this.transformCinematic &&
        this.transformCinematic.act === 'charge' &&
        f.index !== this.transformCinematic.fighterIndex
      ) {
        const hero = this.fighters[this.transformCinematic.fighterIndex];
        if (hero) this.faceOpponent(f, hero, dt);
        f.moveDirX = 0;
        f.moveDirZ = 0;
        f.guarding = true;
        f.animState = 'guard';
        continue;
      }
      const enemy = this.getNearestEnemy(f);
      if (!enemy) continue;
      this.faceOpponent(f, enemy, dt);

      f.chasing = !!enemy.flee && !f.flee;
      const fleeing = f.attackLockRemaining <= 0 && !f.grab && this.updateFlee(f, enemy, dt);
      const grabbing = !fleeing && this.updateGrab(f, enemy, dt);
      f.aiDecisionTimer -= dt;
      if (!fleeing && !grabbing && f.aiDecisionTimer <= 0 && f.attackLockRemaining <= 0) {
        const dist = this.dist3D(f, enemy);
        const coverProps = this.props
          .filter(
            (o) =>
              o.state === 'idle' &&
              (o.kind === 'building' || o.kind === 'house' || o.kind === 'statue' || o.kind === 'rock')
          )
          .map((o) => ({ x: o.x, z: o.z, radius: o.radius }));
        const action = evaluateCombatAI({
          self: f,
          enemy,
          distance: dist,
          arenaRadius: this.arena.radius,
          projectiles: this.projectiles,
          pillars: this.pillars,
          coverProps,
          nearbyProp: this.findNearbyUsableProp(f),
          rng: this.rng,
          intensityPhase: this.intensityPhase,
          readiness: f.aiReadiness ?? 0,
          battleTime: this.time,
        });
        this.executeAIAction(f, enemy, action);
        const baseDecisionRate = 0.22 - (f.definition.combat.combat_intelligence / 100) * 0.08;
        const rateScale =
          this.intensityPhase === 'tanteo'
            ? 1.25
            : this.intensityPhase === 'warmup'
            ? 1.08
            : this.intensityPhase === 'escalation'
            ? 0.96
            : 0.90;
        f.aiDecisionTimer = Math.max(0.1, baseDecisionRate * rateScale);
      }

      // Aceleración continua suave hacia la dirección decidida por la IA
      if (f.attackLockRemaining <= 0 && !f.guarding && f.dodgeRemaining <= 0 && !f.launched) {
        const mag = Math.hypot(f.moveDirX, f.moveDirZ);
        if (mag > 0.05) {
          const rhythmPace =
            this.intensityPhase === 'tanteo'
              ? TACTICS.probePace
              : this.intensityPhase === 'warmup'
              ? TACTICS.warmupPace
              : this.intensityPhase === 'escalation'
              ? TACTICS.escalationPace
              : TACTICS.climaxPace;
          const pace = f.flee ? TACTICS.fleeSpeed : enemy.flee ? TACTICS.chaseSpeed : rhythmPace;
          const speed = this.getMoveSpeed(f) * pace;
          const targetVx = (f.moveDirX / Math.max(1, mag)) * speed;
          const targetVz = (f.moveDirZ / Math.max(1, mag)) * speed;
          const accel = 1 - Math.exp(-8.5 * dt);
          f.vx += (targetVx - f.vx) * accel;
          f.vz += (targetVz - f.vz) * accel;
        }
      }
    }

    // 3. Física 3D: gravedad, vuelo, colisión contra suelo/cráteres, pilares y muros
    this.updatePhysics(dt);
    this.updateProps(dt);

    // 4. Proyectiles 3D
    this.updateProjectiles(dt);

    // 5. Rayos sostenidos y choques de energía (Beam Clash)
    this.updateBeamsAndClash(dt);

    // 6. Meteoros colosales cayendo desde el cielo
    this.updateMeteors(dt);

    // 7. Invocaciones autónomas
    this.updateSummons(dt);

    // 8. Peligros ambientales de la arena
    this.updateArenaHazards(dt);

    // 9. Comprobar condiciones de victoria (soporta 1v1, 2v2, FFA, Boss Raid y Supervivencia)
    const aliveTeams = this.getLivingTeams();
    if (aliveTeams.length <= 1) {
      this.finishByKO();
    } else if (this.rules.timeLimit > 0 && this.time >= this.rules.timeLimit) {
      this.resolveTimeLimitWinner();
    }
  }

  private dist3D(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }): number {
    return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  }

  private faceOpponent(self: FighterRuntime, enemy: FighterRuntime, dt = 1): void {
    const dx = enemy.x - self.x;
    const dz = enemy.z - self.z;
    const targetAngle = Math.atan2(dx, dz);
    if (dt >= 0.9) {
      self.facing = targetAngle;
    } else {
      self.facing = lerpAngle(self.facing, targetAngle, 1 - Math.exp(-11 * dt));
    }
  }

  private getMoveSpeed(f: FighterRuntime): number {
    const base = 4.6 + f.stats.speed / 245;
    return base * getEffectiveSpeedMultiplier(f);
  }

  private updateFighterTimersAndStatuses(f: FighterRuntime, dt: number): void {
    for (const key of Object.keys(f.cooldowns)) {
      if (f.cooldowns[key] > 0) {
        f.cooldowns[key] = Math.max(0, f.cooldowns[key] - dt);
      }
    }

    f.mana = Math.min(f.maxMana, f.mana + (f.stats.intelligence * 0.1 + 28) * dt);
    f.stamina = Math.min(f.maxStamina, f.stamina + (f.stats.agility * 0.14 + 180) * dt);

    f.attackLockRemaining = Math.max(0, f.attackLockRemaining - dt);
    f.hitstunRemaining = Math.max(0, f.hitstunRemaining - dt);
    f.stunnedRemaining = Math.max(0, f.stunnedRemaining - dt);
    f.dodgeRemaining = Math.max(0, f.dodgeRemaining - dt);
    f.invulnerableRemaining = Math.max(0, f.invulnerableRemaining - dt);
    f.invisibleRemaining = Math.max(0, f.invisibleRemaining - dt);
    f.guardRemaining = Math.max(0, f.guardRemaining - dt);
    if (f.guardRemaining <= 0) f.guarding = false;

    if (f.comboTimer > 0) {
      f.comboTimer = Math.max(0, f.comboTimer - dt);
      if (f.comboTimer === 0) f.comboCount = 0;
    }

    if (f.transformed && !f.activeForm) {
      f.transformRemaining -= dt;
      if (f.transformRemaining <= 0) {
        f.transformed = false;
        f.transformStage = 0;
        f.transformStageName = '';
        this.emitEvent('status', f.index, `${f.definition.name} vuelve a su forma normal.`);
      }
    } else if (f.transformed && f.activeForm && f.activeForm.duration && f.activeForm.duration > 0) {
      f.transformRemaining -= dt;
      if (f.transformRemaining <= 0) {
        f.transformed = false;
        f.activeForm = null;
        f.transformStage = 0;
        f.transformStageName = '';
        f.stats = { ...this.baseStatsList[f.index] };
        this.emitEvent('status', f.index, `${f.definition.name} vuelve a su forma normal.`);
      }
    }

    const remainingStatuses = [];
    for (const s of f.statuses) {
      s.remaining -= dt;
      if (s.type === 'burn' || s.type === 'poison') {
        const tickDmg = s.value * dt;
        const mitigated = Math.max(1, tickDmg * (s.type === 'poison' ? 1 : 0.92));
        if (f.invulnerableRemaining <= 0) {
          if (f.shield > 0) {
            const abs = Math.min(f.shield, mitigated);
            f.shield -= abs;
            f.hp = Math.max(0, f.hp - (mitigated - abs));
          } else {
            f.hp = Math.max(0, f.hp - mitigated);
          }
          f.metrics.damageTaken += mitigated;
          const credit = this.getNearestEnemy(f);
          if (credit) credit.metrics.damageDealt += mitigated;
        }
      } else if (s.type === 'regeneration') {
        f.hp = Math.min(f.maxHp, f.hp + s.value * dt);
      }

      if (s.remaining > 0) remainingStatuses.push(s);
      else if (s.type === 'shield') f.shield = 0;
    }
    f.statuses = remainingStatuses;

    if (f.animTimer > 0) {
      f.animTimer = Math.max(0, f.animTimer - dt);
    } else if (f.hp <= 0) {
      f.animState = 'ko';
    } else if (f.activeBeamId) {
      f.animState = 'shoot';
    } else if (f.guarding) {
      f.animState = 'guard';
    } else if (f.dodgeRemaining > 0) {
      f.animState = 'dodge';
    } else if (Math.hypot(f.vx, f.vz) > 1.2) {
      f.animState = 'run';
    } else {
      f.animState = 'idle';
    }

    if (this.rng.chance(dt * 0.45)) {
      f.aiStrafeDir *= -1;
    }
  }

  private executeAIAction(
    self: FighterRuntime,
    enemy: FighterRuntime,
    action: ReturnType<typeof evaluateCombatAI>
  ): void {
    switch (action.type) {
      case 'use_ability': {
        const wasTrap = self.lastActionLabel === '¡Trampa perfecta!';
        if (wasTrap) {
          this.emitEvent('ai_shift', self.index, `¡${enemy.definition.name} cayó en la trampa de ${self.definition.name}!`, {
            worldX: enemy.x,
            worldY: enemy.y + 2.5,
            worldZ: enemy.z,
            badge: '¡TRAMPA!',
          });
          this.pushCommentary('status', {
            actorName: self.definition.name,
            targetName: enemy.definition.name,
            tactic: 'bait_trap',
          });
        }
        // Si el rival está escondido tras cobertura, el ataque intenta demoler su refugio
        if ((enemy.aiCoverSeekingUntil ?? 0) > this.time && this.intensityPhase !== 'tanteo') {
          this.damagePillarsInRadius(enemy.x, enemy.z, 9.5, Math.max(950, (action.ability.damage ?? 900) * 1.15), self.index);
        }
        this.castAbility(self, enemy, action.ability);
        break;
      }
      case 'basic_attack': {
        const wasTrap = self.lastActionLabel === '¡Trampa perfecta!';
        if (wasTrap) {
          this.emitEvent('ai_shift', self.index, `¡${enemy.definition.name} cayó en la trampa de ${self.definition.name}!`, {
            worldX: enemy.x,
            worldY: enemy.y + 2.5,
            worldZ: enemy.z,
            badge: '¡TRAMPA!',
          });
          this.pushCommentary('status', {
            actorName: self.definition.name,
            targetName: enemy.definition.name,
            tactic: 'bait_trap',
          });
        }
        this.performBasicAttack(self, enemy);
        break;
      }
      case 'dodge': {
        const wasRead = self.lastActionLabel === 'Lectura de ataque';
        self.stamina = Math.max(0, self.stamina - 250);
        self.dodgeRemaining = 0.42;
        self.vx = action.dirX * 16.5;
        self.vz = action.dirZ * 16.5;
        if (self.definition.flight?.enabled && self.y < 1.5 && self.hp / Math.max(1, self.maxHp) < 0.55 && (self.aiFlightCooldown ?? 0) <= this.time && this.rng.chance(0.28)) {
          self.vy = 7.5;
          self.grounded = false;
          self.isFlying = true;
          self.aiFlightUntil = this.time + 2.6;
          self.aiFlightCooldown = this.time + 8.0;
        }
        self.animState = 'dodge';
        self.animTimer = 0.42;
        self.animDuration = 0.42;
        self.moveDirX = action.dirX;
        self.moveDirZ = action.dirZ;
        self.lastActionLabel = wasRead ? '¡Ya lo leyó!' : 'Esquiva';
        self.metrics.dodges += 1;
        this.emitVfx({ kind: 'afterimage', x: self.x, y: self.y, z: self.z, color: self.activeForm?.auraColor ?? self.definition.visual?.auraColor ?? '#38bdf8' });
        this.emitVfx({ kind: 'teleport', x: self.x, y: self.y + 1.0, z: self.z, color: self.definition.visual?.auraColor ?? '#38bdf8' });
        if (wasRead) {
          this.emitEvent('ai_shift', self.index, `¡${self.definition.name} ya le leyó el truco a ${enemy.definition.name}!`, {
            worldX: self.x, worldY: self.y + 2.4, worldZ: self.z, badge: '¡LO LEYÓ!',
          });
          if (this.time - (self.aiLastShiftAt ?? -20) > 2.8) {
            self.aiLastShiftAt = this.time;
            this.pushCommentary('status', {
              actorName: self.definition.name,
              targetName: enemy.definition.name,
              abilityName: enemy.lastAbilityUsed ?? undefined,
              tactic: 'read_move',
            });
          }
        } else {
          this.emitEvent('dodge', self.index, `${self.definition.name} esquiva lateralmente.`, {
            worldX: self.x, worldY: self.y + 2.2, worldZ: self.z,
          });
        }
        break;
      }
      case 'guard': {
        self.guarding = true;
        self.guardRemaining = action.duration;
        self.vx *= 0.2;
        self.vz *= 0.2;
        self.moveDirX = 0;
        self.moveDirZ = 0;
        self.animState = 'guard';
        self.animTimer = action.duration;
        self.animDuration = action.duration;
        self.lastActionLabel = 'Bloqueo';
        break;
      }
      case 'move': {
        self.moveDirX = action.moveX;
        self.moveDirZ = action.moveZ;
        if (action.targetAltitude !== undefined && self.definition.flight?.enabled) {
          self.targetAltitude = action.targetAltitude;
        }
        break;
      }
    }
  }

  private performBasicAttack(self: FighterRuntime, enemy: FighterRuntime): void {
    const weapon = self.activeForm?.weapon ?? self.definition.visual?.weapon ?? 'none';
    const dx = enemy.x - self.x;
    const dz = enemy.z - self.z;
    const dist = this.dist3D(self, enemy);
    const hLen = Math.max(0.01, Math.hypot(dx, dz));
    const nx = dx / hLen;
    const nz = dz / hLen;

    const isHeavy = weapon === 'greatsword' || weapon === 'hammer' || weapon === 'axe' || weapon === 'club' || weapon === 'scythe';
    const isLightBlade = weapon === 'daggers' || weapon === 'dual_blades' || weapon === 'claws' || weapon === 'sickles';
    const isKatana = weapon === 'katana';
    const isPolearm = weapon === 'spear' || weapon === 'trident' || weapon === 'rapier';
    const isFlowWeapon = weapon === 'staff' || weapon === 'whip' || weapon === 'fan';
    const isUnarmed = weapon === 'none' || weapon === 'gauntlets';

    // Ritmo, alcance, daño y empuje según el peso del arma
    const lockTime = isLightBlade ? 0.30 : isKatana ? 0.34 : isHeavy ? 0.50 : isPolearm ? 0.38 : 0.40;
    const reach = isHeavy ? 5.3 : isPolearm ? 5.5 : isKatana ? 4.9 : isFlowWeapon ? 5.0 : 4.6;
    const lunge = isLightBlade ? 9.5 : isKatana ? 10.5 : isPolearm ? 9.2 : isHeavy ? 6.8 : 7.8;
    const dmg = isHeavy ? 540 : isLightBlade ? 360 : isKatana ? 460 : 420;
    const knock = isHeavy ? 7.8 : isLightBlade ? 3.2 : 4.8;

    self.attackLockRemaining = lockTime;
    self.moveDirX *= 0.25;
    self.moveDirZ *= 0.25;
    self.stamina = Math.max(0, self.stamina - (isHeavy ? 170 : isLightBlade ? 105 : 135));

    // Paso hacia delante natural al lanzar el golpe para cerrar distancia
    if (dist > 1.8 && dist < reach + 2.5) {
      self.vx += nx * lunge * 0.55;
      self.vz += nz * lunge * 0.55;
    }

    const r = this.rng.next();
    let label = 'Ataque rápido';
    if (isLightBlade) {
      self.animState =
        r < 0.34 ? 'attack_flurry' : r < 0.64 ? 'attack_slash' : r < 0.84 ? 'attack_thrust' : 'attack_cross';
      label = self.animState === 'attack_flurry' ? 'Ráfaga de filo' : 'Corte veloz';
    } else if (isKatana) {
      self.animState =
        r < 0.38 ? 'attack_slash' : r < 0.66 ? 'attack_thrust' : r < 0.84 ? 'spin' : 'warp_strike';
      label = self.animState === 'spin' ? 'Tajo giratorio' : self.animState === 'warp_strike' ? 'Desenvaine fugaz' : 'Corte de katana';
    } else if (isHeavy) {
      self.animState =
        r < 0.42 ? 'attack_slash' : r < 0.72 ? 'attack_hammer' : r < 0.88 ? 'spin' : 'attack_thrust';
      label = self.animState === 'attack_hammer' ? 'Impacto pesado' : self.animState === 'spin' ? 'Barrido brutal' : 'Tajo pesado';
    } else if (isPolearm) {
      self.animState =
        r < 0.48 ? 'attack_thrust' : r < 0.74 ? 'attack_slash' : r < 0.9 ? 'attack_flurry' : 'attack_knee';
      label = self.animState === 'attack_thrust' ? 'Estocada precisa' : 'Barrido de asta';
    } else if (isFlowWeapon) {
      self.animState =
        r < 0.38 ? 'attack_slash' : r < 0.68 ? 'spin' : r < 0.85 ? 'attack_thrust' : 'attack_kick';
      label = self.animState === 'spin' ? 'Giro marcial' : 'Golpe fluido';
    } else if (isUnarmed) {
      self.animState =
        r < 0.22
          ? 'attack_cross'
          : r < 0.40
          ? 'attack_uppercut'
          : r < 0.56
          ? 'attack_kick'
          : r < 0.70
          ? 'attack_flurry'
          : r < 0.82
          ? 'attack_knee'
          : r < 0.92
          ? 'attack_rapidkick'
          : 'attack_axekick';
      label =
        self.animState === 'attack_uppercut'
          ? 'Gancho ascendente'
          : self.animState === 'attack_kick' || self.animState === 'attack_axekick'
          ? 'Patada brutal'
          : self.animState === 'attack_flurry' || self.animState === 'attack_rapidkick'
          ? 'Combo veloz'
          : 'Golpe marcial';
    } else {
      self.animState = r < 0.55 ? 'shoot' : 'attack_slash';
      label = 'Disparo rápido';
    }

    self.aiExchanges = (self.aiExchanges ?? 0) + 1;
    enemy.aiExchanges = (enemy.aiExchanges ?? 0) + 1;
    this.bumpReadiness(self, 0.008);
    this.bumpReadiness(enemy, 0.006);
    if (this.intensityPhase === 'tanteo' && !self.transformed) {
      label = isUnarmed ? 'Sondeo' : isPolearm ? 'Estocada de prueba' : 'Corte de tanteo';
    }

    self.animTimer = Math.max(0.28, lockTime * 0.95);
    self.animDuration = self.animTimer;
    self.lastActionLabel = label;
    self.lastMeleeSwingTime = this.time;

    if (dist > reach) return;
    // Detectar choque cuerpo a cuerpo simultáneo
    if (this.time - enemy.lastMeleeSwingTime <= 0.32 && dist <= 4.3) {
      this.resolveMeleeClash(self, enemy);
      return;
    }
    this.applyHit(self, enemy, dmg, 'physical', label, [{ type: 'knockback', force: knock }]);
  }

  private resolveMeleeClash(a: FighterRuntime, b: FighterRuntime): void {
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5 + 1.3;
    const mz = (a.z + b.z) * 0.5;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.max(0.01, Math.hypot(dx, dz));
    const nx = dx / len;
    const nz = dz / len;
    a.vx -= nx * 12;
    a.vz -= nz * 12;
    b.vx += nx * 12;
    b.vz += nz * 12;
    a.lastMeleeSwingTime = -10;
    b.lastMeleeSwingTime = -10;
    a.hitstunRemaining = Math.max(a.hitstunRemaining, 0.14);
    b.hitstunRemaining = Math.max(b.hitstunRemaining, 0.14);
    const col = a.activeForm?.auraColor ?? a.definition.visual?.auraColor ?? '#fde047';
    this.hitStopRemaining = Math.max(this.hitStopRemaining, 0.068);
    this.triggerImpactFrame(col, false, 'flash', 0.11);
    this.emitVfx({ kind: 'melee_clash', x: mx, y: my, z: mz, color: '#fef08a', secondaryColor: col, radius: 3.4 });
    this.emitVfx({ kind: 'shockwave', x: mx, y: Math.max(0.25, my), z: mz, color: '#ffffff', radius: 5.5 });
    this.emitEvent('clash', undefined, `¡CHOQUE FÍSICO entre ${a.definition.name} y ${b.definition.name}!`, {
      worldX: mx, worldY: my + 1.0, worldZ: mz, isCrit: true,
    });
    this.pushCommentary('clash', { actorName: a.definition.name, targetName: b.definition.name });
  }

  private castAbility(self: FighterRuntime, enemy: FighterRuntime, ability: AbilityDefinition): void {
    self.cooldowns[ability.id] = ability.cooldown;
    self.mana = Math.max(0, self.mana - ability.mana_cost);
    self.stamina = Math.max(0, self.stamina - (ability.stamina_cost ?? 0));
    self.attackLockRemaining = ability.category === 'transformation' ? 0.8 : ability.category === 'beam' ? (ability.duration ?? 2.5) : 0.55;
    self.lastAbilityUsed = ability.name;
    self.lastActionLabel = ability.name;
    self.metrics.abilitiesUsed += 1;
    self.metrics.abilityBreakdown[ability.name] = (self.metrics.abilityBreakdown[ability.name] ?? 0) + 1;

    // Memoria: el rival recuerda cuántas veces le lanzaste esta misma habilidad
    if (enemy && enemy.hp > 0 && ability.category !== 'transformation') {
      if (!enemy.aiMoveMemory) enemy.aiMoveMemory = {};
      enemy.aiMoveMemory[ability.name] = (enemy.aiMoveMemory[ability.name] ?? 0) + 1;
    }

    // Si un luchador lanza un poder real, su rival reacciona y deja de contenerse más rápido
    const isHeavyMove =
      ability.category === 'beam' ||
      ability.category === 'meteor' ||
      ability.category === 'transformation' ||
      (ability.damage ?? 0) >= 900;
    this.bumpReadiness(self, isHeavyMove ? 0.06 : 0.018);
    if (enemy && enemy.hp > 0) {
      this.bumpReadiness(enemy, isHeavyMove ? 0.08 : 0.014);
    }

    const animMap: Record<string, FighterRuntime['animState']> = {
      slash: 'attack_slash',
      thrust: 'attack_thrust',
      cast: 'cast',
      slam: 'slam',
      dash: 'dodge',
      transform: 'transform',
      guard: 'guard',
      shoot: 'shoot',
      // Sistema extendido de animaciones
      flurry: 'attack_flurry',
      uppercut: 'attack_uppercut',
      kick: 'attack_kick',
      sprint: 'sprint',
      vibrate: 'vibrate',
      spin: 'spin',
      dive: 'dive',
      clap: 'clap',
      charge: 'charge',
      flyer: 'flyer',
      // Motor Gráfico 2.0
      cross_punch: 'attack_cross',
      hammer_fist: 'attack_hammer',
      flying_knee: 'attack_knee',
      axe_kick: 'attack_axekick',
      rapid_kicks: 'attack_rapidkick',
      backflip: 'backflip',
      slide: 'slide',
      super_pose: 'super_pose',
      energy_push: 'energy_push',
      warp_strike: 'warp_strike',
    };
    self.animState = animMap[ability.visual?.animation ?? 'slash'] ?? 'attack_slash';
    self.animTimer = ability.category === 'transformation' ? 0.85 : ability.category === 'beam' ? (ability.duration ?? 2.4)
      : ability.visual?.animation === 'flurry' || ability.visual?.animation === 'sprint' || ability.visual?.animation === 'rapid_kicks'
        ? 0.6
        : ability.visual?.animation === 'super_pose' || ability.visual?.animation === 'energy_push'
          ? 0.85
          : ability.visual?.animation === 'backflip' || ability.visual?.animation === 'hammer_fist' || ability.visual?.animation === 'axe_kick' || ability.visual?.animation === 'warp_strike'
            ? 0.55
            : 0.5;
    self.animDuration = self.animTimer;
    self.moveDirX *= 0.15;
    self.moveDirZ *= 0.15;
    const vfxColor = ability.visual?.color ?? effectColor(ability.damageType, self.definition.visual?.auraColor ?? '#f59e0b');

    if (ability.category === 'melee' || ability.category === 'physical') {
      self.lastMeleeSwingTime = this.time;
    }

    // VFX explícito (visual.effect) + VFX automáticos por animación extendida
    this.emitAbilityVfx(self, enemy, ability, vfxColor);

    // Cartel dramático de técnica anime y posible expansión de dominio
    const isUltimate =
      ability.category === 'beam' ||
      ability.category === 'meteor' ||
      (ability.powerScale ?? 1) >= 1.38 ||
      (ability.damage ?? 0) >= 1450;
    if (isUltimate) {
      this.triggerAbilityCallout(self, ability.name, vfxColor, 1.55);
    }
    const isDomainTrigger =
      ((ability.powerScale ?? 1) >= 1.7 || (ability.damage ?? 0) >= 1950) &&
      (ability.category === 'aoe' || ability.category === 'control' || ability.damageType === 'dark' || ability.damageType === 'arcane' || ability.damageType === 'true');
    if (isDomainTrigger) {
      this.tryOpenDomain(self, ability.name, vfxColor, self.definition.visual?.secondaryColor);
    }

    this.emitEvent('ability', self.index, `${self.definition.name} usa ${ability.name}.`, {
      damageType: ability.damageType,
      worldX: self.x,
      worldY: self.y + 2.3,
      worldZ: self.z,
    });

    // Rayo sostenido (Beam) capaz de desencadenar un Beam Clash
    if (ability.category === 'beam') {
      const dur = ability.duration ?? 2.4;
      const power = (ability.damage ?? 1500) * (ability.powerScale ?? 1.8) + self.stats.intelligence * 0.9;
      const beamId = `beam_${++this.beamCounter}`;
      self.activeBeamId = beamId;
      self.vx *= 0.15;
      self.vz *= 0.15;
      const beam: BeamRuntime = {
        id: beamId,
        ownerIndex: self.index,
        originX: self.x,
        originY: self.y + 1.35,
        originZ: self.z,
        endX: enemy.x,
        endY: enemy.y + 1.35,
        endZ: enemy.z,
        width: ability.visual?.beamWidth ?? Math.min(1.6, 0.75 + (ability.powerScale ?? 1.2) * 0.2),
        color: vfxColor,
        abilityName: ability.name,
        damagePerSecond: (ability.damage ?? 1600) / Math.max(1.2, dur),
        damageType: ability.damageType ?? 'arcane',
        power,
        remaining: dur,
        duration: dur,
        effects: ability.effects,
        tickTimer: 0.18,
      };
      this.beams.push(beam);
      this.emitVfx({ kind: 'burst', x: self.x, y: self.y + 1.35, z: self.z, color: vfxColor, radius: 2.2 });
      return;
    }

    // Meteoro colosal cayendo desde el cielo
    if (ability.category === 'meteor') {
      const meteor: MeteorRuntime = {
        id: `met_${++this.meteorCounter}`,
        ownerIndex: self.index,
        x: enemy.x + this.rng.range(-1.5, 1.5),
        y: 28,
        z: enemy.z + this.rng.range(-1.5, 1.5),
        vy: -14,
        targetX: enemy.x,
        targetZ: enemy.z,
        radius: Math.min(3.4, 1.6 + (ability.powerScale ?? 1.8) * 0.45),
        impactRadius: ability.radius ?? 8.0,
        color: vfxColor,
        damage: ability.damage ?? 2100,
        damageType: ability.damageType ?? 'fire',
        abilityName: ability.name,
        effects: ability.effects,
      };
      this.meteors.push(meteor);
      this.emitEvent('ability', self.index, `¡Un meteoro cae del cielo sobre ${enemy.definition.name}!`, {
        worldX: enemy.x, worldY: 6, worldZ: enemy.z,
      });
      return;
    }

    // Proyectiles 3D con trayectoria balística
    if (ability.category === 'projectile' || ability.category === 'ranged') {
      const dx = enemy.x - self.x;
      const dy = enemy.y - self.y;
      const dz = enemy.z - self.z;
      const dist = Math.max(0.01, Math.hypot(dx, dy, dz));
      const speed = 23;
      const weapon = (self.activeForm?.weapon ?? self.definition.visual?.weapon) ?? 'none';
      const isSlashWeapon = weapon === 'greatsword' || weapon === 'dual_blades' || weapon === 'scythe' || weapon === 'katana' || weapon === 'daggers' || weapon === 'axe' || weapon === 'claws' || weapon === 'sickles' || weapon === 'fan';
      const projStyle: ProjectileRuntime['style'] =
        ability.visual?.animation === 'shoot'
          ? 'bolt'
          : isSlashWeapon && (ability.damageType === 'physical' || ability.damageType === 'dark' || ability.visual?.animation === 'slash')
          ? 'slash'
          : 'orb';
      this.projectiles.push({
        id: `proj_${++this.projectileCounter}`,
        ownerIndex: self.index,
        x: self.x + (dx / dist) * 1.15,
        y: self.y + 1.35 + (dy / dist) * 0.5,
        z: self.z + (dz / dist) * 1.15,
        vx: (dx / dist) * speed,
        vy: (dy / dist) * speed,
        vz: (dz / dist) * speed,
        radius: Math.min(1.85, (projStyle === 'slash' ? 0.92 : 0.76) * (ability.powerScale ?? 1)),
        color: vfxColor,
        damage: ability.damage ?? 500,
        damageType: ability.damageType ?? 'arcane',
        abilityName: ability.name,
        effects: ability.effects,
        remaining: 2.8,
        style: projStyle,
      });
      this.emitVfx({ kind: 'burst', x: self.x + (dx / dist) * 1.15, y: self.y + 1.35, z: self.z + (dz / dist) * 1.15, color: vfxColor, radius: 1.25 });
      return;
    }

    // Habilidades sobre sí mismo
    if (ability.target === 'self') {
      this.applyEffectsToTarget(self, self, ability.effects, ability.name, vfxColor);
      return;
    }

    // Precisión
    const invPenalty = enemy.invisibleRemaining > 0 ? 35 : 0;
    const hitChance = Math.max(0.25, ((ability.accuracy ?? 95) - invPenalty) / 100);
    if (!this.rng.chance(hitChance)) {
      self.metrics.abilitiesMissed += 1;
      this.emitEvent('miss', self.index, `${ability.name} falla el objetivo.`, {
        worldX: enemy.x, worldY: enemy.y + 2.3, worldZ: enemy.z,
      });
      return;
    }

    // Área (AoE)
    if (ability.target === 'area') {
      const radius = ability.radius ?? 6;
      this.emitVfx({ kind: 'shockwave', x: self.x, y: Math.max(0.25, self.y + 0.15), z: self.z, color: vfxColor, radius });
      this.emitVfx({ kind: 'dust_plume', x: self.x, y: 0.2, z: self.z, color: this.arena.groundColor, radius: radius * 0.75 });
      this.emitElementalVfx(ability.damageType, self.x, self.y, self.z, vfxColor, radius * 0.75);
      this.damagePillarsInRadius(self.x, self.z, radius, (ability.damage ?? 700) * 0.65, self.index);

      if (self.y < 1.2 && (ability.powerScale ?? 1) >= 1.2) {
        this.addCrater(self.x, self.z, radius * 0.55, vfxColor);
      }

      for (const foe of this.getEnemies(self)) {
        if (this.dist3D(self, foe) <= radius + FIGHTER_RADIUS) {
          this.applyHit(
            self,
            foe,
            ability.damage ?? 800,
            ability.damageType ?? 'arcane',
            ability.name,
            ability.effects,
            vfxColor
          );
        }
      }
      return;
    }

    // Directas / Teletransporte / Cuerpo a cuerpo
    const hasTeleport = ability.effects.some((e) => e.type === 'teleport');
    if (hasTeleport) {
      const oldX = self.x;
      const oldY = self.y;
      const oldZ = self.z;
      const angle = enemy.facing + Math.PI;
      self.x = enemy.x + Math.sin(angle) * 2.4;
      self.y = enemy.y;
      self.z = enemy.z + Math.cos(angle) * 2.4;
      this.clampToArena(self);
      this.faceOpponent(self, enemy);
      this.emitVfx({ kind: 'afterimage', x: oldX, y: oldY, z: oldZ, color: vfxColor });
      this.emitVfx({ kind: 'teleport', x: oldX, y: oldY + 1.0, z: oldZ, color: vfxColor });
      this.emitVfx({ kind: 'teleport', x: self.x, y: self.y + 1.0, z: self.z, color: vfxColor });
    } else if (ability.category === 'melee' || ability.category === 'physical') {
      const dx = enemy.x - self.x;
      const dy = enemy.y - self.y;
      const dz = enemy.z - self.z;
      const d = Math.max(0.01, Math.hypot(dx, dy, dz));
      self.vx += (dx / d) * 7.8;
      self.vy += (dy / d) * 4.5;
      self.vz += (dz / d) * 7.8;
      this.emitVfx({
        kind: 'slash_arc',
        x: (self.x + enemy.x) * 0.5,
        y: (self.y + enemy.y) * 0.5 + 1.35,
        z: (self.z + enemy.z) * 0.5,
        dirX: dx / d,
        dirZ: dz / d,
        color: vfxColor,
        radius: 2.3,
      });
    }

    const dmg = ability.damage ?? 0;
    if (dmg > 0) {
      this.applyHit(
        self,
        enemy,
        dmg,
        ability.damageType ?? 'physical',
        ability.name,
        ability.effects,
        vfxColor
      );
    } else {
      this.applyEffectsToTarget(self, enemy, ability.effects, ability.name, vfxColor);
    }
  }

  private applyHit(
    attacker: FighterRuntime,
    defender: FighterRuntime,
    rawDamage: number,
    damageType: DamageType,
    abilityName: string,
    effects: AbilityEffectDefinition[],
    vfxColor?: string
  ): void {
    const col = vfxColor ?? effectColor(damageType);

    // Memoria de combate: si el rival ya vio este mismo movimiento 3+ veces (2 para adaptativo),
    // lo reconoce, lo esquiva y abre ventana inmediata de contraataque.
    const isGenericBasic =
      abilityName === 'Sondeo' ||
      abilityName === 'Corte de tanteo' ||
      abilityName === 'Estocada de prueba' ||
      abilityName === 'Ataque rápido' ||
      abilityName === 'Golpe marcial' ||
      abilityName === 'Disparo rápido';

    // Etapa 1 — Tanteo: desvío sin esfuerzo ante ataques flojos de sondeo
    if (
      this.intensityPhase === 'tanteo' &&
      isGenericBasic &&
      !defender.launched &&
      defender.hp > 0 &&
      defender.stunnedRemaining <= 0 &&
      getFighterTemperament(defender) !== 'salvaje' &&
      this.rng.chance(0.38)
    ) {
      defender.metrics.blocks += 1;
      defender.lastActionLabel = 'Desvío sin esfuerzo';
      const dx = attacker.x - defender.x;
      const dz = attacker.z - defender.z;
      const dLen = Math.max(0.01, Math.hypot(dx, dz));
      attacker.vx += (dx / dLen) * 5.2;
      attacker.vz += (dz / dLen) * 5.2;
      this.emitVfx({
        kind: 'sonic_ring',
        x: (attacker.x + defender.x) * 0.5,
        y: defender.y + 1.35,
        z: (attacker.z + defender.z) * 0.5,
        color: '#38bdf8',
        radius: 1.9,
      });
      this.emitEvent('block', defender.index, `${defender.definition.name} desvía ${abilityName} sin esfuerzo.`, {
        worldX: defender.x,
        worldY: defender.y + 2.4,
        worldZ: defender.z,
        badge: 'DESVÍO',
      });
      this.pushCommentary('status', {
        actorName: attacker.definition.name,
        targetName: defender.definition.name,
        tactic: 'deflect',
      });
      return;
    }

    if (!isGenericBasic && defender.hp > 0 && defender.stunnedRemaining <= 0 && !defender.launched) {
      const seen = defender.aiMoveMemory?.[abilityName] ?? 0;
      const adaptAt = getMemoryAdaptThreshold(defender);
      if (seen >= adaptAt + 1 && defender.stamina >= 150 && this.rng.chance(0.76)) {
        defender.metrics.dodges += 1;
        defender.aiCounterReady = {
          until: this.time + 1.8,
          targetIndex: attacker.index,
          reason: abilityName,
        };
        if (attacker.aiPlan) {
          attacker.aiPlan = null;
          attacker.aiPlanCooldown = this.time + 4.5;
        }
        defender.lastActionLabel = '¡Ya le leyó el truco!';
        defender.animState = 'dodge';
        defender.animTimer = 0.36;
        defender.animDuration = 0.36;
        this.emitVfx({
          kind: 'afterimage',
          x: defender.x,
          y: defender.y,
          z: defender.z,
          color: defender.activeForm?.auraColor ?? defender.definition.visual?.auraColor ?? '#38bdf8',
        });
        if (!defender.aiMoveMemoryAnnounced) defender.aiMoveMemoryAnnounced = [];
        if (!defender.aiMoveMemoryAnnounced.includes(abilityName)) {
          defender.aiMoveMemoryAnnounced.push(abilityName);
          this.emitEvent('dodge', defender.index, `¡${defender.definition.name} ya se aprendió ${abilityName}! Lo esquiva y contraataca.`, {
            worldX: defender.x, worldY: defender.y + 2.4, worldZ: defender.z, badge: '¡LO LEYÓ!',
          });
          this.pushCommentary('status', {
            actorName: defender.definition.name,
            targetName: attacker.definition.name,
            abilityName,
            tactic: 'read_move',
          });
        } else {
          this.emitEvent('dodge', defender.index, `${defender.definition.name} lee ${abilityName} y lo esquiva.`, {
            worldX: defender.x, worldY: defender.y + 2.3, worldZ: defender.z, badge: '¡LO LEYÓ!',
          });
        }
        return;
      }
    }

    const res = computeDamage(attacker, defender, rawDamage, damageType, this.rng);

    if (res.invulnerable) {
      this.emitEvent('block', defender.index, `${defender.definition.name} es invulnerable.`, {
        worldX: defender.x, worldY: defender.y + 2.3, worldZ: defender.z,
      });
      return;
    }

    if (res.dodged) {
      defender.metrics.dodges += 1;
      if (attacker.aiPlan && attacker.aiPlan.step >= 1) {
        attacker.aiPlan = null;
        attacker.aiPlanCooldown = this.time + 4.0;
        this.emitEvent('dodge', defender.index, `¡${defender.definition.name} esquiva y rompe la jugada de ${attacker.definition.name}!`, {
          worldX: defender.x, worldY: defender.y + 2.3, worldZ: defender.z, badge: '¡PLAN ROTO!',
        });
        this.pushCommentary('status', {
          actorName: defender.definition.name,
          targetName: attacker.definition.name,
          tactic: 'plan_broken',
        });
        return;
      }
      this.emitEvent('dodge', defender.index, `${defender.definition.name} esquiva ${abilityName}.`, {
        worldX: defender.x, worldY: defender.y + 2.3, worldZ: defender.z,
      });
      return;
    }

    if (res.blocked) {
      defender.metrics.blocks += 1;
      this.emitEvent('block', defender.index, `${defender.definition.name} bloquea ${abilityName}.`, {
        worldX: defender.x, worldY: defender.y + 2.3, worldZ: defender.z,
      });
    }

    const damageScale =
      this.intensityPhase === 'tanteo'
        ? 0.72
        : this.intensityPhase === 'warmup'
        ? 0.88
        : 1;
    const pacedDamage =
      damageScale < 0.99 ? Math.max(1, Math.round(res.finalDamage * damageScale)) : res.finalDamage;
    defender.hp = Math.max(0, defender.hp - pacedDamage);
    // Recibir golpes despierta al luchador (más cuanto más duro pegue el rival)
    const hpHitPct = pacedDamage / Math.max(1, defender.maxHp);
    this.bumpReadiness(defender, Math.min(0.08, hpHitPct * 0.38));
    this.bumpReadiness(attacker, Math.min(0.03, hpHitPct * 0.14));
    defender.rage = Math.min(100, defender.rage + (pacedDamage / Math.max(1, defender.maxHp)) * 185);
    defender.battleDamageLevel = Math.max(0, Math.min(1, 1 - defender.hp / Math.max(1, defender.maxHp)));
    attacker.metrics.damageDealt += pacedDamage;
    if (attacker.transformed) {
      attacker.metrics.transformedDamageDealt = (attacker.metrics.transformedDamageDealt ?? 0) + pacedDamage;
    }
    attacker.comboCount += 1;
    attacker.comboTimer = 2.6;
    attacker.metrics.maxCombo = Math.max(attacker.metrics.maxCombo ?? 0, attacker.comboCount);
    if (attacker.comboCount >= 3) {
      defender.aiLastComboHitAt = this.time;
    }
    // Un golpe fuerte o aturdimiento rompe la jugada que estaba armando el rival
    if (!res.blocked && defender.aiPlan && (hpHitPct > 0.08 || defender.stunnedRemaining > 0.1 || defender.launched)) {
      defender.aiPlan = null;
      defender.aiPlanCooldown = this.time + 4.0;
      this.emitEvent('status', attacker.index, `¡${attacker.definition.name} rompe la jugada de ${defender.definition.name}!`, {
        worldX: defender.x, worldY: defender.y + 2.4, worldZ: defender.z, badge: '¡PLAN ROTO!',
      });
      this.pushCommentary('status', {
        actorName: attacker.definition.name,
        targetName: defender.definition.name,
        tactic: 'plan_broken',
      });
    }
    // Si recibe varios golpes de cerca fuera del tanteo, entiende que pierde en cuerpo a cuerpo y busca cobertura
    if (
      !res.blocked &&
      defender.hp > 0 &&
      this.intensityPhase !== 'tanteo' &&
      this.dist3D(attacker, defender) < 6.8 &&
      getFighterTemperament(defender) !== 'salvaje'
    ) {
      defender.aiCloseLossScore = (defender.aiCloseLossScore ?? 0) + hpHitPct * 100;
      if (
        defender.aiCloseLossScore >= 11 &&
        (defender.aiCoverSeekingUntil ?? 0) <= this.time &&
        this.time - (defender.aiLastShiftAt ?? -20) > 8
      ) {
        defender.aiCoverSeekingUntil = this.time + 7.5;
        defender.aiCloseLossScore = 0;
        defender.aiLastShiftAt = this.time;
        defender.metrics.strategySwitches += 1;
        defender.lastActionLabel = 'Cambia de plan: cobertura';
        this.emitEvent(
          'ai_shift',
          defender.index,
          `¡${defender.definition.name} nota que de cerca pierde! Toma distancia hacia los edificios.`,
          {
            worldX: defender.x,
            worldY: defender.y + 2.5,
            worldZ: defender.z,
            badge: '¡COBERTURA!',
          }
        );
        this.pushCommentary('status', {
          actorName: defender.definition.name,
          targetName: attacker.definition.name,
          tactic: 'retreat_cover',
        });
      }
    }
    defender.metrics.damageTaken += pacedDamage;
    defender.aiThreatMemory[damageType] = (defender.aiThreatMemory[damageType] ?? 0) + pacedDamage;

    if (!res.blocked && pacedDamage > 220) {
      defender.hitstunRemaining = Math.max(defender.hitstunRemaining, 0.16);
      defender.animState = 'hit';
      defender.animTimer = 0.22;
      defender.animDuration = 0.22;
    }

    if (!res.blocked && pacedDamage > 180) {
      const hDx = defender.x - attacker.x;
      const hDz = defender.z - attacker.z;
      const hLen = Math.max(0.01, Math.hypot(hDx, hDz));
      this.emitVfx({
        kind: 'crimson_splatter',
        x: defender.x,
        y: defender.y + 1.3,
        z: defender.z,
        dirX: hDx / hLen,
        dirY: 0.25,
        dirZ: hDz / hLen,
        color: '#b91c1c',
        radius: res.isCrit ? 1.85 : Math.min(1.6, 0.75 + pacedDamage / 1800),
      });
      this.addDecal(
        'crimson',
        defender.x + (hDx / hLen) * this.rng.range(0.3, 1.4),
        defender.z + (hDz / hLen) * this.rng.range(0.3, 1.4),
        res.isCrit ? this.rng.range(1.5, 2.5) : this.rng.range(0.85, 1.65),
        this.rng.chance(0.5) ? '#7f1d1d' : '#991b1b',
        res.isCrit ? 0.85 : 0.68
      );
    }

    // Desmembramiento parcial en pleno combate según el % configurable
    const dismemberChance = Math.max(0, Math.min(100, this.rules.dismemberChance ?? 55));
    if (
      dismemberChance > 0 &&
      !res.blocked &&
      (pacedDamage > 880 || res.isCrit) &&
      defender.hp > 0 &&
      defender.hp / Math.max(1, defender.maxHp) < 0.58 &&
      defender.detachedParts.length < 2 &&
      this.rng.chance((dismemberChance / 100) * 0.42)
    ) {
      const pool: FighterRuntime['detachedParts'] = [];
      if ((defender.activeForm?.weapon ?? defender.definition.visual?.weapon ?? 'none') !== 'none') {
        pool.push('weapon');
      }
      if (defender.definition.visual?.hasWings || defender.activeForm?.addWings) {
        pool.push('rightWing', 'leftWing');
      }
      if (defender.definition.visual?.hasHorns || defender.activeForm?.addHorns) {
        pool.push('horns');
      }
      if (defender.definition.visual?.hasCrown || defender.activeForm?.addCrown) {
        pool.push('crown');
      }
      pool.push(this.rng.chance(0.5) ? 'rightArm' : 'leftArm');
      const available = pool.filter((part) => !defender.detachedParts.includes(part));
      if (available.length > 0) {
        const chosen = available[Math.floor(this.rng.range(0, available.length))];
        defender.detachedParts.push(chosen);
        const dDx = defender.x - attacker.x;
        const dDz = defender.z - attacker.z;
        const dLen = Math.max(0.01, Math.hypot(dDx, dDz));
        this.emitVfx({
          kind: 'dismember_burst',
          x: defender.x,
          y: defender.y + 1.35,
          z: defender.z,
          dirX: dDx / dLen + this.rng.range(-0.4, 0.4),
          dirY: 0.72 + this.rng.range(0.1, 0.4),
          dirZ: dDz / dLen + this.rng.range(-0.4, 0.4),
          color: defender.activeForm?.primaryColor ?? defender.definition.visual?.primaryColor ?? '#7f1d1d',
          secondaryColor: defender.activeForm?.accentColor ?? defender.definition.visual?.accentColor ?? '#f59e0b',
          fighterIndex: defender.index,
          part: chosen,
          radius: 1.45,
        });
        this.emitEvent('dismember', attacker.index, `¡${attacker.definition.name} arranca ${chosen === 'weapon' ? 'el arma' : chosen === 'leftArm' || chosen === 'rightArm' ? 'un brazo' : 'una pieza'} de ${defender.definition.name}!`, {
          worldX: defender.x, worldY: defender.y + 2.2, worldZ: defender.z,
        });
        this.pushCommentary('dismember', { actorName: attacker.definition.name, targetName: defender.definition.name });
        this.hitStopRemaining = Math.max(this.hitStopRemaining, 0.09);
      }
    }

    if (pacedDamage > 920 || res.isCrit) {
      this.hitStopRemaining = Math.max(this.hitStopRemaining, res.isCrit ? 0.08 : 0.048);
      if (res.isCrit && pacedDamage > 950) {
        this.triggerImpactFrame(col, true, 'slash', 0.14);
      }
      this.emitVfx({ kind: 'rubble_burst', x: defender.x, y: Math.max(0.25, defender.y), z: defender.z, color: this.arena.groundColor, radius: 2.8 });
      this.emitVfx({ kind: 'dust_plume', x: defender.x, y: Math.max(0.2, defender.y * 0.3), z: defender.z, color: this.arena.groundColor, radius: res.isCrit ? 3.2 : 2.2 });
      if (defender.y < 1.8) {
        this.addDecal('crack', defender.x, defender.z, res.isCrit ? 2.6 : 1.8, '#171412', 0.65);
      }
    }

    // Lanzamiento estilo anime / Dragon Ball en golpes críticos, fuertes o cierres de combo
    const isComboFinisher = attacker.comboCount >= 3 && attacker.comboCount % 3 === 0;
    const isMegaHit = !res.blocked && defender.hp > 0 && (res.isCrit || pacedDamage >= 860 || isComboFinisher);
    if (isMegaHit && this.intensityPhase !== 'tanteo') {
      const ldx = defender.x - attacker.x;
      const ldz = defender.z - attacker.z;
      const ld = Math.max(0.01, Math.hypot(ldx, ldz));
      const nx = ldx / ld;
      const nz = ldz / ld;
      const phaseBoost = this.intensityPhase === 'climax' ? 1.28 : this.intensityPhase === 'escalation' ? 1.12 : 0.88;
      const launchSpeed = Math.min(40, (21 + (res.isCrit ? 8 : 0) + (isComboFinisher ? 5 : 0)) * phaseBoost);
      const curSpeed = Math.hypot(defender.vx, defender.vz);
      if (curSpeed < launchSpeed * 0.92) {
        defender.vx = nx * launchSpeed;
        defender.vz = nz * launchSpeed;
        defender.vy = Math.max(defender.vy, 6.2 + launchSpeed * 0.22);
        defender.launched = true;
        defender.grounded = false;
        this.emitVfx({ kind: 'sonic_ring', x: defender.x, y: defender.y + 1.2, z: defender.z, dirX: nx, dirZ: nz, color: col, radius: 4.8 });
        this.emitVfx({ kind: 'speed_lines', x: defender.x, y: defender.y + 1.0, z: defender.z, dirX: nx, dirZ: nz, color: col, radius: 3.4 });
      }
      // Persecución relámpago estilo DBZ tras mandar lejos al rival
      const chaseChance = this.intensityPhase === 'climax' ? 0.68 : this.intensityPhase === 'escalation' ? 0.52 : 0.34;
      if (
        defender.launched &&
        attacker.hp > 0 &&
        attacker.stunnedRemaining <= 0 &&
        !attacker.activeBeamId &&
        !attacker.grab &&
        attacker.stamina >= attacker.maxStamina * 0.18 &&
        this.rng.chance(chaseChance)
      ) {
        this.emitVfx({ kind: 'afterimage', x: attacker.x, y: attacker.y, z: attacker.z, color: col });
        this.emitVfx({ kind: 'speed_tunnel', x: attacker.x, y: attacker.y + 1.1, z: attacker.z, dirX: nx, dirZ: nz, color: col });
        attacker.vx = nx * Math.min(34, launchSpeed * 0.92);
        attacker.vz = nz * Math.min(34, launchSpeed * 0.92);
        attacker.vy = Math.max(attacker.vy, defender.vy * 0.55);
        attacker.chasing = true;
        attacker.stamina = Math.max(0, attacker.stamina - attacker.maxStamina * 0.08);
      }
    }

    if (!res.blocked && damageType !== 'physical' && (pacedDamage > 420 || res.isCrit)) {
      this.emitElementalVfx(
        damageType,
        defender.x,
        defender.y,
        defender.z,
        col,
        res.isCrit ? 3.0 : 2.1,
        attacker.x,
        attacker.y + 1.5,
        attacker.z
      );
    }

    if (defender.hp <= 0) {
      const kDx = defender.x - attacker.x;
      const kDz = defender.z - attacker.z;
      const kLen = Math.max(0.01, Math.hypot(kDx, kDz));
      this.lastKillInfo = {
        damageType,
        isCrit: res.isCrit,
        heavy: res.finalDamage >= 520 || res.isCrit || attacker.transformed || defender.rage >= 55,
        dirX: kDx / kLen,
        dirZ: kDz / kLen,
      };
      // Disparar remate dramático (Finisher) si solo queda un equipo vivo
      const remainingTeams = this.getLivingTeams();
      if (remainingTeams.length <= 1) {
        const fKind: FinisherKind =
          damageType === 'dark' || damageType === 'arcane' || damageType === 'true'
            ? 'void'
            : damageType === 'holy' || damageType === 'lightning'
            ? 'orbital'
            : damageType === 'fire'
            ? 'meteor'
            : damageType === 'physical' && (attacker.activeForm?.weapon ?? attacker.definition.visual?.weapon) !== 'none'
            ? 'slash'
            : 'impact';
        this.finisherCinematic = {
          winnerIndex: attacker.index,
          loserIndex: defender.index,
          kind: fKind,
          abilityName,
          color: col,
          remaining: 1.85,
          duration: 1.85,
        };
        this.triggerImpactFrame(col, true, 'speedlines', 0.28);
        this.triggerScreenCrack(50, 48, col, 1.35, 2.0);
        this.emitVfx({ kind: 'finisher_burst', x: defender.x, y: defender.y + 1.2, z: defender.z, color: col, radius: 14 });
        this.emitEvent('finisher', attacker.index, `¡REMATE FINAL: ${abilityName.toUpperCase()}!`);
        this.pushCommentary('finisher', { actorName: attacker.definition.name, abilityName });
      }
    }

    this.emitVfx({ kind: 'burst', x: defender.x, y: defender.y + 1.3, z: defender.z, color: col, radius: res.isCrit ? 1.8 : 1.2 });

    const tags = [
      res.isCrit ? 'CRÍTICO' : '',
      res.isWeakness ? 'DEBILIDAD' : '',
      res.isResisted ? 'RESISTIDO' : '',
    ].filter(Boolean);
    const label = tags.length > 0 ? ` (${tags.join(' · ')})` : '';

    this.emitEvent(
      'damage',
      attacker.index,
      `${attacker.definition.name} inflige ${res.finalDamage} con ${abilityName}${label}.`,
      {
        value: res.finalDamage,
        damageType,
        worldX: defender.x,
        worldY: defender.y + 2.4,
        worldZ: defender.z,
        isCrit: res.isCrit,
        isWeakness: res.isWeakness,
        isResisted: res.isResisted,
      }
    );
    if (attacker.comboCount >= 5 || res.finalDamage >= 1800) {
      this.pushCommentary('damage', {
        actorName: attacker.definition.name,
        targetName: defender.definition.name,
        value: res.finalDamage,
        combo: attacker.comboCount,
      });
    }

    if (res.counterTriggered && res.counterDamage > 0) {
      attacker.hp = Math.max(0, attacker.hp - res.counterDamage);
      defender.metrics.damageDealt += res.counterDamage;
      attacker.metrics.damageTaken += res.counterDamage;
      this.emitEvent('damage', defender.index, `¡Contraataque! ${res.counterDamage} a ${attacker.definition.name}.`, {
        value: res.counterDamage,
        damageType: 'physical',
        worldX: attacker.x,
        worldY: attacker.y + 2.5,
        worldZ: attacker.z,
        isCrit: true,
      });
    }

    const secondary = effects.filter((e) => e.type !== 'damage');
    this.applyEffectsToTarget(attacker, defender, secondary, abilityName, col, res.finalDamage);
  }

  private applyEffectsToTarget(
    source: FighterRuntime,
    target: FighterRuntime,
    effects: AbilityEffectDefinition[],
    abilityName: string,
    color: string,
    dealtDamage = 0
  ): void {
    for (const eff of effects) {
      switch (eff.type) {
        case 'heal': {
          const healVal = Math.round(eff.value ?? 600);
          source.hp = Math.min(source.maxHp, source.hp + healVal);
          this.emitVfx({ kind: 'heal', x: source.x, y: source.y + 1.0, z: source.z, color: '#34d399' });
          this.emitEvent('heal', source.index, `${source.definition.name} recupera ${healVal} PV.`, {
            value: healVal, worldX: source.x, worldY: source.y + 2.4, worldZ: source.z,
          });
          break;
        }
        case 'lifesteal': {
          const ratio = eff.ratio ?? 0.35;
          const gain = Math.round(dealtDamage * ratio);
          if (gain > 0) {
            source.hp = Math.min(source.maxHp, source.hp + gain);
            this.emitVfx({ kind: 'heal', x: source.x, y: source.y + 1.2, z: source.z, color: '#ef4444' });
            this.emitEvent('heal', source.index, `${source.definition.name} absorbe ${gain} PV.`, {
              value: gain, worldX: source.x, worldY: source.y + 2.4, worldZ: source.z,
            });
          }
          break;
        }
        case 'regeneration': {
          const dur = eff.duration ?? 8;
          const hps = eff.healPerSecond ?? 120;
          this.pushStatus(source, 'regeneration', 'Regeneración', dur, hps, '#34d399', abilityName);
          this.emitVfx({ kind: 'heal', x: source.x, y: source.y + 1.0, z: source.z, color: '#34d399' });
          break;
        }
        case 'shield': {
          const val = Math.round(eff.value ?? 1000);
          const dur = eff.duration ?? 5;
          source.shield = Math.max(source.shield, val);
          this.pushStatus(source, 'shield', `Escudo ${val}`, dur, val, '#38bdf8', abilityName);
          this.emitEvent('status', source.index, `${source.definition.name} activa escudo (${val}).`);
          break;
        }
        case 'invulnerability': {
          const dur = eff.duration ?? 2;
          source.invulnerableRemaining = Math.max(source.invulnerableRemaining, dur);
          this.pushStatus(source, 'invulnerability', 'Invulnerable', dur, 1, '#fef08a', abilityName);
          this.emitEvent('status', source.index, `${source.definition.name} es invulnerable.`);
          break;
        }
        case 'invisibility': {
          const dur = eff.duration ?? 3;
          source.invisibleRemaining = Math.max(source.invisibleRemaining, dur);
          this.pushStatus(source, 'invisibility', 'Invisible', dur, 1, '#94a3b8', abilityName);
          this.emitEvent('status', source.index, `${source.definition.name} se vuelve invisible.`);
          break;
        }
        case 'counter': {
          const dur = eff.duration ?? 2.2;
          source.guarding = true;
          source.guardRemaining = Math.max(source.guardRemaining, dur);
          this.pushStatus(source, 'counter', 'Contraataque', dur, eff.multiplier ?? 1.4, '#fbbf24', abilityName);
          break;
        }
        case 'defense_up': {
          this.pushStatus(source, 'defense_up', 'Defensa+', eff.duration ?? 8, eff.multiplier ?? 1.35, '#60a5fa', abilityName);
          break;
        }
        case 'increase_damage': {
          this.pushStatus(source, 'increase_damage', 'Daño+', eff.duration ?? 12, eff.multiplier ?? 1.35, '#f97316', abilityName);
          break;
        }
        case 'increase_speed': {
          this.pushStatus(source, 'increase_speed', 'Velocidad+', eff.duration ?? 12, eff.multiplier ?? 1.3, '#22d3ee', abilityName);
          break;
        }
        case 'transformation': {
          const nextStageIdx = source.definition.transformations?.findIndex(
            (st) => !source.triggeredStageIds.includes(st.id)
          ) ?? -1;
          if (nextStageIdx >= 0 && source.definition.transformations) {
            this.activateTransformationStage(
              source,
              source.definition.transformations[nextStageIdx],
              nextStageIdx + 1
            );
            break;
          }
          const dur = eff.duration ?? 16;
          source.transformed = true;
          source.transformRemaining = dur;
          source.metrics.transformations += 1;
          if (source.definition.flight?.enabled) {
            source.vy = Math.max(source.vy, 6);
            source.grounded = false;
            source.isFlying = true;
            source.aiFlightUntil = this.time + 2.8;
          }
          this.pushStatus(source, 'transformation', 'Transformación', dur, eff.multiplier ?? 1.35, color, abilityName);
          this.emitVfx({ kind: 'transform_pillar', x: source.x, y: 0, z: source.z, color, radius: 5.0 });
          this.emitVfx({ kind: 'transform', x: source.x, y: source.y + 1.0, z: source.z, color, radius: 4.8 });
          this.emitEvent('transform', source.index, `¡${source.definition.name} activa ${abilityName}!`, {
            worldX: source.x, worldY: source.y + 2.8, worldZ: source.z,
          });
          this.hitStopRemaining = Math.max(this.hitStopRemaining, 0.08);
          break;
        }
        case 'summon': {
          const dur = eff.duration ?? 12;
          const summonName = eff.summonName ?? 'Espíritu';
          const angle = source.facing + this.rng.range(-0.9, 0.9);
          const sx = source.x + Math.sin(angle) * 2.5;
          const sz = source.z + Math.cos(angle) * 2.5;
          this.summons.push({
            id: `sum_${++this.summonCounter}`,
            ownerIndex: source.index,
            name: summonName,
            color: eff.summonColor ?? color,
            x: sx,
            y: source.y,
            z: sz,
            hp: 900,
            maxHp: 900,
            remaining: dur,
            attackCooldown: 0.7,
            damage: eff.value ?? 300,
          });
          this.emitVfx({ kind: 'burst', x: sx, y: source.y + 1.2, z: sz, color: eff.summonColor ?? color, radius: 1.8 });
          this.emitEvent('summon', source.index, `${source.definition.name} invoca a ${summonName}.`);
          break;
        }
        case 'burn': {
          const dps = eff.damagePerSecond ?? 90;
          const dur = eff.duration ?? 4;
          if (dps > 0 && dur > 0) this.pushStatus(target, 'burn', 'Quemadura', dur, dps, '#f97316', abilityName);
          break;
        }
        case 'poison': {
          const dps = eff.damagePerSecond ?? 90;
          const dur = eff.duration ?? 5;
          if (dps > 0 && dur > 0) this.pushStatus(target, 'poison', 'Veneno', dur, dps, '#34d399', abilityName);
          break;
        }
        case 'freeze': {
          this.pushStatus(target, 'freeze', 'Congelado', eff.duration ?? 3, eff.multiplier ?? 0.45, '#38bdf8', abilityName);
          this.emitVfx({ kind: 'freeze', x: target.x, y: target.y + 1.1, z: target.z, color: '#38bdf8' });
          break;
        }
        case 'time_slow': {
          this.pushStatus(target, 'time_slow', 'Tiempo lento', eff.duration ?? 3.5, eff.multiplier ?? 0.5, '#818cf8', abilityName);
          break;
        }
        case 'stun': {
          const dur = eff.duration ?? 1.0;
          if (target.invulnerableRemaining <= 0) {
            target.stunnedRemaining = Math.max(target.stunnedRemaining, dur);
            this.pushStatus(target, 'stun', 'Aturdido', dur, 1, '#facc15', abilityName);
          }
          break;
        }
        case 'knockback': {
          const baseForce = eff.force ?? 10;
          const phaseScale =
            this.intensityPhase === 'tanteo'
              ? 1.15
              : this.intensityPhase === 'warmup'
              ? 1.55
              : 2.05;
          const force = Math.min(44, baseForce * phaseScale);
          const dx = target.x - source.x;
          const dz = target.z - source.z;
          const d = Math.max(0.01, Math.hypot(dx, dz));
          const nx = dx / d;
          const nz = dz / d;
          target.vx += nx * force;
          target.vz += nz * force;
          const spd = Math.hypot(target.vx, target.vz);
          if (spd > 44) {
            target.vx = (target.vx / spd) * 44;
            target.vz = (target.vz / spd) * 44;
          }
          // Impulso parabólico estilo Dragon Ball en golpes fuertes
          if (baseForce >= 9 || force >= 16) {
            target.vy = Math.max(target.vy, 5.5 + force * 0.28);
            target.grounded = false;
            target.launched = true;
            this.emitVfx({ kind: 'sonic_ring', x: target.x, y: target.y + 1.2, z: target.z, dirX: nx, dirZ: nz, color: '#f8fafc', radius: Math.min(6.5, 2.8 + force * 0.1) });
          }
          break;
        }
      }
    }
  }

  private pushStatus(
    target: FighterRuntime,
    type: AbilityEffectDefinition['type'],
    label: string,
    duration: number,
    value: number,
    color: string,
    sourceId: string
  ): void {
    const existing = target.statuses.find((s) => s.type === type);
    if (existing) {
      existing.remaining = Math.max(existing.remaining, duration);
      existing.duration = Math.max(existing.duration, duration);
      existing.value = Math.max(existing.value, value);
      existing.label = label;
      return;
    }
    target.statuses.push({
      id: `st_${++this.statusCounter}`,
      type,
      label,
      remaining: duration,
      duration,
      value,
      color,
      sourceId,
    });
  }

  private announceCoverBroken(coverX: number, coverZ: number, attackerIndex?: number): void {
    const attacker = attackerIndex !== undefined ? this.fighters[attackerIndex] : undefined;
    for (const f of this.fighters) {
      if (f.hp <= 0 || (f.aiCoverSeekingUntil ?? 0) <= this.time) continue;
      if (attackerIndex !== undefined && f.index === attackerIndex) continue;
      if (Math.hypot(f.x - coverX, f.z - coverZ) <= 10.5) {
        f.aiCoverSeekingUntil = 0;
        f.metrics.strategySwitches += 1;
        f.lastActionLabel = '¡Sin refugio!';
        const breakerName = attacker?.definition.name ?? this.getNearestEnemy(f)?.definition.name ?? 'Su rival';
        this.emitEvent(
          'ai_shift',
          attacker?.index,
          `¡${breakerName} le derriba el refugio a ${f.definition.name}! ¡Sin cobertura!`,
          {
            worldX: f.x,
            worldY: f.y + 2.5,
            worldZ: f.z,
            badge: '¡SIN REFUGIO!',
          }
        );
        this.pushCommentary('status', {
          actorName: breakerName,
          targetName: f.definition.name,
          tactic: 'break_cover',
        });
      }
    }
  }

  private damagePillarsInRadius(x: number, z: number, radius: number, dmg: number, attackerIndex?: number): void {
    if (!this.arena.pillarDestructible) return;
    for (const o of this.props) {
      if (o.state === 'idle' && Math.hypot(o.x - x, o.z - z) <= radius + o.radius) this.hurtProp(o, dmg, attackerIndex);
    }
    for (const p of this.pillars) {
      if (p.destroyed) continue;
      if (Math.hypot(p.x - x, p.z - z) <= radius + p.radius) {
        p.hp -= dmg;
        if (dmg > 250) {
          this.emitVfx({ kind: 'rubble_burst', x: p.x, y: 1.6, z: p.z, color: this.arena.groundColor, radius: 1.8 });
        }
        if (p.hp <= 0) {
          p.destroyed = true;
          this.addCrater(p.x, p.z, 2.8, this.arena.accentColor);
          this.emitVfx({ kind: 'debris', x: p.x, y: 2.0, z: p.z, color: this.arena.groundColor, radius: 3.2 });
          this.emitVfx({ kind: 'dust_plume', x: p.x, y: 0.5, z: p.z, color: this.arena.groundColor, radius: 4.0 });
          this.emitEvent('pillar_break', attackerIndex, '¡Un pilar de la arena se derrumba en escombros!');
          this.pushCommentary('pillar_break', { arenaName: this.arena.name });
          this.announceCoverBroken(p.x, p.z, attackerIndex);
        }
      }
    }
  }

  private hurtProp(o: PropRuntime, dmg: number, attackerIndex?: number): void {
    o.hp -= dmg;
    if (o.hp > 0 || o.state === 'destroyed') return;
    o.state = 'destroyed';
    o.y = 0;
    this.emitVfx({ kind: 'debris', x: o.x, y: 1.5, z: o.z, color: this.arena.groundColor, radius: o.radius * 1.8 });
    this.emitVfx({ kind: 'dust_plume', x: o.x, y: 0.4, z: o.z, color: this.arena.groundColor, radius: o.radius * 2.2 });
    if (o.kind === 'building' || o.kind === 'house') {
      this.emitEvent('pillar_break', attackerIndex, '¡Un edificio se viene abajo!');
      this.pushCommentary('pillar_break', { arenaName: this.arena.name });
      this.announceCoverBroken(o.x, o.z, attackerIndex);
    } else if (o.kind === 'car') {
      this.emitVfx({ kind: 'burst', x: o.x, y: 1, z: o.z, color: '#f97316', radius: 3 });
    } else if (o.kind === 'barrel') {
      const blastR = 6.8;
      this.emitVfx({ kind: 'burst', x: o.x, y: 1.0, z: o.z, color: '#f97316', radius: blastR * 0.72 });
      this.emitVfx({ kind: 'shockwave', x: o.x, y: 0.35, z: o.z, color: '#fb923c', radius: blastR });
      this.emitVfx({ kind: 'fire_vortex', x: o.x, y: 0.25, z: o.z, color: '#ef4444', radius: 3.4 });
      this.addCrater(o.x, o.z, 3.1, '#f97316');
      this.addDecal('scorch', o.x, o.z, 4.0, '#1c120d', 0.85);
      for (const f of this.fighters) {
        if (f.hp <= 0 || f.invulnerableRemaining > 0) continue;
        const dx = f.x - o.x;
        const dz = f.z - o.z;
        const d = Math.hypot(dx, dz);
        if (d < blastR && f.y < 5.5) {
          const falloff = 1 - d / blastR;
          const dealt = Math.round(920 * (0.4 + 0.6 * falloff));
          f.hp = Math.max(0, f.hp - dealt);
          f.metrics.damageTaken += dealt;
          const inv = 1 / Math.max(0.25, d);
          f.vx += dx * inv * (14 * falloff + 4);
          f.vz += dz * inv * (14 * falloff + 4);
          f.vy = Math.max(f.vy, 6.5 * falloff + 3.0);
          f.launched = true;
          f.grounded = false;
        }
      }
      this.emitEvent('pillar_break', undefined, '¡Un barril estalla y desencadena una explosión!');
      // Reacción en cadena sobre otros barriles, objetos y pilares cercanos
      this.damagePillarsInRadius(o.x, o.z, 6.2, 950);
    } else if (o.kind === 'crystal') {
      const auraR = 8.5;
      this.emitVfx({ kind: 'shockwave', x: o.x, y: 0.5, z: o.z, color: '#38bdf8', radius: auraR });
      this.emitVfx({ kind: 'sonic_ring', x: o.x, y: 1.3, z: o.z, color: '#7dd3fc', radius: auraR * 0.78 });
      this.emitVfx({ kind: 'heal', x: o.x, y: 1.2, z: o.z, color: '#38bdf8', radius: 3.6 });
      for (const f of this.fighters) {
        if (f.hp <= 0) continue;
        const d = Math.hypot(f.x - o.x, f.z - o.z);
        if (d < auraR) {
          f.mana = Math.min(f.maxMana, f.mana + f.maxMana * 0.22);
          f.stamina = Math.min(f.maxStamina, f.stamina + f.maxStamina * 0.25);
        }
      }
      this.emitEvent('status', undefined, '¡Un cristal estalla y libera energía pura en la arena!');
    } else if (o.kind === 'statue') {
      const slamR = 4.8;
      this.emitVfx({ kind: 'rubble_burst', x: o.x, y: 1.2, z: o.z, color: this.arena.groundColor, radius: 4.4 });
      this.emitVfx({ kind: 'shockwave', x: o.x, y: 0.3, z: o.z, color: this.arena.accentColor, radius: slamR });
      this.addDecal('crack', o.x, o.z, 3.6, '#1f1b18', 0.75);
      for (const f of this.fighters) {
        if (f.hp <= 0 || f.invulnerableRemaining > 0) continue;
        const dx = f.x - o.x;
        const dz = f.z - o.z;
        const d = Math.hypot(dx, dz);
        if (d < slamR && f.y < 3.5) {
          const falloff = 1 - d / slamR;
          const dealt = Math.round(520 * (0.45 + 0.55 * falloff));
          f.hp = Math.max(0, f.hp - dealt);
          f.metrics.damageTaken += dealt;
          const inv = 1 / Math.max(0.25, d);
          f.vx += dx * inv * (10 * falloff + 3);
          f.vz += dz * inv * (10 * falloff + 3);
          f.vy = Math.max(f.vy, 4.5 * falloff + 1.8);
          f.grounded = false;
        }
      }
      this.emitEvent('pillar_break', attackerIndex, '¡Una estatua se desploma en pedazos!');
      this.announceCoverBroken(o.x, o.z, attackerIndex);
    }
  }

  private dropProp(f: FighterRuntime): void {
    const o = this.props[f.grab?.propId ?? -1];
    if (o && o.state === 'held') {
      o.state = 'idle';
      o.y = 0;
    }
    f.grab = null;
  }

  /** Buscar, levantar y lanzar un objeto. Devuelve true mientras está ocupado en ello. */
  private updateGrab(f: FighterRuntime, enemy: FighterRuntime, dt: number): boolean {
    f.throwCooldown = Math.max(0, (f.throwCooldown ?? 4) - dt);
    if (!f.grab) {
      // Uso del entorno desbloqueado desde "En serio" (34 s o 62 % de vida)
      const canUseEnv = this.intensityPhase === 'escalation' || this.intensityPhase === 'climax';
      if (f.throwCooldown > 0 || f.attackLockRemaining > 0 || !canUseEnv) return false;
      const minEnemyDist =
        this.intensityPhase === 'climax' ? PROP_TUNING.minEnemyDistance * 0.85 : PROP_TUNING.minEnemyDistance;
      if (this.dist3D(f, enemy) < minEnemyDist || enemy.flee) return false;
      let best: PropRuntime | undefined;
      let bestScore = 0;
      for (const o of this.props) {
        if (o.state !== 'idle') continue;
        const s = PROP_STATS[o.kind];
        if (f.stats.strength < s.minStrength) continue;
        const d = Math.hypot(o.x - f.x, o.z - f.z);
        const score = s.damage / (d + 3);
        if (d < PROP_TUNING.reach && score > bestScore) { best = o; bestScore = score; }
      }
      if (!best) return false;
      f.grab = { propId: best.id, phase: 'approach', time: 2.8, hpAtStart: f.hp };
      f.guarding = false;
      f.guardRemaining = 0;
    }

    const g = f.grab;
    const o = this.props[g.propId];
    g.time -= dt;
    // Un golpe fuerte lo interrumpe
    const interrupted = f.launched || g.hpAtStart - f.hp > f.maxHp * 0.09;
    if (!o || interrupted || (g.phase === 'approach' && (o.state !== 'idle' || g.time <= 0))) {
      this.dropProp(f);
      f.throwCooldown = 3;
      return false;
    }
    const s = PROP_STATS[o.kind];

    if (g.phase === 'approach') {
      const dx = o.x - f.x;
      const dz = o.z - f.z;
      const d = Math.max(0.01, Math.hypot(dx, dz));
      f.moveDirX = dx / d;
      f.moveDirZ = dz / d;
      f.targetAltitude = 0;
      f.lastActionLabel = 'Va por un objeto';
      if (d <= o.radius + 1.8 && f.y < 2.5) {
        g.phase = 'lift';
        g.time = s.lift;
        g.hpAtStart = f.hp;
        o.state = 'held';
        o.holder = f.index;
        f.lastActionLabel = 'Levanta un objeto';
        this.emitVfx({ kind: 'dust_plume', x: o.x, y: 0.3, z: o.z, color: this.arena.groundColor, radius: o.radius * 2 });
        this.emitVfx({ kind: 'shockwave', x: f.x, y: 0.3, z: f.z, color: this.arena.accentColor, radius: o.radius * 2 });
        this.pushCommentary('status', { actorName: f.definition.name, tactic: 'throw', abilityName: o.kind });
      }
      return true;
    }

    // Levantando: el objeto sube por encima de la cabeza
    f.moveDirX = 0;
    f.moveDirZ = 0;
    f.vx *= 0.8;
    f.vz *= 0.8;
    f.animState = 'cast';
    f.animTimer = Math.max(f.animTimer, 0.1);
    const lifted = 1 - Math.max(0, g.time) / s.lift;
    o.x += (f.x - o.x) * Math.min(1, dt * 9);
    o.z += (f.z - o.z) * Math.min(1, dt * 9);
    o.y = (f.y + 2.7) * lifted;
    if (g.time <= 0) {
      const dist = Math.hypot(enemy.x - o.x, enemy.z - o.z);
      const t = Math.max(0.45, Math.min(1.1, dist / 24));
      o.state = 'thrown';
      o.vx = (enemy.x + enemy.vx * t * 0.35 - o.x) / t;
      o.vz = (enemy.z + enemy.vz * t * 0.35 - o.z) / t;
      o.vy = (enemy.y + 1 - o.y + 0.5 * PROP_TUNING.gravity * t * t) / t;
      f.grab = null;
      f.throwCooldown = PROP_TUNING.cooldown;
      f.attackLockRemaining = 0.55;
      f.animState = 'attack_slash';
      f.animTimer = f.animDuration = 0.5;
      f.lastActionLabel = 'Lanzamiento';
      this.emitEvent('status', f.index, `¡${f.definition.name} lanza un objeto enorme contra ${enemy.definition.name}!`);
    }
    return true;
  }

  private updateProps(dt: number): void {
    for (const f of this.fighters) if (f.grab && (f.hp <= 0 || f.stunnedRemaining > 0 || f.activeBeamId)) this.dropProp(f);
    for (const o of this.props) {
      if (o.state !== 'thrown') continue;
      o.vy -= PROP_TUNING.gravity * dt;
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.z += o.vz * dt;
      o.rotation += dt * 5;
      const owner = this.fighters[o.holder];
      const hit = this.getEnemies(owner).find(
        (e) => Math.hypot(e.x - o.x, e.z - o.z) < o.radius + 0.9 && Math.abs(e.y + 1 - (o.y + 0.5)) < o.radius + 1.4
      );
      const landed = o.vy < 0 && o.y <= this.getGroundHeightAt(o.x, o.z);
      const outside = Math.hypot(o.x, o.z) > this.arena.radius;
      if (!hit && !landed && !outside) continue;

      const damage = PROP_STATS[o.kind].damage;
      o.state = 'idle'; // para que hurtProp lo destruya
      for (const e of this.getEnemies(owner)) {
        const d = Math.hypot(e.x - o.x, e.z - o.z);
        if (e === hit) this.applyHit(owner, e, damage, 'physical', 'Objeto lanzado', [{ type: 'knockback', force: 15 }]);
        else if (d < o.radius + 3 && Math.abs(e.y - o.y) < 4) this.applyHit(owner, e, damage * 0.5, 'physical', 'Escombros', [{ type: 'knockback', force: 9 }]);
      }
      this.addCrater(o.x, o.z, o.radius * 1.6, this.arena.accentColor);
      this.emitVfx({ kind: 'shockwave', x: o.x, y: Math.max(0.3, o.y), z: o.z, color: '#f59e0b', radius: o.radius * 3 });
      this.emitVfx({ kind: 'rubble_burst', x: o.x, y: Math.max(0.3, o.y), z: o.z, color: this.arena.groundColor, radius: o.radius * 2.4 });
      this.hurtProp(o, o.maxHp * 2);
      this.damagePillarsInRadius(o.x, o.z, o.radius + 1.5, damage);
    }
  }

  private updatePhysics(dt: number): void {
    for (const f of this.fighters) {
      // Vuelo activo si el luchador tiene vuelo en su JSON y no está lanzado/aturdido
      const canFly = Boolean(f.definition.flight?.enabled) && f.stunnedRemaining <= 0 && !f.launched && f.hp > 0;
      const energyCost = f.definition.flight?.energyCostPerSecond ?? 30;
      if (canFly && (f.targetAltitude > 0.25 || f.y > 0.3) && f.mana > 80) {
        const diff = f.targetAltitude - f.y;
        const vSpeed = f.definition.flight?.verticalSpeed ?? 8;
        const desiredVy = Math.max(-vSpeed, Math.min(vSpeed, diff * 3.2));
        f.vy += (desiredVy - f.vy) * Math.min(1, 6.5 * dt);
        f.isFlying = f.targetAltitude > 0.25 || f.y > 0.35;
        f.grounded = false;
        f.mana = Math.max(0, f.mana - energyCost * dt * 0.45);
      } else {
        // Gravedad real 3D
        f.isFlying = false;
        if (!f.grounded) {
          f.vy -= GRAVITY * dt;
        }
      }

      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.z += f.vz * dt;

      // Colisión contra el suelo real deformable por cráteres + rebotes múltiples estilo anime
      const groundY = this.getGroundHeightAt(f.x, f.z);
      if (f.y <= groundY) {
        const impactVy = Math.abs(f.vy);
        const hSpeed = Math.hypot(f.vx, f.vz);
        f.y = groundY;
        if (f.launched && (impactVy > 9.0 || hSpeed > 13.5)) {
          const slamDmg = Math.round(impactVy * 18 + hSpeed * 6);
          f.hp = Math.max(0, f.hp - slamDmg);
          f.metrics.damageTaken += slamDmg;
          const credit = this.getNearestEnemy(f);
          if (credit) credit.metrics.damageDealt += slamDmg;
          this.addCrater(f.x, f.z, Math.min(5.2, Math.max(2.0, impactVy * 0.22 + hSpeed * 0.08)), '#1f1916');
          this.addDecal('crack', f.x, f.z, Math.min(3.8, 1.8 + hSpeed * 0.07), '#171412', 0.72);
          this.emitVfx({ kind: 'shockwave', x: f.x, y: groundY + 0.18, z: f.z, color: '#f59e0b', radius: Math.min(6.2, 3.2 + hSpeed * 0.1) });
          this.emitVfx({ kind: 'dust_plume', x: f.x, y: groundY + 0.25, z: f.z, color: this.arena.groundColor, radius: Math.min(4.8, 2.4 + hSpeed * 0.09) });
          if (impactVy > 11.5) {
            this.emitEvent('damage', credit?.index, `¡${f.definition.name} rebota contra el suelo! (-${slamDmg})`, {
              value: slamDmg, worldX: f.x, worldY: groundY + 1.8, worldZ: f.z, isCrit: true,
            });
            this.hitStopRemaining = Math.max(this.hitStopRemaining, 0.055);
          }
          // Rebote tipo piedra en el agua: conserva inercia horizontal y vuelve a elevarse
          const skipPower = impactVy * 0.44 + hSpeed * 0.18;
          if (hSpeed > 14.5) {
            f.vy = Math.max(4.6, Math.min(13.0, skipPower));
            f.vx *= 0.68;
            f.vz *= 0.68;
            f.grounded = false;
            f.launched = true;
          } else if (impactVy > 11.5) {
            f.vy = Math.min(10.5, impactVy * 0.36);
            f.vx *= 0.58;
            f.vz *= 0.58;
            f.grounded = false;
            f.launched = false;
          } else {
            f.vy = 0;
            f.grounded = true;
            f.launched = false;
          }
        } else {
          f.vy = 0;
          f.grounded = true;
          f.launched = false;
        }
      }

      // Menor fricción aérea cuando sale despedido para que cruce gran parte de la arena
      const dragRate = f.launched ? -0.82 : f.grounded ? -5.4 : -2.25;
      const damping = Math.exp(dragRate * dt);
      f.vx *= damping;
      f.vz *= damping;

      // Colisión contra pilares (solo si está a su altura): los lanzamientos fuertes los atraviesan
      for (const p of this.pillars) {
        if (p.destroyed || f.y > p.height) continue;
        const dx = f.x - p.x;
        const dz = f.z - p.z;
        const dist = Math.hypot(dx, dz);
        const minDist = FIGHTER_RADIUS + p.radius;
        if (dist < minDist && dist > 0.001) {
          const speed = Math.hypot(f.vx, f.vz);
          if (speed > 8.5 && this.arena.pillarDestructible) {
            p.hp -= speed * (f.launched ? 180 : 95);
            if (p.hp <= 0) {
              p.destroyed = true;
              this.emitVfx({ kind: 'debris', x: p.x, y: 2.2, z: p.z, color: this.arena.groundColor, radius: 3.4 });
              this.emitVfx({ kind: 'dust_plume', x: p.x, y: 1.0, z: p.z, color: this.arena.groundColor, radius: 4.0 });
              this.emitEvent('pillar_break', undefined, '¡Un impacto destruye un pilar!');
              if (f.launched) {
                f.vx *= 0.78;
                f.vz *= 0.78;
              }
              continue;
            }
          }
          const overlap = minDist - dist;
          f.x += (dx / dist) * overlap;
          f.z += (dz / dist) * overlap;
        }
      }

      for (const o of this.props) {
        if (o.state !== 'idle' || f.y > o.height) continue;
        const dx = f.x - o.x;
        const dz = f.z - o.z;
        const dist = Math.hypot(dx, dz);
        const minDist = FIGHTER_RADIUS + o.radius;
        if (dist >= minDist || dist <= 0.001) continue;
        const speed = Math.hypot(f.vx, f.vz);
        if (speed > 8.5) this.hurtProp(o, speed * 110);
        // Sin vuelo, salta por encima en vez de quedarse atascado
        if (f.grounded && speed > 1) { f.vy = 6 + Math.min(9, o.height * 1.6); f.grounded = false; }
        f.x += (dx / dist) * (minDist - dist);
        f.z += (dz / dist) * (minDist - dist);
      }

      this.clampToArena(f);
    }

    // Separación 3D entre todos los luchadores (soporta 1v1 y 2v2)
    const minSep = FIGHTER_RADIUS * 2.1;
    for (let i = 0; i < this.fighters.length; i++) {
      for (let j = i + 1; j < this.fighters.length; j++) {
        const a = this.fighters[i];
        const b = this.fighters[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist < minSep && dist > 0.001) {
          const push = (minSep - dist) * 0.5;
          const nx = dx / dist;
          const nz = dz / dist;
          a.x -= nx * push;
          a.z -= nz * push;
          b.x += nx * push;
          b.z += nz * push;
        }
      }
    }
  }

  private clampToArena(f: FighterRuntime): void {
    const maxR = this.arena.radius - 1.3;
    const r = Math.hypot(f.x, f.z);
    if (r > maxR && r > 0.001) {
      const nx = f.x / r;
      const nz = f.z / r;
      const speed = Math.hypot(f.vx, f.vz);

      // Ring Out real en arenas abiertas (ej. Torneo de las Artes)
      if (this.arena.ringOut && f.launched && speed > 7.5 && f.hp > 0) {
        if (r > this.arena.radius + 0.35) {
          const credit = this.getNearestEnemy(f);
          f.hp = 0;
          f.deathStyle = 'ring_out';
          f.launched = false;
          f.isFlying = false;
          f.animState = 'ko';
          f.animTimer = 99;
          f.vx *= 0.45;
          f.vz *= 0.45;
          this.victoryReason = 'Ring Out';
          this.hitStopRemaining = Math.max(this.hitStopRemaining, 0.12);
          this.slowMoRemaining = Math.max(this.slowMoRemaining, 0.9);
          this.triggerImpactFrame('#38bdf8', true, 'speedlines', 0.24);
          this.triggerScreenCrack(50, 50, '#38bdf8', 1.2, 1.9);
          this.emitVfx({ kind: 'shockwave', x: f.x, y: Math.max(0.5, f.y + 0.8), z: f.z, color: '#38bdf8', radius: 9.0 });
          this.emitEvent('ring_out', credit?.index ?? f.index, `¡RING OUT! ${f.definition.name} cae fuera de la plataforma.`, {
            worldX: f.x, worldY: f.y + 2.4, worldZ: f.z, isCrit: true,
          });
          this.pushCommentary('ring_out', {
            actorName: credit?.definition.name ?? 'El rival',
            targetName: f.definition.name,
            ringOut: true,
          });
        }
        return;
      }

      if (f.launched && speed > 10.5) {
        const wallDmg = Math.round(speed * 18);
        f.hp = Math.max(0, f.hp - wallDmg);
        f.metrics.damageTaken += wallDmg;
        const credit = this.getNearestEnemy(f);
        if (credit) credit.metrics.damageDealt += wallDmg;
        this.emitVfx({ kind: 'rubble_burst', x: f.x, y: Math.max(0.8, f.y + 1.0), z: f.z, color: this.arena.groundColor, radius: 3.8 });
        this.emitVfx({ kind: 'dust_plume', x: f.x, y: Math.max(0.3, f.y * 0.4), z: f.z, color: this.arena.groundColor, radius: 4.0 });
        this.emitVfx({ kind: 'crimson_splatter', x: f.x, y: f.y + 1.2, z: f.z, dirX: -nx, dirZ: -nz, color: '#991b1b', radius: 1.5 });
        this.addDecal('crimson', f.x, f.z, 1.9, '#7f1d1d', 0.8);
        this.emitVfx({ kind: 'shockwave', x: f.x, y: Math.max(0.3, f.y + 0.8), z: f.z, color: this.arena.accentColor, radius: 5.5 });
        this.emitEvent('damage', credit?.index, `¡${f.definition.name} rebota contra el borde de la arena! (-${wallDmg})`, {
          value: wallDmg, worldX: f.x, worldY: f.y + 2.2, worldZ: f.z, isCrit: true,
        });
        f.vx *= -0.58;
        f.vz *= -0.58;
        f.vy = Math.max(f.vy, 4.5);
        this.hitStopRemaining = Math.max(this.hitStopRemaining, 0.07);
      }
      f.x = nx * maxR;
      f.z = nz * maxR;
    }
    const maxAlt = 24;
    if (f.y > maxAlt) {
      f.y = maxAlt;
      f.vy = Math.min(0, f.vy);
    }
  }

  private updateProjectiles(dt: number): void {
    const consumed = new Set<number>();

    // Colisión aérea proyectil-vs-proyectil entre bandos opuestos
    for (let i = 0; i < this.projectiles.length; i++) {
      if (consumed.has(i)) continue;
      const a = this.projectiles[i];
      const ownerA = this.fighters[a.ownerIndex];
      if (!ownerA) continue;
      for (let j = i + 1; j < this.projectiles.length; j++) {
        if (consumed.has(j)) continue;
        const b = this.projectiles[j];
        const ownerB = this.fighters[b.ownerIndex];
        if (!ownerB || ownerA.team === ownerB.team) continue;
        const dist = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
        if (dist <= a.radius + b.radius + 0.55) {
          consumed.add(i);
          consumed.add(j);
          const mx = (a.x + b.x) * 0.5;
          const my = (a.y + b.y) * 0.5;
          const mz = (a.z + b.z) * 0.5;
          this.emitVfx({ kind: 'shockwave', x: mx, y: my, z: mz, color: a.color, radius: 4.2 });
          this.emitVfx({ kind: 'burst', x: mx, y: my, z: mz, color: b.color, radius: 2.2 });
          this.hitStopRemaining = Math.max(this.hitStopRemaining, 0.035);
          this.emitEvent('clash', ownerA.index, '¡Los proyectiles chocan en el aire!', {
            worldX: mx, worldY: my + 0.6, worldZ: mz,
          });
          this.pushCommentary('clash', { actorName: ownerA.definition.name, targetName: ownerB.definition.name });
          break;
        }
      }
    }

    const next: ProjectileRuntime[] = [];
    for (let idx = 0; idx < this.projectiles.length; idx++) {
      if (consumed.has(idx)) continue;
      const p = this.projectiles[idx];
      const attacker = this.fighters[p.ownerIndex];

      // Curvatura guiada sutil para orbes de energía
      if (p.style === 'orb' && attacker) {
        const target = this.getNearestEnemy(attacker);
        if (target) {
          const speed = Math.max(1, Math.hypot(p.vx, p.vy, p.vz));
          const tx = target.x - p.x;
          const ty = target.y + 1.25 - p.y;
          const tz = target.z - p.z;
          const td = Math.max(0.01, Math.hypot(tx, ty, tz));
          const turn = Math.min(1, dt * 1.9);
          const nvx = p.vx + ((tx / td) * speed - p.vx) * turn;
          const nvy = p.vy + ((ty / td) * speed - p.vy) * turn;
          const nvz = p.vz + ((tz / td) * speed - p.vz) * turn;
          const ns = Math.max(0.01, Math.hypot(nvx, nvy, nvz));
          p.vx = (nvx / ns) * speed;
          p.vy = (nvy / ns) * speed;
          p.vz = (nvz / ns) * speed;
        }
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.remaining -= dt;

      let hit = false;
      if (p.y <= 0.15) {
        hit = true;
        this.emitVfx({ kind: 'burst', x: p.x, y: 0.25, z: p.z, color: p.color, radius: 1.5 });
      }

      if (!hit) {
        for (const pillar of this.pillars) {
          if (pillar.destroyed || p.y > pillar.height) continue;
          if (Math.hypot(p.x - pillar.x, p.z - pillar.z) <= pillar.radius + p.radius * 0.7) {
            hit = true;
            this.damagePillarsInRadius(p.x, p.z, 1.8, p.damage * 0.9, p.ownerIndex);
            this.emitVfx({ kind: 'burst', x: p.x, y: p.y, z: p.z, color: p.color, radius: 1.3 });
            break;
          }
        }
      }

      if (!hit) {
        for (const o of this.props) {
          if (o.state !== 'idle' || p.y > o.height + 0.6) continue;
          if (o.kind !== 'building' && o.kind !== 'house' && o.kind !== 'statue' && o.kind !== 'rock') continue;
          if (Math.hypot(p.x - o.x, p.z - o.z) <= o.radius + p.radius * 0.75) {
            hit = true;
            this.hurtProp(o, Math.max(950, p.damage * 1.15), p.ownerIndex);
            this.emitVfx({ kind: 'burst', x: p.x, y: p.y, z: p.z, color: p.color, radius: 1.6 });
            break;
          }
        }
      }

      if (!hit && attacker) {
        for (const target of this.getEnemies(attacker)) {
          const targetCenterY = target.y + 1.25;
          if (Math.hypot(p.x - target.x, p.y - targetCenterY, p.z - target.z) <= FIGHTER_RADIUS + p.radius + 0.3) {
            hit = true;
            this.applyHit(attacker, target, p.damage, p.damageType, p.abilityName, p.effects, p.color);
            break;
          }
        }
      }

      if (!hit && p.remaining > 0 && Math.hypot(p.x, p.z) < this.arena.radius + 3) {
        next.push(p);
      }
    }
    this.projectiles = next;
  }

  private updateBeamsAndClash(dt: number): void {
    // Actualizar orígenes
    for (const beam of this.beams) {
      const owner = this.fighters[beam.ownerIndex];
      beam.originX = owner.x;
      beam.originY = owner.y + 1.35;
      beam.originZ = owner.z;
    }

    // Detectar Beam Clash entre rayos de equipos opuestos (incluye FFA / Boss Raid)
    if (this.beams.length >= 2) {
      let b0: BeamRuntime | undefined;
      let b1: BeamRuntime | undefined;
      for (let i = 0; i < this.beams.length; i++) {
        for (let j = i + 1; j < this.beams.length; j++) {
          const tA = this.fighters[this.beams[i].ownerIndex]?.team;
          const tB = this.fighters[this.beams[j].ownerIndex]?.team;
          if (tA !== undefined && tB !== undefined && tA !== tB) {
            b0 = this.beams[i];
            b1 = this.beams[j];
            break;
          }
        }
        if (b0 && b1) break;
      }
      if (b0 && b1) {
        const f0 = this.fighters[b0.ownerIndex];
        const f1 = this.fighters[b1.ownerIndex];
        if (!this.beamClash) {
          this.beamClash = {
            active: true,
            progress: 0,
            x: (b0.originX + b1.originX) * 0.5,
            y: (b0.originY + b1.originY) * 0.5,
            z: (b0.originZ + b1.originZ) * 0.5,
            colorA: b0.color,
            colorB: b1.color,
            remaining: 3.0,
            powerA: b0.power,
            powerB: b1.power,
          };
          this.slowMoRemaining = 0.8;
          this.triggerImpactFrame(b0.color, true, 'speedlines', 0.2);
          this.emitEvent('transform', undefined, '¡CHOQUE DE ENERGÍA! Ambos rayos colisionan.');
        }

        const clash = this.beamClash;
        clash.remaining -= dt;
        const push0 = b0.power * (0.75 + f0.mana / f0.maxMana * 0.45) + this.rng.range(-180, 180);
        const push1 = b1.power * (0.75 + f1.mana / f1.maxMana * 0.45) + this.rng.range(-180, 180);
        const delta = (push0 - push1) / Math.max(1000, push0 + push1);
        clash.progress = Math.max(-1, Math.min(1, clash.progress + delta * dt * 2.4));

        const t = (clash.progress + 1) * 0.5;
        clash.x = f0.x + (f1.x - f0.x) * t;
        clash.y = f0.y + 1.35 + (f1.y - f0.y) * t;
        clash.z = f0.z + (f1.z - f0.z) * t;
        b0.endX = clash.x;
        b0.endY = clash.y;
        b0.endZ = clash.z;
        b1.endX = clash.x;
        b1.endY = clash.y;
        b1.endZ = clash.z;

        if (Math.abs(clash.progress) >= 0.98 || clash.remaining <= 0) {
          const team0Won = clash.progress >= 0;
          const winBeam = team0Won ? b0 : b1;
          const winner = team0Won ? f0 : f1;
          const loser = team0Won ? f1 : f0;
          const blastDamage = Math.round(1450 + Math.abs(clash.progress) * 900);

          this.emitEvent('damage', winner.index, `¡${winner.definition.name} GANA EL CHOQUE DE ENERGÍA!`, {
            value: blastDamage, worldX: loser.x, worldY: loser.y + 2.6, worldZ: loser.z, isCrit: true,
          });
          this.applyHit(winner, loser, blastDamage, winBeam.damageType, winBeam.abilityName, [
            { type: 'knockback', force: 22 },
          ], winBeam.color);
          this.addCrater(loser.x, loser.z, 5.2, winBeam.color);
          this.emitVfx({ kind: 'shockwave', x: clash.x, y: Math.max(0.4, clash.y), z: clash.z, color: winBeam.color, radius: 9.5 });
          this.triggerImpactFrame(winBeam.color, true, 'flash', 0.2);
          this.triggerScreenCrack(50, 50, winBeam.color, 1.25, 1.9);
          this.hitStopRemaining = 0.12;
          this.slowMoRemaining = 0.45;

          f0.activeBeamId = null;
          f1.activeBeamId = null;
          this.beams = this.beams.filter((b) => b.id !== b0.id && b.id !== b1.id);
          this.beamClash = null;
        }
        return;
      }
    }

    this.beamClash = null;
    const alive: BeamRuntime[] = [];
    for (const beam of this.beams) {
      beam.remaining -= dt;
      const attacker = this.fighters[beam.ownerIndex];
      const target = this.getNearestEnemy(attacker);
      if (!target) {
        attacker.activeBeamId = null;
        continue;
      }
      beam.endX = target.x;
      beam.endY = target.y + 1.35;
      beam.endZ = target.z;
      this.faceOpponent(attacker, target);

      beam.tickTimer -= dt;
      if (beam.tickTimer <= 0 && target.hp > 0) {
        beam.tickTimer = 0.28;
        const tickDmg = beam.damagePerSecond * 0.28;
        this.applyHit(attacker, target, tickDmg, beam.damageType, beam.abilityName, [{ type: 'knockback', force: 4.5 }], beam.color);
        this.damagePillarsInRadius(target.x, target.z, 2.8, tickDmg * 1.1, attacker.index);
      }

      if (beam.remaining > 0 && attacker.hp > 0) {
        alive.push(beam);
      } else {
        attacker.activeBeamId = null;
      }
    }
    this.beams = alive;
  }

  private updateMeteors(dt: number): void {
    const active: MeteorRuntime[] = [];
    for (const m of this.meteors) {
      m.vy -= 26 * dt;
      m.y += m.vy * dt;
      if (m.y <= m.radius * 0.4) {
        this.addCrater(m.x, m.z, m.impactRadius * 0.65, m.color);
        this.damagePillarsInRadius(m.x, m.z, m.impactRadius, m.damage * 0.9, m.ownerIndex);
        this.emitVfx({ kind: 'meteor_impact', x: m.x, y: 0.4, z: m.z, color: m.color, radius: m.impactRadius });
        this.emitVfx({ kind: 'dust_plume', x: m.x, y: 0.5, z: m.z, color: this.arena.groundColor, radius: m.impactRadius * 0.95 });
        this.emitElementalVfx(m.damageType, m.x, 0.3, m.z, m.color, m.impactRadius * 0.65);
        this.triggerImpactFrame(m.color, true, 'speedlines', 0.16);
        this.hitStopRemaining = Math.max(this.hitStopRemaining, 0.1);
        this.slowMoRemaining = Math.max(this.slowMoRemaining, 0.35);

        const attacker = this.fighters[m.ownerIndex];
        for (const defender of this.getEnemies(attacker)) {
          const dist = Math.hypot(defender.x - m.x, defender.z - m.z);
          if (dist <= m.impactRadius + FIGHTER_RADIUS) {
            this.applyHit(attacker, defender, m.damage, m.damageType, m.abilityName, m.effects, m.color);
          }
        }
      } else {
        active.push(m);
      }
    }
    this.meteors = active;
  }

  private updateSummons(dt: number): void {
    const alive: SummonRuntime[] = [];
    for (const s of this.summons) {
      s.remaining -= dt;
      if (s.remaining <= 0 || s.hp <= 0) continue;
      const owner = this.fighters[s.ownerIndex];
      const target = this.getNearestEnemy(owner);
      if (!target) continue;
      const dx = target.x - s.x;
      const dy = target.y - s.y;
      const dz = target.z - s.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 2.2) {
        const speed = 6.5;
        s.x += (dx / Math.max(0.01, dist)) * speed * dt;
        s.y += (dy / Math.max(0.01, dist)) * speed * dt;
        s.z += (dz / Math.max(0.01, dist)) * speed * dt;
      }
      s.attackCooldown -= dt;
      if (dist <= 3.2 && s.attackCooldown <= 0) {
        s.attackCooldown = 1.25;
        this.applyHit(owner, target, s.damage, 'dark', s.name, [], s.color);
      }
      alive.push(s);
    }
    this.summons = alive;
  }

  private updateArenaHazards(dt: number): void {
    if (this.arena.hazard.type === 'none' || this.arena.hazard.damagePerSecond <= 0) return;
    const innerR = this.arena.hazard.innerRadius ?? this.arena.radius - 3.5;
    for (const f of this.fighters) {
      // Quien vuela por encima del peligro evita la lava/anillo del suelo
      if (f.y < 1.2 && Math.hypot(f.x, f.z) > innerR && f.invulnerableRemaining <= 0) {
        const dmg = this.arena.hazard.damagePerSecond * dt;
        f.hp = Math.max(0, f.hp - dmg);
        f.metrics.damageTaken += dmg;
      }
    }
  }

  private applyDeathSequence(loser: FighterRuntime, winner: FighterRuntime): void {
    const info = this.lastKillInfo;
    const dx = info?.dirX ?? (loser.x - winner.x);
    const dz = info?.dirZ ?? (loser.z - winner.z);
    const len = Math.max(0.01, Math.hypot(dx, dz));
    const nx = dx / len;
    const nz = dz / len;

    loser.animState = 'ko';
    loser.animTimer = 99;
    loser.isFlying = false;
    loser.activeBeamId = null;

    const killColor = winner.activeForm?.auraColor ?? winner.definition.visual?.auraColor ?? '#ef4444';
    const primary = loser.activeForm?.primaryColor ?? loser.definition.visual?.primaryColor ?? '#7f1d1d';
    const accent = loser.activeForm?.accentColor ?? loser.definition.visual?.accentColor ?? '#f59e0b';

    // Estilo de muerte dramática (respetar Ring Out ya aplicado)
    if (loser.deathStyle === 'ring_out') {
      this.emitEvent('ko', loser.index, `¡${loser.definition.name} sale despedido fuera de la arena!`);
      this.pushCommentary('ko', { actorName: loser.definition.name, ringOut: true });
      return;
    }

    const dismemberChance = Math.max(0, Math.min(100, this.rules.dismemberChance ?? 55));
    const brutalHit = Boolean(info && (info.heavy || info.isCrit || info.damageType === 'true' || info.damageType === 'dark'));
    const brutal = dismemberChance > 0 && brutalHit && this.rng.chance(dismemberChance / 100);
    if (brutal) {
      loser.deathStyle = 'dismember';
      this.victoryReason = 'KO Brutal';
      this.triggerScreenCrack(50, 50, killColor, 1.15, 1.8);
      const candidates: FighterRuntime['detachedParts'] = [];
      if ((loser.activeForm?.weapon ?? loser.definition.visual?.weapon ?? 'none') !== 'none') {
        candidates.push('weapon');
      }
      candidates.push(this.rng.chance(0.5) ? 'rightArm' : 'leftArm');
      if (loser.definition.visual?.hasWings || loser.activeForm?.addWings) {
        candidates.push(this.rng.chance(0.5) ? 'rightWing' : 'leftWing');
      } else if (loser.definition.visual?.hasHorns || loser.activeForm?.addHorns) {
        candidates.push('horns');
      } else if (loser.definition.visual?.hasCrown || loser.activeForm?.addCrown) {
        candidates.push('crown');
      }
      for (const part of candidates) {
        if (!loser.detachedParts.includes(part)) {
          loser.detachedParts.push(part);
        }
        this.emitVfx({
          kind: 'dismember_burst',
          x: loser.x,
          y: loser.y + 1.3,
          z: loser.z,
          dirX: nx + this.rng.range(-0.6, 0.6),
          dirY: 0.75 + this.rng.range(0.1, 0.45),
          dirZ: nz + this.rng.range(-0.6, 0.6),
          color: primary,
          secondaryColor: accent,
          fighterIndex: loser.index,
          part,
          radius: 1.5,
        });
      }
    } else if (loser.launched || loser.y > 1.2) {
      loser.deathStyle = 'launch';
      loser.vx = nx * 16;
      loser.vz = nz * 16;
      loser.vy = Math.max(loser.vy, 9);
      loser.grounded = false;
    } else {
      loser.deathStyle = 'collapse';
    }

    this.emitVfx({ kind: 'death_shockwave', x: loser.x, y: Math.max(0.35, loser.y + 1.0), z: loser.z, color: killColor, radius: 11.5 });
    this.emitVfx({ kind: 'dust_plume', x: loser.x, y: 0.3, z: loser.z, color: this.arena.groundColor, radius: 5.5 });
    this.emitVfx({ kind: 'crimson_splatter', x: loser.x, y: loser.y + 1.25, z: loser.z, dirX: nx, dirZ: nz, color: '#991b1b', radius: 2.35 });
    this.addDecal('crimson', loser.x + nx * 0.6, loser.z + nz * 0.6, 3.0, '#6b0a0a', 0.9);
    this.addDecal('crack', loser.x, loser.z, 3.6, '#141110', 0.8);
    this.addCrater(loser.x, loser.z, 3.8, killColor);
    this.emitEvent('ko', loser.index, brutal ? `¡Golpe mortal brutal sobre ${loser.definition.name}!` : `¡${loser.definition.name} cae derrotado!`);
    this.pushCommentary('ko', { actorName: loser.definition.name });
  }

  private finishByKO(): void {
    const aliveTeams = this.getLivingTeams();
    this.hitStopRemaining = Math.max(this.hitStopRemaining, 0.14);
    this.koSlowMoRemaining = 1.9;
    this.slowMoRemaining = 0.8;

    if (aliveTeams.length === 0) {
      this.winnerIndex = 'draw';
      this.winnerTeam = 'draw';
      this.victoryReason = 'Doble KO';
      for (const f of this.fighters) {
        const foe = this.fighters.find((x) => x.team !== f.team) ?? this.fighters[0];
        if (f.deathStyle === 'none') this.applyDeathSequence(f, foe);
      }
    } else {
      const winTeam = aliveTeams[0];
      const winners = this.getLivingTeam(winTeam);
      this.winnerTeam = winTeam;
      this.winnerIndex = winners[0].index;
      if (!this.victoryReason || this.victoryReason === 'KO') {
        this.victoryReason = 'KO';
      }
      for (const f of this.fighters.filter((x) => x.team !== winTeam)) {
        if (f.deathStyle === 'none') this.applyDeathSequence(f, winners[0]);
      }
      for (const w of winners) {
        w.animState = 'victory';
        w.animTimer = 99;
        w.animDuration = 99;
      }
    }

    this.beams = [];
    this.beamClash = null;
    this.phase = 'FINISHED';
    this.finalizeMatch();
  }

  private resolveTimeLimitWinner(): void {
    const teams = Array.from(new Set(this.fighters.map((f) => f.team)));
    const scores = teams.map((t) => {
      const members = this.fighters.filter((f) => f.team === t);
      const pct =
        members.reduce((s, f) => s + f.hp, 0) /
        Math.max(1, members.reduce((s, f) => s + f.maxHp, 0));
      return { team: t, pct, members };
    });
    scores.sort((a, b) => b.pct - a.pct);

    if (scores.length >= 2 && Math.abs(scores[0].pct - scores[1].pct) < 0.005) {
      this.winnerIndex = 'draw';
      this.winnerTeam = 'draw';
      this.victoryReason = 'Empate por tiempo';
    } else {
      this.winnerTeam = scores[0].team;
      this.winnerIndex = scores[0].members[0].index;
      this.victoryReason = 'Decisión por salud restante';
      scores[0].members.forEach((f) => {
        if (f.hp > 0) {
          f.animState = 'victory';
          f.animTimer = 99;
          f.animDuration = 99;
        }
      });
    }
    this.beams = [];
    this.beamClash = null;
    this.phase = 'FINISHED';
    this.finalizeMatch();
  }

  private finalizeMatch(): void {
    if (this.finishedEmitted) return;
    this.finishedEmitted = true;
    const winnerFighter =
      this.winnerIndex !== 'draw' && this.winnerIndex !== null
        ? this.fighters[this.winnerIndex]
        : null;
    const label =
      this.winnerTeam === 'draw' || this.winnerTeam === null
        ? 'Empate técnico'
        : this.teamMode === '2v2'
        ? `¡El Equipo ${this.winnerTeam === 0 ? 'Azul' : 'Rojo'} gana el combate! (${this.victoryReason})`
        : this.teamMode === 'boss_raid'
        ? this.winnerTeam === 0
          ? `¡EL JEFE ${this.fighters[0].definition.name} arrasa con el escuadrón! (${this.victoryReason})`
          : `¡El Escuadrón de Héroes derrota al Jefe! (${this.victoryReason})`
        : `¡${winnerFighter?.definition.name ?? 'Ganador'} gana el combate! (${this.victoryReason})`;
    this.emitEvent('victory', winnerFighter?.index, label);
    this.pushCommentary('victory', {
      actorName:
        this.teamMode === 'boss_raid' && this.winnerTeam === 1
          ? 'El Escuadrón'
          : winnerFighter?.definition.name ?? 'Empate',
      arenaName: this.arena.name,
    });
    this.onFinish?.(this.buildRecord());
  }
}
