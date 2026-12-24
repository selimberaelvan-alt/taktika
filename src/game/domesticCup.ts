import { getLeague } from '../data/teams';
import { matchWinnerId, resolvePenaltyShootout, tieWinnerId } from './europe';
import { compactMatchForSave, createLive, finishLive, LiveMatch, recordUserMatchStats, runToEnd } from './simulate';
import { DomesticCupState, GameState, LeagueId, Match, Team } from './types';

let cupSeq = 0;
const cupMatchId = () => `cup_${Date.now().toString(36)}_${(cupSeq++).toString(36)}`;

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/** Ülkeye özel kupa formatı açıklaması */
export function domesticCupFormatNote(leagueId: LeagueId): string {
  switch (leagueId) {
    case 'tr':
      return 'Türkiye Formatı: 38 takım · Yarı Final çift ayaklı, diğer turlar tek maç';
    case 'eng':
      return 'İngiltere Formatı: 44 takım · 1. Lig kulüpleri Son 32 (3. Tur) aşamasında katılır';
    case 'esp':
      return 'İspanya Formatı: 42 takım · Alt lig ev sahibi avantajı · Yarı Final çift ayaklı';
    case 'ita':
      return 'İtalya Formatı: 40 takım · İlk 8 seri başı doğrudan Son 16\'da başlar · Yarı Final çift ayaklı';
    case 'ger':
      return 'Almanya Formatı: 36 takım · Alt lig kulüpleri her zaman kendi evinde oynar · Tek maç';
    case 'fra':
      return 'Fransa Formatı: 36 takım · Seri başısız tamamen açık kura · Tek maç eleme';
    default:
      return 'Tek Maç Eleme · Kazanan Avrupa Bileti Alır';
  }
}

const hasTwoLegSemi = (leagueId?: LeagueId) =>
  leagueId === 'tr' || leagueId === 'esp' || leagueId === 'ita';

const hasLowerTierHomeRule = (leagueId?: LeagueId) =>
  leagueId === 'esp' || leagueId === 'ger';

function pair(
  teamIds: string[],
  roundName: string,
  week: number,
  divMap?: Map<string, 1 | 2>,
  lowerHome = false,
): Match[] {
  const mixed = shuffle(teamIds);
  const out: Match[] = [];
  for (let i = 0; i + 1 < mixed.length; i += 2) {
    let homeId = mixed[i];
    let awayId = mixed[i + 1];
    // İspanya & Almanya kuralı: 2. Lig takımı 1. Lig takımıyla eşleşirse 2. Lig takımı ev sahibi olur!
    if (lowerHome && divMap) {
      const hd = divMap.get(homeId) ?? 1;
      const ad = divMap.get(awayId) ?? 1;
      if (hd === 1 && ad === 2) {
        homeId = mixed[i + 1];
        awayId = mixed[i];
      }
    }
    out.push({
      id: cupMatchId(),
      week,
      homeId,
      awayId,
      played: false,
      homeGoals: 0,
      awayGoals: 0,
      events: [],
      cupId: 'domestic',
      roundName,
    });
  }
  return out;
}

function pairTwoLegged(teamIds: string[], roundLabel: string, week1: number, week2: number): Match[] {
  const mixed = shuffle(teamIds);
  const out: Match[] = [];
  for (let i = 0; i + 1 < mixed.length; i += 2) {
    const a = mixed[i];
    const b = mixed[i + 1];
    const tieId = cupMatchId();
    out.push({
      id: cupMatchId(),
      week: week1,
      homeId: a,
      awayId: b,
      played: false,
      homeGoals: 0,
      awayGoals: 0,
      events: [],
      cupId: 'domestic',
      roundName: `${roundLabel} · 1. Maç`,
      leg: 1,
      tieId,
    });
    out.push({
      id: cupMatchId(),
      week: week2,
      homeId: b,
      awayId: a,
      played: false,
      homeGoals: 0,
      awayGoals: 0,
      events: [],
      cupId: 'domestic',
      roundName: `${roundLabel} · 2. Maç`,
      leg: 2,
      tieId,
    });
  }
  return out;
}

function resolveTwoLegSecond(leg2: Match, leg1?: Match): Match {
  if (!leg1 || leg2.leg !== 2) return resolvePenaltyShootout(leg2);
  const bTotal = leg2.homeGoals + leg1.awayGoals;
  const aTotal = leg2.awayGoals + leg1.homeGoals;
  if (bTotal !== aTotal || leg2.penaltyWinnerId) return leg2;
  const homeWins = Math.random() < 0.5;
  const loser = Math.floor(Math.random() * 3) + 3;
  const winner = loser + 1;
  return {
    ...leg2,
    penaltyWinnerId: homeWins ? leg2.homeId : leg2.awayId,
    penaltyScore: homeWins ? `${winner}-${loser}` : `${loser}-${winner}`,
  };
}

function roundMeta(teamCount: number, leagueId?: LeagueId): { name: string; week: number; week2?: number } {
  if (teamCount >= 32) return { name: leagueId === 'eng' ? '3. Tur (Son 32)' : 'Son 32', week: 9 };
  if (teamCount >= 16) return { name: 'Son 16', week: 14 };
  if (teamCount >= 8) return { name: 'Çeyrek Final', week: 19 };
  if (teamCount >= 4) {
    return hasTwoLegSemi(leagueId)
      ? { name: 'Yarı Final', week: 24, week2: 26 }
      : { name: 'Yarı Final', week: 24 };
  }
  return { name: 'Final', week: 30 };
}

/**
 * Her ülkenin kendi gerçek ulusal kupa formatına göre 1. Lig + 2. Lig takımlarının TAMAMIYLA kupayı kurar.
 */
export function createDomesticCup(teams: Team[], leagueId: LeagueId, _userTeamId?: string): DomesticCupState {
  const league = getLeague(leagueId);
  const div1 = teams
    .filter((t) => t.leagueId === leagueId && (t.division ?? 1) === 1)
    .sort((a, b) => b.baseStrength - a.baseStrength);
  const div2 = teams
    .filter((t) => t.leagueId === leagueId && (t.division ?? 1) === 2)
    .sort((a, b) => b.baseStrength - a.baseStrength);
  const all = [...div1, ...div2];
  const divMap = new Map(all.map((t) => [t.id, (t.division ?? 1) as 1 | 2]));
  const formatNote = domesticCupFormatNote(leagueId);

  // 1) İNGİLTERE (FA Cup): 24 adet 2. Lig takımı 2. Tur'da kapışır -> 12 kazanan + 20 adet 1. Lig = Son 32!
  if (leagueId === 'eng' && div2.length >= 24 && div1.length === 20) {
    return {
      name: league.cupName,
      leagueId,
      formatNote,
      matches: pair(
        div2.map((t) => t.id),
        '2. Tur (Alt Lig Elemesi)',
        4,
      ),
      waitingSeeds: div1.map((t) => t.id),
    };
  }

  // 2) İTALYA (Coppa Italia): İlk 8 seri başı Son 16'ya kadar bekler; kalan 32 takım 2 eleme turu oynar -> 8 kazanan!
  if (leagueId === 'ita' && all.length === 40) {
    const top8 = div1.slice(0, 8).map((t) => t.id);
    const rest32 = [...div1.slice(8), ...div2].map((t) => t.id);
    return {
      name: league.cupName,
      leagueId,
      formatNote,
      matches: pair(rest32, '1. Tur (Son 32 Elemesi)', 4),
      waitingSeeds: [],
      r16Seeds: top8,
    };
  }

  // 3) TÜRKİYE (38), İSPANYA (42), ALMANYA (36), FRANSA (36):
  // 32'nin üzerindeki fazlalık kadar takım Ön Eleme oynar -> tam 32 takımlı Son 32!
  const excess = Math.max(0, all.length - 32);
  const playInCount = excess * 2;
  const playInPool =
    leagueId === 'fra'
      ? shuffle(all).slice(0, playInCount)
      : all.slice(all.length - playInCount);
  const playInSet = new Set(playInPool.map((t) => t.id));
  const waitingSeeds = all.filter((t) => !playInSet.has(t.id)).map((t) => t.id);

  if (playInPool.length >= 2) {
    return {
      name: league.cupName,
      leagueId,
      formatNote,
      matches: pair(
        playInPool.map((t) => t.id),
        leagueId === 'tr' ? '4. Tur Eleme' : '1. Tur Eleme',
        4,
        divMap,
        hasLowerTierHomeRule(leagueId),
      ),
      waitingSeeds,
    };
  }

  return {
    name: league.cupName,
    leagueId,
    formatNote,
    matches: pair(
      all.slice(0, 32).map((t) => t.id),
      'Son 32',
      8,
      divMap,
      hasLowerTierHomeRule(leagueId),
    ),
    waitingSeeds: [],
  };
}

export function getPendingUserDomesticCupMatch(state: GameState): Match | null {
  const cup = state.domesticCup;
  if (!cup) return null;
  return (
    cup.matches.find(
      (m) =>
        !m.played &&
        m.week <= state.currentWeek &&
        (m.homeId === state.userTeamId || m.awayId === state.userTeamId),
    ) ?? null
  );
}

export function hasPendingDomesticCupMatches(state: GameState): boolean {
  return Boolean(state.domesticCup?.matches.some((m) => !m.played && m.week <= state.currentWeek));
}

export function prepareDomesticCupRound(state: GameState): { userLive: LiveMatch | null; others: Match[] } {
  let userLive: LiveMatch | null = null;
  const others: Match[] = [];
  const all = state.domesticCup?.matches ?? [];
  const leg1ByTie = new Map(all.filter((m) => m.leg === 1 && m.tieId).map((m) => [m.tieId!, m]));

  for (const m of all) {
    if (m.played || m.week > state.currentWeek) continue;
    if (m.homeId === state.userTeamId || m.awayId === state.userTeamId) {
      userLive = createLive(state, m, true);
    } else {
      const live = createLive(state, m, false);
      runToEnd(live);
      const fin = finishLive(live);
      others.push(fin.leg === 2 && fin.tieId ? resolveTwoLegSecond(fin, leg1ByTie.get(fin.tieId)) : resolvePenaltyShootout(fin));
    }
  }
  return { userLive, others };
}

export function finalizeDomesticCupRound(state: GameState, rawResults: Match[]): GameState {
  const cup = state.domesticCup;
  if (!cup) return state;

  const leg1ByTie = new Map(cup.matches.filter((m) => m.leg === 1 && m.tieId).map((m) => [m.tieId!, m]));
  const results = rawResults.map((m) =>
    m.leg === 2 && m.tieId ? resolveTwoLegSecond(m, leg1ByTie.get(m.tieId)) : resolvePenaltyShootout(m),
  );
  const resMap = new Map(results.map((m) => [m.id, m]));

  let bonusMoney = 0;
  const updatedMatches = cup.matches.map((m) => {
    const res = resMap.get(m.id);
    return res ? compactMatchForSave(res, state.userTeamId) : m;
  });
  let nextCup: DomesticCupState = { ...cup, matches: updatedMatches };

  if (!updatedMatches.some((m) => !m.played) && !cup.winnerId) {
    const lastWeek = Math.max(...updatedMatches.map((m) => m.week));
    const lastRoundMatches = updatedMatches.filter((m) => m.week === lastWeek);
    const isTwoLegFinish = lastRoundMatches.some((m) => m.leg === 2);

    let winners: string[];
    if (isTwoLegFinish) {
      const updatedLeg1Map = new Map(updatedMatches.filter((m) => m.leg === 1 && m.tieId).map((m) => [m.tieId!, m]));
      winners = lastRoundMatches.map((l2) => {
        const l1 = l2.tieId ? updatedLeg1Map.get(l2.tieId) : undefined;
        return l1 ? tieWinnerId(l1, l2) : matchWinnerId(l2);
      });
    } else {
      winners = lastRoundMatches.map(matchWinnerId);
    }

    if (winners.includes(state.userTeamId)) bonusMoney += 1.2;

    const leagueId = cup.leagueId ?? state.leagueId;
    const divMap = new Map(state.teams.map((t) => [t.id, (t.division ?? 1) as 1 | 2]));
    const lowerHome = hasLowerTierHomeRule(leagueId);

    // İtalya Kupası özel akışı: 16 kazanan -> 2. Tur (8 kazanan) -> 8 Seri Başı dahil olur = Son 16!
    if (cup.r16Seeds && cup.r16Seeds.length > 0) {
      if (winners.length === 16) {
        nextCup = {
          ...nextCup,
          matches: [...updatedMatches, ...pair(winners, '2. Tur (Son 16 Elemesi)', 9, divMap, false)],
        };
      } else {
        const nextPool = [...cup.r16Seeds, ...winners];
        nextCup = {
          ...nextCup,
          r16Seeds: [],
          matches: [...updatedMatches, ...pair(nextPool, 'Son 16', 14, divMap, false)],
        };
      }
    } else {
      const nextPool = [...cup.waitingSeeds, ...winners];
      if (nextPool.length <= 1) {
        const champ = nextPool[0];
        if (champ === state.userTeamId) bonusMoney += 8.0;
        nextCup = { ...nextCup, waitingSeeds: [], winnerId: champ };
      } else {
        const meta = roundMeta(nextPool.length, leagueId);
        const newMatches =
          meta.week2 != null
            ? pairTwoLegged(nextPool, meta.name, meta.week, meta.week2)
            : pair(nextPool, meta.name, meta.week, divMap, lowerHome);
        nextCup = {
          ...nextCup,
          matches: [...updatedMatches, ...newMatches],
          waitingSeeds: [],
        };
      }
    }
  }

  // Sakatlık ve kondisyon etkisi (kaleci çok daha az yorulur)
  const allEvents = results.flatMap((m) => m.events);
  const subbedIn = new Set(allEvents.filter((e) => e.type === 'sub').map((e) => e.playerId));
  const subbedOut = new Set(allEvents.filter((e) => e.type === 'sub' && e.outPlayerId).map((e) => e.outPlayerId!));
  const userPlayed = results.some((m) => m.homeId === state.userTeamId || m.awayId === state.userTeamId);
  const userXI = new Set(state.lineup);
  const players = state.players.map((p) => {
    let injured = p.injured;
    for (const e of allEvents) {
      if (e.playerId === p.id && e.type === 'injury') injured = Math.max(injured, e.weeks ?? 1);
    }
    let stamina = p.stamina ?? 100;
    if (userPlayed && p.teamId === state.userTeamId) {
      const fullDrop = p.pos === 'KL' ? 4 : 12;
      const partDrop = p.pos === 'KL' ? 2 : 6;
      if (userXI.has(p.id) && !subbedOut.has(p.id)) stamina = Math.max(30, stamina - fullDrop);
      else if (subbedIn.has(p.id) || subbedOut.has(p.id)) stamina = Math.max(40, stamina - partDrop);
      else stamina = Math.min(100, stamina + 11);
    }
    return injured !== p.injured || stamina !== p.stamina ? { ...p, injured, stamina } : p;
  });

  const userCupMatch = results.find((m) => m.homeId === state.userTeamId || m.awayId === state.userTeamId);
  const { managerStats, h2h } = recordUserMatchStats(state, userCupMatch);

  return {
    ...state,
    players,
    domesticCup: nextCup,
    managerStats,
    h2h,
    money: Math.round((state.money + bonusMoney) * 1000) / 1000,
  };
}
