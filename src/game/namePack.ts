import { GameState, Position } from './types';

export interface NamePackTeamEntry {
  name: string;
  short?: string;
}

export interface NamePackSquadEntry {
  KL?: string[];
  DEF?: string[];
  OS?: string[];
  FV?: string[];
}

export interface TaktikaNamePack {
  format: 'taktika-name-pack-v1';
  packName?: string;
  /** Kulüp ID'sine göre yeni kulüp adı ve 3 harfli kısaltma (ör. "tr_gs": { "name": "...", "short": "..." }) */
  teams?: Record<string, NamePackTeamEntry>;
  /**
   * Kulüp ID'sine göre mevki bazlı oyuncu listeleri (en yüksek güçten en düşüğe eşleşir).
   * Bu sayede tek bir paket dosyası hem mevcut hem de yeni açılan tüm kayıtlarla uyumlu çalışır.
   */
  squads?: Record<string, NamePackSquadEntry>;
  /** İsteğe bağlı: belirli bir kayıttaki tam oyuncu ID eşleşmesi */
  players?: Record<string, string>;
}

export interface ApplyNamePackResult {
  nextGame: GameState;
  teamsUpdated: number;
  playersUpdated: number;
}

const POSITIONS: Position[] = ['KL', 'DEF', 'OS', 'FV'];

/** Mevcut kaydı düzenlenebilir / paylaşılabilir Taktika İsim Paketi JSON'una dönüştürür. */
export function exportNamePack(game: GameState, onlyCurrentLeague = false): TaktikaNamePack {
  const targetTeams = onlyCurrentLeague
    ? game.teams.filter((t) => t.leagueId === game.leagueId)
    : game.teams;

  const teams: Record<string, NamePackTeamEntry> = {};
  const squads: Record<string, NamePackSquadEntry> = {};

  for (const t of targetTeams) {
    teams[t.id] = { name: t.name, short: t.short };
    const clubPlayers = game.players.filter((p) => p.teamId === t.id);
    const entry: NamePackSquadEntry = {};
    for (const pos of POSITIONS) {
      const names = clubPlayers
        .filter((p) => p.pos === pos)
        .sort((a, b) => b.rating - a.rating)
        .map((p) => p.name);
      if (names.length > 0) entry[pos] = names;
    }
    squads[t.id] = entry;
  }

  return {
    format: 'taktika-name-pack-v1',
    packName: onlyCurrentLeague
      ? `Taktika İsim Paketi (${game.leagueId.toUpperCase()})`
      : 'Taktika İsim Paketi (Tüm Ligler)',
    teams,
    squads,
  };
}

/** Ham JSON metnini doğrulayıp TaktikaNamePack objesine çevirir. */
export function parseNamePack(rawJson: string): TaktikaNamePack {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson.trim());
  } catch {
    throw new Error('Geçersiz JSON dosyası. Lütfen dosya biçimini kontrol edin.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('İsim paketi bir JSON nesnesi olmalıdır.');
  }
  const obj = parsed as Record<string, unknown>;
  const hasTeams = obj.teams && typeof obj.teams === 'object' && !Array.isArray(obj.teams);
  const hasSquads = obj.squads && typeof obj.squads === 'object' && !Array.isArray(obj.squads);
  const hasPlayers = obj.players && typeof obj.players === 'object' && !Array.isArray(obj.players);

  if (!hasTeams && !hasSquads && !hasPlayers) {
    throw new Error('Dosyada "teams", "squads" veya "players" alanı bulunamadı.');
  }

  return {
    format: 'taktika-name-pack-v1',
    packName: typeof obj.packName === 'string' ? obj.packName : undefined,
    teams: hasTeams ? (obj.teams as Record<string, NamePackTeamEntry>) : undefined,
    squads: hasSquads ? (obj.squads as Record<string, NamePackSquadEntry>) : undefined,
    players: hasPlayers ? (obj.players as Record<string, string>) : undefined,
  };
}

/**
 * İsim paketini mevcut kayda uygular.
 * - Kulüpler `team.id` ile eşleşir.
 * - `squads` bölümündeki oyuncular kulüp + mevki + güç sırasına göre eşleşir (her yeni save'de çalışır).
 * - `players` bölümü varsa tam `player.id` eşleşmesi öncelikli uygulanır.
 */
export function applyNamePack(game: GameState, pack: TaktikaNamePack): ApplyNamePackResult {
  let teamsUpdated = 0;
  let playersUpdated = 0;

  const nextTeams = game.teams.map((t) => {
    const entry = pack.teams?.[t.id];
    if (!entry || typeof entry !== 'object') return t;
    const cleanName = typeof entry.name === 'string' ? entry.name.trim().slice(0, 32) : '';
    const cleanShort =
      typeof entry.short === 'string' ? entry.short.trim().toUpperCase().slice(0, 3) : '';
    const nextName = cleanName.length >= 2 ? cleanName : t.name;
    const nextShort = cleanShort.length >= 2 ? cleanShort : t.short;
    if (nextName !== t.name || nextShort !== t.short) {
      teamsUpdated++;
      return { ...t, name: nextName, short: nextShort };
    }
    return t;
  });

  // Mevki + güç sırasına göre oyuncu ID -> yeni isim haritası oluştur
  const renameById = new Map<string, string>();

  if (pack.squads) {
    for (const [teamId, squadEntry] of Object.entries(pack.squads)) {
      if (!squadEntry || typeof squadEntry !== 'object') continue;
      const clubPlayers = game.players.filter((p) => p.teamId === teamId);
      if (clubPlayers.length === 0) continue;

      for (const pos of POSITIONS) {
        const list = squadEntry[pos];
        if (!Array.isArray(list) || list.length === 0) continue;
        const posPlayers = clubPlayers
          .filter((p) => p.pos === pos)
          .sort((a, b) => b.rating - a.rating);

        const count = Math.min(posPlayers.length, list.length);
        for (let i = 0; i < count; i++) {
          const raw = list[i];
          if (typeof raw === 'string') {
            const clean = raw.trim().slice(0, 32);
            if (clean.length >= 2) {
              renameById.set(posPlayers[i].id, clean);
            }
          }
        }
      }
    }
  }

  // Tam player.id eşleşmesi (varsa) öncelikli
  if (pack.players) {
    for (const [playerId, raw] of Object.entries(pack.players)) {
      if (typeof raw === 'string') {
        const clean = raw.trim().slice(0, 32);
        if (clean.length >= 2) {
          renameById.set(playerId, clean);
        }
      }
    }
  }

  const nextPlayers = game.players.map((p) => {
    const newName = renameById.get(p.id);
    if (newName && newName !== p.name) {
      playersUpdated++;
      return { ...p, name: newName };
    }
    return p;
  });

  return {
    nextGame: {
      ...game,
      teams: nextTeams,
      players: nextPlayers,
    },
    teamsUpdated,
    playersUpdated,
  };
}
