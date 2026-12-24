import { getLeague } from '../data/teams';
import { monthForWeek } from './academy';
import { SQUAD_MAX, SQUAD_MIN } from './finance';
import { computeTable } from './table';
import { GameState, JobOffer, SeasonRecord, Team, TrainingFocus } from './types';

export const TRAINING_OPTIONS: { id: TrainingFocus; name: string; desc: string }[] = [
  { id: 'balanced', name: 'Dengeli', desc: 'Standart haftalık program' },
  { id: 'attack', name: 'Hücum', desc: 'Gol şansı +%5, kondisyon biraz daha hızlı düşer' },
  { id: 'defense', name: 'Savunma', desc: 'Gol yeme riski -%6, disiplinli blok' },
  { id: 'recovery', name: 'Dinlenme', desc: 'Haftalık kondisyon toparlanması +10 artar' },
  { id: 'youth', name: 'Gençler', desc: '22 yaş altı oyuncular ekstra gelişim şansı kazanır' },
];

/** Transfer penceresi sadece Ağustos (yaz) ve Ocak (kış) aylarında açıktır. */
export function isTransferWindowOpen(
  week: number,
  totalWeeks: number,
): { open: boolean; deadlineDay: boolean; label: string } {
  const m = monthForWeek(week, totalWeeks);
  const nextM = monthForWeek(week + 1, totalWeeks);
  const deadlineDay = (m === 'Ağustos' || m === 'Ocak') && nextM !== m;
  if (m === 'Ağustos') {
    return {
      open: true,
      deadlineDay,
      label: deadlineDay ? '🔥 YAZ TRANSFERİNİN SON GÜNÜ!' : 'Yaz Transfer Dönemi Açık',
    };
  }
  if (m === 'Ocak') {
    return {
      open: true,
      deadlineDay,
      label: deadlineDay ? '🔥 KIŞ TRANSFERİNİN SON GÜNÜ!' : 'Kış Transfer Dönemi Açık',
    };
  }
  return { open: false, deadlineDay: false, label: `Transfer Penceresi Kapalı (${m}) · Serbest & Yenileme açık` };
}

/** Kulübün ligdeki güç sırasına göre yönetim hedefi (en kötü bitirilmesi gereken sıra). */
export function calcBoardTarget(teams: Team[], teamId: string): number {
  const me = teams.find((t) => t.id === teamId);
  if (!me) return 10;
  const myDiv = me.division ?? 1;
  const peers = teams
    .filter((t) => t.leagueId === me.leagueId && (t.division ?? 1) === myDiv)
    .sort((a, b) => b.baseStrength - a.baseStrength);
  const rank = peers.findIndex((t) => t.id === teamId) + 1;
  const n = peers.length;
  if (rank <= 2) return 2;
  if (rank <= 4) return 4;
  if (rank <= 7) return 6;
  if (rank <= 11) return 10;
  return Math.max(12, n - 3); // Ligde kal
}

/** Sezon sonu değerlendirmesi: kovulma durumu, menajerlik teklifleri ve sezon ödülleri. */
export function evaluateSeason(state: GameState): {
  record: SeasonRecord;
  metTarget: boolean;
  fired: boolean;
  jobOffers: JobOffer[];
  newTrophies: GameState['trophies'];
} {
  const table = computeTable(state);
  const team = (id: string) => state.teams.find((t) => t.id === id);
  const myPos = table.findIndex((r) => r.teamId === state.userTeamId) + 1;
  const myRow = table[myPos - 1];
  const league = getLeague(state.leagueId);
  const me = team(state.userTeamId)!;

  const champId = table[0]?.teamId;
  const cupWinnerId = state.domesticCup?.winnerId;
  const uclWinnerId = state.euroCups.find((c) => c.id === 'ucl')?.winnerId;
  const uelWinnerId = state.euroCups.find((c) => c.id === 'uel')?.winnerId;
  const ueclWinnerId = state.euroCups.find((c) => c.id === 'uecl')?.winnerId;

  const trophiesWon: string[] = [];
  const newTrophies = { ...(state.trophies ?? { league: 0, cup: 0, ucl: 0, uel: 0, uecl: 0 }) };
  if (champId === state.userTeamId) {
    trophiesWon.push(`${league.name} Şampiyonu`);
    newTrophies.league++;
  }
  if (cupWinnerId === state.userTeamId) {
    trophiesWon.push(`${league.cupName} Şampiyonu`);
    newTrophies.cup++;
  }
  if (uclWinnerId === state.userTeamId) {
    trophiesWon.push('Avrupa Şampiyonlar Kupası');
    newTrophies.ucl++;
  }
  if (uelWinnerId === state.userTeamId) {
    trophiesWon.push('Avrupa Kupası');
    newTrophies.uel++;
  }
  if (ueclWinnerId === state.userTeamId) {
    trophiesWon.push('Avrupa Konferans Kupası');
    newTrophies.uecl++;
  }

  // Gol kralı ve sezonun oyuncusu (aktif lig)
  const leagueTeamIds = new Set(table.map((r) => r.teamId));
  const leaguePlayers = state.players.filter((p) => leagueTeamIds.has(p.teamId));
  const scorer = [...leaguePlayers].sort((a, b) => b.goals - a.goals)[0];
  const mvp = [...leaguePlayers].sort((a, b) => b.rating + b.goals * 0.6 - (a.rating + a.goals * 0.6))[0];

  const relegated = table.slice(-3).map((r) => team(r.teamId)?.name ?? r.teamId);
  const promoted = state.teams
    .filter((t) => t.leagueId === state.leagueId && (t.division ?? 1) === 2)
    .slice(0, 3)
    .map((t) => t.name);

  const relegatedSelf = myPos > table.length - 3;
  const metTarget = myPos <= state.boardTarget;
  const fired = relegatedSelf || myPos >= state.boardTarget + 5;

  // Menajerlik teklifleri (başarılıysa büyük kulüpler/diğer ligler, kovulduysa alt-orta sıra kulüpler)
  const allTop = state.teams.filter((t) => (t.division ?? 1) === 1 && t.id !== state.userTeamId);
  const candidates = fired
    ? allTop.filter((t) => t.baseStrength <= Math.max(70, me.baseStrength - 3))
    : metTarget
      ? allTop.filter((t) => t.baseStrength >= me.baseStrength - 1 && t.baseStrength <= me.baseStrength + 8)
      : allTop.filter((t) => Math.abs(t.baseStrength - me.baseStrength) <= 4);

  const pool = candidates.length >= 3 ? candidates : allTop;
  const picked: Team[] = [];
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  for (const t of shuffled) {
    if (picked.length >= 3) break;
    picked.push(t);
  }

  const jobOffers: JobOffer[] = picked.map((t) => ({
    teamId: t.id,
    leagueId: t.leagueId,
    reason: fired
      ? 'Yeni bir başlangıç için seni takımın başında görmek istiyorlar.'
      : t.leagueId !== state.leagueId
        ? `${getLeague(t.leagueId).name} devinden cazip teklif!`
        : 'Başarılı sezonun ardından seni kulüplerine davet ediyorlar.',
  }));

  const divPlayers = state.players.filter((p) => {
    const t = team(p.teamId);
    return t && t.leagueId === state.leagueId && (t.division ?? 1) === (state.division ?? 1);
  });
  const topAssisterObj = [...divPlayers].sort((a, b) => (b.assists ?? 0) - (a.assists ?? 0) || b.rating - a.rating)[0];
  const pickBest = (pos: 'KL' | 'DEF' | 'OS' | 'FV', cnt: number) =>
    [...divPlayers]
      .filter((p) => p.pos === pos)
      .sort((a, b) => b.goals * 2 + (b.assists ?? 0) * 1.5 + b.rating - (a.goals * 2 + (a.assists ?? 0) * 1.5 + a.rating))
      .slice(0, cnt)
      .map((p) => `${p.name} (${team(p.teamId)?.short ?? ''})`);
  const teamOfSeason = [
    ...pickBest('KL', 1),
    ...pickBest('DEF', 4),
    ...pickBest('OS', 3),
    ...pickBest('FV', 3),
  ];

  const record: SeasonRecord = {
    season: state.season,
    leagueName: `${league.name}${(state.division ?? 1) === 2 ? ' · 2. Lig' : ''}`,
    teamName: me.name,
    position: myPos,
    points: myRow?.points ?? 0,
    championName: team(champId)?.name ?? '-',
    topScorer: scorer ? `${scorer.name} (${scorer.goals} gol)` : '-',
    topAssister: topAssisterObj && (topAssisterObj.assists ?? 0) > 0 ? `${topAssisterObj.name} (${topAssisterObj.assists} asist)` : undefined,
    playerOfSeason: mvp ? `${mvp.name} (${team(mvp.teamId)?.short ?? ''})` : '-',
    teamOfSeason,
    cupWinner: cupWinnerId ? team(cupWinnerId)?.name : undefined,
    uclWinner: uclWinnerId ? team(uclWinnerId)?.name : undefined,
    trophiesWon,
    promoted,
    relegated,
  };

  return { record, metTarget, fired, jobOffers, newTrophies };
}

/** Genç oyuncuyu 1 sezonluğuna başka kulübe kiralık gönderir. */
export function loanOutPlayer(state: GameState, playerId: string): { ok: boolean; reason?: string; state: GameState } {
  const mySquad = state.players.filter((p) => p.teamId === state.userTeamId);
  if (mySquad.length <= SQUAD_MIN) {
    return { ok: false, reason: `Kadroda en az ${SQUAD_MIN} oyuncu kalmalıdır.`, state };
  }
  const p = mySquad.find((x) => x.id === playerId);
  if (!p) return { ok: false, reason: 'Oyuncu bulunamadı.', state };
  if (p.age > 23) return { ok: false, reason: 'Sadece 23 yaş ve altı genç oyuncular kiralık gönderilebilir.', state };

  const counts = new Map<string, number>();
  for (const x of state.players) if (x.teamId !== 'FREE') counts.set(x.teamId, (counts.get(x.teamId) ?? 0) + 1);
  const borrowers = state.teams.filter(
    (t) => t.id !== state.userTeamId && (t.division ?? 1) === 1 && (counts.get(t.id) ?? 0) < SQUAD_MAX,
  );
  if (!borrowers.length) return { ok: false, reason: 'Şu an kiralık arayan kulüp yok.', state };
  const borrower = borrowers[Math.floor(Math.random() * borrowers.length)];

  const players = state.players.map((x) =>
    x.id === playerId ? { ...x, teamId: borrower.id, loanFromTeamId: state.userTeamId } : x,
  );
  const lineup = state.lineup.filter((id) => id !== playerId);
  const news = `✈️ ${p.name} sezon sonuna kadar ${borrower.name} kulübüne kiralandı (ekstra gelişim + maaş tasarrufu).`;

  return {
    ok: true,
    state: {
      ...state,
      players,
      lineup,
      academyNews: [news, ...(state.academyNews ?? [])].slice(0, 14),
    },
  };
}
