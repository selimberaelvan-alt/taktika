import { formationPositions, normalizeTacticSettings } from './tactics';
import { LiveMatch, LiveSide, currentTick, liveStamina } from './simulate';
import { MatchEvent, TacticSettings, Team } from './types';

export interface Agent2D {
  idx: number; // 0..10
  side: 'home' | 'away';
  playerId: string;
  name: string;
  pos: string;
  rating: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  stunTimer: number; // Müdahale sonrası kısa denge toplama süresi (ping-pong engeller)
}

export interface Ball2D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  owner: { side: 'home' | 'away'; idx: number } | null;
  lastTouchSide: 'home' | 'away';
  lastTouchPlayerId: string;
  lastTouchName: string;
  prevPasserId?: string;
  prevPasserName?: string;
  passTargetSide: 'home' | 'away' | null;
  passTargetIdx: number;
  passTargetX: number;
  passTargetY: number;
  passFlightTimer: number;
  tackleCooldown: number;
  isShot: boolean;
  shotCheckedGk: boolean;
  isPenaltyShot: boolean;
  isOffsidePass: boolean;
  isClearOffside: boolean;
  offsideLineX: number | null;
  targetY: number;
  trail: { x: number; y: number }[];
}

export type EngineMode =
  | 'live'
  | 'goalCelebrate'
  | 'varOffsideCheck'
  | 'varOffsideCancel'
  | 'varPenCheck'
  | 'penaltyRunup'
  | 'cornerKick'
  | 'freeKick'
  | 'restart';

export interface Engine2D {
  homeAgents: Agent2D[];
  awayAgents: Agent2D[];
  ball: Ball2D;
  mode: EngineMode;
  modeTimer: number;
  decisionTimer: number;
  holdTime: number; // Top taşıyanın topu ayağında tutma süresi
  bannerText: string;
  bannerColor: 'muted' | 'text' | 'accent' | 'yellow' | 'red' | 'blue';
  playBadge: string | null;
  goalFlash: 'home' | 'away' | null;
  varOverlay: 'none' | 'checking' | 'cancelled' | 'penCheck' | 'penGiven';
  varLineX: number | null;
  pendingPenaltySide: 'home' | 'away' | null;
  pendingGoalSide: 'home' | 'away' | null;
  inDangerZone: boolean;
  homePossTime: number;
  awayPossTime: number;
  /** Anlık hücum baskısı / momentum (-100 = deplasman baskısı, +100 = ev sahibi baskısı) */
  momentum: number;
  restartSide: 'home' | 'away';
  restartX: number;
  restartY: number;
  setPieceSide: 'home' | 'away' | null;
  setPieceX: number;
  setPieceY: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by);
const shortName = (full?: string) => {
  if (!full) return '';
  const parts = full.split(' ');
  return parts.length > 1 ? `${parts[0][0]}. ${parts[parts.length - 1]}` : full;
};

/** Noktanın (px,py) doğru parçasına (ax,ay)-(bx,by) olan mesafesi (pas yolu / şut yolu kontrolü) */
function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function buildAgents(live: LiveMatch, side: LiveSide, isHome: boolean): Agent2D[] {
  const base = formationPositions(side.formation, side.settings, side.tactic);
  const coords = isHome ? base : base.map(([x, y]): [number, number] => [1 - x, 1 - y]);
  return coords.map(([x, y], idx) => {
    const pid = side.onPitch[idx] ?? side.onPitch[side.onPitch.length - 1] ?? '';
    const p = live.players[pid];
    return {
      idx,
      side: isHome ? 'home' : 'away',
      playerId: pid,
      name: p?.name ?? `Oyuncu ${idx + 1}`,
      pos: p?.pos ?? (idx === 0 ? 'KL' : 'OS'),
      rating: p?.rating ?? 72,
      x,
      y,
      vx: 0,
      vy: 0,
      stunTimer: 0,
    };
  });
}

export function createEngine2D(live: LiveMatch, home: Team): Engine2D {
  const homeAgents = buildAgents(live, live.home, true);
  const awayAgents = buildAgents(live, live.away, false);
  const starter = homeAgents[6] ?? homeAgents[1];
  starter.x = 0.49;
  starter.y = 0.5;
  return {
    homeAgents,
    awayAgents,
    ball: {
      x: 0.5,
      y: 0.5,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      owner: { side: 'home', idx: starter.idx },
      lastTouchSide: 'home',
      lastTouchPlayerId: starter.playerId,
      lastTouchName: starter.name,
      passTargetSide: null,
      passTargetIdx: -1,
      passTargetX: 0.5,
      passTargetY: 0.5,
      passFlightTimer: 0,
      tackleCooldown: 0.6,
      isShot: false,
      shotCheckedGk: false,
      isPenaltyShot: false,
      isOffsidePass: false,
      isClearOffside: false,
      offsideLineX: null,
      targetY: 0.5,
      trail: [],
    },
    mode: 'live',
    modeTimer: 0,
    decisionTimer: 0.22,
    holdTime: 0,
    bannerText: `${home.short} santra ile maça başladı`,
    bannerColor: 'muted',
    playBadge: null,
    goalFlash: null,
    varOverlay: 'none',
    varLineX: null,
    pendingPenaltySide: null,
    pendingGoalSide: null,
    inDangerZone: false,
    homePossTime: 12,
    awayPossTime: 12,
    momentum: 0,
    restartSide: 'home',
    restartX: 0.5,
    restartY: 0.5,
    setPieceSide: null,
    setPieceX: 0.5,
    setPieceY: 0.5,
  };
}

/** Oyuncu değişikliği veya kırmızı kart sonrası ajan listesini canlı kadroyla senkronlar */
export function syncEngineAgents(eng: Engine2D, live: LiveMatch) {
  const syncSide = (agents: Agent2D[], side: LiveSide) => {
    for (let i = 0; i < agents.length; i++) {
      const pid = side.onPitch[i];
      if (!pid) continue;
      if (agents[i].playerId !== pid) {
        const p = live.players[pid];
        if (p) {
          agents[i].playerId = pid;
          agents[i].name = p.name;
          agents[i].pos = p.pos;
          agents[i].rating = p.rating;
        }
      }
    }
  };
  syncSide(eng.homeAgents, live.home);
  syncSide(eng.awayAgents, live.away);
}

function resetPositionsForKickoff(eng: Engine2D, live: LiveMatch, kickoffSide: 'home' | 'away') {
  const hBase = formationPositions(live.home.formation, live.home.settings, live.home.tactic);
  const aBase = formationPositions(live.away.formation, live.away.settings, live.away.tactic).map(([x, y]): [number, number] => [1 - x, 1 - y]);
  for (let i = 0; i < 11; i++) {
    eng.homeAgents[i].x = Math.min(0.47, hBase[i][0]);
    eng.homeAgents[i].y = hBase[i][1];
    eng.homeAgents[i].stunTimer = 0;
    eng.awayAgents[i].x = Math.max(0.53, aBase[i][0]);
    eng.awayAgents[i].y = aBase[i][1];
    eng.awayAgents[i].stunTimer = 0;
  }
  const arr = kickoffSide === 'home' ? eng.homeAgents : eng.awayAgents;
  const idx = Math.min(6, (kickoffSide === 'home' ? live.home.onPitch.length : live.away.onPitch.length) - 1);
  arr[idx].x = kickoffSide === 'home' ? 0.49 : 0.51;
  arr[idx].y = 0.5;
  const b = eng.ball;
  b.x = 0.5;
  b.y = 0.5;
  b.z = 0;
  b.vx = 0;
  b.vy = 0;
  b.vz = 0;
  b.owner = { side: kickoffSide, idx };
  b.lastTouchSide = kickoffSide;
  b.lastTouchPlayerId = arr[idx].playerId;
  b.lastTouchName = arr[idx].name;
  b.prevPasserId = undefined;
  b.prevPasserName = undefined;
  b.passTargetSide = null;
  b.passTargetIdx = -1;
  b.passFlightTimer = 0;
  b.tackleCooldown = 0.7;
  b.isShot = false;
  b.shotCheckedGk = false;
  b.isPenaltyShot = false;
  b.isOffsidePass = false;
  b.isClearOffside = false;
  b.offsideLineX = null;
  b.trail = [];
  eng.holdTime = 0;
  eng.decisionTimer = 0.2;
  eng.goalFlash = null;
  eng.playBadge = null;
  eng.varLineX = null;
  eng.varOverlay = 'none';
}

/** İkinci yarı başlangıcında deplasman santrasını hazırlar */
export function startSecondHalfKickoff(eng: Engine2D, live: LiveMatch, away: Team) {
  resetPositionsForKickoff(eng, live, 'away');
  eng.mode = 'live';
  eng.bannerText = `${away.short} ikinci yarıya santra ile başladı`;
  eng.bannerColor = 'muted';
}

function pushLiveEvent(live: LiveMatch, ev: Omit<MatchEvent, 'minute' | 'extra'>): MatchEvent {
  const t = currentTick(live);
  const full: MatchEvent = { minute: Math.max(1, t.minute), extra: t.extra, ...ev };
  live.events.push(full);
  return full;
}

/**
 * Gerçek zamanlı 2D futbol fizik + yapay zeka adımı (dt saniye, ör. 0.033).
 * Top fiziği, pas/şut seçimi, boşluğa sürme, pres, araya girme, kaleci kurtarışı,
 * direk, VAR ofsayt ve penaltı tamamen 22 canlı ajanın etkileşiminden doğar.
 */
export function stepEngine2D(
  eng: Engine2D,
  live: LiveMatch,
  home: Team,
  away: Team,
  dt: number,
  onGoalScored?: () => void,
): void {
  syncEngineAgents(eng, live);
  const b = eng.ball;
  const hCount = live.home.onPitch.length;
  const aCount = live.away.onPitch.length;

  // Stun ve bekleme sayaçlarını azalt
  for (let i = 0; i < hCount; i++) {
    if (eng.homeAgents[i].stunTimer > 0) eng.homeAgents[i].stunTimer = Math.max(0, eng.homeAgents[i].stunTimer - dt);
  }
  for (let i = 0; i < aCount; i++) {
    if (eng.awayAgents[i].stunTimer > 0) eng.awayAgents[i].stunTimer = Math.max(0, eng.awayAgents[i].stunTimer - dt);
  }
  if (b.tackleCooldown > 0) b.tackleCooldown = Math.max(0, b.tackleCooldown - dt);

  // ---- ÖZEL FAZLAR ----
  if (eng.mode === 'goalCelebrate') {
    eng.modeTimer -= dt;
    b.z = Math.max(0, b.z - dt * 2);
    if (eng.modeTimer <= 0) {
      const nextKickoff = eng.pendingGoalSide === 'home' ? 'away' : 'home';
      resetPositionsForKickoff(eng, live, nextKickoff);
      eng.mode = 'live';
      eng.bannerText = `${nextKickoff === 'home' ? home.short : away.short} santradan oyuna başladı`;
      eng.bannerColor = 'muted';
    }
    return;
  }

  if (eng.mode === 'varOffsideCheck') {
    eng.modeTimer -= dt;
    if (eng.modeTimer <= 0) {
      eng.mode = 'varOffsideCancel';
      eng.modeTimer = 1.15;
      eng.varOverlay = 'cancelled';
      eng.bannerText = `🚫 VAR KARARI: OFSAYT! ${shortName(b.lastTouchName)} golü iptal!`;
      eng.bannerColor = 'red';
      const scoringSide = b.lastTouchSide;
      pushLiveEvent(live, {
        type: 'varOffside',
        teamId: scoringSide === 'home' ? home.id : away.id,
        playerId: b.lastTouchPlayerId,
        playerName: b.lastTouchName,
        assistPlayerId: b.prevPasserId,
        assistPlayerName: b.prevPasserName,
        detail: 'VAR incelemesi: Ofsayt nedeniyle gol iptal!',
      });
    }
    return;
  }

  if (eng.mode === 'varOffsideCancel') {
    eng.modeTimer -= dt;
    if (eng.modeTimer <= 0) {
      const defSide = b.lastTouchSide === 'home' ? 'away' : 'home';
      eng.varOverlay = 'none';
      eng.varLineX = null;
      eng.playBadge = null;
      eng.mode = 'live';
      const gk = defSide === 'home' ? eng.homeAgents[0] : eng.awayAgents[0];
      gk.x = defSide === 'home' ? 0.08 : 0.92;
      gk.y = 0.5;
      b.x = gk.x;
      b.y = 0.5;
      b.z = 0;
      b.vx = 0;
      b.vy = 0;
      b.owner = { side: defSide, idx: 0 };
      b.lastTouchSide = defSide;
      b.lastTouchPlayerId = gk.playerId;
      b.lastTouchName = gk.name;
      b.passTargetSide = null;
      b.tackleCooldown = 0.8;
      b.isShot = false;
      b.shotCheckedGk = false;
      b.isOffsidePass = false;
      eng.holdTime = 0;
      eng.decisionTimer = 0.35;
      eng.bannerText = `${defSide === 'home' ? home.short : away.short} endirekt vuruşla başladı`;
      eng.bannerColor = 'muted';
    }
    return;
  }

  if (eng.mode === 'varPenCheck') {
    eng.modeTimer -= dt;
    if (eng.modeTimer <= 0.6 && eng.varOverlay === 'penCheck') {
      eng.varOverlay = 'penGiven';
      eng.bannerText = `⚪ VAR KARARI: PENALTI!`;
      eng.bannerColor = 'accent';
    }
    if (eng.modeTimer <= 0) {
      eng.varOverlay = 'none';
      eng.mode = 'penaltyRunup';
      eng.modeTimer = 0.7;
    }
    return;
  }

  if (eng.mode === 'penaltyRunup') {
    const pSide = eng.pendingPenaltySide ?? 'home';
    const isH = pSide === 'home';
    const att = isH ? eng.homeAgents : eng.awayAgents;
    const def = isH ? eng.awayAgents : eng.homeAgents;
    const penX = isH ? 0.885 : 0.115;
    const shooterIdx = Math.min(9, (isH ? hCount : aCount) - 1);
    const shooter = att[shooterIdx];

    def[0].x = isH ? 0.968 : 0.032;
    def[0].y = 0.5;
    for (let i = 1; i < 11; i++) {
      if (i !== shooterIdx) {
        att[i].x = isH ? 0.78 : 0.22;
        att[i].y = 0.2 + (i / 11) * 0.6;
      }
      def[i].x = isH ? 0.78 : 0.22;
      def[i].y = 0.2 + ((10 - i) / 11) * 0.6;
    }
    b.x = penX;
    b.y = 0.5;
    b.z = 0;
    b.owner = null;

    eng.modeTimer -= dt;
    shooter.x = isH ? penX - 0.055 * Math.max(0, eng.modeTimer / 0.7) : penX + 0.055 * Math.max(0, eng.modeTimer / 0.7);
    shooter.y = 0.5;

    if (eng.modeTimer <= 0) {
      const cornerY = Math.random() < 0.5 ? 0.43 + Math.random() * 0.03 : 0.54 + Math.random() * 0.03;
      const goalX = isH ? 0.995 : 0.005;
      const dx = goalX - penX;
      const dy = cornerY - 0.5;
      const len = Math.hypot(dx, dy) || 1;
      const speed = 0.82;
      b.vx = (dx / len) * speed;
      b.vy = (dy / len) * speed;
      b.vz = 0.22;
      b.isShot = true;
      b.shotCheckedGk = false;
      b.isPenaltyShot = true;
      b.isOffsidePass = false;
      b.passTargetSide = null;
      b.targetY = cornerY;
      b.lastTouchSide = pSide;
      b.lastTouchPlayerId = shooter.playerId;
      b.lastTouchName = shooter.name;
      b.prevPasserId = undefined;
      b.prevPasserName = undefined;
      if (isH) {
        live.homeShots++;
        live.homeShotsOnTarget++;
        live.homeXg = Math.round((live.homeXg + 0.76) * 100) / 100;
      } else {
        live.awayShots++;
        live.awayShotsOnTarget++;
        live.awayXg = Math.round((live.awayXg + 0.76) * 100) / 100;
      }
      eng.mode = 'live';
      eng.bannerText = `⚡ ${shortName(shooter.name)} penaltıyı kullandı!`;
      eng.bannerColor = 'yellow';
    }
    return;
  }

  // ---- KORNER VURUŞU (GERÇEK 2D CEZA SAHASI KALABALIĞI + ORTA!) ----
  if (eng.mode === 'cornerKick') {
    const cSide = eng.setPieceSide ?? 'home';
    const isH = cSide === 'home';
    const att = isH ? eng.homeAgents : eng.awayAgents;
    const def = isH ? eng.awayAgents : eng.homeAgents;
    const attCnt = isH ? hCount : aCount;
    const defCnt = isH ? aCount : hCount;
    const cornerX = isH ? 0.96 : 0.04;
    const cornerY = eng.setPieceY < 0.5 ? 0.05 : 0.95;
    const chosenCornerId = isH ? live.home.cornerTakerId : live.away.cornerTakerId;
    const foundCornerIdx = chosenCornerId ? att.slice(1, attCnt).findIndex((a) => a.playerId === chosenCornerId) : -1;
    const takerIdx = foundCornerIdx >= 0 ? foundCornerIdx + 1 : Math.min(5, attCnt - 1);
    const taker = att[takerIdx];

    taker.x = cornerX;
    taker.y = cornerY;
    def[0].x = isH ? 0.962 : 0.038;
    def[0].y = 0.5;
    // Gerçekçi korner yerleşimi: ön direk, penaltı noktası, arka direk, ceza yayı + orta sahada kontra nöbeti
    const attSlots: [number, number][] = [
      [isH ? 0.915 : 0.085, 0.36], // Ön direk
      [isH ? 0.885 : 0.115, 0.50], // Penaltı noktası
      [isH ? 0.915 : 0.085, 0.64], // Arka direk
      [isH ? 0.855 : 0.145, 0.42], // 6 pas dış sol
      [isH ? 0.855 : 0.145, 0.58], // 6 pas dış sağ
      [isH ? 0.79 : 0.21, 0.50],   // Ceza yayı (dönen top)
      [isH ? 0.77 : 0.23, 0.26],   // Kısa pas / kanat desteği
      [isH ? 0.56 : 0.44, 0.36],   // Orta saha kontra emniyeti 1
      [isH ? 0.54 : 0.46, 0.64],   // Orta saha kontra emniyeti 2
    ];
    let slotIdx = 0;
    for (let i = 1; i < attCnt; i++) {
      if (i === takerIdx) continue;
      const [sx, sy] = attSlots[slotIdx % attSlots.length];
      att[i].x = sx;
      att[i].y = sy;
      slotIdx++;
    }
    const defSlots: [number, number][] = [
      [isH ? 0.94 : 0.06, 0.38],   // Ön direk adamı
      [isH ? 0.94 : 0.06, 0.62],   // Arka direk adamı
      [isH ? 0.91 : 0.09, 0.46],   // Altıpas stoper 1
      [isH ? 0.91 : 0.09, 0.55],   // Altıpas stoper 2
      [isH ? 0.875 : 0.125, 0.34], // Bölge savunması sol
      [isH ? 0.875 : 0.125, 0.50], // Penaltı noktası markajı
      [isH ? 0.875 : 0.125, 0.66], // Bölge savunması sağ
      [isH ? 0.81 : 0.19, 0.46],   // Ceza yayı kapatma
      [isH ? 0.79 : 0.21, 0.62],   // Dönen top
      [isH ? 0.58 : 0.42, 0.50],   // İleride kontra forveti
    ];
    for (let i = 1; i < defCnt; i++) {
      const [dx, dy] = defSlots[(i - 1) % defSlots.length];
      def[i].x = dx;
      def[i].y = dy;
    }
    b.x = cornerX;
    b.y = cornerY;
    b.z = 0;
    b.owner = null;

    eng.modeTimer -= dt;
    if (eng.modeTimer <= 0) {
      const targetIdx = Math.min(9, attCnt - 1);
      const target = att[targetIdx];
      const tx = clamp(target.x + (isH ? 0.02 : -0.02), 0.08, 0.92);
      const ty = clamp(0.42 + Math.random() * 0.16, 0.35, 0.65);
      const dx = tx - cornerX;
      const dy = ty - cornerY;
      const d = Math.hypot(dx, dy) || 1;
      const speed = 0.72;
      b.vx = (dx / d) * speed;
      b.vy = (dy / d) * speed;
      b.vz = 0.54;
      b.isShot = false;
      b.shotCheckedGk = false;
      b.isPenaltyShot = false;
      b.isOffsidePass = false; // Kornerde ofsayt olmaz!
      b.passTargetSide = cSide;
      b.passTargetIdx = targetIdx;
      b.passTargetX = tx;
      b.passTargetY = ty;
      b.passFlightTimer = 0;
      b.lastTouchSide = cSide;
      b.lastTouchPlayerId = taker.playerId;
      b.lastTouchName = taker.name;
      eng.mode = 'live';
      if (isH) live.homeCorners++;
      else live.awayCorners++;
      eng.playBadge = 'KORNER';
      eng.bannerText = `🚩 ${shortName(taker.name)} köşe vuruşunu ceza sahasına ortaladı!`;
      eng.bannerColor = 'yellow';
    }
    return;
  }

  // ---- DİREKT FRİKİK (3 KİŞİLİK BARAJ + KÖŞEYE PLASE ŞUT!) ----
  if (eng.mode === 'freeKick') {
    const fSide = eng.setPieceSide ?? 'home';
    const isH = fSide === 'home';
    const att = isH ? eng.homeAgents : eng.awayAgents;
    const def = isH ? eng.awayAgents : eng.homeAgents;
    const attCnt = isH ? hCount : aCount;
    const defCnt = isH ? aCount : hCount;
    const fkX = eng.setPieceX;
    const fkY = eng.setPieceY;
    const chosenFkId = isH ? live.home.freeKickTakerId : live.away.freeKickTakerId;
    const foundFkIdx = chosenFkId ? att.slice(1, attCnt).findIndex((a) => a.playerId === chosenFkId) : -1;
    const takerIdx = foundFkIdx >= 0 ? foundFkIdx + 1 : Math.min(8, attCnt - 1);
    const taker = att[takerIdx];
    const goalX = isH ? 0.99 : 0.01;

    // 3 kişilik savunma barajı top ile kale arasına dizilir
    const wx = fkX + (goalX - fkX) * 0.35;
    const wy = fkY + (0.5 - fkY) * 0.35;
    for (let k = 0; k < 3 && k + 1 < defCnt; k++) {
      def[k + 1].x = wx;
      def[k + 1].y = clamp(wy + (k - 1) * 0.032, 0.14, 0.86);
    }
    def[0].x = isH ? 0.966 : 0.034;
    def[0].y = fkY < 0.5 ? 0.54 : 0.46;

    b.x = fkX;
    b.y = fkY;
    b.z = 0;
    b.owner = null;

    eng.modeTimer -= dt;
    taker.x = isH ? fkX - 0.045 * Math.max(0, eng.modeTimer / 0.85) : fkX + 0.045 * Math.max(0, eng.modeTimer / 0.85);
    taker.y = fkY;

    if (eng.modeTimer <= 0) {
      const accuracy = clamp(0.56 + (taker.rating - 72) * 0.008, 0.45, 0.76);
      const onTarget = Math.random() < accuracy;
      const aimY = onTarget
        ? fkY < 0.5
          ? 0.428 + Math.random() * 0.025
          : 0.545 + Math.random() * 0.025
        : fkY < 0.5
          ? 0.34
          : 0.66;
      const dx = goalX - fkX;
      const dy = aimY - fkY;
      const d = Math.hypot(dx, dy) || 1;
      const speed = 0.82;
      b.vx = (dx / d) * speed;
      b.vy = (dy / d) * speed;
      b.vz = 0.44;
      b.isShot = true;
      b.shotCheckedGk = false;
      b.isPenaltyShot = false;
      b.isOffsidePass = false;
      b.passTargetSide = null;
      b.targetY = aimY;
      b.lastTouchSide = fSide;
      b.lastTouchPlayerId = taker.playerId;
      b.lastTouchName = taker.name;
      b.prevPasserId = undefined;
      b.prevPasserName = undefined;
      if (isH) {
        live.homeShots++;
        if (onTarget) live.homeShotsOnTarget++;
        live.homeXg = Math.round((live.homeXg + 0.14) * 100) / 100;
      } else {
        live.awayShots++;
        if (onTarget) live.awayShotsOnTarget++;
        live.awayXg = Math.round((live.awayXg + 0.14) * 100) / 100;
      }
      eng.mode = 'live';
      eng.playBadge = 'FRİKİK!';
      eng.bannerText = `🎯 ${shortName(taker.name)} barajın üstünden kaleye gönderdi!`;
      eng.bannerColor = 'yellow';
    }
    return;
  }

  if (eng.mode === 'restart') {
    eng.modeTimer -= dt;
    if (eng.modeTimer <= 0) {
      const rSide = eng.restartSide;
      const arr = rSide === 'home' ? eng.homeAgents : eng.awayAgents;
      const isGkRestart = eng.restartX < 0.14 || eng.restartX > 0.86;
      const idx = isGkRestart ? 0 : Math.min(5, (rSide === 'home' ? hCount : aCount) - 1);
      arr[idx].x = eng.restartX;
      arr[idx].y = eng.restartY;
      b.x = eng.restartX;
      b.y = eng.restartY;
      b.z = 0;
      b.vx = 0;
      b.vy = 0;
      b.vz = 0;
      b.owner = { side: rSide, idx };
      b.lastTouchSide = rSide;
      b.lastTouchPlayerId = arr[idx].playerId;
      b.lastTouchName = arr[idx].name;
      b.prevPasserId = undefined;
      b.prevPasserName = undefined;
      b.passTargetSide = null;
      b.tackleCooldown = 0.75;
      b.isShot = false;
      b.shotCheckedGk = false;
      b.isPenaltyShot = false;
      b.isOffsidePass = false;
      eng.holdTime = 0;
      eng.decisionTimer = 0.28;
      eng.playBadge = null;
      eng.mode = 'live';
    }
    return;
  }

  // ---- NORMAL CANLI FİZİK & YAPAY ZEKA ----
  const hSet = normalizeTacticSettings(live.home.settings);
  const aSet = normalizeTacticSettings(live.away.settings);
  const hBase = formationPositions(live.home.formation, hSet, live.home.tactic);
  const aBase = formationPositions(live.away.formation, aSet, live.away.tactic).map(([x, y]): [number, number] => [1 - x, 1 - y]);

  eng.inDangerZone = b.isShot || b.x > 0.72 || b.x < 0.28;

  // Topla oynama sayacı: yerden kontrollü oyunda (uzun havadan uzaklaştırmalar sayılmaz) + taktik/bölge ağırlığı
  if (eng.mode === 'live' && !b.isShot && (b.owner != null || b.vz < 0.15)) {
    const possSide = b.lastTouchSide;
    const possTac = possSide === 'home' ? live.home.tactic : live.away.tactic;
    const inOppZone = (possSide === 'home' && b.x > 0.52) || (possSide === 'away' && b.x < 0.48);
    const styleW =
      possTac === 'tikitaka'
        ? 1.48
        : possTac === 'totalfutbol'
          ? 1.28
          : possTac === 'catenaccio'
            ? 0.58
            : possTac === 'counter'
              ? 0.78
              : 1.0;
    const zoneW = inOppZone ? 1.15 : 0.88;
    if (possSide === 'home') {
      eng.homePossTime += dt * styleW * zoneW;
      live.homePossTicks = Math.max(1, Math.round(eng.homePossTime * 10));
    } else {
      eng.awayPossTime += dt * styleW * zoneW;
      live.awayPossTicks = Math.max(1, Math.round(eng.awayPossTime * 10));
    }
  }
  const territorySignal = (b.x - 0.5) * 160; // -80..+80
  const possSignal = b.lastTouchSide === 'home' ? 28 : -28;
  const shotSignal = b.isShot ? (b.lastTouchSide === 'home' ? 35 : -35) : 0;
  const targetMom = clamp(territorySignal + possSignal + shotSignal, -100, 100);
  eng.momentum = clamp(eng.momentum + (targetMom - eng.momentum) * Math.min(1, dt * 1.15), -100, 100);

  // ---- 1) TOP HAREKETİ ----
  if (b.owner) {
    eng.holdTime += dt;
    const isH = b.owner.side === 'home';
    const arr = isH ? eng.homeAgents : eng.awayAgents;
    const carrier = arr[b.owner.idx];
    const dir = isH ? 1 : -1;
    const side = isH ? live.home : live.away;
    const oppSide = isH ? live.away : live.home;
    const oppArr = isH ? eng.awayAgents : eng.homeAgents;
    const oppCount = isH ? aCount : hCount;
    const mySet = isH ? hSet : aSet;
    const oppSet = isH ? aSet : hSet;

    // Kaleci topu tutuyorsa ileri sürmez, hızla oyun kurar (FM mantığı: yorgun oyuncu 65% altında yavaşlar!)
    if (carrier.idx > 0) {
      const baseDrib =
        side.tactic === 'counter'
          ? 0.255
          : side.tactic === 'gegenpress' || side.tactic === 'totalfutbol'
            ? 0.235
            : side.tactic === 'tikitaka'
              ? 0.185
              : mySet.tempo === 'high'
                ? 0.24
                : mySet.tempo === 'low'
                  ? 0.18
                  : 0.205;
      const ratingFactor = 0.92 + (carrier.rating - 70) * 0.009;
      const stam = liveStamina(live, side, carrier.playerId);
      const stamFactor = stam >= 65 ? 1 : clamp(0.8 + ((stam - 30) / 35) * 0.2, 0.78, 1);
      const dribSpd = baseDrib * clamp(ratingFactor, 0.84, 1.18) * stamFactor;

      // Hedef yön: kaleye doğru (kanat oyuncusuysa çizgiye inip sıfırdan çevirir, merkezde boşluğa kırar)
      const isWinger = carrier.y < 0.26 || carrier.y > 0.74;
      const nearBox = isH ? carrier.x > 0.76 : carrier.x < 0.24;
      const desiredY =
        nearBox
          ? isWinger && (mySet.attackFocus === 'wings' || mySet.width === 'wide')
            ? carrier.y < 0.5
              ? 0.18
              : 0.82
            : 0.5
          : isWinger && (mySet.attackFocus === 'wings' || mySet.width === 'wide')
            ? carrier.y < 0.5
              ? 0.12
              : 0.88
            : clamp(carrier.y + (0.5 - carrier.y) * 0.22, 0.12, 0.88);
      let vx = dir * 1.12;
      let vy = (desiredY - carrier.y) * 1.5;

      // Yakındaki rakiplerden aktif çalım / boş koridora kaçınma
      for (let i = 1; i < oppCount; i++) {
        const opp = oppArr[i];
        const dx = carrier.x - opp.x;
        const dy = carrier.y - opp.y;
        const d = Math.hypot(dx, dy);
        if (d < 0.11 && d > 0.001) {
          const push = ((0.11 - d) / 0.11) * 1.38;
          vx += (dx / d) * push * 0.32;
          vy += (dy / d) * push * 1.42;
        }
      }
      const vLen = Math.hypot(vx, vy) || 1;
      carrier.vx = (vx / vLen) * dribSpd;
      carrier.vy = (vy / vLen) * dribSpd;
      carrier.x = clamp(carrier.x + carrier.vx * dt, 0.05, 0.95);
      carrier.y = clamp(carrier.y + carrier.vy * dt, 0.06, 0.94);
    }

    b.x = clamp(carrier.x + dir * 0.013, 0.03, 0.97);
    b.y = carrier.y;
    b.z = 0;

    // Yakın rakip müdahalesi (hız-bağımsız oran + cooldown + stun -> SIFIR KİLİTLENME!)
    const inOppBoxNow =
      (dir > 0 && carrier.x > 0.8 && carrier.y > 0.22 && carrier.y < 0.78) ||
      (dir < 0 && carrier.x < 0.2 && carrier.y > 0.22 && carrier.y < 0.78);
    const effCooldown = inOppBoxNow ? b.tackleCooldown - 0.45 : b.tackleCooldown;
    if (carrier.idx > 0 && effCooldown <= 0) {
      for (let i = 1; i < oppCount; i++) {
        const opp = oppArr[i];
        if (opp.stunTimer > 0) continue;
        const d = dist(opp.x, opp.y, carrier.x, carrier.y);
        const stealRadius = oppSide.tactic === 'gegenpress' || oppSet.pressing === 'high' ? 0.052 : 0.042;
        if (d < stealRadius) {
          const ratingDiff = opp.rating - carrier.rating;
          const deepBoxBonus = inOppBoxNow && (oppSet.line === 'deep' || oppSide.tactic === 'catenaccio') ? 1.8 : 0;
          const gegenPressBonus =
            (oppSide.tactic === 'gegenpress' || oppSet.pressing === 'high') &&
            ((opp.side === 'home' && opp.x > 0.44) || (opp.side === 'away' && opp.x < 0.56))
              ? 2.2
              : 0;
          // Tiki-Taka ve Total Futbol yakın top kontrolüyle topu çok iyi saklar
          const retentionResist =
            !inOppBoxNow && (side.tactic === 'tikitaka' || side.tactic === 'totalfutbol')
              ? -1.15
              : side.tactic === 'catenaccio'
                ? 0.9
                : 0;
          const tackleRate =
            2.25 +
            deepBoxBonus +
            gegenPressBonus +
            retentionResist +
            (oppSet.tackling === 'aggressive' ? 1.05 : oppSet.tackling === 'cautious' ? -0.5 : 0) +
            (oppSet.pressing === 'high' ? 0.85 : oppSet.pressing === 'low' ? -0.45 : 0) +
            ratingDiff * 0.055;
          const stealProb = clamp(tackleRate * dt, 0.01, 0.34);

          if (Math.random() < stealProb) {
            const penChance = oppSet.tackling === 'aggressive' ? 0.24 : 0.14;
            if (inOppBoxNow && Math.random() < penChance) {
              eng.pendingPenaltySide = b.owner.side;
              const useVar = Math.random() < 0.48;
              eng.playBadge = useVar ? 'VAR · PENALTI' : 'PENALTI';
              if (useVar) {
                eng.mode = 'varPenCheck';
                eng.modeTimer = 1.25;
                eng.varOverlay = 'penCheck';
                eng.bannerText = '📺 Ceza sahasında müdahale! Hakem VAR monitöründe...';
                eng.bannerColor = 'blue';
              } else {
                eng.mode = 'penaltyRunup';
                eng.modeTimer = 0.75;
                eng.bannerText = `⚪ PENALTI! ${isH ? home.short : away.short} penaltı kazandı!`;
                eng.bannerColor = 'accent';
              }
              return;
            }

            // Ceza sahası hemen dışında tehlikeli faul -> DİREKT FRİKİK (+ sert faulde sarı kart!)
            const inFkZone =
              !inOppBoxNow &&
              ((dir > 0 && carrier.x > 0.65 && carrier.x <= 0.82 && carrier.y > 0.16 && carrier.y < 0.84) ||
                (dir < 0 && carrier.x < 0.35 && carrier.x >= 0.18 && carrier.y > 0.16 && carrier.y < 0.84));
            const fkChance = oppSet.tackling === 'aggressive' ? 0.36 : 0.24;
            if (inFkZone && Math.random() < fkChance) {
              eng.setPieceSide = b.owner.side;
              eng.setPieceX = carrier.x;
              eng.setPieceY = carrier.y;
              eng.mode = 'freeKick';
              eng.modeTimer = 0.85;
              eng.playBadge = 'FRİKİK';
              eng.bannerText = `🎯 Tehlikeli noktadan frikik! ${isH ? home.short : away.short} baraj kurduruyor...`;
              eng.bannerColor = 'yellow';
              if (Math.random() < 0.35 && !oppSide.yellowed.includes(opp.playerId)) {
                oppSide.yellowed.push(opp.playerId);
                pushLiveEvent(live, {
                  type: 'yellow',
                  teamId: oppSide.teamId,
                  playerId: opp.playerId,
                  playerName: opp.name,
                });
              }
              return;
            }

            // Temiz top kapma + fiziksel ayrılma + kaybedene kısa stun!
            carrier.stunTimer = 0.85;
            const sepDir = opp.side === 'home' ? 1 : -1;
            opp.x = clamp(opp.x + sepDir * 0.024, 0.06, 0.94);
            carrier.x = clamp(carrier.x - sepDir * 0.02, 0.06, 0.94);

            const nextSide = opp.side;
            const highSteal = (nextSide === 'home' && opp.x > 0.5) || (nextSide === 'away' && opp.x < 0.5);
            b.owner = { side: nextSide, idx: opp.idx };
            b.lastTouchSide = nextSide;
            b.lastTouchPlayerId = opp.playerId;
            b.lastTouchName = opp.name;
            b.prevPasserId = undefined;
            b.prevPasserName = undefined;
            b.passTargetSide = null;
            b.tackleCooldown = 0.65;
            b.isShot = false;
            b.shotCheckedGk = false;
            eng.holdTime = 0;
            eng.decisionTimer = 0.16;
            eng.playBadge = highSteal ? (oppSet.pressing === 'high' ? 'ŞOK PRES!' : 'TOP KAPMA') : null;
            eng.bannerText = highSteal
              ? `🔥 ${shortName(opp.name)} tehlikeli bölgede topu kaptı!`
              : `${nextSide === 'home' ? home.short : away.short} topu kazandı`;
            eng.bannerColor = highSteal ? 'yellow' : 'muted';
            break;
          } else {
            opp.stunTimer = 0.5;
          }
        }
      }
    }

    // Top taşıyanın şut / pas / sürme kararı
    eng.decisionTimer -= dt;
    if (b.owner && eng.decisionTimer <= 0) {
      const baseCd =
        side.tactic === 'counter' || side.tactic === 'catenaccio'
          ? 0.14
          : side.tactic === 'tikitaka'
            ? 0.34 // Sabırlı pas dolaşımı (topu ayağında ve orta sahada tutar)
            : mySet.tempo === 'high'
              ? 0.17
              : mySet.tempo === 'low'
                ? 0.27
                : 0.22;
      eng.decisionTimer = baseCd + Math.random() * 0.09;
      decideOnBall(eng, live, home, away, carrier, side, oppSide, mySet, oppSet);
    }
  } else {
    // ---- SERBEST TOP FİZİĞİ (PAS VEYA ŞUT HAVADA) ----
    b.passFlightTimer += dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.z > 0 || b.vz > 0) {
      b.z = Math.max(0, b.z + b.vz * dt);
      b.vz -= 1.9 * dt;
      if (b.z === 0) b.vz = 0;
    }
    // Sürekli üstel sürtünme (dt bağımsız — paslar yarı yolda ölmez!)
    const drag = b.isShot ? 0.22 : b.z > 0.04 ? 0.42 : 0.95;
    const damp = Math.exp(-drag * dt);
    b.vx *= damp;
    b.vy *= damp;

    // 1) Kale çizgisi kontrolü
    if (b.x >= 0.985 || b.x <= 0.015) {
      const attSide: 'home' | 'away' = b.x >= 0.985 ? 'home' : 'away';
      const defSide: 'home' | 'away' = attSide === 'home' ? 'away' : 'home';
      const inMouth = b.y >= 0.415 && b.y <= 0.585;
      const hitPost = inMouth && (b.y < 0.425 || b.y > 0.575);

      if (b.isShot && hitPost) {
        const wasPen = b.isPenaltyShot;
        b.x = attSide === 'home' ? 0.968 : 0.032;
        b.vx = -b.vx * 0.45;
        b.vy = b.y < 0.5 ? -0.18 : 0.18;
        b.isShot = false;
        b.shotCheckedGk = false;
        b.isPenaltyShot = false;
        b.passTargetSide = null;
        eng.bannerText = `🥅 DİREK! ${shortName(b.lastTouchName)}'in şutu direkten döndü!`;
        eng.bannerColor = 'yellow';
        pushLiveEvent(live, {
          type: 'miss',
          teamId: attSide === 'home' ? home.id : away.id,
          playerId: b.lastTouchPlayerId,
          playerName: b.lastTouchName,
          assistPlayerId: b.prevPasserId,
          assistPlayerName: b.prevPasserName,
          detail: wasPen ? 'PENALTI KAÇTI! Top direkten döndü!' : 'Top direkten döndü!',
          penalty: wasPen || undefined,
        });
      } else if (b.isShot && inMouth && b.lastTouchSide === attSide) {
        if (b.isOffsidePass && !b.isPenaltyShot) {
          eng.mode = 'varOffsideCheck';
          eng.modeTimer = 1.15;
          eng.varOverlay = 'checking';
          eng.varLineX = b.offsideLineX ?? (attSide === 'home' ? 0.82 : 0.18);
          eng.bannerText = `⚽ Top ağlarda (${shortName(b.lastTouchName)}) — 📺 VAR Ofsayt kontrolü!`;
          eng.bannerColor = 'blue';
          b.vx = 0;
          b.vy = 0;
        } else {
          if (attSide === 'home') live.homeGoals++;
          else live.awayGoals++;
          const assistId =
            !b.isPenaltyShot && b.prevPasserId && b.prevPasserId !== b.lastTouchPlayerId
              ? b.prevPasserId
              : undefined;
          pushLiveEvent(live, {
            type: 'goal',
            teamId: attSide === 'home' ? home.id : away.id,
            playerId: b.lastTouchPlayerId,
            playerName: b.lastTouchName,
            assistPlayerId: assistId,
            assistPlayerName: assistId ? b.prevPasserName : undefined,
            penalty: b.isPenaltyShot || undefined,
          });
          eng.goalFlash = attSide;
          eng.pendingGoalSide = attSide;
          eng.mode = 'goalCelebrate';
          eng.modeTimer = 1.55;
          eng.bannerText = `⚽ GOOOOL! ${b.lastTouchName}${b.isPenaltyShot ? ' (P)' : ''}${assistId ? ` (Asist: ${b.prevPasserName})` : ''}`;
          eng.bannerColor = 'accent';
          b.vx = 0;
          b.vy = 0;
          onGoalScored?.();
        }
        return;
      } else {
        if (b.isShot && b.lastTouchSide === attSide) {
          eng.bannerText = `🥅 ${shortName(b.lastTouchName)} az farkla auta gönderdi!`;
          eng.bannerColor = 'muted';
          pushLiveEvent(live, {
            type: 'miss',
            teamId: attSide === 'home' ? home.id : away.id,
            playerId: b.lastTouchPlayerId,
            playerName: b.lastTouchName,
            assistPlayerId: b.prevPasserId,
            assistPlayerName: b.prevPasserName,
            detail: 'Net fırsat az farkla auta gitti!',
            penalty: b.isPenaltyShot || undefined,
          });
        }
        // Savunmadan veya kaleciden sekip kornere çıkma (~%24)
        if (b.isShot && !b.isPenaltyShot && Math.random() < 0.24) {
          eng.setPieceSide = attSide;
          eng.setPieceX = attSide === 'home' ? 0.96 : 0.04;
          eng.setPieceY = b.y < 0.5 ? 0.05 : 0.95;
          eng.mode = 'cornerKick';
          eng.modeTimer = 0.8;
          eng.playBadge = 'KORNER';
          eng.bannerText = `🚩 Savunmadan seken top kornere çıktı!`;
          eng.bannerColor = 'yellow';
          b.isShot = false;
          b.shotCheckedGk = false;
          b.passTargetSide = null;
          return;
        }
        eng.mode = 'restart';
        eng.modeTimer = 0.4;
        eng.restartSide = defSide;
        eng.restartX = defSide === 'home' ? 0.08 : 0.92;
        eng.restartY = 0.5;
        b.isShot = false;
        b.shotCheckedGk = false;
        b.isPenaltyShot = false;
        b.passTargetSide = null;
        return;
      }
    }

    // Taç çizgisi kontrolü
    if (b.y < 0.02 || b.y > 0.98) {
      const nextSide = b.lastTouchSide === 'home' ? 'away' : 'home';
      eng.mode = 'restart';
      eng.modeTimer = 0.3;
      eng.restartSide = nextSide;
      eng.restartX = clamp(b.x, 0.14, 0.86);
      eng.restartY = b.y < 0.5 ? 0.06 : 0.94;
      b.isShot = false;
      b.shotCheckedGk = false;
      b.passTargetSide = null;
      return;
    }

    // 2) Kaleci kurtarışı (ŞUT BAŞINA SADECE 1 KEZ KONTROL EDİLİR!)
    if (b.isShot && !b.shotCheckedGk) {
      const defSide: 'home' | 'away' = b.lastTouchSide === 'home' ? 'away' : 'home';
      const gk = defSide === 'home' ? eng.homeAgents[0] : eng.awayAgents[0];
      const nearGoalX = defSide === 'home' ? b.x < 0.1 : b.x > 0.9;
      if (nearGoalX) {
        b.shotCheckedGk = true;
        const dGk = dist(gk.x, gk.y, b.x, b.y);
        const inMouth = b.targetY >= 0.415 && b.targetY <= 0.585;
        if (inMouth && dGk < 0.11) {
          const shooterRtg = live.players[b.lastTouchPlayerId]?.rating ?? 74;
          const reachPenalty = Math.max(0, (dGk - 0.04) * 2.0);
          const saveProb = clamp(
            (b.isPenaltyShot ? 0.22 : 0.67) + (gk.rating - shooterRtg) * 0.007 - reachPenalty,
            0.28,
            0.85,
          );
          if (Math.random() < saveProb) {
            const attSide = b.lastTouchSide;
            const wasPen = b.isPenaltyShot;
            pushLiveEvent(live, {
              type: 'miss',
              teamId: attSide === 'home' ? home.id : away.id,
              playerId: b.lastTouchPlayerId,
              playerName: b.lastTouchName,
              assistPlayerId: b.prevPasserId,
              assistPlayerName: b.prevPasserName,
              detail: wasPen ? 'PENALTI KAÇTI! Kaleci köşeyi bildi ve kurtardı!' : 'Kaleci müthiş uzanıp çeldi!',
              penalty: wasPen || undefined,
            });
            eng.bannerText = wasPen
              ? `🧤 PENALTI KURTARILDI! ${shortName(gk.name)} izin vermedi!`
              : `🧤 ${shortName(gk.name)} şutu parmak ucuyla çıkardı!`;
            eng.bannerColor = wasPen ? 'red' : 'blue';
            b.isShot = false;
            b.isPenaltyShot = false;
            b.passTargetSide = null;

            // %24 ihtimalle kornere çelme, %20 seken top (rebound), %56 kaleci kontrolü
            const saveRoll = Math.random();
            if (!wasPen && saveRoll < 0.24) {
              eng.setPieceSide = attSide;
              eng.setPieceX = attSide === 'home' ? 0.96 : 0.04;
              eng.setPieceY = b.y < 0.5 ? 0.05 : 0.95;
              eng.mode = 'cornerKick';
              eng.modeTimer = 0.8;
              eng.playBadge = 'KORNER';
              eng.bannerText = `🚩 ${shortName(gk.name)} kornere çeldi! ${attSide === 'home' ? home.short : away.short} köşe vuruşu kullanacak`;
              eng.bannerColor = 'yellow';
            } else if (!wasPen && saveRoll < 0.44) {
              const outDir = defSide === 'home' ? 1 : -1;
              b.vx = outDir * 0.28;
              b.vy = (Math.random() - 0.5) * 0.34;
              b.z = 0.08;
              b.lastTouchSide = defSide;
              b.lastTouchPlayerId = gk.playerId;
              b.lastTouchName = gk.name;
            } else {
              b.owner = { side: defSide, idx: 0 };
              b.lastTouchSide = defSide;
              b.lastTouchPlayerId = gk.playerId;
              b.lastTouchName = gk.name;
              b.vx = 0;
              b.vy = 0;
              b.tackleCooldown = 0.7;
              eng.holdTime = 0;
              eng.decisionTimer = 0.4;
              eng.playBadge = null;
            }
            eng.playBadge = null;
          }
        }
      }
    }

    // 3) Pas Yakalama (Önce hedef takım arkadaşı, sonra araya giren rakip!)
    if (!b.owner && !b.isShot && b.z < 0.38) {
      // A) Önce hedef takım arkadaşını kontrol et (pas temiz ulaşsın)
      if (b.passTargetSide !== null && b.passTargetIdx >= 0) {
        const tArr = b.passTargetSide === 'home' ? eng.homeAgents : eng.awayAgents;
        const target = tArr[b.passTargetIdx];
        if (target && dist(target.x, target.y, b.x, b.y) < 0.042) {
          b.owner = { side: target.side, idx: target.idx };
          b.prevPasserId = b.lastTouchPlayerId;
          b.prevPasserName = b.lastTouchName;
          b.lastTouchSide = target.side;
          b.lastTouchPlayerId = target.playerId;
          b.lastTouchName = target.name;
          b.passTargetSide = null;
          b.vx = 0;
          b.vy = 0;
          b.vz = 0;
          b.tackleCooldown = 0.28;
          eng.holdTime = 0;
          // Ceza sahası içinde pası aldıysa hemen tek vuruş / hızlı karar!
          const inBox = (target.side === 'home' && target.x > 0.76) || (target.side === 'away' && target.x < 0.24);
          eng.decisionTimer = inBox ? 0.06 : 0.12;
        }
      }

      // B) Araya girme / serbest top kapma (diğer oyuncular)
      if (!b.owner && b.passFlightTimer > 0.11) {
        const oppSide: 'home' | 'away' = b.lastTouchSide === 'home' ? 'away' : 'home';
        const oppAgents = (oppSide === 'home' ? eng.homeAgents : eng.awayAgents).slice(
          0,
          oppSide === 'home' ? hCount : aCount,
        );
        const sameAgents = (b.lastTouchSide === 'home' ? eng.homeAgents : eng.awayAgents).slice(
          0,
          b.lastTouchSide === 'home' ? hCount : aCount,
        );
        const passerSet = b.lastTouchSide === 'home' ? hSet : aSet;
        const passerTac = b.lastTouchSide === 'home' ? live.home.tactic : live.away.tactic;

        // Rakip pas kesme (Gegenpress önde pas yollarını keser; Tiki-Taka kısa pasta çok yüksek isabetli!)
        const oppSetDef = oppSide === 'home' ? hSet : aSet;
        const oppTacDef = oppSide === 'home' ? live.home.tactic : live.away.tactic;
        const inDefHalf = (oppSide === 'home' && b.x < 0.46) || (oppSide === 'away' && b.x > 0.54);
        const inHighPressZone = (oppSide === 'home' && b.x > 0.54) || (oppSide === 'away' && b.x < 0.46);
        for (const opp of oppAgents) {
          if (opp.stunTimer > 0) continue;
          if (dist(opp.x, opp.y, b.x, b.y) < 0.032) {
            const passerRtg = live.players[b.lastTouchPlayerId]?.rating ?? 72;
            const styleMod =
              passerTac === 'catenaccio'
                ? 0.28
                : passerSet.passing === 'direct' || passerTac === 'counter'
                  ? 0.2
                  : passerSet.passing === 'short' || passerTac === 'tikitaka'
                    ? -0.22
                    : passerTac === 'totalfutbol'
                      ? -0.14
                      : 0;
            const lowBlockMod = inDefHalf && (oppSetDef.line === 'deep' || oppTacDef === 'catenaccio') ? 0.16 : 0;
            const highPressMod =
              inHighPressZone && (oppTacDef === 'gegenpress' || oppSetDef.pressing === 'high') ? 0.22 : 0;
            const intProb = clamp(0.36 + styleMod + lowBlockMod + highPressMod + (opp.rating - passerRtg) * 0.011, 0.1, 0.86);
            if (Math.random() < intProb) {
              const highInt = (opp.side === 'home' && opp.x > 0.52) || (opp.side === 'away' && opp.x < 0.48);
              b.owner = { side: opp.side, idx: opp.idx };
              b.prevPasserId = undefined;
              b.prevPasserName = undefined;
              b.isOffsidePass = false;
              b.isClearOffside = false;
              b.passTargetSide = null;
              b.lastTouchSide = opp.side;
              b.lastTouchPlayerId = opp.playerId;
              b.lastTouchName = opp.name;
              b.vx = 0;
              b.vy = 0;
              b.vz = 0;
              b.tackleCooldown = 0.65;
              eng.holdTime = 0;
              eng.decisionTimer = 0.2;
              eng.playBadge = highInt
                ? oppTacDef === 'gegenpress' || oppSetDef.pressing === 'high'
                  ? 'ŞOK PRES!'
                  : 'PAS HATASI!'
                : null;
              eng.bannerText = highInt
                ? `🔥 ${shortName(opp.name)} önde baskıyla pası kesti!`
                : `${opp.side === 'home' ? home.short : away.short} pası kesti`;
              eng.bannerColor = highInt ? 'yellow' : 'muted';
              break;
            } else {
              opp.stunTimer = 0.35;
            }
          }
        }

        // Takım arkadaşı yakalama
        if (!b.owner) {
          for (const mate of sameAgents) {
            if (mate.playerId === b.lastTouchPlayerId && b.passFlightTimer < 0.35) continue;
            if (dist(mate.x, mate.y, b.x, b.y) < 0.032) {
              // Bariz ofsayt pasında yan hakem anında bayrağı kaldırır ve oyun rakip serbest vuruşla başlar!
              if (b.isClearOffside && mate.playerId !== b.lastTouchPlayerId) {
                const defSide: 'home' | 'away' = mate.side === 'home' ? 'away' : 'home';
                eng.mode = 'restart';
                eng.modeTimer = 0.85;
                eng.restartSide = defSide;
                eng.restartX = clamp(b.x, 0.14, 0.86);
                eng.restartY = clamp(b.y, 0.14, 0.86);
                eng.varLineX = b.offsideLineX ?? b.x;
                eng.playBadge = 'OFSAYT!';
                eng.bannerText = `🚩 OFSAYT! ${shortName(mate.name)} ofsayt pozisyonunda yakalandı`;
                eng.bannerColor = 'yellow';
                b.owner = null;
                b.vx = 0;
                b.vy = 0;
                b.vz = 0;
                b.isOffsidePass = false;
                b.isClearOffside = false;
                b.passTargetSide = null;
                break;
              }
              b.owner = { side: mate.side, idx: mate.idx };
              if (mate.playerId !== b.lastTouchPlayerId) {
                b.prevPasserId = b.lastTouchPlayerId;
                b.prevPasserName = b.lastTouchName;
              }
              b.lastTouchSide = mate.side;
              b.lastTouchPlayerId = mate.playerId;
              b.lastTouchName = mate.name;
              b.passTargetSide = null;
              b.vx = 0;
              b.vy = 0;
              b.vz = 0;
              b.tackleCooldown = 0.3;
              eng.holdTime = 0;
              eng.decisionTimer = 0.16;
              break;
            }
          }
        }
      }
    }

    // Top çok yavaşladıysa en yakın oyuncu kontrol etsin
    if (!b.owner && Math.hypot(b.vx, b.vy) < 0.08 && b.z < 0.05) {
      const all = [...eng.homeAgents.slice(0, hCount), ...eng.awayAgents.slice(0, aCount)];
      let best = all[0];
      let minD = 99;
      for (const ag of all) {
        const d = dist(ag.x, ag.y, b.x, b.y);
        if (d < minD) {
          minD = d;
          best = ag;
        }
      }
      b.owner = { side: best.side, idx: best.idx };
      b.lastTouchSide = best.side;
      b.lastTouchPlayerId = best.playerId;
      b.lastTouchName = best.name;
      b.passTargetSide = null;
      b.isShot = false;
      b.shotCheckedGk = false;
      b.tackleCooldown = 0.45;
      eng.holdTime = 0;
      eng.decisionTimer = 0.2;
    }
  }

  // ---- 2) TOPSUZ 21 OYUNCUNUN TAKTİKSEL HAREKETİ ----
  const moveSide = (
    agents: Agent2D[],
    count: number,
    oppAgents: Agent2D[],
    oppCount: number,
    basePos: [number, number][],
    mySet: Required<TacticSettings>,
    tacticId: string,
    isHome: boolean,
  ) => {
    const mySide: 'home' | 'away' = isHome ? 'home' : 'away';
    const hasBall = b.lastTouchSide === mySide;
    const dir = isHome ? 1 : -1;

    // Rakibin gerçek ofsayt çizgisi (kaleci hariç en gerideki son savunmacı)
    const oppXs = oppAgents
      .slice(0, oppCount)
      .map((o) => o.x)
      .sort((x1, x2) => (isHome ? x2 - x1 : x1 - x2));
    const oppOffsideLine = oppXs[1] ?? (isHome ? 0.78 : 0.22);
    // Gerçek FIFA ofsayt sınırı: kendi yarı saha (0.5), topun hizası ve rakip son savunmacının omzu
    const onsideLimit = isHome
      ? Math.max(0.5, b.x, oppOffsideLine - 0.004)
      : Math.min(0.5, b.x, oppOffsideLine + 0.004);

    // Pres sayısı taktiğe göre: Gegenpress rakip yarıda 3 kişiyle boğar, Catenaccio/Kontra orta sahayı bırakır!
    const inOwnHalf = isHome ? b.x < 0.52 : b.x > 0.48;
    const inOwnBoxZone = isHome ? b.x < 0.34 : b.x > 0.66;
    const pressCount = !hasBall
      ? tacticId === 'gegenpress' || mySet.pressing === 'high'
        ? 3
        : tacticId === 'tikitaka' || tacticId === 'totalfutbol'
          ? !inOwnHalf
            ? 3 // Rakip yarı sahada anında 3'lü karşı pres -> Tiki-Taka & Total Futbol topu hızla geri alır!
            : 2
          : tacticId === 'catenaccio'
            ? inOwnBoxZone
              ? 2
              : 0 // Orta sahada pres yapmaz, rakibe topu bırakıp ceza sahası önünde duvar örer!
            : tacticId === 'counter' || mySet.pressing === 'low'
              ? inOwnBoxZone
                ? 2
                : inOwnHalf
                  ? 1
                  : 0
              : inOwnBoxZone
                ? 2
                : 1
      : 0;

    const pressers = new Set<number>();
    if (pressCount > 0) {
      const sorted = agents
        .slice(1, count)
        .filter((a) => a.stunTimer <= 0)
        .sort((a, c) => dist(a.x, a.y, b.x, b.y) - dist(c.x, c.y, b.x, b.y));
      for (let k = 0; k < Math.min(pressCount, sorted.length); k++) pressers.add(sorted[k].idx);
    }

    // Top konumuna göre blok kayması: her taktiğin gerçek saha yüksekliği
    const lineOffset = hasBall
      ? (tacticId === 'gegenpress' || tacticId === 'totalfutbol' || tacticId === 'tikitaka' || mySet.line === 'high'
          ? 0.085
          : tacticId === 'catenaccio'
            ? -0.01
            : 0.03) * dir
      : (tacticId === 'gegenpress' || mySet.line === 'high'
          ? 0.095
          : tacticId === 'catenaccio' || mySet.line === 'deep'
            ? -0.115
            : tacticId === 'counter'
              ? -0.075
              : 0) * dir;
    const attPush = hasBall
      ? (tacticId === 'totalfutbol'
          ? 0.155
          : mySet.mentality === 'attacking' || tacticId === 'gegenpress'
            ? 0.14
            : tacticId === 'counter'
              ? 0.16
              : tacticId === 'catenaccio' || mySet.mentality === 'defensive'
                ? 0.095
                : 0.12) * dir
      : (tacticId === 'catenaccio' ? -0.075 : -0.045) * dir;
    const ballShiftX = (b.x - 0.5) * (hasBall ? 0.56 : 0.62);
    const ballShiftY = (b.y - 0.5) * (hasBall ? 0.16 : 0.28);

    for (let i = 0; i < count; i++) {
      const ag = agents[i];
      if (b.owner && b.owner.side === ag.side && b.owner.idx === ag.idx) continue;

      if (i === 0) {
        // Kaleci pozisyonu
        const gkBaseX = isHome ? 0.042 : 0.958;
        const targetX = gkBaseX + (isHome ? Math.max(0, (b.x - 0.45) * 0.05) : Math.min(0, (b.x - 0.55) * 0.05));
        const targetY =
          b.isShot && b.lastTouchSide !== ag.side
            ? clamp(b.targetY, 0.39, 0.61)
            : clamp(0.5 + (b.y - 0.5) * 0.32, 0.38, 0.62);
        const gkSpd = b.isShot ? 0.52 : 0.24;
        ag.x += (targetX - ag.x) * Math.min(1, gkSpd * dt * 12);
        ag.y += (targetY - ag.y) * Math.min(1, gkSpd * dt * 14);
        continue;
      }

      // Eğer pas bu oyuncuya atıldıysa doğrudan topu karşılamaya koş!
      if (!b.owner && !b.isShot && b.passTargetSide === mySide && b.passTargetIdx === i) {
        const tx = clamp(b.passTargetX, 0.06, 0.94);
        const ty = clamp(b.passTargetY, 0.06, 0.94);
        const dx = tx - ag.x;
        const dy = ty - ag.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.004) {
          const step = Math.min(d, 0.32 * dt);
          ag.x += (dx / d) * step;
          ag.y += (dy / d) * step;
        }
        continue;
      }

      let tx = clamp(basePos[i][0] + ballShiftX + lineOffset + attPush, 0.08, 0.92);
      let ty = clamp(basePos[i][1] + ballShiftY, 0.06, 0.94);

      if (pressers.has(i)) {
        tx = clamp(b.x - dir * 0.015, 0.07, 0.93);
        ty = clamp(b.y, 0.06, 0.94);
      } else if (hasBall) {
        // Forvetler savunma arkasına koşu yapar AMA ofsayt çizgisini kollar (kendi yarıda top varken blokla birlikte gelir!)
        if (i >= 8) {
          const runBoost =
            tacticId === 'counter' || mySet.passing === 'direct'
              ? 0.16
              : mySet.mentality === 'attacking'
                ? 0.13
                : 0.09;
          tx = clamp(tx + dir * runBoost, 0.07, 0.94);
          // Kendi yarı sahadayken forvetler rakip ceza sahasında tek başına beklemez, orta sahaya yaklaşır
          const ballInOwnHalf = isHome ? b.x < 0.45 : b.x > 0.55;
          if (ballInOwnHalf) {
            tx = isHome ? Math.min(tx, b.x + 0.3) : Math.max(tx, b.x - 0.3);
          }
        }
        // Kanat oyunu / geniş diziliş: kanat oyuncuları çizgiye açılır
        if ((mySet.attackFocus === 'wings' || mySet.width === 'wide') && (i === 5 || i === 7 || i === 8)) {
          ty = basePos[i][1] < 0.5 ? 0.11 : 0.89;
        }
        // Total Futbol: bekler (2,3) ve orta sahalar (5,6,7) akıcı bindirme yapar!
        if (tacticId === 'totalfutbol' && (i === 2 || i === 3 || i === 5 || i === 6 || i === 7)) {
          tx = clamp(tx + dir * 0.095, 0.08, 0.92);
          if (i === 2 || i === 3) ty = basePos[i][1] < 0.5 ? 0.12 : 0.88;
        }
        // Tiki-taka: orta sahalar topa yakın pas üçgeni kurar
        if ((tacticId === 'tikitaka' || mySet.passing === 'short') && i >= 4 && i <= 7) {
          tx = clamp(tx + (b.x - tx) * 0.28, 0.1, 0.9);
          ty = clamp(ty + (b.y - ty) * 0.22, 0.1, 0.9);
        }
        // Gerçek futbol ofsayt bilinci: topsuz hücumcular son savunmacının omzunda koşu kollar (nadiren 1 adım ofsayta düşebilir)
        const shoulderWave = i >= 8 ? Math.sin(live.idx * 0.45 + i * 1.7) * 0.014 : 0;
        tx = isHome ? Math.min(tx, onsideLimit + shoulderWave) : Math.max(tx, onsideLimit - shoulderWave);
      } else {
        // Savunmada kompaktlık (merkeze doğru daralma + forvetler orta sahaya çekilir)
        const compact = mySet.line === 'deep' || tacticId === 'catenaccio' ? 0.28 : 0.15;
        ty = clamp(ty + (0.5 - ty) * compact, 0.08, 0.92);
        if (i >= 8) {
          tx = isHome ? Math.min(tx, onsideLimit) : Math.max(tx, onsideLimit);
        }
      }

      // Takım arkadaşlarıyla üst üste binmeyi önleyen ayırma (separation)
      for (let j = 1; j < count; j++) {
        if (j === i) continue;
        const other = agents[j];
        const sdx = ag.x - other.x;
        const sdy = ag.y - other.y;
        const sd = Math.hypot(sdx, sdy);
        if (sd < 0.045 && sd > 0.001) {
          tx = clamp(tx + (sdx / sd) * 0.03, 0.07, 0.93);
          ty = clamp(ty + (sdy / sd) * 0.03, 0.06, 0.94);
        }
      }

      const agSide = isHome ? live.home : live.away;
      const agStam = liveStamina(live, agSide, ag.playerId);
      const agStamFactor = agStam >= 65 ? 1 : clamp(0.82 + ((agStam - 30) / 35) * 0.18, 0.8, 1);
      const isCurrentlyOffside = isHome ? ag.x > onsideLimit + 0.01 : ag.x < onsideLimit - 0.01;
      const spd =
        (pressers.has(i)
          ? tacticId === 'gegenpress' || mySet.pressing === 'high'
            ? 0.305
            : 0.27
          : isCurrentlyOffside
            ? 0.3
            : hasBall && i >= 8
              ? tacticId === 'counter'
                ? 0.295
                : 0.24
              : tacticId === 'totalfutbol'
                ? 0.215
                : 0.19) *
        (mySet.tempo === 'high' ? 1.14 : mySet.tempo === 'low' ? 0.94 : 1.0) *
        agStamFactor;
      const dx = tx - ag.x;
      const dy = ty - ag.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.005) {
        const step = Math.min(d, spd * dt);
        ag.vx = (dx / d) * spd;
        ag.vy = (dy / d) * spd;
        ag.x += (dx / d) * step;
        ag.y += (dy / d) * step;
      } else {
        ag.vx *= 0.5;
        ag.vy *= 0.5;
      }
    }
  };

  moveSide(eng.homeAgents, hCount, eng.awayAgents, aCount, hBase, hSet, live.home.tactic, true);
  moveSide(eng.awayAgents, aCount, eng.homeAgents, hCount, aBase, aSet, live.away.tactic, false);

  b.trail = [{ x: b.x, y: b.y }, ...b.trail.slice(0, 4)];
}

/** Top taşıyan oyuncunun taktik-uyumlu şut / orta / pas / sürme kararı */
function decideOnBall(
  eng: Engine2D,
  live: LiveMatch,
  home: Team,
  away: Team,
  carrier: Agent2D,
  side: LiveSide,
  oppSide: LiveSide,
  mySet: Required<TacticSettings>,
  oppSet: Required<TacticSettings>,
) {
  const b = eng.ball;
  const isHome = carrier.side === 'home';
  const dir = isHome ? 1 : -1;
  const goalX = isHome ? 0.99 : 0.01;
  const teammates = (isHome ? eng.homeAgents : eng.awayAgents).slice(0, side.onPitch.length);
  const opponents = (isHome ? eng.awayAgents : eng.homeAgents).slice(0, oppSide.onPitch.length);
  const distToGoal = dist(carrier.x, carrier.y, goalX, 0.5);
  const teamShort = isHome ? home.short : away.short;

  // 1) ŞUT KARARI (Gerçekçi mesafe & taktik uyumu: Tiki-Taka uzaktan abanmaz, ceza sahasına girer!)
  const maxShotDist =
    side.tactic === 'tikitaka' || mySet.passing === 'short'
      ? 0.225
      : mySet.mentality === 'attacking' || side.shout === 'attackAll'
        ? 0.285
        : oppSet.line === 'deep' || oppSide.tactic === 'catenaccio'
          ? 0.28
          : 0.255;
  const inFront = (isHome && carrier.x > 0.72) || (!isHome && carrier.x < 0.28);
  const centralEnough = carrier.y > 0.2 && carrier.y < 0.8;
  if (carrier.idx > 0 && inFront && centralEnough && distToGoal < maxShotDist) {
    const shotChance =
      distToGoal < 0.15
        ? 0.94
        : distToGoal < 0.2
          ? 0.66
          : side.tactic === 'tikitaka'
            ? 0.14
            : 0.24;
    if (Math.random() < shotChance) {
      if (isHome) live.homeShots++;
      else live.awayShots++;

      // Savunma oyuncusu şut yolundaysa bloklama şansı (derin blokta daha yüksek!)
      let blocker: Agent2D | null = null;
      for (let i = 1; i < opponents.length; i++) {
        const opp = opponents[i];
        const segD = distToSegment(opp.x, opp.y, carrier.x, carrier.y, goalX, 0.5);
        const dCarrier = dist(opp.x, opp.y, carrier.x, carrier.y);
        if (segD < 0.036 && dCarrier < 0.19 && (opp.x - carrier.x) * dir > 0.01) {
          blocker = opp;
          break;
        }
      }
      const blockChance = oppSet.line === 'deep' || oppSide.tactic === 'catenaccio' ? 0.54 : 0.34;
      if (blocker && Math.random() < blockChance) {
        if (Math.random() < 0.56) {
          eng.setPieceSide = carrier.side;
          eng.setPieceX = isHome ? 0.96 : 0.04;
          eng.setPieceY = carrier.y < 0.5 ? 0.05 : 0.95;
          eng.mode = 'cornerKick';
          eng.modeTimer = 0.8;
          eng.playBadge = 'KORNER';
          eng.bannerText = `🚩 ${shortName(blocker.name)} şutu kornere çeldi!`;
          eng.bannerColor = 'yellow';
          return;
        }
        b.owner = null;
        b.vx = -dir * 0.26;
        b.vy = (Math.random() < 0.5 ? -1 : 1) * (0.2 + Math.random() * 0.18);
        b.vz = 0.14;
        b.isShot = false;
        b.shotCheckedGk = false;
        b.isPenaltyShot = false;
        b.passTargetSide = null;
        b.passFlightTimer = 0;
        b.lastTouchSide = blocker.side;
        b.lastTouchPlayerId = blocker.playerId;
        b.lastTouchName = blocker.name;
        eng.playBadge = 'BLOK!';
        eng.bannerText = `🛡️ ${shortName(blocker.name)} şutu kritik şekilde blokladı!`;
        eng.bannerColor = 'muted';
        return;
      }

      const accuracy = clamp(0.53 + (carrier.rating - 72) * 0.006, 0.42, 0.65);
      const onTarget = Math.random() < accuracy;
      const shotXg = distToGoal < 0.14 ? 0.34 : distToGoal < 0.22 ? 0.16 : 0.07;
      if (isHome) {
        if (onTarget) live.homeShotsOnTarget++;
        live.homeXg = Math.round((live.homeXg + shotXg) * 100) / 100;
      } else {
        if (onTarget) live.awayShotsOnTarget++;
        live.awayXg = Math.round((live.awayXg + shotXg) * 100) / 100;
      }
      const aimCorner = Math.random() < 0.5 ? 0.426 + Math.random() * 0.036 : 0.538 + Math.random() * 0.036;
      const targetY = onTarget ? aimCorner : Math.random() < 0.5 ? 0.33 : 0.67;

      const dx = goalX - b.x;
      const dy = targetY - b.y;
      const len = Math.hypot(dx, dy) || 1;
      const shotSpeed = distToGoal > 0.24 ? 0.88 : 0.78;

      b.owner = null;
      b.vx = (dx / len) * shotSpeed;
      b.vy = (dy / len) * shotSpeed;
      b.vz = distToGoal > 0.24 ? 0.38 : 0.16;
      b.isShot = true;
      b.shotCheckedGk = false;
      b.isPenaltyShot = false;
      b.passTargetSide = null;
      b.passFlightTimer = 0;
      b.targetY = targetY;
      b.lastTouchSide = carrier.side;
      b.lastTouchPlayerId = carrier.playerId;
      b.lastTouchName = carrier.name;

      eng.playBadge = distToGoal > 0.23 ? 'UZAKTAN ŞUT' : 'ŞUT!';
      eng.bannerText =
        distToGoal > 0.23
          ? `💥 ${shortName(carrier.name)} uzaktan kaleyi yokladı!`
          : `🔥 ${shortName(carrier.name)} kaleye vurdu!`;
      eng.bannerColor = 'yellow';
      return;
    }
  }

  // 2) ÖNÜ AÇIKSA TOPU SÜRMEYE DEVAM ET! (Gerçek futbol akışı — hemen pas atıp ping-pong yapma!)
  if (carrier.idx > 0 && eng.holdTime < 0.95) {
    let blockerAhead = false;
    for (let i = 1; i < opponents.length; i++) {
      const o = opponents[i];
      const ahead = (o.x - carrier.x) * dir;
      if (ahead > -0.02 && ahead < 0.11 && Math.abs(o.y - carrier.y) < 0.075) {
        blockerAhead = true;
        break;
      }
    }
    const dribPref =
      side.tactic === 'tikitaka' || mySet.passing === 'short'
        ? 0.22
        : side.tactic === 'catenaccio'
          ? 0.16
          : side.tactic === 'counter'
            ? 0.32
            : side.tactic === 'totalfutbol' || mySet.tempo === 'high'
              ? 0.44
              : 0.38;
    if (!blockerAhead && distToGoal > 0.15 && Math.random() < dribPref) {
      return; // Sürmeye devam!
    }
  }

  // Catenaccio kendi yarı sahasından ileri uzun uzaklaştırır; Kontra Atak ise koşan forvetin önüne öldürücü ara pas atar!
  const inOwnDefHalf = (isHome && carrier.x < 0.52) || (!isHome && carrier.x > 0.48);
  if (
    carrier.idx <= 7 &&
    inOwnDefHalf &&
    (side.tactic === 'catenaccio' || side.tactic === 'counter' || mySet.buildUp === 'longClear') &&
    Math.random() < (side.tactic === 'catenaccio' ? 0.42 : 0.44)
  ) {
    const strikers = teammates.filter((m) => m.idx >= 7).sort((a, b2) => (b2.x - a.x) * dir);
    const target = strikers[0];
    if (target) {
      const isCounter = side.tactic === 'counter';
      const lx = isCounter
        ? clamp(target.x + dir * 0.06, 0.12, 0.88) // Kontrada forvetin tam koşu yoluna isabetli!
        : clamp(isHome ? 0.72 + Math.random() * 0.14 : 0.14 + Math.random() * 0.14, 0.12, 0.88); // Catenaccio derin uzaklaştırma
      const ly = clamp(target.y + (Math.random() - 0.5) * (isCounter ? 0.08 : 0.28), 0.12, 0.88);
      const ldx = lx - b.x;
      const ldy = ly - b.y;
      const ld = Math.hypot(ldx, ldy) || 1;
      const lspd = clamp(0.72 + ld * 0.78, 0.76, 0.98);
      b.owner = null;
      b.vx = (ldx / ld) * lspd;
      b.vy = (ldy / ld) * lspd;
      b.vz = isCounter ? 0.24 : 0.56;
      b.isShot = false;
      b.shotCheckedGk = false;
      b.isPenaltyShot = false;
      b.isOffsidePass = false;
      b.isClearOffside = false;
      b.passTargetSide = target.side;
      b.passTargetIdx = target.idx;
      b.passTargetX = lx;
      b.passTargetY = ly;
      b.passFlightTimer = 0;
      b.prevPasserId = b.lastTouchPlayerId;
      b.prevPasserName = b.lastTouchName;
      b.lastTouchSide = carrier.side;
      b.lastTouchPlayerId = carrier.playerId;
      b.lastTouchName = carrier.name;
      eng.holdTime = 0;
      eng.playBadge = isCounter ? 'KONTRA ATAK!' : 'UZUN TOP';
      eng.bannerText = isCounter
        ? `⚡ ${teamShort} hızlı kontraya çıktı!`
        : `🚀 ${shortName(carrier.name)} savunmadan uzun top gönderdi`;
      eng.bannerColor = isCounter ? 'yellow' : 'muted';
      return;
    }
  }

  // 3) PAS / ORTA KARARI
  const isWideNearGoal =
    ((isHome && carrier.x > 0.74) || (!isHome && carrier.x < 0.26)) && (carrier.y < 0.23 || carrier.y > 0.77);

  const oppSortedX = opponents
    .map((o) => o.x)
    .sort((x1, x2) => (isHome ? x2 - x1 : x1 - x2));
  const offsideLine = oppSortedX[1] ?? (isHome ? 0.82 : 0.18);

  let bestMate: Agent2D | null = null;
  let bestScore = -999;

  for (const mate of teammates) {
    if (mate.idx === carrier.idx) continue;
    if (mate.idx === 0 && ((isHome && carrier.x > 0.34) || (!isHome && carrier.x < 0.66))) continue;

    const d = dist(carrier.x, carrier.y, mate.x, mate.y);
    if (d < 0.055) continue; // Çok dip dibe olan oyuncuya pas atma!
    const forwardGain = (mate.x - carrier.x) * dir;

    let score = forwardGain * 3.1 - Math.abs(d - 0.22) * 0.7 + Math.random() * 0.38;

    // Az önce bize pas atan kişiye hemen geri dönme (ping-pong engeli!)
    if (mate.playerId === b.prevPasserId) {
      score -= 1.65;
    }

    // Tiki-Taka ve Total Futbol: rakip ceza sahası dışında sabırlı pas dolaşımıyla topu elinde tutar!
    if (side.tactic === 'tikitaka' || mySet.passing === 'short') {
      score += d < 0.24 ? 1.85 : -1.5;
      // Orta sahada yana/hafif geri güvenli paslar da değerli (sabırlı top dolaşımı!)
      if (forwardGain > -0.06 && forwardGain < 0.12 && d < 0.22) score += 1.05;
      const mateInBox = (isHome && mate.x > 0.78) || (!isHome && mate.x < 0.22);
      if (mateInBox && mate.y > 0.22 && mate.y < 0.78) score += 1.8;
    } else if (mySet.passing === 'direct' || side.tactic === 'counter') {
      score += forwardGain > 0.14 ? 2.15 : -0.65;
    } else if (side.tactic === 'catenaccio') {
      // Kendi yarıda topu oyalamadan ileri forvete uzun top çıkar!
      const inOwnZone = (isHome && carrier.x < 0.48) || (!isHome && carrier.x > 0.52);
      score += inOwnZone ? (forwardGain > 0.18 ? 2.3 : -0.9) : forwardGain > 0.1 ? 1.2 : -0.3;
    } else if (side.tactic === 'totalfutbol') {
      // Akıcı hücum: ileriye ve ceza sahasına koşan herkese pas!
      const mateInBox = (isHome && mate.x > 0.76) || (!isHome && mate.x < 0.24);
      if (mateInBox) score += 1.85;
      score += forwardGain > 0.08 ? 0.85 : 0;
    }

    // Ceza sahası içi müsait arkadaşa (cutback / ara pas) tüm taktiklerde bonus
    const mateOpenInBox = (isHome && mate.x > 0.8) || (!isHome && mate.x < 0.2);
    if (mateOpenInBox && mate.y > 0.25 && mate.y < 0.75) {
      score += 1.45;
    }

    if (carrier.idx <= 4 && mySet.buildUp === 'shortFromBack') {
      score += d < 0.28 ? 0.8 : -0.95;
    } else if (carrier.idx <= 4 && mySet.buildUp === 'longClear') {
      score += forwardGain > 0.22 ? 1.5 : -0.5;
    }

    if (mySet.attackFocus === 'wings' || mySet.width === 'wide') {
      if (!isWideNearGoal && (mate.y < 0.24 || mate.y > 0.76)) score += 0.95;
    } else if (mySet.attackFocus === 'center' || mySet.width === 'narrow') {
      if (mate.y > 0.28 && mate.y < 0.72) score += 0.65;
    }

    if (isWideNearGoal && mate.idx >= 7 && mate.y > 0.28 && mate.y < 0.72) {
      score += 2.6;
    }

    // Pas koridoru kontrolü (rakip pas çizgisinin üstündeyse ceza ver)
    let laneBlocked = 0;
    for (let i = 1; i < opponents.length; i++) {
      const opp = opponents[i];
      const segD = distToSegment(opp.x, opp.y, carrier.x, carrier.y, mate.x, mate.y);
      if (segD < 0.032) laneBlocked += 1;
    }
    if (laneBlocked > 0) {
      const riskPenalty = carrier.idx <= 4 && mySet.buildUp === 'shortFromBack' ? 0.45 : 1.05;
      score -= laneBlocked * riskPenalty;
    }

    // Ofsaytta bekleyen takım arkadaşına pas atmaktan kaçın (gerçek futbolcu göz göre göre ofsayta pas atmaz!)
    const passOffsideLimit = isHome ? Math.max(0.5, offsideLine, carrier.x) : Math.min(0.5, offsideLine, carrier.x);
    const mateOffsideMargin = isHome ? mate.x - passOffsideLimit : passOffsideLimit - mate.x;
    if (mateOffsideMargin > 0.022) {
      score -= 4.2;
    }

    if (score > bestScore) {
      bestScore = score;
      bestMate = mate;
    }
  }

  if (!bestMate) return;

  // Pas at!
  const leadAhead = bestMate.idx >= 7 && !isWideNearGoal ? 0.045 : 0.02;
  const leadX = clamp(bestMate.x + dir * leadAhead, 0.06, 0.94);
  const leadY = clamp(bestMate.y, 0.06, 0.94);
  const dx = leadX - b.x;
  const dy = leadY - b.y;
  const d = Math.hypot(dx, dy) || 1;
  const lofted = isWideNearGoal || d > 0.3;
  // Mesafeye göre kalibreli hız: kısa pas hızlı, uzun pas yarı yolda ölmeden hedefe ulaşır!
  const speed = clamp(0.56 + d * 0.82, 0.56, 0.96);

  // Pas çıktığı anda gerçek FIFA ofsayt kontrolü (kendi yarıda veya topun gerisinde ofsayt olmaz)
  const passOffsideLimit = isHome ? Math.max(0.5, offsideLine, carrier.x) : Math.min(0.5, offsideLine, carrier.x);
  const offsideMargin = isHome ? bestMate.x - passOffsideLimit : passOffsideLimit - bestMate.x;
  const isClearOffside = !isWideNearGoal && offsideMargin > 0.015;
  const isMarginalOffside = !isWideNearGoal && offsideMargin > 0.004 && offsideMargin <= 0.015;
  const isOffside = isClearOffside || isMarginalOffside;

  b.owner = null;
  b.vx = (dx / d) * speed;
  b.vy = (dy / d) * speed;
  b.vz = lofted ? Math.min(0.62, d * 1.35) : 0;
  b.isShot = false;
  b.shotCheckedGk = false;
  b.isPenaltyShot = false;
  b.isOffsidePass = isOffside;
  b.isClearOffside = isClearOffside;
  b.offsideLineX = isOffside ? offsideLine : null;
  b.passTargetSide = bestMate.side;
  b.passTargetIdx = bestMate.idx;
  b.passTargetX = leadX;
  b.passTargetY = leadY;
  b.passFlightTimer = 0;
  b.prevPasserId = b.lastTouchPlayerId;
  b.prevPasserName = b.lastTouchName;
  b.lastTouchSide = carrier.side;
  b.lastTouchPlayerId = carrier.playerId;
  b.lastTouchName = carrier.name;
  eng.holdTime = 0;

  const inOppDanger = (isHome && leadX > 0.7) || (!isHome && leadX < 0.3);
  if (isWideNearGoal) {
    eng.playBadge = 'KANAT ORTASI';
    eng.bannerText = `🪽 ${shortName(carrier.name)} ceza sahasına ortaladı!`;
    eng.bannerColor = 'text';
  } else if (d > 0.28 && ((isHome && leadX > 0.66) || (!isHome && leadX < 0.34))) {
    eng.playBadge = 'DERİN PAS';
    eng.bannerText = `🚀 ${shortName(carrier.name)} savunma arkasına uzun pas attı!`;
    eng.bannerColor = 'text';
  } else if (inOppDanger) {
    eng.playBadge = side.tactic === 'tikitaka' ? 'TİKİ-TAKA' : 'HÜCUM';
    eng.bannerText = `⚡ ${teamShort} ceza sahasına yaklaşıyor`;
    eng.bannerColor = 'text';
  } else {
    eng.playBadge = null;
    eng.bannerText =
      mySet.passing === 'short'
        ? `${teamShort} kısa paslarla oyun kuruyor`
        : mySet.passing === 'direct'
          ? `${teamShort} direkt paslarla çıkıyor`
          : `${teamShort} paslaşıyor`;
    eng.bannerColor = 'muted';
  }
}
