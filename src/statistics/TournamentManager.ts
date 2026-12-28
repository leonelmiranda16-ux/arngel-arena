import { BattleEngine } from '../core/BattleEngine';
import type {
  ArenaDefinition,
  BattleRecord,
  BattleRuleMode,
  CharacterDefinition,
  TournamentMatch,
  TournamentState,
} from '../types/schema';

export function createTournament(
  name: string,
  format: TournamentState['format'],
  participantIds: string[],
  arenaId: string,
  ruleMode: BattleRuleMode
): TournamentState {
  const standings: TournamentState['standings'] = {};
  for (const id of participantIds) {
    standings[id] = { wins: 0, losses: 0, damageDealt: 0, damageTaken: 0 };
  }

  const matches: TournamentMatch[] = [];
  if (format === 'single_elimination') {
    const size = participantIds.length >= 8 ? 8 : 4;
    const seeded = participantIds.slice(0, size);
    const totalRounds = Math.log2(size);
    for (let i = 0; i < size / 2; i++) {
      matches.push({
        id: `r1_m${i}`,
        round: 1,
        matchIndex: i,
        fighter1Id: seeded[i * 2] ?? null,
        fighter2Id: seeded[i * 2 + 1] ?? null,
        winnerId: null,
        recordId: null,
        completed: false,
      });
    }
    for (let r = 2; r <= totalRounds; r++) {
      const count = size / Math.pow(2, r);
      for (let i = 0; i < count; i++) {
        matches.push({
          id: `r${r}_m${i}`,
          round: r,
          matchIndex: i,
          fighter1Id: null,
          fighter2Id: null,
          winnerId: null,
          recordId: null,
          completed: false,
        });
      }
    }
  } else {
    let idx = 0;
    for (let i = 0; i < participantIds.length; i++) {
      for (let j = i + 1; j < participantIds.length; j++) {
        matches.push({
          id: `rr_m${idx++}`,
          round: 1,
          matchIndex: idx - 1,
          fighter1Id: participantIds[i],
          fighter2Id: participantIds[j],
          winnerId: null,
          recordId: null,
          completed: false,
        });
      }
    }
  }

  return {
    id: `t_${Date.now()}`,
    name,
    format,
    arenaId,
    ruleMode,
    participantIds,
    matches,
    championId: null,
    standings,
    createdAt: Date.now(),
  };
}

export function simulateTournamentMatch(
  tournament: TournamentState,
  matchId: string,
  characters: CharacterDefinition[],
  arena: ArenaDefinition
): { updated: TournamentState; record: BattleRecord | null } {
  const match = tournament.matches.find((m) => m.id === matchId);
  if (!match || match.completed || !match.fighter1Id || !match.fighter2Id) {
    return { updated: tournament, record: null };
  }
  const c1 = characters.find((c) => c.id === match.fighter1Id);
  const c2 = characters.find((c) => c.id === match.fighter2Id);
  if (!c1 || !c2) return { updated: tournament, record: null };

  const seed = Math.abs(Math.floor(Date.now() % 100000) + match.round * 7919 + match.matchIndex * 317);
  const engine = new BattleEngine(c1, c2, arena, {
    mode: tournament.ruleMode,
    timeLimit: 180,
    seed,
  });
  const record = engine.runToCompletion(180);

  return {
    updated: applyMatchResultToTournament(tournament, matchId, record),
    record,
  };
}

export function applyMatchResultToTournament(
  tournament: TournamentState,
  matchId: string,
  record: BattleRecord
): TournamentState {
  const nextMatches = tournament.matches.map((m) => ({ ...m }));
  const standings = Object.fromEntries(
    Object.entries(tournament.standings).map(([k, v]) => [k, { ...v }])
  );

  const match = nextMatches.find((m) => m.id === matchId);
  if (!match || !match.fighter1Id || !match.fighter2Id) return tournament;

  const winnerId =
    record.winnerId === 'draw'
      ? record.finalHp[0] >= record.finalHp[1]
        ? match.fighter1Id
        : match.fighter2Id
      : record.winnerId;
  const loserId = winnerId === match.fighter1Id ? match.fighter2Id : match.fighter1Id;

  match.completed = true;
  match.winnerId = winnerId;
  match.recordId = record.id;
  match.scoreLabel = `${Math.round(record.duration)}s`;

  if (standings[winnerId]) {
    standings[winnerId].wins += 1;
    const wi = record.fighterIds[0] === winnerId ? 0 : 1;
    standings[winnerId].damageDealt += Math.round(record.metrics[wi].damageDealt);
    standings[winnerId].damageTaken += Math.round(record.metrics[wi].damageTaken);
  }
  if (standings[loserId]) {
    standings[loserId].losses += 1;
    const li = record.fighterIds[0] === loserId ? 0 : 1;
    standings[loserId].damageDealt += Math.round(record.metrics[li].damageDealt);
    standings[loserId].damageTaken += Math.round(record.metrics[li].damageTaken);
  }

  let championId = tournament.championId;

  if (tournament.format === 'single_elimination') {
    const nextRound = match.round + 1;
    const targetIdx = Math.floor(match.matchIndex / 2);
    const nextMatch = nextMatches.find((m) => m.round === nextRound && m.matchIndex === targetIdx);
    if (nextMatch) {
      if (match.matchIndex % 2 === 0) nextMatch.fighter1Id = winnerId;
      else nextMatch.fighter2Id = winnerId;
    } else {
      championId = winnerId;
    }
  } else {
    const allDone = nextMatches.every((m) => m.completed);
    if (allDone) {
      const sorted = Object.entries(standings).sort(
        (a, b) => b[1].wins - a[1].wins || b[1].damageDealt - a[1].damageDealt
      );
      championId = sorted[0]?.[0] ?? null;
    }
  }

  return {
    ...tournament,
    matches: nextMatches,
    standings,
    championId,
  };
}
