import React, { useState } from 'react';
import { Award, BarChart3, FastForward, Play, RotateCcw, Trophy } from 'lucide-react';
import { getHeadToHead, getSortedEloLeaderboard } from '../statistics/RankingManager';
import { computeAutoTierList } from '../statistics/TierListManager';
import {
  createTournament,
  simulateTournamentMatch,
} from '../statistics/TournamentManager';
import type {
  ArenaDefinition,
  BattleRecord,
  BattleRuleMode,
  CharacterDefinition,
  RankingState,
  TierListEntry,
  TournamentState,
} from '../types/schema';

interface TournamentsViewProps {
  characters: CharacterDefinition[];
  arenas: ArenaDefinition[];
  tournaments: TournamentState[];
  rankings: RankingState;
  onResetRankings: () => void;
  onSaveTournament: (t: TournamentState) => void;
  onRecordBattle: (record: BattleRecord) => void;
  onWatchInArena: (f1Id: string, f2Id: string, arenaId: string, ruleMode: BattleRuleMode) => void;
}

export const TournamentsView: React.FC<TournamentsViewProps> = ({
  characters,
  arenas,
  tournaments,
  rankings,
  onResetRankings,
  onSaveTournament,
  onRecordBattle,
  onWatchInArena,
}) => {
  const [subTab, setSubTab] = useState<'tournaments' | 'tierlist' | 'ranking'>('tournaments');
  const [h2hA, setH2hA] = useState<string>(() => characters[0]?.id ?? '');
  const [h2hB, setH2hB] = useState<string>(() => characters[1]?.id ?? characters[0]?.id ?? '');
  const [name, setName] = useState('Copa Multiversal');
  const [format, setFormat] = useState<TournamentState['format']>('single_elimination');
  const [arenaId, setArenaId] = useState(arenas[0]?.id ?? 'colosseum');
  const [ruleMode, setRuleMode] = useState<BattleRuleMode>('balanced');
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    characters.slice(0, Math.min(8, characters.length)).map((c) => c.id)
  );
  const [activeTournamentId, setActiveTournamentId] = useState<string>(tournaments[0]?.id ?? '');
  const [tierEntries, setTierEntries] = useState<TierListEntry[]>([]);
  const [tierRunning, setTierRunning] = useState(false);
  const [tierProgress, setTierProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });

  const handleRunTierList = async () => {
    if (tierRunning || characters.length < 2) return;
    setTierRunning(true);
    setTierProgress({ done: 0, total: (characters.length * (characters.length - 1)) / 2 });
    const arena = arenas.find((a) => a.id === arenaId) ?? arenas[0];
    const results = await computeAutoTierList(characters, arena, ruleMode, (done, total) => {
      setTierProgress({ done, total });
    });
    setTierEntries(results);
    setTierRunning(false);
  };

  const activeTournament =
    tournaments.find((t) => t.id === activeTournamentId) ?? tournaments[0] ?? null;

  const toggleParticipant = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCreate = () => {
    if (selectedIds.length < 4) return;
    const t = createTournament(name.trim() || 'Torneo', format, selectedIds, arenaId, ruleMode);
    onSaveTournament(t);
    setActiveTournamentId(t.id);
  };

  const handleSimulateMatch = (matchId: string) => {
    if (!activeTournament) return;
    const arena = arenas.find((a) => a.id === activeTournament.arenaId) ?? arenas[0];
    const { updated, record } = simulateTournamentMatch(activeTournament, matchId, characters, arena);
    if (record) onRecordBattle(record);
    onSaveTournament(updated);
  };

  const handleSimulateAll = () => {
    if (!activeTournament) return;
    const arena = arenas.find((a) => a.id === activeTournament.arenaId) ?? arenas[0];
    let current = activeTournament;
    for (let safety = 0; safety < 64; safety++) {
      const next = current.matches.find((m) => !m.completed && m.fighter1Id && m.fighter2Id);
      if (!next) break;
      const { updated, record } = simulateTournamentMatch(current, next.id, characters, arena);
      if (record) onRecordBattle(record);
      current = updated;
    }
    onSaveTournament(current);
  };

  const charName = (id: string | null) =>
    id ? characters.find((c) => c.id === id)?.name ?? id : 'Por definir';

  const rounds = activeTournament
    ? Array.from(new Set(activeTournament.matches.map((m) => m.round))).sort((a, b) => a - b)
    : [];

  return (
    <div className="mx-auto h-full max-w-[1320px] overflow-y-auto p-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">
            {subTab === 'tournaments'
              ? 'Torneos'
              : subTab === 'tierlist'
              ? 'Tier List automática'
              : 'Ranking ELO'}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            {subTab === 'tournaments'
              ? 'Eliminación directa o liga de todos contra todos ejecutados con el motor real de combate.'
              : subTab === 'tierlist'
              ? 'Simula cientos de enfrentamientos reales entre todos los luchadores para calcular su rango real.'
              : 'Clasificación persistente basada en duelos 1v1 y registro histórico cara a cara entre rivales.'}
          </p>
        </div>
        <div className="flex rounded-lg border border-slate-800 bg-[#0d1118] p-1">
          <button
            onClick={() => setSubTab('tournaments')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              subTab === 'tournaments' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Trophy className="h-3.5 w-3.5" /> Torneos
          </button>
          <button
            onClick={() => setSubTab('tierlist')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              subTab === 'tierlist' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5" /> Tier List
          </button>
          <button
            onClick={() => setSubTab('ranking')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              subTab === 'ranking' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Award className="h-3.5 w-3.5" /> Ranking ELO
          </button>
        </div>
      </div>

      {subTab === 'ranking' && (() => {
        const leaderboard = getSortedEloLeaderboard(rankings, characters);
        const charAObj = characters.find((c) => c.id === h2hA) ?? characters[0];
        const charBObj = characters.find((c) => c.id === h2hB) ?? characters[1] ?? characters[0];
        const h2h =
          charAObj && charBObj && charAObj.id !== charBObj.id
            ? getHeadToHead(rankings, charAObj.id, charBObj.id)
            : null;
        return (
          <div className="space-y-5">
            {/* Cara a cara */}
            <div className="rounded-xl border border-slate-800 bg-[#0d1118] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-white">Rivalidad cara a cara</h2>
                  <p className="text-xs text-slate-400">Consulta el historial acumulado entre dos luchadores en combates 1v1.</p>
                </div>
                <button
                  onClick={onResetRankings}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#090b10] px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-red-500/50 hover:text-red-300 transition-colors"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reiniciar ranking
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <select
                  aria-label="Primer luchador"
                  value={h2hA}
                  onChange={(e) => setH2hA(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-[#090b10] px-3 py-2 text-sm text-white"
                >
                  {characters.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <span className="font-display text-xs font-bold text-amber-400">VS</span>
                <select
                  aria-label="Segundo luchador"
                  value={h2hB}
                  onChange={(e) => setH2hB(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-[#090b10] px-3 py-2 text-sm text-white"
                >
                  {characters.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              {charAObj && charBObj && charAObj.id === charBObj.id ? (
                <div className="text-xs text-slate-400">Selecciona dos luchadores diferentes para comparar su historial.</div>
              ) : h2h && h2h.totalMatches > 0 ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-lg border border-slate-800 bg-[#090b10] p-3.5">
                    <div className="text-[11px] text-slate-400">Victorias {charAObj.name}</div>
                    <div className="font-mono-num mt-1 text-2xl font-bold text-amber-300">{h2h.winsA}</div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#090b10] p-3.5">
                    <div className="text-[11px] text-slate-400">Victorias {charBObj.name}</div>
                    <div className="font-mono-num mt-1 text-2xl font-bold text-sky-300">{h2h.winsB}</div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#090b10] p-3.5">
                    <div className="text-[11px] text-slate-400">Empates · Total</div>
                    <div className="font-mono-num mt-1 text-2xl font-bold text-slate-200">
                      {h2h.draws} <span className="text-sm font-normal text-slate-500">/ {h2h.totalMatches}</span>
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#090b10] p-3.5">
                    <div className="text-[11px] text-slate-400">Duración media · Último</div>
                    <div className="font-mono-num mt-1 text-sm font-semibold text-white">
                      {h2h.avgDuration.toFixed(1)}s
                    </div>
                    <div className="mt-0.5 text-[11px] text-emerald-300 truncate">
                      {h2h.lastWinnerId === 'draw' ? 'Empate' : charName(h2h.lastWinnerId)}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-slate-800 bg-[#090b10] px-4 py-3 text-xs text-slate-400">
                  Aún no hay enfrentamientos 1v1 registrados entre {charAObj?.name} y {charBObj?.name}.
                </div>
              )}
            </div>

            {/* Tabla ELO */}
            <div className="rounded-xl border border-slate-800 bg-[#0d1118] p-5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-3 font-medium">Pos.</th>
                    <th className="py-2 pr-4 font-medium">Luchador</th>
                    <th className="py-2 px-3 font-medium">ELO</th>
                    <th className="py-2 px-3 font-medium">Récord V-D-E</th>
                    <th className="py-2 px-3 font-medium">Racha actual</th>
                    <th className="py-2 pl-3 font-medium">Pico ELO</th>
                  </tr>
                </thead>
                <tbody>
                  {leaderboard.map((entry, idx) => {
                    const color = characters.find((c) => c.id === entry.characterId)?.visual?.primaryColor ?? '#f59e0b';
                    return (
                      <tr key={entry.characterId} className="border-b border-slate-800/50 text-slate-200">
                        <td className="font-mono-num py-2.5 pr-3 font-semibold text-slate-400">#{idx + 1}</td>
                        <td className="py-2.5 pr-4 font-medium text-white">
                          <span className="inline-flex items-center gap-2">
                            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
                            {entry.characterName}
                          </span>
                        </td>
                        <td className="font-mono-num py-2.5 px-3 font-bold text-amber-300">{entry.rating}</td>
                        <td className="font-mono-num py-2.5 px-3">
                          <span className="text-emerald-300">{entry.wins}</span>-
                          <span className="text-red-300">{entry.losses}</span>-
                          <span className="text-slate-400">{entry.draws}</span>
                        </td>
                        <td className="font-mono-num py-2.5 px-3 text-sky-300">
                          {entry.streak > 0 ? `+${entry.streak}` : '0'}
                        </td>
                        <td className="font-mono-num py-2.5 pl-3 text-slate-300">{entry.peakRating}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {subTab === 'tierlist' && (
        <div className="space-y-5">
          <div className="rounded-xl border border-slate-800 bg-[#0d1118] p-5 flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap gap-4 text-xs">
              <label className="space-y-1">
                <span className="text-slate-400">Escenario</span>
                <select
                  value={arenaId}
                  onChange={(e) => setArenaId(e.target.value)}
                  className="block rounded-lg border border-slate-700 bg-[#090b10] px-3 py-2 text-sm text-white"
                >
                  {arenas.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">Reglas</span>
                <select
                  value={ruleMode}
                  onChange={(e) => setRuleMode(e.target.value as BattleRuleMode)}
                  className="block rounded-lg border border-slate-700 bg-[#090b10] px-3 py-2 text-sm text-white"
                >
                  <option value="balanced">Equilibrado</option>
                  <option value="original">Estadísticas originales</option>
                </select>
              </label>
            </div>
            <button
              onClick={handleRunTierList}
              disabled={tierRunning}
              className="rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50 transition-colors"
            >
              {tierRunning
                ? `Simulando ${tierProgress.done}/${tierProgress.total}...`
                : 'Generar Tier List completa'}
            </button>
          </div>

          {tierRunning && tierProgress.total > 0 && (
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-amber-500 transition-all duration-150"
                style={{ width: `${(tierProgress.done / tierProgress.total) * 100}%` }}
              />
            </div>
          )}

          {tierEntries.length > 0 && (
            <div className="rounded-xl border border-slate-800 bg-[#0d1118] p-5 space-y-6">
              {(['S', 'A', 'B', 'C'] as const).map((tier) => {
                const group = tierEntries.filter((e) => e.tier === tier);
                if (group.length === 0) return null;
                const badgeColor =
                  tier === 'S'
                    ? 'bg-red-500/20 text-red-300 border-red-500/50'
                    : tier === 'A'
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                    : tier === 'B'
                    ? 'bg-sky-500/20 text-sky-300 border-sky-500/50'
                    : 'bg-slate-700/40 text-slate-300 border-slate-600/50';
                return (
                  <div key={tier} className="flex flex-col sm:flex-row gap-3 border-b border-slate-800/70 pb-4 last:border-b-0 last:pb-0">
                    <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border font-display text-2xl font-black ${badgeColor}`}>
                      {tier}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {group.map((e) => (
                        <div
                          key={e.characterId}
                          className="rounded-lg border border-slate-800 bg-[#090b10] px-3 py-2 text-xs min-w-[140px]"
                        >
                          <div className="flex items-center gap-1.5 font-semibold text-white">
                            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: e.primaryColor }} />
                            {e.characterName}
                          </div>
                          <div className="mt-1 font-mono-num text-[11px] text-slate-400">
                            {e.winRate}% vic. · {e.wins}-{e.losses} · Combo {e.maxCombo}x
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}

              <div className="overflow-x-auto pt-2">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400">
                      <th className="py-2 pr-3">Rango</th>
                      <th className="py-2 pr-4">Luchador</th>
                      <th className="py-2 px-3">% Victorias</th>
                      <th className="py-2 px-3">Daño medio</th>
                      <th className="py-2 px-3">Daño transformado</th>
                      <th className="py-2 px-3">% Evolución</th>
                      <th className="py-2 pl-3">Combo máx.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tierEntries.map((e) => (
                      <tr key={e.characterId} className="border-b border-slate-800/50 text-slate-200">
                        <td className="py-2 pr-3 font-display font-bold text-amber-300">{e.tier}</td>
                        <td className="py-2 pr-4 font-medium text-white">{e.characterName}</td>
                        <td className="font-mono-num py-2 px-3 text-emerald-300">{e.winRate}%</td>
                        <td className="font-mono-num py-2 px-3 text-amber-200">{e.avgDamage}</td>
                        <td className="font-mono-num py-2 px-3 text-sky-300">{e.transformedDamageShare}%</td>
                        <td className="font-mono-num py-2 px-3 text-slate-300">{e.transformRate}%</td>
                        <td className="font-mono-num py-2 pl-3 text-slate-300">{e.maxCombo}x</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'tournaments' && (
        <>
      {/* Creador de torneo */}
      <div className="rounded-xl border border-slate-800 bg-[#0d1118] p-5 space-y-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4 text-xs">
          <label className="space-y-1">
            <span className="text-slate-400">Nombre del torneo</span>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#090b10] px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Formato</span>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as TournamentState['format'])}
              className="w-full rounded-lg border border-slate-700 bg-[#090b10] px-3 py-2 text-sm text-white"
            >
              <option value="single_elimination">Eliminación directa</option>
              <option value="round_robin">Todos contra todos</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Escenario</span>
            <select
              value={arenaId}
              onChange={(e) => setArenaId(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-[#090b10] px-3 py-2 text-sm text-white"
            >
              {arenas.map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-slate-400">Reglas</span>
            <select
              value={ruleMode}
              onChange={(e) => setRuleMode(e.target.value as BattleRuleMode)}
              className="w-full rounded-lg border border-slate-700 bg-[#090b10] px-3 py-2 text-sm text-white"
            >
              <option value="balanced">Equilibrado</option>
              <option value="original">Estadísticas originales</option>
            </select>
          </label>
        </div>

        <div>
          <div className="mb-2 text-xs text-slate-400">
            Participantes seleccionados ({selectedIds.length} · mínimo 4)
          </div>
          <div className="flex flex-wrap gap-2">
            {characters.map((c) => {
              const selected = selectedIds.includes(c.id);
              return (
                <button
                  key={c.id}
                  onClick={() => toggleParticipant(c.id)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    selected
                      ? 'border-amber-500/70 bg-amber-500/20 text-amber-200'
                      : 'border-slate-800 bg-[#090b10] text-slate-400 hover:text-white'
                  }`}
                >
                  {c.name}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            onClick={handleCreate}
            disabled={selectedIds.length < 4}
            className="rounded-lg bg-amber-500 px-5 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40 transition-colors"
          >
            Generar cuadro
          </button>
        </div>
      </div>

      {/* Torneo activo */}
      {activeTournament && (
        <div className="rounded-xl border border-slate-800 bg-[#0d1118] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">{activeTournament.name}</h2>
              <p className="text-xs text-slate-400">
                {activeTournament.format === 'single_elimination' ? 'Eliminación directa' : 'Todos contra todos'}
                {' · '}
                {arenas.find((a) => a.id === activeTournament.arenaId)?.name ?? activeTournament.arenaId}
                {' · '}
                {activeTournament.ruleMode === 'balanced' ? 'Equilibrado' : 'Original'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {tournaments.length > 1 && (
                <select
                  value={activeTournament.id}
                  onChange={(e) => setActiveTournamentId(e.target.value)}
                  className="rounded-lg border border-slate-700 bg-[#090b10] px-3 py-1.5 text-xs text-slate-200"
                >
                  {tournaments.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              )}
              {!activeTournament.championId && (
                <button
                  onClick={handleSimulateAll}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                >
                  <FastForward className="h-3.5 w-3.5" /> Simular todo
                </button>
              )}
            </div>
          </div>

          {activeTournament.championId && (
            <div className="flex items-center gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-3">
              <Trophy className="h-6 w-6 text-amber-400" />
              <div>
                <div className="text-xs text-amber-400">Campeón del torneo</div>
                <div className="font-display text-xl font-bold text-white">
                  {charName(activeTournament.championId)}
                </div>
              </div>
            </div>
          )}

          {/* Cuadro / rondas */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {rounds.map((r) => (
              <div key={r} className="space-y-3">
                <h3 className="font-display text-sm font-semibold text-slate-300">
                  {activeTournament.format === 'single_elimination' ? `Ronda ${r}` : 'Enfrentamientos'}
                </h3>
                {activeTournament.matches
                  .filter((m) => m.round === r)
                  .map((m) => {
                    const ready = Boolean(m.fighter1Id && m.fighter2Id && !m.completed);
                    return (
                      <div key={m.id} className="rounded-lg border border-slate-800 bg-[#090b10] p-3.5 space-y-2">
                        <div className="flex items-center justify-between text-sm">
                          <span className={m.winnerId === m.fighter1Id ? 'font-semibold text-amber-300' : 'text-slate-200'}>
                            {charName(m.fighter1Id)}
                          </span>
                          <span className="text-xs text-slate-500">vs</span>
                          <span className={m.winnerId === m.fighter2Id ? 'font-semibold text-amber-300' : 'text-slate-200'}>
                            {charName(m.fighter2Id)}
                          </span>
                        </div>
                        {m.completed ? (
                          <div className="flex justify-between text-[11px] text-slate-400">
                            <span>Ganador: {charName(m.winnerId)}</span>
                            <span className="font-mono-num">{m.scoreLabel}</span>
                          </div>
                        ) : ready ? (
                          <div className="flex gap-2 pt-1">
                            <button
                              onClick={() => handleSimulateMatch(m.id)}
                              className="flex-1 rounded border border-slate-700 bg-slate-900 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                            >
                              Simular
                            </button>
                            <button
                              onClick={() =>
                                onWatchInArena(m.fighter1Id!, m.fighter2Id!, activeTournament.arenaId, activeTournament.ruleMode)
                              }
                              className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/25"
                            >
                              <Play className="h-3 w-3" /> Ver 3D
                            </button>
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-500">Esperando resultado previo</div>
                        )}
                      </div>
                    );
                  })}
              </div>
            ))}
          </div>

          {/* Clasificación */}
          <div className="overflow-x-auto border-t border-slate-800 pt-4">
            <h3 className="mb-3 font-display text-sm font-semibold text-slate-300">Clasificación</h3>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-4 font-medium">Luchador</th>
                  <th className="py-2 px-3 font-medium">Victorias</th>
                  <th className="py-2 px-3 font-medium">Derrotas</th>
                  <th className="py-2 px-3 font-medium">Daño infligido</th>
                  <th className="py-2 pl-3 font-medium">Daño recibido</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(activeTournament.standings)
                  .sort((a, b) => b[1].wins - a[1].wins || b[1].damageDealt - a[1].damageDealt)
                  .map(([id, st]) => (
                    <tr key={id} className="border-b border-slate-800/50 text-slate-200">
                      <td className="py-2 pr-4 font-medium text-white">{charName(id)}</td>
                      <td className="font-mono-num py-2 px-3 text-emerald-300">{st.wins}</td>
                      <td className="font-mono-num py-2 px-3 text-slate-400">{st.losses}</td>
                      <td className="font-mono-num py-2 px-3 text-amber-300">{st.damageDealt}</td>
                      <td className="font-mono-num py-2 pl-3 text-slate-400">{st.damageTaken}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};
