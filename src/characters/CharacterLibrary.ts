import { DEFAULT_ARENAS } from '../data/arenas';
import { DEFAULT_CHARACTERS } from '../data/characters';
import type { ArenaDefinition, BattleRecord, CharacterDefinition, TournamentState } from '../types/schema';
import { validateAndNormalizeCharacter, validateArenaJson } from './CharacterValidator';

const STORAGE_KEYS = {
  characters: 'uba_characters_v2',
  legacyCharacters: 'uba_characters_v1',
  arenas: 'uba_arenas_v1',
  history: 'uba_history_v1',
  tournaments: 'uba_tournaments_v1',
};

export function loadCharactersFromStorage(): CharacterDefinition[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.characters);
    if (!raw) {
      // Migrar personajes personalizados creados en v1 sin perder las mejoras de los predefinidos
      const legacyRaw = localStorage.getItem(STORAGE_KEYS.legacyCharacters);
      const merged = [...DEFAULT_CHARACTERS];
      if (legacyRaw) {
        const legacyParsed = JSON.parse(legacyRaw);
        if (Array.isArray(legacyParsed)) {
          const defaultIds = new Set(DEFAULT_CHARACTERS.map((c) => c.id));
          for (const item of legacyParsed) {
            const res = validateAndNormalizeCharacter(item);
            if (res.ok && res.data && !defaultIds.has(res.data.id)) {
              merged.push(res.data);
            }
          }
        }
      }
      saveCharactersToStorage(merged);
      return merged;
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [...DEFAULT_CHARACTERS];
    const valid: CharacterDefinition[] = [];
    const seenIds = new Set<string>();
    for (const item of parsed) {
      const res = validateAndNormalizeCharacter(item);
      if (res.ok && res.data && !seenIds.has(res.data.id)) {
        valid.push(res.data);
        seenIds.add(res.data.id);
      }
    }
    let added = false;
    for (const def of DEFAULT_CHARACTERS) {
      if (!seenIds.has(def.id)) {
        valid.push(def);
        seenIds.add(def.id);
        added = true;
      }
    }
    if (added) {
      saveCharactersToStorage(valid);
    }
    return valid.length > 0 ? valid : [...DEFAULT_CHARACTERS];
  } catch {
    return [...DEFAULT_CHARACTERS];
  }
}

export function saveCharactersToStorage(list: CharacterDefinition[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.characters, JSON.stringify(list));
  } catch {
    // Ignorar errores de cuota
  }
}

export function loadArenasFromStorage(): ArenaDefinition[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.arenas);
    if (!raw) return [...DEFAULT_ARENAS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [...DEFAULT_ARENAS];
    const valid: ArenaDefinition[] = [];
    const seenIds = new Set<string>();
    for (const item of parsed) {
      const res = validateArenaJson(item);
      if (res.ok && res.data && !seenIds.has(res.data.id)) {
        valid.push(res.data);
        seenIds.add(res.data.id);
      }
    }
    let added = false;
    for (const def of DEFAULT_ARENAS) {
      const existing = valid.find((a) => a.id === def.id);
      if (!existing) {
        valid.push(def);
        seenIds.add(def.id);
        added = true;
      } else if (def.ringOut && existing.ringOut === undefined) {
        existing.ringOut = true;
        added = true;
      } else if (def.id === 'night_city' && existing.weather === 'sparks') {
        existing.weather = 'rain';
        added = true;
      }
    }
    if (added) {
      saveArenasToStorage(valid);
    }
    return valid.length > 0 ? valid : [...DEFAULT_ARENAS];
  } catch {
    return [...DEFAULT_ARENAS];
  }
}

export function saveArenasToStorage(list: ArenaDefinition[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.arenas, JSON.stringify(list));
  } catch {
    // Ignorar
  }
}

export function loadHistoryFromStorage(): BattleRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.history);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistoryToStorage(records: BattleRecord[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(records.slice(0, 60)));
  } catch {
    // Ignorar
  }
}

export function loadTournamentsFromStorage(): TournamentState[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.tournaments);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveTournamentsToStorage(items: TournamentState[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.tournaments, JSON.stringify(items.slice(0, 20)));
  } catch {
    // Ignorar
  }
}

export function downloadJsonFile(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
