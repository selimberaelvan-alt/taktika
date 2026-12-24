import { namePoolFor } from '../data/names';
import { SQUAD_TEMPLATES } from '../data/squadTemplates';
import { LEAGUES, TEAMS } from '../data/teams';
import { generateAcademyIntake } from './academy';
import { calcBoardTarget, evaluateSeason } from './career';
import { createDomesticCup } from './domesticCup';
import { createEuroCups } from './europe';
import { calcWageBudget, DEFAULT_FOREIGN_RULES, formatMoney, playerValue, SQUAD_MIN, startingBudget } from './finance';
import { pickStartingXI } from './lineup';
import { generateCoachForTeam } from './fmDepth';
import { defaultRoleFor } from './positions';
import { computeTable, initOtherTables } from './table';
import { Formation, ForeignRule, GameState, LeagueId, ManagerProfile, Match, Player, Position, SubPosition, Team } from './types';

export const rand = (min: number, max: number) => min + Math.random() * (max - min);
export const randInt = (min: number, max: number) => Math.floor(rand(min, max + 1));
export const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

/** Yaklaşık normal dağılım (Box-Muller) */
export function gauss(mean = 0, sd = 1) {
  const u = 1 - Math.random();
  const v = Math.random();
  return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Takım başına kadro yapısı: 3 KL, 7 DEF, 7 OS, 5 FV = 22 oyuncu */
const SQUAD_TEMPLATE: [Position, number][] = [
  ['KL', 3],
  ['DEF', 7],
  ['OS', 7],
  ['FV', 5],
];

let idCounter = 0;
const uid = (prefix: string) => `${prefix}_${Date.now().toString(36)}_${(idCounter++).toString(36)}`;

const ALL_LEAGUE_IDS: LeagueId[] = ['tr', 'eng', 'esp', 'ita', 'ger'];

export function generatePlayers(team: Team): Player[] {
  const used = new Set<string>();
  const players: Player[] = [];
  const otherLeagues = ALL_LEAGUE_IDS.filter((id) => id !== team.leagueId);
  const foreignRate = team.baseStrength >= 78 ? 0.38 : team.baseStrength >= 70 ? 0.28 : 0.2;

  const template: [Position, number][] =
    team.leagueId === 'eur'
      ? [
          ['KL', 2],
          ['DEF', 5],
          ['OS', 5],
          ['FV', 4],
        ]
      : SQUAD_TEMPLATE;

  const clubPreset = SQUAD_TEMPLATES[team.id];

  for (const [pos, count] of template) {
    const posPreset = clubPreset?.[pos];
    for (let i = 0; i < count; i++) {
      const isForeign = Math.random() < foreignRate;
      const nationality: LeagueId = isForeign ? pick(otherLeagues) : team.leagueId;
      const pool = namePoolFor(nationality);
      let name = '';
      do {
        name = `${pick(pool.first)} ${pick(pool.last)}`;
      } while (used.has(name));
      used.add(name);

      let rating: number;
      let age: number;
      let potential: number;
      let role: SubPosition;

      if (posPreset && i < posPreset.length) {
        [rating, age, potential, role] = posPreset[i];
      } else {
        const starterBias = i < Math.ceil(count * 0.6) ? 1.8 : -3.5;
        let raw = gauss(team.baseStrength + starterBias - 0.8, 3.4);
        if (raw > 84) raw = 84 + (raw - 84) * 0.72;
        rating = Math.round(clamp(raw, 48, 92));
        age = randInt(18, 34);
        const maxPot = rating >= 86 ? 92 : rating >= 82 && Math.random() < 0.15 ? 91 : rating >= 76 ? 88 : 84;
        potential =
          age <= 22
            ? clamp(rating + randInt(3, 11), rating, maxPot)
            : age <= 25
              ? clamp(rating + randInt(1, 4), rating, maxPot)
              : rating;
        role = defaultRoleFor(pos, i);
      }
      const contractYears = randInt(1, 4);
      // İspanya'da yasal zorunluluk (çoğu oyuncu), diğer liglerde sadece nadir yıldızlarda serbest kalma maddesi bulunur
      const hasClause =
        team.leagueId === 'esp'
          ? rating >= 70
          : rating >= 78 && Math.random() < 0.18;
      const releaseClause = hasClause
        ? Math.round(playerValue({ rating, age, pos, contractYears, potential }) * (team.leagueId === 'esp' ? 1.55 : 1.7) * 10) / 10
        : undefined;
      players.push({
        id: uid('p'),
        teamId: team.id,
        nationality,
        name,
        pos,
        role,
        rating,
        seasonStartRating: rating,
        potential,
        age,
        contractYears,
        releaseClause,
        stamina: 100,
        morale: randInt(68, 84),
        form: 0,
        suspended: 0,
        injured: 0,
        goals: 0,
        assists: 0,
        yellows: 0,
        reds: 0,
      });
    }
  }
  return players;
}

/** Başlangıç serbest oyuncuları (Serbest Pazar için) */
function generateFreeAgents(count = 14): Player[] {
  const positions: Position[] = ['KL', 'DEF', 'DEF', 'OS', 'OS', 'FV'];
  const out: Player[] = [];
  for (let i = 0; i < count; i++) {
    const league = pick(LEAGUES);
    const pool = namePoolFor(league.id);
    const age = randInt(22, 34);
    const rating = randInt(60, 77);
    const potential = age <= 24 ? clamp(rating + randInt(4, 12), rating, 88) : rating;
    out.push({
      id: uid('fa'),
      teamId: 'FREE',
      nationality: league.id,
      name: `${pick(pool.first)} ${pick(pool.last)}`,
      pos: positions[i % positions.length],
      rating,
      potential,
      age,
      contractYears: 0,
      stamina: 100,
      morale: 70,
      form: 0,
      suspended: 0,
      injured: 0,
      goals: 0,
      assists: 0,
      yellows: 0,
      reds: 0,
    });
  }
  return out;
}

/** Çift devreli lig fikstürü (circle method) */
export function generateFixtures(teamIds: string[]): Match[] {
  const ids = [...teamIds].sort(() => Math.random() - 0.5);
  if (ids.length % 2 === 1) ids.push('BYE');
  const n = ids.length;
  const rounds = n - 1;
  const firstHalf: Match[] = [];

  const rot = [...ids];
  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < n / 2; i++) {
      let home = rot[i];
      let away = rot[n - 1 - i];
      if (home === 'BYE' || away === 'BYE') continue;
      if ((i === 0 && r % 2 === 1) || (i > 0 && (r + i) % 2 === 1)) [home, away] = [away, home];
      firstHalf.push({
        id: uid('m'),
        week: r + 1,
        homeId: home,
        awayId: away,
        played: false,
        homeGoals: 0,
        awayGoals: 0,
        events: [],
      });
    }
    rot.splice(1, 0, rot.pop()!);
  }

  const secondHalf = firstHalf.map((m) => ({
    ...m,
    id: uid('m'),
    week: m.week + rounds,
    homeId: m.awayId,
    awayId: m.homeId,
  }));

  return [...firstHalf, ...secondHalf];
}

function makePreSeasonFriendlies(teams: Team[], userTeamId: string): Match[] {
  const me = teams.find((t) => t.id === userTeamId);
  if (!me) return [];
  const pool = teams
    .filter((t) => t.id !== userTeamId && t.leagueId !== me.leagueId && Math.abs(t.baseStrength - me.baseStrength) <= 8)
    .sort(() => Math.random() - 0.5)
    .slice(0, 2);
  return pool.map((opp, idx) => ({
    id: uid('fr'),
    week: 0,
    homeId: idx === 0 ? userTeamId : opp.id,
    awayId: idx === 0 ? opp.id : userTeamId,
    played: false,
    homeGoals: 0,
    awayGoals: 0,
    events: [],
    cupId: 'friendly',
    roundName: `Sezon Öncesi Hazırlık · ${idx + 1}. Maç`,
  }));
}

export function createNewGame(userTeamId: string, manager?: ManagerProfile): GameState {
  const teams = TEAMS.map((t) => ({
    ...t,
    division: (t.division ?? 1) as 1 | 2,
    rivals: t.rivals ? [...t.rivals] : undefined,
    coach: generateCoachForTeam(t),
  }));
  const userTeam = teams.find((t) => t.id === userTeamId)!;
  const leagueId = userTeam.leagueId;
  const division = (userTeam.division ?? 1) as 1 | 2;
  const basePlayers = enforceSuperstarCap([...teams.flatMap(generatePlayers), ...generateFreeAgents(14)], 13);
  const players =
    manager?.style === 'motivator'
      ? basePlayers.map((p) => (p.teamId === userTeamId ? { ...p, morale: Math.min(100, (p.morale ?? 75) + 6) } : p))
      : basePlayers;
  const leagueTeamIds = teams.filter((t) => t.leagueId === leagueId && t.division === division).map((t) => t.id);
  const top2 = teams
    .filter((t) => t.leagueId === leagueId && t.division === 1)
    .sort((a, b) => b.baseStrength - a.baseStrength)
    .slice(0, 2);
  const superCup: Match | undefined =
    top2.length === 2
      ? {
          id: uid('sc'),
          week: 1,
          homeId: top2[0].id,
          awayId: top2[1].id,
          played: false,
          homeGoals: 0,
          awayGoals: 0,
          events: [],
          cupId: 'superCup',
          roundName: 'Süper Kupa Finali',
        }
      : undefined;
  const matches = generateFixtures(leagueTeamIds);
  const totalWeeks = Math.max(...matches.map((m) => m.week));
  const formation: Formation = '4-4-2';
  const foreignRules: Record<LeagueId, ForeignRule> = {
    tr: { ...DEFAULT_FOREIGN_RULES.tr },
    eng: { ...DEFAULT_FOREIGN_RULES.eng },
    esp: { ...DEFAULT_FOREIGN_RULES.esp },
    ita: { ...DEFAULT_FOREIGN_RULES.ita },
    ger: { ...DEFAULT_FOREIGN_RULES.ger },
    fra: { ...DEFAULT_FOREIGN_RULES.fra },
    eur: { ...DEFAULT_FOREIGN_RULES.eur },
  };
  const xi = pickStartingXI(players, userTeamId, formation, false, leagueId, foreignRules[leagueId].maxXI);
  const defaultCaptain = [...xi].sort((a, b) => b.age - a.age || b.rating - a.rating)[0]?.id;
  const defaultPen = [...xi].filter((p) => p.pos !== 'KL').sort((a, b) => b.rating - a.rating)[0]?.id;
  const mySquad = players.filter((p) => p.teamId === userTeamId);
  const marketPlayers = assignAiMarketLists(players, teams, userTeamId);

  return {
    version: 10,
    season: 2026,
    leagueId,
    division,
    userTeamId,
    teams,
    players: marketPlayers,
    matches,
    otherTables: initOtherTables(teams, leagueId, division),
    euroCups: createEuroCups(teams, leagueId),
    domesticCup: createDomesticCup(teams, leagueId, userTeamId),
    preSeasonMatches: makePreSeasonFriendlies(teams, userTeamId),
    superCup,
    cohesion: 78,
    managerStats: { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0 },
    h2h: {},
    euroRegisteredIds: mySquad.slice(0, 25).map((p) => p.id),
    euroWinterAddsUsed: 0,
    academy: generateAcademyIntake(userTeam, 1, 2),
    academyNews: ['Altyapıda 2 genç oyuncu sözleşme bekliyor. Yeni toplu çıkış Mart ayında!'],
    newsFeed: [
      {
        id: 'n_welcome',
        week: 1,
        category: 'club',
        text: `🏟️ ${manager?.name ?? 'Menajer'}, ${userTeam.name} kulübüne hoş geldin! Yaz transfer penceresi açık, sponsorunu seçmeyi unutma.`,
      },
    ],
    shortlist: [],
    marchIntakeDone: false,
    incomingOffers: [],
    currentWeek: 1,
    totalWeeks,
    formation,
    tactic: 'balanced',
    tacticSettings: { tempo: 'normal', line: 'normal', passing: 'mixed' },
    training: 'balanced',
    facilities: { stadium: 1, academy: manager?.style === 'scout' ? 2 : 1, medical: 1 },
    boardTrust: manager?.style === 'tactician' ? 77 : 72,
    manager,
    captainId: defaultCaptain,
    penaltyTakerId: defaultPen,
    lineup: xi.map((p) => p.id),
    money: startingBudget(userTeam.baseStrength),
    wageBudget: calcWageBudget(mySquad, userTeam.baseStrength, 1),
    foreignRules,
    blockedTransfers: {},
    boardTarget: calcBoardTarget(teams, userTeamId),
    careerHistory: [],
    trophies: { league: 0, cup: 0, ucl: 0, uel: 0, uecl: 0 },
  };
}

/** Sezon sonu: oyuncular yaşlanır, gelişir/geriler; istatistik ve cezalar sıfırlanır. */
/** Yapay zeka kulüplerinin her sezon başında gerçekçi olarak Satılık (forSale) ve Kiralık (forLoan) listeleri oluşturması */
function assignAiMarketLists(players: Player[], teams: Team[], userTeamId: string): Player[] {
  const byTeam = new Map<string, Player[]>();
  for (const p of players) {
    if (p.teamId === 'FREE' || p.teamId === userTeamId) continue;
    const arr = byTeam.get(p.teamId);
    if (arr) arr.push(p);
    else byTeam.set(p.teamId, [p]);
  }
  const saleIds = new Set<string>();
  const loanIds = new Set<string>();
  const teamMap = new Map(teams.map((t) => [t.id, t]));

  for (const [tid, sq] of byTeam.entries()) {
    const t = teamMap.get(tid);
    if (!t || sq.length < 18) continue;
    const sorted = [...sq].sort((a, b) => b.rating - a.rating);
    const bench = sorted.slice(11); // İlk 11 dışındaki yedek havuzu
    // 1-2 yedek / yaşlı / sözleşmesi biten oyuncu Satılık listesine
    const saleCands = bench.filter((p) => p.pos !== 'KL' && (p.age >= 26 || p.contractYears <= 1));
    for (const sc of saleCands.slice(0, 2)) {
      if (Math.random() < 0.65) saleIds.add(sc.id);
    }
    // 1-2 genç yedek oyuncu Kiralık listesine
    const loanCands = bench.filter((p) => p.pos !== 'KL' && p.age <= 22 && !saleIds.has(p.id));
    for (const lc of loanCands.slice(0, 2)) {
      if (Math.random() < 0.72) loanIds.add(lc.id);
    }
  }

  return players.map((p) => {
    if (p.teamId === userTeamId) return p;
    if (p.teamId === 'FREE') return p.forSale || p.forLoan ? { ...p, forSale: undefined, forLoan: undefined } : p;
    return {
      ...p,
      forSale: saleIds.has(p.id) || undefined,
      forLoan: loanIds.has(p.id) || undefined,
    };
  });
}

/** Oyun başında dünya genelinde 90+ güçlü oyuncu sayısını dengede tutar (en fazla max90). */
function enforceSuperstarCap(players: Player[], max90: number): Player[] {
  const elites = players
    .filter((p) => p.rating >= 90)
    .sort((a, b) => b.rating - a.rating || a.age - b.age);
  if (elites.length <= max90) return players;
  const keep = new Set(elites.slice(0, max90).map((p) => p.id));
  return players.map((p) =>
    p.rating >= 90 && !keep.has(p.id)
      ? { ...p, rating: 89, potential: Math.min(p.potential, 90) }
      : p,
  );
}

/**
 * Sezon sonu:
 * - Kariyer geçmişi & ödüller kaydedilir
 * - Son 3 düşer, alt lig havuzundan 3 takım çıkar
 * - Kiralıklar ekstra gelişimle kulüplerine döner
 * - Gençler gelişir, 30+ yaşlılar düşer, sözleşmesi bitenler serbest kalır
 * - İsteğe bağlı yeni kulübe geçiş (newTeamId) desteklenir
 */
export function startNewSeason(state: GameState, newTeamId?: string): GameState {
  const table = computeTable(state);
  const currentDiv = (state.division ?? 1) as 1 | 2;
  const prevOrder = currentDiv === 1 ? table.map((r) => r.teamId) : (state.otherTables?.[state.leagueId] ?? []).map((r) => r.teamId);
  const evalRes = evaluateSeason(state);

  // Düşme / çıkma (1. Lig son 3 düşer; 2. Lig ilk 2 direkt + 3–6 arası play-off kazananı çıkar!)
  let relegatedIds: Set<string>;
  let promotedIds: Set<string>;
  const promoNews: { id: string; week: number; category: 'club'; text: string }[] = [];

  if (currentDiv === 1) {
    relegatedIds = new Set(table.slice(-3).map((r) => r.teamId));
    promotedIds = new Set(
      state.teams
        .filter((t) => t.leagueId === state.leagueId && (t.division ?? 1) === 2)
        .sort((a, b) => b.baseStrength + (Math.random() - 0.5) * 6 - (a.baseStrength + (Math.random() - 0.5) * 6))
        .slice(0, 3)
        .map((t) => t.id),
    );
  } else {
    // 2. Lig: İlk 2 direkt yükselir, 3-6 arası Play-Off ile 3. yükselen belirlenir
    const directUp = table.slice(0, 2).map((r) => r.teamId);
    const poCandidates = table.slice(2, 6).map((r) => r.teamId);
    let poWinner: string | undefined = state.promotionPlayoff?.winnerId;
    if (!poWinner && poCandidates.length >= 2) {
      const teamStr = (id: string) => state.teams.find((t) => t.id === id)?.baseStrength ?? 65;
      const pick = (a: string, b: string) =>
        Math.random() < 0.5 + (teamStr(a) - teamStr(b)) * 0.025 ? a : b;
      const sf1 = pick(poCandidates[0], poCandidates[3] ?? poCandidates[1]);
      const sf2 = poCandidates.length >= 3 ? pick(poCandidates[1], poCandidates[2]) : poCandidates[1];
      poWinner = pick(sf1, sf2);
    }
    if (poWinner) {
      const poName = state.teams.find((t) => t.id === poWinner)?.name ?? '';
      if (poName) {
        promoNews.push({
          id: `n_po_${Date.now().toString(36)}`,
          week: 1,
          category: 'club',
          text: `🎉 2. Lig Yükselme Play-Off şampiyonu ${poName} üst lige çıktı!`,
        });
      }
    }
    promotedIds = new Set([...directUp, ...(poWinner ? [poWinner] : [])]);
    const div1Table = state.otherTables?.[state.leagueId] ?? [];
    relegatedIds = new Set(
      (div1Table.length >= 3
        ? div1Table.slice(-3).map((r) => r.teamId)
        : state.teams
            .filter((t) => t.leagueId === state.leagueId && (t.division ?? 1) === 1)
            .sort((a, b) => a.baseStrength - b.baseStrength)
            .slice(0, 3)
            .map((t) => t.id)),
    );
  }

  // Dinamik kulüp itibarı: şampiyonluk, kupa, Avrupa başarısı ve yükselmeyle artar; kötü sezonda kademeli düşer!
  const userTrophiesWon = evalRes.record.trophiesWon.length;
  const userPromoted = currentDiv === 2 && promotedIds.has(state.userTeamId);
  const userRelegated = currentDiv === 1 && relegatedIds.has(state.userTeamId);
  const userPos = table.findIndex((r) => r.teamId === state.userTeamId) + 1;
  const poorFinishPenalty =
    userPos > 0 && userPos >= table.length - 3
      ? currentDiv === 2
        ? 3
        : 2
      : userPos > (state.boardTarget ?? 8) + 4
        ? 1
        : 0;
  const repDelta =
    (userTrophiesWon > 0 ? Math.min(5, userTrophiesWon * 2 + 1) : 0) +
    (userPromoted ? 2 : 0) -
    (userRelegated ? 2 : 0) -
    poorFinishPenalty;

  const teams = state.teams.map((t) => {
    let nextT = t;
    if (relegatedIds.has(t.id)) nextT = { ...nextT, division: 2 as const };
    else if (promotedIds.has(t.id)) nextT = { ...nextT, division: 1 as const };
    if (t.id === state.userTeamId && repDelta !== 0) {
      const baseRep = nextT.reputation ?? nextT.baseStrength;
      nextT = { ...nextT, reputation: clamp(baseRep + repDelta, 48, 92) };
    }
    return nextT;
  });

  const nextUserTeamId = newTeamId ?? state.userTeamId;
  const nextUserTeam = teams.find((t) => t.id === nextUserTeamId)!;
  const nextLeagueId = nextUserTeam.leagueId;
  const nextDivision = (nextUserTeam.division ?? 1) as 1 | 2;

  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const squadCounts = new Map<string, number>();
  for (const p of state.players) {
    if (p.teamId !== 'FREE') squadCounts.set(p.teamId, (squadCounts.get(p.teamId) ?? 0) + 1);
  }
  const expiredNews: string[] = [];
  let mandatoryBuyCost = 0;
  const switchedClubPreCheck = nextUserTeamId !== state.userTeamId;
  const preMap = new Map((state.preContracts ?? []).map((pc) => [pc.playerId, pc]));

  // Sezon boyunca Maçın Adamı (MotM) sayıları (performans bazlı gelişim/yaşlanma için)
  const motmCounts = new Map<string, number>();
  const allPlayedMatches = [
    ...state.matches,
    ...(state.domesticCup?.matches ?? []),
    ...(state.euroCups ?? []).flatMap((c) => c.matches),
    ...(state.superCup ? [state.superCup] : []),
  ];
  for (const m of allPlayedMatches) {
    const pid = m.manOfTheMatch?.playerId;
    if (pid) motmCounts.set(pid, (motmCounts.get(pid) ?? 0) + 1);
  }

  const agedPlayers = state.players
    .map((p): Player | null => {
      const age = p.age + 1;
      let pot = p.potential ?? p.rating;
      const wasLoaned = !!p.loanFromTeamId;

      // Sezon istatistik & performans seviyesi (0: normal, 1: iyi, 2: müthiş sezon)
      const ga = (p.goals ?? 0) + (p.assists ?? 0);
      const motm = motmCounts.get(p.id) ?? 0;
      let perfTier: 0 | 1 | 2 = 0;
      if (p.pos === 'FV') {
        if ((p.goals ?? 0) >= 14 || ga >= 18 || motm >= 4) perfTier = 2;
        else if ((p.goals ?? 0) >= 9 || ga >= 12 || motm >= 2) perfTier = 1;
      } else if (p.pos === 'OS') {
        if (ga >= 12 || motm >= 4) perfTier = 2;
        else if (ga >= 7 || motm >= 2) perfTier = 1;
      } else {
        if (motm >= 3 || ga >= 5 || ((p.form ?? 0) >= 2 && (p.morale ?? 75) >= 82)) perfTier = 2;
        else if (motm >= 2 || ga >= 3 || ((p.form ?? 0) >= 1 && (p.morale ?? 75) >= 78)) perfTier = 1;
      }

      let delta = 0;
      if (age <= 22) {
        const gap = Math.max(0, pot - p.rating);
        const capStep = p.rating >= 86 ? 2 : 4;
        delta = gap > 0 ? randInt(1, Math.min(capStep, Math.ceil(gap / 2))) : randInt(0, 1);
        if (wasLoaned && gap > 0) delta += randInt(1, 2); // Kiralık bonusu
      } else if (age <= 26) {
        delta = p.rating < pot ? randInt(0, p.rating >= 85 ? 1 : 2) : 0;
      } else if (age <= 29) {
        delta = p.rating >= 86 ? randInt(-1, 0) : randInt(-1, 1);
      } else if (age <= 31) {
        delta = randInt(-1, 0);
      } else if (age <= 33) {
        delta = randInt(-3, -1);
      } else {
        delta = randInt(-4, -2);
      }

      // Performans bazlı düzeltme: harika sezon geçiren 30+ oyuncular düşmez (hatta +1 bile alabilir!)
      if (age >= 30) {
        if (perfTier === 2) {
          delta = age <= 33 ? (Math.random() < 0.4 ? 1 : 0) : randInt(-1, 0);
        } else if (perfTier === 1) {
          delta = Math.min(0, delta + 1);
        }
      } else {
        if (perfTier === 2) {
          delta += 1;
          if (age <= 24 && pot < 93) pot = Math.min(93, pot + 1);
        } else if (perfTier === 1 && delta < 0) {
          delta = 0;
        }
      }

      // 36 yaş üstü emeklilik (müthiş sezon geçiren 36'lık efsane 1 sezon daha devam edebilir)
      if (age > 36 || (age > 35 && perfTier < 2)) {
        if (p.teamId === 'FREE') return null;
        const ownerId = p.loanFromTeamId ?? p.teamId;
        const team = teamMap.get(ownerId)!;
        const pool = namePoolFor(team.leagueId);
        const r = Math.round(clamp(gauss(team.baseStrength - 8, 3.5), 48, 76));
        const isGem = Math.random() < 0.03;
        const newPot = clamp(r + (isGem ? randInt(14, 22) : randInt(5, 13)), r, isGem ? 91 : 85);
        return {
          ...p,
          id: uid('p'),
          teamId: ownerId,
          nationality: team.leagueId,
          loanFromTeamId: undefined,
          name: `${pick(pool.first)} ${pick(pool.last)}`,
          age: randInt(17, 19),
          rating: r,
          potential: newPot,
          contractYears: randInt(2, 4),
          stamina: 100,
          morale: 75,
          form: 0,
          wage: undefined,
          suspended: 0,
          injured: 0,
          goals: 0,
          assists: 0,
          yellows: 0,
          reds: 0,
        };
      }

      const nextRating = clamp(p.rating + delta, 40, 94);
      // Zorunlu satın alma opsiyonlu kiralık oyuncu sezon sonunda kalıcı olarak katılır!
      const mandatoryBuy = Boolean(
        wasLoaned && p.loanBuyMandatory && p.loanBuyOption && p.teamId === nextUserTeamId && !switchedClubPreCheck,
      );
      // Kiralık oyuncular asıl kulübüne döner (zorunlu satın alma yoksa)
      let teamId = mandatoryBuy ? nextUserTeamId : (p.loanFromTeamId ?? p.teamId);
      let contractYears = teamId === 'FREE' ? 0 : mandatoryBuy ? 3 : Math.max(0, (p.contractYears ?? 2) - 1);
      let wage = p.wage;
      let releaseClause = p.releaseClause;
      if (mandatoryBuy && p.loanBuyOption) {
        mandatoryBuyCost += p.loanBuyOption;
        expiredNews.push(`🔒 Zorunlu Satın Alma: ${p.name} (${formatMoney(p.loanBuyOption)}) kalıcı olarak kadroya katıldı!`);
      }

      // Bosman ön sözleşmesi olan oyuncu gelecek sezon başında bonservissiz katılır!
      const pre = preMap.get(p.id);
      if (pre && !switchedClubPreCheck) {
        teamId = nextUserTeamId;
        contractYears = pre.years;
        wage = pre.wage;
        releaseClause = pre.releaseClause;
        expiredNews.push(`✍️ Bosman Transferi: ${p.name} bonservissiz olarak takıma katıldı!`);
      } else if (wasLoaned && teamId === nextUserTeamId) {
        expiredNews.push(`✈️ ${p.name} kiralıktan döndü (Yeni güç: ${nextRating}).`);
      }

      // Sözleşmesi bitenler serbest pazara düşer
      if (!pre && teamId !== 'FREE' && contractYears <= 0) {
        if (teamId === nextUserTeamId) {
          teamId = 'FREE';
          contractYears = 0;
          expiredNews.push(`📄 ${p.name} sözleşmesi yenilenmediği için serbest pazara düştü!`);
        } else {
          const cnt = squadCounts.get(teamId) ?? 20;
          const clubStr = teamMap.get(teamId)?.baseStrength ?? 72;
          const outgrew = nextRating >= clubStr + 4 || (age <= 23 && pot >= clubStr + 8);
          const keepStar = !outgrew && nextRating >= clubStr - 1 && age <= 31;
          const releaseChance = outgrew ? 0.65 : keepStar ? (clubStr <= 74 ? 0.32 : 0.18) : age >= 33 ? 0.55 : 0.3;
          if (cnt > SQUAD_MIN + 1 && Math.random() < releaseChance) {
            squadCounts.set(teamId, cnt - 1);
            teamId = 'FREE';
            contractYears = 0;
          } else {
            contractYears = randInt(2, 4);
          }
        }
      }

      return {
        ...p,
        teamId,
        loanFromTeamId: undefined,
        loanBuyOption: undefined,
        loanBuyMandatory: undefined,
        loanWagePct: undefined,
        benchStreak: 0,
        age,
        rating: nextRating,
        lastDelta: nextRating - p.rating,
        potential: Math.max(pot, nextRating),
        contractYears,
        wage,
        releaseClause: teamId === 'FREE' ? undefined : releaseClause,
        stamina: 100,
        morale: 75,
        form: 0,
        suspended: 0,
        injured: 0,
        goals: 0,
        assists: 0,
        yellows: 0,
        reds: 0,
        euroYellows: 0,
        euroSuspended: 0,
      };
    })
    .filter((p): p is Player => p !== null);

  // Yapay zeka kulüpleri için: en az 2 Kaleci (KL) ve 17 oyuncu garantisi (önce serbest havuzdan, yoksa altyapı regeni)
  const makeRegen = (ownerTeam: Team, pos: Position, ratingOffset = -8): Player => {
    const pool = namePoolFor(ownerTeam.leagueId);
    const r = Math.round(clamp(gauss(ownerTeam.baseStrength + ratingOffset, 3.2), 48, 76));
    const isGem = Math.random() < 0.03;
    const newPot = clamp(r + (isGem ? randInt(14, 20) : randInt(5, 12)), r, isGem ? 90 : 84);
    return {
      id: uid('p'),
      teamId: ownerTeam.id,
      nationality: ownerTeam.leagueId,
      name: `${pick(pool.first)} ${pick(pool.last)}`,
      pos,
      age: randInt(17, 19),
      rating: r,
      potential: newPot,
      contractYears: randInt(2, 4),
      stamina: 100,
      morale: 75,
      form: 0,
      suspended: 0,
      injured: 0,
      goals: 0,
      assists: 0,
      yellows: 0,
      reds: 0,
      euroYellows: 0,
      euroSuspended: 0,
    };
  };

  const freePool: Player[] = [];
  const teamRosterMap = new Map<string, Player[]>();
  for (const p of agedPlayers) {
    if (p.teamId === 'FREE') {
      freePool.push(p);
    } else {
      const list = teamRosterMap.get(p.teamId);
      if (list) list.push(p);
      else teamRosterMap.set(p.teamId, [p]);
    }
  }
  freePool.sort((a, b) => b.rating - a.rating);
  const takenFree = new Set<string>();

  const claimFree = (pos: Position | null, minR: number, maxR: number, teamId: string): Player | null => {
    for (const fp of freePool) {
      if (takenFree.has(fp.id)) continue;
      if (fp.age > 32) continue;
      if (pos && fp.pos !== pos) continue;
      if (fp.rating < minR || fp.rating > maxR) continue;
      takenFree.add(fp.id);
      return { ...fp, teamId, contractYears: randInt(2, 3), wage: undefined };
    }
    return null;
  };

  const addedRegens: Player[] = [];
  for (const t of teams) {
    if (t.id === nextUserTeamId) continue;
    const sq = teamRosterMap.get(t.id) ?? [];
    let gkCount = sq.filter((p) => p.pos === 'KL').length;
    while (gkCount < 2) {
      const signed = claimFree('KL', t.baseStrength - 12, t.baseStrength + 4, t.id);
      const newcomer = signed ?? makeRegen(t, 'KL', -7);
      sq.push(newcomer);
      addedRegens.push(newcomer);
      gkCount++;
    }
    while (sq.length < SQUAD_MIN + 1) {
      const counts: Record<Position, number> = { KL: gkCount, DEF: 0, OS: 0, FV: 0 };
      for (const p of sq) counts[p.pos] = (counts[p.pos] ?? 0) + 1;
      const needPos: Position =
        counts.DEF < 5 ? 'DEF' : counts.OS < 5 ? 'OS' : counts.FV < 3 ? 'FV' : pick(['DEF', 'OS', 'FV']);
      const signed = claimFree(needPos, t.baseStrength - 10, t.baseStrength + 5, t.id);
      const newcomer = signed ?? makeRegen(t, needPos, -8);
      sq.push(newcomer);
      addedRegens.push(newcomer);
    }
    teamRosterMap.set(t.id, sq);
  }

  // Serbest oyuncu havuzunu temizle: yaşlı/düşük reytingli kulüpsüzler emekli olur, havuz max 140 kişide dengelenir
  const keptFree = freePool
    .filter((fp) => !takenFree.has(fp.id) && fp.age < 32 && !(fp.age >= 29 && fp.rating < 66))
    .sort((a, b) => (b.rating + (b.age <= 24 ? 6 : 0)) - (a.rating + (a.age <= 24 ? 6 : 0)))
    .slice(0, 140);

  const players: Player[] = [
    ...agedPlayers.filter((p) => p.teamId !== 'FREE'),
    ...addedRegens,
    ...keptFree,
  ];

  const leagueTeamIds = teams
    .filter((t) => t.leagueId === nextLeagueId && (t.division ?? 1) === nextDivision)
    .map((t) => t.id);
  const matches = generateFixtures(leagueTeamIds);
  const totalWeeks = Math.max(...matches.map((m) => m.week));
  const switchedClub = nextUserTeamId !== state.userTeamId;

  // Sezonlar arası federasyon/YZ yabancı kuralı değişikliği
  const prevRules = state.foreignRules ?? DEFAULT_FOREIGN_RULES;
  const foreignRules: Record<LeagueId, ForeignRule> = {
    tr: { ...prevRules.tr },
    eng: { ...prevRules.eng },
    esp: { ...prevRules.esp },
    ita: { ...(prevRules.ita ?? DEFAULT_FOREIGN_RULES.ita) },
    ger: { ...(prevRules.ger ?? DEFAULT_FOREIGN_RULES.ger) },
    fra: { ...(prevRules.fra ?? DEFAULT_FOREIGN_RULES.fra) },
    eur: { ...(prevRules.eur ?? DEFAULT_FOREIGN_RULES.eur) },
  };
  const ruleNews = [];
  for (const l of LEAGUES) {
    if (Math.random() < 0.45) {
      const r = foreignRules[l.id];
      const deltaSquad = Math.random() < 0.5 ? 1 : -1;
      const deltaXI = Math.random() < 0.5 ? 1 : -1;
      const nextMaxSquad = clamp(r.maxSquad + deltaSquad, 8, 18);
      const nextMaxXI = clamp(r.maxXI + deltaXI, 6, Math.min(11, nextMaxSquad));
      if (nextMaxSquad !== r.maxSquad || nextMaxXI !== r.maxXI) {
        foreignRules[l.id] = { maxSquad: nextMaxSquad, maxXI: nextMaxXI };
        if (l.id === nextLeagueId) {
          ruleNews.push({
            id: `n_rule_${Date.now().toString(36)}_${l.id}`,
            week: 1,
            category: 'club' as const,
            text: `📜 Federasyon Kararı: ${l.name} yeni sezon yabancı kuralı güncellendi! (Kadro: ${nextMaxSquad}, İlk 11: ${nextMaxXI})`,
          });
        }
      }
    }
  }

  const nextFacilities = switchedClub
    ? { stadium: 1, academy: 1, medical: 1 }
    : (state.facilities ?? { stadium: 1, academy: 1, medical: 1 });

  // Yükselme primi (2. Lig -> 1. Lig) ve Küme Düşme Maddesi (1. Lig -> 2. Lig)
  let promoCashBonus = 0;
  let finalPlayers = players;
  const preClauseSquad = players.filter((p) => p.teamId === nextUserTeamId);
  if (!switchedClub && currentDiv === 2 && nextDivision === 1) {
    promoCashBonus = nextLeagueId === 'eng' ? 35 : nextLeagueId === 'tr' ? 10 : 18;
    promoNews.push({
      id: `n_up_bonus_${Date.now().toString(36)}`,
      week: 1,
      category: 'club',
      text: `💰 1. Lig'e Yükseliş & Yayın Primi: Kasaya +${formatMoney(promoCashBonus)} eklendi!`,
    });
  } else if (!switchedClub && currentDiv === 1 && nextDivision === 2) {
    // Küme düşme maddesi: en yüksek güçlü en fazla 2 yıldız %75 bedelle 1. Lig kulüplerine gider
    const threshold = nextLeagueId === 'tr' ? 73 : 76;
    const buyers = teams.filter((t) => t.leagueId === nextLeagueId && (t.division ?? 1) === 1);
    const departing = [...preClauseSquad]
      .filter((p) => p.rating >= threshold && p.pos !== 'KL')
      .sort((a, b) => b.rating - a.rating)
      .slice(0, 2);
    if (departing.length > 0 && buyers.length > 0) {
      const depMap = new Map<string, string>();
      for (const star of departing) {
        const buyer = buyers[Math.floor(Math.random() * buyers.length)];
        const clauseFee = Math.round(playerValue(star) * 0.75 * 100) / 100;
        promoCashBonus += clauseFee;
        depMap.set(star.id, buyer.id);
        promoNews.push({
          id: `n_rel_${star.id}`,
          week: 1,
          category: 'club',
          text: `📉 Küme Düşme Maddesi: ${star.name} (${star.rating}), ${formatMoney(clauseFee)} bedelle ${buyer.name} kulübüne transfer oldu.`,
        });
      }
      finalPlayers = players.map((p) => (depMap.has(p.id) ? { ...p, teamId: depMap.get(p.id)! } : p));
    }
  }

  // Kullanıcı kadrosu 16'nın altına veya kalecisiz (2 KL altı) düşerse acil U19 altyapı takviyesi (0 oyuncuyla maça çıkma hatası engellenir!)
  let userSquadAfter = finalPlayers.filter((p) => p.teamId === nextUserTeamId);
  const emergencyPromoted: Player[] = [];
  let userGkCount = userSquadAfter.filter((p) => p.pos === 'KL').length;
  while (userGkCount < 2) {
    const u19Gk = makeRegen(nextUserTeam, 'KL', -11);
    emergencyPromoted.push(u19Gk);
    userSquadAfter.push(u19Gk);
    userGkCount++;
  }
  while (userSquadAfter.length < SQUAD_MIN) {
    const cDef = userSquadAfter.filter((p) => p.pos === 'DEF').length;
    const cOs = userSquadAfter.filter((p) => p.pos === 'OS').length;
    const needPos: Position = cDef < 5 ? 'DEF' : cOs < 5 ? 'OS' : 'FV';
    const u19 = makeRegen(nextUserTeam, needPos, -11);
    emergencyPromoted.push(u19);
    userSquadAfter.push(u19);
  }
  if (emergencyPromoted.length > 0) {
    finalPlayers = [...finalPlayers, ...emergencyPromoted];
    expiredNews.push(
      `🎓 Acil Altyapı Takviyesi: Kadro eksiğini kapatmak için U19'dan ${emergencyPromoted.length} genç oyuncu A Takım'a yükseldi.`,
    );
  }

  const nextSquad = finalPlayers.filter((p) => p.teamId === nextUserTeamId);
  const nextSquadIds = new Set(nextSquad.map((p) => p.id));
  const xi = pickStartingXI(finalPlayers, nextUserTeamId, state.formation, false, nextLeagueId, foreignRules[nextLeagueId].maxXI);

  // Kaptan, penaltıcı, frikikçi, kornerci ve kayıtlı 11'lerdeki hayalet ID'leri temizle
  const resolveRole = (curId: string | undefined, fallback: string | undefined) =>
    !switchedClub && curId && nextSquadIds.has(curId) ? curId : fallback;
  const bestOutfield = xi.find((p) => p.pos !== 'KL')?.id ?? xi[0]?.id;
  const nextCaptainId = resolveRole(state.captainId, xi[0]?.id);
  const nextPenaltyTakerId = resolveRole(state.penaltyTakerId, bestOutfield);
  const nextFreeKickTakerId = resolveRole(state.freeKickTakerId, bestOutfield);
  const nextCornerTakerId = resolveRole(state.cornerTakerId, bestOutfield);

  const cleanPreset = (arr?: string[]) => {
    if (switchedClub || !arr) return undefined;
    const valid = arr.filter((id) => nextSquadIds.has(id));
    return valid.length === 11 ? valid : undefined;
  };
  const nextSavedLineups = state.savedLineups
    ? {
        main: cleanPreset(state.savedLineups.main),
        rotation: cleanPreset(state.savedLineups.rotation),
      }
    : undefined;

  // Yeni sezon Süper Kupa: Lig şampiyonu vs Ülke Kupası şampiyonu (aynıysa lig 2.'si)
  let scHome = prevOrder[0];
  let scAway = state.domesticCup?.winnerId && state.domesticCup.winnerId !== scHome ? state.domesticCup.winnerId : prevOrder[1];
  if (nextLeagueId !== state.leagueId) {
    const top2Next = teams
      .filter((t) => t.leagueId === nextLeagueId && (t.division ?? 1) === 1)
      .sort((a, b) => b.baseStrength - a.baseStrength);
    scHome = top2Next[0]?.id;
    scAway = top2Next[1]?.id;
  }
  const superCup: Match | undefined =
    scHome && scAway
      ? {
          id: uid('sc'),
          week: 1,
          homeId: scHome,
          awayId: scAway,
          played: false,
          homeGoals: 0,
          awayGoals: 0,
          events: [],
          cupId: 'superCup',
          roundName: 'Süper Kupa Finali',
        }
      : undefined;

  return {
    ...state,
    season: state.season + 1,
    leagueId: nextLeagueId,
    division: nextDivision,
    userTeamId: nextUserTeamId,
    teams,
    players: assignAiMarketLists(finalPlayers, teams, nextUserTeamId),
    matches,
    otherTables: initOtherTables(teams, nextLeagueId, nextDivision),
    totalWeeks,
    euroCups: createEuroCups(
      teams,
      state.leagueId,
      prevOrder,
      state.domesticCup?.winnerId,
      state.otherTables,
    ),
    domesticCup: createDomesticCup(teams, nextLeagueId, nextUserTeamId),
    promotionPlayoff: undefined,
    preSeasonMatches: makePreSeasonFriendlies(teams, nextUserTeamId),
    superCup,
    cohesion: switchedClub ? 72 : Math.min(92, Math.max(70, state.cohesion ?? 80)),
    euroRegisteredIds: nextSquad.slice(0, 25).map((p) => p.id),
    euroWinterAddsUsed: 0,
    midSeasonOffer: undefined,
    academy: switchedClub ? generateAcademyIntake(nextUserTeam, 1, 2) : state.academy,
    academyNews: [...expiredNews, ...(state.academyNews ?? [])].slice(0, 14),
    newsFeed: [...promoNews, ...ruleNews, ...(state.newsFeed ?? [])].slice(0, 35),
    marchIntakeDone: false,
    incomingOffers: [],
    sponsor: undefined,
    sponsors: {},
    teamTalk: undefined,
    facilities: nextFacilities,
    facilityBuild: switchedClub ? undefined : state.facilityBuild,
    boardTrust: switchedClub ? 72 : Math.min(90, Math.max(55, state.boardTrust ?? 70)),
    boardWarning: undefined,
    budgetRequestNextWeek: 1,
    currentWeek: 1,
    lineup: xi.map((p) => p.id),
    savedLineups: nextSavedLineups,
    captainId: nextCaptainId,
    penaltyTakerId: nextPenaltyTakerId,
    freeKickTakerId: nextFreeKickTakerId,
    cornerTakerId: nextCornerTakerId,
    money: Math.round(((switchedClub ? startingBudget(nextUserTeam.baseStrength) : state.money) + promoCashBonus - mandatoryBuyCost) * 1000) / 1000,
    wageBudget: calcWageBudget(nextSquad, nextUserTeam.baseStrength, nextFacilities.stadium),
    foreignRules,
    preContracts: [],
    boardTarget: calcBoardTarget(teams, nextUserTeamId),
    manager: state.manager ? { ...state.manager, age: state.manager.age + 1 } : undefined,
    careerHistory: [evalRes.record, ...(state.careerHistory ?? [])],
    trophies: evalRes.newTrophies,
    blockedTransfers: {},
  };
}
