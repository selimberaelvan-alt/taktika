import { namePoolFor } from '../data/names';
import { computeTable } from './table';
import { GameState, NewsItem, Player, Tactic, Team } from './types';

const TACTIC_STYLES: Tactic[] = [
  'balanced',
  'tikitaka',
  'gegenpress',
  'totalfutbol',
  'counter',
  'catenaccio',
];

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** 2) Rakip Menajer & Teknik Direktör üretimi */
export function generateCoachForTeam(team: Team, salt = ''): { name: string; style: Tactic; rep: number } {
  const pool = namePoolFor(team.leagueId);
  const h = hashStr(team.id + salt);
  const first = pool.first[h % pool.first.length];
  const last = pool.last[Math.floor(h / 7) % pool.last.length];
  const style =
    team.baseStrength >= 80
      ? (['tikitaka', 'gegenpress', 'totalfutbol'] as Tactic[])[h % 3]
      : team.baseStrength <= 68
        ? (['counter', 'catenaccio', 'balanced'] as Tactic[])[h % 3]
        : TACTIC_STYLES[h % TACTIC_STYLES.length];
  const rep = Math.max(55, Math.min(95, team.baseStrength + ((h % 9) - 4)));
  return { name: `${first} ${last}`, style, rep };
}

/** 3) Transfer Son Günü (Deadline Day) haftası mı? */
export function isDeadlineDayWeek(week: number): boolean {
  return week === 6 || week === 22;
}

/** 4) Kaptan liderlik bonusu + Takım Toplantısı */
export type MeetingTone = 'calm' | 'rally' | 'demand';

export function runTeamMeeting(
  game: GameState,
  tone: MeetingTone,
): { nextGame: GameState; summary: string; moraleDelta: number; cohesionDelta: number } {
  const left = game.teamMeetingsLeft ?? 3;
  if (left <= 0) {
    return {
      nextGame: game,
      summary: 'Bu sezon için takım toplantısı hakkın doldu.',
      moraleDelta: 0,
      cohesionDelta: 0,
    };
  }

  const table = computeTable(game);
  const myPos = table.findIndex((r) => r.teamId === game.userTeamId) + 1;
  const underperforming = myPos > game.boardTarget + 2;
  const captain = game.players.find((p) => p.id === game.captainId && p.teamId === game.userTeamId);
  const captainBonus = captain ? (captain.rating >= 80 ? 4 : captain.rating >= 74 ? 2 : 1) : 0;

  let baseMorale = 5;
  let cohesionDelta = 3;
  let msg = '';

  if (tone === 'calm') {
    baseMorale = underperforming ? 7 : 5;
    cohesionDelta = 3;
    msg = 'Baskıyı azaltan konuşman soyunma odasında rahatlama yarattı.';
  } else if (tone === 'rally') {
    baseMorale = 6;
    cohesionDelta = 5;
    msg = 'Hedefi hatırlatan konuşman takımı kenetledi ve uyumu artırdı.';
  } else {
    baseMorale = underperforming ? 9 : 2;
    cohesionDelta = underperforming ? 4 : 1;
    msg = underperforming
      ? 'Sert uyarıların ardından oyuncular reaksiyon göstermeye kararlı.'
      : 'Takım zaten iyi giderken sert ton biraz şaşkınlık yarattı ama disiplin arttı.';
  }

  const moraleDelta = baseMorale + captainBonus;
  const players = game.players.map((p) =>
    p.teamId === game.userTeamId
      ? { ...p, morale: Math.max(20, Math.min(100, (p.morale ?? 75) + moraleDelta)) }
      : p,
  );
  const cohesion = Math.max(40, Math.min(100, (game.cohesion ?? 72) + cohesionDelta));

  const newsItem: NewsItem = {
    id: `meet_${game.season}_${game.currentWeek}_${left}`,
    week: game.currentWeek,
    category: 'club',
    text: captain
      ? `Takım Toplantısı: Kaptan ${captain.name} liderliğinde soyunma odası kenetlendi (+${moraleDelta} moral, +${cohesionDelta} uyum).`
      : `Takım Toplantısı yapıldı (+${moraleDelta} moral, +${cohesionDelta} uyum).`,
  };

  return {
    nextGame: {
      ...game,
      players,
      cohesion,
      teamMeetingsLeft: left - 1,
      newsFeed: [newsItem, ...(game.newsFeed ?? [])].slice(0, 60),
    },
    summary: captain
      ? `${msg} Kaptan ${captain.name} ek destek verdi (+${moraleDelta} moral, +${cohesionDelta} uyum).`
      : `${msg} (+${moraleDelta} moral, +${cohesionDelta} uyum).`,
    moraleDelta,
    cohesionDelta,
  };
}

/**
 * Hafta ilerlerken tüm FM derinlik sistemlerini (1: Oynama Süresi, 2: Rakip TD Kovulması, 5: Aylık Ödüller) işletir.
 */
export function tickWeeklyFMDepth(game: GameState): GameState {
  const week = game.currentWeek;
  let players = game.players;
  let teams = game.teams;
  const addedNews: NewsItem[] = [];
  let managerOfMonthCount = game.managerOfMonthCount ?? 0;
  let lastAwardWeek = game.lastAwardWeek ?? 0;
  const monthlyAwards = [...(game.monthlyAwards ?? [])];

  // 1) Oyuncu Mutluluğu & Oynama Süresi Talebi (kullanıcı kadrosu)
  const xiSet = new Set(game.lineup.slice(0, 11));
  const mySquad = players.filter((p) => p.teamId === game.userTeamId);
  const avgRat =
    mySquad.length > 0 ? mySquad.reduce((s, p) => s + p.rating, 0) / mySquad.length : 72;

  players = players.map((p) => {
    if (p.teamId !== game.userTeamId) return p;
    if (p.injured > 0 || p.suspended > 0) return p;
    if (xiSet.has(p.id)) {
      const hadStreak = (p.benchStreak ?? 0) >= 3;
      return {
        ...p,
        benchStreak: 0,
        morale: hadStreak ? Math.min(100, (p.morale ?? 75) + 5) : p.morale,
      };
    }
    // Kaliteli yedek oyuncu üst üste yedek kalırsa
    if (p.rating >= avgRat - 1 && p.pos !== 'KL') {
      const nextStreak = (p.benchStreak ?? 0) + 1;
      if (nextStreak === 4) {
        addedNews.push({
          id: `ptime_${game.season}_${week}_${p.id}`,
          week,
          category: 'club',
          text: `${p.name} (Güç ${p.rating}) oynama süresi talep ediyor: Üst üste 4 haftadır yedek kaldığı için morali düştü.`,
        });
        return { ...p, benchStreak: nextStreak, morale: Math.max(25, (p.morale ?? 75) - 9) };
      }
      if (nextStreak === 7) {
        addedNews.push({
          id: `ptime2_${game.season}_${week}_${p.id}`,
          week,
          category: 'club',
          text: `${p.name} ilk 11'de şans bulamadığı için ayrılmayı düşünüyor (Transfer listesine alınmak istiyor).`,
        });
        return { ...p, benchStreak: nextStreak, morale: Math.max(20, (p.morale ?? 75) - 10) };
      }
      return { ...p, benchStreak: nextStreak };
    }
    return p;
  });

  // 2) Rakip Kulüplerde Sezon İçi Teknik Direktör Değişimi (10..28. haftalar)
  if (week >= 10 && week <= 28 && week % 3 === 0) {
    const table = computeTable(game);
    const total = table.length;
    const sackedCandidates = table
      .map((row, idx) => ({ row, pos: idx + 1, team: teams.find((t) => t.id === row.teamId) }))
      .filter(
        (x) =>
          x.team &&
          x.team.id !== game.userTeamId &&
          x.team.baseStrength >= 74 &&
          x.pos > Math.ceil(total * 0.62),
      );
    if (sackedCandidates.length > 0 && Math.random() < 0.35) {
      const pickItem = sackedCandidates[Math.floor(Math.random() * sackedCandidates.length)];
      const t = pickItem.team!;
      const oldCoach = t.coach?.name ?? 'Teknik Direktör';
      const newCoach = generateCoachForTeam(t, `_s${game.season}_w${week}`);
      teams = teams.map((x) => (x.id === t.id ? { ...x, coach: newCoach } : x));
      addedNews.push({
        id: `sack_${game.season}_${week}_${t.id}`,
        week,
        category: 'club',
        text: `Teknik Direktör Değişimi: ${t.name} (${pickItem.pos}. sıra) ${oldCoach} ile yollarını ayırdı; yeni teknik direktör ${newCoach.name}!`,
      });
    }
  }

  // 5) Sezon İçi Aylık Ödüller (Ayın Oyuncusu & Ayın Menajeri — her 4 haftada bir)
  if (week >= 4 && week % 4 === 0 && week !== lastAwardWeek) {
    lastAwardWeek = week;
    const leagueTeamIds = new Set(
      teams
        .filter((t) => t.leagueId === game.leagueId && (t.division ?? 1) === (game.division ?? 1))
        .map((t) => t.id),
    );
    const potm = players
      .filter((p) => leagueTeamIds.has(p.teamId) && (p.goals > 0 || p.assists > 0))
      .sort((a, b) => b.goals * 3 + b.assists * 2 + b.rating * 0.25 - (a.goals * 3 + a.assists * 2 + a.rating * 0.25))[0];

    const table = computeTable(game);
    const topTeamId = table[0]?.teamId;
    const topTeam = teams.find((t) => t.id === topTeamId);
    const userWonMotm = topTeamId === game.userTeamId;
    const motmName = userWonMotm
      ? game.manager?.name ?? 'Sen'
      : topTeam?.coach?.name ?? `${topTeam?.name ?? 'Lider'} Menajeri`;

    if (userWonMotm) managerOfMonthCount++;

    if (potm) {
      const potmTeam = teams.find((t) => t.id === potm.teamId);
      players = players.map((p) =>
        p.id === potm.id
          ? { ...p, awardsWon: (p.awardsWon ?? 0) + 1, morale: Math.min(100, (p.morale ?? 75) + 6) }
          : p,
      );
      monthlyAwards.unshift({
        week,
        playerName: potm.name,
        teamName: potmTeam?.short ?? '',
        managerName: motmName,
      });
      addedNews.push({
        id: `award_${game.season}_${week}`,
        week,
        category: 'award',
        text: `Ayın Ödülleri (${week}. Hafta): Ayın Oyuncusu ${potm.name} (${potmTeam?.short ?? ''}, ${potm.goals}G ${potm.assists}A) · Ayın Menajeri: ${motmName}${userWonMotm ? ' (Tebrikler!)' : ''}`,
      });
    }
  }

  // 3) Deadline Day hatırlatması
  if (isDeadlineDayWeek(week)) {
    addedNews.push({
      id: `ddl_${game.season}_${week}`,
      week,
      category: 'transfer',
      text: `Transfer Son Günü (Deadline Day)! Transfer penceresi bu hafta kapanıyor — son dakika fırsatlarını kaçırma.`,
    });
  }

  if (addedNews.length === 0 && teams === game.teams && players === game.players && lastAwardWeek === (game.lastAwardWeek ?? 0)) {
    return game;
  }

  return {
    ...game,
    teams,
    players,
    managerOfMonthCount,
    lastAwardWeek,
    monthlyAwards: monthlyAwards.slice(0, 12),
    newsFeed: [...addedNews, ...(game.newsFeed ?? [])].slice(0, 60),
  };
}

/** 6) Oyuncu Gelişim Deltası (sezon başından bu yana) */
export function playerSeasonDelta(p: Player): number {
  if (p.seasonStartRating !== undefined) return p.rating - p.seasonStartRating;
  return p.lastDelta ?? 0;
}
