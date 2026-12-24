import { Formation, LeagueId, Player, Position } from './types';

export const FORMATIONS: Record<Formation, { DEF: number; OS: number; FV: number }> = {
  '4-4-2': { DEF: 4, OS: 4, FV: 2 },
  '4-3-3': { DEF: 4, OS: 3, FV: 3 },
  '4-2-3-1': { DEF: 4, OS: 5, FV: 1 },
  '4-5-1': { DEF: 4, OS: 5, FV: 1 },
  '3-5-2': { DEF: 3, OS: 5, FV: 2 },
  '3-4-3': { DEF: 3, OS: 4, FV: 3 },
  '5-3-2': { DEF: 5, OS: 3, FV: 2 },
};

export const POSITIONS: Position[] = ['KL', 'DEF', 'OS', 'FV'];

/** Dizilişteki 0..10 slotlarının beklenen mevkileri */
export function expectedSlotPositions(formation: Formation): Position[] {
  const f = FORMATIONS[formation] ?? FORMATIONS['4-4-2'];
  return [
    'KL',
    ...Array<Position>(f.DEF).fill('DEF'),
    ...Array<Position>(f.OS).fill('OS'),
    ...Array<Position>(f.FV).fill('FV'),
  ];
}

export function isOutOfPosition(p: Pick<Player, 'pos'>, slotIdx: number, formation: Formation): boolean {
  const expected = expectedSlotPositions(formation)[slotIdx];
  return Boolean(expected && p.pos !== expected);
}

export const isAvailable = (p: Player) => p.suspended === 0 && p.injured === 0;

const byRating = (a: Player, b: Player) => b.rating - a.rating;

/**
 * Verilen (kısmi) ilk 11'i geçerli hale getirir:
 * oynayamayanları çıkarır, tam 1 kaleci olmasını sağlar, eksikleri dizilişe göre en iyilerle tamamlar.
 */
export function resolveLineup(
  players: Player[],
  teamId: string,
  lineup: string[],
  formation: Formation,
  avoidTired = false,
  leagueId?: LeagueId,
  maxForeignXI = 11,
): Player[] {
  const sortFn = avoidTired
    ? (a: Player, b: Player) => {
        const aFresh = (a.stamina ?? 100) >= 60 ? 0 : 1;
        const bFresh = (b.stamina ?? 100) >= 60 ? 0 : 1;
        return aFresh - bFresh || b.rating - a.rating;
      }
    : byRating;
  const avail = players.filter((p) => p.teamId === teamId && isAvailable(p)).sort(sortFn);
  const isForeign = (p: Player) => Boolean(leagueId && p.nationality && p.nationality !== leagueId);
  const availMap = new Map(avail.map((p) => [p.id, p]));
  let xi = lineup.map((id) => availMap.get(id)).filter((p): p is Player => !!p);
  xi = [...new Map(xi.map((p) => [p.id, p])).values()];

  // Yabancı sınırını aşan varsa en düşük güçlü yabancıları çıkar
  if (leagueId && maxForeignXI < 11) {
    let foreigns = xi.filter(isForeign).sort((a, b) => a.rating - b.rating);
    while (foreigns.length > maxForeignXI) {
      const drop = foreigns.shift()!;
      xi = xi.filter((p) => p.id !== drop.id);
    }
  }

  // Tam 1 kaleci
  const gks = xi.filter((p) => p.pos === 'KL').sort(byRating);
  if (gks.length > 1) xi = xi.filter((p) => p.pos !== 'KL' || p.id === gks[0].id);
  if (gks.length === 0) {
    const gk = avail.find((p) => p.pos === 'KL' && (!isForeign(p) || xi.filter(isForeign).length < maxForeignXI)) ?? avail.find((p) => p.pos === 'KL');
    if (gk) xi.unshift(gk);
  }
  xi = xi.slice(0, 11);

  const chosen = new Set(xi.map((p) => p.id));
  let foreignCount = xi.filter(isForeign).length;
  const canAdd = (p: Player) => !chosen.has(p.id) && (!isForeign(p) || foreignCount < maxForeignXI);

  const need: Record<Position, number> = { KL: 1, ...FORMATIONS[formation] };
  for (const pos of POSITIONS) {
    let have = xi.filter((p) => p.pos === pos).length;
    for (const p of avail) {
      if (xi.length >= 11 || have >= need[pos]) break;
      if (p.pos === pos && canAdd(p)) {
        xi.push(p);
        chosen.add(p.id);
        if (isForeign(p)) foreignCount++;
        have++;
      }
    }
  }
  // Hâlâ eksikse en iyi uygun saha oyuncularıyla doldur
  for (const p of avail) {
    if (xi.length >= 11) break;
    if (p.pos !== 'KL' && canAdd(p)) {
      xi.push(p);
      chosen.add(p.id);
      if (isForeign(p)) foreignCount++;
    }
  }
  return sortXI(xi);
}

/** Dizilişe göre en iyi 11 (avoidTired=true ise %60 altı yorgunlar yerine aynı mevkide dinç yedek seçilir) */
export const pickStartingXI = (
  players: Player[],
  teamId: string,
  formation: Formation,
  avoidTired = false,
  leagueId?: LeagueId,
  maxForeignXI = 11,
) => resolveLineup(players, teamId, [], formation, avoidTired, leagueId, maxForeignXI);

/** Maç kadrosundaki yedekler (en fazla 9) */
export function pickBench(players: Player[], teamId: string, xi: Player[], size = 9): Player[] {
  const inXI = new Set(xi.map((p) => p.id));
  const avail = players.filter((p) => p.teamId === teamId && isAvailable(p) && !inXI.has(p.id)).sort(byRating);
  // Her mevkiden en az bir yedek olsun
  const bench: Player[] = [];
  for (const pos of POSITIONS) {
    const p = avail.find((x) => x.pos === pos);
    if (p) bench.push(p);
  }
  for (const p of avail) {
    if (bench.length >= size) break;
    if (!bench.includes(p)) bench.push(p);
  }
  return bench;
}

export function sortXI(xi: Player[]) {
  const order: Record<Position, number> = { KL: 0, DEF: 1, OS: 2, FV: 3 };
  return [...xi].sort((a, b) => order[a.pos] - order[b.pos] || b.rating - a.rating);
}

/** İlk 11'deki mevki sayılarından diziliş metni (ör. 4-4-2) */
export function formationLabel(xi: Pick<Player, 'pos'>[]) {
  const c = (pos: Position) => xi.filter((p) => p.pos === pos).length;
  return `${c('DEF')}-${c('OS')}-${c('FV')}`;
}

export function aiFormation(teamId: string): Formation {
  const list: Formation[] = ['4-4-2', '4-3-3', '4-2-3-1', '4-5-1', '3-5-2', '3-4-3'];
  let h = 0;
  for (const ch of teamId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return list[h % list.length];
}
