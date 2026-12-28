import type { BattleRecord, CharacterDefinition, EloEntry, HeadToHeadRecord, RankingState } from '../types/schema';

const RANKING_STORAGE_KEY = 'uba_rankings_v1';
const BASE_ELO = 1200;
const K_FACTOR = 28;

function emptyState(): RankingState {
  return {
    elos: {},
    rivalries: {},
  };
}

export function pairKey(idA: string, idB: string): string {
  return idA < idB ? `${idA}__${idB}` : `${idB}__${idA}`;
}

export function loadRankingsFromStorage(): RankingState {
  try {
    const raw = localStorage.getItem(RANKING_STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw) as Partial<RankingState>;
    return {
      elos: parsed.elos && typeof parsed.elos === 'object' ? parsed.elos : {},
      rivalries: parsed.rivalries && typeof parsed.rivalries === 'object' ? parsed.rivalries : {},
    };
  } catch {
    return emptyState();
  }
}

export function saveRankingsToStorage(state: RankingState): void {
  try {
    localStorage.setItem(RANKING_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignorar errores de cuota
  }
}

function getOrCreateElo(state: RankingState, id: string, name: string): EloEntry {
  const existing = state.elos[id];
  if (existing) {
    existing.characterName = name;
    return existing;
  }
  const fresh: EloEntry = {
    characterId: id,
    characterName: name,
    rating: BASE_ELO,
    wins: 0,
    losses: 0,
    draws: 0,
    streak: 0,
    bestStreak: 0,
    peakRating: BASE_ELO,
  };
  state.elos[id] = fresh;
  return fresh;
}

export function recordMatchIntoRankings(
  current: RankingState,
  record: BattleRecord
): RankingState {
  // Solo actualizar ELO y rivalidades en combates 1v1 reales
  if (record.teamMode && record.teamMode !== '1v1') return current;
  const [idA, idB] = record.fighterIds;
  const [nameA, nameB] = record.fighterNames;
  if (!idA || !idB || idA === idB) return current;

  const next: RankingState = {
    elos: { ...current.elos },
    rivalries: { ...current.rivalries },
  };

  const eloA = { ...getOrCreateElo(next, idA, nameA) };
  const eloB = { ...getOrCreateElo(next, idB, nameB) };

  const expectedA = 1 / (1 + Math.pow(10, (eloB.rating - eloA.rating) / 400));
  const expectedB = 1 - expectedA;

  const scoreA = record.winnerId === idA ? 1 : record.winnerId === idB ? 0 : 0.5;
  const scoreB = 1 - scoreA;

  eloA.rating = Math.max(600, Math.round(eloA.rating + K_FACTOR * (scoreA - expectedA)));
  eloB.rating = Math.max(600, Math.round(eloB.rating + K_FACTOR * (scoreB - expectedB)));
  eloA.peakRating = Math.max(eloA.peakRating, eloA.rating);
  eloB.peakRating = Math.max(eloB.peakRating, eloB.rating);

  if (scoreA === 1) {
    eloA.wins += 1;
    eloB.losses += 1;
    eloA.streak += 1;
    eloB.streak = 0;
    eloA.bestStreak = Math.max(eloA.bestStreak, eloA.streak);
  } else if (scoreB === 1) {
    eloB.wins += 1;
    eloA.losses += 1;
    eloB.streak += 1;
    eloA.streak = 0;
    eloB.bestStreak = Math.max(eloB.bestStreak, eloB.streak);
  } else {
    eloA.draws += 1;
    eloB.draws += 1;
    eloA.streak = 0;
    eloB.streak = 0;
  }

  next.elos[idA] = eloA;
  next.elos[idB] = eloB;

  // Actualizar historial cara a cara
  const key = pairKey(idA, idB);
  const [sortedA, sortedB] = idA < idB ? [idA, idB] : [idB, idA];
  const prevR: HeadToHeadRecord = next.rivalries[key]
    ? { ...next.rivalries[key] }
    : {
        key,
        idA: sortedA,
        idB: sortedB,
        winsA: 0,
        winsB: 0,
        draws: 0,
        totalMatches: 0,
        avgDuration: 0,
        lastWinnerId: null,
      };
  const totalTime = prevR.avgDuration * prevR.totalMatches + record.duration;
  prevR.totalMatches += 1;
  prevR.avgDuration = Math.round((totalTime / prevR.totalMatches) * 10) / 10;
  if (record.winnerId === sortedA) prevR.winsA += 1;
  else if (record.winnerId === sortedB) prevR.winsB += 1;
  else prevR.draws += 1;
  prevR.lastWinnerId = record.winnerId;
  next.rivalries[key] = prevR;

  return next;
}

export function getSortedEloLeaderboard(
  state: RankingState,
  characters: CharacterDefinition[]
): EloEntry[] {
  const map = new Map<string, EloEntry>();
  for (const c of characters) {
    map.set(
      c.id,
      state.elos[c.id] ?? {
        characterId: c.id,
        characterName: c.name,
        rating: BASE_ELO,
        wins: 0,
        losses: 0,
        draws: 0,
        streak: 0,
        bestStreak: 0,
        peakRating: BASE_ELO,
      }
    );
  }
  return Array.from(map.values()).sort(
    (a, b) => b.rating - a.rating || b.wins - a.wins || a.characterName.localeCompare(b.characterName)
  );
}

export function getHeadToHead(
  state: RankingState,
  idA: string,
  idB: string
): { winsA: number; winsB: number; draws: number; totalMatches: number; avgDuration: number; lastWinnerId: string | null } {
  const key = pairKey(idA, idB);
  const rec = state.rivalries[key];
  if (!rec) {
    return { winsA: 0, winsB: 0, draws: 0, totalMatches: 0, avgDuration: 0, lastWinnerId: null };
  }
  const swapped = rec.idA !== idA;
  return {
    winsA: swapped ? rec.winsB : rec.winsA,
    winsB: swapped ? rec.winsA : rec.winsB,
    draws: rec.draws,
    totalMatches: rec.totalMatches,
    avgDuration: rec.avgDuration,
    lastWinnerId: rec.lastWinnerId,
  };
}

export function resetRankings(): RankingState {
  const fresh = emptyState();
  saveRankingsToStorage(fresh);
  return fresh;
}
