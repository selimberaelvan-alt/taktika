import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLeague } from '../data/teams';
import { GameState } from './types';

export type SaveSlot = 1 | 2 | 3;

export interface SlotSummary {
  slot: SaveSlot;
  teamName: string;
  leagueName: string;
  season: number;
  week: number;
}

const slotKey = (slot: SaveSlot) => `turkiye_ligi_menajer_slot_${slot}_v10`;
const slotMetaKey = (slot: SaveSlot) => `turkiye_ligi_menajer_slot_meta_${slot}_v10`;
const ACTIVE_SLOT_KEY = 'turkiye_ligi_menajer_active_slot_v10';

export async function getActiveSlot(): Promise<SaveSlot> {
  try {
    const raw = await AsyncStorage.getItem(ACTIVE_SLOT_KEY);
    if (raw === '2') return 2;
    if (raw === '3') return 3;
  } catch {}
  return 1;
}

export async function setActiveSlot(slot: SaveSlot) {
  try {
    await AsyncStorage.setItem(ACTIVE_SLOT_KEY, String(slot));
  } catch {}
}

export async function loadGame(slot: SaveSlot = 1): Promise<GameState | null> {
  try {
    const raw = await AsyncStorage.getItem(slotKey(slot));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GameState;
    return parsed.version === 10 ? parsed : null;
  } catch {
    return null;
  }
}

export async function saveGame(state: GameState, slot: SaveSlot = 1) {
  try {
    const t = state.teams.find((x) => x.id === state.userTeamId);
    const meta: SlotSummary = {
      slot,
      teamName: t?.name ?? '-',
      leagueName: getLeague(state.leagueId).name,
      season: state.season,
      week: state.currentWeek,
    };
    await AsyncStorage.setItem(slotKey(slot), JSON.stringify(state));
    await AsyncStorage.setItem(slotMetaKey(slot), JSON.stringify(meta));
  } catch {
    // Kayıt başarısız olsa da oyun devam etsin
  }
}

export async function clearGame(slot: SaveSlot = 1) {
  await AsyncStorage.removeItem(slotKey(slot));
  await AsyncStorage.removeItem(slotMetaKey(slot));
}

export async function listSlotSummaries(): Promise<(SlotSummary | null)[]> {
  const slots: SaveSlot[] = [1, 2, 3];
  return Promise.all(
    slots.map(async (slot) => {
      try {
        const rawMeta = await AsyncStorage.getItem(slotMetaKey(slot));
        if (rawMeta) return JSON.parse(rawMeta) as SlotSummary;
      } catch {}
      const g = await loadGame(slot);
      if (!g) return null;
      const t = g.teams.find((x) => x.id === g.userTeamId);
      const summary: SlotSummary = {
        slot,
        teamName: t?.name ?? '-',
        leagueName: getLeague(g.leagueId).name,
        season: g.season,
        week: g.currentWeek,
      };
      try {
        await AsyncStorage.setItem(slotMetaKey(slot), JSON.stringify(summary));
      } catch {}
      return summary;
    }),
  );
}
