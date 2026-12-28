import { BattleEngine } from '../core/BattleEngine';
import type {
  ArenaDefinition,
  BattleRuleMode,
  CharacterDefinition,
  TierListEntry,
} from '../types/schema';

interface Acc {
  character: CharacterDefinition;
  wins: number;
  losses: number;
  draws: number;
  matches: number;
  totalDamage: number;
  transformedDamage: number;
  transformedMatches: number;
  maxCombo: number;
}

/**
 * Ejecuta simulaciones deterministas por lotes para generar una Tier List real (S/A/B/C)
 * basada en porcentaje de victorias, daño promedio, daño transformado y combos.
 */
export async function computeAutoTierList(
  characters: CharacterDefinition[],
  arena: ArenaDefinition,
  ruleMode: BattleRuleMode,
  onProgress?: (done: number, total: number) => void
): Promise<TierListEntry[]> {
  const list = characters.slice(0, 24);
  const accMap = new Map<string, Acc>();
  for (const ch of list) {
    accMap.set(ch.id, {
      character: ch,
      wins: 0,
      losses: 0,
      draws: 0,
      matches: 0,
      totalDamage: 0,
      transformedDamage: 0,
      transformedMatches: 0,
      maxCombo: 0,
    });
  }

  const pairs: Array<[CharacterDefinition, CharacterDefinition, number]> = [];
  let seed = 3107;
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      pairs.push([list[i], list[j], seed]);
      seed += 197;
    }
  }

  const total = pairs.length;
  const BATCH = 6;
  for (let idx = 0; idx < total; idx++) {
    const [a, b, s] = pairs[idx];
    const engine = new BattleEngine(a, b, arena, {
      mode: ruleMode,
      timeLimit: 120,
      seed: s,
    });
    const rec = engine.runToCompletion(120);
    const accA = accMap.get(a.id)!;
    const accB = accMap.get(b.id)!;

    accA.matches += 1;
    accB.matches += 1;
    accA.totalDamage += rec.metrics[0].damageDealt;
    accB.totalDamage += rec.metrics[1].damageDealt;
    accA.transformedDamage += rec.metrics[0].transformedDamageDealt ?? 0;
    accB.transformedDamage += rec.metrics[1].transformedDamageDealt ?? 0;
    if (rec.metrics[0].transformations > 0) accA.transformedMatches += 1;
    if (rec.metrics[1].transformations > 0) accB.transformedMatches += 1;
    accA.maxCombo = Math.max(accA.maxCombo, rec.metrics[0].maxCombo ?? 0);
    accB.maxCombo = Math.max(accB.maxCombo, rec.metrics[1].maxCombo ?? 0);

    if (rec.winnerId === a.id) {
      accA.wins += 1;
      accB.losses += 1;
    } else if (rec.winnerId === b.id) {
      accB.wins += 1;
      accA.losses += 1;
    } else {
      accA.draws += 1;
      accB.draws += 1;
    }

    if ((idx + 1) % BATCH === 0 || idx === total - 1) {
      onProgress?.(idx + 1, total);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }

  const raw: TierListEntry[] = Array.from(accMap.values()).map((acc) => {
    const matches = Math.max(1, acc.matches);
    const winRate = ((acc.wins + acc.draws * 0.5) / matches) * 100;
    const avgDamage = Math.round(acc.totalDamage / matches);
    const transformedDamageShare =
      acc.totalDamage > 0 ? Math.round((acc.transformedDamage / acc.totalDamage) * 100) : 0;
    const transformRate = Math.round((acc.transformedMatches / matches) * 100);
    const tier: TierListEntry['tier'] =
      winRate >= 68 ? 'S' : winRate >= 52 ? 'A' : winRate >= 36 ? 'B' : 'C';
    return {
      characterId: acc.character.id,
      characterName: acc.character.name,
      universe: acc.character.universe,
      primaryColor: acc.character.visual?.auraColor ?? acc.character.visual?.primaryColor ?? '#f59e0b',
      tier,
      wins: acc.wins,
      losses: acc.losses,
      draws: acc.draws,
      matches: acc.matches,
      winRate: Math.round(winRate * 10) / 10,
      avgDamage,
      transformedDamageShare,
      transformRate,
      maxCombo: acc.maxCombo,
    };
  });

  return raw.sort((a, b) => b.winRate - a.winRate || b.avgDamage - a.avgDamage);
}
