import { matchWinnerId, resolvePenaltyShootout } from './europe';
import { compactMatchForSave, createLive, finishLive, LiveMatch, recordUserMatchStats, runToEnd } from './simulate';
import { computeTable } from './table';
import { GameState, Match, PromotionPlayoffState } from './types';

let poSeq = 0;
const poId = () => `po_${Date.now().toString(36)}_${(poSeq++).toString(36)}`;

/** 2. Lig normal sezonu bitince 3.-6. sıradaki takımlar için Yükselme Play-Off'unu kurar */
export function createPromotionPlayoff(state: GameState): PromotionPlayoffState | undefined {
  if ((state.division ?? 1) !== 2) return undefined;
  const table = computeTable(state);
  if (table.length < 6) return undefined;
  const c3 = table[2].teamId;
  const c4 = table[3].teamId;
  const c5 = table[4].teamId;
  const c6 = table[5].teamId;
  const week = state.totalWeeks + 1;
  return {
    matches: [
      {
        id: poId(),
        week,
        homeId: c3,
        awayId: c6,
        played: false,
        homeGoals: 0,
        awayGoals: 0,
        events: [],
        cupId: 'domestic',
        roundName: 'Yükselme Play-Off · Yarı Final',
      },
      {
        id: poId(),
        week,
        homeId: c4,
        awayId: c5,
        played: false,
        homeGoals: 0,
        awayGoals: 0,
        events: [],
        cupId: 'domestic',
        roundName: 'Yükselme Play-Off · Yarı Final',
      },
    ],
  };
}

export function getPendingUserPlayoffMatch(state: GameState): Match | null {
  const po = state.promotionPlayoff;
  if (!po || po.winnerId) return null;
  return (
    po.matches.find((m) => !m.played && (m.homeId === state.userTeamId || m.awayId === state.userTeamId)) ?? null
  );
}

export function preparePlayoffRound(state: GameState): { userLive: LiveMatch | null; others: Match[] } {
  const po = state.promotionPlayoff;
  if (!po || po.winnerId) return { userLive: null, others: [] };
  let userLive: LiveMatch | null = null;
  const others: Match[] = [];
  for (const m of po.matches) {
    if (m.played) continue;
    if (m.homeId === state.userTeamId || m.awayId === state.userTeamId) {
      userLive = createLive(state, m, true);
    } else {
      const live = createLive(state, m, false);
      runToEnd(live);
      others.push(resolvePenaltyShootout(finishLive(live)));
    }
  }
  return { userLive, others };
}

export function finalizePlayoffRound(state: GameState, rawResults: Match[]): GameState {
  const po = state.promotionPlayoff;
  if (!po) return state;
  const results = rawResults.map(resolvePenaltyShootout);
  const resMap = new Map(results.map((m) => [m.id, m]));
  const updated = po.matches.map((m) => {
    const res = resMap.get(m.id);
    return res ? compactMatchForSave(res, state.userTeamId) : m;
  });
  const userPoMatch = results.find((m) => m.homeId === state.userTeamId || m.awayId === state.userTeamId);
  const statsPatch = recordUserMatchStats(state, userPoMatch);

  if (updated.some((m) => !m.played)) {
    return { ...state, ...statsPatch, promotionPlayoff: { ...po, matches: updated } };
  }

  const finalMatch = updated.find((m) => m.roundName === 'Yükselme Play-Off · Final');
  if (finalMatch) {
    const winnerId = matchWinnerId(finalMatch);
    return { ...state, ...statsPatch, promotionPlayoff: { matches: updated, winnerId } };
  }

  // Yarı finaller bitti -> Final maçını kur!
  const sfs = updated.filter((m) => m.roundName === 'Yükselme Play-Off · Yarı Final');
  const w1 = matchWinnerId(sfs[0]);
  const w2 = matchWinnerId(sfs[1]);
  const finalObj: Match = {
    id: poId(),
    week: state.totalWeeks + 2,
    homeId: w1,
    awayId: w2,
    played: false,
    homeGoals: 0,
    awayGoals: 0,
    events: [],
    cupId: 'domestic',
    roundName: 'Yükselme Play-Off · Final',
  };

  // Kullanıcı finalde değilse finali hemen simüle et ki sezon sonu ekranı gereksiz beklemesin
  if (w1 !== state.userTeamId && w2 !== state.userTeamId) {
    const live = createLive(state, finalObj, false);
    runToEnd(live);
    const finRes = compactMatchForSave(resolvePenaltyShootout(finishLive(live)), state.userTeamId);
    return {
      ...state,
      ...statsPatch,
      promotionPlayoff: { matches: [...updated, finRes], winnerId: matchWinnerId(finRes) },
    };
  }

  return {
    ...state,
    ...statsPatch,
    promotionPlayoff: { matches: [...updated, finalObj] },
  };
}
