export type LeagueId = 'tr' | 'eng' | 'esp' | 'ita' | 'ger' | 'fra' | 'eur';

export type Position = 'KL' | 'DEF' | 'OS' | 'FV';

/** Detaylı futbol mevkileri (FC 27 / FM rol karşılıkları) */
export type SubPosition =
  | 'KL'
  | 'SLB'
  | 'STP'
  | 'SĞB'
  | 'MDO'
  | 'MO'
  | 'MOO'
  | 'SLO'
  | 'SĞO'
  | 'SLK'
  | 'SĞK'
  | 'SNT';

export type Tactic =
  | 'balanced'
  | 'tikitaka'
  | 'gegenpress'
  | 'totalfutbol'
  | 'counter'
  | 'catenaccio';

export interface TacticSettings {
  tempo: 'low' | 'normal' | 'high';
  line: 'deep' | 'normal' | 'high';
  passing: 'short' | 'mixed' | 'direct';
  mentality?: 'defensive' | 'balanced' | 'attacking';
  width?: 'narrow' | 'normal' | 'wide';
  pressing?: 'low' | 'normal' | 'high';
  buildUp?: 'shortFromBack' | 'balanced' | 'longClear';
  attackFocus?: 'center' | 'mixed' | 'wings';
  tackling?: 'cautious' | 'normal' | 'aggressive';
}

export type PlayType =
  | 'tikiTaka'
  | 'wingCross'
  | 'cutback'
  | 'counter'
  | 'longShot'
  | 'highPress'
  | 'buildUpError'
  | 'setPiece'
  | 'freeKick'
  | 'soloDribble'
  | 'penalty';

export type TrainingFocus = 'balanced' | 'attack' | 'defense' | 'recovery' | 'youth';

export type TeamTalk = 'aggressive' | 'calm' | 'supportive';

export type MatchShout = 'none' | 'attackAll' | 'wasteTime' | 'playHard' | 'encourage';

export interface NewsItem {
  id: string;
  week: number;
  category: 'transfer' | 'injury' | 'euro' | 'award' | 'club';
  text: string;
}

export interface Facilities {
  stadium: number; // 1..5
  academy: number; // 1..5
  medical: number; // 1..5
}

export interface FacilityBuild {
  key: keyof Facilities;
  targetLevel: number;
  weeksLeft: number;
  totalWeeks: number;
}

export type SponsorSlot = 'chest' | 'stadium' | 'shorts';

export interface SponsorDeal {
  id: string;
  slot?: SponsorSlot;
  name: string;
  tagline: string;
  weeklyBonus: number;
  titleBonus: number;
  euroBonus: number;
}

export type EuroCupId = 'ucl' | 'uel' | 'uecl';

export interface LeagueInfo {
  id: LeagueId;
  name: string;
  short: string;
  country: string;
  cupName: string;
  /** Gerçek 2026/27 Avrupa kupası kontenjanları */
  spots: { ucl: number; uel: number; uecl: number };
}

export interface Team {
  id: string;
  leagueId: LeagueId;
  /** 1 = Üst lig, 2 = Alt lig havuzu (düşme/çıkma için) */
  division?: 1 | 2;
  name: string;
  short: string;
  city: string;
  primary: string;
  secondary: string;
  baseStrength: number;
  /** Dinamik kulüp itibarı (şampiyonluk, kupa ve Avrupa başarısıyla artar) */
  reputation?: number;
  /** Kulübün aktif teknik direktörü ve oyun stili */
  coach?: { name: string; style: Tactic; rep: number };
  rivals?: string[];
}

export interface ForeignRule {
  maxSquad: number;
  maxXI: number;
}

export interface Player {
  id: string;
  teamId: string; // 'FREE' = serbest oyuncu
  /** Oyuncunun uyruğu (yabancı kuralı için) */
  nationality: LeagueId;
  name: string;
  pos: Position;
  /** Detaylı mevki (SLB, STP, SĞB, MDO, MO, MOO, SLO, SĞO, SLK, SĞK, SNT) */
  role?: SubPosition;
  rating: number;
  /** Sezon başındaki reyting (gelişim raporu için) */
  seasonStartRating?: number;
  /** Son sezon başı güç değişimi (+3 / -2 vb.) */
  lastDelta?: number;
  potential: number;
  age: number;
  contractYears: number;
  stamina: number;
  /** Moral (0-100) */
  morale: number;
  /** Son maç formu (-2..+2) */
  form: number;
  /** Kiralıksa asıl kulübü */
  loanFromTeamId?: string;
  /** Kiralıksa satın alma opsiyonu bedeli (M€) */
  loanBuyOption?: number;
  /** Kiralıksa satın alma opsiyonu zorunlu mu? */
  loanBuyMandatory?: boolean;
  /** Kiralıksa kiralayan kulübün ödediği maaş yüzdesi (20..100) */
  loanWagePct?: number;
  /** Üst üste ilk 11'de oynamadığı hafta sayısı (süre talebi için) */
  benchStreak?: number;
  /** Oynama süresi sözü: sonraki 3 maçta ilk 11 sözü verildi mi */
  promisedStarts?: number;
  wage?: number;
  suspended: number;
  /** Avrupa kupalarında ayrı takip edilen sarı kart ve ceza */
  euroYellows?: number;
  euroSuspended?: number;
  injured: number;
  /** Gerçekçi sakatlık adı (ör. Adale Çekmesi, Bilek Burkulması) */
  injuryType?: string;
  /** Transfer / Satılık listesinde mi? */
  forSale?: boolean;
  /** Kiralık listesinde mi? */
  forLoan?: boolean;
  /** Serbest kalma maddesi bedeli (M€) */
  releaseClause?: number;
  /** Kazanılan bireysel sezon ödülü sayısı (piyasa değerini artırır) */
  awardsWon?: number;
  goals: number;
  assists: number;
  yellows: number;
  reds: number;
}

export interface AcademyProspect {
  id: string;
  name: string;
  pos: Position;
  /** Detaylı mevki (SLB, STP, SĞB, MDO, MO, MOO, SLO, SĞO, SLK, SĞK, SNT) */
  role?: SubPosition;
  rating: number;
  /** Sezon başındaki reyting (gelişim raporu için) */
  seasonStartRating?: number;
  /** Son sezon başı güç değişimi (+3 / -2 vb.) */
  lastDelta?: number;
  potential: number;
  age: number;
  desiredWage: number;
  joinedWeek: number;
  rejectedCount: number;
}

export interface IncomingOffer {
  id: string;
  playerId: string;
  buyerTeamId: string;
  currentOffer: number;
  maxOffer: number;
  patience: number;
  maxPatience: number;
  week: number;
  status: 'active' | 'accepted' | 'collapsed';
  logs: { from: 'buyer' | 'user'; text: string }[];
}

export type EventType =
  | 'goal'
  | 'yellow'
  | 'red'
  | 'secondYellow'
  | 'injury'
  | 'sub'
  | 'miss'
  | 'varOffside';

export interface MatchEvent {
  minute: number;
  extra?: number;
  type: EventType;
  teamId: string;
  playerId: string;
  playerName: string;
  outPlayerId?: string;
  outPlayerName?: string;
  assistPlayerId?: string;
  assistPlayerName?: string;
  detail?: string;
  weeks?: number;
  injuryType?: string;
  ownGoal?: boolean;
  penalty?: boolean;
  varPenalty?: boolean;
  playType?: PlayType;
}

export interface MatchStats {
  homePossession: number; // 0..100
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homeXg: number;
  awayXg: number;
}

export interface Match {
  id: string;
  week: number;
  homeId: string;
  awayId: string;
  played: boolean;
  homeGoals: number;
  awayGoals: number;
  events: MatchEvent[];
  stats?: MatchStats;
  cupId?: EuroCupId | 'domestic' | 'superCup' | 'friendly';
  roundName?: string;
  /** Çift ayaklı eleme eşleşmesi için ayak (1 veya 2) ve eşleşme kimliği */
  leg?: 1 | 2;
  tieId?: string;
  penaltyWinnerId?: string;
  penaltyScore?: string;
  manOfTheMatch?: { playerId: string; playerName: string; teamId: string; rating: number };
}

export type EuroStage = 'q2' | 'q3' | 'qpo' | 'league' | 'ko_po' | 'r16' | 'qf' | 'sf' | 'final' | 'done';

export interface EuroCupState {
  id: EuroCupId;
  name: string;
  short: string;
  stage?: EuroStage;
  matches: Match[];
  /** Doğrudan Lig Aşaması'nda bekleyen seri başları */
  waitingSeeds: string[];
  /** 3. Ön Eleme'de bekleyen takımlar */
  q3Seeds?: string[];
  /** Play-Off turunda bekleyen takımlar */
  qpoSeeds?: string[];
  /** Lig Aşaması katılımcıları (24 takım) */
  leagueTeams?: string[];
  /** Eleme sonrası alt kupaya düşen takımların takip listesi */
  winnerId?: string;
}

export interface DomesticCupState {
  name: string;
  leagueId?: LeagueId;
  formatNote?: string;
  matches: Match[];
  waitingSeeds: string[];
  /** İtalya Kupası gibi 2. turda (Son 16) katılan seri başları */
  r16Seeds?: string[];
  winnerId?: string;
}

export interface PromotionPlayoffState {
  matches: Match[];
  winnerId?: string;
}

export interface SeasonRecord {
  season: number;
  leagueName: string;
  teamName: string;
  position: number;
  points: number;
  championName: string;
  topScorer: string;
  topAssister?: string;
  playerOfSeason: string;
  teamOfSeason?: string[];
  cupWinner?: string;
  uclWinner?: string;
  trophiesWon: string[];
  promoted: string[];
  relegated: string[];
}

export interface JobOffer {
  teamId: string;
  leagueId: LeagueId;
  reason: string;
}

export type Formation = '4-4-2' | '4-3-3' | '4-2-3-1' | '4-5-1' | '3-5-2' | '3-4-3' | '5-3-2';

export interface FinanceReport {
  week: number;
  income: number;
  expense: number;
  note?: string;
}

export interface PreContract {
  playerId: string;
  years: number;
  wage: number;
  releaseClause?: number;
}

export interface ManagerAvatarConfig {
  skin: string;
  hairStyle: 'short' | 'fade' | 'curly' | 'long' | 'bald';
  hairColor: string;
  beard: 'none' | 'stubble' | 'full' | 'mustache';
  glasses: boolean;
  outfit: 'suit' | 'tracksuit' | 'turtleneck';
  accentColor: string;
}

export interface ManagerProfile {
  name: string;
  age: number;
  nationality: LeagueId;
  style: 'tactician' | 'motivator' | 'scout';
  avatar: ManagerAvatarConfig;
}

export interface ClubRecords {
  biggestWin?: { score: string; oppName: string; diff: number; season: number };
  bestWinStreak: number;
  curWinStreak: number;
  topScorer?: { name: string; goals: number; season: number };
}

export interface GameState {
  version: 10;
  season: number;
  leagueId: LeagueId;
  /** Kullanıcının oynadığı lig kademesi (1 = Üst Lig, 2 = 2. Lig) */
  division?: 1 | 2;
  userTeamId: string;
  teams: Team[];
  players: Player[];
  matches: Match[];
  /** Diğer 4 ligin canlı puan tabloları */
  otherTables: Partial<Record<LeagueId, TableRow[]>>;
  euroCups: EuroCupState[];
  domesticCup: DomesticCupState;
  promotionPlayoff?: PromotionPlayoffState;
  preSeasonMatches?: Match[];
  superCup?: Match;
  midSeasonOffer?: JobOffer;
  academy: AcademyProspect[];
  academyNews: string[];
  /** Gelen kutusu / global haber akışı */
  newsFeed: NewsItem[];
  /** Scout / Takip listesi (oyuncu id'leri) */
  shortlist: string[];
  marchIntakeDone: boolean;
  incomingOffers: IncomingOffer[];
  currentWeek: number;
  totalWeeks: number;
  formation: Formation;
  tactic: Tactic;
  tacticSettings?: TacticSettings;
  training: TrainingFocus;
  teamTalk?: TeamTalk;
  /** Bu hafta basın sorusu yanıtlandı mı (hafta numarası) */
  pressAnsweredWeek?: number;
  pressHeadline?: string;
  teamTalkSummary?: string;
  facilities: Facilities;
  facilityBuild?: FacilityBuild;
  sponsor?: SponsorDeal;
  /** 3 ayrı sponsorluk slotu: Göğüs, Stadyum İsim, Şort */
  sponsors?: Partial<Record<SponsorSlot, SponsorDeal>>;
  /** Yönetim güveni (0-100) */
  boardTrust: number;
  /** Aktif yönetim uyarısı */
  boardWarning?: string;
  /** Tekrar bütçe istenebilecek hafta */
  budgetRequestNextWeek?: number;
  captainId?: string;
  penaltyTakerId?: string;
  freeKickTakerId?: string;
  cornerTakerId?: string;
  /** Takım uyumu / kimyası (40..100) */
  cohesion?: number;
  /** Menajer kariyer istatistikleri */
  managerStats?: { played: number; won: number; drawn: number; lost: number; gf: number; ga: number };
  /** Rakiplere karşı kafa kafaya (H2H) kayıtları */
  h2h?: Record<string, { w: number; d: number; l: number }>;
  lineup: string[];
  /** Kayıtlı As 11 ve Rotasyon 11 kadroları */
  savedLineups?: { main?: string[]; rotation?: string[] };
  /** Kazanılan Ayın Menajeri ödülü sayısı */
  managerOfMonthCount?: number;
  /** Kalan sezon içi takım toplantısı hakkı (sezon başı 3) */
  teamMeetingsLeft?: number;
  /** Son aylık ödül verilen hafta */
  lastAwardWeek?: number;
  /** Aylık ödül arşivi */
  monthlyAwards?: { week: number; playerName: string; teamName: string; managerName: string }[];
  records?: ClubRecords;
  /** Avrupa kupaları kadro kaydı (Eylül'de kilitlenir, kışın en fazla 3 ekleme) */
  euroRegisteredIds?: string[];
  euroWinterAddsUsed?: number;
  money: number;
  /** Kulübün haftalık maksimum maaş bütçesi (M€) */
  wageBudget: number;
  /** Her lig için aktif yabancı oyuncu kuralları (sezonlar arası değişebilir) */
  foreignRules: Record<LeagueId, ForeignRule>;
  /** Bosman kuralı ile gelecek sezon için bonservissiz anlaşılan oyuncular */
  preContracts?: PreContract[];
  blockedTransfers: Record<string, number>;
  /** Yönetim hedefi (en kötü bitirilmesi gereken sıra) */
  boardTarget: number;
  /** Sezon sonu kariyer geçmişi ve müze */
  careerHistory: SeasonRecord[];
  trophies: { league: number; cup: number; superCup?: number; ucl: number; uel: number; uecl: number };
  lastFinance?: FinanceReport;
  settings?: { haptics: boolean; defaultSpeed: 'normal' | 'fast' };
  manager?: ManagerProfile;
}

export interface TableRow {
  teamId: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  gf: number;
  ga: number;
  points: number;
}
