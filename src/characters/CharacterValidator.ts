import { ACCESSORIES, AURA_EFFECTS, PATH_EFFECTS, POSES } from '../rendering/FxLibrary';
import { FX_CARGAS, FX_ELEMENTOS, FX_FORMAS, FX_IMPACTOS } from '../rendering/AbilityFx';
import { FX_AURAS, FX_ENTRANCES, FX_PARTICLES } from '../rendering/TransformFx';
import { z } from 'zod';
import {
  SUPPORTED_ABILITY_CATEGORIES,
  SUPPORTED_AI_PROFILES,
  SUPPORTED_ANIMATIONS,
  SUPPORTED_DAMAGE_TYPES,
  SUPPORTED_EFFECT_TYPES,
  SUPPORTED_VFX_EFFECTS,
  SUPPORTED_WEAPONS,
  type AbilityAnimation,
  type AbilityDefinition,
  type AbilityEffectDefinition,
  type ArenaDefinition,
  type CharacterDefinition,
  type CharacterVisualConfig,
  type DamageType,
  type EffectType,
  type VfxEffectName,
  type WeaponStyle,
} from '../types/schema';

const DamageTypeSchema = z.enum(SUPPORTED_DAMAGE_TYPES);
const EffectTypeSchema = z.enum(SUPPORTED_EFFECT_TYPES);
const CategorySchema = z.enum(SUPPORTED_ABILITY_CATEGORIES);
const AIProfileSchema = z.enum(SUPPORTED_AI_PROFILES);
const oneOf = (list: readonly string[]) => z.string().refine((v) => list.includes(v), 'Efecto desconocido');
const WeaponSchema = z.enum(SUPPORTED_WEAPONS);
const AnimationSchema = z.enum(SUPPORTED_ANIMATIONS);
const VfxEffectSchema = z.enum(SUPPORTED_VFX_EFFECTS);

const StructuredEffectSchema = z.object({
  type: EffectTypeSchema,
  value: z.number().finite().min(0).optional(),
  damageType: DamageTypeSchema.optional(),
  duration: z.number().finite().min(0).optional(),
  damagePerSecond: z.number().finite().min(0).optional(),
  healPerSecond: z.number().finite().min(0).optional(),
  force: z.number().finite().min(0).optional(),
  multiplier: z.number().finite().positive().optional(),
  ratio: z.number().finite().min(0).max(1).optional(),
  summonName: z.string().min(1).max(40).optional(),
  summonColor: z.string().min(4).max(20).optional(),
});

// Admite tanto efectos como strings simples (esquema PDF p.3) como objetos estructurados (p.19-20)
const FlexibleEffectSchema = z.union([EffectTypeSchema, StructuredEffectSchema]);

const FlightSchema = z.object({
  enabled: z.boolean().default(false),
  maxAltitude: z.number().finite().min(2).max(28).default(9),
  hoverAltitude: z.number().finite().min(0).max(24).optional(),
  verticalSpeed: z.number().finite().min(2).max(24).optional(),
  energyCostPerSecond: z.number().finite().min(0).optional(),
});

const HexColorSchema = z.string().regex(/^#[0-9a-fA-F]{3,8}$/, 'Color hexadecimal inválido');

const TransformationStageSchema = z.object({
  weapon: z.enum(SUPPORTED_WEAPONS).optional(),
  fx: z
    .object({
      aura: oneOf([...FX_AURAS, ...AURA_EFFECTS]).optional(),
      aura2: oneOf([...FX_AURAS, ...AURA_EFFECTS]).optional(),
      particulas: oneOf([...FX_PARTICLES, ...AURA_EFFECTS]).optional(),
      accesorios: z.array(oneOf(ACCESSORIES)).max(4).optional(),
      entrada: oneOf([...FX_ENTRANCES, ...PATH_EFFECTS]).optional(),
      pose: oneOf(POSES).optional(),
      colores: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).max(2).optional(),
    })
    .optional(),
  id: z.string().min(1),
  name: z.string().min(1).max(60),
  hpThreshold: z.number().finite().min(0.05).max(1),
  duration: z.number().finite().min(0).optional(),
  powerMultiplier: z.number().finite().min(1).max(4).default(1.35),
  speedMultiplier: z.number().finite().min(0.8).max(3).default(1.2),
  defenseMultiplier: z.number().finite().min(0.8).max(3).default(1.15),
  healPercent: z.number().finite().min(0).max(0.6).optional(),
  scaleBoost: z.number().finite().min(1).max(1.6).optional(),
  primaryColor: HexColorSchema.optional(),
  secondaryColor: HexColorSchema.optional(),
  accentColor: HexColorSchema.optional(),
  auraColor: HexColorSchema,
  eyeColor: HexColorSchema.optional(),
  addWings: z.boolean().optional(),
  addHorns: z.boolean().optional(),
  addCrown: z.boolean().optional(),
  addHalo: z.boolean().optional(),
  hairSpikeLevel: z.number().int().min(0).max(2).optional(),
});

const VisualSchema = z.object({
  primaryColor: HexColorSchema,
  secondaryColor: HexColorSchema,
  accentColor: HexColorSchema,
  auraColor: HexColorSchema,
  weapon: WeaponSchema.default('greatsword'),
  scale: z.number().finite().min(0.6).max(2.2).optional(),
  hasCape: z.boolean().optional(),
  hasHorns: z.boolean().optional(),
  hasCrown: z.boolean().optional(),
  hasWings: z.boolean().optional(),
  silhouette: z.enum(['slender', 'standard', 'heavy', 'mystic']).optional(),
});

// Admite el esquema plano del PDF p.3 y el modular del PDF p.19-20
const FlexibleAbilitySchema = z.object({
  minStage: z.number().int().min(0).max(10).optional(),
  maxStage: z.number().int().min(0).max(10).optional(),
  id: z.string().min(1, 'La habilidad necesita un id'),
  name: z.string().min(1, 'La habilidad necesita un nombre'),
  category: CategorySchema.optional(),
  type: CategorySchema.optional(),
  target: z.enum(['enemy', 'self', 'area']).optional(),
  damage: z.number().finite().min(0).optional(),
  damageType: DamageTypeSchema.optional(),
  range: z.number().finite().min(0).optional(),
  radius: z.number().finite().min(0).optional(),
  powerScale: z.number().finite().min(0.6).max(4).optional(),
  duration: z.number().finite().min(0).optional(),
  cooldown: z.number().finite().min(0).optional(),
  mana_cost: z.number().finite().min(0).optional(),
  stamina_cost: z.number().finite().min(0).optional(),
  accuracy: z.number().finite().min(1).max(100).optional(),
  condition: z
    .enum(['always', 'low_hp', 'high_hp', 'enemy_close', 'enemy_far', 'enemy_casting'])
    .optional(),
  activation: z
    .object({
      range: z.number().finite().min(0).optional(),
      manaCost: z.number().finite().min(0).optional(),
      staminaCost: z.number().finite().min(0).optional(),
      cooldown: z.number().finite().min(0).optional(),
      accuracy: z.number().finite().min(1).max(100).optional(),
    })
    .optional(),
  effects: z.array(FlexibleEffectSchema).default([]),
  visual: z
    .object({
      effect: VfxEffectSchema.optional(),
      animation: AnimationSchema.optional(),
      color: z.string().optional(),
      beamWidth: z.number().finite().min(0.2).max(4).optional(),
      fx: z
        .object({
          forma: oneOf([...FX_FORMAS, ...PATH_EFFECTS]).optional(),
          carga: z.enum(FX_CARGAS).optional(),
          impacto: z.enum(FX_IMPACTOS).optional(),
          elemento: z.enum(FX_ELEMENTOS).optional(),
          colores: z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).max(2).optional(),
        })
        .optional(),
    })
    .optional(),
  description: z.string().optional(),
});

export const CharacterInputSchema = z.object({
  id: z.string().min(1, 'El campo "id" es obligatorio').regex(/^[a-zA-Z0-9_-]+$/, 'El "id" solo puede contener letras, números, guiones y guion bajo'),
  name: z.string().min(1, 'El campo "name" es obligatorio').max(60),
  universe: z.string().min(1).max(60).default('Universo personalizado'),
  description: z.string().max(400).default(''),
  stats: z.object({
    health: z.number().finite().positive('health debe ser > 0'),
    mana: z.number().finite().min(0).default(1000),
    stamina: z.number().finite().min(0).default(1000),
    strength: z.number().finite().positive('strength debe ser > 0'),
    speed: z.number().finite().positive('speed debe ser > 0'),
    defense: z.number().finite().min(0).default(100),
    agility: z.number().finite().min(0).default(100),
    intelligence: z.number().finite().min(0).default(100),
  }),
  combat: z
    .object({
      aggression: z.number().finite().min(0).max(100).default(60),
      defensive_behavior: z.number().finite().min(0).max(100).default(50),
      preferred_distance: z.enum(['close', 'medium', 'far']).default('close'),
      combat_intelligence: z.number().finite().min(0).max(100).default(70),
    })
    .default({
      aggression: 60,
      defensive_behavior: 50,
      preferred_distance: 'close',
      combat_intelligence: 70,
    }),
  flight: FlightSchema.optional(),
  transformations: z.array(TransformationStageSchema).max(10).optional(),
  abilities: z.array(FlexibleAbilitySchema).min(1, 'Debe incluir al menos 1 habilidad'),
  passives: z.array(z.string()).default([]),
  resistances: z.array(DamageTypeSchema).default([]),
  weaknesses: z.array(DamageTypeSchema).default([]),
  ai_profile: AIProfileSchema.default('balanced'),
  visual: VisualSchema.optional(),
});

export const ArenaInputSchema = z.object({
  id: z.string().min(1).regex(/^[a-zA-Z0-9_-]+$/),
  name: z.string().min(1).max(60),
  theme: z.enum([
    'colosseum',
    'ruined_city',
    'forest',
    'desert',
    'inferno',
    'futuristic',
    'tournament',
    'night_city',
    'collapsing_planet',
    'sky_citadel',
    'frozen_abyss',
    'dojo_temple',
  ]),
  description: z.string().max(300).default(''),
  radius: z.number().finite().min(12).max(40).default(20),
  skyColor: z.string().regex(/^#[0-9a-fA-F]{3,8}$/),
  fogColor: z.string().regex(/^#[0-9a-fA-F]{3,8}$/),
  fogDensity: z.number().finite().min(0).max(0.1).default(0.014),
  groundColor: z.string().regex(/^#[0-9a-fA-F]{3,8}$/),
  accentColor: z.string().regex(/^#[0-9a-fA-F]{3,8}$/),
  ambientLightColor: z.string().regex(/^#[0-9a-fA-F]{3,8}$/),
  groundLightColor: z.string().regex(/^#[0-9a-fA-F]{3,8}$/),
  keyLightColor: z.string().regex(/^#[0-9a-fA-F]{3,8}$/),
  keyLightIntensity: z.number().finite().min(0.2).max(5).default(2.4),
  pillarCount: z.number().int().min(0).max(12).default(4),
  pillarDestructible: z.boolean().default(true),
  weather: z.enum(['clear', 'dust', 'embers', 'fireflies', 'ash', 'sparks', 'rain']).default('clear'),
  ringOut: z.boolean().optional(),
  hazard: z
    .object({
      type: z.enum(['lava_edge', 'storm', 'void_ring', 'none']).default('none'),
      damagePerSecond: z.number().finite().min(0).default(0),
      innerRadius: z.number().finite().min(4).optional(),
    })
    .default({ type: 'none', damagePerSecond: 0 }),
  spawnDistance: z.number().finite().min(5).max(24).default(11),
});

function inferHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Genera una identidad visual procedural de respaldo cuando un JSON externo
 * no incluye el bloque opcional "visual" (PDF p.29: "Modelo 3D ausente -> Representación de respaldo").
 */
export function buildFallbackVisual(id: string, preferredDistance: string): CharacterVisualConfig {
  const palettes: Array<[string, string, string, string]> = [
    ['#991b1b', '#1f2937', '#f59e0b', '#ef4444'],
    ['#1e3a8a', '#111827', '#38bdf8', '#0ea5e9'],
    ['#4c1d95', '#18181b', '#c084fc', '#a855f7'],
    ['#065f46', '#1c1917', '#34d399', '#10b981'],
    ['#92400e', '#1c1917', '#fbbf24', '#f59e0b'],
    ['#334155', '#0f172a', '#e2e8f0', '#94a3b8'],
  ];
  const weapons: WeaponStyle[] = ['greatsword', 'dual_blades', 'staff', 'pistols', 'scythe', 'spear', 'gauntlets'];
  const h = inferHash(id);
  const p = palettes[h % palettes.length];
  const weapon = preferredDistance === 'far' ? (h % 2 === 0 ? 'staff' : 'pistols') : weapons[h % weapons.length];
  return {
    primaryColor: p[0],
    secondaryColor: p[1],
    accentColor: p[2],
    auraColor: p[3],
    weapon,
    scale: 1,
    hasCape: h % 2 === 0,
    hasHorns: h % 5 === 0,
    hasCrown: false,
    silhouette: 'standard',
  };
}

function normalizeDamageType(cat: string, explicit?: DamageType): DamageType {
  if (explicit) return explicit;
  if (cat === 'magic' || cat === 'projectile') return 'arcane';
  if (cat === 'environment') return 'fire';
  return 'physical';
}

function normalizeEffect(
  eff: EffectType | z.infer<typeof StructuredEffectSchema>,
  fallbackDamage: number,
  fallbackDamageType: DamageType,
  fallbackDuration?: number
): AbilityEffectDefinition {
  if (typeof eff === 'string') {
    const map: Record<EffectType, AbilityEffectDefinition> = {
      damage: { type: 'damage', value: fallbackDamage || 400, damageType: fallbackDamageType },
      heal: { type: 'heal', value: fallbackDamage || 900 },
      regeneration: { type: 'regeneration', duration: fallbackDuration ?? 8, healPerSecond: 140 },
      shield: { type: 'shield', duration: fallbackDuration ?? 6, value: 900 },
      burn: { type: 'burn', duration: fallbackDuration ?? 5, damagePerSecond: 110, damageType: 'fire' },
      freeze: { type: 'freeze', duration: fallbackDuration ?? 3, multiplier: 0.45 },
      poison: { type: 'poison', duration: fallbackDuration ?? 6, damagePerSecond: 95, damageType: 'poison' },
      stun: { type: 'stun', duration: fallbackDuration ?? 1.4 },
      knockback: { type: 'knockback', force: 11 },
      teleport: { type: 'teleport' },
      summon: { type: 'summon', duration: fallbackDuration ?? 10, value: 300, summonName: 'Espíritu invocado' },
      transformation: { type: 'transformation', duration: fallbackDuration ?? 18, multiplier: 1.35 },
      invisibility: { type: 'invisibility', duration: fallbackDuration ?? 4 },
      lifesteal: { type: 'lifesteal', ratio: 0.35 },
      invulnerability: { type: 'invulnerability', duration: fallbackDuration ?? 2.5 },
      time_slow: { type: 'time_slow', duration: fallbackDuration ?? 4, multiplier: 0.45 },
      increase_damage: { type: 'increase_damage', duration: fallbackDuration ?? 12, multiplier: 1.35 },
      increase_speed: { type: 'increase_speed', duration: fallbackDuration ?? 12, multiplier: 1.3 },
      defense_up: { type: 'defense_up', duration: fallbackDuration ?? 10, multiplier: 1.4 },
      counter: { type: 'counter', duration: fallbackDuration ?? 2.2, multiplier: 1.5 },
    };
    return map[eff];
  }
  return {
    type: eff.type,
    value: eff.value,
    damageType: eff.damageType,
    duration: eff.duration,
    damagePerSecond: eff.damagePerSecond,
    healPerSecond: eff.healPerSecond,
    force: eff.force,
    multiplier: eff.multiplier,
    ratio: eff.ratio,
    summonName: eff.summonName,
    summonColor: eff.summonColor,
  };
}

export interface ValidationResult<T> {
  ok: boolean;
  data?: T;
  errors: string[];
}

export function validateAndNormalizeCharacter(raw: unknown): ValidationResult<CharacterDefinition> {
  const parsed = CharacterInputSchema.safeParse(raw);
  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join('.') : 'raíz';
      return `${path}: ${issue.message}`;
    });
    return { ok: false, errors };
  }

  const input = parsed.data;
  const visual = input.visual ?? buildFallbackVisual(input.id, input.combat.preferred_distance);

  const abilities: AbilityDefinition[] = input.abilities.map((ab) => {
    const category = ab.category ?? ab.type ?? 'physical';
    const damageType = normalizeDamageType(category, ab.damageType);
    const range =
      ab.range ??
      ab.activation?.range ??
      (category === 'ranged' || category === 'projectile' || category === 'magic' || category === 'beam' || category === 'meteor'
        ? 24
        : 4.2);
    const cooldown = ab.cooldown ?? ab.activation?.cooldown ?? 3;
    const manaCost = ab.mana_cost ?? ab.activation?.manaCost ?? 0;
    const staminaCost = ab.stamina_cost ?? ab.activation?.staminaCost ?? 0;
    const accuracy = ab.accuracy ?? ab.activation?.accuracy ?? 95;
    const target =
      ab.target ??
      (category === 'transformation' || category === 'regeneration' || category === 'defense' || category === 'counter' || category === 'buff' || category === 'passive' || category === 'summon'
        ? 'self'
        : category === 'aoe' || category === 'environment' || category === 'meteor'
        ? 'area'
        : 'enemy');

    const rawDamage = ab.damage ?? 0;
    const effects = ab.effects.map((e) => normalizeEffect(e, rawDamage, damageType, ab.duration));

    // Si es una habilidad ofensiva con "damage" directo y sin efecto explícito de tipo "damage", agregarlo automáticamente
    const hasDamageEffect = effects.some((e) => e.type === 'damage');
    if (rawDamage > 0 && !hasDamageEffect && target !== 'self') {
      effects.unshift({ type: 'damage', value: rawDamage, damageType });
    }

    // Si la categoría es transformation y no trae efecto transformation, agregarlo
    if (category === 'transformation' && !effects.some((e) => e.type === 'transformation')) {
      effects.unshift({ type: 'transformation', duration: ab.duration ?? 18, multiplier: 1.35 });
    }

    const totalDamage =
      rawDamage > 0
        ? rawDamage
        : effects.reduce((sum, e) => (e.type === 'damage' ? sum + (e.value ?? 0) : sum), 0);

    return {
      minStage: ab.minStage,
      maxStage: ab.maxStage,
      id: ab.id,
      name: ab.name,
      category,
      target,
      damage: totalDamage,
      damageType,
      range: Math.max(range, category === 'melee' || category === 'physical' ? 3.5 : range),
      radius: ab.radius ?? (target === 'area' ? (category === 'meteor' ? 7.5 : 5.5) : undefined),
      powerScale: ab.powerScale ?? (category === 'beam' || category === 'meteor' ? 1.5 : 1),
      duration: ab.duration ?? (category === 'beam' ? 2.4 : undefined),
      cooldown,
      mana_cost: manaCost,
      stamina_cost: staminaCost,
      accuracy,
      condition: ab.condition ?? 'always',
      effects,
      visual: {
        effect: ab.visual?.effect ?? 'none',
        animation: ab.visual?.animation ?? defaultAnimForCategory(category),
        color: ab.visual?.color ?? visual.auraColor,
        beamWidth: ab.visual?.beamWidth,
      },
      description: ab.description,
    };
  });

  return {
    ok: true,
    data: {
      id: input.id,
      name: input.name,
      universe: input.universe,
      description: input.description,
      stats: input.stats,
      combat: input.combat,
      flight: input.flight,
      transformations: input.transformations,
      abilities,
      passives: input.passives,
      resistances: input.resistances,
      weaknesses: input.weaknesses,
      ai_profile: input.ai_profile,
      visual,
    },
    errors: [],
  };
}

function defaultAnimForCategory(category: string): AbilityAnimation {
  switch (category) {
    case 'projectile':
    case 'ranged':
    case 'beam':
      return 'shoot';
    case 'magic':
    case 'summon':
    case 'control':
    case 'regeneration':
    case 'meteor':
      return 'cast';
    case 'aoe':
    case 'environment':
      return 'slam';
    case 'transformation':
    case 'buff':
      return 'transform';
    case 'defense':
    case 'counter':
      return 'guard';
    case 'teleport':
      return 'vibrate';
    case 'melee':
    case 'physical':
      return 'flurry';
    default:
      return 'slash';
  }
}

export function validateArenaJson(raw: unknown): ValidationResult<ArenaDefinition> {
  const parsed = ArenaInputSchema.safeParse(raw);
  if (!parsed.success) {
    const errors = parsed.error.issues.map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join('.') : 'raíz';
      return `${path}: ${issue.message}`;
    });
    return { ok: false, errors };
  }
  return { ok: true, data: parsed.data, errors: [] };
}

export function parseCharacterJsonText(text: string): ValidationResult<CharacterDefinition> {
  try {
    const raw = JSON.parse(text);
    return validateAndNormalizeCharacter(raw);
  } catch (err) {
    return {
      ok: false,
      errors: [`JSON sintácticamente inválido: ${(err as Error).message}`],
    };
  }
}
