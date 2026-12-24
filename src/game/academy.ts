import { namePoolFor } from '../data/names';
import { formatAnnualWage, formatMoney, playerValue, SQUAD_MAX } from './finance';
import { AcademyProspect, GameState, Player, Position, Team } from './types';

const MONTHS = [
  'Ağustos',
  'Eylül',
  'Ekim',
  'Kasım',
  'Aralık',
  'Ocak',
  'Şubat',
  'Mart',
  'Nisan',
  'Mayıs',
];

const POS_POOL: Position[] = ['KL', 'DEF', 'DEF', 'OS', 'OS', 'FV'];

let acadSeq = 0;
const acadId = () => `acad_${Date.now().toString(36)}_${(acadSeq++).toString(36)}`;

const randInt = (lo: number, hi: number) => lo + Math.floor(Math.random() * (hi - lo + 1));
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function monthForWeek(week: number, totalWeeks: number): string {
  const clamped = clamp(week, 1, totalWeeks);
  const idx = Math.min(MONTHS.length - 1, Math.floor(((clamped - 1) / totalWeeks) * MONTHS.length));
  return MONTHS[idx];
}

/** Mart ayının ilk haftası */
export function marchWeek(totalWeeks: number): number {
  return Math.max(1, Math.floor((7 / MONTHS.length) * totalWeeks) + 1);
}

/** Genç oyuncu talep ettiği haftalık maaş (M€) */
export function calcDesiredWage(rating: number, potential: number): number {
  const blended = rating * 0.45 + potential * 0.55;
  const k = Math.max(2, Math.round((blended - 52) * 0.55)); // €2K .. €24K
  return Math.round((k / 1000) * 10000) / 10000;
}

/** Mart ayı akademi çıkışı (güncel güç + potansiyel güç; akademi tesis seviyesi bonus verir) */
export function generateAcademyIntake(team: Team, week: number, count = 5, academyLevel = 1): AcademyProspect[] {
  const pool = namePoolFor(team.leagueId);
  const used = new Set<string>();
  const list: AcademyProspect[] = [];
  const clubBonus = Math.round((team.baseStrength - 70) * 0.25) + (academyLevel - 1) * 2;

  for (let i = 0; i < count; i++) {
    let name = '';
    do {
      name = `${pool.first[Math.floor(Math.random() * pool.first.length)]} ${pool.last[Math.floor(Math.random() * pool.last.length)]}`;
    } while (used.has(name));
    used.add(name);

    const pos = POS_POOL[Math.floor(Math.random() * POS_POOL.length)];
    const age = randInt(16, 18);
    const rating = clamp(randInt(52, 64) + clubBonus, 48, 70);
    // İlk oyuncu akademinin en parlak yeteneği olur; 90+ nadir çıkar
    const isWonderkid = i === 0 && Math.random() < 0.35;
    const potBoost = isWonderkid ? randInt(22, 30) : i === 0 ? randInt(16, 24) : randInt(9, 20);
    const potential = clamp(rating + potBoost, 68, isWonderkid ? 93 : 87);

    list.push({
      id: acadId(),
      name,
      pos,
      rating,
      potential,
      age,
      desiredWage: calcDesiredWage(rating, potential),
      joinedWeek: week,
      rejectedCount: 0,
    });
  }

  return list.sort((a, b) => b.potential - a.potential);
}

/**
 * Hafta sonunda akademiyi günceller:
 * 1) Mart ayı geldiyse yeni akademi oyuncularını çıkarır.
 * 2) A Takıma alınmayan gençler başka kulüpler tarafından kapılabilir.
 */
export function processAcademyWeek(state: GameState): GameState {
  let academy = [...(state.academy ?? [])];
  let players = [...state.players];
  let news = [...(state.academyNews ?? [])];
  let money = state.money;
  let marchIntakeDone = state.marchIntakeDone;

  const myTeam = state.teams.find((t) => t.id === state.userTeamId)!;

  // 1) Başka kulüplerin akademiden oyuncu kapması
  const remaining: AcademyProspect[] = [];
  for (const p of academy) {
    const weeksWaiting = state.currentWeek - p.joinedWeek;
    if (weeksWaiting >= 1) {
      const potRisk = p.potential >= 85 ? 0.1 : p.potential >= 78 ? 0.06 : 0.03;
      const rejectRisk = p.rejectedCount * 0.16;
      const poachChance = Math.min(0.65, 0.03 + potRisk + rejectRisk);
      if (Math.random() < poachChance) {
        // Potansiyeli yüksekse güçlü kulüpler, değilse rastgele kulüp kapar
        const candidates = state.teams.filter(
          (t) => t.id !== state.userTeamId && (p.potential >= 84 ? t.baseStrength >= 74 : true),
        );
        const buyer = candidates[Math.floor(Math.random() * candidates.length)];
        if (buyer) {
          const newPlayer: Player = {
            id: `p_${p.id}`,
            teamId: buyer.id,
            nationality: myTeam.leagueId,
            name: p.name,
            pos: p.pos,
            rating: p.rating,
            potential: p.potential,
            age: p.age,
            contractYears: 3,
            stamina: 100,
            morale: 78,
            form: 0,
            wage: p.desiredWage,
            suspended: 0,
            injured: 0,
            goals: 0,
            assists: 0,
            yellows: 0,
            reds: 0,
          };
          players.push(newPlayer);
          const comp = Math.max(0.05, Math.round(playerValue(p) * 0.25 * 100) / 100);
          money = Math.round((money + comp) * 1000) / 1000;
          news.unshift(
            `⚠️ ${p.name} (Pot: ${p.potential}), ${buyer.name} tarafından kapıldı! (+${formatMoney(comp)} yetiştirme bedeli)`,
          );
          continue;
        }
      }
    }
    remaining.push(p);
  }
  academy = remaining;

  // 2) Mart ayı yeni akademi çıkışı
  if (!marchIntakeDone && state.currentWeek >= marchWeek(state.totalWeeks)) {
    const intake = generateAcademyIntake(myTeam, state.currentWeek, 5, state.facilities?.academy ?? 1);
    academy = [...intake, ...academy].slice(0, 10);
    marchIntakeDone = true;
    news.unshift(`🌱 Mart ayı akademi çıkışı! ${intake.length} yeni genç oyuncu altyapıdan yükseldi.`);
  }

  return {
    ...state,
    academy,
    players,
    money,
    marchIntakeDone,
    academyNews: news.slice(0, 12),
  };
}

/** Akademi oyuncusuna maaş önerip A Takıma alma */
export function offerAcademyContract(
  state: GameState,
  prospectId: string,
  wageOffer: number,
): { accepted: boolean; reason?: string; state: GameState } {
  const mySquadCount = state.players.filter((p) => p.teamId === state.userTeamId).length;
  if (mySquadCount >= SQUAD_MAX) {
    return { accepted: false, reason: `A Takım kadrosu dolu (en fazla ${SQUAD_MAX} oyuncu).`, state };
  }
  const prospect = (state.academy ?? []).find((a) => a.id === prospectId);
  if (!prospect) return { accepted: false, reason: 'Oyuncu bulunamadı.', state };

  if (wageOffer >= prospect.desiredWage * 0.9) {
    const promoted: Player = {
      id: `p_${prospect.id}`,
      teamId: state.userTeamId,
      nationality: state.leagueId,
      name: prospect.name,
      pos: prospect.pos,
      rating: prospect.rating,
      potential: prospect.potential,
      age: prospect.age,
      contractYears: 3,
      stamina: 100,
      morale: 85,
      form: 0,
      wage: Math.round(wageOffer * 10000) / 10000,
      suspended: 0,
      injured: 0,
      goals: 0,
      assists: 0,
      yellows: 0,
      reds: 0,
    };
    const next: GameState = {
      ...state,
      players: [...state.players, promoted],
      academy: state.academy.filter((a) => a.id !== prospectId),
      academyNews: [
        `✅ ${prospect.name} (${prospect.rating}/${prospect.potential}) A Takıma alındı (${formatAnnualWage(wageOffer)}).`,
        ...(state.academyNews ?? []),
      ].slice(0, 12),
    };
    return { accepted: true, state: next };
  }

  // Teklif düşük: oyuncu reddeder ve başka kulübe gitme ihtimali artar
  const next: GameState = {
    ...state,
    academy: state.academy.map((a) =>
      a.id === prospectId ? { ...a, rejectedCount: a.rejectedCount + 1 } : a,
    ),
  };
  return {
    accepted: false,
    reason: `${prospect.name} maaş teklifini düşük buldu (${formatAnnualWage(prospect.desiredWage)} civarı bekliyor). Teklif yükseltmezsen başka kulüpler kapabilir!`,
    state: next,
  };
}
