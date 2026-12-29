import React, { useState } from 'react';
import { Download, Play, Plus } from 'lucide-react';
import { downloadJsonFile } from '../characters/CharacterLibrary';
import type { ArenaDefinition } from '../types/schema';

interface ArenasViewProps {
  arenas: ArenaDefinition[];
  selectedArenaId: string;
  onSelectArena: (id: string) => void;
  onSaveArena: (arena: ArenaDefinition) => void;
}

const WEATHER_LABELS: Record<ArenaDefinition['weather'], string> = {
  clear: 'Despejado',
  dust: 'Polvo en suspensión',
  embers: 'Brasas ascendentes',
  fireflies: 'Luciérnagas',
  ash: 'Ceniza',
  sparks: 'Chispas de energía',
  rain: 'Lluvia y tormenta',
};

const HAZARD_LABELS: Record<ArenaDefinition['hazard']['type'], string> = {
  none: 'Sin peligro ambiental',
  lava_edge: 'Borde de lava',
  storm: 'Tormenta eléctrica',
  void_ring: 'Anillo del vacío',
};

export const ArenasView: React.FC<ArenasViewProps> = ({
  arenas,
  selectedArenaId,
  onSelectArena,
  onSaveArena,
}) => {
  const [editing, setEditing] = useState<ArenaDefinition | null>(null);

  const handleCreateCustom = () => {
    const id = `arena_${Date.now().toString(36).slice(-5)}`;
    setEditing({
      id,
      name: 'Nueva Arena',
      theme: 'colosseum',
      description: 'Escenario personalizado configurado desde el constructor.',
      radius: 20,
      skyColor: '#1e293b',
      fogColor: '#1e293b',
      fogDensity: 0.012,
      groundColor: '#6b7280',
      accentColor: '#f59e0b',
      ambientLightColor: '#93c5fd',
      groundLightColor: '#374151',
      keyLightColor: '#fde68a',
      keyLightIntensity: 2.5,
      pillarCount: 6,
      pillarDestructible: true,
      weather: 'dust',
      hazard: { type: 'none', damagePerSecond: 0 },
      spawnDistance: 12,
    });
  };

  return (
    <div className="mx-auto h-full max-w-[1320px] overflow-y-auto p-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Escenarios 3D</h1>
          <p className="mt-1 text-sm text-slate-400">
            Cada arena es independiente de los luchadores y se define en su propio formato JSON.
          </p>
        </div>
        <button
          onClick={handleCreateCustom}
          className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
        >
          <Plus className="h-4 w-4" /> Nueva arena
        </button>
      </div>

      {editing && (
        <div className="mb-8 rounded-xl border border-amber-500/40 bg-[#0d1118] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-white">Constructor de escenario</h2>
            <div className="flex gap-2">
              <button
                onClick={() => setEditing(null)}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  onSaveArena(editing);
                  setEditing(null);
                }}
                className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-400"
              >
                Guardar arena
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 text-xs">
            <label className="space-y-1">
              <span className="text-slate-400">Nombre</span>
              <input
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="w-full rounded border border-slate-700 bg-[#090b10] px-2.5 py-1.5 text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Tema base</span>
              <select
                value={editing.theme}
                onChange={(e) => setEditing({ ...editing, theme: e.target.value as ArenaDefinition['theme'] })}
                className="w-full rounded border border-slate-700 bg-[#090b10] px-2.5 py-1.5 text-white"
              >
                <option value="colosseum">Coliseo</option>
                <option value="ruined_city">Ciudad destruida</option>
                <option value="forest">Bosque</option>
                <option value="desert">Desierto</option>
                <option value="inferno">Dimensión infernal</option>
                <option value="futuristic">Escenario futurista</option>
                <option value="tournament">Torneo de las Artes</option>
                <option value="night_city">Ciudad Nocturna</option>
                <option value="collapsing_planet">Planeta Colapsando</option>
                <option value="sky_citadel">Ciudadela Celeste</option>
                <option value="frozen_abyss">Abismo Glacial</option>
                <option value="dojo_temple">Templo del Vacío</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Radio (m)</span>
              <input
                type="number"
                min={14}
                max={34}
                value={editing.radius}
                onChange={(e) => setEditing({ ...editing, radius: Number(e.target.value) })}
                className="font-mono-num w-full rounded border border-slate-700 bg-[#090b10] px-2.5 py-1.5 text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Pilares destructibles</span>
              <input
                type="number"
                min={0}
                max={12}
                value={editing.pillarCount}
                onChange={(e) => setEditing({ ...editing, pillarCount: Number(e.target.value) })}
                className="font-mono-num w-full rounded border border-slate-700 bg-[#090b10] px-2.5 py-1.5 text-white"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs">
            <label className="space-y-1">
              <span className="text-slate-400">Color suelo</span>
              <input
                type="color"
                value={editing.groundColor}
                onChange={(e) => setEditing({ ...editing, groundColor: e.target.value })}
                className="h-9 w-full rounded border border-slate-700 bg-[#090b10]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Color cielo</span>
              <input
                type="color"
                value={editing.skyColor}
                onChange={(e) => setEditing({ ...editing, skyColor: e.target.value, fogColor: e.target.value })}
                className="h-9 w-full rounded border border-slate-700 bg-[#090b10]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Acento</span>
              <input
                type="color"
                value={editing.accentColor}
                onChange={(e) => setEditing({ ...editing, accentColor: e.target.value })}
                className="h-9 w-full rounded border border-slate-700 bg-[#090b10]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Clima</span>
              <select
                value={editing.weather}
                onChange={(e) => setEditing({ ...editing, weather: e.target.value as ArenaDefinition['weather'] })}
                className="w-full rounded border border-slate-700 bg-[#090b10] px-2.5 py-2 text-white"
              >
                {Object.entries(WEATHER_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>{lbl}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Peligro ambiental</span>
              <select
                value={editing.hazard.type}
                onChange={(e) => {
                  const t = e.target.value as ArenaDefinition['hazard']['type'];
                  setEditing({
                    ...editing,
                    hazard: {
                      type: t,
                      damagePerSecond: t === 'none' ? 0 : 80,
                      innerRadius: t === 'none' ? undefined : editing.radius - 4,
                    },
                  });
                }}
                className="w-full rounded border border-slate-700 bg-[#090b10] px-2.5 py-2 text-white"
              >
                {Object.entries(HAZARD_LABELS).map(([k, lbl]) => (
                  <option key={k} value={k}>{lbl}</option>
                ))}
              </select>
            </label>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(editing.ringOut)}
              onChange={(e) => setEditing({ ...editing, ringOut: e.target.checked })}
              className="accent-amber-500"
            />
            Permitir victoria por Ring Out (expulsar al rival fuera del borde)
          </label>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {arenas.map((arena) => {
          const isActive = arena.id === selectedArenaId;
          return (
            <div
              key={arena.id}
              className={`flex flex-col overflow-hidden rounded-xl border transition-colors ${
                isActive ? 'border-amber-500/70 bg-[#10151f]' : 'border-slate-800 bg-[#0d1118]'
              }`}
            >
              {/* Vista previa atmosférica procedural */}
              <div
                className="relative h-40 w-full overflow-hidden"
                style={{
                  background: `radial-gradient(circle at 50% 62%, ${arena.accentColor}44, transparent 58%), linear-gradient(180deg, ${arena.skyColor} 0%, ${arena.fogColor} 58%, ${arena.groundColor} 100%)`,
                }}
              >
                <svg viewBox="0 0 400 160" className="h-full w-full opacity-45" preserveAspectRatio="none">
                  <ellipse cx="200" cy="148" rx="165" ry="28" fill="none" stroke={arena.accentColor} strokeWidth="1.5" />
                  <ellipse cx="200" cy="148" rx="78" ry="12" fill="none" stroke={arena.accentColor} strokeWidth="1" />
                  {Array.from({ length: Math.min(8, arena.pillarCount) }).map((_, i) => {
                    const x = 60 + i * 40;
                    return (
                      <rect key={i} x={x} y={64 + (i % 2) * 10} width="10" height="58" fill="#090b10" opacity="0.65" />
                    );
                  })}
                </svg>
                {isActive && (
                  <div className="absolute right-3 top-3 rounded bg-[#090b10]/85 px-2.5 py-1 text-[11px] font-medium text-amber-400">
                    Activa
                  </div>
                )}
              </div>

              <div className="flex flex-1 flex-col p-5">
                <h2 className="font-display text-xl font-bold text-white">{arena.name}</h2>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400 flex-1">
                  {arena.description}
                </p>

                <div className="mt-4 flex flex-wrap gap-x-2 gap-y-1 text-[11px] text-slate-300">
                  <span>Radio {arena.radius}m</span>
                  <span className="text-slate-600">·</span>
                  <span>{arena.pillarCount} pilares</span>
                  <span className="text-slate-600">·</span>
                  <span>{WEATHER_LABELS[arena.weather]}</span>
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  {HAZARD_LABELS[arena.hazard.type]}
                  {arena.ringOut && <span className="ml-2 text-amber-400">· Ring Out activo</span>}
                </div>

                <div className="mt-5 flex items-center gap-2">
                  <button
                    onClick={() => onSelectArena(arena.id)}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors"
                  >
                    <Play className="h-3.5 w-3.5" /> Cargar escenario
                  </button>
                  <button
                    onClick={() => downloadJsonFile(`${arena.id}.json`, arena)}
                    className="rounded-lg border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:bg-slate-800"
                    title="Exportar JSON"
                    aria-label="Exportar arena JSON"
                  >
                    <Download className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
