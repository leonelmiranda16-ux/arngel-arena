/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { ArenaView } from './components/ArenaView';
import { ArenasView } from './components/ArenasView';
import { CharactersView } from './components/CharactersView';
import { HistoryView } from './components/HistoryView';
import { ImportJsonModal } from './components/ImportJsonModal';
import { TournamentsView } from './components/TournamentsView';
import {
  loadArenasFromStorage,
  loadCharactersFromStorage,
  loadHistoryFromStorage,
  loadTournamentsFromStorage,
  saveArenasToStorage,
  saveCharactersToStorage,
  saveHistoryToStorage,
  saveTournamentsToStorage,
} from './characters/CharacterLibrary';
import {
  loadRankingsFromStorage,
  recordMatchIntoRankings,
  resetRankings,
  saveRankingsToStorage,
} from './statistics/RankingManager';
import type {
  ArenaDefinition,
  BattleRecord,
  BattleRuleMode,
  CharacterDefinition,
  RankingState,
  TournamentState,
} from './types/schema';

type AppTab = 'arena' | 'characters' | 'arenas' | 'tournaments' | 'history';

const NAV_ITEMS: Array<{ id: AppTab; label: string }> = [
  { id: 'arena', label: 'Arena' },
  { id: 'characters', label: 'Personajes' },
  { id: 'arenas', label: 'Escenarios' },
  { id: 'tournaments', label: 'Torneos' },
  { id: 'history', label: 'Historial' },
];

export default function App() {
  const [tab, setTab] = useState<AppTab>('arena');
  const [characters, setCharacters] = useState<CharacterDefinition[]>(() => loadCharactersFromStorage());
  const [arenas, setArenas] = useState<ArenaDefinition[]>(() => loadArenasFromStorage());
  const [history, setHistory] = useState<BattleRecord[]>(() => loadHistoryFromStorage());
  const [tournaments, setTournaments] = useState<TournamentState[]>(() => loadTournamentsFromStorage());
  const [rankings, setRankings] = useState<RankingState>(() => loadRankingsFromStorage());
  const [selectedIds, setSelectedIds] = useState<[string, string]>(() => {
    const list = loadCharactersFromStorage();
    return [list[0]?.id ?? '', list[1]?.id ?? list[0]?.id ?? ''];
  });
  const [selectedArenaId, setSelectedArenaId] = useState<string>(() => loadArenasFromStorage()[0]?.id ?? 'colosseum');
  const [ruleMode, setRuleMode] = useState<BattleRuleMode>('original');
  const [seed, setSeed] = useState<number>(2026);
  const [autoReplayNonce, setAutoReplayNonce] = useState<number>(0);
  const [importOpen, setImportOpen] = useState(false);

  useEffect(() => {
    saveCharactersToStorage(characters);
  }, [characters]);

  useEffect(() => {
    saveArenasToStorage(arenas);
  }, [arenas]);

  useEffect(() => {
    saveHistoryToStorage(history);
  }, [history]);

  useEffect(() => {
    saveTournamentsToStorage(tournaments);
  }, [tournaments]);

  useEffect(() => {
    saveRankingsToStorage(rankings);
  }, [rankings]);

  const handleSaveCharacter = (char: CharacterDefinition) => {
    setCharacters((prev) => {
      const idx = prev.findIndex((c) => c.id === char.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = char;
        return next;
      }
      return [...prev, char];
    });
  };

  const handleDeleteCharacter = (id: string) => {
    setCharacters((prev) => {
      const next = prev.filter((c) => c.id !== id);
      if (next.length === 0) {
        setSelectedIds(['', '']);
      } else if (selectedIds[0] === id) {
        setSelectedIds([next[0].id, selectedIds[1] === id ? (next[1]?.id ?? next[0].id) : selectedIds[1]]);
      } else if (selectedIds[1] === id) {
        setSelectedIds([selectedIds[0], next[1]?.id ?? next[0].id]);
      }
      return next;
    });
  };

  const handleImportCharacter = (char: CharacterDefinition) => {
    handleSaveCharacter(char);
    setSelectedIds((prev) => {
      if (!prev[0]) return [char.id, char.id];
      return [prev[0], char.id];
    });
    setTab('arena');
  };

  const handleSelectFighter = (slot: 0 | 1, id: string) => {
    setSelectedIds((prev) => (slot === 0 ? [id, prev[1]] : [prev[0], id]));
    setAutoReplayNonce(0);
  };

  const handleLoadInArena = (slot: 0 | 1, id: string) => {
    handleSelectFighter(slot, id);
    setTab('arena');
  };

  const handleSaveArena = (arena: ArenaDefinition) => {
    setArenas((prev) => {
      const idx = prev.findIndex((a) => a.id === arena.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = arena;
        return next;
      }
      return [...prev, arena];
    });
    setSelectedArenaId(arena.id);
  };

  const handleBattleFinished = (record: BattleRecord) => {
    setHistory((prev) => [record, ...prev].slice(0, 60));
    setRankings((prev) => recordMatchIntoRankings(prev, record));
  };

  const handleResetRankings = () => {
    setRankings(resetRankings());
  };

  const handleSaveTournament = (t: TournamentState) => {
    setTournaments((prev) => {
      const idx = prev.findIndex((x) => x.id === t.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = t;
        return next;
      }
      return [t, ...prev];
    });
  };

  const handleWatchTournamentMatch = (f1Id: string, f2Id: string, arenaId: string, mode: BattleRuleMode) => {
    setSelectedIds([f1Id, f2Id]);
    setSelectedArenaId(arenaId);
    setRuleMode(mode);
    setSeed(Math.floor(1000 + Math.random() * 98000));
    setAutoReplayNonce(0);
    setTab('arena');
  };

  const handleReplay = (record: BattleRecord) => {
    setSelectedIds(record.fighterIds);
    setSelectedArenaId(record.arenaId);
    setRuleMode(record.ruleMode);
    setSeed(record.seed);
    setAutoReplayNonce((n) => n + 1);
    setTab('arena');
  };

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#090b10] text-[#e8ecf4]">
      {/* Barra superior: exactamente 3 zonas */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-8 border-b border-slate-800/90 bg-[#0b0d13] px-5">
        <a
          href="#arena"
          onClick={(e) => {
            e.preventDefault();
            setTab('arena');
          }}
          className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          Ultimate Battle Arena
        </a>

        <nav className="flex items-center gap-6 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active ? 'text-white' : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-0.5 bg-amber-500" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            onClick={() => setImportOpen(true)}
            className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
          >
            Importar JSON
          </button>
        </div>
      </header>

      {/* Contenido principal */}
      <main className="relative min-h-0 flex-1 overflow-hidden">
        {tab === 'arena' && (
          <ArenaView
            characters={characters}
            arenas={arenas}
            selectedIds={selectedIds}
            selectedArenaId={selectedArenaId}
            ruleMode={ruleMode}
            seed={seed}
            autoReplayNonce={autoReplayNonce}
            onSelectFighter={handleSelectFighter}
            onSelectArena={setSelectedArenaId}
            onChangeRuleMode={setRuleMode}
            onChangeSeed={setSeed}
            onBattleFinished={handleBattleFinished}
            onOpenImport={() => setImportOpen(true)}
            onOpenCharacters={() => setTab('characters')}
          />
        )}

        {tab === 'characters' && (
          <CharactersView
            characters={characters}
            onSaveCharacter={handleSaveCharacter}
            onDeleteCharacter={handleDeleteCharacter}
            onLoadInArena={handleLoadInArena}
            onOpenImport={() => setImportOpen(true)}
          />
        )}

        {tab === 'arenas' && (
          <ArenasView
            arenas={arenas}
            selectedArenaId={selectedArenaId}
            onSelectArena={(id) => {
              setSelectedArenaId(id);
              setTab('arena');
            }}
            onSaveArena={handleSaveArena}
          />
        )}

        {tab === 'tournaments' && (
          <TournamentsView
            characters={characters}
            arenas={arenas}
            tournaments={tournaments}
            rankings={rankings}
            onResetRankings={handleResetRankings}
            onSaveTournament={handleSaveTournament}
            onRecordBattle={handleBattleFinished}
            onWatchInArena={handleWatchTournamentMatch}
          />
        )}

        {tab === 'history' && (
          <HistoryView
            records={history}
            onReplay={handleReplay}
            onClearHistory={() => setHistory([])}
          />
        )}
      </main>

      <ImportJsonModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImport={handleImportCharacter}
      />
    </div>
  );
}
