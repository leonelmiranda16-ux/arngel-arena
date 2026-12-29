/**
 * Tipos centrales y constantes del motor data-driven de Ultimate Battle Arena.
 * Ningún personaje concreto se referencia aquí.
 */

export const SUPPORTED_DAMAGE_TYPES = [
  'physical',
  'fire',
  'ice',
  'lightning',
  'dark',
  'holy',
  'arcane',
  'poison',
  'true',
] as const;
export type DamageType = (typeof SUPPORTED_DAMAGE_TYPES)[number];

export const SUPPORTED_EFFECT_TYPES = [
  'damage',
  'heal',
  'regeneration',
  'shield',
  'burn',
  'freeze',
  'poison',
  'stun',
  'knockback',
  'teleport',
  'summon',
  'transformation',
  'invisibility',
  'lifesteal',
  'invulnerability',
  'time_slow',
  // Alias compatibles con el esquema simple del documento
  'increase_damage',
  'increase_speed',
  'defense_up',
  'counter',
] as const;
export type EffectType = (typeof SUPPORTED_EFFECT_TYPES)[number];

export const SUPPORTED_ABILITY_CATEGORIES = [
  'physical',
  'melee',
  'ranged',
  'projectile',
  'beam',
  'meteor',
  'magic',
  'aoe',
  'transformation',
  'regeneration',
  'summon',
  'teleport',
  'defense',
  'counter',
  'control',
  'environment',
  'passive',
  'buff',
] as const;
export type AbilityCategory = (typeof SUPPORTED_ABILITY_CATEGORIES)[number];

export const SUPPORTED_AI_PROFILES = [
  'aggressive',
  'defensive',
  'tactical',
  'balanced',
  'berserker',
  'adaptive',
] as const;
export type AIProfile = (typeof SUPPORTED_AI_PROFILES)[number];

export const SUPPORTED_WEAPONS = [
  'greatsword',
  'dual_blades',
  'staff',
  'pistols',
  'scythe',
  'spear',
  'gauntlets',
  'daggers',
  'katana',
  'hammer',
  'axe',
  'trident',
  'claws',
  'bow',
  'fan',
  'whip',
  'rapier',
  'club',
  'sickles',
  'none',
] as const;
export type WeaponStyle = (typeof SUPPORTED_WEAPONS)[number];

/**
 * Animaciones de cuerpo disponibles para habilidades.
 * Las 8 originales + 10 del sistema extendido + 10 del Motor Gráfico 2.0
 * (golpes de impacto, evasión acrobática, poses heroicas y teleportación).
 */
export const SUPPORTED_ANIMATIONS = [
  'slash',
  'thrust',
  'cast',
  'slam',
  'dash',
  'transform',
  'guard',
  'shoot',
  // Sistema extendido de animaciones
  'flurry', // ráfaga de golpes a velocidad absurda
  'uppercut', // gancho ascendente que eleva al rival
  'kick', // patada giratoria
  'sprint', // arranque supersónico
  'vibrate', // vibración molecular (intangibilidad)
  'spin', // giro tornado
  'dive', // picado aéreo
  'clap', // aplauso sónico
  'charge', // carga de energía arrodillado
  'flyer', // vuelo horizontal con puño extendido
  // Motor Gráfico 2.0
  'cross_punch', // directo cruzado con rotación de cadera
  'hammer_fist', // martillazo doble descendente
  'flying_knee', // rodilla voladora en salto
  'axe_kick', // patada descendente tipo hacha
  'rapid_kicks', // patadas ametralladora alternadas
  'backflip', // voltereta atrás evasiva
  'slide', // deslizamiento bajo por el suelo
  'super_pose', // pose heroica de aterrizaje (puños en cadera)
  'energy_push', // empuje de energía con ambas palmas
  'warp_strike', // desaparición y reaparición golpeando
] as const;
export type AbilityAnimation = (typeof SUPPORTED_ANIMATIONS)[number];

/**
 * Efectos visuales (VFX) que puede declarar una habilidad vía "visual.effect".
 * Se combinan con la animación del cuerpo y con el daño elemental automático.
 */
export const SUPPORTED_VFX_EFFECTS = [
  'none',
  'speed_lines', // líneas de velocidad alrededor del usuario
  'speed_clones', // abanico de imágenes fantasma tras el arranque
  'speed_tunnel', // túnel de anillos de velocidad
  'lightning_nova', // nova de relámpagos radiales
  'sky_lightning', // rayo colosal cayendo del cielo
  'sonic_ring', // anillo sónico expandiéndose a gran velocidad
  'time_distortion', // burbuja de distorsión temporal persistente
  'tornado', // torbellino ascendente
  'lightning_orb', // orbe eléctrico con anillos orbitales
  'wind_gust', // ráfaga de viento con líneas de corriente
  'electric_aura', // jaula de chispas alrededor del usuario
  'clone_flurry', // fantasmas golpeando al objetivo desde varios ángulos
  // Motor Gráfico 2.0
  'shockwave_dome', // domo de onda expansiva (masa infinita)
  'molecular_phase', // vibración molecular con ecos fantasma
  'time_remnant', // remanentes temporales estáticos del usuario
  'flame_burst', // explosión ígnea con brasas GPU
  'frost_nova', // nova de escarcha con cristales
  'arcane_sigil', // sigilo arcano giratorio bajo el objetivo
  'black_hole', // implosión de vacío que atrae partículas
  'solar_flare', // destello solar colosal
  'chain_lightning', // relámpago encadenado usuario -> rival -> alrededores
  'speed_storm', // tormenta circular de relámpagos (Fuerza de Velocidad)
  'blade_cyclone', // ciclón de filos orbitando al usuario
  'energy_geyser', // géiser de energía eruptando bajo el objetivo
] as const;
export type VfxEffectName = (typeof SUPPORTED_VFX_EFFECTS)[number];

export type PreferredDistance = 'close' | 'medium' | 'far';

export type BattlePhase = 'PREPARING' | 'LOADING' | 'INTRO' | 'FIGHTING' | 'FINISHED';

export type BattleRuleMode = 'original' | 'balanced';

export type BattleMode = '1v1' | '2v2' | 'ffa' | 'boss_raid' | 'survival';

export type CameraMode = 'dynamic' | 'dynamic_action' | 'dynamic_aerial' | 'overhead' | 'free';

export interface CharacterStats {
  health: number;
  mana: number;
  stamina: number;
  strength: number;
  speed: number;
  defense: number;
  agility: number;
  intelligence: number;
}

export interface CharacterCombatConfig {
  aggression: number; // 0-100
  defensive_behavior: number; // 0-100
  preferred_distance: PreferredDistance;
  combat_intelligence: number; // 0-100
}

export interface CharacterFlightConfig {
  enabled: boolean;
  maxAltitude: number; // metros
  hoverAltitude?: number;
  verticalSpeed?: number;
  energyCostPerSecond?: number;
}

export interface CharacterVisualConfig {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  auraColor: string;
  weapon: WeaponStyle;
  scale?: number;
  hasCape?: boolean;
  hasHorns?: boolean;
  hasCrown?: boolean;
  hasWings?: boolean;
  silhouette?: 'slender' | 'standard' | 'heavy' | 'mystic';
}

export interface TransformationStage {
  id: string;
  name: string;
  hpThreshold: number; // 0-1 (se activa cuando HP% <= umbral)
  duration?: number; // 0 o undefined = permanente hasta KO
  powerMultiplier: number;
  speedMultiplier: number;
  defenseMultiplier: number;
  healPercent?: number;
  scaleBoost?: number;
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  auraColor: string;
  eyeColor?: string;
  addWings?: boolean;
  addHorns?: boolean;
  addCrown?: boolean;
  addHalo?: boolean;
  hairSpikeLevel?: number; // 0-2
  weapon?: WeaponStyle; // arma que empuña en esta fase
  fx?: import('../rendering/TransformFx').TransformationFx;
}

export interface AbilityEffectDefinition {
  type: EffectType;
  value?: number;
  damageType?: DamageType;
  duration?: number;
  damagePerSecond?: number;
  healPerSecond?: number;
  force?: number;
  multiplier?: number;
  ratio?: number;
  summonName?: string;
  summonColor?: string;
}

export interface AbilityDefinition {
  minStage?: number; // fase desde la que se desbloquea (0 = base)
  maxStage?: number; // última fase en la que se puede usar
  id: string;
  name: string;
  category: AbilityCategory;
  target: 'enemy' | 'self' | 'area';
  damage?: number;
  damageType?: DamageType;
  range: number;
  radius?: number;
  powerScale?: number; // 0.6 - 3.5 para poderes colosales
  duration?: number;
  cooldown: number;
  mana_cost: number;
  stamina_cost?: number;
  accuracy?: number; // 0-100
  condition?: 'always' | 'low_hp' | 'high_hp' | 'enemy_close' | 'enemy_far' | 'enemy_casting';
  effects: AbilityEffectDefinition[];
  visual?: {
    effect?: VfxEffectName;
    animation?: AbilityAnimation;
    color?: string;
    fx?: import('../rendering/AbilityFx').AbilityFxSpec;
    beamWidth?: number;
  };
  description?: string;
}

export interface CharacterDefinition {
  id: string;
  name: string;
  universe: string;
  description: string;
  stats: CharacterStats;
  combat: CharacterCombatConfig;
  flight?: CharacterFlightConfig;
  transformations?: TransformationStage[];
  abilities: AbilityDefinition[];
  passives: string[];
  resistances: DamageType[];
  weaknesses: DamageType[];
  ai_profile: AIProfile;
  visual?: CharacterVisualConfig;
}

export interface ArenaHazardConfig {
  type: 'lava_edge' | 'storm' | 'void_ring' | 'none';
  damagePerSecond: number;
  innerRadius?: number;
}

export interface ArenaDefinition {
  id: string;
  name: string;
  theme:
    | 'colosseum'
    | 'ruined_city'
    | 'forest'
    | 'desert'
    | 'inferno'
    | 'futuristic'
    | 'tournament'
    | 'night_city'
    | 'collapsing_planet'
    | 'sky_citadel'
    | 'frozen_abyss'
    | 'dojo_temple';
  description: string;
  radius: number;
  skyColor: string;
  fogColor: string;
  fogDensity: number;
  groundColor: string;
  accentColor: string;
  ambientLightColor: string;
  groundLightColor: string;
  keyLightColor: string;
  keyLightIntensity: number;
  pillarCount: number;
  pillarDestructible: boolean;
  weather: 'clear' | 'dust' | 'embers' | 'fireflies' | 'ash' | 'sparks' | 'rain';
  ringOut?: boolean;
  hazard: ArenaHazardConfig;
  spawnDistance: number;
}

export interface BattleRules {
  mode: BattleRuleMode;
  timeLimit: number; // segundos, 0 = sin límite
  seed: number;
  teamMode?: BattleMode;
  survivalWave?: number;
  startingHpRatio?: number;
  dismemberChance?: number; // 0..100
  warmupEnabled?: boolean;
}

export interface StatusEffectInstance {
  id: string;
  type: EffectType;
  label: string;
  remaining: number;
  duration: number;
  value: number;
  color: string;
  sourceId: string;
}

export interface SummonRuntime {
  id: string;
  ownerIndex: number;
  name: string;
  color: string;
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  remaining: number;
  attackCooldown: number;
  damage: number;
}

export interface ProjectileRuntime {
  id: string;
  ownerIndex: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  color: string;
  damage: number;
  damageType: DamageType;
  abilityName: string;
  effects: AbilityEffectDefinition[];
  remaining: number;
  style: 'orb' | 'bolt' | 'slash' | 'beam';
}

export interface BeamRuntime {
  id: string;
  ownerIndex: number;
  originX: number;
  originY: number;
  originZ: number;
  endX: number;
  endY: number;
  endZ: number;
  width: number;
  color: string;
  abilityName: string;
  damagePerSecond: number;
  damageType: DamageType;
  power: number;
  remaining: number;
  duration: number;
  effects: AbilityEffectDefinition[];
  tickTimer: number;
}

export interface BeamClashRuntime {
  active: boolean;
  progress: number; // -1 (gana J2) a +1 (gana J1)
  x: number;
  y: number;
  z: number;
  colorA: string;
  colorB: string;
  remaining: number;
  powerA: number;
  powerB: number;
}

export interface MeteorRuntime {
  id: string;
  ownerIndex: number;
  x: number;
  y: number;
  z: number;
  vy: number;
  targetX: number;
  targetZ: number;
  radius: number;
  impactRadius: number;
  color: string;
  damage: number;
  damageType: DamageType;
  abilityName: string;
  effects: AbilityEffectDefinition[];
}

export interface CraterRuntime {
  id: number;
  x: number;
  z: number;
  radius: number;
  color: string;
  intensity: number;
}

export interface BattleDecalRuntime {
  id: number;
  kind: 'crimson' | 'scorch' | 'crack';
  x: number;
  z: number;
  radius: number;
  rotation: number;
  color: string;
  opacity: number;
}

export interface ActiveTransformCinematic {
  fighterIndex: number;
  name: string;
  color: string;
  stage: number;
  act: 'charge' | 'burst' | 'reveal';
  remaining: number;
  duration: number;
}

export interface DomainExpansionRuntime {
  ownerIndex: number;
  name: string;
  color: string;
  secondaryColor: string;
  remaining: number;
  duration: number;
  x: number;
  z: number;
}

export type FinisherKind = 'slash' | 'void' | 'orbital' | 'meteor' | 'impact';

export interface FinisherCinematicRuntime {
  winnerIndex: number;
  loserIndex: number;
  kind: FinisherKind;
  abilityName: string;
  color: string;
  remaining: number;
  duration: number;
}

export interface AbilityCalloutRuntime {
  id: number;
  fighterIndex: number;
  fighterName: string;
  abilityName: string;
  color: string;
  remaining: number;
  duration: number;
}

export interface ImpactFrameRuntime {
  id: number;
  color: string;
  invert: boolean;
  style: 'flash' | 'speedlines' | 'slash';
  remaining: number;
  duration: number;
}

export interface ScreenCrackRuntime {
  id: number;
  x: number; // 0..100%
  y: number; // 0..100%
  color: string;
  intensity: number;
  remaining: number;
  duration: number;
}

export interface CommentaryRuntime {
  id: number;
  text: string;
  voiceText?: string;
  priority: number;
  remaining: number;
  duration: number;
}

export interface RivalryBanterRuntime {
  title: string;
  lineA: string;
  lineB: string;
  isIconic: boolean;
}

export interface ArenaPillarRuntime {
  id: number;
  x: number;
  z: number;
  radius: number;
  height: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
}

export type FighterAnimState =
  | 'idle'
  | 'run'
  | 'attack_slash'
  | 'attack_thrust'
  | 'attack_flurry'
  | 'attack_uppercut'
  | 'attack_kick'
  | 'cast'
  | 'slam'
  | 'shoot'
  | 'guard'
  | 'dodge'
  | 'sprint'
  | 'vibrate'
  | 'spin'
  | 'dive'
  | 'clap'
  | 'charge'
  | 'flyer'
  | 'attack_cross'
  | 'attack_hammer'
  | 'attack_knee'
  | 'attack_axekick'
  | 'attack_rapidkick'
  | 'backflip'
  | 'slide'
  | 'super_pose'
  | 'energy_push'
  | 'warp_strike'
  | 'transform'
  | 'hit'
  | 'ko'
  | 'victory';

export type AIStateName =
  | 'PROBE'
  | 'APPROACH'
  | 'RETREAT'
  | 'STRAFE'
  | 'PRESSURE'
  | 'DEFEND'
  | 'DODGE'
  | 'COUNTER'
  | 'RECOVER'
  | 'FINISHER';

export interface FighterMetrics {
  damageDealt: number;
  damageTaken: number;
  transformedDamageDealt?: number;
  maxCombo?: number;
  abilitiesUsed: number;
  abilitiesMissed: number;
  dodges: number;
  blocks: number;
  transformations: number;
  strategySwitches: number;
  abilityBreakdown: Record<string, number>;
  aiDecisionCounts: Record<string, number>;
}

export interface AIPlanRuntime {
  kind: 'stun_rush_slam' | 'bait_counter' | 'pillar_corner' | 'pressure_finisher';
  step: number; // 0, 1, 2
  expiresAt: number;
  label: string;
  targetAbilityId?: string;
}

export interface FighterRuntime {
  flee?: { reason: 'transform' | 'heal'; remaining: number } | null;
  transformFleeStageId?: string;
  healFleeCooldown?: number;
  breathUsed?: boolean;
  chasing?: boolean;
  grab?: { propId: number; phase: 'approach' | 'lift'; time: number; hpAtStart: number } | null;
  throwCooldown?: number;
  aiReadiness?: number;
  aiReadinessAnnounced?: boolean;
  aiExchanges?: number;
  aiMoveMemory?: Record<string, number>;
  aiMoveMemoryAnnounced?: string[];
  aiPlan?: AIPlanRuntime | null;
  aiPlanCooldown?: number;
  aiCounterReady?: { until: number; targetIndex: number; reason: string } | null;
  aiFlightUntil?: number;
  aiFlightCooldown?: number;
  aiLastComboHitAt?: number;
  aiCloseLossScore?: number;
  aiCoverSeekingUntil?: number;
  aiLastShiftAt?: number;
  index: number;
  team: number;
  definition: CharacterDefinition;
  isBoss?: boolean;
  bossPhase?: number;
  bossMaxPhases?: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  moveDirX: number;
  moveDirZ: number;
  grounded: boolean;
  isFlying: boolean;
  targetAltitude: number;
  launched: boolean;
  facing: number; // radianes en XZ
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  stamina: number;
  maxStamina: number;
  shield: number;
  stats: CharacterStats;
  cooldowns: Record<string, number>;
  statuses: StatusEffectInstance[];
  transformed: boolean;
  transformRemaining: number;
  transformStage: number; // 0 = base, 1 = Fase 1, 2 = Fase 2...
  transformStageName: string;
  activeForm: TransformationStage | null;
  triggeredStageIds: string[];
  battleDamageLevel: number; // 0-1 daño visual acumulado
  rage: number; // 0-100 medidor de furia
  detachedParts: Array<'leftArm' | 'rightArm' | 'leftWing' | 'rightWing' | 'weapon' | 'horns' | 'crown'>;
  deathStyle: 'none' | 'collapse' | 'launch' | 'dismember' | 'ring_out';
  invulnerableRemaining: number;
  invisibleRemaining: number;
  guarding: boolean;
  guardRemaining: number;
  dodgeRemaining: number;
  stunnedRemaining: number;
  hitstunRemaining: number;
  animState: FighterAnimState;
  animTimer: number;
  animDuration: number;
  attackLockRemaining: number;
  activeBeamId: string | null;
  aiState: AIStateName;
  aiDecisionTimer: number;
  aiStrafeDir: number;
  aiThreatMemory: Partial<Record<DamageType, number>>;
  comboCount: number;
  comboTimer: number;
  lastMeleeSwingTime: number;
  lastAbilityUsed: string | null;
  lastActionLabel: string;
  metrics: FighterMetrics;
}

export type BattleEventKind =
  | 'phase'
  | 'ability'
  | 'damage'
  | 'heal'
  | 'status'
  | 'dodge'
  | 'block'
  | 'miss'
  | 'transform'
  | 'summon'
  | 'pillar_break'
  | 'ai_shift'
  | 'clash'
  | 'domain'
  | 'finisher'
  | 'ring_out'
  | 'boss_phase'
  | 'dismember'
  | 'ko'
  | 'victory';

export interface BattleEvent {
  id: number;
  time: number;
  kind: BattleEventKind;
  actorIndex?: number;
  message: string;
  value?: number;
  damageType?: DamageType;
  worldX?: number;
  worldY?: number;
  worldZ?: number;
  isCrit?: boolean;
  isWeakness?: boolean;
  isResisted?: boolean;
  badge?: string;
}

export interface VFXTrigger {
  id: number;
  abilityFx?: Required<import('../rendering/AbilityFx').AbilityFxSpec>;
  kind:
    | 'ability_fx'
    | 'burst'
    | 'slash'
    | 'slash_arc'
    | 'shockwave'
    | 'teleport'
    | 'beam'
    | 'heal'
    | 'transform'
    | 'transform_pillar'
    | 'evolution_burst'
    | 'debris'
    | 'rubble_burst'
    | 'crimson_splatter'
    | 'dismember_burst'
    | 'death_shockwave'
    | 'dust_plume'
    | 'ice_spikes'
    | 'lightning_arc'
    | 'fire_vortex'
    | 'void_implosion'
    | 'holy_lance'
    | 'poison_cloud'
    | 'afterimage'
    | 'ground_crack'
    | 'freeze'
    | 'lightning'
    | 'crater'
    | 'meteor_impact'
    | 'melee_clash'
    | 'domain_open'
    | 'finisher_burst'
    // Nuevos VFX del sistema extendido
    | 'speed_lines'
    | 'speed_clones'
    | 'speed_tunnel'
    | 'lightning_nova'
    | 'sky_lightning'
    | 'sonic_ring'
    | 'time_distortion'
    | 'tornado'
    | 'lightning_orb'
    | 'wind_gust'
    | 'electric_aura'
    | 'clone_flurry'
    // Motor Gráfico 2.0
    | 'shockwave_dome'
    | 'molecular_phase'
    | 'time_remnant'
    | 'flame_burst'
    | 'frost_nova'
    | 'arcane_sigil'
    | 'black_hole'
    | 'solar_flare'
    | 'chain_lightning'
    | 'speed_storm'
    | 'blade_cyclone'
    | 'energy_geyser';
  x: number;
  y: number;
  z: number;
  targetX?: number;
  targetY?: number;
  targetZ?: number;
  dirX?: number;
  dirY?: number;
  dirZ?: number;
  color: string;
  radius?: number;
  fighterIndex?: number;
  part?: 'leftArm' | 'rightArm' | 'leftWing' | 'rightWing' | 'weapon' | 'horns' | 'crown';
  secondaryColor?: string;
}

export interface BattleSnapshot {
  phase: BattlePhase;
  time: number;
  countdownValue: number; // 3, 2, 1, 0 ("PELEA")
  teamMode: BattleMode;
  winnerIndex: number | 'draw' | null;
  winnerTeam: number | 'draw' | null;
  victoryReason: string;
  seed: number;
  survivalWave?: number;
  arena: ArenaDefinition;
  rules: BattleRules;
  fighters: FighterRuntime[];
  projectiles: ProjectileRuntime[];
  beams: BeamRuntime[];
  beamClash: BeamClashRuntime | null;
  meteors: MeteorRuntime[];
  craters: CraterRuntime[];
  decals: BattleDecalRuntime[];
  transformCinematic: ActiveTransformCinematic | null;
  domainExpansion: DomainExpansionRuntime | null;
  finisherCinematic: FinisherCinematicRuntime | null;
  abilityCallout: AbilityCalloutRuntime | null;
  impactFrame: ImpactFrameRuntime | null;
  screenCrack: ScreenCrackRuntime | null;
  commentary: CommentaryRuntime | null;
  rivalryBanter: RivalryBanterRuntime | null;
  summons: SummonRuntime[];
  pillars: ArenaPillarRuntime[];
  props: import('../core/Props').PropRuntime[];
  intensityPhase: 'tanteo' | 'warmup' | 'escalation' | 'climax';
  powerUnlockPct: number; // 0..100
  hitStopActive: boolean;
  slowMoActive: boolean;
  koSlowMoActive: boolean;
  recentEvents: BattleEvent[];
  totalEvents: number;
}

export interface BattleRecord {
  id: string;
  timestamp: number;
  teamMode?: BattleMode;
  teamAIds?: string[];
  teamBIds?: string[];
  fighterIds: [string, string];
  fighterNames: [string, string];
  arenaId: string;
  arenaName: string;
  winnerId: string | 'draw';
  winnerName: string;
  victoryReason: string;
  duration: number;
  seed: number;
  ruleMode: BattleRuleMode;
  finalHp: [number, number];
  maxHp: [number, number];
  metrics: [FighterMetrics, FighterMetrics];
  keyEvents: BattleEvent[];
}

export interface TierListEntry {
  characterId: string;
  characterName: string;
  universe: string;
  primaryColor: string;
  tier: 'S' | 'A' | 'B' | 'C';
  wins: number;
  losses: number;
  draws: number;
  matches: number;
  winRate: number;
  avgDamage: number;
  transformedDamageShare: number;
  transformRate: number;
  maxCombo: number;
}

export interface EloEntry {
  characterId: string;
  characterName: string;
  rating: number;
  wins: number;
  losses: number;
  draws: number;
  streak: number;
  bestStreak: number;
  peakRating: number;
}

export interface HeadToHeadRecord {
  key: string;
  idA: string;
  idB: string;
  winsA: number;
  winsB: number;
  draws: number;
  totalMatches: number;
  avgDuration: number;
  lastWinnerId: string | null;
}

export interface RankingState {
  elos: Record<string, EloEntry>;
  rivalries: Record<string, HeadToHeadRecord>;
}

export interface TournamentMatch {
  id: string;
  round: number;
  matchIndex: number;
  fighter1Id: string | null;
  fighter2Id: string | null;
  winnerId: string | null;
  recordId: string | null;
  completed: boolean;
  scoreLabel?: string;
}

export interface TournamentState {
  id: string;
  name: string;
  format: 'single_elimination' | 'round_robin';
  arenaId: string;
  ruleMode: BattleRuleMode;
  participantIds: string[];
  matches: TournamentMatch[];
  championId: string | null;
  standings: Record<string, { wins: number; losses: number; damageDealt: number; damageTaken: number }>;
  createdAt: number;
}

export const ANIMATION_LABELS: Record<AbilityAnimation, string> = {
  slash: 'Tajo',
  thrust: 'Puñalada/Embestida',
  cast: 'Lanzamiento mágico',
  slam: 'Golpe al suelo',
  dash: 'Esquiva/Arranque',
  transform: 'Transformación',
  guard: 'Guardia',
  shoot: 'Disparo',
  flurry: 'Ráfaga de golpes',
  uppercut: 'Gancho ascendente',
  kick: 'Patada giratoria',
  sprint: 'Carrera supersónica',
  vibrate: 'Vibración molecular',
  spin: 'Giro tornado',
  dive: 'Picado aéreo',
  clap: 'Aplauso sónico',
  charge: 'Carga de energía',
  flyer: 'Vuelo con puño al frente',
  cross_punch: 'Directo cruzado',
  hammer_fist: 'Martillazo doble',
  flying_knee: 'Rodilla voladora',
  axe_kick: 'Patada de hacha',
  rapid_kicks: 'Patadas ametralladora',
  backflip: 'Voltereta evasiva',
  slide: 'Deslizamiento',
  super_pose: 'Pose heroica',
  energy_push: 'Empuje de energía',
  warp_strike: 'Golpe teletransportado',
};

export const VFX_EFFECT_LABELS: Record<VfxEffectName, string> = {
  none: 'Automático',
  speed_lines: 'Líneas de velocidad',
  speed_clones: 'Imágenes fantasma',
  speed_tunnel: 'Túnel de velocidad',
  lightning_nova: 'Nova de relámpagos',
  sky_lightning: 'Rayo del cielo',
  sonic_ring: 'Anillo sónico',
  time_distortion: 'Distorsión temporal',
  tornado: 'Torbellino',
  lightning_orb: 'Orbe eléctrico',
  wind_gust: 'Ráfaga de viento',
  electric_aura: 'Aura eléctrica',
  clone_flurry: 'Clones golpeando',
  shockwave_dome: 'Domo de onda expansiva',
  molecular_phase: 'Fase molecular',
  time_remnant: 'Remanentes temporales',
  flame_burst: 'Explosión ígnea',
  frost_nova: 'Nova de escarcha',
  arcane_sigil: 'Sigilo arcano',
  black_hole: 'Agujero negro',
  solar_flare: 'Destello solar',
  chain_lightning: 'Relámpago encadenado',
  speed_storm: 'Tormenta de velocidad',
  blade_cyclone: 'Ciclón de filos',
  energy_geyser: 'Géiser de energía',
};

export const AI_PROFILE_LABELS: Record<AIProfile, string> = {
  aggressive: 'Agresivo',
  defensive: 'Defensivo',
  tactical: 'Táctico',
  balanced: 'Equilibrado',
  berserker: 'Berserker',
  adaptive: 'Adaptativo',
};

export const DAMAGE_TYPE_LABELS: Record<DamageType, string> = {
  physical: 'Físico',
  fire: 'Fuego',
  ice: 'Hielo',
  lightning: 'Rayo',
  dark: 'Oscuridad',
  holy: 'Sagrado',
  arcane: 'Arcano',
  poison: 'Veneno',
  true: 'Puro',
};

export const EFFECT_TYPE_LABELS: Record<EffectType, string> = {
  damage: 'Daño',
  heal: 'Curación',
  regeneration: 'Regeneración',
  shield: 'Escudo',
  burn: 'Quemadura',
  freeze: 'Congelación',
  poison: 'Veneno',
  stun: 'Aturdimiento',
  knockback: 'Retroceso',
  teleport: 'Teletransporte',
  summon: 'Invocación',
  transformation: 'Transformación',
  invisibility: 'Invisibilidad',
  lifesteal: 'Robo de vida',
  invulnerability: 'Invulnerabilidad',
  time_slow: 'Ralentización temporal',
  increase_damage: 'Aumento de daño',
  increase_speed: 'Aumento de velocidad',
  defense_up: 'Defensa reforzada',
  counter: 'Contraataque',
};

export const ABILITY_CATEGORY_LABELS: Record<AbilityCategory, string> = {
  physical: 'Físico',
  melee: 'Cuerpo a cuerpo',
  ranged: 'A distancia',
  projectile: 'Proyectil',
  beam: 'Rayo sostenido',
  meteor: 'Meteoro',
  magic: 'Mágico',
  aoe: 'Área',
  transformation: 'Transformación',
  regeneration: 'Regeneración',
  summon: 'Invocación',
  teleport: 'Teletransporte',
  defense: 'Defensa',
  counter: 'Contraataque',
  control: 'Control',
  environment: 'Entorno',
  passive: 'Pasiva',
  buff: 'Mejora',
};

export function abilityUnlocked(f: { transformStage: number }, a: { minStage?: number; maxStage?: number }): boolean {
  return f.transformStage >= (a.minStage ?? 0) && f.transformStage <= (a.maxStage ?? 99);
}
