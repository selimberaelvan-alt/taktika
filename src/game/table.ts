import { LEAGUES } from '../data/teams';
import { GameState, LeagueId, TableRow, Team } from './types';

export function sortTable(rows: TableRow[]): TableRow[] {
  return [...rows].sort(
    (x, y) =>
      y.points - x.points ||
      y.gf - y.ga - (x.gf - x.ga) ||
      y.gf - x.gf,
  );
}

/** Diğer üst ligler için boş başlangıç puan tabloları (2. Lig'deyse kendi ülkesinin 1. Ligi de dahil) */
export function initOtherTables(
  teams: Team[],
  activeLeagueId: LeagueId,
  activeDivision: 1 | 2 = 1,
): Partial<Record<LeagueId, TableRow[]>> {
  const out: Partial<Record<LeagueId, TableRow[]>> = {};
  for (const l of LEAGUES) {
    if (l.id === activeLeagueId && activeDivision === 1) continue;
    out[l.id] = teams
      .filter((t) => t.leagueId === l.id && (t.division ?? 1) === 1)
      .map((t) => ({ teamId: t.id, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 }));
  }
  return out;
}

/** Diğer üst liglerde 1 haftalık canlı simülasyon yapar (puan tabloları hafta hafta ilerler). */
export function simulateOtherLeaguesWeek(state: GameState): Partial<Record<LeagueId, TableRow[]>> {
  const teamMap = new Map(state.teams.map((t) => [t.id, t]));
  const activeDiv = state.division ?? 1;
  const current = state.otherTables ?? initOtherTables(state.teams, state.leagueId, activeDiv);
  const next: Partial<Record<LeagueId, TableRow[]>> = {};

  for (const l of LEAGUES) {
    if (l.id === state.leagueId && activeDiv === 1) continue;
    const rows = (current[l.id] ?? []).map((r) => ({ ...r }));
    const maxGames = (rows.length - 1) * 2;
    if (!rows.length || rows[0].played >= maxGames) {
      next[l.id] = sortTable(rows);
      continue;
    }
    const shuffled = [...rows].sort(() => Math.random() - 0.5);
    for (let i = 0; i + 1 < shuffled.length; i += 2) {
      const h = shuffled[i];
      const a = shuffled[i + 1];
      const hs = teamMap.get(h.teamId)?.baseStrength ?? 72;
      const as = teamMap.get(a.teamId)?.baseStrength ?? 72;
      const diff = (hs - as) / 14;
      const hg = Math.max(0, Math.round(Math.random() * 2.3 + Math.max(-0.5, diff * 0.7)));
      const ag = Math.max(0, Math.round(Math.random() * 1.9 + Math.max(-0.5, -diff * 0.6)));
      h.played++;
      a.played++;
      h.gf += hg;
      h.ga += ag;
      a.gf += ag;
      a.ga += hg;
      if (hg > ag) {
        h.won++;
        a.lost++;
        h.points += 3;
      } else if (ag > hg) {
        a.won++;
        h.lost++;
        a.points += 3;
      } else {
        h.drawn++;
        a.drawn++;
        h.points++;
        a.points++;
      }
    }
    next[l.id] = sortTable(rows);
  }
  return next;
}

export function computeTable(state: GameState): TableRow[] {
  const activeDiv = state.division ?? 1;
  const rows = new Map<string, TableRow>();
  for (const t of state.teams) {
    if (t.leagueId !== state.leagueId || (t.division ?? 1) !== activeDiv) continue;
    rows.set(t.id, { teamId: t.id, played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 });
  }
  for (const m of state.matches) {
    if (!m.played) continue;
    const h = rows.get(m.homeId);
    const a = rows.get(m.awayId);
    if (!h || !a) continue;
    h.played++;
    a.played++;
    h.gf += m.homeGoals;
    h.ga += m.awayGoals;
    a.gf += m.awayGoals;
    a.ga += m.homeGoals;
    if (m.homeGoals > m.awayGoals) {
      h.won++;
      a.lost++;
      h.points += 3;
    } else if (m.homeGoals < m.awayGoals) {
      a.won++;
      h.lost++;
      a.points += 3;
    } else {
      h.drawn++;
      a.drawn++;
      h.points++;
      a.points++;
    }
  }
  return [...rows.values()].sort(
    (x, y) =>
      y.points - x.points ||
      y.gf - y.ga - (x.gf - x.ga) ||
      y.gf - x.gf,
  );
}
