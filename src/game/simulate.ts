import { processAcademyWeek } from './academy';
import { buildWeeklyNews, makeNews, runAiContractRenewals, runAiTransfers } from './aiTransfers';
import { isTransferWindowOpen } from './career';
import { activeSponsorList, FACILITY_META } from './facilities';
import { DEFAULT_FOREIGN_RULES, effectiveClubWage, gateIncome, LEAGUE_REVENUE_MULT, pickInjuryType, seasonPrize, TV_INCOME } from './finance';
import { randInt } from './generate';
import { aiFormation, expectedSlotPositions, pickBench, pickStartingXI, resolveLineup } from './lineup';
import { generateIncomingOffers } from './negotiation';
import { computeTable, simulateOtherLeaguesWeek } from './table';
import { aiTactic, getTactic, normalizeTacticSettings, pickPlayType, presetSettingsForTactic } from './tactics';
import {
  Formation,
  GameState,
  LeagueId,
  Match,
  MatchEvent,
  MatchShout,
  NewsItem,
  Player,
  Position,
  Tactic,
  TacticSettings,
  TeamTalk,
  TrainingFocus,
} from './types';

export { FORMATIONS, pickStartingXI } from './lineup';

export const MAX_SUBS = 5;

// ---------- Yardımcılar ----------

const avg = (arr: number[], fallback: number) =>
  arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : fallback;

function weightedPick<T>(items: T[], weight: (t: T) => number): T {
  const total = items.reduce((s, it) => s + weight(it), 0);
  let r = Math.random() * total;
  for (const it of items) {
    r -= weight(it);
    if (r <= 0) return it;
  }
  return items[items.length - 1];
}

const GOAL_WEIGHT: Record<Position, number> = { FV: 5, OS: 2.4, DEF: 0.7, KL: 0.01 };
const ASSIST_WEIGHT: Record<Position, number> = { OS: 4.5, FV: 2.8, DEF: 1.5, KL: 0.05 };
const CARD_WEIGHT: Record<Position, number> = { DEF: 3, OS: 2.5, FV: 1.4, KL: 0.4 };

const BASE_GOAL = 1.25 / 90;
const BASE_YELLOW = 1.9 / 90;
const BASE_RED = 0.05 / 90;
const BASE_INJURY = 0.2 / 90;

export const formatMinute = (e: { minute: number; extra?: number }) =>
  e.extra ? `${e.minute}+${e.extra}'` : `${e.minute}'`;

// ---------- Canlı maç motoru ----------

export interface LiveSide {
  teamId: string;
  formation: Formation;
  tactic: Tactic;
  settings: Required<TacticSettings>;
  shout: MatchShout;
  training: TrainingFocus;
  teamTalk?: TeamTalk;
  medicalLevel: number;
  captainId?: string;
  penaltyTakerId?: string;
  freeKickTakerId?: string;
  cornerTakerId?: string;
  cohesion: number;
  aiTacticAdjusted?: boolean;
  onPitch: string[];
  bench: string[];
  subsLeft: number;
  /** Gerçek 5 değişiklik / 3 duraklama kuralı (devre arası duraklama sayılmaz) */
  subStoppagesLeft: number;
  yellowed: string[];
  reds: number;
  /** Oyuncunun oyuna girdiği dakika (yorgunluk hesabı) */
  enteredAt: Record<string, number>;
  /** true: değişiklikleri bilgisayar yapar */
  auto: boolean;
  plannedSubs: number[];
}

export interface Tick {
  minute: number;
  extra?: number;
}

export interface LiveMatch {
  match: Match;
  players: Record<string, Player>;
  home: LiveSide;
  away: LiveSide;
  timeline: Tick[];
  /** Sıradaki oynanacak tick indeksi */
  idx: number;
  events: MatchEvent[];
  homeGoals: number;
  awayGoals: number;
  /** Canlı istatistik sayaçları */
  homePossTicks: number;
  awayPossTicks: number;
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homeXg: number;
  awayXg: number;
  homeCorners: number;
  awayCorners: number;
  /** Kullanıcının sakatlanan oyuncusu (değişiklik bekliyor) */
  pendingInjury: string | null;
  userTeamId: string | null;
  leagueId: LeagueId;
  maxForeignXI: number;
  /** Eleme maçlarında 15+15 dk uzatma devresi başlatıldı mı? */
  extraTimeStarted?: boolean;
  /** Çift ayaklı rövanşta (leg===2) 1. maçtan gelen toplam skor (bu maçın ev sahibi / deplasmanı) */
  leg1HomeGoals?: number;
  leg1AwayGoals?: number;
}

const absMinute = (t: Tick) => t.minute + (t.extra ?? 0);

function planSubs(fromMinute: number, count: number) {
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push(randInt(Math.max(55, fromMinute + 1), 85));
  return out.sort((a, b) => a - b);
}

function makeSide(
  teamId: string,
  formation: Formation,
  tactic: Tactic,
  training: TrainingFocus,
  xi: Player[],
  bench: Player[],
  auto: boolean,
  captainId?: string,
  penaltyTakerId?: string,
  teamTalk?: TeamTalk,
  medicalLevel = 1,
  settings?: Partial<TacticSettings>,
  freeKickTakerId?: string,
  cornerTakerId?: string,
  cohesion = 80,
): LiveSide {
  return {
    teamId,
    formation,
    tactic,
    settings: normalizeTacticSettings(settings),
    shout: 'none',
    training,
    teamTalk,
    medicalLevel,
    captainId,
    penaltyTakerId,
    freeKickTakerId,
    cornerTakerId,
    cohesion,
    onPitch: xi.map((p) => p.id),
    bench: bench.map((p) => p.id),
    subsLeft: MAX_SUBS,
    subStoppagesLeft: 3,
    yellowed: [],
    reds: 0,
    enteredAt: Object.fromEntries(xi.map((p) => [p.id, 0])),
    auto,
    plannedSubs: auto ? planSubs(0, randInt(2, 4)) : [],
  };
}

export function createLive(state: GameState, match: Match, interactive: boolean): LiveMatch {
  const maxForeignXI = (state.foreignRules?.[state.leagueId] ?? DEFAULT_FOREIGN_RULES[state.leagueId]).maxXI;
  const isEuro = Boolean(
    match.cupId && match.cupId !== 'domestic' && match.cupId !== 'superCup' && match.cupId !== 'friendly',
  );
  const regSet =
    isEuro && state.currentWeek >= 6 && state.euroRegisteredIds && state.euroRegisteredIds.length >= 11
      ? new Set(state.euroRegisteredIds)
      : null;

  // Avrupa maçlarında lig cezası yerine ayrı Avrupa kart cezası + Avrupa kadro kaydı geçerlidir
  const poolPlayers: Player[] = isEuro
    ? state.players.map((p) => {
        const unregistered = regSet && p.teamId === state.userTeamId && !regSet.has(p.id);
        return {
          ...p,
          suspended: (p.euroSuspended ?? 0) + (unregistered ? 1 : 0),
        };
      })
    : state.players;

  const formFor = (teamId: string): Formation =>
    teamId === state.userTeamId ? state.formation : aiFormation(teamId);
  const xiFor = (teamId: string) =>
    teamId === state.userTeamId
      ? resolveLineup(poolPlayers, teamId, state.lineup, state.formation, false, state.leagueId, maxForeignXI)
      : pickStartingXI(poolPlayers, teamId, formFor(teamId));
  const homeXI = xiFor(match.homeId);
  const awayXI = xiFor(match.awayId);
  const homeBench = pickBench(poolPlayers, match.homeId, homeXI);
  const awayBench = pickBench(poolPlayers, match.awayId, awayXI);

  const players: Record<string, Player> = {};
  for (const p of [...homeXI, ...awayXI, ...homeBench, ...awayBench]) players[p.id] = p;

  const timeline: Tick[] = [];
  for (let m = 1; m <= 45; m++) timeline.push({ minute: m });
  const fe = randInt(1, 4);
  for (let e = 1; e <= fe; e++) timeline.push({ minute: 45, extra: e });
  for (let m = 46; m <= 90; m++) timeline.push({ minute: m });
  const se = randInt(2, 6);
  for (let e = 1; e <= se; e++) timeline.push({ minute: 90, extra: e });

  const userTeamId = interactive ? state.userTeamId : null;
  const tacticFor = (teamId: string): Tactic => {
    if (teamId === state.userTeamId) return state.tactic;
    const t = state.teams.find((x) => x.id === teamId);
    return aiTactic(teamId, t?.baseStrength ?? 70);
  };
  const homeTactic = tacticFor(match.homeId);
  const awayTactic = tacticFor(match.awayId);
  const isFriendly = match.cupId === 'friendly';
  // Çift ayaklı rövanş maçıysa (leg === 2) 1. maçın skorunu bul (toplam skor eşitliğinde uzatma + penaltı!)
  let leg1HomeGoals: number | undefined;
  let leg1AwayGoals: number | undefined;
  if (match.leg === 2 && match.tieId) {
    const allCupMatches = [
      ...(state.domesticCup?.matches ?? []),
      ...(state.euroCups ?? []).flatMap((c) => c.matches),
    ];
    const leg1 = allCupMatches.find((m) => m.tieId === match.tieId && m.leg === 1 && m.played);
    if (leg1) {
      leg1HomeGoals = leg1.homeId === match.homeId ? leg1.homeGoals : leg1.awayGoals;
      leg1AwayGoals = leg1.homeId === match.awayId ? leg1.homeGoals : leg1.awayGoals;
    }
  }
  const liveObj: LiveMatch = {
    match,
    players,
    home: makeSide(
      match.homeId,
      formFor(match.homeId),
      homeTactic,
      match.homeId === state.userTeamId ? state.training ?? 'balanced' : 'balanced',
      homeXI,
      homeBench,
      match.homeId !== userTeamId,
      match.homeId === state.userTeamId ? state.captainId : undefined,
      match.homeId === state.userTeamId ? state.penaltyTakerId : undefined,
      match.homeId === state.userTeamId ? state.teamTalk : undefined,
      match.homeId === state.userTeamId ? state.facilities?.medical ?? 1 : 1,
      match.homeId === state.userTeamId ? state.tacticSettings : presetSettingsForTactic(homeTactic),
      match.homeId === state.userTeamId ? state.freeKickTakerId : undefined,
      match.homeId === state.userTeamId ? state.cornerTakerId : undefined,
      match.homeId === state.userTeamId ? (state.cohesion ?? 80) : 82,
    ),
    away: makeSide(
      match.awayId,
      formFor(match.awayId),
      awayTactic,
      match.awayId === state.userTeamId ? state.training ?? 'balanced' : 'balanced',
      awayXI,
      awayBench,
      match.awayId !== userTeamId,
      match.awayId === state.userTeamId ? state.captainId : undefined,
      match.awayId === state.userTeamId ? state.penaltyTakerId : undefined,
      match.awayId === state.userTeamId ? state.teamTalk : undefined,
      match.awayId === state.userTeamId ? state.facilities?.medical ?? 1 : 1,
      match.awayId === state.userTeamId ? state.tacticSettings : presetSettingsForTactic(awayTactic),
      match.awayId === state.userTeamId ? state.freeKickTakerId : undefined,
      match.awayId === state.userTeamId ? state.cornerTakerId : undefined,
      match.awayId === state.userTeamId ? (state.cohesion ?? 80) : 82,
    ),
    timeline,
    idx: 0,
    events: [],
    homeGoals: 0,
    awayGoals: 0,
    homePossTicks: 10,
    awayPossTicks: 10,
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
    homeXg: 0,
    awayXg: 0,
    homeCorners: 0,
    awayCorners: 0,
    pendingInjury: null,
    userTeamId,
    leagueId: state.leagueId,
    maxForeignXI,
    leg1HomeGoals,
    leg1AwayGoals,
  };
  if (isFriendly) {
    liveObj.home.subsLeft = 99;
    liveObj.home.subStoppagesLeft = 99;
    liveObj.away.subsLeft = 99;
    liveObj.away.subStoppagesLeft = 99;
  }
  return liveObj;
}

export const isFinished = (live: LiveMatch) => live.idx >= live.timeline.length;
export const currentTick = (live: LiveMatch): Tick =>
  live.timeline[Math.max(0, Math.min(live.idx, live.timeline.length) - 1)] ?? { minute: 0 };
/** İlk yarı bitti, ikinci yarı henüz başlamadı */
export const isHalfTime = (live: LiveMatch) =>
  live.idx > 0 && live.idx < live.timeline.length && live.timeline[live.idx].minute === 46 && !live.timeline[live.idx].extra;

/** Uzatma devre arası (105'+ bitti, 106' başlamadı — IFAB Law 7 kısa saha değişimi molası) */
export const isExtraTimeHalfTime = (live: LiveMatch) =>
  Boolean(
    live.extraTimeStarted &&
      live.idx > 0 &&
      live.idx < live.timeline.length &&
      live.timeline[live.idx].minute === 106 &&
      !live.timeline[live.idx].extra,
  );

/** Tek maçta skor, çift ayaklı rövanşta toplam skor eşit mi? (Deplasman golü kuralı yok — güncel UEFA/FIFA) */
export function isTieLevel(live: LiveMatch): boolean {
  const aggH = (live.leg1HomeGoals ?? 0) + live.homeGoals;
  const aggA = (live.leg1AwayGoals ?? 0) + live.awayGoals;
  return aggH === aggA;
}

/** Eleme maçı 90' sonunda (veya rövanşta toplam skorla) berabere biterse uzatmaya (2x15 dk) gitmeli mi? */
export function needsExtraTime(live: LiveMatch): boolean {
  return Boolean(
    !live.extraTimeStarted &&
      live.match.cupId &&
      live.match.cupId !== 'friendly' &&
      !live.match.roundName?.startsWith('Lig Aşaması') &&
      live.match.leg !== 1 &&
      isTieLevel(live),
  );
}

/** FIFA / IFAB Law 3 & Law 7: 2x15 dk uzatma ekler ve her iki takıma +1 ekstra değişiklik & +1 pencere verir */
export function startExtraTime(live: LiveMatch) {
  if (live.extraTimeStarted) return;
  live.extraTimeStarted = true;
  const et1 = randInt(1, 2);
  const et2 = randInt(1, 2);
  for (let m = 91; m <= 105; m++) live.timeline.push({ minute: m });
  for (let e = 1; e <= et1; e++) live.timeline.push({ minute: 105, extra: e });
  for (let m = 106; m <= 120; m++) live.timeline.push({ minute: m });
  for (let e = 1; e <= et2; e++) live.timeline.push({ minute: 120, extra: e });

  // IFAB Law 3: Uzatmada +1 ekstra değişiklik hakkı (toplam 6) ve +1 duraklama penceresi
  live.home.subsLeft += 1;
  live.home.subStoppagesLeft += 1;
  live.away.subsLeft += 1;
  live.away.subStoppagesLeft += 1;

  if (live.home.auto) live.home.plannedSubs.push(randInt(95, 112));
  if (live.away.auto) live.away.plannedSubs.push(randInt(95, 112));
}

export const sideOf = (live: LiveMatch, teamId: string) => (live.home.teamId === teamId ? live.home : live.away);

/** Yorgunluk, kondisyon, form ve moral dahil anlık güç */
export function effectiveRating(live: LiveMatch, side: LiveSide, playerId: string) {
  const p = live.players[playerId];
  const tac = getTactic(side.tactic);
  const now = absMinute(currentTick(live));
  const played = Math.max(0, now - (side.enteredAt[playerId] ?? now));
  const startCond = 0.78 + 0.22 * ((p.stamina ?? 100) / 100);
  const formBonus = (p.form ?? 0) * 1.1;
  const moraleFactor = 0.96 + 0.08 * ((p.morale ?? 75) / 100);
  const pressFatigue = side.settings.pressing === 'high' ? 1.14 : side.settings.pressing === 'low' ? 0.92 : 1.0;
  const tempoFatigue = side.settings.tempo === 'high' ? 1.08 : side.settings.tempo === 'low' ? 0.92 : 1.0;
  const posFatigue = p.pos === 'KL' ? 0.25 : 1.0;
  const slotIdx = side.onPitch.indexOf(playerId);
  const expPos = slotIdx >= 0 ? expectedSlotPositions(side.formation)[slotIdx] : undefined;
  const oopMult =
    expPos && p.pos !== expPos
      ? p.pos === 'KL' || expPos === 'KL'
        ? 0.65
        : 0.82
      : 1.0;
  const cohesionMult = 0.94 + 0.08 * ((side.cohesion ?? 80) / 100);
  return (
    (p.rating + formBonus) *
    moraleFactor *
    startCond *
    oopMult *
    cohesionMult *
    (1 - tac.fatigueRate * pressFatigue * tempoFatigue * posFatigue * (played / 90))
  );
}

/** Maç içindeki anlık kalan kondisyon yüzdesi (0..100) */
export function liveStamina(live: LiveMatch, side: LiveSide, playerId: string): number {
  const p = live.players[playerId];
  if (!p) return 100;
  const tac = getTactic(side.tactic);
  const now = absMinute(currentTick(live));
  const played = Math.max(0, now - (side.enteredAt[playerId] ?? now));
  const pressF = side.settings.pressing === 'high' ? 1.18 : side.settings.pressing === 'low' ? 0.88 : 1.0;
  const tempoF = side.settings.tempo === 'high' ? 1.12 : side.settings.tempo === 'low' ? 0.88 : 1.0;
  const ageF = p.age >= 32 ? 1.12 : p.age <= 23 ? 0.92 : 1.0;
  const posF = p.pos === 'OS' ? 1.08 : p.pos === 'KL' ? 0 : 0.96;
  const drop =
    p.pos === 'KL'
      ? 3.5 * (played / 90)
      : 22 * posF * ageF * (tac.fatigueRate / 0.1) * pressF * tempoF * (played / 90);
  return Math.max(15, Math.min(100, Math.round((p.stamina ?? 100) - drop)));
}

/** Maç içindeki anlık oyuncu maç puanı (4.5..9.9 arası, 1 ondalık) */
export function liveMatchRating(live: LiveMatch, side: LiveSide, playerId: string): number {
  const p = live.players[playerId];
  if (!p) return 6.5;
  const isHome = side.teamId === live.match.homeId;
  const myGoals = isHome ? live.homeGoals : live.awayGoals;
  const oppGoals = isHome ? live.awayGoals : live.homeGoals;
  let score = 6.5 + (p.rating - 70) * 0.018 + (p.form ?? 0) * 0.12;
  if (myGoals > oppGoals) score += 0.25;
  else if (myGoals < oppGoals) score -= 0.25;
  if (oppGoals === 0 && (p.pos === 'KL' || p.pos === 'DEF')) score += 0.35;
  if (oppGoals >= 2 && (p.pos === 'KL' || p.pos === 'DEF')) score -= oppGoals * 0.2;

  for (const e of live.events) {
    if (e.playerId === playerId) {
      if (e.type === 'goal' && !e.ownGoal) score += 1.25;
      else if (e.type === 'goal' && e.ownGoal) score -= 1.0;
      else if (e.type === 'miss') score += e.penalty ? -0.6 : 0.15;
      else if (e.type === 'yellow') score -= 0.35;
      else if (e.type === 'red' || e.type === 'secondYellow') score -= 1.4;
    }
    if (e.assistPlayerId === playerId && e.type === 'goal') score += 0.8;
  }
  const stam = liveStamina(live, side, playerId);
  if (stam < 45) score -= 0.25;
  return Math.round(Math.max(4.5, Math.min(9.9, score)) * 10) / 10;
}

function sideRatings(live: LiveMatch, side: LiveSide) {
  const tac = getTactic(side.tactic);
  const by = (pos: Position) =>
    side.onPitch.filter((id) => live.players[id].pos === pos).map((id) => effectiveRating(live, side, id));
  const fv = avg(by('FV'), 50);
  const captainBonus = side.captainId && side.onPitch.includes(side.captainId) ? 1.5 : 0;
  const os = avg(by('OS'), 50) + tac.midBonus + captainBonus;
  const df = avg(by('DEF'), 50) + captainBonus;
  const kl = avg(by('KL'), 40);
  // Eksik oyuncu cezası
  const missing = Math.max(0, 11 - side.onPitch.length);
  return {
    att: fv * 0.5 + os * 0.35 + df * 0.15 - missing * 2.5,
    def: df * 0.5 + kl * 0.3 + os * 0.2 - missing * 2.5,
  };
}

function pushEvent(live: LiveMatch, t: Tick, e: Omit<MatchEvent, 'minute' | 'extra'>) {
  live.events.push({ minute: t.minute, extra: t.extra, ...e });
}

/** Oyuncu değişikliği. outId sahada değilse (ör. sakatlanıp çıktıysa) sadece yeni oyuncu girer. */
export function applySub(live: LiveMatch, teamId: string, outId: string, inId: string): boolean {
  const side = sideOf(live, teamId);
  if (side.subsLeft <= 0 || !side.bench.includes(inId)) return false;
  const t = currentTick(live);
  side.onPitch = side.onPitch.filter((id) => id !== outId);
  side.onPitch.push(inId);
  side.bench = side.bench.filter((id) => id !== inId);
  side.enteredAt[inId] = absMinute(t);
  side.subsLeft--;
  if (live.pendingInjury === outId) live.pendingInjury = null;
  pushEvent(live, t, {
    type: 'sub',
    teamId,
    playerId: inId,
    playerName: live.players[inId].name,
    outPlayerId: outId,
    outPlayerName: live.players[outId]?.name,
  });
  return true;
}

function bestBenchFor(live: LiveMatch, side: LiveSide, pos: Position) {
  const bench = side.bench.map((id) => live.players[id]);
  return (
    bench.filter((p) => p.pos === pos).sort((a, b) => b.rating - a.rating)[0] ??
    bench.filter((p) => p.pos !== 'KL').sort((a, b) => b.rating - a.rating)[0]
  );
}

function autoSubForInjury(live: LiveMatch, side: LiveSide, injuredId: string) {
  if (side.subsLeft <= 0) return;
  const inP = bestBenchFor(live, side, live.players[injuredId].pos);
  if (inP) applySub(live, side.teamId, injuredId, inP.id);
}

function autoTacticalSub(live: LiveMatch, side: LiveSide) {
  if (side.subsLeft <= 0) return;
  // En yorgun / en düşük anlık güçteki saha oyuncusu çıkar
  const candidates = side.onPitch
    .filter((id) => live.players[id].pos !== 'KL')
    .map((id) => ({ id, eff: effectiveRating(live, side, id) }))
    .sort((a, b) => a.eff - b.eff);
  for (const c of candidates) {
    const inP = bestBenchFor(live, side, live.players[c.id].pos);
    if (inP && inP.rating >= c.eff - 4) {
      applySub(live, side.teamId, c.id, inP.id);
      return;
    }
  }
}

/** Kullanıcı takımını bilgisayara devret (ör. "Atla") */
export function setAuto(live: LiveMatch, teamId: string) {
  const side = sideOf(live, teamId);
  if (side.auto) return;
  side.auto = true;
  const now = absMinute(currentTick(live));
  side.plannedSubs = planSubs(now, Math.min(side.subsLeft, randInt(2, 3)));
  if (live.pendingInjury) {
    const id = live.pendingInjury;
    live.pendingInjury = null;
    autoSubForInjury(live, side, id);
  }
}

/** Bir dakika (tick) oynatır */
export function stepLive(live: LiveMatch) {
  if (isFinished(live)) return;
  const t = live.timeline[live.idx];
  live.idx++;
  const now = absMinute(t);

  const pairs: [LiveSide, LiveSide, boolean][] = [
    [live.home, live.away, true],
    [live.away, live.home, false],
  ];

  for (const [side, opp, isHome] of pairs) {
    if (!side.onPitch.length) continue;
    const r = sideRatings(live, side);
    const o = sideRatings(live, opp);
    const tac = getTactic(side.tactic);
    const oppTac = getTactic(opp.tactic);

    // Gol (taktik + detaylı ayarlar + antrenman + soyunma odası + anlık kenar talimatı)
    const trainAtt = side.training === 'attack' ? 1.05 : 1.0;
    const trainDef = opp.training === 'defense' ? 0.94 : 1.0;
    const talkAtt = side.teamTalk === 'aggressive' ? 1.04 : 1.0;
    const talkDef = opp.teamTalk === 'calm' ? 0.95 : 1.0;
    const buildUpVuln =
      (opp.settings.buildUp === 'shortFromBack' || opp.tactic === 'tikitaka') &&
      (side.settings.pressing === 'high' || side.tactic === 'gegenpress')
        ? 1.06
        : 1.0;
    const counterVuln =
      (opp.settings.line === 'high' || opp.tactic === 'gegenpress' || opp.tactic === 'totalfutbol') &&
      (side.tactic === 'counter' || side.settings.passing === 'direct')
        ? 1.06
        : 1.0;
    const setAtt =
      (side.settings.tempo === 'high' ? 1.05 : side.settings.tempo === 'low' ? 0.96 : 1.0) *
      (side.settings.line === 'high' ? 1.04 : side.settings.line === 'deep' ? 0.96 : 1.0) *
      (side.settings.passing === 'direct' ? 1.03 : 1.0) *
      (side.settings.mentality === 'attacking' ? 1.06 : side.settings.mentality === 'defensive' ? 0.93 : 1.0) *
      (side.settings.pressing === 'high' ? 1.04 : 1.0) *
      (side.settings.buildUp === 'shortFromBack' ? 1.02 : 1.0) *
      buildUpVuln *
      counterVuln;
    const setDef =
      (opp.settings.line === 'deep' ? 0.94 : opp.settings.line === 'high' ? 1.05 : 1.0) *
      (opp.settings.tempo === 'low' ? 0.97 : 1.0) *
      (opp.settings.mentality === 'defensive' ? 0.93 : opp.settings.mentality === 'attacking' ? 1.06 : 1.0) *
      (opp.settings.pressing === 'high' ? 0.97 : opp.settings.pressing === 'low' ? 1.03 : 1.0) *
      (opp.settings.tackling === 'aggressive' ? 0.95 : opp.settings.tackling === 'cautious' ? 1.03 : 1.0);
    const shoutAtt =
      side.shout === 'attackAll' ? 1.14 : side.shout === 'wasteTime' ? 0.86 : side.shout === 'encourage' ? 1.03 : 1.0;
    const shoutDef =
      opp.shout === 'attackAll'
        ? 1.12
        : opp.shout === 'wasteTime'
          ? 0.86
          : opp.shout === 'playHard'
            ? 0.92
            : opp.shout === 'encourage'
              ? 0.97
              : 1.0;

    // Canlı topla oynama ve şut takibi
    if (isHome) {
      const passShift =
        (side.settings.passing === 'short' ? 0.04 : 0) +
        (side.settings.buildUp === 'shortFromBack' ? 0.03 : 0) -
        (opp.settings.passing === 'short' ? 0.04 : 0) -
        (opp.settings.buildUp === 'shortFromBack' ? 0.03 : 0);
      const homeShare = 0.5 + (r.att - o.def) * 0.008 + (tac.midBonus - oppTac.midBonus) * 0.015 + passShift;
      if (Math.random() < Math.max(0.25, Math.min(0.75, homeShare))) live.homePossTicks++;
      else live.awayPossTicks++;
    }

    const factor =
      Math.exp((r.att - o.def) / 20) *
      (isHome ? 1.12 : 0.92) *
      tac.attMult *
      oppTac.concedeMult *
      setAtt *
      setDef *
      trainAtt *
      trainDef *
      talkAtt *
      talkDef *
      shoutAtt *
      shoutDef *
      Math.pow(0.8, side.reds) *
      Math.pow(1.12, opp.reds);
    if (Math.random() < 0.095 * factor) {
      if (isHome) live.homeShots++;
      else live.awayShots++;
      // Canlı maçlarda gerçekçi kaçan net pozisyon / direk / kaleci kurtarışı / kaçan penaltı
      if (live.userTeamId && Math.random() < 0.34) {
        const missedPen = Math.random() < (opp.settings.tackling === 'aggressive' ? 0.08 : 0.055);
        const shooterId =
          missedPen && side.penaltyTakerId && side.onPitch.includes(side.penaltyTakerId)
            ? side.penaltyTakerId
            : weightedPick(side.onPitch, (id) => GOAL_WEIGHT[live.players[id].pos]);
        const playType = pickPlayType(side.tactic, side.settings, missedPen, opp.tactic, opp.settings);
        const mates = side.onPitch.filter((id) => id !== shooterId);
        const assistId = !missedPen && mates.length ? weightedPick(mates, (id) => ASSIST_WEIGHT[live.players[id].pos]) : undefined;
        const missRoll = Math.random();
        const detail = missedPen
          ? missRoll < 0.65
            ? 'PENALTI KAÇTI! Kaleci köşeyi bildi ve kurtardı!'
            : 'PENALTI KAÇTI! Top üst direkten döndü!'
          : playType === 'buildUpError'
            ? 'Savunmanın pas hatasında kapılan topu kaleci son anda çeldi!'
            : playType === 'freeKick'
              ? missRoll < 0.5
                ? 'Barajı aşan frikik üst direkten döndü!'
                : 'Kavisli frikiği kaleci 90\'dan çıkardı!'
              : playType === 'cutback'
                ? 'Sıfırdan yerden çıkarılan topta sert şut direkten döndü!'
                : playType === 'wingCross'
                  ? missRoll < 0.48
                    ? 'Kafa vuruşu direkten döndü!'
                    : 'Ortaya yükselen kafa vuruşunu kaleci parmak ucuyla çıkardı!'
                  : playType === 'longShot'
                    ? missRoll < 0.48
                      ? 'Ceza sahası dışından sert şut üst direkten döndü!'
                      : 'Uzaktan füzeyi kaleci 90\'dan çeldi!'
                    : playType === 'tikiTaka'
                      ? 'Harika verkaç sonrası karşı karşıya pozisyonu kaleci kurtardı!'
                      : playType === 'counter'
                        ? 'Hızlı kontrada kaleciyle karşı karşıya şut direkten döndü!'
                        : missRoll < 0.36
                          ? 'Kaleci son anda çeldi!'
                          : missRoll < 0.66
                            ? 'Top direkten döndü!'
                            : 'Net fırsat az farkla auta gitti!';
        pushEvent(live, t, {
          type: 'miss',
          teamId: side.teamId,
          playerId: shooterId,
          playerName: live.players[shooterId].name,
          assistPlayerId: assistId,
          assistPlayerName: assistId ? live.players[assistId].name : undefined,
          detail,
          penalty: missedPen || undefined,
          varPenalty: missedPen && Math.random() < 0.45 ? true : undefined,
          playType,
        });
      }
    }
    if (Math.random() < BASE_GOAL * factor) {
      if (isHome) live.homeShots = Math.max(live.homeShots + 1, live.homeGoals + 1);
      else live.awayShots = Math.max(live.awayShots + 1, live.awayGoals + 1);
      const ownGoal = Math.random() < 0.03 && opp.onPitch.length > 0;
      const penChance = opp.settings.tackling === 'aggressive' ? 0.14 : opp.settings.tackling === 'cautious' ? 0.07 : 0.1;
      const penalty = !ownGoal && Math.random() < penChance;
      const scorerId = ownGoal
        ? weightedPick(opp.onPitch, (id) => CARD_WEIGHT[live.players[id].pos])
        : penalty && side.penaltyTakerId && side.onPitch.includes(side.penaltyTakerId)
          ? side.penaltyTakerId
          : weightedPick(side.onPitch, (id) => {
              const p = live.players[id];
              const fluid = p.pos === 'OS' || p.pos === 'DEF' ? tac.fluidAttack : 1;
              return GOAL_WEIGHT[p.pos] * fluid * (p.rating / 70);
            });

      // VAR Ofsayt İptali (~%12 ihtimalle, penaltı ve K.K. hariç; önde savunma çizgisi ofsaytı artırır)
      const playType = pickPlayType(side.tactic, side.settings, penalty, opp.tactic, opp.settings);
      const offsideChance = opp.settings.line === 'high' ? 0.17 : 0.11;
      if (live.userTeamId && !ownGoal && !penalty && Math.random() < offsideChance) {
        const mates = side.onPitch.filter((id) => id !== scorerId);
        const assistId = mates.length ? weightedPick(mates, (id) => ASSIST_WEIGHT[live.players[id].pos]) : undefined;
        pushEvent(live, t, {
          type: 'varOffside',
          teamId: side.teamId,
          playerId: scorerId,
          playerName: live.players[scorerId].name,
          assistPlayerId: assistId,
          assistPlayerName: assistId ? live.players[assistId].name : undefined,
          detail: 'VAR incelemesi: Ofsayt nedeniyle gol iptal!',
          playType,
        });
      } else {
        // Asist (penaltı veya kendi kalesine değilse %80 ihtimalle aynı takımdan başka oyuncu)
        let assistId: string | undefined;
        if (!ownGoal && !penalty && Math.random() < 0.8) {
          const mates = side.onPitch.filter((id) => id !== scorerId);
          if (mates.length) {
            assistId = weightedPick(mates, (id) => ASSIST_WEIGHT[live.players[id].pos]);
          }
        }
        pushEvent(live, t, {
          type: 'goal',
          teamId: side.teamId,
          playerId: scorerId,
          playerName: live.players[scorerId].name,
          assistPlayerId: assistId,
          assistPlayerName: assistId ? live.players[assistId].name : undefined,
          ownGoal,
          penalty,
          varPenalty: penalty && Math.random() < 0.45 ? true : undefined,
          playType,
        });
        if (isHome) live.homeGoals++;
        else live.awayGoals++;
      }
    }

    // Kartlar
    const talkCard = side.teamTalk === 'aggressive' ? 1.15 : side.teamTalk === 'calm' ? 0.85 : 1.0;
    const shoutCard = side.shout === 'playHard' ? 1.35 : side.shout === 'wasteTime' ? 1.1 : 1.0;
    const pressCard = side.settings.pressing === 'high' ? 1.12 : side.settings.pressing === 'low' ? 0.9 : 1.0;
    const tackleCard = side.settings.tackling === 'aggressive' ? 1.24 : side.settings.tackling === 'cautious' ? 0.82 : 1.0;
    if (side.onPitch.length > 7) {
      if (Math.random() < BASE_RED * tac.yellowMult * talkCard * shoutCard * pressCard * tackleCard) {
        const id = weightedPick(side.onPitch, (x) => CARD_WEIGHT[live.players[x].pos]);
        pushEvent(live, t, { type: 'red', teamId: side.teamId, playerId: id, playerName: live.players[id].name });
        side.onPitch = side.onPitch.filter((x) => x !== id);
        side.reds++;
      } else if (Math.random() < BASE_YELLOW * tac.yellowMult * talkCard * shoutCard * pressCard * tackleCard) {
        let id = weightedPick(side.onPitch, (x) => CARD_WEIGHT[live.players[x].pos]);
        if (side.yellowed.includes(id) && Math.random() < 0.8) {
          const clean = side.onPitch.filter((x) => !side.yellowed.includes(x));
          if (clean.length) id = weightedPick(clean, (x) => CARD_WEIGHT[live.players[x].pos]);
        }
        if (side.yellowed.includes(id)) {
          pushEvent(live, t, { type: 'secondYellow', teamId: side.teamId, playerId: id, playerName: live.players[id].name });
          side.onPitch = side.onPitch.filter((x) => x !== id);
          side.reds++;
        } else {
          side.yellowed.push(id);
          pushEvent(live, t, { type: 'yellow', teamId: side.teamId, playerId: id, playerName: live.players[id].name });
        }
      }
    }

    // Sakatlık (yorgun oyuncular daha kolay sakatlanır, sağlık merkezi riski ve süreyi azaltır)
    if (side.onPitch.length > 7 && !live.pendingInjury) {
      const avgStam =
        side.onPitch.reduce((s, id) => s + (live.players[id].stamina ?? 100), 0) / side.onPitch.length;
      const stamMult = avgStam < 50 ? 2.1 : avgStam < 70 ? 1.45 : 1.0;
      const medMult = 1 - (side.medicalLevel - 1) * 0.1;
      if (Math.random() < BASE_INJURY * tac.injuryMult * stamMult * medMult) {
        const id = weightedPick(side.onPitch, (x) => 130 - (live.players[x].stamina ?? 100));
        const rawWeeks = Math.random() < 0.6 ? randInt(1, 2) : randInt(3, 6);
        const weeks = Math.max(1, rawWeeks - Math.floor((side.medicalLevel - 1) / 2));
        pushEvent(live, t, { type: 'injury', teamId: side.teamId, playerId: id, playerName: live.players[id].name, weeks });
        side.onPitch = side.onPitch.filter((x) => x !== id);
        if (side.auto) autoSubForInjury(live, side, id);
        else if (side.subsLeft > 0) live.pendingInjury = id;
      }
    }

    // Bilgisayarın planlı değişiklikleri
    if (side.auto && !t.extra && side.plannedSubs.length && now >= side.plannedSubs[0]) {
      side.plannedSubs.shift();
      autoTacticalSub(live, side);
    }
  }
}

/**
 * Canlı 2D fizik motoru (engine2d.ts) aktifken sadece maç dakikasını, kartları, sakatlıkları
 * ve yapay zeka değişikliklerini ilerletir (goller/şutlar/VAR/penaltılar 2D fizikten doğar).
 */
export function stepLiveAuxOnly(live: LiveMatch) {
  if (isFinished(live)) return;
  const t = live.timeline[live.idx];
  live.idx++;
  const now = absMinute(t);

  const sides: LiveSide[] = [live.home, live.away];
  for (const side of sides) {
    if (!side.onPitch.length) continue;
    const tac = getTactic(side.tactic);
    const talkCard = side.teamTalk === 'aggressive' ? 1.15 : side.teamTalk === 'calm' ? 0.85 : 1.0;
    const shoutCard = side.shout === 'playHard' ? 1.35 : side.shout === 'wasteTime' ? 1.1 : 1.0;
    const pressCard = side.settings.pressing === 'high' ? 1.12 : side.settings.pressing === 'low' ? 0.9 : 1.0;
    const tackleCard = side.settings.tackling === 'aggressive' ? 1.24 : side.settings.tackling === 'cautious' ? 0.82 : 1.0;

    if (side.onPitch.length > 7) {
      if (Math.random() < BASE_RED * tac.yellowMult * talkCard * shoutCard * pressCard * tackleCard) {
        const id = weightedPick(side.onPitch, (x) => CARD_WEIGHT[live.players[x].pos]);
        pushEvent(live, t, { type: 'red', teamId: side.teamId, playerId: id, playerName: live.players[id].name });
        side.onPitch = side.onPitch.filter((x) => x !== id);
        side.reds++;
      } else if (Math.random() < BASE_YELLOW * tac.yellowMult * talkCard * shoutCard * pressCard * tackleCard) {
        let id = weightedPick(side.onPitch, (x) => CARD_WEIGHT[live.players[x].pos]);
        if (side.yellowed.includes(id) && Math.random() < 0.8) {
          const clean = side.onPitch.filter((x) => !side.yellowed.includes(x));
          if (clean.length) id = weightedPick(clean, (x) => CARD_WEIGHT[live.players[x].pos]);
        }
        if (side.yellowed.includes(id)) {
          pushEvent(live, t, { type: 'secondYellow', teamId: side.teamId, playerId: id, playerName: live.players[id].name });
          side.onPitch = side.onPitch.filter((x) => x !== id);
          side.reds++;
        } else {
          side.yellowed.push(id);
          pushEvent(live, t, { type: 'yellow', teamId: side.teamId, playerId: id, playerName: live.players[id].name });
        }
      }
    }

    if (side.onPitch.length > 7 && !live.pendingInjury) {
      const avgStam =
        side.onPitch.reduce((s, id) => s + (live.players[id].stamina ?? 100), 0) / side.onPitch.length;
      const stamMult = avgStam < 50 ? 2.1 : avgStam < 70 ? 1.45 : 1.0;
      const medMult = 1 - (side.medicalLevel - 1) * 0.1;
      if (Math.random() < BASE_INJURY * tac.injuryMult * stamMult * medMult) {
        const id = weightedPick(side.onPitch, (x) => 130 - (live.players[x].stamina ?? 100));
        const rawWeeks = Math.random() < 0.6 ? randInt(1, 2) : randInt(3, 6);
        const weeks = Math.max(1, rawWeeks - Math.floor((side.medicalLevel - 1) / 2));
        const injuryType = pickInjuryType(weeks);
        pushEvent(live, t, { type: 'injury', teamId: side.teamId, playerId: id, playerName: live.players[id].name, weeks, injuryType });
        side.onPitch = side.onPitch.filter((x) => x !== id);
        if (side.auto) autoSubForInjury(live, side, id);
        else if (side.subsLeft > 0) live.pendingInjury = id;
      }
    }

    // Canlı Rakip YZ Taktik Değişimi (68–76. dk arası skora göre taktik ve diziliş değiştirir!)
    if (side.auto && !side.aiTacticAdjusted && !t.extra && now >= 68 && now <= 76) {
      const isH = side.teamId === live.match.homeId;
      const myG = isH ? live.homeGoals : live.awayGoals;
      const oppG = isH ? live.awayGoals : live.homeGoals;
      if (myG < oppG && oppG - myG <= 2) {
        side.aiTacticAdjusted = true;
        side.formation = '3-4-3';
        side.settings = { ...side.settings, mentality: 'attacking', pressing: 'high', tempo: 'high', line: 'high' };
        side.shout = 'attackAll';
      } else if (myG === oppG + 1) {
        side.aiTacticAdjusted = true;
        side.formation = '5-3-2';
        side.settings = { ...side.settings, mentality: 'defensive', line: 'deep', tempo: 'low' };
        side.shout = 'wasteTime';
      }
    }

    if (side.auto && !t.extra && side.plannedSubs.length && now >= side.plannedSubs[0]) {
      side.plannedSubs.shift();
      autoTacticalSub(live, side);
    }
  }
}

export function runToEnd(live: LiveMatch) {
  if (live.userTeamId) setAuto(live, live.userTeamId);
  while (!isFinished(live)) stepLive(live);
}

/** Kayıt boyutunu (Android AsyncStorage) korumak için YZ-vs-YZ maçlarda sadece gol ve kırmızı kart olaylarını tutar. */
export function compactMatchForSave(m: Match, userTeamId: string): Match {
  if (m.homeId === userTeamId || m.awayId === userTeamId) return m;
  return {
    ...m,
    events: m.events.filter((e) => e.type === 'goal' || e.type === 'red' || e.type === 'secondYellow'),
  };
}

/** Kullanıcının resmi maçını (Lig, Kupa, Avrupa, Play-Off) Menajer Karnesi ve H2H istatistiklerine işler. */
export function recordUserMatchStats(
  state: GameState,
  userMatch: Match | undefined,
): Pick<GameState, 'managerStats' | 'h2h'> {
  const ms = { ...(state.managerStats ?? { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0 }) };
  const h2h = { ...(state.h2h ?? {}) };
  if (!userMatch || !userMatch.played) return { managerStats: ms, h2h };
  const isH = userMatch.homeId === state.userTeamId;
  if (!isH && userMatch.awayId !== state.userTeamId) return { managerStats: ms, h2h };
  const myG = isH ? userMatch.homeGoals : userMatch.awayGoals;
  const opG = isH ? userMatch.awayGoals : userMatch.homeGoals;
  const oppId = isH ? userMatch.awayId : userMatch.homeId;
  ms.played++;
  ms.gf += myG;
  ms.ga += opG;
  const curH = { ...(h2h[oppId] ?? { w: 0, d: 0, l: 0 }) };
  if (myG > opG) {
    ms.won++;
    curH.w++;
  } else if (myG < opG) {
    ms.lost++;
    curH.l++;
  } else {
    ms.drawn++;
    curH.d++;
  }
  h2h[oppId] = curH;
  return { managerStats: ms, h2h };
}

export function finishLive(live: LiveMatch): Match {
  // Maçın Adamı (1-10 arası maç puanı)
  const scores = new Map<string, number>();
  const addScore = (id: string, delta: number) => scores.set(id, (scores.get(id) ?? 6.4) + delta);
  for (const id of [...live.home.onPitch, ...live.away.onPitch]) {
    const p = live.players[id];
    const isHome = p.teamId === live.match.homeId;
    const conceded = isHome ? live.awayGoals : live.homeGoals;
    const won = isHome ? live.homeGoals > live.awayGoals : live.awayGoals > live.homeGoals;
    addScore(id, (p.rating - 68) * 0.03 + (won ? 0.35 : 0) + (conceded === 0 && (p.pos === 'KL' || p.pos === 'DEF') ? 0.65 : 0));
  }
  for (const e of live.events) {
    if (e.type === 'goal' && !e.ownGoal) addScore(e.playerId, 1.35);
    if (e.assistPlayerId) addScore(e.assistPlayerId, 0.85);
    if (e.type === 'yellow') addScore(e.playerId, -0.35);
    if (e.type === 'red' || e.type === 'secondYellow') addScore(e.playerId, -1.4);
  }
  let motm: Match['manOfTheMatch'];
  let bestScore = -1;
  for (const [id, sc] of scores.entries()) {
    const p = live.players[id];
    if (!p) continue;
    const clamped = Math.min(9.9, Math.max(5.0, Math.round(sc * 10) / 10));
    if (clamped > bestScore) {
      bestScore = clamped;
      motm = { playerId: id, playerName: p.name, teamId: p.teamId, rating: clamped };
    }
  }

  // Maç istatistikleri (canlı sayaçlardan üretilir)
  const totalPoss = Math.max(1, live.homePossTicks + live.awayPossTicks);
  const homePossession = Math.max(28, Math.min(72, Math.round((live.homePossTicks / totalPoss) * 100)));
  const homeShots = Math.max(live.homeGoals + 1, live.homeShots);
  const awayShots = Math.max(live.awayGoals + 1, live.awayShots);
  const homeShotsOnTarget =
    live.homeShotsOnTarget > 0
      ? Math.min(homeShots, Math.max(live.homeGoals, live.homeShotsOnTarget))
      : Math.min(homeShots, Math.max(live.homeGoals, Math.round(homeShots * 0.42)));
  const awayShotsOnTarget =
    live.awayShotsOnTarget > 0
      ? Math.min(awayShots, Math.max(live.awayGoals, live.awayShotsOnTarget))
      : Math.min(awayShots, Math.max(live.awayGoals, Math.round(awayShots * 0.42)));
  const homeXg =
    live.homeXg > 0
      ? Math.round(live.homeXg * 100) / 100
      : Math.round((live.homeGoals * 0.62 + homeShotsOnTarget * 0.14 + Math.random() * 0.35) * 100) / 100;
  const awayXg =
    live.awayXg > 0
      ? Math.round(live.awayXg * 100) / 100
      : Math.round((live.awayGoals * 0.62 + awayShotsOnTarget * 0.14 + Math.random() * 0.35) * 100) / 100;

  return {
    ...live.match,
    played: true,
    homeGoals: live.homeGoals,
    awayGoals: live.awayGoals,
    events: [...live.events],
    stats: {
      homePossession,
      homeShots,
      awayShots,
      homeShotsOnTarget,
      awayShotsOnTarget,
      homeXg,
      awayXg,
    },
    manOfTheMatch: motm,
  };
}

// ---------- Hafta akışı ----------

/** Haftayı hazırlar: diğer maçlar anında oynanır, kullanıcının maçı canlı oynanmak üzere döner. */
export function prepareWeek(state: GameState): { userLive: LiveMatch | null; others: Match[] } {
  const week = state.matches.filter((m) => m.week === state.currentWeek && !m.played);
  let userLive: LiveMatch | null = null;
  const others: Match[] = [];
  for (const m of week) {
    if (m.homeId === state.userTeamId || m.awayId === state.userTeamId) {
      userLive = createLive(state, m, true);
    } else {
      const live = createLive(state, m, false);
      runToEnd(live);
      others.push(finishLive(live));
    }
  }
  return { userLive, others };
}

/** Sonuçları işler: istatistikler, cezalar, sakatlıklar ve finans. */
export function finalizeWeek(state: GameState, results: Match[]): GameState {
  const week = state.currentWeek;
  const resultMap = new Map(results.map((m) => [m.id, m]));
  const playedTeams = new Set(results.flatMap((m) => [m.homeId, m.awayId]));
  const allEvents = results.flatMap((m) => m.events);
  const subbedIn = new Set(allEvents.filter((e) => e.type === 'sub').map((e) => e.playerId));
  const subbedOut = new Set(allEvents.filter((e) => e.type === 'sub' && e.outPlayerId).map((e) => e.outPlayerId!));
  const userXI = new Set(resolveLineup(state.players, state.userTeamId, state.lineup, state.formation).map((p) => p.id));
  const userTac = getTactic(state.tactic);
  const myMatchRes = results.find((m) => m.homeId === state.userTeamId || m.awayId === state.userTeamId);
  const myOutcome = myMatchRes
    ? (myMatchRes.homeId === state.userTeamId ? myMatchRes.homeGoals - myMatchRes.awayGoals : myMatchRes.awayGoals - myMatchRes.homeGoals)
    : 0;
  const userAvg =
    state.players.filter((p) => p.teamId === state.userTeamId).reduce((s, p) => s + p.rating, 0) /
    Math.max(1, state.players.filter((p) => p.teamId === state.userTeamId).length);

  const recoveredNames: string[] = [];
  const players = state.players.map((p) => {
    if (!playedTeams.has(p.teamId)) {
      const stamina = Math.min(100, (p.stamina ?? 100) + 18);
      return stamina !== p.stamina ? { ...p, stamina } : p;
    }
    let suspended = Math.max(0, p.suspended - 1);
    const wasInjured = p.injured > 0;
    let injured = Math.max(0, p.injured - 1);
    if (wasInjured && injured === 0 && p.teamId === state.userTeamId) recoveredNames.push(p.name);
    let { goals, yellows, reds } = p;
    let assists = p.assists ?? 0;
    let scoredThisWeek = false;
    for (const e of allEvents) {
      if (e.assistPlayerId === p.id) assists++;
      if (e.playerId !== p.id) continue;
      if (e.type === 'goal' && !e.ownGoal) {
        goals++;
        scoredThisWeek = true;
      }
      if (e.type === 'yellow') {
        yellows++;
        if (yellows % 4 === 0) suspended = Math.max(suspended, 1);
      }
      if (e.type === 'secondYellow') {
        reds++;
        suspended = Math.max(suspended, 1);
      }
      if (e.type === 'red') {
        reds++;
        suspended = Math.max(suspended, 2);
      }
      if (e.type === 'injury') {
        injured = Math.max(injured, e.weeks ?? 1);
      }
    }
    const newInjEv = allEvents.find((e) => e.playerId === p.id && e.type === 'injury');
    const injuryType = injured > 0 ? (newInjEv?.injuryType ?? p.injuryType ?? pickInjuryType(injured)) : undefined;

    // Kondisyon, moral, form ve antrenman/tesis etkisi
    let stamina = p.stamina ?? 100;
    let morale = p.morale ?? 75;
    let form = p.form ?? 0;
    let rating = p.rating;
    const isUser = p.teamId === state.userTeamId;
    const playedFull = isUser ? userXI.has(p.id) && !subbedOut.has(p.id) : false;
    const playedPart = isUser ? subbedIn.has(p.id) || subbedOut.has(p.id) : false;
    if (isUser) {
      const medBonus = ((state.facilities?.medical ?? 1) - 1) * 2;
      const talkStam = state.teamTalk === 'supportive' ? 2 : 0;
      const trainExtraDrain = state.training === 'attack' ? 2 : 0;
      const drainBase = Math.round(11 + userTac.fatigueRate * 56) + trainExtraDrain; // ~15 (dengeli) .. ~20 (gegenpress)
      // FM mantığı: yaş ve mevki yorgunluk/toparlanma hızını etkiler (OS en çok koşar, gençler hızlı toparlar, 32+ daha çabuk yorulur)
      const posMult = p.pos === 'KL' ? 0.32 : p.pos === 'OS' ? 1.08 : 0.96;
      const ageDrainMult = p.age >= 32 ? 1.12 : p.age <= 23 ? 0.92 : 1.0;
      const ageRecDelta = p.age <= 23 ? 2 : p.age >= 33 ? -2 : 0;
      const posDrain = Math.round(drainBase * posMult * ageDrainMult);
      const recovery = Math.max(6, 10 + medBonus + talkStam + ageRecDelta + (state.training === 'recovery' ? 8 : 0));
      if (playedFull) stamina = Math.min(100, Math.max(30, stamina - posDrain + recovery));
      else if (playedPart) stamina = Math.min(100, Math.max(40, stamina - Math.round(posDrain * 0.5) + recovery));
      else stamina = Math.min(100, stamina + 23 + medBonus + Math.max(0, ageRecDelta) + (state.training === 'recovery' ? 8 : 0));

      const resultDelta = myOutcome > 0 ? 5 : myOutcome < 0 ? -5 : 1;
      const playDelta = playedFull || playedPart ? 2 : p.rating >= userAvg + 2 && p.injured === 0 ? -6 : 0;
      const talkMorale = state.teamTalk === 'supportive' ? 5 : state.teamTalk === 'aggressive' ? 2 : 0;
      morale = Math.max(15, Math.min(100, morale + resultDelta + playDelta + talkMorale + (scoredThisWeek ? 6 : 0)));
      if (scoredThisWeek || (myOutcome > 0 && playedFull)) form = Math.min(2, form + 1);
      else if (myOutcome < 0 && playedFull) form = Math.max(-2, form - 1);
      else if (form > 0) form--;
      else if (form < 0) form++;

      if (state.training === 'youth' && p.age <= 22 && p.rating < (p.potential ?? p.rating) && Math.random() < 0.08) {
        rating = Math.min(p.potential ?? p.rating, rating + 1);
      }
    } else {
      stamina = Math.max(55, Math.min(100, stamina + randInt(-6, 8)));
    }

    return { ...p, rating, suspended, injured, injuryType, stamina, morale, form, goals, assists, yellows, reds };
  });

  const matches = state.matches.map((m) => {
    const res = resultMap.get(m.id);
    return res ? compactMatchForSave(res, state.userTeamId) : m;
  });
  let next: GameState = { ...state, players, matches, currentWeek: week + 1 };

  // Finans (2. Lig'de yayın/gişe gelirleri daha mütevazı — 1. Lig'e çıkınca ciddi artar!)
  const me = state.teams.find((t) => t.id === state.userTeamId)!;
  const myMatch = results.find((m) => m.homeId === me.id || m.awayId === me.id);
  const stadiumMult = 1 + ((state.facilities?.stadium ?? 1) - 1) * 0.25;
  const leagueRev = LEAGUE_REVENUE_MULT[state.leagueId] ?? 1;
  const divMult = (state.division ?? 1) === 2 ? (state.leagueId === 'eng' ? 0.34 : 0.24) : 1;
  const allSponsors = activeSponsorList(state);
  const weeklySponsorBonus = allSponsors.reduce((s, sp) => s + sp.weeklyBonus, 0);
  let income = TV_INCOME * leagueRev * divMult + weeklySponsorBonus;
  if (myMatch && myMatch.homeId === me.id) {
    income += gateIncome(me.baseStrength) * stadiumMult * (0.75 + leagueRev * 0.25) * divMult;
  }
  const wageExpense = players.filter((p) => p.teamId === me.id).reduce((s, p) => s + effectiveClubWage(p), 0);
  const facSum =
    (state.facilities?.stadium ?? 1) +
    (state.facilities?.academy ?? 1) +
    (state.facilities?.medical ?? 1);
  // Haftalık kulüp işletme, tesis bakım, personel ve seyahat gideri (uzun vadeli nakit enflasyonunu dengeler)
  const clubOverhead =
    (0.18 + facSum * 0.085 + Math.max(0, me.baseStrength - 60) * 0.028) * divMult +
    Math.max(0, state.money - 120) * 0.0025;
  const expense = Math.round((wageExpense + clubOverhead) * 10000) / 10000;
  let note: string | undefined;
  if (week === state.totalWeeks) {
    const table = computeTable(next);
    const pos = table.findIndex((r) => r.teamId === me.id) + 1;
    const prize = seasonPrize(pos, table.length) * (0.7 + leagueRev * 0.3) * divMult;
    let sponsorSeasonBonus = 0;
    const inEuroFinal = (state.euroCups ?? []).some((c) => c.winnerId === me.id);
    for (const sp of allSponsors) {
      if (pos === 1) sponsorSeasonBonus += sp.titleBonus;
      if (inEuroFinal) sponsorSeasonBonus += sp.euroBonus;
    }
    income += prize + sponsorSeasonBonus;
    note =
      sponsorSeasonBonus > 0
        ? `Sezon sonu + sponsor primi dahil (${pos}. sıra)`
        : `Sezon sonu ödülü dahil (${pos}. sıra)`;
  }
  next = {
    ...next,
    teamTalk: undefined,
    teamTalkSummary: undefined,
    pressHeadline: undefined,
    money: Math.round((state.money + income - expense) * 1000) / 1000,
    lastFinance: { week, income, expense, note },
  };
  next = processAcademyWeek(next);

  // Tesis inşaatı geri sayımı
  let facilityBuild = next.facilityBuild;
  let facilities = next.facilities ?? { stadium: 1, academy: 1, medical: 1 };
  const extraNews = [];
  if (facilityBuild) {
    const left = facilityBuild.weeksLeft - 1;
    if (left <= 0) {
      facilities = { ...facilities, [facilityBuild.key]: facilityBuild.targetLevel };
      const meta = FACILITY_META.find((f) => f.key === facilityBuild!.key);
      extraNews.push(
        makeNews(
          week,
          'club',
          `🏗️ ${meta?.name ?? 'Tesis'} inşaatı tamamlandı! Yeni seviye: Sv. ${facilityBuild.targetLevel}.`,
        ),
      );
      facilityBuild = undefined;
    } else {
      facilityBuild = { ...facilityBuild, weeksLeft: left };
    }
  }

  // Yönetim güveni ve haftalık yönetim uyarıları
  let boardTrust = next.boardTrust ?? 72;
  let boardWarning: string | undefined;
  const curTable = computeTable(next);
  const myPosNow = curTable.findIndex((r) => r.teamId === next.userTeamId) + 1;
  const expiringStars = next.players.filter(
    (p) => p.teamId === next.userTeamId && p.contractYears === 1 && p.rating >= 70,
  ).length;

  if (next.money < 0) {
    boardTrust = Math.max(10, boardTrust - 4);
    boardWarning = '⚠️ Yönetim Uyarısı: Kulüp bütçesi ekside! Oyuncu satarak veya maaşları düşürerek nakit toparla.';
  } else if (week >= 6 && myPosNow >= (next.boardTarget ?? 6) + 3) {
    boardTrust = Math.max(10, boardTrust - 3);
    boardWarning = `⚠️ Yönetim Uyarısı: Ligde ${myPosNow}. sıradasın (Hedef: İlk ${next.boardTarget}). Sonuçların acilen düzelmesi gerekiyor!`;
  } else if (week >= 18 && expiringStars >= 2) {
    boardWarning = `⚠️ Yönetim Uyarısı: Sözleşmesi son yılında ${expiringStars} önemli oyuncun var. Bedelsiz kaybetmeden sözleşme yenile!`;
  } else if (myPosNow <= (next.boardTarget ?? 6)) {
    boardTrust = Math.min(100, boardTrust + 2);
  }

  // Yapay zeka kulüplerinde hoca kovulmaları + menajere nadir sezon içi teklif
  let midSeasonOffer = next.midSeasonOffer;
  if (week >= 8 && Math.random() < 0.16) {
    // Beklentinin altında kalan yapay zeka kulübü hocasını kovar
    const bottomHalf = curTable.slice(Math.floor(curTable.length / 2)).map((r) => r.teamId);
    const aiCandidates = bottomHalf.filter((id) => id !== next.userTeamId);
    if (aiCandidates.length) {
      const sackedTeamId = aiCandidates[Math.floor(Math.random() * aiCandidates.length)];
      const sackedTeam = next.teams.find((t) => t.id === sackedTeamId);
      if (sackedTeam) {
        extraNews.push(
          makeNews(week, 'club', `🔥 Son Dakika: ${sackedTeam.name} yönetimi teknik direktörle yollarını ayırdı!`),
        );
        // Nadir de olsa (%30 şansla, güvenin iyiyse) boşalan koltuk için sana teklif gelir!
        if (!midSeasonOffer && boardTrust >= 70 && Math.random() < 0.3) {
          midSeasonOffer = {
            teamId: sackedTeam.id,
            leagueId: sackedTeam.leagueId,
            reason: `${sackedTeam.name} boşalan teknik direktörlük koltuğu için seni istiyor!`,
          };
          extraNews.push(
            makeNews(week, 'club', `💼 Teklif Geldi! ${sackedTeam.name} seni takımın başına geçmeye davet etti.`),
          );
        }
      }
    }
  }

  // Yapay zeka kulüplerinin sezon içi sözleşme yenilemeleri
  const aiRenew = runAiContractRenewals(next);
  next = { ...next, players: aiRenew.players };

  // Oyuncu Süre Talebi (uzun süre yedek kalan güçlü oyuncular) & Sezon İçi Genç Gelişimi
  const userXIIds = new Set(
    resolveLineup(
      next.players,
      next.userTeamId,
      next.lineup,
      next.formation,
      false,
      next.leagueId,
      (next.foreignRules?.[next.leagueId] ?? DEFAULT_FOREIGN_RULES[next.leagueId]).maxXI,
    ).map((p) => p.id),
  );
  const userSquadNow = next.players.filter((p) => p.teamId === next.userTeamId);
  const xiAvgRtg = userSquadNow.length
    ? userSquadNow.filter((p) => userXIIds.has(p.id)).reduce((s, p) => s + p.rating, 0) /
      Math.max(1, userXIIds.size)
    : 70;
  const isGrowthCheckWeek =
    next.currentWeek === Math.floor(next.totalWeeks * 0.5) ||
    next.currentWeek === Math.floor(next.totalWeeks * 0.78);
  const youthChance = next.training === 'youth' ? 0.52 : 0.3;
  const playerEventNews: NewsItem[] = [];
  next = {
    ...next,
    players: next.players.map((p) => {
      if (p.teamId !== next.userTeamId) return p;
      const inXI = userXIIds.has(p.id);
      const avail = p.injured === 0 && p.suspended === 0;
      let benchStreak = inXI || !avail ? 0 : (p.benchStreak ?? 0) + 1;
      let morale = p.morale ?? 75;
      let rating = p.rating;
      let lastDelta = p.lastDelta;

      // 4 haftadır yedek kalan ilk 11 kalitesindeki oyuncu süre talep eder
      if (!inXI && avail && p.pos !== 'KL' && p.rating >= xiAvgRtg - 4 && benchStreak > 0 && benchStreak % 4 === 0) {
        morale = Math.max(15, morale - 8);
        playerEventNews.push(
          makeNews(
            next.currentWeek,
            'club',
            `😤 Süre Talebi: ${p.name} (${p.rating}) uzun süredir yedek kaldığı için mutsuz! "Daha fazla forma şansı istiyorum."`,
          ),
        );
      }

      // Sezon içi genç gelişimi (Ocak & Nisan)
      if (
        isGrowthCheckWeek &&
        p.age <= 22 &&
        avail &&
        benchStreak < 2 &&
        (p.potential ?? p.rating) >= p.rating + 3 &&
        p.rating < 92 &&
        Math.random() < youthChance
      ) {
        rating = p.rating + 1;
        lastDelta = (lastDelta ?? 0) + 1;
        playerEventNews.push(
          makeNews(
            next.currentWeek,
            'award',
            `📈 Genç Gelişimi: ${p.name} (${p.age}y) sezon içi performansıyla +1 güç kazandı! (Yeni güç: ${rating})`,
          ),
        );
      }

      return { ...p, benchStreak, morale, rating, lastDelta };
    }),
  };

  // Kulüp Rekorları (En farklı galibiyet, en uzun galibiyet serisi, en golcü sezon)
  const rec = { ...(next.records ?? { bestWinStreak: 0, curWinStreak: 0 }) };
  const myRes = results.find((m) => m.homeId === next.userTeamId || m.awayId === next.userTeamId);
  if (myRes) {
    const isH = myRes.homeId === next.userTeamId;
    const mine = isH ? myRes.homeGoals : myRes.awayGoals;
    const theirs = isH ? myRes.awayGoals : myRes.homeGoals;
    if (mine > theirs) {
      rec.curWinStreak = (rec.curWinStreak ?? 0) + 1;
      if (rec.curWinStreak > (rec.bestWinStreak ?? 0)) rec.bestWinStreak = rec.curWinStreak;
      const diff = mine - theirs;
      if (!rec.biggestWin || diff > rec.biggestWin.diff) {
        const opp = next.teams.find((t) => t.id === (isH ? myRes.awayId : myRes.homeId));
        rec.biggestWin = {
          score: `${mine}-${theirs}`,
          oppName: opp?.name ?? '-',
          diff,
          season: next.season,
        };
      }
    } else {
      rec.curWinStreak = 0;
    }
  }
  const myTop = next.players
    .filter((p) => p.teamId === next.userTeamId && p.goals > 0)
    .sort((a, b) => b.goals - a.goals)[0];
  if (myTop && (!rec.topScorer || myTop.goals > rec.topScorer.goals)) {
    rec.topScorer = { name: myTop.name, goals: myTop.goals, season: next.season };
  }

  // Aylık Ödüller (her 4 haftada bir: Ayın Menajeri & Ayın Oyuncusu)
  let managerOfMonthCount = next.managerOfMonthCount ?? 0;
  if (state.currentWeek >= 4 && state.currentWeek % 4 === 0 && state.currentWeek < state.totalWeeks) {
    const startW = state.currentWeek - 3;
    const recentLeague = next.matches.filter((m) => m.played && m.week >= startW && m.week <= state.currentWeek);
    const ptsMap = new Map<string, number>();
    for (const m of recentLeague) {
      if (m.homeGoals > m.awayGoals) ptsMap.set(m.homeId, (ptsMap.get(m.homeId) ?? 0) + 3);
      else if (m.awayGoals > m.homeGoals) ptsMap.set(m.awayId, (ptsMap.get(m.awayId) ?? 0) + 3);
      else {
        ptsMap.set(m.homeId, (ptsMap.get(m.homeId) ?? 0) + 1);
        ptsMap.set(m.awayId, (ptsMap.get(m.awayId) ?? 0) + 1);
      }
    }
    const bestEntry = [...ptsMap.entries()].sort((a, b) => b[1] - a[1])[0];
    if (bestEntry) {
      const bestTeam = next.teams.find((t) => t.id === bestEntry[0]);
      if (bestEntry[0] === next.userTeamId) managerOfMonthCount++;
      const mvp = [...next.players]
        .filter((p) => p.teamId !== 'FREE' && (next.teams.find((t) => t.id === p.teamId)?.leagueId === next.leagueId))
        .sort((a, b) => (b.goals + (b.assists ?? 0)) - (a.goals + (a.assists ?? 0)) || b.rating - a.rating)[0];
      playerEventNews.push(
        makeNews(
          next.currentWeek,
          'award',
          `🏅 Ayın Ödülleri: Ayın Menajeri ${bestEntry[0] === next.userTeamId ? `${next.manager?.name ?? 'Sen'} (${bestTeam?.short})` : bestTeam?.name ?? '-'} (${bestEntry[1]}p)${mvp ? ` · Ayın Oyuncusu: ${mvp.name}` : ''}`,
        ),
      );
    }
  }

  // Transfer penceresi açıkken (Ağustos / Ocak) yapay zeka kulüpleri arası transferler + gelen teklifler
  const win = isTransferWindowOpen(next.currentWeek, next.totalWeeks);
  let aiNews = [...playerEventNews, ...aiRenew.news, ...extraNews, ...buildWeeklyNews(state, results, recoveredNames)];
  if (win.open) {
    const ai = runAiTransfers(next);
    next = { ...next, players: ai.players };
    aiNews = [...ai.news, ...aiNews];
  }
  // 2. Lig normal sezonu bittiyse 3.-6. sıra arasında Yükselme Play-Off'u kur (kullanıcı 3-6'daysa canlı oynar!)
  let promotionPlayoff = next.promotionPlayoff;
  if (next.currentWeek > next.totalWeeks && (next.division ?? 1) === 2 && !promotionPlayoff) {
    const poTable = computeTable(next);
    if (poTable.length >= 6) {
      const poIds = poTable.slice(2, 6).map((r) => r.teamId);
      const userInPo = poIds.includes(next.userTeamId);
      if (userInPo) {
        const poWeek = next.totalWeeks + 1;
        promotionPlayoff = {
          matches: [
            {
              id: `po_sf1_${Date.now().toString(36)}`,
              week: poWeek,
              homeId: poIds[0],
              awayId: poIds[3],
              played: false,
              homeGoals: 0,
              awayGoals: 0,
              events: [],
              cupId: 'domestic',
              roundName: 'Yükselme Play-Off · Yarı Final',
            },
            {
              id: `po_sf2_${Date.now().toString(36)}`,
              week: poWeek,
              homeId: poIds[1],
              awayId: poIds[2],
              played: false,
              homeGoals: 0,
              awayGoals: 0,
              events: [],
              cupId: 'domestic',
              roundName: 'Yükselme Play-Off · Yarı Final',
            },
          ],
        };
        aiNews = [
          makeNews(
            next.currentWeek,
            'club',
            `🏟️ 2. Lig Yükselme Play-Off'una kaldın! 1. Lig bileti için Yarı Final maçın hazır.`,
          ),
          ...aiNews,
        ];
      }
    }
  }

  // Menajer kariyer istatistikleri + Kafa Kafaya (H2H) + Takım Uyumu (Cohesion) + Kiralık Genç Raporu
  const { managerStats: ms, h2h } = recordUserMatchStats(next, myMatch);
  const nextCohesion = Math.min(100, Math.max(45, (next.cohesion ?? 78) + (myOutcome >= 0 ? 2 : 1)));

  // Sezon ortasında kiralık gönderilen gençlerin gelişim raporu!
  if (next.currentWeek === Math.floor(next.totalWeeks * 0.5)) {
    const loanedOut = next.players.filter((p) => p.loanFromTeamId === next.userTeamId);
    if (loanedOut.length > 0) {
      const updated = next.players.map((p) => {
        if (p.loanFromTeamId !== next.userTeamId) return p;
        const grow = p.age <= 22 && p.rating < (p.potential ?? p.rating) ? 1 : 0;
        const clubName = next.teams.find((t) => t.id === p.teamId)?.name ?? 'kiralık kulübünde';
        aiNews.push(
          makeNews(
            next.currentWeek,
            'club',
            `📋 Kiralık Raporu: ${p.name} (${clubName}) ilk yarıda düzenli oynadı${grow ? ` ve +${grow} gelişerek ${p.rating + grow} güce ulaştı!` : ' ve tecrübe kazandı.'}`,
          ),
        );
        return grow ? { ...p, rating: p.rating + grow } : p;
      });
      next = { ...next, players: updated };
    }
  }

  next = {
    ...next,
    promotionPlayoff,
    cohesion: nextCohesion,
    managerStats: ms,
    h2h,
    records: rec,
    managerOfMonthCount,
    facilities,
    facilityBuild,
    boardTrust,
    boardWarning,
    midSeasonOffer,
    otherTables: simulateOtherLeaguesWeek(next),
    incomingOffers: win.open ? generateIncomingOffers(next) : [],
    newsFeed: [...aiNews, ...(next.newsFeed ?? [])].slice(0, 35),
  };
  return next;
}
