import React, { useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  Plus,
  Swords,
  Trash2,
  Upload,
} from 'lucide-react';
import { downloadJsonFile } from '../characters/CharacterLibrary';
import { buildFallbackVisual, validateAndNormalizeCharacter } from '../characters/CharacterValidator';
import { CharacterPreview3D } from './CharacterPreview3D';
import {
  ABILITY_CATEGORY_LABELS,
  AI_PROFILE_LABELS,
  ANIMATION_LABELS,
  DAMAGE_TYPE_LABELS,
  EFFECT_TYPE_LABELS,
  SUPPORTED_ABILITY_CATEGORIES,
  SUPPORTED_AI_PROFILES,
  SUPPORTED_ANIMATIONS,
  SUPPORTED_DAMAGE_TYPES,
  SUPPORTED_EFFECT_TYPES,
  SUPPORTED_VFX_EFFECTS,
  SUPPORTED_WEAPONS,
  VFX_EFFECT_LABELS,
  type AbilityAnimation,
  type AbilityDefinition,
  type AbilityEffectDefinition,
  type CharacterDefinition,
  type DamageType,
  type EffectType,
  type TransformationStage,
  type VfxEffectName,
  type WeaponStyle,
} from '../types/schema';

interface CharactersViewProps {
  characters: CharacterDefinition[];
  onSaveCharacter: (char: CharacterDefinition) => void;
  onDeleteCharacter: (id: string) => void;
  onLoadInArena: (slot: 0 | 1, id: string) => void;
  onOpenImport: () => void;
}

const WEAPON_LABELS: Record<WeaponStyle, string> = {
  greatsword: 'Espadón',
  dual_blades: 'Hojas dobles',
  staff: 'Báculo',
  pistols: 'Pistolas dobles',
  scythe: 'Guadaña',
  spear: 'Lanza',
  gauntlets: 'Guanteletes',
  daggers: 'Cuchillos',
  katana: 'Katana',
  hammer: 'Martillo',
  axe: 'Hacha',
  trident: 'Tridente',
  claws: 'Garras',
  bow: 'Arco',
  fan: 'Abanico',
  whip: 'Látigo',
  rapier: 'Estoque',
  club: 'Maza',
  sickles: 'Hoces',
  none: 'Sin arma',
};

function makeEmptyCharacter(): CharacterDefinition {
  const id = `custom_${Date.now().toString(36)}`;
  return {
    id,
    name: 'Nuevo Luchador',
    universe: 'Universo personalizado',
    description: 'Combatiente creado en el editor visual.',
    stats: {
      health: 10000,
      mana: 5000,
      stamina: 9500,
      strength: 900,
      speed: 900,
      defense: 850,
      agility: 880,
      intelligence: 880,
    },
    combat: {
      aggression: 70,
      defensive_behavior: 55,
      preferred_distance: 'close',
      combat_intelligence: 82,
    },
    abilities: [
      {
        id: 'strike_1',
        name: 'Golpe Concentrado',
        category: 'melee',
        target: 'enemy',
        damage: 1050,
        damageType: 'physical',
        range: 5,
        cooldown: 2.8,
        mana_cost: 80,
        accuracy: 95,
        effects: [
          { type: 'damage', value: 1050, damageType: 'physical' },
          { type: 'knockback', force: 10 },
        ],
        visual: { animation: 'flurry', color: '#f59e0b', effect: 'speed_lines' },
      },
    ],
    passives: [],
    resistances: [],
    weaknesses: [],
    ai_profile: 'balanced',
    visual: buildFallbackVisual(id, 'close'),
  };
}

export const CharactersView: React.FC<CharactersViewProps> = ({
  characters,
  onSaveCharacter,
  onDeleteCharacter,
  onLoadInArena,
  onOpenImport,
}) => {
  const [selectedId, setSelectedId] = useState<string>(characters[0]?.id ?? '');
  const [draft, setDraft] = useState<CharacterDefinition>(() =>
    JSON.parse(JSON.stringify(characters[0] ?? makeEmptyCharacter()))
  );
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const selectForEdit = (char: CharacterDefinition) => {
    setSelectedId(char.id);
    setDraft(JSON.parse(JSON.stringify(char)));
    setFeedback(null);
  };

  const handleNew = () => {
    const fresh = makeEmptyCharacter();
    setSelectedId(fresh.id);
    setDraft(fresh);
    setFeedback(null);
  };

  const handleDuplicate = (char: CharacterDefinition) => {
    const copy: CharacterDefinition = JSON.parse(JSON.stringify(char));
    copy.id = `${char.id}_${Date.now().toString(36).slice(-4)}`;
    copy.name = `${char.name} (Copia)`;
    onSaveCharacter(copy);
    selectForEdit(copy);
    setFeedback({ ok: true, msg: `Copia creada: ${copy.name}` });
  };

  const handleSave = () => {
    const res = validateAndNormalizeCharacter(draft);
    if (!res.ok || !res.data) {
      setFeedback({ ok: false, msg: res.errors.join(' · ') });
      return;
    }
    onSaveCharacter(res.data);
    setDraft(JSON.parse(JSON.stringify(res.data)));
    setSelectedId(res.data.id);
    setFeedback({ ok: true, msg: `${res.data.name} validado y guardado correctamente.` });
  };

  const toggleTypeList = (field: 'resistances' | 'weaknesses', t: DamageType) => {
    setDraft((prev) => {
      const exists = prev[field].includes(t);
      return {
        ...prev,
        [field]: exists ? prev[field].filter((x) => x !== t) : [...prev[field], t],
      };
    });
  };

  const updateStat = (key: keyof CharacterDefinition['stats'], value: number) => {
    setDraft((prev) => ({
      ...prev,
      stats: { ...prev.stats, [key]: Math.max(key === 'health' || key === 'strength' || key === 'speed' ? 1 : 0, value || 0) },
    }));
  };

  const updateVisual = <K extends keyof NonNullable<CharacterDefinition['visual']>>(
    key: K,
    value: NonNullable<CharacterDefinition['visual']>[K]
  ) => {
    setDraft((prev) => ({
      ...prev,
      visual: {
        ...(prev.visual ?? buildFallbackVisual(prev.id, prev.combat.preferred_distance)),
        [key]: value,
      },
    }));
  };

  const addAbility = () => {
    const newAb: AbilityDefinition = {
      id: `ab_${Date.now().toString(36).slice(-5)}`,
      name: 'Nueva Habilidad',
      category: 'melee',
      target: 'enemy',
      damage: 900,
      damageType: 'physical',
      range: 5.5,
      cooldown: 4,
      mana_cost: 150,
      accuracy: 95,
      effects: [{ type: 'damage', value: 900, damageType: 'physical' }],
      visual: { animation: 'flurry', color: draft.visual?.auraColor ?? '#f59e0b', effect: 'none' },
    };
    setDraft((prev) => ({ ...prev, abilities: [...prev.abilities, newAb] }));
  };

  const updateAbility = (idx: number, patch: Partial<AbilityDefinition>) => {
    setDraft((prev) => {
      const next = [...prev.abilities];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, abilities: next };
    });
  };

  const removeAbility = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      abilities: prev.abilities.length > 1 ? prev.abilities.filter((_, i) => i !== idx) : prev.abilities,
    }));
  };

  const addEffect = (abIdx: number, type: EffectType) => {
    setDraft((prev) => {
      const next = [...prev.abilities];
      const ab = next[abIdx];
      const newEff: AbilityEffectDefinition = { type };
      if (type === 'damage') {
        newEff.value = ab.damage || 800;
        newEff.damageType = ab.damageType || 'physical';
      } else if (type === 'heal' || type === 'shield') {
        newEff.value = 900;
        newEff.duration = 5;
      } else if (type === 'burn' || type === 'poison') {
        newEff.duration = 5;
        newEff.damagePerSecond = 110;
      } else if (type === 'regeneration') {
        newEff.duration = 8;
        newEff.healPerSecond = 140;
      } else if (type === 'knockback') {
        newEff.force = 11;
      } else if (type === 'summon') {
        newEff.duration = 12;
        newEff.value = 300;
        newEff.summonName = 'Invocado';
      } else if (type === 'lifesteal') {
        newEff.ratio = 0.35;
      } else {
        newEff.duration = 4;
      }
      next[abIdx] = { ...ab, effects: [...ab.effects, newEff] };
      return { ...prev, abilities: next };
    });
  };

  const removeEffect = (abIdx: number, effIdx: number) => {
    setDraft((prev) => {
      const next = [...prev.abilities];
      next[abIdx] = {
        ...next[abIdx],
        effects: next[abIdx].effects.filter((_, i) => i !== effIdx),
      };
      return { ...prev, abilities: next };
    });
  };

  const addTransformation = () => {
    const existing = draft.transformations ?? [];
    if (existing.length >= 5) return;
    const num = existing.length + 1;
    const fresh: TransformationStage = {
      id: `form_${Date.now().toString(36).slice(-5)}`,
      name: `Fase ${num}`,
      hpThreshold: num === 1 ? 0.6 : num === 2 ? 0.3 : 0.15,
      powerMultiplier: 1.2 + num * 0.25,
      speedMultiplier: 1.15 + num * 0.15,
      defenseMultiplier: 1.1 + num * 0.12,
      healPercent: 0.1,
      scaleBoost: 1.08 + num * 0.08,
      auraColor: draft.visual?.auraColor ?? '#ef4444',
      addWings: true,
      addHorns: num >= 2,
      addCrown: num >= 2,
      addHalo: num >= 2,
      hairSpikeLevel: Math.min(2, num),
    };
    setDraft((prev) => ({ ...prev, transformations: [...existing, fresh] }));
  };

  const updateTransformation = (idx: number, patch: Partial<TransformationStage>) => {
    setDraft((prev) => {
      const next = [...(prev.transformations ?? [])];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, transformations: next };
    });
  };

  const removeTransformation = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      transformations: (prev.transformations ?? []).filter((_, i) => i !== idx),
    }));
  };

  const v = draft.visual ?? buildFallbackVisual(draft.id, draft.combat.preferred_distance);

  return (
    <div className="mx-auto grid h-full max-w-[1440px] grid-cols-1 gap-6 overflow-hidden p-5 lg:grid-cols-[340px_1fr]">
      {/* Columna izquierda: Biblioteca de luchadores */}
      <div className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-[#0d1118]">
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3.5">
          <div>
            <h2 className="font-display text-lg font-bold text-white">Biblioteca</h2>
            <p className="text-xs text-slate-400">{characters.length} luchadores en local</p>
          </div>
          <div className="flex gap-1.5">
            <button
              onClick={onOpenImport}
              className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-200 hover:bg-slate-800"
              title="Importar JSON"
              aria-label="Importar JSON"
            >
              <Upload className="h-4 w-4" />
            </button>
            <button
              onClick={handleNew}
              className="rounded-lg bg-amber-500 p-2 text-slate-950 hover:bg-amber-400"
              title="Crear nuevo luchador"
              aria-label="Crear nuevo"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto p-3">
          {characters.map((c) => {
            const active = c.id === selectedId;
            return (
              <div
                key={c.id}
                onClick={() => selectForEdit(c)}
                className={`cursor-pointer rounded-lg border p-3 transition-colors ${
                  active
                    ? 'border-amber-500/70 bg-amber-500/10'
                    : 'border-slate-800/80 bg-[#090b10] hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-sm border border-white/20"
                      style={{ backgroundColor: c.visual?.primaryColor ?? '#64748b' }}
                    />
                    <span className="font-display text-base font-semibold text-white truncate">
                      {c.name}
                    </span>
                  </div>
                  <span className="font-mono-num text-[11px] text-slate-400 shrink-0">
                    {c.abilities.length} hab.
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-slate-400 truncate">
                  {c.universe} · {AI_PROFILE_LABELS[c.ai_profile]} · {c.stats.health} PV
                </div>
                <div className="mt-2.5 flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => onLoadInArena(0, c.id)}
                    className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200 hover:border-amber-500/50 hover:text-amber-300"
                  >
                    Cargar J1
                  </button>
                  <button
                    onClick={() => onLoadInArena(1, c.id)}
                    className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200 hover:border-sky-500/50 hover:text-sky-300"
                  >
                    Cargar J2
                  </button>
                  <button
                    onClick={() => handleDuplicate(c)}
                    className="ml-auto rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                    title="Duplicar"
                    aria-label="Duplicar"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => downloadJsonFile(`${c.id}.json`, c)}
                    className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                    title="Exportar JSON"
                    aria-label="Exportar JSON"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  {characters.length > 2 && (
                    <button
                      onClick={() => onDeleteCharacter(c.id)}
                      className="rounded p-1 text-slate-500 hover:bg-red-950/60 hover:text-red-300"
                      title="Eliminar"
                      aria-label="Eliminar"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Columna derecha: Editor de personaje y habilidades */}
      <div className="flex min-h-0 flex-col rounded-xl border border-slate-800 bg-[#0d1118]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              Editor de personaje: {draft.name}
            </h2>
            <p className="text-xs text-slate-400">
              Sin límites artificiales en estadísticas ni cantidad de habilidades.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => downloadJsonFile(`${draft.id || 'personaje'}.json`, draft)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" /> Exportar JSON
            </button>
            <button
              onClick={() => {
                handleSave();
                onLoadInArena(0, draft.id);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3.5 py-2 text-xs font-medium text-amber-300 hover:bg-amber-500/25 whitespace-nowrap"
            >
              <Swords className="h-3.5 w-3.5" /> Probar en Arena
            </button>
            <button
              onClick={handleSave}
              className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 whitespace-nowrap"
            >
              Guardar cambios
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          {feedback && (
            <div
              className={`flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs ${
                feedback.ok
                  ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
                  : 'border-red-500/40 bg-red-950/30 text-red-200'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{feedback.msg}</span>
            </div>
          )}

          {/* Identidad */}
          <section className="space-y-3">
            <h3 className="font-display text-sm font-semibold text-amber-400">Identidad y perfil</h3>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <label className="space-y-1 text-xs">
                <span className="text-slate-400">ID único</span>
                <input
                  value={draft.id}
                  onChange={(e) => setDraft({ ...draft, id: e.target.value.replace(/[^a-zA-Z0-9_-]/g, '') })}
                  className="font-mono-num w-full rounded-lg border border-slate-700 bg-[#090b10] px-3 py-2 text-sm text-white"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-slate-400">Nombre</span>
                <input
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-[#090b10] px-3 py-2 text-sm text-white"
                />
              </label>
              <label className="space-y-1 text-xs">
                <span className="text-slate-400">Universo</span>
                <input
                  value={draft.universe}
                  onChange={(e) => setDraft({ ...draft, universe: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-[#090b10] px-3 py-2 text-sm text-white"
                />
              </label>
            </div>
            <label className="block space-y-1 text-xs">
              <span className="text-slate-400">Descripción</span>
              <input
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                className="w-full rounded-lg border border-slate-700 bg-[#090b10] px-3 py-2 text-sm text-white"
              />
            </label>
          </section>

          {/* Estadísticas */}
          <section className="space-y-3 border-t border-slate-800/80 pt-5">
            <h3 className="font-display text-sm font-semibold text-amber-400">Estadísticas base</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {([
                ['health', 'Salud'],
                ['mana', 'Maná'],
                ['stamina', 'Resistencia'],
                ['strength', 'Fuerza'],
                ['speed', 'Velocidad'],
                ['defense', 'Defensa'],
                ['agility', 'Agilidad'],
                ['intelligence', 'Inteligencia'],
              ] as const).map(([key, label]) => (
                <label key={key} className="space-y-1 text-xs">
                  <span className="text-slate-400">{label}</span>
                  <input
                    type="number"
                    value={draft.stats[key]}
                    onChange={(e) => updateStat(key, Number(e.target.value))}
                    className="font-mono-num w-full rounded-lg border border-slate-700 bg-[#090b10] px-3 py-2 text-sm text-white"
                  />
                </label>
              ))}
            </div>
          </section>

          {/* Inteligencia Artificial y Representación 3D */}
          <section className="grid grid-cols-1 gap-6 border-t border-slate-800/80 pt-5 md:grid-cols-2">
            <div className="space-y-3">
              <h3 className="font-display text-sm font-semibold text-amber-400">Comportamiento e IA</h3>
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1 text-xs">
                  <span className="text-slate-400">Perfil de IA</span>
                  <select
                    value={draft.ai_profile}
                    onChange={(e) => setDraft({ ...draft, ai_profile: e.target.value as CharacterDefinition['ai_profile'] })}
                    className="w-full rounded-lg border border-slate-700 bg-[#090b10] px-3 py-2 text-sm text-white"
                  >
                    {SUPPORTED_AI_PROFILES.map((p) => (
                      <option key={p} value={p}>{AI_PROFILE_LABELS[p]}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-slate-400">Distancia preferida</span>
                  <select
                    value={draft.combat.preferred_distance}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        combat: { ...draft.combat, preferred_distance: e.target.value as CharacterDefinition['combat']['preferred_distance'] },
                      })
                    }
                    className="w-full rounded-lg border border-slate-700 bg-[#090b10] px-3 py-2 text-sm text-white"
                  >
                    <option value="close">Corta</option>
                    <option value="medium">Media</option>
                    <option value="far">Larga</option>
                  </select>
                </label>
              </div>
              {([
                ['aggression', 'Agresividad'],
                ['defensive_behavior', 'Defensa táctica'],
                ['combat_intelligence', 'Inteligencia de combate'],
              ] as const).map(([key, label]) => (
                <label key={key} className="block space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-400">{label}</span>
                    <span className="font-mono-num text-slate-200">{draft.combat[key]}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={draft.combat[key]}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        combat: { ...draft.combat, [key]: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-amber-500"
                  />
                </label>
              ))}

              {/* Configuración de vuelo 3D */}
              <div className="rounded-lg border border-slate-800 bg-[#090b10] p-3 space-y-2.5">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.flight?.enabled)}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        flight: {
                          enabled: e.target.checked,
                          maxAltitude: draft.flight?.maxAltitude ?? 10,
                          hoverAltitude: draft.flight?.hoverAltitude ?? 2.5,
                          verticalSpeed: draft.flight?.verticalSpeed ?? 8,
                          energyCostPerSecond: draft.flight?.energyCostPerSecond ?? 30,
                        },
                      })
                    }
                    className="accent-amber-500"
                  />
                  Vuelo 3D habilitado
                </label>
                {draft.flight?.enabled && (
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="text-slate-400">Altitud máxima (m)</span>
                      <input
                        type="number"
                        min={2}
                        max={24}
                        step={0.5}
                        value={draft.flight.maxAltitude}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            flight: {
                              ...draft.flight!,
                              maxAltitude: Math.max(2, Math.min(24, Number(e.target.value) || 8)),
                            },
                          })
                        }
                        className="font-mono-num w-full rounded border border-slate-700 bg-[#0d1118] px-2 py-1 text-white"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-400">Altitud planeo (m)</span>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        step={0.5}
                        value={draft.flight.hoverAltitude ?? 0}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            flight: {
                              ...draft.flight!,
                              hoverAltitude: Math.max(0, Math.min(20, Number(e.target.value) || 0)),
                            },
                          })
                        }
                        className="font-mono-num w-full rounded border border-slate-700 bg-[#0d1118] px-2 py-1 text-white"
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="font-display text-sm font-semibold text-amber-400">Identidad visual 3D</h3>
              <CharacterPreview3D character={draft} />
              <div className="grid grid-cols-2 gap-3 pt-1">
                <label className="space-y-1 text-xs">
                  <span className="text-slate-400">Arma</span>
                  <select
                    value={v.weapon}
                    onChange={(e) => updateVisual('weapon', e.target.value as WeaponStyle)}
                    className="w-full rounded-lg border border-slate-700 bg-[#090b10] px-3 py-2 text-sm text-white"
                  >
                    {SUPPORTED_WEAPONS.map((w) => (
                      <option key={w} value={w}>{WEAPON_LABELS[w]}</option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1 text-xs">
                  <span className="text-slate-400">Silueta</span>
                  <select
                    value={v.silhouette ?? 'standard'}
                    onChange={(e) => updateVisual('silhouette', e.target.value as NonNullable<CharacterDefinition['visual']>['silhouette'])}
                    className="w-full rounded-lg border border-slate-700 bg-[#090b10] px-3 py-2 text-sm text-white"
                  >
                    <option value="slender">Ágil / Delgada</option>
                    <option value="standard">Estándar</option>
                    <option value="heavy">Pesada / Coloso</option>
                    <option value="mystic">Mística</option>
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {([
                  ['primaryColor', 'Primario'],
                  ['secondaryColor', 'Secundario'],
                  ['accentColor', 'Metal'],
                  ['auraColor', 'Aura'],
                ] as const).map(([key, label]) => (
                  <label key={key} className="space-y-1 text-[11px]">
                    <span className="text-slate-400">{label}</span>
                    <input
                      type="color"
                      value={v[key]}
                      onChange={(e) => updateVisual(key, e.target.value)}
                      className="h-9 w-full cursor-pointer rounded border border-slate-700 bg-[#090b10] p-0.5"
                    />
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-300">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(v.hasCape)}
                    onChange={(e) => updateVisual('hasCape', e.target.checked)}
                    className="accent-amber-500"
                  />
                  Capa
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(v.hasHorns)}
                    onChange={(e) => updateVisual('hasHorns', e.target.checked)}
                    className="accent-amber-500"
                  />
                  Cuernos
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(v.hasCrown)}
                    onChange={(e) => updateVisual('hasCrown', e.target.checked)}
                    className="accent-amber-500"
                  />
                  Corona
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(v.hasWings)}
                    onChange={(e) => updateVisual('hasWings', e.target.checked)}
                    className="accent-amber-500"
                  />
                  Alas
                </label>
              </div>
            </div>
          </section>

          {/* Resistencias y Debilidades */}
          <section className="grid grid-cols-1 gap-4 border-t border-slate-800/80 pt-5 md:grid-cols-2">
            <div>
              <h3 className="mb-2 font-display text-sm font-semibold text-emerald-400">Resistencias</h3>
              <div className="flex flex-wrap gap-1.5">
                {SUPPORTED_DAMAGE_TYPES.map((t) => {
                  const active = draft.resistances.includes(t);
                  return (
                    <button
                      key={t}
                      onClick={() => toggleTypeList('resistances', t)}
                      className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${
                        active
                          ? 'border-emerald-500/70 bg-emerald-500/20 text-emerald-200'
                          : 'border-slate-800 bg-[#090b10] text-slate-400 hover:text-white'
                      }`}
                    >
                      {DAMAGE_TYPE_LABELS[t]}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <h3 className="mb-2 font-display text-sm font-semibold text-red-400">Debilidades</h3>
              <div className="flex flex-wrap gap-1.5">
                {SUPPORTED_DAMAGE_TYPES.map((t) => {
                  const active = draft.weaknesses.includes(t);
                  return (
                    <button
                      key={t}
                      onClick={() => toggleTypeList('weaknesses', t)}
                      className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${
                        active
                          ? 'border-red-500/70 bg-red-500/20 text-red-200'
                          : 'border-slate-800 bg-[#090b10] text-slate-400 hover:text-white'
                      }`}
                    >
                      {DAMAGE_TYPE_LABELS[t]}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Transformaciones (Fases Anime) */}
          <section className="space-y-3 border-t border-slate-800/80 pt-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-amber-400">
                Transformaciones ({draft.transformations?.length ?? 0})
              </h3>
              <button
                onClick={addTransformation}
                disabled={(draft.transformations?.length ?? 0) >= 5}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5 text-amber-400" /> Añadir fase
              </button>
            </div>
            {(draft.transformations ?? []).length === 0 ? (
              <p className="text-xs text-slate-500">
                Sin transformaciones configuradas. Añade una fase para que el luchador despierte automáticamente al bajar su salud.
              </p>
            ) : (
              <div className="space-y-3">
                {(draft.transformations ?? []).map((tf, idx) => (
                  <div key={tf.id + idx} className="rounded-lg border border-slate-800 bg-[#090b10] p-4 space-y-3">
                    <div className="grid grid-cols-1 gap-3 md:grid-cols-[1.5fr_auto_auto_auto]">
                      <input
                        value={tf.name}
                        onChange={(e) => updateTransformation(idx, { name: e.target.value })}
                        className="rounded border border-slate-700 bg-[#0d1118] px-2.5 py-1.5 text-sm font-medium text-white"
                        placeholder="Nombre de la forma"
                      />
                      <label className="flex items-center gap-2 text-xs text-slate-400">
                        Aura
                        <input
                          type="color"
                          value={tf.auraColor}
                          onChange={(e) => updateTransformation(idx, { auraColor: e.target.value })}
                          className="h-8 w-10 cursor-pointer rounded border border-slate-700 bg-[#0d1118] p-0.5"
                        />
                      </label>
                      <label className="flex items-center gap-2 text-xs text-slate-400">
                        Armadura
                        <input
                          type="color"
                          value={tf.primaryColor ?? v.primaryColor}
                          onChange={(e) => updateTransformation(idx, { primaryColor: e.target.value })}
                          className="h-8 w-10 cursor-pointer rounded border border-slate-700 bg-[#0d1118] p-0.5"
                        />
                      </label>
                      <button
                        onClick={() => removeTransformation(idx)}
                        className="rounded border border-slate-800 px-2.5 py-1.5 text-slate-400 hover:border-red-500/40 hover:text-red-300"
                        title="Eliminar fase"
                        aria-label="Eliminar fase"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs">
                      <label className="space-y-1">
                        <span className="text-slate-500">Se activa ≤ % PV</span>
                        <input
                          type="number"
                          min={5}
                          max={100}
                          value={Math.round(tf.hpThreshold * 100)}
                          onChange={(e) =>
                            updateTransformation(idx, {
                              hpThreshold: Math.max(0.05, Math.min(1, (Number(e.target.value) || 50) / 100)),
                            })
                          }
                          className="font-mono-num w-full rounded border border-slate-700 bg-[#0d1118] px-2 py-1 text-white"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-slate-500">Mult. poder</span>
                        <input
                          type="number"
                          step={0.05}
                          min={1}
                          max={4}
                          value={tf.powerMultiplier}
                          onChange={(e) => updateTransformation(idx, { powerMultiplier: Math.max(1, Number(e.target.value) || 1.3) })}
                          className="font-mono-num w-full rounded border border-slate-700 bg-[#0d1118] px-2 py-1 text-white"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-slate-500">Mult. veloc.</span>
                        <input
                          type="number"
                          step={0.05}
                          min={0.8}
                          max={3}
                          value={tf.speedMultiplier}
                          onChange={(e) => updateTransformation(idx, { speedMultiplier: Math.max(0.8, Number(e.target.value) || 1.2) })}
                          className="font-mono-num w-full rounded border border-slate-700 bg-[#0d1118] px-2 py-1 text-white"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-slate-500">Escala 3D</span>
                        <input
                          type="number"
                          step={0.05}
                          min={1}
                          max={1.6}
                          value={tf.scaleBoost ?? 1.15}
                          onChange={(e) => updateTransformation(idx, { scaleBoost: Math.max(1, Math.min(1.6, Number(e.target.value) || 1.15)) })}
                          className="font-mono-num w-full rounded border border-slate-700 bg-[#0d1118] px-2 py-1 text-white"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="text-slate-500">Puntas aura</span>
                        <select
                          value={tf.hairSpikeLevel ?? 1}
                          onChange={(e) => updateTransformation(idx, { hairSpikeLevel: Number(e.target.value) })}
                          className="w-full rounded border border-slate-700 bg-[#0d1118] px-2 py-1 text-slate-200"
                        >
                          <option value={0}>Normal</option>
                          <option value={1}>Nivel 1</option>
                          <option value={2}>Nivel 2</option>
                        </select>
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-4 text-xs text-slate-300">
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={Boolean(tf.addWings)} onChange={(e) => updateTransformation(idx, { addWings: e.target.checked })} className="accent-amber-500" />
                        Alas
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={Boolean(tf.addHorns)} onChange={(e) => updateTransformation(idx, { addHorns: e.target.checked })} className="accent-amber-500" />
                        Cuernos
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={Boolean(tf.addCrown)} onChange={(e) => updateTransformation(idx, { addCrown: e.target.checked })} className="accent-amber-500" />
                        Corona
                      </label>
                      <label className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={Boolean(tf.addHalo)} onChange={(e) => updateTransformation(idx, { addHalo: e.target.checked })} className="accent-amber-500" />
                        Halo flotante
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Habilidades modulares */}
          <section className="space-y-3 border-t border-slate-800/80 pt-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-amber-400">
                Habilidades ({draft.abilities.length})
              </h3>
              <button
                onClick={addAbility}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5 text-amber-400" /> Añadir habilidad
              </button>
            </div>

            <div className="space-y-3">
              {draft.abilities.map((ab, idx) => (
                <div
                  key={ab.id + idx}
                  className="rounded-lg border border-slate-800 bg-[#090b10] p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-[1.5fr_1fr_1fr_auto]">
                    <input
                      value={ab.name}
                      onChange={(e) => updateAbility(idx, { name: e.target.value })}
                      className="rounded border border-slate-700 bg-[#0d1118] px-2.5 py-1.5 text-sm font-medium text-white"
                      placeholder="Nombre"
                    />
                    <select
                      value={ab.category}
                      onChange={(e) => updateAbility(idx, { category: e.target.value as AbilityDefinition['category'] })}
                      className="rounded border border-slate-700 bg-[#0d1118] px-2.5 py-1.5 text-xs text-slate-200"
                    >
                      {SUPPORTED_ABILITY_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>{ABILITY_CATEGORY_LABELS[cat]}</option>
                      ))}
                    </select>
                    <select
                      value={ab.damageType ?? 'physical'}
                      onChange={(e) => updateAbility(idx, { damageType: e.target.value as DamageType })}
                      className="rounded border border-slate-700 bg-[#0d1118] px-2.5 py-1.5 text-xs text-slate-200"
                    >
                      {SUPPORTED_DAMAGE_TYPES.map((dt) => (
                        <option key={dt} value={dt}>{DAMAGE_TYPE_LABELS[dt]}</option>
                      ))}
                    </select>
                    <button
                      onClick={() => removeAbility(idx)}
                      className="rounded border border-slate-800 px-2.5 py-1.5 text-slate-400 hover:border-red-500/40 hover:text-red-300"
                      title="Eliminar habilidad"
                      aria-label="Eliminar habilidad"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-6 text-xs">
                    <label className="space-y-1">
                      <span className="text-slate-500">Daño</span>
                      <input
                        type="number"
                        value={ab.damage ?? 0}
                        onChange={(e) => updateAbility(idx, { damage: Number(e.target.value) })}
                        className="font-mono-num w-full rounded border border-slate-700 bg-[#0d1118] px-2 py-1 text-white"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-500">Alcance</span>
                      <input
                        type="number"
                        value={ab.range}
                        onChange={(e) => updateAbility(idx, { range: Number(e.target.value) })}
                        className="font-mono-num w-full rounded border border-slate-700 bg-[#0d1118] px-2 py-1 text-white"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-500">Enfriamiento (s)</span>
                      <input
                        type="number"
                        step="0.5"
                        value={ab.cooldown}
                        onChange={(e) => updateAbility(idx, { cooldown: Number(e.target.value) })}
                        className="font-mono-num w-full rounded border border-slate-700 bg-[#0d1118] px-2 py-1 text-white"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-500">Coste maná</span>
                      <input
                        type="number"
                        value={ab.mana_cost}
                        onChange={(e) => updateAbility(idx, { mana_cost: Number(e.target.value) })}
                        className="font-mono-num w-full rounded border border-slate-700 bg-[#0d1118] px-2 py-1 text-white"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-500">Escala poder</span>
                      <input
                        type="number"
                        step="0.1"
                        min={0.6}
                        max={3.5}
                        value={ab.powerScale ?? 1}
                        onChange={(e) =>
                          updateAbility(idx, {
                            powerScale: Math.max(0.6, Math.min(3.5, Number(e.target.value) || 1)),
                          })
                        }
                        className="font-mono-num w-full rounded border border-slate-700 bg-[#0d1118] px-2 py-1 text-white"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-500">Objetivo</span>
                      <select
                        value={ab.target}
                        onChange={(e) => updateAbility(idx, { target: e.target.value as AbilityDefinition['target'] })}
                        className="w-full rounded border border-slate-700 bg-[#0d1118] px-2 py-1 text-slate-200"
                      >
                        <option value="enemy">Enemigo</option>
                        <option value="self">Propio</option>
                        <option value="area">Área</option>
                      </select>
                    </label>
                  </div>

                  {/* Animación y efecto visual del sistema extendido */}
                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="text-slate-500">Animación</span>
                      <select
                        value={ab.visual?.animation ?? 'slash'}
                        onChange={(e) =>
                          updateAbility(idx, {
                            visual: {
                              ...(ab.visual ?? {}),
                              animation: e.target.value as AbilityAnimation,
                              color: ab.visual?.color ?? draft.visual?.auraColor ?? '#f59e0b',
                            },
                          })
                        }
                        className="w-full rounded border border-slate-700 bg-[#0d1118] px-2 py-1 text-slate-200"
                      >
                        {SUPPORTED_ANIMATIONS.map((a) => (
                          <option key={a} value={a} className="bg-slate-900">{ANIMATION_LABELS[a]}</option>
                        ))}
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-slate-500">Efecto visual</span>
                      <select
                        value={ab.visual?.effect ?? 'none'}
                        onChange={(e) =>
                          updateAbility(idx, {
                            visual: {
                              ...(ab.visual ?? {}),
                              effect: e.target.value as VfxEffectName,
                              color: ab.visual?.color ?? draft.visual?.auraColor ?? '#f59e0b',
                            },
                          })
                        }
                        className="w-full rounded border border-slate-700 bg-[#0d1118] px-2 py-1 text-slate-200"
                      >
                        {SUPPORTED_VFX_EFFECTS.map((v) => (
                          <option key={v} value={v} className="bg-slate-900">{VFX_EFFECT_LABELS[v]}</option>
                        ))}
                      </select>
                    </label>
                  </div>

                  {/* Efectos combinables */}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-[11px] text-slate-500">Efectos:</span>
                    {ab.effects.map((eff, eIdx) => (
                      <button
                        key={eIdx}
                        onClick={() => removeEffect(idx, eIdx)}
                        className="rounded border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[11px] text-slate-200 hover:border-red-500/50 hover:text-red-300"
                        title="Clic para quitar efecto"
                      >
                        {EFFECT_TYPE_LABELS[eff.type]} ×
                      </button>
                    ))}
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value) addEffect(idx, e.target.value as EffectType);
                      }}
                      className="rounded border border-dashed border-slate-600 bg-transparent px-2 py-0.5 text-[11px] text-amber-400"
                    >
                      <option value="" className="bg-slate-900">+ Añadir efecto</option>
                      {SUPPORTED_EFFECT_TYPES.map((et) => (
                        <option key={et} value={et} className="bg-slate-900">
                          {EFFECT_TYPE_LABELS[et]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
