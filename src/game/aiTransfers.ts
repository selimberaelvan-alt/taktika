import { formatMoney, MIN_GK, playerValue, renewalWageDemand, SQUAD_MAX, SQUAD_MIN } from './finance';
import { isRival } from './negotiation';
import { GameState, Match, NewsItem, Player } from './types';

let newsSeq = 0;
export const makeNews = (week: number, category: NewsItem['category'], text: string): NewsItem => ({
  id: `n_${Date.now().toString(36)}_${(newsSeq++).toString(36)}`,
  week,
  category,
  text,
});

/**
 * Transfer penceresi açıkken diğer 95 kulüp arasında gerçekçi yapay zeka transferleri yapar.
 */
export function runAiTransfers(state: GameState): { players: Player[]; news: NewsItem[] } {
  const players = state.players.map((p) => ({ ...p }));
  const news: NewsItem[] = [];
  const teamMap = new Map(state.teams.map((t) => [t.id, t]));
  const topTeams = state.teams.filter((t) => t.id !== state.userTeamId && (t.division ?? 1) === 1);

  const squadCount = new Map<string, number>();
  const gkCount = new Map<string, number>();
  for (const p of players) {
    if (p.teamId === 'FREE') continue;
    squadCount.set(p.teamId, (squadCount.get(p.teamId) ?? 0) + 1);
    if (p.pos === 'KL') gkCount.set(p.teamId, (gkCount.get(p.teamId) ?? 0) + 1);
  }

  const dealsToTry = 2 + Math.floor(Math.random() * 3); // 2..4 transfer
  for (let i = 0; i < dealsToTry; i++) {
    const buyer = topTeams[Math.floor(Math.random() * topTeams.length)];
    if (!buyer || (squadCount.get(buyer.id) ?? 0) >= SQUAD_MAX) continue;

    // Alıcı gücüne yakın bir hedef oyuncu bul
    const candidates = players.filter((p) => {
      if (p.teamId === state.userTeamId || p.teamId === buyer.id || p.injured > 0) return false;
      if (p.rating < buyer.baseStrength - 4 || p.rating > buyer.baseStrength + 4) return false;
      if (p.teamId !== 'FREE') {
        if ((squadCount.get(p.teamId) ?? 0) <= SQUAD_MIN) return false;
        if (p.pos === 'KL' && (gkCount.get(p.teamId) ?? 0) <= MIN_GK) return false;
        const seller = teamMap.get(p.teamId);
        if (seller && isRival(seller, buyer)) return false;
      }
      return true;
    });
    if (!candidates.length) continue;

    const target = candidates[Math.floor(Math.random() * candidates.length)];
    const oldTeamId = target.teamId;
    const sellerName = oldTeamId === 'FREE' ? 'Serbest' : (teamMap.get(oldTeamId)?.name ?? '-');
    const fee = oldTeamId === 'FREE' ? 0 : Math.round(playerValue(target) * (1.05 + Math.random() * 0.25) * 10) / 10;

    target.teamId = buyer.id;
    target.contractYears = 3;
    squadCount.set(buyer.id, (squadCount.get(buyer.id) ?? 0) + 1);
    if (target.pos === 'KL') gkCount.set(buyer.id, (gkCount.get(buyer.id) ?? 0) + 1);
    if (oldTeamId !== 'FREE') {
      squadCount.set(oldTeamId, (squadCount.get(oldTeamId) ?? 1) - 1);
      if (target.pos === 'KL') gkCount.set(oldTeamId, (gkCount.get(oldTeamId) ?? 1) - 1);
    }

    news.push(
      makeNews(
        state.currentWeek,
        'transfer',
        fee > 0
          ? `💥 Transfer: ${target.name} (${target.rating}), ${sellerName} → ${buyer.name} (${formatMoney(fee)})`
          : `✍️ Serbest Transfer: ${target.name} (${target.rating}), ${buyer.name} ile anlaştı.`,
      ),
    );
  }

  return { players, news };
}

/**
 * Sezon içinde yapay zeka kulüplerinin sözleşmesi son yıla giren oyuncularıyla
 * gerçekçi biçimde sözleşme yenilemesini sağlar (özellikle yıldızlar ve genç yetenekler).
 */
export function runAiContractRenewals(state: GameState): { players: Player[]; news: NewsItem[] } {
  const preSet = new Set((state.preContracts ?? []).map((pc) => pc.playerId));
  const teamMap = new Map(state.teams.map((t) => [t.id, t]));
  const news: NewsItem[] = [];
  let changed = false;

  const players = state.players.map((p) => {
    if (
      p.teamId === state.userTeamId ||
      p.teamId === 'FREE' ||
      p.loanFromTeamId ||
      p.contractYears !== 1 ||
      preSet.has(p.id)
    ) {
      return p;
    }

    const team = teamMap.get(p.teamId);
    const baseStr = team?.baseStrength ?? 72;
    // Oyuncu kulübün seviyesini aştıysa (özellikle küçük kulüpte parlayan genç/yıldız) yenilemeye direnir!
    const outgrewClub =
      p.rating >= baseStr + 4 ||
      (p.age <= 23 && (p.potential ?? p.rating) >= baseStr + 8);
    const isStarOrYouth =
      !outgrewClub &&
      ((p.rating >= baseStr - 1 && p.age <= 31) ||
        (p.age <= 23 && (p.potential ?? p.rating) >= baseStr));
    const isSolid = !outgrewClub && p.rating >= baseStr - 5 && p.age <= 32;

    // Küçük kulüpler yıldız/genç yeteneklerini her zaman tutamaz; büyük kulüplerde de ~%20-25 Bosman'a kalabilir
    const smallClubPenalty = baseStr <= 74 ? 0.68 : 1.0;
    const chance = outgrewClub
      ? 0.02
      : isStarOrYouth
        ? 0.075 * smallClubPenalty
        : isSolid
          ? 0.045 * smallClubPenalty
          : 0.015;
    if (Math.random() >= chance) return p;

    changed = true;
    const newYears = isStarOrYouth ? (p.age <= 27 ? 4 : 3) : p.age >= 32 ? 2 : 3;
    const newWage = renewalWageDemand(p);

    if (p.rating >= 83 && team && news.length < 2) {
      news.push(
        makeNews(
          state.currentWeek,
          'transfer',
          `📝 Sözleşme: ${p.name} (${p.rating}), ${team.name} ile ${newYears} yıllık yeni sözleşme imzaladı.`,
        ),
      );
    }

    return { ...p, contractYears: newYears, wage: newWage };
  });

  return { players: changed ? players : state.players, news };
}

/** Haftanın öne çıkan haberlerini (sakatlık dönüşü, haftanın yıldızı, Avrupa uyarısı) üretir. */
export function buildWeeklyNews(
  state: GameState,
  weekResults: Match[],
  recoveredNames: string[],
): NewsItem[] {
  const out: NewsItem[] = [];
  const week = state.currentWeek;

  for (const name of recoveredNames) {
    out.push(makeNews(week, 'injury', `✅ ${name} sakatlıktan tamamen iyileşti ve takıma döndü.`));
  }

  // Haftanın Yıldızı (en yüksek maç puanı)
  const motms = weekResults
    .map((m) => m.manOfTheMatch)
    .filter((x): x is NonNullable<Match['manOfTheMatch']> => !!x)
    .sort((a, b) => b.rating - a.rating);
  if (motms[0]) {
    const t = state.teams.find((x) => x.id === motms[0].teamId);
    out.push(
      makeNews(
        week,
        'award',
        `⭐ ${week}. Haftanın Yıldızı: ${motms[0].playerName} (${t?.short ?? ''}) — ${motms[0].rating.toFixed(1)} puan!`,
      ),
    );
  }

  // Yaklaşan Avrupa turu haberi
  const nextWeek = week + 1;
  const upcomingEuro = (state.euroCups ?? []).some((c) => c.matches.some((m) => !m.played && m.week === nextWeek));
  if (upcomingEuro) {
    out.push(makeNews(week, 'euro', `🏆 Gelecek hafta Avrupa Kupaları gecesi! Eşleşmeler Puan → Avrupa sekmesinde.`));
  }

  return out;
}
